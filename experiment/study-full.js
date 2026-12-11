/* LOCALPLAN Lab v0.4: measures the real LOCALPLAN application, not a substitute canvas. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const CHANNEL='LOCALPLAN-LAB-v1';
  const frame=$('fullAppFrame');
  const questions=[
    '我想我會經常使用這個系統。',
    '我覺得這個系統有不必要的複雜之處。',
    '我覺得這個系統容易使用。',
    '我認為使用這個系統需要技術人員的協助。',
    '我覺得這個系統的各項功能整合得很好。',
    '我覺得這個系統有太多不一致的地方。',
    '我想大多數人都能很快學會使用這個系統。',
    '我覺得操作這個系統很麻煩。',
    '使用這個系統時，我感到很有信心。',
    '我需要先學很多東西，才能開始使用這個系統。'
  ];
  const guide=[
    {title:'選取 CNC 1',body:'在右側正式工具的工廠畫布上，點選標示為「CNC 1」的設備。',test:s=>s?.selected==='u2'},
    {title:'試著修改設備高度',body:'選取 CNC 1 後，在右側設備屬性找「高 m」，將數值改成另一個高度。',test:s=>{const a=s?.units?.find(x=>x.id==='u2');return !!a&&Math.abs(a.h-(state.tutorialOriginalHeight||0))>.09}},
    {title:'切換 3D 視角',body:'按工具上方的「3D」切換視角，確認高度差異。',test:s=>!!s?.seen3D}
  ];
  const now=()=>performance.now();
  const clone=x=>JSON.parse(JSON.stringify(x));
  const round=(n,d=2)=>Number(n.toFixed(d));
  const sessionId=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'lab-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const state={stage:'welcome',ready:false,session:'',nickname:'匿名',startedAt:null,completedAt:null,startedMs:null,
    tutorialStarted:null,tutorialEnd:null,tutorialStep:0,tutorialOriginalHeight:null,tutorialSkipped:false,
    practiceStarted:null,practiceEnd:null,taskStarted:null,taskEnd:null,taskOutcome:null,
    taskInitial:null,taskFinal:null,lastSnapshot:null,lastFull:null,
    answers:Array(10).fill(null),feedback:'',events:[],metrics:{tutorial:{clicks:0,changes:0},practice:{clicks:0,changes:0},task:{clicks:0,changes:0,hints:0}},
    shared:null,uploadReceipt:null,serverReady:false,serverChecked:false,downloadName:null};
  const since=()=>state.startedMs===null?0:Math.round(now()-state.startedMs);
  function log(kind,details={},stage=state.stage){if(state.events.length>4500)return;state.events.push({t_ms:since(),phase:stage,kind,...details})}
  function showStage(stage){
    state.stage=stage;
    for(const n of ['welcome','studio','survey','finish'])$(n+'Page').hidden=(stage==='tutorial'||stage==='practice'||stage==='task')?n!=='studio':n!==stage;
    for(const p of document.querySelectorAll('[data-step]'))p.classList.toggle('current',p.dataset.step===stage);
    if(['tutorial','practice','task'].includes(stage))renderStudio();
  }
  function send(kind,data={}){frame.contentWindow?.postMessage({channel:CHANNEL,kind,...data},location.protocol==='file:'?'*':location.origin)}
  const pending=new Map();let requestSeq=0;
  function snapshot(){return new Promise((resolve,reject)=>{
    const requestId=++requestSeq;
    const timeout=setTimeout(()=>{pending.delete(requestId);reject(Error('正式工具暫時沒有回應'))},4000);
    pending.set(requestId,{resolve,reject,timeout});send('get-snapshot',{requestId});
  })}
  function onFrameMessage(ev){
    if(ev.source!==frame.contentWindow)return;
    if(location.protocol!=='file:'&&ev.origin!==location.origin)return;
    const msg=ev.data;if(!msg||msg.channel!==CHANNEL)return;
    if(msg.kind==='ready'){
      state.ready=true;$('fullConnection').textContent='已連接完整版 LOCALPLAN（含 2D／3D、約束、淨空、REL 等功能）';$('fullConnection').classList.add('is-ready');$('beginBtn').disabled=false;
      return;
    }
    if(msg.kind==='bridge-error'){$('fullConnection').textContent='工具回報：'+msg.message;return;}
    if(msg.kind==='phase-ready'){
      state.lastSnapshot=msg.snapshot;state.lastFull=msg.full||state.lastFull;
      return;
    }
    if(msg.kind==='snapshot'){
      state.lastSnapshot=msg.snapshot;state.lastFull=msg.full;
      const p=pending.get(msg.requestId);if(p){clearTimeout(p.timeout);pending.delete(msg.requestId);p.resolve(msg)}
      return;
    }
    if(msg.kind!=='event')return;
    state.lastSnapshot=msg.snapshot;
    const ph=msg.event.phase;
    if(!['tutorial','practice','task'].includes(ph))return;
    const e=msg.event;
    const delta={action:e.action,control:e.control,edits:e.edits||[],selected:e.selected||null,view:e.view};
    log('app_action',delta,ph);
    if(e.action==='click')state.metrics[ph].clicks++;
    if(e.action==='change'||delta.edits.length)state.metrics[ph].changes++;
    if(ph==='tutorial')progressGuide(msg.snapshot);
    if(ph==='task')renderChecks();
  }
  async function changePhase(stage,reset=false){
    if(!state.ready)throw Error('完整版 LOCALPLAN 尚未載入');
    send('set-phase',{phase:stage,reset});
    showStage(stage);
    const r=await snapshot();
    state.lastSnapshot=r.snapshot;state.lastFull=r.full;
    if(stage==='tutorial')state.tutorialOriginalHeight=r.snapshot?.units?.find(u=>u.id==='u2')?.h;
    if(stage==='task')state.taskInitial=clone(r.full);
    renderStudio();
  }
  function progressGuide(s){
    if(state.stage!=='tutorial')return;
    const next=guide[state.tutorialStep];if(!next||!next.test(s))return;
    log('tutorial_step_done',{step:state.tutorialStep+1,name:next.title});
    state.tutorialStep++;
    renderStudio();
  }
  function renderGuide(){
    const root=$('instructionList');root.replaceChildren();
    guide.forEach((step,i)=>{
      const d=document.createElement('div');d.className='instruction'+(i<state.tutorialStep?' complete':'');
      const mark=document.createElement('span');mark.className='number';mark.textContent=i<state.tutorialStep?'✓':String(i+1);
      const t=document.createElement('div');t.innerHTML='<strong></strong><p></p>';
      t.querySelector('strong').textContent=step.title;
      t.querySelector('p').textContent=step.body;
      d.append(mark,t);root.append(d);
    });
    $('learningHeadline').textContent=state.tutorialStep>=guide.length?'你已完成教學，可繼續自由探索。':'教學 '+(state.tutorialStep+1)+' / '+guide.length+'：'+guide[state.tutorialStep].title;
    $('learningDescription').textContent=state.tutorialStep>=guide.length?'教學不計成績，也可以直接開始自由探索。':guide[state.tutorialStep].body;
  }
  const taskChecks=s=>{
    const pick=s?.units?.find(u=>u.id==='cafe_pickup');
    return [
      {label:'使用開店試排原案',ok:s?.scenario==='original'},
      {label:'取餐架高度調為 1.8 m',ok:!!pick&&Math.abs(pick.h-1.8)<.051},
      {label:'至少切換過一次 3D',ok:!!s?.seen3D}
    ];
  };
  function renderChecks(){
    if(state.stage!=='task')return;
    const checks=taskChecks(state.lastSnapshot),root=$('instructionList');root.replaceChildren();
    for(const c of checks){const d=document.createElement('div');d.className='instruction'+(c.ok?' complete':'');d.innerHTML='<span class="number"></span><div><strong></strong></div>';
      d.querySelector('.number').textContent=c.ok?'✓':'○';d.querySelector('strong').textContent=c.label;root.append(d)}
  }
  function renderStudio(){
    const phase=state.stage,tut=phase==='tutorial',practice=phase==='practice',task=phase==='task';
    if(!tut&&!practice&&!task)return;
    $('phaseTag').textContent=tut?'引導教學｜不計分':practice?'自由探索｜不限時間':'正式任務｜計時中';
    $('phaseTitle').textContent=tut?'先認識真正的操作方式':practice?'想試什麼都可以':'調整咖啡店的取餐架';
    $('phaseDesc').textContent=tut?'只教三個基本動作。旁邊是完整版 LOCALPLAN，其餘功能也都可以自由嘗試。':practice?'完全不限制功能與順序。想試多久都可以，準備好再進入指定任務。':'使用完整 LOCALPLAN 介面，在八席咖啡店的原案中，把「取餐架」高度改成 1.8 m，至少切換 3D 看一次。其他功能一律保留，可自行選擇操作方式。';
    $('learningBanner').hidden=!tut;$('practiceGuide').hidden=!practice;
    $('skipTutorialBtn').hidden=!tut;$('resetPracticeBtn').hidden=!practice;$('hintTaskBtn').hidden=!task;$('skipTaskBtn').hidden=!task;
    $('nextStageBtn').textContent=tut?'進入自由探索 →':practice?'開始正式任務 →':'檢查成果 →';
    $('railHint').textContent=tut?'教學操作與正式任務分開記錄。':practice?'沒有必做步驟，正式任務會載入相同的初始案例。':'如無法完成，也可以提交問卷；不會將未完成記成成功。';
    $('taskStatus').hidden=true;
    if(tut)renderGuide();else if(task)renderChecks();else $('instructionList').replaceChildren();
  }
  async function begin(){
    if(!state.ready){$('fullConnection').textContent='載入中，請確認網頁連線';return;}
    state.startedAt=new Date().toISOString();state.startedMs=now();state.session=sessionId();state.nickname=$('nickname').value.trim().slice(0,32)||'匿名';
    state.tutorialStarted=since();log('session_start',{lab_version:'0.4-full',product_version:'0.24'});
    try{await changePhase('tutorial',true)}catch(e){$('fullConnection').textContent='無法開始：'+e.message;}
  }
  async function leaveTutorial(skipped){
    state.tutorialSkipped=!!skipped;state.tutorialEnd=since();log('tutorial_end',{skipped:!!skipped,steps_completed:state.tutorialStep});
    state.practiceStarted=since();try{await changePhase('practice',false)}catch(e){$('fullConnection').textContent=e.message}
  }
  async function resetPractice(){
    log('practice_reset',{by:'participant'});await changePhase('practice',true);
  }
  async function startTask(){
    state.practiceEnd=since();log('practice_end',{});
    try{await changePhase('task',true)}catch(e){$('fullConnection').textContent=e.message;return;}
    state.taskStarted=since();log('task_start',{id:'cafe-pickup-height-1.8-and-3d',height_m:1.8});
  }
  async function checkTask(){
    if(state.stage!=='task')return;
    let s;try{s=(await snapshot()).snapshot}catch(e){$('taskStatus').hidden=false;$('taskStatus').textContent=e.message;return;}
    const checks=taskChecks(s);
    if(checks.every(c=>c.ok)){await endTask('success');return;}
    log('task_check_failed',{remaining:checks.filter(c=>!c.ok).map(c=>c.label)});
    $('taskStatus').hidden=false;$('taskStatus').textContent='還差：'+checks.filter(c=>!c.ok).map(c=>c.label).join('、')+'。';
  }
  async function endTask(outcome){
    if(state.taskEnd!==null)return;
    state.taskEnd=since();state.taskOutcome=outcome;
    try{const r=await snapshot();state.taskFinal=r.full;state.lastSnapshot=r.snapshot;}catch(_){state.taskFinal=state.lastFull;}
    log('task_end',{outcome,duration_ms:state.taskEnd-state.taskStarted,checks:taskChecks(state.lastSnapshot)});
    showStage('survey');buildSurvey();send('set-phase',{phase:'survey',reset:false});
  }
  function hint(){
    state.metrics.task.hints++;const c=taskChecks(state.lastSnapshot).find(x=>!x.ok);
    log('hint_requested',{criterion:c?.label||'none'});
    $('taskStatus').hidden=false;
    $('taskStatus').textContent=c?'試試看：'+c.label+'。點選取餐架後，可從右側屬性調整「高 m」。':'三個條件都符合，可以按「檢查成果」。';
  }
  function buildSurvey(){
    const root=$('susItems');root.replaceChildren();
    questions.forEach((q,i)=>{
      const div=document.createElement('div');div.className='question';
      const fieldset=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=(i+1)+'. '+q;fieldset.append(legend);
      const opts=document.createElement('div');opts.className='rating-grid';
      for(let n=1;n<=5;n++){const label=document.createElement('label');label.className='rating-option';const inp=document.createElement('input');inp.type='radio';inp.name='q'+i;inp.value=String(n);
        inp.addEventListener('change',()=>{state.answers[i]=n;log('sus_answer',{item:i+1,value:n});$('surveyStatus').textContent='已回答 '+state.answers.filter(v=>v!==null).length+' / 10 題';$('surveyError').hidden=true});
        const badge=document.createElement('span');badge.textContent=String(n);label.append(inp,badge);opts.append(label)}
      fieldset.append(opts);const ends=document.createElement('div');ends.className='rating-endpoints';ends.innerHTML='<span>非常不同意</span><span>非常同意</span>';fieldset.append(ends);div.append(fieldset);root.append(div);
    });
  }
  const susScore=answers=>round(answers.reduce((sum,v,i)=>sum+(i%2===0?v-1:5-v),0)*2.5,1);
  function submitSurvey(ev){
    ev.preventDefault();
    if(state.answers.some(v=>v===null)){$('surveyError').hidden=false;const i=state.answers.findIndex(v=>v===null);document.querySelector(`input[name="q${i}"]`)?.focus();return}
    state.feedback=$('feedback').value.trim();state.completedAt=new Date();state.downloadName=window.LPXCodec.fileName(state.completedAt);log('survey_submitted',{});
    showStage('finish');$('fileName').textContent=state.downloadName;
  }
  function payload(){
    return {schema:'LOCALPLAN-LPX/1',generator:'LOCALPLAN Lab v0.4 (full product)',created_at:state.completedAt?.toISOString()||new Date().toISOString(),
      session:{id:state.session,nickname:state.nickname,started_at:state.startedAt,completed_at:state.completedAt?.toISOString()||null,sharing_consent:state.shared===true,server_receipt:state.uploadReceipt},
      experiment:{id:'cafe-pickup-height-1.8-and-3d',study_design:'full-functional-product',product_version:'v0.24',
        note:'Real LOCALPLAN interface is loaded in an isolated experiment frame; all product tools available',
        scenario:'LPCafeStory original 12x8m',target_height_m:1.8,criteria:taskChecks(state.lastSnapshot),
        flow:['tutorial','free_exploration','task','SUS','voluntary_submission']},
      tutorial:{steps_done:state.tutorialStep,total_steps:guide.length,skipped:state.tutorialSkipped,duration_ms:state.tutorialEnd===null?null:state.tutorialEnd-state.tutorialStarted,metrics:state.metrics.tutorial},
      practice:{duration_ms:state.practiceEnd===null?null:state.practiceEnd-state.practiceStarted,metrics:state.metrics.practice},
      task:{outcome:state.taskOutcome,duration_ms:state.taskEnd===null?null:state.taskEnd-state.taskStarted,clicks:state.metrics.task.clicks,metrics:state.metrics.task,criteria:taskChecks(state.lastSnapshot)},
      questionnaire:{name:'System Usability Scale (SUS)',source:'Brooke (1996), research-team Chinese translation; translation not separately validated',items:questions,answers:clone(state.answers),score:susScore(state.answers),optional_feedback:state.feedback},
      layout:{task_initial:state.taskInitial,after:state.taskFinal},events:state.events.slice(0,4500)};
  }
  async function download(){if(!state.shared)return;try{
    log('export_requested',{kind:'lpx'});const blob=await window.LPXCodec.encode(payload());
    const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=state.downloadName;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),8000);
    $('downloadMessage').textContent='已啟動下載；如果沒有完成線上上傳，請把 LPX 檔交給研究人員。';
  }catch(e){$('downloadMessage').textContent='下載失敗：'+e.message}}
  async function checkServer(){
    if(!['http:','https:'].includes(location.protocol)){state.serverChecked=true;return}
    try{const r=await fetch('/api/status',{headers:{Accept:'application/json'},cache:'no-store'});const d=r.ok?await r.json():null;state.serverReady=Boolean(d?.ready)}catch(_){}state.serverChecked=true;
  }
  async function upload(){
    const msg=$('submissionStatus');if(!state.serverReady){msg.textContent='目前尚未啟用雲端收件，請下載 LPX 並提供給研究者。';return}
    msg.textContent='正在傳送實驗紀錄…';
    try{const blob=await window.LPXCodec.encode(payload());if(blob.size>512000)throw Error('紀錄超過 512 KB 上傳限制');
      const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),15000);
      let r;try{r=await fetch('/api/submit',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-LPX-Name':encodeURIComponent(state.downloadName)},body:blob,signal:ac.signal})}finally{clearTimeout(timer)}
      const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(d.message||'伺服器未確認收件');
      state.uploadReceipt=String(d.receipt||'');log('submission_confirmed',{receipt:state.uploadReceipt});msg.textContent='已成功提交，收件編號：'+state.uploadReceipt+'。可選擇下載作為備份。';
    }catch(e){log('submission_failed',{reason:String(e?.message||e)});msg.textContent='未成功繳交：'+String(e?.message||e)+'。請下載 LPX 備援。';}
  }
  async function consent(agreed){if(state.shared!==null)return;state.shared=agreed;log('submission_choice',{agreed});
    document.querySelector('.consent-actions').hidden=true;$('downloadPanel').hidden=!agreed;$('noSharePanel').hidden=agreed;
    if(agreed)await upload();else $('submissionStatus').textContent='未上傳任何資料。';
  }
  function clock(){
    if(state.stage==='task'&&state.taskStarted!==null)$('timeReadout').textContent='正式操作 '+((since()-state.taskStarted)/1000).toFixed(1)+' 秒';
    if(state.stage==='practice'&&state.practiceStarted!==null)$('practiceTimer').textContent='自由探索 '+Math.floor((since()-state.practiceStarted)/1000)+' 秒（不限時間）';
  }
  function setup(){
    window.addEventListener('message',onFrameMessage);
    frame.addEventListener('load',()=>send('ping'));
    $('beginBtn').disabled=true;$('beginBtn').addEventListener('click',begin);
    $('skipTutorialBtn').addEventListener('click',()=>leaveTutorial(true));
    $('nextStageBtn').addEventListener('click',()=>{
      if(state.stage==='tutorial')leaveTutorial(false);
      else if(state.stage==='practice')startTask();
      else if(state.stage==='task')checkTask();
    });
    $('resetPracticeBtn').addEventListener('click',resetPractice);
    $('hintTaskBtn').addEventListener('click',hint);
    $('skipTaskBtn').addEventListener('click',()=>endTask('abandoned'));
    $('susForm').addEventListener('submit',submitSurvey);
    $('shareYes').addEventListener('click',()=>consent(true));$('shareNo').addEventListener('click',()=>consent(false));$('downloadBtn').addEventListener('click',download);
    $('modalClose').addEventListener('click',()=>{$('modalBackdrop').hidden=true});$('dialogOkay').addEventListener('click',()=>{$('modalBackdrop').hidden=true});
    setInterval(clock,250);
    if(frame.contentWindow)send('ping');
    checkServer();
  }
  setup();
  window.LOCALPLAN_LAB_QA={getState:()=>clone({stage:state.stage,ready:state.ready,taskOutcome:state.taskOutcome,taskTime:state.taskEnd===null?null:state.taskEnd-state.taskStarted,tutorialStep:state.tutorialStep,metrics:state.metrics,lastSnapshot:state.lastSnapshot,answers:state.answers}),payload,check:()=>taskChecks(state.lastSnapshot),susScore};
})();
