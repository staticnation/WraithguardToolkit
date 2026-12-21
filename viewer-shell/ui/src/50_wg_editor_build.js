/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): what waits in the pool, and the patch written from here (Build patch).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- what waits in the pool -------------------------------------------------------- */

  async refreshPending(){
    if(!this.canEdit()) return [];
    this._hist=null;
    // The revision is read first: an edit that lands between the two reads then leaves the
    // stored revision behind the queue's, and the next poll fetches the list again, instead
    // of a stale list passing for the current one.
    let rv=null;
    if(this.links().editRevision){ try{ rv=await this.ask('editRevision', {}); }catch(_){ } }
    const seq=this._pendSeq=(this._pendSeq||0)+1;
    let list=[];
    try{ list=await this.ask('editPending', {}); }catch(_){ return []; }
    if(seq!==this._pendSeq) return list;   // a newer refresh is on its way; it draws
    this.edited=new Set(list.filter(p=>p.tag).map(p=>p.tag+':'+String(p.id).toLowerCase()));
    this.made=list.filter(p=>p.made && p.tag);
    const cellsBefore=[...this.editedCells].sort().join('|');
    this.editedCells=new Set(list.filter(p=>p.ref||p.new).map(p=>String((p.ref||p.new).cell).toLowerCase()));
    // A cell's own record and its path grid are edits to that cell too (Modified only).
    for(const p of list){
      if((p.tag==='CELL' || p.tag==='PGRD') && p.id!=null) this.editedCells.add(String(p.id).toLowerCase());
    }
    if(this.el && this.allTabs().length) this.fillTabs();
    const cellsChanged=cellsBefore!==[...this.editedCells].sort().join('|');
    this.setLive(list);
    // The cells the patch makes are in the Cell View too (with their reference counts, from
    // the new references `setLive` has just read): redrawn when they, or their counts, moved.
    const cellSig=JSON.stringify(this.pendingCells().map(c=>[c.kind, c.name, c.x, c.y, c.refs]));
    const cellsMoved=cellSig!==this._pendCellSig; this._pendCellSig=cellSig;
    if(this.el && this.cells && (cellsChanged || cellsMoved)) this.drawCells();
    if(this.el && cellsMoved && this.cellSel && this.pendingCell(this.cellSel)) this.loadRefs(this.cellSel);
    this._pendN=list.length;
    const b=document.getElementById('edPendBtn');
    if(b) b.textContent=list.length? 'Pending ('+list.length+')' : 'Pending';
    if(this.el) this.drawRows();
    if(this.pend && !this.pend.hidden) this.drawPending(list);
    // The revision this list is of, so the poll does not read it again (and the
    // toolbar's Undo / Redo know what there is).
    if(rv){
      this._rev=rv.rev; this._hist={undo:rv.undo|0, redo:rv.redo|0};
      if(typeof WgUI==='object') WgUI.refresh();
    }
    // The Object Window's category columns are worked out from the queue (a queued Level 7
    // shows as 7): they are read again whenever the queue has moved.
    const firstRead=this._colsRev===undefined;
    if(!rv || rv.rev!==this._colsRev){
      this._colsRev=rv? rv.rev : null;
      if(!firstRead && this.el && this.allTabs().length) this.refreshColumns();
    }
    return list;
  },

  /** The camera as a place for the player: `{position:{x,y,z}, rotation}` - the eye in world
   *  coordinates and the turn about Z in radians (the page's own unit), as a record's rotation
   *  and OpenMW's zrot count it: clockwise from north, so the view along +Y is 0. Null with no
   *  camera. */
  cameraPose(){
    const R=App.R, c=R && R.cam;
    if(!c || !isFinite(c.tx) || !isFinite(c.az)) return null;
    const o=(App._scene && App._scene.origin) || [0,0], e=R._eye? R._eye() : [c.tx, c.ty, c.tz];
    const TAU=Math.PI*2;
    // The eye looks toward the pivot, along -(cos az, sin az).
    const rot=((Math.atan2(-Math.cos(c.az), -Math.sin(c.az))%TAU)+TAU)%TAU;
    return {position:{x:e[0]+o[0], y:e[1]+o[1], z:e[2]}, rotation:rot};
  },

  /** Test in OpenMW (`editTestRun`): the pool written to a scratch plugin (the pool kept)
   *  and OpenMW started on it past its menu, in the cell on screen. What the build and the
   *  game print goes to Messages as it comes; OpenMW not found, it asks where it is
   *  (remembered). `exe`: the executable or its folder, as typed. */
  async testRun(exe, pose, note){
    // `note` (the MCP server's, 94_wg_mcp.js): told once, when the game has started or the test
    // cannot start; with it OpenMW is never asked for (the server's dry run said it is not found).
    let told=false;
    const tell=ev=>{ if(note && !told){ told=true; note(ev); } };
    if(this._testing){ tell({error:'OpenMW is running a test already - close it first'}); return toast('OpenMW is running a test already - close it first','warn',3000); }
    const c=this.currentCell();
    // `pose` (cameraPose): the player is put where the camera is, facing as it faces.
    const body=Object.assign({}, c? {cell:c.key} : {}, exe? {exe} : {}, pose? {position:pose.position, rotation:pose.rotation} : {});
    let job;
    try{ job=(await this.ask('editTestRun', body)).job; }
    catch(e){
      const msg=String(e.message||e).replace(/^Wraithguard answered 400:\s*/,'');
      if(/^needExe: /.test(msg) && !note){
        const path=await WgUI.askText(msg.slice(9), exe||'', 'openmw.exe, or the folder it is in');
        return path? this.testRun(path, pose) : null;
      }
      tell({error:msg});
      toast(msg,'err',6000);
      return null;
    }
    const log=(m, k)=>{ if(typeof WgLog==='object') WgLog.add(m, k||'info'); };
    this._testing=true;
    toast('Writing the test plugin…','info',2500);
    let seen=0, st=null, started=false;
    try{
      for(let i=0;;i++){
        await new Promise(r=>setTimeout(r, started? 1000 : (i<10? 150 : 400)));
        try{ st=await this.ask('editBuildStatus', {job, from:seen}); }
        catch(e){ log('Test in OpenMW: '+String(e.message||e), 'err'); tell({error:String(e.message||e)}); break; }
        for(const l of st.lines||[]) log((started? 'OpenMW: ' : 'Test plugin: ')+l);
        seen=typeof st.total==='number'? st.total : seen+(st.lines||[]).length;
        if(!started && st.result && st.result.pid){
          started=true;
          tell({started:true, pid:st.result.pid, records:st.result.records, output:st.result.output||null, note:st.result.note||''});
          toast('OpenMW started'+(c? ' in '+c.label : '')+(pose? ' at the camera' : '')+', the pool as '+st.result.records+' record'+(st.result.records===1? '' : 's')+' - what it prints is in Messages','ok',6000);
        }
        if(st.state!=='running') break;
      }
    }finally{ this._testing=false; }
    if(st && st.state==='failed'){ tell({error:'The test did not start: '+st.error}); toast('The test did not start: '+st.error,'err',8000); }
    else if(st && st.state==='done'){
      const code=st.result && st.result.exit;
      toast('OpenMW closed'+(code? ' (exit code '+code+')' : ''), code? 'warn' : 'ok', 3000);
    }
    return st;
  },

  /** The verifier (`editVerify`): its findings over what the patch carries, in a table -
   *  level, check, record, field, what is wrong - filtered by check; double-click a row
   *  to open its record. */
  async showVerify(){
    if(!this.verEl){
      const d=document.createElement('div');
      d.id='edVerifyPanel'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Verify</b><span style="flex:1"></span>'+
        '<select id="edVerCheck" title="Only one check"><option value="">Every check</option></select> '+
        '<button class="btn sm" id="edVerRe" title="Check again">Check again</button> '+
        '<button class="btn dim ic" id="edVerX" title="Close">&#x2715;</button></div><div class="oribody" id="edVerBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edVerX').onclick=()=>{ d.hidden=true; };
      d.querySelector('#edVerRe').onclick=()=>this.showVerify();
      d.querySelector('#edVerCheck').onchange=()=>this.drawVerify();
      this.verEl=d;
    }
    const d=this.verEl, body=d.querySelector('#edVerBody');
    d.hidden=false;
    body.innerHTML='<div class="hint">Checking what the patch carries…</div>';
    try{
      this._verify=await this.ask('editVerify', {});
      const t=this._verify && this._verify.took;
      if(t && typeof WgLog==='object' && WgLog.add)
        WgLog.add('Verify: reading the load order '+(t.read_ms/1000).toFixed(1)+' s, waiting for the Editor '+(t.lock_ms/1000).toFixed(1)+' s, checking '+(t.check_ms/1000).toFixed(1)+' s'+(t.parts?' (reading: waited '+(t.parts.wait_ms/1000).toFixed(1)+' s, ids '+(t.parts.ids_ms/1000).toFixed(1)+' s, settings '+(t.parts.settings_ms/1000).toFixed(1)+' s, dialogue '+(t.parts.dialogue_ms/1000).toFixed(1)+' s'+(t.cache?'; cache '+t.cache.mb+' MB, dropped '+t.cache.drops+'x':'')+')':''), 'warn');
    }
    catch(e){ wgHint(body, String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''), 'edBad'); return null; }
    const sel=d.querySelector('#edVerCheck'), was=sel.value;
    const checks=[...new Set(this._verify.findings.map(f=>f.check))].sort();
    wgSet(sel, wgEl('option', {value:''}, 'Every check'), checks.map(c=>{
      const o=wgEl('option', null, c==null? '' : String(c));
      if(c===was){ o.selected=true; o.setAttribute('selected',''); }
      return o;
    }));
    this.drawVerify();
    return this._verify;
  },
  drawVerify(){
    const d=this.verEl, v=this._verify; if(!d || !v) return;
    const body=d.querySelector('#edVerBody'), only=d.querySelector('#edVerCheck').value;
    const rows=v.findings.filter(f=>!only || f.check===only);
    const errs=v.findings.filter(f=>f.level==='error').length;
    const notes=v.findings.filter(f=>f.level==='info').length;   // notes: what neither program objects to
    // A placed copy or a new record is not checked, so a patch of only those has none to check.
    const tx=x=>x==null? '' : String(x);   // what escHtml(x) showed: nothing for a missing value
    const headText=(v.checked? v.checked+' record'+(v.checked===1?'':'s')+' checked' : 'No edited records to check (placed copies and new records are not checked)')+': '+
      (v.findings.length? errs+' error'+(errs===1?'':'s')+', '+(v.findings.length-errs-notes)+' warning'+(v.findings.length-errs-notes===1?'':'s')+(notes? ', '+notes+' note'+(notes===1?'':'s') : '') : 'nothing found');
    // A land border the patch opened can be mended: the cell takes its neighbour's border
    // (`editLandMend`).
    const torn=f=>f.tag==='LAND' && /^the border with /.test(String(f.message||''));
    const cells=[...new Set(v.findings.filter(torn).map(f=>f.id))];
    // The mend-all control sits inside the head line, last.
    const head=wgEl('div', {class:'hint'}, headText,
      cells.length>1 && [' ', wgEl('button', {class:'btn sm', id:'edVerMendAll', title:'Every cell with a torn border takes its neighbours\' border'}, 'Mend all borders ('+cells.length+')')]);
    wgSet(body, head, rows.length>0 &&
      wgEl('table', {class:'edVerTable'},
        wgEl('thead', null, wgEl('tr', null, wgEl('th'), wgEl('th', null, 'Check'), wgEl('th', null, 'Record'), wgEl('th', null, 'Field'), wgEl('th', null, 'What is wrong'))),
        wgEl('tbody', null, rows.map((f,i)=>wgEl('tr', {'data-i':i, class:tx(f.level), title:'Double-click: open '+tx(f.id)},
          wgEl('td', null, f.level==='error'? '✖' : f.level==='info'? 'ℹ' : '⚠'),
          wgEl('td', null, tx(f.check)),
          wgEl('td', null, f.tag===''? tx(f.id) : (this.NAMES[f.tag]||f.tag)+' '+f.id),   // a note on an archive has no record
          wgEl('td', null, tx(f.path)),
          wgEl('td', null, tx(f.message),
            torn(f) && [' ', wgEl('button', {class:'btn sm', 'data-mend':i, title:'This cell takes its neighbours\' border where the patch tore it'}, 'Mend')]))))));
    body.querySelectorAll('button[data-mend]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); this.mendLand([rows[+b.dataset.mend].id]); });
    const ma=body.querySelector('#edVerMendAll'); if(ma) ma.onclick=()=>this.mendLand(cells);
    body.querySelectorAll('tr[data-i]').forEach(tr=>tr.ondblclick=()=>{
      const f=rows[+tr.dataset.i];
      if(f.tag==='') return;   // an archive's note: no record to open
      if(f.tag==='PGRD'){ toast('Path grid of '+f.id+': open its cell and use Path grid mode','info',4000); return; }
      if(f.tag==='INFO') return toast('A dialogue response: open its topic in the Dialogue window','info',4000);
      this.showEntry(f.tag, f.id);
    });
    const b=document.getElementById('edVerifyBtn');
    if(b){ b.classList.toggle('badge', errs>0); b.dataset.n=errs? String(errs) : ''; }
  },

  /** Mends the land borders the patch tore in `cells` (`editLandMend`): each takes its
   *  neighbours' border. The Land view is drawn again and Verify runs again. */
  async mendLand(cells){
    let moved=0, left=0, clamped=0;
    for(const cell of cells){
      try{ const r=await this.ask('editLandMend', {cell}); moved+=+r.mended||0; left+=+r.left||0; clamped+=+r.clamped||0; }
      catch(e){ toast(cell+': '+String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); }
    }
    toast(moved+' border vertex/vertices mended'+(left? '; '+left+' still apart (a step too steep to store): shape the edge by hand' : ''), left? 'warn' : 'ok', 6000);
    if(typeof WgLand==='object' && WgLand.sync) WgLand.sync();
    this.showVerify();
  },

  /** Test in OpenMW's launch setups (`editTestSetups`, kept by Wraithguard): `{setups,
   *  use}` - read, or changed by `change` (`{setups}` and/or `{use}`). */
  async testSetups(change){
    const r=await this.ask('editTestSetups', change||{});
    this._setups=r;
    return r;
  },

  /** The launch setups (OpenMW-CS's debug profiles): one at a time - its name, the content
   *  files loaded before the test plugin (one per line, from the load order's data
   *  folders), and console commands run once the game is in the cell. `pick`: the one to
   *  show first. */
  async showSetups(pick){
    let r;
    try{ r=await this.testSetups(); }
    catch(e){ return toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); }
    if(!this.setupsEl){
      const d=document.createElement('div');
      d.id='edSetupsPanel'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Launch setups</b><span style="flex:1"></span>'+
        '<button class="btn dim ic" id="edSetX" title="Close">&#x2715;</button></div><div class="oribody" id="edSetBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edSetX').onclick=()=>{ d.hidden=true; };
      this.setupsEl=d;
    }
    const d=this.setupsEl, body=d.querySelector('#edSetBody');
    d.hidden=false;
    const names=Object.keys(r.setups).sort();
    let cur=pick!=null? pick : (r.use || names[0] || '');
    const draw=()=>{
      const s=r.setups[cur]||{content:[], script:''};
      // A textarea's text as markup made it: line breaks are LF, and one leading LF is dropped.
      const ta=x=>String(x).replace(/\r\n?/g,'\n').replace(/^\n/,'');
      const sels=(o,on)=>{ if(on){ o.selected=true; o.setAttribute('selected',''); } return o; };
      const nameIn=wgEl('input', {id:'edSetName', value:cur, placeholder:'e.g. With my test mods'});
      nameIn.setAttribute('value', cur);
      const useIn=wgEl('input', {type:'checkbox', id:'edSetUse', checked:!!(cur && r.use===cur)});
      if(cur && r.use===cur) useIn.setAttribute('checked','');
      wgSet(body,
        wgEl('div', {class:'orirow'}, wgEl('span', {class:'k'}, 'Setup'), wgEl('span', {class:'v'},
          wgEl('select', {id:'edSetPick'},
            names.map(n=>sels(wgEl('option', null, n), n===cur)),
            sels(wgEl('option', {value:''}, 'New setup…'), cur==='')))),
        wgEl('div', {class:'orirow'}, wgEl('span', {class:'k'}, 'Name'), wgEl('span', {class:'v'}, nameIn)),
        wgEl('div', {class:'orirow'}, wgEl('span', {class:'k', title:'Loaded before the test plugin, in this order; from the load order\'s data folders'}, 'Content files'),
          wgEl('span', {class:'v'}, wgEl('textarea', {id:'edSetContent', rows:'4', placeholder:'One plugin per line, e.g. Test Helpers.esp'}, ta(s.content.join('\n'))))),
        wgEl('div', {class:'orirow'}, wgEl('span', {class:'k', title:'Console commands, one per line, run once the game is in the cell'}, 'Start script'),
          wgEl('span', {class:'v'}, wgEl('textarea', {id:'edSetScript', rows:'4', placeholder:'e.g. tgm\nplayer->additem gold_001 1000'}, ta(s.script)))),
        wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'},
          wgEl('label', {class:'from'}, useIn, ' Test in OpenMW uses it'), ' ',
          wgEl('button', {class:'btn sm', id:'edSetSave'}, 'Save'), ' ',
          !!cur && wgEl('button', {class:'btn sm dim', id:'edSetDel'}, 'Delete'))));
      body.querySelector('#edSetPick').onchange=e=>{ cur=e.target.value; draw(); };
      body.querySelector('#edSetSave').onclick=async()=>{
        const name=body.querySelector('#edSetName').value.trim();
        if(!name) return toast('A launch setup needs a name','warn',2500);
        const setups=Object.assign({}, r.setups);
        if(cur && cur!==name) delete setups[cur];
        setups[name]={content:body.querySelector('#edSetContent').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
                      script:body.querySelector('#edSetScript').value};
        const use=body.querySelector('#edSetUse').checked? name : (r.use===cur || r.use===name? '' : r.use);
        try{ r=await this.testSetups({setups, use}); }
        catch(e){ return toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); }
        names.splice(0, names.length, ...Object.keys(r.setups).sort());
        cur=name; draw();
        toast('Launch setup '+name+' saved','ok',2000);
      };
      const del=body.querySelector('#edSetDel');
      if(del) del.onclick=async()=>{
        const setups=Object.assign({}, r.setups); delete setups[cur];
        try{ r=await this.testSetups({setups, use:r.use===cur? '' : r.use}); }
        catch(e){ return toast(String(e.message||e),'err',5000); }
        names.splice(0, names.length, ...Object.keys(r.setups).sort());
        cur=names[0]||''; draw();
      };
    };
    draw();
    return r;
  },

  /** The pool kept in step with Wraithguard: `editRevision` asked every POLL_MS while
   *  the Editor is open and the page visible; when it moved - the Patch Builder, an
   *  undo, anything not this page - the lists and every open view are read again. */
  POLL_MS:1500,
  startPoll(){
    if(this._poll || !this.links().editRevision) return;
    this._poll=setInterval(()=>this.pollPool(), this.POLL_MS);
  },
  stopPoll(){ clearInterval(this._poll); this._poll=0; },
  async pollPool(){
    if(!this.on || document.hidden || this._polling) return;
    this._polling=true;
    try{
      const r=await this.ask('editRevision', {});
      const hist={undo:r.undo|0, redo:r.redo|0};
      if(this._rev!=null && r.rev!==this._rev){
        await this.refreshPending();
        await this.rereadViews(false);
        // The Land view's ground follows the patch too (an undo of a stroke, say).
        if(typeof WgLand==='object') WgLand.sync();
      }
      this._rev=r.rev; this._hist=hist;
      if(typeof WgUI==='object') WgUI.refresh();
    }catch(_){ }
    finally{ this._polling=false; }
  },

  async showPending(){
    if(!this.pend){
      const d=document.createElement('div');
      d.id='edPend'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Pending changes</b><span style="flex:1"></span>'+
        '<button class="btn dim ic" id="edPendX" title="Close">&#x2715;</button></div><div class="oribody" id="edPendBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edPendX').onclick=()=>{ d.hidden=true; };
      this.pend=d;
    }
    this.pend.hidden=false;
    if(!this.canEdit()){
      this.pend.querySelector('#edPendBody').innerHTML='<div class="hint">Editing needs the Editor open on an OpenMW setup (see Messages).</div>';
      return;
    }
    this.drawPending(await this.refreshPending());
  },

  drawPending(list){
    const body=this.pend && this.pend.querySelector('#edPendBody'); if(!body) return;
    const tx=x=>x==null? '' : String(x);   // what escHtml(x) showed: nothing for a missing value
    const kids=[wgEl('div', {class:'hint'}, 'Wraithguard\'s patch pool: these changes and the conflict viewer\'s choices, written together from its Patch Builder. '+
      'Saved as you go - a crash loses none of them.')];
    if(!list.length) kids.push(wgEl('div', {class:'hint'}, 'Nothing waiting.'));
    for(const p of list){
      kids.push(wgEl('div', {class:'orisec'}, (this.NAMES[p.tag]||p.tag||p.type)+' - '+p.id));
      if(p.whole) kids.push(wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'}, 'the whole record from '+p.whole)));
      for(const c of p.changes.filter(c=>!(p.new && c.value==null)))
        kids.push(wgEl('div', {class:'orirow'}, wgEl('span', {class:'k'}, tx(c.path)), wgEl('span', {class:'v'},
          tx('value' in c? JSON.stringify(c.value) : 'from '+c.plugin))));
      const open=attrs=>wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'}, wgEl('button', Object.assign({class:'btn sm'}, attrs), 'Open')));
      if(p.tag) kids.push(open({'data-open':tx(p.tag), 'data-id':tx(p.id)}));
      else if(p.ref) kids.push(open({'data-ref':JSON.stringify(p.ref)}));
      else if(p.new) kids.push(open({'data-ref':JSON.stringify({cell:p.new.cell, uid:p.new.uid})}));
    }
    kids.push(wgEl('div', {class:'orirow', style:'margin-top:8px'}, wgEl('span', {class:'v'},
      wgEl('button', {class:'btn sm pri', id:'edBuildHere', title:'Write the patch from here: where it goes, Append or Replace, and the build\'s report'}, 'Build patch…'))));
    wgSet(body, kids);
    body.querySelector('#edBuildHere').onclick=()=>this.showBuild();
    body.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>this.openRecord(b.dataset.open, b.dataset.id, null));
    body.querySelectorAll('[data-ref]').forEach(b=>b.onclick=()=>this.openRef(JSON.parse(b.dataset.ref)));
  },

  /* ---- the patch, written from here ---------------------------------------------------- */

  /** "Build patch": the Patch Builder's sister in the viewer. What the pool carries (each
   *  entry openable, and droppable when the editor made it), where the patch goes (a data
   *  folder, the last patch, or anywhere through the system's dialog), Append or Replace
   *  when the file is there, and the build itself with its report as it goes. Wraithguard
   *  writes it (`editBuild`), exactly as its own Patch Builder does, and the pool is
   *  cleared once it is written. */
  async showBuild(){
    if(!this.bld){
      const d=document.createElement('div');
      d.id='edBuild'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Build patch</b><span style="flex:1"></span>'+
        '<button class="btn dim ic" id="edBuildX" title="Close">&#x2715;</button></div><div class="oribody" id="edBuildBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edBuildX').onclick=()=>{ d.hidden=true; };
      this.bld=d;
    }
    this.bld.hidden=false;
    const body=this.bld.querySelector('#edBuildBody');
    if(!this.canEdit() || !this.links().editBuild){
      body.innerHTML='<div class="hint">Writing the patch needs the Editor open on an OpenMW setup (see Messages).</div>';
      return null;
    }
    body.innerHTML='<div class="hint">Reading the pool…</div>';
    let info, list;
    try{ [info, list]=await Promise.all([this.ask('editBuildInfo', {}), this.refreshPending()]); }
    catch(e){ wgHint(body, String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''), null); return null; }
    this._buildInfo=info;
    this.drawBuild(info, list||[]);
    return info;
  },

  drawBuild(info, list){
    const body=this.bld && this.bld.querySelector('#edBuildBody'); if(!body) return;
    const S=info.summary||{};
    const parts=[[S.whole,'whole record','whole records'],[S.merged,'record changed field by field','records changed field by field'],
                 [S.new_records,'new record','new records'],[S.refs,'placed object changed','placed objects changed'],
                 [S.new_refs,'new placed object','new placed objects']].filter(([n])=>n);
    const hint=wgEl('div', {class:'hint'}, S.records? [wgEl('b', null, S.records),
      ' record'+(S.records===1?'':'s')+' to write: '+parts.map(([n,one,many])=>n+' '+(n===1? one : many)).join(', ')+'.']
      : 'Nothing is waiting in the pool: change a record or place an object first.');
    // What it carries.
    const rows=list.map((p,i)=>{
      const what=p.new? 'New placed object' : p.ref? 'Placed object' : (this.NAMES[p.tag]||p.tag||p.type);
      const id=p.new? (p.new.id||p.id) : p.ref? p.id+' ('+p.ref.origin+':'+p.ref.refr+')' : p.id;
      const how=p.whole? 'whole, from '+p.whole : p.made? 'made by the patch' : (p.changes||[]).length+' change'+((p.changes||[]).length===1?'':'s')
        +(p.missing? ' - no plugin has it now' : '');
      // Changes to a record its plugin no longer has (it left the load order, or was written
      // again without it): the patch cannot write them.
      const warn=p.missing? {style:'color:var(--warn,#e3b341)', title:'The plugin these changes were made in has left the load order, or was written again without this record: the patch cannot write them. Delete them, or put that plugin back.'} : null;
      const drop=this.canDrop(p);
      return wgEl('tr', {'data-i':i, class:this._bSel && this._bSel.has(this.pendKey(p))? 'sel' : null},
        wgEl('td', null, what), wgEl('td', {class:'edWrapCell'}, id), wgEl('td', Object.assign({class:'from'}, warn), how),
        wgEl('td', null, wgEl('button', {class:'btn dim ic', 'data-bopen':i, title:'Open it'}, '✎'),
          drop && wgEl('button', {class:'btn dim ic', 'data-bdrop':i, title:'Take it out of the patch (its changes are dropped)'}, '✕')));
    });
    const sec=[{key:'carries', title:'What it carries', n:list.length,
      kids:list.length? [wgEl('div', {class:'edBuildList', tabindex:'0', title:'Click to select (Ctrl+click: several, Shift+click: a run); Delete takes the selected out of the patch'},
          wgEl('table', {class:'edT'}, wgEl('tbody', null, rows))),
        wgEl('div', {class:'wgBtns'},
          wgEl('button', {class:'btn sm', id:'edBuildDel', disabled:true, title:'Take the selected out of the patch: their changes are dropped (Delete)'}, '✕ Delete selected'),
          wgEl('button', {class:'btn dim sm', id:'edBuildAll', title:'Select everything in the list (Ctrl+A)'}, 'Select all'))]
        : wgEl('div', {class:'hint'}, 'Nothing yet.')}];
    // Where it goes.
    const picks=[];
    if(info.last) picks.push(['The last patch', info.last]);
    for(const f of info.folders||[]) picks.push([f, f.replace(/[\\/]+$/,'')+(f.includes('\\')? '\\' : '/')+info.defaultName]);
    // The plugin being edited (the active file), from the load order as the setup has it.
    const plugs=this._edPlugins||[], active=this.activePlugin();
    const activePath=(plugs.find(p=>String(p[0]).toLowerCase()===active.toLowerCase())||[])[1]||'';
    sec.push({key:'where', title:'Where it goes', kids:[
      plugs.length>0 && wgEl('div', {class:'orirow'},
        wgEl('span', {class:'k', title:'The plugin the Editor edits, as the Construction Set has an active file: it is read last, so a record is edited as this plugin has it, and Build patch writes the pool into it in place (a backup is kept). None: the pool makes a new patch'}, 'Edit a plugin'),
        wgEl('span', {class:'v'}, wgEl('select', {class:'fld', id:'edBuildActive'},
          wgEl('option', {value:''}, '(none: a new patch)'),
          plugs.map(p=>wgEl('option', {value:p[0], selected:String(p[0]).toLowerCase()===active.toLowerCase()}, p[0]))))),
      wgEl('div', {class:'edVec'},
        wgEl('input', {class:'fld', id:'edBuildPath', spellcheck:'false', placeholder:'The patch file, folder and all', value:this._buildPath||activePath||info.suggested||'', title:'The plugin the patch is written as. Load it last'}),
        wgEl('button', {class:'btn sm', id:'edBuildBrowse', title:'Choose the file with the system\'s dialog'}, 'Browse…')),
      picks.length>0 && wgEl('div', {class:'edChips'}, picks.slice(0,8).map(([label, path])=>
        wgEl('button', {class:'btn dim sm', 'data-bpath':path, title:path}, label.length>46? '…'+label.slice(-45) : label))),
      wgEl('div', {id:'edBuildState', class:'hint'}),
      wgEl('div', {id:'edBuildMode', hidden:true},
        wgEl('label', {title:'Keep what the file already carries and add the pool on top: one patch built over several sessions'},
          wgEl('input', {type:'radio', name:'edBuildMode', value:'append', checked:true}), ' Append'), ' ',
        wgEl('label', {title:'Throw away what the file carries and write only the pool'},
          wgEl('input', {type:'radio', name:'edBuildMode', value:'replace'}), ' Replace'), ' ',
        wgEl('label', {id:'edBuildInPlace', hidden:true, title:'Write the pool into this plugin of the load order, as the Construction Set saves its active file: a record the pool changes takes its own record\'s place, a new one is added, and every other record stays byte for byte as it is. The plugin as it was is kept beside it (name.preedit.bak; the Tools page\'s Backups puts it back)'},
          wgEl('input', {type:'radio', name:'edBuildMode', value:'inplace'}), ' Edit it in place')),
      wgEl('div', {},
        wgEl('label', {title:'List every plugin loaded before the patch\'s last master as a master too. Without the Morrowind Code Patch, the game finds a reference the patch changes by its master\'s place in this list ANDed with that master\'s place in the load order, and a gap between the masters can make it change another plugin\'s object. Costs: the patch then needs those plugins too. Not for a plugin edited in place'},
          wgEl('input', {type:'checkbox', id:'edBuildFill', checked:!!this._buildFill}), ' Declare the plugins in between as masters'))]});
    sec.push({key:'report', title:'Report', kids:wgEl('pre', {id:'edBuildLog', class:'edLog'}, 'Nothing written yet.')});
    wgSet(body, hint, WgUI.sectionsEl('BUILD', sec),
      wgEl('div', {class:'hint'}, 'Your mods are not changed: the patch is one new plugin. Load it last, and back up your saves.'),
      wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'},
        wgEl('button', {class:'btn pri', id:'edBuildGo', disabled:!S.records, title:'Write the patch where it says'}, 'Write the patch'), ' ',
        wgEl('button', {class:'btn sm', id:'edBuildRefresh', title:'Read the pool again'}, 'Refresh'))),
      wgEl('div', {id:'edBuildDone'}));
    WgUI.wireSections(body);
    const path=body.querySelector('#edBuildPath');
    const act=body.querySelector('#edBuildActive');
    if(act) act.onchange=()=>this.setActivePlugin(act.value);
    const check=async()=>{
      this._buildPath=path.value.trim();
      const st=body.querySelector('#edBuildState'), mode=body.querySelector('#edBuildMode');
      mode.hidden=true; path.classList.remove('bad');
      if(!this._buildPath){ st.textContent=''; return null; }
      try{
        const c=await this.ask('editBuildCheck', {path:this._buildPath});
        mode.hidden=!c.exists;
        // One of the load order's own plugins can be edited in place, and that is the choice
        // offered first for it: Append writes the whole file again through the reader.
        const own=!!(c.exists && c.inOrder), ip=body.querySelector('#edBuildInPlace');
        if(ip){
          ip.hidden=!own;
          if(own!==this._buildOwn){ const pick=body.querySelector('input[name="edBuildMode"][value="'+(own? 'inplace' : 'append')+'"]'); if(pick) pick.checked=true; }
          else if(!own){ const cur=body.querySelector('input[name="edBuildMode"]:checked'); if(cur && cur.value==='inplace') body.querySelector('input[name="edBuildMode"][value="append"]').checked=true; }
          this._buildOwn=own;
        }
        st.textContent= c.exists? (own? 'This is a plugin of the load order: edit it in place (its other records stay as they are, and a backup is kept), append the pool to it, or replace it.'
            : 'This file is there already: append the pool to it, or replace it.')
          : 'A new file.'+(c.inOrder? ' A plugin of this name is in the load order.' : '');
        this._buildExists=!!c.exists;
        return c;
      }catch(e){ path.classList.add('bad'); st.textContent=String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''); return null; }
    };
    path.onchange=check;
    path.onkeydown=e=>{ if(e.key==='Enter') path.blur(); e.stopPropagation(); };
    body.querySelectorAll('[data-bpath]').forEach(b=>b.onclick=()=>{ path.value=b.dataset.bpath; check(); });
    body.querySelector('#edBuildBrowse').onclick=async()=>{
      let p=null;
      try{ p=await Engine.pick('save', {defaultPath:path.value||info.suggested||info.defaultName, filters:[{name:'Morrowind plugin', extensions:['esp']},{name:'OpenMW addon', extensions:['omwaddon']}]}); }
      catch(e){ toast(String(e.message||e),'err',4000); }
      if(p){ path.value=String(p); check(); }
    };
    body.querySelector('#edBuildRefresh').onclick=()=>this.showBuild();
    body.querySelector('#edBuildGo').onclick=()=>this.build();
    body.querySelectorAll('[data-bopen]').forEach(b=>b.onclick=()=>{
      const p=list[+b.dataset.bopen];
      if(p.new) this.openRef({cell:p.new.cell, uid:p.new.uid});
      else if(p.ref) this.openRef(p.ref);
      else if(p.tag) this.openRecord(p.tag, p.id, null);
    });
    body.querySelectorAll('[data-bdrop]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); this.dropPending([list[+b.dataset.bdrop]]); });
    // Selecting rows: click, Ctrl+click, Shift+click; Delete (or the button) drops them.
    this._bSel=new Set([...(this._bSel||[])].filter(k=>list.some(p=>this.pendKey(p)===k)));
    this._bList=list;
    const box=body.querySelector('.edBuildList'), delBtn=body.querySelector('#edBuildDel');
    const paint=()=>{
      body.querySelectorAll('tr[data-i]').forEach(tr=>tr.classList.toggle('sel', this._bSel.has(this.pendKey(list[+tr.dataset.i]))));
      const n=[...this._bSel].length;
      if(delBtn){ delBtn.disabled=!n; delBtn.textContent='✕ Delete selected'+(n? ' ('+n+')' : ''); }
    };
    body.querySelectorAll('tr[data-i]').forEach(tr=>{
      tr.onclick=e=>{
        if(e.target.closest('button')) return;
        const i=+tr.dataset.i, k=this.pendKey(list[i]);
        if(e.shiftKey && this._bAnchor!=null){
          const [a,b]=[Math.min(this._bAnchor,i), Math.max(this._bAnchor,i)];
          if(!(e.ctrlKey||e.metaKey)) this._bSel.clear();
          for(let j=a;j<=b;j++) this._bSel.add(this.pendKey(list[j]));
        }else if(e.ctrlKey||e.metaKey){
          if(this._bSel.has(k)) this._bSel.delete(k); else this._bSel.add(k);
          this._bAnchor=i;
        }else{ this._bSel=new Set([k]); this._bAnchor=i; }
        paint();
        if(box) box.focus({preventScroll:true});
      };
      tr.ondblclick=()=>{ const b=tr.querySelector('[data-bopen]'); if(b) b.click(); };
    });
    if(delBtn) delBtn.onclick=()=>this.dropSelectedPending();
    const all=body.querySelector('#edBuildAll');
    if(all) all.onclick=()=>{ this._bSel=new Set(list.map(p=>this.pendKey(p))); paint(); if(box) box.focus({preventScroll:true}); };
    paint();
    check();
  },

  /** A pool entry's identity across redraws. */
  pendKey(p){
    if(p.new) return 'new:'+p.new.cell+':'+p.new.uid;
    if(p.ref) return 'ref:'+String(p.ref.cell||'')+':'+p.ref.origin+':'+p.ref.refr;
    return 'rec:'+(p.tag||p.type)+':'+String(p.id).toLowerCase();
  },
  canDrop(p){ return !!(p.tag || p.ref || p.new); },

  /** Takes entries out of the pool (a record's changes or whole copy, a placed object's
   *  changes, a new placed object), then reads the pool again. */
  async dropPending(items){
    items=(items||[]).filter(p=>p && this.canDrop(p));
    if(!items.length) return 0;
    let n=0;
    for(const p of items){
      try{
        if(p.new) await this.ask('editNewRemove', {cell:p.new.cell, uid:p.new.uid});
        else if(p.ref) await this.ask('editRefRevert', this.refBody(p.ref));
        else await this.ask('editRevert', {tag:p.tag, id:p.id});
        n++;
        if(this._bSel) this._bSel.delete(this.pendKey(p));
      // One that cannot be taken out is said, and the rest still go (Static: an error must
      // not stop the pool being cleared).
      }catch(e){ toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); }
    }
    if(n>1) toast(n+' taken out of the patch','ok',2000);
    // Land taken out: the drawn ground goes back to the load order's at once.
    if(n && typeof WgLand==='object') WgLand.sync();
    await this.showBuild();
    return n;
  },
  dropSelectedPending(){
    const list=this._bList||[], sel=this._bSel||new Set();
    const items=list.filter(p=>sel.has(this.pendKey(p)));
    if(!items.length){ toast('Select what to take out first (click a row)','warn',2000); return; }
    return this.dropPending(items);
  },

  /** Writes the patch where the panel says, and follows the build to its end. */
  async build(){
    const body=this.bld && this.bld.querySelector('#edBuildBody');
    if(!body) return null;
    const path=body.querySelector('#edBuildPath').value.trim();
    const c=await this.ask('editBuildCheck', {path}).catch(e=>{ toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); return null; });
    if(!c) return null;
    const chosen=body.querySelector('input[name="edBuildMode"]:checked');
    const mode=c.exists? (chosen? chosen.value : 'append') : 'new';
    const go=body.querySelector('#edBuildGo'), log=body.querySelector('#edBuildLog'), done=body.querySelector('#edBuildDone');
    const rep=body.querySelector('details[data-sec="BUILD:report"]'); if(rep) rep.open=true;
    go.disabled=true; go.textContent='Writing…'; log.textContent=''; done.innerHTML='';
    let job;
    const fill=body.querySelector('#edBuildFill'); this._buildFill=!!(fill && fill.checked);
    try{ job=(await this.ask('editBuild', {path, mode, fillMasters:this._buildFill})).job; }
    catch(e){
      go.disabled=false; go.textContent='Write the patch';
      log.textContent=String(e.message||e).replace(/^Wraithguard answered 400:\s*/,'');
      return null;
    }
    let seen=0, st=null;
    for(let i=0;i<3600;i++){
      await new Promise(r=>setTimeout(r, i<10? 150 : 400));
      try{ st=await this.ask('editBuildStatus', {job, from:seen}); }
      catch(e){ log.textContent+='\n'+String(e.message||e); break; }
      if(st.lines && st.lines.length){ log.textContent+=(log.textContent? '\n' : '')+st.lines.join('\n'); seen=st.total; log.scrollTop=log.scrollHeight; }
      if(st.state!=='running') break;
    }
    go.textContent='Write the patch';
    if(!st || st.state!=='done'){
      go.disabled=false;
      const msg=st && st.error? st.error : 'The build did not finish';
      wgHint(done, msg, 'edBad');
      toast('The patch was not written: '+msg,'err',8000);
      return st;
    }
    const r=st.result;
    wgSet(done,
      wgEl('div', {class:'hint edGood'}, wgLines(r.note==null? '' : r.note)),
      wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'},
        wgEl('button', {class:'btn sm', id:'edBuildPreview', title:'A new Cell Preview with the patch loaded last, on the cells it changes'}, 'Preview it in a new Cell Preview'), ' ',
        wgEl('button', {class:'btn sm', id:'edBuildCopy', title:'The patch\'s path, to the clipboard'}, 'Copy the path'),
        !!r.backup && [' ', wgEl('button', {class:'btn sm', id:'edBuildReload', title:'The viewer still draws the plugin as it was read: read the load order again, with the plugin as it is now (as long as a first load)'}, 'Read the load order again')])));
    const again=done.querySelector('#edBuildReload');
    if(again) again.onclick=async()=>{
      const cfg=String((window.__WG_VIEW__||{}).cfg||'');
      if(!cfg || typeof openInstall!=='function') return toast('The load order is read again from Setup','warn',4000);
      again.disabled=true;
      try{ const sp=setupSpec(cfg); await reopenInstall(sp.kind, sp.path, sp.profile, null); }catch(e){ toast(String(e.message||e),'err',6000); }
    };
    done.querySelector('#edBuildPreview').onclick=async()=>{
      try{ await Engine.call('editor_preview_patch', {cfg:String((window.__WG_VIEW__||{}).cfg||''), path:r.output}); toast('Opening a Cell Preview with the patch','ok',3000); }
      catch(e){ toast(String(e.message||e),'err',5000); }
    };
    done.querySelector('#edBuildCopy').onclick=async()=>{ try{ await navigator.clipboard.writeText(r.output); toast('Copied','ok',1500); }catch(_){ } };
    toast(r.records+' record'+(r.records===1?'':'s')+' written to '+String(r.output).split(/[\\/]/).pop(),'ok',6000);
    this._buildPath=r.output;
    await this.refreshPending();
    return st;
  },
});
