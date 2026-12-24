/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Q menu, its settings and QuickStart, layers, and the selection of several (Ctrl+click).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- the Q menu's settings and QuickStart ---------------------------------------------- */

  /** The Q menu's choices, kept in this viewer. */
  loadPrefs(){
    if(this._prefsRead) return;
    this._prefsRead=true;
    try{
      const p=JSON.parse(localStorage.getItem('wgEditorPrefs')||'null');
      if(p && typeof p==='object'){
        if(typeof p.snapAxis==='string' && ['+z','-z','+x','-x','+y','-y',''].includes(p.snapAxis)) this.snapAxis=p.snapAxis;
        if(typeof p.rotWorld==='boolean') this.rotWorld=p.rotWorld;
        if(typeof p.gridOn==='boolean') this.gridOn=p.gridOn;
        if(typeof p.angleOn==='boolean') this.angleOn=p.angleOn;
        if(Number.isFinite(p.grid) && p.grid>0) this.grid=p.grid;
        if(Number.isFinite(p.angle) && p.angle>0) this.angle=p.angle;
        if(typeof p.snapAll==='boolean') this.snapAll=p.snapAll;
        if(typeof p.showOri==='boolean') this.showOri=p.showOri;
        if(typeof p.showTfh==='boolean') this.showTfh=p.showTfh;
        if(typeof p.scaleTogether==='boolean') this.scaleTogether=p.scaleTogether;
        if(typeof p.filterCase==='boolean') this.filterCase=p.filterCase;
        if(typeof p.filterRegex==='boolean') this.filterRegex=p.filterRegex;
        if(typeof p.modOnly==='boolean') this.modOnly=p.modOnly;
        if(typeof p.clearOnTab==='boolean') this.clearOnTab=p.clearOnTab;
        if(typeof p.iconDir==='string'){ this.iconDir=p.iconDir; App.iconDir=p.iconDir||''; }
        if(p.mul && typeof p.mul==='object') for(const k of this.MUL_KEYS) if(k in p.mul) this.mul[k]=this.clampMul(p.mul[k]);
      }
    }catch(_){ }
  },
  savePrefs(){
    try{ localStorage.setItem('wgEditorPrefs', JSON.stringify({snapAxis:this.snapAxis, rotWorld:this.rotWorld,
      gridOn:this.gridOn, grid:this.grid, angleOn:this.angleOn, angle:this.angle, snapAll:this.snapAll!==false,
      showOri:this.showOri!==false, showTfh:this.showTfh!==false, scaleTogether:!!this.scaleTogether,
      filterCase:!!this.filterCase, filterRegex:!!this.filterRegex, modOnly:!!this.modOnly, clearOnTab:this.clearOnTab!==false, iconDir:this.iconDir||'', mul:Object.assign({}, this.mul)})); }catch(_){ }
  },

  /* ---- a folder of replacement icons (CSSE's icon overrides) ---------------------------
     Icons drawn from this folder before any data folder's: it holds what `Icons\` holds
     (`m\tx_sword.tga` for `Icons\m\tx_sword.tga`), looked for as the game looks (a .tga or
     .bmp as .dds first: `cs-ghidra/archive/r19.md` 1). Only what the Editor draws: the game and
     every check of the load order still see the data folders' own icons. */

  /** Asks for the folder, keeps it (a pref), and draws the icons again from it. */
  async chooseIconDir(){
    const p=await Engine.pick('open', {directory:true, title:'A folder of replacement icons (laid out as Icons)'});
    if(!p) return null;
    return this.setIconDir(String(p));
  },
  /** The folder of replacement icons, or none (''): kept, and every icon drawn again. */
  setIconDir(dir){
    this.iconDir=String(dir||'');
    App.iconDir=this.iconDir;
    this.savePrefs();
    if(typeof dropIconTextures==='function') dropIconTextures();
    if(typeof WgForms==='object') document.querySelectorAll('#edFIcon').forEach(img=>WgForms.showIcon(img, img.dataset.icon||''));
    toast(this.iconDir? 'Icons are drawn from '+this.iconDir+' first' : 'Icons are drawn from the data folders','ok',3500);
    return this.iconDir;
  },

  /* ---- Preferences: the Construction Set's speeds, as multipliers ---------------------- */

  MUL_KEYS:['objMove','objRot','camRot','camZoom','camPan','land'],
  MUL_MIN:0.1, MUL_MAX:10,

  /** A multiplier within 0.1 - 10; anything that is not a number is 1 (the default). */
  clampMul(v){
    if(v===''|| v==null) return 1;
    v=Number(v);
    if(!Number.isFinite(v)) return 1;
    return Math.max(this.MUL_MIN, Math.min(this.MUL_MAX, v));
  },
  /** One of the multipliers (objMove, objRot, camRot, camZoom, camPan, land); 1 leaves things as they were. */
  prefMul(k){ this.loadPrefs(); const v=this.mul[k]; return v==null? 1 : v; },
  /** Sets one (clamped), keeps it with the other settings, and returns what it became. */
  setMul(k, v){
    if(!this.MUL_KEYS.includes(k)) return 1;
    this.loadPrefs();
    this.mul[k]=this.clampMul(v);
    this.savePrefs();
    return this.mul[k];
  },

  /** The Preferences panel: the Construction Set's Preferences that the Editor has - how fast
   *  objects move and turn, how fast the camera orbits, zooms and pans, how strong the land
   *  brushes are (the Snap settings are in the Transform menu). */
  showPrefs(){
    this.loadPrefs();
    if(!this.prefEl){
      const d=document.createElement('div');
      d.id='edPrefs'; d.className='ori'; d.hidden=true;
      d.appendChild(wgEl('div',{class:'orihead'}, wgEl('b',{},'Preferences'), wgEl('span',{style:'flex:1'}),
        wgEl('button',{class:'btn dim ic',id:'edPrX',title:'Close'},'\u2715')));
      const body=wgEl('div',{class:'oribody'});
      const rows=[
        ['objMove','Object move speed','How far a drag moves an object, as a multiple of the cursor\'s travel (1 is as it was)'],
        ['objRot','Object rotate speed','How far a drag turns an object (1 is as it was)'],
        ['camRot','Camera rotate speed','The render window\'s orbit and look turn, while the Editor is on'],
        ['camZoom','Camera zoom speed','The wheel\'s zoom step, while the Editor is on'],
        ['camPan','Camera pan speed','The render window\'s pan, while the Editor is on'],
        ['land','Landscape edit multiplier','Scales the strength of the land brushes (height and color)'],
      ];
      for(const [k,label,title] of rows){
        const inp=wgEl('input',{class:'fld',type:'number',min:String(this.MUL_MIN),max:String(this.MUL_MAX),step:'0.1','data-mul':k,value:String(this.prefMul(k))});
        inp.addEventListener('keydown', e=>e.stopPropagation());
        inp.onchange=()=>{ inp.value=String(this.setMul(k, inp.value)); };
        body.appendChild(wgEl('div',{class:'orirow',title},wgEl('span',{class:'k'},label),wgEl('span',{class:'v'},inp)));
      }
      body.appendChild(wgEl('div',{class:'orirow'},wgEl('span',{class:'v'},
        wgEl('button',{class:'btn sm dim',id:'edPrReset',title:'Every speed back to 1'},'Reset'))));
      body.appendChild(wgEl('div',{class:'hint'},'Speeds are multipliers, 0.1 to 10; 1 is the viewer\'s own pace. Snap to grid and angle are in the Transform menu. '+
        'The view distance is the viewport bar\'s own slider (it shows in rooms; outside, the cell rings decide). '+
        'There is no autosave setting: your edits are kept as you make them, in the journal beside the patch.'));
      d.appendChild(body);
      WgUI.mount(d);
      d.querySelector('#edPrX').onclick=()=>{ d.hidden=true; };
      d.querySelector('#edPrReset').onclick=()=>{ for(const k of this.MUL_KEYS) this.setMul(k, 1); this.prefSync(); };
      this.prefEl=d;
    }
    this.prefSync();
    this.prefEl.hidden=false;
    return this.prefEl;
  },
  prefSync(){
    if(!this.prefEl) return;
    this.prefEl.querySelectorAll('[data-mul]').forEach(i=>{ i.value=String(this.prefMul(i.dataset.mul)); });
  },

  /** The inspector (ORI) and the full help (TFH) shown or not while editing - picking
   *  still selects; only the panels stay out of the way. */
  setPanels(which, on){
    if(which==='ori') this.showOri=on; else if(which==='tfh') this.showTfh=on;
    this.applyPanels(); this.savePrefs();
    if(typeof WgUI==='object') WgUI.refresh();
    toast((which==='ori'? 'Inspector (ORI)' : 'Full help (TFH)')+(on? ' shown' : ' hidden')+' in the Editor','ok',1500);
  },
  applyPanels(){
    const b=document.body;
    b.classList.toggle('edNoOri', this.on && this.showOri===false);
    b.classList.toggle('edNoTfh', this.on && this.showTfh===false);
  },

  /** CSSE's QuickStart: the cell and the view the viewer opens on when it is launched
   *  without one. `{cell, cam}` or null. */
  quickStart(){
    try{
      const q=JSON.parse(localStorage.getItem('wgEditorQuickStart')||'null');
      return (q && q.cell && typeof q.cell==='object')? q : null;
    }catch(_){ return null; }
  },
  setQuickStart(){
    const sel=App.cellSel, R=App.R;
    if(!sel) return toast('Open a cell first','warn',3000);
    const q={cell:{kind:sel.kind, x:sel.x, y:sel.y, name:sel.name, label:sel.label}, cam:R && R.cam? Object.assign({}, R.cam) : null};
    try{ localStorage.setItem('wgEditorQuickStart', JSON.stringify(q)); }catch(_){ return toast('This viewer cannot keep it','err',4000); }
    toast('QuickStart: '+(sel.label||sel.name||(sel.x+','+sel.y))+' opens next time','ok',3000);
  },

  /* ---- layers and the Q menu ----------------------------------------------------------- */

  /** The layers: [{name, visible, keys:[refKey]}], kept in this viewer (localStorage). */
  layers(){
    if(this._layers) return this._layers;
    let L=null;
    try{ L=JSON.parse(localStorage.getItem('wgEditorLayers')||'null'); }catch(_){ }
    this._layers=Array.isArray(L)? L.filter(l=>l && typeof l.name==='string' && Array.isArray(l.keys)) : [];
    // CSSE's "Hidden" layer always exists (and cannot be removed): the first, and not numbered.
    if(!this._layers.some(l=>l.name===this.HIDDEN)) this._layers.unshift({name:this.HIDDEN, visible:true, keys:[]});
    return this._layers;
  },
  HIDDEN:'Hidden',
  /** The layers the digit keys and the panel number, 1 on: every one but Hidden (so the
   *  numbers stay what they were before Hidden was always there). */
  numbered(){ return this.layers().filter(l=>l.name!==this.HIDDEN); },
  /** Removes a layer (its references are shown again); "Hidden" is CSSE's own and stays. */
  removeLayer(l){
    if(!l || l.name===this.HIDDEN){ toast('The Hidden layer cannot be removed (it can be emptied)','warn',2500); return false; }
    const L=this.layers(), i=L.indexOf(l);
    if(i<0) return false;
    L.splice(i, 1);
    this.layersChanged();
    return true;
  },
  saveLayers(){
    try{ localStorage.setItem('wgEditorLayers', JSON.stringify(this._layers||[])); }catch(_){ }
  },
  /** The references the layers hide, by key (lower case). */
  hiddenKeys(){
    const out=new Set();
    for(const l of this.layers()) if(!l.visible) for(const k of l.keys) out.add(String(k).toLowerCase());
    // Isolated: everything else of the loaded cells, as it was when isolated.
    if(this._isolated) for(const k of this._isolated.hide) out.add(k);
    return out;
  },
  layerSig(){ return this.layers().filter(l=>!l.visible).map(l=>l.name+':'+l.keys.length).join(',')+(this._isolated? '|iso'+this._isolated.hide.size : ''); },

  /** The layers changed: the panel and the render window follow, the camera kept. */
  layersChanged(){
    this.saveLayers();
    this.applyTints();
    if(this.lay && !this.lay.hidden) this.drawLayers();
    if(App.R && App.R.cam) App._camAfter=Object.assign({}, App.R.cam);
    if(typeof schedulePreview==='function' && App.cellSel) schedulePreview();
  },

  /** CSSE's layer tint: a layer's references drawn again in its colour (the renderer's
   *  `setTintGroups`), re-applied whenever the loaded objects change. */
  hookTints(){
    const R=App.R;
    if(!R || R._wgTints || typeof R.setTintGroups!=='function') return;
    R._wgTints=true;
    const set=R.setPickables.bind(R);
    R.setPickables=list=>{ set(list); if(this.on) this.applyTints(); };
  },
  applyTints(){
    const R=App.R; if(!R || typeof R.setTintGroups!=='function') return;
    const hex=h=>{ const m=/^#?([0-9a-f]{6})$/i.exec(String(h||'')); if(!m) return null; const n=parseInt(m[1],16); return [(n>>16&255)/255, (n>>8&255)/255, (n&255)/255]; };
    const byKey=new Map((R.pickables||[]).map(p=>[String(p.refKey||'').toLowerCase(), p]));
    const groups=[];
    for(const l of this.layers()){
      const col=l.visible && l.tint? hex(l.tint) : null;
      if(!col) continue;
      const items=l.keys.map(k=>byKey.get(String(k).toLowerCase())).filter(Boolean);
      if(items.length) groups.push({col, items});
    }
    R.setTintGroups(this.on? groups : null);
  },

  /** Puts a reference on a layer (made when new), off every other. */
  toLayer(key, name){
    key=String(key).toLowerCase();
    const L=this.layers();
    for(const l of L) l.keys=l.keys.filter(k=>String(k).toLowerCase()!==key);
    let l=L.find(x=>x.name===name);
    if(!l){ l={name, visible:true, keys:[]}; L.push(l); }
    l.keys.push(key);
    this.layersChanged();
    return l;
  },

  /** The tints a layer is given when Shift+N turns its overlay on and it has no color yet
   *  (the Nth numbered layer takes the Nth, round). */
  // The digits only: the page guard reads a quoted hash string as an element id; the hash goes on where a tint is picked.
  LAYER_TINTS:['ff5252','ffb300','ffee58','66bb6a','26c6da','3fa7ff','7e57c2','ec407a'],
  /** One digit-key step on a layer: `vis` shows or hides it, `tint` turns its overlay on or
   *  off. Returns the toast's words. */
  layerStep(mode, l, n){
    if(mode==='tint'){
      if(l.tint) l.tint=null;
      else{ l.tint=l.lastTint || '#'+this.LAYER_TINTS[(n-1)%this.LAYER_TINTS.length]; l.lastTint=l.tint; }
      this.saveLayers(); this.applyTints();
      if(this.lay && !this.lay.hidden) this.drawLayers();
      return 'Layer '+l.name+(l.tint? ' tinted' : ' tint off');
    }
    l.visible=!l.visible; this.layersChanged();
    return 'Layer '+l.name+(l.visible? ' shown' : ' hidden');
  },
  digitNow(){ return Date.now(); },
  /** CSSE's layer keys: Ctrl+digit shows or hides layer N, Shift+digit tints it; two digits
   *  pressed within 400 ms are one number (12 is layer 12, from 10 on). The first digit acts at
   *  once; the second takes that back when the two-digit layer exists. */
  layerDigit(mode, d){
    const L=this.numbered(), now=this.digitNow(), p=this._dg;
    let num=d;
    if(p && p.mode===mode && now-p.at<=400){
      const n2=p.num*10+d;
      if(L[n2-1]){ if(p.did && L[p.num-1]) this.layerStep(mode, L[p.num-1], p.num); num=n2; }
    }
    this._dg={mode, num, at:now, did:false};
    if(!num) return false;
    const l=L[num-1];
    if(!l){ toast('No layer '+num+' (the Layers panel numbers them)','warn',1800); return true; }
    this._dg.did=true;
    toast(this.layerStep(mode, l, num),'ok',1500);
    return true;
  },

  showLayers(){
    if(!this.lay){
      const d=document.createElement('div');
      d.id='edLayers'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Layers</b><span style="flex:1"></span>'+
        '<button class="btn dim ic" id="edLayersX" title="Close">&#x2715;</button></div><div class="oribody" id="edLayersBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edLayersX').onclick=()=>{ d.hidden=true; };
      this.lay=d;
    }
    this.lay.hidden=false;
    this.drawLayers();
  },

  drawLayers(){
    const body=this.lay.querySelector('#edLayersBody'), L=this.layers();
    let n=0;
    const rows=L.map((l,i)=>{
      const hid=l.name===this.HIDDEN, num=hid? 0 : ++n;
      return wgEl('tr',null,
        wgEl('td',{class:'num',title:hid? 'The Hidden layer is always there' : 'Ctrl+'+num+' shows or hides it, Shift+'+num+' tints it'},hid? '' : num),
        wgEl('td',null,wgEl('input',{type:'checkbox','data-lvis':i,checked:l.visible,title:'Shown'})),
        wgEl('td',null,wgEl('input',{class:'fld','data-lname':i,value:l.name,spellcheck:'false',readonly:hid})),
        wgEl('td',{class:'num'},l.keys.length),
        wgEl('td',null,wgEl('input',{type:'checkbox','data-ltint':i,checked:!!l.tint,title:'Tint its objects'}),' ',
          wgEl('input',{type:'color','data-lcol':i,value:l.tint||l.lastTint||'#3fa7ff',title:'The tint'})),
        wgEl('td',null,hid? null : wgEl('button',{class:'btn dim ic','data-ldrop':i,title:'Remove the layer (its references are shown again)'},'\u2715')));
    });
    wgSet(body,
      wgEl('div',{class:'hint'},'Groups of references, shown or hidden in the render window. Q on an object puts it on one; '+
        'Ctrl+1 to 9 shows or hides the layer of that number, Shift+1 to 9 tints it (two digits pressed quickly: layer 10 and up); the color box sets its tint. '+
        'The Hidden layer is always there. A view only: nothing here is written to the patch.'),
      wgEl('table',{class:'edT'},wgEl('tbody',null,rows)),
      wgEl('div',{class:'orirow'},wgEl('span',{class:'v'},wgEl('button',{class:'btn sm',id:'edLayerNew'},'New layer'),' ',
        wgEl('button',{class:'btn sm',id:'edLayerAll',title:'Every layer shown'},'Show all'))));
    body.querySelectorAll('[data-lvis]').forEach(c=>c.onchange=()=>{ L[+c.dataset.lvis].visible=c.checked; this.layersChanged(); });
    body.querySelectorAll('[data-ltint]').forEach(c=>c.onchange=()=>{
      const l=L[+c.dataset.ltint], col=body.querySelector('[data-lcol="'+c.dataset.ltint+'"]');
      l.tint=c.checked? (col? col.value : '#3fa7ff') : null;
      if(l.tint) l.lastTint=l.tint;
      this.saveLayers(); this.applyTints();
    });
    body.querySelectorAll('[data-lcol]').forEach(c=>c.oninput=()=>{
      const l=L[+c.dataset.lcol]; l.lastTint=c.value;
      if(l.tint){ l.tint=c.value; this.saveLayers(); this.applyTints(); }
    });
    body.querySelectorAll('[data-lname]').forEach(c=>{
      c.onchange=()=>{
        const l=L[+c.dataset.lname], v=c.value.trim();
        if(l.name!==this.HIDDEN && v && v!==this.HIDDEN && !L.some((x,j)=>j!==+c.dataset.lname && x.name===v)){ l.name=v; this.saveLayers(); } else this.drawLayers();
      };
      c.onkeydown=e=>{ if(e.key==='Enter') c.blur(); e.stopPropagation(); };
    });
    body.querySelectorAll('[data-ldrop]').forEach(b=>b.onclick=()=>this.removeLayer(L[+b.dataset.ldrop]));
    body.querySelector('#edLayerNew').onclick=()=>{
      let k=1; while(L.some(l=>l.name==='Layer '+k)) k++;
      L.push({name:'Layer '+k, visible:true, keys:[]}); this.layersChanged();
    };
    body.querySelector('#edLayerAll').onclick=()=>{ L.forEach(l=>{ l.visible=true; }); this.layersChanged(); };
  },

  /** The record a selected reference places: {tag, id, model}. */
  selectedRecord(sel){
    const hit=sel.hit;
    let tag='';
    if(sel.ref.uid){ for(const list of this.liveNew.values()) for(const a of list) if(a.uid===sel.ref.uid) tag=a.tag; }
    else if(this._oriRecord && String(this._oriRecord.id).toLowerCase()===String(hit.id).toLowerCase()) tag=this._oriRecord.tag;
    return {tag, id:hit.id, model:hit.model||CellData.models.get(String(hit.id).toLowerCase())||''};
  },

  /* ---- the selection of several (Ctrl+click), as CSSE's Q menu works on it ------------- */

  /** The Ctrl+click selection still in view, in the order picked. */
  group(){
    const R=App.R; if(!R || !this.on) return [];
    // A redrawn scene has new objects for the same references: follow them by key.
    const byKey=new Map((R.pickables||[]).map(p=>[String(p.refKey||'').toLowerCase(), p]));
    let moved=false;
    for(const g of this._group){
      const now=byKey.get(String(g.hit.refKey||'').toLowerCase());
      if(now && now!==g.hit){ g.hit=now; moved=true; }
    }
    if(moved) this.syncSel();
    return this._group.filter(g=>byKey.has(String(g.hit.refKey||'').toLowerCase()) && g.hit.m && g.hit.wpos);
  },
  clearGroup(){
    this._group=[];
    this.syncSel();
    if(App.R) App.R.setStaticHighlight(this._sel && this._sel.hit? [this._sel.hit] : null);
  },
  /** Ctrl+click: the object in or out of the selection (the one selected before starting it). */
  async toggleGroup(hit){
    if(!this.on || !this.canEdit() || !hit || !hit.refKey) return false;
    const key=String(hit.refKey).toLowerCase();
    if(!this._group.length && this._sel && this._sel.hit && String(this._sel.hit.refKey).toLowerCase()!==key)
      this._group.push({hit:this._sel.hit, ref:this._sel.ref});
    const at=this._group.findIndex(g=>String(g.hit.refKey).toLowerCase()===key);
    if(at>=0) this._group.splice(at, 1);
    else{
      const ref=await this.refOfHit(hit);
      if(!ref){ toast('That object cannot be edited','warn',2500); return true; }
      this._group.push({hit, ref});
    }
    this.syncSel();
    if(App.R) App.R.setStaticHighlight(null);
    toast(this._group.length+' selected - Q for what to do with them, Esc to clear','ok',2000);
    return true;
  },

  /** Q with several selected: CSSE's - align to the last picked, randomize, reset. */
  groupMenu(x, y, group){
    if(!this.qm){
      const m=document.createElement('div');
      m.id='edQ'; m.className='ori'; m.hidden=true;
      document.body.appendChild(m);
      this.qm=m;
    }
    const m=this.qm, last=group[group.length-1];
    this._qmAt= x==null? null : [x, y];
    const items=[
      ['pos', 'Align position to '+(last.hit.id||'the last picked')],
      ['rot', 'Align rotation to the last picked'],
      ['rotFirst', 'Align rotation to the first picked'],
      ['scl', 'Align scale to the last picked'],
      ['-'],
      ['rrot', 'Randomize rotation (about Z)'],
      ['rscl', 'Randomize scale (asks for the range)'],
      ['rpos', 'Randomize position (±32 units)'],
      ['-'],
      ['rot0', 'Reset rotation'],
      ['scl1', 'Reset scale'],
      ['water', this.waterHidden? 'Show water' : 'Hide water'],
      ['scaletog', 'Scale together: '+(this.scaleTogether? 'on' : 'off')],
      ['drop', 'Drop each to the ground'],
      ['phys', 'Physics…'],
      ['hide', 'Hide (layer "Hidden")'],
      ['clear', 'Clear the selection ('+group.length+')'],
      this._clip? ['pasteHere', 'Paste in place (where it was copied from)'] : null,
      this._clip? ['pastePointer', 'Paste under the pointer'] : null,
      ['-'],
      ['transform', 'Transform… (move, turn, scale by numbers)', 'Ctrl+T'],
      ['prefab', 'Keep as a prefab…', 'Ctrl+Shift+P'],
    ].filter(Boolean);
    return this.showMenu(m, x, y, items, a=>this.groupAction(a, group));
  },

  async groupAction(a, group){
    if(a==='pasteHere') return this.paste('here');
    if(a==='pastePointer') return this.paste('pointer', this._qmAt);
    const last=group[group.length-1], rest=group.slice(0, -1);
    const rnd=(lo, hi)=>lo+Math.random()*(hi-lo);
    // Every reference's change in one step (sendRefs), as a group's drag sends it.
    const each=async(fn)=>this.sendRefs((a==='pos'||a==='rot'||a==='scl'? rest : group).map(g=>[g.ref, fn(g)]));
    if(a==='clear') return this.clearGroup();
    if(a==='water') return this.toggleWater();
    if(a==='rotFirst') return this.alignToFirst(group);
    if(a==='rrot') return this.randomizeTurns(group);
    if(a==='rscl') return this.randomizeScale(group);
    if(a==='scaletog') return this.toggleScaleTogether();
    if(a==='transform') return this.showTransform();
    if(a==='prefab') return WgFlow.keepPrefab();
    if(a==='hide'){
      for(const g of group) this.toLayer(this.refKeyOf(g.ref), 'Hidden').visible=false;
      this._group=[]; this._sel=null; this.syncSel(); return this.layersChanged();
    }
    if(a==='phys') return WgPhysics.toggle();
    if(a==='drop'){
      this.drop(group);
      return;
    }
    const ok=await each(g=>{
      const h=g.hit;
      if(a==='pos') return [['translation', last.hit.wpos.slice()]];
      if(a==='rot') return [['rotation', (last.hit.rot||[0,0,0]).slice()]];
      if(a==='scl') return [['scale', last.hit.scale||1]];
      if(a==='rpos') return [['translation', [h.wpos[0]+rnd(-32,32), h.wpos[1]+rnd(-32,32), h.wpos[2]]]];
      if(a==='rot0') return [['rotation', [0,0,0]]];
      if(a==='scl1') return [['scale', 1]];
      return null;
    });
    if(ok) toast(group.length+' changed','ok',2000);
  },

  /* ---- CSSE's render-window extras: water, align, randomize, the camera at a door ------- */

  /** The water plane drawn or not (CSSE's "Hide water"): the renderer's `setWater` is wrapped
   *  so a cell drawn again keeps the choice, and it remembers the sheet it was last given. */
  hookWater(){
    const R=App.R;
    if(!R || R._wgWater || typeof R.setWater!=='function') return;
    R._wgWater=true;
    const set=R.setWater.bind(R);
    R.setWater=(z, half)=>{ this._waterArgs=[z, half]; return set(this.waterHidden? null : z, half); };
    if(R.water) this._waterArgs=[R.water.z, R.water.half];
  },
  setWaterHidden(on){
    const R=App.R;
    on=!!on;
    if(!R || typeof R.setWater!=='function'){ this.waterHidden=on; return false; }
    this.hookWater();
    if(!this._waterArgs && R.water) this._waterArgs=[R.water.z, R.water.half];
    this.waterHidden=on;
    const a=this._waterArgs;
    if(a) R.setWater(a[0], a[1]);
    R.dirty=true;
    return true;
  },
  toggleWater(){
    this.setWaterHidden(!this.waterHidden);
    toast('Water '+(this.waterHidden? 'hidden' : 'shown')+' in the render window','ok',1800);
    return true;
  },

  /** CSSE's Align: each selected reference takes the first one picked's rotation. */
  async alignToFirst(group){
    group=group || this.group();
    if(group.length<2) return toast('Ctrl+click two or more objects first: the first picked is the one the others turn like','warn',3000), false;
    const first=group[0], rest=group.slice(1);
    const ok=await this.sendRefs(rest.map(g=>[g.ref, [['rotation', (first.hit.rot||[0,0,0]).slice()]]]));
    if(ok!==false) toast(rest.length+' turned like '+(first.hit.id||'the first picked'),'ok',2000);
    return ok;
  },
  /** CSSE's "Randomize turns": a random turn about Z for each selected reference. */
  async randomizeTurns(group){
    group=group || this.transformTargets();
    if(!group.length) return toast('Select an object (Ctrl+click for several) first','warn',2500), false;
    const ok=await this.sendRefs(group.map(g=>{
      const r=(g.hit.rot||[0,0,0]).slice();
      r[2]=Math.random()*Math.PI*2;
      return [g.ref, [['rotation', r]]];
    }));
    if(ok!==false) toast(group.length+' turned at random','ok',2000);
    return ok;
  },
  /** A scale range typed as two numbers ("0.9-1.1", "0.9 to 1.1", "0.9, 1.1"), kept within the
   *  0.5 - 2 the Editor allows: `[lo, hi]`, or null when it is not two numbers. */
  parseScaleRange(text){
    const m=/^\s*(\d*\.?\d+)\s*(?:-|–|to|\.\.|,|;|\s)\s*(\d*\.?\d+)\s*$/i.exec(String(text||''));
    if(!m) return null;
    let lo=+m[1], hi=+m[2];
    if(!(lo>0) || !(hi>0)) return null;
    if(lo>hi) [lo, hi]=[hi, lo];
    const c=v=>Math.max(0.5, Math.min(2, v));
    return [c(lo), c(hi)];
  },
  SCALE_RANGE:'0.9-1.1',
  /** CSSE's "Randomize scale": asks for the range (0.9-1.1 to start with), then gives each
   *  selected reference a random scale within it. */
  async randomizeScale(group){
    group=group || this.transformTargets();
    if(!group.length) return toast('Select an object (Ctrl+click for several) first','warn',2500), false;
    const ans=await WgUI.askText('Randomize scale: from - to (0.5 to 2)', this.SCALE_RANGE, this.SCALE_RANGE);
    if(ans==null) return false;
    const r=this.parseScaleRange(ans);
    if(!r){ toast('Type two numbers, like '+this.SCALE_RANGE,'warn',3000); return false; }
    const ok=await this.sendRefs(group.map(g=>[g.ref, [['scale', r[0]+Math.random()*(r[1]-r[0])]]]));
    if(ok!==false) toast(group.length+' scaled at random between '+r[0]+' and '+r[1],'ok',2000);
    return ok;
  },

  /** Ctrl+F2 (CSSE): a door selected - the camera goes to its teleport marker (where the door
   *  leads: in this cell the view's pivot moves there, in another the cell opens there); a door's
   *  marker selected - the camera goes to the door that leads to it, when that is loaded. */
  goDoor(){
    const sel=this.selected(), R=App.R;
    if(!sel || !sel.hit || !R || !R.cam){ toast('Select a door (or a door marker) first','warn',2500); return false; }
    const h=sel.hit, sc=App._scene, o=(sc && sc.origin) || [0,0];
    const look=p=>{ R.cam.tx=p[0]-o[0]; R.cam.ty=p[1]-o[1]; R.cam.tz=p[2]; R.dirty=true; };
    if(h.door && h.door.pos){
      const t=typeof doorTarget==='function'? doorTarget(h.door) : null, cur=App.cellSel;
      const here=!t || (cur && cur.kind===t.kind && (t.kind==='int'? String(cur.name||'').toLowerCase()===String(t.name||'').toLowerCase() : cur.x===t.x && cur.y===t.y));
      if(here){ look(h.door.pos); toast('The camera is at the door\'s marker','ok',1800); return true; }
      if(typeof goThroughDoor==='function'){ goThroughDoor(h); return true; }
      return false;
    }
    if(String(h.id||'').toLowerCase()==='doormarker' && h.wpos){
      const near=(a, b)=>Math.abs(a[0]-b[0])<1 && Math.abs(a[1]-b[1])<1 && Math.abs(a[2]-b[2])<1;
      const door=(R.pickables||[]).find(p=>p!==h && p.door && p.door.pos && p.wpos && near(p.door.pos, h.wpos));
      if(!door){ toast('The door that leads here is not known (it is in a cell that is not loaded)','warn',3500); return false; }
      look(door.wpos); toast('The camera is at the door','ok',1800); return true;
    }
    toast('That is not a door or a door marker','warn',2500);
    return false;
  },

  /* ---- selection sets, isolate, hide, frame ------------------------------------------ */

  /** Ctrl+Alt+1..9: the selection kept as set N (this session's; by reference, so it
   *  survives the cells being drawn again). */
  keepSet(n){
    const items=this.transformTargets();
    if(!items.length) return toast('Nothing is selected to keep','warn',2000);
    this._sets=this._sets||{};
    this._sets[n]=items.map(g=>({key:String(g.hit.refKey||'').toLowerCase(), ref:g.ref}));
    toast('Kept as set '+n+' ('+items.length+') - '+n+' selects it again','ok',2000);
    return true;
  },
  /** 1..9: set N selected again (those of it the loaded cells have), and framed. */
  recallSet(n){
    const set=(this._sets||{})[n];
    if(!set) return toast('No set '+n+' - Ctrl+Alt+'+n+' keeps the selection as it','warn',2000);
    const byKey=new Map(((App.R||{}).pickables||[]).map(p=>[String(p.refKey||'').toLowerCase(), p]));
    const found=set.map(s=>({hit:byKey.get(s.key), ref:s.ref})).filter(g=>g.hit);
    if(!found.length) return toast('Set '+n+' is not in the loaded cells','warn',2500);
    if(found.length===1){ this._group=[]; this._sel=found[0]; }
    else{ this._group=found; this._sel=found[found.length-1]; }
    this.syncSel();
    this.frameSel();
    toast('Set '+n+': '+found.length+(found.length<set.length? ' of '+set.length+' (the rest are not loaded)' : ''),'ok',1800);
    return true;
  },
  /** C: the camera's pivot on the selection - one object, or the middle of several. */
  frameSel(){
    const items=this.transformTargets(), R=App.R;
    if(!items.length || !R || !R.cam) return false;
    const m=[0,0,0];
    for(const g of items){ m[0]+=g.hit.m[3]/items.length; m[1]+=g.hit.m[7]/items.length; m[2]+=g.hit.m[11]/items.length; }
    R.cam.tx=m[0]; R.cam.ty=m[1]; R.cam.tz=m[2];
    R.dirty=true;
    return true;
  },
  /** H: the selection hidden (layer "Hidden", shown again from the Layers panel). */
  hideSel(){
    const items=this.transformTargets();
    if(!items.length) return false;
    for(const g of items) this.toLayer(this.refKeyOf(g.ref), 'Hidden').visible=false;
    this._group=[]; this._sel=null; this.syncSel();
    this.layersChanged();
    toast(items.length+' hidden - the Layers panel shows them again','ok',2000);
    return true;
  },
  /** Shift+H: only the selection shown (of the loaded cells); again, everything back. */
  isolateSel(){
    if(this._isolated){ this._isolated=null; this.layersChanged(); toast('Everything shown again','ok',1500); return true; }
    const items=this.transformTargets();
    if(!items.length) return false;
    const keep=new Set(items.map(g=>String(g.hit.refKey||'').toLowerCase()));
    const hide=new Set(((App.R||{}).pickables||[]).map(p=>String(p.refKey||'').toLowerCase()).filter(k=>k && !keep.has(k)));
    this._isolated={keep, hide};
    this.layersChanged();
    toast('Only the selection shown - Shift+H shows everything again','ok',2500);
    return true;
  },

  /* ---- the transform panel: numbers, for one object or many ------------------------- */

  /** What the transform panel works on: the Ctrl+click selection, or the one selected -
   *  `[{hit, ref}]`. */
  transformTargets(){
    const g=this.group();
    if(g.length>1) return g;
    const sel=this.selected();
    return sel && sel.ref? [{hit:sel.hit, ref:sel.ref}] : [];
  },

  /** Changes to many references, sent as one step (`editRefsSet`) when Wraithguard can:
   *  `[[ref, [[path, value]...]]]`. */
  async sendRefs(list){
    list=list.filter(([, c])=>c && c.length);
    if(!list.length) return true;
    if(!this.links().editRefsSet || list.length===1){
      let all=true;
      for(const [ref, c] of list) if(await this.sendRef(ref, c)===false) all=false;
      return all;
    }
    const changes=[];
    for(const [ref, c] of list) for(const [path, value] of c) changes.push(Object.assign(this.refBody(ref), {path, value}));
    let ok=true, r=null;
    try{ r=await this.ask('editRefsSet', {changes}); }
    catch(e){ ok=false; toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000); }
    // A new reference moved into the next exterior cell now belongs to that one (`cells`:
    // each new one's cell after the step, [[uid, cell]]).
    const cells=new Map(((r && r.cells)||[]).map(([uid, cell])=>[uid, cell]));
    for(const [ref] of list) if(ref.uid && cells.has(ref.uid)) ref.cell=cells.get(ref.uid);
    await this.refreshPending();
    return ok;
  },

  /** CSSE's "group scaling": on, scaling several scales them together about their middle (the
   *  spacing scales too); off (the default), each scales in place. */
  toggleScaleTogether(){
    this.scaleTogether=!this.scaleTogether; this.savePrefs();
    if(this.trEl) this.trWhat();
    toast('Scale together '+(this.scaleTogether? 'on: several scale about their middle' : 'off: each scales in place'),'ok',2500);
    return true;
  },

  /** The middle of a group (the mean of their positions). */
  middleOf(group){
    const m=[0,0,0];
    for(const g of group) for(let k=0;k<3;k++) m[k]+=g.hit.wpos[k]/group.length;
    return m;
  },

  /** Each one's changes for a move by `d`, a turn by `deg` (world X, Y, Z, in degrees)
   *  about the group's middle, and a scale by `f` about it - what `transformBy` sends. */
  transformPlan(group, d, deg, f){
    const mid=this.middleOf(group);
    // Several, and "Scale together" off: each scales in place; on: the positions spread about the middle too.
    const fp=(group.length>1 && !this.scaleTogether)? 1 : f;
    const turn=[0,0,0].map((_, k)=>(deg[k]||0)*Math.PI/180);
    const T=EdMath.mul(EdMath.mul(EdMath.mat([0,0,turn[2]]), EdMath.mat([0,turn[1],0])), EdMath.mat([turn[0],0,0]));
    return group.map(g=>{
      const h=g.hit, p=h.wpos;
      const rel=[0,1,2].map(k=>(p[k]-mid[k])*fp);
      const moved=[0,1,2].map(k=>mid[k]+T[k][0]*rel[0]+T[k][1]*rel[1]+T[k][2]*rel[2]+(d[k]||0));
      let rot=(h.rot||[0,0,0]).slice();
      for(const k of [0,1,2]) if(turn[k]) rot=EdMath.turnWorld(rot, k, turn[k]);
      const changes=[];
      if(moved.some((v,k)=>Math.abs(v-p[k])>1e-4)) changes.push(['translation', moved]);
      if(turn.some(Boolean)) changes.push(['rotation', rot]);
      if(f!==1) changes.push(['scale', Math.max(0.5, Math.min(2, (h.scale||1)*f))]);
      return [g.ref, changes];
    });
  },
  async transformBy(d, deg, f){
    const group=this.transformTargets();
    if(!group.length) return toast('Select an object (Ctrl+click for several) first','warn',2500);
    // Said only when it happened: a rejected group has already shown its reason.
    if(await this.sendRefs(this.transformPlan(group, d, deg, f))===false) return;
    toast(group.length===1? 'Changed' : group.length+' changed together','ok',1800);
  },

  /** The transform panel (Q menu, or Ctrl+T): move, turn about the middle, scale about
   *  it, by numbers; snap to the last one Ctrl+clicked. */
  showTransform(){
    if(!this.trEl){
      const d=document.createElement('div');
      d.id='edTransform'; d.className='ori'; d.hidden=true;
      const row=(k, label, title, step)=>wgEl('div',{class:'orirow',title},wgEl('span',{class:'k'},label),
        wgEl('span',{class:'v'},['X','Y','Z'].map((a,i)=>[i? ' ' : null, wgEl('input',{class:'fld edTrN',['data-'+k]:a,type:'number',step,placeholder:a,value:'0'})])));
      wgSet(d,
        wgEl('div',{class:'orihead'},wgEl('b',null,'Transform'),wgEl('span',{style:'flex:1'}),wgEl('span',{class:'from',id:'edTrWhat'}),' ',
          wgEl('button',{class:'btn dim ic',id:'edTrX',title:'Close'},'\u2715')),
        wgEl('div',{class:'oribody'},
          row('mv','Move by','Units along the world\'s axes',1),
          row('tn','Turn by','Degrees about the world\'s axes, about their middle (one object: about itself)',1),
          wgEl('div',{class:'orirow',title:'Each one\'s scale times this (kept within 0.5 - 2). With Scale together on, several scale about their middle too: the positions spread'},
            wgEl('span',{class:'k'},'Scale by'),
            wgEl('span',{class:'v'},wgEl('input',{class:'fld edTrN',id:'edTrS',type:'number',step:'0.05',min:'0.1',value:'1'}))),
          wgEl('div',{class:'orirow'},wgEl('span',{class:'v'},
            wgEl('button',{class:'btn sm pri',id:'edTrGo'},'Apply'),' ',wgEl('button',{class:'btn sm dim',id:'edTrZero'},'Reset'))),
          wgEl('div',{class:'orirow',title:'Ctrl+click the objects, the one to snap to last'},wgEl('span',{class:'k'},'Snap to the last picked'),
            wgEl('span',{class:'v'},wgEl('button',{class:'btn sm','data-snap':'pos'},'Position'),' ',wgEl('button',{class:'btn sm','data-snap':'rot'},'Rotation'),' ',wgEl('button',{class:'btn sm','data-snap':'scl'},'Scale')))));
      d.querySelector('.oribody').appendChild(wgEl('div',{class:'orirow',title:'On: several scale about their middle, the spacing too. Off: each scales in place'},
        wgEl('span',{class:'k'},'Scale together'),wgEl('span',{class:'v'},wgEl('input',{type:'checkbox',id:'edTrTog',checked:!!this.scaleTogether}))));
      d.querySelector('#edTrTog').onchange=e=>{ this.scaleTogether=e.target.checked; this.savePrefs(); };
      WgUI.mount(d);
      d.querySelector('#edTrX').onclick=()=>{ d.hidden=true; };
      const nums=k=>['X','Y','Z'].map(a=>+(d.querySelector('[data-'+k+'="'+a+'"]').value)||0);
      d.querySelector('#edTrGo').onclick=()=>this.transformBy(nums('mv'), nums('tn'), +(d.querySelector('#edTrS').value)||1).then(()=>this.trWhat());
      d.querySelector('#edTrZero').onclick=()=>{ d.querySelectorAll('.edTrN').forEach(i=>{ i.value=i.id==='edTrS'? '1' : '0'; }); };
      d.querySelectorAll('[data-snap]').forEach(b=>b.onclick=()=>{
        const g=this.group();
        if(g.length<2) return toast('Ctrl+click the objects to snap, then last the one to snap to','warn',3500);
        this.groupAction(b.dataset.snap, g);
      });
      d.querySelectorAll('input').forEach(i=>i.addEventListener('keydown', e=>{ e.stopPropagation(); if(e.key==='Enter') d.querySelector('#edTrGo').click(); }));
      this.trEl=d;
    }
    this.trEl.hidden=false;
    this.trWhat();
    return this.trEl;
  },
  trWhat(){
    if(!this.trEl) return;
    const n=this.transformTargets().length;
    const tg=this.trEl.querySelector('#edTrTog'); if(tg) tg.checked=!!this.scaleTogether;
    this.trEl.querySelector('#edTrWhat').textContent=n? (n===1? 'the selected object' : n+' objects') : 'nothing selected';
  },

  /** Q: what can be done to the selected object, at the pointer. */
  quickMenu(x, y){
    this._qmAt= x==null? null : [x, y];   // "Paste under the pointer" lands where the menu was opened
    const group=this.group();
    if(group.length>1) return this.groupMenu(x, y, group);
    // One picked by a box or Ctrl+click is a selection of one: the same menu as a clicked one.
    const sel=this.selected() || (group.length===1? {hit:group[0].hit, ref:group[0].ref} : null);
    if(!sel) return false;
    if(!this.qm){
      const m=document.createElement('div');
      m.id='edQ'; m.className='ori'; m.hidden=true;
      document.body.appendChild(m);
      this.qm=m;
    }
    const m=this.qm, rec=this.selectedRecord(sel), L=this.layers();
    // [action, label, key] - or ['>', label, [items]] for a submenu, ['-'] a rule.
    const items=[
      ['ref', 'Edit reference', 'F3'],
      ['transform', 'Transform… (move, turn, scale by numbers)', 'Ctrl+T'],
      ['prefab', 'Keep as a prefab…', 'Ctrl+Shift+P'],
      rec.tag? ['record', 'Edit record', 'F2'] : null,
      rec.tag? ['uses', 'Use Report'] : null,
      ['-'],
      ['drop', 'Drop to ground', 'F'],
      ['phys', 'Physics…'],
      rec.tag? ['dup', 'Duplicate on top of it'] : null,
      this._clip? ['pasteHere', 'Paste in place (where it was copied from)'] : null,
      this._clip? ['pastePointer', 'Paste under the pointer'] : null,
      ['rot0', 'Reset rotation'],
      ['scale1', 'Reset scale'],
      ['rrot', 'Randomize rotation (about Z)'],
      ['rscl', 'Randomize scale (asks for the range)'],
      ['del', sel.ref.uid? 'Remove from the patch' : 'Delete reference'],
      ['-'],
      ['hide', 'Hide (layer "Hidden")'],
      ['>', 'Layers', [
        L.some(l=>l.name==='Hidden' && l.keys.length)? ['unhide', 'Restore hidden references'] : null,
        ...L.filter(l=>l.name!=='Hidden').map(l=>['layer:'+l.name, 'Move to layer: '+l.name]),
        ['newlayer', 'Move to a new layer'],
      ].filter(Boolean)],
      ['>', 'Render window', [
        ['snap', 'Alt-drag snap axis: '+(this.snapAxis||'keep the turn')],
        ['scaletog', 'Scale together: '+(this.scaleTogether? 'on' : 'off')],
        ['rotmode', 'Shift-drag turns on the '+(this.rotWorld? 'world' : 'object\'s own')+' axes'],
        ['land', (App.R && App.R.opts && App.R.opts.ground===false)? 'Show landscape' : 'Hide landscape'],
        ['water', this.waterHidden? 'Show water' : 'Hide water'],
        ['qs', 'QuickStart: open this cell and view at start'],
        this.links().editTestRun? ['testcam', 'Test from the camera (OpenMW starts here, facing this way)'] : null,
        this.quickStart()? ['qsclear', 'QuickStart: clear'] : null,
      ].filter(Boolean)],
    ].filter(Boolean);
    return this.showMenu(m, x, y, items, a=>this.quickAction(a, sel, rec));
  },

  /** The Q menu's body, with its submenus (they open to the side on hover or a click). */
  showMenu(m, x, y, items, act){
    const render=list=>list.map(it=>it[0]==='-'? wgEl('hr',{class:'edQsep'})
      : it[0]==='>'? wgEl('div',{class:'it sub'},wgEl('span',{class:'lb'},it[1]),wgEl('span',{class:'ar'},'▸'),wgEl('div',{class:'edFly edFlySub ori'},render(it[2])))
      : wgEl('div',{class:'it','data-q':it[0]},wgEl('span',{class:'lb'},it[1]),it[2]? wgEl('span',{class:'kb'},it[2]) : null));
    const opener=document.activeElement;
    m.classList.add('edFly');
    wgSet(m, wgEl('div',{class:'oribody'},render(items)));
    m.hidden=false;
    const W=window.innerWidth||1200, H=window.innerHeight||800;
    const h=m.offsetHeight||items.length*24+20, w=m.offsetWidth||240;
    m.style.left=Math.min(Math.max(0,(x==null? W/2 : x)), W-w-4)+'px';
    m.style.top=Math.min(Math.max(0,(y==null? H/2 : y)), H-h-4)+'px';
    m.querySelectorAll('.it.sub').forEach(el=>{
      const sub=el.querySelector('.edFlySub');
      el.onmouseenter=()=>WgUI.fitSub(el, sub);
      el.onclick=e=>{ if(e.target.closest('[data-q]')) return; e.stopPropagation(); WgUI.toggleSub(el); };
    });
    // The same menu as the page's other flyouts: menu items with roles, and the arrow keys,
    // Enter, Esc and Tab (WgUI.menuKey); the focus goes back to where it was when it closes.
    WgUI.menuOpened(m, opener);
    m.querySelectorAll('[data-q]').forEach(el=>el.onclick=e=>{ if(e) e.stopPropagation(); WgUI.menuReturn(m); m.hidden=true; act(el.dataset.q); });
    return true;
  },

  async quickAction(a, sel, rec){
    const key=this.refKeyOf(sel.ref);
    if(a==='ref') return this.openRef(sel.ref);
    if(a==='transform') return this.showTransform();
    if(a==='prefab') return WgFlow.keepPrefab();
    if(a==='record') return this.openRecord(rec.tag, rec.id, this._oriRecord? this._oriRecord.plugins : null);
    if(a==='uses') return this.showUses(rec.tag, rec.id, null);
    if(a==='drop') return this.drop();
    if(a==='phys') return WgPhysics.toggle();
    if(a==='del'){
      if(sel.ref.uid){ this.refRec=Object.assign({}, sel.ref); return this.refChange('editRefRevert', {}); }
      // What the Construction Set will not delete: a door's or a travel service's marker, and a blocked reference.
      const why=await this.whyNotDelete(sel, rec);
      if(why) return toast(why,'err',6000);
      return this.sendRef(sel.ref, [['deleted', true]]);
    }
    if(a==='pasteHere') return this.paste('here');
    if(a==='pastePointer') return this.paste('pointer', this._qmAt);
    if(a==='dup'){
      // On top of it, as the Construction Set's: the same position, turned the same way.
      const p=sel.hit.wpos;
      return this.placeAt({tag:rec.tag, id:rec.id, model:rec.model}, null, null, [p[0], p[1], p[2]], (sel.hit.rot||[0,0,0]).slice());
    }
    if(a==='water') return this.toggleWater();
    if(a==='rrot') return this.randomizeTurns();
    if(a==='rscl') return this.randomizeScale();
    if(a==='rot0') return this.sendRef(sel.ref, [['rotation', [0,0,0]]]);
    if(a==='scale1') return this.sendRef(sel.ref, [['scale', 1]]);
    if(a==='unhide'){
      const h=this.layers().find(l=>l.name==='Hidden');
      if(h){ h.visible=true; h.keys=[]; }
      return this.layersChanged();
    }
    if(a==='snap'){
      const order=['+z','-z','+x','-x','+y','-y',''];
      this.snapAxis=order[(order.indexOf(this.snapAxis)+1)%order.length];
      this.savePrefs();
      return toast('Alt-drag: '+(this.snapAxis? 'the object\'s '+this.snapAxis+' axis turned out of the surface' : 'onto the surface, the turn kept'),'ok',3000);
    }
    if(a==='scaletog') return this.toggleScaleTogether();
    if(a==='rotmode'){
      this.rotWorld=!this.rotWorld; this.savePrefs();
      return toast('Shift-drag turns about the '+(this.rotWorld? 'world\'s' : 'object\'s own')+' axes','ok',3000);
    }
    if(a==='land'){
      const R=App.R; if(!R || !R.opts) return;
      R.opts.ground=R.opts.ground===false; R.dirty=true;
      return;
    }
    if(a==='qs') return this.setQuickStart();
    if(a==='testcam'){
      const pose=this.cameraPose();
      return pose? this.testRun(null, pose) : toast('There is no camera to test from','warn',2500);
    }
    if(a==='qsclear'){ try{ localStorage.removeItem('wgEditorQuickStart'); }catch(_){ } return toast('QuickStart cleared','ok',2500); }
    if(a==='hide'){ this.toLayer(key, 'Hidden').visible=false; this._sel=null; this.syncSel(); return this.layersChanged(); }
    if(a.startsWith('layer:')) return this.toLayer(key, a.slice(6));
    if(a==='newlayer'){
      let n=1; while(this.layers().some(l=>l.name==='Layer '+n)) n++;
      this.toLayer(key, 'Layer '+n);
      return this.showLayers();
    }
  },
});
