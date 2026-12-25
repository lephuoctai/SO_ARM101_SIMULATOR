export function request(id,addr=56){
 if(!Number.isInteger(id)||id<1||id>6||![3,56].includes(addr))throw Error('Sai truy vấn')
 return Uint8Array.of(255,255,id,4,2,addr,2,~(id+8+addr))
}
export function decode(a,id){
 while(a.length>=8){
  if(a[0]!=255||a[1]!=255||a[2]!=id||a[3]!=4){a.shift();continue}
  if((a.slice(2,8).reduce((x,y)=>x+y)&255)!==255){a.shift();continue}
  const [,,,,error,l,h]=a.splice(0,8)
  if(error)throw Error('Lỗi servo ID '+id+' · '+error)
  const v=l+256*h
  if(v>4095)throw Error('Ngoài miền ID '+id)
  return v
 }
}
export const angle=(raw,zero,sign)=>sign*((raw-zero+6144)%4096-2048)*360/4096
export async function mirror(port,signal,render){
 let reader,writer,timer,opened=false,reason='Đã ngắt'
 function stop(){
  reader?.cancel().catch(()=>{})
  writer?.abort().catch(()=>{})
 }
 signal.addEventListener('abort',stop)
 async function read(id,addr){
  if(signal.aborted)throw Error(reason)
  timer=setTimeout(()=>{reason='Mất phản hồi ID '+id;stop()},250)
  const buf=[]
  await writer.write(request(id,addr))
  for(;;){
   const {value,done}=await reader.read()
   if(done||signal.aborted)throw Error(reason)
   for(const b of value)buf.push(b)
   const v=decode(buf,id)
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
   if(!signal.aborted)render(frame,elapsed)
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
