const test = require('node:test');
const assert = require('node:assert/strict');
const {validatePlanning, context, withoutDeletedRelationships, directedFlows, flowRows} = require('../js/planning.js');
const units = [{id:'a'},{id:'b'},{id:'c'}];
const planning = () => ({version:1,service:'咖啡廳',relationships:[{a:'a',b:'b',rating:'E',reason:'點餐後取餐'}]});

test('legacy projects remain valid; planning records reject malformed or stale imports',()=>{
  assert.equal(validatePlanning(undefined,units),true);
  assert.equal(validatePlanning(planning(),units),true);
  for(const p of [null,[],{service:4},{demand:'x'.repeat(1001)},{version:2},{relationships:{}},
    {relationships:[{a:'missing',b:'b',rating:'E',reason:'x'}]},
    {relationships:[{a:'a',b:'a',rating:'E',reason:'x'}]},
    {relationships:[{a:'a',b:'b',rating:'constructor',reason:'x'}]},
    {relationships:[{a:'a',b:'b',rating:['A'],reason:'x'}]},
    {relationships:[{a:'a',b:'b',rating:'A',reason:'  '}]}]) assert.throws(()=>validatePlanning(p,units));
});
test('REL pairs are undirected and may not be duplicated in reverse order',()=>{
  const p=planning();p.relationships.push({a:'b',b:'a',rating:'X',reason:'另一偏好'});
  assert.throws(()=>validatePlanning(p,units),/已有偏好/);
});
test('context editing and deletion cleanup do not mutate prior undo snapshots',()=>{
  const p=planning(),before=JSON.stringify(p),draft=context(p);draft.relationships[0].reason='新的原因';
  assert.equal(JSON.stringify(p),before);
  assert.equal(withoutDeletedRelationships(p,units),p);
  const cleaned=withoutDeletedRelationships(p,[{id:'a'},{id:'c'}]);
  assert.equal(cleaned.relationships.length,0);assert.equal(p.relationships.length,1);
  assert.equal(cleaned.service,'咖啡廳');assert.equal(JSON.stringify(p),before);
});
test('From-To keeps directions, distinguishes explicit zero and unknown, and leaves inputs alone',()=>{
  const links=[{a:'a',b:'b',f:12},{a:'b',b:'a',f:0},{a:'a',b:'c',f:0,frequencyStatus:'unknown'}],before=JSON.stringify(links);
  assert.deepEqual(directedFlows(links).map(x=>[x.a,x.b,x.frequency]),[['a','b',12],['b','a',0],['a','c',null]]);
  assert.equal(JSON.stringify(links),before);
  assert.equal(directedFlows([...links,{a:'a',b:'b',f:8}])[0].frequency,20);
  assert.equal(directedFlows([...links,{a:'a',b:'b',f:0,frequencyStatus:'unknown'}])[0].frequency,null);
});
test('unreachable routes never become zero distance; unknown frequency never becomes a weighted zero',()=>{
  const rows=flowRows([{a:'a',b:'b',f:12},{a:'b',b:'a',f:0},{a:'a',b:'c',f:0,frequencyStatus:'unknown'}],
    [{a:'a',b:'b',route:{length:3.5}},{a:'b',b:'a',route:null},{a:'a',b:'c',route:{length:1}}]);
  assert.equal(rows[0].weighted,42);assert.equal(rows[0].reachable,true);
  assert.equal(rows[1].distance,null);assert.equal(rows[1].weighted,null);assert.equal(rows[1].reachable,false);
  assert.equal(rows[2].weighted,null);assert.equal(rows[2].frequency,null);
});
