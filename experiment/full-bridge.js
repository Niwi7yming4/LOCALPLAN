/* LOCALPLAN Lab bridge — instrumentation only, loaded after the unmodified app scripts.
 * Namespaced messages. No data leaves the participant's browser until Lab consent.
 */
(() => {
  'use strict';
  const CHANNEL='LOCALPLAN-LAB-v1';
  const originalModelIds=new Set(Object.keys(models));
  let phase='idle',group='size',initialized=false,seen3D=false,prior=null,recording=false;
  const tasks=window.LPLabTasks;
  const clone=x=>JSON.parse(JSON.stringify(x));
  function send(kind,data={}) { window.parent.postMessage({channel:CHANNEL,kind,...data},location.protocol==='file:'?'*':location.origin); }
  function sceneLite(){
    const all=Array.isArray(s?.units)?s.units:[];
    const l=s.links?.find(q=>q.a==='lab_from'&&q.b==='lab_to'),from=all.find(u=>u.id==='lab_from'),to=all.find(u=>u.id==='lab_to'),worker=all.find(u=>u.id==='lab_worker');
    const path=l&&from&&to?route(from,to,s):null;
    return {view,selected,seen3D,labScenario:s.meta?.labScenario||null,viaOpen:!!VIA.open,links:(s.links||[]).map(q=>({a:q.a,b:q.b,f:q.f,via:clone(q.via||[])})),routeValid:!!path,routeLength:path?.length??null,workerAssigned:worker?.operation?.from==='lab_from'&&worker?.operation?.to==='lab_to',mobileUI:document.body.classList.contains('mobile-ui'),sceneName:String(s.name||''),sceneId:String(s.id||''),scenario:s.meta?.cafeStory||null,
      count:all.length, units:all.map(u=>({id:u.id,model:u.model,name:u.name,x:u.x,z:u.z,h:u.h,w:u.w,d:u.d,rot:u.rot,locked:!!u.locked})),
      relationships:(s.planning?.relationships||[]).length};
  }
  function sceneFull(){
    return {state:clone(s),baseline:baseline?clone(baseline):null, view, selected, seen3D, modelsUsed:s.units.map(u=>u.model),
      viewMode:cam.mode, timestamp:new Date().toISOString()};
  }
  function changed(a,b){
    if(!a||!b)return [];
    const old=new Map(a.units.map(u=>[u.id,u]));
    const out=[];
    for(const item of b.units){const prev=old.get(item.id);
      if(!prev){out.push({id:item.id,change:'added',model:item.model});continue;}
      const delta={};for(const k of ['x','z','h','w','d','rot','locked','model'])if(prev[k]!==item[k])delta[k]=[prev[k],item[k]];
      if(Object.keys(delta).length)out.push({id:item.id,change:'updated',delta});
    }
    for(const item of a.units)if(!b.units.some(u=>u.id===item.id))out.push({id:item.id,change:'deleted'});
    const oldLinks=new Map((a.links||[]).map(q=>[q.a+'|'+q.b,q]));
    for(const q of b.links||[]){const p=oldLinks.get(q.a+'|'+q.b);if(JSON.stringify(p)!==JSON.stringify(q))out.push({change:'route_updated',a:q.a,b:q.b,before:p||null,after:q,route_length_m:b.routeLength,route_valid:b.routeValid});}
    for(const q of a.links||[])if(!(b.links||[]).some(v=>v.a===q.a&&v.b===q.b))out.push({change:'route_deleted',a:q.a,b:q.b,before:q});
    return out.slice(0,40);
  }
  let reported=0,phaseGeneration=0,observedSignature='',observedAt=0;
  const timers=new Set(),canvasPointers=new Set();
  function invalidateCaptures(){phaseGeneration++;for(const id of timers)clearTimeout(id);timers.clear();canvasPointers.clear();observedSignature='';}
  function record(action,control,next=sceneLite()){
    if(!recording||!['tutorial','practice','task'].includes(phase))return;
    try{
      if(next.view==='3d')seen3D=true;next.seen3D=seen3D;
      const edits=changed(prior,next);
      const detail={action,control:String(control||'').slice(0,70),edits,selected:next.selected,view:next.view,seen3D,phase};
      prior=next;observedSignature='';
      if(reported++<2500)send('event',{event:detail,snapshot:next});
    }catch(err){send('bridge-error',{message:String(err?.message||err).slice(0,150)})}
  }
  function capture(action,control){
    if(!recording||!['tutorial','practice','task'].includes(phase))return;
    const generation=phaseGeneration;
    const id=setTimeout(()=>{timers.delete(id);if(generation===phaseGeneration)record(action,control);},30);
    timers.add(id);
  }
  // Observe committed scene/selection changes as a fallback when native pointer capture
  // or touch handling prevents an ordinary DOM event. These are state changes, not clicks.
  setInterval(()=>{
    if(!recording||timers.size||canvasPointers.size||!prior)return;
    const next=sceneLite(),edits=changed(prior,next);
    if(!edits.length&&next.selected===prior.selected&&next.view===prior.view&&next.viaOpen===prior.viaOpen){observedSignature='';return;}
    const signature=JSON.stringify([next.units,next.links,next.selected,next.view,next.viaOpen]);
    if(signature!==observedSignature){observedSignature=signature;observedAt=performance.now();return;}
    if(performance.now()-observedAt>=120)record('scene_change',edits.length?'scene-edit':next.selected!==prior.selected?'canvas-selection':'view-change',next);
  },100);
  function reset(stage){
    invalidateCaptures();
    if(stage==='task')for(const key of Object.keys(models))if(!originalModelIds.has(key))delete models[key];
    if($('dialog')?.open)$('dialog').close();
    if(typeof SIM!=='undefined'&&SIM.active&&typeof opStop==='function')opStop();
    if(['tutorial','practice','task'].includes(stage)){
      const f=tasks.fixture(group,stage);
      s=window.LOCALPLAN_SKETCH?.blankScene()||Object.assign(preset('factory'),{name:'空白草圖',units:[],links:[]});
      s.name=f.name;s.meta={labScenario:f.key};s.units=f.units.map(a=>unit(...a));s.links=clone(f.links);
      if(group==='route'){
        const worker=s.units.find(u=>u.id==='lab_worker');worker.clear=0;worker.operation={from:'lab_from',to:'lab_to',pickup:1,drop:1};
        s.units.find(u=>u.id==='lab_obstacle').locked=true;
      }
    }
    baseline=null;history=[];selected=null;drag=null;orbitDrag=null;
    view='plan';showFlow=false;showClear=true;linking=false;linkFrom=null;snap=true;zoom=1;
    if(typeof LIB!=='undefined'){LIB.mode='normal';LIB.query='';LIB.category='全部';}
    if(typeof cadHand!=='undefined')cadHand=false;
    if(typeof lessonActive!=='undefined')lessonActive=null;
    if(typeof VIA!=='undefined'){VIA.open=false;VIA.add=false;VIA.link=null;VIA.selected=-1;VIA.drag=null;}
    if(typeof CON!=='undefined'){CON.drag=null;CON.pickTarget=false;CON.target=null;CON.targetFor=null;CON.accepted=null;CON.sceneRef=null;}
    cam={...cam,mode:'orbit',followId:null,targetX:s.W/2,targetZ:s.D/2,dist:Math.max(18,s.W*1.5)};
    render();if(typeof cadFit==='function')cadFit();
    seen3D=false;prior=sceneLite();reported=0;
  }
  function setPhase(next,doReset,nextGroup){
    invalidateCaptures();recording=false;
    if(Object.hasOwn(tasks.groups,nextGroup))group=nextGroup;
    phase=next;
    if(doReset)reset(next);
    else if(next!=='tutorial')renderScene();
    recording=['tutorial','practice','task'].includes(phase);prior=sceneLite();
    if(next!=='tutorial')window.LPLabSpotlight?.hide();
    send('phase-ready',{phase,snapshot:prior,full:doReset?sceneFull():null});
  }
  window.addEventListener('message',e=>{
    if(e.source!==window.parent)return;
    if(location.protocol!=='file:'&&e.origin!==location.origin)return;
    const p=e.data;if(!p||p.channel!==CHANNEL)return;
    try{
      if(p.kind==='set-phase')setPhase(p.phase,p.reset===true,p.group);
      else if(p.kind==='focus-step'&&phase==='tutorial')window.LPLabSpotlight?.show(group,Number(p.step));
      else if(p.kind==='get-snapshot')send('snapshot',{requestId:p.requestId,snapshot:sceneLite(),full:sceneFull()});
      else if(p.kind==='ping')send('ready',{version:'full-v0.25',capabilities:['2d','2.5d','3d','models','constraints','clearance','rel','flow','compare','height']});
    }catch(err){send('bridge-error',{requestId:p.requestId,message:String(err?.message||err).slice(0,200)})}
  });
  // Non-interactive lab-only destination marker; native route nodes remain the controls.
  const labRenderScene=renderScene;
  renderScene=function(...args){
    const result=labRenderScene.apply(this,args);
    if(group==='route'&&['tutorial','task'].includes(phase)&&view!=='3d'){
      const target=tasks.fixture(group,phase).target,project=view==='iso'?(x,z)=>projectIso(x,z,.035):projectPlan;
      const corners=[[-.65,-.65],[.65,-.65],[.65,.65],[-.65,.65]].map(([dx,dz])=>project(target[0]+dx,target[1]+dz));
      const center=project(...target);
      const el=document.createElementNS('http://www.w3.org/2000/svg','g');el.id='labRouteTarget';el.setAttribute('pointer-events','none');
      el.setAttribute('aria-label','指定路線區域');el.innerHTML='<polygon points="'+corners.map(p=>p.join(',')).join(' ')+'" fill="#43b581" fill-opacity=".19" stroke="#16854e" stroke-width="3" vector-effect="non-scaling-stroke" stroke-dasharray="5 3"/><circle cx="'+center[0]+'" cy="'+center[1]+'" r="3" fill="#16854e"/>';
      $('scene').insertBefore(el,$('scene').querySelector('[aria-label="動線節點"]')||null);
    }
    return result;
  };
  // Capture at the container layer, not by replacing the product's own controls.
  document.addEventListener('click',e=>{
    const t=e.target.closest?.('button,[data-unit]');if(!t||t.closest('#scene'))return;
    capture('click',t.id||t.getAttribute('data-unit')||t.getAttribute('data-model')||t.getAttribute('aria-label')||t.textContent?.trim().slice(0,45));
  },true);
  document.addEventListener('change',e=>{
    const t=e.target;if(!t.matches('input,select,textarea'))return;
    capture('change',t.id||t.name||t.getAttribute('data-con-dimension')||'form-field');
  },true);
  window.addEventListener('pointerdown',e=>{if(e.target.closest?.('#scene'))canvasPointers.add(e.pointerId);},true);
  window.addEventListener('pointerup',e=>{const onCanvas=canvasPointers.delete(e.pointerId)||!!e.target.closest?.('#scene');if(onCanvas)capture('pointerup','canvas-gesture');},true);
  window.addEventListener('pointercancel',e=>canvasPointers.delete(e.pointerId),true);
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')capture('shortcut','undo')},true);
  document.addEventListener('DOMContentLoaded',()=>{
    try{initialized=true;prior=sceneLite();send('ready',{version:'full-v0.25',capabilities:['2d','2.5d','3d','models','constraints','clearance','rel','flow','compare','height']});}
    catch(err){send('bridge-error',{message:String(err?.message||err).slice(0,200)})}
  });
  window.LPLabBridgeQA={ping:()=>send('ready'),snapshot:()=>sceneFull(),get phase(){return phase},get initialized(){return initialized}};
})();
