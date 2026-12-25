import {request,decode,angle,mirror,control} from './bus.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const reply=(id,v,e=0)=>[255,255,id,4,e,v&255,v>>8,~(id+4+e+(v&255)+(v>>8))&255]
test('allow listed reads only',()=>{
 assert.deepEqual([...request(1)],[255,255,1,4,2,56,2,190])
 assert.throws(()=>request(7))
 assert.throws(()=>request(2,41))
 assert.equal(request(2,40)[6],1)
})
const command={id:2,zero:2048,sign:1,min:-90,max:90,action:'plus',valid:()=>true}
function mock(values={}){
 const regs={3:777,9:0,11:4095,33:0,40:1,42:2048,56:2048,...values}
 const writes=[]
 const read=async(id,a)=>regs[a]
 const send=async bytes=>{
  assert.equal(bytes[2],2)
  assert.equal(bytes.slice(2).reduce((x,y)=>x+y)&255,255)
  writes.push([...bytes.slice(4,-1)])
  if(bytes[5]===41)regs[42]=bytes[7]+256*bytes[8]
  else regs[40]=bytes[6]
 }
 return {writes,regs,read,send}
}
test('step and reverse direction, bounded speed',async()=>{
 for(const [action,sign,v] of [['plus',1,2071],['minus',1,2025],['plus',-1,2025]]){
  const m=mock()
  await control({...command,action,sign},m.read,m.send)
  assert.deepEqual(m.writes,[[3,41,50,v&255,v>>8,0,0,100,0]])
 }
})
test('replace stale goal before enabling torque, release separately',async()=>{
 const m=mock({40:0,42:400})
 await control({...command,action:'hold'},m.read,m.send)
 await control({...command,action:'release'},m.read,m.send)
 assert.deepEqual(m.writes,[[3,41,50,0,8,0,0,100,0],[3,40,1],[3,40,0]])
})
test('reject unsafe states before writing',async()=>{
 for(const regs of [{3:0},{33:1},{40:0},{40:2},{9:2100},{11:2050},{42:2200}]){
  const m=mock(regs)
  await assert.rejects(control(command,m.read,m.send))
  assert.equal(m.writes.length,0)
 }
 for(const opts of [{max:1},{sign:0},{zero:NaN},{id:7},{valid:()=>false}]){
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
   if(fault==='drift')m.regs[56]+=10
   if(fault==='readback')m.regs[42]=0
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
test('zero, sign and wrap',()=>{
 assert.equal(angle(2048,2048,1),0)
 assert.equal(angle(2560,2048,-1),-45)
 assert.equal(angle(0,4095,1),360/4096)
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
