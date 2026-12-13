const assert=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs'),zlib=require('node:zlib');
const base=process.env.BASE_URL||'http://127.0.0.1:8765',live=process.env.LIVE==='1';
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
function decode(b){assert.equal(b.toString('ascii',0,4),'LPX1');const raw=b[4]===1?zlib.gunzipSync(b.subarray(16)):Buffer.from(b.subarray(16).map(x=>x^165));assert.equal(raw.length,b.readUInt32LE(8));assert.equal(crc32(raw),b.readUInt32LE(12));return JSON.parse(raw)}
(async()=>{
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const cases=live?[['size',1440],['height',1440]]:[['size',1440],['height',1440],['size',390],['height',390],['size',768],['height',768],['height',1440,'abandon'],['size',1440,'offline'],['height',390,'decline']];
let failed=0;
for(const [group,w,mode='normal'] of cases){
 const mobile=w<1000,ctx=await b.newContext({viewport:{width:w,height:w===1440?900:w===768?1024:844},isMobile:mobile,hasTouch:mobile,acceptDownloads:true}),p=await ctx.newPage();
 p.setDefaultTimeout(6500);const f=p.frameLocator('#fullAppFrame'),errors=[],r={group,w,mode,steps:[]};let posts=0;
 p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(q.method()==='POST'&&q.url().endsWith('/api/submit'))posts++});
 const wait=(k,v)=>p.waitForFunction(([a,z])=>LOCALPLAN_LAB_QA.getState()[a]===z,[k,v],{timeout:7000});
 const pay=()=>p.evaluate(()=>LOCALPLAN_LAB_QA.payload());
 const snap=()=>f.locator('#scene').evaluate(()=>LPLabBridgeQA.snapshot());
 const state=()=>p.evaluate(()=>LOCALPLAN_LAB_QA.getState());
 const click=async l=>mobile?l.tap():l.click();
 const act=async(name,fn)=>{const now=Date.now();try{const v=await fn();r.steps.push({name,ms:Date.now()-now,ok:true});return v}catch(e){r.steps.push({name,ms:Date.now()-now,ok:false,error:e.message.split('\n')[0]});throw e}};
 const dragRoute=async()=>{
   await f.locator('[data-route-node="0"]').waitFor({state:'visible'});
   const a=await f.locator('[data-route-node="0"]').boundingBox(),z=await f.locator('#labRouteTarget').boundingBox();
   assert.ok(a&&z,'route node and marker exist');
   const x=a.x+a.width/2,y=a.y+a.height/2,X=z.x+z.width/2,Y=z.y+z.height/2;
   const hits=await f.locator('#scene').evaluate((scene,vals)=>{const [x,y,X,Y]=vals;let r=window.frameElement.getBoundingClientRect();const hit=(a,b)=>document.elementFromPoint(a-r.left,b-r.top)?.outerHTML?.slice(0,200);return [hit(x,y),hit(X,Y)]},[x,y,X,Y]);
   r.lastDrag={x,y,X,Y,hits};
   if(mobile){
     const cd=await ctx.newCDPSession(p);await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
     for(let i=1;i<=12;i++)await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(X-x)*i/12,y:y+(Y-y)*i/12,id:1}]});
     await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cd.detach();
   }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(X,Y,{steps:12});await p.mouse.up();}
   await p.waitForTimeout(400);
   r.lastDrag.after=(await snap()).state.links[0]?.via;
 };
 const edit=async(id,field,val)=>{
   await click(f.locator('#scene [data-unit="'+id+'"]').first());
   await p.waitForTimeout(150);
   if(mobile&&!(await f.locator('#'+field).isVisible()))await click(f.locator('#mobInspect'));
   await f.locator('#'+field).fill(String(val));await f.locator('#'+field).press('Tab');await p.waitForTimeout(200);
 };
 const setField=async(field,val)=>{await f.locator('#'+field).fill(String(val));await f.locator('#'+field).press('Tab');await p.waitForTimeout(180)};
 try{
   if(!live){await p.route('**/api/status',q=>q.fulfill({json:{ready:true,archive:'LPX1'}}));await p.route('**/api/submit',q=>mode==='offline'?q.abort('failed'):q.fulfill({json:{ok:true,receipt:'QA_MOCK_'+group}}));}
   await p.goto(base+'/experiment/index.html?group='+group+'&qa=v08',{waitUntil:'domcontentloaded'});await wait('ready',true);
   await p.locator('#nickname').fill('QA_V08_'+group+'_'+w+'_'+mode);
   await click(p.locator('#beginBtn'));await wait('stage','tutorial');await p.waitForTimeout(350);
   assert.equal((await state()).group,group);assert.equal(await f.locator('.lab-focus-screen').isVisible(),!mobile);
   if(mode==='abandon'||mode==='decline')await click(p.locator('#skipTutorialBtn'));
   else{
    if(group==='route'){
      assert.equal((await state()).lastSnapshot.routeValid,true);
      await act('guide open route',async()=>{await click(f.locator('#viaToggle'));await wait('tutorialStep',1)});
      await act('guide drag route',async()=>{await dragRoute();await wait('tutorialStep',2)});
    }else {
      await act('guide select',async()=>{await click(f.locator('#scene [data-unit="lab_train"]').first());await wait('tutorialStep',1)});
      if(mobile)await click(f.locator('#mobInspect'));
      await act('guide dimension',async()=>{await setField(group==='size'?'w':'h',group==='size'?2.4:2.2);await wait('tutorialStep',2)});
      if(group==='size')await act('guide width',async()=>{await setField('d',1.4);await wait('tutorialStep',3)});
    }
    await click(p.locator('#nextStageBtn'));
   }
   await wait('stage','practice');await p.waitForTimeout(200);assert.equal(await f.locator('.lab-focus-screen').isVisible(),false);
   await click(p.locator('#nextStageBtn'));await wait('stage','task');await p.waitForFunction(()=>LOCALPLAN_LAB_QA.payload().events.some(e=>e.kind==='task_start'));
   assert.equal(await f.locator('.lab-focus-screen').isVisible(),false);
   assert.equal((await pay()).task.outcome,null);
   if(mode==='abandon'||mode==='decline'){await click(p.locator('#hintTaskBtn'));await click(p.locator('#skipTaskBtn'));}
   else if(group==='route'){
     await act('task open route',()=>click(f.locator('#viaToggle')));
     await act('task drag route',()=>dragRoute());
   }else{
     await act('task dimension',async()=>edit('lab_target',group==='size'?'w':'h',group==='size'?2:1.8));
     if(group==='size'){assert.equal((await pay()).task.outcome,null,'width is required');await act('task width',()=>setField('d',1.2));}
   }
   await wait('stage','survey');assert.equal((await pay()).task.outcome,['abandon','decline'].includes(mode)?'abandoned':'success');
   const data0=await pay();assert.equal(data0.experiment.group,group);
   if(group==='route'&&data0.task.outcome==='success'){assert.ok(data0.task.criteria.every(c=>c.ok));assert.ok(data0.events.some(e=>e.phase==='task'&&e.edits?.some(x=>x.change==='route_updated')));}
   await click(p.locator('#susForm button[type=submit]'));assert.equal(await p.locator('#surveyError').isVisible(),true);
   for(let i=0;i<10;i++)await click(p.locator('input[name="q'+i+'"][value="3"]').locator('..'));
   await p.locator('#feedback').fill('QA synthetic test – not a human sample');
   await click(p.locator('#susForm button[type=submit]'));await wait('stage','finish');
   const data=await pay();assert.equal(data.questionnaire.score,50);assert.ok(data.questionnaire.duration_ms>=0);assert.equal(data.tutorial.mode,mobile?'text':'spotlight');assert.equal(data.experiment.assignment_method,'researcher_link');assert.equal(data.experiment.lab_version,'0.8-two-task');
   r.result={task:data.task.outcome,timeMs:data.task.duration_ms,surveyMs:data.questionnaire.duration_ms,steps:data.tutorial.steps_done,criteria:data.task.criteria,events:data.events.length,routeChanges:data.events.filter(e=>e.phase==='task'&&e.edits?.some(x=>x.change==='route_updated')).length};
   if(mode==='decline'){await click(p.locator('#shareNo'));assert.equal(posts,0);assert.equal(await p.locator('#downloadPanel').isVisible(),false);}
   else{
     await click(p.locator('#shareYes'));await p.waitForFunction(()=>/提交成功|提交未成功|暫時無法/.test(document.querySelector('#submissionStatus').textContent),{timeout:20000});
     r.status=await p.locator('#submissionStatus').innerText();assert.match(r.status,mode==='offline'?/提交未成功/:/提交成功/);
     const dl=p.waitForEvent('download');await click(p.locator('#downloadBtn'));const bytes=fs.readFileSync(await (await dl).path()),saved=decode(bytes);
     assert.deepEqual(saved.layout,data.layout);assert.deepEqual(saved.questionnaire.answers,data.questionnaire.answers);assert.equal(saved.experiment.group,group);assert.equal(posts,1);r.lpx={bytes:bytes.length,crc:true};
   }
   assert.deepEqual(errors,[]);r.ok=true;
 }catch(e){failed++;r.ok=false;r.error=e.message.split('\n')[0];r.errors=errors;try{r.state=await state();r.state={stage:r.state.stage,tutorialStep:r.state.tutorialStep,snapshot:r.state.lastSnapshot,taskOutcome:r.state.taskOutcome};r.frame=await f.locator('body').innerText({timeout:500}).then(x=>x.slice(0,700));}catch{}}
 console.log(JSON.stringify(r));await ctx.close();
}
if(!live){
 for(const entry of ['/experiment/index.html','/experiment/index.html?group=route']){
   const ctx=await b.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage();
   try{
     await p.goto(base+entry,{waitUntil:'domcontentloaded'});
     await p.waitForFunction(()=>window.LOCALPLAN_LAB_QA?.getState().ready);
     const sample=await p.evaluate(()=>{const count={size:0,height:0};const methods=new Set();for(let i=0;i<1000;i++){const a=LPLabTasks.assign();if(!(a.group in count))throw Error('Retired group assigned');count[a.group]++;methods.add(a.method)}return {count,methods:[...methods],eligible:Object.keys(LPLabTasks.groups)}});
     assert.deepEqual(sample.eligible,['size','height']);
     assert.ok(sample.count.size>350&&sample.count.size<650);
     assert.deepEqual(sample.methods,[entry.includes('group=route')?'retired_route_link_random':'random_equal_probability']);
     await p.locator('#beginBtn').click();
     await p.waitForFunction(()=>LOCALPLAN_LAB_QA.getState().stage==='tutorial');
     const d=await p.evaluate(()=>LOCALPLAN_LAB_QA.payload());
     assert.ok(['size','height'].includes(d.experiment.group));assert.equal(d.experiment.lab_version,'0.8-two-task');
     // Route editing is still part of the full editor.
     assert.equal(await p.frameLocator('#fullAppFrame').locator('#viaToggle').count(),1);
     console.log(JSON.stringify({entry,ok:true,randomAssignment:sample,actualGroup:d.experiment.group}));
   }catch(e){failed++;console.log(JSON.stringify({entry,ok:false,error:e.message}));}finally{await ctx.close();}
 }
}
await b.close();if(failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});

