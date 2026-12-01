
/* =====================================================================================
   From Wraithguard to here - Wraithguard. The conflict viewer's "Show in Cell Preview":
   a record, found where it stands in the loaded world, the cell opened on it, the view
   framed on it and the inspector opened (`find_record` in the shell). A CELL record
   opens that cell; anything else the first reference to it (and says how many more).

   Wraithguard asks by launching the viewer on `--cell find:<tag>:<id>`. Cell specs
   ("x,y", "int:<name>") work that way too.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgNav={
  /** Opens `spec`: "find:<tag>:<id>", "int:<name>", "x,y" or "plugin:<name>". */
  async go(spec){
    spec=String(spec||'').trim();
    if(!spec) return;
    /* Wraithguard: a plugin - its cells on the map, and the cells opened from there
       reviewed for it (48_wg_tools.js). */
    if(spec.startsWith('plugin:')){
      const name=spec.slice(7);
      if(typeof WgTools==='object'){ WgTools.review=name; WgTools.without=false; }
      if(typeof WgCoverage==='object'){ await WgCoverage.load(); WgCoverage.showPlugin(name); }
      const acc=$('#acc_review'); if(acc) acc.classList.remove('closed');
      return;
    }
    let target=null, aim=null, key=null;
    if(spec.startsWith('find:')){
      const rest=spec.slice(5), i=rest.indexOf(':');
      const tag=i<0? '' : rest.slice(0,i), id=i<0? rest : rest.slice(i+1);
      let r;
      try{ r=await Engine.call('find_record',{tag,id}); }
      catch(e){ toast(String(e.message||e),'err',6000); return; }
      target = r.kind==='int'
        ? {kind:'int', name:r.name, label:r.name}
        : {kind:'ext', x:r.x, y:r.y, name:r.name||'', label:(r.name? r.name+'  ' : '')+'('+r.x+', '+r.y+')'};
      if(Array.isArray(r.pos)) aim={pos:r.pos.slice(), rot:+r.rot||0};
      key=r.key||null;
      if(r.count>1) toast(id+' stands in '+r.count+' places - showing the first','ok',5000);
    } else {
      target=CellKey.target(spec);
      if(!target) return;
    }
    App.mode='cell';
    App.cellSel=target;
    if(aim) App._doorAim={pos:aim.pos, rot:aim.rot, key:CellKey.doorKey(target)};
    App._findOri=key;
    if(typeof syncCellButton==='function') syncCellButton();
    schedulePreview();
  },
};
