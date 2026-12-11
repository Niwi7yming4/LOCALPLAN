/* LOCALPLAN Lab v0.3 — standalone study flow, guided onboarding + exploration + one task.
 * Does not import, modify or store anything in the regular LOCALPLAN index.html.
 */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const round=(n,d=2)=>Number(n.toFixed(d));
  const clone=x=>JSON.parse(JSON.stringify(x));
  const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
  const fmt=n=>round(n,2).toFixed(2);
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
  const seeded=[
    {id:'counter',kind:'fixture',name:'固定吧台',x:2.5,y:1.35,w:4,h:1.0,angle:0,locked:true},
    {id:'pickup',kind:'fixture',name:'取餐架',x:7.3,y:1.4,w:1.8,h:0.8,angle:0,locked:true},
    {id:'old1',kind:'fixture',name:'原有桌 A',x:2.6,y:4.5,w:1.3,h:1.0,angle:0,locked:true},
    {id:'old2',kind:'fixture',name:'原有桌 B',x:5.0,y:4.5,w:1.3,h:1.0,angle:0,locked:true},
    {id:'old3',kind:'fixture',name:'原有桌 C',x:7.4,y:4.5,w:1.3,h:1.0,angle:0,locked:true}
  ];
  const allowedStages=['welcome','tutorial','practice','task','survey','finish'];
  const guideSteps=[
    {heading:'第 1 步｜載入範例',tip:'按上方「套用咖啡廳範例」，先看看場地裡有哪些物件。',event:'apply_preset',control:'presetBtn'},
    {heading:'第 2 步｜建立圖形',tip:'按「＋ 新增矩形」。教學使用矩形，正式任務才需要新增桌子。',event:'create_rectangle',control:'addRectBtn'},
    {heading:'第 3 步｜拖曳位置',tip:'用滑鼠拖動剛才新增的矩形，移到畫布內另一個位置。',event:'move_object',control:null},
    {heading:'第 4 步｜調整方向',tip:'選取剛才的矩形，再用右側「↻ 90°」旋轉一次。',event:'rotate_object',control:'turnBtn'}
  ];
  const state={stage:'welcome',startedAt:null,startedMs:0,tutorialStarted:null,tutorialStep:0,tutorialCompleted:false,tutorialSkipped:false,tutorialMetrics:null,practiceStarted:null,taskStarted:null,taskEnd:null,taskOutcome:null,participant:'',sessionId:'',items:[],selected:null,history:[],seq:0,flags:{preset:false},events:[],clicks:{tutorial:0,practice:0,task:0,survey:0,finish:0},metrics:{moves:0,rotations:0,dimensions:0,undos:0,hints:0,creates:0,duplicates:0},practiceMetrics:null,answers:Array(10).fill(null),feedback:'',shared:null,completedAt:null,downloadAt:null,downloadName:'',modalAction:null,serverAvailable:false,serverChecked:false,uploadReceipt:null,uploadError:null};
  let gesture=null,hasMove=false,undoSaved=false,raf=0;
  const inEditor=()=>state.stage==='tutorial'||state.stage==='task'||state.stage==='practice';
  const now=()=>performance.now();
  const elapsed=()=>Math.round(now()-state.startedMs);
  const id=()=>{
    const bytes=new Uint8Array(8);
    if(window.crypto?.getRandomValues)crypto.getRandomValues(bytes);else for(let i=0;i<8;i++)bytes[i]=Math.floor(Math.random()*256);
    return [...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  };
  const log=(kind,data={})=>{if(state.startedAt)state.events.push({ms:elapsed(),phase:state.stage,kind,...clone(data)});};
  const eventClick=(name)=>{
    if(state.clicks[state.stage]!==undefined)state.clicks[state.stage]++;
    log('ui_click',{control:name});
  };
  function toast(message){$('stageMessage').textContent=message;}
  function setStage(stage){
    if(!allowedStages.includes(stage))return;
    state.stage=stage;
    ['welcome','studio','survey','finish'].forEach(s=>$(s+'Page').hidden=(stage==='tutorial'||stage==='practice'||stage==='task')?s!=='studio':s!==stage);
    document.querySelectorAll('.progress [data-step]').forEach(node=>{
      node.classList.toggle('active',node.dataset.step===stage);
      node.classList.toggle('past',allowedStages.indexOf(node.dataset.step)<allowedStages.indexOf(stage));
    });
    window.scrollTo({top:0,behavior:'instant'});
    if(stage==='tutorial'||stage==='practice'||stage==='task')updateStudio();
  }
  function saveUndo(){
    state.history.push({items:clone(state.items),selected:state.selected,flags:clone(state.flags)});
    if(state.history.length>50)state.history.shift();
    $('undoBtn').disabled=false;
  }
  function restore(){
    if(!state.history.length)return;
    const a=state.history.pop();state.items=a.items;state.selected=a.selected;state.flags=a.flags;
    state.metrics.undos++;log('undo',{remaining:state.history.length});toast('已復原上一次操作');renderAll();
  }
  function selected(){return state.items.find(a=>a.id===state.selected)||null;}
  function normalized(deg){return ((round(deg,1)%360)+360)%360;}
  function clampItem(item){
    item.angle=normalized(item.angle);
    item.w=clamp(round(item.w),.2,5);item.h=clamp(round(item.h),.2,5);
    const a=item.angle*Math.PI/180,halfW=(Math.abs(Math.cos(a))*item.w+Math.abs(Math.sin(a))*item.h)/2,halfH=(Math.abs(Math.sin(a))*item.w+Math.abs(Math.cos(a))*item.h)/2;
    item.x=round(clamp(item.x,Math.min(halfW,6),12-Math.min(halfW,6)));
    item.y=round(clamp(item.y,Math.min(halfH,4),8-Math.min(halfH,4)));
  }
  function clearSelection(){state.selected=null;renderAll();}
  function applyPreset(){
    if(!inEditor())return;saveUndo();state.items=clone(seeded);state.selected=null;state.flags.preset=true;
    log('apply_preset',{preset_id:'cafe-12x8-v1',count:state.items.length});toast('已套用 12 × 8 m 咖啡廳範例');renderAll();advanceTutorial('apply_preset');
  }
  function create(kind){
    if(!inEditor())return;saveUndo();const newId='created-'+(++state.seq);const item={id:newId,kind,name:kind==='table'?'新桌子':'新矩形',x:5.75,y:3.1,w:1.0,h:1.0,angle:0,locked:false,createdIn:state.stage};
    state.items.push(item);state.selected=newId;state.metrics.creates++;log('create_object',{object:clone(item)});toast('已建立'+item.name+'，可直接拖曳');renderAll();if(kind==='rectangle')advanceTutorial('create_rectangle');
  }
  function duplicate(){const src=selected();if(!src||src.locked)return;saveUndo();const item=clone(src);item.id='created-'+(++state.seq);item.name=src.name+' 副本';item.createdIn=state.stage;item.x+=1;item.y+=1;clampItem(item);state.items.push(item);state.selected=item.id;state.metrics.duplicates++;log('duplicate_object',{source:src.id,object:clone(item)});renderAll();}
  function updateSelected(prop,value){
    const item=selected();if(!item||item.locked)return;
    const old=clone(item);let v=value;
    if(prop==='name'){v=String(value).trim().slice(0,36)||old.name;}
    else{v=Number(value);if(!Number.isFinite(v))return;}
    if(item[prop]===v)return;
    saveUndo();item[prop]=v;clampItem(item);
    if(prop==='w'||prop==='h')state.metrics.dimensions++;
    if(prop==='angle')state.metrics.rotations++;
    log('edit_property',{object_id:item.id,field:prop,before:old[prop],after:item[prop]});toast('已更新'+item.name);renderAll();if(prop==='angle'&&item.createdIn==='tutorial')advanceTutorial('rotate_object');
  }
  function deleteSelected(){const item=selected();if(!item||item.locked)return;saveUndo();state.items=state.items.filter(a=>a.id!==item.id);state.selected=null;log('delete_object',{object:clone(item)});toast('已刪除'+item.name);renderAll();}
  function drawShapes(){
    const layer=$('shapesLayer');layer.replaceChildren();
    for(const item of state.items){
      const p=document.createElement('div');p.className='piece'+(item.locked?' locked':'')+(item.id===state.selected?' selected':'');p.tabIndex=0;p.setAttribute('role','button');p.setAttribute('aria-label',item.name+'，'+fmt(item.w)+' 公尺 × '+fmt(item.h)+' 公尺，方向 '+item.angle+' 度');p.dataset.id=item.id;
      p.style.left=(item.x/12*100)+'%';p.style.top=(item.y/8*100)+'%';p.style.width=(item.w/12*100)+'%';p.style.height=(item.h/8*100)+'%';p.style.transform=`translate(-50%, -50%) rotate(${item.angle}deg)`;
      const txt=document.createElement('span');txt.className='piece-label';txt.textContent=item.name;txt.style.setProperty('--counter-angle',-item.angle+'deg');p.append(txt);
      if(item.id===state.selected&&!item.locked){
        const r=document.createElement('span');r.className='handle rotate-handle';r.dataset.handle='rotate';r.title='拖曳以旋轉';r.setAttribute('aria-label','拖曳以旋轉');p.append(r);
        const s=document.createElement('span');s.className='handle size-handle';s.dataset.handle='resize';s.title='拖曳以調整大小';s.setAttribute('aria-label','拖曳以調整大小');p.append(s);
      }
      p.addEventListener('pointerdown',e=>startGesture(e,item.id,e.target.dataset.handle||'move'));
      p.addEventListener('keydown',e=>{
        const changed={ArrowLeft:['x',-.1],ArrowRight:['x',.1],ArrowUp:['y',-.1],ArrowDown:['y',.1]};
        if(e.key==='Enter'||e.key===' '){e.preventDefault();state.selected=item.id;log('select_object',{object_id:item.id});renderAll();}
        else if(changed[e.key]&&!item.locked){e.preventDefault();state.selected=item.id;updateSelected(changed[e.key][0],round(item[changed[e.key][0]]+changed[e.key][1]));}
      });
      layer.append(p);
    }
  }
  function drawInspector(){
    const item=selected();$('inspectorEmpty').hidden=!!item;$('inspectorContent').hidden=!item;
    $('selectedName').textContent=item?.name||'未選取物件';
    $('deselectBtn').disabled=!item;
    if(!item)return;
    const map={itemName:'name',itemX:'x',itemY:'y',itemW:'w',itemH:'h',itemAngle:'angle'};
    for(const [el,prop] of Object.entries(map)){$(el).value=item[prop];$(el).disabled=item.locked;}
    $('turnBtn').disabled=item.locked;$('centerBtn').disabled=item.locked;$('deleteBtn').disabled=item.locked;
    $('propTip').textContent=item.locked?'這是範例中固定的設備，請新增一個圖形來編輯。':'也可以拖曳選取框的圓點旋轉、方點縮放。';
    $('duplicateBtn').disabled=item.locked;
  }
  function renderAll(){drawShapes();drawInspector();$('undoBtn').disabled=state.history.length===0;updateChecklist();}
  function floorPoint(e){const r=$('floor').getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width*12,0,12),y:clamp((e.clientY-r.top)/r.height*8,0,8)};}
  function startGesture(e,itemId,mode){
    if(!inEditor()||e.button!==0)return;
    const item=state.items.find(x=>x.id===itemId);if(!item)return;
    e.stopPropagation();e.preventDefault();const previous=state.selected;
    state.selected=item.id;
    if(previous!==item.id){log('select_object',{object_id:item.id});renderAll();}
    if(item.locked){toast('這是範例固定設備，請新增桌子或矩形來試操作');return;}
    gesture={id:itemId,mode,start:floorPoint(e),original:clone(item),clientX:e.clientX,clientY:e.clientY};hasMove=false;undoSaved=false;
  }
  function handlePointerMove(e){
    if(!gesture)return;
    if(!hasMove&&Math.hypot(e.clientX-gesture.clientX,e.clientY-gesture.clientY)<4)return;
    if(!undoSaved){saveUndo();undoSaved=true;}
    hasMove=true;
    const it=state.items.find(a=>a.id===gesture.id);if(!it)return;
    const point=floorPoint(e),o=gesture.original;
    if(gesture.mode==='move'){
      it.x=round(o.x+point.x-gesture.start.x);it.y=round(o.y+point.y-gesture.start.y);
    }else if(gesture.mode==='rotate'){
      const ang=Math.atan2((point.y-o.y)*8,(point.x-o.x)*12)*180/Math.PI+90;
      it.angle=round(ang/15,0)*15;
    }else if(gesture.mode==='resize'){
      const a=o.angle*Math.PI/180,dx=point.x-o.x,dy=point.y-o.y;
      it.w=Math.max(.2,Math.abs((dx*Math.cos(a)+dy*Math.sin(a))*2));
      it.h=Math.max(.2,Math.abs((-dx*Math.sin(a)+dy*Math.cos(a))*2));
    }
    clampItem(it);drawShapes();
    const v=gesture.mode==='move'?`位置 X ${fmt(it.x)} / Y ${fmt(it.y)}`:gesture.mode==='rotate'?`旋轉 ${it.angle}°`:`尺寸 ${fmt(it.w)} × ${fmt(it.h)} m`;
    toast(v);
  }
  function endGesture(){
    if(!gesture)return;
    const it=state.items.find(a=>a.id===gesture.id);
    if(hasMove&&it){
      const type=gesture.mode==='move'?'move_object':gesture.mode==='rotate'?'rotate_object':'resize_object';
      if(gesture.mode==='move')state.metrics.moves++;if(gesture.mode==='rotate')state.metrics.rotations++;if(gesture.mode==='resize')state.metrics.dimensions++;
      log(type,{object_id:gesture.id,before:gesture.original,after:clone(it)});if(it.createdIn==='tutorial')advanceTutorial(type);
    }
    gesture=null;hasMove=false;undoSaved=false;renderAll();
  }
  function isInTarget(item){return item&&item.x>=8.8&&item.x<=10.95&&item.y>=5.45&&item.y<=6.75;}
  function checklist(){
    const newTables=state.items.filter(a=>a.kind==='table'&&a.createdIn==='task');
    const adjusted=newTables.find(a=>isInTarget(a)&&Math.abs(normalized(a.angle)-90)<=6&&Math.abs(a.w-1.2)<.06&&Math.abs(a.h-.8)<.06);
    return [{label:'套用咖啡廳範例',ok:state.flags.preset},{label:'新增桌子並調整成 1.2 × 0.8 m',ok:newTables.some(a=>Math.abs(a.w-1.2)<.06&&Math.abs(a.h-.8)<.06)},{label:'將新桌子旋轉 90°',ok:newTables.some(a=>Math.abs(normalized(a.angle)-90)<=6&&Math.abs(a.w-1.2)<.06&&Math.abs(a.h-.8)<.06)},{label:'將新桌子移到右下虛線區域',ok:!!adjusted}];
  }
  function updateChecklist(){
    if(state.stage!=='task')return;
    const checks=checklist();if(checks.every(c=>c.ok))$('taskStatus').hidden=true;$('instructionList').replaceChildren();
    for(let i=0;i<checks.length;i++){const el=document.createElement('div');el.className='instruction'+(checks[i].ok?' complete':'');const num=document.createElement('span');num.className='number';num.textContent=checks[i].ok?'✓':String(i+1);const text=document.createElement('span');text.textContent=checks[i].label;el.append(num,text);$('instructionList').append(el);}
  }
  function advanceTutorial(event){
    if(state.stage!=='tutorial')return;
    const expected=guideSteps[state.tutorialStep];
    if(!expected||expected.event!==event)return;
    state.tutorialStep++;
    log('tutorial_step_done',{step:state.tutorialStep,action:event});
    updateStudio();
  }
  function updateTutorial(){
    const done=state.tutorialStep>=guideSteps.length;
    document.querySelectorAll('.tutorial-glow').forEach(el=>el.classList.remove('tutorial-glow'));
    $('learningBanner').hidden=false;
    if(done){
      $('learningHeadline').textContent='教學完成！';
      $('learningDescription').textContent='你已經試過載入、建立、拖曳與旋轉。接下來可以自由亂試，正式任務會重新整理場地。';
    }else{
      const step=guideSteps[state.tutorialStep];
      $('learningHeadline').textContent=step.heading;
      $('learningDescription').textContent=step.tip;
      if(step.control)$(step.control).classList.add('tutorial-glow');
    }
    $('instructionList').replaceChildren();
    guideSteps.forEach((step,i)=>{
      const d=document.createElement('div');d.className='instruction'+(i<state.tutorialStep?' complete':'');
      const badge=document.createElement('span');badge.className='number';badge.textContent=i<state.tutorialStep?'✓':String(i+1);
      const body=document.createElement('span');body.textContent=step.heading.replace(/^第 \d 步｜/,'');d.append(badge,body);$('instructionList').append(d);
    });
    $('nextStageBtn').disabled=!done;
  }
  function updateStudio(){
    const stage=state.stage,tutorial=stage==='tutorial',practice=stage==='practice';
    document.querySelectorAll('.tutorial-glow').forEach(el=>el.classList.remove('tutorial-glow'));
    $('learningBanner').hidden=!tutorial;
    $('practiceGuide').hidden=!practice;
    $('skipTutorialBtn').hidden=!tutorial;
    $('resetPracticeBtn').hidden=!practice;
    $('hintTaskBtn').hidden=stage!=='task';
    $('phaseTag').textContent=tutorial?'引導教學 · 約 1 分鐘':practice?'自由探索 · 時間不限':'正式任務 · 1 / 1';
    $('phaseTitle').textContent=tutorial?'跟著做四個動作':practice?'接下來，由你決定要試什麼':'幫小店再放一張桌子';
    $('phaseDesc').textContent=tutorial?'做完下面四個基本操作，就能自由練習。也可以選擇跳過教學。':practice?'這段沒有正確答案，也不用完成所有功能。可以隨意嘗試，準備好後再開始正式任務。':'請載入咖啡廳範例，新增一張桌子，把尺寸改成 1.2 × 0.8 m、旋轉 90°，並放進畫面右下方的指定區域。';
    $('targetArea').hidden=stage!=='task';
    $('nextStageBtn').textContent=tutorial?'進入自由探索 →':practice?'開始正式任務 →':'檢查成果 →';
    $('nextStageBtn').disabled=false;
    $('skipTaskBtn').hidden=stage!=='task';
    $('railHint').textContent=tutorial?'教學時間與點擊另存，不會計入正式任務成績。':practice?'自由探索不受步驟限制，操作次數與任務成績分開記錄。正式任務會重置畫布。':'若真的做不到，可以選「無法完成」，仍能回答問卷。';
    $('taskStatus').hidden=true;
    $('instructionList').replaceChildren();
    if(tutorial)updateTutorial();
    if(practice){
      ['想試什麼都可以，例如：新增矩形或桌子','試著拖曳、修改尺寸或旋轉','不小心做錯就復原、刪除或重新練習'].forEach((item,i)=>{
        const d=document.createElement('div');d.className='instruction';const n=document.createElement('span');n.className='number';n.textContent='•';const t=document.createElement('span');t.textContent=item;d.append(n,t);$('instructionList').append(d);
      });
    }
    renderAll();
  }
  function leaveTutorial(skipped=false){
    if(state.stage!=='tutorial')return;
    state.tutorialSkipped=skipped;state.tutorialCompleted=!skipped;
    log('tutorial_end',{skipped,completed_steps:state.tutorialStep,duration_ms:elapsed()-state.tutorialStarted});
    state.tutorialMetrics=clone(state.metrics);
    state.metrics={moves:0,rotations:0,dimensions:0,undos:0,hints:0,creates:0,duplicates:0};
    state.practiceStarted=elapsed();setStage('practice');toast('自由探索開始，這裡沒有必須完成的步驟');
  }
  function resetPractice(){
    if(state.stage!=='practice')return;
    log('practice_reset',{removed:state.items.length});state.items=[];state.selected=null;state.history=[];state.flags={preset:false};state.seq=0;
    renderAll();toast('已清空練習畫布，可以再試一次');
  }
  function giveTaskHint(){
    if(state.stage!=='task')return;
    state.metrics.hints++;const checks=checklist(),next=checks.find(c=>!c.ok);
    log('hint_requested',{next:next?.label||null});$('taskStatus').hidden=false;
    $('taskStatus').textContent=next?'可以先試：「'+next.label+'」。完成後再繼續調整。':'所有條件已符合，可以按「檢查成果」。';
  }
  function start(){
    state.startedAt=new Date().toISOString();state.startedMs=now();state.sessionId=id();state.participant=$('nickname').value.trim()||'匿名';state.tutorialStarted=elapsed();
    log('session_start',{version:'lab-0.3'});setStage('tutorial');toast('先跟著四個步驟操作，或選擇跳過教學。');
  }
  function startTask(){
    log('practice_end',{duration_ms:elapsed()-state.practiceStarted,reset_count:state.events.filter(e=>e.kind==='practice_reset').length});state.items=[];state.selected=null;state.history=[];state.flags={preset:false};state.seq=0;state.practiceMetrics=clone(state.metrics);state.metrics={moves:0,rotations:0,dimensions:0,undos:0,hints:0,creates:0,duplicates:0};state.taskStarted=elapsed();setStage('task');
    log('task_start',{task_id:'cafe-create-table-1',target:{x_range:[8.8,10.95],y_range:[5.45,6.75],width:1.2,height:.8,angle:90}});
    toast('請從「套用咖啡廳範例」開始');
  }
  function taskEnd(status){
    if(state.taskEnd!==null)return;state.taskEnd=elapsed();state.taskOutcome=status;
    log('task_end',{outcome:status,duration_ms:state.taskEnd-state.taskStarted,checks:checklist()});
    setStage('survey');buildSurvey();
  }
  function finishTask(){
    const check=checklist();if(check.every(x=>x.ok)){taskEnd('success');return;}
    state.metrics.hints++;log('task_check_failed',{missing:check.filter(x=>!x.ok).map(x=>x.label)});
    $('taskStatus').hidden=false;$('taskStatus').textContent='還差：'+check.filter(x=>!x.ok).map(x=>x.label).join('、')+'。你可以繼續修改，或選擇無法完成。';
    toast('任務尚未完成，左側會提示缺少的步驟');
  }
  function buildSurvey(){
    const root=$('susItems');root.replaceChildren();
    questions.forEach((q,i)=>{
      const block=document.createElement('div');block.className='question';
      const fieldset=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=(i+1)+'. '+q;fieldset.append(legend);
      const opts=document.createElement('div');opts.className='rating-grid';
      for(let value=1;value<=5;value++){
        const label=document.createElement('label');label.className='rating-option';const radio=document.createElement('input');radio.type='radio';radio.name='q'+i;radio.value=String(value);radio.required=true;
        radio.addEventListener('change',()=>{state.answers[i]=value;log('sus_answer',{item:i+1,value});$('surveyStatus').textContent='已回答 '+state.answers.filter(x=>x!==null).length+' / 10 題';$('surveyError').hidden=true;});
        const span=document.createElement('span');span.textContent=String(value);label.append(radio,span);opts.append(label);
      }
      fieldset.append(opts);const ends=document.createElement('div');ends.className='rating-endpoints';ends.innerHTML='<span>非常不同意</span><span>非常同意</span>';fieldset.append(ends);block.append(fieldset);root.append(block);
    });
  }
  function scoreSus(answers){return round(answers.reduce((sum,v,i)=>sum+(i%2===0?v-1:5-v),0)*2.5,1);}
  function completeSurvey(e){
    e.preventDefault();
    if(state.answers.some(v=>v===null)){
      $('surveyError').hidden=false;const index=state.answers.findIndex(x=>x===null);
      const missing=document.querySelector(`input[name="q${index}"]`);missing?.focus();return;
    }
    state.feedback=$('feedback').value.trim();state.completedAt=new Date();state.downloadName=window.LPXCodec.fileName(state.completedAt);
    log('survey_submitted',{questions:10});setStage('finish');$('fileName').textContent=state.downloadName;
    // No SUS score is shown here: scoring is intended for researcher analysis.
  }
  function payload(){
    return {schema:'LOCALPLAN-LPX/1',generator:'LOCALPLAN Lab v0.3',created_at:state.completedAt?.toISOString()||new Date().toISOString(),
      session:{id:state.sessionId,nickname:state.participant,started_at:state.startedAt,completed_at:state.completedAt?.toISOString()||null,sharing_consent:state.shared===true,server_receipt:state.uploadReceipt},
      experiment:{id:'cafe-create-table-1',title:'咖啡廳新增桌子',site:location.protocol.startsWith('http')?'web-or-local-server':'local-offline',scenario_id:'cafe-12x8-v1',tutorial_started_ms:state.tutorialStarted,practice_started_ms:state.practiceStarted,task_started_ms:state.taskStarted,task_finished_ms:state.taskEnd,
        flow:['tutorial','free_explore','task','sus','voluntary_submission'],task_criteria:{apply_preset:true,shape:'table',width_m:1.2,depth_m:.8,angle_deg:90,target_center_m:{x_min:8.8,x_max:10.95,y_min:5.45,y_max:6.75}}},
      task:{outcome:state.taskOutcome,duration_ms:state.taskEnd!==null?state.taskEnd-state.taskStarted:null,clicks:state.clicks.task,metrics:clone(state.metrics),criteria:checklist()},tutorial:{duration_ms:state.practiceStarted-state.tutorialStarted,steps_completed:state.tutorialStep,completed:state.tutorialCompleted,skipped:state.tutorialSkipped,clicks:state.clicks.tutorial,metrics:clone(state.tutorialMetrics)},practice:{duration_ms:state.taskStarted-state.practiceStarted,clicks:state.clicks.practice,metrics:clone(state.practiceMetrics)},
      questionnaire:{name:'System Usability Scale (SUS)',source:'Brooke (1996), research-team Chinese translation; not independently validated',items:clone(questions),answers:clone(state.answers),score:scoreSus(state.answers),scale:{min:1,max:5},optional_feedback:state.feedback},
      layout:{field:{width_m:12,height_m:8},task_initial:[],preset_template:clone(seeded),after:clone(state.items)},events:clone(state.events)};
  }
  async function download(){
    if(state.shared!==true||!state.completedAt)return;
    try{
      log('export_requested',{format:'lpx'});
      const blob=await window.LPXCodec.encode(payload());const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=state.downloadName;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),10000);state.downloadAt=new Date().toISOString();$('downloadMessage').textContent='已啟動下載。請回 Google 表單，上傳這個 .lpx 檔案並提交；單純下載不會把資料送給研究者。';
    }catch(e){$('downloadMessage').textContent='下載失敗：'+(e?.message||String(e));}
  }
  async function checkServerStatus(){
    const runningWeb=location.protocol==='http:'||location.protocol==='https:';
    if(!runningWeb){state.serverChecked=true;state.serverAvailable=false;return;}
    try{
      const url='/api/status';
      const r=await fetch(url,{method:'GET',cache:'no-store',headers:{Accept:'application/json'}});
      const data=r.ok?await r.json():null;
      state.serverAvailable=Boolean(data?.ready);
    }catch(_){state.serverAvailable=false;}
    state.serverChecked=true;
  }
  async function uploadResult(){
    const status=$('submissionStatus');
    if(!state.serverAvailable){
      status.textContent='目前尚未啟用雲端收件，請下載 LPX 檔作為備援，再交給研究人員。';
      $('downloadMessage').textContent='目前無法直接傳送；請下載 LPX，交給研究人員。';
      return;
    }
    status.textContent='正在安全傳送實驗紀錄…';
    try{
      const blob=await window.LPXCodec.encode(payload());
      if(blob.size>512000)throw Error('實驗紀錄超過上傳大小限制');
      const controller=new AbortController(),t=setTimeout(()=>controller.abort(),15000);
      let response;
      try{
        response=await fetch(String(window.LOCALPLAN_LAB_SUBMIT_PATH||'/api/submit'),{method:'POST',headers:{'Content-Type':'application/octet-stream','X-LPX-Name':encodeURIComponent(state.downloadName)},body:blob,signal:controller.signal});
      }finally{clearTimeout(t);}
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.ok!==true)throw Error(data.message||'伺服器未確認收件');
      state.uploadReceipt=String(data.receipt||'').slice(0,100);state.uploadError=null;
      log('submission_confirmed',{receipt:state.uploadReceipt});
      status.textContent='已成功繳交！收件編號：'+state.uploadReceipt+'。你也可以自行下載 LPX 留作備份。';
      $('downloadMessage').textContent='線上繳交已完成，下載僅作為個人備份，不必再額外上傳。';
    }catch(e){
      state.uploadError=e?.message||'連線失敗';
      log('submission_failed',{reason:state.uploadError});
      status.textContent='尚未成功繳交：'+state.uploadError+'。請下載 LPX 備援，或聯絡研究人員。';
      $('downloadMessage').textContent='雲端傳送未完成，請下載 LPX 並交給研究人員，避免紀錄遺失。';
    }
  }
  async function consent(decision){
    if(state.shared!==null)return;
    state.shared=decision;
    $('downloadPanel').hidden=!decision;
    $('noSharePanel').hidden=decision;
    document.querySelector('.consent-actions').hidden=true;
    log('submission_choice',{willing:decision});
    if(decision)await uploadResult();
    else $('submissionStatus').textContent='已選擇不提供；沒有上傳任何資料。';
  }
  function setup(){
    $('beginBtn').addEventListener('click',start);
    $('presetBtn').addEventListener('click',applyPreset);$('addTableBtn').addEventListener('click',()=>create('table'));$('addRectBtn').addEventListener('click',()=>create('rectangle'));
    $('duplicateBtn').addEventListener('click',duplicate);$('undoBtn').addEventListener('click',restore);
    $('nextStageBtn').addEventListener('click',()=>state.stage==='tutorial'?leaveTutorial():state.stage==='practice'?startTask():finishTask());
    $('skipTutorialBtn').addEventListener('click',()=>leaveTutorial(true));
    $('resetPracticeBtn').addEventListener('click',resetPractice);
    $('hintTaskBtn').addEventListener('click',giveTaskHint);
    $('skipTaskBtn').addEventListener('click',()=>{log('task_abandoned',{reason:'participant_selected'});taskEnd('abandoned');});
    $('deselectBtn').addEventListener('click',clearSelection);$('turnBtn').addEventListener('click',()=>{const item=selected();if(item)updateSelected('angle',item.angle+90);});
    $('centerBtn').addEventListener('click',()=>{const item=selected();if(!item)return;saveUndo();const before=clone(item);item.x=6;item.y=4;clampItem(item);log('center_object',{object_id:item.id,before,after:clone(item)});renderAll();});
    $('deleteBtn').addEventListener('click',deleteSelected);
    const fields={itemName:'name',itemX:'x',itemY:'y',itemW:'w',itemH:'h',itemAngle:'angle'};
    Object.entries(fields).forEach(([control,prop])=>$(control).addEventListener('change',e=>updateSelected(prop,e.target.value)));
    $('floor').addEventListener('pointerdown',e=>{if(e.target===$('floor')||e.target.classList.contains('floor-grid'))clearSelection();});
    window.addEventListener('pointermove',handlePointerMove);window.addEventListener('pointerup',endGesture);window.addEventListener('pointercancel',endGesture);
    $('susForm').addEventListener('submit',completeSurvey);
    $('shareYes').addEventListener('click',()=>consent(true));$('shareNo').addEventListener('click',()=>consent(false));$('downloadBtn').addEventListener('click',download);
    $('modalClose').addEventListener('click',()=>{$('modalBackdrop').hidden=true;});$('dialogOkay').addEventListener('click',()=>{$('modalBackdrop').hidden=true;});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('modalBackdrop').hidden=true;if(inEditor())clearSelection();}});
    document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&state.startedAt)eventClick(b.dataset.track||b.id||b.textContent.trim().slice(0,50));},true);
    function tick(){if(state.stage==='task'&&state.taskStarted!==null)$('timeReadout').textContent='任務計時 '+((elapsed()-state.taskStarted)/1000).toFixed(1)+' s';if(state.stage==='practice'&&state.practiceStarted!==null)$('practiceTimer').textContent='目前探索 '+Math.floor((elapsed()-state.practiceStarted)/1000)+' 秒（不限時間）';raf=requestAnimationFrame(tick);}raf=requestAnimationFrame(tick);
  }
  setup();
  checkServerStatus();
  // For console-based local QA only. No network action or persistent storage.
  window.LOCALPLAN_LAB_QA={getState:()=>clone({stage:state.stage,tutorialStep:state.tutorialStep,practiceStarted:state.practiceStarted,items:state.items,metrics:state.metrics,flags:state.flags,taskOutcome:state.taskOutcome,answers:state.answers,uploadReceipt:state.uploadReceipt,serverAvailable:state.serverAvailable}),validate:()=>checklist(),scoreSus,payload};
})();
