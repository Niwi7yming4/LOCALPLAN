/* Run node tests/campus-story.test.cjs [--generate]. Actual geometry and routes execute. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function engine() {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {id,style:{},hidden:false,value:'',children:[],open:false,
      classList:{contains:()=>false,add(){},remove(){},toggle(){}},addEventListener(){},setAttribute(){},
      append(){},before(){},after(){},insertAdjacentHTML(){},setPointerCapture(){},releasePointerCapture(){},
      querySelector:()=>null,querySelectorAll:()=>[],getBoundingClientRect:()=>({width:1200,height:760}),
      close(){this.open=false},showModal(){this.open=true},focus(){}});
    return elements.get(id);
  }
  const context = vm.createContext({console,Math,JSON,Map,Set,Int32Array,Uint8Array,Float32Array,
    performance:{now:()=>0},setTimeout:()=>0,clearTimeout(){},requestAnimationFrame(){},confirm:()=>true,
    localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{getElementById:element,addEventListener(){},createElement:()=>element('dummy'),
      body:{classList:{contains:()=>false,add(){},remove(){}}},head:{append(){}}}});
  const files = ['assets/models/gray.js','assets/models/specs.js','js/constraint-engine.js','js/core.js',
    'js/simulation.js','js/routes.js','js/architecture.js','js/project-io.js','js/constraints.js','js/planning.js','js/cafe-story.js','js/campus-story.js'];
  for (const filename of files) vm.runInContext(fs.readFileSync(path.join(root,filename),'utf8'),context,{filename});
  return {context,files,run:source=>vm.runInContext(source,context)};
}

const app=engine();
const initial=JSON.parse(app.run('JSON.stringify({s,baseline})'));
const result=JSON.parse(app.run(`JSON.stringify((()=>{
  const scene=LPCampusStory.build(models);validateScene(scene,models);
  const a=analyze(scene);return {scene,models,bad:[...a.bad],reasons:a.reasons,missing:a.missing,routes:a.routes.map(r=>({a:r.a,b:r.b,length:r.route?.length,path:r.route?.path}))};
})())`));
assert.equal(result.scene.W,20);assert.equal(result.scene.D,7.4);
assert.equal(result.scene.units.filter(u=>u.campusRole==='customer').length,6);
assert.equal(result.scene.units.filter(u=>u.campusRole==='staff').length,3);
assert.equal(result.scene.links.length,7);
assert.ok(result.scene.links.every(l=>l.frequencyStatus==='unknown'&&l.f===0));
assert.equal(result.bad.length,0,JSON.stringify(result.reasons));
assert.equal(result.missing,0);
assert.ok(result.routes.every(r=>r.length>0&&r.path.length>1));
assert.equal(result.scene.units.filter(u=>u.model==='door').length,2);
assert.ok(result.scene.units.filter(u=>u.structure||u.model==='door').every(u=>u.locked));
app.run('render=()=>{};renderScene=()=>{};cadFit=()=>{};LPCampusStory.load()');
assert.equal(app.run('history.length'),1);
assert.equal(app.run('s.meta.campusStory'),true);
app.run('undo()');
assert.deepEqual(JSON.parse(app.run('JSON.stringify({s,baseline})')),initial);
if(process.argv.includes('--generate')){
 const payload={version:2,s:result.scene,baseline:null,models:result.models,view:'plan',source:'本研究參考原稿文獻[4]公開照片及原情境圖，以LOCALPLAN建立假設尺度與活動位置。非實測；活動頻率未知。'};
 fs.writeFileSync(path.join(root,'examples/campus-cafe-situation.json'),JSON.stringify(payload,null,2)+'\n');
}
console.log(JSON.stringify({verified:true,units:result.scene.units.length,customerSymbols:6,staffSymbols:3,unknownFrequencyLinks:7,issues:result.bad.length,unreachable:result.missing},null,2));
console.log('ok: valid import, fixed shell, hypothetical people, unknown frequencies, all seven routes reachable, one-step load/undo');
