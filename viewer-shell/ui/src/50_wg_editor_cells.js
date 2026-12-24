/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Cell View: every cell, the references in the one selected, the cell on screen and copying one.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- the cell view ---------------------------------------------------------------- */

  async loadCells(){
    try{
      const c=await listCells();
      const ext=(c.grid||[]).map(g=>({kind:'ext', x:g[0], y:g[1], name:g[2]||'', label:(g[2]? g[2]+' ' : 'Wilderness ')+'('+g[0]+', '+g[1]+')',
        refs:g[4], path:g[5]}));
      ext.sort((a,b)=>a.x-b.x || a.y-b.y);
      const int=(c.interiors||[]).map(r=>({kind:'int', name:r[0], label:r[0], refs:r[1], path:r[2]}));
      this.cells=[...int, ...ext];
    }catch(e){ toast(String(e.message||e),'err',5000); this.cells=[]; }
    this.drawCells();
  },

  /** The cells the patch makes itself (`editNewCell`, "Make a copy as…"): the engine lists
   *  only the loaded world's, so these are merged in from the pending list - an interior by
   *  its name, an exterior square by `(x, y)`; their references are the patch's own. */
  pendingCells(){
    const out=[], seen=new Set((this.cells||[]).map(c=>c.kind==='int'? (CellKey.doorKey({kind:'int', name:c.name})||'i:') : c.x+','+c.y));
    for(const p of this.made||[]){
      if(p.tag!=='CELL' || p.id==null) continue;
      const id=String(p.id), m=id.match(/^\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/);
      const c= m? {kind:'ext', x:+m[1], y:+m[2], name:'', label:'Wilderness ('+(+m[1])+', '+(+m[2])+')'}
                : {kind:'int', name:id, label:id};
      const k=c.kind==='int'? (CellKey.doorKey({kind:'int', name:id})||'i:') : c.x+','+c.y;
      if(seen.has(k)) continue;
      seen.add(k);
      c.refs=(this.liveNew.get(c.kind==='int'? id.toLowerCase() : '('+c.x+', '+c.y+')')||[]).length;
      c.path=false; c.pending=true;
      out.push(c);
    }
    return out;
  },

  /** The engine's cells and the patch's own. */
  allCells(){
    const mine=this.pendingCells();
    if(!mine.length) return this.cells||[];
    const ext=mine.filter(c=>c.kind==='ext').sort((a,b)=>a.x-b.x || a.y-b.y);
    return [...mine.filter(c=>c.kind==='int'), ...(this.cells||[]), ...ext];
  },

  /** An exterior square the engine has no cell for (an open-sea square opened from the Cell
   *  map to be built in): the page draws it empty, and placing in it makes its cell. */
  isEmptySquare(t){
    return !!t && t.kind==='ext' && !(this.cells||[]).some(c=>c.kind==='ext' && c.x===(t.x|0) && c.y===(t.y|0));
  },

  /** The patch-made cell a target (`{kind, name | x, y}`) or a cell string (`int:Name`,
   *  `x,y`) names, or null - a cell of the load order is not one. */
  pendingCell(target){
    if(!CellKey.parse(target)) return null;
    return this.pendingCells().find(c=>CellKey.same(c, target)) || null;
  },

  /** The cell key the patch's endpoints and `liveNew` know a pending cell by. */
  pendingKey(c){ return CellKey.pool(c); },

  /** What the engine would answer for a cell of the patch's own (`interior_data`,
   *  `cell_data`): nothing in it but what the patch places - an empty room, or a square
   *  with no land (drawn as flat sea floor). `overlay` then adds the patch's references. */
  emptyCell(target){
    return {name:target.kind==='int'? String(target.name||'') : '', ltex:{}, models:{}, lights:{}, actors:{},
            refs:[], hasLand:false, water:null, quasi:false, ambi:null};
  },

  /** Shows a cell in the Cell View: the filter and "Modified only" off, the list long enough
   *  to hold it, its row selected and scrolled to, and its references listed. A cell the
   *  patch has just made would otherwise sit among thousands, out of sight.
   *  @param k {string} `int:Name` or `x,y`. */
  revealCell(k){
    this.cellFilter=''; this.cellsModOnly=false;
    const f=this.part('edCellFilter'); if(f) f.value='';
    const m=this.part('edCellsMod'); if(m) m.checked=false;
    this.cellSel=k;
    this.drawCells();
    const at=(this._cellKeys||[]).indexOf(k);
    if(at>=this.limit('cells')){ this._limits=this._limits||{}; this._limits.cells=at+25; this.drawCells(); }
    const box=this.part('edCellList');
    const row=box && [...box.querySelectorAll('tr[data-cell]')].find(tr=>tr.dataset.cell===k);
    if(row && row.scrollIntoView) row.scrollIntoView({block:'center'});
    if(row) this.loadRefs(k);
  },

  drawCells(){
    const box=this.part('edCellList'); if(!box) return;
    const f=this.cellFilter.trim().toLowerCase();
    let list=this.allCells();
    if(f) list=list.filter(c=>c.label.toLowerCase().includes(f));
    const edOf=c=>c.pending || this.editedCells.has(c.kind==='int'? CellKey.foldName(c.name) : CellKey.pool(c));
    if(this.cellsModOnly) list=list.filter(edOf);
    // The Construction Set's columns: name, grid, references, pathgrid; sortable.
    const CS=[['Cell Name', c=>c.kind==='int'? c.name : (c.name||'Wilderness')],
              ['Grid', c=>c.kind==='int'? '' : c.x+', '+c.y],
              ['Ref Count', c=>c.refs==null? '' : c.refs],
              ['Path', c=>c.path==null? '' : (c.path? 'Y' : 'N')]];
    const sc=this.cellSort||{col:-1, dir:1};
    if(sc.col>=0){
      const g=CS[sc.col][1];
      const key=c=>sc.col===1? (c.kind==='int'? -1e9 : c.x*1e5+c.y) : (typeof g(c)==='number'? g(c) : String(g(c)).toLowerCase());
      list=list.slice().sort((a,b)=>{ const x=key(a), y=key(b); return (x<y?-1:x>y?1:0)*sc.dir; });
    }
    this._cellKeys=list.map(c=>CellKey.spec(c));   // for revealCell
    const rows=list.slice(0,this.limit('cells')).map(c=>{
      const k=CellKey.spec(c);
      const ed=edOf(c);
      const cls=[this.cellSel===k? 'sel' : '', ed? 'edited' : ''].filter(Boolean).join(' ');
      const title=c.pending? 'A cell of the patch\'s own: no plugin of the load order has it' : ed? 'The patch changes or adds references here' : '';
      return wgEl('tr', {'data-cell':k, class:cls||null, title:title||null},
        wgEl('td', null, CS[0][1](c)), wgEl('td', {class:'ctr'}, CS[1][1](c)), wgEl('td', {class:'num'}, String(CS[2][1](c))),
        wgEl('td', {class:'ctr'+(c.path? ' yes' : '')}, CS[3][1](c)));
    });
    const keep=box.scrollTop;
    wgSet(box,
      wgEl('table', {class:'edT'},
        wgEl('thead', null, wgEl('tr', null, CS.map(([l],k)=>wgEl('th', {'data-ccol':k}, l+(k===sc.col? (sc.dir>0?' ▲':' ▼') : ''))))),
        wgEl('tbody', null, rows)),
      this.moreEl(list.length, 'cells'));
    box.scrollTop=keep;
    WgUI.sizeColumns(box.querySelector('table'), 'cells');
    this.wireMore(box, 'cells', list.length, ()=>this.drawCells());
    box.querySelectorAll('th[data-ccol]').forEach(th=>th.onclick=()=>{
      const k=+th.dataset.ccol, cur=this.cellSort||{col:-1, dir:1};
      this.cellSort={col:k, dir:cur.col===k? -cur.dir : 1}; this.drawCells();
    });
    box.querySelectorAll('tr[data-cell]').forEach(tr=>{
      tr.onclick=()=>{ this.cellSel=tr.dataset.cell; box.querySelectorAll('tr.sel').forEach(x=>x.classList.remove('sel')); tr.classList.add('sel'); this.loadRefs(tr.dataset.cell); };
      tr.ondblclick=()=>{ if(typeof WgNav==='object') WgNav.go(tr.dataset.cell); };
      tr.oncontextmenu=e=>{
        e.preventDefault();
        const k=tr.dataset.cell, ck=CellKey.parse(k), inner=!!ck && ck.kind==='int';
        WgUI.menu({x:e.clientX, y:e.clientY}, [
          {head:inner? ck.name : 'Exterior '+k},
          {label:'Go there', act:()=>{ if(typeof WgNav==='object') WgNav.go(k); }},
          {label:'Make a copy as…', disabled:!inner || !this.canEdit(), title:inner? 'A new interior of the patch\'s own: every reference placed anew, the path grid with it' : 'Only an interior can be copied: an exterior is a grid square',
           act:()=>this.copyCell(ck.name)},
          {sep:true},
          {label:'New interior…', disabled:!this.links().editNewCell, title:'A blank interior of the patch\'s own, under a name', act:()=>WgFlow.newCell(false)},
          {label:'New exterior square…', disabled:!this.links().editNewCell, title:'A grid square no plugin has, of the patch\'s own (no land: the game draws it as flat sea floor, '+DEFAULT_LAND_HEIGHT+' under the water)', act:()=>WgFlow.newCell(true)},
          {label:'New exterior square with land…', disabled:!this.links().editNewLand, title:'A grid square no plugin has, with flat land at the sea floor ('+DEFAULT_LAND_HEIGHT+', what the Construction Set makes on the first brush stroke)', act:()=>WgFlow.newCell(true, true)},
          {label:'Add flat land to this square', disabled:inner || !this.links().editNewLand, title:inner? 'Land belongs to an exterior square' : 'Flat land at the sea floor ('+DEFAULT_LAND_HEIGHT+'), for a square with none (the patch refuses one that has land)', act:()=>WgFlow.newLand(k)},
        ]);
      };
    });
  },

  /** One of the Editor's parts by id, wherever its pane is docked (a pane moved into
   *  another panel is no longer inside `this.el`). */
  part(id){
    return (this.el && this.el.querySelector('#'+id)) || document.getElementById(id);
  },

  async loadRefs(cell){
    const box=this.part('edRefList'); if(!box) return;
    const mine=this._refsN=(this._refsN||0)+1;   // only the latest cell asked for may draw
    wgHint(box, '…');
    let r;
    const fresh=this.pendingCell(cell);
    if(fresh){
      // A cell of the patch's own: the engine has no such cell; its references are the patch's.
      const key=this.pendingKey(fresh);
      r={refCell:key, plugins:null, name:fresh.label, rows:(this.liveNew.get(key.toLowerCase())||[])
        .filter(a=>a.fields && !a.fields.deleted)
        .map(a=>['new:'+a.uid, a.fields.id||'', a.tag||'', (a.fields.translation||[0,0,0]).slice(), '(this patch)', '', false])};
    }
    else try{ r=await listCellRefs(cell); }
    catch(e){ if(mine===this._refsN) wgHint(box, String(e.message||e)); return; }
    if(mine!==this._refsN) return;
    this.refs=r.rows||[];
    const refCell=r.refCell||'', cellPlugins=r.plugins||null;
    const nm=this.part('edCellName'); if(nm) nm.textContent=(r.name||cell)+' - '+this.refs.length+' references';
    // The Construction Set's columns, Ownership among them (an NPC, or a faction and rank).
    // A reference with ZNAM (a save's disabled flag, which the Construction Set cannot set: cs-ghidra/archive/r41_cs.md 2,
    // corrected) is greyed and says so: Morrowind.exe starts it disabled, OpenMW stops reading the cell's references there.
    const refRows=this.refs.map((x,i)=>{
      const ic=this.ICONS[x[2]]||'';
      return wgEl('tr', {'data-i':i, class:x[6]? 'edRefOff' : null},
        wgEl('td', null, ic? wgEl('span', {class:'edIco'}, ic) : null, x[1],
          x[6]? wgEl('span', {class:'from', title:'ZNAM, a save\'s disabled flag the Construction Set cannot set: Morrowind.exe starts it disabled, and OpenMW stops reading this cell\'s references here'}, ' (ZNAM)') : null),
        wgEl('td', null, this.NAMES[x[2]]||x[2]),
        wgEl('td', {title:x[5]||''}, x[5]||''), wgEl('td', {class:'from'}, x[4]));
    });
    wgSet(box, wgEl('table', {class:'edT'},
      wgEl('thead', null, wgEl('tr', null, wgEl('th', null, 'Object ID'), wgEl('th', null, 'Type'), wgEl('th', null, 'Ownership'), wgEl('th', null, 'From'))),
      wgEl('tbody', null, refRows)));
    WgUI.sizeColumns(box.querySelector('table'), 'refs4');
    box.querySelectorAll('tr[data-i]').forEach(tr=>{
      const x=this.refs[+tr.dataset.i];
      tr.title=(x[6]? 'ZNAM (a save\'s disabled flag). ' : '')+'Double-click: go to it in the render window. Right-click: edit this reference (Shift: its base record)';
      tr.ondblclick=()=>this.goToRef(cell, x);
      tr.oncontextmenu=e=>{
        e.preventDefault();
        const at=x[0].lastIndexOf(':');
        if(x[0].startsWith('new:') && refCell && !e.shiftKey) this.openRef({cell:refCell.toLowerCase(), uid:x[0].slice(4)});
        else if(e.shiftKey || at<0 || !refCell) this.openRecord(x[2], x[1], null);
        else this.openRef({cell:refCell, origin:x[0].slice(0,at), refr:+x[0].slice(at+1), plugins:cellPlugins});
      };
    });
  },

  /** Opens the reference's cell, framed on it, and selects it (the inspector opens). */
  goToRef(cell, x){
    const target=CellKey.target(cell);
    if(!target) return;
    App.mode='cell'; App.cellSel=target;
    App._doorAim={pos:x[3].slice(), rot:0, key:CellKey.doorKey(target)};
    App._findOri=x[0];
    if(typeof syncCellButton==='function') syncCellButton();
    schedulePreview();
  },
});
