/* LOCALPLAN blank sketch & menu browser QA.
   npm i --no-save playwright ; python3 -m http.server 8765 ; node tests/qa-home.cjs */
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1400,height:850}});
 await page.goto((process.env.BASE_URL||'http://127.0.0.1:8765')+'/index.html');
 await page.waitForTimeout(200);
 const init=await page.evaluate(()=>({units:s.units.length,name:s.name,toolbar:document.querySelector('#tools').innerText}));
 assert.equal(init.units,0);assert.equal(init.name,'空白草圖');
 assert.ok(!init.toolbar.includes('校園情境'));
 console.log('PASS blank workspace and compact toolbar');
 await page.locator('#preset').click();await page.locator('#cafeCaseMenu').click();
 assert.equal(await page.locator('#cafeStoryOriginal').count(),1);
 await page.locator('#cafeStoryOriginal').click();
 assert.ok(await page.evaluate(()=>s.units.length>20));
 console.log('PASS cafe case loader');
 await page.locator('#preset').click();await page.locator('#newSketch').click();
 assert.equal(await page.evaluate(()=>s.units.length),0);
 await page.locator('#library [data-model="cnc_small"]').click();
 assert.equal(await page.evaluate(()=>s.units.length),1);
 console.log('PASS blank reset and first model');
 await page.locator('#project').click();assert.equal(await page.locator('#projectPlanning').count(),1);
 console.log('PASS planning in project menu');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});