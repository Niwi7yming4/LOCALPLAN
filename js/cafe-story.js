/* LOCALPLAN © 2026 project team / Niwi7yming4. All rights reserved. See LICENSE. */
/* Reproducible hypothetical café brief. All geometry uses the installed model catalog. */
(function (root, factory) {
  const api = factory();
  root.LPCafeStory = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  function load(which) {
    const cases = api.build(models), next = cases[which];
    if (!next) return;
    validateScene(next, models);
    if (SIM.active) opStop();
    saveUndo();
    s = copy(next);
    baseline = which === 'adjusted' ? copy(cases.original) : null;
    selected = null; linking = false; linkFrom = null; drag = null; orbitDrag = null;
    VIA.open = false; VIA.add = false; VIA.link = null; VIA.selected = -1;
    VIA.drag = null; VIA.views = {}; VIA.lastView = null;
    if (typeof CON !== 'undefined') {
      CON.drag = null; CON.pickTarget = false; CON.target = null; CON.targetFor = null;
      CON.accepted = null; CON.sceneRef = null;
    }
    if (typeof lessonActive !== 'undefined') lessonActive = null;
    if (typeof cadHand !== 'undefined') cadHand = false;
    view = 'plan'; showFlow = true; showClear = true;
    cam = {...cam, mode:'orbit', followId:null, targetX:6, targetY:1, targetZ:4, dist:18};
    $('dialog').close(); render(); cadFit();
    toast(which === 'adjusted' ? '已載入調整案，可用「比較」對照原案；復原可回到載入前。' : '已載入原案；復原可回到載入前。');
  }

  function open() {
    const cases = api.build(models), a = analyze(cases.original), b = analyze(cases.adjusted);
    const blocked = q => api.corridorOccupants(q, LPGeometry).length;
    const d = dialog('開店試排：八個座位，留一條好走的路', `<section id="cafeStoryPanel">
      <p class="cafe-story-lead">準備開店的小林，已經選好四張雙人桌。看著第一版配置，他說：「八個座位要留下，吧台的水電不動。入口別被桌椅擋住，取餐也不要繞到店裡最遠的一角。」</p>
      <div class="cafe-story-brief"><strong>把一句話拆成可調整的條件</strong><ul><li>場地 12 × 8 m，四張雙人桌、八張椅子。</li><li>吧台位置與尺寸固定，其餘家具保留原尺寸。</li><li>入口預留 2 m 寬的連續區域；此為案例假設。</li><li>兩案使用相同的假設頻率與 0.25 m 導航格網。</li></ul></div>
      <div class="cafe-story-options"><article><h3>原案：先把家具放進去</h3><p>中央桌組占到入口保留區；左後方椅子的起身淨空碰到邊界；取餐架離吧台較遠。</p><button id="cafeStoryOriginal" type="button">載入原案</button></article><article><h3>調整案：依店主的要求試排</h3><p>將中央桌組移到右側、後排桌組往內移，取餐架移近吧台。座位、家具尺寸與活動頻率保持一致。</p><button id="cafeStoryAdjusted" type="button" class="primary">載入調整案</button></article></div>
      <div class="cafe-story-results"><table><caption>同條件靜態檢查，直接由目前引擎計算</caption><thead><tr><th>指標</th><th>原案</th><th>調整案</th></tr></thead><tbody><tr><th>空間問題設備</th><td>${a.bad.size} 個</td><td>${b.bad.size} 個</td></tr><tr><th>占用入口保留區</th><td>${blocked(cases.original)} 個</td><td>${blocked(cases.adjusted)} 個</td></tr><tr><th>不可達連線</th><td>${a.missing} 條</td><td>${b.missing} 條</td></tr><tr><th>可達路線加權距離</th><td>${fmt(a.dist)} m/h</td><td>${fmt(b.dist)} m/h</td></tr></tbody></table></div>
      <p class="cafe-story-note">這是虛構需求與假設資料的產品示範。入口區的家具占用另依投影範圍檢查，不算進引擎的「空間問題設備」。加權距離包含所列顧客與員工的活動路段，不代表實測績效、金錢成本或通道法規認證。</p>
      <p>載入後，可在畫布繼續拖曳、旋轉與設定約束；用「規劃依據」檢視需求、REL 接近理由及每條連線的假設頻率。調整案已附原案，可直接開啟「比較」。載入會保留一步復原紀錄。</p>
    </section>`);
    $('cafeStoryOriginal').onclick = () => load('original');
    $('cafeStoryAdjusted').onclick = () => load('adjusted');
    return d;
  }

  const previousTools = tools;
  tools = function () {
    previousTools();
    const button = document.createElement('button');
    button.id = 'cafeStoryToggle'; button.className = 'tool'; button.textContent = '開店試排';
    button.onclick = open; $('tools').append(button);
  };
  const previousScene = renderScene;
  renderScene = function () {
    previousScene();
    if (view !== 'plan' || !s.meta?.cafeStory || !s.meta?.entryCorridor) return;
    const r = s.meta.entryCorridor;
    // A visible design reservation, not an impassable obstacle in the route solver.
    const points = [[r.x,r.z],[r.x+r.w,r.z],[r.x+r.w,r.z+r.d],[r.x,r.z+r.d]].map(p=>projectPlan(...p));
    const label = projectPlan(r.x+r.w/2,r.z+r.d-.45);
    $('scene').insertAdjacentHTML('beforeend', `<g id="cafeStoryCorridor" pointer-events="none" aria-label="入口假設保留區"><polygon points="${points.map(p=>p.join(',')).join(' ')}" fill="#176b7d" fill-opacity=".04" stroke="#176b7d" stroke-width="1.5" stroke-dasharray="7 5"/><text x="${label[0]}" y="${label[1]}" text-anchor="middle" font-size="13" font-weight="600" fill="#176b7d" stroke="var(--panel)" stroke-width="4" paint-order="stroke">入口保留 2 m（假設）</text></g>`);
  };
  api.open = open; api.load = load;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const clone = value => JSON.parse(JSON.stringify(value));
  const title = '案例甲：八席咖啡店的開店試排';
  const assumptions = [
    ['場地', '12 × 8 m，96 m²；虛構案例，非現場丈量。'],
    ['座位與家具', '四張 0.8 × 0.8 m 桌、八張 0.5 × 0.5 m 椅；採目前內建模型尺寸，兩案一致。'],
    ['固定條件', '吧台中心 (6, 1) m，尺寸 2.5 × 0.85 m 固定；外牆與入口固定。'],
    ['入口保留區', 'x = 5 至 7 m、y = 2.2 至 7.76 m；寬 2 m。此為規劃假設，非特定法規認證。'],
    ['作業淨空', '椅後 0.45 m；收銀、吧台、備料、冰箱及取餐操作側 0.6 m。尺寸為示範假設。'],
    ['活動頻率', '假設尖峰每小時 40 位顧客，各桌分配 10 位；冰箱至備料台 12 次/h；各段頻率詳列 From-To。'],
    ['路徑設定', '兩案 meta.fineNavigation = true，使用現有 project-io route wrapper、0.25 m 格網與 0.18 m 導航避障半徑。'],
    ['評估範圍', '靜態幾何與加權路程；未執行排隊或尖峰人流模擬，不推論營業績效或消防合規。']
  ];

  function build(catalog) {
    const units = [];
    function add(id, model, x, z, name, props = {}) {
      const spec = catalog[model];
      if (!spec?.defaults || spec.defaults.length !== 6) throw Error('案例缺少內建模型：' + model);
      const [w,d,h,,side,work] = spec.defaults;
      const u = {id,model,name,x,z,w,d,h,clear:0,side,work,rot:0,locked:false,tone:'default',dimensionLocks:{w,d},...props};
      // A dimension changed by the brief is still locked to the assumed real equipment size.
      u.dimensionLocks = {...u.dimensionLocks,w:u.w,d:u.d};
      units.push(u); return u;
    }
    add('cafe_wall_n','wall_segment',6,.08,'北牆',{w:12,d:.16,h:2.7,locked:true,quiet:true,structure:true});
    add('cafe_wall_w','wall_segment',.08,4,'西牆',{w:.16,d:7.68,h:2.7,locked:true,quiet:true,structure:true});
    add('cafe_wall_e','wall_segment',11.92,4,'東牆',{w:.16,d:7.68,h:2.7,locked:true,quiet:true,structure:true});
    add('cafe_wall_sw','wall_segment',2.5,7.92,'入口左側牆',{w:5,d:.16,h:2.7,locked:true,quiet:true,structure:true});
    add('cafe_wall_se','wall_segment',9.5,7.92,'入口右側牆',{w:5,d:.16,h:2.7,locked:true,quiet:true,structure:true});
    add('cafe_entry','door',6,7.88,'入口 2 m',{w:2,d:.24,side:0,locked:true,doorOpen:true,quiet:true});
    add('cafe_bar','bar_counter',6,1,'固定吧台',{clear:.6,side:2,locked:true});
    add('cafe_cashier','cashier_counter',2.6,1.4,'點餐收銀',{clear:.6,side:2});
    add('cafe_prep','prep_table',9.6,1,'備料台',{clear:.6,side:2});
    add('cafe_fridge','refrigerator',10.9,1,'冰箱',{clear:.6,side:2});
    add('cafe_pickup','pickup_shelf',10.8,6.4,'取餐架',{clear:.6,side:2});
    function table(n,x,z) {
      add('cafe_table_'+n,'cafe_table',x,z,'桌 '+n,{clear:0,side:1,seats:2});
      add('cafe_chair_'+n+'a','cafe_chair',x,z-.85,'座椅 '+n+'A',{clear:.45,side:0,rot:0,quiet:true});
      add('cafe_chair_'+n+'b','cafe_chair',x,z+.85,'座椅 '+n+'B',{clear:.45,side:0,rot:2,quiet:true});
    }
    table(1,2.6,3.6); table(2,6,3.6); table(3,2.6,6.6); table(4,9.3,6.25);
    const links = [
      ['cafe_entry','cafe_cashier',40,'顧客進店點餐'],
      ['cafe_cashier','cafe_pickup',40,'顧客點餐後取餐'],
      ['cafe_fridge','cafe_prep',12,'員工備料取用'],
      ['cafe_prep','cafe_bar',40,'員工備料至製作'],
      ['cafe_bar','cafe_pickup',40,'員工完成飲品送至取餐架'],
      ...[1,2,3,4].map(n=>['cafe_pickup','cafe_table_'+n,10,'顧客取餐後至雙人桌 '+n])
    ].map(([a,b,f,reason])=>({a,b,f,frequencyStatus:'assumed',frequencyUnit:'次/h',frequencyNote:'虛構尖峰情境的規劃假設，非實測；'+reason}));
    const original = {
      name:'八席咖啡店・原案',id:'A',type:'cafe',W:12,D:8,units,links,
      meta:{fineNavigation:true,cafeStory:'original',dataStatus:'虛構需求、假設資料',scaleNote:'案例甲：12 × 8 m、八席；所有尺寸與頻率均為示範假設。',workHeightStatus:'unknown',entryCorridor:{x:5,z:2.2,w:2,d:5.56}},
      planning:{version:1,service:'為小林規劃八個座位的小型咖啡店；四張雙人桌，顧客點餐後自取。',demand:'保留四張雙人桌、八張椅子；假設尖峰 40 位顧客/h，平均每桌 10 位/h；非實測。',route:'顧客：入口 → 點餐收銀 → 取餐架 → 桌位。員工：冰箱 → 備料台 → 固定吧台 → 取餐架。每段次/h 分列 From-To，路段次數不等於獨立來客數。',support:'吧台中心 (6,1) m 及 2.5 × 0.85 m 尺寸固定；保留入口 x=5–7 m、y=2.2–7.76 m 的 2 m 寬區域；椅後 0.45 m、工作側 0.6 m 均屬規劃假設。',time:'以尖峰一小時的假設需求比較靜態路程；本案例未執行排隊模擬。',source:'場地與活動頻率為作者設定的虛構案例；家具尺寸取自 LOCALPLAN 內建模型，非實地丈量。方法參考 Tompkins et al., Facilities Planning, 4th ed., 第 3 章活動關係與空間需求、第 6 章 SLP 與距離型評估。',relationships:[{a:'cafe_prep',b:'cafe_bar',rating:'A',reason:'備料後接續製作，共用原料與作業人員。'},{a:'cafe_bar',b:'cafe_pickup',rating:'E',reason:'飲品完成後交付，宜縮短轉送路程。'},{a:'cafe_cashier',b:'cafe_pickup',rating:'I',reason:'顧客點餐後接續取餐。'},{a:'cafe_entry',b:'cafe_pickup',rating:'X',reason:'希望取餐等待區避開入口；是質性偏好，不換算成活動頻率。'}]},
      constraints:[]
    };
    const adjusted = clone(original);
    adjusted.id = 'B'; adjusted.name = '八席咖啡店・調整案'; adjusted.meta.cafeStory = 'adjusted';
    const by = id => adjusted.units.find(u=>u.id===id);
    by('cafe_pickup').x=8.1; by('cafe_pickup').z=1.4;
    for (const suffix of ['table_2','chair_2a','chair_2b']) by('cafe_'+suffix).x=9.3;
    for (const suffix of ['table_3','chair_3a','chair_3b']) by('cafe_'+suffix).z-=.35;
    return {title,assumptions:clone(assumptions),original,adjusted};
  }

  function corridorOccupants(scene, geometry) {
    const region=scene.meta?.entryCorridor;
    if (!region) return [];
    return scene.units.filter(u=>!u.baseY&&!['door','window','standing_person','wall_segment','column'].includes(u.model)&&geometry.overlap(geometry.rectangle(u),region)).map(u=>u.id);
  }
  return {title,assumptions,build,corridorOccupants};
});
