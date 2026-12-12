/* LOCALPLAN © 2026 project team. All rights reserved. */
// Perspective ray / plane editing. UI Z is the world up axis (internal Y).
let edit3D=null,editAxis='plane';
function editRay(e){let p=cadPoint(e),C=cameraActual(),f=norm(sub(C.target,C.eye)),r=norm(cross(f,up)),v=cross(r,f);return {O:C.eye,D:norm(add(f,add(mul(r,(p.x-600)/cam.fov),mul(v,(380-p.y)/cam.fov))))}}
function editPlane(e,y){let {O,D}=editRay(e);if(Math.abs(D[1])<.025)return null;let t=(y-O[1])/D[1];return t>0?add(O,mul(D,t)):null}
function editAxisPoint(e,u){let {O,D}=editRay(e),dx=O[0]-u.x,dz=O[2]-u.z,k=D[0]**2+D[2]**2;if(k<.001)return null;let t=-(dx*D[0]+dz*D[2])/k;return O[1]+D[1]*t}
function editSnap(n,step){return fmt(snap?Math.round(n/step)*step:n)}
function editClamp(v,a,b){return Math.max(a,Math.min(b,v))}
const editStage=$('stage');editStage.addEventListener('pointerdown',e=>{if(view!=='3d'||cam.mode==='follow'||!e.target.closest('#scene'))return;if(e.button!==0&&e.button!==1&&e.button!==2)return;let handle=e.target.closest('[data-gizmo]'),u=handle?s.units.find(v=>v.id===selected):s.units.find(v=>v.id===pickModel(e));let pan=e.button===1||e.button===2||cadSpace||e.shiftKey;if(!pan&&!u)return;e.stopImmediatePropagation();e.preventDefault();if(pan){edit3D={id:e.pointerId,mode:'pan',x:e.clientX,y:e.clientY,camera:copy(cam)};}else{selected=u.id;let mode=handle?.dataset.gizmo||editAxis;if(SIM.active||u.locked){render();if(u.locked)toast('物件已固定，請先解除固定');else toast('請先停止運作');return}let h=u.baseY||0;edit3D={id:e.pointerId,mode,unit:u.id,x:e.clientX,y:e.clientY,old:[u.x,h,u.z],before:copy(s),baseline:copy(baseline),hit:mode==='vertical'?editAxisPoint(e,u):editPlane(e,h),changed:false};renderScene()}cadSVG.setPointerCapture(e.pointerId);cadSVG.style.cursor=pan?'grabbing':'move'},true);
editStage.addEventListener('pointermove',e=>{let d=edit3D;if(!d||d.id!==e.pointerId)return;e.stopImmediatePropagation();let dx=e.clientX-d.x,dy=e.clientY-d.y;if(d.mode==='pan'){let C=getCam(),r=norm(cross(norm(sub(C.target,C.eye)),up)),k=cam.dist/(cam.fov*cadScale());cam.targetX=d.camera.targetX-dx*r[0]*k+dy*Math.sin(cam.yaw)*k;cam.targetZ=d.camera.targetZ-dx*r[2]*k+dy*Math.cos(cam.yaw)*k;renderScene();return}let u=s.units.find(v=>v.id===d.unit);if(!u||Math.hypot(dx,dy)<3&&!d.changed)return;let [x,y,z]=d.old;if(d.mode==='vertical'){let v=editAxisPoint(e,u);if(v!==null&&d.hit!==null)y=editClamp(editSnap(y+v-d.hit,.05),0,10);else y=editClamp(editSnap(y-dy*cam.dist/(cam.fov*cadScale()),.05),0,10)}else{let hit=editPlane(e,d.old[1]);if(hit&&d.hit){x+=hit[0]-d.hit[0];z+=hit[2]-d.hit[2]}else{let k=cam.dist/(cam.fov*cadScale());x+=-dx*Math.cos(cam.yaw)*k-dy*Math.sin(cam.yaw)*k;z+=dx*Math.sin(cam.yaw)*k-dy*Math.cos(cam.yaw)*k}let [w,l]=size(u);x=editClamp(editSnap(x,grid),w/2,s.W-w/2);z=editClamp(editSnap(z,grid),l/2,s.D-l/2)}if(x===u.x&&z===u.z&&y===(u.baseY||0))return;d.changed=true;u.x=fmt(x);u.z=fmt(z);u.baseY=fmt(y);renderScene()},true);
function editFinish(cancelled){
  const d=edit3D;if(!d)return;edit3D=null;
  if(cancelled){
    if(d.mode==='pan')cam=copy(d.camera);
    else if(d.before){if(typeof conAssign==='function')conAssign(d.before);else s=copy(d.before);if(typeof CON!=='undefined'){CON.accepted=copy(s);CON.sceneRef=s}}
  }else if(d.before&&JSON.stringify(s)!==JSON.stringify(d.before)){
    // Commit once, only after a successful gesture. Rejected/cancelled movement
    // must neither consume a prior undo entry nor evict one at the history cap.
    history.push({s:d.before,baseline:d.baseline,cam:copy(cam),view});if(history.length>80)history.shift();
  }
  try{cadSVG.releasePointerCapture(d.id)}catch{}
  cadSVG.style.cursor='';render();
}
for(let ev of ['pointerup','pointercancel','lostpointercapture'])editStage.addEventListener(ev,e=>{if(!edit3D||edit3D.id!==e.pointerId)return;e.stopImmediatePropagation();editFinish(ev!=='pointerup')},true);
editStage.addEventListener('contextmenu',e=>{if(view==='3d'&&cam.mode==='orbit')e.preventDefault()});
const editRenderScene=renderScene;renderScene=function(){editRenderScene();if(view!=='3d'||cam.mode==='follow'||SIM.active)return;let u=s.units.find(v=>v.id===selected);if(!u||u.locked||!architectureVisible(u))return;let h=u.baseY||0,origin=glProject(u.x,h+u.h,u.z),top=glProject(u.x,h+u.h+1,u.z);if(!origin||!top)return;let dx=top[0]-origin[0],dy=top[1]-origin[1],len=Math.hypot(dx,dy);if(len<.5)return;let x=origin[0]+dx/len*55/zoom,y=origin[1]+dy/len*55/zoom,rr=9/zoom;$('scene').insertAdjacentHTML('beforeend',`<g data-gizmo="vertical" style="cursor:ns-resize" aria-label="拖曳設備以調整離地高度"><path d="M${origin[0]} ${origin[1]}L${x} ${y}" stroke="#147c91" stroke-width="3" vector-effect="non-scaling-stroke"/><circle cx="${x}" cy="${y}" r="${rr}" fill="#147c91" stroke="white" stroke-width="1.4"/><text x="${x}" y="${y+3/zoom}" fill="white" text-anchor="middle" font-size="${10/zoom}" pointer-events="none">Z</text></g>`) };
const editViewTools=renderViewTools;renderViewTools=function(){editViewTools();if(view!=='3d'||cam.mode==='follow')return;for(let [id,label,mode] of [['editPlane','平面移動','plane'],['editHeight','離地移動','vertical']]){let b=document.createElement('button');b.id=id;b.textContent=label;b.className=editAxis===mode?'on':'';b.onclick=()=>{editAxis=mode;render()};$('viewtools').append(b)}};
const editRender=render;render=function(){editRender();if(view==='3d'&&cam.mode==='orbit'){$('hint').textContent='3D：左鍵拖曳物件 · 空白旋轉 · 中鍵／Shift 拖曳平移 · Z 控制點調離地高度';let b=$('cameraBox');let t=b.querySelector('.muted');if(t)t.textContent='拖曳物件移動；空白旋轉；中鍵平移'}if(selected){let u=s.units.find(v=>v.id===selected);if(u){if(u.locked)for(let id of ['px','pz','py'])if($(id))$(id).disabled=true;let el=$('inspector');if(el&&!el.hidden&&u.model==='window'){let p=document.createElement('p');p.className='muted';p.textContent=`窗底 Z = ${fmt(u.baseY||0)} m；窗頂 Z = ${fmt((u.baseY||0)+u.h)} m`;el.append(p)}}}};

// A cancelled 3D edit restores all followers as well as the selected equipment.
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!edit3D)return;e.preventDefault();e.stopImmediatePropagation();editFinish(true)},true);
window.addEventListener('blur',()=>{if(edit3D)editFinish(true)});
