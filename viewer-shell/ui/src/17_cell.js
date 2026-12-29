/* Gardenfell, 17_cell.js. Copyright (c) 2026 Robin Hjelte. MIT License; see page-source/LICENSE. */
/* =====================================================================================
   One cell's contents, as the engine read them.

   The engine has the whole load order merged: which reference a later plugin replaced,
   what a moved one now belongs to, which plugin wrote a landscape and therefore what
   its texture indices mean. One call per cell hands all of that over.

   The page used to do this itself — walk every plugin, parse CELL and LAND records,
   resolve reference numbers against master lists. It could not survive a real load
   order: pulling 583 MB through a webview is not something to optimize, it is
   something to stop doing. And it was the second implementation of merge rules that
   only one of the two could get right, because only one of them holds the whole world.

   What is left here is the geometry the renderer needs from a cell it has been given.
   ===================================================================================== */

/** The engine sends a coverage map as one bit per texel; the page keeps a byte.
    41 bytes a texture a cell, against the 84 KB of vertices the page builds
    for the same ground — size is not why this moved, the rule is: the outermost texel
    of a cell's map comes from the *neighbouring* landscape, and the engine holds every
    landscape while the page holds at most nine. */
function unpackLayer(l){
  const P=18, hex=String(l.mask||'');
  const bytes=new Uint8Array(hex.length>>1);
  for(let b=0;b<bytes.length;b++) bytes[b]=parseInt(hex.substr(b*2,2),16);
  const blend=new Uint8Array(P*P);
  // 255 where the texture is painted (06_wg_landblend.js reads which one each square wears).
  for(let t=0;t<P*P;t++) if((bytes[t>>3]>>(t&7))&1) blend[t]=255;
  return {id:l.id||'', blend, size:P, coverage:l.coverage||0};
}

/** A landscape record is 65x65 height samples over one cell, and 16x16 texture
    sub-cells. Both are fixed by the format. */
const LAND_VERTS=65;
const LAND_SUBDIV=16;

/** The vertex normals `cell_data` sends: three signed 16-bit values per vertex, hex.

    Signed 16-bit rather than bytes because these also drive the red slope overlay, which
    is compared against `fMaximumAngle` — a coarser encoding would leave a visible margin
    of error along the exact edge the overlay exists to show. */
/** Wraithguard: `WGCD`, a cell or a room as the engine sends it (`pack_cell`, commands.rs):
 *  the cell's other fields as JSON, then its ground's grids as bytes - heights (f32), the
 *  engine's normal per vertex (i16 components), VCLR (u8) and the texture indices (u16),
 *  all empty for a room - then its references, models, lights and actors as WGTB
 *  (`refs_tables_marked`). Static 2026-11-17: JSON only where it is needed; the grids were
 *  100 KB of text a cell, and the references the most after them. Answers the same object
 *  the JSON did, the grids as typed arrays (normals already over 32767, as unpackNormals
 *  made them). */
/** A height grid as a Float32Array: CellWire's own, or a list (an empty cell the page makes). */
function toF32(h){ return h instanceof Float32Array? h : Float32Array.from(h||[]); }

const CellWire={
  read(ab){
    const dv=new DataView(ab), u8=new Uint8Array(ab);
    const magic=String.fromCharCode(u8[0],u8[1],u8[2],u8[3]);
    if(magic!=='WGCD') throw new Error('the engine\'s cell is not WGCD (starts '+JSON.stringify(magic)+')');
    if(dv.getUint32(4,true)!==2) throw new Error('the engine\'s cell is WGCD version '+dv.getUint32(4,true)+', this page reads 2');
    let p=8;
    const n=()=>{ const v=dv.getUint32(p,true); p+=4; return v; };
    const jl=n();
    const d=JSON.parse(new TextDecoder().decode(u8.subarray(p,p+jl))); p+=jl;
    // Copied out (slice) so each grid starts aligned in an ArrayBuffer of its own.
    const take=(count,size)=>{ const b=ab.slice(p,p+count*size); p+=count*size; return b; };
    const nh=n(); const heights=new Float32Array(take(nh,4));
    const nn=n(); const ni=new Int16Array(take(nn,2));
    const nc=n(); const colors=new Uint8Array(take(nc,1));
    const nv=n(); const vtex=new Uint16Array(take(nv,2));
    const nt=n(); const tb=unpackTables(take(nt,1));
    if(p!==ab.byteLength) throw new Error('the engine\'s cell has '+(ab.byteLength-p)+' bytes after its references');
    const normals=new Float32Array(ni.length);
    for(let i=0;i<ni.length;i++) normals[i]=ni[i]/32767;
    d.heights=nh? heights : null;
    d.normals=nn? normals : null;
    d.colours=nc? colors : null;   // the cell's field keeps its name (renderer)
    d.vtex=nv? vtex : null;
    CellWire.refs(d, tb);
    return d;
  },
  /** The tables back into the JSON's shapes: `refs` a list of {id, pos, rot, scale, from,
   *  key, door?, still?, gc?, mark?, hist?, moved?, count?}, `models` / `lights` / `actors` maps by
   *  object id. Optional keys are left out as the JSON left them out. */
  refs(d, tb){
    const hist=new Map();
    for(const [row,pl] of tb.hist||[]){ let h=hist.get(row); if(!h) hist.set(row, h=[]); h.push(pl); }
    d.refs=(tb.refs||[]).map((x,row)=>{
      const r={id:x[0], pos:[x[1],x[2],x[3]], rot:[x[4],x[5],x[6]], scale:x[7], from:x[8], key:x[9]};
      if(x[10]) r.mark=x[10];
      if(hist.has(row)) r.hist=hist.get(row);
      if(x[11]) r.moved=x[11];
      const f=x[12];
      if(f&1) r.still=true;
      if(f&2) r.gc=1;
      if(f&4) r.door={pos:[x[13],x[14],x[15]], rot:[x[16],x[17],x[18]], cell:x[19]};
      // Its lock and trap (FLTV, KNAM, TNAM; flag 16: locked as the game loads it).
      if(f&16 || x[20] || x[21] || x[22]) r.lock={level:x[20]|0, locked:!!(f&16), key:x[21]||'', trap:x[22]||''};
      // Its stack's count (NAM9), kept when not 1: the tooltip names a stack of 2 or more with it (cs-ghidra/archive/r74_todo_guesses.md 8.3).
      if(x[23]!=null && x[23]!==1) r.count=x[23];
      if(f&8) r.startsDisabled=true;   // Wraithguard: its ZNAM, a save's disabled flag (cs-ghidra/archive/r41_cs.md 2, corrected)
      return r;
    });
    // A door record's name and sounds, and a lock's key's name, onto each reference that has them.
    const doors=new Map((tb.doors||[]).map(([id,name,open,close])=>[id, {name, open, close}]));
    const keys=new Map(tb.keys||[]);
    if(doors.size || keys.size) for(const r of d.refs){
      const dd=doors.get(String(r.id).toLowerCase()); if(dd) r.doorDef=dd;
      if(r.lock && r.lock.key) r.lock.keyName=keys.get(r.lock.key.toLowerCase())||'';
    }
    d.models={};
    for(const [id,mesh] of tb.models||[]) d.models[id]=mesh;
    d.lights={};
    for(const [id,radius,cr,cg,cb,neg,flags] of tb.lights||[]) d.lights[id]={radius, colour:[cr,cg,cb], negative:!!neg, flags};
    d.actors={};
    for(const [id,kind,model,twin,health,bits,hello] of tb.actors||[]){
      const a={kind, model, twin:(bits&1)? twin : null, health:(bits&2)? health : null,
               persistent:!!(bits&4), corpse:!!(bits&8)};
      if(bits&16) a.hello=hello;
      d.actors[id]=a;
    }
  },
};

function unpackNormals(hex){
  if(!hex) return null;
  const n=hex.length/4|0;
  const out=new Float32Array(n);
  for(let i=0;i<n;i++){
    let v=parseInt(hex.substr(i*4,4),16);
    if(v>0x7fff) v-=0x10000;
    out[i]=v/32767;
  }
  return out;
}

/** The record's vertex colours, VCLR as bytes in hex — 65x65 RGB — or null when the
 *  record has none, which the ground is then drawn without (white). Round 11 item 11. */
function unpackColours(hex){
  if(!hex || hex.length<6) return null;
  const n=hex.length/2|0;
  const out=new Uint8Array(n);
  for(let i=0;i<n;i++) out[i]=parseInt(hex.substr(i*2,2),16);
  return out;
}

const CellData={
  models:new Map(),        // lc object id -> mesh path
  /* Round 17m: the LIGH records among them — {radius, colour, negative} by lowercased
     id, for the lamps the preview lights the cell with after dark. Only the ones that
     actually burn where they stand: the engine leaves out anything flagged OffDefault
     ("does not burn while placed in a cell"). */
  lights:new Map(),
  actors:new Map(),        // lc actor id -> {kind,model,twin,health,persistent,corpse} (twin: the x mesh, round 18ag)
  cache:new Map(),         // "x,y" -> {heights,vtex,refs,textures}
  movedIn:new Map(),       // dest "x,y" -> [{key,ref}] references moved in from elsewhere
  movedSeen:new Map(),     // ref key -> {dest,plugin} so a later move supersedes an earlier
  loadWarnings:[],         // plugins in the order that could not be read at all
  loading:false,

  clear(){ this.models.clear(); this.actors.clear(); this.lights.clear();
           this.cache.clear();
           this.movedIn.clear(); this.movedSeen.clear(); this.loadWarnings=[]; },

  /* There used to be a `loadModels` here — one pass over the whole load order
     collecting object id -> mesh — and a busy card that said "Indexing object meshes,
     first cell only — reading every plugin" while it ran. The engine builds that map
     while merging the world and hands each cell its slice with the cell, so the pass
     had already shrunk to `modelsReady = true`. What survived was the card: a progress
     dialogue in front of an assignment, telling a person to wait for work that was
     done before the window opened. Removed, card and all. */

  /** One cell, by grid position — or one interior, by name.
   *
   *  Cached: the viewport asks for the same nine over and over as settings move, and none
   *  of it changes until the install does.
   *
   *  **The key carries the kind.** An interior has no grid, so it used to arrive here as
   *  (0, 0) and be asked for with `cell_data{gx:0, gy:0}` — which answered, honestly, with
   *  whichever exterior sits at the origin. Robin: "Viewing interiors doesn't work, it
   *  just loads an exterior cell instead." Two failures in one: the wrong command, and a
   *  cache key that would have handed a room to the next caller asking for (0, 0). */
  async loadCell(target){
    const interior = target.kind==='int';
    /* Wraithguard: the review and landscape tools (48_wg_tools.js) ask for a cell with a
       mod left out, marked for a mod, or on merged ground - each its own entry here. */
    const rv=(typeof WgTools==='object')? WgTools.cellArgs() : {};
    const key = (interior? CellKey.doorKey({kind:'int', name:target.name||''}) || 'i:'
                         : target.x+','+target.y) + (rv.sig? '|'+rv.sig : '');
    if(this.cache.has(key)) return this.live(this.cache.get(key));
    /* Round 18bd (F3): which world this read belongs to, taken before the await.
       A cell load in flight when a different install is connected used to be filed
       anyway: `CellData.clear()` runs, the reply lands *after* it, and the outgoing
       install's heights, vtex, references and coverage were cached under `"x,y"` for the
       **new** world — and every later visit to that grid returned them until the program
       was restarted. This is the exact hazard round 18ab was written about, and the fix
       reached only the asset caches (`meshKeeper`, `keepTexture`); this one took no token
       at all. Same test, said the same way: the token must still be current, which
       refuses a read that spanned a connect, and no connect may be open, which refuses a
       read made wholly inside one. */
    const world=(typeof worldToken==='function')? worldToken() : null;
    /* Wraithguard: a cell the patch makes itself is in no plugin of the load order, so the
       engine has no such cell; it is empty but for what the patch places in it. */
    const own=(typeof WgEditor==='object' && WgEditor.pendingCell)? WgEditor.pendingCell(target) : null;
    let d;
    if(own) d=WgEditor.emptyCell(target);
    else try{
      d = interior
        ? CellWire.read(await Engine.bytes('interior_data',{name:String(target.name||''), review:rv.review||'', without:!!rv.without}))
        : CellWire.read(await Engine.bytes('cell_data',{gx:target.x|0, gy:target.y|0, review:rv.review||'', without:!!rv.without, land:rv.land||''}));
    }catch(err){
      /* An exterior square nothing in the load order has (opened from the Cell map to be
         built in): in the editor it is an empty square - placing an object makes its cell. */
      if(interior || !(typeof WgEditor==='object' && WgEditor.canEdit && WgEditor.canEdit() && WgEditor.isEmptySquare && WgEditor.isEmptySquare(target))) throw err;
      d=WgEditor.emptyCell(target);
    }

    /* Still the world this read was asked of? Everything below files something in
       page-wide state — the model, light and actor maps, the cache — and
       none of it is this cell's to give to a different install. Built and returned all
       the same, because the caller asked for this cell and this is what came back; it is
       simply not kept. Round 18bd (F3). */
    const mine=(world==null || (!App.swapping && worldToken()===world));

    if(mine){
      for(const [id,mesh] of Object.entries(d.models)) this.models.set(id,mesh);
      for(const [id,li] of Object.entries(d.lights||{})) this.lights.set(id,li);
      // Corpse rules are applied where the NPDT bytes are; the page only needs to know
      // which references are actors and which of those are dead.
      for(const [id,a] of Object.entries(d.actors||{})) this.actors.set(id,a);
    }

    const rec={
      kind: interior? 'int' : 'ext', name:d.name||'', gx:target.x, gy:target.y,
      // The region, for the sky: Weather Adjuster's presets are per region (round 13).
      region: d.region||'',
      /* The grids: typed arrays as they came (CellWire) for an exterior; an interior has no
         land. The normals are the engine's own per vertex, not derived: see `cellTerrain`. */
      heights: d.hasLand? toF32(d.heights) : null,
      normals: d.hasLand? (d.normals instanceof Float32Array? d.normals : unpackNormals(d.normals)) : null,
      colours: d.hasLand? (d.colours instanceof Uint8Array? (d.colours.length? d.colours : null) : unpackColours(d.colours)) : null,
      vtex:    d.hasLand? (d.vtex instanceof Uint16Array? d.vtex : Uint16Array.from(d.vtex)) : null,
      /* A room has no place in the world, so its own coordinates are the world: its
         references are already written about its own origin, and shifting them by half a
         cell would move a room nobody can find to a grid it is not on. */
      origin: interior? [0,0] : [target.x*CELL+CELL/2, target.y*CELL+CELL/2],
      /* An exterior's sea is at zero; an interior's water is wherever its own record
         put it — WHGT, or vanilla's INTV, the last of them read — and absent means the room
         has none. A room that behaves like an exterior has the sea's, at zero (Gardenfell
         0039, cs-ghidra/archive/r44_cells.md 3). The preview draws it to judge height limits by. */
      water: d.water==null? null : d.water,
      /* And who decided it: the last plugin to state the water flag, and the last to
         state a level — often two different plugins, because a patch that re-saves a cell
         header commonly carries no level at all. Kept so the panel can say it: when a
         room's water is somewhere nobody expects, the plugin's name is the answer. */
      waterFlagFrom: d.waterFlagFrom||'',
      waterLevelFrom: d.waterLevelFrom||'',
      /* Round 17y: a room's own light, and whether it is a room at all in the sense that
         matters to the sky. `quasi` is the CELL flag "behave like exterior" (0x80): such
         a room has the weather's sky, sun and hours; any other has only its AMBI record -
         ambient, a sunlight colour, fog colour and density - and no atmosphere to draw.
         Both null on an exterior. `dodt` on a reference is a door's destination (17y). */
      quasi: interior? !!d.quasi : null,
      /* Wraithguard: the CELL flag "illegal to sleep here" (0x04): no NPC takes out a torch in such a room
         (cs-ghidra/archive/r69_open_rows.md; 18_cellpreview.js `npcTorchOut`). Null on an exterior. */
      noSleep: interior? !!d.noSleep : null,
      ambi: (interior && d.ambi)? d.ambi : null,
      /* `from` is the index of the plugin that supplied the reference, in the same load
         order the plugin list is in. Carried per reference so that right-clicking an
         object can say who put it there — which is the question the old "Objects by
         plugin" totals in the left column were a poor answer to. */
      /* `key` names the reference the way the mask does, so the object under the pointer
         can be asked how much paint it carries. Carried rather than derived: the page has
         no way to work out a RefNum, and inventing one would be a second way of naming a
         reference. */
      refs: d.refs.map(r=>({id:r.id, pos:r.pos, rot:r.rot, scale:r.scale,
                            key:r.key||'',
                            from:(r.from==null? -1 : r.from|0),
                            // Round 17y: where a door leads - {pos, rot, cell} - or absent.
                            door:r.door||null,
                            lock:r.lock||null, doorDef:r.doorDef||null,
                            /* Round 18ez: a reference the game never animates - its
                               class gets no animation object, so its `.kf` is never
                               opened. Sent only when true; see `refs_json`. */
                            still:!!r.still,
                            // Wraithguard: grass from a `groundcover=` plugin.
                            gc:!!r.gc,
                            // Wraithguard: its review mark, every plugin that supplied a
                            // version, and how far the load order moved it.
                            mark:r.mark||'', hist:r.hist||null, moved:+r.moved||0,
                            // Wraithguard: its ZNAM (`live`, `seedDisabled`; Play goes by it whatever the switch says).
                            startsDisabled:!!r.startsDisabled})),
      // Wraithguard: who edits this cell's ground, and the merged-lands answer.
      landEditors: d.landEditors||[], landMerged: d.landMerged||null, reviewed:!!d.reviewed,
      // The alpha maps, built against every landscape in the load order — including
      // the neighbours this cell blends into, which the page could never see.
      layers: d.hasLand? (d.layers||[]).map(unpackLayer) : null,
      /* Who supplied what, and what the rest of the order did to this cell on the
         way. `sources` arrives as an object because it crosses as JSON; the panel
         wants a Map, and converting it here keeps the panel from knowing about the
         wire. */
      prov: d.prov? {sources:new Map(Object.entries(d.prov.sources||{})),
                     replaced:d.prov.replaced|0, deleted:d.prov.deleted|0,
                     keptDeleted:d.prov.keptDeleted|0,   // 18fc: edits to deleted references, dropped
                     movedOut:d.prov.movedOut|0, movedIn:d.prov.movedIn|0,
                     unresolved:0} : null,
    };
    if(mine) this.cache.set(key,rec);
    return this.live(rec);
  },

  /** Wraithguard: a cell as the editor's pending reference changes would leave it -
   *  moved, turned, scaled or deleted objects (50_wg_editor.js). The cached record is
   *  kept as the load order has it; this is a copy, made only when a change touches it. */
  live(rec){
    const r=(typeof WgEditor==='object' && rec)? WgEditor.overlay(rec) : rec;
    // Wraithguard: and as the running scripts leave it (73_wg_scripts.js).
    if(typeof WgScripts==='object' && WgScripts.on){ WgScripts.seedDisabled(r); return WgScripts.overlay(r); }
    // Wraithguard: with no scripts running, a reference with ZNAM (a save's disabled flag) is left out as Morrowind.exe
    // leaves it, unless Preview > Scene > "Hide ZNAM references" is off.
    return (r && r.refs && hideStartsDisabled() && r.refs.some(x=>x.startsDisabled))? Object.assign({}, r, {refs:r.refs.filter(x=>!x.startsDisabled)}) : r;
  },

  /** Ground height at a cell-local point, on the triangle the game draws.
   *
   *  Only the camera asks — everything about placement is the engine's — but it asks the
   *  same question, so it has to get the same answer. Land quads are cut by checkerboard
   *  parity, as both Morrowind.exe and the Construction Set build them: a quad whose x and y
   *  indices are both even or both odd is cut from (x, y) to (x+1, y+1); any other quad from
   *  (x+1, y) to (x, y+1). A cell is 64 quads wide, so the pattern is one checkerboard across
   *  cells and a cell-local index has the right parity. This was a bilinear tap until the
   *  surface was measured, and a bilinear tap is out by up to 320 units on real terrain (§11a). A camera aimed at a
   *  surface nothing else uses is a small bug, but it is also how a second surface gets
   *  back in.
   */
  heightAt(cell,lx,ly){
    if(!cell.heights) return 0;
    const s=8192/(LAND_VERTS-1), N=LAND_VERTS, H=cell.heights;
    const fx=clamp(lx/s,0,N-1.001), fy=clamp(ly/s,0,N-1.001);
    const x0=Math.floor(fx), y0=Math.floor(fy), tx=fx-x0, ty=fy-y0;
    const h=(x,y)=>H[y*N+x];
    if(((x0+y0)&1)===0){
      return tx>=ty
        ? h(x0,y0)*(1-tx) + h(x0+1,y0)*(tx-ty) + h(x0+1,y0+1)*ty
        : h(x0,y0)*(1-ty) + h(x0,y0+1)*(ty-tx) + h(x0+1,y0+1)*tx;
    }
    return tx+ty<=1
      ? h(x0,y0)*(1-tx-ty) + h(x0+1,y0)*tx + h(x0,y0+1)*ty
      : h(x0+1,y0+1)*(tx+ty-1) + h(x0,y0+1)*(1-tx) + h(x0+1,y0)*(1-ty);
  },
  /* `normalAt` and `textureAt` used to sit here. Both were the page's own answer to a
     question the engine answers — the ground normal a blade stands on arrives with the
     placement (§17a 248e), and which texture covers a point is decided by
     `gf_core::coverage`, whose ring the page cannot see (§17c 248aa). Neither had a
     caller left. `heightAt` stays because the camera has to aim at the ground before
     any of that has been asked for. */
};

/** Wraithguard: whether a reference with ZNAM (a save's disabled flag, which the Construction Set cannot set) is left
 *  undrawn, as Morrowind.exe leaves it until a script enables it: Preview > Scene > "Hide ZNAM references", on unless
 *  switched off. The CS cannot set it (`cs-ghidra/archive/r41_cs.md` 2, corrected; confirmed by
 *  `cs-ghidra/archive/r68_cs_editor.md`: 0x547bb0's three callers are none of them in a dialog, only the loader's ZNAM
 *  case 0x5369f0 sets it). */
function hideStartsDisabled(){
  const e=typeof document==='object' && typeof document.getElementById==='function'? document.getElementById('p_startdis') : null;
  return e? !!e.checked : true;
}
