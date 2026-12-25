import {request,decode,angle,mirror} from './bus.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const reply=(id,v,e=0)=>[255,255,id,4,e,v&255,v>>8,~(id+4+e+(v&255)+(v>>8))&255]
test('READ only',()=>{
 assert.deepEqual([...request(1)],[255,255,1,4,2,56,2,190])
 assert.throws(()=>request(7))
 assert.throws(()=>request(2,40))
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
