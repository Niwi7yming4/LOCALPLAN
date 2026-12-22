/* LOCALPLAN © 2026 project team / Niwi7yming4. Experimental layout optimizer. */
(function(root,factory){
  const deps=typeof module==='object'&&module.exports?require('./constraint-engine.js'):{LPGeometry,LPConstraints};
  const api=factory(deps.LPGeometry,deps.LPConstraints);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LPOptimizer=api;
})(globalThis,function(G,C){
  'use strict';
  const EPS=1e-6, STEP=.25, RADIUS=.18, REACH=1.25, VERSION='grid-audit-1';
  const clone=x=>JSON.parse(JSON.stringify(x)), eq=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=EPS;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const length=ps=>ps.slice(1).reduce((s,p,i)=>s+distance(ps[i],p),0);
  const structural=u=>u.structure===true||['wall_segment','column','door','window'].includes(u.model);
  const floor=u=>!(u.baseY>EPS)&&u.model!=='standing_person';
  const obstacle=u=>floor(u)&&!['door','window'].includes(u.model);
  const seat=u=>['cafe_chair','cafe_stool','cafe_table','round_table','long_table','wall_desk'].includes(u.model);
  const bounds=(r,s)=>r.x>=-EPS&&r.z>=-EPS&&r.x+r.w<=s.W+EPS&&r.z+r.d<=s.D+EPS;
  const poses=s=>s.units.map(u=>({id:u.id,x:u.x,z:u.z,angle:G.angle(u)}));
  const samePose=(a,b)=>eq(a.x,b.x)&&eq(a.z,b.z)&&eq(G.angle(a),G.angle(b));
  function setPose(u,p){u.x=p.x;u.z=p.z;if(!eq(G.angle(u),p.angle)){u.angle=G.normalize(p.angle);u.rot=Math.round(u.angle/90)%4}}
  function withPoses(scene,ps){const out=clone(scene),map=new Map(ps.map(p=>[p.id,p]));for(const u of out.units)if(map.has(u.id))setPose(u,map.get(u.id));return out}
  function fixedReasons(s){
    const map=new Map(),put=(id,r)=>{if(!map.has(id))map.set(id,r)};
    for(const u of s.units){
      if(u.locked)put(u.id,'已鎖定');
      if(structural(u))put(u.id,'建築');
      if(u.baseY>EPS)put(u.id,'離地設備');
      if(u.model==='standing_person')put(u.id,'人物');
      if(u.decor===true)put(u.id,'裝飾／附屬物');
      if(s.type==='cafe'&&seat(u))put(u.id,'保留桌椅搭配');
    }
    for(const c of s.constraints||[]){put(c.unit,'參考約束');put(c.target,'參考約束')}
    for(const u of s.units.filter(u=>u.baseY>EPS))for(const v of s.units.filter(floor))
      if(G.overlap(G.rectangle(u),G.rectangle(v)))put(v.id,'離地設備下方支承');
    return map;
  }
  function options(s,p={}){
    const fixed=fixedReasons(s), ids=new Set(s.units.map(u=>u.id));
    const requested=p.movableIds===undefined?s.units.filter(u=>!fixed.has(u.id)).map(u=>u.id):p.movableIds;
    if(!Array.isArray(requested)||requested.some(id=>!ids.has(id)||fixed.has(id))||new Set(requested).size!==requested.length)throw Error('可移動設施清單無效');
    const o={movableIds:requested.slice(),relWeight:p.relWeight??0,moveStep:p.moveStep??.5,budget:p.budget??240,iterations:p.iterations??12,mode:p.mode??'local',swaps:p.swaps!==false,moves:p.moves!==false,rotations:p.rotations!==false};
    if(!Number.isFinite(o.relWeight)||o.relWeight<0||o.relWeight>1000||![.25,.5,1].includes(o.moveStep)||!Number.isInteger(o.budget)||o.budget<1||o.budget>2000||!Number.isInteger(o.iterations)||o.iterations<1||o.iterations>30||!['local','exact'].includes(o.mode))throw Error('求解參數無效');
    if(o.mode==='exact'&&o.movableIds.length>6)throw Error('全排列模式最多選擇 6 個設施');
    return o;
  }
  function validateInput(s){
    if(!s||!Number.isFinite(s.W)||!Number.isFinite(s.D)||s.W<4||s.D<4||s.W>40||s.D>40||!Array.isArray(s.units)||s.units.length>120||!Array.isArray(s.links)||s.links.length>400)throw Error('場地或設施格式無效');
    const ids=new Set();
    for(const u of s.units){
      if(typeof u.id!=='string'||ids.has(u.id)||!['x','z','w','d','h','clear','work','side','rot'].every(k=>Number.isFinite(u[k]))||u.w<=0||u.d<=0||u.h<=0||u.clear<0||u.work<0||!Number.isInteger(u.side)||u.side< -1||u.side>3||!Number.isInteger(u.rot)||u.rot<0||u.rot>3||(u.baseY!==undefined&&(!Number.isFinite(u.baseY)||u.baseY<0)))throw Error('設備欄位無效');
      ids.add(u.id);
    }
    for(const l of s.links){
      if(!ids.has(l.a)||!ids.has(l.b)||l.a===l.b||l.frequencyStatus==='unknown'||!Number.isFinite(l.f)||l.f<0)throw Error('物流頻率未知或無效：請先在 From-To 填寫所有頻率（零亦須明確設定）');
      if(l.via!==undefined&&(!Array.isArray(l.via)||l.via.length>40||l.via.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<0||p[0]>s.W||p[1]<0||p[1]>s.D)))throw Error('必經點格式無效');
    }
    for(const r of s.planning?.relationships||[])if(!ids.has(r.a)||!ids.has(r.b)||r.a===r.b||!['A','E','I','O','U','X'].includes(r.rating))throw Error('REL 資料無效');
    const c=s.meta?.entryCorridor;
    if(c&&(!['x','z','w','d'].every(k=>Number.isFinite(c[k]))||c.w<=0||c.d<=0||!bounds(c,s)))throw Error('保留通道格式無效');
    C.validate(s);
    const solved=C.solve(s);
    if(solved.units.some((u,i)=>C.differs(u,s.units[i])))throw Error('既有幾何約束尚未滿足');
    return true;
  }
  // Feasibility is separate from the search. A clearance is a reserved operation area;
  // two clearance zones may share floor area, but equipment may not occupy one.
  function geometry(s,intersect=G.overlap){
    const issues=[],units=s.units.filter(u=>u.model!=='standing_person'),rs=units.map(u=>G.rectangle(u));
    const add=(code,a,b)=>issues.push({code,a:a.id,...(b?{b:b.id}:{})});
    for(let i=0;i<units.length;i++){
      const u=units[i],r=rs[i],c=u.clear>EPS&&floor(u)?G.clearance(u):null;
      if(!bounds(r,s))add('boundary',u);
      if(c&&!bounds(c,s))add('clear-boundary',u);
      if(s.meta?.entryCorridor&&floor(u)&&u.model!=='door'&&intersect(r,s.meta.entryCorridor))add('reserved-corridor',u);
      for(let j=0;j<units.length;j++){
        if(i===j)continue;const v=units[j];
        if(c&&floor(v)&&intersect(c,rs[j]))add('clearance',u,v);
        if(i<j&&!(structural(u)&&structural(v))&&
          (u.baseY||0)<(v.baseY||0)+v.h-EPS&&(v.baseY||0)<(u.baseY||0)+u.h-EPS&&intersect(r,rs[j]))add('collision',u,v);
      }
    }
    return issues;
  }
  // Second overlap implementation: project oriented boxes using analytic half extents.
  // Solver uses polygon SAT; verifier uses this center/radius SAT instead.
  function referenceOverlap(a,b){
    const box=r=>r.oriented||{x:r.x+r.w/2,z:r.z+r.d/2,w:r.w,d:r.d,cos:1,sin:0};
    const A=box(a),B=box(b),axes=u=>[[u.cos,u.sin],[-u.sin,u.cos]],aa=axes(A),bb=axes(B);
    const dot=(u,v)=>u[0]*v[0]+u[1]*v[1],delta=[B.x-A.x,B.z-A.z];
    for(const k of [...aa,...bb]){
      const ra=A.w/2*Math.abs(dot(aa[0],k))+A.d/2*Math.abs(dot(aa[1],k));
      const rb=B.w/2*Math.abs(dot(bb[0],k))+B.d/2*Math.abs(dot(bb[1],k));
      if(Math.abs(dot(delta,k))>=ra+rb-G.EPS)return false;
    }
    return true;
  }
  // 0.25m cells. Conservative inflated OBB covers the full cell and pedestrian radius.
  // Every traversed cell, including each edge between adjacent cells, lies in free space.
  function buildNav(s){
    const nx=Math.floor(s.W/STEP),nz=Math.floor(s.D/STEP),blocked=new Uint8Array(nx*nz);
    const obs=s.units.filter(obstacle).map(u=>({id:u.id,u,box:G.rectangle(u).oriented}));
    const margin=RADIUS+STEP*Math.SQRT2/2, xy=i=>[(i%nx+.5)*STEP,(Math.floor(i/nx)+.5)*STEP];
    for(let i=0;i<blocked.length;i++){
      const [x,z]=xy(i);
      if(x-STEP/2<RADIUS-EPS||z-STEP/2<RADIUS-EPS||x+STEP/2>s.W-RADIUS+EPS||z+STEP/2>s.D-RADIUS+EPS){blocked[i]=1;continue}
      for(const {box:b} of obs){
        const dx=x-b.x,dz=z-b.z;
        if(Math.abs(dx*b.cos+dz*b.sin)<=b.w/2+margin&&Math.abs(-dx*b.sin+dz*b.cos)<=b.d/2+margin){blocked[i]=1;break}
      }
    }
    const cell=p=>{const x=Math.floor(p[0]/STEP),z=Math.floor(p[1]/STEP);return x>=0&&x<nx&&z>=0&&z<nz?z*nx+x:-1};
    return {nx,nz,blocked,obs,xy,cell};
  }
  // Slab intersection on an inflated oriented rectangle. Conservative square inflation.
  function segmentHits(a,b,box,margin=RADIUS){
    const local=p=>{const x=p[0]-box.x,z=p[1]-box.z;return [x*box.cos+z*box.sin,-x*box.sin+z*box.cos]};
    const p=local(a),q=local(b),half=[box.w/2+margin,box.d/2+margin];let lo=0,hi=1;
    for(let k=0;k<2;k++){
      const d=q[k]-p[k];if(Math.abs(d)<EPS){if(Math.abs(p[k])>half[k]+EPS)return false;continue}
      const t1=(-half[k]-p[k])/d,t2=(half[k]-p[k])/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi+EPS)return false;
    }
    return true;
  }
  function station(nav,u,s){
    if(u.baseY>EPS)return null; // no invented vertical access
    const p=G.port(u),d=G.direction(u);
    if(p[0]<RADIUS-EPS||p[1]<RADIUS-EPS||p[0]>s.W-RADIUS+EPS||p[1]>s.D-RADIUS+EPS)return null;
    let best=-1,dist=Infinity;
    const x0=Math.max(0,Math.floor((p[0]-REACH)/STEP)),x1=Math.min(nav.nx-1,Math.floor((p[0]+REACH)/STEP));
    const z0=Math.max(0,Math.floor((p[1]-REACH)/STEP)),z1=Math.min(nav.nz-1,Math.floor((p[1]+REACH)/STEP));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const i=z*nav.nx+x;if(nav.blocked[i])continue;
      const q=nav.xy(i),dx=q[0]-p[0],dz=q[1]-p[1],r=Math.hypot(dx,dz);
      if(r>REACH+EPS||r>=dist-EPS||dx*d[0]+dz*d[1]<RADIUS-EPS)continue;
      if(nav.obs.some(o=>o.id!==u.id&&segmentHits(p,q,o.box)))continue;
      best=i;dist=r;
    }
    return best<0?null:{p,cell:best,dist};
  }
  function neighbors(n,i){
    const x=i%n.nx,z=Math.floor(i/n.nx),out=[];
    if(x+1<n.nx)out.push(i+1);if(z+1<n.nz)out.push(i+n.nx);if(x>0)out.push(i-1);if(z>0)out.push(i-n.nx);
    return out;
  }
  function bfs(n,from,to){
    if(from<0||to<0||n.blocked[from]||n.blocked[to])return null;
    const prev=new Int32Array(n.blocked.length).fill(-1),q=new Int32Array(prev.length);
    let head=0,tail=1;q[0]=from;prev[from]=from;
    while(head<tail){const i=q[head++];if(i===to)break;for(const j of neighbors(n,i))if(!n.blocked[j]&&prev[j]<0){prev[j]=i;q[tail++]=j}}
    if(prev[to]<0)return null;const path=[];for(let i=to;;i=prev[i]){path.push(i);if(i===from)break}return path.reverse();
  }
  function planRoute(n,a,b,link){
    if(!a||!b)return null;
    const points=link.via||[], stops=[a.cell,...points.map(p=>n.cell(p)),b.cell],legs=[],path=[a.p,n.xy(a.cell)];
    if(stops.some(i=>i<0||n.blocked[i]))return null;
    for(let k=1;k<stops.length;k++){
      const cells=bfs(n,stops[k-1],stops[k]);if(!cells)return null;
      legs.push(cells);path.push(...cells.slice(1).map(n.xy));
      if(k<=points.length)path.push(points[k-1],n.xy(stops[k])); // exact visit, return to graph
    }
    path.push(b.p);
    return {length:length(path),path,legs,stops};
  }
  const weights={A:4,E:3,I:2,O:1,U:0};
  function relRows(s,by){
    const span=Math.hypot(s.W,s.D);
    return (s.planning?.relationships||[]).map(r=>{const a=by.get(r.a),b=by.get(r.b),d=Math.hypot(a.x-b.x,a.z-b.z);return {...r,distance:d,penalty:r.rating==='X'?4*Math.max(0,span-d):weights[r.rating]*d}});
  }
  function evaluate(s,o,skipRoutes=false){
    const issues=geometry(s),by=new Map(s.units.map(u=>[u.id,u])),rels=relRows(s,by),relPenalty=rels.reduce((sum,r)=>sum+r.penalty,0);
    // Infeasible geometry is sufficient to reject a candidate. Baseline/final are fully scored.
    if(skipRoutes&&issues.length)return {issues,rows:[],rels,relPenalty,flow:null,missing:null,objective:null,feasible:false};
    const nav=buildNav(s),stations=new Map(),st=id=>{if(!stations.has(id))stations.set(id,station(nav,by.get(id),s));return stations.get(id)};
    let missing=0,flow=0,lift=0;
    const rows=s.links.map((l,index)=>{
      const r=planRoute(nav,st(l.a),st(l.b),l);
      if(!r&&l.f>0)missing++;
      if(r)flow+=l.f*r.length;
      lift+=l.f*Math.abs(by.get(l.a).work-by.get(l.b).work);
      return {index,a:l.a,b:l.b,frequency:l.f,source:l.frequencyStatus||'unspecified',distance:r?r.length:null,weighted:r?r.length*l.f:null,route:r};
    });
    const feasible=!issues.length&&!missing;
    return {issues,rows,rels,relPenalty,flow:missing?null:flow,partialFlow:flow,missing,lift,objective:feasible?flow+o.relWeight*relPenalty:null,feasible};
  }
  const summary=e=>({feasible:e.feasible,issues:e.issues,missing:e.missing,flow:e.flow,partialFlow:e.partialFlow,relPenalty:e.relPenalty,lift:e.lift,objective:e.objective});
  function rank(e){return [e.issues.length,e.missing??Infinity,e.objective??Infinity]}
  function better(a,b){const A=rank(a),B=rank(b);for(let i=0;i<A.length;i++){if(A[i]===B[i])continue;return A[i]<B[i]-EPS}return false}
  function* candidates(s,o){
    const by=new Map(s.units.map(u=>[u.id,u])),us=o.movableIds.map(id=>by.get(id));
    // Interleave moves/rotations/swaps so a small budget does not only examine swaps.
    for(const u of us){
      if(o.moves)for(const [dx,dz] of [[o.moveStep,0],[-o.moveStep,0],[0,o.moveStep],[0,-o.moveStep]])yield {kind:'move',poses:[{id:u.id,x:u.x+dx,z:u.z+dz,angle:G.angle(u)}]};
      if(o.rotations&&u.dimensionLocks?.angle===undefined)for(const a of [90,-90])yield {kind:'rotate',poses:[{id:u.id,x:u.x,z:u.z,angle:G.normalize(G.angle(u)+a)}]};
      if(o.swaps)for(const v of us.slice(us.indexOf(u)+1))if(!eq(u.x,v.x)||!eq(u.z,v.z))yield {kind:'swap',poses:[{id:u.id,x:v.x,z:v.z,angle:G.angle(u)},{id:v.id,x:u.x,z:u.z,angle:G.angle(v)}]};
    }
  }
  function* permutations(xs){if(!xs.length){yield [];return}for(let i=0;i<xs.length;i++)for(const tail of permutations(xs.filter((_,j)=>i!==j)))yield [xs[i],...tail]}
  function* assignments(s,o){
    const by=new Map(s.units.map(u=>[u.id,u])),us=o.movableIds.map(id=>by.get(id)),slots=us.map(u=>[u.x,u.z]);
    for(const perm of permutations(slots.map((_,i)=>i)))yield {kind:'assignment',poses:us.map((u,i)=>({id:u.id,x:slots[perm[i]][0],z:slots[perm[i]][1],angle:G.angle(u)}))};
  }
  function optimize(input,params={},onProgress=()=>{}){
    validateInput(input);const original=clone(input);const o=options(original,params);
    if(!o.movableIds.length)throw Error('沒有可移動的設施');
    if(!original.links.some(l=>l.f>0)&&!(o.relWeight>0&&original.planning?.relationships?.some(r=>r.rating!=='U')))throw Error('請先設定正流量，或啟用有意義的 REL 權重');
    const before=evaluate(original,o);let current=original,best=before,count=0,stop='iteration-limit',iterations=0;
    const trace=[{iteration:0,poses:poses(original),metrics:summary(before),kind:'initial'}],ledger=[];
    const record=(candidate,e,i,base)=>{const row={number:++count,iteration:i,kind:candidate.kind,poses:candidate.poses,metrics:summary(e),decision:e.issues.length?'geometry':e.missing?'unreachable':better(e,base)?'candidate':'not-better'};ledger.push(row);if(count%10===0)onProgress({count,iteration:i,best:summary(best)});return row};
    const accept=(c,e,row,i)=>{current=c;best=e=e.issues.length?evaluate(c,o):e;row.metrics=summary(e);row.decision='accepted';trace.push({iteration:i,kind:row.kind,candidate:row.number,poses:poses(c),metrics:summary(e)})};
    if(o.mode==='exact'){
      stop='exhaustive';iterations=1;
      for(const candidate of assignments(original,o)){
        const c=withPoses(original,candidate.poses),e=evaluate(c,o,true),row=record(candidate,e,1,best);
        if(better(e,best))accept(c,e,row,1);
      }
    }else{
      outer:for(let i=1;i<=o.iterations;i++){
        iterations=i;let winner=null;
        for(const candidate of candidates(current,o)){
          if(count>=o.budget){stop='candidate-limit';if(winner)accept(winner.c,winner.e,winner.row,i);break outer}
          const c=withPoses(current,candidate.poses),e=evaluate(c,o,true),row=record(candidate,e,i,best);
          if(better(e,best)&&(!winner||better(e,winner.e)))winner={c,e,row};
        }
        if(!winner){stop='local-stationary';break}
        accept(winner.c,winner.e,winner.row,i);
      }
    }
    // Complete route evidence even if search pruned infeasible candidates.
    const after=evaluate(current,o),check=verify(original,current,after,o),beforeCheck=verify(original,original,before,o);
    const comparison=o.mode==='exact'&&after.feasible&&check.ok?compareSwapScope(original,o,after):null;
    if(comparison?.absoluteGap< -EPS){check.ok=false;check.errors.push('pairwise result contradicts exhaustive search')}
    return {version:VERSION,comparison,model:{step:STEP,radius:RADIUS,reach:REACH,relWeights:{...weights,X:4}},options:o,original,scene:current,before,after,trace,ledger,iterations,evaluated:count,stop,verification:check,beforeVerification:beforeCheck,
      exactCertificate:o.mode==='exact'&&after.feasible&&check.ok?{scope:'selected original center slots, original orientations, fixed other units',assignments:count,objective:after.objective}:null};
  }
  function compareSwapScope(original,o,exact){
    const pairwise=optimize(original,{...o,mode:'local',swaps:true,moves:false,rotations:false});
    const value=pairwise.verification.ok&&pairwise.after.feasible?pairwise.after.objective:null;
    return {method:'pairwise only, same original slots and orientations',objective:value,evaluated:pairwise.evaluated,stop:pairwise.stop,verified:pairwise.verification.ok,absoluteGap:value===null?null:value-exact.objective,
      gapPercent:value===null||exact.objective<=EPS?null:100*(value-exact.objective)/exact.objective};
  }
  // Independent shortest-distance reference uses a breadth wavefront from the target
  // rather than trusting search's predecessor list. Shared occupancy definition by design.
  function referenceDistances(n,target){
    const d=new Int32Array(n.blocked.length).fill(-1);if(target<0||n.blocked[target])return d;
    let frontier=[target];d[target]=0;let level=0;
    while(frontier.length){const next=[];for(const i of frontier){
      const x=i%n.nx,z=(i/n.nx)|0;
      for(const [xx,zz] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]])if(xx>=0&&xx<n.nx&&zz>=0&&zz<n.nz){const j=zz*n.nx+xx;if(!n.blocked[j]&&d[j]===-1){d[j]=level+1;next.push(j)}}
    }frontier=next;level++}
    return d;
  }
  function verify(original,s,e,o){
    if(!s||!Array.isArray(s.units)||!e||!Array.isArray(e.rows))return {ok:false,errors:['malformed verification input']};
    const errors=[],fail=t=>errors.push(t),by=new Map(s.units.map(u=>[u.id,u])),movable=new Set(o.movableIds);
    try{options(original,o)}catch(err){fail(err.message)}
    const normalized=clone(s);normalized.units=normalized.units.map(u=>{
      const old=original.units.find(v=>v.id===u.id);if(!old){fail('unexpected unit '+u.id);return u}
      if(!movable.has(u.id)&&!samePose(old,u))fail('fixed unit moved: '+u.id);
      if(old.dimensionLocks?.angle!==undefined&&!eq(G.angle(old),G.angle(u)))fail('locked angle changed: '+u.id);
      return {...u,x:old.x,z:old.z,rot:old.rot,...(old.angle!==undefined?{angle:old.angle}:{})};
    });
    normalized.units.forEach((u,i)=>{if(original.units[i]?.angle===undefined)delete u.angle});
    if(JSON.stringify(normalized)!==JSON.stringify(original))fail('non-pose input data changed');
    try{validateInput(s)}catch(err){fail(err.message)}
    const hard=geometry(s,referenceOverlap);if(JSON.stringify(hard)!==JSON.stringify(e.issues))fail('geometry audit mismatch');if(hard.length)fail('geometry conflicts: '+hard.length);
    const nav=buildNav(s),cache=new Map(),get=id=>{if(!cache.has(id))cache.set(id,station(nav,by.get(id),s));return cache.get(id)};
    let weighted=0,missing=0,checked=0;
    if(e.rows.length!==s.links.length)fail('route count mismatch');
    for(let index=0;index<s.links.length;index++){
      const l=s.links[index],row=e.rows[index],a=get(l.a),b=get(l.b),ps=l.via||[];
      const stops=a&&b?[a.cell,...ps.map(nav.cell),b.cell]:[];
      let expected=null;
      if(stops.length&&stops.every(i=>i>=0&&!nav.blocked[i])){
        let v=a.dist+b.dist,possible=true;for(let j=1;j<stops.length;j++){
          const steps=referenceDistances(nav,stops[j])[stops[j-1]];if(steps<0){possible=false;break}v+=STEP*steps;if(j<=ps.length)v+=2*distance(ps[j-1],nav.xy(stops[j]));
        }if(possible)expected=v;
      }
      if(!row||row.a!==l.a||row.b!==l.b||row.frequency!==l.f){fail('row input mismatch '+index);continue}
      if(expected===null){if(l.f>0)missing++;if(row.route||row.distance!==null||row.weighted!==null)fail('unreachable route reported '+index);continue}
      if(!row.route||!eq(row.distance,expected)||!eq(row.weighted,expected*l.f)||!eq(row.route.length,expected)){fail('distance/weight mismatch '+index);continue}
      const r=row.route, rebuilt=[a.p,nav.xy(a.cell)];
      if(!Array.isArray(r.legs)||!Array.isArray(r.path)||r.path.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))||r.legs.some(leg=>!Array.isArray(leg))){fail('malformed route certificate '+index);continue}
      if(r.legs.length!==stops.length-1||JSON.stringify(r.stops)!==JSON.stringify(stops))fail('waypoint certificate mismatch '+index);
      for(let j=0;j<r.legs.length;j++){
        const cells=r.legs[j];if(!cells.length||cells[0]!==stops[j]||cells.at(-1)!==stops[j+1])fail('leg endpoints '+index);
        for(let k=0;k<cells.length;k++){
          const cell=cells[k];if(!Number.isInteger(cell)||cell<0||cell>=nav.blocked.length||nav.blocked[cell]||k>0&&!neighbors(nav,cells[k-1]).includes(cell))fail('blocked or discontinuous grid path '+index);
        }
        rebuilt.push(...cells.slice(1).map(nav.xy));if(j<ps.length)rebuilt.push(ps[j],nav.xy(stops[j+1]));
      }
      rebuilt.push(b.p);
      if(JSON.stringify(rebuilt)!==JSON.stringify(r.path)||!eq(length(r.path),expected))fail('path certificate mismatch '+index);
      for(let k=1;k<r.path.length;k++){
        const p=r.path[k-1],q=r.path[k],exempt=k===1?l.a:k===r.path.length-1?l.b:null;
        if([p,q].some(v=>v[0]<RADIUS-EPS||v[1]<RADIUS-EPS||v[0]>s.W-RADIUS+EPS||v[1]>s.D-RADIUS+EPS)||nav.obs.some(ob=>ob.id!==exempt&&segmentHits(p,q,ob.box)))fail('path intersects expanded obstacle '+index);
      }
      weighted+=expected*l.f;checked++;
    }
    const rel=relRows(s,by).reduce((v,r)=>v+r.penalty,0);
    if(missing)fail('positive-flow unreachable: '+missing);
    if(e.missing!==missing||!eq(e.relPenalty,rel)||(!missing&&!eq(e.flow,weighted))||(!hard.length&&!missing&&!eq(e.objective,weighted+o.relWeight*rel)))fail('aggregate mismatch');
    return {ok:errors.length===0,errors:[...new Set(errors)],checkedRoutes:checked,positiveUnreachable:missing,weighted:missing?null:weighted,method:'independent box-projection SAT + wavefront distance + certificate segment collision + input and constraint replay'};
  }
  // Known, artificial four-facility example; no participant or café-study data.
  function demo(){
    const names=['收料','加工','檢驗','出貨'],slots=[[2,2],[8,2],[2,6],[8,6]];
    return {name:'四設施合成基準',type:'factory',id:'A',W:10,D:8,units:[0,1,2,3].map((i)=>({id:'bench'+i,name:names[i],model:'workbench_double',x:slots[i][0],z:slots[i][1],w:1,d:1,h:1,clear:.25,side:2,work:.9,rot:0,locked:false,tone:'default'})),links:[[0,3,50],[3,1,10],[1,2,30]].map(([a,b,f])=>({a:'bench'+a,b:'bench'+b,f,frequencyStatus:'assumed'})),constraints:[]};
  }
  return {VERSION,STEP,RADIUS,REACH,options,fixedReasons,validateInput,geometry,buildNav,station,bfs,planRoute,evaluate,verify,optimize,withPoses,poses,demo,referenceDistances,referenceOverlap};
});
