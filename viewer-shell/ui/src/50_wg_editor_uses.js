/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Use Report: every record and cell that names a record, and Search & Replace.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- the Use Report ------------------------------------------------------------------ */

  /** Opens the Use Report for a record: Wraithguard reads every plugin for it. */
  async showUses(tag, id, plugins){
    if(!this.uses){
      const d=document.createElement('div');
      d.id='edUsesPanel'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b id="edUsesTitle">Use Report</b><span style="flex:1"></span>'+
        '<button class="btn dim ic" id="edUsesX" title="Close">&#x2715;</button></div><div class="oribody" id="edUsesBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edUsesX').onclick=()=>{ d.hidden=true; };
      this.uses=d;
    }
    const d=this.uses, body=d.querySelector('#edUsesBody');
    d.hidden=false;
    d.querySelector('#edUsesTitle').textContent='Use Report - '+id;
    wgHint(body, 'Reading every plugin of the load order for '+id+'…');
    let r;
    try{ r=await this.ask('editUses', Object.assign({tag, id}, plugins? {plugins} : {})); }
    catch(e){ wgHint(body, String(e.message||e)); return null; }
    this._usesOf={tag, id, plugins};
    this.drawUses(r);
    return r;
  },

  drawUses(r){
    const body=this.uses.querySelector('#edUsesBody');
    const uses=r.uses||[];
    const kids=[wgEl('div', {class:'hint'}, uses.length
      ? r.live+' live use'+(r.live===1?'':'s')+(r.cells? ', '+r.cells+' placed in cells' : '')+'. Greyed: in a version a later plugin overrides.'
      : 'Nothing in the load order names '+r.id+'.')];
    // The report was scanned because the use index does not have every plugin yet.
    if(r.index && r.index.indexed<r.index.total)
      kids.push(wgEl('div', {class:'hint', style:'padding:4px 6px'}, 'Use index: '+r.index.indexed+' of '+r.index.total+' plugins indexed (in the background); reports are quicker once all are.'));
    // The id is also another object type (the Construction Set's Matching IDs).
    const twins=Array.isArray(r.twins)? r.twins : [];
    if(twins.length) kids.push(wgEl('div', {class:'hint warn', style:'padding:4px 6px'}, r.id+' is also '+
      twins.map(x=>'a '+(this.NAMES[x.tag]||x.tag)+' ('+x.plugin+')').join(' and ')+
      '. Morrowind.exe will not load the two; OpenMW keeps both and places only one, so a placed '+r.id+' may not be this record.'));
    const cells=uses.filter(u=>u.type==='Cell'), other=uses.filter(u=>u.type!=='Cell');
    if(other.length){
      kids.push(wgEl('div', {class:'orisec'}, 'Records'), wgEl('table', {class:'edT'}, wgEl('tbody', null, other.map(u=>
        wgEl('tr', {'data-u':uses.indexOf(u), class:u.wins? null : 'from', title:u.wins? null : u.plugin+'\'s version is overridden by a later plugin'},
          wgEl('td', null, this.NAMES[u.tag]||u.tag||u.type), wgEl('td', null, u.key),
          wgEl('td', {class:'from', title:u.paths.join(', ')}, u.paths.slice(0,2).join(', ')+(u.paths.length>2? '…' : '')),
          wgEl('td', {class:'from'}, u.plugin))))));
    }
    if(cells.length){
      kids.push(wgEl('div', {class:'orisec'}, 'Placed in'), wgEl('table', {class:'edT'}, wgEl('tbody', null, cells.map(u=>
        wgEl('tr', {'data-u':uses.indexOf(u)}, wgEl('td', null, u.key), wgEl('td', {class:'num'}, u.count+'×'), wgEl('td', {class:'from'}, u.plugin))))));
    }
    if(uses.some(u=>u.wins && u.type!=='Script')){
      const cc=cells.length && this.currentCell();
      kids.push(wgEl('div', {class:'orirow', style:'margin-top:6px'}, wgEl('span', {class:'v edVec'},
        wgEl('input', {class:'fld', id:'edReplId', placeholder:'Another '+(this.NAMES[r.tag]||r.tag)+' id', spellcheck:'false'}),
        wgEl('button', {class:'btn sm', id:'edRepl', title:'Every live use above names that record instead, and every placed one becomes it - queued in the patch pool. Scripts are left as they are'}, 'Replace with'),
        cc? wgEl('button', {class:'btn sm', id:'edReplCell', title:'Only the placed ones in the cell on screen ('+cc.label+') become it - no record changes'}, 'In this cell') : null)));
    }
    wgSet(body, kids);
    const rb=body.querySelector('#edRepl'), ri=body.querySelector('#edReplId'), rc=body.querySelector('#edReplCell');
    if(rb){
      ri.onkeydown=e=>{ if(e.key==='Enter') rb.onclick(); e.stopPropagation(); };
      const run=async(cell)=>{
        const newId=ri.value.trim(), of=this._usesOf;
        if(!newId || !of){ ri.classList.add('bad'); return; }
        try{
          const x=await this.ask('editReplace', Object.assign({tag:of.tag, id:of.id, newId}, of.plugins? {plugins:of.plugins} : {}, cell? {cell:cell.key} : {}));
          const recs=x.changed-(x.refs||0);
          toast(cell? (x.refs? x.refs+' placed in '+cell.label+' became '+newId : 'Nothing placed in '+cell.label+' names it')
                : recs+' record'+(recs===1?'':'s')+' now name '+newId+(x.refs? ', '+x.refs+' placed reference'+(x.refs===1?'':'s')+' became it' : '')+
                (x.scripts? '; '+x.scripts+' in script text, scripts recompiled' : ''),'ok',6000);
          await this.loadModels(of.tag);
          await this.refreshPending();
        }catch(e){
          ri.classList.add('bad');
          toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000);
        }
      };
      rb.onclick=()=>run(null);
      if(rc) rc.onclick=()=>run(this.currentCell());
    }
    body.querySelectorAll('tr[data-u]').forEach(tr=>{
      const u=uses[+tr.dataset.u];
      tr.style.cursor='pointer';
      tr.onclick=()=>{
        if(u.type!=='Cell'){ if(u.tag) this.openRecord(u.tag, u.key, null); return; }
        const m=/^\((-?\d+), (-?\d+)\)$/.exec(u.key);
        if(typeof WgNav==='object') WgNav.go(m? m[1]+','+m[2] : 'int:'+u.key);
      };
    });
  },
});
