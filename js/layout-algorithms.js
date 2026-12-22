/* Independent classical facility-layout benchmark; original educational implementations. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LPClassical=api})(typeof self!=='undefined'?self:globalThis,function(){
'use strict';
const EPS=1e-7, REL={A:10,E:5,I:2,O:1,U:0,X:-10}, METHODS={pairwise:'Pairwise exchange',graph:'Graph-based',craft:'CRAFT',blocplan:'BLOCPLAN',spiral:'SPIRAL',logic:'LOGIC',multiple:'MULTIPLE'};
const clone=x=>JSON.parse(JSON.stringify(x)), sum=a=>a.reduce((x,y)=>x+y,0), seq=n=>Array.from({length:n},(_,i)=>i), near=(a,b)=>Math.abs(a-b)<=EPS*Math.max(1,Math.abs(a),Math.abs(b));
function number(x,label,min=0){if(typeof x!=='number'||!Number.isFinite(x)||x<min||Math.abs(x)>1e9)throw Error(label+' 無效');return x}
function normalize(raw){
 const W=number(raw.W,'寬度',EPS), D=number(raw.D,'深度',EPS),cell=number(raw.cell??1,'格網',EPS);
 if(!Array.isArray(raw.departments)||raw.departments.length<2||raw.departments.length>20)throw Error('需要 2–20 個部門');
 const departments=raw.departments.map((d,i)=>({id:String(d.id??i),name:String(d.name??d.id??i),area:number(d.area,'面積',EPS),fixed:!!d.fixed,dummy:!!d.dummy,shapeLimit:number(d.shapeLimit??3,'長寬比上限',1),shapePenalty:number(d.shapePenalty??0,'形狀懲罰'),perimeterLimit:number(d.perimeterLimit??3,'周長比上限',1),external:number(d.external??0,'外部流量')}));
 if(new Set(departments.map(d=>d.id)).size!==departments.length)throw Error('部門 ID 重複');
 const n=departments.length;
 function matrix(m,label,parse){if(m==null)return seq(n).map(()=>seq(n).map(()=>0));if(!Array.isArray(m)||m.length!==n||m.some(r=>!Array.isArray(r)||r.length!==n))throw Error(label+' 必須為 '+n+' × '+n+' 矩陣');return m.map((r,i)=>r.map((v,j)=>{const z=parse(v);if(i===j&&z!==0)throw Error(label+' 對角線必須為零');return z}))}
 const flows=matrix(raw.flows,'流量',v=>number(v,'流量')), costs=raw.costs==null?seq(n).map(i=>seq(n).map(j=>i===j?0:1)):matrix(raw.costs,'運輸單價',v=>number(v,'運輸單價')), relationships=matrix(raw.relationships,'REL',v=>number(typeof v==='string'?REL[v]:v,'REL',-1e9));
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(relationships[i][j]!==relationships[j][i])throw Error('REL 必須對稱');
 if(departments.some((d,i)=>d.dummy&&(d.external||flows[i].some(Boolean)||flows.some(r=>r[i])||relationships[i].some(Boolean))))throw Error('虛擬部門不得有流量或 REL');
 if(!near(sum(departments.map(d=>d.area)),W*D))throw Error('部門面積合計必須等於場地面積；空間請明列為 dummy 部門');
 const metric=raw.metric??'manhattan';if(!['manhattan','euclidean','chebyshev','squared'].includes(metric))throw Error('未知距離量度');
 return {W,D,cell,departments,flows,costs,relationships,metric,initialGrid:raw.initialGrid??null};
}
function dist(a,b,type){const x=Math.abs(a.x-b.x),y=Math.abs(a.y-b.y);return type==='euclidean'?Math.hypot(x,y):type==='chebyshev'?Math.max(x,y):type==='squared'?x*x+y*y:x+y}
function relScore(p,edges){let PA=0,PS=0,NA=0,NS=0,score=0;for(let i=0;i<p.departments.length;i++)for(let j=i+1;j<p.departments.length;j++){const r=p.relationships[i][j],adj=edges.has(i+','+j);if(adj)score+=r;if(r>=0){if(adj)PA+=r;else PS+=r}else{if(adj)NA+=r;else NS+=r}}const total=PA+PS-NA-NS;return {score,efficiency:total?(PA-NS)/total:null,PA,PS,NA,NS}}
const edge=(i,j)=>[Math.min(i,j),Math.max(i,j)].join(',');
function relations(rects){const pairs=new Set();for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j],x=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),y=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(a.i!==b.i&&((near(x,0)&&y>EPS)||(near(y,0)&&x>EPS)))pairs.add(edge(a.i,b.i))}return pairs}
function score(p,layout){
 const n=p.departments.length, centers=[],edges=new Set(), perimeters=[],ratios=[],areas=[];
 if(layout.grid){
  const g=layout.grid,c=p.cell,H=g.length,W=g[0].length,counts=seq(n).map(()=>0),xs=seq(n).map(()=>0),ys=seq(n).map(()=>0),bounds=seq(n).map(()=>[Infinity,Infinity,-Infinity,-Infinity]);perimeters.push(...seq(n).map(()=>0));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=g[y][x];counts[i]++;xs[i]+=(x+.5)*c;ys[i]+=(y+.5)*c;const b=bounds[i];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const j=g[y+dy]?.[x+dx];if(j!==i){perimeters[i]+=c;if(j!==undefined)edges.add(edge(i,j))}}}
  for(let i=0;i<n;i++){centers.push({x:xs[i]/counts[i],y:ys[i]/counts[i]});areas.push(counts[i]*c*c);const b=bounds[i],w=b[2]-b[0]+1,h=b[3]-b[1]+1;ratios.push(Math.max(w/h,h/w))}
 }else{
  for(const r of [...layout.rects].sort((a,b)=>a.i-b.i)){centers.push({x:r.x+r.w/2,y:r.y+r.h/2});areas.push(r.w*r.h);ratios.push(Math.max(r.w/r.h,r.h/r.w));perimeters.push(2*(r.w+r.h))}
  for(const e of relations(layout.rects))edges.add(e);
 }
 let flow=0,manhattanFlow=0,penalty=0,external=0,rds=0;const pairDistances=[],pairWeights=[],details=[];
 for(let i=0;i<n;i++){const d=p.departments[i],c=centers[i],shape=d.dummy?0:d.shapePenalty*Math.max(0,ratios[i]-d.shapeLimit),outside=d.external*Math.min(c.x,p.W-c.x,c.y,p.D-c.y);penalty+=shape;external+=outside;details.push({id:d.id,area:areas[i],centroid:c,aspect:ratios[i],perimeterRatio:perimeters[i]/(4*Math.sqrt(areas[i])),shapePenalty:shape,external:outside,perimeterExceeded:!d.dummy&&perimeters[i]/(4*Math.sqrt(areas[i]))>d.perimeterLimit+EPS});for(let j=i+1;j<n;j++){const dis=dist(c,centers[j],p.metric),md=dist(c,centers[j],'manhattan'),w=p.relationships[i][j];flow+=(p.flows[i][j]*p.costs[i][j]+p.flows[j][i]*p.costs[j][i])*dis;manhattanFlow+=(p.flows[i][j]*p.costs[i][j]+p.flows[j][i]*p.costs[j][i])*md;rds+=w*md;pairDistances.push(md);pairWeights.push(w)}}
 const weights=pairWeights.sort((a,b)=>a-b),ds=pairDistances.sort((a,b)=>a-b),upper=sum(weights.map((w,i)=>w*ds[i])),lower=sum(weights.map((w,i)=>w*ds[ds.length-1-i]));
 return {flow,manhattanFlow,external,penalty,spiralCost:manhattanFlow+external+penalty,rds,rScore:near(upper,lower)?null:Math.max(0,Math.min(1,(upper-rds)/(upper-lower))),rBounds:{lower,upper},adjacency:relScore(p,edges),edges:[...edges].sort(),details};
}
function gridInfo(p){const cols=p.W/p.cell,rows=p.D/p.cell,counts=p.departments.map(d=>d.area/(p.cell*p.cell));if(!near(cols,Math.round(cols))||!near(rows,Math.round(rows))||counts.some(v=>!near(v,Math.round(v))))throw Error('格網方法要求場地和部門面積可精確換算成整數格');if(cols*rows>1600)throw Error('格網上限 1600 格');return {cols:Math.round(cols),rows:Math.round(rows),counts:counts.map(Math.round)}}
function connected(cells,cols){if(!cells.length)return false;const todo=new Set(cells),q=[cells[0]];todo.delete(q[0]);for(let k=0;k<q.length;k++){const a=q[k],x=a%cols;for(const b of [x>0?a-1:-1,x<cols-1?a+1:-1,a-cols,a+cols])if(todo.delete(b))q.push(b)}return !todo.size}
function gridValid(p,g){const {cols,rows,counts}=gridInfo(p),n=counts.length;if(g.length!==rows||g.some(r=>r.length!==cols))return false;const cells=seq(n).map(()=>[]);for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=g[y][x];if(!Number.isInteger(i)||i<0||i>=n)return false;cells[i].push(y*cols+x)}return cells.every((c,i)=>c.length===counts[i]&&connected(c,cols))}
function validate(p,l,initial=null){
 if(l.graph){const {points,edges}=l.graph,n=p.departments.length;if(points.length!==n||points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))||new Set(edges).size!==edges.length)return {ok:false,reason:'圖形節點或邊錯誤'};const ps=edges.map(e=>e.split(',').map(Number));if(ps.some(([a,b])=>!Number.isInteger(a)||!Number.isInteger(b)||a<0||a>=b||b>=n))return {ok:false,reason:'圖形邊無效'};const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){const [a,b]=ps[i],[c,d]=ps[j];if(new Set([a,b,c,d]).size!==4)continue;const [A,B,C,D]=[a,b,c,d].map(k=>points[k]);if(orient(A,B,C)*orient(A,B,D)<0&&orient(C,D,A)*orient(C,D,B)<0)return {ok:false,reason:'圖形邊交叉'}}return {ok:true,kind:'graph-only'}}
 if(l.grid){if(!gridValid(p,l.grid))return {ok:false,reason:'格網面積或連通性錯誤'};if(initial?.grid)for(let y=0;y<l.grid.length;y++)for(let x=0;x<l.grid[y].length;x++){const a=initial.grid[y][x],b=l.grid[y][x];if(a!==b&&(p.departments[a].fixed||p.departments[b].fixed))return {ok:false,reason:'固定部門位置改變'}}return {ok:true,kind:'grid'}}
 const rs=l.rects;if(!Array.isArray(rs)||rs.length!==p.departments.length||new Set(rs.map(r=>r.i)).size!==rs.length)return {ok:false,reason:'部門數錯誤'};
 for(const r of rs)if(!p.departments[r.i]||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0||r.x<-EPS||r.y<-EPS||r.x+r.w>p.W+EPS||r.y+r.h>p.D+EPS||!near(r.w*r.h,p.departments[r.i].area))return {ok:false,reason:'邊界或面積錯誤'};
 for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){const a=rs[i],b=rs[j];if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>EPS&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>EPS)return {ok:false,reason:'部門重疊'}}
 return {ok:true,kind:'rectangles'};
}
function snake(p,order){const {cols,rows,counts}=gridInfo(p),g=seq(rows).map(()=>Array(cols).fill(-1)),ids=order.flatMap(i=>Array(counts[i]).fill(i));let k=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)g[y][y%2?cols-1-x:x]=ids[k++];return {grid:g}}
function initialGrid(p){if(!p.initialGrid){if(p.departments.some(d=>d.fixed))throw Error('固定部門須提供初始格網');return snake(p,seq(p.departments.length))}const keys=new Map(p.departments.map((d,i)=>[d.id,i]));const grid=p.initialGrid.map(r=>r.map(v=>typeof v==='number'?v:keys.get(v)));if(!gridValid(p,grid))throw Error('初始格網面積或連通性不符');return {grid}}
function pairs(n){const a=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)a.push([i,j]);return a}
function exchange(a,i,j){const b=a.slice();[b[i],b[j]]=[b[j],b[i]];return b}
function replaceGrid(l,map){return {grid:l.grid.map(r=>r.map(i=>map[i]??i))}}
function rng(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
function shuffle(a,random){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function groups(order,k){return seq(k).map(i=>order.slice(Math.floor(i*order.length/k),Math.floor((i+1)*order.length/k)))}
function bands(p,gs,vertical=false){let offset=0;const rects=[];const width=vertical?p.D:p.W;for(const group of gs){if(!group.length)continue;const h=sum(group.map(i=>p.departments[i].area))/width;let x=0;for(const i of group){const w=p.departments[i].area/h;rects.push(vertical?{i,x:offset,y:x,w:h,h:w}:{i,x,y:offset,w,h});x+=w}offset+=h}return {rects,bands:gs,vertical}}
function treeFor(order,random){if(order.length===1)return {i:order[0]};const k=Math.ceil(order.length/2);return {axis:random()<.5?'x':'y',a:treeFor(order.slice(0,k),random),b:treeFor(order.slice(k),random)}}
function treeLayout(p,t){const rs=[];const area=t=>t.i!==undefined?p.departments[t.i].area:area(t.a)+area(t.b);
 function cut(t,x,y,w,h){if(t.i!==undefined){rs.push({i:t.i,x,y,w,h});return}const f=area(t.a)/area(t);if(t.axis==='x'){cut(t.a,x,y,w*f,h);cut(t.b,x+w*f,y,w*(1-f),h)}else{cut(t.a,x,y,w,h*f);cut(t.b,x,y+h*f,w,h*(1-f))}}cut(t,0,0,p.W,p.D);return {rects:rs,tree:t}}
function gridRepartition(p,l,i,j){
 const {cols,counts}=gridInfo(p),g=l.grid,all=[],ca=[],cb=[];for(let y=0;y<g.length;y++)for(let x=0;x<cols;x++){const a=g[y][x];if(a===i||a===j){all.push(y*cols+x);(a===i?ca:cb).push(y*cols+x)}}
 const out=[],set=new Set(all),centroid=c=>[sum(c.map(v=>v%cols))/c.length,sum(c.map(v=>Math.floor(v/cols)))/c.length],target=centroid(cb),d=v=>Math.abs(v%cols-target[0])+Math.abs(Math.floor(v/cols)-target[1]);
 // Try deterministic opposite-region seeds, with connected growth and connected remainder.
 const seeds=cb.slice().sort((a,b)=>d(a)-d(b)||a-b).slice(0,12);
 for(const seed of seeds){const picked=new Set([seed]),q=[seed];for(let k=0;k<q.length&&q.length<counts[i];k++){const a=q[k],x=a%cols;const ns=[x? a-1:-1,x<cols-1?a+1:-1,a-cols,a+cols].filter(b=>set.has(b)&&!picked.has(b)).sort((a,b)=>d(a)-d(b)||a-b);for(const b of ns){picked.add(b);q.push(b);if(q.length===counts[i])break}}if(q.length!==counts[i])continue;const rest=all.filter(v=>!picked.has(v));if(!connected(rest,cols))continue;const next=g.map(r=>r.slice());for(const a of all)next[Math.floor(a/cols)][a%cols]=picked.has(a)?i:j;out.push({grid:next})}
 return out;
}
function graphBuild(p){const n=p.departments.length,R=p.relationships,edges=new Set(),points=[],trace=[];const ordered=pairs(n).sort((a,b)=>R[b[0]][b[1]]-R[a[0]][a[1]]||a[0]-b[0]||a[1]-b[1]),[a,b]=ordered[0],used=new Set([a,b]);points[a]={x:0,y:0};points[b]={x:1,y:0};edges.add(edge(a,b));trace.push({added:[a,b],gain:R[a][b]});if(n>2){const c=seq(n).filter(i=>!used.has(i)).sort((i,j)=>R[j][a]+R[j][b]-R[i][a]-R[i][b]||i-j)[0];used.add(c);points[c]={x:.5,y:1};edges.add(edge(a,c));edges.add(edge(b,c));trace.push({added:[c],gain:R[c][a]+R[c][b]});let faces=[[a,b,c]];while(used.size<n){let best=null;for(const i of seq(n))if(!used.has(i))faces.forEach((f,k)=>{const gain=sum(f.map(j=>R[i][j]));if(!best||gain>best.gain){best={i,k,f,gain}}});const {i,k,f,gain}=best;used.add(i);points[i]={x:sum(f.map(j=>points[j].x))/3,y:sum(f.map(j=>points[j].y))/3};for(const j of f)edges.add(edge(i,j));faces.splice(k,1,[f[0],f[1],i],[f[1],f[2],i],[f[2],f[0],i]);trace.push({added:[i],face:f,gain})}}
 return {graph:{points,edges:[...edges].sort()},trace}
}
const HEX=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
function spiralGraph(p,random,tuple='auto'){const n=p.departments.length,R=p.relationships,placed=new Map(),trace=[];const start=tuple==='null'||tuple==='auto'?Math.floor(random()*n):seq(n).sort((a,b)=>sum(R[b])-sum(R[a])||a-b)[0];placed.set(start,[0,0]);trace.push({i:start,tuple:'null',gain:0});while(placed.size<n){const sites=new Map(),occupied=new Set([...placed.values()].map(v=>v.join(',')));for(const [q,r] of placed.values())for(const [a,b] of HEX){const site=[q+a,r+b],key=site.join(',');if(!occupied.has(key))sites.set(key,site)}let best=null;for(const i of seq(n))if(!placed.has(i))for(const [q,r] of sites.values()){const ns=[...placed].filter(([,v])=>HEX.some(([a,b])=>v[0]===q+a&&v[1]===r+b)).map(([j])=>j),unary=sum(R[i]),weights=ns.map(j=>R[i][j]).sort((a,b)=>b-a),gain=tuple==='null'?random():tuple==='unary'?unary:tuple==='binary'?weights[0]:tuple==='ternary'?sum(weights.slice(0,2)):sum(weights);const candidate={i,q,r,ns,gain,unary};if(!best||gain>best.gain||(gain===best.gain&&(unary>best.unary||(unary===best.unary&&ns.length>best.ns.length))))best=candidate}placed.set(best.i,[best.q,best.r]);trace.push({...best,tuple:tuple!=='auto'?tuple:best.ns.length===1?'binary':best.ns.length===2?'ternary':'multi-neighbor'})}return {placed,trace}}
function spiralBands(p,placed,axis){const gs=new Map();for(const [i,[q,r]] of placed){const values=[q,r,-q-r],k=values[axis],v=values[(axis+1)%3];if(!gs.has(k))gs.set(k,[]);gs.get(k).push([i,v])}return [...gs].sort((a,b)=>a[0]-b[0]).map(([,a])=>a.sort((a,b)=>a[1]-b[1]).map(([i])=>i))}
function demo(unequal=false){const areas=unequal?[12,20,16,24,12,12]:Array(6).fill(16),n=areas.length,flows=seq(n).map(()=>Array(n).fill(0)),relationships=seq(n).map(()=>Array(n).fill('U'));relationships.forEach((r,i)=>r[i]=0);for(const [i,j,f,r] of [[0,3,12,'A'],[3,1,9,'E'],[1,4,10,'A'],[4,2,7,'I'],[2,5,14,'A'],[0,5,2,'X'],[3,4,4,'O']]){flows[i][j]=f;relationships[i][j]=relationships[j][i]=r}return {W:12,D:8,cell:1,departments:areas.map((area,i)=>({id:'D'+(i+1),name:['收料','加工','檢驗','備料','組裝','出貨'][i],area,shapeLimit:2.5,shapePenalty:8,external:i===0||i===5?2:0})),flows,relationships,metric:'manhattan',...(!unequal?{initialGrid:seq(8).map(y=>seq(12).map(x=>Math.floor(y/4)*3+Math.floor(x/4)))}:{})}}
function run(raw,method,opts={}){
 const p=normalize(raw),n=p.departments.length,order=seq(n),seed=Number.isInteger(opts.seed)?opts.seed:42,random=rng(seed),limit=Math.min(100,Math.max(0,Number.isInteger(opts.iterations)?opts.iterations:20)),objective=opts.objective??'flow';
 if(!['flow','adjacency','rds','spiral'].includes(objective))throw Error('未知目標');if(!METHODS[method])throw Error('未知演算法');
 if(method==='graph'){const {graph,trace}=graphBuild(p),metrics={adjacency:relScore(p,new Set(graph.edges))};return {method,label:METHODS[method],objective:'graph-adjacency',seed,layout:{graph},metrics,trace,validation:validate(p,{graph}),stop:'constructed',evaluations:0}}
 const target=m=>objective==='adjacency'?-m.adjacency.score:objective==='rds'?m.rds:objective==='spiral'?m.spiralCost:m.flow;
 const fixed=p.departments.some(d=>d.fixed);
 if(fixed&&!['pairwise','craft'].includes(method))throw Error('此方法未支援固定部門位置；請使用 CRAFT 或等面積交換');
 let current,initial,neighbors,construction=null,evaluations=0,trace=[],stop='iteration-limit';const budget=Math.min(20000,Math.max(1,Number.isInteger(opts.budget)?opts.budget:6000));
 const swaps=pairs(n);
 const swapOrders=o=>swaps.map(([i,j])=>({state:exchange(o,i,j),move:[o[i],o[j]]}));
 if(method==='pairwise'||method==='craft'){
  initial=initialGrid(p);current=initial;
  if(method==='pairwise'&&!p.departments.every(d=>near(d.area,p.departments[0].area)))throw Error('Pairwise exchange 此版限等面積部門');
  neighbors=function*(l){const adj=new Set(score(p,l).edges);for(const [i,j] of swaps){if(p.departments[i].fixed||p.departments[j].fixed)continue;if(near(p.departments[i].area,p.departments[j].area))yield {state:replaceGrid(l,{[i]:j,[j]:i}),move:[i,j]};else if(method==='craft'&&adj.has(edge(i,j)))for(const state of gridRepartition(p,l,i,j))yield {state,move:[i,j]}}if(method==='craft')for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++)if([i,j,k].every(a=>!p.departments[a].fixed&&near(p.departments[a].area,p.departments[i].area))){yield {state:replaceGrid(l,{[i]:j,[j]:k,[k]:i}),move:[i,j,k]};yield {state:replaceGrid(l,{[i]:k,[k]:j,[j]:i}),move:[i,k,j]}}};
 }else if(method==='multiple'){current=order;neighbors=swapOrders
 }else if(method==='blocplan'){current={groups:groups(order,2),v:false};neighbors=a=>{const flat=a.groups.flat(),sizes=a.groups.map(g=>g.length),split=o=>{let k=0;return sizes.map(l=>{const g=o.slice(k,k+l);k+=l;return g})};const out=swapOrders(flat).map(x=>({state:{...a,groups:split(x.state)},move:x.move}));for(const k of [2,3].filter(k=>k<=n))for(const v of [false,true])out.push({state:{groups:groups(flat,k),v},move:['bands',k,v]});out.push({state:{...a,v:!a.v},move:['orientation']});for(let i=0;i<a.groups.length;i++)if(a.groups[i].length>1)for(let j=0;j<a.groups.length;j++)if(i!==j)for(const id of a.groups[i]){const gs=a.groups.map(g=>g.slice());gs[i]=gs[i].filter(a=>a!==id);gs[j].push(id);out.push({state:{...a,groups:gs},move:['band reassignment',id,i,j]})}return out};
 }else if(method==='logic'){current={o:order,treeSeed:seed};neighbors=a=>[...swapOrders(a.o).map(x=>({state:{...a,o:x.state},move:x.move})),...seq(5).map(()=>({state:{...a,treeSeed:Math.floor(random()*4294967296)},move:['cuts']}))];
 }else if(method==='spiral'){const {placed,trace:steps}=spiralGraph(p,random,opts.tuple??'auto');construction=steps;current={groups:spiralBands(p,placed,0),v:false};const alternatives=seq(3).flatMap(ax=>[false,true].map(v=>({groups:spiralBands(p,placed,ax),v})));neighbors=a=>{const flat=a.groups.flat(),lengths=a.groups.map(x=>x.length),split=o=>{let k=0;return lengths.map(l=>{const s=o.slice(k,k+l);k+=l;return s})};return [...swapOrders(flat).map(x=>({state:{...a,groups:split(x.state)},move:x.move})),...alternatives.map(state=>({state,move:['axis']}))]};
 }
 const convert=a=>method==='pairwise'||method==='craft'?a:method==='multiple'?snake(p,a):method==='blocplan'?bands(p,a.groups,a.v):method==='logic'?treeLayout(p,treeFor(a.o,rng(a.treeSeed))):bands(p,a.groups,a.v);
 const start=convert(current),initScore=score(p,start);initial=initial??start;let layout=start,metrics=initScore;if(!validate(p,start,initial).ok)throw Error('初始解不合法');
 trace.push({iteration:0,objective:target(metrics),move:[],metrics});
 for(let t=1;t<=limit;t++){let best=null;for(const cand of neighbors(current)){if(evaluations>=budget){stop='candidate-limit';break}const l=convert(cand.state);if(!validate(p,l,initial).ok)continue;const m=score(p,l);evaluations++;const val=target(m);if(val<target(metrics)-EPS&&(!best||val<best.val-EPS))best={...cand,l,m,val}}if(!best){if(stop==='candidate-limit')break;stop=method==='logic'?'sampled-neighborhood-stationary':'neighborhood-stationary';break}current=best.state;layout=best.l;metrics=best.m;trace.push({iteration:t,objective:best.val,move:best.move,metrics});if(stop==='candidate-limit')break}
 return {method,label:METHODS[method],objective,seed,options:{iterations:limit,budget,tuple:opts.tuple??'auto'},layout,initial:start,initialMetrics:initScore,metrics,trace,construction,validation:validate(p,layout,initial),stop,evaluations};
}
return {METHODS,REL,normalize,score,validate,run,demo,dist,relScore};
});
