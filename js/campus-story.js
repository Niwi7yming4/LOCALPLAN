/* LOCALPLAN © 2026 project team / Niwi7yming4. All rights reserved. See LICENSE. */
/* Campus café: an editable reconstruction of the authored situation diagram, not a survey. */
(function(root,factory){
  const api=factory();root.LPCampusStory=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(typeof document==='undefined')return;
  api.install(models);

  function load(){
    api.install(models);const next=api.build(models);validateScene(next,models);
    if(SIM.active)opStop();saveUndo();s=copy(next);baseline=null;selected=null;
    linking=false;linkFrom=null;drag=null;orbitDrag=null;
    VIA.open=false;VIA.add=false;VIA.link=null;VIA.selected=-1;VIA.drag=null;VIA.views={};VIA.lastView=null;
    if(typeof CON!=='undefined'){CON.drag=null;CON.pickTarget=false;CON.target=null;CON.targetFor=null;CON.accepted=null;CON.sceneRef=null}
    if(typeof lessonActive!=='undefined')lessonActive=null;
    if(typeof cadHand!=='undefined')cadHand=false;
    view='plan';showFlow=true;showClear=false;
    cam={...cam,mode:'orbit',followId:null,targetX:10,targetY:1,targetZ:3.7,dist:25};
    $('dialog').close();render();cadFit();toast('已載入校園咖啡廳的假設情境，可選取設施繼續調整。');
  }
  function open(){
    const d=dialog('校園咖啡廳：先跟著一位顧客走一次',`<section id="campusStoryPanel">
      <p class="campus-story-lead">下課後，一位同學從左側入口進店。他先到櫃台點餐，在取餐處附近等候，拿到飲料後找座位或從另一側離開。這段時間裡，店員也在櫃台後方備料、製作與交付飲品。</p>
      <ol class="campus-story-steps"><li><strong>先看人在做什麼</strong><span>藍色代表顧客，棕色代表店員。箭頭呈現假設的活動順序。</span></li><li><strong>找出需要討論的位置</strong><span>看等候位置是否貼近取餐點、是否擋到其他人的通行，再決定要調整哪一處。</span></li><li><strong>保留原案，再動手試排</strong><span>載入後按「複製試排」，選取桌椅或取餐架移動，讓提出需求的人直接看見變化。</span></li></ol>
      <p class="campus-story-source">本情境參考公開照片整理空間關係，以 LOCALPLAN 重建 20 × 7.4 m 假設尺度。圖中的 6 位顧客、3 位店員、位置與活動順序是情境設定；尚無來客頻率及服務時間資料。</p>
      <button id="campusStoryLoad" type="button" class="primary">載入校園咖啡廳情境</button>
    </section>`);
    $('campusStoryLoad').onclick=load;return d;
  }
  const previousTools=tools;tools=function(){previousTools();const b=document.createElement('button');b.id='campusStoryToggle';b.className='tool';b.textContent='校園情境';b.onclick=open;$('tools').append(b)};

  function worldText(x,z,label,attrs=''){
    const p=projectPlan(x,z);return `<text x="${p[0]}" y="${p[1]}" text-anchor="middle" fill="var(--ink)" stroke="var(--panel)" stroke-width="4" paint-order="stroke" font-size="18" font-weight="600" ${attrs}>${esc(label)}</text>`;
  }
  function overlay(){
    if(view!=='plan'||!s.meta?.campusStory)return;
    const svg=$('scene'),by=id=>s.units.find(u=>u.id===id);let out='<defs><marker id="campusCustomerArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#276b8c"/></marker><marker id="campusStaffArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#9b633b"/></marker></defs>';
    // The explanatory routes are anchored to the current editable equipment,
    // rather than burning an old floor-plan picture into the application.
    if(showFlow){
      const customer=s.links.filter(l=>l.role==='customer'),staff=s.links.filter(l=>l.role==='staff');
      for(const [list,color,marker] of [[customer,'#276b8c','campusCustomerArrow'],[staff,'#9b633b','campusStaffArrow']])for(const link of list){
        const a=by(link.a),b=by(link.b);if(!a||!b)continue;const r=route(a,b,s);if(!r)continue;
        const points=r.path.map(p=>projectPlan(...p).join(',')).join(' ');
        out+=`<polyline points="${points}" fill="none" stroke="var(--panel)" stroke-width="7" opacity=".9"/><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" ${link.role==='staff'?'stroke-dasharray="6 4"':''} marker-end="url(#${marker})"/>`;
      }
    }
    const firstUnit=svg.querySelector('.unit');
    const routeLayer=`<g id="campusStoryRoutes" pointer-events="none">${out}</g>`;
    if(firstUnit)firstUnit.insertAdjacentHTML('beforebegin',routeLayer);else svg.insertAdjacentHTML('beforeend',routeLayer);
    out='';
    // People retain real selectable standing-person models in all views. The
    // top view uses a small role symbol so names do not obscure the floor plan.
    const groups=new Map([...svg.querySelectorAll('[data-unit]')].map(g=>[g.getAttribute('data-unit'),g]));
    for(const u of s.units.filter(u=>u.model==='standing_person')){
      const g=groups.get(u.id);if(!g||selected===u.id)continue;
      const [x,y]=projectPlan(u.x,u.z),color=u.campusRole==='staff'?'#9b633b':'#276b8c';
      g.innerHTML=`<circle cx="${x}" cy="${y-5}" r="5.3" fill="${color}" stroke="var(--panel)" stroke-width="1.6"/><path d="M${x-9} ${y+9}v-4q0-4 4-4h10q4 0 4 4v4Z" fill="${color}" stroke="var(--panel)" stroke-width="1.6"/>`;
    }
    const point=(id,dx,dz,label)=>{const u=by(id);if(u)out+=worldText(u.x+dx,u.z+dz,label)};
    const callout=(id,dx,dz,label)=>{
      const u=by(id);if(!u)return;
      const a=projectPlan(u.x,u.z+u.d/2+.03),b=projectPlan(u.x+dx,u.z+dz-.5);
      out+=`<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" fill="none" stroke="var(--muted)" stroke-width="1.2"/>`;
      out+=worldText(u.x+dx,u.z+dz,label);
    };
    point('campus_entry_a',1.1,-.55,'入口 A');point('campus_entry_b',-1.1,-.55,'入口 B');
    // Keep the full-size labels clear of the narrow counters and staff route.
    callout('campus_goods',-.4,1.2,'① 商品');callout('campus_pastry',-.3,1.2,'② 糕點');
    point('campus_order',0,.12,'③ 點餐');point('campus_make',.8,.12,'④ 製作');point('campus_pickup',0,.12,'⑤ 取餐');
    point('campus_sofa_2',0,.10,'⑥ 沙發座位');point('campus_customer_wait',0,-.42,'⑦ 等候');
    out+=worldText(7.9,.33,'窗邊座位','style="font-size:15px;fill:#68737b"');
    out+=worldText(10,8.6,'顧客：進店 → 點餐 → 等候 → 取餐 → 入座／離店','style="font-size:18px;fill:#276b8c"');
    out+=worldText(10,9.2,'店員：備料 → 製作 → 交付　｜　位置與活動為假設示意','style="font-size:17px;fill:#9b633b"');
    svg.insertAdjacentHTML('beforeend',`<g id="campusStoryOverlay" pointer-events="none" aria-label="校園咖啡廳的假設活動情境">${out}</g>`);
  }
  const previousScene=renderScene;renderScene=function(){
    const active=view==='plan'&&s.meta?.campusStory,flow=showFlow;
    // Replace the general frequency labels with the role-aware activity layer
    // in this descriptive case. Frequency inputs and analysis are untouched.
    if(active)showFlow=false;
    try{previousScene()}finally{showFlow=flow}
    overlay();
  };
  api.open=open;api.load=load;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const clone=x=>JSON.parse(JSON.stringify(x));
  const extraModels={
    campus_sofa:{id:'campus_sofa',name:'三人沙發（情境模型）',category:'咖啡廳',note:'LOCALPLAN 基本幾何重建；示意尺寸，非現場量測。',defaults:[2.35,.9,.9,0,2,.45],rawSize:[1,1,1],cubes:[[.06,.12,.12,.94,.48,.96],[.06,.48,.04,.94,1,.18],[0,.2,.05,.09,.78,1],[.91,.2,.05,1,.78,1],[.11,.48,.2,.36,.54,.94],[.38,.48,.2,.63,.54,.94],[.65,.48,.2,.89,.54,.94],[.1,0,.1,.19,.12,.22],[.81,0,.1,.9,.12,.22],[.1,0,.78,.19,.12,.9],[.81,0,.78,.9,.12,.9]]},
    campus_pastry:{id:'campus_pastry',name:'糕點展示櫃（情境模型）',category:'咖啡廳',note:'LOCALPLAN 基本幾何重建；示意尺寸，非現場量測。',defaults:[1.2,.85,1.15,0,0,.85],rawSize:[1,1,1],cubes:[[0,0,0,1,.55,1],[0,.55,0,.04,1,1],[.96,.55,0,1,1,1],[0,.96,0,1,1,1],[0,.55,0,1,.59,1],[.04,.74,.1,.96,.77,.9]]}
  };
  function install(catalog){for(const [id,m]of Object.entries(extraModels))if(!catalog[id])catalog[id]=clone(m);return catalog}
  function build(catalog){
    install(catalog);const units=[];
    function add(id,model,x,z,name,props={}){
      const spec=catalog[model];if(!spec)throw Error('校園情境缺少模型：'+model);
      const [w,d,h,,side,work]=spec.defaults;
      const u={id,model,name,x,z,w,d,h,clear:0,side,work,rot:0,locked:false,tone:'default',quiet:true,...props};
      u.dimensionLocks={w:u.w,d:u.d};units.push(u);return u;
    }
    const wall=(id,x,z,w,d)=>add(id,'wall_segment',x,z,'外牆',{w,d,h:2.7,locked:true,structure:true});
    wall('campus_wall_n',10,.06,20,.12);wall('campus_wall_s',10,7.34,20,.12);
    for(const [side,x]of [['w',.06],['e',19.94]]){wall('campus_wall_'+side+'n',x,1.61,.12,2.98);wall('campus_wall_'+side+'s',x,6.09,.12,2.38)}
    add('campus_entry_a','door',.12,4,'入口 A',{w:1.8,d:.16,rot:1,side:0,locked:true,doorOpen:true});
    add('campus_entry_b','door',19.88,4,'入口 B',{w:1.8,d:.16,rot:1,side:2,locked:true,doorOpen:true});
    for(let i=0;i<6;i++){
      const x=2+i*2.5;
      add('campus_window_table_'+i,'wall_desk',x,.95,'窗邊桌 '+(i+1),{w:.75,d:.65,side:2});
      add('campus_window_chair_'+i,'cafe_stool',x,1.67,'窗邊座位 '+(i+1));
    }
    for(let i=0;i<3;i++){
      const x=6+i*2.5;
      add('campus_sofa_'+(i+1),'campus_sofa',x,2.75,'沙發座位 '+(i+1),{side:2});
      add('campus_coffee_table_'+i,'round_table',x,3.6,'沙發小桌 '+(i+1),{w:.48,d:.48,h:.45,work:.45});
    }
    add('campus_long_table','long_table',17.2,2.3,'共用長桌',{w:2.4,d:.7,side:2});
    for(let i=0;i<3;i++)add('campus_long_chair_'+i,'cafe_chair',16.5+i*.7,3.15,'長桌座位 '+(i+1),{rot:2});
    add('campus_goods','rack_low',3.2,5.65,'① 商品櫃',{w:2.5,d:.5,h:1,side:0});
    add('campus_pastry','campus_pastry',5.25,5.65,'② 糕點櫃',{side:0});
    add('campus_order','cashier_counter',6.7,5.65,'③ 點餐收銀',{w:1.5,d:.85,side:0});
    add('campus_prep','prep_table',8.3,5.65,'備料台',{w:1.5,d:.85,side:2});
    add('campus_make','bar_counter',10,5.65,'④ 製作吧台',{w:1.7,d:.85,side:2});
    add('campus_make_2','bar_counter',11.7,5.65,'製作吧台 2',{w:1.6,d:.85,side:2});
    add('campus_delivery','prep_table',13.3,5.65,'交付準備台',{w:1.5,d:.85,side:2});
    add('campus_pickup','pickup_shelf',15.2,5.65,'⑤ 取餐架',{w:1.2,d:.85,h:1,side:0});
    for(let i=0;i<2;i++)add('campus_coffee_machine_'+i,'espresso_machine',10+i*1.65,5.65,'咖啡機 '+(i+1),{baseY:1.25,side:2});
    const people=[
      ['entry',2.5,4.05,'進店顧客'],['queue',5.2,4.3,'準備點餐的顧客'],['order',7.1,4.95,'點餐顧客'],
      ['wait',13.7,4.35,'等候顧客'],['pickup',15.65,4.9,'取餐顧客'],['leave',17.6,4.3,'離店顧客']
    ];
    for(const [id,x,z,name]of people)add('campus_customer_'+id,'standing_person',x,z,name,{campusRole:'customer'});
    for(const [id,x,name]of [['prep',6.2,'備料店員'],['make',9.7,'製作店員'],['handoff',13.8,'交付店員']])add('campus_staff_'+id,'standing_person',x,6.7,name,{campusRole:'staff',rot:2});
    const links=[
      ['campus_entry_a','campus_order','customer'],['campus_order','campus_customer_wait','customer'],
      ['campus_customer_wait','campus_pickup','customer'],['campus_pickup','campus_entry_b','customer'],
      ['campus_pickup','campus_sofa_3','customer'],['campus_staff_prep','campus_staff_make','staff'],['campus_staff_make','campus_staff_handoff','staff']
    ].map(([a,b,role])=>({a,b,role,f:0,frequencyStatus:'unknown',frequencyUnit:'次/h',frequencyNote:'箭頭僅呈現假設的活動順序；活動頻率尚未量測。'}));
    return {name:'校園咖啡廳・活動情境',id:'情境乙',type:'cafe',W:20,D:7.4,units,links,constraints:[],
      meta:{campusStory:true,fineNavigation:true,workHeightStatus:'unknown',dataStatus:'公開照片參考、假設尺度與活動位置',scaleNote:'跟著顧客看：進店 → 點餐 → 等候 → 取餐 → 入座／離店。位置與活動為假設示意。'},
      planning:{version:1,service:'以校園咖啡廳為例，說明顧客點餐、等候、取餐、入座或離店，同時有店員備料、製作與交付。',demand:'6位顧客與3位店員僅為圖中的位置示意，非實測尖峰人數；活動頻率尚未提供。',route:'藍色：顧客進店→點餐→等候→取餐→入座／離店。棕色：店員備料→製作→交付。圖中箭頭依假設節點與當前可達路徑呈現，不表示實測軌跡。',support:'20×7.4m為假設尺度。外牆及左右入口固定，設備可選取與移動；家具形狀為可操作的幾何示意。',time:'下課後的活動情境示意；尚無抵達分布、服務時間或尖峰量測，不據此估算等候時間。',source:'本研究依原稿文獻[4]所列公開照片與情境概念整理，再以LOCALPLAN建立。不是官方平面圖，未經現場丈量。',relationships:[{a:'campus_order',b:'campus_pickup',rating:'I',reason:'顧客點餐後仍需找到取餐位置。'},{a:'campus_make',b:'campus_pickup',rating:'E',reason:'製作完成後需交付飲品。'}]}}
  }
  return {install,build,models:clone(extraModels)};
});
