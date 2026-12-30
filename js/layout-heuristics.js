/* LOCALPLAN © 2026 project team / Niwi7yming4. All rights reserved. See LICENSE. */
/* Educational rectangular-block heuristics, based on Facilities Planning Ch.6:
 * BLOCPLAN (bands + pairwise exchange); SPIRAL (hex graph + layered conversion).
 * Pure engine: no canvas, DOM, or mutation of source project. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.LPLayout=api;})(globalThis,function(){
'use strict';
const EPS=1e-7, REL={A:10,E:5,I:2,O:1,U:0,X:-10}, key=(a,b)=>[a,b].sort().join('|');
const sum=a=>a.reduce((s,v)=>s+v,0), positive=x=>Number.isFinite(x)&&x>0;
function prepare(input){
 const {W,D}=input;
 if(!positive(W)||!positive(D)||W>10000||D>10000)throw Error('場地長寬須為正數（上限 10000）');
 if(!Array.isArray(input.departments)||input.departments.length<2||input.departments.length>20)throw Error('需有 2–20 個部門');
 const depts=input.departments.map(a=>({...a,id:String(a.id),name:String(a.name||a.id),ratio:a.ratio??3,perimeter:a.perimeter??null,penalty:a.penalty??0,external:a.external??0}));
 const ids=new Set();
 for(const a of depts){if(!/^[A-Za-z0-9_-]{1,32}$/.test(a.id)||a.id==='__unused'||ids.has(a.id)||!positive(a.area)||!Number.isFinite(a.ratio)||a.ratio<1||a.perimeter!==null&&(!Number.isFinite(a.perimeter)||a.perimeter<1)||![a.penalty,a.external].every(x=>Number.isFinite(x)&&x>=0))throw Error('部門編號、面積、比例或懲罰不合法：'+a.id);ids.add(a.id);}
 const rel=new Map(),flow=new Map();
 for(const r of input.pairs||[]){if(!ids.has(r.a)||!ids.has(r.b)||r.a===r.b||rel.has(key(r.a,r.b)))throw Error('重複或不合法的關係配對');if(!Object.hasOwn(REL,r.rating))throw Error('REL 須為 A/E/I/O/U/X');if(r.flow!==null&&r.flow!==undefined&&(!Number.isFinite(r.flow)||r.flow<0))throw Error('流量須為非負數或未知');rel.set(key(r.a,r.b),REL[r.rating]);if(r.flow!==null&&r.flow!==undefined)flow.set(key(r.a,r.b),r.flow);}
 const total=sum(depts.map(a=>a.area)), remaining=W*D-total;
 if(remaining < -EPS)throw Error('部門總面積超過場地，請修改需求');
 if(remaining>EPS)depts.push({id:'__unused',name:'未分配空間',area:remaining,ratio:1,perimeter:null,penalty:0,external:0,dummy:true});
 const count=ids.size*(ids.size-1)/2;
 return {W,D,depts,rel,flow,unknown:count-flow.size,unrated:count-rel.size,byId:new Map(depts.map(a=>[a.id,a]))};
}
function blocks(data,bands,transpose=false){
 const width=transpose?data.D:data.W,depth=transpose?data.W:data.D; let y=0;
 const out=[];
 for(const band of bands){let h=sum(band.map(id=>data.byId.get(id).area))/width,x=0;for(const id of band){const a=data.byId.get(id),w=a.area/h;out.push({...a,x:transpose?y:x,y:transpose?x:y,w:transpose?h:w,h:transpose?w:h});x+=w;}y+=h;}
 return out;
}
function touches(a,b){return (Math.abs(a.x+a.w-b.x)<EPS||Math.abs(b.x+b.w-a.x)<EPS)&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>EPS||(Math.abs(a.y+a.h-b.y)<EPS||Math.abs(b.y+b.h-a.y)<EPS)&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>EPS;}
function metrics(data,layout){
 let PA=0,NA=0,PS=0,NS=0,rds=0,internal=0,external=0,penalty=0,perimeterExcess=0;
 const weights=[],distances=[],pairs=[],shapes=[];
 const real=layout.filter(a=>!a.dummy);
 for(let i=0;i<real.length;i++){const a=real[i],cx=a.x+a.w/2,cy=a.y+a.h/2,ratio=Math.max(a.w/a.h,a.h/a.w),perimeter=(a.w+a.h)/(2*Math.sqrt(a.area)),p=a.penalty*Math.max(0,ratio-a.ratio);
  penalty+=p;perimeterExcess+=a.perimeter===null?0:Math.max(0,perimeter-a.perimeter);external+=a.external*Math.min(cx,cy,data.W-cx,data.D-cy);shapes.push({id:a.id,ratio,perimeter,penalty:p,ratioOK:ratio<=a.ratio+EPS,perimeterOK:a.perimeter===null||perimeter<=a.perimeter+EPS});
  for(let j=i+1;j<real.length;j++){const b=real[j],k=key(a.id,b.id),r=data.rel.get(k)||0,f=data.flow.get(k),adj=touches(a,b),d=Math.abs(cx-b.x-b.w/2)+Math.abs(cy-b.y-b.h/2);if(r>0){if(adj)PA+=r;else PS+=r;}else if(r<0){if(adj)NA+=r;else NS+=r;}rds+=r*d;if(f!==undefined)internal+=f*d;weights.push(r);distances.push(d);pairs.push({a:a.id,b:b.id,weight:r,flow:f??null,distance:d,adjacent:adj});}
 }
 weights.sort((a,b)=>a-b);distances.sort((a,b)=>a-b);
 const UB=sum(weights.map((w,i)=>w*distances[i])),LB=sum(weights.map((w,i)=>w*distances[distances.length-1-i]));
 return {adjacency:PA+NA,PA,NA,PS,NS,efficiency:PA+PS-NS-NA>EPS?(PA-NS)/(PA+PS-NS-NA):null,normalizedAdj:PA+PS>EPS?(PA+NA)/(PA+PS):null,rds,UB,LB,rScore:UB-LB>EPS?(UB-rds)/(UB-LB):null,internal,external,flowDistance:internal+external,penalty,shapeDistance:internal+external+penalty,perimeterExcess,unknown:data.unknown,unrated:data.unrated,pairs,shapes};
}
function rng(seed){let x=(Number(seed)>>>0)||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function shuffle(a,r){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function partition(a,k,r){let cuts=shuffle(Array.from({length:a.length-1},(_,i)=>i+1),r).slice(0,k-1).sort((a,b)=>a-b);return [0,...cuts].map((v,i)=>a.slice(v,cuts[i]??a.length));}
function improve(data,bands,transpose,cost,triples=false){
 let layout=blocks(data,bands,transpose),m=metrics(data,layout),z=cost(m),trace=[z],tested=0,rounds=0;
 let sizes=bands.map(b=>b.length),flat=bands.flat();
 const split=a=>{let i=0;return sizes.map(n=>{const b=a.slice(i,i+n);i+=n;return b;});};
 // Steepest descent, each trial regenerates dimensions and centroids.
 while(rounds<18){let best=z,bestOrder=null,bestLayout,bestMetrics;
  const check=a=>{const l=blocks(data,split(a),transpose),v=metrics(data,l),c=cost(v);tested++;if(c<best-EPS){best=c;bestOrder=a;bestLayout=l;bestMetrics=v;}};
  for(let i=0;i<flat.length;i++)for(let j=i+1;j<flat.length;j++){let a=flat.slice();[a[i],a[j]]=[a[j],a[i]];check(a);}
  if(triples&&!bestOrder&&flat.length<=12)for(let i=0;i<flat.length;i++)for(let j=i+1;j<flat.length;j++)for(let k=j+1;k<flat.length;k++){let a=flat.slice();[a[i],a[j],a[k]]=[a[j],a[k],a[i]];check(a);a=flat.slice();[a[i],a[j],a[k]]=[a[k],a[i],a[j]];check(a);}
  if(!bestOrder)break;flat=bestOrder;layout=bestLayout;m=bestMetrics;z=best;trace.push(z);rounds++;
 }
 return {bands:split(flat),transpose,layout,metrics:m,objectiveValue:z,trace,tested,rounds,limitReached:rounds===18};
}
const dirs=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]],cell=(q,r)=>q+','+r;
function hexGraph(data,tuple='ternary',seed=1){
 const random=rng(seed),remaining=data.depts.map(a=>a.id),placed=[],used=new Set();
 const weight=(a,b)=>data.rel.get(key(a,b))||0;
 const strength=a=>sum(remaining.filter(b=>a!==b).map(b=>weight(a,b)));
 const first=tuple==='null'?remaining[Math.floor(random()*remaining.length)]:remaining.slice().sort((a,b)=>strength(b)-strength(a)||a.localeCompare(b))[0];
 placed.push({id:first,q:0,r:0,adjusted:strength(first)});used.add('0,0');remaining.splice(remaining.indexOf(first),1);
 while(remaining.length){let candidates=new Map();for(const p of placed)for(const [dq,dr] of dirs){const q=p.q+dq,r=p.r+dr,k=cell(q,r);if(!used.has(k))candidates.set(k,{q,r});}
  const choices=[];
  for(const id of remaining)for(const c of candidates.values()){const neighbors=placed.filter(p=>dirs.some(([dq,dr])=>p.q===c.q+dq&&p.r===c.r+dr));const ws=neighbors.map(p=>weight(id,p.id)).sort((a,b)=>b-a);let adj=sum(ws),adjusted=tuple==='unary'?sum(data.depts.filter(a=>a.id!==id).map(a=>weight(id,a.id))):tuple==='binary'?ws[0]:tuple==='ternary'?sum(ws.slice(0,2)):random();choices.push({...c,id,adjusted,adj,neighbors:neighbors.map(n=>n.id)});}
  choices.sort((a,b)=>b.adjusted-a.adjusted||b.adj-a.adj||Math.max(Math.abs(a.q),Math.abs(a.r),Math.abs(a.q+a.r))-Math.max(Math.abs(b.q),Math.abs(b.r),Math.abs(b.q+b.r))||a.id.localeCompare(b.id)||a.q-b.q||a.r-b.r);
  const p=choices[0];placed.push(p);used.add(cell(p.q,p.r));remaining.splice(remaining.indexOf(p.id),1);
 }
 return placed;
}
function layers(graph,axis){const group=new Map();for(const p of graph){const layer=axis===0?p.r:axis===1?p.q:p.q+p.r;const row=group.get(layer)||[];row.push(p);group.set(layer,row);}return [...group].sort((a,b)=>a[0]-b[0]).map(([,row])=>row.sort((a,b)=>axis===1?a.r-b.r:a.q-b.q).map(p=>p.id));}
// Convert explicitly supplied directed flows into flow-between. Unknown is never zero.
function flowBetween(ids,arcs){
 const map=new Map();
 for(const a of arcs){if(!ids.includes(a.a)||!ids.includes(a.b)||a.a===a.b||map.has(a.a+'|'+a.b)||a.flow!==null&&(!Number.isFinite(a.flow)||a.flow<0))throw Error('From-To 配對或流量不合法');map.set(a.a+'|'+a.b,a.flow);}
 const out=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){let a=ids[i],b=ids[j],f=map.get(a+'|'+b),g=map.get(b+'|'+a);out.push({a,b,flow:f==null||g==null?null:f+g});}return out;
}
function inferREL(pairs){
 if(!pairs.length||pairs.some(p=>!Number.isFinite(p.flow)||p.flow<0))throw Error('先完成雙向流量，缺值不可推定 REL');
 const max=Math.max(...pairs.map(p=>p.flow));
 return pairs.map(p=>({...p,rating:p.rating||(!max?'U':['U','O','I','E','A'][Math.min(4,Math.max(0,Math.ceil(p.flow/max*5)-1))])}));
}
function solve(input,options={}){
 const data=prepare(input),algorithm=options.algorithm||'blocplan',objective=options.objective||(algorithm==='spiral'?'shapeDistance':'adjacency');
 if(!['blocplan','spiral'].includes(algorithm)||!['adjacency','rds','flowDistance','shapeDistance'].includes(objective))throw Error('未知演算法或目標');
 if(['flowDistance','shapeDistance'].includes(objective)&&data.unknown)throw Error('距離目標需要每組部門流量（無流量填 0；未知不可當 0）');
 if(['adjacency','rds'].includes(objective)&&data.unrated)throw Error('REL 目標需要每組部門關係（無偏好填 U）');
 if(algorithm==='spiral'&&data.unrated)throw Error('SPIRAL 六角關係圖需要完整 REL');
 const cost=m=>objective==='adjacency'?-m.adjacency:m[objective];
 const result=[],random=rng(options.seed??17),attempts=Math.max(1,Math.min(24,Math.floor(options.attempts||8)));
 if(algorithm==='blocplan'){
  const ks=options.bands?[Number(options.bands)]:[2,3];for(const k of ks){if(![2,3].includes(k)||k>data.depts.length)continue;for(let i=0;i<attempts;i++){const b=partition(shuffle(data.depts.map(a=>a.id),random),k,random);result.push({...improve(data,b,!!(i%2),cost),method:'BLOCPLAN',start:i+1});}}
 }else{
  const tuple=options.tuple||'ternary';if(!['null','unary','binary','ternary'].includes(tuple))throw Error('未知鄰接 tuple');
  const graph=hexGraph(data,tuple,options.seed);for(let axis=0;axis<3;axis++)for(const transpose of [false,true])result.push({...improve(data,layers(graph,axis),transpose,cost,true),method:'SPIRAL',axis,graph,tuple});
 }
 if(!result.length)throw Error('條帶數多於部門數');
 result.sort((a,b)=>a.objectiveValue-b.objectiveValue||a.metrics.penalty-b.metrics.penalty);
 const seen=new Set(),alternatives=result.filter(r=>{const k=JSON.stringify([r.bands,r.transpose]);if(seen.has(k))return false;seen.add(k);return true;});
 return {algorithm,objective,unknown:data.unknown,unrated:data.unrated,alternatives,trialCount:result.length,totalExchanges:sum(result.map(r=>r.tested)),seed:options.seed??17};
}
const departmentModel={id:'lp_department_block',name:'概念部門區塊',category:'其他',note:'僅供區塊佈置，不代表實際機器或障礙物',defaults:[1,1,.12,0,-1,0],cubes:[[0,0,0,1,1,1]],rawSize:[1,1,1]};
function toScene(input,options,result,choice=0){
 const a=result.alternatives[choice];if(!a)throw Error('候選方案不存在');
 if(input.W<4||input.W>40||input.D<4||input.D>40)throw Error('CAD 場地限制 4–40 m；仍可匯出計算 JSON');
 const units=a.layout.filter(b=>!b.dummy).map(b=>({id:'lp_'+b.id,model:departmentModel.id,name:b.name,x:b.x+b.w/2,z:b.y+b.h/2,w:b.w,d:b.h,h:.12,clear:0,side:-1,work:0,rot:0,locked:false,tone:'default'}));
 const relations=input.pairs.filter(r=>r.rating).map(r=>({a:'lp_'+r.a,b:'lp_'+r.b,rating:r.rating,reason:'區塊規劃 REL 輸入'}));
 return {id:'A',name:(result.algorithm==='spiral'?'SPIRAL':'BLOCPLAN')+' 概念部門佈置',type:'factory',W:input.W,D:input.D,units,links:[],constraints:[],planning:{version:1,relationships:relations,service:'概念區塊規劃，未配置通道與實體設備'},meta:{dataStatus:'啟發式概念配置',layoutInput:JSON.parse(JSON.stringify(input)),layoutOptions:JSON.parse(JSON.stringify(options)),layoutSelection:choice}};
}
return {REL,prepare,blocks,touches,metrics,solve,hexGraph,layers,flowBetween,inferREL,departmentModel,toScene};
});
