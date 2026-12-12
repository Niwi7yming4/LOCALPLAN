const {chromium}=require('playwright'),fs=require('fs');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-gpu']});
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 p.setDefaultTimeout(7000);
 const result={checks:[],errors:[]};const check=(name,condition,data)=>result.checks.push({name,pass:!!condition,data});
 p.on('pageerror',e=>result.errors.push(e.message));
 await p.goto('http://127.0.0.1:8765/index.html',{waitUntil:'load'});
 await p.waitForTimeout(250);
 let init=await p.evaluate(()=>({units:s.units.length,name:s.name,modelButtons:document.querySelectorAll('#library [data-model]').length}));
 check('blank-sketch-default',init.units===0&&init.modelButtons>0,init);
 await p.locator('#preset').click();
 let menu=await p.locator('.sketch-menu-grid button').allTextContents();
 check('scene-tools-moved',menu.length>=4&&await p.locator('#tools #cafeStoryToggle').isHidden(),{menu});
 await p.locator('#factorySample').click();
 await p.waitForTimeout(100);
 let fac=await p.evaluate(()=>({count:s.units.length,name:s.name}));
 check('factory-sample-load',fac.count===10,fac);
 await p.locator('#preset').click();await p.locator('#newSketch').click();await p.waitForTimeout(100);
 const blank=await p.evaluate(()=>({count:s.units.length,name:s.name}));
 check('blank-again',blank.count===0,blank);
 await p.locator('#library [data-model]').first().click();
 await p.waitForTimeout(60);
 const placed=await p.evaluate(()=>({unit:s.units[0],sceneUnits:s.units.length}));
 check('place-from-library',placed.sceneUnits===1,placed);
 // Isolate a precision test scene. Position is not aligned to a half-metre grid.
 await p.evaluate(()=>{const u=s.units[0];u.x=3.23;u.z=2.37;u.cadHome=undefined;selected=u.id;render()});
 const uId=await p.evaluate(()=>s.units[0].id);
 const bb=await p.locator('#scene [data-unit="'+uId+'"]').first().boundingBox();
 const x=bb.x+bb.width/2,y=bb.y+bb.height/2;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+45,y+42,{steps:10});await p.mouse.up();await p.waitForTimeout(90);
 const away=await p.evaluate(()=>({x:s.units[0].x,z:s.units[0].z,home:s.units[0].cadHome,undo:history.length}));
 check('home-location-preserved',away.home?.x===3.23&&away.home?.z===2.37,away);
 // Pure solver helps check magnetic origin and temporary Alt override.
 const math=await p.evaluate(()=>{
  const u=s.units[0];const h=u.cadHome;
  const q=LPCADSnap.solve(s,u,h.x+.10,h.z+.09,{snapEnabled:true,gridStep:.1,threshold:.25});
  const free=LPCADSnap.solve(s,u,h.x+.10,h.z+.09,{snapEnabled:true,altKey:true,threshold:.25});
  const shift=LPCADSnap.solve(s,u,u.x+.8,u.z+.15,{snapEnabled:true,shiftKey:true,threshold:.25});
  return {q,free,shift,u:{x:u.x,z:u.z},home:h};
 });
 check('home-magnet-exact',math.q.x===3.23&&math.q.z===2.37,math);
 check('alt-bypasses',Math.abs(math.free.x-3.33)<.001&&Math.abs(math.free.z-2.46)<.001,math.free);
 check('shift-axis-lock',Math.abs(math.shift.z-math.u.z)<.001,math.shift);
 // Draw overlay when user hovers near alignment.
 await p.evaluate(()=>{LPCADSnap.show([{axis:'x',value:3.23,label:'原始 X',kind:'home',anchor:'中心'}]);renderScene()});
 const guide=await p.locator('#cadSnapGuides').count();
 check('visual-guideline',guide===1,{guide});
 await p.evaluate(()=>{LPCADSnap.clear();renderScene()});
 check('visual-guideline-clears',await p.locator('#cadSnapGuides').count()===0,{});
 check('no-js-errors',result.errors.length===0,result.errors);
 console.log('CAD_QA',JSON.stringify(result));
 await browser.close();
})().catch(e=>{console.error('CAD_QA_FATAL',e.stack);process.exitCode=1});
