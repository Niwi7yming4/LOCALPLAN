/* LOCALPLAN © 2026 project team / Niwi7yming4. All rights reserved. See LICENSE. */
(function(){
'use strict';
const L=window.LPLayout;
const example={W:10,D:6,departments:[['A','收料',24],['B','加工',16],['C','組裝',8],['D','品檢',8],['E','出貨',4]].map(([id,name,area])=>({id,name,area,ratio:3,perimeter:1.3,penalty:20,external:id==='A'||id==='E'?10:0})),pairs:[['A','B','A',40],['A','C','E',15],['A','D','U',0],['A','E','X',0],['B','C','A',40],['B','D','I',10],['B','E','U',0],['C','D','A',35],['C','E','O',5],['D','E','A',35]].map(([a,b,rating,flow])=>({a,b,rating,flow}))};
let draft=copy(example), solved=null, peer=null, choice=0, opts={algorithm:'blocplan',objective:'adjacency',bands:0,tuple:'ternary',seed:17,attempts:8};
const n=x=>x===null||x===undefined?'—':Number(x.toFixed(3)).toLocaleString('en-US');
const textDept=p=>p.departments.map(d=>[d.id,d.name.replace(/[\t,;\r\n]/g,' '),d.area,d.ratio??3,d.perimeter??'',d.penalty??0,d.external??0].join('\t')).join('\n');
const textPairs=p=>p.pairs.map(r=>[r.a,r.b,r.rating,r.flow??''].join('\t')).join('\n');
function read(){
 const rows=id=>$(id).value.trim().split(/\r?\n/).filter(v=>v.trim()).map(v=>v.split(/[\t,;]/).map(x=>x.trim()));
 const req=(x,label)=>{if(x===''||x===undefined||!Number.isFinite(Number(x)))throw Error(label+' 必須填數字');return Number(x);};
 const departments=rows('lpDept').map(([id,name,a,r,c,p,e])=>({id,name,area:req(a,id+' 面積'),ratio:req(r,id+' 最大長寬比'),perimeter:c?req(c,id+' 最大周長比'):null,penalty:p?req(p,id+' 形狀懲罰'):0,external:e?req(e,id+' 外部流量'):0}));
 const pairs=rows('lpPairs').map(([a,b,rating,f])=>({a,b,rating:rating?.toUpperCase(),flow:f===''||f===undefined?null:req(f,'流量')}));
 return {W:req($('lpW').value,'寬'),D:req($('lpD').value,'深'),departments,pairs};
}
function importFromScene(){
 const u=s.units.filter(u=>!u.structure&&!u.quiet&&!['standing_person','wall_segment','column','door','window'].includes(u.model));
 if(u.length<2||u.length>20)throw Error('請先有 2–20 個非建築設備／部門，或直接使用下方資料表。');
 const ids=new Map(u.map((x,i)=>[x.id,'D'+(i+1)])), rel=s.planning?.relationships||[];
 const pairs=[];for(let i=0;i<u.length;i++)for(let j=i+1;j<u.length;j++){
  const a=u[i],b=u[j],r=rel.find(r=>r.a===a.id&&r.b===b.id||r.a===b.id&&r.b===a.id);
  const links=s.links.filter(l=>l.a===a.id&&l.b===b.id||l.a===b.id&&l.b===a.id);
  // An absent direction is not a measured zero. User must explicitly complete the table.
  const known=links.length&&links.some(l=>l.a===a.id)&&links.some(l=>l.a===b.id)&&links.every(l=>l.frequencyStatus!=='unknown');
  pairs.push({a:ids.get(a.id),b:ids.get(b.id),rating:r?.rating||'',flow:known?links.reduce((v,l)=>v+l.f,0):null});
 }
 return {W:s.W,D:s.D,departments:u.map(a=>({id:ids.get(a.id),name:a.name,area:a.w*a.d,ratio:3,perimeter:null,penalty:0,external:0})),pairs};
}
const colors=['#7199bf','#b8cfa6','#d4b17d','#c6a9cc','#8dc7c6','#e2a99b','#b5b8a2','#9eb3da'];
function diagram(a){
 const sc=360/Math.max(draft.W,draft.D),w=draft.W*sc,h=draft.D*sc;
 return '<svg viewBox="0 0 '+(w+24)+' '+(h+28)+'" style="width:100%;max-height:340px" aria-label="矩形部門佈置">'+a.layout.map((b,i)=>{let x=12+b.x*sc,y=10+b.y*sc,ww=b.w*sc,hh=b.h*sc;return '<g><rect x="'+x+'" y="'+y+'" width="'+ww+'" height="'+hh+'" fill="'+(b.dummy?'#ececec':colors[i%colors.length])+'" stroke="#374151" stroke-width=".8"/><title>'+esc(b.name)+' '+n(b.area)+'</title>'+(Math.min(ww,hh)>14?'<text x="'+(x+ww/2)+'" y="'+(y+hh/2)+'" text-anchor="middle" dominant-baseline="middle" fill="#19252c" font-size="'+Math.min(13,Math.min(ww,hh)*.6)+'">'+esc(b.dummy?'空':b.id)+'</text>':'')+'</g>';}).join('')+'<text x="'+(w/2+12)+'" y="'+(h+23)+'" fill="currentColor" font-size="11" text-anchor="middle">'+n(draft.W)+' × '+n(draft.D)+' m</text></svg>';
}
function graphMarkup(a){
 if(!a.graph)return '';
 const points=a.graph.map(p=>({...p,x:p.q+p.r/2,y:p.r*Math.sqrt(3)/2}));
 const loX=Math.min(...points.map(p=>p.x)),loY=Math.min(...points.map(p=>p.y)),hiX=Math.max(...points.map(p=>p.x)),hiY=Math.max(...points.map(p=>p.y)),scale=36;
 const xy=p=>[22+(p.x-loX)*scale,22+(p.y-loY)*scale];
 let lines='';for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){let p=points[i],q=points[j];if(Math.max(Math.abs(p.q-q.q),Math.abs(p.r-q.r),Math.abs(p.q+p.r-q.q-q.r))===1){let [x,y]=xy(p),[xx,yy]=xy(q);lines+='<line x1="'+x+'" y1="'+y+'" x2="'+xx+'" y2="'+yy+'" stroke="#718096"/>';}}
 return '<details open><summary>SPIRAL 六角鄰接圖與插入順序</summary><svg viewBox="0 0 '+((hiX-loX)*scale+44)+' '+((hiY-loY)*scale+44)+'" style="width:100%;max-height:230px">'+lines+points.map((p,i)=>{let[x,y]=xy(p);return '<circle cx="'+x+'" cy="'+y+'" r="15" fill="#dbe7e9" stroke="#506876"/><text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" font-size="10" fill="#243844">'+esc(p.id==='__unused'?'空':p.id)+'</text>';}).join('')+'</svg><p>'+a.graph.map(p=>esc(p.id==='__unused'?'未分配':p.id)).join(' → ')+'｜軸向 '+(a.axis+1)+'</p><p class="muted">圖為建構階段；矩形化後的交換可能改變鄰接，以下分數以最終矩形重新計算。</p></details>';
}
function show(){
 const out=$('lpResult');if(!solved){out.innerHTML='';return;}
 const a=solved.alternatives[choice],m=a.metrics;
 const metricRows=[['鄰接分數（PA + NA）',m.adjacency],['正相鄰 PA／負相鄰 NA',n(m.PA)+' / '+n(m.NA)],['正分離 PS／負分離 NS',n(m.PS)+' / '+n(m.NS)],['SPIRAL 鄰接效率',m.efficiency===null?'—':n(100*m.efficiency)+'%'],['BLOCPLAN 正規化鄰接（正權重總和為分母）',m.normalizedAdj],['REL-DIST（RDS）',m.rds],['RDS 上界／下界',n(m.UB)+' / '+n(m.LB)],['R-score（本案距離排序界限）',m.rScore],['內部流量距離 (m/h)',m.unknown?'未完整':m.internal],['外部流量距離 (m/h)',m.external],['形狀懲罰',m.penalty],['形狀調整距離 SD',m.unknown?'未完整':m.shapeDistance],['周長比超限合計',m.perimeterExcess]];
 out.innerHTML=(peer&&window.LPAnalysis?window.LPAnalysis.algorithms(draft,[solved,peer])+'<button id="lpSwitchDetail">切換詳細候選：'+(peer.algorithm==='spiral'?'SPIRAL':'BLOCPLAN')+'</button>':'')+'<h3>候選佈置</h3><label>選擇方案<select id="lpChoice">'+solved.alternatives.map((v,i)=>'<option value="'+i+'">方案 '+(i+1)+' · '+v.bands.length+' 層 · 目標 '+n(solved.objective==='adjacency'?-v.objectiveValue:v.objectiveValue)+'</option>').join('')+'</select></label><p>共 '+solved.trialCount+' 組初始配置，測試 '+solved.totalExchanges+' 次交換。'+(a.limitReached?'達改善輪數上限。':'')+'僅為啟發式搜尋所得方案，非全域最佳解證明。</p>'+diagram(a)+graphMarkup(a)+(m.unrated?'<p class="warn">REL 尚缺 '+m.unrated+' 組；關係型分數僅供已知部分參考，不可視為完整 REL 評估。</p>':'')+'<p><b>條帶／層</b>：'+a.bands.map(row=>row.map(id=>esc(id==='__unused'?'空':id)).join(' → ')).join(' ｜ ')+'<br>排列方向：'+(a.transpose?'直向條帶':'水平條帶')+'</p><div class="planning-table-wrap"><table><thead><tr><th>部門</th><th>面積</th><th>寬 × 深</th><th>重心 X,Y</th><th>長寬比</th><th>周長比</th><th>形狀懲罰</th></tr></thead><tbody>'+a.layout.map(b=>{const shape=m.shapes.find(s=>s.id===b.id);return '<tr><td>'+esc(b.name)+'</td><td>'+n(b.area)+'</td><td>'+n(b.w)+' × '+n(b.h)+'</td><td>'+n(b.x+b.w/2)+', '+n(b.y+b.h/2)+'</td><td>'+n(shape?.ratio)+(shape&&!shape.ratioOK?' 超限':'')+'</td><td>'+n(shape?.perimeter)+(shape&&!shape.perimeterOK?' 超限':'')+'</td><td>'+n(shape?.penalty)+'</td></tr>';}).join('')+'</tbody></table></div><table>'+metricRows.map(([k,v])=>'<tr><th>'+esc(k)+'</th><td>'+esc(typeof v==='number'||v===null?n(v):v)+'</td></tr>').join('')+'</table><details><summary>逐組關係、距離、鄰接與流量</summary><div class="planning-table-wrap"><table><tr><th>配對</th><th>REL 權重</th><th>共邊</th><th>重心距離</th><th>流量</th></tr>'+m.pairs.map(p=>'<tr><td>'+esc(p.a+'–'+p.b)+'</td><td>'+p.weight+'</td><td>'+(p.adjacent?'是':'否')+'</td><td>'+n(p.distance)+'</td><td>'+n(p.flow)+'</td></tr>').join('')+'</table></div></details><p>接受的目標值：'+a.trace.map(v=>n(solved.objective==='adjacency'?-v:v)).join(' → ')+'</p><div class="row"><button id="lpApply" class="primary">在新 CAD 草圖載入部門</button><button id="lpExport">匯出完整計算 JSON</button></div><p class="muted">區塊圖只表示概念面積，並非可通行的實體設備；CAD 不自動建立物流連線或宣稱通道安全。原有畫布可復原；輸出 JSON 保留完整來源、候選與分數。</p>';
 if(peer&&$('lpSwitchDetail'))$('lpSwitchDetail').onclick=()=>{[solved,peer]=[peer,solved];opts={...opts,algorithm:solved.algorithm};$('lpAlgo').value=solved.algorithm;choice=0;show();};
 $('lpChoice').value=choice;$('lpChoice').onchange=e=>{choice=Number(e.target.value);show();};
 $('lpExport').onclick=()=>download('LOCALPLAN-layout-analysis.json',JSON.stringify({input:draft,options:opts,result:solved,comparison:peer,selected:choice},null,2),'application/json');
 $('lpApply').onclick=()=>{
  if(SIM.active){toast('請先停止模擬');return;}
  if(draft.W<4||draft.W>40||draft.D<4||draft.D>40){toast('CAD 場地限制 4–40 m；仍可匯出計算 JSON');return;}
  try{const scene=L.toScene(draft,opts,solved,choice),model=L.departmentModel.id;if(!models[model])models[model]=copy(L.departmentModel);validateScene(scene,models);$('dialog').close();LOCALPLAN_SKETCH.load(scene,true);toast('已載入概念部門圖；原畫布可復原');}catch(e){toast(e.message);}
 };
}
function open(){
 const d=dialog('部門配置演算法', '<p>依課堂設施規劃理論生成矩形部門圖；與原有 CAD 實際動線評估分開。REL 採 10/5/2/1/0/−10，流量為雙向合計。</p><div class="row"><button id="lpExample">載入假設例題</button><button id="lpCurrent">取用目前畫布面積與關係</button></div><div class="fieldgrid two"><label>場地寬 m<input id="lpW" type="number" min="0.01" step="any"></label><label>場地深 m<input id="lpD" type="number" min="0.01" step="any"></label></div><label>部門資料（每列：編號、名稱、面積、最大長寬比、最大周長比、形狀懲罰係數、外部流量）<textarea id="lpDept" rows="7" style="width:100%;font-family:monospace"></textarea></label><label>配對表（每列：部門 A、部門 B、REL、雙向流量；用 Tab 或逗號分隔）<textarea id="lpPairs" rows="9" style="width:100%;font-family:monospace"></textarea></label><details><summary>從 From-To 表轉換（可選）</summary><p>每列：起點 ID、終點 ID、次/h；用 Tab 或逗號分隔。兩個方向都需填，確定無流量才填 0。</p><textarea id="lpDirected" rows="5" style="width:100%;font-family:monospace"></textarea><button id="lpConvert">合併雙向流量</button></details><div class="row"><button id="lpInfer">依流量補填空白 REL</button></div><p class="muted">將雙向流量最大值等分為五級 U/O/I/E/A；只補空白，不覆蓋人工判定，不自動產生 X。請完成每組 REL；無偏好填 U。距離目標需填全部流量，確定沒有流量才填 0。剩餘面積以未分配區塊處理，不計入關係分數。</p><div class="fieldgrid two"><label>演算法<select id="lpAlgo"><option value="blocplan">BLOCPLAN · 2/3 條帶</option><option value="spiral">SPIRAL · 六角圖與矩形層</option></select></label><label>目標（單次擇一）<select id="lpObjective"><option value="adjacency">最大鄰接分數</option><option value="rds">最小 REL-DIST</option><option value="flowDistance">最小流量距離（含外部）</option><option value="shapeDistance">最小形狀調整距離 SD</option></select></label><label>條帶數<select id="lpBands"><option value="0">2 與 3 都搜尋</option><option value="2">2</option><option value="3">3</option></select></label><label>SPIRAL 關係 tuple<select id="lpTuple"><option value="ternary">Ternary（兩個鄰居）</option><option value="binary">Binary（一個鄰居）</option><option value="unary">Unary（全體關係總和）</option><option value="null">Null（隨機）</option></select></label><label>隨機種子<input id="lpSeed" type="number" value="17" step="1"></label><label>BLOCPLAN 每個條帶數初始方案<input id="lpAttempts" type="number" value="8" min="1" max="24"></label></div><div class="row"><button id="lpRun" class="primary">產生並改善配置</button><button id="lpRunBoth">兩種演算法同條件對照</button></div><p role="status" id="lpStatus"></p><div id="lpResult"></div><details><summary>計算依據與限制</summary><p>BLOCPLAN：條帶深度 = 條帶面積 ÷ 場地寬；部門寬 = 面積 ÷ 條帶深度。每輪比較所有兩兩交換並重算幾何。SPIRAL：貪婪建立六角圖、三個主軸分層，評估二／三部門交換（12 塊以下才做三交換）。形狀比 = max(長/寬, 寬/長)，周長比 = (長+寬)/(2√面積)，SD = 內部流量距離 + 外部流量距離 + Σ懲罰係數×max(0,形狀比−上限)。周長比超限另列，不自動判為不可行。所用距離為重心曼哈頓距離，非避障動線。</p><p>依使用者課程 CH6：BLOCPLAN、SPIRAL 段落。這是可追溯的教學型實作，不是原商用軟體的逐行復刻；未實作退火與 tiled 轉換，沒有保證全域最優。</p></details>');
 const fill=()=>{$('lpW').value=draft.W;$('lpD').value=draft.D;$('lpDept').value=textDept(draft);$('lpPairs').value=textPairs(draft);solved=null;peer=null;show();};
 fill();$('lpAlgo').value=opts.algorithm;$('lpObjective').value=opts.objective;$('lpBands').value=opts.bands;$('lpTuple').value=opts.tuple;$('lpSeed').value=opts.seed;$('lpAttempts').value=opts.attempts;
 $('lpAlgo').onchange=()=>{$('lpObjective').value=$('lpAlgo').value==='spiral'?'shapeDistance':'adjacency';if(solved){solved=peer=null;show();$('lpStatus').textContent='演算法已變更，請重新計算。';}};
 $('lpExample').onclick=()=>{draft=copy(example);fill();$('lpStatus').textContent='已載入假設例題（非實測）。';};
 $('lpCurrent').onclick=()=>{try{draft=importFromScene();fill();$('lpStatus').textContent='請確認未填的關係／流量；固定設備、實體尺寸與障礙不會從區塊算法繼承。';}catch(e){$('lpStatus').textContent=e.message;}};
 $('lpConvert').onclick=()=>{try{const next=read(),arcs=$('lpDirected').value.trim().split(/\r?\n/).filter(v=>v.trim()).map(v=>{const [a,b,f]=v.split(/[\t,;]/).map(x=>x.trim());return {a,b,flow:f===undefined||f===''?null:Number(f)};});const pairs=L.flowBetween(next.departments.map(d=>d.id),arcs);for(const p of pairs){const old=next.pairs.find(r=>r.a===p.a&&r.b===p.b||r.a===p.b&&r.b===p.a);p.rating=old?.rating||'';}draft={...next,pairs};fill();$('lpStatus').textContent='已合併 From-To；缺少任一方向仍為未知。';}catch(e){$('lpStatus').textContent=e.message;}};
 $('lpInfer').onclick=()=>{try{const next=read();next.pairs=L.inferREL(next.pairs);draft=next;fill();$('lpStatus').textContent='已依五級流量區間補填空白 REL；請再依實際需求確認 X 或其他偏好。';}catch(e){$('lpStatus').textContent=e.message;}};
 function run(both){
  try{
   const next=read();solved=null;peer=null;show();
   const options={algorithm:$('lpAlgo').value,objective:$('lpObjective').value,bands:Number($('lpBands').value),tuple:$('lpTuple').value,seed:Number($('lpSeed').value),attempts:Number($('lpAttempts').value)};
   const run=$('lpRun'),dual=$('lpRunBoth'),status=$('lpStatus');status.textContent='計算中…';run.disabled=dual.disabled=true;
   setTimeout(()=>{if(run.isConnected===false||!d.open)return;try{
    const result=L.solve(next,options),other=both?L.solve(next,{...options,algorithm:options.algorithm==='spiral'?'blocplan':'spiral'}):null;
    draft=next;opts=options;solved=result;peer=other;choice=0;show();status.textContent=both?'兩種演算法已依同一目標計算完成。':'已計算完成。';
   }catch(e){status.textContent=e.message;}finally{run.disabled=dual.disabled=false;}},20);
  }catch(e){$('lpStatus').textContent=e.message;}
 }
 $('lpRun').onclick=()=>run(false);$('lpRunBoth').onclick=()=>run(true);
 for(const id of ['lpW','lpD','lpDept','lpPairs','lpObjective','lpBands','lpTuple','lpSeed','lpAttempts']){
  $(id).oninput=()=>{if(solved){solved=peer=null;show();$('lpStatus').textContent='資料已變更，請重新計算。';}};
 }

}
window.LPLayoutWorkbench={open};
const prev=$('project').onclick;$('project').onclick=function(...args){prev?.apply(this,args);const d=$('dialog');if(!d.open)return;const p=document.createElement('div');p.className='sketch-project-action';p.innerHTML='<h3>部門配置</h3><button id="lpLayoutOpen">BLOCPLAN / SPIRAL 自動試排</button>';d.append(p);p.querySelector('button').onclick=open;};
})();
