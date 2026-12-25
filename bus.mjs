function packet(id,op,...params){
 if(!Number.isInteger(id)||id<1||id>6)throw Error('Sai ID')
 const data=[id,params.length+2,op,...params]
 return Uint8Array.of(255,255,...data,~data.reduce((a,b)=>a+b))
}
export function request(id,addr=56){
 if(![3,9,11,33,40,42,56].includes(addr))throw Error('Sai truy vấn')
 return packet(id,2,addr,[33,40].includes(addr)?1:2)
}
export function decode(a,id,size=2){
 const len=6+size
 while(a.length>=len){
  if(a[0]!=255||a[1]!=255||a[2]!=id||a[3]!=size+2){a.shift();continue}
  if((a.slice(2,len).reduce((x,y)=>x+y)&255)!==255){a.shift();continue}
  const [,,,,error,l,h]=a.splice(0,len)
  if(error)throw Error('Lỗi servo ID '+id+' · '+error)
  const v=size===0?0:size===1?l:l+256*h
  if(v>4095)throw Error('Ngoài miền ID '+id)
  return v
 }
}
export const angle=(raw,zero,sign)=>sign*((raw-zero+6144)%4096-2048)*360/4096
export async function control(cmd,read,send){
 const {id,action,zero,sign,min,max,valid}=cmd
 const check=()=>{if(!valid())throw Error('Lệnh hết hạn hoặc đã khóa')}
 check()
 if(!Number.isInteger(id)||id<1||id>6||!['hold','release','plus','minus'].includes(action))throw Error('Sai lệnh')
 if(await read(id,3)!==777||await read(id,33)!==0)throw Error('Sai model hoặc mode')
 const torque=await read(id,40)
 if(![0,1].includes(torque))throw Error('Torque không hợp lệ')
 async function write(addr,...bytes){
  check()
  await send(packet(id,3,addr,...bytes))
 }
 async function enable(value){
  await write(40,value)
  if(await read(id,40)!==value)throw Error('Không xác nhận được torque')
 }
 if(action==='release'){
  if(torque)await enable(0)
  return 'Đã thả'
 }
 if(action==='hold'&&torque)return 'Đang giữ'
 if(action!=='hold'&&!torque)throw Error('Cần bật giữ trước')
 const lo=await read(id,9),hi=await read(id,11)
 const pos=await read(id,56)
 if(!(0<=lo&&lo<hi&&hi<=4095&&lo<=pos&&pos<=hi))throw Error('Giới hạn servo không hợp lệ')
 let target=pos
 if(action!=='hold'){
  if(!Number.isInteger(zero)||zero<0||zero>4095||![1,-1].includes(sign)||
     !Number.isFinite(min)||!Number.isFinite(max)||min>=max)throw Error('Sai hiệu chuẩn')
  if(Math.abs(await read(id,42)-pos)>3)throw Error('Khớp chưa tới đích trước')
  target+=sign*(action==='plus'?23:-23)
  for(const raw of [pos,target]){
   const deg=angle(raw,zero,sign)
   if(raw<lo||raw>hi||deg<min||deg>max)throw Error('Vượt giới hạn khớp')
  }
 }
 if(Math.abs(await read(id,56)-pos)>3)throw Error('Khớp chưa đứng yên')
 await write(41,50,target&255,target>>8,0,0,100,0)
 if(await read(id,42)!==target)throw Error('Không xác nhận được đích')
 if(action==='hold'){
  if(Math.abs(await read(id,56)-pos)>3)throw Error('Khớp đã dịch chuyển')
  await enable(1)
  return 'Đã bật giữ'
 }
 return 'Đã ghi đích '+target+' tick'
}
export async function mirror(port,signal,render,take=()=>null){
 let reader,writer,timer,opened=false,reason='Đã ngắt'
 function stop(){
  reader?.cancel().catch(()=>{})
  writer?.abort().catch(()=>{})
 }
 signal.addEventListener('abort',stop)
 const read=(id,addr)=>exchange(request(id,addr))
 async function exchange(bytes){
  const id=bytes[2],size=bytes[4]===3?0:bytes[6]
  if(signal.aborted)throw Error(reason)
  timer=setTimeout(()=>{reason='Mất phản hồi ID '+id;stop()},250)
  const buf=[]
  await writer.write(bytes)
  for(;;){
   const {value,done}=await reader.read()
   if(done||signal.aborted)throw Error(reason)
   for(const b of value)buf.push(b)
   const v=decode(buf,id,size)
   if(v!==undefined){clearTimeout(timer);return v}
  }
 }
 try{
  await port.open({baudRate:1000000})
  opened=true
  reader=port.readable.getReader()
  writer=port.writable.getWriter()
  for(let i=1;i<=6;i++)if(await read(i,3)!==777)throw Error('Sai model ID '+i)
  while(!signal.aborted){
   const start=performance.now(),frame=[]
   for(let i=1;i<=6;i++)frame.push(await read(i,56))
   const elapsed=performance.now()-start
   if(elapsed>300)throw Error('Dữ liệu quá trễ')
   if(signal.aborted)break
   render(frame,elapsed)
   const cmd=take()
   if(cmd){
    let wrote=false,readFailed=false
    const checkedRead=async(id,addr)=>{
     try{return await read(id,addr)}
     catch(e){readFailed=true;throw e}
    }
    try{
     const result=await control(cmd,checkedRead,bytes=>{wrote=true;return exchange(bytes)})
     cmd.done(result)
    }catch(e){
     if(wrote)throw Error('Kiểm tra trạng thái tay thật · '+e.message)
     if(readFailed||signal.aborted)throw e
     cmd.done(e.message,true)
    }
   }
   await new Promise(r=>setTimeout(r,Math.max(1,40-elapsed)))
  }
 }finally{
  clearTimeout(timer)
  signal.removeEventListener('abort',stop)
  await reader?.cancel().catch(()=>{})
  reader?.releaseLock()
  writer?.releaseLock()
  if(opened)await port.close()
 }
}
