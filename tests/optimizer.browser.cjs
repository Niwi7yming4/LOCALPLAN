/* Run with a local HTTP server and Playwright Chromium:
 * python -m http.server 8765
 * node tests/optimizer.browser.cjs
 * optional CHROMIUM_PATH points to an installed browser executable.
 */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.LOCALPLAN_URL||'http://127.0.0.1:8765/index.html');
    const before=await page.evaluate(()=>JSON.stringify(s));
    await page.locator('#optimizerToggle').click();await page.locator('#optSource').selectOption('demo');
    await page.locator('#optRun').click();await page.locator('#optBefore').waitFor({state:'visible'});
    assert.match(await page.locator('.opt-result-heading').textContent(),/驗證通過/);
    assert.match(await page.locator('.opt-certificate').textContent(),/24 種/);
    assert.equal(await page.locator('#optApply').isDisabled(),true);
    await page.locator('#optCandidate').selectOption('4');assert.match(await page.locator('#optTraceInfo').textContent(),/位置全排列/);
    const dl=page.waitForEvent('download');await page.locator('#optExport').click();
    const file=await (await dl).path();const r=JSON.parse(await fs.readFile(file,'utf8'));assert.ok(r.verification.ok);assert.equal(r.evaluated,24);
    await page.locator('#closeDialog').click();assert.equal(await page.evaluate(()=>JSON.stringify(s)),before);
    await page.evaluate(()=>LOCALPLAN_SKETCH.load(LPOptimizer.demo(),true));
    const active=await page.evaluate(()=>JSON.stringify(s)),undoCount=await page.evaluate(()=>history.length);
    await page.locator('#optimizerToggle').click();await page.locator('#optMode').selectOption('swap');await page.locator('#optRun').click();
    await page.locator('#optApply').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('#optApply').disabled);
    assert.equal(await page.evaluate(()=>JSON.stringify(s)),active);
    await page.locator('#optApply').click();assert.equal(await page.evaluate(()=>JSON.stringify(baseline)),active);
    assert.equal(await page.evaluate(()=>s.id),'B');assert.equal(await page.evaluate(()=>history.length),undoCount+1);
    await page.locator('#undo').click();assert.equal(await page.evaluate(()=>JSON.stringify(s)),active);
    await page.setViewportSize({width:390,height:844});await page.locator('#mobTools').click();await page.locator('[data-mobile-action="project"]').click();
    await page.getByRole('button',{name:'配置最佳化與驗證'}).click();assert.equal(await page.locator('#optRun').isVisible(),true);
    const overflow=await page.locator('#dialog').evaluate(e=>e.scrollWidth>e.clientWidth+2);assert.equal(overflow,false);
    assert.deepEqual(errors,[]);console.log('optimizer browser: demo, trace, export, apply, undo, mobile navigation passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
