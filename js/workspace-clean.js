/* LOCALPLAN — calm workspace navigation and a blank starting canvas. */
(function(){
  'use strict';
  function blankScene(){return {name:'空白草圖',type:'factory',W:12,D:8,id:'A',units:[],links:[],constraints:[]};}
  function activate(scene,preserveUndo){
    if(typeof SIM!=='undefined'&&SIM.active&&typeof opStop==='function')opStop();
    if(preserveUndo)saveUndo();else history=[];
    s=scene;baseline=null;selected=null;view='plan';linking=false;linkFrom=null;zoom=1;
    cam.mode='orbit';cam.followId=null;cam.targetX=s.W/2;cam.targetZ=s.D/2;
    if(typeof CON!=='undefined'){CON.drag=null;CON.pickTarget=false;CON.sceneRef=s;CON.accepted=copy(s);CON.lastError='';}
    render();if(typeof cadFit==='function')requestAnimationFrame(cadFit);
  }
  try{
    if(!localStorage.getItem('localplan.constraintDraft.v1')&&!new URLSearchParams(location.search).has('demo')){
      s=blankScene();baseline=null;selected=null;cam.targetX=6;cam.targetZ=4;
      if(typeof CON!=='undefined'){CON.sceneRef=s;CON.accepted=copy(s);}
    }
  }catch(_){s=blankScene();}
  window.LOCALPLAN_SKETCH={blankScene,newScene:()=>activate(blankScene(),true),load:activate};
  const presetButton=$('preset'),oldRender=render;
  render=function(){oldRender();if(presetButton){presetButton.textContent='場地與範例 ▾';presetButton.title='建立空白草圖或載入範例';}};
  presetButton.onclick=()=>{
    const markup=[
      '<div class="sketch-menu"><h3>開始規劃</h3><div class="sketch-menu-grid">',
      '<button id="newSketch" class="primary"><b>＋ 空白草圖</b><small>從自己的配置開始</small></button>',
      '<button id="factorySample"><b>工廠範例</b><small>設備與物流示範</small></button>',
      '<button id="cafeSample"><b>咖啡廳範例</b><small>桌椅與工作區</small></button>',
      '</div><h3>操作案例</h3><div class="sketch-menu-grid">',
      '<button id="cafeCaseMenu"><b>八席咖啡店</b><small>比較兩種配置</small></button>',
      '<button id="campusCaseMenu"><b>校園咖啡廳</b><small>顧客與店員動線</small></button>',
      '</div><h3>場地大小</h3><div class="fieldgrid two">',
      '<label>長度 m<input id="sketchW" type="number" min="4" max="40" value="'+s.W+'"></label>',
      '<label>寬度 m<input id="sketchD" type="number" min="4" max="40" value="'+s.D+'"></label>',
      '</div><button id="applySketchSize">調整場地大小</button></div>'
    ].join('');
    const dlg=dialog('場地與範例',markup);
    const invoke=id=>{dlg.close();const b=$(id);if(b)b.click();else toast('案例尚未載入');};
    $('newSketch').onclick=()=>{dlg.close();activate(blankScene(),true);};
    $('factorySample').onclick=()=>{dlg.close();activate(preset('factory'),true);};
    $('cafeSample').onclick=()=>{dlg.close();activate(preset('cafe'),true);};
    $('cafeCaseMenu').onclick=()=>invoke('cafeStoryToggle');
    $('campusCaseMenu').onclick=()=>invoke('campusStoryToggle');
    $('applySketchSize').onclick=()=>{
      const w=Number($('sketchW').value),d=Number($('sketchD').value);
      if(!Number.isFinite(w)||!Number.isFinite(d)||w<4||d<4||w>40||d>40){toast('場地長寬須介於 4–40 m');return;}
      saveUndo();s.W=w;s.D=d;cam.targetX=w/2;cam.targetZ=d/2;dlg.close();render();
      if(typeof cadFit==='function')cadFit();
    };
  };
  const oldProject=$('project').onclick;
  $('project').onclick=function(...args){
    oldProject?.apply(this,args);
    const dialogEl=$('dialog');
    if(!dialogEl?.open||dialogEl.querySelector('#projectPlanning'))return;
    const panel=document.createElement('div');panel.className='sketch-project-action';
    panel.innerHTML='<h3>規劃資料</h3><button id="projectPlanning">需求、REL 與 From-To</button>';
    dialogEl.append(panel);
    panel.querySelector('button').onclick=()=>{dialogEl.close();$('planningToggle')?.click();};
  };
  const prevTools=tools;
  tools=function(...args){
    prevTools(...args);
    ['planningToggle','cafeStoryToggle','campusStoryToggle'].forEach(id=>{const b=$(id);if(b)b.hidden=true;});
  };
})();