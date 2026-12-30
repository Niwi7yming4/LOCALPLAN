/* LOCALPLAN — intent-first navigation; numerical analysis is opt-in. */
(function(){
 'use strict';
 const body=document.body,home=$('lpHome'),app=$('app'),params=new URLSearchParams(location.search);
 let operations=false;
 const setOperations=on=>{operations=on;body.classList.toggle('lp-operations',on);$('lpOperate').setAttribute('aria-pressed',String(on));$('lpOperate').textContent=on?'收合運作':'運作模擬';};
 function enter(){home.hidden=true;body.classList.remove('lp-home-active');app.inert=false;render();requestAnimationFrame(()=>{if(view!=='3d'&&typeof cadFit==='function')cadFit();});}
 function showHome(){
  if(SIM.active){toast('請先停止運作，再返回開始頁。');return;}
  $('dialog').close();home.hidden=false;body.classList.add('lp-home-active');app.inert=true;
  $('lpResumeInfo').textContent=s.units.length?'繼續「'+s.name+'」':'回到目前留存的草圖';
  $('lpResume').hidden=!(s.units.length||s.links.length||baseline||history.length||s.W!==12||s.D!==8||s.name!=='空白草圖');
  $('lpStart').focus({preventScroll:true});
 }
 function newSketch(){const d=dialog('建立自己的場地','<p>先輸入場地尺寸；設備、動線與視角都可稍後調整。</p><div class="fieldgrid two"><label>長度（m）<input id="lpNewW" type="number" min="4" max="40" step="0.1" value="12"></label><label>寬度（m）<input id="lpNewD" type="number" min="4" max="40" step="0.1" value="8"></label></div><p class="muted">新場地會取代目前草圖，可使用復原返回原配置。</p><button id="lpCreateScene" class="primary">建立場地</button><p role="status" id="lpNewStatus"></p>');
  $('lpCreateScene').onclick=()=>{const w=Number($('lpNewW').value),depth=Number($('lpNewD').value);if(!Number.isFinite(w)||!Number.isFinite(depth)||w<4||w>40||depth<4||depth>40){$('lpNewStatus').textContent='請輸入 4–40 m 的場地長寬。';return;}d.close();enter();setOperations(false);LOCALPLAN_SKETCH.load({...LOCALPLAN_SKETCH.blankScene(),W:w,D:depth},true);};
 }
 $('lpStart').onclick=newSketch;
 $('lpResume').onclick=enter;
 $('lpExamples').onclick=()=>{enter();$('preset').click();};
 $('lpExpert').onclick=()=>{enter();LPAnalysis.open();};
 $('lpImport').onclick=()=>{enter();$('project').click();$('openProject').click();};
 $('lpReturnHome').onclick=showHome;
 $('lpOperate').onclick=()=>{if(operations&&SIM.active){toast('請先停止運作。');return;}setOperations(!operations);if(view!=='3d')requestAnimationFrame(cadFit);};
 $('compare').textContent='精確分析';$('compare').onclick=()=>LPAnalysis.open();
 // Keep old project import/export/clear handlers, but move data entry and analysis to their own task.
 const projectBefore=$('project').onclick;
 $('project').onclick=function(...args){projectBefore?.apply(this,args);const d=$('dialog');if(!d.open)return;
  for(const id of ['lpLayoutOpen','projectPlanning']){const b=$(id);if(b)b.closest('.sketch-project-action')?.setAttribute('hidden','');}
  const report=$('ioReport');if(report){const row=report.parentElement;row.hidden=true;const heading=row.previousElementSibling;if(heading?.tagName==='H3')heading.hidden=true;const note=row.nextElementSibling;if(note?.classList.contains('muted'))note.hidden=true;}
  const nav=document.createElement('div');nav.className='sketch-project-action';nav.innerHTML='<button id="lpProjectAnalysis">進入精確分析</button>'+(operations||SIM.active?'<button id="lpReportRun">匯出目前運作／配置 CSV</button>':'');d.append(nav);$('lpProjectAnalysis').onclick=()=>LPAnalysis.open();if($('lpReportRun'))$('lpReportRun').onclick=()=>report?.click();
 };
 const mobileBefore=$('mobTools').onclick;
 $('mobTools').onclick=function(...args){mobileBefore?.apply(this,args);const d=$('dialog'),b=d.querySelector('[data-mobile-action="compare"]');if(b)b.textContent='精確分析';
  const nav=document.createElement('div');nav.className='row';nav.innerHTML='<button id="lpMobileHome">返回開始頁</button><button id="lpMobileOperate">'+(operations?'收合運作':'運作模擬')+'</button>';d.append(nav);
  $('lpMobileHome').onclick=()=>{d.close();showHome();};$('lpMobileOperate').onclick=()=>{d.close();$('lpOperate').click();};
 };
 // Warn before replacing the single legacy baseline; named snapshots remain independent.
 const cloneBefore=$('clone').onclick;
 $('clone').onclick=function(...args){if(baseline){if(!confirm('原方案會被新副本取代，是否繼續？如需保留多個版本，先使用精確分析的「保留目前方案」。'))return;}cloneBefore?.apply(this,args);};
 const captureRun=document.createElement('button');captureRun.id='lpCaptureRun';captureRun.textContent='保留運行數據';captureRun.onclick=()=>LPAnalysis.saveRun();$('opStop').after(captureRun);
 setOperations(false);
 // Explicit deep links bypass the chooser for demos and research workflows.
 if(params.has('demo')||params.get('lab')==='1'||params.get('workspace')==='1')enter();else showHome();
 window.LPWorkspace={enter,showHome,setOperations};
})();
