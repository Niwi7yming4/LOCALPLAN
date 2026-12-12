/* Lab v0.6 — real-browser regression. Run with BASE_URL and Playwright installed. */
const assert=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs'),zlib=require('node:zlib');
const base=process.env.BASE_URL||'http://127.0.0.1:8765';
const live=process.env.LIVE==='1';
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
function decode(b){assert.equal(b.toString('ascii',0,4),'LPX1');const raw=b[4]===1?zlib.gunzipSync(b.subarray(16)):Buffer.from(b.subarray(16).map(x=>x^165));assert.equal(raw.length,b.readUInt32LE(8));assert.equal(crc32(raw),b.readUInt32LE(12));return JSON.parse(raw)}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const modes=live?['desktop']:['desktop','mobile','tablet','abandon','offline','decline'];
 for(const mode of modes){
 const mobile=mode==='mobile'||mode==='tablet',w=mode==='tablet'?768:mobile?390:1440,h=mobile?844:900;
 const context=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
 const p=await context.newPage();p.setDefaultTimeout(6500);
 const f=p.frameLocator('#fullAppFrame'),errors=[];p.on('pageerror',e=>errors.push(e.message));
 let posts=0;p.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/submit'))posts++});
 const waitState=(key,value)=>p.waitForFunction(([k,v])=>LOCALPLAN_LAB_QA.getState()[k]===v,[key,value],{timeout:8000});
 const payload=()=>p.evaluate(()=>LOCALPLAN_LAB_QA.payload());
 const snap=()=>f.locator('#scene').evaluate(()=>LPLabBridgeQA.snapshot());
 const click=async l=>{if(mobile)await l.tap();else await l.click()};
 const add=async model=>{let l=f.locator('#library [data-model="'+model+'"]').first();if(!(await l.isVisible())&&await f.locator('#mobLibrary').isVisible())await click(f.locator('#mobLibrary'));await click(l);};
 try{
 if(!live){await p.route('**/api/status',r=>r.fulfill({json:{ready:true,archive:'LPX1'}}));await p.route('**/api/submit',r=>mode==='offline'?r.abort('failed'):r.fulfill({json:{ok:true,receipt:'QA_MOCK_'+mode}}));}
 await p.goto(base+'/experiment/index.html?qa=v06-'+mode,{waitUntil:'domcontentloaded'});await waitState('ready',true);
 assert.match(await p.locator('#welcomePage').innerText(),/3～5 分鐘/);
 await p.locator('#nickname').fill('QA_V06_'+mode);
 await click(p.locator('#beginBtn'));await waitState('stage','tutorial');await p.waitForTimeout(350);
 assert.equal((await snap()).state.units.length,0);
 const spotlight=f.locator('.lab-focus-screen');
 if(mobile)assert.equal(await spotlight.isVisible(),false,'mobile must not be masked');
 else assert.equal(await spotlight.isVisible(),true,'desktop tutorial spotlight');
 if(mode==='abandon'||mode==='decline')await click(p.locator('#skipTutorialBtn'));
 else {await add('cnc_small');await waitState('tutorialStep',1);await p.waitForTimeout(150);assert.equal(await spotlight.isVisible(),false);await click(p.locator('#nextStageBtn'));}
 await waitState('stage','practice');await p.waitForTimeout(220);
 assert.equal(await spotlight.isVisible(),false);
 if(mode==='desktop'&&!live){
   const before=(await snap()).state.units[0];const unit=f.locator('#scene [data-unit="'+before.id+'"]').first();
   const box=await unit.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+55,box.y+box.height/2+25,{steps:10});await p.mouse.up();await p.waitForTimeout(400);
   const after=(await snap()).state.units[0];assert.notEqual(after.x,before.x);
   assert.ok((await payload()).events.some(e=>e.phase==='practice'&&e.edits?.some(d=>d.id===before.id&&d.delta?.x)),'drag delta recorded');
 }
 await click(p.locator('#nextStageBtn'));await waitState('stage','task');await p.waitForFunction(()=>LOCALPLAN_LAB_QA.payload().events.some(e=>e.kind==='task_start'));assert.equal((await snap()).state.units.length,0);
 if(mode==='abandon'||mode==='decline'){await click(p.locator('#hintTaskBtn'));await click(p.locator('#skipTaskBtn'));}
 else{
   if(mode==='desktop'&&!live){await add('cnc_small');await p.waitForTimeout(220);assert.equal((await payload()).task.outcome,null,'wrong model must not pass');await click(p.locator('#nextStageBtn'));await p.locator('#taskStatus').waitFor({state:'visible'});assert.match(await p.locator('#taskStatus').innerText(),/尚未放入/);}
   await add('pallet_rack_small');
 }
 await waitState('stage','survey');await p.locator('#surveyPage').waitFor({state:'visible'});
 assert.equal((await payload()).task.outcome,['abandon','decline'].includes(mode)?'abandoned':'success');
 await click(p.locator('#susForm button[type=submit]'));assert.equal(await p.locator('#surveyError').isVisible(),true);
 for(let i=0;i<10;i++)await click(p.locator('input[name="q'+i+'"][value="3"]').locator('..'));
 await p.locator('#feedback').fill('QA synthetic regression – exclude from human study');
 await click(p.locator('#susForm button[type=submit]'));await waitState('stage','finish');
 const data=await payload();assert.equal(data.experiment.id,'sketch-place-pallet-rack-v1');assert.equal(data.tutorial.mode,mobile?'text':'spotlight');assert.equal(data.tutorial.total_steps,1);assert.ok(data.questionnaire.duration_ms>=0);assert.equal(data.questionnaire.score,50);assert.equal(data.layout.task_initial.state.units.length,0);
 if(data.task.outcome==='success'){assert.ok(data.task.criteria[0].ok);assert.ok(data.layout.after.state.units.some(u=>u.model==='pallet_rack_small'&&data.task.placed_unit_ids.includes(u.id)));}
 if(mode==='decline'){await click(p.locator('#shareNo'));await p.waitForTimeout(100);assert.equal(posts,0);assert.equal(await p.locator('#downloadPanel').isVisible(),false);}
 else{
   await click(p.locator('#shareYes'));await p.waitForFunction(()=>/提交成功|提交未成功|暫時無法/.test(document.querySelector('#submissionStatus').textContent),{timeout:20000});
   const status=await p.locator('#submissionStatus').innerText();assert.match(status,mode==='offline'?/提交未成功/:/提交成功/);
   const dlPromise=p.waitForEvent('download');await click(p.locator('#downloadBtn'));const dl=await dlPromise;const b=fs.readFileSync(await dl.path());const saved=decode(b);
   assert.equal(saved.session.id,data.session.id);assert.equal(saved.session.sharing_consent,true);assert.deepEqual(saved.questionnaire.answers,data.questionnaire.answers);assert.deepEqual(saved.layout,data.layout);assert.equal(posts,1);
   console.log(JSON.stringify({mode,viewport:w,ok:true,tutorialMode:data.tutorial.mode,steps:data.tutorial.steps_done,task:data.task.outcome,taskMs:data.task.duration_ms,surveyMs:data.questionnaire.duration_ms,events:saved.events.length,bytes:b.length,crc:true,submit:status}));
 }
 assert.deepEqual(errors,[]);
 if(mode==='decline')console.log(JSON.stringify({mode,ok:true,posts,task:data.task.outcome}));
 }finally{await context.close();}
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
