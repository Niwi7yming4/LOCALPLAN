/* Exercise classic-script worker import and message contract without requiring a browser. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const O=require('../js/optimizer');
function messages(data){
  const out=[],ctx=vm.createContext({console});
  ctx.self=ctx;
  ctx.postMessage=m=>out.push(JSON.parse(JSON.stringify(m)));
  const run=p=>vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',p),'utf8'),ctx,{filename:p});
  ctx.importScripts=(...ps)=>ps.forEach(run);
  run('optimizer-worker.js');ctx.onmessage({data:structuredClone(data)});return out;
}
test('actual worker script imports geometry and solver then emits progress and verified JSON',()=>{
  const all=messages({scene:O.demo(),options:{mode:'exact'}});
  assert.ok(all.some(m=>m.type==='progress'));assert.equal(all.at(-1).type,'result');
  const r=all.at(-1).result;assert.ok(r.verification.ok);assert.equal(r.evaluated,24);
  assert.equal(r.comparison.gapPercent,0);
});
test('worker rejects unknown frequency and malformed parameters without a false result',()=>{
  const s=O.demo();s.links[0].frequencyStatus='unknown';
  assert.equal(messages({scene:s,options:{mode:'exact'}}).at(-1).type,'error');
  assert.equal(messages({scene:O.demo(),options:{relWeight:-1}}).at(-1).type,'error');
});
