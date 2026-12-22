importScripts('./layout-algorithms.js');
self.onmessage=({data:{problem,methods,options}})=>{
 try{LPClassical.normalize(problem);for(const method of methods){try{const objective=options.objective==='native'?({graph:'adjacency',spiral:'spiral',blocplan:'rds'}[method]||'flow'):options.objective;postMessage({type:'result',method,result:LPClassical.run(problem,method,{...options,objective})})}catch(e){postMessage({type:'result',method,error:e.message})}}postMessage({type:'done'})}catch(e){postMessage({type:'error',error:e.message})}
};
