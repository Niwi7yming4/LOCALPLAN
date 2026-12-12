/* Exact extrusion command in the selected facility inspector. */
(function(){
'use strict';
const beforeInspector=inspector;
inspector=function(a){
 beforeInspector(a);
 const u=s.units.find(v=>v.id===selected),field=document.getElementById('h');
 if(!u||!field)return;
 const group=field.closest('.fieldgrid');if(!group)return;
 const row=document.createElement('div');row.className='workspace-extrude-row';
 const button=document.createElement('button');button.type='button';button.id='extrudeExact';button.textContent='擠出高度…';button.disabled=u.locked||SIM.active;
 button.title='輸入設備本體的精確高度，底部位置保持不變';
 button.onclick=()=>{
   const current=s.units.find(q=>q.id===u.id);if(!current||current.locked||SIM.active)return;
   dialog('擠出高度','<label>高度（m）<input type="number" id="extrudeValue" min="0.1" max="10" step="0.01" value="'+fmt(current.h)+'"></label><div class="row"><button id="extrudeApply" class="primary">確定</button><button id="extrudeCancel">取消</button></div>');
   document.getElementById('extrudeApply').onclick=()=>{const val=Number(document.getElementById('extrudeValue').value);if(!Number.isFinite(val)||val<.1||val>10){toast('高度範圍 0.1–10 m');return}
     if(Math.abs(current.h-val)<.0001){document.getElementById('dialog').close();return}
     saveUndo();current.h=fmt(val);document.getElementById('dialog').close();render()};
   document.getElementById('extrudeCancel').onclick=()=>document.getElementById('dialog').close();
   document.getElementById('extrudeValue').focus();document.getElementById('extrudeValue').select();
 };
 row.append(button);group.after(row);
};
})();