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
  if(r[40]&&!r.stuck)r[56]=r[42]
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
 assert.ok(await page.isDisabled('#driveOn'))
 await page.click('#manual')
 await page.waitForFunction(()=>document.querySelector('#mode').textContent.includes('Thủ công'))
 await page.click('#cal button')
 await page.click('#capture')
 await page.waitForFunction(()=>!document.querySelector('#driveOn').disabled)
 assert.ok(+await inputs.nth(3).inputValue()<=-94.9)
 assert.ok(+await inputs.nth(5).inputValue()>=99.9)
 assert.ok(await page.evaluate(()=>sent.every(x=>x[4]===2)))
 await page.click('#driveOn')
 await page.waitForFunction(()=>!document.querySelector('article input').disabled)
 assert.ok(await page.evaluate(()=>[1,2,3,4,5,6].every(i=>window['servo'+i][40]===1&&window['servo'+i][42]===2048+i*50)))
 await page.screenshot({path:'test-results/control.png'})
 await inputs.last().fill('80')
 await page.waitForFunction(()=>Math.abs(servo6[56]-2120)<=1)
 await inputs.nth(3).fill('-85')
 await inputs.nth(3).press('Enter')
 await page.waitForFunction(()=>Math.abs(servo4[56]-2362)<=1)
 const slider=page.locator('article input[type=range]').first()
 const box=await slider.boundingBox()
 await page.mouse.move(box.x+box.width-9,box.y+box.height/2)
 await page.mouse.down()
 await page.mouse.move(box.x+box.width*.88,box.y+box.height/2,{steps:4})
 await page.waitForFunction(()=>servo1[56]<2098)
 await page.mouse.move(box.x+box.width*.96,box.y+box.height/2,{steps:3})
 await page.mouse.up()
 const desired=2098+Math.round((Number(await slider.inputValue())-110)*4096/360)
 await page.waitForFunction(d=>Math.abs(servo1[56]-d)<=2,desired)
 assert.ok(await page.evaluate(()=>[2,3,5].every(i=>window['servo'+i][56]===2048+i*50)))
 await inputs.first().fill('0')
 await inputs.first().press('Enter')
 await page.click('#manual')
 await page.waitForFunction(()=>document.querySelector('#mode').textContent.includes('Thủ công'))
 assert.ok(await page.evaluate(()=>[1,2,3,4,5,6].every(i=>window['servo'+i][40]===0)))
 assert.ok(await inputs.first().isDisabled())
 assert.ok(await page.evaluate(()=>sent.filter(x=>x[4]===3&&x[5]===40).length===12))
 await page.evaluate(()=>{servo2[56]-=114})
 await page.waitForFunction(()=>Math.abs(+document.querySelectorAll('article input[type=number]')[1].value-90)<.2)
 await page.click('#driveOn')
 await page.waitForFunction(()=>!document.querySelector('article input').disabled)
 assert.equal(await page.evaluate(()=>servo2[42]),2034)
 await page.evaluate(()=>{servo2.stuck=true})
 await inputs.nth(1).fill('60')
 await inputs.nth(1).press('Enter')
 await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('chưa tiến'))
 assert.ok(await inputs.first().isDisabled())
 assert.ok(await page.evaluate(()=>servo2[40]===1&&servo2[42]===2034-48))
 await page.click('#manual')
 await page.waitForFunction(()=>document.querySelector('#mode').textContent.includes('Thủ công'))
 await page.click('#connect')
 await page.waitForFunction(()=>window.closedPort)
 assert.ok(await page.isHidden('#drive'))
 await page.setViewportSize({width:390,height:820})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390))
 console.log('OK Chrome: calibration, hold six, numeric & Enter, live drag + reverse, release six, mirror, stall, disconnect, mobile width')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
