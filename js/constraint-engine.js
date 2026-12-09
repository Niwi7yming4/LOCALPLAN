/* LOCALPLAN © 2026 project team. All rights reserved. */
// Geometry is shared by drawing, picking, space checks and navigation. Metres / degrees.
const LPGeometry = (() => {
  const EPS=1e-7, normalize=a=>((a%360)+360)%360;
  const angle=u=>normalize(Number.isFinite(u.angle)?u.angle:(u.rot||0)*90);
  const radians=u=>angle(u)*Math.PI/180;
  function transform(u,x,z){const a=radians(u),c=Math.cos(a),s=Math.sin(a);return [u.x+x*c-z*s,u.z+x*s+z*c]}
  function local(u,x,z){const a=radians(u),c=Math.cos(a),s=Math.sin(a),dx=x-u.x,dz=z-u.z;return [dx*c+dz*s,-dx*s+dz*c]}
  function bounds(poly,extra={}){const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),x=Math.min(...xs),z=Math.min(...zs);return {x,z,w:Math.max(...xs)-x,d:Math.max(...zs)-z,poly,...extra}}
  function rectangle(u,w=u.w,d=u.d,cx=0,cz=0){const center=transform(u,cx,cz),a=radians(u);return bounds([[-w/2+cx,-d/2+cz],[w/2+cx,-d/2+cz],[w/2+cx,d/2+cz],[-w/2+cx,d/2+cz]].map(p=>transform(u,...p)),{oriented:{x:center[0],z:center[1],w,d,cos:Math.cos(a),sin:Math.sin(a)}})}
  function size(u){const a=radians(u),c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));return [u.w*c+u.d*s,u.w*s+u.d*c]}
  function clearance(u){const c=u.clear||0;if(u.side<0)return rectangle(u,u.w+2*c,u.d+2*c);switch(u.side){case 0:return rectangle(u,u.w,c,0,-(u.d+c)/2);case 1:return rectangle(u,c,u.d,(u.w+c)/2,0);case 2:return rectangle(u,u.w,c,0,(u.d+c)/2);default:return rectangle(u,c,u.d,-(u.w+c)/2,0)}}
  function direction(u){const a=radians(u),side=u.side<0?2:u.side,[x,z]=[[0,-1],[1,0],[0,1],[-1,0]][side];return [x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)]}
  function port(u){const side=u.side<0?2:u.side;return transform(u,...[[0,-u.d/2],[u.w/2,0],[0,u.d/2],[-u.w/2,0]][side])}
  const polygon=r=>r.poly||[[r.x,r.z],[r.x+r.w,r.z],[r.x+r.w,r.z+r.d],[r.x,r.z+r.d]];
  function overlap(a,b){if(a.x>=b.x+b.w-EPS||a.x+a.w<=b.x+EPS||a.z>=b.z+b.d-EPS||a.z+a.d<=b.z+EPS)return false;if(!a.poly&&!b.poly)return true;const A=polygon(a),B=polygon(b);for(const p of [A,B])for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length],axis=[q[1]-p[i][1],p[i][0]-q[0]],len=Math.hypot(...axis);if(len<EPS)continue;const dot=v=>(v[0]*axis[0]+v[1]*axis[1])/len,aa=A.map(dot),bb=B.map(dot);if(Math.max(...aa)<=Math.min(...bb)+EPS||Math.max(...bb)<=Math.min(...aa)+EPS)return false}return true}
  function pointBlocked(r,x,z,radius=0){if(x<r.x-radius||x>r.x+r.w+radius||z<r.z-radius||z>r.z+r.d+radius)return false;const o=r.oriented;if(!o)return x>r.x-radius&&x<r.x+r.w+radius&&z>r.z-radius&&z<r.z+r.d+radius;const dx=x-o.x,dz=z-o.z,lx=dx*o.cos+dz*o.sin,lz=-dx*o.sin+dz*o.cos;const qx=Math.max(0,Math.abs(lx)-o.w/2),qz=Math.max(0,Math.abs(lz)-o.d/2);return Math.hypot(qx,qz)<radius-EPS||(Math.abs(lx)<o.w/2-EPS&&Math.abs(lz)<o.d/2-EPS)}
  function cubeVertices(c,u){const [x,y,z,X,Y,Z]=c,e=u.baseY||0;return [[x,y,z],[X,y,z],[X,y,Z],[x,y,Z],[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]].map(v=>{const p=transform(u,(v[0]-.5)*u.w,(v[2]-.5)*u.d);return [p[0],e+v[1]*u.h,p[1]]})}
  function rayCube(u,c,O,D){const p=local(u,O[0],O[2]),a=radians(u),co=Math.cos(a),si=Math.sin(a),o=[p[0],O[1]-(u.baseY||0),p[1]],d=[D[0]*co+D[2]*si,D[1],-D[0]*si+D[2]*co],lo=[(c[0]-.5)*u.w,c[1]*u.h,(c[2]-.5)*u.d],hi=[(c[3]-.5)*u.w,c[4]*u.h,(c[5]-.5)*u.d];let n=0,f=Infinity;for(let i=0;i<3;i++){if(Math.abs(d[i])<EPS){if(o[i]<lo[i]||o[i]>hi[i])return Infinity;continue}const t1=(lo[i]-o[i])/d[i],t2=(hi[i]-o[i])/d[i];n=Math.max(n,Math.min(t1,t2));f=Math.min(f,Math.max(t1,t2));if(n>f)return Infinity}return n}
  return {EPS,normalize,angle,radians,transform,local,bounds,rectangle,size,clearance,direction,port,overlap,pointBlocked,cubeVertices,rayCube};
})();

// One directed reference relation per follower. Deliberately acyclic, so edits stay predictable.
const LPConstraints = (() => {
  const G=LPGeometry,EPS=1e-5,clone=x=>JSON.parse(JSON.stringify(x));
  const positions=['none','alignX','alignZ','left','right','north','south'],orientations=['none','parallel','perpendicular'];
  const geom=u=>[u.x,u.z,u.w,u.d,u.h,u.baseY||0,G.angle(u)];
  const differs=(a,b)=>geom(a).some((v,i)=>Math.abs(v-geom(b)[i])>EPS);
  function validate(scene){
    const ids=new Set(scene.units.map(u=>u.id)),seen=new Set(),relations=scene.constraints||[];
    if(!Array.isArray(relations)||relations.length>120)throw Error('約束資料超出上限或格式不正確');
    for(const u of scene.units){
      if(u.angle!==undefined&&(!Number.isFinite(u.angle)||u.angle<0||u.angle>=360))throw Error('設備角度需介於 0° 至 360°');
      const locks=u.dimensionLocks;if(locks!==undefined){if(!locks||typeof locks!=='object'||Array.isArray(locks)||Object.keys(locks).some(k=>!['w','d','angle','ratio'].includes(k)))throw Error('尺寸鎖定資料無效');for(const [k,v] of Object.entries(locks)){if(!Number.isFinite(v)||(k==='angle'?(v<0||v>=360):(v<=0||v>400)))throw Error('尺寸鎖定值無效')}}
    }
    for(const c of relations){if(!c||typeof c!=='object'||!ids.has(c.unit)||!ids.has(c.target)||c.unit===c.target||seen.has(c.unit)||!positions.includes(c.position)||!orientations.includes(c.orientation)||c.position==='none'&&c.orientation==='none'||!Number.isFinite(c.gap)||c.gap<0||c.gap>40)throw Error('約束需有有效參考物件，且每個物件只能有一組關係');seen.add(c.unit)}
    const by=new Map(relations.map(c=>[c.unit,c]));
    for(const c of relations){const chain=new Set([c.unit]);let next=c.target;while(by.has(next)){if(chain.has(next))throw Error('參考關係形成循環；請解除其中一組約束');chain.add(next);next=by.get(next).target}if(chain.has(next))throw Error('參考關係形成循環')}
    return true;
  }
  function solve(scene,previous=scene){
    validate(scene);const out=clone(scene),by=new Map(out.units.map(u=>[u.id,u])),before=new Map(previous.units.map(u=>[u.id,u])),cs=new Map((out.constraints||[]).map(c=>[c.unit,c])),done=new Set();
    function visit(u){if(done.has(u.id))return;const old=before.get(u.id),locks=u.dimensionLocks||{},c=cs.get(u.id);
      if(locks.ratio&&old){const dw=Math.abs(u.w-old.w),dd=Math.abs(u.d-old.d);if(dw>EPS&&dd<=EPS)u.d=u.w/locks.ratio;else if(dd>EPS&&dw<=EPS)u.w=u.d*locks.ratio;}
      if(c){const t=by.get(c.target);visit(t);if(c.orientation!=='none'){u.angle=G.normalize(G.angle(t)+(c.orientation==='perpendicular'?90:0));u.rot=Math.round(u.angle/90)%4}const [uw,ud]=G.size(u),[tw,td]=G.size(t);if(c.position==='alignX')u.x=t.x;if(c.position==='alignZ')u.z=t.z;if(c.position==='left')u.x=t.x-tw/2-c.gap-uw/2;if(c.position==='right')u.x=t.x+tw/2+c.gap+uw/2;if(c.position==='north')u.z=t.z-td/2-c.gap-ud/2;if(c.position==='south')u.z=t.z+td/2+c.gap+ud/2;}
      for(const k of ['w','d'])if(locks[k]!==undefined&&Math.abs(u[k]-locks[k])>EPS)throw Error('「'+u.name+'」的'+(k==='w'?'長度':'寬度')+'已鎖定');
      if(locks.angle!==undefined&&Math.abs(G.normalize(G.angle(u)-locks.angle+180)-180)>EPS)throw Error('「'+u.name+'」的角度已鎖定');
      if(locks.ratio&&Math.abs(u.w/u.d-locks.ratio)>EPS)throw Error('「'+u.name+'」需保持長寬比例');
      if(old?.locked&&differs(u,old))throw Error('「'+u.name+'」已固定，這次改動會牽動它');
      if(old&&differs(u,old)){if(![u.x,u.z,u.w,u.d,u.h,u.baseY||0].every(Number.isFinite)||u.w<.1||u.d<.1||u.w>40||u.d>40)throw Error('尺寸需介於 0.1 至 40 m');const r=G.rectangle(u);if(r.x< -EPS||r.z< -EPS||r.x+r.w>out.W+EPS||r.z+r.d>out.D+EPS)throw Error('改動會使「'+u.name+'」超出場地');}
      done.add(u.id);
    }
    out.units.forEach(visit);return out;
  }
  function prune(scene){const ids=new Set(scene.units.map(u=>u.id));if(scene.constraints)scene.constraints=scene.constraints.filter(c=>ids.has(c.unit)&&ids.has(c.target))}
  return {validate,solve,prune,positions,orientations,differs};
})();
if(typeof module!=='undefined'&&module.exports)module.exports={LPGeometry,LPConstraints};
