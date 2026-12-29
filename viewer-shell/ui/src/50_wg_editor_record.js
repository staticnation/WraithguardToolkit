/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the record dialog: a record's fields (its CS form, 53_wg_record_forms.js, around them), lists, renaming, and every change sent to the pool.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- the record dialog ------------------------------------------------------------ */

  /** The inspector's "Edit record" (and F2): the clicked object's base record. */
  decorateOri(body, r){
    if(!this.on || !body || !r) return;
    const defs=r.definedIn||[];
    const tag=defs.length? defs[defs.length-1].tag : '';
    if(!tag || !r.id) return;
    const ref=(r.refCell && r.createdBy && r.refIndex!=null)
      ? {cell:r.refCell, origin:r.createdBy, refr:r.refIndex|0, plugins:r.cellPlugins||null} : null;
    const row=wgEl('div',{class:'orirow'},wgEl('span',{class:'k'}),wgEl('span',{class:'v'},
      wgEl('button',{class:'btn sm',id:'edOriEdit',title:'This object\'s base record in the editor (F2)'},'Edit record'),
      ref? [' ',wgEl('button',{class:'btn sm',id:'edOriRef',title:'This placed object: where it stands, its owner, lock and the rest (F3)'},'Edit reference')] : null));
    body.insertBefore(row, body.firstChild);
    row.querySelector('#edOriEdit').onclick=()=>this.openRecord(tag, r.id, defs.map(d=>d.plugin));
    if(ref) row.querySelector('#edOriRef').onclick=()=>this.openRef(ref);
    this._oriRecord={tag, id:r.id, plugins:defs.map(d=>d.plugin)};
    this._oriRef=ref;
    this._sel=ref? {hit:Ori._hit, ref} : null;
    this.syncSel();
  },

  /** The plugin being edited (the Construction Set's active file), by name; '' for none: the
   *  pool then makes a new patch. Kept between runs. */
  activePlugin(){ try{ return String(localStorage.getItem('wgEditorActive')||''); }catch(_){ return ''; } },
  /** The Editor's load order with the active plugin last, as the Construction Set loads its
   *  active file: a record is then edited as that plugin has it, whatever loads after it in
   *  the game. The setup's plugins (`[[name, path]]`) are kept for the Build panel. */
  withActiveLast(ed){
    this._edPlugins=ed.plugins.slice();
    const want=this.activePlugin().toLowerCase();
    const at=want? ed.plugins.findIndex(p=>String(p[0]).toLowerCase()===want) : -1;
    this._activeAt=at;
    if(at<0) return ed.plugins;
    const order=ed.plugins.slice(); const [mine]=order.splice(at, 1); order.push(mine);
    return order;
  },
  /** The journal's pool was made editing another plugin than the one chosen here: that one
   *  is chosen, and the Editor opens on its load order (once). With an empty pool the
   *  journal takes this side's choice. */
  async followPoolPlugin(){
    if(this._followed) return; this._followed=true;
    try{
      const mine=this.activePlugin();
      const r=await this.ask('editActive', {name:mine});
      if(!r.differs) return;
      try{ if(r.active) localStorage.setItem('wgEditorActive', r.active); else localStorage.removeItem('wgEditorActive'); }catch(_){ }
      this._native=null; this._ownLinks=null;
      await this.nativeLinks();
      toast('The pool was made editing '+(r.active||'a new patch')+': that is the plugin being edited','ok',5000);
    }catch(_){ }
  },

  /** Chooses the plugin to edit ('' for a new patch): the Editor opens again on the load
   *  order with it last. The pool is kept (the journal is the same). */
  async setActivePlugin(name){
    // The pool is made against the load order with its plugin last: one that holds changes
    // goes to another plugin only when asked.
    if(this.links().editActive){
      try{
        let r=await this.ask('editActive', {name});
        if(r.differs){
          const ok=await wgConfirm('The pool holds '+r.records+' change'+(r.records===1?'':'s')+' made editing '+(r.active||'a new patch')+'.\n\nKeep them and write them into '+(name||'a new patch')+' instead? Each was made from the record as '+(r.active||'the load order')+' had it.\n\nCancel leaves the choice as it was.', 'Edit a plugin');
          if(!ok){ if(this.bld && !this.bld.hidden) await this.showBuild(); return; }
          await this.ask('editActive', {name, force:true});
        }
      }catch(e){ toast(String(e.message||e),'err',5000); return; }
    }
    try{ if(name) localStorage.setItem('wgEditorActive', name); else localStorage.removeItem('wgEditorActive'); }catch(_){ }
    if(this._cols) this._cols={};
    this._native=null; this._ownLinks=null;
    await this.nativeLinks();
    this._buildPath='';
    await this.refreshPending();
    if(this.bld && !this.bld.hidden) await this.showBuild();
    toast(name? name+' is the plugin being edited: it is read last, and Build patch writes into it' : 'A new patch: the load order as it is','ok',4000);
    // The render window draws the load order as it was read: read again, with this plugin
    // last (or in its place again), it draws what the Editor edits. A big order is a minute.
    const cfg=String((window.__WG_VIEW__||{}).cfg||'');
    if(cfg && typeof openInstall==='function'
       && await wgConfirm('Read the load order again so the render window draws '+(name? name+' last, as the Editor reads it' : 'it as the game loads it')+'?\n\nOn a big load order this takes as long as a first load.', 'Edit a plugin')){
      try{ const sp=setupSpec(cfg); await reopenInstall(sp.kind, sp.path, sp.profile, null); }catch(e){ toast(String(e.message||e),'err',6000); }
    }
  },

  /** After the scene is drawn again: the selection follows its references to the new
   *  objects (or lets go of those no longer there), and stays lit. */
  reselect(){
    const R=App.R; if(!R || !this.on) return;
    this.takeWanted();   // the references a paste has just made, once they are drawn
    const byKey=new Map((R.pickables||[]).map(p=>[String(p.refKey||'').toLowerCase(), p]));
    this._group=this._group.filter(g=>byKey.has(String(g.hit.refKey||'').toLowerCase()));
    for(const g of this._group) g.hit=byKey.get(String(g.hit.refKey).toLowerCase());
    if(this._sel && this._sel.hit){
      const now=byKey.get(String(this._sel.hit.refKey||'').toLowerCase());
      if(now) this._sel.hit=now; else this._sel=null;
    }
    this.syncSel();
  },

  /** The cell on screen, as Wraithguard keys it: an interior's name, the exterior under
   *  the view's pivot as "(x, y)" - `{key, label}`, or null with nothing loaded. */
  currentCell(){
    const sc=App._scene, cells=(sc && sc.cells)||[];
    if(!cells.length) return null;
    const i=cells.find(c=>c.kind==='int');
    if(i) return {key:String(i.name), label:String(i.name)};
    const R=App.R, o=sc.origin||[0,0];
    let gx=cells[0].gx, gy=cells[0].gy;
    if(R && R.cam && typeof CELL==='number'){ gx=Math.floor((R.cam.tx+o[0])/CELL); gy=Math.floor((R.cam.ty+o[1])/CELL); }
    const c=cells.find(c=>c.gx===gx && c.gy===gy)||cells[0];
    return {key:'('+c.gx+', '+c.gy+')', label:(c.name? c.name+' ' : '')+'('+c.gx+', '+c.gy+')'};
  },

  /** "Make a copy as" for a whole interior (the Cell View's right-click). */
  async copyCell(name){
    const to=await WgUI.askText('Make a copy of '+name+' as', name+' copy', 'The new cell\'s name');
    if(to==null) return;
    try{
      const r=await this.ask('editDuplicateCell', {cell:name, newName:to});
      toast(r.cell+': '+r.refs+' reference'+(r.refs===1?'':'s')+(r.pathgrid? ' and its path grid' : '')+' queued in the patch. It is drawn once the patch is built and loaded','ok',7000);
      await this.refreshPending();
      this.revealCell('int:'+r.cell);   // in the Cell View, selected, wherever it sorts
    }catch(e){ toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000); }
  },

  /** What the renderer keeps lit as selected (`R.setSelection`): the objects picked
   *  together, else the one picked - whatever the hover highlight is doing. */
  syncSel(){
    const R=App.R; if(!R || !R.setSelection) return;
    if(!this.on){ R.setSelection(null); return; }
    R.setSelection(this._group.length? this._group.map(g=>g.hit) : (this._sel && this._sel.hit? [this._sel.hit] : null));
  },

  /** One Editor link. Any that takes 1.5 s or more is said in Messages with its name and the
   *  links that were still out when it began: the Editor answers one link at a time, so a
   *  slow one (a type's columns, a cell read) holds the others, and this names which. */
  async ask(link, body){
    const out=this._out||(this._out=new Map()), tok={}, t0=Date.now();
    const others=[...out.values()];
    out.set(tok, link);
    try{ return await this._ask(link, body); }
    finally{
      out.delete(tok);
      const ms=Date.now()-t0;
      if(ms>=1500 && typeof WgLog==='object' && WgLog.add)
        WgLog.add('Editor link '+link+' took '+(ms/1000).toFixed(1)+' s'+(others.length? ' (out when it began: '+others.join(', ')+')' : ''), 'warn');
    }
  },

  /** Wraithguard: the land links, whose bodies go as bytes (`editor_land_link`). */
  LAND_LINKS:new Set(['editLandSet','editLandColors','editLandTextures','editPathgridSet']),
  /** A land link's body as the tables `editor_land_link` reads (`land_body`, commands/editor.rs):
   *  `cell`, then the heights or colors as one f32 list, the texture ids a row each, or the
   *  path grid's revert flag, points and edges. */
  landTables(link, b){
    const t=[['cell','s',[[String(b.cell||'')]]]];
    if(link==='editLandSet') t.push(['heights','F',[[b.heights||[]]]]);
    else if(link==='editLandColors') t.push(['colors','F',[[b.colors||[]]]]);
    else if(link==='editLandTextures') t.push(['ids','s',(b.ids||[]).map(i=>[String(i)])]);
    else t.push(['pathgrid','u',[[b.revert? 1 : 0]]], ['points','ddd',(b.points||[]).map(p=>[+p[0]||0, +p[1]||0, +p[2]||0])],
      ['edges','dd',(b.edges||[]).map(e=>[+e[0]||0, +e[1]||0])]);
    return t;
  },

  async _ask(link, body){
    /* The links the viewer's own Editor answers (editcore::links), asked of the engine, the
       same JSON in and out; the Editor opened first (`nativeLinks`), which names them. */
    const names=await this.nativeLinks();
    if(!names.has(link)) throw new Error(names.size? 'This Editor does not answer '+link : 'Editing needs the Editor open on the install (see Messages)');
    /* The land links carry a cell's heights, colors, texture ids or path grid: sent as
       bytes (`editor_land_link`, answered as `editor_link` answers them), not JSON numbers. */
    const t=this.LAND_LINKS.has(link)
      ? await Engine.send('editor_land_link', packTables(this.landTables(link, body||{})), {'x-link':link})
      : await Engine.call('editor_link',{name:link, body:JSON.stringify(body)});
    if(typeof t!=='string' || !t.length) return t;
    try{ return JSON.parse(t); }catch(_){ return t; }      // `ok` and the like
  },

  /** The links the viewer's own Editor answers: opened once (`editor_open`) on the load
   *  order, the journal, the data folders, the patch last written and Test in OpenMW's
   *  settings file the launch named (`extra.editor`), a set of link names. None
   *  without them, or with an engine that has no Editor (an older build), said in
   *  Messages: Wraithguard answers every link then. */
  nativeLinks(){
    if(!this._native){
      const extra=(window.__WG_VIEW__||{}).extra||{};
      // The setup the launch named (`extra.editor`), else the install the viewer has open
      // (editor_setup); the links are the Editor's own.
      const setup=(extra.editor && Array.isArray(extra.editor.plugins))? Promise.resolve(extra.editor)
        : Engine.call('editor_setup',{}).then(t=>typeof t==='string'? JSON.parse(t) : t);
      this._native=setup.then(ed=>(!ed || !Array.isArray(ed.plugins))? new Set()
        : Engine.call('editor_open',{plugins:this.withActiveLast(ed), journal:String(ed.journal||''), folders:ed.folders||[],
            last:String(ed.last||''), testSettings:String(ed.testSettings||''),
            // the plugins' code page (editor_setup's, from the install; none: Windows-1252)
            encoding:String(ed.encoding||'')})
          .then(t=>new Set(typeof t==='string'? JSON.parse(t) : t))
          .then(names=>{
            if(names.size){ this._ownLinks={}; names.forEach(n=>{ this._ownLinks[n]='native:'+n; }); }
            // Land the patch already changes (a journal from an earlier run) drawn as it will be.
            if(names.has('editLandPending') && typeof WgLand==='object') setTimeout(()=>WgLand.sync(), 0);
            // The pool's own plugin (the journal names it) is the one edited: a pool left from
            // a run with another chosen opens on that one again.
            if(names.has('editActive')) setTimeout(()=>this.followPoolPlugin(), 0);
            return names;
          }))
          .catch(e=>{
            if(typeof WgLog==='object' && WgLog.add) WgLog.add('The Editor did not open on this install ('+String(e && e.message || e)+')'+': editing is off', 'warn');
            return new Set();
          });
    }
    return this._native;
  },

  async openRecord(tag, id, plugins){
    this.record={tag, id, plugins:plugins||null}; this.refRec=null;
    const d=this.dialog();
    d.hidden=false;
    d.querySelector('#edDlgTitle').textContent=(this.NAMES[tag]||tag)+' - '+id;
    const body=d.querySelector('#edDlgBody');
    if(!this.canEdit()){
      body.innerHTML='<div class="hint">Editing needs the Editor open on an OpenMW setup (see Messages), '+
        'and the record\'s fields open here, with changes going to its patch pool.</div>';
      return;
    }
    body.innerHTML='<div class="hint"></div>';
    const mine=this.record;
    /* What the hint says follows what is happening. A click that names the plugins
       (`plugins`, the row's `defined`) reads only those; one that does not reads the type
       from every plugin of the load order, which on a 600-plugin order is slow the first
       time and quick after. And if the tab's columns (`editColumns`, every plugin's records
       of the type) are still being read, say that is what is awaited rather than a read of
       this record. The engine now reads columns without the Editor's lock, so an Open no
       longer queues behind them, but one that is still out is worth saying, not hiding
       behind a sentence that never changes. */
    const named=!!(plugins && plugins.length);
    const t0=Date.now(), hint=body.querySelector('.hint');
    const say=()=>{
      const s=Math.round((Date.now()-t0)/1000);
      const cols=this._colAsk && this._colAsk.size>0;
      let t=named? 'Opening '+id+'…' : 'Reading '+id+' from every plugin that defines it…';
      if(s>=1 && cols) t='Waiting for the list\'s columns to finish loading… '+s+' s';
      else if(s>=2) t+=' '+s+' s'+((!named && s>=6)? ' (the first lookup of a record type reads every plugin of the load order; later ones are quick)' : '');
      hint.textContent=t;
    };
    say();
    const tick=setInterval(()=>{
      if(this.record!==mine || !hint.isConnected){ clearInterval(tick); return; }
      say();
    }, 1000);
    try{ const v=await this.ask('editRecord', this.req()); if(this.record===mine) this.drawRecord(v); }
    catch(e){ if(this.record!==mine) return; wgHint(body, String(e.message||e)); }
    finally{
      clearInterval(tick);
      const ms=Date.now()-t0;
      if(ms>=3000 && typeof WgLog==='object' && WgLog.add) WgLog.add('Opening '+tag+' '+id+' took '+(ms/1000).toFixed(1)+' s'+(plugins? ' ('+plugins.length+' plugin(s) named)' : ' (read from every plugin)'), 'warn');
    }
  },

  /** A record named by a link (the inspector, the full help, a list): shown here - its
   *  type's tab in the Object Window with its row selected and previewed, and its dialog
   *  open (a topic in the Dialogue window). The type a link gives is a guess where the
   *  link cannot know (a key, an owner); the engine says what the record really is. */
  async showEntry(tag, id){
    if(!id) return null;
    let plugins=null;
    try{
      const r=await Engine.call('editor_record_tag', {id});
      if(r && r.tag){ tag=r.tag; plugins=(r.plugins||[]).length? r.plugins : null; }
    }catch(_){ }
    if(!tag) return toast('No plugin of the load order has a record '+id,'warn',3500);
    if(tag==='DIAL') return this.showTopic(id);
    await this.reveal(tag, id);
    return this.openRecord(tag, id, plugins);
  },

  /** The Object Window on a record: its tab, its row selected, scrolled to and previewed
   *  (the filter set to it when the list is too long to show it). */
  async reveal(tag, id){
    if(!this.el || !this.allTabs().some(t=>t[0]===tag)) return false;
    if(this.tag!==tag){
      this.tag=tag;
      this.fillTabs();
      await this.loadTag(tag);
    }
    const low=String(id).toLowerCase();
    const find=()=>[...((this.part('edTable')||document.createElement('div')).querySelectorAll('tr[data-id]'))].find(tr=>tr.dataset.id.toLowerCase()===low);
    let tr=find();
    if(!tr){
      const f=this.part('edFilter');
      this.filter=id; if(f) f.value=id;
      this.drawRows();
      tr=find();
    }
    if(!tr) return false;
    tr.onclick();
    if(tr.scrollIntoView) tr.scrollIntoView({block:'center'});
    return true;
  },

  /** A topic, in the Dialogue window: its kind's tab, the list narrowed to it, its
   *  responses open. */
  async showTopic(id){
    await this.showDialogue();
    const t=(this.topicList||[]).find(x=>x.id.toLowerCase()===String(id).toLowerCase());
    if(!t) return toast('No topic '+id+' in the load order','warn',3500);
    this.dialKind=t.type;
    this.dial.querySelectorAll('#edDialTabs [data-kind]').forEach(b=>b.classList.toggle('on', b.dataset.kind===t.type));
    this.dial.querySelector('#edDialFilter').value=t.id;
    this.drawTopics();
    const tr=this.dial.querySelector('#edDialTopics tr[data-topic]');
    if(tr) tr.classList.add('sel');
    return this.openTopic(t.id);
  },

  req(extra){ const r=this.record; return Object.assign({tag:r.tag, id:r.id}, r.plugins? {plugins:r.plugins} : {}, extra||{}); },

  dialog(){
    if(this.dlg) return this.dlg;
    const d=document.createElement('div');
    d.id='edDlg'; d.className='ori'; d.hidden=true;
    d.innerHTML='<div class="orihead"><b id="edDlgTitle">Record</b><span style="flex:1"></span>'+
      '<button class="btn dim ic" id="edDlgX" title="Close (Esc)">&#x2715;</button></div>'+
      '<div class="oribody" id="edDlgBody"></div>';
    WgUI.mount(d);
    d.querySelector('#edDlgX').onclick=()=>{ d.hidden=true; };
    this.dlg=d;
    return d;
  },

  /** One field's input, by what the field holds, as nodes (an array: the input, and a flags field's datalist
   *  after it, or a list's table, its note and its Add button). */
  inputEl(f){
    const S=x=>x==null? '' : String(x);
    const cur=('queued' in f)? f.queued : f.value;
    const dis=!f.editable;
    if(Array.isArray(f.value)) return this.listTableEl(f, Array.isArray(cur)? cur : f.value);
    if(f.value && typeof f.value==='object')
      return [wgEl('span', {class:'from'}, 'a group - not edited here yet')];
    if(typeof f.value==='boolean')
      return [wgEl('input', {type:'checkbox', 'data-path':S(f.path), checked:!!cur, disabled:dis})];
    if(f.options && f.options.length && !String(f.kind).startsWith('flags:')){
      const opts=f.options.includes(String(cur))? f.options : [String(cur), ...f.options];
      return [wgEl('select', {class:'fld', 'data-path':S(f.path), disabled:dis},
        opts.map(o=>wgEl('option', {selected:String(o)===String(cur)}, S(o))))];
    }
    const num=typeof f.value==='number';
    if(!num && this.isLongText(f, cur)){
      const mono=/script|bytecode/i.test(f.path) || (this.record && this.record.tag==='SCPT');
      return [wgEl('textarea', {class:'fld grow'+(mono? ' mono' : ''), rows:'2', 'data-path':S(f.path), disabled:dis,
        spellcheck:mono? 'false' : 'true', title:'Ctrl+Enter, or leaving the box, sends the change'},
        // The value whole: a leading newline stays (the old string form lost one to the HTML parser; Static, 2026-11-30).
        S(cur))];
    }
    const flagList=String(f.kind).startsWith('flags:') && f.options.length;
    const tag=this.record && this.record.tag;
    const rg=num? this.csRange(tag, f.path, f.kind) : null;
    const lim=!num? this.csTextMax(tag, f.path) : 0;
    const bad=rg && typeof cur==='number' && this.outOfRange(cur, rg);
    const out=[wgEl('input', {class:'fld'+(bad? ' bad' : ''), type:num? 'number' : 'text',
      step:num? (Number.isInteger(f.value)? '1' : 'any') : null,
      min:rg? rg[0] : null, max:rg? rg[1] : null, title:rg? this.rangeTitle(rg, bad) : null, maxlength:lim? lim : null,
      'data-path':S(f.path), value:S(cur), list:flagList? 'edFlags_'+S(f.path) : null, disabled:dis, spellcheck:'false'})];
    if(flagList) out.push(wgEl('datalist', {id:'edFlags_'+S(f.path)}, f.options.map(o=>wgEl('option', {value:S(o)}))));
    return out;
  },

  /* ---- the Construction Set's limits on a record's fields --------------------------- */

  /** What the Construction Set's record dialogs keep a number between (its dialogs clamp
   *  silently on save), by record type then field path: [lowest, highest]. An NPC's level
   *  goes to 65535 and its attributes to 255, a creature's stats to 255, a faction's
   *  reaction (a list's column, `list.column`) from -128 to 128. */
  CS_INT_MAX:2147483647,
  CS_RANGES:{
    // The NPC dialog's clamps (`cs-ghidra/archive/r18.md` 3, `cs-ghidra/archive/r21.md` 3): level, the eight attributes, health, magicka and
    // fatigue (a record's `data.stats`, set when it does not auto-calculate), disposition, reputation, the AI Data
    // dialog's Fight, Flee, Alarm and Hello. Rank and gold have no clamp. The skills are a list of 27 and the AI
    // packages a list of entries: a list's range is by the list's path (`CS_RESETS` marks a skill's), an entry's field by `list.field`.
    NPC_:{'data.level':[0,65535],
      'data.stats.health':[0,65535], 'data.stats.magicka':[0,65535], 'data.stats.fatigue':[0,65535],
      'data.disposition':[0,100], 'data.reputation':[0,255], 'data.stats.skills':[0,255],
      'ai_data.fight':[0,100], 'ai_data.flee':[0,100], 'ai_data.alarm':[0,100], 'ai_data.hello':[0,65535],
      'data.stats.attributes':[0,255]},   // the eight attributes, a list like the skills, clamped by the dialog
    // A weapon's damage: a minimum from 0, a maximum from 1 (a maximum of 0 cannot be typed in the dialog).
    WEAP:{'data.chop_min':[0,2147483647], 'data.chop_max':[1,2147483647], 'data.slash_min':[0,2147483647], 'data.slash_max':[1,2147483647],
      'data.thrust_min':[0,2147483647], 'data.thrust_max':[1,2147483647]},
    CREA:{'data.strength':[0,255], 'data.intelligence':[0,255], 'data.willpower':[0,255], 'data.agility':[0,255], 'data.speed':[0,255],
      'data.endurance':[0,255], 'data.personality':[0,255], 'data.luck':[0,255],
      'data.health':[0,255], 'data.magicka':[0,255], 'data.fatigue':[0,255], 'data.soul':[0,255],
      'data.combat':[0,255], 'data.magic':[0,255], 'data.stealth':[0,255],
      'ai_data.hello':[0,255], 'ai_data.fight':[0,255], 'ai_data.flee':[0,255], 'ai_data.alarm':[0,255]},
    FACT:{'reactions.reaction':[-128,128]},
    // A leveled list's Chance None, held to 0..100 as it is typed (`cs-ghidra/archive/r52_cs.md` 1; `CS_HOLDS`).
    LEVC:{'chance_none':[0,100]}, LEVI:{'chance_none':[0,100]},
  },
  /** Fields the Construction Set holds to their range as they are typed (not marked: kept in it). */
  CS_HOLDS:{LEVC:new Set(['chance_none']), LEVI:new Set(['chance_none'])},
  csHolds(tag, path){ const h=this.CS_HOLDS[tag]; return !!(h && h.has(path)); },
  /** The AI package dialogs' limits (`cs-ghidra/archive/r21.md` 3), by `ai_packages.field`: a Wander's seven idle chances
   *  (the record names them idle2 to idle9) 0..100, a duration (Wander, Escort, Follow) 0..24 hours, a Wander's
   *  time of day (`game_hour`) 0..23. The package dialogs are the same for an NPC and a creature. */
  CS_PACKAGE_RANGES:{'ai_packages.duration':[0,24], 'ai_packages.game_hour':[0,23],
    'ai_packages.idle2':[0,100], 'ai_packages.idle3':[0,100], 'ai_packages.idle4':[0,100], 'ai_packages.idle5':[0,100],
    'ai_packages.idle6':[0,100], 'ai_packages.idle7':[0,100], 'ai_packages.idle8':[0,100], 'ai_packages.idle9':[0,100]},
  /** Fields where the Construction Set does not clamp an out-of-range number but resets it to 0: an NPC's skills. */
  CS_RESETS:{NPC_:new Set(['data.stats.skills'])},
  /** Objects, spells and enchantments: every other whole-number field is 0 to 2^31-1. */
  CS_INT_TAGS:new Set(['ACTI','ALCH','APPA','ARMO','BOOK','CLOT','CONT','DOOR','INGR','LIGH','LOCK','MISC','PROB','REPA','STAT','WEAP','SPEL','ENCH']),
  /** Records whose name, script and icon the dialogs hold to 31 characters. */
  CS_TEXT_TAGS:new Set(['ACTI','ALCH','APPA','ARMO','BOOK','CLOT','CONT','CREA','DOOR','INGR','LIGH','LOCK','MISC','NPC_','PROB','REPA','SPEL','STAT','WEAP','ENCH','FACT']),
  CS_TEXT_MAX:31,
  /** [lowest, highest] for a number field, or null where the Construction Set sets none here. */
  csRange(tag, path, kind){
    const t=this.CS_RANGES[tag];
    if(t && Object.prototype.hasOwnProperty.call(t, path)) return t[path];
    if((tag==='NPC_' || tag==='CREA') && Object.prototype.hasOwnProperty.call(this.CS_PACKAGE_RANGES, path)) return this.CS_PACKAGE_RANGES[path];
    if(this.CS_INT_TAGS.has(tag) && /^int:/.test(String(kind||''))) return [0, this.CS_INT_MAX];
    return null;
  },
  /** 31 for a name, script or icon text field of a record the dialogs limit, else 0. */
  csTextMax(tag, path){
    return this.CS_TEXT_TAGS.has(tag) && /^(name|script|icon)$/.test(String(path))? this.CS_TEXT_MAX : 0;
  },
  /** True where the Construction Set resets an out-of-range number to 0 instead of clamping it. */
  csResets(tag, path){ const r=this.CS_RESETS[tag]; return !!(r && r.has(path)); },
  outOfRange(v, rg){ return typeof v==='number' && Number.isFinite(v) && (v<rg[0] || v>rg[1]); },
  rangeTitle(rg, bad, reset){
    return (bad? 'Out of range: the Construction Set keeps this between ' : 'The Construction Set keeps this between ')+rg[0]+' and '+rg[1]+
      (bad? (reset? ' and resets it to 0, not to the nearest limit, when it is entered' : ' and changes it when it saves') : (reset? '; outside that it resets to 0, not to the nearest limit' : ''));
  },
  /** Marks (or clears) a number input that is out of the Construction Set's range, with its title. Leaves the value alone. */
  markRange(el, rg){
    if(!rg || el.type!=='number' || el.value==='') { if(rg){ el.classList.remove('bad'); el.title=this.rangeTitle(rg, false, el.dataset.reset==='1'); } return; }
    const bad=this.outOfRange(Number(el.value), rg), reset=el.dataset.reset==='1';
    el.classList.toggle('bad', bad);
    el.title=this.rangeTitle(rg, bad, reset);
  },

  /** Text that wants room: a book's, a response's, a description, a script - or anything
   *  long. Shown in a box that wraps and grows rather than a one-line field. */
  LONG_TEXT:/(^|\.)(text|description|script_text|result|response|message|notes?)$/i,
  isLongText(f, cur){
    if(typeof f.value!=='string' && typeof cur!=='string') return false;
    if(f.options && f.options.length) return false;
    return this.LONG_TEXT.test(String(f.path)) || String(cur==null? '' : cur).length>48 || /\n/.test(String(cur||''));
  },

  /** A record's fields in groups, for the dialog's folding sections: what has no group
   *  first, then each dotted group (`data.*`, `ai_data.*`) in the order the record has
   *  them, the flags, the long texts, and each list on its own. */
  fieldGroups(fields){
    const groups=new Map();
    const add=(key, title, rank, f)=>{
      if(!groups.has(key)) groups.set(key, {key, title, rank, at:groups.size, fields:[]});
      groups.get(key).fields.push(f);
    };
    for(const f of fields){
      const p=String(f.path), cur=('queued' in f)? f.queued : f.value;
      if(Array.isArray(f.value)) add('list:'+p, WgUI.words(p.split('.').pop()), 4, f);
      else if(this.isLongText(f, cur)) add('text', 'Text', 3, f);
      else if(p==='flags' || String(f.kind).startsWith('flags:')) add('flags', 'Flags', 2, f);
      else if(p.includes('.')){ const top=p.split('.')[0]; add('g:'+top, WgUI.words(top), 1, f); }
      else add('general', 'General', 0, f);
    }
    return [...groups.values()].sort((a,b)=>a.rank-b.rank || a.at-b.at);
  },

  /** One group's fields as rows: the name (its dotted path in the tooltip), the input,
   *  where a waiting change came from, and its undo. A list takes the row's whole width. */
  fieldRowsEl(fields){
    return wgEl('table', {class:'edT edFields'}, wgEl('tbody', null, fields.map(f=>{
      const q='queued' in f;
      const was=q? wgEl('div', {class:'from'}, f.source==='typed'? 'was '+JSON.stringify(f.value) : 'from '+f.source) : null;
      const undo=wgEl('td', {class:'u'}, q? wgEl('button', {class:'btn dim ic', 'data-revert':String(f.path), title:'Drop this change'}, '\u21B6') : null);
      const tip=f.path+(f.kind? ' ('+f.kind+')' : '');
      if(Array.isArray(f.value) || this.isLongText(f, q? f.queued : f.value))
        return wgEl('tr', {class:'wide'+(q? ' edited' : '')},
          wgEl('td', {colspan:'2'}, wgEl('div', {class:'k', title:tip}, WgUI.label(f.path),
            Array.isArray(f.value)? [' ', wgEl('span', {class:'from'}, f.count!=null? f.count : f.value.length)] : null), this.inputEl(f), was), undo);
      return wgEl('tr', {class:q? 'edited' : ''}, wgEl('td', {class:'k', title:tip}, WgUI.label(f.path)), wgEl('td', null, this.inputEl(f), was), undo);
    })));
  },

  /** A list field as a table: one row per entry - an input for a value, one per column
   *  for a row (an inventory's count and item), the entry's JSON for a group (an AI
   *  package) - with a row removed by its ×, and added by "Add". Any change sends the
   *  whole list; Wraithguard checks each entry against the first. Built as an array of nodes: the table,
   *  the note of entries not shown, the Add button. */
  listTableEl(f, list){
    this._lists=this._lists||{};
    const tpl=list.length? list[0] : (f.value.length? f.value[0] : null);
    this._lists[f.path]={list:JSON.parse(JSON.stringify(list)), tpl};
    const dis=!f.editable, P=String(f.path);
    const cell=(v, r, c, like)=>{
      const num=typeof like==='number';
      const tag=this.record && this.record.tag;
      // An entry's field has its range by `list.field`; a list of plain numbers (an NPC's skills) by the list's path.
      const rg=num && this.isLevelCell(P, c)? this.LEVEL_RANGE : num && (typeof c==='string' || c==null)? this.csRange(tag, c==null? f.path : f.path+'.'+c, '') : null;
      const reset=!!rg && c==null && this.csResets(tag, f.path);
      const bad=rg && typeof v==='number' && this.outOfRange(v, rg);
      return wgEl('input', {class:'fld'+(bad? ' bad' : ''), type:num? 'number' : 'text', step:num? (Number.isInteger(like)? '1' : 'any') : null,
        min:rg? rg[0] : null, max:rg? rg[1] : null, title:rg? this.rangeTitle(rg, bad, reset) : null, 'data-reset':reset? '1' : null,
        'data-lpath':P, 'data-r':r, 'data-c':c!=null? c : null,
        value:v==null? '' : (typeof v==='object'? JSON.stringify(v) : String(v)), disabled:dis, spellcheck:'false'});
    };
    // A group per entry (a dialogue condition, an AI package): a column per field.
    const group=tpl && typeof tpl==='object' && !Array.isArray(tpl);
    const cols=group? [...new Set(list.concat([tpl]).flatMap(e=>e && typeof e==='object'? Object.keys(e) : []))] : null;
    this._lists[f.path].cols=cols;
    const rows=[];
    if(tpl===null && !list.length) rows.push(wgEl('tr', null, wgEl('td', {class:'from'}, 'empty')));
    list.slice(0,300).forEach((e,r)=>{
      const tds=[];
      if(Array.isArray(tpl) && Array.isArray(e)) e.forEach((v,c)=>{ tds.push(wgEl('td', null, cell(v, r, c, tpl[c]))); });
      else if(group && e && typeof e==='object') cols.forEach(k=>{
        // A field this entry's kind does not have (AI packages differ): a blank, not an input.
        tds.push(wgEl('td', null, k in e? cell(e[k], r, k, k in tpl? tpl[k] : e[k]) : null));
      });
      else tds.push(wgEl('td', null, cell(e, r, null, tpl)));
      tds.push(wgEl('td', null, f.editable? wgEl('button', {class:'btn dim ic', 'data-ldel':P, 'data-r':r, title:'Remove this entry'}, '\u2715') : null));
      rows.push(wgEl('tr', null, tds));
    });
    return [
      wgEl('table', {class:'edT edList', 'data-ldrop':f.editable && this.dropList(this.record && this.record.tag, P)? P : null},
        group? wgEl('thead', null, wgEl('tr', null, cols.map(k=>wgEl('th', null, k)), wgEl('th'))) : null, wgEl('tbody', null, rows)),
      list.length>300? wgEl('div', {class:'from'}, (list.length-300)+' more entries, not shown') : null,
      f.editable && tpl!==null? wgEl('button', {class:'btn sm', 'data-ladd':P, title:'Another entry, like the last'}, 'Add') : null,
    ];
  },

  /** The list as its table's inputs now have it. */
  readList(body, path){
    const L=this._lists[path], out=JSON.parse(JSON.stringify(L.list));
    body.querySelectorAll('[data-lpath]').forEach(el=>{
      if(el.dataset.lpath!==path) return;
      const r=+el.dataset.r, c=el.dataset.c;
      let v=el.value;
      const keyed=L.cols && c!=null;
      const like=c!=null? (keyed? (c in (L.tpl||{})? L.tpl[c] : (L.list[r]||{})[c]) : (Array.isArray(L.tpl)? L.tpl[+c] : null)) : L.tpl;
      if(like && typeof like==='object'){ try{ v=JSON.parse(v); }catch(_){ } }
      else if(el.type==='number') v= v===''? '' : Number(v);
      if(keyed) out[r][c]=v; else if(c!=null) out[r][+c]=v; else out[r]=v;
    });
    return out;
  },

  wireLists(body){
    const send=(path, list)=>this.change('editSet', {path, value:list});
    body.querySelectorAll('[data-lpath]').forEach(el=>{
      if(el.type==='number' && el.min!=='' && el.max!==''){ const rg=[Number(el.min), Number(el.max)]; el.addEventListener('input', ()=>this.markRange(el, rg)); }
      el.onchange=()=>{
        const path=el.dataset.lpath;
        // A leveled list's level: refused below 1 (the Construction Set keeps the old one), then the list sorted by level.
        if(this.isLevelCell(path, el.dataset.c)){
          const n=Number(el.value), rg=this.LEVEL_RANGE;
          if(el.value==='' || !Number.isInteger(n) || n<rg[0] || n>rg[1]){
            const old=(this._lists[path].list[+el.dataset.r]||[])[1];
            toast('A level is '+rg[0]+' or more ('+rg[1]+' at most), as the Construction Set takes it','warn',4000);
            el.value=old==null? '' : String(old); el.classList.remove('bad');
            return;
          }
          return send(path, this.levelSorted(path, this.readList(body, path)));
        }
        send(path, this.readList(body, path));
      };
      el.onkeydown=e=>{ if(e.key==='Enter') el.blur(); e.stopPropagation(); };
    });
    body.querySelectorAll('[data-ldel]').forEach(b=>b.onclick=()=>{
      const list=this.readList(body, b.dataset.ldel); list.splice(+b.dataset.r, 1); send(b.dataset.ldel, list);
    });
    body.querySelectorAll('[data-ladd]').forEach(b=>b.onclick=()=>{
      const path=b.dataset.ladd, list=this.readList(body, path), L=this._lists[path];
      list.push(JSON.parse(JSON.stringify(list.length? list[list.length-1] : L.tpl)));
      // A leveled list's new entry: the last entry's level, 1 when empty (`cs-ghidra/archive/r52_cs.md` 1).
      if(this.isLeveledList(this.record && this.record.tag, path) && Array.isArray(list[list.length-1])) list[list.length-1][1]=this.lastLevel(list.slice(0, -1));
      send(path, this.levelSorted(path, list));
    });
  },

  /** Wraithguard (Static 2026-11-23): "As Lua sees it" - the record as OpenMW's Lua gives it to a
   *  script (`types.X.records[id]`, the engine's `lua_record`), beside the dialog's buttons; for
   *  the kinds the scripts have records of. Built with the DOM; the values go in as text. */
  LUA_TAGS:new Set(['MISC','WEAP','ARMO','CLOT','BOOK','ALCH','INGR','LIGH','APPA','LOCK','PROB','REPA','ACTI','CONT','DOOR','STAT','NPC_','CREA','CLAS','RACE','SPEL','ENCH','FACT','BSGN','SCPT']),
  luaView(body, v){
    if(v.new || !this.LUA_TAGS.has(String(v.tag))) return;
    const anchor=body.querySelector('#edUses');
    if(!anchor) return;
    const btn=document.createElement('button');
    btn.className='btn sm'; btn.textContent='As Lua sees it';
    btn.title='This record as OpenMW\'s Lua gives it to a script (types.X.records[id]): the fields and names a Lua mod reads';
    anchor.after(btn);
    anchor.after(document.createTextNode(' '));
    const out=document.createElement('pre');
    out.className='edFind'; out.hidden=true;
    out.style.cssText='max-height:320px;overflow:auto;font-size:11px;white-space:pre-wrap';
    btn.parentElement.parentElement.after(out);
    btn.onclick=async()=>{
      if(!out.hidden){ out.hidden=true; return; }
      out.hidden=false; out.textContent='…';
      try{
        const r=await Engine.call('lua_record', {tag:v.tag, id:v.id});
        out.textContent=r? JSON.stringify(r, null, 2) : 'OpenMW\'s Lua has no record of this kind for scripts.';
      }catch(e){ out.textContent=String(e && e.message || e); }
    };
  },
  drawRecord(v){
    // A late answer for a record that is no longer the dialog's is dropped, whole.
    const cur=this.record;
    if(!cur || String(cur.tag)!==String(v.tag) || String(cur.id).toLowerCase()!==String(v.id).toLowerCase()) return false;
    const d=this.dialog(), body=d.querySelector('#edDlgBody');
    this.record.id=v.id;
    d.querySelector('#edDlgTitle').textContent=(this.NAMES[v.tag]||v.tag)+' - '+v.id;
    const parts=[wgEl('div', {class:'orirow'}, wgEl('span', {class:'k'}, 'Defined in'),
      wgEl('span', {class:'v'}, v.plugins.map((p,i)=>[i? ' > ' : null, i===v.plugins.length-1? wgEl('b', null, p) : p])))];
    // A plugin of the load order deletes it (the patch written earlier holds the Construction Set's stub, no body):
    // what is shown is the record as the plugins before the deletion have it, and Undelete brings that back.
    if(v.deleted && !v.whole) parts.push(wgEl('div', {class:'hint warn'}, 'A plugin of this load order deletes this record (it holds only the deletion, no body). This is the record as '+v.plugins[v.plugins.length-1]+' has it; Undelete takes it back whole from there.'));
    if(v.whole) parts.push(wgEl('div', {class:'hint'}, 'Wraithguard\'s patch takes this whole record from '+v.whole+'; a change here replaces that choice.'));
    if(v.new) parts.push(wgEl('div', {class:'hint'}, 'Made by this patch: a change here is the record itself.'));
    for(const [p,why] of (v.lossy||[])) parts.push(wgEl('div', {class:'hint warn'}, 'Read from '+p+' past a subrecord its type does not know ('+why+'), because Settings has "Read past unknown subrecords" on. A patch can\'t carry this version: writing it would drop that subrecord.'));
    for(const [p,tags] of (v.kept||[])) parts.push(wgEl('div', {class:'hint'}, p+'\'s version has subrecords its type does not know ('+tags+'), read past with Settings\' "Read past unknown subrecords". They are kept and written back where they were.'));
    const flags=v.fields.find(f=>f.path==='flags');
    const flagsNow=flags? String(('queued' in flags)? flags.queued : flags.value||'') : null;
    const deleted=flagsNow!=null && flagsNow.split('|').some(x=>x.trim()==='DELETED');
    parts.push(wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'},
      v.new? null : [wgEl('button', {class:'btn sm', id:'edShow', title:'Where it stands in the world'}, 'Show in world'), ' '],
      v.new? null : [wgEl('button', {class:'btn sm', id:'edUses', title:'Every record of the load order that names this one, and the cells it is placed in - the Construction Set\'s Use Report'}, 'Use Report'), ' '],
      v.tag==='SCPT'? [wgEl('button', {class:'btn sm', id:'edScriptBtn', title:'The source, checked as you type, and the compiled listing'}, 'Script Edit'), ' '] : null,
      Ori.recordLink() && !v.new? [wgEl('button', {class:'btn sm', id:'edConf', title:'This record on the Conflicts page, its fields across its plugins'}, 'Conflicts'), ' '] : null,
      v.new? wgEl('button', {class:'btn sm', id:'edRevertAll', title:'Take this record back out of the patch'}, 'Remove from the patch')
            : wgEl('button', {class:'btn sm', id:'edRevertAll', title:'Drop every change waiting for this record'}, 'Revert record'),
      v.deleted && !v.whole? [' ', wgEl('button', {class:'btn sm', id:'edUndelete', title:'Bring the record back: the patch takes it whole from the plugin before the deletion'}, 'Undelete')] : null,
      flags && !v.new && !v.deleted? [' ', wgEl('button', {class:'btn sm', id:'edDelete', title:deleted? 'Take the deleted flag off again' : 'Mark the record deleted, as the Construction Set deletes one: the patch carries it with its DELETED flag'}, deleted? 'Undelete' : 'Delete record')] : null)));
    parts.push(wgEl('div', {class:'orirow'}, wgEl('span', {class:'v edVec'},
      wgEl('input', {class:'fld', id:'edCopyId', placeholder:'New id', spellcheck:'false', maxlength:this.idMax(v.tag)}),
      wgEl('button', {class:'btn sm', id:'edCopy', title:'A copy of this record under a new id, made by the patch - the Construction Set\'s way of making a record'}, 'Make a copy as'),
      v.new? null : wgEl('button', {class:'btn sm', id:'edRename', title:'A copy under the new id, and every live use of this record - fields and placed references - repointed to it (the Use Report reads the load order). The original stays for anything still naming it'}, 'Rename to'))));
    this._lists={}; this._fields=v.fields;
    const groups=this.fieldGroups(v.fields);
    const all=[WgUI.sectionBar(), WgUI.sectionsEl(v.tag, groups.map(g=>({key:g.key, title:g.title, n:g.fields.length,
      edited:g.fields.some(f=>'queued' in f), kids:this.fieldRowsEl(g.fields)})))];
    // The Construction Set's form for the type (53_wg_record_forms.js), every field below it.
    const form=typeof WgForms==='object'? WgForms.el(this, v) : null;
    if(form){
      const st=WgUI.state(), open=!!st.allFields;
      parts.push(form, wgEl('details', {class:'edAllFields', open}, wgEl('summary', {title:'Every field of the record, in groups, with a filter'}, 'All fields'), all));
    }else parts.push(all);
    wgSet(body, parts, v.tag==='INFO'? wgEl('div', {id:'edResult', class:'edFind'}) : null);
    WgUI.wireSections(body);
    WgUI.wireSectionBar(body);
    WgUI.autoGrow(body);
    if(v.tag==='INFO') this.checkResult(v);
    const sb=body.querySelector('#edScriptBtn');
    if(sb) sb.onclick=()=>this.openScript(v.tag, v.id, v.plugins);
    this.luaView(body, v);
    const us=body.querySelector('#edUses');
    if(us) us.onclick=()=>this.showUses(v.tag, v.id, v.plugins);
    const sh=body.querySelector('#edShow');
    if(sh) sh.onclick=()=>{ if(typeof WgNav==='object') WgNav.go('find:'+v.tag+':'+v.id); };
    const del=body.querySelector('#edDelete');
    if(del) del.onclick=()=>{
      if(!deleted && this.isDefaultObject(v.id)){ toast(v.id+' is one of the Construction Set\'s default objects: it will not delete one, and the game needs it','err',6000); return; }
      if(!deleted && String(v.id).toLowerCase()==='player' && !confirm('Deleting the player can crash the game. Mark it deleted anyway?')) return;
      const parts=flagsNow.split('|').map(x=>x.trim()).filter(x=>x && x!=='DELETED');
      if(!deleted) parts.push('DELETED');
      this.change('editSet', {path:'flags', value:parts.join(' | ')});
    };
    const undel=body.querySelector('#edUndelete');
    if(undel) undel.onclick=()=>this.change('editUndelete', {});
    const rn=body.querySelector('#edRename');
    if(rn) rn.onclick=()=>this.renameRecord(v);
    const cp=body.querySelector('#edCopy'), cpId=body.querySelector('#edCopyId');
    cpId.onkeydown=e=>{ if(e.key==='Enter') cp.onclick(); e.stopPropagation(); };
    cp.onclick=async()=>{
      const newId=cpId.value.trim();
      if(!newId){ cpId.classList.add('bad'); return; }
      try{
        const c=await this.ask('editDuplicate', this.req({newId}));
        this.record={tag:c.tag, id:c.id, plugins:null};
        this.drawRecord(c);
        await this.refreshPending();
        toast(c.id+' is made - drag it from the Object Window to place one','ok',4000);
      }catch(e){
        cpId.classList.add('bad');
        toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000);
      }
    };
    const cf=body.querySelector('#edConf'); if(cf) cf.onclick=()=>Ori.openConflicts(v.tag, v.id);
    body.querySelector('#edRevertAll').onclick=()=>this.change('editRevert', {});
    body.querySelectorAll('[data-revert]').forEach(b=>b.onclick=()=>this.change('editRevert', {path:b.dataset.revert}));
    this.wireLists(body);
    body.querySelectorAll('[data-path]').forEach(el=>{
      if(el.type==='number' && el.min!=='' && el.max!==''){
        const rg=[Number(el.min), Number(el.max)];
        // A field the CS holds in range as it is typed (a leveled list's Chance None): the value kept in it.
        if(this.csHolds(v.tag, el.dataset.path)) el.addEventListener('input', ()=>{
          if(el.value==='') return;
          const n=Number(el.value), held=Math.min(rg[1], Math.max(rg[0], n));
          if(Number.isFinite(n) && held!==n) el.value=String(held);
        });
        el.addEventListener('input', ()=>this.markRange(el, rg));
      }
      el.onchange=()=>{
        const value = el.type==='checkbox'? el.checked : el.type==='number'? (el.value===''? '' : Number(el.value)) : el.value;
        this.change('editSet', {path:el.dataset.path, value}, el);
      };
      if(el.tagName==='INPUT' && el.type!=='checkbox') el.onkeydown=e=>{ if(e.key==='Enter') el.blur(); e.stopPropagation(); };
      // A field naming a record: its ids offered as it is typed; a record from the Object
      // Window dropped on it fills it.
      const tags=el.tagName==='INPUT' && el.type==='text'? this.idTags(el.dataset.path) : null;
      if(tags){ el.dataset.ids=tags.join(' '); el.addEventListener('focus', ()=>this.offerIds(el, tags)); }
      if(el.tagName==='TEXTAREA') el.onkeydown=e=>{ if(e.key==='Enter' && (e.ctrlKey||e.metaKey)) el.blur(); e.stopPropagation(); };
    });
    const allF=body.querySelector('details.edAllFields');
    if(allF) allF.addEventListener('toggle', ()=>{ WgUI.state().allFields=allF.open; WgUI.save(); });
    if(typeof WgForms==='object') WgForms.wire(this, body, v);
    if(typeof WgFlow==='object') WgFlow.extendRecord(this, body, v);
  },

  /** The records a field names, by its name (the last part of its path) - what is
   *  offered as it is typed, and what may be dropped on it. */
  ID_FIELDS:{script:['SCPT'], enchanting:['ENCH'], race:['RACE'], class:['CLAS'], faction:['FACT'],
    head:['BODY'], hair:['BODY'], male_bodypart:['BODY'], female_bodypart:['BODY'], sound:['SOUN'],
    open_sound:['SOUN'], close_sound:['SOUN'], cast_sound:['SOUN'], bolt_sound:['SOUN'], hit_sound:['SOUN'],
    area_sound:['SOUN'], sleep_creature:['LEVC'], region:['REGN'], creature:['CREA'], speaker_id:['NPC_','CREA'],
    speaker_race:['RACE'], speaker_class:['CLAS'], speaker_faction:['FACT'], player_faction:['FACT'],
    key:['MISC'], trap:['SPEL','ENCH'], owner:['NPC_'], owner_faction:['FACT'], soul:['CREA']},
  idTags(path){ const last=String(path||'').split('.').pop(); return this.ID_FIELDS[last]||null; },

  /** Every id of a type: the load order's and the patch's own (read once per type). */
  async idsOf(tag){
    this._ids=this._ids||{};
    if(!this._ids[tag]){
      let rows=[];
      try{ rows=(await this.recordRows(tag)).rows; }catch(e){ if(typeof WgLog==='object') WgLog.add('The '+tag+' ids did not load: '+String(e && e.message || e), 'err'); }
      this._ids[tag]=rows.map(r=>r[0]).concat(this.made.filter(m=>m.tag===tag).map(m=>m.id));
    }
    return this._ids[tag];
  },
  async offerIds(el, tags){
    // An NPC's head and hair: only the BODY records of that part for its race and sex (53_wg_record_forms.js).
    if(this.record && this.record.tag==='NPC_' && typeof WgForms==='object' && await WgForms.offerBody(this, el)) return;
    const all=[];
    for(const t of tags) all.push(...await this.idsOf(t));
    WgUI.offer(el, all.sort((a,b)=>a.localeCompare(b)));
  },

  /** The item kinds: what a leveled item list, a container and an actor's inventory hold. */
  ITEM_TAGS:['ALCH','APPA','ARMO','BOOK','CLOT','INGR','LIGH','LOCK','MISC','PROB','REPA','WEAP'],
  /** The lists of an edit dialog that take a record dropped from the Object Window, as the
   *  Construction Set's do (`cs-ghidra/archive/r42_cs.md` 1, drag; the leveled lists `cs-ghidra/archive/r52_cs.md` 1):
   *  by the record's type and the list's path, the kinds the list takes and the entry a
   *  dropped record becomes. A leveled creature list takes NPCs, creatures and leveled
   *  creature lists (itself too: the CS has no self test there); a leveled item list the
   *  items and other leveled item lists, never itself (`noSelf`); a container's or an
   *  actor's inventory items and leveled item lists; a birthsign spells. A leveled list's
   *  new entry gets the level of its last entry, 1 when it is empty. An NPC's and a
   *  creature's spell list takes spells, a new entry like the birthsign's, but an NPC's
   *  only while it is not auto-calculated (`autoCalc`; the Container, NPC and Creature
   *  dialogs share one 0x407 drop filter, `cs-ghidra/archive/r68_cs_editor.md`); a
   *  container's inventory refuses them. */
  dropList(tag, path){
    const T=String(tag||'').toUpperCase(), P=String(path||'');
    const items=this.ITEM_TAGS;
    if(this.isLeveledList(T, P)){
      const entry=(id, list)=>[id, this.lastLevel(list)];
      return T==='LEVC'? {tags:['NPC_','CREA','LEVC'], entry} : {tags:items.concat(['LEVI']), entry, noSelf:true};
    }
    if((T==='CONT' || T==='NPC_' || T==='CREA') && P==='inventory') return {tags:items.concat(['LEVI']), entry:id=>[1, id]};
    if(T==='BSGN' && P==='spells') return {tags:['SPEL'], entry:id=>id};
    if((T==='NPC_' || T==='CREA') && P==='spells') return {tags:['SPEL'], entry:id=>id, autoCalc:T==='NPC_'};
    return null;
  },
  /** A leveled list's entries (`[id, level]`): a leveled creature list's creatures, a leveled item list's items. */
  isLeveledList(tag, path){
    const T=String(tag||'').toUpperCase(), P=String(path||'');
    return (T==='LEVC' && P==='creatures') || (T==='LEVI' && P==='items');
  },
  /** The level a new entry of a leveled list gets, as the Construction Set gives it (`cs-ghidra/archive/r52_cs.md` 1):
   *  the last entry's (the highest, the list being kept sorted), 1 when the list is empty. */
  lastLevel(list){
    const last=Array.isArray(list) && list.length? list[list.length-1] : null;
    const lv=Array.isArray(last)? Number(last[1]) : NaN;
    return Number.isFinite(lv) && lv>=1? lv : 1;
  },
  /** A leveled list sorted by level, lowest first, equal levels keeping their order: the Construction Set sorts
   *  it after a drop and after a level is edited (`cs-ghidra/archive/r52_cs.md` 1). Other lists come back as they are. */
  levelSorted(path, list){
    if(!this.isLeveledList(this.record && this.record.tag, path) || !Array.isArray(list)) return list;
    const lv=e=>{ const n=Array.isArray(e)? Number(e[1]) : NaN; return Number.isFinite(n)? n : 0; };
    return list.map((e, i)=>[e, i]).sort((a, b)=>lv(a[0])-lv(b[0]) || a[1]-b[1]).map(x=>x[0]);
  },
  /** Whether a list's cell is a leveled list entry's level (the second of `[id, level]`). */
  isLevelCell(path, c){ return c!=null && String(c)==='1' && this.isLeveledList(this.record && this.record.tag, path); },
  /** The levels a leveled list's entry takes in the Construction Set's dialog: 1 or more, four digits at most. */
  LEVEL_RANGE:[1,9999],
  /** Whether a dialog's list (its table, `data-ldrop`) takes this record: by its type, a leveled item
   *  list not itself, and an NPC's spell list nothing while the NPC is auto-calculated. */
  listTakes(el, rec){
    const d=el && el.dataset && el.dataset.ldrop && this.dropList(this.record && this.record.tag, el.dataset.ldrop);
    if(!(d && rec && d.tags.includes(String(rec.tag||'').toUpperCase()))) return false;
    if(d.autoCalc && this.npcAutoCalc(el)) return false;
    return !(d.noSelf && this.isSelf(rec));
  },
  /** Whether the NPC the dialog is open on is auto-calculated (`npc_flags` AUTO_CALCULATE) as the dialog has it
   *  now: its form's "Auto calc all" box when the list is in a dialog that shows it (a click waiting for its
   *  answer included), else the field as last drawn, an edit waiting in the patch before the plugins' value. */
  npcAutoCalc(el){
    const root=el && el.closest && el.closest('#edDlgBody,#edDlg,.edDlg,.edPanel');
    const box=root && root.querySelector('input[data-fflag="npc_flags"][data-name="AUTO_CALCULATE"]');
    if(box) return box.checked;
    const f=(this._fields||[]).find(x=>x.path==='npc_flags');
    const raw=f? (('queued' in f)? f.queued : f.value) : '';
    const has=n=>Array.isArray(raw)? raw.map(x=>String(x).trim().toUpperCase()).includes(n) : String(raw||'').split('|').map(x=>x.trim().toUpperCase()).includes(n);
    return has('AUTO_CALCULATE');
  },
  /** Whether a record is the one the dialog is open on. */
  isSelf(rec){
    const r=this.record;
    return !!(r && rec && String(r.tag).toUpperCase()===String(rec.tag||'').toUpperCase() && String(r.id).toLowerCase()===String(rec.id||'').toLowerCase());
  },
  /** A record dropped on one of those lists: a new entry for it at the end (a count of 1, or
   *  a leveled list's last level), the whole list sent as the Add button sends it, a leveled
   *  list sorted by level. On a container's, NPC's or creature's inventory an item already
   *  there (its id, case ignored) gets one more in its count instead of a second row, as the
   *  Construction Set's inventory drop does (`cs-ghidra/archive/r68_cs_editor.md`); a restocking
   *  (negative) count goes one further down, -3 to -4, with no limit, as the Construction Set's
   *  drop does (0x4b6f50; `cs-ghidra/archive/r74_todo_guesses.md` §9); a leveled
   *  list may hold an id twice, so it gets a new entry. The wrong kind, a leveled item
   *  list itself, and a spell on an auto-calculated NPC are refused, as the Construction Set
   *  refuses them (`cs-ghidra/archive/r68_cs_editor.md`). */
  dropOnList(el, rec){
    const path=el.dataset.ldrop, d=this.dropList(this.record && this.record.tag, path);
    if(!d) return false;
    if(!this.listTakes(el, rec)){
      if(d.noSelf && this.isSelf(rec)) toast('A leveled item list cannot hold itself','warn',3500);
      else if(d.autoCalc && d.tags.includes(String(rec.tag||'').toUpperCase())) toast('The Construction Set adds no spells to an auto-calculated NPC: clear "Auto calc all" to add '+rec.id,'warn',3500);
      else toast(WgUI.words(path)+' takes '+d.tags.map(t=>this.NAMES[t]||t).join(', ')+', not '+(this.NAMES[rec.tag]||rec.tag),'warn',3500);
      return true;
    }
    const list=this.readList(el, path);
    const id=String(rec.id).toLowerCase();
    const had=path==='inventory'? list.find(e=>Array.isArray(e) && String(e[1]).toLowerCase()===id) : null;
    if(had){ const n=Number(had[0])||0; had[0]=n<0? n-1 : n+1; }
    else list.push(d.entry(rec.id, list));
    this.change('editSet', {path, value:this.levelSorted(path, list)});
    return true;
  },

  /** A record dropped on a field (from the Object Window): the field set to its id, when
   *  the field names records of its type (or any text field, which names nothing in
   *  particular). A list that takes records is [`dropOnList`]'s. */
  dropOnField(el, rec){
    if(!el || el.disabled || !rec) return false;
    if(el.dataset && el.dataset.ldrop) return this.dropOnList(el, rec);
    const want=(el.dataset.ids||'').split(' ').filter(Boolean);
    if(want.length && !want.includes(rec.tag)){
      toast(el.dataset.path+' names '+want.map(t=>this.NAMES[t]||t).join(' or ')+', not '+(this.NAMES[rec.tag]||rec.tag),'warn',3000);
      return true;
    }
    el.value=rec.id;
    if(el.onchange) el.onchange();
    return true;
  },

  /** Rename: a copy under the new id, then Search & Replace from the original to it - the
   *  original stays (a master's record cannot be taken back without breaking whatever
   *  still names it), and what was moved, and what was not, is said. */
  async renameRecord(v){
    const box=this.dlg.querySelector('#edCopyId'), newId=box.value.trim();
    if(!newId){ box.classList.add('bad'); return null; }
    const from={tag:v.tag, id:v.id, plugins:this.record.plugins};
    try{
      const c=await this.ask('editDuplicate', Object.assign({tag:from.tag, id:from.id, newId}, from.plugins? {plugins:from.plugins} : {}));
      toast('Reading the load order for the uses of '+from.id+'…','ok',3000);
      const x=await this.ask('editReplace', Object.assign({tag:from.tag, id:from.id, newId:c.id}, from.plugins? {plugins:from.plugins} : {}));
      const recs=x.changed-(x.refs||0);
      toast(from.id+' renamed to '+c.id+': '+recs+' record'+(recs===1?'':'s')+' and '+(x.refs||0)+' placed reference'+((x.refs||0)===1?'':'s')+' now name it'+
            (x.scripts? ' ('+x.scripts+' in script text, scripts recompiled)' : '')+'. '+from.id+' itself stays.','ok',8000);
      this.record={tag:c.tag, id:c.id, plugins:null};
      this.drawRecord(c);
      await this.loadModels(c.tag);
      await this.refreshPending();
      return x;
    }catch(e){
      box.classList.add('bad');
      toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000);
      return null;
    }
  },

  /** The records the Construction Set makes itself and will not delete (its default objects). */
  DEFAULT_OBJECTS:new Set(['doormarker','travelmarker','northmarker','prisonmarker','templemarker','divinemarker',
    'gold_001','gold_005','gold_010','gold_025','gold_100','misc_soulgem_petty','misc_soulgem_lesser','misc_soulgem_common',
    'misc_soulgem_greater','misc_soulgem_grand','misc_soulgem_azura','vfx_defaultcast','vfx_defaultbolt','vfx_defaulthit',
    'vfx_defaultarea','lootbag']),
  isDefaultObject(id){ return this.DEFAULT_OBJECTS.has(String(id||'').toLowerCase()); },
  /** The longest id the Construction Set's dialog holds for a record type: 23 for an NPC, a creature
   *  or a container, 31 for the rest. */
  idMax(tag){ return (tag==='NPC_' || tag==='CREA' || tag==='CONT')? 23 : 31; },
  /** The longest response the Construction Set takes without a warning (it warns on load, and cuts to it
   *  when the response is edited there; the game reads the whole text). */
  INFO_TEXT_MAX:512,

  async change(link, extra, el){
    if(this.record && this.record.tag==='INFO' && extra && extra.path==='text' && String(extra.value==null? '' : extra.value).length>this.INFO_TEXT_MAX)
      toast('This response is '+String(extra.value).length+' characters: the game reads all of it, but the Construction Set warns past '+this.INFO_TEXT_MAX+' when it loads the plugin and cuts it to '+this.INFO_TEXT_MAX+' if the response is edited there','warn',7000);
    try{
      const v=await this.ask(link, this.req(extra));
      // Removing a record the patch made leaves nothing to show.
      if(link==='editRevert' && !(extra&&extra.path) && this.made.some(p=>p.tag===this.record.tag && p.id.toLowerCase()===String(this.record.id).toLowerCase())){
        if(this.dlg) this.dlg.hidden=true;
        await this.refreshPending();
        return;
      }
      this.drawRecord(v);
      await this.refreshPending();
    }catch(e){
      if(el) el.classList.add('bad');
      toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000);
    }
  },
});
