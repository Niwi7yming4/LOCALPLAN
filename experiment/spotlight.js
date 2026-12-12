/* LOCALPLAN Lab — teach inside the actual tool, one highlighted control at a time. */
(function(){
  'use strict';
  let group='size';
  const mobile=()=>document.body.classList.contains('mobile-ui')||matchMedia('(max-width:760px), (pointer:coarse) and (max-width:1000px)').matches;
  let current=-1,root=null,covers=[],outline=null,note=null,observer=null,scheduled=false,needsScroll=false;
  function make(){
    if(root)return;
    const style=document.createElement('style');
    style.textContent=
      '.lab-focus-screen{position:fixed;inset:0;z-index:9000;pointer-events:none}'+
      '.lab-focus-shade{position:absolute;background:rgba(7,13,18,.67);pointer-events:auto;touch-action:none}'+
      '.lab-focus-rect{position:absolute;pointer-events:none;box-shadow:0 0 0 3px #fff,0 0 0 6px #27a0a7;border-radius:5px}'+
      '.lab-focus-note{position:absolute;pointer-events:none;max-width:260px;padding:11px 14px;border-radius:8px;background:#fff;color:#111;box-shadow:0 10px 28px #0004;font:13px/1.5 system-ui,sans-serif}'+
      '.lab-focus-note strong{display:block;font-size:14px;margin-bottom:3px;font-weight:720}'+
      '.lab-focus-note p{margin:0;color:#555}';
    document.head.append(style);
    root=document.createElement('div');root.className='lab-focus-screen';root.hidden=true;
    covers=Array.from({length:4},()=>{const x=document.createElement('div');x.className='lab-focus-shade';root.append(x);return x;});
    outline=document.createElement('div');outline.className='lab-focus-rect';root.append(outline);
    note=document.createElement('div');note.className='lab-focus-note';root.append(note);
    document.body.append(root);
  }
  function setBox(el,x,y,w,h){
    el.style.left=x+'px';el.style.top=y+'px';el.style.width=Math.max(0,w)+'px';el.style.height=Math.max(0,h)+'px';
  }
  function update(){
    scheduled=false;
    if(current<0)return;
    if(mobile()){if(root)root.hidden=true;return;}
    const config=window.LPLabTasks.groups[group]?.guide[current],target=config&&document.querySelector(config.selector);
    if(!target||!target.isConnected){root.hidden=true;return;}
    if(needsScroll){needsScroll=false;target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});}
    const r=target.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight;
    if(r.width<=1||r.height<=1){root.hidden=true;return;}
    const pad=8;
    const x=Math.max(0,Math.min(vw,r.left-pad)),y=Math.max(0,Math.min(vh,r.top-pad));
    const ex=Math.max(x,Math.min(vw,r.right+pad)),ey=Math.max(y,Math.min(vh,r.bottom+pad));
    root.hidden=false;
    setBox(covers[0],0,0,vw,y);
    setBox(covers[1],0,y,x,ey-y);
    setBox(covers[2],ex,y,vw-ex,ey-y);
    setBox(covers[3],0,ey,vw,vh-ey);
    setBox(outline,x,y,ex-x,ey-y);
    note.replaceChildren();
    const title=document.createElement('strong');title.textContent=config.title;
    const body=document.createElement('p');body.textContent=config.body;note.append(title,body);
    const nw=Math.min(260,vw-24),topSpace=y,bottomSpace=vh-ey;
    const noteY=bottomSpace>94||bottomSpace>=topSpace?Math.min(vh-83,ey+15):Math.max(12,y-83);
    note.style.width=nw+'px';note.style.left=Math.max(12,Math.min(vw-nw-12,x))+'px';note.style.top=noteY+'px';
  }
  function schedule(){if(current<0||scheduled)return;scheduled=true;requestAnimationFrame(update);}
  function show(nextGroup,step){
    if(Object.hasOwn(window.LPLabTasks.groups,nextGroup))group=nextGroup;
    if(!Number.isInteger(step)||step<0||step>=window.LPLabTasks.groups[group].guide.length){hide();return;}
    make();
    const switched=step!==current;current=step;needsScroll=switched;
    if(!observer){
      observer=new MutationObserver(schedule);
      const app=document.getElementById('app');
      if(app)observer.observe(app,{childList:true,subtree:true});
    }
    schedule();
  }
  function hide(){current=-1;scheduled=false;needsScroll=false;if(root)root.hidden=true;observer?.disconnect();observer=null;}
  window.addEventListener('resize',schedule);
  document.addEventListener('scroll',schedule,true);
  window.LPLabSpotlight={show,hide,get step(){return current}};
})();