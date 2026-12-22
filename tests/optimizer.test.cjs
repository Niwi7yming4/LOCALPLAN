/* Experimental solver regression and reproducible benchmark. */
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('../js/optimizer'),{LPGeometry:G,LPConstraints:C}=require('../js/constraint-engine');
const clone=structuredClone,near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const unit=(id,x,z,extras={})=>({id,name:id,model:'workbench_double',x,z,w:.8,d:.8,h:1,clear:0,side:2,work:.9,rot:0,locked:false,tone:'default',...extras});
const scene=(units,links=[])=>({id:'A',type:'factory',name:'test',W:8,D:8,units,links,constraints:[]});
const link=(a,b,f=10,extras={})=>({a,b,f,...extras});
const opt=s=>O.options(s);
test('known 4-neighbor obstacle detour and disconnected cells',()=>{
  const n={nx:5,nz:3,blocked:new Uint8Array(15)};
  n.blocked[7]=1;
  const path=O.bfs(n,5,9);
  assert.equal(path.length-1,6);assert.equal(O.referenceDistances(n,9)[5],6);
  for(const i of [2,7,12])n.blocked[i]=1;
  assert.equal(O.bfs(n,5,9),null);assert.equal(O.referenceDistances(n,9)[5],-1);
});
test('four facilities: enumerate 24 distinct assignments and independently score all from wavefront distances',()=>{
  const s=O.demo(),input=JSON.stringify(s),r=O.optimize(s,{mode:'exact'}),o=r.options;
  assert.equal(JSON.stringify(s),input);assert.equal(r.evaluated,24);assert.equal(r.stop,'exhaustive');
  assert.equal(new Set(r.ledger.map(x=>JSON.stringify(x.poses))).size,24);
  // Independent exhaustive permutation loops and graph-distance calculation.
  const us=s.units;let best=Infinity,count=0;
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++)for(let d=0;d<4;d++){
    if(new Set([a,b,c,d]).size!==4)continue;
    const q=clone(s);[a,b,c,d].forEach((v,i)=>{q.units[i].x=us[v].x;q.units[i].z=us[v].z});
    const nav=O.buildNav(q),stations=new Map(q.units.map(u=>[u.id,O.station(nav,u,q)]));
    let value=0;for(const l of q.links){const x=stations.get(l.a),y=stations.get(l.b);assert.ok(x&&y);const steps=O.referenceDistances(nav,y.cell)[x.cell];assert.ok(steps>=0);value+=l.f*(x.dist+y.dist+steps*O.STEP)}
    assert.equal(O.geometry(q).length,0);best=Math.min(best,value);count++;
  }
  assert.equal(count,24);near(r.after.objective,best);near(best,571.1512473537886);
  near(r.before.flow,926.1512473537884);assert.ok(r.beforeVerification.ok);assert.ok(r.verification.ok);assert.equal(r.exactCertificate.assignments,24);
  const local=O.optimize(s,{moves:false,rotations:false,budget:200});
  assert.ok(local.after.objective+1e-7>=best);assert.ok(local.after.objective<r.before.objective);assert.ok(local.verification.ok);assert.equal(local.exactCertificate,null);
  assert.deepEqual(O.optimize(s,{mode:'exact'}),r); // deterministic evidence
});
test('local search retains dimensions, input frequencies, fixed poses and angle lock; accepted objectives decrease',()=>{
  const s=O.demo();s.units[0].locked=true;s.units[1].dimensionLocks={angle:0,w:1};const original=clone(s);
  const r=O.optimize(s,{budget:160});assert.ok(r.verification.ok);assert.deepEqual(s,original);assert.deepEqual(r.scene.units[0],s.units[0]);assert.equal(G.angle(r.scene.units[1]),0);
  assert.deepEqual(r.scene.links,s.links);assert.ok(r.after.objective<r.before.objective);
  for(let i=1;i<r.trace.length;i++)assert.ok(r.trace[i].metrics.objective<r.trace[i-1].metrics.objective);
  assert.ok(r.evaluated<=160);assert.equal(r.ledger.filter(t=>t.decision==='accepted').length,r.trace.length-1);
});
test('geometry rejects rotations into boundary, collisions, clearance and reserved corridor',()=>{
  const q=scene([unit('a',.5,1,{w:.8,d:2,angle:45}),unit('b',3,3,{clear:1}),unit('c',3,4.1),unit('d',5,5),unit('e',5.1,5)]);
  q.meta={entryCorridor:{x:4.5,z:4,w:2,d:3}};const codes=O.geometry(q).map(x=>x.code);
  for(const x of ['boundary','clearance','collision','reserved-corridor'])assert.ok(codes.includes(x),x);
});
test('reference constraints and supported elevated facilities are conservatively immovable',()=>{
  const s=scene([unit('a',2,2),unit('b',4,2),unit('c',5,5),unit('raised',5,5,{baseY:1.1})]);
  s.constraints=[{unit:'b',target:'a',position:'right',gap:1.2,orientation:'parallel'}];assert.ok(C.solve(s));
  const fixed=O.fixedReasons(s);for(const id of ['a','b','c','raised'])assert.ok(fixed.has(id));
  assert.throws(()=>O.options(s,{movableIds:['a']}),/清單無效/);
});
test('positive-flow wall blockage cannot be optimized into a lower cost; zero flow remains explicit',()=>{
  const s=scene([unit('a',2,2),unit('b',6,2),unit('wall',4,4,{model:'wall_segment',locked:true,w:.3,d:8,h:2.7})],[link('a','b'),link('b','a',0)]);
  const o=opt(s),e=O.evaluate(s,o);assert.equal(e.flow,null);assert.equal(e.missing,1);assert.equal(e.rows[0].weighted,null);assert.equal(e.rows[1].distance,null);assert.equal(e.feasible,false);
  const r=O.optimize(s,{mode:'exact'});assert.equal(r.after.feasible,false);assert.equal(r.after.flow,null);assert.equal(r.verification.ok,false);assert.equal(r.exactCertificate,null);
});
test('unknown and invalid flows fail before search; not silently treated as zero',()=>{
  for(const f of [NaN,-1,undefined,Infinity]){const s=O.demo();s.links[0].f=f;assert.throws(()=>O.optimize(s),/頻率/)}
  const s=O.demo();s.links[0].frequencyStatus='unknown';assert.throws(()=>O.optimize(s),/頻率/);
});
test('precise waypoint visit is preserved and obstacle crossing is rejected',()=>{
  const s=scene([unit('a',2,2),unit('b',6,2)],[link('a','b',10,{via:[[4.07,5.08]]})]);
  const e=O.evaluate(s,opt(s));assert.ok(e.feasible);assert.ok(e.rows[0].route.path.some(p=>p[0]===4.07&&p[1]===5.08));assert.ok(O.verify(s,s,e,opt(s)).ok);
  const blocked=clone(s);blocked.units.push(unit('block',4.07,5.08,{locked:true}));const f=O.evaluate(blocked,opt(blocked));assert.equal(f.rows[0].route,null);assert.equal(f.flow,null);
});
test('station connector cannot jump through obstacle; unsupported elevated port is unavailable',()=>{
  const s=scene([unit('a',2,2),unit('b',6,2),unit('block',2,2.95,{w:2,d:.5,locked:true})],[link('a','b')]);
  const nav=O.buildNav(s);assert.equal(O.station(nav,s.units[0],s),null);
  s.units[0].baseY=1;assert.equal(O.station(O.buildNav(s),s.units[0],s),null);
});
test('reverse flow is independently weighted; REL weight is opt-in and distinct',()=>{
  const s=scene([unit('a',2,2),unit('b',6,2)],[link('a','b',10),link('b','a',3)]);
  s.planning={relationships:[{a:'a',b:'b',rating:'X',reason:'separate'}]};
  const a=O.evaluate(s,O.options(s,{relWeight:0})),b=O.evaluate(s,O.options(s,{relWeight:2}));
  near(a.rows[0].distance,a.rows[1].distance);near(a.flow,a.rows[0].distance*13);near(a.objective,a.flow);near(b.objective,b.flow+2*b.relPenalty);
});
test('checker rejects forged total, path certificate and edits to original data',()=>{
  const r=O.optimize(O.demo(),{mode:'exact'}),e=clone(r.after);
  e.flow=0;assert.equal(O.verify(r.original,r.scene,e,r.options).ok,false);
  const p=clone(r.after);p.rows[0].route.path.splice(1,1);assert.equal(O.verify(r.original,r.scene,p,r.options).ok,false);
  const altered=clone(r.scene);altered.links[0].f=0;assert.equal(O.verify(r.original,altered,r.after,r.options).ok,false);
  const n=clone(r.after);n.rows[0].route.legs=null;assert.equal(O.verify(r.original,r.scene,n,r.options).ok,false);
});
test('infeasible original café is reported honestly; adjusted scenario repairs positive-flow access without moving seats or bar',()=>{
  const original=require('../examples/cafe-owner-original.json').s,adjusted=require('../examples/cafe-owner-adjusted.json').s;
  const a=O.optimize(original,{budget:240}),b=O.optimize(adjusted,{budget:240});
  assert.equal(a.before.feasible,false);assert.ok(a.before.issues.some(i=>i.code==='reserved-corridor'));assert.equal(a.verification.ok,false);
  assert.equal(b.before.feasible,false);assert.equal(b.before.missing,2);assert.ok(b.after.feasible);assert.ok(b.verification.ok);assert.equal(b.after.missing,0);
  for(const [id] of O.fixedReasons(adjusted))assert.deepEqual(b.scene.units.find(u=>u.id===id),adjusted.units.find(u=>u.id===id));
  assert.deepEqual(b.scene.links,adjusted.links);
});
test('independent projected-box overlap agrees with polygon SAT across rotated fixtures',()=>{
  for(let i=0;i<64;i++){
    const a=G.rectangle(unit('a',3,3,{w:1.7,d:.6,angle:i*5%360}));
    const b=G.rectangle(unit('b',3+(i%7)*.32,3+(i%5)*.29,{w:1.1,d:1.4,angle:i*13%360}));
    assert.equal(O.referenceOverlap(a,b),G.overlap(a,b));
  }
});
test('exact result reports actual same-scope pairwise optimality gap',()=>{
  const r=O.optimize(O.demo(),{mode:'exact'});
  assert.equal(r.comparison.verified,true);assert.equal(r.comparison.evaluated,18);near(r.comparison.absoluteGap,0);near(r.comparison.gapPercent,0);
});
