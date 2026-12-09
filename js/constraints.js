/* LOCALPLAN © 2026 project team. All rights reserved. */
// Visual dimensions and a directed, acyclic reference constraint editor.
const CON={enabled:true,angleStep:15,drag:null,pickTarget:false,target:null,targetFor:null,sceneRef:null,accepted:null,lastError:'',draftTimer:0,draftKey:''};
function conSame(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function conAssign(next){const old=new Map(s.units.map(u=>[u.id,u]));for(const k of Object.keys(s))if(!(k in next))delete s[k];const units=next.units.map(q=>{const u=old.get(q.id);if(!u)return copy(q);for(const k of Object.keys(u))if(!(k in q))delete u[k];Object.assign(u,copy(q));return u});Object.assign(s,next,{units})}
function conError(message){if(CON.lastError!==message){CON.lastError=message;toast(message)}const e=$('conStatus');if(e)e.textContent=message}
function conEnforce(){
  if(!CON.accepted||CON.sceneRef!==s){LPConstraints.prune(s);try{const out=LPConstraints.solve(s);conAssign(out)}catch(e){conError(e.message)}CON.sceneRef=s;CON.accepted=copy(s);return true}
  if(conSame(s,CON.accepted))return true;
  LPConstraints.prune(s);
  try{conAssign(LPConstraints.solve(s,CON.accepted));CON.accepted=copy(s);CON.lastError='';return true}catch(e){conAssign(CON.accepted);if(!CON.drag&&!(typeof edit3D!=='undefined'&&edit3D)&&history.length&&conSame(history.at(-1).s,CON.accepted))history.pop();conError(e.message);return false}
}
function conDraft(){if(CON.drag||SIM.active||(typeof edit3D!=='undefined'&&edit3D))return;const key=JSON.stringify([s,baseline]);if(key===CON.draftKey)return;CON.draftKey=key;clearTimeout(CON.draftTimer);const payload=JSON.stringify({s,baseline,models,view,cam});CON.draftTimer=setTimeout(()=>{try{localStorage.setItem('localplan.constraintDraft.v1',payload)}catch{}},350)}
function conChange(fn){if(SIM.active){toast('請先停止運作');return false}const before=copy(s),oldBaseline=copy(baseline);fn();LPConstraints.prune(s);try{const solved=LPConstraints.solve(s,before);conAssign(solved);if(!conSame(before,s)){history.push({s:before,baseline:oldBaseline,cam:copy(cam),view});if(history.length>80)history.shift()}CON.accepted=copy(s);CON.sceneRef=s;CON.lastError='';render();return true}catch(e){conAssign(before);CON.accepted=copy(before);conError(e.message);render();return false}}
const conBaseValidate=validateScene;validateScene=function(p,ms){conBaseValidate(p,ms);LPConstraints.validate(p);const out=LPConstraints.solve(p);if(out.units.some((u,i)=>LPConstraints.differs(u,p.units[i])))throw Error('專案約束與設備位置不一致，請先在來源專案套用關係')};
const conBaseScene=renderScene;renderScene=function(){conEnforce();conBaseScene();conOverlay()};
const conBaseRender=render;render=function(){conEnforce();conBaseRender();conDraft();if(CON.enabled&&selected&&view!=='3d'&&!SIM.active&&!VIA.open)$('hint').textContent=CON.pickTarget?'點選要跟隨的參考物件；Esc 取消。':'拖曳方形調尺寸、圓形調角度；Shift 等比例、Alt 暫停角度吸附；Esc 取消。'};
const conBaseTools=tools;tools=function(){conBaseTools();const b=document.createElement('button');b.id='conToggle';b.className='tool '+(CON.enabled?'on':'');b.setAttribute('aria-pressed',CON.enabled);b.textContent='尺寸／約束';b.onclick=()=>{CON.enabled=!CON.enabled;CON.pickTarget=false;render()};$('tools').append(b)};
function conRelation(u){return (s.constraints||[]).find(c=>c.unit===u.id)}
function conLabel(c){const o={none:'',parallel:'保持平行',perpendicular:'保持垂直'}[c.orientation],p={none:'',alignX:'X 中心對齊',alignZ:'Y 中心對齊',left:'左側間距',right:'右側間距',north:'上側間距',south:'下側間距'}[c.position];return [o,p+(c.position!=='none'&&!c.position.startsWith('align')?' '+c.gap+' m':'')].filter(Boolean).join('、')}
const conBaseInspector=inspector;inspector=function(a){
  conBaseInspector(a);const u=s.units.find(v=>v.id===selected);if(!u)return;
  const el=$('inspector'),locks=u.dimensionLocks||{},relation=conRelation(u),target=CON.targetFor===u.id&&s.units.some(v=>v.id===CON.target&&v.id!==u.id)?CON.target:relation?.target||'',disabled=u.locked||SIM.active;
  const section=document.createElement('section');section.className='constraint-panel';section.id='constraintPanel';section.innerHTML=`<h3>圖上調整</h3><p class="con-help">方形控制長寬，圓形控制角度。固定關係後，參考物件移動時會一起調整。</p><div class="fieldgrid two"><label>角度 °<input id="conAngle" type="number" min="0" max="359.9" step="1" value="${fmt(LPGeometry.angle(u))}" ${disabled||locks.angle!==undefined||relation?.orientation!=='none'&&relation?'disabled':''}></label><label>角度吸附<select id="conAngleStep">${[0,15,45,90].map(v=>`<option value="${v}" ${CON.angleStep===v?'selected':''}>${v?v+'°':'自由旋轉'}</option>`).join('')}</select></label></div><div class="con-locks">${[['w','鎖定長度'],['d','鎖定寬度'],['angle','鎖定角度'],['ratio','保持比例']].map(([k,label])=>`<label><input type="checkbox" data-con-lock="${k}" ${locks[k]!==undefined?'checked':''} ${disabled?'disabled':''}>${label}</label>`).join('')}</div><details ${relation||CON.pickTarget?'open':''}><summary>與另一物件保持關係${relation?' · 已套用':''}</summary><label>參考物件<select id="conTarget" ${disabled?'disabled':''}><option value="">請選擇</option>${s.units.filter(v=>v.id!==u.id).map(v=>`<option value="${esc(v.id)}" ${v.id===target?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label><button id="conPick" ${disabled?'disabled':''}>${CON.pickTarget?'正在選取…':'從畫布選參考'}</button><div class="fieldgrid two"><label>方向<select id="conOrientation" ${disabled?'disabled':''}>${[['none','自由方向'],['parallel','平行'],['perpendicular','垂直']].map(([v,t])=>`<option value="${v}" ${relation?.orientation===v?'selected':''}>${t}</option>`).join('')}</select></label><label>位置<select id="conPosition" ${disabled?'disabled':''}>${[['none','自由位置'],['alignX','X 中心對齊'],['alignZ','Y 中心對齊'],['left','在參考物左側'],['right','在參考物右側'],['north','在參考物上側'],['south','在參考物下側']].map(([v,t])=>`<option value="${v}" ${relation?.position===v?'selected':''}>${t}</option>`).join('')}</select></label></div><label>邊緣間距 m<input id="conGap" type="number" min="0" max="40" step=".05" value="${relation?.gap||0}" ${disabled?'disabled':''}></label><p class="con-help">間距沿場地 X／Y 軸量測外緣；是配置假設，並非安全通道認證。</p><div class="row"><button id="conApply" class="primary" ${disabled?'disabled':''}>套用關係</button><button id="conRemove" ${!relation||SIM.active?'disabled':''}>解除關係</button></div></details><p id="conStatus" class="con-status" role="status">${relation?esc(conLabel(relation)):'尚未設定參考關係'}</p>`;
  el.children[1].after(section);
  $('conAngle').onchange=e=>{const v=Number(e.target.value);if(!Number.isFinite(v)){render();return}conChange(()=>{u.angle=LPGeometry.normalize(v);u.rot=Math.round(u.angle/90)%4})};
  $('conAngleStep').onchange=e=>{CON.angleStep=Number(e.target.value);renderScene()};
  section.querySelectorAll('[data-con-lock]').forEach(e=>e.onchange=()=>conChange(()=>{const k=e.dataset.conLock;u.dimensionLocks??={};if(e.checked)u.dimensionLocks[k]=k==='angle'?LPGeometry.angle(u):k==='ratio'?u.w/u.d:u[k];else delete u.dimensionLocks[k];if(!Object.keys(u.dimensionLocks).length)delete u.dimensionLocks}));
  $('conTarget').onchange=e=>{CON.target=e.target.value;CON.targetFor=u.id};
  $('conPick').onclick=()=>{CON.pickTarget=!CON.pickTarget;CON.enabled=true;cadHand=false;VIA.open=VIA.add=false;linking=false;render()};
  $('conApply').onclick=()=>{const c={unit:u.id,target:$('conTarget').value,orientation:$('conOrientation').value,position:$('conPosition').value,gap:Number($('conGap').value)};conChange(()=>{s.constraints=(s.constraints||[]).filter(q=>q.unit!==u.id);s.constraints.push(c);CON.pickTarget=false})};
  $('conRemove').onclick=()=>conChange(()=>{s.constraints=(s.constraints||[]).filter(q=>q.unit!==u.id)});
  for(const [id,k] of [['w','w'],['d','d'],['rotate','angle']])if($(id))$(id).disabled=disabled||locks[k]!==undefined||(k==='angle'&&relation&&relation.orientation!=='none');
  if($('h'))$('h').disabled=disabled;
  if($('adoptSize'))$('adoptSize').disabled=disabled||Object.keys(locks).length>0;
  if(relation){if(['alignX','left','right'].includes(relation.position))$('px').disabled=true;if(['alignZ','north','south'].includes(relation.position))$('pz').disabled=true}
};
function conProject(p){return view==='iso'?projectIso(...p):projectPlan(...p)}
function conOverlay(){
  if(!CON.enabled||SIM.active||view==='3d'||VIA.open)return;const u=s.units.find(v=>v.id===selected);if(!u)return;
  const locks=u.dimensionLocks||{},r=conRelation(u),pixels=1/cadScale(),world=25*pixels/(50*factor()),out=[],corner=(x,z)=>conProject(LPGeometry.transform(u,x,z));
  const stroke='stroke="#167b8b" vector-effect="non-scaling-stroke"',dim=(a,b,label,key)=>{const A=corner(...a),B=corner(...b),cx=(A[0]+B[0])/2,cy=(A[1]+B[1])/2;out.push(`<g class="con-dimension" data-con-dimension="${key}" role="button" tabindex="0" aria-label="修改${key==='w'?'長度':'寬度'}"><path d="M${A} L${B}" ${stroke}/><circle cx="${A[0]}" cy="${A[1]}" r="${2*pixels}" fill="#167b8b"/><circle cx="${B[0]}" cy="${B[1]}" r="${2*pixels}" fill="#167b8b"/><text x="${cx}" y="${cy-6*pixels}" text-anchor="middle" font-size="${13*pixels}" fill="#145d6a" stroke="var(--panel)" stroke-width="${5*pixels}" paint-order="stroke">${label}</text></g>`)};
  out.push(poly(rect(u).poly.map(conProject),`${stroke} fill="none" stroke-width="2"`));
  dim([-u.w/2,-u.d/2-world],[u.w/2,-u.d/2-world],`${fmt(u.w)} m${locks.w!==undefined?' 🔒':''}`,'w');
  dim([u.w/2+world,-u.d/2],[u.w/2+world,u.d/2],`${fmt(u.d)} m${locks.d!==undefined?' 🔒':''}`,'d');
  if(!u.locked){for(const [kind,x,z,k] of [['w-',-u.w/2,0,'w'],['w+',u.w/2,0,'w'],['d-',0,-u.d/2,'d'],['d+',0,u.d/2,'d']]){const p=corner(x,z),locked=locks[k]!==undefined,rr=6*pixels;out.push(`<rect data-con-handle="${kind}" x="${p[0]-rr}" y="${p[1]-rr}" width="${2*rr}" height="${2*rr}" rx="${1.5*pixels}" class="con-handle ${locked?'locked':''}" aria-label="拖曳${k==='w'?'長度':'寬度'}" fill="${locked?'#9aa4a7':'white'}" ${stroke} stroke-width="2"/>`)}const a=corner(0,-u.d/2),p=corner(0,-u.d/2-world*3.4),locked=locks.angle!==undefined||r&&r.orientation!=='none';out.push(`<path d="M${a} L${p}" ${stroke} stroke-dasharray="3 3"/><circle data-con-handle="rotate" class="con-handle ${locked?'locked':''}" aria-label="拖曳旋轉角度" cx="${p[0]}" cy="${p[1]}" r="${8*pixels}" fill="${locked?'#9aa4a7':'#167b8b'}" stroke="white" stroke-width="2"/><text x="${p[0]+13*pixels}" y="${p[1]+4*pixels}" font-size="${13*pixels}" fill="#145d6a" stroke="var(--panel)" stroke-width="${4*pixels}" paint-order="stroke" pointer-events="none">${fmt(LPGeometry.angle(u))}°</text>`)}
  if(r){const target=s.units.find(v=>v.id===r.target);if(target){const A=conProject([u.x,u.z]),B=conProject([target.x,target.z]);out.unshift(`<path d="M${A} L${B}" stroke="#875bb3" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" pointer-events="none"/>`)}}
  $('scene').insertAdjacentHTML('beforeend',`<g id="constraintOverlay" aria-label="尺寸與約束控制">${out.join('')}</g>`);
}
function conDimension(key){const u=s.units.find(v=>v.id===selected);if(!u||u.locked||u.dimensionLocks?.[key]!==undefined)return;const d=dialog(key==='w'?'設定長度':'設定寬度',`<label>尺寸 m<input id="conExact" type="number" min=".1" max="40" step=".05" value="${u[key]}"></label><button id="conExactApply" class="primary">套用</button>`);$('conExactApply').onclick=()=>{const v=Number($('conExact').value);if(!Number.isFinite(v)||v<.1||v>40){toast('尺寸需介於 0.1 至 40 m');return}if(conChange(()=>u[key]=v))d.close()};$('conExact').focus()}
function conCancel(){if(CON.drag){const d=CON.drag;conAssign(d.before);CON.accepted=copy(s);CON.sceneRef=s;CON.drag=null;drag=null;try{cadSVG.releasePointerCapture(d.pointerId)}catch{}render();toast('已取消調整')}if(CON.pickTarget){CON.pickTarget=false;render()}}
function conHit(e){const hit=cadTarget(e);return typeof hit==='string'?hit:hit?.dataset.unit}
// Before stage listeners, but after the mobile layer has chosen edit/browse or pinch.
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.target.closest('#scene')||view==='3d'||cadHand||cadSpace||SIM.active||linking||VIA.open)return;
  const handle=e.target.closest('[data-con-handle]'),dimension=e.target.closest('[data-con-dimension]');
  if(dimension){e.preventDefault();e.stopImmediatePropagation();conDimension(dimension.dataset.conDimension);return}
  const id=handle?selected:conHit(e),u=s.units.find(v=>v.id===id);if(!u)return;
  if(CON.pickTarget){e.preventDefault();e.stopImmediatePropagation();if(id===selected){toast('請選擇另一個物件');return}CON.target=id;CON.targetFor=selected;CON.pickTarget=false;render();const d=$('constraintPanel')?.querySelector('details');if(d)d.open=true;return}
  e.preventDefault();e.stopImmediatePropagation();selected=id;
  if(u.locked){render();toast('物件已固定；解除固定後才能調整');return}
  if(handle?.classList.contains('locked')){render();toast('這個尺寸或方向已被約束；請先解除對應關係');return}
  const p=pointer(e),kind=handle?.dataset.conHandle||'move';
  CON.drag={pointerId:e.pointerId,kind,unit:id,original:copy(u),before:copy(s),baseline:copy(baseline),p,startX:e.clientX,startY:e.clientY,changed:false};
  cadSVG.setPointerCapture(e.pointerId);renderScene();
},true);
document.addEventListener('pointermove',e=>{
  const d=CON.drag;if(!d||d.pointerId!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<3&&!d.changed)return;
  const u=s.units.find(v=>v.id===d.unit),o=d.original,p=pointer(e),step=snap?.05:.01,round=v=>Math.round(v/step)*step;
  // Rebuild the candidate from the beginning of the gesture, avoiding solver drift.
  conAssign(d.before);const v=s.units.find(q=>q.id===d.unit);
  if(d.kind==='move'){const [w,h]=size(o),x=o.x+p[0]-d.p[0],z=o.z+p[1]-d.p[1];v.x=Math.max(w/2,Math.min(s.W-w/2,snap?Math.round(x/grid)*grid:x));v.z=Math.max(h/2,Math.min(s.D-h/2,snap?Math.round(z/grid)*grid:z))}
  else if(d.kind==='rotate'){const a=Math.atan2(p[1]-o.z,p[0]-o.x),b=Math.atan2(d.p[1]-o.z,d.p[0]-o.x);let angle=LPGeometry.angle(o)+(a-b)*180/Math.PI;if(CON.angleStep&&!e.altKey)angle=Math.round(angle/CON.angleStep)*CON.angleStep;v.angle=LPGeometry.normalize(Math.round(angle*10)/10);v.rot=Math.round(v.angle/90)%4}
  else {const local=LPGeometry.local(o,...p),key=d.kind[0]==='w'?'w':'d',axis=key==='w'?0:1,sign=d.kind.endsWith('+')?1:-1,fixed=-sign*o[key]/2,length=Math.max(.1,round(sign*(local[axis]-fixed))),other=key==='w'?'d':'w',ratio=o.dimensionLocks?.ratio||(e.shiftKey?o.w/o.d:null);v[key]=length;if(ratio)v[other]=key==='w'?length/ratio:length*ratio;const delta=sign*(length-o[key])/2,center=LPGeometry.transform(o,...(key==='w'?[delta,0]:[0,delta]));v.x=center[0];v.z=center[1]}
  try{conAssign(LPConstraints.solve(s,d.before));CON.accepted=copy(s);CON.lastError='';d.changed=!conSame(s,d.before);renderScene();const out=$('conAngle');if(out)out.value=fmt(LPGeometry.angle(s.units.find(v=>v.id===d.unit)))}catch(error){conAssign(CON.accepted);conError(error.message);renderScene()}
},true);
for(const ev of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(ev,e=>{const d=CON.drag;if(!d||d.pointerId!==e.pointerId)return;e.stopImmediatePropagation();if(ev!=='pointerup'){conCancel();return}CON.drag=null;if(!conSame(s,d.before)){history.push({s:d.before,baseline:d.baseline,cam:copy(cam),view});if(history.length>80)history.shift()}try{cadSVG.releasePointerCapture(e.pointerId)}catch{}CON.accepted=copy(s);render()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(CON.drag||CON.pickTarget)){e.preventDefault();e.stopImmediatePropagation();conCancel()}else if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-con-dimension]')){e.preventDefault();conDimension(e.target.dataset.conDimension)}},true);
window.addEventListener('blur',()=>{if(CON.drag)conCancel()});
// Deferred modules install their validators before DOMContentLoaded. Restoring here
// ensures planning/REL and process-time data receive the same checks as imported JSON.
function conRestoreDraft(){
  try{
    const raw=localStorage.getItem('localplan.constraintDraft.v1');if(!raw)return;
    const p=JSON.parse(raw),ms=p.models;
    if(!ms||typeof ms!=='object'||Array.isArray(ms)||Object.keys(ms).length>300)throw Error('invalid draft');
    for(const [id,m] of Object.entries(ms)){
      if(!/^[a-zA-Z0-9_]+$/.test(id)||['__proto__','constructor','prototype'].includes(id)||!m||m.id!==id||typeof m.name!=='string'||!Array.isArray(m.defaults)||m.defaults.length!==6||!m.defaults.every(Number.isFinite)||!Array.isArray(m.cubes)||!m.cubes.length||m.cubes.length>1500||m.cubes.some(c=>!Array.isArray(c)||c.length!==6||!c.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('invalid draft model');
    }
    for(const q of [p.s,p.baseline].filter(Boolean)){
      validateScene(q,ms);
      if(q.zones&&(!Array.isArray(q.zones)||q.zones.length>100||q.zones.some(z=>typeof z.name!=='string'||!Number.isFinite(z.x)||!Number.isFinite(z.z))))throw Error('invalid draft zones');
      if(q.sourcePaths&&(!Array.isArray(q.sourcePaths)||q.sourcePaths.length>100||q.sourcePaths.some(r=>!['material','people'].includes(r.kind)||!Array.isArray(r.points)||r.points.length>100||r.points.some(v=>!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)))))throw Error('invalid draft paths');
    }
    if(!p.s)throw Error('invalid draft scene');
    Object.assign(models,ms);s=p.s;baseline=p.baseline||null;
    seq=Math.max(100,...s.units.map(u=>/^u\d+$/.test(u.id)?Number(u.id.slice(1)):0));
    CON.sceneRef=s;CON.accepted=copy(s);render();
    toast('已恢復這個瀏覽器的上次配置；可由專案選單匯出 JSON');
  }catch{ /* An old or unavailable draft never prevents a fresh project from opening. */ }
}
if(document.readyState==='complete')conRestoreDraft();else document.addEventListener('DOMContentLoaded',conRestoreDraft,{once:true});
