/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Construction Set's reports (cs-ghidra/archive/r49_cs_compare.md 4.1): Exterior Doors,
   Interior Doors, no North Marker, Dialogue Conflicts and Cells with Bad Land, listed by the program
   (`editor_report`, commands/reports.rs) over the loaded load order.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /** kind -> [name, its columns, what it lists]. A column: [head, value of a row]. */
  REPORTS:{
    exterior_doors:['Exterior doors that lead nowhere', [['Cell', r=>r.name], ['Coords', r=>r.cell], ['Door', r=>r.id], ['Reference', r=>r.key]],
      'Doors placed outside with no destination (the Construction Set\'s Exterior Doors). Double-click: go to it.'],
    interior_doors:['Interiors with no way out', [['Cell', r=>r.name]], 'Interiors without a door that leads to another cell (the Construction Set\'s Interior Doors). Double-click: go there.'],
    north_marker:['Interiors with no north marker', [['Cell', r=>r.name]], 'The game\'s map draws these with north as it is in the cell. Double-click: go there.'],
    dialogue_names:['Dialogue conflicts', [['Topic', r=>r.id], ['Also a', r=>r.what.split(' ').map(t=>WgEditor.NAMES[t]||t).join(', ')]],
      'Topics whose ID is an object\'s too. Double-click: open the object.'],
    bad_land:['Cells with bad land', [['Cell', r=>r.name], ['Coords', r=>r.cell], ['Side and gap in units', r=>r.what]],
      'Land that does not meet its neighbor\'s height along a side or at a corner: a crack in the ground. Double-click: go there.'],
  },
  REPORT_SHOWN:2000,       // rows drawn at once
  reportMenu(at){ WgUI.menu(at, [{head:'Reports'}, ...Object.entries(this.REPORTS).map(([k, [label, , title]])=>({label, title, act:()=>this.showReport(k)}))]); },
  async showReport(kind){
    const R=this.REPORTS[kind]; if(!R) return null;
    let d=this._repEl;
    if(!d){
      d=this._repEl=wgEl('div', {id:'edReport', class:'ori', hidden:''},
        wgEl('div', {class:'orihead'}, wgEl('b', {id:'edRepTitle'}), wgEl('span', {style:'flex:1'}), wgEl('button', {class:'btn dim ic', id:'edRepX', title:'Close'}, '\u2715')),
        wgEl('div', {class:'oribody', id:'edRepBody'}));
      WgUI.mount(d);
      d.querySelector('#edRepX').onclick=()=>{ d.hidden=true; };
    }
    d.hidden=false; this._repKind=kind;
    d.querySelector('#edRepTitle').textContent=R[0];
    const body=d.querySelector('#edRepBody');
    wgHint(body, 'Reading the loaded cells\u2026');
    let rows;
    try{ rows=await listBytes('report', 'editor_report', {kind}, t=>t.rows.map(r=>({cell:r[0], name:r[1], id:r[2], key:r[3], what:r[4], pos:[r[5], r[6], r[7]]}))); }
    catch(e){ if(this._repKind===kind) wgHint(body, String(e && e.message || e)); return null; }
    if(this._repKind!==kind) return null;    // another was asked for meanwhile
    this.drawReport(kind, rows);
    return rows;
  },
  drawReport(kind, rows, by, down){
    const [, cols, what]=this.REPORTS[kind], body=this._repEl.querySelector('#edRepBody');
    if(by!=null) rows=rows.slice().sort((a, b)=>(down? -1 : 1)*String(cols[by][1](a)).localeCompare(String(cols[by][1](b)), undefined, {numeric:true, sensitivity:'base'}));
    const n=rows.length, copy=wgEl('button', {class:'btn sm', id:'edRepCopy', title:'The whole list, a line a row, columns between tabs'}, 'Copy');
    copy.onclick=()=>navigator.clipboard.writeText([cols.map(c=>c[0]), ...rows.map(r=>cols.map(c=>c[1](r)))].map(l=>l.join('\t')).join('\n')).then(()=>toast('Copied','ok',1500), ()=>toast('Could not copy','err',3000));
    const table=wgEl('table', {class:'edT'},
      wgEl('thead', null, wgEl('tr', null, cols.map(([head], i)=>{ const h=wgEl('th', {style:'cursor:pointer', title:'Sort by this'}, head+(by===i? (down? ' \u25be' : ' \u25b4') : '')); h.onclick=()=>this.drawReport(kind, rows, i, by===i && !down); return h; }))),
      wgEl('tbody', null, rows.slice(0, this.REPORT_SHOWN).map(r=>{ const tr=wgEl('tr', {style:'cursor:pointer'}, cols.map(c=>wgEl('td', null, c[1](r)))); tr.ondblclick=()=>this.reportGo(kind, r); return tr; })));
    wgSet(body, wgEl('div', {class:'hint'}, what), wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'}, n+' row'+(n===1? '' : 's')+(n>this.REPORT_SHOWN? ' (the first '+this.REPORT_SHOWN+' shown)' : '')+'. The load order as loaded: what is in the patch pool does not count yet. ', n? copy : null)),
      n? table : null);
  },
  reportGo(kind, r){
    if(kind==='dialogue_names') return this.openRecord(r.what.split(' ')[0], r.id, null);
    if(r.key) return this.goToRef(r.cell, [r.key, r.id, '', r.pos]);
    if(typeof WgNav==='object') WgNav.go(r.cell);
  },
});
