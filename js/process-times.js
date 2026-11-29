/* LOCALPLAN — generic optional process-time viewer, no customer-specific data. */
(()=>{
const previous=$('project').onclick;
$('project').onclick=()=>{
 previous(); const d=$('dialog'); if(!Array.isArray(s.processTimes?.steps))return;
 const btn=document.createElement('button');btn.textContent='工序與機器工時';btn.id='processTimesOpen';d.append(btn);btn.onclick=()=>{d.close();showTimes()};
};
function showTimes(){
 const p=s.processTimes,steps=p.steps;
 const stations=s.units.filter(u=>u.model!=='standing_person'&&!u.quiet && (p.candidateStationIds||[]).includes(u.id));
 const opts=(id)=>'<option value="">未指定</option>'+stations.map(u=>`<option value="${esc(u.id)}" ${u.id===id?'selected':''}>${esc(u.name)}</option>`).join('');
 const d=dialog('工序與機器工時',`<p>${esc(p.source?.file||'專案工時')} · ${steps.length} 道工序 · 合計 ${steps.reduce((a,x)=>a+Number(x.seconds||0),0)} 秒</p><p class="muted">工序時間合計並非產線節拍。此頁僅保存與對應工時，未接入生產排程或產能模擬。</p><div style="overflow-x:auto"><table><thead><tr><th>序</th><th>組測階段／工序</th><th>秒</th><th>治具</th><th>產線</th></tr></thead><tbody>${steps.map((x,i)=>`<tr><td>${esc(String(x.sequence))}</td><td><small>${esc(x.stage)}</small><br>${esc(x.name)}</td><td>${esc(String(x.seconds))}</td><td>${x.fixtureCount==null?'未提供':esc(String(x.fixtureCount))+' 台'}</td><td><select aria-label="工序 ${i+1} 產線" data-process-index="${i}">${opts(x.stationId)}</select></td></tr>`).join('')}</tbody></table></div><div class="row"><button id="processApply" class="primary">套用產線對應</button><button id="processCsv">匯出工時 CSV</button></div>`);
 $('processApply').onclick=()=>{if(SIM.active){toast('請先停止模擬');return}saveUndo();d.querySelectorAll('[data-process-index]').forEach(e=>{steps[Number(e.dataset.processIndex)].stationId=e.value||null});p.mappingStatus=steps.every(x=>x.stationId)?'assigned':steps.some(x=>x.stationId)?'partial':'unassigned';d.close();render();toast('已保存工序對應，請匯出專案 JSON')};
 $('processCsv').onclick=()=>{let rows=[['順序','組測階段','工序','工時(秒)','治具(台)','產線','原表列'],...steps.map(x=>[x.sequence,x.stage,x.name,x.seconds,x.fixtureCount??'',s.units.find(u=>u.id===x.stationId)?.name||'',x.sourceRow])];let csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[=+@\-]/,m=>typeof v==='number'?m:"'"+m).replace(/"/g,'""')+'"').join(',')).join('\r\n');download('工序工時.csv',csv,'text/csv;charset=utf-8')};
}
})();
