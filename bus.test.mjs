import {request,decode,angle,mirror,control,origin,reference,targetOf} from './bus.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const reply=(id,v,e=0)=>[255,255,id,4,e,v&255,v>>8,~(id+4+e+(v&255)+(v>>8))&255]
test('allow listed reads only',()=>{
 assert.deepEqual([...request(1)],[255,255,1,4,2,56,2,190])
 assert.throws(()=>request(7))
 assert.throws(()=>request(2,41))
 assert.equal(request(2,40)[6],1)
})
const command={id:2,zero:2048,sign:1,min:-90,max:90,deg:45,action:'track',valid:()=>true}
function mock(values={}){
 const regs={3:777,9:0,11:4095,33:0,40:1,42:2048,56:2048,...values}
 const motors=Array.from({length:6},()=>({...regs}))
 const writes=[]
 const read=async(id,a)=>motors[id-1][a]
 const send=async bytes=>{
  assert.equal(bytes.slice(2).reduce((x,y)=>x+y)&255,255)
  const id=bytes[2],r=motors[id-1]
  writes.push([id,...bytes.slice(4,-1)])
  if(bytes[5]===41)r[42]=bytes[7]+256*bytes[8]
  else r[40]=bytes[6]
 }
 return {writes,regs,motors,read,send}
}
test('absolute target, bounded lead and immediate direction reversal',async()=>{
 const m=mock()
 await control(command,m.read,m.send)
 await control({...command,deg:-45},m.read,m.send)
 await control({...command,sign:-1,deg:-1},m.read,m.send)
 assert.deepEqual(m.writes.map(w=>w[4]+256*w[5]),[2096,2000,2059])
 assert.ok(m.writes.every(w=>w[0]===2&&w[8]+256*w[9]===300))
})
test('superseded target is dropped before write',async()=>{
 const m=mock()
 let ok=true
 await control({...command,valid:()=>ok},async(i,a)=>{if(a===42)ok=false;return m.read(i,a)},m.send)
 assert.equal(m.writes.length,0)
})
test('hold six at current positions then release six',async()=>{
 const m=mock({40:0,42:400})
 await control({...command,action:'hold'},m.read,m.send)
 assert.ok(m.motors.every(r=>r[40]===1&&r[42]===2048))
 await control({...command,action:'release'},m.read,m.send)
 assert.ok(m.motors.every(r=>r[40]===0))
 assert.equal(m.writes.length,18)
})
test('bad sixth ID prevents writes to first five',async()=>{
 const m=mock({40:0})
 m.motors[5][33]=1
 await assert.rejects(control({...command,action:'hold'},m.read,m.send))
 assert.equal(m.writes.length,0)
})
test('reject invalid goals and states without moving',async()=>{
 for(const regs of [{3:0},{33:1},{40:0},{40:2},{9:2100},{11:2050}]){
  const m=mock(regs)
  await assert.rejects(control(command,m.read,m.send))
  assert.equal(m.writes.length,0)
 }
 for(const opts of [{max:1},{sign:0},{zero:NaN},{id:7},{valid:()=>false},{deg:NaN},{zero:4000}]){
  const m=mock()
  await assert.rejects(control({...command,...opts},m.read,m.send))
  assert.equal(m.writes.length,0)
 }
})
test('do not enable after drift, lock or bad readback',async()=>{
 for(const fault of ['drift','lock','readback']){
  const m=mock({40:0})
  await assert.rejects(control({...command,action:'hold',valid:()=>fault!=='lock'||!m.writes.length},m.read,async b=>{
   await m.send(b)
   if(fault==='drift')m.motors[0][56]+=10
   if(fault==='readback')m.motors[0][42]=0
  }))
  assert.equal(m.writes.length,1)
 }
})
test('missing write ACK ends session without retry',async()=>{
 let c,writes=0,closed=false
 const m=mock()
 const port={open:async()=>{},close:async()=>closed=true,
 readable:new ReadableStream({start(x){c=x}}),
 writable:new WritableStream({write(a){
  if(a[4]===3){writes++;return}
  const b=reply(a[2],m.regs[a[5]])
  if(a[6]===1){b[3]=3;b.splice(6,1);b[6]=(b[6]+1)&255}
  c.enqueue(b)
 }})}
 await assert.rejects(mirror(port,new AbortController().signal,()=>{},()=>command),/Mất phản hồi/)
 assert.equal(writes,1)
 assert.ok(closed)
})
test('fragment, wrong id, checksum, error and range',()=>{
 const a=[...reply(2,55),...reply(1,200)]
 a[15]^=1
 for(const b of reply(1,2157).slice(0,7)){a.push(b);assert.equal(decode(a,1),undefined)}
 a.push(reply(1,2157)[7]);assert.equal(decode(a,1),2157)
 assert.throws(()=>decode(reply(1,1,2),1))
 assert.throws(()=>decode(reply(1,4096),1))
})
test('extreme reference round trip and no wrap',()=>{
 assert.equal(angle(2048,2048,1),0)
 assert.equal(angle(2560,2048,-1),-45)
 assert.ok(angle(0,4095,1)<-359)
 for(let i=0;i<6;i++)for(const sign of [1,-1]){
  const deg=reference(i,-90,90),zero=origin(2000,deg,sign)
  assert.equal(deg,i===3?-90:90)
  assert.equal(angle(2000,zero,sign),deg)
  assert.equal(targetOf({...command,deg,sign,zero}),2000)
 }
})
for(const fault of ['timeout','unplug','model','slow'])test(fault,async()=>{
 let c,closed=false,frames=0
 const port={open:async()=>{},close:async()=>closed=true,
 readable:new ReadableStream({start(x){c=x}}),
 writable:new WritableStream({async write(a){
 const id=a[2]
 if(a[5]===3)return c.enqueue(reply(id,fault==='model'?1:777))
 if(id===4&&fault==='timeout')return
 if(id===4&&fault==='unplug')return c.close()
 if(fault==='slow')await new Promise(r=>setTimeout(r,60))
 c.enqueue(reply(id,2000))
 }})}
 await assert.rejects(mirror(port,new AbortController().signal,()=>frames++),/Mất phản hồi|Đã ngắt|Sai model|quá trễ/)
 assert.ok(closed);assert.equal(frames,0)
})
