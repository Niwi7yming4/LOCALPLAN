/* LOCALPLAN CAD precision snap: anchors, origin/home, construction lines and freehand overrides. */
(function(){
'use strict';
const meters=(n)=>Math.round(n*10000)/10000;
const labels={start:'原始位置',center:'中心',left:'左緣',right:'右緣',top:'上緣',bottom:'下緣',origin:'原點',edge:'場地邊界',grid:'格線'};
const state={guides:[],active:false,angle:null};
function anchorsX(u){
 const rect=LPGeometry.rectangle({...u,x:0,z:0}),half=rect.w/2;
 return [{offset:-half,name:'左緣'},{offset:0,name:'中心'},{offset:half,name:'右緣'}];
}
function anchorsZ(u){
 const rect=LPGeometry.rectangle({...u,x:0,z:0}),half=rect.d/2;
 return [{offset:-half,name:'上緣'},{offset:0,name:'中心'},{offset:half,name:'下緣'}];
}
function references(scene,u,axis){
 const min=axis==='x'?0:0,limit=axis==='x'?scene.W:scene.D,half=limit/2;
 const results=[{value:min,label:'場地起點',kind:'edge',priority:0},{value:limit,label:'場地終點',kind:'edge',priority:1},{value:half,label:'場地中心',kind:'center',priority:2}];
 for(const v of scene.units){
  if(v.id===u.id)continue;
  const box=LPGeometry.rectangle(v),from=axis==='x'?box.x:box.z,size=axis==='x'?box.w:box.d;
  results.push({value:from,label:v.name+' 邊緣',kind:'edge',priority:2});
  results.push({value:from+size/2,label:v.name+' 中心',kind:'center',priority:1});
  results.push({value:from+size,label:v.name+' 邊緣',kind:'edge',priority:2});
 }
 if(u.cadHome&&Number.isFinite(u.cadHome[axis]))results.push({value:u.cadHome[axis],label:'初始'+(axis==='x'?' X':' Y'),kind:'home',priority:-2,centerOnly:true});
 return results;
}
function projectThreshold(){
 const f=typeof factor==='function'?factor():1;
 const pixelsPerMeter=(view==='iso'?32:50)*f*Math.max(.05,cadScale());
 return Math.min(.38,Math.max(.025,12/pixelsPerMeter));
}
function solveAxis(axis,desired,u,scene,opts){
 if(opts.altKey)return {value:meters(desired),guide:null};
 const aa=axis==='x'?anchorsX(u):anchorsZ(u),rr=references(scene,u,axis),tol=opts.threshold??projectThreshold();
 let best=null;
 for(const ref of rr)for(const anchor of aa){
  if(ref.centerOnly&&anchor.offset!==0)continue;
  const suggested=ref.value-anchor.offset;
  const error=Math.abs(desired-suggested);
  const score=error+ref.priority*tol*.012;
  if(error<=tol&&(!best||score<best.score)){
   best={value:suggested,score,guide:{axis,value:ref.value,kind:ref.kind,label:ref.label,anchor:anchor.name}};
  }
 }
 if(best)return best;
 if(opts.snapEnabled){
  const gridStep=opts.gridStep||.1;
  const rounded=Math.round(desired/gridStep)*gridStep;
  return {value:meters(rounded),guide:null};
 }
 return {value:meters(desired),guide:null};
}
function solve(scene,o,x,z,opts={}){
 const shift=opts.shiftKey, dx=x-o.x,dz=z-o.z;
 if(shift){if(Math.abs(dx)>=Math.abs(dz))z=o.z;else x=o.x;}
 const a=solveAxis('x',x,o,scene,opts),b=solveAxis('z',z,o,scene,opts);
 const w=LPGeometry.size(o)[0],d=LPGeometry.size(o)[1];
 const out={x:meters(Math.max(w/2,Math.min(scene.W-w/2,a.value))),z:meters(Math.max(d/2,Math.min(scene.D-d/2,b.value))),guides:[]};
 if(a.guide&&Math.abs(out.x-a.value)<.001)out.guides.push(a.guide);
 if(b.guide&&Math.abs(out.z-b.value)<.001)out.guides.push(b.guide);
 return out;
}
function guidesHtml(){
 if(!state.active||(!state.guides.length&&!state.angle)||view==='3d')return '';
 const pr=view==='iso'?projectIso:projectPlan,k=1/Math.max(.05,cadScale());
 const escText=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
 const anglePart=state.angle?(function(){const u=state.angle,L=Math.max(u.w,u.d,1)*.75,a=LPGeometry.angle(u)*Math.PI/180,O=pr(u.x,u.z),B=pr(u.x+L,u.z),P=pr(u.x+L*Math.cos(a),u.z+L*Math.sin(a));return '<g id="cadAngleGuides"><path d="M'+B+'L'+O+'L'+P+'" fill="none" stroke="#007C83" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-dasharray="4 3"/><circle cx="'+O[0]+'" cy="'+O[1]+'" r="'+(4*k)+'" fill="#007C83"/><text x="'+(P[0]+10*k)+'" y="'+(P[1]-8*k)+'" font-size="'+(12*k)+'" fill="#007C83">'+Math.round(LPGeometry.angle(u)*10)/10+'°</text></g>'})() : '';
 return '<g id="cadSnapGuides" pointer-events="none" aria-label="對齊輔助線">'+anglePart+state.guides.map(g=>{
  const pts=g.axis==='x'?[pr(g.value,0),pr(g.value,s.D)]:[pr(0,g.value),pr(s.W,g.value)];
  const start=pts[0],end=pts[1];
  const col=g.kind==='home'?'#C45C12':'#008B82';
  const label=escText(g.label+' · '+g.anchor);
  const tx=start[0]+7*k,ty=start[1]+17*k;
  return '<path d="M'+start[0]+' '+start[1]+' L'+end[0]+' '+end[1]+'" stroke="'+col+'" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-dasharray="5 4" fill="none"/>'+
   '<rect x="'+tx+'" y="'+(ty-13*k)+'" rx="'+(3*k)+'" width="'+(label.length*7.4+16)*k+'" height="'+(18*k)+'" fill="var(--panel)" stroke="'+col+'" stroke-width="'+(k*.8)+'"/>'+
   '<text x="'+(tx+7*k)+'" y="'+ty+'" font-size="'+(11*k)+'" fill="'+col+'">'+label+'</text>';
 }).join('')+'</g>';
}
const originalRender=renderScene;
renderScene=function(){originalRender();const html=guidesHtml();if(html)$('scene').insertAdjacentHTML('beforeend',html)};
function show(guides){state.angle=null;state.guides=guides||[];state.active=!!state.guides.length}
function showAngle(u){state.guides=[];state.angle=u?{...u}:null;state.active=Boolean(u)}
function clear(){state.guides=[];state.angle=null;state.active=false}
window.LPCADSnap={solve,show,showAngle,clear,anchorsX,anchorsZ,projectThreshold,get guides(){return state.guides.slice()}};
})();
