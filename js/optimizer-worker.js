/* Experimental optimizer runs off the CAD/UI thread. */
'use strict';
importScripts('constraint-engine.js','optimizer.js');
self.onmessage=e=>{
  try{
    const {scene,options}=e.data;
    const result=LPOptimizer.optimize(scene,options,progress=>self.postMessage({type:'progress',progress}));
    self.postMessage({type:'result',result});
  }catch(error){self.postMessage({type:'error',message:error.message||String(error)})}
};
