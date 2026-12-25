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
const unit=360/4096
// Single-turn coordinates. Never wrap a target across the encoder seam.
export const angle=(raw,zero,sign)=>sign*(raw-zero)*unit
export const reference=(i,min,max)=>i===3?min:max
export const origin=(raw,deg,sign)=>raw-sign*deg/unit
export function targetOf({zero,sign,min,max,deg}){
 if(![min,max,deg,zero].every(Number.isFinite)||min>=max||deg<min||deg>max||
    ![1,-1].includes(sign)||zero<0||zero>4095)throw Error('Kiểm tra góc, mốc và chiều')
 const raw=Math.round(zero+sign*deg/unit)
 if(raw<0||raw>4095)throw Error('Đích vượt miền encoder')
 return raw
}
const ids=[1,2,3,4,5,6]
async function inspect(id,read){
 if(await read(id,3)!==777||await read(id,33)!==0)throw Error('Sai model hoặc mode ID '+id)
 const torque=await read(id,40)
 if(![0,1].includes(torque))throw Error('Torque không hợp lệ ID '+id)
 return torque
}
async function state(id,read){
 const lo=await read(id,9),hi=await read(id,11),pos=await read(id,56)
 if(!(0<=lo&&lo<hi&&hi<=4095&&lo<=pos&&pos<=hi))throw Error('Giới hạn servo ID '+id)
 return {lo,hi,pos}
}
export async function control(cmd,read,send){
 const {id,action,valid}=cmd
 function check(){if(!valid())throw Error('Đã hủy lệnh')}
 async function put(i,addr,...bytes){
  check()
  await send(packet(i,3,addr,...bytes))
 }
 async function goal(i,target,speed){
  await put(i,41,50,target&255,target>>8,0,0,speed&255,speed>>8)
  if(await read(i,42)!==target)throw Error('Sai đích ID '+i)
 }
 check()
 if(action==='hold'||action==='release'){
  const on=Number(action==='hold')
  // Validate the whole bus before the first torque change.
  for(const i of ids){
   check()
   await inspect(i,read)
   if(on)await state(i,read)
  }
  for(const i of ids){
   check()
   const torque=await inspect(i,read)
   if(on){
    const {pos}=await state(i,read)
    if(Math.abs(await read(i,56)-pos)>3)throw Error('Giữ yên ID '+i)
    await goal(i,pos,100)
    if(Math.abs(await read(i,56)-pos)>3)throw Error('Khớp đã dịch chuyển ID '+i)
   }
   if(torque!==on)await put(i,40,on)
   if(await read(i,40)!==on)throw Error('Sai torque ID '+i)
  }
  return on?'Giữ 6/6':'Thả 6/6'
 }
 if(action!=='track'||!ids.includes(id))throw Error('Sai lệnh')
 const dest=targetOf(cmd)
 if(!await inspect(id,read))throw Error('Mất giữ ID '+id)
 const {lo,hi,pos}=await state(id,read)
 const measured=angle(pos,cmd.zero,cmd.sign)
 if(dest<lo||dest>hi||measured<cmd.min-unit||measured>cmd.max+unit)throw Error('Vượt giới hạn ID '+id)
 if(!valid())return null
 const target=pos+Math.max(-48,Math.min(48,dest-pos))
 if(await read(id,42)!==target){
  if(!valid())return null
  await goal(id,target,300)
 }
 return {dest,pos}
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
