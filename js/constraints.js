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
const conBaseScene=renderScene;renderScene=function(){conEnforce();$('scene').classList.toggle('constraint-editing',conIsEditing());conBaseScene();conOverlay()};
const conBaseRender=render;render=function(){conEnforce();conBaseRender();conDraft();if(CON.enabled&&selected&&view!=='3d'&&!SIM.active&&!VIA.open)$('hint').textContent=CON.pickTarget?'點選要跟隨的參考物件；Esc 取消。':'拖方點調尺寸、拖圓環轉方向；編輯時動線淡化，取消選取後恢復。'};
const conBaseTools=tools;tools=function(){conBaseTools();const b=document.createElement('button');b.id='conToggle';b.className='tool '+(CON.enabled?'on':'');b.setAttribute('aria-pressed',CON.enabled);b.textContent='尺寸／約束';b.onclick=()=>{CON.enabled=!CON.enabled;CON.pickTarget=false;render()};$('tools').append(b)};
function conRelation(u){return (s.constraints||[]).find(c=>c.unit===u.id)}
function conLabel(c){const o={none:'',parallel:'保持平行',perpendicular:'保持垂直'}[c.orientation],p={none:'',alignX:'X 中心對齊',alignZ:'Y 中心對齊',left:'左側間距',right:'右側間距',north:'上側間距',south:'下側間距'}[c.position];return [o,p+(c.position!=='none'&&!c.position.startsWith('align')?' '+c.gap+' m':'')].filter(Boolean).join('、')}
const conBaseInspector=inspector;inspector=function(a){
  conBaseInspector(a);const u=s.units.find(v=>v.id===selected);if(!u)return;
  const el=$('inspector'),locks=u.dimensionLocks||{},relation=conRelation(u),target=CON.targetFor===u.id&&s.units.some(v=>v.id===CON.target&&v.id!==u.id)?CON.target:relation?.target||'',disabled=u.locked||SIM.active;
  const section=document.createElement('section');section.className='constraint-panel';section.id='constraintPanel';section.innerHTML=`
    <div class="con-heading"><h3>尺寸與角度</h3><span class="con-mode">${u.locked?'物件已固定':CON.enabled?'圖上編輯':'數值編輯'}</span></div>
    <div class="con-measure"><span>長 × 寬</span><strong>${fmt(u.w)} × ${fmt(u.d)} <small>m</small></strong></div>
    <div class="fieldgrid two con-angle-fields"><label>旋轉角度<div class="con-input-unit"><input id="conAngle" type="number" min="0" max="359.9" step="1" value="${fmt(LPGeometry.angle(u))}" ${disabled||locks.angle!==undefined||relation?.orientation!=='none'&&relation?'disabled':''}><span aria-hidden="true">°</span></div></label><label>角度吸附<select id="conAngleStep">${[0,15,45,90].map(v=>`<option value="${v}" ${CON.angleStep===v?'selected':''}>${v?v+'°':'不吸附'}</option>`).join('')}</select></label></div>
    <div class="con-locks" aria-label="保留尺寸與方向">${[['w','鎖定長度'],['d','鎖定寬度'],['angle','鎖定角度'],['ratio','保持比例']].map(([k,label])=>`<label><input type="checkbox" data-con-lock="${k}" ${locks[k]!==undefined?'checked':''} ${disabled?'disabled':''}><span>${label}</span></label>`).join('')}</div>
    <details class="con-relation" ${relation||CON.pickTarget?'open':''}><summary>與其他物件的關係<span>${relation?'已套用':'設定'}</span></summary><label>參考物件<select id="conTarget" ${disabled?'disabled':''}><option value="">選擇另一個物件</option>${s.units.filter(v=>v.id!==u.id).map(v=>`<option value="${esc(v.id)}" ${v.id===target?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label><button id="conPick" ${disabled?'disabled':''}>${CON.pickTarget?'點選畫布上的參考物件…':'從畫布選取'}</button><div class="fieldgrid two"><label>方向<select id="conOrientation" ${disabled?'disabled':''}>${[['none','不限制'],['parallel','平行'],['perpendicular','垂直']].map(([v,t])=>`<option value="${v}" ${relation?.orientation===v?'selected':''}>${t}</option>`).join('')}</select></label><label>位置<select id="conPosition" ${disabled?'disabled':''}>${[['none','不限制'],['alignX','X 中心對齊'],['alignZ','Y 中心對齊'],['left','在左側'],['right','在右側'],['north','在上側'],['south','在下側']].map(([v,t])=>`<option value="${v}" ${relation?.position===v?'selected':''}>${t}</option>`).join('')}</select></label></div><label>邊緣間距<div class="con-input-unit"><input id="conGap" type="number" min="0" max="40" step=".05" value="${relation?.gap||0}" ${disabled?'disabled':''}><span aria-hidden="true">m</span></div></label><p class="con-help">沿場地 X／Y 軸量測。參考物件移動時，這個物件會一起調整。</p><div class="row"><button id="conApply" class="primary" ${disabled?'disabled':''}>套用關係</button><button id="conRemove" ${!relation||SIM.active?'disabled':''}>解除</button></div></details>
    <p id="conStatus" class="con-status${CON.lastError?' con-error':''}" role="status">${CON.lastError?esc(CON.lastError):relation?esc(conLabel(relation)):''}</p>
    <details class="con-tips"><summary>操作提示</summary><p class="con-help">拖方點改長寬，拖圓環轉方向。點尺寸標示可精確輸入；Shift 保持比例，Alt 暫停角度吸附，Esc 取消本次拖曳。</p><p class="con-help">編輯時暫時淡化動線；取消選取後恢復。尺寸關係不代替作業淨空檢查。</p></details>`;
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
function conIsEditing(){return Boolean(CON.enabled&&selected&&view!=='3d'&&!SIM.active&&!VIA.open)}
function conProject(p){return view==='iso'?projectIso(...p):projectPlan(...p)}
function conOverlay(){
  if(!conIsEditing())return;const u=s.units.find(v=>v.id===selected);if(!u)return;
  const locks=u.dimensionLocks||{},r=conRelation(u),px=1/cadScale(),out=[],corner=(x,z)=>conProject(LPGeometry.transform(u,x,z)),center=corner(0,0),accent='var(--con-accent)',stroke=`stroke="${accent}" vector-effect="non-scaling-stroke"`;
  const move=(p,n,d)=>[p[0]+n[0]*d,p[1]+n[1]*d];
  const label=(at,value,extra='')=>{const w=(value.length*7.3+14)*px,h=22*px;return `<g ${extra}><rect x="${at[0]-w/2}" y="${at[1]-h/2}" width="${w}" height="${h}" rx="${2*px}" fill="var(--panel)" stroke="var(--con-label-border)" stroke-width=".7" vector-effect="non-scaling-stroke"/><text x="${at[0]}" y="${at[1]+4.2*px}" text-anchor="middle" font-size="${12.5*px}" font-weight="500" fill="var(--con-label-ink)" stroke="none" pointer-events="none">${esc(value)}</text></g>`};
  function dimension(a,b,key){
    const A0=corner(...a),B0=corner(...b),delta=[B0[0]-A0[0],B0[1]-A0[1]],length=Math.hypot(...delta)||1,t=[delta[0]/length,delta[1]/length],mid=[(A0[0]+B0[0])/2,(A0[1]+B0[1])/2];
    let n=[-t[1],t[0]];if((mid[0]-center[0])*n[0]+(mid[1]-center[1])*n[1]<0)n=n.map(v=>-v);
    const A=move(A0,n,27*px),B=move(B0,n,27*px),L=move(mid,n,43*px),locked=u.locked||locks[key]!==undefined;
    const arrow=(p,dir)=>{const back=move(p,t,dir*6*px);return poly([p,move(back,n,2.1*px),move(back,n,-2.1*px)],`fill="${accent}" stroke="none"`)};
    out.push(`<g class="con-dimension${locked?' locked':''}" data-con-dimension="${key}" role="button" tabindex="${locked?-1:0}" aria-disabled="${locked}" aria-label="${locked?'已鎖定':'修改'}${key==='w'?'長度':'寬度'} ${fmt(u[key])} 公尺"><path d="M${move(A0,n,5*px)}L${move(A,n,5*px)}M${move(B0,n,5*px)}L${move(B,n,5*px)}M${A}L${B}" ${stroke} stroke-width=".85" fill="none"/>${arrow(A,1)}${arrow(B,-1)}<path d="M${A}L${B}" stroke="transparent" stroke-width="${14*px}" fill="none"/>${label(L,fmt(u[key])+' m')}</g>`);
  }
  out.push(poly(rect(u).poly.map(conProject),`${stroke} fill="none" stroke-width="1.5" pointer-events="none"`));
  dimension([-u.w/2,-u.d/2],[u.w/2,-u.d/2],'w');
  dimension([u.w/2,-u.d/2],[u.w/2,u.d/2],'d');
  if(!u.locked){
    for(const [kind,x,z,key] of [['w-',-u.w/2,0,'w'],['w+',u.w/2,0,'w'],['d-',0,-u.d/2,'d'],['d+',0,u.d/2,'d']]){
      const p=corner(x,z),locked=locks[key]!==undefined,rr=3.4*px;
      out.push(`<g data-con-handle="${kind}" class="con-handle ${locked?'locked':''}" aria-label="拖曳${key==='w'?'長度':'寬度'}"><rect x="${p[0]-12*px}" y="${p[1]-12*px}" width="${24*px}" height="${24*px}" fill="transparent" stroke="none"/><rect x="${p[0]-rr}" y="${p[1]-rr}" width="${2*rr}" height="${2*rr}" fill="${locked?'var(--con-disabled)':'var(--panel)'}" ${stroke} stroke-width="1.2" pointer-events="none"/></g>`);
    }
    // Rotation is on the unmeasured side, separate from both dimension labels.
    const A=corner(-u.w/2,0),d=[A[0]-center[0],A[1]-center[1]],len=Math.hypot(...d)||1,n=d.map(v=>v/len),P=move(A,n,43*px),locked=locks.angle!==undefined||r&&r.orientation!=='none';
    out.push(`<path d="M${move(A,n,7*px)}L${move(P,n,-8*px)}" ${stroke} stroke-width=".85" fill="none" pointer-events="none"/><g data-con-handle="rotate" class="con-handle con-rotate ${locked?'locked':''}" aria-label="拖曳旋轉角度"><circle cx="${P[0]}" cy="${P[1]}" r="${15*px}" fill="transparent" stroke="none"/><circle cx="${P[0]}" cy="${P[1]}" r="${7.5*px}" fill="var(--panel)" ${stroke} stroke-width="1.15"/><path d="M${P[0]-3.4*px} ${P[1]+.6*px} A${3.5*px} ${3.5*px} 0 1 1 ${P[0]+2.5*px} ${P[1]+2.4*px} M${P[0]+2.5*px} ${P[1]+2.4*px} l${.25*px} ${-3.2*px} m${-.25*px} ${3.2*px} l${3.0*px} ${-.6*px}" ${stroke} stroke-width="1" fill="none" pointer-events="none"/></g>${label([P[0],P[1]+23*px],fmt(LPGeometry.angle(u))+'°','pointer-events="none"')}`);
  }
  if(r){const target=s.units.find(v=>v.id===r.target);if(target){const A=conProject([u.x,u.z]),B=conProject([target.x,target.z]);out.unshift(`<path d="M${A}L${B}" stroke="var(--con-reference)" stroke-width="1" stroke-dasharray="4 5" vector-effect="non-scaling-stroke" pointer-events="none"/>`)}}
  $('scene').insertAdjacentHTML('beforeend',`<g id="constraintOverlay" aria-label="尺寸與約束控制">${out.join('')}</g>`);
}
function conDimension(key){const u=s.units.find(v=>v.id===selected);if(!u||u.locked||u.dimensionLocks?.[key]!==undefined)return;const d=dialog(key==='w'?'設定長度':'設定寬度',`<label>尺寸 m<input id="conExact" type="number" min=".1" max="40" step=".05" value="${u[key]}"></label><button id="conExactApply" class="primary">套用</button>`);$('conExactApply').onclick=()=>{const v=Number($('conExact').value);if(!Number.isFinite(v)||v<.1||v>40){toast('尺寸需介於 0.1 至 40 m');return}if(conChange(()=>u[key]=v))d.close()};$('conExact').focus()}
function conCancel(){if(window.LPCADSnap)window.LPCADSnap.clear();if(CON.drag){const d=CON.drag;conAssign(d.before);CON.accepted=copy(s);CON.sceneRef=s;CON.drag=null;drag=null;try{cadSVG.releasePointerCapture(d.pointerId)}catch{}render();toast('已取消調整')}if(CON.pickTarget){CON.pickTarget=false;render()}}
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
  if(kind==='move'&&!u.cadHome)u.cadHome={x:fmt(u.x),z:fmt(u.z)};
  if(window.LPCADSnap)window.LPCADSnap.clear();
  CON.drag={pointerId:e.pointerId,kind,unit:id,original:copy(u),before:copy(s),baseline:copy(baseline),p,startX:e.clientX,startY:e.clientY,changed:false};
  cadSVG.setPointerCapture(e.pointerId);renderScene();
},true);
document.addEventListener('pointermove',e=>{
  const d=CON.drag;if(!d||d.pointerId!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<3&&!d.changed)return;
  const u=s.units.find(v=>v.id===d.unit),o=d.original,p=pointer(e),step=snap?.05:.01,round=v=>Math.round(v/step)*step;
  // Rebuild the candidate from the beginning of the gesture, avoiding solver drift.
  conAssign(d.before);const v=s.units.find(q=>q.id===d.unit);
  if(d.kind==='move'){const x=o.x+p[0]-d.p[0],z=o.z+p[1]-d.p[1];if(window.LPCADSnap){const q=window.LPCADSnap.solve(s,o,x,z,{snapEnabled:snap,altKey:e.altKey,shiftKey:e.shiftKey});v.x=q.x;v.z=q.z;window.LPCADSnap.show(q.guides)}else{const [w,h]=size(o);v.x=Math.max(w/2,Math.min(s.W-w/2,x));v.z=Math.max(h/2,Math.min(s.D-h/2,z))}}
  else if(d.kind==='rotate'){const a=Math.atan2(p[1]-o.z,p[0]-o.x),b=Math.atan2(d.p[1]-o.z,d.p[0]-o.x);let angle=LPGeometry.angle(o)+(a-b)*180/Math.PI;if(CON.angleStep&&!e.altKey)angle=Math.round(angle/CON.angleStep)*CON.angleStep;v.angle=LPGeometry.normalize(Math.round(angle*10)/10);v.rot=Math.round(v.angle/90)%4}
  else {const local=LPGeometry.local(o,...p),key=d.kind[0]==='w'?'w':'d',axis=key==='w'?0:1,sign=d.kind.endsWith('+')?1:-1,fixed=-sign*o[key]/2,length=Math.max(.1,round(sign*(local[axis]-fixed))),other=key==='w'?'d':'w',ratio=o.dimensionLocks?.ratio||(e.shiftKey?o.w/o.d:null);v[key]=length;if(ratio)v[other]=key==='w'?length/ratio:length*ratio;const delta=sign*(length-o[key])/2,center=LPGeometry.transform(o,...(key==='w'?[delta,0]:[0,delta]));v.x=center[0];v.z=center[1]}
  try{conAssign(LPConstraints.solve(s,d.before));CON.accepted=copy(s);CON.lastError='';d.changed=!conSame(s,d.before);if(d.kind==='rotate'&&window.LPCADSnap)window.LPCADSnap.showAngle(s.units.find(q=>q.id===d.unit));renderScene();const out=$('conAngle');if(out)out.value=fmt(LPGeometry.angle(s.units.find(v=>v.id===d.unit)))}catch(error){conAssign(CON.accepted);conError(error.message);renderScene()}
},true);
for(const ev of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(ev,e=>{const d=CON.drag;if(!d||d.pointerId!==e.pointerId)return;e.stopImmediatePropagation();if(ev!=='pointerup'){conCancel();return}CON.drag=null;if(window.LPCADSnap)window.LPCADSnap.clear();if(!conSame(s,d.before)){history.push({s:d.before,baseline:d.baseline,cam:copy(cam),view});if(history.length>80)history.shift()}try{cadSVG.releasePointerCapture(e.pointerId)}catch{}CON.accepted=copy(s);render()},true);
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
