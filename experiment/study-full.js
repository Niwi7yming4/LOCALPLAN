/* LOCALPLAN Lab v0.7: three assigned tasks, full product. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const CHANNEL='LOCALPLAN-LAB-v1';
  const frame=$('fullAppFrame');
  const tasks=window.LPLabTasks, LAB_VERSION=tasks.version;
  let assignment=null, taskDef=null, guide=[];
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
  const now=()=>performance.now();
  const clone=x=>JSON.parse(JSON.stringify(x));
  const round=(n,d=2)=>Number(n.toFixed(d));
  const sessionId=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'lab-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const state={stage:'welcome',ready:false,session:'',nickname:'匿名',startedAt:null,completedAt:null,startedMs:null,
    tutorialStarted:null,tutorialEnd:null,tutorialStep:0,tutorialMode:null,tutorialSkipped:false,
    practiceStarted:null,practiceEnd:null,taskStarted:null,taskEnd:null,taskOutcome:null,
    taskInitial:null,taskFinal:null,taskCriteria:null,finishing:false,transitioning:false,lastSnapshot:null,lastFull:null,
    surveyStarted:null,surveyEnd:null,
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
      state.ready=true;$('fullConnection').textContent='LOCALPLAN 已載入';$('fullConnection').classList.add('is-ready');$('beginBtn').disabled=false;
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
    if(ph==='task'&&state.stage==='task'){
      renderChecks();
      if(state.taskStarted!==null&&!state.finishing&&taskChecks(msg.snapshot).every(c=>c.ok))void endTask('success');
    }
  }
  async function changePhase(stage,reset=false){
    if(!state.ready)throw Error('完整版 LOCALPLAN 尚未載入');
    send('set-phase',{phase:stage,reset,group:assignment.group});
    showStage(stage);
    const r=await snapshot();
    state.lastSnapshot=r.snapshot;state.lastFull=r.full;
    if(stage==='tutorial')state.tutorialMode=r.snapshot.mobileUI?'text':'spotlight';
    if(stage==='task')state.taskInitial=clone(r.full);
    renderStudio();
  }
  function progressGuide(s){
    if(state.stage!=='tutorial')return;
    let advanced=false;
    while(guide[state.tutorialStep]?.test(s)){
      const next=guide[state.tutorialStep];log('tutorial_step_done',{step:state.tutorialStep+1,name:next.title});
      state.tutorialStep++;advanced=true;
    }
    if(advanced)renderStudio();
  }
  function renderGuide(){
    const root=$('instructionList');root.replaceChildren();
    guide.forEach((step,i)=>{
      const d=document.createElement('div');d.className='instruction'+(i<state.tutorialStep?' complete':'');
      const mark=document.createElement('span');mark.className='number';mark.textContent=i<state.tutorialStep?'✓':String(i+1);
      const t=document.createElement('div');t.innerHTML='<strong></strong>';
      t.querySelector('strong').textContent=step.title;
      d.append(mark,t);root.append(d);
    });
    $('learningHeadline').textContent=state.tutorialStep>=guide.length?'教學完成':'第 '+(state.tutorialStep+1)+' 步 / '+guide.length;
    $('learningDescription').textContent=state.tutorialStep>=guide.length?'可以開始自由試用。':guide[state.tutorialStep].body;
    $('phaseTitle').textContent=state.tutorialStep>=guide.length?'教學完成':guide[state.tutorialStep].title;
    $('phaseDesc').hidden=false;
    $('phaseDesc').textContent=state.tutorialStep>=guide.length?'準備好就開始自由試用。':guide[state.tutorialStep].body;
    send('focus-step',{step:state.tutorialStep,group:assignment.group});
  }
  const taskChecks=s=>{
    if(!taskDef)return [];
    const checks=taskDef.checks(s,state.taskInitial?.state);
    const correctFixture=s?.labScenario===tasks.fixture(assignment.group,'task').key;
    return checks.map(c=>({...c,ok:correctFixture&&!!c.ok}));
  };
  function renderChecks(){
    if(state.stage!=='task')return;
    const checks=taskChecks(state.lastSnapshot),root=$('instructionList');root.replaceChildren();
    for(const c of checks){const d=document.createElement('div');d.className='instruction'+(c.ok?' complete':'');d.innerHTML='<span class="number"></span><div><strong></strong></div>';
      d.querySelector('.number').textContent=c.ok?'✓':'○';d.querySelector('strong').textContent=c.label;root.append(d)}
  }
  function renderStudio(){
    const phase=state.stage,tut=phase==='tutorial',practice=phase==='practice',task=phase==='task';
    $('studioPage').dataset.phase=phase;
    if(!tut&&!practice&&!task)return;
    $('phaseTag').textContent=tut?'教學':practice?'自由試用':'小任務 · 計時中';
    $('phaseTitle').textContent=tut?'跟著操作':practice?'隨意試試看':taskDef.title;
    $('phaseDesc').hidden=false;
    $('phaseDesc').textContent=tut?'':practice?'可試用約 30–60 秒，也可以直接開始任務。':taskDef.instruction+' 完成後自動進入問卷。';
    $('learningBanner').hidden=true;$('practiceGuide').hidden=!practice;
    $('skipTutorialBtn').hidden=!tut;$('resetPracticeBtn').hidden=!practice;$('hintTaskBtn').hidden=!task;$('skipTaskBtn').hidden=!task;
    $('nextStageBtn').textContent=tut?'進入自由探索 →':practice?'開始正式任務 →':'檢查成果 →';
    $('railHint').textContent=tut?'不計入任務時間。':practice?'準備好了再開始任務。':'做不到也可以繼續問卷。';
    $('taskStatus').hidden=true;
    if(tut)renderGuide();else if(task)renderChecks();else $('instructionList').replaceChildren();
  }
  async function begin(){
    if(state.transitioning||state.stage!=='welcome')return;
    if(!state.ready){$('fullConnection').textContent='載入中，請確認網頁連線';return;}
    assignment=tasks.assign();taskDef=tasks.groups[assignment.group];guide=taskDef.guide;
    state.startedAt=new Date().toISOString();state.startedMs=now();state.session=sessionId();state.nickname=$('nickname').value.trim().slice(0,32)||'匿名';
    state.tutorialStarted=since();log('session_start',{lab_version:LAB_VERSION,product_version:'0.24.1',task_id:taskDef.id,task_group:assignment.group,assignment_method:assignment.method});
    state.transitioning=true;try{await changePhase('tutorial',true)}catch(e){$('fullConnection').textContent='無法開始：'+e.message;}finally{state.transitioning=false;}
  }
  async function leaveTutorial(skipped){
    if(state.transitioning||state.stage!=='tutorial')return;
    state.transitioning=true;state.tutorialSkipped=!!skipped||state.tutorialStep<guide.length;state.tutorialEnd=since();log('tutorial_end',{skipped:state.tutorialSkipped,steps_completed:state.tutorialStep});
    state.practiceStarted=since();try{await changePhase('practice',false)}catch(e){$('fullConnection').textContent=e.message}finally{state.transitioning=false;}
  }
  async function resetPractice(){
    if(state.transitioning||state.stage!=='practice')return;
    state.transitioning=true;try{log('practice_reset',{by:'participant'});await changePhase('practice',true)}finally{state.transitioning=false;}
  }
  async function startTask(){
    if(state.transitioning||state.stage!=='practice')return;
    state.transitioning=true;state.practiceEnd=since();log('practice_end',{});
    try{
      await changePhase('task',true);
      state.taskStarted=since();log('task_start',{id:taskDef.id,group:assignment.group,target:taskDef.target});
    }catch(e){$('fullConnection').textContent=e.message;}
    finally{state.transitioning=false;}
  }
  async function checkTask(){
    if(state.stage!=='task'||state.finishing||state.taskStarted===null)return;
    let s;try{s=(await snapshot()).snapshot}catch(e){$('taskStatus').hidden=false;$('taskStatus').textContent=e.message;return;}
    const checks=taskChecks(s);
    if(checks.every(c=>c.ok)){await endTask('success');return;}
    log('task_check_failed',{remaining:checks.filter(c=>!c.ok).map(c=>c.label)});
    $('taskStatus').hidden=false;$('taskStatus').textContent='尚未達成：'+checks.filter(c=>!c.ok).map(c=>c.label).join('、')+'。';
  }
  async function endTask(outcome){
    if(state.stage!=='task'||state.taskStarted===null||state.taskEnd!==null||state.finishing)return;
    state.finishing=true;const ended=since();
    try{
      const r=await snapshot(),checks=taskChecks(r.snapshot);
      if(outcome==='success'&&!checks.every(c=>c.ok))return;
      state.taskEnd=ended;state.taskOutcome=outcome;state.taskFinal=r.full;state.lastSnapshot=r.snapshot;state.taskCriteria=checks;
      log('task_end',{outcome,duration_ms:state.taskEnd-state.taskStarted,checks});
      showStage('survey');buildSurvey();state.surveyStarted=since();log('survey_start',{});send('set-phase',{phase:'survey',reset:false});
    }catch(e){$('taskStatus').hidden=false;$('taskStatus').textContent='無法取得配置，請再按一次檢查成果。';}
    finally{state.finishing=false;}
  }
  function hint(){
    if(state.stage!=='task'||state.taskStarted===null||state.finishing)return;
    state.metrics.task.hints++;const c=taskChecks(state.lastSnapshot).find(x=>!x.ok);
    log('hint_requested',{criterion:c?.label||'none'});
    $('taskStatus').hidden=false;
    $('taskStatus').textContent=c?taskDef.hint:'已完成，可以按「檢查成果」。';
  }
  function buildSurvey(){
    const root=$('susItems');root.replaceChildren();
    questions.forEach((q,i)=>{
      const div=document.createElement('div');div.className='question';
      const fieldset=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=(i+1)+'. '+q;fieldset.append(legend);
      const opts=document.createElement('div');opts.className='rating-grid';
      for(let n=1;n<=5;n++){const label=document.createElement('label');label.className='rating-option';const inp=document.createElement('input');inp.type='radio';inp.name='q'+i;inp.value=String(n);
        inp.addEventListener('change',()=>{state.answers[i]=n;log('sus_answer',{item:i+1,value:n});$('surveyStatus').textContent='已答 '+state.answers.filter(v=>v!==null).length+' / 10 題';$('surveyError').hidden=true});
        const badge=document.createElement('span');badge.textContent=String(n);label.append(inp,badge);opts.append(label)}
      fieldset.append(opts);const ends=document.createElement('div');ends.className='rating-endpoints';ends.innerHTML='<span>非常不同意</span><span>非常同意</span>';fieldset.append(ends);div.append(fieldset);root.append(div);
    });
  }
  const susScore=answers=>round(answers.reduce((sum,v,i)=>sum+(i%2===0?v-1:5-v),0)*2.5,1);
  function submitSurvey(ev){
    ev.preventDefault();
    if(state.answers.some(v=>v===null)){$('surveyError').hidden=false;const i=state.answers.findIndex(v=>v===null);document.querySelector(`input[name="q${i}"]`)?.focus();return}
    state.feedback=$('feedback').value.trim();state.surveyEnd=since();state.completedAt=new Date();state.downloadName=window.LPXCodec.fileName(state.completedAt);log('survey_submitted',{duration_ms:state.surveyEnd-state.surveyStarted});
    showStage('finish');$('fileName').textContent=state.downloadName;
  }
  function payload(){
    return {schema:'LOCALPLAN-LPX/1',generator:'LOCALPLAN Lab v0.7 (three-task study)',created_at:state.completedAt?.toISOString()||new Date().toISOString(),
      session:{id:state.session,nickname:state.nickname,started_at:state.startedAt,completed_at:state.completedAt?.toISOString()||null,sharing_consent:state.shared===true,server_receipt:state.uploadReceipt},
      experiment:{id:taskDef?.id||null,group:assignment?.group||null,assignment_method:assignment?.method||null,lab_version:LAB_VERSION,study_design:'full-functional-product',product_version:'v0.24.1',
        note:'Real LOCALPLAN interface is loaded in an isolated experiment frame; all product tools available',
        scenario:assignment?tasks.fixture(assignment.group,'task').key:null,target:taskDef?.target||null,criteria:state.taskCriteria||taskChecks(state.lastSnapshot),
        flow:['tutorial','free_exploration','task','SUS','voluntary_submission']},
      tutorial:{mode:state.tutorialMode,steps_done:state.tutorialStep,total_steps:guide.length,skipped:state.tutorialSkipped,duration_ms:state.tutorialEnd===null?null:state.tutorialEnd-state.tutorialStarted,metrics:state.metrics.tutorial},
      practice:{duration_ms:state.practiceEnd===null?null:state.practiceEnd-state.practiceStarted,metrics:state.metrics.practice},
      task:{outcome:state.taskOutcome,duration_ms:state.taskEnd===null?null:state.taskEnd-state.taskStarted,clicks:state.metrics.task.clicks,metrics:state.metrics.task,criteria:state.taskCriteria||taskChecks(state.lastSnapshot)},
      questionnaire:{duration_ms:state.surveyEnd===null?null:state.surveyEnd-state.surveyStarted,name:'System Usability Scale (SUS)',source:'Brooke (1996), research-team Chinese translation; translation not separately validated',items:questions,answers:clone(state.answers),score:susScore(state.answers),optional_feedback:state.feedback},
      layout:{task_initial:state.taskInitial,after:state.taskFinal},events:state.events.slice(0,4500)};
  }
  async function download(){if(!state.shared)return;try{
    log('export_requested',{kind:'lpx'});const blob=await window.LPXCodec.encode(payload());
    const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=state.downloadName;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),8000);
    $('downloadMessage').textContent='檔案已開始下載。';
  }catch(e){$('downloadMessage').textContent='下載失敗：'+e.message}}
  async function checkServer(){
    if(!['http:','https:'].includes(location.protocol)){state.serverChecked=true;return}
    try{const r=await fetch('/api/status',{headers:{Accept:'application/json'},cache:'no-store'});const d=r.ok?await r.json():null;state.serverReady=Boolean(d?.ready)}catch(_){}state.serverChecked=true;
  }
  async function upload(){
    const msg=$('submissionStatus');if(!state.serverReady){msg.textContent='暫時無法線上提交，請下載 LPX 備份。';return}
    msg.textContent='正在傳送實驗紀錄…';
    try{const blob=await window.LPXCodec.encode(payload());if(blob.size>512000)throw Error('紀錄超過 512 KB 上傳限制');
      const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),15000);
      let r;try{r=await fetch('/api/submit',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-LPX-Name':encodeURIComponent(state.downloadName)},body:blob,signal:ac.signal})}finally{clearTimeout(timer)}
      const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(d.message||'伺服器未確認收件');
      state.uploadReceipt=String(d.receipt||'');log('submission_confirmed',{receipt:state.uploadReceipt});msg.textContent='提交成功！收件編號：'+state.uploadReceipt;
    }catch(e){log('submission_failed',{reason:String(e?.message||e)});msg.textContent='提交未成功，請下載 LPX 備份。';}
  }
  async function consent(agreed){if(state.shared!==null)return;state.shared=agreed;log('submission_choice',{agreed});
    document.querySelector('.consent-actions').hidden=true;$('downloadPanel').hidden=!agreed;$('noSharePanel').hidden=agreed;
    if(agreed)await upload();else $('submissionStatus').textContent='未傳送資料。';
  }
  function clock(){
    if(state.stage==='task'&&state.taskStarted!==null)$('timeReadout').textContent='正式操作 '+((since()-state.taskStarted)/1000).toFixed(1)+' 秒';
    if(state.stage==='practice'&&state.practiceStarted!==null)$('practiceTimer').textContent='已試用 '+Math.floor((since()-state.practiceStarted)/1000)+' 秒';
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
  window.LOCALPLAN_LAB_QA={getState:()=>clone({stage:state.stage,group:assignment?.group||null,ready:state.ready,taskOutcome:state.taskOutcome,taskTime:state.taskEnd===null?null:state.taskEnd-state.taskStarted,tutorialStep:state.tutorialStep,metrics:state.metrics,lastSnapshot:state.lastSnapshot,answers:state.answers}),payload,check:()=>taskChecks(state.lastSnapshot),susScore};
})();
