/* Executes actual workbench + solver; only DOM surfaces and host canvas endpoints are stubbed. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const elements=new Map(),root=path.resolve(__dirname,'..');
function el(id){if(!elements.has(id))elements.set(id,{id,value:'',open:false,style:{},innerHTML:'',append(){},querySelector(){return el('lpLayoutOpen')},close(){this.open=false}});return elements.get(id);}
let loaded,downloaded,validated,undoFlag;
const ctx={console,Math,JSON,Map,Set,Number,document:{createElement:()=>el('project-panel')},$:el,window:null,copy:x=>JSON.parse(JSON.stringify(x)),esc:s=>String(s),dialog:(title,body)=>{el('dialog').open=true;el('dialog').innerHTML=body;return el('dialog')},setTimeout:cb=>cb(),SIM:{active:false},models:{},s:{W:12,D:8,units:[],links:[]},toast:()=>{},validateScene:(s,m)=>{assert.equal(s.units.length,5);assert.ok(m.lp_department_block);validated=true;},LOCALPLAN_SKETCH:{load:(s,undo)=>{loaded=s;undoFlag=undo;}},download:(file,content)=>{downloaded=JSON.parse(content)}};
ctx.window=ctx;vm.createContext(ctx);el('project').onclick=()=>{el('dialog').open=true;};
for(const p of ['js/layout-heuristics.js','js/layout-workbench.js'])vm.runInContext(fs.readFileSync(path.join(root,p),'utf8'),ctx,{filename:p});
el('project').onclick();el('lpLayoutOpen').onclick();el('lpRun').onclick();assert.match(el('lpResult').innerHTML,/R-score/);assert.equal(el('lpStatus').textContent,'已計算完成。');
el('lpAlgo').value='spiral';el('lpAlgo').onchange();el('lpRun').onclick();assert.match(el('lpResult').innerHTML,/SPIRAL 六角鄰接圖/);el('lpExport').onclick();assert.equal(downloaded.result.algorithm,'spiral');el('lpApply').onclick();assert.equal(loaded.units.length,5);assert.equal(loaded.planning.relationships.length,10);assert.equal(undoFlag,true);assert.equal(validated,true);console.log('PASS: project menu, both algorithms, JSON, CAD load with undo request (VM DOM stubs)');
