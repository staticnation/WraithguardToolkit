/* =====================================================================================
   Wraithguard: the Land view - landscape editing with Gardenfell's brush.

   Gardenfell's grass paint was taken out of this viewer (the agreement with Robin: it is
   not a grass generator), but its brush stayed in the renderer: the ring that shows where
   a sphere of the brush's radius meets the ground, its feather, the exponential size
   slider, and strokes batched once a frame (`opts.paintMode`, `onBrushMove`, `onPaint`,
   `setBrush` in 06_gl.js, `BrushSize` in 09_ui.js). "Brushes may come back later for
   landscape editing" (viewer-shell/GARDENFELL.md) - this is that, as a view mode of its own, with
   OpenMW-CS's three terrain modes (a reference for what a modder expects, not for code):

   - Height: raise, lower, smooth and flatten (flatten to the height under the brush where
     the stroke began). A vertex inside the inner radius takes the whole strength, and the
     feather fades it to nothing at the ring.
   - Texture: a land texture painted onto the 16 x 16 texture cells whose centres the brush
     covers. The coverage maps are rebuilt here as the engine builds them
     (`viewcore::coverage::layers_with`), the ring round each cell from its neighbours.
   - Color: the vertex colors (the tint the game multiplies the ground by) blended toward
     a color, by strength and feather.
   The height and color brushes can be held to the textures on the ground (the texture mask):
   only where it is painted with the textures named, or everywhere but there - a road levelled
   without the grass beside it moving, rock roughened and the sand left smooth. A texture cell
   is four vertices wide, so a vertex on the line between two takes part of the brush.
   There is a painted mask as well (the Mask mode): the brush paints it onto the ground, Alt
   rubs it out, and it is drawn over the ground as a tint. The height, texture and color brushes can then
   be held inside it or kept out of it, with or without the texture mask (both are weights, and
   multiply). It is the page's own: nothing of it goes to the patch; it is kept in the page's storage.
   Each dab changes the cells in the page at once and the touched cells are rebuilt, so the
   ground changes under the brush; a vertex on a border belongs to both cells and changes
   in both, so no seam opens. A moment after the stroke ends the touched cells go to the
   Editor's patch (`editLandSet`, `editLandTextures`, `editLandColors`; editcore
   `set_land*`): heights with the normals and world map derived as Merge Lands writes them,
   textures through land texture records of the patch's own (a VTEX value means nothing
   outside its plugin). Undo is the Editor's.
   Copyright (c) 2026 StaticNation.
   ===================================================================================== */
const WgLand={
  on:false,
  mode:'height',        // height | texture | color | mask (the painted mask)
  tool:'raise',         // the height tool
  texture:'',           // the texture brush's land texture id
  color:'#806040',     // the color brush's color
  sizePos:BrushSize.pos(384),
  strength:40,          // height: world units a dab moves the centre; texture/color: %
  feather:60,           // % of the radius that fades
  preview:false,        // strokes wait for Keep or Drop instead of going to the patch
  /* The brush engine's settings (72_wg_landbrush.js): its shape and falloff, the stroke's
     dynamics, and each height tool's own. */
  b:{falloff:'smooth', shape:'circle', aspect:1, angle:0, spacing:25,
     click:100, drag:100, rate:8, delay:150, attack:0, decay:0, fadeLen:0, fadeRepeat:'none',
     velocity:0, random:0, jitter:0, stabilize:0, cap:0,
     smooth:'average', wide:3, flatTarget:'start', flatHeight:0, flatOnly:'both',
     noiseScale:1024, noiseOct:4, noiseRough:0.5, noiseSeed:1, terrace:128, edge:0.2, talus:35,
     /* The texture mask: the height and color brushes held to the ground painted with some
        land textures ('only'), or kept off it ('not'). `maskTex` the texture ids. */
     mask:'off', maskTex:[], maskEdge:'cell',
     /* The painted mask (the Mask mode paints it): the same two ways. `pshow` draws it. */
     pmask:'off', pshow:true,
     // The color brush's blend: how the brush color meets the color already on the ground (BLENDS).
     blend:'mix'},
  /* The color brush's blend modes, per channel in 0..255 (o the ground's, c the brush's), as the
     CSSE's vertex color brush has them. Mix lays the brush color over. */
  BLENDS:[['mix','Mix','The brush color replaces the ground\'s, by the strength'],
    ['darken','Darken','The darker of the two'], ['lighten','Lighten','The lighter of the two'],
    ['multiply','Multiply','Both multiplied: always darker, white changes nothing'],
    ['screen','Screen','Both inverted, multiplied, inverted again: always lighter, black changes nothing'],
    ['add','Add','The two summed, up to white'], ['subtract','Subtract','The brush color taken off the ground\'s, down to black']],
  blendChannel(mode, o, c){
    switch(mode){
      case 'darken': return Math.min(o,c);
      case 'lighten': return Math.max(o,c);
      case 'multiply': return o*c/255;
      case 'screen': return 255-(255-o)*(255-c)/255;
      case 'add': return Math.min(255,o+c);
      case 'subtract': return Math.max(0,o-c);
      default: return c;
    }
  },
  pmaskCells:new Map(),  // "gx,gy" -> Uint8Array(65 x 65): the painted mask, 0 to 255, kept for the session
  _stroke:null, _mods:{shift:false, alt:false}, _pressed:false, _raf:0, _lastT:0,
  /* The map overlays over the ground while the Land view is on (06_gl.js's ground shader),
     as the old 3D terrain view drew them: a hillshade (lit from the azimuth, at the
     altitude, by 1, 3 or 6 lights), a height tint (hypsometric, rainbow or grey) and
     contours (an interval, or a round one picked for about a dozen lines). */
  ov:{hill:0, hillGrey:false, az:225, alt:45, lights:1, tint:'none', tintA:55, contours:false, interval:0},
  OV_DEFAULT:{hill:0.6, hillGrey:false, az:225, alt:45, lights:1, tint:'hypso', tintA:55, contours:true, interval:0},
  dirty:new Map(),      // "gx,gy" -> Set of 'h', 't', 'c', 'n' changed since the last commit
  saved:new Map(),      // "gx,gy" -> {rev, heights?, colors?, ids?}: what the patch has
  _rev:0, _patchRev:null, _poll:0,
  _commitT:0, _flatZ:null, _hooks:null, _el:null, _picking:false,
  _before:null,         // "gx,gy" -> the cell's land before the strokes waiting in a preview
  _edited:new Map(),    // "gx,gy" -> the scene's cell object the strokes not yet written changed

  /** The brush's settings, kept between runs (the page's storage, when it has one). */
  KEEP:['mode','tool','texture','color','sizePos','strength','feather','preview','b','ov'],
  restore(){
    try{
      const v=JSON.parse(localStorage.getItem('wgLand')||'{}');
      // Kept before 2026-11-02 under the British spelling.
      if(v.color==null && v.colour!=null) v.color=v.colour;
      if(v.mode==='colour') v.mode='color';
      for(const k of this.KEEP) if(v[k]!=null) this[k]= (k==='b' || k==='ov')? Object.assign({}, this[k], v[k]) : v[k];
    }catch(_){}
  },
  keep(){
    try{ const v={}; for(const k of this.KEEP) v[k]=this[k]; localStorage.setItem('wgLand', JSON.stringify(v)); }catch(_){}
  },

  CELL:8192, N:65, STEP:128, TS:16, TSTEP:512,

  radius(){ return BrushSize.radius(this.sizePos); },

  /** The topbar's "Land" switch, once an install is connected (not in the mesh viewer). */
  button(){
    if($('#btnLand') || (typeof WgMeshView==='object' && WgMeshView.on)) return;
    const after=$('#btnEditor')||$('#btnReport'); if(!after) return;
    const b=document.createElement('button');
    b.className='btn dim'; b.id='btnLand'; b.textContent='Land';
    b.title='Shape and paint the landscape with a brush: height, land textures and vertex colors - the changes go to the Editor\'s patch';
    b.onclick=()=> this.on? this.leave() : this.enter();
    after.insertAdjacentElement('afterend', b);
  },

  async enter(){
    if(this.on) return;
    const R=App.R;
    if(!R || !App._scene){ toast('Open an exterior cell first','warn',3000); return; }
    if(typeof WgEditor!=='object'){ toast('Land editing needs the Editor','err',4000); return; }
    try{ await WgEditor.nativeLinks(); }catch(_){}
    if(!WgEditor.canEdit()){ toast('Land editing needs the Editor open on an OpenMW setup (see Messages)','warn',5000); return; }
    if(WgEditor.on) WgEditor.leave();
    this.restore();
    this.loadMask();
    this.on=true;
    // Cells the scene kept from before are drawn without the mask's tint: drawn again with it.
    if(this.pmaskCells.size) setTimeout(()=>{ if(this.on) this.rebuild(new Set(this.pmaskCells.keys())); }, 0);
    /* A view mode of its own (Static, 2026-11-02: "it just overlayed a small panel not opened
       its own mode"): the Land dock where the Cell Preview's settings are, as the Editor
       docks its windows there, the brand and the hint saying so. */
    document.body.classList.add('wgLandMode');
    const bi=document.querySelector('#brand i'); if(bi){ this._brand=bi.textContent; bi.textContent='Land'; }
    document.title='Wraithguard - Land';
    const b=$('#btnLand'); if(b) b.classList.add('on');
    this._hooks={paint:R.opts.paintMode, move:R.onBrushMove, onPaint:R.onPaint};
    R.opts.paintMode=true;
    R.onBrushMove=e=>this.brushMove(e);
    R.onPaint=(pts)=>this.paint(pts);
    /* Over a square with no land the brush still needs ground to stand on: the flat ground
       the CS and OpenMW show there (DEFAULT_LAND_HEIGHT), so a stroke makes land (New
       land) where it is drawn and shapes it. */
    this._groundZ=R.groundZ;
    const base=R.groundZ;
    R.groundZ=(x,y)=>{
      const z=base? base(x,y) : null;
      if(z!=null) return z;
      const sc=App._scene; if(!sc || !sc.origin) return null;
      const gx=Math.floor((x+sc.origin[0])/this.CELL), gy=Math.floor((y+sc.origin[1])/this.CELL);
      return (sc.cells||[]).some(c=>c.kind==='ext' && c.gx===gx && c.gy===gy)? DEFAULT_LAND_HEIGHT : null;
    };
    // The patch can change under the view (an undo in the Editor): follow it.
    this._poll=setInterval(()=>this.pollPatch(), 1500);
    this.sync();
    // A stroke is the button's press to its release: the engine times it (click, drag, hold).
    this._down=e=>{ if(e.button!==0) return; this._flatZ=null; this._pressed=true; this.beginStroke(); this.holdLoop(); };
    this._up=e=>{ if(e && e.button!=null && e.button!==0) return; this._pressed=false; this.endStroke(); this.scheduleCommit(); };
    R.gl.canvas.addEventListener('pointerdown', this._down);
    R.gl.canvas.addEventListener('pointerup', this._up);
    this.panel();
    // Ctrl+Z / Ctrl+Y as in the Editor (whose keys are off while this mode is on).
    this._mod=e=>{ this._mods.shift=!!e.shiftKey; this._mods.alt=!!e.altKey; };
    window.addEventListener('keydown', this._mod); window.addEventListener('keyup', this._mod);
    this._keys=e=>{
      const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable)) return;
      /* F selects Flatten and S Smooth, as in the CSSE's landscape editing (switching to the
         height mode if need be). The Editor's own F (drop to the ground) is off while this view
         is open, so Land has it. Not with a modifier, and not while the camera walks or flies
         (S is then "back"). */
      if(!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key==='f' || e.key==='F' || e.key==='s' || e.key==='S')){
        const R=App.R;
        if(R && ((R.fly && R.fly.active) || R.walk)) return;
        e.preventDefault();
        this.selectTool(e.key.toLowerCase()==='f'? 'flatten' : 'smooth');
        return;
      }
      // [ and ] the size, { and } the strength, as paint programs have them.
      if(!e.ctrlKey && !e.metaKey && !e.altKey && (e.key==='[' || e.key===']' || e.key==='{' || e.key==='}')){
        e.preventDefault();
        if(e.key==='[') this.sizePos=Math.max(0, this.sizePos-4);
        else if(e.key===']') this.sizePos=Math.min(100, this.sizePos+4);
        else this.strength=Math.max(1, Math.min(200, Math.round(this.strength*(e.key==='}'? 1.25 : 0.8))));
        if(this._show) this._show();
        const R=App.R; if(R && R._ptr) this.brushMove({clientX:R._ptr[0], clientY:R._ptr[1]});
        return;
      }
      if(this.waiting() && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key==='Enter' || e.key==='Escape')){
        e.preventDefault(); e.stopPropagation();
        if(e.key==='Enter') this.commit(); else this.drop();
        return;
      }
      if(!(e.ctrlKey||e.metaKey) || e.altKey) return;
      const k=e.key.toLowerCase();
      if(k==='z' && !e.shiftKey){ e.preventDefault(); this.step('undo'); }
      else if(k==='y' || (k==='z' && e.shiftKey)){ e.preventDefault(); this.step('redo'); }
    };
    window.addEventListener('keydown', this._keys);
    /* Ctrl+right-click on the ground takes its texture as the paint texture (the Pick button
       without the two steps). In capture, so the camera's own right-button press does not
       start; the context menu is already off on the canvas and the page. */
    this._pickDown=e=>{
      if(e.button!==2 || !(e.ctrlKey||e.metaKey)) return;
      e.preventDefault(); e.stopPropagation();
      this.pickAt(e.clientX, e.clientY);
    };
    this._pickMenu=e=>{ if(e.ctrlKey||e.metaKey) e.preventDefault(); };
    R.gl.canvas.addEventListener('pointerdown', this._pickDown, true);
    R.gl.canvas.addEventListener('contextmenu', this._pickMenu, true);
    if(App.syncVpHint) App.syncVpHint();
    R.dirty=true;
    // The renderer's size follows the dock taking the left column's place.
    window.dispatchEvent(new Event('resize'));
  },

  /** Out of the mode: the last stroke into the patch first (a preview waiting is kept,
   *  not lost), then the pool read again so the Editor's Pending and Build patch have it. */
  async leave(){
    this.texTip(null);
    if(!this.on) return;
    await this.commit();
    const R=App.R;
    if(R){
      R.opts.paintMode=!!(this._hooks&&this._hooks.paint);
      R.onBrushMove=this._hooks? this._hooks.move : null;
      R.onPaint=this._hooks? this._hooks.onPaint : null;
      if(this._groundZ!==undefined){ R.groundZ=this._groundZ; this._groundZ=undefined; }
      R.setBrush(null);
      R.gl.canvas.removeEventListener('pointerdown', this._down);
      R.gl.canvas.removeEventListener('pointerup', this._up);
      R.gl.canvas.removeEventListener('pointerdown', this._pickDown, true);
      R.gl.canvas.removeEventListener('contextmenu', this._pickMenu, true);
      R.dirty=true;
    }
    this.on=false;
    // The painted mask's tint goes with the Land view (it is drawn only while it is on).
    if(this.pmaskCells.size) this.rebuild(new Set(this.pmaskCells.keys()));
    clearInterval(this._poll); this._poll=0;
    if(this._keys){ window.removeEventListener('keydown', this._keys); this._keys=null; }
    if(this._mod){ window.removeEventListener('keydown', this._mod); window.removeEventListener('keyup', this._mod); this._mod=null; }
    cancelAnimationFrame(this._raf); this._raf=0; this._stroke=null; this._pressed=false;
    this.applyOverlays(true);
    const b=$('#btnLand'); if(b) b.classList.remove('on');
    if(this._el){ this._el.remove(); this._el=null; }
    document.body.classList.remove('wgLandMode');
    const bi=document.querySelector('#brand i'); if(bi) bi.textContent=this._brand||'Cell Preview';
    document.title='Wraithguard - '+(this._brand||'Cell Preview');
    if(App.syncVpHint) App.syncVpHint();
    window.dispatchEvent(new Event('resize'));
    if(typeof WgEditor==='object' && WgEditor.refreshPending) try{ await WgEditor.refreshPending(); }catch(_){}
  },

  /** The land textures the install has, by their own spelling. */
  /* Static, 2026-11-03: "hover over these should show preview of the texture". A card beside
     the hovered row: the texture tiled 2 x 2 (so its seams show, as they will on the ground),
     its name, file and size. The picture is the engine's swatch of it (`loadTexture`'s
     72-pixel thumb, the same read the ground's own drawing caches), so a hover costs one read
     at most. `row` null hides it. */
  texTip(row){
    let tip=document.getElementById('wgLandTexTip');
    if(!row){ if(tip) tip.hidden=true; this._tipId=null; return; }
    if(!tip){
      tip=document.createElement('div'); tip.id='wgLandTexTip'; tip.hidden=true;
      tip.innerHTML='<div class="sw"></div><div class="nm"></div><div class="fl"></div>';
      document.body.appendChild(tip);
    }
    const id=row.dataset.id, file=GameData.textureFileFor? GameData.textureFileFor(id) : null;
    this._tipId=id;
    const sw=tip.querySelector('.sw');
    sw.style.backgroundImage=''; sw.textContent=file? 'Reading...' : '';
    tip.querySelector('.nm').textContent=id;
    tip.querySelector('.fl').textContent=file||'No texture file named';
    const r=row.getBoundingClientRect(), list=row.parentElement.getBoundingClientRect();
    tip.hidden=false;
    tip.style.left=Math.round(list.right+8)+'px';
    tip.style.top=Math.round(Math.max(8, Math.min(r.top-8, window.innerHeight-tip.offsetHeight-8)))+'px';
    if(!file || typeof loadTexture!=='function') return;
    loadTexture(file).then(rec=>{
      if(this._tipId!==id || tip.hidden) return;
      if(rec && rec.thumb){
        sw.textContent=''; sw.style.backgroundImage='url("'+rec.thumb+'")';
        tip.querySelector('.fl').textContent=file+(rec.w? '  '+rec.w+' x '+rec.h : '');
      }else sw.textContent=(rec && rec.err) || 'No picture';
    }).catch(e=>{ if(this._tipId===id) sw.textContent=String(e&&e.message||e); });
  },

  textureIds(){
    const out=new Set();
    try{ for(const r of GameData.ltex.values()) if(r && r.id) out.add(r.id); }catch(_){}
    for(const c of this.cells().values()) for(const L of (c.layers||[])) if(L.id && L.id!==DEFAULT_LTEX) out.add(L.id);
    return [...out].sort((a,b)=>a.localeCompare(b));
  },

  /** Ready-made brushes: each sets the stroke's dynamics (and the falloff), not the tool,
   *  size or strength. */
  PRESETS:{
    standard:{label:'Standard', b:{falloff:'smooth', spacing:25, click:100, drag:100, rate:8, delay:150, attack:0, decay:0, fadeLen:0, velocity:0, random:0, jitter:0, stabilize:0, cap:0}},
    gentle:{label:'Gentle sculpt (layers evenly)', b:{falloff:'smooth', spacing:15, click:40, drag:35, rate:3, delay:200, attack:0.3, decay:0, fadeLen:0, velocity:0, random:0, jitter:0, stabilize:30, cap:64}},
    airbrush:{label:'Airbrush (builds while held)', b:{falloff:'gauss', spacing:10, click:20, drag:25, rate:20, delay:0, attack:0, decay:0, fadeLen:0, velocity:-40, random:0, jitter:0, stabilize:0, cap:0}},
    stamp:{label:'Stamp (one dab a click)', b:{falloff:'sphere', spacing:100, click:100, drag:0, rate:0, delay:150, attack:0, decay:0, fadeLen:0, velocity:0, random:0, jitter:0, stabilize:0, cap:0}},
    line:{label:'Clean line (stabilized)', b:{falloff:'sharp', spacing:10, click:60, drag:60, rate:0, delay:150, attack:0, decay:0, fadeLen:0, velocity:0, random:0, jitter:0, stabilize:70, cap:0}},
    taper:{label:'Tapering stroke (fades out)', b:{falloff:'smooth', spacing:15, click:100, drag:100, rate:0, delay:150, attack:0, decay:0, fadeLen:4096, fadeRepeat:'none', velocity:0, random:0, jitter:0, stabilize:20, cap:0}},
    rough:{label:'Rough (scattered, uneven)', b:{falloff:'linear', spacing:30, click:100, drag:100, rate:4, delay:150, attack:0, decay:0, fadeLen:0, velocity:0, random:60, jitter:40, stabilize:0, cap:0}},
  },
  TOOLS:[['raise','Raise','Lifts the ground under the brush by the strength (units) each dab.'],
    ['lower','Lower','Lowers the ground under the brush by the strength (units) each dab.'],
    ['smooth','Smooth','Pulls each vertex toward its neighbours\' height (Shift smooths with any tool).'],
    ['sharpen','Sharpen','Pushes each vertex away from its neighbours\' height: the detail the smoothing takes out.'],
    ['flatten','Flatten','Levels toward a height: where the stroke began, a fixed height, the sea, or the brush\'s average.'],
    ['ramp','Ramp','A straight slope from where the stroke began to the brush, as wide as the brush.'],
    ['noise','Noise','Adds fractal noise, up to the strength (units) either way.'],
    ['terrace','Terrace','Steps the ground into flat treads of the step height.'],
    ['erode','Erode','Thermal erosion: slopes steeper than the talus angle slide down.']],

  panel(){
    if(this._el) this._el.remove();
    const d=document.createElement('div');
    d.id='wgLandDock';
    const b=this.b;
    const modes=[['height','Height'],['texture','Texture'],['color','Color'],['mask','Mask']];
    // An <input> or <option> with its value, checked or selected as the property (what the page
    // reads) and as the attribute too, as the markup had it.
    const E=(tag, a, ...kids)=>{
      const el=wgEl(tag, a, ...kids);
      if(a.value!=null) el.setAttribute('value', String(a.value));
      if(a.checked) el.setAttribute('checked', '');
      if(a.selected) el.setAttribute('selected', '');
      return el;
    };
    const sec=(attrs, title, ...body)=>wgEl('div', Object.assign({class:'lsec'}, attrs), wgEl('div', {class:'lsecT'}, title), body);
    const fold=(attrs, title, ...body)=>wgEl('details', Object.assign({class:'lsec'}, attrs), wgEl('summary', {class:'lsecT', style:'cursor:pointer'}, title), body);
    const opt=(v, t, cur)=>E('option', {value:v, selected:String(cur)===String(v)}, t);
    const row=(attrs, label, ctl)=>wgEl('div', Object.assign({class:'row'}, attrs), label, wgEl('div', {class:'ctl'}, ctl));
    // A slider on the brush engine's settings (`b`): data-k names it, its value beside it.
    const rng=(k, label, min, max, step, tip)=>row({'data-row':k}, wgEl('label', {title:tip||''}, label),
      wgEl('div', {class:'rng'}, E('input', {type:'range', 'data-k':k, min, max, step, value:Number(b[k])}), wgEl('span', {class:'val', 'data-v':k})));
    const sel=(k, label, list, tip)=>row({'data-row':k}, wgEl('label', {title:tip||''}, label),
      wgEl('select', {class:'fld', 'data-s':k}, list.map(([v,t])=>opt(v,t,b[k]))));
    // A slider of the dock's own (a label for it, the input and its value).
    const sld=(attrs, label, forId, tip, input, val)=>wgEl('div', Object.assign({class:'row'}, attrs), wgEl('label', {for:forId, title:tip}, label), wgEl('div', {class:'ctl'}, wgEl('div', {class:'rng'}, input, val)));
    wgSet(d,
      wgEl('div', {class:'edHead'}, wgEl('b', null, 'Land'), wgEl('span', {style:'flex:1'}), wgEl('button', {class:'btn sm', id:'wgLandDone', title:'Back to the Cell Preview'}, 'Done')),
      /* The page's own controls, so the theme dresses them as it dresses the rest (Static,
         2026-11-02: "our Wraithguard Land page needs to use the themes we set"): the chosen
         button lit as `.btn.pri`, the sliders in `.row`/`.rng` with their `.val`. */
      sec({id:'wgLandModeS'}, 'Mode', wgEl('div', {class:'lrow', id:'wgLandModes'}, modes.map(([k,t])=>wgEl('button', {class:'btn sm'+(this.mode===k?' pri':''), 'data-m':k}, t)))),
      sec({id:'wgLandHeight'}, 'Tool', wgEl('div', {class:'lrow'}, this.TOOLS.map(([k,t,tip])=>wgEl('button', {class:'btn sm'+(this.tool===k?' pri':''), 'data-t':k, title:tip}, t))),
        wgEl('div', {class:'hint', id:'wgLandToolHint'}),
        sel('smooth','Smoothing',[['average','Average (its 8 neighbours)'],['gauss','Gaussian (5 x 5)'],['wide','Wide blur']],'How a vertex\'s neighbourhood is averaged'),
        rng('wide','Blur reach',1,8,1,'How many vertices out the wide blur reaches'),
        sel('flatTarget','Level to',[['start','Where the stroke began'],['average','The brush\'s average'],['fixed','A fixed height'],['sea','The sea (0)'],['floor','Sea floor (-2048)']],'The height Flatten levels toward, fixed for the stroke. Sea floor: the height of a square with no land, so an edge meets an empty neighbour without a wall'),
        row({'data-row':'flatHeight'}, wgEl('label', null, 'Height'), [E('input', {class:'fld', type:'number', step:'8', 'data-n':'flatHeight', style:'width:90px', value:String(b.flatHeight)}), ' ', wgEl('button', {class:'btn sm', id:'wgLandFlatPick', title:'Take the height under the next click'}, 'Pick')]),
        sel('flatOnly','Direction',[['both','Up and down'],['up','Only raise toward it'],['down','Only lower toward it']],'Fill hollows only, cut tops only, or both'),
        rng('noiseScale','Scale',64,8192,64,'The size of the noise\'s largest features, in units'),
        rng('noiseOct','Octaves',1,8,1,'Layers of finer detail'),
        rng('noiseRough','Roughness',0,1,0.05,'How strong each finer layer is'),
        row({'data-row':'noiseSeed'}, wgEl('label', null, 'Seed'), [E('input', {class:'fld', type:'number', step:'1', 'data-n':'noiseSeed', style:'width:90px', value:String(b.noiseSeed)}), ' ', wgEl('button', {class:'btn sm', id:'wgLandSeed', title:'Another seed'}, 'Shuffle')]),
        rng('terrace','Step height',16,1024,8,'The height of each terrace, in units'),
        rng('edge','Riser',0,1,0.05,'How much of each step is the slope between treads: 0 a sheer edge'),
        rng('talus','Talus angle',5,80,1,'Slopes steeper than this slide down')),
      sec({id:'wgLandTexture'}, 'Land texture',
        wgEl('div', {class:'lrow'}, wgEl('input', {class:'fld', id:'wgLandTexF', placeholder:'Filter textures', spellcheck:'false', style:'flex:1;min-width:0'}),
          wgEl('button', {class:'btn sm', id:'wgLandPick', title:'Take the texture under the next click (or Ctrl+right-click the ground at any time)'}, 'Pick')),
        wgEl('div', {class:'hint'}, 'Painting: ', wgEl('b', {id:'wgLandTexNow'})),
        wgEl('div', {class:'ltexList', id:'wgLandTexList'})),
      sec({id:'wgLandColor'}, 'Color', wgEl('div', {class:'lrow'}, E('input', {type:'color', id:'wgLandCol', value:String(this.color)}), wgEl('span', {class:'hint'}, 'the tint the ground\'s textures are multiplied by; white is none')),
        row({'data-row':'blend'}, wgEl('label', {title:'How the brush color meets the color already on the ground'}, 'Blend'),
          wgEl('select', {class:'fld', 'data-s':'blend', id:'wgLandBlend', title:'Mix, Darken, Lighten, Multiply, Screen, Add or Subtract; the strength and feather weigh each dab'}, this.BLENDS.map(([v,t,tip])=>E('option', {value:v, title:tip, selected:String(b.blend||'mix')===v}, t))))),
      sec({id:'wgLandMask'}, 'Texture mask',
        row(null, wgEl('label', {title:'Hold the brush to the ground painted with some land textures, or keep it off them'}, 'Sculpt'),
          wgEl('select', {class:'fld', id:'wgLandMaskM'}, opt('off','Everywhere',b.mask), opt('only','Only on these textures',b.mask), opt('not','Everywhere but these textures',b.mask))),
        row({id:'wgLandMaskEdgeR'}, wgEl('label', {title:'Where the mask ends between two textures'}, 'Edge'),
          wgEl('select', {class:'fld', id:'wgLandMaskEdge'}, opt('cell','As painted: the texture cell\'s own',b.maskEdge), opt('drawn','As drawn: the blend between textures',b.maskEdge))),
        wgEl('div', {class:'lrow', id:'wgLandMaskBtns'}, wgEl('button', {class:'btn sm', id:'wgLandMaskPick', title:'Add the texture under the next click'}, 'Pick'),
          wgEl('button', {class:'btn sm', id:'wgLandMaskUse', title:'Add the texture the Texture brush paints with'}, 'Add paint texture'),
          wgEl('button', {class:'btn sm dim', id:'wgLandMaskClear'}, 'Clear')),
        wgEl('div', {class:'ltexList', id:'wgLandMaskList', style:'max-height:96px'}),
        wgEl('div', {class:'hint', id:'wgLandMaskHint'})),
      sec({id:'wgLandPMask'}, 'Painted mask',
        row(null, wgEl('label', {title:'Hold the height and color brushes inside the mask painted in the Mask mode, or keep them out of it'}, 'Sculpt'),
          wgEl('select', {class:'fld', id:'wgLandPMaskM'}, opt('off','Everywhere',b.pmask), opt('only','Only inside the mask',b.pmask), opt('not','Everywhere but the mask',b.pmask))),
        wgEl('div', {class:'lrow'}, wgEl('label', {title:'Draw the mask over the ground'}, E('input', {type:'checkbox', id:'wgLandPMaskShow', checked:!!b.pshow}), ' Show'),
          wgEl('button', {class:'btn sm', id:'wgLandPMaskInv', title:'Masked ground becomes unmasked and the other way round, in the cells of the scene'}, 'Invert'),
          wgEl('button', {class:'btn sm dim', id:'wgLandPMaskClear'}, 'Clear')),
        wgEl('div', {class:'hint', id:'wgLandPMaskHint'})),
      sec({id:'wgLandBrush'}, 'Brush',
        row(null, wgEl('label', null, 'Preset'), wgEl('select', {class:'fld', id:'wgLandPre'}, opt('','Choose a brush…',''), Object.entries(this.PRESETS).map(([k,p])=>opt(k,p.label,'')))),
        sld(null, 'Size', 'wgLandSize', '[ and ] while painting', E('input', {type:'range', id:'wgLandSize', min:'0', max:'100', value:String(this.sizePos)}), wgEl('span', {class:'val', id:'wgLandSizeV'})),
        sld({id:'wgLandStrL'}, 'Strength', 'wgLandStr', '{ and } while painting', E('input', {type:'range', id:'wgLandStr', min:'1', max:'200', value:String(this.strength)}), wgEl('span', {class:'val', id:'wgLandStrV'})),
        sld({id:'wgLandFeaL'}, 'Feather', 'wgLandFea', null, E('input', {type:'range', id:'wgLandFea', min:'0', max:'100', value:String(this.feather)}), wgEl('span', {class:'val', id:'wgLandFeaV'})),
        sel('falloff','Falloff',WgLandBrush.FALLOFFS,'How the strength fades across the feathered rim'),
        wgEl('canvas', {id:'wgLandCurve', width:'240', height:'44', style:'width:100%;height:44px;display:block;margin:0 0 6px'}),
        sel('shape','Shape',WgLandBrush.SHAPES,'The brush\'s outline (the ring shows its reach)'),
        rng('aspect','Aspect',0.1,1,0.05,'1 round; less a narrower blade, along the angle'),
        rng('angle','Angle',0,180,1,'Which way a narrow or square brush is turned'),
        rng('spacing','Spacing',1,200,1,'How far apart a drag\'s dabs fall, as a share of the radius')),
      fold({id:'wgLandOv'}, 'Overlays',
        row(null, wgEl('label', {title:'Shading from the ground\'s own slope, as a relief map has it'}, 'Hillshade'), wgEl('div', {class:'rng'}, E('input', {type:'range', id:'wgOvHill', min:'0', max:'1', step:'0.05', value:String(this.ov.hill)}), wgEl('span', {class:'val', id:'wgOvHillV'}))),
        row(null, wgEl('label', null, 'Shade'), wgEl('select', {class:'fld', id:'wgOvGrey'}, opt('0','Over the textures',this.ov.hillGrey?'1':'0'), opt('1','Grey relief (the old terrain view)',this.ov.hillGrey?'1':'0'))),
        row(null, wgEl('label', {title:'The compass bearing the light comes from: 225 south-west, the old view\'s'}, 'Azimuth'), wgEl('div', {class:'rng'}, E('input', {type:'range', id:'wgOvAz', min:'0', max:'359', step:'1', value:String(this.ov.az)}), wgEl('span', {class:'val', id:'wgOvAzV'}))),
        row(null, wgEl('label', {title:'How high the light stands over the horizon'}, 'Altitude'), wgEl('div', {class:'rng'}, E('input', {type:'range', id:'wgOvAlt', min:'5', max:'85', step:'1', value:String(this.ov.alt)}), wgEl('span', {class:'val', id:'wgOvAltV'}))),
        row(null, wgEl('label', {title:'Several lights round the compass fill the shadow side without flattening the relief; the azimuth\'s stays strongest'}, 'Lights'), wgEl('select', {class:'fld', id:'wgOvLights'}, opt('1','One',this.ov.lights), opt('3','Three',this.ov.lights), opt('6','Six',this.ov.lights))),
        row(null, wgEl('label', {title:'The ground colored by its height'}, 'Tint'), wgEl('select', {class:'fld', id:'wgOvTint'}, opt('none','None',this.ov.tint), opt('hypso','Green, tan and white (hypsometric)',this.ov.tint), opt('rainbow','Rainbow',this.ov.tint), opt('grey','Grey',this.ov.tint))),
        row(null, wgEl('label', null, 'Tint opacity'), wgEl('div', {class:'rng'}, E('input', {type:'range', id:'wgOvTintA', min:'0', max:'100', step:'1', value:String(this.ov.tintA)}), wgEl('span', {class:'val', id:'wgOvTintAV'}))),
        row(null, wgEl('label', {title:'A line every interval of height; every fifth heavier'}, 'Contours'), [E('input', {type:'checkbox', id:'wgOvCont', checked:!!this.ov.contours}), ' ',
          E('input', {class:'fld', type:'number', id:'wgOvInt', min:'0', step:'8', style:'width:80px', title:'Units between lines; 0 picks a round one for about a dozen lines', value:String(this.ov.interval)}), ' ', wgEl('span', {class:'hint', id:'wgOvIntV'})]),
        wgEl('div', {class:'lrow'}, wgEl('button', {class:'btn sm', id:'wgOvRelief', title:'Hillshade, the green-tan-white tint and contours, as the old terrain view opened'}, 'Relief map'), wgEl('button', {class:'btn sm', id:'wgOvOff'}, 'Off'))),
      fold({id:'wgLandStroke'}, 'Stroke and dynamics',
        rng('click','Click',0,200,1,'A single click\'s dab, as a share of the strength'),
        rng('drag','Drag',0,200,1,'Each dab of a drag, as a share of the strength'),
        rng('rate','Hold rate',0,60,0.5,'Held still: dabs a second where the brush stands (0: nothing)'),
        rng('delay','Hold delay',0,1000,10,'How long the brush stands still before the hold starts (ms)'),
        rng('attack','Attack',0,3,0.05,'Seconds the stroke takes to reach full strength'),
        rng('decay','Decay',0,10,0.1,'The stroke\'s half-life in seconds: weaker the longer it is held (0: none)'),
        rng('fadeLen','Fade length',0,32768,256,'The stroke fades out over this many units of travel (0: no fade)'),
        sel('fadeRepeat','Fade repeat',[['none','None'],['loop','Loop'],['saw','Sawtooth'],['tri','Triangle']],'What happens after the fade length, as GIMP\'s paint dynamics have it'),
        rng('velocity','Velocity',-100,100,5,'A fast stroke stronger (+) or weaker (-)'),
        rng('random','Random',0,100,5,'How much each dab\'s strength varies'),
        rng('jitter','Jitter',0,100,5,'How far dabs scatter from the path, as a share of the radius'),
        rng('stabilize','Smooth stroke',0,95,5,'The brush trails the pointer: a steadier line the higher it is'),
        rng('cap','Stroke cap',0,1024,8,'The most any vertex moves in one stroke, in units (0: incremental, no limit)')),
      wgEl('div', {class:'lsec'}, wgEl('div', {class:'hint'}, 'Shift smooths, Alt inverts (raise and lower, smooth and sharpen), [ ] the size, { } the strength. F picks the Flatten tool and S the Smooth tool (they take over from the Editor\'s F while this view is open). Ctrl+right-click on the ground takes its texture to paint with. A click is one dab, a drag lays them along the path, and holding still builds up.')),
      sec({id:'wgLandPatchS'}, 'In the patch',
        wgEl('div', {class:'lrow'}, wgEl('button', {class:'btn sm'+(this.preview?' pri':''), id:'wgLandPrev', title:'Strokes wait to be kept or dropped instead of going to the patch on their own'}, 'Preview first')),
        wgEl('div', {class:'lrow', id:'wgLandWait', style:'display:none'}, wgEl('span', {class:'hint', id:'wgLandWaitN', style:'flex:1;margin:0'}),
          wgEl('button', {class:'btn sm pri', id:'wgLandKeep', title:'Put the changes into the patch (Enter)'}, 'Keep'),
          wgEl('button', {class:'btn sm', id:'wgLandDrop', title:'Put the ground back as it was before them (Esc)'}, 'Drop')),
        wgEl('div', {class:'hint', id:'wgLandSt'}),
        wgEl('div', {class:'lrow'}, wgEl('button', {class:'btn sm', id:'wgLandUndo', title:'Take back the last change to the patch (Ctrl+Z)'}, 'Undo'),
          wgEl('button', {class:'btn sm', id:'wgLandRedo', title:'Make it again (Ctrl+Y)'}, 'Redo')),
        wgEl('div', {class:'lcells', id:'wgLandCells'}),
        wgEl('div', {class:'hint', id:'wgLandHow'})));
    const main=$('#main')||document.body;
    main.insertBefore(d, main.firstChild);
    this._el=d;
    const drawTex=()=>{
      const f=($('#wgLandTexF').value||'').toLowerCase();
      const ids=this.textureIds().filter(id=>!f || id.toLowerCase().includes(f)).slice(0,400);
      this.texTip(null);
      wgSet($('#wgLandTexList'), ids.length? ids.map(id=>wgEl('div', {class:'ltex'+(id===this.texture?' on':''), 'data-id':id}, id))
        : wgEl('div', {class:'hint'}, 'No land texture matches.'));
      $('#wgLandTexList').querySelectorAll('[data-id]').forEach(r=>{
        r.onclick=()=>{ this.texture=r.dataset.id; this._picking=false; drawTex(); show(); };
        r.onmouseenter=()=>this.texTip(r);
        r.onmouseleave=()=>this.texTip(null);
      });
    };
    const show=()=>{
      $('#wgLandHeight').style.display=this.mode==='height'? '' : 'none';
      $('#wgLandTexture').style.display=this.mode==='texture'? '' : 'none';
      $('#wgLandColor').style.display=this.mode==='color'? '' : 'none';
      // The texture mask is for the brushes that move or tint the ground, not the one that paints it.
      $('#wgLandMask').style.display=(this.mode==='texture' || this.mode==='mask')? 'none' : '';
      $('#wgLandPMask').style.display='';
      $('#wgLandPMaskM').value=this.b.pmask||'off';
      $('#wgLandPMaskHint').textContent=this.mode==='mask'? 'Paint where the brushes may work; hold Alt to rub it out. Strength is how fast it builds.'
        : (this.b.pmask||'off')==='off'? '' : !this.pmaskCells.size? 'Nothing is painted yet (the Mask mode paints it): until then the brush works everywhere.'
        : this.b.pmask==='only'? 'The brush moves only the ground inside the painted mask.' : 'The brush leaves the ground inside the painted mask alone.';
      { const m=this.b.mask||'off', ids=this.b.maskTex||[], on=m!=='off';
        $('#wgLandMaskM').value=m;
        $('#wgLandMaskBtns').style.display=on? '' : 'none';
        $('#wgLandMaskEdgeR').style.display=on? '' : 'none';
        $('#wgLandMaskEdge').value=this.b.maskEdge||'cell';
        $('#wgLandMaskList').style.display=on && ids.length? '' : 'none';
        $('#wgLandMaskPick').classList.toggle('pri', this._picking==='mask');
        wgSet($('#wgLandMaskList'), ids.map(id=>wgEl('div', {class:'ltex on', 'data-mid':id, title:'Click to take it out of the mask'}, id)));
        $('#wgLandMaskList').querySelectorAll('[data-mid]').forEach(r=>{ r.onclick=()=>{ this.b.maskTex=(this.b.maskTex||[]).filter(x=>x!==r.dataset.mid); show(); }; });
        $('#wgLandMaskHint').textContent=!on? '' : !ids.length? 'Pick a texture off the ground: until one is named the brush works everywhere.'
          : m==='only'? 'The brush moves only ground painted with '+(ids.length===1? 'this texture' : 'these textures')+'.' : 'The brush leaves ground painted with '+(ids.length===1? 'this texture' : 'these textures')+' alone.'; }
      $('#wgLandFeaL').style.display=this.mode==='texture'? 'none' : '';
      $('#wgLandStrL').style.display=this.mode==='texture'? 'none' : '';
      $('#wgLandSizeV').textContent=this.radius()+' u';
      const pct=this.mode!=='height' || !['raise','lower','noise'].includes(this.tool);
      $('#wgLandStrV').textContent=(pct? Math.min(100,this.strength) : this.strength)+(pct? ' %' : ' u');
      // Each tool's own settings, only for it.
      const own={smooth:['smooth','wide'], flatten:['flatTarget','flatHeight','flatOnly'], noise:['noiseScale','noiseOct','noiseRough','noiseSeed'],
        terrace:['terrace','edge'], erode:['talus']}[this.tool]||[];
      d.querySelectorAll('#wgLandHeight [data-row]').forEach(r=>{
        const k=r.dataset.row;
        r.style.display=own.includes(k) && (k!=='wide' || this.b.smooth==='wide') && (k!=='flatHeight' || this.b.flatTarget==='fixed')? '' : 'none';
      });
      d.querySelectorAll('[data-v]').forEach(v=>{ const k=v.dataset.v, x=this.b[k];
        v.textContent=k==='angle'? x+'°' : k==='talus'? x+'°' : ['click','drag','spacing','random','jitter','stabilize'].includes(k)? x+' %'
          : k==='rate'? x+'/s' : k==='delay'? x+' ms' : (k==='attack' || k==='decay')? (x? x+' s' : 'off') : k==='fadeLen'? (x? x+' u' : 'off')
          : k==='cap'? (x? x+' u' : 'incremental') : k==='velocity'? (x>0? '+' : '')+x+' %' : (k==='terrace' || k==='noiseScale')? x+' u' : String(x); });
      this.drawCurve();
      // The ring follows a change of shape, aspect or angle at once.
      { const R=App.R; if(R && R._ptr && this.on) this.brushMove({clientX:R._ptr[0], clientY:R._ptr[1]}); }
      $('#wgLandFeaV').textContent=this.feather+' %';
      $('#wgLandPick').classList.toggle('pri', this._picking===true);
      $('#wgLandTexNow').textContent=this.texture||'(none: pick one)';
      $('#wgLandToolHint').textContent=(this.TOOLS.find(t=>t[0]===this.tool)||[,,''])[2];
      this.keep();
    };
    d.querySelectorAll('#wgLandModes [data-m]').forEach(b=>b.onclick=()=>{
      this.mode=b.dataset.m; this._picking=false;
      // The painted mask is always drawn in its own mode: with Show off it comes and goes here.
      if(this.pmaskCells.size && !this.b.pshow) this.rebuild(new Set(this.pmaskCells.keys()));
      d.querySelectorAll('#wgLandModes [data-m]').forEach(x=>x.classList.toggle('pri', x===b));
      show();
    });
    d.querySelectorAll('#wgLandHeight [data-t]').forEach(b=>b.onclick=()=>{
      this.tool=b.dataset.t;
      d.querySelectorAll('#wgLandHeight [data-t]').forEach(x=>x.classList.toggle('pri', x===b));
      show();
    });
    $('#wgLandTexF').oninput=drawTex;
    $('#wgLandPick').onclick=()=>{ this._picking=this._picking===true? false : true; show(); };
    $('#wgLandMaskM').onchange=e=>{ this.b.mask=e.target.value; if(this.b.mask==='off' && this._picking==='mask') this._picking=false; show(); };
    $('#wgLandMaskEdge').onchange=e=>{ this.b.maskEdge=e.target.value; show(); };
    $('#wgLandMaskPick').onclick=()=>{ this._picking=this._picking==='mask'? false : 'mask'; show(); };
    $('#wgLandMaskUse').onclick=()=>{ if(this.texture) this.maskAdd(this.texture); else this.status('The Texture brush has no texture yet: pick one off the ground'); show(); };
    $('#wgLandMaskClear').onclick=()=>{ this.b.maskTex=[]; show(); };
    $('#wgLandPMaskM').onchange=e=>{ this.b.pmask=e.target.value; show(); };
    $('#wgLandPMaskShow').onchange=e=>{ this.b.pshow=!!e.target.checked; this.rebuild(new Set(this.pmaskCells.keys())); show(); };
    $('#wgLandPMaskClear').onclick=()=>{ const keys=new Set(this.pmaskCells.keys()); this.pmaskCells.clear(); this.rebuild(keys); this.saveMask(); show(); };
    $('#wgLandPMaskInv').onclick=()=>{ this.pmaskInvert(); show(); };
    $('#wgLandCol').oninput=e=>{ this.color=e.target.value; };
    $('#wgLandSize').oninput=e=>{ this.sizePos=+e.target.value; show(); };
    $('#wgLandStr').oninput=e=>{ this.strength=+e.target.value; show(); };
    $('#wgLandFea').oninput=e=>{ this.feather=+e.target.value; show(); };
    // The brush engine's settings: sliders (data-k), lists (data-s), numbers (data-n).
    d.querySelectorAll('input[data-k]').forEach(r=>r.oninput=()=>{ this.b[r.dataset.k]=+r.value; show(); });
    d.querySelectorAll('select[data-s]').forEach(r=>r.onchange=()=>{ this.b[r.dataset.s]=r.value; show(); });
    d.querySelectorAll('input[data-n]').forEach(r=>r.onchange=()=>{ const v=parseFloat(r.value); if(isFinite(v)) this.b[r.dataset.n]=v; show(); });
    $('#wgLandPre').onchange=e=>{
      const pr=this.PRESETS[e.target.value]; if(!pr) return;
      Object.assign(this.b, pr.b); e.target.value='';
      this.panel(); toast('Brush: '+pr.label,'ok',2000);
    };
    $('#wgLandSeed').onclick=()=>{ this.b.noiseSeed=Math.floor(Math.random()*100000); const n=d.querySelector('[data-n="noiseSeed"]'); if(n) n.value=this.b.noiseSeed; show(); };
    $('#wgLandFlatPick').onclick=()=>{ this._pickHeight=true; toast('Click the ground to take its height','ok',2500); };
    // The overlays.
    const ov=()=>{ this.applyOverlays(); this.keep();
      $('#wgOvHillV').textContent=Math.round(this.ov.hill*100)+' %'; $('#wgOvAzV').textContent=this.ov.az+'°';
      $('#wgOvAltV').textContent=this.ov.alt+'°'; $('#wgOvTintAV').textContent=this.ov.tintA+' %'; };
    $('#wgOvHill').oninput=e=>{ this.ov.hill=+e.target.value; ov(); };
    $('#wgOvGrey').onchange=e=>{ this.ov.hillGrey=e.target.value==='1'; ov(); };
    $('#wgOvAz').oninput=e=>{ this.ov.az=+e.target.value; ov(); };
    $('#wgOvAlt').oninput=e=>{ this.ov.alt=+e.target.value; ov(); };
    $('#wgOvLights').onchange=e=>{ this.ov.lights=+e.target.value; ov(); };
    $('#wgOvTint').onchange=e=>{ this.ov.tint=e.target.value; ov(); };
    $('#wgOvTintA').oninput=e=>{ this.ov.tintA=+e.target.value; ov(); };
    $('#wgOvCont').onchange=e=>{ this.ov.contours=e.target.checked; ov(); };
    $('#wgOvInt').onchange=e=>{ this.ov.interval=Math.max(0, +e.target.value||0); ov(); };
    $('#wgOvRelief').onclick=()=>{ Object.assign(this.ov, this.OV_DEFAULT, {hillGrey:true}); this.panel(); this.applyOverlays(); this.keep(); };
    $('#wgOvOff').onclick=()=>{ Object.assign(this.ov, {hill:0, tint:'none', contours:false}); this.panel(); this.applyOverlays(); this.keep(); };
    ov();
    $('#wgLandDone').onclick=()=>this.leave();
    $('#wgLandUndo').onclick=()=>this.step('undo');
    $('#wgLandRedo').onclick=()=>this.step('redo');
    $('#wgLandPrev').onclick=async()=>{
      // Turned off with strokes waiting: they go in, as they would have without it.
      this.preview=!this.preview; this.keep();
      $('#wgLandPrev').classList.toggle('pri', this.preview);
      if(!this.preview) await this.commit();
      this.showWait();
    };
    $('#wgLandKeep').onclick=()=>this.commit();
    $('#wgLandDrop').onclick=()=>this.drop();
    this._show=show; this._drawTex=drawTex;
    drawTex(); show();
    this.showWait();
    this.drawPatch(null);
  },

  /** The patch's land cells, each with a way to take it out of the patch. `list` is
   *  `editLandPending`'s answer; null asks for it. */
  async drawPatch(list){
    const box=this._el && $('#wgLandCells'); if(!box) return;
    if(!list){ try{ list=await WgEditor.ask('editLandPending',{}); }catch(_){ list=[]; } }
    const cells=(Array.isArray(list)? list : []).map(e=>String(e.cell||'')).filter(Boolean);
    wgSet(box, cells.length? cells.map(c=>wgEl('div', {class:'lcell'}, wgEl('span', null, c), wgEl('span', {style:'flex:1'}),
      wgEl('button', {class:'btn dim sm', 'data-go':c, title:'Show this cell'}, 'Go'),
      wgEl('button', {class:'btn dim sm', 'data-out':c, title:'Take this cell\'s land changes out of the patch'}, '✕')))
      : wgEl('div', {class:'hint'}, 'No land changes in the patch yet.'));
    box.querySelectorAll('[data-out]').forEach(b=>b.onclick=async()=>{
      try{ await WgEditor.ask('editRevert',{tag:'LAND', id:b.dataset.out}); }
      catch(e){ return toast(String(e.message||e),'err',5000); }
      await this.sync();
      if(WgEditor.refreshPending) try{ await WgEditor.refreshPending(); }catch(_){}
    });
    box.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{
      const m=/\((-?\d+),\s*(-?\d+)\)/.exec(b.dataset.go);
      if(!m) return;
      // As the cell arrows go to a neighbour: the target set, the scene built round it.
      const x=+m[1], y=+m[2], named=GameData.grid? GameData.grid.get(x+','+y) : null;
      App.cellSel={kind:'ext', x, y, name:named? named.name : '', label:(named&&named.name? named.name+'  ' : '')+'('+x+', '+y+')'};
      if(typeof syncCellButton==='function') syncCellButton();
      schedulePreview();
    });
  },

  /** The Editor's undo or redo of the patch, then the ground as the patch now has it. */
  async step(which){
    // Undo with strokes waiting in a preview takes those back: they never reached the patch.
    if(which==='undo' && this.waiting()){ this.drop(); return; }
    await this.commit();
    try{ if(which==='undo') await WgEditor.undo(); else await WgEditor.redo(); }catch(e){ toast(String(e.message||e),'err',4000); }
    await this.sync();
  },

  status(t){ const s=$('#wgLandSt'); if(s) s.textContent=t||''; },

  /** Whether strokes are waiting in a preview for Keep or Drop. */
  waiting(){ return this.preview && this.dirty.size>0; },

  /** The preview's Keep / Drop row, and the line saying how strokes reach the patch. */
  showWait(){
    const row=$('#wgLandWait'); if(!row) return;
    const n=this.dirty.size, on=this.waiting();
    row.style.display=on? '' : 'none';
    if(on) $('#wgLandWaitN').textContent=n+' cell'+(n===1?'':'s')+' changed, shown only here';
    const how=$('#wgLandHow');
    if(how) how.textContent=(this.preview? 'Strokes are shown here first: Keep puts them into the Editor\'s patch, Drop puts the ground back. Leaving the Land view keeps them.'
      : 'Each stroke goes to the Editor\'s patch a moment after it ends.')+
      ' Take a cell out here or in the Editor\'s Pending and the ground goes back to the load order\'s.';
  },

  /** The scene's land before the first stroke of a preview, so Drop can put it back. The
   *  arrays a stroke changes in place are copied; a neighbour's texture ring changes with
   *  the cell's, so every exterior of the scene is kept (a few dozen small arrays). */
  snapshot(){
    if(!this.preview || this._before) return;
    const sc=App._scene, cp=a=>a? a.slice() : a;
    this._before=new Map();
    for(const c of (sc && sc.cells)||[]){
      if(c.kind!=='ext') continue;
      this._before.set(c.gx+','+c.gy, {c, heights:cp(c.heights), normals:cp(c.normals), colours:cp(c.colours),
        layers:c.layers? c.layers.map(L=>Object.assign({}, L, {blend:cp(L.blend)})) : c.layers,
        ids:cp(c._landIds), orig:c._landOrig, ring:c._ringOrig, applied:c._landApplied});
    }
  },

  /** The preview's strokes thrown away: the ground as it was before them, nothing written. */
  drop(){
    clearTimeout(this._commitT);
    const before=this._before; this._before=null;
    this.dirty.clear(); this._edited.clear(); this._stroke=null;
    if(before){
      const sc=App._scene, back=new Set(), gone=new Set();
      for(const [k,b] of before){
        const c=b.c;
        // A cell the scene no longer has (it moved on): nothing drawn to put back.
        if(!sc || !(sc.cells||[]).includes(c)) continue;
        const had=!!c.heights;
        c.heights=b.heights; c.normals=b.normals; c.colours=b.colours; c.layers=b.layers; c._landIds=b.ids;
        c._landOrig=b.orig; c._ringOrig=b.ring; c._landApplied=b.applied;
        if(c.heights) back.add(k); else if(had) gone.add(k);
      }
      // Land made here for a square that had none goes again.
      if(gone.size && sc && sc.chunks) sc.chunks=sc.chunks.filter(ch=>!(ch.grid && gone.has(ch.grid[0]+','+ch.grid[1])));
      this.rebuild(back);
      if(typeof WgCellGrid==='object' && WgCellGrid.on) WgCellGrid._scene=null;
    }
    this.status('Dropped: the ground is as it was');
    this.showWait();
  },

  /** The ring under the pointer: the brush's sphere on the drawn ground. */
  brushMove(e){
    const R=App.R; if(!R) return;
    const g=R.groundAt(e.clientX,e.clientY);
    if(!g){ R.setBrush(null); return; }
    const r=this.radius();
    const z=(g.length>2 && g[2]!=null)? g[2] : (R.groundZ? R.groundZ(g[0],g[1]) : 0);
    const inner=this.mode==='texture'? r : r*(1-this.feather/100);
    // The ring is the brush's own outline: its shape, aspect and angle (texture paints whole
    // texture cells, so a plain circle).
    const b=this.b, shaped=this.mode!=='texture';
    R.setBrush({x:g[0], y:g[1], z, r, inner, shape:shaped? (b.shape||'circle') : 'circle', aspect:shaped? b.aspect : 1, angle:shaped? b.angle : 0});
  },

  /** The cells of the scene with land, by "gx,gy". */
  cells(){
    const sc=App._scene; const m=new Map();
    for(const c of (sc && sc.cells)||[]) if(c.kind!=='int' && c.heights) m.set(c.gx+','+c.gy, c);
    return m;
  },

  /** The holders of a world vertex: each cell it belongs to, with its index there. */
  holders(cells, vx, vy){
    const N=this.N, out=[];
    const gx=Math.floor(vx/(N-1)), gy=Math.floor(vy/(N-1));
    for(const [dx,dy] of [[0,0],[-1,0],[0,-1],[-1,-1]]){
      const key=(gx+dx)+','+(gy+dy), c=cells.get(key); if(!c) continue;
      const lx=vx-(gx+dx)*(N-1), ly=vy-(gy+dy)*(N-1);
      if(lx>=0 && lx<N && ly>=0 && ly<N) out.push({key, c, k:ly*N+lx});
    }
    return out;
  },

  /** The world vertices inside the brush around (wx, wy), with their weights. */
  vertices(wx, wy){
    const r=this.radius(), S=this.STEP, out=[], b=this.b;
    const vx0=Math.ceil((wx-r)/S), vx1=Math.floor((wx+r)/S), vy0=Math.ceil((wy-r)/S), vy1=Math.floor((wy+r)/S);
    for(let vy=vy0; vy<=vy1; vy++) for(let vx=vx0; vx<=vx1; vx++){
      const d=WgLandBrush.dist(vx*S-wx, vy*S-wy, b);
      if(d>r) continue;
      out.push(vx, vy, WgLandBrush.weight(b.falloff, d, r, this.feather));
    }
    // A brush smaller than the land's grid still moves the vertex nearest it.
    if(!out.length && this.mode!=='texture') out.push(Math.round(wx/S), Math.round(wy/S), 1);
    return out;
  },

  mark(key, kind){ if(!this.dirty.has(key)) this.dirty.set(key,new Set()); this.dirty.get(key).add(kind); },

  /** What a cell had from the load order, kept before the first change, so an undo can
      put it back. */
  original(c){
    if(!c._landOrig) c._landOrig={heights:c.heights? Float32Array.from(c.heights) : null, normals:c.normals,
      colors:c.colours? Uint8Array.from(c.colours) : null, layers:c._ringOrig||c.layers, ids:c.heights? this.ids(c).slice() : null};
    c._ringOrig=null;
    return c._landOrig;
  },

  /** Flat land for a cell of the scene with none, at the empty square's own ground
      (DEFAULT_LAND_HEIGHT): drawn at once, made in the patch (New land) at the next commit. */
  newLand(c){
    const N=this.N, P=18;
    this.original(c);
    c.heights=new Float32Array(N*N).fill(DEFAULT_LAND_HEIGHT);
    const up=new Float32Array(N*N*3); for(let i=0;i<N*N;i++) up[i*3+2]=1;
    c.normals=up;
    c.layers=[{id:DEFAULT_LTEX, blend:new Uint8Array(P*P).fill(255), size:P, coverage:1}];
    c._landIds=new Array(this.TS*this.TS).fill(DEFAULT_LTEX);
    c._newHere=true;
    this.mark(c.gx+','+c.gy,'n');
    this._edited.set(c.gx+','+c.gy, c);
  },

  /** The patch's land over a cell as the scene is built (and after a sync): true when the
      cell changed and its terrain has to be built again. */
  apply(c, all){
    const key=c.gx+','+c.gy, s=this.saved.get(key);
    /* Strokes not yet written (a preview waiting, or the moment before a commit) on a cell
       the scene has just built again (a cell arrow, Go): carried onto the new cell object,
       so they are drawn, and what Keep writes is them rather than the load order's. */
    const ed=this.dirty.has(key)? this._edited.get(key) : null;
    if(ed && ed!==c){
      for(const f of ['heights','normals','colours','layers','_landIds','_landOrig','_ringOrig','_landApplied']) c[f]=ed[f];
      this._edited.set(key, c);
      if(this._before && this._before.has(key)) this._before.get(key).c=c;
      return true;
    }
    if(!s){
      /* Nothing in the patch for it: the load order's own, whether the change came from the
         patch (an undo) or from a stroke here that the patch no longer has (taken out of
         the pool). Static, 2026-11-02: "deleting it from the patch pool doesnt revert the
         changes" - a stroke's cell was only put back when it had been drawn from the
         patch. */
      if(!c._landOrig || this.dirty.has(key)) return false;
      const o=c._landOrig;
      c.heights=o.heights; c.normals=o.normals; c.colours=o.colors; c.layers=o.layers; c._landIds=o.ids;
      c._landOrig=null; c._landApplied=0;
      return true;
    }
    if(c._landApplied===s.rev || this.dirty.has(key)) return false;
    const o=this.original(c);
    const N=this.N;
    const map=new Map(); for(const x of (all||[])) if(x.kind!=='int') map.set(x.gx+','+x.gy,x);
    map.set(key,c);
    c.heights=s.heights? Float32Array.from(s.heights) : (o.heights? Float32Array.from(o.heights) : new Float32Array(N*N));
    c.colours=s.colors? Uint8Array.from(s.colors) : o.colors;
    if(s.heights) this.renormal(c,map); else c.normals=o.normals;
    if(s.ids){
      const was=o.ids||new Array(this.TS*this.TS).fill(DEFAULT_LTEX);
      c._landIds=s.ids.map((id,i)=>id==null? was[i] : id);
      this.relayer(c,map);
    }else if(!c.layers){
      c._landIds=new Array(this.TS*this.TS).fill(DEFAULT_LTEX); this.relayer(c,map);
    }
    c._landApplied=s.rev;
    return true;
  },

  /** What the patch has for every cell's land, read again; the scene's cells redrawn. */
  async sync(){
    if(typeof WgEditor!=='object' || !WgEditor.canEdit()) return;
    // A stroke not yet in the patch is newer than what the patch says.
    if(this._committing || this.dirty.size) return;
    let list;
    try{ list=await WgEditor.ask('editLandPending',{}); }catch(_){ return; }
    if(!Array.isArray(list) || this._committing || this.dirty.size) return;
    const next=new Map();
    for(const e of list){
      const m=/^\((-?\d+),\s*(-?\d+)\)$/.exec(String(e.cell||'')); if(!m) continue;
      next.set(m[1]+','+m[2], {rev:++this._rev, heights:e.heights||null, colors:e.colors||null, ids:e.ids||null});
    }
    const keys=new Set([...this.saved.keys(), ...next.keys()]);
    this.saved=next;
    const sc=App._scene; if(!sc) return;
    const changed=new Set();
    for(const c of (sc.cells||[])){
      if(c.kind!=='ext') continue;
      const k=c.gx+','+c.gy;
      // A cell drawn changed here (`_landOrig`) and no longer in the patch goes back too.
      if(!keys.has(k) && !c._landOrig) continue;
      if(this.apply(c, sc.cells)) changed.add(k);
    }
    if(changed.size){
      // Their neighbours' texture rings follow: worked out again from the ids where the
      // neighbour is changed too, else the load order's own put back.
      const cells=this.cells(), all=new Set(changed);
      for(const k of changed){
        const [gx,gy]=k.split(',').map(Number);
        for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
          const nk=(gx+dx)+','+(gy+dy), n=cells.get(nk); if(!n || changed.has(nk)) continue;
          if(n._landOrig){ this.relayer(n, cells); all.add(nk); }
          else if(n._ringOrig){ n.layers=n._ringOrig; n._ringOrig=null; all.add(nk); }
        }
      }
      this.rebuild(all);
    }
    this.drawPatch(list);
  },

  async pollPatch(){
    if(!this.on || document.hidden || this._polling) return;
    this._polling=true;
    try{
      const r=await WgEditor.ask('editRevision',{});
      if(this._patchRev!=null && r.rev!==this._patchRev && !this.dirty.size && !this._committing) await this.sync();
      this._patchRev=r.rev;
    }catch(_){}
    finally{ this._polling=false; }
  },

  /** One batch of a stroke: `pts` the ground points [x, y, ...] in viewport units. */
  /** The falloff's profile, centre at the left, the brush's edge at the right. */
  drawCurve(){
    const cv=this._el && this._el.querySelector('#wgLandCurve'); if(!cv || !cv.getContext) return;
    if(/jsdom/i.test(navigator.userAgent||'')) return;   // the page tests have no canvas
    const g=cv.getContext('2d'); if(!g) return;
    const W=cv.width, H=cv.height, cs=getComputedStyle(cv);
    const ac=cs.getPropertyValue('--ac').trim()||'#e0a050', tx=cs.getPropertyValue('--tx3').trim()||'#888';
    g.clearRect(0,0,W,H);
    g.strokeStyle=tx; g.globalAlpha=0.35; g.beginPath(); g.moveTo(0,H-2); g.lineTo(W,H-2); g.stroke(); g.globalAlpha=1;
    g.strokeStyle=ac; g.lineWidth=2; g.beginPath();
    for(let i=0;i<=W;i++){ const y=H-3-(H-6)*WgLandBrush.weight(this.b.falloff, i/W*100, 100, this.feather); i? g.lineTo(i,y) : g.moveTo(i,y); }
    g.stroke();
  },

  /** The round contour interval (1, 2 or 5 times a power of ten) that puts about a dozen
   *  lines over the loaded ground, as the old terrain view chose it; and the range. */
  heightRange(){
    let lo=Infinity, hi=-Infinity;
    for(const c of this.cells().values()) for(let i=0;i<c.heights.length;i+=7){ const h=c.heights[i]; if(h<lo) lo=h; if(h>hi) hi=h; }
    if(!isFinite(lo)) return {lo:0, hi:1024, interval:128};
    const span=Math.max(16, hi-lo), raw=span/12, p=Math.pow(10, Math.floor(Math.log10(raw)));
    const interval=[1,2,5,10].map(m=>m*p).reduce((a,b)=>Math.abs(Math.log(b/raw))<Math.abs(Math.log(a/raw))? b : a);
    return {lo, hi, interval};
  },
  /** The overlays onto the renderer (none outside the Land view). */
  applyOverlays(off){
    const R=App.R; if(!R) return;
    const o=R.opts, v=this.ov;
    if(off || !this.on){ o.hill=0; o.elev=0; o.contour=0; R.dirty=true; return; }
    const rg=this.heightRange();
    // The lights round the compass, weighted toward the azimuth; the weights sum to one.
    const n=Math.max(1, v.lights|0), L=[], alt=v.alt*Math.PI/180;
    let sum=0; const ws=[];
    for(let i=0;i<6;i++){
      if(i>=n){ ws.push(0); continue; }
      const w=n===1? 1 : 1+Math.cos(2*Math.PI*i/n); ws.push(w); sum+=w;
    }
    for(let i=0;i<6;i++){
      const az=(v.az+360*i/n)*Math.PI/180;
      L.push(Math.sin(az)*Math.cos(alt), Math.cos(az)*Math.cos(alt), Math.sin(alt), sum? ws[i]/sum : 0);
    }
    o.hill=+v.hill||0; o.hillGrey=!!v.hillGrey; o.hillLights=L;
    o.elev={none:0, hypso:1, rainbow:2, grey:3}[v.tint]||0; o.elevA=(+v.tintA||0)/100;
    o.elevLo=Math.min(-256, rg.lo); o.elevHi=Math.max(256, rg.hi);
    o.contour=v.contours? (v.interval>0? v.interval : rg.interval) : 0;
    const iv=this._el && this._el.querySelector('#wgOvIntV');
    if(iv) iv.textContent=v.contours? 'every '+o.contour+' u' : '';
    R.dirty=true;
  },

  /** The tool a dab uses: Shift smooths, Alt turns raise into lower (and back) and smooth
   *  into sharpen (and back). */
  activeTool(){
    if(this._mods.shift && this.mode==='height') return 'smooth';
    const t=this.tool;
    if(!this._mods.alt) return t;
    return {raise:'lower', lower:'raise', smooth:'sharpen', sharpen:'smooth'}[t]||t;
  },
  beginStroke(){
    this._stroke=WgLandBrush.begin(performance.now(), this.b);
    this._stroke.target=null; this._stroke.ramp=null;
    return this._stroke;
  },
  endStroke(){ this._stroke=null; cancelAnimationFrame(this._raf); this._raf=0; },
  /** While the button is held: the hold's dabs where the brush stands (the airbrush). */
  holdLoop(){
    cancelAnimationFrame(this._raf);
    this._lastT=performance.now();
    const step=()=>{
      if(!this.on || !this._pressed || !this._stroke){ this._raf=0; return; }
      this._raf=requestAnimationFrame(step);
      const now=performance.now(), dt=Math.min(0.1, (now-this._lastT)/1000); this._lastT=now;
      if(this.mode==='texture' || this._picking) return;
      const S=this._stroke, share=WgLandBrush.hold(S, now, dt);
      if(share>0 && S.cursor) this.applyDabs([[S.cursor[0], S.cursor[1], share]]);
    };
    this._raf=requestAnimationFrame(step);
  },

  /** One batch of a stroke: `pts` the ground points [x, y, ...] in viewport units. The
   *  engine decides where the dabs fall (the click, then the spacing along the path). */
  paint(pts){
    const sc=App._scene; if(!sc || !sc.origin) return;
    /* Over open sea there may be no land in the scene at all: the stroke still goes ahead
       and makes it (applyDabs). Static, 2026-11-03: "trying to edit land in the ocean did
       nothing with the brush" - a scene with no land returned here. */
    const cells=this.cells();
    const [ox,oy]=sc.origin;
    if(this._picking && pts.length>=2){ this.pickTexture(cells, pts[0]+ox, pts[1]+oy); return; }
    if(this._pickHeight && pts.length>=2){
      this._pickHeight=false;
      const vx=Math.round((pts[0]+ox)/this.STEP), vy=Math.round((pts[1]+oy)/this.STEP), h=this.holders(cells,vx,vy)[0];
      if(h){ this.b.flatHeight=Math.round(h.c.heights[h.k]); this.b.flatTarget='fixed'; this.panel(); toast('Flatten to '+this.b.flatHeight,'ok',2000); }
      return;
    }
    const S=this._stroke||this.beginStroke(), now=performance.now(), r=this.radius();
    const dabs=[];
    for(let p=0;p+1<pts.length;p+=2) for(const d of WgLandBrush.along(S, pts[p]+ox, pts[p+1]+oy, r, now)) dabs.push(d);
    this.applyDabs(dabs);
  },

  /** Dabs [wx, wy, mult] in world units onto the ground, then the ground drawn again. */
  applyDabs(dabs){
    const sc=App._scene; if(!sc || !sc.origin || !dabs.length) return;
    const cells=this.cells();
    // Cells of the scene the brush reaches that have no land yet get flat land at the sea
    // floor - before anything else, so a scene of open sea has land to shape.
    const r=this.radius(), fresh=[];
    for(const c of (sc.cells||[])){
      if(c.kind!=='ext' || c.heights || this.mode==='mask') continue;
      for(const [wx, wy] of dabs){
        const x0=c.gx*this.CELL, y0=c.gy*this.CELL;
        if(wx+r>=x0 && wx-r<=x0+this.CELL && wy+r>=y0 && wy-r<=y0+this.CELL){ fresh.push(c); break; }
      }
    }
    // The painted mask is the page's own: no land is made for it and nothing waits or is written.
    if(this.mode==='mask'){
      const touched=new Set();
      for(const [wx, wy, m] of dabs) if(m>0) this.dabMask(cells, wx, wy, m, touched);
      if(touched.size){ this.rebuild(touched); this.saveMask(); if(this._show) this._show(); }
      return;
    }
    if(!cells.size && !fresh.length) return;
    this.snapshot();
    for(const c of fresh){ this.newLand(c); cells.set(c.gx+','+c.gy, c); }
    const touched=new Set();
    // Preferences' landscape edit multiplier (the Editor's): scales each dab's height and color strength. Wraithguard's own meaning: in the Construction Set, Land Mult x 4.0 scales the vertical mouse drag into the height change, the brush radius is size x 128 units, and the effect fades linearly over 640 units outside it (`cs-ghidra/r25.md` R25-7). Not changed here: this brush is Wraithguard's own and has no per-pixel drag to scale.
    const lm=typeof WgEditor==='object' && WgEditor.prefMul? WgEditor.prefMul('land') : 1;
    for(const [wx, wy, m] of dabs){
      if(!(m>0)) continue;
      if(this.mode==='height') this.dabHeight(cells, wx, wy, m*lm, touched);
      else if(this.mode==='texture') this.dabTexture(cells, wx, wy, touched);
      else this.dabColor(cells, wx, wy, touched, m*lm);
    }
    if(!touched.size) return;
    for(const k of touched) this._edited.set(k, cells.get(k));
    if(this.mode==='height') for(const k of touched) this.renormal(cells.get(k), cells);
    let rebuild=touched;
    if(this.mode==='texture'){
      // A cell's coverage maps reach one texture cell into each neighbour: theirs change too.
      rebuild=new Set();
      for(const k of touched){
        const [gx,gy]=k.split(',').map(Number);
        for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const n=(gx+dx)+','+(gy+dy); if(cells.has(n)) rebuild.add(n); }
      }
      for(const k of rebuild) this.relayer(cells.get(k), cells);
    }
    this.rebuild(rebuild);
    if(this.ov.tint!=='none' || this.ov.contours){ clearTimeout(this._ovT); this._ovT=setTimeout(()=>this.applyOverlays(), 300); }
    if(this.preview){ this.status(''); this.showWait(); return; }
    this.status(this.dirty.size+' cell'+(this.dirty.size===1?'':'s')+' changed, not yet in the patch');
    this.scheduleCommit();
  },

  /** A land texture added to the texture mask (once). */
  maskAdd(id){
    if(!id) return;
    const ids=this.b.maskTex||(this.b.maskTex=[]);
    if(!ids.includes(id)) ids.push(id);
  },

  /** How much of the brush a vertex takes under the texture mask, 0 to 1. A vertex inside a
      texture cell (four vertices wide) has that cell's texture; one on the line between cells,
      or on a corner of four, has each of theirs in equal part, so the brush fades across the
      line instead of cutting a step along it. Ground with no texture cell to read (a cell of
      the scene without land yet) counts as not painted with anything. */
  maskAt(cells, vx, vy){
    const b=this.b, ids=b.maskTex||[];
    if(!b.mask || b.mask==='off' || !ids.length) return 1;
    if(b.maskEdge==='drawn'){ const f=this.drawnShare(cells, vx, vy, ids); return b.mask==='only'? f : 1-f; }
    const TS=this.TS, Q=this.TSTEP/this.STEP;   // vertices to a texture cell: 4
    const txs=vx%Q===0? [vx/Q-1, vx/Q] : [Math.floor(vx/Q)], tys=vy%Q===0? [vy/Q-1, vy/Q] : [Math.floor(vy/Q)];
    let on=0, n=0;
    for(const ty of tys) for(const tx of txs){
      const gx=Math.floor(tx/TS), gy=Math.floor(ty/TS), c=cells.get(gx+','+gy);
      n++;
      if(c && ids.includes(this.ids(c)[(ty-gy*TS)*TS+(tx-gx*TS)])) on++;
    }
    const f=n? on/n : 0;
    return b.mask==='only'? f : 1-f;
  },

  /** How much of the ground at a vertex is drawn with any of `ids`, 0 to 1, as the renderer
      draws it (Static, 2026-11-17: the shader checked; it adds no curve). Each texture is a layer
      with an 18x18 coverage map (the cell's 16x16 texture cells and a ring from each
      neighbor), 0 or 255 a texel, read with linear filtering, so between two texture cells'
      centers (512 units apart) one fades into the other. The layers are drawn in the engine's
      order (`viewcore::coverage::layers_with`): the texture most of the cell's own texture cells
      have is the opaque base, ties going to the first met, and each above it is laid over what
      is below at its own coverage. Where three meet, what shows of a lower layer is its coverage
      times what the layers over it leave. A ring texel with no neighbor loaded holds the
      cell's edge, as the engine's does. */
  drawnShare(cells, vx, vy, ids){
    const h=this.holders(cells, vx, vy)[0];
    if(!h) return 0;
    const N=this.N, Q=this.TSTEP/this.STEP, P=this.TS+2;   // vertices to a texture cell: 4
    const layers=this.drawnLayers(cells, h.c);
    // The field's texel t is centered on texture cell t-1: a vertex s texture cells in sits at
    // texel coordinate s+0.5, between texels k and k+1.
    const qx=(h.k%N)/Q+0.5, qy=Math.floor(h.k/N)/Q+0.5;
    const kx=Math.min(Math.floor(qx), P-2), ky=Math.min(Math.floor(qy), P-2), fx=qx-kx, fy=qy-ky;
    const at=(m)=> m[ky*P+kx]*(1-fx)*(1-fy) + m[ky*P+kx+1]*fx*(1-fy) + m[(ky+1)*P+kx]*(1-fx)*fy + m[(ky+1)*P+kx+1]*fx*fy;
    let rest=1, share=0;
    for(let n=layers.length-1; n>=0; n--){
      const a=n===0? 1 : at(layers[n].mask);
      if(ids.includes(layers[n].id)) share+=a*rest;
      rest*=1-a;
    }
    return share;
  },

  /** A cell's texture layers as the engine makes them for drawing (`coverage::layers_with`):
      each texture of the cell and its ring with a 0/1 mask over the 18x18 field, the most
      painted of the cell's own texture cells first. Kept on the cell until its or a
      neighbor's texture ids are replaced, or painted (`dabTexture` drops it). */
  drawnLayers(cells, c){
    const TS=this.TS, P=TS+2;
    const near=[];
    for(let dy=-1; dy<=1; dy++) for(let dx=-1; dx<=1; dx++){
      const n=(dx||dy)? cells.get((c.gx+dx)+','+(c.gy+dy)) : c;
      near.push(n? this.ids(n) : null);
    }
    const kept=c._drawnLayers;
    if(kept && kept.near.length===near.length && kept.near.every((v,i)=>v===near[i])) return kept.layers;
    const own=near[4];
    const idAt=(gi, gj)=>{
      const dx=gi<0? -1 : gi>=TS? 1 : 0, dy=gj<0? -1 : gj>=TS? 1 : 0;
      const n=near[(dy+1)*3+dx+1];
      if((dx||dy) && n) return n[((gj%TS)+TS)%TS*TS + ((gi%TS)+TS)%TS];
      return own[Math.min(Math.max(gj,0),TS-1)*TS + Math.min(Math.max(gi,0),TS-1)];
    };
    const byId=new Map(), order=[];
    for(let j=0;j<P;j++) for(let i=0;i<P;i++){
      const id=idAt(i-1, j-1);
      let L=byId.get(id);
      if(!L){ L={id, mask:new Float32Array(P*P), count:0, first:order.length}; byId.set(id,L); order.push(L); }
      L.mask[j*P+i]=1;
      if(i>=1 && i<=TS && j>=1 && j<=TS) L.count++;
    }
    const layers=order.sort((a,b)=> b.count-a.count || a.first-b.first);
    c._drawnLayers={near, layers};
    return layers;
  },

  /** A dab's vertices (`vertices`) under the texture mask: each weight scaled by it, and the
      vertices it leaves nothing of dropped. */
  masked(cells, vs){
    const b=this.b;
    const tex=b.mask && b.mask!=='off' && (b.maskTex||[]).length>0;
    const painted=b.pmask && b.pmask!=='off' && this.pmaskCells.size>0;
    if(!tex && !painted) return vs;
    const out=[];
    for(let i=0;i<vs.length;i+=3){
      let w=vs[i+2];
      if(tex) w*=this.maskAt(cells, vs[i], vs[i+1]);
      if(painted && w>0) w*=this.pmaskAt(cells, vs[i], vs[i+1]);
      if(w>0) out.push(vs[i], vs[i+1], w);
    }
    return out;
  },

  /** How much of the brush a vertex takes under the painted mask, 0 to 1. */
  pmaskAt(cells, vx, vy){
    const b=this.b;
    if(!b.pmask || b.pmask==='off' || !this.pmaskCells.size) return 1;
    let v=0;
    for(const h of this.holders(cells, vx, vy)){ const m=this.pmaskCells.get(h.key); if(m){ v=m[h.k]/255; break; } }
    return b.pmask==='only'? v : 1-v;
  },

  /** One dab of the Mask mode: the mask built toward full under the brush by the strength and
      the brush's falloff, or rubbed out with Alt. A vertex on a border is in both cells' masks. */
  dabMask(cells, wx, wy, mult, touched){
    const k=Math.min(1, this.strength/100*(mult==null? 1 : mult)), erase=this._mods.alt, N=this.N;
    const vs=this.vertices(wx, wy);
    for(let i=0;i<vs.length;i+=3) for(const h of this.holders(cells, vs[i], vs[i+1])){
      if(!h.c.heights) continue;
      let m=this.pmaskCells.get(h.key);
      if(!m){ if(erase) continue; m=new Uint8Array(N*N); this.pmaskCells.set(h.key, m); }
      const was=m[h.k], to=Math.round(erase? was-was*vs[i+2]*k : was+(255-was)*vs[i+2]*k);
      if(to!==was){ m[h.k]=to; touched.add(h.key); }
    }
  },

  /** The painted mask turned inside out, over the cells of the scene that have land. */
  pmaskInvert(){
    const N=this.N, keys=new Set();
    for(const [key, c] of this.cells()){
      if(!c.heights) continue;
      let m=this.pmaskCells.get(key);
      if(!m){ m=new Uint8Array(N*N); this.pmaskCells.set(key, m); }
      for(let i=0;i<m.length;i++) m[i]=255-m[i];
      keys.add(key);
    }
    this.rebuild(keys);
    this.saveMask();
  },

  /** The painted mask kept between sessions, in the page's storage: each cell's 65 x 65 bytes
      as base64, only the cells with any of it, a moment after the last change. A mask too
      big for the storage is kept for the session only, and said once. */
  MASK_KEY:'wgLandPMask',
  saveMask(){
    clearTimeout(this._maskT);
    this._maskT=setTimeout(()=>{
      try{
        const out={};
        for(const [k, m] of this.pmaskCells){
          if(!m.some(v=>v)) continue;
          let bin=''; for(let i=0;i<m.length;i+=8192) bin+=String.fromCharCode.apply(null, m.subarray(i, i+8192));
          out[k]=btoa(bin);
        }
        if(Object.keys(out).length) localStorage.setItem(this.MASK_KEY, JSON.stringify(out));
        else localStorage.removeItem(this.MASK_KEY);
      }catch(_){
        if(!this._maskFull){ this._maskFull=true; this.status('The painted mask is too big to keep after this session; it lasts until you close'); }
      }
    }, 600);
  },
  loadMask(){
    if(this.pmaskCells.size) return;
    try{
      const v=JSON.parse(localStorage.getItem(this.MASK_KEY)||'{}'), N=this.N;
      for(const [k, b64] of Object.entries(v)){
        const bin=atob(b64); if(bin.length!==N*N) continue;
        const m=new Uint8Array(N*N); for(let i=0;i<m.length;i++) m[i]=bin.charCodeAt(i);
        this.pmaskCells.set(k, m);
      }
    }catch(_){}
  },

  /** The painted mask drawn on a cell's mesh: its vertex colors (which the ground's textures
      are multiplied by) pulled toward a tint by the mask. Only the mesh: the cell's own colors
      are not touched. */
  PMASK_TINT:[255,70,200],
  tintMask(key, mesh){
    const m=this.pmaskCells.get(key);
    if(!m || !mesh || !mesh.col || !this.on || !(this.b.pshow || this.mode==='mask')) return;
    const col=mesh.col, T=this.PMASK_TINT;
    for(let i=0;i<m.length;i++){
      if(!m[i]) continue;
      const a=m[i]/255*0.7;
      for(let j=0;j<3;j++){ const o=i*3+j; col[o]=Math.round(col[o]*(1-a)+T[j]*a); }
    }
  },

  /** One dab of a height tool at world (wx, wy), at `mult` of the strength. */
  dabHeight(cells, wx, wy, mult, touched){
    const S=this._stroke||this.beginStroke(), b=this.b, tool=this.activeTool(), STEP=this.STEP;
    const at=(vx,vy)=>{ const h=this.holders(cells,vx,vy)[0]; return h? h.c.heights[h.k] : null; };
    const vs=this.masked(cells, this.vertices(wx,wy));
    if(!vs.length) return;
    const here=at(Math.round(wx/STEP), Math.round(wy/STEP));
    // What the stroke aims at, fixed where it began.
    if(tool==='flatten' && S.target==null){
      if(b.flatTarget==='fixed') S.target=+b.flatHeight||0;
      else if(b.flatTarget==='sea') S.target=0;
      else if(b.flatTarget==='floor') S.target=DEFAULT_LAND_HEIGHT;
      else if(b.flatTarget==='average'){
        let s=0, n=0; for(let i=0;i<vs.length;i+=3){ const h=at(vs[i],vs[i+1]); if(h!=null){ s+=h*vs[i+2]; n+=vs[i+2]; } }
        S.target=n? s/n : here;
      }else S.target=here;
      if(S.target==null) return;
    }
    if(tool==='ramp'){
      if(!S.ramp){ if(here==null) return; S.ramp={x0:wx, y0:wy, z0:here}; }
      S.ramp.x1=wx; S.ramp.y1=wy; S.ramp.z1=here!=null? here : S.ramp.z0;
    }
    const k=Math.min(1, this.strength/100)*mult;
    const p={tool, amount:this.strength*mult, k, smooth:b.smooth, wide:b.wide, target:S.target, only:b.flatOnly,
      ramp:S.ramp, step:STEP, radius:this.radius(), feather:this.feather, falloff:b.falloff,
      noise:{scale:b.noiseScale, octaves:b.noiseOct, rough:b.noiseRough, seed:b.noiseSeed},
      terrace:b.terrace, edge:b.edge, talus:b.talus};
    // The ramp's sides follow the line, not the dab: every vertex of the brush gets weight 1.
    let verts=vs;
    // (Under the texture mask, the mask's own part of each: the ramp stops at the texture's edge.)
    if(tool==='ramp'){ verts=vs.slice(); for(let i=0;i<verts.length;i+=3) verts[i+2]=this.maskAt(cells, verts[i], verts[i+1])*this.pmaskAt(cells, verts[i], verts[i+1]); }
    const changes=WgLandBrush.dab({get:at}, verts, p);
    // Applied after the dab is measured, so smoothing reads one surface, not a moving one.
    for(let i=0;i<changes.length;i+=3){
      const vx=changes[i], vy=changes[i+1], from=at(vx,vy);
      const to=WgLandBrush.capped(S, vx+','+vy, from, changes[i+2]);
      if(to===from) continue;
      for(const h of this.holders(cells,vx,vy)){
        this.original(h.c); h.c.heights[h.k]=to; touched.add(h.key); this.mark(h.key,'h');
      }
    }
  },

  dabColor(cells, wx, wy, touched, mult){
    const hex=this.color.replace('#',''), rgb=[0,2,4].map(i=>parseInt(hex.substr(i,2),16));
    const mode=this.b.blend||'mix', k=Math.min(1,this.strength/100*(mult==null? 1 : mult)), vs=this.masked(cells, this.vertices(wx,wy));
    for(let i=0;i<vs.length;i+=3) for(const h of this.holders(cells,vs[i],vs[i+1])){
      const c=h.c;
      this.original(c);
      if(!c.colours || c.colours.length<this.N*this.N*3){ c.colours=new Uint8Array(this.N*this.N*3).fill(255); }
      for(let j=0;j<3;j++){ const o=h.k*3+j, v=c.colours[o]; c.colours[o]=Math.max(0, Math.min(255, Math.round(v+(this.blendChannel(mode, v, rgb[j])-v)*vs[i+2]*k))); }
      touched.add(h.key); this.mark(h.key,'c');
    }
  },

  /** A cell's 16 x 16 land texture ids, row by row from the south-west, read once from its
      coverage maps (each inner texel belongs to exactly one layer). */
  ids(c){
    if(c._landIds) return c._landIds;
    if(!c.layers || !c.layers.length) return (c._landIds=new Array(this.TS*this.TS).fill(DEFAULT_LTEX));
    const P=18, TS=this.TS, out=new Array(TS*TS).fill(DEFAULT_LTEX);
    for(const L of (c.layers||[])) for(let j=0;j<TS;j++) for(let i=0;i<TS;i++) if(L.blend[(j+1)*P+i+1]===255) out[j*TS+i]=L.id||DEFAULT_LTEX;
    return (c._landIds=out);
  },

  dabTexture(cells, wx, wy, touched){
    if(!this.texture){ this.status('Name a land texture to paint with (or Pick one off the ground)'); return; }
    const r=this.radius(), TS=this.TS, T=this.TSTEP, CELL=this.CELL;
    const tx0=Math.floor((wx-r)/T), tx1=Math.floor((wx+r)/T), ty0=Math.floor((wy-r)/T), ty1=Math.floor((wy+r)/T);
    for(let ty=ty0; ty<=ty1; ty++) for(let tx=tx0; tx<=tx1; tx++){
      if(Math.hypot((tx+0.5)*T-wx, (ty+0.5)*T-wy)>r) continue;
      const gx=Math.floor(tx*T/CELL), gy=Math.floor(ty*T/CELL), key=gx+','+gy, c=cells.get(key);
      if(!c) continue;
      const ids=this.ids(c), k=(ty-gy*TS)*TS+(tx-gx*TS);
      if(ids[k]===this.texture) continue;
      // The painted mask, read at the texture cell's center vertex: a cell is in or out whole.
      if(this.pmaskAt(cells, Math.round((tx+0.5)*T/this.STEP), Math.round((ty+0.5)*T/this.STEP))<0.5) continue;
      this.original(c); ids[k]=this.texture; touched.add(key); this.mark(key,'t');
      // The ids changed in place: the drawn layers kept on it and its neighbors (whose rings
      // read its edge) are made again when next asked.
      for(let dy=-1; dy<=1; dy++) for(let dx=-1; dx<=1; dx++){ const n=cells.get((gx+dx)+','+(gy+dy)); if(n) n._drawnLayers=null; }
    }
  },

  /** F and S: the height tool `tool` (the Height mode first, if the panel was in another). */
  selectTool(tool){
    this.tool=tool;
    if(this.mode!=='height'){ this.mode='height'; this._picking=false; }
    if(this._el) this.panel();
    if(this._show) this._show();
    const R=App.R; if(R && R._ptr) this.brushMove({clientX:R._ptr[0], clientY:R._ptr[1]});
  },

  /** Ctrl+right-click: the texture under the cursor becomes the paint texture, and the mode
   *  the Texture brush's (taking a texture is for painting with it). */
  pickAt(clientX, clientY){
    const R=App.R, sc=App._scene; if(!R || !sc || !sc.origin) return false;
    const g=R.groundAt(clientX, clientY); if(!g) return false;
    const was=this._picking;
    this._picking=false;
    this.pickTexture(this.cells(), g[0]+sc.origin[0], g[1]+sc.origin[1]);
    if(this.mode!=='texture' && !was){ this.mode='texture'; if(this._el) this.panel(); }
    if(this.texture) this.status('Painting with '+this.texture);
    return true;
  },

  pickTexture(cells, wx, wy){
    const T=this.TSTEP, TS=this.TS, tx=Math.floor(wx/T), ty=Math.floor(wy/T);
    const gx=Math.floor(tx/TS), gy=Math.floor(ty/TS), c=cells.get(gx+','+gy);
    const forMask=this._picking==='mask';
    this._picking=false;
    if(c && forMask) this.maskAdd(this.ids(c)[(ty-gy*TS)*TS+(tx-gx*TS)]);
    else if(c) this.texture=this.ids(c)[(ty-gy*TS)*TS+(tx-gx*TS)];
    if(this._drawTex) this._drawTex();
    if(this._show) this._show();
  },

  /** A cell's coverage maps rebuilt from the texture ids, as `viewcore::coverage::layers_with`
      builds them: an 18 x 18 field, the cell's 16 x 16 and a ring of its neighbours' (the
      edge held where there is no neighbour), the commonest texture first. */
  relayer(c, cells){
    if(!c) return;
    const P=18, TS=this.TS;
    const at=(gi,gj)=>{
      const dx=gi<0?-1:gi>=TS?1:0, dy=gj<0?-1:gj>=TS?1:0;
      if(dx||dy){
        const n=cells.get((c.gx+dx)+','+(c.gy+dy));
        if(n) return this.ids(n)[((gj+TS)%TS)*TS+((gi+TS)%TS)];
      }
      return this.ids(c)[Math.min(TS-1,Math.max(0,gj))*TS+Math.min(TS-1,Math.max(0,gi))];
    };
    const ids=[], blends=[], counts=[];
    for(let j=0;j<P;j++) for(let i=0;i<P;i++){
      const gi=i-1, gj=j-1, id=at(gi,gj);
      let k=ids.indexOf(id);
      if(k<0){ ids.push(id); blends.push(new Uint8Array(P*P)); counts.push(0); k=ids.length-1; }
      blends[k][j*P+i]=255;
      if(gi>=0 && gi<TS && gj>=0 && gj<TS) counts[k]++;
    }
    // A neighbour only re-ringed keeps its own layers, to be put back (`sync`).
    if(!c._landOrig && !c._ringOrig) c._ringOrig=c.layers;
    const layers=ids.map((id,k)=>({id, blend:blends[k], size:P, coverage:counts[k]/(TS*TS), _first:k}));
    layers.sort((a,b)=>(b.coverage-a.coverage) || (a._first-b._first));
    for(const L of layers) delete L._first;
    c.layers=layers;
  },

  /** A cell's lighting normals from its new heights (the engine's own are for the old
      ground): the slopes across each vertex, unit length. */
  renormal(c, cells){
    if(!c) return;
    const N=this.N, S=this.STEP, H=c.heights;
    const at=(x,y)=>{
      if(x>=0 && x<N && y>=0 && y<N) return H[y*N+x];
      const nb=cells.get((c.gx+(x<0?-1:x>=N?1:0))+','+(c.gy+(y<0?-1:y>=N?1:0)));
      if(!nb) return H[Math.min(N-1,Math.max(0,y))*N+Math.min(N-1,Math.max(0,x))];
      // A neighbour square with no land: its flat ground (Static, 2026-11-02: new land
      // beside one threw "Cannot read properties of null (reading '63')").
      if(!nb.heights) return DEFAULT_LAND_HEIGHT;
      const lx=x<0? x+N-1 : x>=N? x-N+1 : x, ly=y<0? y+N-1 : y>=N? y-N+1 : y;
      return nb.heights[ly*N+lx];
    };
    const out=new Float32Array(N*N*3);
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){
      const dx=(at(x+1,y)-at(x-1,y))/(2*S), dy=(at(x,y+1)-at(x,y-1))/(2*S);
      const l=Math.hypot(dx,dy,1), k=(y*N+x)*3;
      out[k]=-dx/l; out[k+1]=-dy/l; out[k+2]=1/l;
    }
    c.normals=out;
  },

  /** The given cells' terrain built again, the others' kept. */
  rebuild(keys){
    const sc=App._scene, R=App.R; if(!sc || !R) return;
    const cells=this.cells();
    const chunks=(sc.chunks||[]).slice();
    for(const key of keys){
      const c=cells.get(key); if(!c) continue;
      const i=chunks.findIndex(ch=>ch.grid && ch.grid[0]===c.gx && ch.grid[1]===c.gy);
      const old=i>=0? chunks[i] : null;
      const T=cellTerrain(c,(dx,dy)=>cells.get((c.gx+dx)+','+(c.gy+dy))||null,0);
      this.tintMask(key, T.mesh);
      const off=cellOffsetFrom(sc.origin,c);
      if(off[0]||off[1]){ const p=T.mesh.pos; for(let j=0;j<p.length;j+=3){ p[j]+=off[0]; p[j+1]+=off[1]; } }
      // The layers' textures carried over by id; a texture new to the cell is loaded.
      const was=new Map(((old&&old.layers)||[]).map(L=>[L.id,L]));
      const loads=[];
      for(const L of T.layers){
        const o=was.get(L.id);
        if(o){ L.tex=o.tex; L.nrm=o.nrm; L.flat=o.flat; L.specA=o.specA; L.absent=o.absent; continue; }
        const file=L.id? GameData.textureFileFor(L.id) : null;
        if(L.id===DEFAULT_LTEX) L.flat=DEFAULT_LTEX_COLOR;
        if(file) loads.push(loadTexture(file).then(t=>{ if(t && t.gl){ L.tex=t.gl; L.flat=null; } }).catch(()=>{}));
        else if(L.id && L.id!==DEFAULT_LTEX) L.absent=true;
      }
      const ch={mesh:T.mesh,layers:T.layers,inner:T.inner,total:T.total,span:T.span,grid:[c.gx,c.gy]};
      if(i>=0) chunks[i]=ch; else chunks.push(ch);
      /* The renderer copies each layer's texture when the terrain is handed over, so one
         loaded afterwards needs the chunk handed over again - as a new object, since the
         same one is kept as it was. */
      if(loads.length) Promise.all(loads).then(()=>{
        const s2=App._scene; if(!s2 || !s2.chunks) return;
        const j=s2.chunks.indexOf(ch); if(j<0) return;
        s2.chunks=s2.chunks.slice(); s2.chunks[j]=Object.assign({}, ch);
        R.setCellTerrain(s2.chunks); R.dirty=true;
      });
    }
    sc.chunks=chunks;
    R.setCellTerrain(chunks);
    R.dirty=true;
  },

  /** The heights of the cells about to be written made what a record can hold (the OpenMW
      fork's height repair, as Merge Lands does it): each put on the eight-unit grid (floored,
      so a vertex two cells share stays one height), and every stored step - along a row, and
      down the first column - brought within -1,024 and +1,016 by lowering its higher end, in
      every cell that has that vertex, and on from there until none is left. Done before the
      write and drawn: what the page shows is what is saved. A step left over used to be
      clamped by the encoder, and since a record's steps add up, the rest of the row went with
      it (Static, 2026-11-16: a masked flatten left tears of up to 79 units and spikes round a
      corner four cells share). Answers the keys of every cell it changed. */
  fitSteps(cells, keys){
    const N=this.N, L=N-1, UP=1016, DOWN=1024, changed=new Set();
    const set=(vx, vy, v)=>{
      for(const h of this.holders(cells, vx, vy)){
        if(!h.c.heights || h.c.heights[h.k]===v) continue;
        this.original(h.c); h.c.heights[h.k]=v; changed.add(h.key);
      }
    };
    const at=(vx, vy)=>{ const h=this.holders(cells, vx, vy).find(h=>h.c.heights); return h? h.c.heights[h.k] : null; };
    for(const key of keys){
      const c=cells.get(key); if(!c || !c.heights) continue;
      for(let i=0;i<c.heights.length;i++){
        const f=Math.floor(c.heights[i]/8)*8;
        if(f!==c.heights[i]){ this.original(c); c.heights[i]=f; changed.add(key); }
      }
    }
    // An edge from vertex a to vertex b (world vertex coordinates), held to its bounds.
    const pending=[];
    const edge=(ax, ay, bx, by)=>{
      const a=at(ax, ay), b=at(bx, by); if(a==null || b==null) return;
      if(b-a>UP){ set(bx, by, a+UP); pending.push([bx, by]); }
      else if(a-b>DOWN){ set(ax, ay, b+DOWN); pending.push([ax, ay]); }
    };
    // The stored edges a vertex is an end of, in every cell that holds it.
    const edgesAt=(vx, vy)=>{
      for(const h of this.holders(cells, vx, vy)){
        const lx=h.k%N, ly=(h.k-lx)/N, ox=vx-lx, oy=vy-ly;
        if(lx>0) edge(ox+lx-1, oy+ly, vx, vy);
        if(lx<L) edge(vx, vy, ox+lx+1, oy+ly);
        if(lx===0){ if(ly>0) edge(ox, oy+ly-1, vx, vy); if(ly<L) edge(vx, vy, ox, oy+ly+1); }
      }
    };
    for(const key of [...changed, ...keys]){
      const [gx, gy]=key.split(',').map(Number), ox=gx*L, oy=gy*L;
      for(let ly=0; ly<N; ly++){
        if(ly>0) edge(ox, oy+ly-1, ox, oy+ly);
        for(let lx=1; lx<N; lx++) edge(ox+lx-1, oy+ly, ox+lx, oy+ly);
      }
    }
    // Each lowering is down to a bound of a neighbour that does not rise, so this ends; the
    // count is a guard against a wrong neighbour table, not a limit the terrain reaches.
    let guard=200000;
    while(pending.length && guard-->0){ const [vx, vy]=pending.pop(); edgesAt(vx, vy); }
    return changed;
  },

  scheduleCommit(){
    clearTimeout(this._commitT);
    if(this.preview) return;
    this._commitT=setTimeout(()=>this.commit(), 700);
  },

  /** The changed cells into the Editor's patch. */
  async commit(){
    clearTimeout(this._commitT);
    // One at a time: a stroke ending while the last one is still being written waits for it
    // (two at once could shape a square before its New land was made).
    if(this._committing){ this._commitT=setTimeout(()=>this.commit(), 300); return; }
    this._before=null;
    if(!this._pressed) this._stroke=null;
    if(!this.dirty.size){ this.showWait(); return; }
    // A changed cell the scene has since left is written from the object the strokes changed.
    const cells=this.cells(), edited=new Map(this._edited);
    // The heights made storable first (`fitSteps`): a cell beside the stroke that shares a vertex
    // it lowers is written with it, and the page draws what is saved.
    {
      const all=new Map(cells); for(const [k, c] of edited) if(!all.has(k)) all.set(k, c);
      const shaped=[...this.dirty].filter(([, kinds])=>kinds.has('h')).map(([k])=>k);
      if(shaped.length){
        const moved=this.fitSteps(all, shaped);
        for(const k of moved){ this.mark(k, 'h'); if(!cells.has(k) && all.has(k)) edited.set(k, all.get(k)); }
        if(moved.size){ for(const k of moved) this.renormal(all.get(k), all); this.rebuild(moved); }
      }
    }
    const work=[...this.dirty]; this.dirty.clear(); this._edited.clear();
    this._committing=true;
    let clamped=0, done=0, made=0;
    const failed=[];
    for(const [key,kinds] of work){
      const c=cells.get(key)||edited.get(key); if(!c || !c.heights) continue;
      const [gx,gy]=key.split(',').map(Number), cell='('+gx+', '+gy+')';
      /* A square with no land in the patch yet (made here, or a stroke that reached it while
         its New land was still being written) gets it first, at the sea floor the page
         drew it at: Static, 2026-11-03, "(-68, 22) has no land to shape: make land there
         first (New land)" for every stroke over open sea after the first. */
      const newLand=()=>WgEditor.ask('editNewLand',{cell, height:DEFAULT_LAND_HEIGHT});
      const step=async(what, f)=>{
        try{ return await f(); }
        catch(e){
          if(!/has no land to shape/.test(String(e.message||e))) throw new Error(what+': '+String(e.message||e));
          await newLand();
          return await f();
        }
      };
      try{
        if(kinds.has('n') || c._newHere) await newLand().catch(e=>{ if(!/already|has land/i.test(String(e.message||e))) throw e; });
        c._newHere=false;
        if(kinds.has('h')){ const r=await step('heights', ()=>WgEditor.ask('editLandSet',{cell, heights:Array.from(c.heights, v=>Math.round(v))})); clamped+=(r&&r.clamped)||0; }
        if(kinds.has('t')){ const r=await step('textures', ()=>WgEditor.ask('editLandTextures',{cell, ids:this.ids(c)})); made+=(r&&r.textures)||0; }
        if(kinds.has('c') && c.colours) await step('colors', ()=>WgEditor.ask('editLandColors',{cell, colors:Array.from(c.colours)}));
        done++;
      }catch(e){ failed.push(cell+': '+String(e.message||e)); }
    }
    // Said once for the whole stroke, not a toast a square.
    if(failed.length) toast(failed.length===1? failed[0] : failed.length+' squares were not written: '+failed[0]+(failed.length>1? ' (and '+(failed.length-1)+' more, in Messages)' : ''),'err',8000);
    if(failed.length>1 && typeof WgLog==='object') for(const f of failed) WgLog.add(f, 'err');
    this.status(done? done+' cell'+(done===1?'':'s')+' in the patch'+
      (made? ' · '+made+' land texture'+(made===1?'':'s')+' added to the patch' : '')+
      (clamped? ' · '+clamped+' step(s) too steep for the format, clamped (please report it: the steps are made storable before they are written)' : '') : '');
    this._committing=false;
    this.showWait();
    // What the patch now has, so a later reconnect or undo draws it.
    await this.sync();
    // The cell borders lie on the ground: drawn again on the new ground.
    if(typeof WgCellGrid==='object' && WgCellGrid.on) WgCellGrid._scene=null;
    if(typeof WgEditor==='object' && WgEditor.refreshPending) try{ WgEditor.refreshPending(); }catch(_){}
  },
};
