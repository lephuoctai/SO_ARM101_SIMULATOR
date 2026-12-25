const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1200,height:780}})
 page.setDefaultTimeout(8000)
 page.on('pageerror',console.error)
 await page.addInitScript(()=>{
 let c
 window.sent=[]
 const port={open:async()=>{},close:async()=>window.closedPort=true,
 readable:new ReadableStream({start(x){c=x}}),
 writable:new WritableStream({write(a){
 window.sent.push([...a])
 const id=a[2],addr=a[5],n=a[4]===3?0:a[6]
 const r=window['servo'+id]??={3:777,9:0,11:4095,33:0,40:0,42:1000,56:2048+id*50}
 if(!n){
  if(addr===41)r[42]=a[7]+256*a[8]
  if(addr===40)r[40]=a[6]
  if(r[40])r[56]=r[42]
 }
 const v=r[addr],b=[255,255,id,n+2,0,...[v&255,v>>8].slice(0,n)]
 b.push(~b.slice(2).reduce((a,b)=>a+b)&255)
 for(const x of b)c.enqueue(Uint8Array.of(x))
 }})}
 Object.defineProperty(navigator,'serial',{value:{requestPort:async()=>port}})
 })
 process.env.PORT='0'
 const {server}=await import('./server.mjs')
 if(!server.listening)await require('node:events').once(server,'listening')
 server.unref()
 await page.goto('http://127.0.0.1:'+server.address().port)
 await page.waitForSelector('article')
 const inputs=page.locator('article input[type=number]')
 assert.equal(await inputs.count(),6)
 await page.screenshot({path:'test-results/preview.png'})
 for(let i=0;i<6;i++){await inputs.nth(i).fill('20');await inputs.nth(i).blur();assert.equal(await inputs.nth(i).inputValue(),'20.0')}
 await page.click('#reset')
 assert.equal(await inputs.first().inputValue(),'0.0')
 await page.click('#connect')
 await page.waitForFunction(()=>document.querySelector('#mode').textContent.includes('Trực tiếp'))
 assert.equal(await inputs.last().inputValue(),'26.4')
 assert.ok(await inputs.first().isDisabled())
 assert.ok(await page.evaluate(()=>sent.every(x=>x[4]===2&&[3,56].includes(x[5]))))
 page.on('dialog',d=>d.accept())
 await page.click('#unlock')
 await page.selectOption('#axis','5')
 await page.click('[data-action=hold]')
 await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Đã bật giữ'))
 await page.click('[data-action=plus]')
 await page.waitForFunction(()=>document.querySelectorAll('article input[type=number]')[5].value==='28.4')
 await page.click('[data-action=release]')
 await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Đã thả'))
 await page.click('#unlock')
 assert.ok(await page.isHidden('#panel'))
 assert.deepEqual(await page.evaluate(()=>sent.filter(x=>x[4]===3).map(x=>[x[2],x[5],x[6]])),[[6,41,50],[6,40,1],[6,41,50],[6,40,0]])
 await page.click('#connect')
 await page.waitForFunction(()=>window.closedPort)
 assert.ok(await page.isHidden('#drive'))
 await page.setViewportSize({width:390,height:820})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390))
 console.log('OK Chrome: six inputs, read-only default, hold, step ID 6, release, lock, disconnect, mobile width')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
