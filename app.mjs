import * as T from 'three'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {angle,mirror} from './bus.mjs'
const $=id=>document.getElementById(id)
const names=['Xoay đế','Nâng vai','Gập khuỷu','Gập cổ tay','Xoay cổ tay','Kẹp']
const keys=['shoulder_pan','shoulder_lift','elbow_flex','wrist_flex','wrist_roll','gripper']
const xyz=s=>s.split(/\s+/).map(Number)
function place(obj,node){
 const o=node.querySelector('origin'),[r,p,y]=xyz(o.getAttribute('rpy'))
 obj.position.set(...xyz(o.getAttribute('xyz')))
 obj.rotation.set(r,p,y,'ZYX')
 return obj
}
async function init(){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.005,10)
 cam.up.set(0,0,1)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 const area=$('view')
 area.append(renderer.domElement)
 const controls=new OrbitControls(cam,renderer.domElement)
 controls.minDistance=.15;controls.maxDistance=2.5
 function draw(){renderer.render(scene,cam)}
 controls.addEventListener('change',draw)
 function camera(x,y,z){
  controls.target.set(.13,0,.17)
  cam.position.set(x+.13,y,z+.17)
  controls.update();draw()
 }
 $('home').onclick=()=>camera(.57,-.88,.45)
 $('side').onclick=()=>camera(0,-1,0)
 $('top').onclick=()=>camera(0,-.001,1.2)
 $('home').click()
 new ResizeObserver(()=>{
  const w=area.clientWidth,h=area.clientHeight
  renderer.setSize(w,h);cam.aspect=w/h
  cam.fov=2*Math.atan(.305/Math.min(1,cam.aspect))*180/Math.PI
  cam.updateProjectionMatrix();draw()
 }).observe(area)
 const grid=new T.GridHelper(2,40,0x9aadb9,0xcad5dc)
 grid.rotation.x=Math.PI/2;grid.position.z=-.001
 scene.add(grid,new T.HemisphereLight(0xffffff,0xc6cede,1.85))
 const sun=new T.DirectionalLight(0xfff8ed,2.25)
 sun.position.set(2,-3,5);scene.add(sun)
 const rim=new T.DirectionalLight(0xe2f4ff,1.1)
 rim.position.set(-2,3,1);scene.add(rim)
 const xml=new DOMParser().parseFromString(await (await fetch('robot.urdf')).text(),'application/xml')
 const links={},loader=new STLLoader(),cache={},pending=[]
 for(const link of xml.querySelectorAll('robot > link')){
  const group=links[link.getAttribute('name')]=new T.Group()
  for(const v of link.querySelectorAll('visual')){
   const path=v.querySelector('mesh').getAttribute('filename')
   const black=v.querySelector('material').getAttribute('name')==='sts3215'
   cache[path]??=loader.loadAsync(path)
   pending.push(cache[path].then(g=>group.add(place(new T.Mesh(g,new T.MeshStandardMaterial({color:black?0x273342:0xffb313,roughness:.52})),v))))
  }
 }
 const joints={}
 for(const j of xml.querySelectorAll('robot > joint')){
  const origin=place(new T.Group(),j),child=links[j.querySelector('child').getAttribute('link')]
  links[j.querySelector('parent').getAttribute('link')].add(origin)
  origin.add(child)
  if(j.getAttribute('type')==='fixed')continue
  const limit=j.querySelector('limit')
  joints[j.getAttribute('name')]={child,axis:new T.Vector3(...xyz(j.querySelector('axis').getAttribute('xyz'))),min:+limit.getAttribute('lower')*180/Math.PI,max:+limit.getAttribute('upper')*180/Math.PI}
 }
 await Promise.all(pending)
 scene.add(links.base_link)
 let frame,session,last
 const rows=keys.map((key,i)=>{
  const {min,max,child,axis}=joints[key]
  const el=document.createElement('article'),cal=document.createElement('label')
  el.innerHTML='<div class="axis"><small>0'+(i+1)+'</small>'+names[i]+'<input type="number">°</div><input type="range">'
  cal.innerHTML='ID '+(i+1)+' <output>—</output><input type="number" min="0" max="4095" value="2048"><input type="checkbox">Đảo'
  $('joints').append(el);$('cal').append(cal)
  const [n,s]=el.querySelectorAll('input'),[z,d]=cal.querySelectorAll('input')
  function set(value,editing=false){
   const a=Math.max(min,Math.min(max,value))
   s.value=a.toFixed(1)
   if(!editing)n.value=a.toFixed(1)
   child.quaternion.setFromAxisAngle(axis,a*Math.PI/180)
   return Math.abs(a-value)>.01
  }
  for(const input of [n,s]){
   Object.assign(input,{min:Math.ceil(min*10)/10,max:Math.floor(max*10)/10,step:.1})
   input.setAttribute('aria-label',names[i]+(input===n?' (độ)':''))
   input.oninput=()=>{if(input.value!==''){set(+input.value,input===n);draw()}}
   input.onchange=()=>{set(+input.value);draw()}
   input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
  }
  z.onchange=d.onchange=()=>{z.value=Math.max(0,Math.min(4095,Math.round(+z.value)));if(frame)apply()}
  set(0)
  return {set,n,s,z,d,min,max,out:cal.querySelector('output')}
 })
 let armed=false,pendingCommand=null,epoch=0,busy=false
 const buttons=[...document.querySelectorAll('[data-action]')]
 names.forEach((name,i)=>$('axis').add(new Option('ID '+(i+1)+' · '+name,i)))
 function refresh(){
  $('drive').hidden=!frame
  $('drive').classList.toggle('active',armed)
  $('panel').hidden=!armed
  $('unlock').textContent=armed?'Khóa gửi lệnh':'Mở khóa điều khiển tay thật'
  $('unlock').disabled=busy&&!armed
  $('axis').disabled=busy
  for(const b of buttons)b.disabled=!armed||busy
  for(const r of rows)r.z.disabled=r.d.disabled=armed||busy
  $('capture').disabled=!frame||armed||busy
 }
 function disarm(msg){
  epoch++
  armed=false
  if(pendingCommand){pendingCommand=null;busy=false}
  $('result').textContent=msg
  refresh()
 }
 $('unlock').onclick=()=>{
   if(armed)return disarm('Đã khóa lệnh mới. Kiểm tra torque trên tay thật.')
  if(!frame||busy||!session||session.signal.aborted)return
  if(!confirm('Tay thật có thể chuyển động. Đã kiểm tra ID, mốc 0°, chiều quay, khoảng trống và có thể ngắt nguồn khi cần?'))return
  armed=true
  $('result').textContent='Chọn đúng ID trước khi gửi.'
  refresh()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)disarm('Đã khóa khi ẩn trang.')})
 window.addEventListener('pagehide',()=>disarm('Đã khóa.'))
 for(const b of buttons){
  b.onkeydown=e=>{if(e.repeat)e.preventDefault()}
  b.onclick=()=>{
   if(!armed||busy||!frame||document.hidden)return
   const i=+$('axis').value,id=i+1,action=b.dataset.action
   const {min,max,z,d}=rows[i],stamp=epoch
   if(['release','hold'].includes(action)&&!confirm('ID '+id+' · '+names[i]+' — '+b.textContent+'? Đỡ tay để tránh rơi hoặc giật.'))return
   const expires=performance.now()+600
   busy=true
   $('result').textContent='Đang kiểm tra ID '+id+'…'
   pendingCommand={id,action,min,max,zero:+z.value,sign:d.checked?-1:1,
    valid:()=>armed&&stamp===epoch&&!document.hidden&&!session?.signal.aborted&&performance.now()<expires,
    done(msg,failed){
     busy=false
     const info='ID '+id+' · '+msg
     if(failed||stamp!==epoch)disarm('Đã khóa. '+info)
     else{$('result').textContent=info;refresh()}
    }}
   refresh()
  }
 }
 function apply(){
  const clipped=[]
  rows.forEach(({set,z,d,out},i)=>{
   out.value=frame[i]
   if(set(angle(frame[i],+z.value,d.checked?-1:1)))clipped.push(i+1)
  })
  $('status').textContent=(armed?'Điều khiển':'Chỉ đọc')+' · '+last.toFixed(0)+' ms / 6 ID · '+(clipped.length?'Chạm giới hạn URDF tại ID '+clipped.join(', '):'Kiểm tra mốc và chiều quay trước khi so khớp.')
  draw()
 }
 $('capture').disabled=true
 $('capture').onclick=()=>{if(frame){rows.forEach((r,i)=>r.z.value=frame[i]);apply()}}
 $('reset').onclick=()=>{rows.forEach(r=>r.set(0));draw()}
 function lock(on){
  for(const r of rows)r.s.disabled=r.n.disabled=on
  $('reset').disabled=on
  $('connect').textContent=on?'Ngắt COM':'Chọn cổng COM'
  $('mode').textContent=on?'Đang kiểm tra 6 ID':'Nhập thủ công'
 }
 lock(false);draw()
 const btn=$('connect')
 if(!navigator.serial){$('status').textContent='Mở bằng Chrome hoặc Edge trên máy tính để chọn COM.';return}
 btn.disabled=false
 btn.onclick=async()=>{
  if(session){disarm('Đang ngắt COM');session.abort();btn.disabled=true;return}
  btn.disabled=true
  let port
  try{port=await navigator.serial.requestPort()}
  catch(e){$('status').textContent=e.name==='NotFoundError'?'Đã hủy chọn cổng.':e.message;btn.disabled=false;return}
  session=new AbortController()
  lock(true);btn.disabled=false
  $('status').textContent='Đang đọc model và vị trí…'
  try{
   await mirror(port,session.signal,(values,ms)=>{
    frame=values;last=ms
    $('mode').textContent='Trực tiếp · COM'
    if($('drive').hidden)refresh()
    apply()
   },()=>{const cmd=pendingCommand;pendingCommand=null;return cmd})
  }catch(e){$('status').textContent='Dừng COM · '+e.message}
  finally{
   if(session.signal.aborted)$('status').textContent='Đã ngắt COM. Kiểm tra tay thật và torque.'
   if(frame)$('status').textContent+=' Mô hình hiển thị mẫu cuối, không còn đồng bộ.'
   frame=null;session=null;lock(false);btn.disabled=false
   busy=false;disarm('')
   rows.forEach(r=>r.out.value='—')
  }
 }
}
init().catch(e=>{$('mode').textContent='Không tải được mô hình';$('status').textContent=e.message;console.error(e)})
