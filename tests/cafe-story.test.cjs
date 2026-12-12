/* Run: node tests/cafe-story.test.cjs [--generate]
 * Uses the application source, including analyze and the project-io fine-navigation wrapper.
 * DOM stubs only replace rendering/event surfaces; no geometry or routing implementation is copied.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const story = require('../js/cafe-story.js');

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
    'js/simulation.js','js/routes.js','js/architecture.js','js/project-io.js','js/constraints.js','js/planning.js','js/cafe-story.js'];
  for (const filename of files) vm.runInContext(fs.readFileSync(path.join(root,filename),'utf8'),context,{filename});
  return {context,files,run:source=>vm.runInContext(source,context)};
}

const app = engine();
const catalog = JSON.parse(app.run('JSON.stringify(models)'));
const cases = story.build(catalog);
const same = (a,b) => assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
assert.equal(cases.original.W,12); assert.equal(cases.original.D,8);
assert.equal(cases.original.units.filter(u=>u.model==='cafe_chair').length,8);
assert.equal(cases.original.units.filter(u=>u.model==='cafe_table').length,4);
assert.equal(cases.original.units.filter(u=>u.model==='cafe_table').reduce((sum,u)=>sum+u.seats,0),8);
same(cases.original.links,cases.adjusted.links);
same(cases.original.planning,cases.adjusted.planning);
assert.ok(cases.original.links.every(l=>l.frequencyStatus==='assumed'&&l.frequencyUnit==='次/h'&&l.frequencyNote.includes('非實測')));
assert.ok(cases.original.meta.fineNavigation&&cases.adjusted.meta.fineNavigation);
for (const original of cases.original.units) {
  const adjusted=cases.adjusted.units.find(u=>u.id===original.id);
  assert.ok(adjusted);
  for (const field of ['model','w','d','h','clear','side','work','rot']) assert.equal(adjusted[field],original[field]);
  same(adjusted.dimensionLocks,original.dimensionLocks);
  if (original.locked) same(adjusted,original);
}
app.context.casesForTest=cases;
app.run('validateScene(casesForTest.original,models);validateScene(casesForTest.adjusted,models)');

const raw = JSON.parse(app.run(`JSON.stringify(Object.fromEntries(['original','adjusted'].map(key=>{
  const scene=casesForTest[key],a=analyze(scene),name=id=>scene.units.find(u=>u.id===id)?.name;
  return [key,{bad:[...a.bad],reasons:a.reasons,dist:a.dist,lift:a.lift,missing:a.missing,
    corridorOccupants:LPCafeStory.corridorOccupants(scene,LPGeometry),
    routes:a.routes.map(r=>({...r,from:name(r.a),to:name(r.b)}))}];
})))`));
assert.equal(raw.original.missing,0); assert.equal(raw.adjusted.missing,0);
assert.ok(raw.adjusted.dist<raw.original.dist);
assert.ok(raw.adjusted.bad.length<raw.original.bad.length);
assert.equal(raw.adjusted.bad.length,0);
assert.equal(raw.original.corridorOccupants.length,3);
assert.equal(raw.adjusted.corridorOccupants.length,0);
for (const r of Object.values(raw)) {
  assert.equal(r.routes.length,cases.original.links.length);
  assert.ok(r.routes.every(q=>q.route&&q.route.length>0&&q.route.path.length>1));
  // Independent arithmetic only checks the application output; application analyze remains the source.
  assert.ok(Math.abs(r.dist-r.routes.reduce((sum,q)=>sum+q.f*q.route.length,0))<1e-8);
}

// The preset UI must retain both current and baseline state as one undo entry.
const before=JSON.parse(app.run('JSON.stringify({s,baseline})'));
app.run('render=()=>{};renderScene=()=>{};cadFit=()=>{};LPCafeStory.load("adjusted")');
assert.equal(app.run('history.length'),1);
same(JSON.parse(app.run('JSON.stringify(s)')),cases.adjusted);
same(JSON.parse(app.run('JSON.stringify(baseline)')),cases.original);
app.run('undo()');
same(JSON.parse(app.run('JSON.stringify({s,baseline})')),before);

const round=value=>Number(value.toFixed(2));
const pct=(raw.original.dist-raw.adjusted.dist)/raw.original.dist*100;
const rows=[
  ['場地面積（m²）',96,96],['座位（席）',8,8],['有向活動連線（條）',9,9],
  ['空間問題設備（個）',raw.original.bad.length,raw.adjusted.bad.length],
  ['占用入口假設保留區的設備（個）',raw.original.corridorOccupants.length,raw.adjusted.corridorOccupants.length],
  ['不可達活動連線（條）',raw.original.missing,raw.adjusted.missing],
  ['加權路程（m/h）',round(raw.original.dist),round(raw.adjusted.dist)]
];
const evidence={
  verified:true,title:cases.title,heading:'在相同八席需求下檢查局部調整的效果',headers:['指標','原案 A','調整案 B'],rows,
  source:'資料來源：LOCALPLAN 實際 analyze() 與 project-io.js 細格網 route wrapper，0.25 m 格網；以 tests/cafe-story.test.cjs --generate 重算。家具及活動需求均為虛構案例假設。',
  analysis:`兩案保留相同場地、設備與家具尺寸、八席及九條活動連線的假設頻率。原案第 3 組南側座椅的後方淨空超出場地並碰到入口左側牆；中央第 2 組桌椅另占用入口假設保留區。調整案移動第 2 組桌椅至右側、第 3 組桌椅向內 0.35 m，並將取餐架移近吧台。實際引擎空間問題設備由 ${raw.original.bad.length} 個降為 ${raw.adjusted.bad.length} 個，兩案不可達連線均為 0；加權路程由 ${round(raw.original.dist)} 降為 ${round(raw.adjusted.dist)} m/h，減少 ${round(pct)}%。入口占用從 3 個降為 0 個，是另外以家具投影與案例保留區相交所做的檢查，不混入原有空間問題設備計數。這些結果限於所列假設、操作側與格網；不代表實測營運改善、全域最優、等待時間或法規驗證。各連線有增有減，見逐路線資料。`,
  assumptions:cases.assumptions,
  movements:[['雙人桌 2 與座椅 2A、2B','x: 6 → 9.3 m；其他不變'],['雙人桌 3 與座椅 3A、3B','y: 各向內 0.35 m'],['取餐架','中心 (10.8,6.4) → (8.1,1.4) m；尺寸不變']],
  routeHeaders:['活動路段','假設次/h','原案路程 m','調整案路程 m','原案加權 m/h','調整案加權 m/h'],
  routeRows:raw.original.routes.map((a,i)=>{const b=raw.adjusted.routes[i];return [a.from+' → '+a.to,a.f,round(a.route.length),round(b.route.length),round(a.route.length*a.f),round(b.route.length*b.f)]}),
  raw, improvementPercent:pct,
  reproducibility:{command:'node tests/cafe-story.test.cjs --generate',node:process.version,sourceFiles:app.files.map(filename=>({filename,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,filename))).digest('hex')})),method:'Full application source executed in Node VM. Only DOM, timers and rendering endpoints are stubbed; actual geometry, analysis and routes execute unchanged.'}
};
if (process.argv.includes('--generate')) {
  fs.mkdirSync(path.join(root,'examples'),{recursive:true});
  const payload=(which)=>({version:2,s:cases[which],baseline:which==='adjusted'?cases.original:null,models:catalog,view:'plan',settings:{rate:40,service:25,speed:4},source:evidence.source});
  for (const which of ['original','adjusted']) fs.writeFileSync(path.join(root,`examples/cafe-owner-${which}.json`),JSON.stringify(payload(which),null,2)+'\n');
  const output=path.join(root,'examples','cafe-owner-results.json');
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n');
  console.log('Generated examples/cafe-owner-{original,adjusted,results}.json');
}
console.log(JSON.stringify({verified:true,rows,routeRows:evidence.routeRows,improvementPercent:round(pct)},null,2));
console.log('ok: 8 seats; fixed bar; identical equipment dimensions and frequencies; actual analyzer and fine navigation; valid import scenes; load/undo restores prior scene and baseline');
