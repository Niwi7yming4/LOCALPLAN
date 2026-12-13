/* Lab-only task definitions; the production editor remains unchanged. */
(()=>{
  'use strict';
  const version='0.8-two-task';
  const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<=0.026;
  const find=(s,id)=>s?.units?.find(u=>u.id===id);
  const dim=(s,id,k,n)=>near(find(s,id)?.[k],n);
  const routeIn=(s,target)=>{const l=s?.links?.find(q=>q.a==='lab_from'&&q.b==='lab_to');const p=l?.via?.[0];return l?.via?.length===1&&p?.length===2&&p.every((v,i)=>Math.abs(v-target[i])<=.65)};
  const groups={
    size:{
      id:'resize-worktable-v1',title:'調整設備大小',instruction:'將「工作桌」的長改為 2.0 m、寬改為 1.2 m。',hint:'點選工作桌，在屬性中調整「長 m」和「寬 m」；手機先點「屬性」。',
      target:{unit:'lab_target',model:'prep_table',w:2,d:1.2},
      guide:[
        {selector:'#scene [data-unit="lab_train"]',title:'選取練習設備',body:'點一下畫布上的「練習 CNC」。',test:s=>s?.selected==='lab_train'},
        {selector:'#w',title:'調整長度',body:'把「長 m」改為 2.4，按 Enter 或點其他欄位確認；手機先點「屬性」。',test:s=>dim(s,'lab_train','w',2.4)},
        {selector:'#d',title:'調整寬度',body:'把「寬 m」改為 1.4。',test:s=>dim(s,'lab_train','d',1.4)}
      ],
      checks:s=>[{label:'工作桌長度 2.0 m',ok:dim(s,'lab_target','w',2)},{label:'工作桌寬度 1.2 m',ok:dim(s,'lab_target','d',1.2)}]
    },
    height:{
      id:'adjust-shelf-height-v1',title:'調整設備高度',instruction:'將「取餐架」的高度改為 1.8 m。',hint:'點選取餐架，在屬性中修改「高 m」；手機先點「屬性」。不必切換 3D。',
      target:{unit:'lab_target',model:'pickup_shelf',h:1.8},
      guide:[
        {selector:'#scene [data-unit="lab_train"]',title:'選取練習設備',body:'點一下畫布上的「練習 CNC」。',test:s=>s?.selected==='lab_train'},
        {selector:'#h',title:'調整高度',body:'把「高 m」改為 2.2，按 Enter 或點其他欄位確認；手機先點「屬性」。',test:s=>dim(s,'lab_train','h',2.2)}
      ],
      checks:s=>[{label:'取餐架高度 1.8 m',ok:dim(s,'lab_target','h',1.8)}]
    },
    route:{
      id:'adjust-worker-waypoint-v1',title:'調整人員行走路線',instruction:'員工會在取料站與交付站之間行走。開啟「節點動線」，將白色編號節點拖進綠色指定區域，保持設備與人員位置不變。',
      hint:'在上方工具列點「節點動線」；手機可左右滑動工具列。把白色 1 號節點拖入綠框，不需移動設備或啟動模擬。',
      target:{link:['lab_from','lab_to'],waypoint:[3.5,6],halfWidth:.65,worker:'lab_worker'},
      guide:[
        {selector:'#viaToggle',title:'開啟節點動線',body:'點上方「節點動線」；手機可左右滑動工具列。',test:s=>!!s?.viaOpen},
        {selector:'#scene',title:'調整必經節點',body:'把白色 1 號節點拖進綠色框，放開滑鼠或手指。',test:s=>routeIn(s,[7.5,6])&&s?.routeValid===true}
      ],
      checks:(s,initial)=>[
        {label:'必經節點位於指定綠框',ok:routeIn(s,[3.5,6])},
        {label:'路線可通行',ok:s?.routeValid===true},
        {label:'原有設備與員工位置不變',ok:!!initial&&['lab_from','lab_to','lab_obstacle','lab_worker'].every(id=>{const a=find(s,id),b=initial.units?.find(u=>u.id===id);return !!a&&!!b&&a.model===b.model&&near(a.x,b.x)&&near(a.z,b.z)})&&s?.workerAssigned===true}
      ]
    }
  };
  function fixture(group,phase){
    const train=phase!=='task',isRoute=group==='route';
    if(isRoute)return {
      key:group+'-'+(train?'training':'task'),name:train?'練習：員工搬運路線':'任務：員工搬運路線',
      units:[
        ['lab_from','pallet_rack_small',2,3.25,'取料站'],
        ['lab_to','prep_table',10,3.25,'交付站'],
        ['lab_obstacle','pallet_rack_large',6,3.75,'固定貨架'],
        ['lab_worker','standing_person',2,4.75,'員工']
      ],links:[{a:'lab_from',b:'lab_to',f:10,via:[train?[3.5,6]:[7.5,6]]}],
      target:train?[7.5,6]:[3.5,6]
    };
    return {
      key:group+'-'+(train?'training':'task'),name:train?'練習：設備屬性':'任務：設備屬性',
      units:[
        train?['lab_train','cnc_small',5,4,'練習 CNC']:group==='size'?['lab_target','prep_table',5,4,'工作桌']:['lab_target','pickup_shelf',5,4,'取餐架'],
        ['lab_other','pallet_rack_small',9,2.5,'參考設備']
      ],links:[],target:null
    };
  }
  // The original route fixture remains for historical code review only. It is
  // not an eligible assignment or accessible through a researcher group link.
  const activeGroups=Object.freeze(['size','height']);
  const activeDefs=Object.freeze(Object.fromEntries(activeGroups.map(k=>[k,groups[k]])));
  function assign(){
    const explicit=new URLSearchParams(location.search).get('group');
    if(activeGroups.includes(explicit))return {group:explicit,method:'researcher_link'};
    // Two equally probable groups. The retired route link falls back to A/B.
    let x;
    if(globalThis.crypto?.getRandomValues){const b=new Uint8Array(1);crypto.getRandomValues(b);x=b[0]%activeGroups.length;}
    else x=Math.floor(Math.random()*activeGroups.length);
    return {group:activeGroups[x],method:explicit==='route'?'retired_route_link_random':'random_equal_probability'};
  }
  window.LPLabTasks={version,groups:activeDefs,activeGroups,fixture,assign};
})();
