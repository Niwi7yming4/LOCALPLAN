/* LOCALPLAN — reproducible, on-demand comparison of physical scenes and conceptual blocks. */
(function(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LPReview=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=x=>Number.isFinite(x)?Number(x.toFixed(2)).toLocaleString('en-US'):'未提供';
 const key=p=>JSON.stringify([p.W,p.D,!!p.meta?.fineNavigation,p.meta?.workHeightStatus||'',p.meta?.dataStatus||'',p.units.map(u=>[u.id,u.model,u.operation||null]).sort((a,b)=>a[0].localeCompare(b[0])),p.links.map(l=>[l.a,l.b,l.frequencyStatus==='unknown'?null:l.f]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
 function metrics(scene,a){
  let unknown=0,unreachable=0,unreachableDemand=0,known=0,partial=0,partialLift=0;
  const pairs=scene.links.map(l=>{
   const u=scene.units.find(x=>x.id===l.a),v=scene.units.find(x=>x.id===l.b);
   const r=a.routes.find(r=>r.a===l.a&&r.b===l.b)?.route;
   const f=l.frequencyStatus==='unknown'||!Number.isFinite(l.f)?null:l.f;
   if(f===null)unknown++;else known++;
   if(!r){unreachable++;if(f===null||f>0)unreachableDemand++;}
   if(r&&f!==null){partial+=r.length*f;if(Number.isFinite(u?.work)&&Number.isFinite(v?.work))partialLift+=Math.abs(u.work-v.work)*f;}
   return {a:l.a,b:l.b,from:u?.name||l.a,to:v?.name||l.b,frequency:f,distance:r?.length??null,weighted:r&&f!==null?r.length*f:null,path:r?.path??null};
  });
  const complete=!!pairs.length&&!unknown&&!unreachableDemand;
  const concept=scene.meta?.dataStatus==='啟發式概念配置'||scene.units.some(u=>u.model==='lp_department_block');
  return {units:scene.units.length,issues:a.bad.size,links:pairs.length,unknown,unreachable,unreachableDemand,
    distance:complete?partial:null,partial:known&&pairs.some(p=>p.weighted!==null)?partial:null,
    lift:complete&&scene.meta?.workHeightStatus!=='unknown'&&scene.links.every(l=>[l.a,l.b].every(id=>Number.isFinite(scene.units.find(u=>u.id===id)?.work)))?partialLift:null,
    complete,concept,pairs,conflicts:[...a.bad],reasons:a.reasons||{},conditions:key(scene)};
 }
 const shade=(hex,f)=>'#'+hex.slice(1).match(/../g).map(c=>Math.round(parseInt(c,16)*f).toString(16).padStart(2,'0')).join('');
 const palette=['#8db5c8','#c6ac7f','#92b8a1','#b9a7c9','#d29d90','#a9bfdc','#c5bf85','#9db8b5'];
 function color(id){let hash=0;for(const c of String(id))hash=(hash*31+c.charCodeAt(0))>>>0;return palette[hash%palette.length];}
 function frame(scenes,mode='iso',yaw=45,G){
  const t=yaw*Math.PI/180,c=Math.cos(t),sn=Math.sin(t),e=.58,ce=Math.sqrt(1-e*e);
  const project=mode==='plan'?([x,y,z])=>[x,z,0]:([x,y,z])=>[x*c-z*sn,(x*sn+z*c)*e-y*ce,(x*sn+z*c)*ce+y*e];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  function include(x,y,z){const [px,py]=project([x,y,z]);minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);}
  for(const p of scenes){for(const x of [0,p.W])for(const z of [0,p.D])include(x,0,z);
   for(const u of p.units){for(const [x,z] of G.rectangle(u).poly){include(x,u.baseY||0,z);include(x,(u.baseY||0)+u.h,z);}}}
  const scale=Math.min(310/Math.max(.01,maxX-minX),184/Math.max(.01,maxY-minY));
  return {mode,project,point:v=>{const [x,y]=project(v);return [180+(x-(minX+maxX)/2)*scale,109+(y-(minY+maxY)/2)*scale];},scale};
 }
 function preview(scene,modelSet,G,camera,data={}){
  const pt=v=>camera.point(v).map(x=>x.toFixed(2)).join(','),polygon=(vs,attrs)=>'<polygon points="'+vs.map(pt).join(' ')+'" '+attrs+'/>';
  let out=polygon([[0,0,0],[scene.W,0,0],[scene.W,0,scene.D],[0,0,scene.D]],'fill="#eef1ee" stroke="#879399" stroke-width="1.2"');
  const conflicts=new Set(data.conflicts||[]),isPlan=camera.mode==='plan';
  for(const p of data.pairs||[])if(p.path?.length>1)out+='<polyline points="'+p.path.map(([x,z])=>pt([x,.025,z])).join(' ')+'" fill="none" stroke="#237b90" stroke-width="1.5" stroke-dasharray="4 2"><title>'+escape(p.from+' → '+p.to)+'</title></polyline>';
  const count=scene.units.reduce((n,u)=>n+(modelSet[u.model]?.cubes?.length||1),0),simplified=count>3500;
  const faces=[],labels=[];
  for(const u of scene.units){
   const col=u.id==='__unused'?'#e5e5e5':color(u.id),stroke=conflicts.has(u.id)?'#ba3644':'#405862';
   const label='<title>'+escape(u.name)+' · '+fmt(u.w)+' × '+fmt(u.d)+' × '+fmt(u.h)+' m</title>';
   if(isPlan){out+='<g>'+label+polygon(G.rectangle(u).poly.map(([x,z])=>[x,0,z]),'fill="'+col+'" stroke="'+stroke+'" stroke-width="'+(conflicts.has(u.id)?2:0.8)+'"')+'</g>';}
   else for(const cube of (!simplified&&modelSet[u.model]?.cubes?.length?modelSet[u.model].cubes:[[0,0,0,1,1,1]])){
    const v=G.cubeVertices(cube,u);
    for(const [ids,alpha] of [[[4,5,6,7],1],[[0,1,5,4],.72],[[1,2,6,5],.87],[[2,3,7,6],.72],[[3,0,4,7],.87]]){
     const vs=ids.map(i=>v[i]),q=vs.map(camera.point);
     // The face winding of the top differs from the side faces.
     const area=(q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[1][1]-q[0][1])*(q[2][0]-q[0][0]);
     if(ids[0]!==4&&area<=0)continue;
     const depth=vs.reduce((n,p)=>n+camera.project(p)[2],0)/4;
     faces.push({depth,html:'<g>'+label+polygon(vs,'fill="'+shade(col,alpha)+'" stroke="'+stroke+'" stroke-width="'+(conflicts.has(u.id)?1.2:.35)+'"')+'</g>'});
    }
   }
   const [x,y]=camera.point([u.x,isPlan?0:(u.baseY||0)+u.h,u.z]);
   if(Math.min(u.w,u.d)*camera.scale>15)labels.push('<text x="'+x.toFixed(2)+'" y="'+(y+3).toFixed(2)+'" font-size="9" text-anchor="middle" fill="#18242a" stroke="#f8faf8" stroke-width="2.4" paint-order="stroke">'+escape(String(u.name).slice(0,8))+'</text>');
  }
  out+=faces.sort((a,b)=>a.depth-b.depth).map(f=>f.html).join('')+labels.join('');
  return '<svg viewBox="0 0 360 220" role="img" aria-label="'+escape(scene.name)+' 配置預覽">'+out+'<text x="180" y="214" font-size="10" text-anchor="middle" fill="currentColor">'+fmt(scene.W)+' × '+fmt(scene.D)+' m'+(simplified&&!isPlan?' · 簡化外框':'')+'</text></svg>';
 }
 function blockScene(input,alternative,name){return {name,W:input.W,D:input.D,units:alternative.layout.map(b=>({id:b.id,model:'block',name:b.dummy?'未分配':b.id,x:b.x+b.w/2,z:b.y+b.h/2,w:b.w,d:b.h,h:.12,rot:0})),links:[]};}
 return {metrics,key,fmt,escape,frame,preview,blockScene};
});
if(typeof window!=='undefined'&&window.LPReview)(function(){
 'use strict';
 const R=window.LPReview,G=LPGeometry;
 const snapshots=[];let nextId=1;
 const capture=(scene,label)=>({label,scene:copy(scene),models:Object.fromEntries([...new Set(scene.units.map(u=>u.model))].filter(id=>models[id]).map(id=>[id,copy(models[id])]))});
 function save(){if(snapshots.length>=8){toast('最多保留 8 個方案，請先移除不需要的快照。');return false;}snapshots.push(capture(s,'保留方案 '+nextId++));return true;}
 function saveRun(){
  if(!SIM.active||!(SIM.elapsed>0)){toast('請先實際運行模擬。');return false;}
  if(snapshots.length>=8){toast('最多保留 8 個方案，請先移除不需要的快照。');return false;}
  const item=capture(s,'運行快照 '+nextId++);
  item.simulation={elapsed:SIM.elapsed,transfers:SIM.transfers||0,loaded:SIM.loadedDistance||0,waiting:SIM.wait||0,blocked:SIM.blocked||0,done:SIM.done||0,staff:SIM.agents.filter(a=>a.role==='staff').length,rate:SIM.rate,service:SIM.service,speed:SIM.speed,observedAt:new Date().toISOString()};
  snapshots.push(item);toast('已保留此刻的模型及運行數據，可於停止後進入比較。');return true;
 }
 function setup(){
  if(SIM.active){toast('請先停止運作再比較靜態方案。');return;}
  const d=dialog('精確分析', '<div class="lp-review-head"><p>先選擇分析目的。執行後才顯示量化指標；一般配置不需要閱讀這些表格。</p></div><div class="lp-task-grid"><button id="lpPhysical"><b>實體配置比較</b><small>原方案、目前方案及保留快照；避障動線、空間問題、交接高度。</small></button><button id="lpAlgorithms"><b>部門配置試排</b><small>BLOCPLAN / SPIRAL；REL、流量及形狀限制，同條件對照。</small></button><button id="lpData"><b>設定規劃資料</b><small>需求、REL 與 From-To。</small></button><button id="lpFrequency"><b>設定物流頻率</b><small>補齊實體配置的物流輸入。</small></button></div>');
  $('lpPhysical').onclick=physicalSetup;$('lpAlgorithms').onclick=()=>window.LPLayoutWorkbench.open();$('lpData').onclick=()=>{d.close();$('planningToggle')?.click();};$('lpFrequency').onclick=()=>{d.close();$('project').click();$('ioFreq')?.click();};
 }
 function physicalSetup(){
  if(SIM.active){toast('請先停止運作。');return;}
  const d=dialog('實體配置比較','<p>目前方案會在執行時讀取。保留方案為此頁工作階段內的獨立快照（包含當時的模型）。</p><div class="lp-snapshot-list"><div><b>目前方案</b><small>'+R.escape(s.name)+'</small></div>'+(baseline?'<div><b>原方案（複製試排）</b><small>'+R.escape(baseline.name)+'</small></div>':'')+snapshots.map((x,i)=>'<div><span><b>'+R.escape(x.label)+'</b><small>'+R.escape(x.scene.name)+(x.simulation?' · '+R.fmt(x.simulation.elapsed)+' s':'')+'</small></span><button data-remove="'+i+'">移除</button></div>').join('')+'</div><div class="row"><button id="lpSaveSnapshot">保留目前方案</button><button id="lpRunPhysical" class="primary">執行配置比較</button></div><p class="muted">若只有一個方案，先保留後返回畫布調整。比較不會修改 CAD 畫布。這是靜態分析，不把未運行的模擬計為零。</p><button id="lpBackSetup">返回分析選擇</button><p id="lpPhysicalStatus" role="status"></p>');
  d.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{snapshots.splice(Number(b.dataset.remove),1);physicalSetup();});
  $('lpSaveSnapshot').onclick=()=>{if(save())physicalSetup();else $('lpPhysicalStatus').textContent='已達 8 個快照上限。';};
  $('lpBackSetup').onclick=setup;
  $('lpRunPhysical').onclick=()=>{const b=$('lpRunPhysical');b.disabled=true;$('lpPhysicalStatus').textContent='重新計算各方案…';setTimeout(()=>{if(!b.isConnected||!d.open)return;try{
   const entries=[...(baseline?[capture(baseline,'原方案')]:[]),...snapshots.map(x=>copy(x)),capture(s,'目前方案')];
   for(const item of entries)item.metrics=R.metrics(item.scene,analyze(item.scene));
   result(entries);
  }catch(e){$('lpPhysicalStatus').textContent='分析失敗：'+e.message;b.disabled=false;}},30);};
 }
 function controls(){return '<div class="lp-preview-controls"><label>比較視角<select id="lpReviewView"><option value="iso">同步三維等角</option><option value="plan">同步平面</option></select></label><label>旋轉視角<select id="lpReviewYaw"><option value="45">45°</option><option value="135">135°</option><option value="225">225°</option><option value="315">315°</option></select></label></div><div id="lpReviewViews" class="lp-review-views"></div>';}
 function bindViews(entries){const update=()=>{const mode=$('lpReviewView').value,yaw=Number($('lpReviewYaw').value),camera=R.frame(entries.map(x=>x.scene),mode,yaw,G);$('lpReviewYaw').disabled=mode==='plan';$('lpReviewViews').innerHTML=entries.map(x=>'<article><b>'+R.escape(x.label)+'</b>'+R.preview(x.scene,x.models,G,camera,x.metrics||{})+'</article>').join('');};$('lpReviewView').onchange=$('lpReviewYaw').onchange=update;update();}
 function result(entries){
  const same=entries.every(e=>e.metrics.conditions===entries[0].metrics.conditions);
  const rows=[['設備數（個）','units'],['空間問題設備（個）','issues'],['物流關係（條）','links'],['不可達物流（條）','unreachable'],['未填頻率（條）','unknown'],['完整加權避障距離（m/h）','distance'],['已知且可達部分（m/h）','partial'],['完整交接高差（m/h）','lift']];
  const table='<div class="planning-table-wrap"><table class="lp-result-table"><thead><tr><th>指標</th>'+entries.map(x=>'<th>'+R.escape(x.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([label,k])=>'<tr><th>'+label+'</th>'+entries.map(x=>'<td>'+R.fmt(x.metrics[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const dynamic=entries.some(x=>x.simulation)?'<h3>運行觀測快照</h3><p class="muted">只有按下保留運行數據時才有記錄；空白表示未觀測。時間、需求、員工和配置不同皆會影響結果，不直接視為實驗改善率。</p><div class="planning-table-wrap"><table class="lp-result-table"><tr><th>觀測指標</th>'+entries.map(x=>'<th>'+R.escape(x.label)+'</th>').join('')+'</tr>'+[['觀測時間 s','elapsed'],['完成搬運 趟','transfers'],['負載路程 m','loaded'],['累計等候 人秒','waiting'],['累計阻滯 人秒','blocked'],['完成離店 人','done'],['在場員工 人','staff'],['設定顧客／小時','rate'],['設定點餐秒數','service']].map(([label,k])=>'<tr><th>'+label+'</th>'+entries.map(x=>'<td>'+R.fmt(x.simulation?.[k])+'</td>').join('')+'</tr>').join('')+'</table></div>':'';
  const delta=same&&entries.length>1&&entries.every(x=>x.metrics.distance!==null&&!x.metrics.concept)?'<p>相對第一欄，完整距離變化：'+entries.slice(1).map(x=>R.escape(x.label)+' '+(x.metrics.distance-entries[0].metrics.distance>0?'+':'')+R.fmt(x.metrics.distance-entries[0].metrics.distance)+' m/h').join('；')+'。</p>':'';
  const details=entries.map(x=>'<details><summary>'+R.escape(x.label)+'：逐條路徑及問題</summary><div class="planning-table-wrap"><table><tr><th>物流</th><th>次/h</th><th>路程 m</th><th>m/h</th></tr>'+x.metrics.pairs.map(p=>'<tr><td>'+R.escape(p.from+' → '+p.to)+'</td><td>'+R.fmt(p.frequency)+'</td><td>'+R.fmt(p.distance)+'</td><td>'+R.fmt(p.weighted)+'</td></tr>').join('')+'</table></div>'+Object.entries(x.metrics.reasons).map(([id,rs])=>'<p>'+R.escape(x.scene.units.find(u=>u.id===id)?.name||id)+'：'+R.escape(rs.join('；'))+'</p>').join('')+'</details>').join('');
  const d=dialog('配置比較結果','<p class="lp-notice">'+(same?'場地尺寸、設備識別、任務及物流需求相同。比較仍是靜態估算。':'場地、設備識別、任務或物流需求不同；只並列觀察，不計算改善幅度。')+'</p>'+controls()+'<p class="muted">同一比例、同一視角；紅色邊線表示空間問題，藍色虛線為已算出的路徑。三維預覽使用模型立方體幾何，圖層為近似排序；完整 CAD 3D 可於畫布查看。</p>'+table+delta+dynamic+'<p class="muted">正流量不可達、頻率未填、或沒有物流關係時，完整加權結果不成立。部分距離另列，不能拿來判定整體改善。概念區塊圖不等同實體安全配置。交接高差為 |起終工作高度差| × 次/h，非人體工學風險評級。</p>'+details+'<div class="row"><button id="lpReviewBack">返回分析設定</button><button id="lpReview3D">查看目前方案 3D</button><button id="lpReviewCsv">匯出 CSV</button><button id="lpReviewExport" class="primary">匯出分析 JSON</button></div>');
  bindViews(entries);
  $('lpReviewBack').onclick=physicalSetup;$('lpReview3D').onclick=()=>{d.close();$('v-3d')?.click();};
  $('lpReviewCsv').onclick=()=>{
   const quote=v=>'"'+String(v??'未提供').replace(/^[=+@-]/,m=>typeof v==='number'?m:"'"+m).replace(/"/g,'""')+'"';
   const records=[['指標',...entries.map(e=>e.label)],['相同靜態比較條件',...entries.map(()=>same?'是':'否')],...rows.map(([label,k])=>[label,...entries.map(e=>e.metrics[k])]),...([['觀測時間 s','elapsed'],['完成搬運 趟','transfers'],['負載路程 m','loaded'],['累計等候 人秒','waiting'],['累計阻滯 人秒','blocked'],['完成離店 人','done'],['在場員工 人','staff'],['設定顧客／小時','rate'],['設定點餐秒數','service']].filter(()=>entries.some(e=>e.simulation)).map(([label,k])=>[label,...entries.map(e=>e.simulation?.[k])]))];
   download('LOCALPLAN-comparison.csv','\ufeff'+records.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  };
  $('lpReviewExport').onclick=()=>download('LOCALPLAN-comparison.json',JSON.stringify({version:1,createdAt:new Date().toISOString(),sameConditions:same,entries},null,2),'application/json');
 }
 // A common camera and same metrics for both conceptual algorithms. No CAD-route claims.
 function algorithms(input,results){
  const entries=results.map(r=>({label:r.algorithm==='spiral'?'SPIRAL':'BLOCPLAN',scene:R.blockScene(input,r.alternatives[0],r.algorithm),models:{block:{cubes:[[0,0,0,1,1,1]]}}}));
  const cam=R.frame(entries.map(e=>e.scene),'iso',45,G),numeric=[['鄰接分數（越大越好）','adjacency'],['REL-DIST（越小越好）','rds'],['內部流量距離 m/h','internal'],['外部流量距離 m/h','external'],['形狀懲罰','penalty'],['形狀調整距離 SD','shapeDistance'],['周長比超限合計','perimeterExcess']];
  return '<section class="lp-algo-compare"><h3>同條件演算法對照</h3><p>共同目標：'+R.escape({adjacency:'最大鄰接',rds:'最小 REL-DIST',flowDistance:'最小流量距離',shapeDistance:'最小形狀調整距離'}[results[0].objective])+'。各取本次搜尋第一名；不同搜尋策略和試算次數，不代表全域最佳。</p><div class="lp-review-views">'+entries.map(e=>'<article><b>'+e.label+'</b>'+R.preview(e.scene,e.models,G,cam)+'</article>').join('')+'</div><p class="muted">共同三維等角視角；區塊厚度僅作示意，非實體設備。</p><div class="planning-table-wrap"><table><tr><th>指標</th>'+entries.map(e=>'<th>'+e.label+'</th>').join('')+'</tr>'+numeric.map(([label,k])=>'<tr><th>'+label+'</th>'+results.map(r=>'<td>'+R.fmt((['internal','shapeDistance'].includes(k)&&r.unknown)||(['adjacency','rds'].includes(k)&&r.unrated)?null:r.alternatives[0].metrics[k])+'</td>').join('')+'</tr>').join('')+'<tr><th>起始配置數</th>'+results.map(r=>'<td>'+r.trialCount+'</td>').join('')+'</tr><tr><th>評估交換次數</th>'+results.map(r=>'<td>'+r.totalExchanges+'</td>').join('')+'</tr></table></div></section>';
 }
 window.LPAnalysis={open:setup,physicalSetup,save,saveRun,algorithms};
})();
