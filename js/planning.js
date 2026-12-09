/* LOCALPLAN © 2026 project team / Niwi7yming4. All rights reserved. See LICENSE. */
/* Planning context and qualitative relationships are separate from directed flow. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LPPlanning = api;
  if (typeof document === 'undefined') return;

  const fields = [
    ['service', '想規劃什麼？', '例如：八個座位的小型咖啡廳，供應飲料與輕食。'],
    ['demand', '多少人或物料？', '例如：尖峰每小時 40 位顧客；這是示範假設。'],
    ['route', '依什麼順序活動？', '例如：入口 → 點餐 → 取餐 → 座位 → 出口。'],
    ['support', '哪些條件要保留？', '例如：吧台與柱位固定，保留八個座位及入口通道。'],
    ['time', '在什麼時段？', '例如：午間尖峰 1 小時；另比較一般時段。'],
    ['source', '資料從哪裡來？', '分別記錄實測、業主提供與假設的尺寸、頻率及作業時間。']
  ];
  const sourceLabel = value => ({unknown:'未知', 'user-entered':'使用者輸入', assumed:'假設', measured:'實測', provided:'使用者提供', 'source-provided':'來源提供'})[value] || value || '未註明來源';
  const number = value => Number.isFinite(value) ? String(fmt(value)) : '—';
  const context = () => api.context(s.planning);
  const editable = () => { if (SIM.active) { toast('請先停止運作，再修改規劃資料'); return false; } return true; };

  function flowContent() {
    const result = analyze(s), rows = api.flowRows(s.links, result.routes);
    const unknown = rows.filter(r => r.frequency === null).length;
    const missing = rows.filter(r => !r.reachable).length;
    const sum = !rows.length ? '尚未設定' : unknown ? '未填頻率' : `${number(rows.reduce((v,r) => v + (r.weighted || 0), 0))} m/h`;
    const name = id => s.units.find(u => u.id === id)?.name || id;
    const cells = api.directedFlows(s.links);
    const involved = s.units.filter(u => s.links.some(l => l.a === u.id || l.b === u.id));
    const matrix = involved.length && involved.length <= 20 ? `<details class="planning-matrix"><summary>展開 From-To 矩陣（次/h）</summary><div class="planning-table-wrap"><table><caption>列是起點，欄是終點；往返分別計算。</caption><thead><tr><th scope="col">From → To</th>${involved.map(u=>`<th scope="col">${esc(u.name)}</th>`).join('')}</tr></thead><tbody>${involved.map(a=>`<tr><th scope="row">${esc(a.name)}</th>${involved.map(b=>{const f=cells.find(x=>x.a===a.id&&x.b===b.id);return `<td>${a.id===b.id?'—':!f?'—':f.frequency===null?'未知':number(f.frequency)}</td>`}).join('')}</tr>`).join('')}</tbody></table></div><p class="muted">「—」代表沒有設定該方向的連線，不等於已知流量為零。數字 0 才是明確輸入的零。</p></details>` : involved.length > 20 ? '<p class="muted">關聯設施超過 20 個，以下以有方向的逐列清單呈現，避免矩陣過寬。</p>' : '';
    return `<div class="planning-metrics"><div><span>可達物流加權距離${missing?'（部分）':''}</span><b>${sum}</b></div><div><span>未填頻率</span><b>${unknown} 條</b></div><div><span>不可達</span><b>${missing} 條</b></div></div>
      <p>這裡使用畫布的物流連線。頻率以<strong>次／小時</strong>計；往返可以不同。接近偏好的 A、E、I 等級不會轉成這裡的頻率。</p>
      <div class="planning-table-wrap"><table><caption>有方向的活動流量與路程</caption><thead><tr><th scope="col">起點 → 終點</th><th scope="col">次/h</th><th scope="col">來源</th><th scope="col">路程 m</th><th scope="col">加權路程 m/h</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(name(r.a))} → ${esc(name(r.b))}</td><td>${r.frequency===null?'未知':number(r.frequency)}</td><td>${esc(sourceLabel(r.source))}</td><td>${r.reachable?number(r.distance):'不可達'}</td><td>${r.weighted===null?'—':number(r.weighted)}</td></tr>`).join('')||'<tr><td colspan="5">尚未建立物流連線。可回到畫布，用「連線」選擇起點與終點。</td></tr>'}</tbody></table></div>${matrix}
      <div class="row"><button type="button" id="planningFrequency">設定物流頻率</button></div>
      <details class="planning-method"><summary>這些數字如何計算？</summary>
        <p><strong>加權路程 = Σ（頻率 × 可達路程）</strong>。每小時移動次數乘上公尺，表示該需求下每小時合計的移動路程；不是平均一人的步行距離，也不是金錢成本。</p>
        <p>任一頻率未填時，總指標顯示「未填頻率」；個別已知連線仍可檢視。不可達路線沒有距離，因此未納入合計；不可把它當成零路程或據此判斷方案較好。</p>
        <p>路徑沿障礙格網與已指定的必經點計算。目前${s.meta?.fineNavigation||s.architecture==='cafe-zoned'?'使用 0.25 m 細格網':s.links.some(l=>l.via?.length)?'一般連線使用 0.5 m 格網，設有必經點的連線使用 0.25 m 格網':'一般連線使用 0.5 m 格網'}；格網精度、設備操作側及接近點都會影響結果。這是靜態路線估算，與下方運作中的累計等候、搬運統計分開。</p>
        <p class="muted">理論依據：Tompkins 等（2010），《Facilities Planning》第 4 版，pp. 113–119、303–305。此處沒有成本單價，因此不顯示搬運成本。</p>
      </details>`;
  }

  function openPlanning() {
    const initial = context();
    const fixed = s.units.filter(u => u.locked || u.structure === true);
    const d = dialog('規劃依據', `<div id="planningPanel">
      <p class="planning-intro">先把需求說清楚，再調整位置。每個方案都保留自己的情境與接近偏好，方便回頭確認為什麼這樣排。</p>
      <ol class="planning-steps"><li><b>說明任務</b><span>誰要在這裡做什麼？</span></li><li><b>確認條件</b><span>尺寸、固定設備與通行空間。</span></li><li><b>試排調整</b><span>保留原案，再改動副本。</span></li><li><b>同條件比較</b><span>看路程，也看仍有的問題。</span></li></ol>
      <div class="planning-tabs" role="tablist" aria-label="規劃資料"><button type="button" role="tab" id="planningTabContext" aria-controls="planningContext" aria-selected="true" data-plan-tab="planningContext">需求與條件</button><button type="button" role="tab" id="planningTabRel" aria-controls="planningRel" aria-selected="false" tabindex="-1" data-plan-tab="planningRel">接近偏好 REL</button><button type="button" role="tab" id="planningTabFlow" aria-controls="planningFlow" aria-selected="false" tabindex="-1" data-plan-tab="planningFlow">流量 From-To</button></div>
      <section id="planningContext" role="tabpanel" aria-labelledby="planningTabContext">
        <div class="planning-scene"><b>${esc(s.name)} · ${esc(s.id)}</b><span>${number(s.W)} × ${number(s.D)} m · ${number(s.W*s.D)} m²</span><span>已固定／建築設施：${fixed.length?fixed.map(u=>esc(u.name)).join('、'):'尚未指定'}</span></div>
        <div class="planning-context-fields">${fields.map(([key,label,placeholder])=>`<label for="plan-${key}">${label}<textarea id="plan-${key}" data-plan-field="${key}" rows="2" maxlength="${key==='source'?2000:1000}" placeholder="${esc(placeholder)}">${esc(initial[key])}</textarea></label>`).join('')}</div>
        <p class="muted">這些欄位用來保存規劃前提，不會自動解析文字或改變模擬頻率。設備的實際尺寸、作業淨空與物流頻率仍在對應功能中設定。</p>
        <div class="row"><button type="button" id="planningSaveContext" class="primary">保存需求與條件</button></div><p id="planningContextStatus" role="status" aria-live="polite"></p>
        <details class="planning-method"><summary>空間規劃依據</summary><p>設備放得下，還要留出操作、維修、物料暫存與人員進出的範圍。幾何對齊、設定的淨空與接近偏好是不同條件；任一項通過都不代表全部規劃已完成。</p><p>通道寬度應依活動、人員及搬運方式設定。此工具的尺寸與淨空檢查是試排輔助，未進行法規認證。</p><p class="muted">理論依據：Tompkins 等（2010），《Facilities Planning》第 4 版，pp. 30–32、120–126、297–302。四步驟為本工具依需求、限制、替代方案與評估所整理的操作引導。</p></details>
      </section>
      <section id="planningRel" role="tabpanel" aria-labelledby="planningTabRel" hidden>
        <p>記錄兩個設施為什麼需要靠近或分開。這是規劃偏好，<strong>不會自動移動設備，也不會改寫物流頻率</strong>。</p>
        <div class="planning-rel-key">${Object.entries(api.ratings).map(([code,label])=>`<span><b>${code}</b> ${label}</span>`).join('')}</div>
        <div id="planningRelList"></div>
        <form id="planningRelForm" class="planning-rel-editor"><h3 id="planningRelHeading">新增接近偏好</h3><div class="planning-rel-fields"><label for="planningRelA">設施一<select id="planningRelA" required></select></label><label for="planningRelB">設施二<select id="planningRelB" required></select></label><label for="planningRelRating">接近等級<select id="planningRelRating">${Object.entries(api.ratings).map(([code,label])=>`<option value="${code}">${code} · ${label}</option>`).join('')}</select></label></div><label for="planningRelReason">原因<textarea id="planningRelReason" required rows="2" maxlength="500" placeholder="例如：點餐後到取餐口；避免清洗時干擾備餐。"></textarea></label><div class="row"><button type="submit" id="planningRelSave" class="primary">新增偏好</button><button type="button" id="planningRelCancel" hidden>取消編輯</button></div><p id="planningRelStatus" role="status" aria-live="polite"></p></form>
        <p class="muted">同一對設施只記錄一筆偏好；U 表示無特別接近需求，X 表示不宜接近。若有必須遵守的安全或營運限制，請另列明確條件，不能只靠接近等級表示。</p>
        <p class="muted">理論依據：Tompkins 等（2010），《Facilities Planning》第 4 版，pp. 117–119。原因與使用者意見應一併保留。</p>
      </section>
      <section id="planningFlow" role="tabpanel" aria-labelledby="planningTabFlow" hidden>${flowContent()}</section>
    </div>`);

    const tabs = [...d.querySelectorAll('[data-plan-tab]')];
    function showTab(button) {
      for (const tab of tabs) {
        const on = tab === button;
        tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
        d.querySelector('#'+tab.dataset.planTab).hidden = !on;
      }
    }
    tabs.forEach((button,i)=>{
      button.onclick=()=>showTab(button);
      button.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();showTab(tabs[next]);tabs[next].focus()};
    });
    $('planningSaveContext').onclick=()=>{
      if(!editable())return;
      const next = context();
      for(const [key] of fields)next[key]=$('plan-'+key).value.trim();
      try{api.validatePlanning(next,s.units)}catch(e){$('planningContextStatus').textContent=e.message;return}
      if(JSON.stringify(next)!==JSON.stringify(context())){saveUndo();s.planning=next;render()}
      $('planningContextStatus').textContent='已保存；匯出專案 JSON 時會一併帶走。';
    };

    let editing = -1;
    function setOptions() {
      const options = s.units.map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
      $('planningRelA').innerHTML=options;$('planningRelB').innerHTML=options;
      if(s.units.length>1)$('planningRelB').selectedIndex=1;
      $('planningRelSave').disabled=s.units.length<2;
      if(s.units.length<2)$('planningRelStatus').textContent='請先在畫布放置至少兩個設施。';
    }
    function resetEditor() {
      editing=-1;$('planningRelHeading').textContent='新增接近偏好';$('planningRelSave').textContent='新增偏好';$('planningRelCancel').hidden=true;$('planningRelReason').value='';$('planningRelRating').value='I';
    }
    function relationshipsList() {
      const relationships=context().relationships,name=id=>s.units.find(u=>u.id===id)?.name||id;
      $('planningRelList').innerHTML=relationships.length?`<div class="planning-table-wrap"><table><caption>已保存的接近偏好</caption><thead><tr><th scope="col">設施</th><th scope="col">等級</th><th scope="col">原因</th><th scope="col">操作</th></tr></thead><tbody>${relationships.map((r,i)=>`<tr><td>${esc(name(r.a))} ↔ ${esc(name(r.b))}</td><td><strong>${r.rating}</strong> ${api.ratings[r.rating]}</td><td>${esc(r.reason)}</td><td class="planning-row-actions"><button type="button" data-rel-edit="${i}" aria-label="編輯 ${esc(name(r.a))} 與 ${esc(name(r.b))} 的偏好">編輯</button><button type="button" data-rel-delete="${i}" aria-label="刪除 ${esc(name(r.a))} 與 ${esc(name(r.b))} 的偏好">刪除</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="planning-empty">尚未設定接近偏好。可以從一個具體需求開始，例如「取餐口要靠近點餐區」。</p>';
      d.querySelectorAll('[data-rel-edit]').forEach(button=>button.onclick=()=>{
        editing=Number(button.dataset.relEdit);const r=context().relationships[editing];
        $('planningRelA').value=r.a;$('planningRelB').value=r.b;$('planningRelRating').value=r.rating;$('planningRelReason').value=r.reason;
        $('planningRelHeading').textContent='編輯接近偏好';$('planningRelSave').textContent='保存修改';$('planningRelCancel').hidden=false;$('planningRelStatus').textContent='';$('planningRelA').focus();
      });
      d.querySelectorAll('[data-rel-delete]').forEach(button=>button.onclick=()=>{
        if(!editable())return;const next=context();next.relationships.splice(Number(button.dataset.relDelete),1);saveUndo();s.planning=next;render();resetEditor();relationshipsList();$('planningRelStatus').textContent='已刪除偏好，可用「復原」取回。';
      });
    }
    setOptions();resetEditor();relationshipsList();
    $('planningRelCancel').onclick=()=>{resetEditor();$('planningRelStatus').textContent=''};
    $('planningRelForm').onsubmit=e=>{
      e.preventDefault();if(!editable())return;
      const next=context(),r={a:$('planningRelA').value,b:$('planningRelB').value,rating:$('planningRelRating').value,reason:$('planningRelReason').value.trim()};
      if(editing<0)next.relationships.push(r);else next.relationships[editing]=r;
      try{api.validatePlanning(next,s.units)}catch(err){$('planningRelStatus').textContent=err.message;return}
      saveUndo();s.planning=next;render();resetEditor();relationshipsList();$('planningRelStatus').textContent='已保存接近偏好；物流頻率沒有改動。';
    };
    $('planningFrequency').onclick=()=>{d.close();$('project').click();$('ioFreq')?.click()};
  }

  api.open = openPlanning;
  const baseValidate = validateScene;
  validateScene = function (scene, modelSet) { baseValidate(scene, modelSet); api.validatePlanning(scene.planning, scene.units); };
  const baseTools = tools;
  tools = function () {
    baseTools();const button=document.createElement('button');button.id='planningToggle';button.className='tool';button.textContent='規劃依據';button.title='需求、限制、接近偏好與有方向的流量';button.onclick=openPlanning;$('tools').append(button);
  };
  const baseRender = render;
  render = function () {
    // Deleting/clearing units already saves an undo entry. Prune the same transaction,
    // never create another history item merely because the scene is being rendered.
    const clean=api.withoutDeletedRelationships(s.planning,s.units);
    if(clean!==s.planning)s.planning=clean;
    baseRender();
  };
})(globalThis, function () {
  'use strict';
  const ratings=Object.freeze({A:'必須接近',E:'特別重要',I:'重要',O:'一般',U:'無特別要求',X:'不宜接近'});
  const fields=['service','demand','route','support','time','source'];
  const pairKey=(a,b)=>JSON.stringify([a,b].sort());
  function context(planning) {
    const out={version:1};for(const key of fields)out[key]=typeof planning?.[key]==='string'?planning[key]:'';
    out.relationships=(planning?.relationships||[]).map(r=>({a:r.a,b:r.b,rating:r.rating,reason:r.reason}));return out;
  }
  function validatePlanning(planning,units) {
    if(planning===undefined)return true;
    if(!planning||typeof planning!=='object'||Array.isArray(planning))throw Error('規劃資料格式無效');
    if(planning.version!==undefined&&planning.version!==1)throw Error('不支援此規劃資料版本');
    for(const key of fields)if(planning[key]!==undefined&&(typeof planning[key]!=='string'||planning[key].length>(key==='source'?2000:1000)))throw Error('規劃說明需為文字，且未超過長度限制');
    if(planning.relationships!==undefined&&!Array.isArray(planning.relationships))throw Error('接近偏好格式無效');
    const relationships=planning.relationships||[];if(relationships.length>400)throw Error('接近偏好最多 400 筆');
    const ids=new Set(units.map(u=>u.id)),pairs=new Set();
    for(const r of relationships){
      if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.a!=='string'||typeof r.b!=='string'||!ids.has(r.a)||!ids.has(r.b))throw Error('接近偏好引用的設施不存在');
      if(r.a===r.b)throw Error('請選擇兩個不同設施');
      if(typeof r.rating!=='string'||!Object.prototype.hasOwnProperty.call(ratings,r.rating))throw Error('接近偏好等級須為 A、E、I、O、U 或 X');
      if(typeof r.reason!=='string'||!r.reason.trim()||r.reason.length>500)throw Error('請填寫接近偏好的原因（最多 500 字）');
      const key=pairKey(r.a,r.b);if(pairs.has(key))throw Error('這兩個設施已有偏好，請編輯原紀錄');pairs.add(key);
    }
    return true;
  }
  function withoutDeletedRelationships(planning,units) {
    if(!planning?.relationships?.length)return planning;
    const ids=new Set(units.map(u=>u.id)),relationships=planning.relationships.filter(r=>ids.has(r.a)&&ids.has(r.b));
    return relationships.length===planning.relationships.length?planning:{...planning,relationships};
  }
  function directedFlows(links) {
    const map=new Map();
    for(const l of links){
      const key=JSON.stringify([l.a,l.b]);let row=map.get(key);if(!row){row={a:l.a,b:l.b,frequency:0,unknown:0};map.set(key,row)}
      if(l.frequencyStatus==='unknown'||!Number.isFinite(l.f))row.unknown++;
      else row.frequency+=l.f;
    }
    return [...map.values()].map(r=>({...r,frequency:r.unknown?null:r.frequency}));
  }
  function flowRows(links,routes) {
    return links.map(l=>{
      const route=routes.find(r=>r.a===l.a&&r.b===l.b)?.route;
      const frequency=l.frequencyStatus==='unknown'||!Number.isFinite(l.f)?null:l.f;
      const distance=route&&Number.isFinite(route.length)?route.length:null;
      return {a:l.a,b:l.b,frequency,source:l.frequencyStatus||'',reachable:distance!==null,distance,weighted:frequency!==null&&distance!==null?frequency*distance:null};
    });
  }
  return {ratings,context,validatePlanning,withoutDeletedRelationships,directedFlows,flowRows};
});
