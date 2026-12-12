/* LOCALPLAN Lab smoke test — run from repo root after npm i --no-save playwright. */
const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const base=process.env.BASE_URL||'http://127.0.0.1:8765';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-gpu']});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const check=(name,expr)=>{assert.ok(expr,name);console.log('PASS',name)};
 try{
 await page.goto(base+'/experiment/full-app.html');
 await page.waitForTimeout(350);
 const start=await page.evaluate(()=>({n:s.units.length,name:s.name}));
 check('blank canvas',start.n===0&&start.name==='空白草圖');
 check('top toolbar clean',!(await page.locator('#tools').innerText()).includes('校園情境'));
 await page.locator('#preset').click();await page.locator('#factorySample').click();
 check('factory example',await page.evaluate(()=>s.units.length>=8));
 await page.locator('#preset').click();await page.locator('#newSketch').click();
 check('reset to blank',await page.evaluate(()=>s.units.length===0));
 await page.goto(base+'/experiment/index.html');await page.waitForTimeout(350);
 await page.waitForFunction(()=>window.LOCALPLAN_LAB_QA?.getState().ready);
 await page.locator('#nickname').fill('QA_AUTOMATED');
 await page.locator('#beginBtn').click();
 const frame=page.frameLocator('#fullAppFrame');
 check('spotlight starts',await frame.locator('.lab-focus-screen').evaluate(e=>!e.hidden));
 await frame.locator('#library [data-model="cnc_small"]').first().click();
 await page.waitForFunction(()=>LOCALPLAN_LAB_QA.getState().tutorialStep===1);
 await frame.locator('#h').fill('2.4');await frame.locator('#h').press('Tab');
 await page.waitForFunction(()=>LOCALPLAN_LAB_QA.getState().tutorialStep===2);
 await frame.locator('#v-3d').click();await page.waitForFunction(()=>LOCALPLAN_LAB_QA.getState().tutorialStep===3);
 check('3 guided steps',true);
 await page.locator('#nextStageBtn').click();
 check('free exploration',await page.evaluate(()=>LOCALPLAN_LAB_QA.getState().stage==='practice'));
 await page.locator('#nextStageBtn').click();
 await frame.locator('[data-unit="cafe_pickup"]').first().click();
 await frame.locator('#h').fill('1.8');await frame.locator('#h').press('Tab');await frame.locator('#v-3d').click();
 await page.locator('#nextStageBtn').click();
 check('task passed',await page.evaluate(()=>LOCALPLAN_LAB_QA.getState().taskOutcome==='success'));
 for(let i=0;i<10;i++)await page.locator('.question').nth(i).locator('label.rating-option').nth(2).click();
 await page.locator('#susForm button[type="submit"]').click();
 check('SUS',await page.evaluate(()=>LOCALPLAN_LAB_QA.payload().questionnaire.score===50));
 await page.locator('#shareYes').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadBtn').click()]);
 await download.saveAs('/tmp/QA_LOCALPLAN.lpx');
 await page.goto(base+'/research/decoder.html');
 await page.locator('#files').setInputFiles('/tmp/QA_LOCALPLAN.lpx');
 check('QA excluded by default',(await page.locator('#n').textContent())==='0');
 await page.locator('#includeQA').check();
 check('QA decodes',(await page.locator('#n').textContent())==='1');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});