const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.LOCALPLAN_URL||'http://127.0.0.1:8765/index.html');
  const before=await page.evaluate(()=>JSON.stringify(s));
  await page.locator('#classicalToggle').click();await page.locator('#clRun').click();await page.waitForFunction(()=>document.querySelector('#clStatus').textContent.includes('已完成；'));
  assert.equal(await page.locator('.cl-card').count(),7);
  const dl=page.waitForEvent('download');await page.locator('#clExport').click();const r=JSON.parse(await fs.readFile(await (await dl).path(),'utf8'));
  assert.equal(r.results.length,7);assert.ok(r.results.every(x=>x.result.validation.ok));
  const csv=page.waitForEvent('download');await page.locator('#clCSV').click();assert.match(await fs.readFile(await (await csv).path(),'utf8'),/physical_adjacency/);
  await page.locator('#clUnequal').click();await page.locator('#clObjective').selectOption('flow');await page.locator('#clRun').click();await page.waitForFunction(()=>document.querySelector('#clStatus').textContent.includes('已完成；'));
  assert.equal(await page.locator('.cl-card').count(),6);assert.match(await page.locator('#clResults').textContent(),/限等面積部門/);
  await page.locator('#clEqual').click();await page.locator('#clW').fill('13');await page.locator('#clW').press('Tab');await page.locator('#clRun').click();assert.match(await page.locator('#clStatus').textContent(),/面積合計/);
  await page.locator('#closeDialog').click();assert.equal(await page.evaluate(()=>JSON.stringify(s)),before);
  await page.setViewportSize({width:390,height:844});await page.locator('#mobTools').click();await page.locator('[data-mobile-action="project"]').click();await page.getByRole('button',{name:'經典演算法實驗室'}).click();
  assert.equal(await page.locator('#clRun').isVisible(),true);
  assert.equal(await page.locator('#dialog').evaluate(e=>e.scrollWidth>e.clientWidth+2),false);
  assert.deepEqual(errors,[]);console.log('classical browser: seven methods, exports, unequal-area rejection, invalid data, scene isolation, mobile navigation passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
