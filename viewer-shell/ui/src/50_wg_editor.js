/* =====================================================================================
   The Editor mode - Wraithguard. The Construction Set's working windows around the
   render window: a mode of its own, not the Cell Preview's settings.

   - The Object Window: every record of the load order by type (tabs), with a filter
     (Ctrl+F), sortable columns - id, name, model, the plugins that define it (the last
     wins) and how many are placed - and the records with changes waiting marked.
     Double-click opens one.
   - "Patch only" (the active file, as the Construction Set shows the plugin it edits):
     the Object Window narrowed to the records the patch changes or makes, the tabs
     counting them, and the Cell View marking the cells whose references it changes.
   - The Cell View: every cell, and the references in the one selected. Double-click a
     cell to open it in the render window; a reference to go to it, framed and selected.
   - The record dialog: each field (the conflict viewer's dotted paths), its value in
     the winning plugin, and an input that sends a change. Its Use Report lists every
     record of the load order that names it (live, or in a version a later mod
     overrides), and the cells it is placed in; "Replace with" repoints the live uses to
     another record (Search & Replace) - fields, and placed references (their key kept,
     the object changed), and scripts and dialogue results that name it as a word (a
     script recompiled, so Morrowind.exe runs the new name too). Changes go to Wraithguard's
     patch pool - the queue its conflict viewer fills - and are reviewed and written in
     its Patch Builder; Wraithguard journals the pool, so a viewer that runs out of
     memory loses nothing.
   - The reference dialog: one placed object - position and rotation with nudges,
     scale, deleted, owner, lock, key, trap, count. Changes go to the pool too, and the
     patch carries them as merge_to_master does (patch/refedit.py): a CELL record with
     only that reference, keyed to the file that created it. The render window draws
     every pending reference change in place (`overlay`, over CellData.loadCell).
   - The inspector (24_ori.js) gets "Edit record" (F2) and "Edit reference" (F3) for
     whatever is clicked.
   - The render window moves the selected object as the Construction Set does: drag it
     (left button) across the ground plane at its height; hold Z to lift and lower it,
     X or Y to keep to that axis; Alt-drag puts it on the surface under the pointer
     (CSSE's); Shift-drag turns it, and so does a right-drag that starts on it, as the Construction Set's (about Z, or X/Y held - right-drag: X held is X, Z held is Y; the world's axes, or its own -
     the Q menu says which); F drops it
     onto what is under it. A gold copy follows the pointer and the change goes to the
     pool on release (`grab`, over the renderer's `onGrab`).
   - The Script Edit window (a script's dialog, "Script Edit"): the source, checked as it
     is typed (begin/end, blocks, variables, functions the game knows), the compiled
     listing, and "Save to the patch". The text is compiled as it is checked (MWEdit's
     compiler, ported: wraithguard/mwscript); a save that compiles queues the new bytecode
     with the text, so Morrowind.exe runs the change too (OpenMW compiles the text itself).
     Without the Rust backend the text alone is saved, and the window says so.
   - The dialogue window (the dock's "Dialogue"): every topic by kind, and a topic's
     responses in the order the engine reads them (who says each, the plugin whose
     version wins, a response that has lost its place marked); a response opens in the
     record dialog, its changes written inside its topic.
   - A left drag off the selected object draws a selection box (Ctrl or Shift: added to
     the selection). Ctrl+click picks several objects (Esc lets them go); Q on them is CSSE's: align
     position, rotation or scale to the last picked, randomize them, reset, drop, hide.
   - Q on the selected object: a menu of what can be done to it (edit, Use Report, drop,
     duplicate, delete, reset its rotation or scale, hide, restore the hidden, move to a
     layer) and the render window's settings, as CSSE's Q menu has them: the axis an
     Alt-drag turns out of the surface it snaps onto, world or local turns, the landscape
     hidden, and QuickStart (the cell and view the viewer opens on when launched without
     one). Layers (the dock's "Layers") are named groups of references shown or hidden in
     the render window, Ctrl+1-9 (Shift+1-9 tints) for the first nine - a view, kept in this viewer,
     never written to the patch; a layer can be tinted a colour of its own, as CSSE's are.
   - Placing: drag a record from the Object Window into the render window (or right-click
     it: at the view's pivot) for a new reference, the patch's own (`editPlace`); it opens
     in the reference dialog, moves like any other, and is drawn with the rest.

   - Build patch: the pool written as the patch from here - where it goes, Append or
     Replace, the build's report as it goes - by Wraithguard, as its Patch Builder writes it
     (`editBuildInfo`, `editBuildCheck`, `editBuild`, `editBuildStatus`; a new Cell Preview on
     the patch is `editor_preview_patch`).
   - The parts: this file holds the state, the links and the dock; each window's methods are
     in 50_wg_editor_<window>.js, added to WgEditor in ORDER after it (Object.assign).
   - The window furniture - docking and folding panels, the toolbar, flyouts, the dialogs'
     sections, previews and drag feedback - is 51_wg_editor_ui.js (`WgUI`).

   The lists come from the shell (`editor_tags`, `editor_records`, `editor_cell_refs`,
   `cells`); a record's contents and every change from Wraithguard, over the `links` the
   launch handed over (`editRecord`, `editSet`, `editRevert`, `editRef`, `editRefSet`,
   `editRefRevert`, `editPending`; gui/editorlink.py). Opened without Wraithguard, it browses but cannot
   edit, and says so.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */

/* Wraithguard: the lists as bytes (WGTB), here rather than in Gardenfell's 03_core.js: the
   page is one script, so 13_mo2.js's connect reads the cells through these as well. */
/** Wraithguard: `WGTB` bytes (`viewcore::wgtb`) -> `{name: [[...row]...]}`.
 *  Column letters: `s` string, `u` u32, `i` i32, `d` f64, `F` a list of f32 (a
 *  Float32Array). Throws on anything malformed - a list that did not read is an error,
 *  never an empty list (Static, 2026-10-13). */
function unpackTables(buf){
  const dv=new DataView(buf), td=new TextDecoder('utf-8'), u8=new Uint8Array(buf);
  let at=0;
  const need=n=>{ if(at+n>buf.byteLength) throw new Error('the list ended early, at byte '+at+' of '+buf.byteLength); };
  const u32=()=>{ need(4); const v=dv.getUint32(at,true); at+=4; return v; };
  const str=()=>{ const n=u32(); need(n); const s=td.decode(u8.subarray(at,at+n)); at+=n; return s; };
  const read={s:str, u:u32,
    i:()=>{ need(4); const v=dv.getInt32(at,true); at+=4; return v; },
    d:()=>{ need(8); const v=dv.getFloat64(at,true); at+=8; return v; },
    F:()=>{ const n=u32(); need(n*4); const v=new Float32Array(n); for(let k=0;k<n;k++) v[k]=dv.getFloat32(at+k*4,true); at+=n*4; return v; }};
  need(12);
  if(String.fromCharCode(u8[0],u8[1],u8[2],u8[3])!=='WGTB') throw new Error('the list is not WGTB bytes');
  at=4; if(u32()!==1) throw new Error('the list is a version this page does not read');
  const out={};
  for(let t=u32(); t>0; t--){
    const name=str(), cols=[...str()];
    for(const c of cols) if(!read[c]) throw new Error('the list has a column of a kind this page does not read: '+c);
    const rows=out[name]=[];
    for(let r=u32(); r>0; r--) rows.push(cols.map(c=>read[c]()));
  }
  if(at!==buf.byteLength) throw new Error('the list has '+(buf.byteLength-at)+' bytes after its last table');
  return out;
}

/** Wraithguard: `WGTB` bytes from `[[name, columns, rows]...]` - a request's bulk numbers
 *  for `Engine.send`, read by `viewcore::wgtb::read` (which refuses anything malformed).
 *  The column letters are `unpackTables`'; an `F` value is any list of numbers. */
function packTables(tables){
  const te=new TextEncoder(), parts=[];
  let size=0;
  const put=(n,set)=>{ const b=new Uint8Array(n); set(new DataView(b.buffer)); parts.push(b); size+=n; };
  const u=v=>put(4,dv=>dv.setUint32(0,v>>>0,true));
  const s=v=>{ const b=te.encode(String(v)); u(b.length); parts.push(b); size+=b.length; };
  const w={s, u, i:v=>put(4,dv=>dv.setInt32(0,v|0,true)), d:v=>put(8,dv=>dv.setFloat64(0,+v,true)),
    F:v=>{ const a=v||[]; u(a.length); put(a.length*4,dv=>{ for(let k=0;k<a.length;k++) dv.setFloat32(k*4,+a[k],true); }); }};
  parts.push(te.encode('WGTB')); size+=4; u(1); u(tables.length);
  for(const [name,cols,rows] of tables){
    s(name); s(cols); u(rows.length);
    for(const row of rows) [...cols].forEach((c,k)=>{ if(!w[c]) throw new Error('no such column kind: '+c); w[c](row[k]); });
  }
  const out=new Uint8Array(size); let at=0;
  for(const b of parts){ out.set(b,at); at+=b.length; }
  return out;
}

/** Wraithguard: a list as bytes (`bytesCmd`, read by `unpackTables` and turned into the
 *  shape the page uses by `shape`). The JSON command of the same list was retired
 *  2026-11-17 (Static): the bytes are the one way. Never a silent empty list (Static,
 *  2026-10-13): the engine refusing is its answer, said as it is; bytes that do not read are
 *  an error naming the list. */
async function listBytes(what, bytesCmd, args, shape){
  const buf=await Engine.bytes(bytesCmd,args||{});
  try{ return shape(unpackTables(buf)); }
  catch(e){ throw new Error('the '+what+' did not read: '+String(e && e.message || e)); }
}

/** The Object Window's tabs, `[[tag, count]...]` (`editor_tags_bytes`). */
function listTags(){
  return listBytes('record types', 'editor_tags_bytes', {}, t=>t.tags);
}

/** Every cell, `{grid:[[x, y, name, region, refs, pathgrid]...], count, interiors:[[name,
 *  refs, pathgrid]...], interiorCount}` (`cells_bytes`). */
function listCells(){
  return listBytes('cell list', 'cells_bytes', {},
    t=>({grid:t.grid, count:t.grid.length, interiors:t.interiors, interiorCount:t.interiors.length}));
}

/** The land textures, `[{id, file}...]` (`textures_bytes`). */
function listLandTextures(){
  return listBytes('land textures', 'textures_bytes', {}, t=>t.textures.map(r=>({id:r[0], file:r[1]})));
}

/** The named cells and the regions, `{cells, regions}` (`scopes_bytes`). */
function listScopes(){
  return listBytes('cell and region names', 'scopes_bytes', {},
    t=>({cells:t.cells.map(r=>r[0]), regions:t.regions.map(r=>r[0])}));
}

/** Where each land texture is painted, `{texture: {cells, regions}}` (`texture_usage_bytes`). */
function listTextureUsage(){
  return listBytes('texture use', 'texture_usage_bytes', {},
    t=>{
      const out={};
      for(const [tex] of t.textures) out[tex]={cells:[], regions:[]};
      for(const [tex, kind, name] of t.uses) (out[tex]||(out[tex]={cells:[], regions:[]}))[kind? 'regions' : 'cells'].push(name);
      return out;
    });
}

/** The mesh and texture files of the overlay, `{meshes, textures}` (`assets_bytes`). */
function listAssets(){
  return listBytes('asset list', 'assets_bytes', {},
    t=>({meshes:t.meshes.map(r=>r[0]), textures:t.textures.map(r=>r[0])}));
}

/** One cell's references for the Cell View, `{name, refCell, plugins, rows:[[key, id, tag,
 *  [x, y, z], plugin, owner, disabled]...]}` (`editor_cell_refs_bytes`); `disabled`: the
 *  reference has ZNAM (a save's disabled flag; the Construction Set cannot set it). */
function listCellRefs(cell){
  return listBytes('references of '+cell, 'editor_cell_refs_bytes', {cell},
    t=>({name:t.meta[0][0], refCell:t.meta[0][1], plugins:t.plugins.map(p=>p[0]),
         rows:t.rows.map(r=>[r[0], r[1], r[2], [r[3], r[4], r[5]], r[6], r[7], !!(r[8]&1)])}));
}

/** Rotations as the game stores them (the Euler angles `refMatrix` reads), turned the
 *  ways the render window needs: about a world axis, and an axis laid along a normal. */
const EdMath={
  /** The 3x3 a rotation makes (rows), as `refMatrix` builds it. */
  mat(rot){ const m=refMatrix([0,0,0], rot, 1); return [[m[0],m[1],m[2]],[m[4],m[5],m[6]],[m[8],m[9],m[10]]]; },
  mul(a,b){ return a.map((r,i)=>[0,1,2].map(j=>r[0]*b[0][j]+r[1]*b[1][j]+r[2]*b[2][j])); },
  /** The angles back from a 3x3 (the inverse of `mat`). */
  euler(m){
    const sy=Math.max(-1, Math.min(1, m[0][2]));
    const b=-Math.asin(sy);
    if(Math.abs(sy)<0.99999){
      return [-Math.atan2(-m[1][2], m[2][2]), b, -Math.atan2(-m[0][1], m[0][0])];
    }
    // Gimbal lock: the X and Z turns are one turn; all of it goes to Z.
    return [0, b, -Math.atan2(m[1][0], m[1][1])];
  },
  /** `rot` turned by `a` radians about world axis `k` (0 X, 1 Y, 2 Z) - the same way a
   *  turn of that angle alone would turn an unrotated object. */
  turnWorld(rot, k, a){
    const d=[0,0,0]; d[k]=a;
    return this.euler(this.mul(this.mat(d), this.mat(rot)));
  },
  /** `rot` turned so its local axis `axis` ('+z', '-x'...) points along normal `n`, by
   *  the smallest turn (so it keeps its heading as far as it can). */
  alignAxis(rot, axis, n){
    const k={x:0, y:1, z:2}[axis[1]], sign=axis[0]==='-'? -1 : 1;
    const M=this.mat(rot);
    const a=[M[0][k]*sign, M[1][k]*sign, M[2][k]*sign];   // the axis in the world now
    const c=[a[1]*n[2]-a[2]*n[1], a[2]*n[0]-a[0]*n[2], a[0]*n[1]-a[1]*n[0]];
    const sn=Math.hypot(c[0],c[1],c[2]), cs=a[0]*n[0]+a[1]*n[1]+a[2]*n[2];
    if(sn<1e-9){
      if(cs>0) return rot.slice();
      // Opposite: half a turn about any axis square to it.
      const q=Math.abs(a[0])<0.9? [1,0,0] : [0,1,0];
      const u=[a[1]*q[2]-a[2]*q[1], a[2]*q[0]-a[0]*q[2], a[0]*q[1]-a[1]*q[0]], L=Math.hypot(u[0],u[1],u[2]);
      return this.euler(this.mul(this.axisAngle(u.map(v=>v/L), Math.PI), M));
    }
    return this.euler(this.mul(this.axisAngle(c.map(v=>v/sn), Math.atan2(sn, cs)), M));
  },
  /** Rodrigues: the 3x3 turning by `t` about unit axis `u`. */
  axisAngle(u, t){
    const [x,y,z]=u, c=Math.cos(t), s=Math.sin(t), C=1-c;
    return [[c+x*x*C, x*y*C-z*s, x*z*C+y*s],
            [y*x*C+z*s, c+y*y*C, y*z*C-x*s],
            [z*x*C-y*s, z*y*C+x*s, c+z*z*C]];
  },
};

const WgEditor={
  on:false, el:null, dlg:null, pend:null,
  tag:'STAT', tags:[], rows:[], plugins:[], filter:'', sort:{col:0, dir:1},
  cells:null, cellFilter:'', cellSel:null, refs:[],
  edited:new Set(),          // "TAG:id lower" with changes waiting in the pool
  made:[],                   // records the patch makes ("Make a copy as"), from the pool
  patchOnly:false,           // the Object Window shows only what the patch changes or makes
  filterCase:false,          // "Aa": the plain filter is case-sensitive (a pref)
  filterRegex:false,         // ".*": the plain filter is a regular expression (a pref)
  modOnly:false,             // "Modified only": rows modified, new or deleted (a pref)
  clearOnTab:true,           // the filter text is cleared when the record-type tab changes (a pref, CSSE's default)
  iconDir:'',                // a folder of replacement icons, drawn before the data folders' (a pref; CSSE's icon overrides)
  editedCells:new Set(),     // cell keys (lower) whose references the patch changes or adds
  record:null,               // the dialog's {tag, id, plugins}
  refRec:null,               // or, for a placed object, {cell, origin, refr, plugins}
  live:new Map(),            // "origin:refr" lower -> pending changes, drawn in place
  liveNew:new Map(),         // cell key lower -> [{uid, tag, fields}]: new references, drawn
  _sel:null,                 // the selected reference: {hit, ref}, ref {cell, origin, refr} or {cell, uid}
  _group:[],                 // Ctrl+click's selection, in the order picked: [{hit, ref}]
  _liveSig:'[[],[]]',        // changes when `live` does: part of the preview's scene key
  NUDGE:8,                   // units a nudge moves (Shift: 8x); degrees a turn (Shift: 8x)
  held:new Set(),            // Z, X, Y held: the drag's axis keys
  TURN:0.01,                 // radians a pixel of Shift-drag turns
  snapAxis:'+z',             // Alt-drag onto a surface: the object's axis turned to its normal ('' keeps the turn)
  scaleTogether:false,       // CSSE's group scaling (Q menu): several scale about their middle, not each in place
  rotWorld:true,             // Shift-drag turns about the world's axes (CSSE's default) or the object's own
  gridOn:false, grid:64,     // the Construction Set's Snap to Grid: moves land on a multiple of `grid` units (G); 64 is its default
  snapAll:true,              // CSSE's legacy snap: a free drag with snap on snaps x, y and z of the result, not only the axes moved (off: only those)
  angleOn:false, angle:45,   // and Snap to Angle: turns go in steps of `angle` degrees (Shift+G); 45 is its default
  mul:{objMove:1, objRot:1, camRot:1, camZoom:1, camPan:1, land:1},   // Preferences (showPrefs): multipliers of the drag, camera and land-brush speeds, 0.1 - 10, 1 as the viewer was
  _undo:[], _redo:[],        // reference changes made here, to take back (Ctrl+Z) and make again (Ctrl+Y)
  _clip:null,                // Ctrl+C's object: {tag, id, model, rotation, scale, world} (+ `items`, all of them, when several), placed by Ctrl+V (all, in front of the camera), Ctrl+Shift+V (the first only) or Ctrl+D (copy, then the first); the Quick Menu keeps paste in place (at `world`, as it was) and under the pointer
  ROW_CAP:600,

  /** The tags' names, for the tabs; anything else shows as its tag. */
  NAMES:{STAT:'Static', ACTI:'Activator', DOOR:'Door', CONT:'Container', LIGH:'Light', MISC:'Misc item',
    WEAP:'Weapon', ARMO:'Armor', CLOT:'Clothing', BOOK:'Book', ALCH:'Potion', INGR:'Ingredient', APPA:'Apparatus',
    LOCK:'Lockpick', PROB:'Probe', REPA:'Repair item', NPC_:'NPC', CREA:'Creature', LEVI:'Leveled item',
    LEVC:'Leveled creature', SPEL:'Spell', ENCH:'Enchantment', SCPT:'Script', FACT:'Faction', RACE:'Race',
    CLAS:'Class', BSGN:'Birthsign', REGN:'Region', SOUN:'Sound', SNDG:'Sound generator', BODY:'Body part',
    GMST:'Game setting', GLOB:'Global', DIAL:'Dialogue', LTEX:'Land texture', SKIL:'Skill', MGEF:'Magic effect'},

  /** The Editor's links: the viewer's own Editor's, once `nativeLinks` has opened it -
   *  each named `native:<link>`, answered by editcore (`editor_link`). No host hands any
   *  over since 5.0: the Python app's loopback links went with it (2026-11-10). */
  links(){ return this._ownLinks||{}; },
  canEdit(){ return !!this.links().editRecord; },

  /** Part of the preview's scene key: the pending changes, and what the layers hide. */
  get liveSig(){ return this._liveSig+'|'+this.layerSig(); },

  /** A reference's key as the render window names it: `origin:refr`, or `new:uid`. */
  refKeyOf(ref){ return ref.uid? 'new:'+ref.uid : (ref.origin+':'+ref.refr).toLowerCase(); },
  /** What names a reference to Wraithguard. */
  refBody(ref){
    return ref.uid? {cell:ref.cell, uid:ref.uid}
      : Object.assign({cell:ref.cell, origin:ref.origin, refr:ref.refr}, ref.plugins? {plugins:ref.plugins} : {});
  },

  /** The topbar's "Editor" switch, once an install is connected (not in the mesh viewer). */
  button(){
    if($('#btnEditor') || (typeof WgMeshView==='object' && WgMeshView.on)) return;
    const after=$('#btnReport'); if(!after) return;
    const b=document.createElement('button');
    b.className='btn dim'; b.id='btnEditor'; b.textContent='Editor';
    b.title='The Construction Set\'s Object Window and Cell View beside the render window: browse every record and cell, and change records - the changes go to Wraithguard\'s patch pool';
    b.onclick=()=> this.on? this.leave() : this.enter();
    after.insertAdjacentElement('afterend', b);
  },

  async enter(){
    if(this.on) return;
    // One view mode at a time: the Land view's last stroke goes to the patch first.
    if(typeof WgLand==='object' && WgLand.on) await WgLand.leave();
    this.on=true;
    if(App.syncVpHint) App.syncVpHint();
    this.loadPrefs();
    this.hookTints();
    document.body.classList.add('wgEditMode');
    this.applyPanels();
    const i=document.querySelector('#brand i'); if(i) i.textContent='Editor';
    document.title='Wraithguard - Editor';
    const b=$('#btnEditor'); if(b) b.classList.add('on');
    this.hookDrop();
    this.fileDropArm();
    this.dock();
    WgUI.onEnter();
    // The program on its own: open the viewer's Editor on the install before the windows
    // ask whether they can edit.
    try{ await this.nativeLinks(); }catch(_){}
    try{
      this.tags=await listTags();
    }catch(e){ toast(String(e.message||e),'err',5000); this.tags=[]; }
    if(!this.tags.some(t=>t[0]===this.tag) && this.tags.length) this.tag=this.tags[0][0];
    this.fillTabs();
    await Promise.all([this.loadTag(this.tag), this.loadCells(), this.refreshPending()]);
    this.startPoll();
  },

  leave(){
    this.on=false;
    if(this.waterHidden) this.setWaterHidden(false);
    if(App.syncVpHint) App.syncVpHint();
    this.stopPoll();
    if(typeof WgPath==='object' && WgPath.on) WgPath.stop();
    if(App.R && App.R.setSelection) App.R.setSelection(null);
    if(App.R && App.R.setTintGroups) App.R.setTintGroups(null);
    document.body.classList.remove('wgEditMode');
    this.applyPanels();
    const i=document.querySelector('#brand i'); if(i) i.textContent='Cell Preview';
    document.title='Wraithguard - Cell Preview';
    const b=$('#btnEditor'); if(b) b.classList.remove('on');
    if(this.dlg) this.dlg.hidden=true;
    if(this.pend) this.pend.hidden=true;
    WgUI.onLeave();
  },

  /* ---- the dock ------------------------------------------------------------------- */

  dock(){
    if(this.el){ this.el.hidden=false; return; }
    const d=document.createElement('div');
    d.id='edDock';
    d.innerHTML=
      '<div class="edPane" id="edObjects">'+
        '<div class="edHead"><b>Object Window</b><span style="flex:1"></span>'+
          '<button class="btn sm" id="edFileBtn" title="The Construction Set\'s File menu: Import Data and Export Data, its tab-separated text tables">File</button> '+
          '<button class="btn sm" id="edDialBtn" title="Topics and their responses, in the order the engine reads them">Dialogue</button> '+
          '<button class="btn sm" id="edLayersBtn" title="Groups of references shown or hidden in the render window">Layers</button> '+
          '<button class="btn sm" id="edLuaBtn" title="The load order\'s OpenMW Lua scripts, checked by the engine: conflicts, missing files, per-frame costs">Lua</button> '+
          '<button class="btn sm" id="edPendBtn" title="The changes waiting in Wraithguard\'s patch pool">Pending</button></div>'+
        '<div class="edTabs" id="edTabs"></div>'+
        '<div class="edTabsMore"><button class="btn dim sm" id="edTabsAll" title="Every record type, or the first rows of them">▾ All types</button></div>'+
        '<div class="edBar"><input class="fld" id="edFilter" placeholder="Filter: id, name, model, columns (Ctrl+F)" spellcheck="false">'+
          '<button class="btn dim ic" id="edFilterCase" title="Match case (Aa): the filter tells upper and lower case apart. Off by default. Plain filter only; not used by All fields">Aa</button>'+
          '<button class="btn dim ic" id="edFilterRegex" title="Regular expression (.*): the filter is a pattern (it still honors Aa). Off by default. A pattern that does not parse matches nothing. Plain filter only; not used by All fields">.*</button>'+
          '<label class="from" title="Search every field of the records, as CSSE\'s filter does - the words must all match:\n  text - any field contains it\n  path:text - a field whose path has \'path\' contains it (script:, data.weight:5; path: alone - it is set)\n  path=value, path!=value - equal or not\n  path>n, path<n, path>=n, path<=n - a number compared\nQuote a phrase with spaces in it."><input type="checkbox" id="edFilterAll"> All fields</label>'+
          '<button class="btn dim ic" id="edSaved" title="Saved searches (OpenMW-CS\'s named filters): keep this one under a name, or run one">★</button>'+
          '<label class="from" title="Only the records the patch changes or makes - the active file"><input type="checkbox" id="edPatchOnly"> Patch only</label>'+
          '<label class="from" title="Only the records that differ from the masters:\n  modified - defined by a master and changed by a later plugin\n  new - not in any master\n  deleted - the last plugin that has it deletes it (D)\nRows are tinted the same way: amber modified, green new, red deleted"><input type="checkbox" id="edModOnly"> Modified only</label>'+
          '<input class="fld" id="edNewId" placeholder="New id" spellcheck="false" maxlength="31" style="width:110px;margin-left:6px">'+
          '<button class="btn sm" id="edNew" title="A blank record of this type under that id, made by the patch (Insert); a new NPC or creature starts as the Construction Set starts one">New</button>'+
          '<button class="btn dim ic edWrapBtn" id="edWrapObj" title="Wrap long names and paths onto more lines, or keep each row to one line">↵</button>'+
          '<span class="from" id="edCount"></span></div>'+
        '<div class="edTable" id="edTable"></div>'+
        '<div class="edPrevBox" id="edPrev" hidden></div>'+
      '</div>'+
      '<div class="edPane" id="edCells">'+
        '<div class="edHead"><b>Cell View</b><span style="flex:1"></span><span class="from" id="edCellName"></span></div>'+
        '<div class="edBar"><input class="fld" id="edCellFilter" placeholder="Filter cells" spellcheck="false" title="Shows the cells whose name or grid has this in it">'+
          '<label class="from" title="Only the cells whose references the patch changes or adds"><input type="checkbox" id="edCellsMod"> Modified only</label>'+
          '<button class="btn dim ic edWrapBtn" id="edWrapCells" title="Wrap long cell and object names onto more lines, or keep each row to one line">↵</button></div>'+
        '<div class="edSplit"><div class="edTable" id="edCellList"></div><div class="edTable" id="edRefList"></div></div>'+
      '</div>';
    const main=$('#main')||document.body;
    main.insertBefore(d, main.firstChild);
    this.el=d;
    d.querySelector('#edFilter').oninput=e=>{ this.filter=e.target.value; this.resetLimit('objects'); if(this.filterAll) this.searchSoon(); else this.drawRows(); };
    d.querySelector('#edFilterAll').onchange=e=>{
      this.filterAll=e.target.checked;
      d.querySelector('#edFilter').placeholder=this.filterAll? 'Search every field: text, path:text, path=value, path>n (Ctrl+F)' : 'Filter: id, name, model, columns (Ctrl+F)';
      if(this.filterAll && !this.canEdit()){ toast('Searching every field needs the Editor open on an OpenMW setup (see Messages)','warn',4000); }
      this._search=null; this.resetLimit('objects');
      if(this.filterAll) this.searchSoon(); else this.drawRows();
    };
    d.querySelector('#edPatchOnly').onchange=e=>{ this.patchOnly=e.target.checked; this.drawRows(); };
    this.loadPrefs();
    const modOnly=d.querySelector('#edModOnly'); modOnly.checked=!!this.modOnly;
    modOnly.onchange=e=>{ this.modOnly=e.target.checked; this.savePrefs(); this.resetLimit('objects'); this.drawRows(); };
    for(const [id, key] of [['#edFilterCase','filterCase'],['#edFilterRegex','filterRegex']]){
      const b=d.querySelector(id); b.classList.toggle('on', !!this[key]);
      b.onclick=()=>{ this[key]=!this[key]; b.classList.toggle('on', this[key]); this.savePrefs(); this.resetLimit('objects'); this.drawRows(); };
    }
    d.querySelector('#edSaved').onclick=e=>this.savedMenu(e);
    d.querySelector('#edNewId').onkeydown=e=>{ if(e.key==='Enter') this.insertRecord(); e.stopPropagation(); };
    d.querySelector('#edNew').onclick=()=>this.insertRecord();
    d.querySelector('#edCellsMod').onchange=e=>{ this.cellsModOnly=e.target.checked; this.resetLimit('cells'); this.drawCells(); };
    d.querySelector('#edCellFilter').oninput=e=>{ this.cellFilter=e.target.value; this.resetLimit('cells'); this.drawCells(); };
    d.querySelector('#edPendBtn').onclick=()=>this.showPending();
    d.querySelector('#edLayersBtn').onclick=()=>this.showLayers();
    d.querySelector('#edFileBtn').onclick=e=>{ e.stopPropagation(); this.fileMenu(e.currentTarget); };
    d.querySelector('#edDialBtn').onclick=()=>this.showDialogue();
    d.querySelector('#edLuaBtn').onclick=()=>this.showLua();
    const tabsAll=d.querySelector('#edTabsAll');
    const tabsOpen=on=>{ d.querySelector('#edTabs').classList.toggle('all', on); tabsAll.textContent=on? '▴ Fewer types' : '▾ All types';
                         const st=WgUI.state(); st.tabsAll=on; WgUI.save(); };
    tabsAll.onclick=()=>tabsOpen(!d.querySelector('#edTabs').classList.contains('all'));
    if(WgUI.state().tabsAll) tabsOpen(true);
    for(const [id, pane] of [['#edWrapObj','#edTable'],['#edWrapCells','#edCells']]){
      const b=d.querySelector(id), key='wrap'+id;
      const set=on=>{ d.querySelector(pane).classList.toggle('edWrapOn', on); b.classList.toggle('on', on); const st=WgUI.state(); st[key]=on; WgUI.save(); };
      b.onclick=()=>set(!b.classList.contains('on'));
      if(WgUI.state()[key]) set(true);
    }
  },

};
