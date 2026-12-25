import * as T from 'three'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {angle,mirror,origin,reference,targetOf} from './bus.mjs'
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
 let frame,session,last,stamp=0,mode='read',transition,epoch=0
 const targets=new Map()
 const descriptions=['Đế ↻ từ trên','Vai gập xuống','Khuỷu gấp','Cổ tay ngửa','Cổ tay ↻ từ kẹp','Kẹp mở']
 const driving=()=>mode==='hold'&&!transition
 const message=text=>$('result').textContent=text
 const rows=keys.map((key,i)=>{
  const {min,max,child,axis}=joints[key]
  const el=document.createElement('article'),cal=document.createElement('div')
  el.innerHTML='<div class="axis"><small>0'+(i+1)+'</small>'+names[i]+'<output></output><input type="number">°</div><input type="range">'
  cal.innerHTML='<span>'+(i+1)+' '+descriptions[i]+'</span><output></output><label><input type="checkbox">Đảo</label><button>Lấy</button>'
  $('joints').append(el);$('cal').append(cal)
  const [n,s]=el.querySelectorAll('input'),d=cal.querySelector('input'),capture=cal.querySelector('button')
  const ref=reference(i,min,max)
  const row={n,s,d,capture,min,max,ref,out:cal.querySelector('output'),actual:el.querySelector('output'),anchor:null,
   get sign(){return d.checked?-1:1},
   get zero(){return this.anchor===null?2048:origin(this.anchor,ref,this.sign)},
   set(value,editing=false){
    const a=Math.max(min,Math.min(max,value))
    s.value=a.toFixed(1)
    if(!editing)n.value=Number(s.value).toFixed(1)
    child.quaternion.setFromAxisAngle(axis,a*Math.PI/180)
   }}
  capture.setAttribute('aria-label','Lấy mốc '+names[i])
  capture.onclick=()=>record([i])
  d.onchange=()=>{if(frame){apply();refresh()}}
  for(const input of [n,s]){
   Object.assign(input,{min:min.toFixed(1),max:max.toFixed(1),step:.1})
   input.setAttribute('aria-label',names[i]+(input===n?' (độ)':''))
  }
  function submit(value){
   clearTimeout(row.timer)
   if(frame&&!driving())return
   if(!Number.isFinite(value)||value<+n.min||value>+n.max){
    if(frame)message('ID '+(i+1)+' · Nhập '+n.min+' đến '+n.max+'°')
    return
   }
   if(!frame){row.set(value);draw();return}
   const deg=value===+n.min?min:value===+n.max?max:value
   const cmd={action:'track',id:i+1,min,max,deg,sign:row.sign,zero:row.zero}
   targets.delete(i)
   try{targetOf(cmd)}catch(e){row.set(angle(frame[i],row.zero,row.sign));draw();message(e.message);return}
   row.set(deg);draw()
   targets.set(i,{...cmd,best:Infinity,progress:performance.now()})
   message('ID '+(i+1)+' · Đích '+value.toFixed(1)+'°')
  }
  s.oninput=()=>submit(+s.value)
  n.oninput=()=>{
   clearTimeout(row.timer)
   if(!frame){if(n.value!==''){row.set(+n.value,true);draw()}return}
   if(!driving())return
   targets.delete(i)
   const version=epoch
   row.timer=setTimeout(()=>{if(version===epoch&&driving()&&n.value!=='')submit(+n.value)},400)
  }
  n.onchange=()=>{
   if(!frame){row.set(+n.value);draw()}
   else if(n.value!=='')submit(+n.value)
   else n.value=Number(s.value).toFixed(1)
  }
  n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
  row.set(0)
  return row
 })
 function record(indices){
  if(!frame||driving()||transition)return
  if(performance.now()-stamp>350)return message('Mẫu đã cũ. Chờ dữ liệu mới rồi lấy lại mốc.')
  for(const i of indices)rows[i].anchor=frame[i]
  apply();refresh()
  message('Đã lấy '+rows.filter(r=>r.anchor!==null).length+'/6 mốc. Kiểm tra chiều và góc đo.')
 }
 $('capture').onclick=()=>record(rows.map((_,i)=>i))
 function refresh(){
  const active=driving(),busy=!!transition
  $('drive').hidden=!frame
  $('drive').classList.toggle('active',active)
  $('manual').disabled=busy
  const invalid=rows.filter(r=>r.anchor!==null&&(r.zero<0||r.zero>4095))
  $('driveOn').disabled=busy||active||invalid.length>0||rows.some(r=>r.anchor===null)
  $('problem').textContent=invalid.length?'Kiểm tra mốc hoặc Đảo tại ID '+invalid.map(r=>rows.indexOf(r)+1).join(', '):''
  $('pause').hidden=!active
  $('capture').disabled=busy||active
  $('reset').disabled=!!session
  for(const r of rows){
   r.d.disabled=r.capture.disabled=busy||active
   r.n.disabled=r.s.disabled=!!session&&!active
  }
 }
 function cancel(){
  epoch++;targets.clear()
  for(const r of rows)clearTimeout(r.timer)
 }
 function pause(text){
  cancel();transition=null;mode='read'
  message(text);refresh()
  if(frame)apply()
 }
 $('pause').onclick=()=>pause('Đã dừng gửi. Đích đã ghi và torque vẫn có hiệu lực.')
 function change(action){
  if(!frame||transition||document.hidden)return
  const hold=action==='hold'
  cancel()
  if(!confirm(hold?'Giữ cả 6 khớp tại vị trí hiện tại? Đỡ tay, kiểm tra mốc, chiều và khoảng trống. Sau đó kéo thanh trượt sẽ chạy tay thật.':'Thả toàn bộ 6 khớp? Đỡ tay và tải trước khi tiếp tục để tránh rơi.'))return
  const version=epoch,until=performance.now()+4000
  mode='read'
  message(hold?'Đang bật giữ từng ID…':'Đang thả từng ID…')
  transition={action,valid:()=>version===epoch&&!document.hidden&&performance.now()<until,
   done(info,failed){
    if(version!==epoch)return
    if(failed)return pause(info)
    transition=null;mode=action
    $('calibration').open=!hold
    message(info+(hold?' · Kéo thanh trượt hoặc nhập góc. Số xanh là góc đo.':' · Di chuyển bằng tay.'))
    refresh();apply(true)
   }}
  refresh()
 }
 $('manual').onclick=()=>change('release')
 $('driveOn').onclick=()=>change('hold')
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('Đã ẩn trang. Kiểm tra torque và trạng thái thực.')})
 window.addEventListener('pagehide',()=>pause('Đã dừng gửi.'))
 function take(){
  if(transition)return transition
  if(!driving()||!targets.size)return
  const [i,cmd]=targets.entries().next().value
  const version=epoch
  const current=()=>version===epoch&&targets.get(i)===cmd&&driving()&&!document.hidden
  if(performance.now()-cmd.progress>1200){
   pause('ID '+cmd.id+' chưa tiến tới đích. Dừng gửi, kiểm tra tay thật.')
   return
  }
  return {...cmd,valid:()=>current()&&performance.now()-stamp<350,
   done(info,failed){
    if(!current())return
    if(failed)return pause('Dừng gửi · '+info)
    if(!info)return
    targets.delete(i)
    const distance=Math.abs(info.dest-info.pos)
    if(distance<=2){message('ID '+cmd.id+' · Đã tới đích');return}
    if(distance<cmd.best){cmd.best=distance;cmd.progress=performance.now()}
    targets.set(i,cmd)
   }}
 }
 function apply(force=false){
  const clipped=[]
  rows.forEach((r,i)=>{
   const value=angle(frame[i],r.zero,r.sign)
   r.out.textContent=frame[i]+' / '+(r.anchor??'—')
   r.actual.textContent=driving()?value.toFixed(1)+'°':''
   if(!driving()||force)r.set(value)
   if(value<r.min-.09||value>r.max+.09)clipped.push(i+1)
  })
  $('mode').textContent='Trực tiếp · '+(driving()?'Điều khiển':mode==='release'?'Thủ công':'Chỉ đọc')
  $('status').textContent=last.toFixed(0)+' ms / 6 ID · '+(clipped.length?'Ngoài URDF tại ID '+clipped.join(', '):'Ngắt COM không thả torque hay hủy đích đã ghi.')
  draw()
 }
 $('reset').onclick=()=>{rows.forEach(r=>r.set(0));draw()}
 function lock(on){
  $('connect').textContent=on?'Ngắt COM':'Chọn cổng COM'
  $('mode').textContent=on?'Đang kiểm tra 6 ID':'Mô phỏng'
  refresh()
 }
 lock(false);draw()
 const btn=$('connect')
 if(!navigator.serial){$('status').textContent='Mở bằng Chrome hoặc Edge trên máy tính để chọn COM.';return}
 btn.disabled=false
 btn.onclick=async()=>{
  if(session){pause('Đang ngắt COM');session.abort();btn.disabled=true;return}
  btn.disabled=true
  let port
  try{port=await navigator.serial.requestPort()}
  catch(e){$('status').textContent=e.name==='NotFoundError'?'Đã hủy chọn cổng.':e.message;btn.disabled=false;return}
  session=new AbortController()
  lock(true);btn.disabled=false
  $('status').textContent='Đang đọc model và vị trí…'
  try{
   await mirror(port,session.signal,(values,ms)=>{
    frame=values;last=ms;stamp=performance.now()
    if($('drive').hidden)refresh()
    apply()
   },take)
  }catch(e){$('status').textContent='Dừng COM · '+e.message}
  finally{
   if(session.signal.aborted)$('status').textContent='Đã ngắt COM. Kiểm tra tay thật và torque.'
   if(frame)$('status').textContent+=' Mô hình hiển thị mẫu cuối, không còn đồng bộ.'
   frame=null;session=null;lock(false);btn.disabled=false
   rows.forEach(r=>{r.anchor=null;r.d.checked=false;r.out.value='—';r.actual.textContent=''})
   $('calibration').open=true
   pause('')
  }
 }
}
init().catch(e=>{$('mode').textContent='Không tải được mô hình';$('status').textContent=e.message;console.error(e)})
