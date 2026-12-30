/* =====================================================================================
   Wraithguard: Play's maps, as Morrowind.exe makes them (cs-ghidra/archive/r64_maps.md):
   - the local map: a picture of each cell from straight above, 512 pixels to its 8192 units, drawn by the Preview's own
     renderer once the cell stands (06_gl.js `mapPicture`, spread one at a time after the player is in); an interior is cut
     into such squares over what it holds, turned so that its north marker points up; people, doors, items and lights
     are left out of it (cs-ghidra/archive/r70_open_rows.md);
   - only what was explored shows: sixteen by sixteen squares a cell, one marked each 256 units walked, each lit by a soft
     blob (the install's `Textures\MapFOWTexture.tga`);
   - on it the teleport doors with where they lead, the Detect effects' marks, the Mark spell's mark, map notes
     (a double click), and the player's arrow;
   - the world map: nine pixels a cell in the game's colors by height (viewcore `mapbase`), the cells walked laid over it
     from their pictures, a square on each named one with its name under the pointer;
   - the HUD's box: the local map at half the size round the player.
   What was explored, the notes and the marked cells are kept in the browser between sessions.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayMap={
  CELL:8192, SIZE:512, SUB:512, STEP:256,
  /** A blob's side in squares: outdoors 5, indoors 4 (`updateFogOfWarExteriorCell` 0x420420, `..InteriorCell` 0x420520). */
  BLOB:{ext:5, int:4},
  GAP:300,              // ms between two pictures
  tiles:new Map(),      // 'x,y' or 'int:<name>|i,j' -> {key, u, v, pic, view, mask, tries, scene}
  seen:new Map(),       // the same key -> Uint16Array(16), a row a square from the south, bit = the square from the west
  rooms:new Map(),      // an interior's name (lower case) -> {u, v, n}: its first square's corner and its north, kept
  marked:new Set(),     // the exterior cells with a square on the world map
  notes:new Map(),      // cell key -> [{u, v, text}]
  small:new Map(),      // 'x,y' -> 9 x 9 pixels (RGBA) of the cell's picture
  mode:'local', zoom:{local:1, world:1}, off:{local:null, world:null},   // off: dragged from the player, map pixels
  _last:null, _busy:false, _next:0, _art:{}, _loaded:false, _base:null, _dirty:0, _detect:[], _detectAt:0,

  /* ---- where things are ---------------------------------------------------------------- */

  /** The scene's cell the player is in: {inside, name, n, right, up}; `n` the north marker's turn, `right` and `up` the
   *  map's axes in the world. */
  place(){
    const sc=typeof App==='object' && App._scene, c=sc && sc.centre, inside=!!(c && c.kind==='int');
    if(this._place && this._place.sc===sc && this._place.c===c) return this._place;
    let n=0;
    if(inside) for(const k of sc.cells||[c]) for(const r of k.refs||[]) if(String(r.id||'').toLowerCase()==='northmarker'){ n=+(r.rot||[])[2]||0; break; }
    return this._place={sc, c, inside, name:inside? String(c.name||'') : '', n, right:[Math.cos(n), -Math.sin(n)], up:[Math.sin(n), Math.cos(n)]};
  },
  uv(p, P){ P=P||this.place(); return [p[0]*P.right[0]+p[1]*P.right[1], p[0]*P.up[0]+p[1]*P.up[1]]; },
  world(u, v, P){ return [u*P.right[0]+v*P.up[0], u*P.right[1]+v*P.up[1]]; },
  player(){ const S=typeof WgScripts==='object'? WgScripts : null; return S && S.posOf? S.posOf({player:true}) : [0, 0, 0]; },
  heading(){ const R=App.R; return R && R.cam && typeof WgPlay==='object' && WgPlay.headingFor? WgPlay.headingFor(R.cam.az) : 0; },
  north(){ return this.place().n; },

  /** The square a place on the map falls in: {key, u, v} (its south-west corner), or null for an interior not measured yet. */
  square(u, v, P){
    P=P||this.place(); const C=this.CELL;
    if(!P.inside){ const x=Math.floor(u/C), y=Math.floor(v/C); return {key:x+','+y, x, y, u:x*C, v:y*C}; }
    const r=this.rooms.get(P.name.toLowerCase()); if(!r) return null;
    const x=Math.floor((u-r.u)/C), y=Math.floor((v-r.v)/C);
    return {key:'int:'+P.name.toLowerCase()+'|'+x+','+y, x, y, u:r.u+x*C, v:r.v+y*C};
  },
  near(sq, dx, dy){ const i=sq.key.lastIndexOf('|'), C=this.CELL; return {key:(i<0? '' : sq.key.slice(0, i+1))+(sq.x+dx)+','+(sq.y+dy), x:sq.x+dx, y:sq.y+dy, u:sq.u+dx*C, v:sq.v+dy*C}; },

  /** An interior's box on the map, from what the scene draws: [u0, v0, u1, v1], or null. */
  bounds(P){
    const o=(P.sc && P.sc.origin)||[0, 0], b=[Infinity, Infinity, -Infinity, -Infinity], R=App.R, skip=this.people();
    for(const s of (R && R.statics)||[]) if(!s.skin && !skip.has(s)) for(const g of s.groups||[]){
      const x=g.b; if(!x || !(x[3]-x[0]<1e6)) continue;
      for(const [i, j] of [[0, 1], [3, 1], [0, 4], [3, 4]]){
        const [u, v]=this.uv([x[i]+o[0], x[j]+o[1]], P);
        if(u<b[0]) b[0]=u; if(v<b[1]) b[1]=v; if(u>b[2]) b[2]=u; if(v>b[3]) b[3]=v;
      }
    }
    return b[2]>b[0]? b : null;
  },
  /** The interior's grid laid the first time it is seen, and kept (its explored squares hang on it): one square round the
   *  middle when it all fits, else from its south-west corner. Answers the squares it needs, at most 12 a side. */
  room(P){
    const b=this.bounds(P); if(!b) return [];
    const C=this.CELL, k=P.name.toLowerCase(); let r=this.rooms.get(k);
    if(!r || Math.abs(r.n-P.n)>1e-4){
      const one=b[2]-b[0]<=C && b[3]-b[1]<=C;
      r={u:one? (b[0]+b[2]-C)/2 : b[0], v:one? (b[1]+b[3]-C)/2 : b[1], n:P.n}; this.rooms.set(k, r); this._dirty=1;
    }
    const out=[], a=Math.floor((b[0]-r.u)/C+1e-4), c=Math.floor((b[1]-r.v)/C+1e-4);
    for(let y=c; y<=Math.min(c+11, Math.ceil((b[3]-r.v)/C-1e-4)-1); y++) for(let x=a; x<=Math.min(a+11, Math.ceil((b[2]-r.u)/C-1e-4)-1); x++)
      out.push({key:'int:'+k+'|'+x+','+y, x, y, u:r.u+x*C, v:r.v+y*C});
    return out;
  },

  /* ---- the pictures -------------------------------------------------------------------- */

  /** The batches of people: they are not on the game's map (cs-ghidra/archive/r70_open_rows.md). */
  people(){
    const out=new Set(), L=App._liveRefs, sc=App._scene;
    if(L && sc && typeof CellData==='object' && CellData.actors) for(const c of sc.cells||[]) for(const r of c.refs||[])
      if(r.key && L.has(r.key) && CellData.actors.has(String(r.id||'').toLowerCase())) for(const b of L.get(r.key).batches||[]) out.add(b);
    if(typeof WgPlayBody==='object') for(const b of WgPlayBody.drawn()) out.add(b);
    return out;
  },
  /** Doors, items and lights: not on the game's map picture either (cs-ghidra/archive/r70_open_rows.md, rated H). An item is any
   *  record of Play's item table (the twelve carriable kinds, every LIGH among them, whether it can be carried or not). */
  leftOut(r){
    if(!r) return false;
    if(r.door || r.doorDef) return true;
    const id=String(r.id||'').toLowerCase(), M=typeof WgMenus==='object' && WgMenus.rec? WgMenus : null;
    if(M && M.rec('items', id)) return true;
    // TODO(r70): every LIGH, carriable or not, is left out here; whether the game keeps a light that cannot be carried
    // (a fire, a glow) on the picture is not read (TODO.md "Play's map picture").
    return typeof CellData==='object' && !!CellData.lights && CellData.lights.has(id);
  },
  /** Where the scene draws the doors, items and lights its cells place: their slots in the batches (95_wg_play_spawn.js
   *  `slot`), [{batches, arr, i}], for the picture to draw them nowhere (06_gl.js `mapPicture` `hide`). */
  hidden(){
    const out=[], sc=App._scene, Sp=typeof WgPlaySpawn==='object' && WgPlaySpawn.slot? WgPlaySpawn : null;
    if(!sc || !Sp) return out;
    for(const c of sc.cells||[]) for(const r of c.refs||[]) if(r && r.key && this.leftOut(r)){
      const at=Sp.slot(r.key); if(!at) continue;
      out.push(at.L? {batches:at.L.batches, arr:at.L.arr, i:at.L.i} : {batches:at.batches, arr:at.arr, i:at.i});
    }
    return out;
  },
  /** The squares the scene holds that want a picture, the player's first: a cell's is drawn when it comes in, and once more
   *  when the scene has been built again (Play opens a cell before what is far off has come). */
  wanted(){
    const P=this.place(), sc=P.sc; if(!sc) return [];
    const me=this.uv(this.player(), P);
    let list;
    if(P.inside) list=this.room(P);
    else{
      const at=this.square(me[0], me[1], P), here=new Set((sc.cells||[]).map(c=>c.gx+','+c.gy)); list=[];
      for(let y=-1; y<=1; y++) for(let x=-1; x<=1; x++){ const q=this.near(at, x, y); if(here.has(q.key)) list.push(q); }
    }
    const keys=new Set(list.map(q=>q.key));
    for(const t of this.tiles.values()) if(!keys.has(t.key)) t.tries=0;   // gone: a new picture when it is loaded again
    const C=this.CELL, far=q=>Math.max(Math.abs(q.u+C/2-me[0]), Math.abs(q.v+C/2-me[1]));
    return list.filter(q=>{ const t=this.tiles.get(q.key); return !t || (t.scene!==sc && t.tries<2); }).sort((a, b)=>far(a)-far(b));
  },
  /** One picture. */
  async draw(q){
    const P=this.place(), R=App.R, sc=P.sc, o=(sc && sc.origin)||[0, 0], C=this.CELL;
    if(!R || !R.mapPicture) return false;
    const m=this.world(q.u+C/2, q.v+C/2, P), p=this.player();
    const px=await R.mapPicture({x:m[0]-o[0], y:m[1]-o[1], z:P.inside? p[2] : 0, half:C/2, up:P.up, size:this.SIZE, dry:P.inside, skip:this.people(), hide:this.hidden()});
    if(!px) return false;
    let t=this.tiles.get(q.key); if(!t){ t={key:q.key, tries:0}; this.tiles.set(q.key, t); }
    Object.assign(t, {x:q.x, y:q.y, u:q.u, v:q.v, inside:P.inside, scene:sc, tries:t.tries+1});
    t.pic=this.canvas(this.SIZE); const g=t.pic.getContext('2d'); if(!g) return false;
    g.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
    this.uncover(t);
    if(!P.inside) this.visit(t);
    // The pictures of cells long left are let go; what was explored is not.
    if(this.tiles.size>150) for(const [k, x] of this.tiles){ if(x.scene!==sc){ this.tiles.delete(k); break; } }
    this._hudAt=null; this.repaint();
    return true;
  },
  canvas(n, h){ const c=document.createElement('canvas'); c.width=n; c.height=h||n; return c; },

  /* ---- what was explored ---------------------------------------------------------------- */

  /** The square under a place marked as seen: true when it was not. */
  explore(u, v, P){
    const q=this.square(u, v, P); if(!q) return false;
    const i=Math.min(15, Math.floor((u-q.u)/this.SUB)), j=Math.min(15, Math.floor((v-q.v)/this.SUB));
    let s=this.seen.get(q.key); if(!s){ s=new Uint16Array(16); this.seen.set(q.key, s); }
    if(s[j]&(1<<i)) return false;
    s[j]|=1<<i; this._dirty=1;
    for(let y=-1; y<=1; y++) for(let x=-1; x<=1; x++){
      if((x<0 && i>2) || (x>0 && i<13) || (y<0 && j>2) || (y>0 && j<13)) continue;   // a blob reaches no further
      const t=this.tiles.get(this.near(q, x, y).key); if(t) this.uncover(t);
    }
    return true;
  },
  /** The middles of the blobs on a square, its neighbors' too: [x, y] in squares from its south-west corner. Each blob sits on
   *  its sub-square's south-west corner, not its middle (0x42fa50: sub / 16 of the tile; y from the tile's bottom, by the
   *  neighbors' offsets 0x420710 and the interior's row 0x420520; cs-ghidra/archive/r77_open_rows.md 2, H for x, H/M for y:
   *  TODO.md "r77's changes"). */
  blobs(t){
    const out=[];
    for(let y=-1; y<=1; y++) for(let x=-1; x<=1; x++){
      const s=this.seen.get(this.near(t, x, y).key); if(!s) continue;
      for(let j=0; j<16; j++) if(s[j]) for(let i=0; i<16; i++) if(s[j]&(1<<i)) out.push([i+x*16, j+y*16]);
    }
    return out;
  },
  /** The square's picture through what was explored of it: `view`, and `mask`, 64 x 64 of how much shows (`renderFogOfWar`
   *  0x42fc60 lays the blobs on a target of that size). */
  uncover(t){
    const m=this._mask||(this._mask=this.canvas(64)), g=m.getContext('2d'); if(!g || !t.pic) return;
    // The console's ToggleFogOfWar (every square whole, the session) and FillMap (the outside, kept).
    if(this.noFog || (this.allSeen && !t.inside)){
      t.mask=new Uint8Array(4096).fill(255);
      if(!t.view) t.view=this.canvas(this.SIZE);
      const w=t.view.getContext('2d'); if(w){ w.globalCompositeOperation='copy'; w.drawImage(t.pic, 0, 0); w.globalCompositeOperation='source-over'; }
      return;
    }
    const n=this.BLOB[t.inside? 'int' : 'ext']*4, dot=this.blob();
    g.globalCompositeOperation='source-over'; g.clearRect(0, 0, 64, 64); g.globalCompositeOperation='lighter';
    for(const [x, y] of this.blobs(t)) if(x>-3 && x<19 && y>-3 && y<19) g.drawImage(dot, x*4-n/2, 64-y*4-n/2, n, n);
    const d=g.getImageData(0, 0, 64, 64).data; t.mask=new Uint8Array(4096); for(let i=0; i<4096; i++) t.mask[i]=d[i*4+3];
    if(!t.view) t.view=this.canvas(this.SIZE);
    const w=t.view.getContext('2d');
    w.globalCompositeOperation='copy'; w.drawImage(t.pic, 0, 0);
    w.globalCompositeOperation='destination-in'; w.drawImage(m, 0, 0, this.SIZE, this.SIZE); w.globalCompositeOperation='source-over';
  },
  /** The blob: the install's picture (its brightness is how much it shows), a round fade without it. */
  blob(){
    if(this._blob) return this._blob;
    const c=this._blob=this.canvas(64), g=c.getContext('2d'); if(!g) return c;
    const f=g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.5, 'rgba(255,255,255,.9)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle=f; g.fillRect(0, 0, 64, 64);
    this.art('textures/mapfowtexture.tga', i=>{
      const k=this.canvas(64), h=k.getContext('2d'); h.drawImage(i, 0, 0, 64, 64);
      const d=h.getImageData(0, 0, 64, 64); let top=0;
      for(let n=0; n<d.data.length; n+=4){ const a=Math.max(d.data[n], d.data[n+1], d.data[n+2])*d.data[n+3]/255; if(a>top) top=a; d.data[n]=d.data[n+1]=d.data[n+2]=255; d.data[n+3]=a; }
      if(top<128) return;
      h.putImageData(d, 0, 0); this._blob=k; for(const t of this.tiles.values()) this.uncover(t); this.repaint();
    });
    return c;
  },
  /** Whether a place has been uncovered (`ui_MenuMap_isPositionUncoveredByFogOfWar` 0x5edec0: over 2 of 255 outdoors, over
   *  32 indoors; cs-ghidra/archive/r77_open_rows.md 2). */
  shown(u, v, P){
    const q=this.square(u, v, P), t=q && this.tiles.get(q.key); if(!t || !t.mask) return false;
    const x=Math.min(63, Math.floor((u-q.u)/128)), y=Math.min(63, Math.floor((v-q.v)/128));
    return t.mask[(63-y)*64+x]>(t.inside? 32 : 2);
  },

  /* ---- the world map --------------------------------------------------------------------- */

  /** The world's picture: nine pixels a cell. `box` [x0, y0, x1, y1] in cells: the game's 512 x 512 pixels hold 28 cells
   *  each way; ours reaches as far as the load order's land. */
  async loadWorld(){
    if(this._base || this._baseAsk) return this._base;
    this._baseAsk=true;
    try{
      const d=new DataView(await Engine.bytes('world_map_base', {})), n=d.getUint32(0, true), at=i=>4+i*251;
      const box=[-1, -1, 1, 1];
      for(let i=0; i<n; i++){ const x=d.getInt32(at(i), true), y=d.getInt32(at(i)+4, true); if(Math.abs(x)>400 || Math.abs(y)>400) continue;
        box[0]=Math.min(box[0], x); box[1]=Math.min(box[1], y); box[2]=Math.max(box[2], x); box[3]=Math.max(box[3], y); }
      const cv=this.canvas((box[2]-box[0]+1)*9, (box[3]-box[1]+1)*9), g=cv.getContext('2d'); if(!g) return null;
      g.fillStyle='rgb(25,36,33)'; g.fillRect(0, 0, cv.width, cv.height);
      const img=g.getImageData(0, 0, cv.width, cv.height);
      for(let i=0; i<n; i++){
        const x=d.getInt32(at(i), true), y=d.getInt32(at(i)+4, true); if(Math.abs(x)>400 || Math.abs(y)>400) continue;
        for(let p=0; p<81; p++){ const o=(((box[3]-y)*9+(p/9|0))*cv.width+(x-box[0])*9+p%9)*4; for(let k=0; k<3; k++) img.data[o+k]=d.getUint8(at(i)+8+p*3+k); }
      }
      g.putImageData(img, 0, 0);
      this._base={cv, box};
      for(const [k, px] of this.small) this.lay(k, px);
      for(const k of this.marked) this.square9(k);
      this.repaint();
    }catch(_){}
    this._baseAsk=false;
    return this._base;
  },
  cellName(k){ const g=typeof GameData==='object' && GameData.grid && GameData.grid.get(k); return g && g.name? String(g.name) : ''; },
  /** A cell came in (`mapDrawCell` 0x4c81c0): its picture on the world map, and a square on it when it has a name. */
  visit(t){
    const k=this.canvas(9), g=k.getContext('2d'); g.imageSmoothingQuality='high'; g.drawImage(t.pic, 0, 0, 9, 9);
    const px=g.getImageData(0, 0, 9, 9).data; this.small.set(t.key, px); this.lay(t.key, px);
    if(this.cellName(t.key)) this.mark(t.key); this._dirty=1;
  },
  at9(k){ const b=this._base, [x, y]=k.split(',').map(Number); return b && x>=b.box[0] && x<=b.box[2] && y>=b.box[1] && y<=b.box[3]? [(x-b.box[0])*9, (b.box[3]-y)*9] : null; },
  /** The game leaves the pixels in the sea's own colors as they are. */
  lay(k, px){
    const p=this.at9(k); if(!p) return;
    const g=this._base.cv.getContext('2d'), d=g.getImageData(p[0], p[1], 9, 9), a=d.data;
    for(let i=0; i<a.length; i+=4) if(!(a[i]>=24 && a[i]<=38 && a[i+1]>=36 && a[i+1]<=56 && a[i+2]>=33 && a[i+2]<=51)) for(let j=0; j<3; j++) a[i+j]=px[i+j];
    g.putImageData(d, p[0], p[1]);
  },
  square9(k){ const p=this.at9(k); if(!p) return; const g=this._base.cv.getContext('2d'); g.strokeStyle='rgb(202,165,96)'; g.lineWidth=1; g.strokeRect(p[0]+2.5, p[1]+2.5, 4, 4); },
  mark(k){ if(!this.marked.has(k)){ this.marked.add(k); this._dirty=1; } this.square9(k); },
  /** A script's ShowMap: every exterior cell whose name begins so is marked (0x4c8480). */
  show(name){
    const q=String(name||'').toLowerCase(); let n=0; this.load();
    if(q && typeof GameData==='object' && GameData.grid) for(const [k, c] of GameData.grid) if(String(c.name||'').toLowerCase().startsWith(q)){ this.mark(k); n++; }
    this.repaint(); return n;
  },
  /** Where the player is on the world map: in an interior, where its first door to the outside leads, else where he was. */
  outside(){
    const P=this.place(), p=this.player(); if(!P.inside){ this._out=p.slice(0, 2); return this._out; }
    if(this._outOf!==P.c){
      this._outOf=P.c;
      for(const c of P.sc.cells||[]) for(const r of c.refs||[]) if(r.door && r.door.pos && !String(r.door.cell||'').trim()) return this._out=[+r.door.pos[0]||0, +r.door.pos[1]||0];
    }
    return this._out||[0, 0];
  },

  /* ---- marks ------------------------------------------------------------------------------ */

  /** The teleport doors of the cells loaded: [{u, v, to}]; those a script took away are not among them. */
  doors(){
    const P=this.place(), S=typeof WgScripts==='object'? WgScripts : {};
    if(this._doors && this._doors.sc===P.sc && this._doors.gone===(S.disabled? S.disabled.size : 0)) return this._doors.list;
    const list=[];
    for(const c of (P.sc && P.sc.cells)||[]) for(const r of c.refs||[]){
      if(!r.door || !r.pos || (S.disabled && S.disabled.has(r.key)) || (S.deleted && S.deleted.has(r.key))) continue;
      const [u, v]=this.uv(r.pos, P); list.push({u, v, door:r.door});
    }
    this._doors={sc:P.sc, gone:S.disabled? S.disabled.size : 0, list};
    return list;
  },
  /** The name of the cell a door leads to: its own, else its region's, else its place. */
  leadsTo(d){
    const n=String(d.cell||'').trim(); if(n) return n;
    return this.outName(Math.floor((+d.pos[0]||0)/this.CELL)+','+Math.floor((+d.pos[1]||0)/this.CELL));
  },
  outName(k){
    const g=typeof GameData==='object' && GameData.grid && GameData.grid.get(k), M=typeof WgMenus==='object'? WgMenus : null;
    if(g && g.name) return String(g.name);
    const r=g && g.region && M && M.rec('regions', g.region);
    return (r && r.n) || (g && g.region) || (M? M.word('sDefaultCellname', 'Wilderness') : 'Wilderness');
  },
  DETECT:{64:'textures/detect_animal_icon.tga', 65:'textures/detect_enchantment_icon.tga', 66:'textures/detect_key_icon.tga'},
  /** How strong each Detect effect on the player is, added up. */
  strength(A){
    const S=WgScripts, out={};
    for(const x of (A && A.on)||[]) if(this.DETECT[x.e] && x.left>0){
      if(x.mag==null){ const sp=S.spellDefs && S.spellDefs.get(x.k), f=sp && sp.effects.find(f=>f[0]===x.e); x.mag=f? f[5]+Math.floor(Math.random()*(f[6]-f[5]+1)) : 0; }
      out[x.e]=(out[x.e]||0)+x.mag;
    }
    return out;
  },
  /** What the Detect effects show: every living creature and NPC, everything enchanted, every key within the magnitude x 22.1
   *  units, on the ground, on somebody or in something (0x5ecd50, 0x5ecff0). */
  detect(){
    const S=typeof WgScripts==='object'? WgScripts : null, M=typeof WgMenus==='object'? WgMenus : null, A=S && S.actors && S.actors.get('player'); if(!A || !M) return [];
    const by=this.strength(A), out=[], P=this.place(), p=this.player();
    if(!Object.keys(by).length) return out;
    const has=(id, e)=>{ const r=M.rec('items', id); return !!r && (e===65? !!r.ench : !!r.key); };
    const put=(e, q)=>{ if(Math.hypot(q[0]-p[0], q[1]-p[1], q[2]-p[2])<=by[e]*22.1){ const [u, v]=this.uv(q, P); out.push({u, v, e}); } };
    // The loaded cells' actors, as the items below are the loaded cells' (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
    for(const B of S.actors.values()) if(B.key!=='player' && B.t && !(S.disabled && S.disabled.has(B.key)) && (!S.cellHere || S.cellHere(B))){
      const q=S.posOf(B.t);
      if(by[64] && !B.dead && (!S.isActorRef || S.isActorRef(B.t))) put(64, q);
      for(const e of [65, 66]) if(by[e] && B.items && [...B.items].some(([id, n])=>n>0 && has(id, e))) put(e, q);
    }
    if(by[65] || by[66]) for(const r of [...((P.sc && P.sc.cells)||[]).flatMap(c=>c.refs||[]), ...(S.placed||[])]) if(r.pos && !(S.disabled && S.disabled.has(r.key)))
      for(const e of [65, 66]) if(by[e] && has(r.id, e)) put(e, r.pos);
    return out;
  },

  /* ---- pictures of the install, in a color ------------------------------------------------ */

  art(path, then){
    const have=this._art[path]; if(have!==undefined) return have;
    this._art[path]=null;
    if(typeof WgMenus==='object' && typeof WgLook==='object') WgMenus.image(path).then(u=>u? WgLook.img(u) : null).then(i=>{ if(i){ this._art[path]=i; if(then) then(i); this._hudAt=null; this.repaint(); } }).catch(()=>{});
    return null;
  },
  /** An icon in a color, centered at (x, y); a small square of it while the picture is not read. */
  icon(g, path, rgb, x, y, side, alpha){
    const i=this.art(path), k=path+rgb; let c=this._art['#'+k];
    if(i && !c){
      c=this._art['#'+k]=this.canvas(i.width, i.height); const h=c.getContext('2d');
      h.drawImage(i, 0, 0); h.globalCompositeOperation='multiply'; h.fillStyle='rgb('+rgb+')'; h.fillRect(0, 0, c.width, c.height);
      h.globalCompositeOperation='destination-in'; h.drawImage(i, 0, 0);
    }
    g.globalAlpha=alpha||1;
    if(c) g.drawImage(c, Math.round(x-side/2), Math.round(y-side/2), side, side); else{ g.fillStyle='rgb('+rgb+')'; g.fillRect(Math.round(x-1.5), Math.round(y-1.5), 3, 3); }
    g.globalAlpha=1;
  },
  color(name, dflt){ const c=typeof WgPlay==='object' && WgPlay.colors? WgPlay.colors()[name] : null; return (c||dflt).join(','); },

  /** The local map round (u, v), `s` pixels a unit, on a canvas. */
  paintLocal(g, w, h, u, v, s, hot){
    const P=this.place(), C=this.CELL, X=x=>w/2+(x-u)*s, Y=y=>h/2-(y-v)*s;
    g.fillStyle='#000'; g.fillRect(0, 0, w, h);
    const at=this.square(u, v, P); if(!at) return;
    const nx=Math.ceil(w/2/s/C), ny=Math.ceil(h/2/s/C);
    for(let y=-ny; y<=ny; y++) for(let x=-nx; x<=nx; x++){
      const t=this.tiles.get(this.near(at, x, y).key); if(!t || !t.view) continue;
      const a=Math.round(X(t.u)), b=Math.round(Y(t.v+C)); g.drawImage(t.view, a, b, Math.round(X(t.u+C))-a, Math.round(Y(t.v))-b);
    }
    const icon=6;
    for(const d of this.doors()) if(this.shown(d.u, d.v, P)) this.icon(g, 'textures/door_icon.tga', d===hot? this.color('normal_over', [223, 201, 159]) : this.color('normal', [202, 165, 96]), X(d.u), Y(d.v), icon);
    for(const [k, list] of this.notes) if(this.isHere(k, at)) for(const n of list) this.icon(g, 'icons/map_marker_red.tga', '255,255,255', X(n.u), Y(n.v), 16*Math.max(0.5, Math.min(1, s*16)));
    const mk=this.markAt(P); if(mk) this.icon(g, this.MARK_ICON, '255,255,255', X(mk.u), Y(mk.v), 8);
    const M=typeof WgMenus==='object'? WgMenus : null;
    for(const d of this._detect){ const r=M && M.rec('effects', d.e); this.icon(g, this.DETECT[d.e], (r && r.rgb? r.rgb : [255, 255, 255]).join(','), X(d.u), Y(d.v), icon, 0.8); }
  },
  /** The Mark spell's mark (95_wg_play.js `teleport`, kept in the session and its saves) on the local map: where it stands
   *  in map units when it is in the room or the outside shown, else null. The picture is the install's `menu_map_smark.tga`,
   *  8 x 8 round the spot, on the map window's local map and the HUD's box; the world map shows no mark (0x5eb8c0). */
  MARK_ICON:'textures/menu_map_smark.dds',
  markAt(P){
    const m=typeof WgPlay==='object' && WgPlay.session && WgPlay.session.mark; if(!m || !Array.isArray(m.pos)) return null;
    P=P||this.place();
    const room=String(m.cell||'').trim().toLowerCase();
    if(P.inside? room!==String(P.name||'').trim().toLowerCase() : !!room) return null;
    const [u, v]=this.uv(m.pos, P); return {u, v};
  },
  isHere(k, sq){ const a=k.lastIndexOf('|'), b=sq.key.lastIndexOf('|'); return k.slice(0, a+1)===sq.key.slice(0, b+1); },
  arrow(g, x, y, turn){
    const i=this.art('textures/compass.tga');
    g.save(); g.translate(x, y); g.rotate(turn);
    if(i) g.drawImage(i, -16, -16, 32, 32);
    else{ g.fillStyle='#fff'; g.strokeStyle='#000'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
  },

  /* ---- the window --------------------------------------------------------------------------- */

  /** The middle of what the window shows and its scale. */
  sight(world){
    const o=this.off[world? 'world' : 'local']||[0, 0], z=this.zoom[world? 'world' : 'local'];
    if(world){ const p=this.outside(), s=18*z; return {s, u:p[0]/this.CELL-o[0]/s, v:p[1]/this.CELL+o[1]/s, p}; }
    const [u, v]=this.uv(this.player()), s=this.SIZE/this.CELL*z; return {s, u:u-o[0]/s, v:v+o[1]/s, p:[u, v]};
  },
  paint(cv){
    const g=cv.getContext && cv.getContext('2d'); if(!g) return false;
    const w=cv.width, h=cv.height, world=this.mode==='world', k=this.sight(world);
    if(!world) this.paintLocal(g, w, h, k.u, k.v, k.s, this._hot);
    else{
      g.fillStyle='rgb(25,36,33)'; g.fillRect(0, 0, w, h);
      const b=this._base; if(!b) this.loadWorld();
      if(b){ g.imageSmoothingEnabled=false; g.drawImage(b.cv, Math.round(w/2+(b.box[0]-k.u)*k.s), Math.round(h/2-(b.box[3]+1-k.v)*k.s), b.cv.width*k.s/9, b.cv.height*k.s/9); g.imageSmoothingEnabled=true; }
      k.p=[k.p[0]/this.CELL, k.p[1]/this.CELL];
    }
    this.arrow(g, w/2+(k.p[0]-k.u)*k.s, h/2-(k.p[1]-k.v)*k.s, this.heading()-(world? 0 : this.north()));
    return true;
  },
  repaint(){ const c=this._cv; if(c && c.isConnected && typeof WgMenus==='object' && WgMenus.open) this.paint(c); },
  title(){ const P=this.place(); if(P.inside) return P.name; const p=this.player(); return this.outName(Math.floor(p[0]/this.CELL)+','+Math.floor(p[1]/this.CELL)); },
  /** What is under a spot of the window: {lines} for its tooltip, the door it is nearest to within 15 pixels (0x5eefe0). */
  under(x, y, w, h){
    const world=this.mode==='world', k=this.sight(world), u=k.u+(x-w/2)/k.s, v=k.v-(y-h/2)/k.s;
    if(world){
      const c=Math.floor(u)+','+Math.floor(v); if(!this.marked.has(c)) return {lines:[]};
      return {lines:[this.cellName(c), ...(this.notes.get(c)||[]).map(n=>n.text.split('\n')[0].slice(0, 64))]};
    }
    const P=this.place(); let best=15, hit=null;
    for(const d of this.doors()){ const r=Math.hypot(d.u-u, d.v-v)*k.s; if(r<best && this.shown(d.u, d.v, P)){ best=r; hit=d; } }
    const at=this.square(u, v, P); let note=null;
    if(at) for(const [key, list] of this.notes) if(this.isHere(key, at)) for(const n of list){ const r=Math.hypot(n.u-u, n.v-v)*k.s; if(r<best){ best=r; note=n; hit=null; } }
    return {door:hit, note, u, v, lines:note? [note.text] : hit? [this.leadsTo(hit.door), ...this.notesOf(hit.door)] : []};
  },
  notesOf(d){ const n=String(d.cell||'').trim().toLowerCase(); if(!n) return []; return [...this.notes].filter(([k])=>k.startsWith('int:'+n+'|')).flatMap(([, l])=>l.map(x=>x.text.split('\n')[0].slice(0, 64))); },
  /** The map window (95_wg_play_menus.js `map`): drag to move, Local and World, a double click for a note. */
  window(style){
    this.load();
    const M=WgMenus, W=(k, d)=>M.word(k, d), world=this.mode==='world';
    const win=M.win('MenuMap', this.title(), style, {fill:true}); win.el.classList.add('map');
    const cv=this._cv=wgEl('canvas', {width:420, height:300, 'data-el':world? 'MenuMap_world' : 'MenuMap_local', style:'display:block;width:100%;height:100%;touch-action:none;background:rgb('+(world? '25,36,33' : '0,0,0')+')'});
    const sw=wgEl('button', {'data-el':'MenuMap_switch', style:'position:absolute;right:10px;bottom:10px;background:#000'}, world? W('sLocal', 'Local') : W('sWorld', 'World'));
    sw.onclick=()=>{ this.mode=world? 'local' : 'world'; this.off[this.mode]=null; this._hot=null; M.hideTip(); M.draw(); };
    const key=world? 'world' : 'local', at=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)*(cv.width/(r.width||1)), (e.clientY-r.top)*(cv.height/(r.height||1))]; };
    cv.addEventListener('pointerdown', e=>{
      if(e.button) return; e.preventDefault(); M.hideTip();
      const from=this.off[key]||[0, 0], x=e.clientX, y=e.clientY;
      const move=m=>{ this.off[key]=[from[0]+m.clientX-x, from[1]+m.clientY-y]; this.repaint(); };
      const up=()=>{ window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); this._drag=false; };
      this._drag=true; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    let hit={lines:[]};
    cv.addEventListener('pointermove', e=>{ if(this._drag) return; const [x, y]=at(e); hit=this.under(x, y, cv.width, cv.height); if((hit.door||null)!==(this._hot||null)){ this._hot=hit.door||null; this.repaint(); } });
    M.tip(cv, ()=>this._drag? [] : hit.lines);
    if(!world) cv.addEventListener('dblclick', e=>{ const [x, y]=at(e), h=this.under(x, y, cv.width, cv.height); this.noteForm(h.u, h.v, h.note); });
    cv.addEventListener('wheel', e=>{ e.preventDefault(); const z=this.zoom[key], n=Math.max(0.25, Math.min(8, z*(e.deltaY<0? 1.25 : 0.8))), o=this.off[key];
      if(o) this.off[key]=[o[0]*n/z, o[1]*n/z]; this.zoom[key]=n; this.repaint(); }, {passive:false});
    wgSet(win.body, wgEl('div', {'data-el':'MenuMap_panel', style:'position:relative;flex:1;min-height:0'},
      wgEl('div', {'data-el':world? 'MenuMap_world_pane' : 'MenuMap_map_pane', style:'position:absolute;inset:0'}, cv), sw,
      wgEl('span', {'data-el':world? 'MenuMap_world_player' : 'MenuMap_local_player', hidden:''})));
    win.el._sized=()=>{ const w=cv.clientWidth, h=cv.clientHeight; if(w>0 && h>0 && (cv.width!==w || cv.height!==h)){ cv.width=w; cv.height=h; } this.paint(cv); };
    this.paint(cv);
    return win.el;
  },
  /** A note at a spot, written, changed or taken away (`ui_showMapNoteEditMenu`): kept to a grid of 256 units. */
  noteForm(u, v, had){
    const M=WgMenus, P=this.place(), W=(k, d)=>M.word(k, d), q=this.square(u, v, P); if(!q) return;
    const n=had||{u:q.u+(Math.floor((u-q.u)/256)+0.5)*256, v:q.v+(Math.floor((v-q.v)/256)+0.5)*256, text:''};
    const key=this.square(n.u, n.v, P).key, box=wgEl('textarea', {'data-el':'MenuMapNoteEdit_text', rows:4, maxlength:512, style:'width:100%;box-sizing:border-box'}); box.value=n.text;
    const done=text=>{ const l=(this.notes.get(key)||[]).filter(x=>x!==had); if(text) l.push(Object.assign(n, {text})); if(l.length) this.notes.set(key, l); else this.notes.delete(key);
      this._dirty=1; M.undialog('MenuMapNoteEdit'); this.repaint(); };
    const b=(k, d, f)=>{ const e=wgEl('button', null, W(k, d)); e.onclick=f; return e; };
    M.dialog('MenuMapNoteEdit', W('sMap', 'Map'), [box, wgEl('div', {class:'gm-end'}, had? b('sDelete', 'Delete', ()=>done('')) : null, b('sOK', 'OK', ()=>done(box.value.trim())), b('sCancel', 'Cancel', ()=>M.undialog('MenuMapNoteEdit')))]);
    box.focus();
  },

  /* ---- the HUD's box ---------------------------------------------------------------------- */

  /** The box round the player, 256 pixels a cell; drawn again when he has moved or something on it has changed. */
  hud(){
    const box=typeof WgPlay==='object' && WgPlay._hud && WgPlay._hud.querySelector('.map'); if(!box) return false;
    let cv=box.querySelector('canvas');
    if(!cv){ cv=this.canvas(61); cv.style.cssText='position:absolute;left:2px;top:2px;width:61px;height:61px'; box.insertBefore(cv, box.querySelector('img')); this._hudAt=null; }
    const P=this.place(), [u, v]=this.uv(this.player(), P), s=256/this.CELL, a=this._hudAt;
    if(a && a[2]===P && Math.abs(a[0]-u)<8 && Math.abs(a[1]-v)<8) return false;
    this._hudAt=[u, v, P];
    const g=cv.getContext('2d'); if(!g) return false;
    this.paintLocal(g, cv.width, cv.height, u, v, s, null);
    return true;
  },
  /** A click on the box: the menus with the map in front, round the player. */
  open(){ this.off.local=null; this.mode='local'; const M=WgMenus, front=()=>{ if(!M.open) return; M.draw(); const el=M._el && [...M._el.children].find(w=>w.dataset && w.dataset.win==='map'); if(el) M.toFront('map', el); };
    return M.open? front() : M.show().then(front); },

  /* ---- while Play runs -------------------------------------------------------------------- */

  /** Ten times a second (95_wg_play.js `tick`). */
  step(now){
    now=now==null? performance.now() : now;
    this.load();
    if(!this._click){
      this._click=e=>{
        const box=typeof WgPlay==='object' && WgPlay.on && WgPlay._hud && !WgPlay._hud.hidden && WgPlay._hud.querySelector('.map');
        if(!box || e.button!==0 || (WgPlay.wantsLook && WgPlay.wantsLook()) || (WgMenus._dlg||[]).length || (e.target.closest && e.target.closest('.wg-win'))) return;
        const r=box.getBoundingClientRect(); if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) return;
        e.preventDefault(); e.stopPropagation(); this.open();
      };
      window.addEventListener('pointerdown', this._click, true);
    }
    const P=this.place(), sc=P.sc; if(!sc || (typeof App==='object' && App._cellBusy) || (typeof WgPlay==='object' && WgPlay._going)) return;
    if(sc!==this._sc){ this._sc=sc; this._next=now+800; this._hudAt=null; }
    const p=this.player(), a=this._last;
    if(!a || a[3]!==P.c || Math.hypot(p[0]-a[0], p[1]-a[1], p[2]-a[2])>this.STEP){
      const [u, v]=this.uv(p, P);
      if(P.inside && !this.rooms.has(P.name.toLowerCase())) this.room(P);
      if(this.square(u, v, P)){ this._last=[p[0], p[1], p[2], P.c]; if(this.explore(u, v, P)) this._hudAt=null; }
    }
    if(!P.inside) this.outside();
    if(!this._busy && now>=this._next && !(typeof WgVideo==='object' && WgVideo._cur) && !document.hidden){
      const q=this.wanted()[0];
      if(q){
        this._busy=true;
        this.draw(q).catch(e=>{ console.warn('Play map', e); this._next=now+5000; }).finally(()=>{ this._busy=false; this._next=Math.max(this._next, performance.now()+this.GAP); });
      }else this._next=now+1000;
    }
    const M=typeof WgMenus==='object'? WgMenus : null, every=1000*(M? Math.max(0.1, M.gm('fMagicDetectRefreshRate', 1)) : 1);
    if(now-this._detectAt>=every){
      this._detectAt=now; const was=this._detect; this._detect=this.detect();
      if(was.length || this._detect.length){ this._hudAt=null; this.repaint(); }
      if(this._dirty && now-(this._kept||0)>5000){ this._kept=now; this.keep(); }
    }
  },
  leave(){ if(this._dirty) this.keep(); if(this._click){ window.removeEventListener('pointerdown', this._click, true); this._click=null; } this._last=null; this._cv=null; },
  /** ToggleFogOfWar: on and off; true when the fog is now off. */
  toggleFog(){ this.noFog=!this.noFog; for(const t of this.tiles.values()) this.uncover(t); this._hudAt=null; this.repaint(); return this.noFog; },
  /** FillMap: every named exterior cell marked on the world map (0x4c8480, 0x4c8540), kept; how many. The ground stays unseen. */
  markAll(){
    let n=0; this.load();
    if(typeof GameData==='object' && GameData.grid) for(const [k, c] of GameData.grid) if(c && c.name){ this.mark(k); n++; }
    this.repaint(); if(n) this.keep(); return n;
  },
  /** Another character: nothing is explored. */
  forget(){
    this.allSeen=false;
    for(const m of [this.tiles, this.seen, this.rooms, this.marked, this.notes, this.small]) m.clear();
    this._base=null; this._last=null; this._hudAt=null; this._place=null; this._loaded=true; this.keep();
  },
  /** What is explored, as plain data: the browser's copy (`keep`) and a save's (95_wg_play_save.js). */
  save(){
    const hex=a=>[...a].map(x=>x.toString(16).padStart(4, '0')).join(''), b64=a=>{ let s=''; for(let i=0; i<a.length; i+=4) s+=String.fromCharCode(a[i], a[i+1], a[i+2]); return btoa(s); };
    return {all:!!this.allSeen, seen:[...this.seen].map(([k, s])=>[k, hex(s)]), rooms:[...this.rooms], marked:[...this.marked], notes:[...this.notes], small:[...this.small].slice(-1200).map(([k, p])=>[k, b64(p)])};
  },
  keep(){
    this._dirty=0;
    const v=this.save();
    try{ localStorage.setItem('wgPlayMap', JSON.stringify(v)); }catch(_){ try{ v.small=[]; localStorage.setItem('wgPlayMap', JSON.stringify(v)); }catch(_){} }
  },
  /** `save`'s data read back over what is known (a save's map replaces it, and is kept as the browser's copy). */
  restore(v){
    if(!v || typeof v!=='object') return false;
    for(const m of [this.tiles, this.seen, this.rooms, this.marked, this.notes, this.small]) m.clear();
    this._base=null; this._last=null; this._hudAt=null; this._place=null;
    this.put(v); this._loaded=true; this.keep();
    return true;
  },
  put(v){
    try{
      this.allSeen=!!v.all;
      for(const [k, s] of v.seen||[]) if(/^[0-9a-f]{64}$/.test(s)) this.seen.set(String(k), Uint16Array.from(s.match(/.{4}/g), x=>parseInt(x, 16)));
      for(const [k, r] of v.rooms||[]) if(r && [r.u, r.v, r.n].every(Number.isFinite)) this.rooms.set(String(k), {u:r.u, v:r.v, n:r.n});
      for(const k of v.marked||[]) this.marked.add(String(k));
      for(const [k, l] of v.notes||[]) this.notes.set(String(k), (l||[]).filter(n=>n && Number.isFinite(n.u) && Number.isFinite(n.v) && typeof n.text==='string'));
      for(const [k, s] of v.small||[]){ const b=atob(s), p=new Uint8ClampedArray(324); for(let i=0; i<81; i++){ for(let j=0; j<3; j++) p[i*4+j]=b.charCodeAt(i*3+j); p[i*4+3]=255; } this.small.set(String(k), p); }
    }catch(_){}
  },
  load(){
    if(this._loaded) return; this._loaded=true;
    let v=null; try{ v=JSON.parse(localStorage.getItem('wgPlayMap')||'null'); }catch(_){}
    if(v) this.put(v);
  },
};
