/* LOCALPLAN © 2026 project team / Niwi7yming4. Experimental optimizer UI. */
(function(){
  'use strict';
  const O=LPOptimizer;
  const num=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('zh-TW',{maximumFractionDigits:n}):'—';
  const signed=v=>Number.isFinite(v)?(v>0?'+':'')+num(v):'—';
  const code={boundary:'設備超出場地','clear-boundary':'淨空超出場地','reserved-corridor':'佔用指定保留通道',clearance:'設備佔用操作淨空',collision:'設備碰撞'};
  const kinds={initial:'原案',swap:'兩兩交換',move:'平移',rotate:'旋轉',assignment:'位置全排列'};
  const stops={'iteration-limit':'達迭代上限','candidate-limit':'達候選評估上限','local-stationary':'本次搜尋鄰域無更好解','exhaustive':'已枚舉全部所選位置排列'};
  const decisions={accepted:'採用',candidate:'優於當時配置，未選為本輪最佳','not-better':'未改善',geometry:'幾何／淨空違規',unreachable:'正流量路線不可達'};
  const name=(scene,id)=>scene.units.find(u=>u.id===id)?.name||id;
  function draw(canvas,scene,reference,rows,issues=[],highlight=[]){
    const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,pad=23,scale=Math.min((W-2*pad)/scene.W,(H-2*pad)/scene.D),ox=(W-scene.W*scale)/2,oy=(H-scene.D*scale)/2;
    const p=q=>[ox+q[0]*scale,oy+q[1]*scale],path=ps=>{ctx.beginPath();ps.forEach((q,i)=>i?ctx.lineTo(...p(q)):ctx.moveTo(...p(q)))};
    ctx.clearRect(0,0,W,H);ctx.fillStyle='#f7f9fb';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#fff';ctx.fillRect(ox,oy,scene.W*scale,scene.D*scale);
    ctx.strokeStyle='#dbe4ea';ctx.lineWidth=1;for(let x=1;x<scene.W;x++) {path([[x,0],[x,scene.D]]);ctx.stroke()}for(let z=1;z<scene.D;z++){path([[0,z],[scene.W,z]]);ctx.stroke()}
    ctx.strokeStyle='#657885';ctx.lineWidth=2;ctx.strokeRect(ox,oy,scene.W*scale,scene.D*scale);
    if(scene.meta?.entryCorridor){const c=scene.meta.entryCorridor;ctx.fillStyle='#d8eee2';ctx.fillRect(...p([c.x,c.z]),c.w*scale,c.d*scale)}
    const bad=new Set(issues.flatMap(i=>[i.a,i.b])),fixed=O.fixedReasons(scene);
    for(const u of scene.units){
      if(u.baseY>0)continue;
      const old=reference.units.find(v=>v.id===u.id),moved=old&&(Math.abs(old.x-u.x)>1e-6||Math.abs(old.z-u.z)>1e-6||LPGeometry.angle(old)!==LPGeometry.angle(u));
      if(u.clear>0){path(LPGeometry.clearance(u).poly);ctx.closePath();ctx.fillStyle='#e8f0f5aa';ctx.fill();ctx.strokeStyle='#b4c4cf';ctx.lineWidth=.7;ctx.stroke()}
      path(LPGeometry.rectangle(u).poly);ctx.closePath();ctx.fillStyle=bad.has(u.id)?'#ffd5d1':fixed.has(u.id)?'#afbac3':moved||highlight.includes(u.id)?'#a6d5fb':'#e0ecf5';ctx.fill();ctx.strokeStyle=bad.has(u.id)?'#b83e37':moved||highlight.includes(u.id)?'#1c66a8':'#607485';ctx.lineWidth=moved||highlight.includes(u.id)?2:1;ctx.stroke();
    }
    for(const row of rows||[]){if(!row.route||!row.frequency)continue;path(row.route.path);ctx.strokeStyle='#137f80b3';ctx.lineWidth=1.9;ctx.stroke()}
    ctx.font='11px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const u of scene.units){if(u.baseY>0||u.structure||['wall_segment','column'].includes(u.model))continue;const label=u.name||u.id;const [x,y]=p([u.x,u.z]);ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.strokeText(label,x,y);ctx.fillStyle='#17324a';ctx.fillText(label,x,y)}
    ctx.textAlign='left';ctx.fillStyle='#41566a';ctx.fillText(scene.W+' × '+scene.D+' m',pad,11);
  }
  function chart(canvas,trace){
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,valid=trace.map((t,i)=>[i,t.metrics.objective]).filter(([,v])=>Number.isFinite(v));
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#f7f9fb';ctx.fillRect(0,0,w,h);ctx.fillStyle='#41566a';ctx.font='12px system-ui,sans-serif';
    if(!valid.length){ctx.fillText('尚未得到可行目標值',18,24);return}
    const max=Math.max(...valid.map(x=>x[1])),min=Math.min(...valid.map(x=>x[1])),span=Math.max(1,max-min),X=i=>64+i/Math.max(1,trace.length-1)*(w-86),Y=v=>17+(max-v)/span*(h-44);
    ctx.strokeStyle='#aebecb';ctx.beginPath();ctx.moveTo(64,12);ctx.lineTo(64,h-25);ctx.lineTo(w-20,h-25);ctx.stroke();
    ctx.fillText(num(max),3,20);ctx.fillText(num(min),3,h-25);ctx.fillText('0',63,h-7);ctx.fillText(String(trace.length-1),w-25,h-7);
    ctx.strokeStyle='#176ea6';ctx.lineWidth=2;ctx.beginPath();valid.forEach(([i,v],j)=>j?ctx.lineTo(X(i),Y(v)):ctx.moveTo(X(i),Y(v)));ctx.stroke();
    for(const [i,v] of valid){ctx.fillStyle='#176ea6';ctx.beginPath();ctx.arc(X(i),Y(v),3,0,Math.PI*2);ctx.fill()}
  }
  function open(){
    if(SIM.active){toast('請先停止運作，再進行最佳化');return}
    const active=copy(s),activeKey=JSON.stringify(s);
    let source=active,result=null,worker=null,token=0;
    const d=dialog('配置最佳化｜測試版',`<div id="optimizerPanel">
      <p class="opt-intro">先設定哪些設備可以移動，再比較實際候選解。所有計算在本機執行，未按套用前不改動目前專案。</p>
      <div class="opt-source"><label>資料來源<select id="optSource"><option value="current">目前畫布</option><option value="demo">四設施合成基準（24 種排列）</option></select></label><div id="optSourceSummary"></div></div>
      <div class="opt-controls"><label>搜尋方式<select id="optMode"><option value="local">局部搜尋：交換、平移、旋轉</option><option value="swap">僅兩兩交換（原位置）</option><option value="exact">位置全排列（最多 6 設施）</option></select></label>
        <label>平移步長<select id="optStep"><option value=".25">0.25 m</option><option value=".5" selected>0.5 m</option><option value="1">1 m</option></select></label>
        <label>候選上限<select id="optBudget"><option value="120">120</option><option value="240" selected>240</option><option value="600">600</option><option value="1200">1200</option></select></label>
        <label>REL 額外權重（次/h）<input id="optRel" type="number" min="0" max="1000" step="1" value="0"></label></div>
      <details open><summary>允許移動的設施 <span id="optMovableCount"></span></summary><div class="opt-unit-actions"><button id="optAll" type="button">全選可移動</button><button id="optNone" type="button">取消全選</button></div><div id="optUnits"></div></details>
      <p class="muted">模型：0.25 m 格網、0.18 m 人員半徑、操作側至格網最多 1.25 m。正流量不可達、碰撞、淨空和保留通道違規不可套用。與原畫布動線模型不同，需在此使用相同模型比較原案與新案。</p>
      <div class="opt-actions"><button id="optRun" class="primary">執行搜尋</button><button id="optCancel" disabled>停止</button><button id="optExport" disabled>匯出驗證 JSON</button><button id="optApply" disabled>套用為比較副本</button></div>
      <div id="optStatus" role="status" aria-live="polite"></div><div id="optResults" hidden></div>
      <details class="opt-method"><summary>目標及驗證方法</summary><p>物流加權距離 = Σ（每小時流量 × 路程）。REL 另算中心直線距離懲罰：A/E/I/O 係數 4/3/2/1，U 為 0，X 為 4 ×（場地對角線 − 距離）；預設不納入目標。啟用後目標 = 物流加權距離 + REL 權重 × REL 懲罰。這是本測試版設定，不是 BLOCPLAN 原始評分。</p><p>格網四向 BFS，必經點須進入所在格並實際到達點座標；操作側接近線段需避開其餘障礙。固定設備、建築、約束兩端、離地物件及支承、咖啡桌椅搭配不移動；尺寸、作業高度及物流資料不修改。驗證以獨立的盒體投影法重查幾何、反向距離波前重算格網最短步數、逐段檢查路徑與碰撞、重算加權總值。共用同一格網模型，並非現地量測或法規認證。</p><p>全排列只保證所選設施原中心位置、原角度的有限組合；局部搜尋不保證全域最佳。原案無法通行時不顯示改善百分比。</p></details>
    </div>`);
    d.classList.add('optimizer-dialog');
    const el=id=>d.querySelector('#'+id),pan=el('optimizerPanel');
    const controls=()=>[el('optSource'),el('optMode'),el('optStep'),el('optBudget'),el('optRel'),el('optAll'),el('optNone'),...pan.querySelectorAll('[data-opt-unit]')];
    const ids=()=>[...pan.querySelectorAll('[data-opt-unit]:checked')].map(e=>e.value);
    const sels=()=>{el('optMovableCount').textContent=ids().length+' 個';el('optStep').disabled=el('optMode').value!=='local'||!!worker;el('optBudget').disabled=el('optMode').value==='exact'||!!worker};
    function clearResult(){result=null;el('optResults').hidden=true;el('optApply').disabled=el('optExport').disabled=true}
    function fill(){
      const fixed=O.fixedReasons(source);
      el('optSourceSummary').textContent=source.name+' · '+source.units.length+' 設施 · '+source.links.length+' 物流連線';
      el('optUnits').innerHTML=source.units.map(u=>`<label class="opt-unit"><input type="checkbox" data-opt-unit value="${esc(u.id)}" ${fixed.has(u.id)?'disabled':'checked'}><span>${esc(u.name||u.id)}</span><small>${esc(fixed.get(u.id)||'可移動')}</small></label>`).join('')||'<p>畫布尚無設施，可改用合成基準或先建立配置。</p>';
      pan.querySelectorAll('[data-opt-unit]').forEach(e=>e.onchange=()=>{clearResult();sels()});sels();
    }
    function idle(){worker=null;controls().forEach(e=>{e.disabled=e.hasAttribute('data-opt-unit')?O.fixedReasons(source).has(e.value):false});el('optRun').disabled=false;el('optCancel').disabled=true;sels()}
    function cancel(){token++;if(worker){worker.terminate();idle();if(d.open)el('optStatus').textContent='已停止；沒有套用任何改動。'}}
    const cleanup=()=>{cancel();d.classList.remove('optimizer-dialog')};
    d.addEventListener('close',cleanup,{once:true});
    el('optSource').onchange=()=>{source=el('optSource').value==='demo'?O.demo():active;clearResult();if(source!==active)el('optMode').value='exact';fill();el('optStatus').textContent=''};
    [el('optMode'),el('optStep'),el('optBudget'),el('optRel')].forEach(e=>e.onchange=()=>{clearResult();sels()});
    for(const [id,v] of [['optAll',true],['optNone',false]])el(id).onclick=()=>{pan.querySelectorAll('[data-opt-unit]:not(:disabled)').forEach(e=>e.checked=v);clearResult();sels()};
    function show(r){
      const a=r.before,b=r.after,delta=a.feasible&&b.feasible&&a.flow>0?(b.flow-a.flow)/a.flow*100:null;
      const rows=[['物流加權距離 (m/h)',a.flow,b.flow],['正流量不可達（條）',a.missing,b.missing],['幾何／淨空違規（項）',a.issues.length,b.issues.length],['REL 懲罰（m）',a.relPenalty,b.relPenalty],['加權交接高差 (m/h)',a.lift,b.lift],['目標值',a.objective,b.objective]];
      function issueText(scene,i){return `${code[i.code]||i.code}：${name(scene,i.a)}${i.b?'／'+name(scene,i.b):''}`}
      const issueList=(scene,is)=>is.length?'<ul>'+is.map(i=>'<li>'+esc(issueText(scene,i))+'</li>').join('')+'</ul>':'無';
      const moved=r.scene.units.filter((u,i)=>Math.abs(u.x-r.original.units[i].x)>1e-6||Math.abs(u.z-r.original.units[i].z)>1e-6||LPGeometry.angle(u)!==LPGeometry.angle(r.original.units[i]));
      const box=el('optResults');box.hidden=false;box.innerHTML=`
        <div class="opt-result-heading"><div><h3>${b.feasible&&r.verification.ok?'可行候選解':'尚未找到通過驗證的解'}</h3><span>${esc(stops[r.stop])} · 評估 ${r.evaluated} 組 · 採用 ${r.trace.length-1} 次</span></div><strong class="${r.verification.ok?'opt-pass':'opt-fail'}">${r.verification.ok?'驗證通過':'驗證未通過'}</strong></div>
        <div class="opt-preview-pair"><div><h4>原案 · ${num(a.flow)} m/h</h4><canvas id="optBefore" width="520" height="310" aria-label="原案配置圖"></canvas></div><div><h4>候選解 · ${num(b.flow)} m/h</h4><canvas id="optAfter" width="520" height="310" aria-label="候選配置圖"></canvas></div></div><div class="opt-legend"><span>灰：保留設備</span><span>藍：移動設備</span><span>紅：衝突</span><span>綠：物流／保留通道</span></div>
        <div class="opt-metrics"><div><small>物流距離變化</small><b>${delta===null?'不可比較':signed(delta)+'%'}</b></div><div><small>移動／旋轉設備</small><b>${moved.length} 個</b></div><div><small>重新核算路線</small><b>${r.verification.checkedRoutes} / ${r.scene.links.length}</b></div></div>
        <div class="opt-table"><table><thead><tr><th>指標</th><th>原案</th><th>候選解</th></tr></thead><tbody>${rows.map(([label,x,y])=>`<tr><td>${label}</td><td>${num(x)}</td><td>${num(y)}</td></tr>`).join('')}</tbody></table></div>
        ${r.exactCertificate?`<p class="opt-certificate">有限範圍最優：完整枚舉 ${r.exactCertificate.assignments} 種所選設施原中心排列、固定原角度。目標值 ${num(r.exactCertificate.objective)}。</p>`:''}
        ${r.comparison?`<div class="opt-table"><table><caption>同一組位置的兩兩交換與完整枚舉</caption><thead><tr><th>方法</th><th>評估數</th><th>目標值</th><th>相對最優差距</th></tr></thead><tbody><tr><td>兩兩交換</td><td>${r.comparison.evaluated}</td><td>${num(r.comparison.objective)}</td><td>${r.comparison.gapPercent===null?'—':num(r.comparison.gapPercent)+'%'}</td></tr><tr><td>完整枚舉</td><td>${r.evaluated}</td><td>${num(r.after.objective)}</td><td>0%</td></tr></tbody></table></div>`:''}
        <h3>驗證結果</h3><p>${r.verification.ok?'固定與尺寸資料保持、所有正流量連線可達、格網最短距離及合計重新核算通過。':esc(r.verification.errors.join('；'))}</p>
        <details ${a.issues.length||b.issues.length?'open':''}><summary>幾何及保留通道檢查</summary><div class="opt-preview-pair"><div><b>原案</b>${issueList(r.original,a.issues)}</div><div><b>候選解</b>${issueList(r.scene,b.issues)}</div></div></details>
        <details open><summary>逐條物流比較（方向、頻率與路程）</summary><div class="opt-table"><table><thead><tr><th>物流方向</th><th>次/h</th><th>原案 m</th><th>候選 m</th><th>Δ m/h</th></tr></thead><tbody>${a.rows.map((x,i)=>{const y=b.rows[i];return `<tr><td>${esc(name(r.original,x.a))} → ${esc(name(r.original,x.b))}</td><td>${num(x.frequency)}</td><td>${x.distance===null?'不可達':num(x.distance)}</td><td>${y.distance===null?'不可達':num(y.distance)}</td><td>${x.weighted===null||y.weighted===null?'—':signed(y.weighted-x.weighted)}</td></tr>`}).join('')}</tbody></table></div></details>
        ${a.rels.length?`<details><summary>REL 每組距離及懲罰</summary><div class="opt-table"><table><thead><tr><th>設施</th><th>等級</th><th>原案 m</th><th>候選 m</th><th>Δ 懲罰</th></tr></thead><tbody>${a.rels.map((x,i)=>`<tr><td>${esc(name(r.original,x.a))} ↔ ${esc(name(r.original,x.b))}</td><td>${x.rating}</td><td>${num(x.distance)}</td><td>${num(b.rels[i].distance)}</td><td>${signed(b.rels[i].penalty-x.penalty)}</td></tr>`).join('')}</tbody></table></div></details>`:''}
        <h3>求解過程</h3><p class="muted">只畫出已採用且可行的目標值；未通過的階段不以零分表示。</p><canvas id="optChart" width="680" height="125" aria-label="搜尋目標值變化"></canvas>
        <div class="opt-trace-controls"><label>採用步驟<select id="optTrace">${r.trace.map((t,i)=>`<option value="${i}">${i} · ${kinds[t.kind]} · ${num(t.metrics.objective)}</option>`).join('')}</select></label><label>查看候選<select id="optCandidate"><option value="">—</option>${r.ledger.map(t=>`<option value="${t.number}">#${t.number} · ${kinds[t.kind]} · ${decisions[t.decision]}</option>`).join('')}</select></label></div>
        <div id="optTraceInfo" class="opt-trace-info"></div><canvas id="optStepCanvas" width="680" height="310" aria-label="選取步驟配置圖"></canvas>
        <details><summary>全部候選紀錄（${r.evaluated} 組）</summary><div class="opt-table opt-ledger"><table><thead><tr><th>#</th><th>輪</th><th>操作</th><th>目標</th><th>結果</th></tr></thead><tbody>${r.ledger.map(t=>`<tr><td><button data-opt-candidate="${t.number}">${t.number}</button></td><td>${t.iteration}</td><td>${kinds[t.kind]}：${t.poses.map(p=>esc(name(r.original,p.id))).join(' / ')}</td><td>${num(t.metrics.objective)}</td><td>${decisions[t.decision]}</td></tr>`).join('')}</tbody></table></div></details>
      `;
      draw(el('optBefore'),r.original,r.original,a.rows,a.issues);draw(el('optAfter'),r.scene,r.original,b.rows,b.issues);chart(el('optChart'),r.trace);
      function preview(){
        const candidate=r.ledger.find(t=>t.number===Number(el('optCandidate').value)),t=r.trace[Number(el('optTrace').value)];
        let scene,metrics,kind,highlight=[],detail='';
        if(candidate){
          const origin=r.options.mode==='exact'?r.trace[0]:[...r.trace].reverse().find(x=>x.iteration<candidate.iteration)||r.trace[0];
          scene=O.withPoses(O.withPoses(r.original,origin.poses),candidate.poses);metrics=candidate.metrics;kind=kinds[candidate.kind];highlight=candidate.poses.map(p=>p.id);
          detail=decisions[candidate.decision]+'；'+candidate.poses.map(p=>name(r.original,p.id)+' ('+num(p.x)+', '+num(p.z)+') '+num(p.angle)+'°').join('；');
        }else{scene=O.withPoses(r.original,t.poses);metrics=t.metrics;kind=kinds[t.kind];detail='第 '+t.iteration+' 輪採用步驟'}
        el('optTraceInfo').textContent=kind+' · '+detail+' · 目標 '+num(metrics.objective)+(metrics.issues.length?' · '+metrics.issues.map(i=>issueText(scene,i)).join('；'):'')+(metrics.missing?' · '+metrics.missing+' 條正流量不可達':'');
        draw(el('optStepCanvas'),scene,r.original,!candidate&&t===r.trace[0]?a.rows:!candidate&&t===r.trace.at(-1)?b.rows:[],metrics.issues,highlight);
      }
      el('optTrace').onchange=()=>{el('optCandidate').value='';preview()};el('optCandidate').onchange=preview;
      box.querySelectorAll('[data-opt-candidate]').forEach(b=>b.onclick=()=>{el('optCandidate').value=b.dataset.optCandidate;preview();el('optStepCanvas').scrollIntoView({block:'nearest'})});
      el('optTrace').value=String(r.trace.length-1);preview();
      el('optExport').disabled=false;
      el('optApply').disabled=source!==active||!r.verification.ok||!b.feasible||!moved.length;
      el('optStatus').textContent=source!==active?'合成基準只供驗證，不能套用到目前專案。':el('optApply').disabled?'無可套用的新可行解；目前專案未變動。':'驗證通過；可套用為副本或匯出完整紀錄。';
    }
    el('optRun').onclick=()=>{
      clearResult();
      try{
        validateScene(source,models);O.validateInput(source);
        const mode=el('optMode').value,params={mode:mode==='exact'?'exact':'local',moves:mode==='local',rotations:mode==='local',swaps:true,movableIds:ids(),moveStep:Number(el('optStep').value),budget:Number(el('optBudget').value),relWeight:Number(el('optRel').value)};
        O.options(source,params);
        const run=++token;
        worker=new Worker('./js/optimizer-worker.js');controls().forEach(e=>e.disabled=true);el('optRun').disabled=true;el('optCancel').disabled=false;el('optStatus').textContent='正在評估候選配置與路徑…';
        worker.onmessage=e=>{if(run!==token)return;const m=e.data;
          if(m.type==='progress'){el('optStatus').textContent='已評估 '+m.progress.count+' 組 · 第 '+m.progress.iteration+' 輪';return}
          worker.terminate();idle();if(m.type==='error'){el('optStatus').textContent=m.message;return}
          result=m.result;try{show(result)}catch(err){clearResult();el('optStatus').textContent='顯示結果失敗：'+err.message}
        };
        worker.onerror=()=>{if(run!==token)return;worker.terminate();idle();el('optStatus').textContent='背景求解器無法載入，請從 HTTP 網頁開啟。'};
        worker.postMessage({scene:source,options:params});
      }catch(err){if(worker){worker.terminate();idle()}el('optStatus').textContent=err.message}
    };
    el('optCancel').onclick=cancel;
    el('optExport').onclick=()=>{if(result)download('LOCALPLAN-optimizer-'+Date.now()+'.json',JSON.stringify(result,null,2),'application/json')};
    el('optApply').onclick=()=>{
      if(!result||source!==active||SIM.active||JSON.stringify(s)!==activeKey){el('optStatus').textContent='原案已改變，請關閉視窗重新執行。';return}
      try{
        const check=O.verify(active,result.scene,result.after,result.options);
        if(!check.ok||!result.after.feasible||!result.trace.slice(1).length)throw Error('未通過套用前核驗');
        validateScene(result.scene,models);
        const next=copy(result.scene);next.id=s.id==='A'?'B':s.id+'′';
        saveUndo();baseline=copy(s);s=next;selected=null;CON.sceneRef=s;CON.accepted=copy(s);CON.lastError='';
        d.close();render();toast('已保留原案，套用驗證通過的配置副本');
      }catch(err){el('optStatus').textContent=err.message}
    };
    fill();
  }
  const prev=tools;tools=function(){prev();const b=document.createElement('button');b.type='button';b.id='optimizerToggle';b.className='tool';b.textContent='配置最佳化';b.title='測試版：搜尋及驗證候選配置';b.onclick=open;$('tools').append(b)};
  const oldProject=$('project').onclick;
  $('project').onclick=function(...args){oldProject?.apply(this,args);const d=$('dialog');if(!d.open)return;const panel=document.createElement('div');panel.className='sketch-project-action';panel.innerHTML='<h3>配置求解（測試）</h3><button type="button">配置最佳化與驗證</button>';panel.querySelector('button').onclick=open;d.append(panel)};
})();
