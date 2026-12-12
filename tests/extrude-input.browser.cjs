const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,args:['--no-sandbox']});const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(6000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:8765/index.html');await p.locator('#library [data-model]').first().click();
const original=await p.evaluate(()=>({h:s.units[0].h,baseY:s.units[0].baseY||0}));
const btn=await p.locator('#extrudeExact').count();await p.locator('#extrudeExact').click();const label=await p.locator('#dialog h2').textContent();
await p.locator('#extrudeValue').fill('2.73');await p.locator('#extrudeApply').click();const after=await p.evaluate(()=>({h:s.units[0].h,baseY:s.units[0].baseY||0,undo:history.length}));
await p.locator('#undo').click();const undone=await p.evaluate(()=>({h:s.units[0].h,baseY:s.units[0].baseY||0}));
console.log('EXTRUDE_QA',JSON.stringify({original,btn,label,after,undone,errors}));await b.close()})().catch(e=>{console.log('EXTRUDE_QA_FAILED',e.stack);process.exitCode=1})
