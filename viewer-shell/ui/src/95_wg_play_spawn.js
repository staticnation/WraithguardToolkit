/* What Play draws of a cell that the Preview draws otherwise (cs-ghidra/archive/r65_leveled_spawns.md):
   - a placed leveled creature list is never drawn: as its cell comes in, its list is rolled once and what it gives stands
     there, a reference of its own (`WgScripts.placed`), so everything that knows actors knows it;
   - what is disabled is not drawn, picked or walked into, and comes back when it is enabled, in the frame it happens and
     without the scene being built again; so do things dropped, taken, summoned and placed by scripts;
   - a scripted thing whose script can disable it is held back until that script has run once, so it does not flash;
   - the dead lie, and are cleared or live again by the load order's own delays, as their cell comes in: a room each time
     it is entered, an exterior cell each time it comes into the 3x3, still cached or not;
   - a reference a script sent to a cell not loaded goes from the picture at once (73_wg_scripts.js `cellNow`). */
const WgPlaySpawn={
  points:new Map(),   // a list's reference key -> the key of what it gave, null for nothing
  held:new Map(),     // reference key -> {script, t}: drawn hidden until its script has run
  off:new Map(),      // reference key -> what brings it back (`hide`)
  skipped:new Map(),  // reference key -> the reference: left out of the scene as it was built, for being disabled
  drawn:new Set(),    // the reference keys the scene was built with, or that were added since
  rolls:new Map(),    // actor key -> what its inventory's leveled lists gave (`rollFor`), null for one with none
  kept:new Map(),     // a saved session's lists not met yet: the list's key -> its spawn, 0 for none (`load`)
  states:new Map(),   // a saved session's spawns not made yet: actor key -> what is left of it
  _loaded:false,
  _asked:new Set(), _bad:new Set(), _in:new Set(), _scene:null, _live:null, _busy:false,
  HOLD:5000,          // a held thing whose script never ran is shown after this (ms)
  BATCH:12,           // how many references' meshes are asked for at once

  play(){ return typeof WgPlay==='object' && !!WgPlay.on; },
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  low(x){ return String(x==null? '' : x).toLowerCase(); },
  actorRow(id){ return typeof CellData==='object' && CellData.actors? CellData.actors.get(this.low(id)) : null; },
  isList(ref){ const a=ref && this.actorRow(ref.id); return !!a && a.kind==='lev'; },
  forget(){ for(const x of [this.points, this.rolls, this.kept, this.states, this.held, this.off, this.skipped, this.drawn, this._asked, this._bad, this._in]) x.clear(); this._scene=this._live=null; },

  /* ---- building a scene (18_cellpreview.js) ------------------------------------------------- */

  /** Whether the scene leaves `ref` out: a leveled list, or a disabled thing (kept for when it is enabled). */
  leaves(ref){
    if(this.isList(ref)) return true;
    const S=this.S();
    if(!ref.key || !S || !(S.disabled.has(ref.key) || ref.startsDisabled && !S._seeded.has(ref.key))) return false;
    if(this._next) this._next.set(ref.key, ref);
    return true;
  },
  /** The mesh an actor is drawn from in Play: the dead are bodies, not the Preview's slab. */
  actorModel(ref, a, cells){
    if(a.kind==='lev') return '';
    if(a.kind!=='npc') return a.twin||a.model||'';
    const m=NPC_MESH_PREFIX+(ref.id||'')+npcFlags(cells, ref.key||ref.id), r=ref.key && this.rolls.get(ref.key);
    return r? m+(m.includes('?')? '&' : '?')+r.worn : m;
  },
  /** A scripted thing not met before whose script can disable it. */
  holds(ref){
    const S=this.S(), id=this.low(ref.id), s=S && ref.key && S.objScript.get(id);
    if(!s || S.inst.has(ref.key)) return false;
    const p=S.parsed.get(this.low(s));
    return !!(p && p.hides && !p.error);
  },
  begun(){ this._next=new Map(); },
  /** The scene stands (its live references and pickables are in): `keys` is what it holds. */
  built(keys, refs){
    this.off.clear(); this.held.clear();
    this.drawn=keys; this._asked.clear();
    this.skipped=this._next||new Map(); this._next=null;
    for(const r of refs) if(this.holds(r)) this.held.set(r.key, {script:this.low(this.S().objScript.get(this.low(r.id))), t:0});
    this.hideAll([...this.held.keys()]);
  },

  /* ---- out of the picture and back ---------------------------------------------------------- */

  AWAY:[1,0,0,0, 0,1,0,0, 0,0,1,-1e6],   // where the flames of what is hidden burn: far below
  /** Where the scene drew `key`: its instance in each batch. */
  slot(key){
    const L=App._liveRefs && App._liveRefs.get(key);
    if(L) return {L};
    const runs=App._refRuns; if(!runs) return null;
    if(!runs.ix){ runs.ix=new Map(); for(const r of runs) r.idx.forEach((k, i)=>{ const ref=r.list[k].ref; if(ref.key) runs.ix.set(ref.key, {r, i}); }); }
    const at=runs.ix.get(key);
    return at? {batches:at.r.batches, arr:at.r.arr, i:at.i} : null;
  },
  write(at, m, flames){
    const R=App.R;
    if(at.L){
      const L=at.L; L.arr.set(m, L.i*12); if(L.full!==L.arr) L.full.set(m, L.k*12);
      for(const b of L.batches) R.setInstance(b, L.i, m);
      if(L.systems && R.movePlacedSystems) R.movePlacedSystems(L.systems, flames||m);
      return;
    }
    at.arr.set(m, at.i*12);
    for(const b of at.batches) R.setInstance(b, at.i, m);
  },
  /** `keys` out of the drawing, the picking, the collision and the lights. */
  hideAll(keys){
    const R=App.R; if(!R || !R.setInstance) return 0;
    const gone=new Set();
    for(const key of keys){
      if(this.off.has(key)) continue;
      const at=this.slot(key); if(!at) continue;
      const m=at.L? at.L.arr.slice(at.L.i*12, at.L.i*12+12) : at.arr.slice(at.i*12, at.i*12+12);
      this.write(at, new Float32Array(12), this.AWAY);
      if(at.L) at.L.off=m;
      const sys=App._refSystems && App._refSystems.get(key);
      if(sys && R.movePlacedSystems) R.movePlacedSystems(sys, this.AWAY);
      this.off.set(key, {at, m, sys, pick:null, lights:null});
      gone.add(key);
    }
    if(!gone.size) return 0;
    R.pickables=(R.pickables||[]).filter(p=>{ if(!gone.has(p.refKey)) return true; const o=this.off.get(p.refKey); if(o) o.pick=p; return false; });
    if(R.lights) R.lights=R.lights.filter(l=>{ if(!l.refKey || !gone.has(l.refKey)) return true; const o=this.off.get(l.refKey); (o.lights=o.lights||[]).push(l); return false; });
    this.redraw();
    return gone.size;
  },
  showAll(keys){
    const R=App.R; let n=0;
    const picks=[], S=this.S();
    for(const key of keys){
      const o=this.off.get(key); if(!o) continue;
      this.off.delete(key); n++;
      if(o.at.L) o.at.L.off=null;
      this.write(o.at, o.at.L && o.at.L.offTo || o.m);
      if(o.at.L) o.at.L.offTo=null;
      if(o.sys && R.movePlacedSystems) R.movePlacedSystems(o.sys, o.m);
      if(o.pick) picks.push(o.pick);
      if(o.lights && R.lights) R.lights=R.lights.concat(o.lights);
      // Where the scripts have put it meanwhile.
      const mv=S && S.moved.get(key), r=mv && S.refByKey(key);
      if(o.at.L && mv && r) previewMoveRef(key, mv.pos||r.pos, mv.rot||r.rot||[0,0,0], mv.scale!=null? mv.scale : r.scale||1);
    }
    if(picks.length) R.pickables=(R.pickables||[]).concat(picks);
    if(n) this.redraw();
    return n;
  },
  redraw(){ const R=App.R; R._casterRev=(R._casterRev|0)+1; R._occEdits=(R._occEdits|0)+1; R.dirty=true; },

  /* ---- into the scene without building it again ---------------------------------------------- */

  /** Models for ids no loaded cell places (`editor_actors`). */
  async known(ids){
    const want=[...new Set(ids.map(x=>this.low(x)))].filter(k=>!CellData.actors.has(k) && !CellData.models.has(k) && !this._bad.has(k));
    for(let i=0; i<want.length; i+=4096){
      const part=want.slice(i, i+4096), r={};
      try{ CellWire.refs(r, unpackTables(await Engine.bytes('editor_actors', {ids:part}))); }catch(_){ return; }
      for(const [k, a] of Object.entries(r.actors||{})) CellData.actors.set(k, a);
      for(const [k, m] of Object.entries(r.models||{})) if(!CellData.models.has(k)) CellData.models.set(k, m);
      for(const k of part) if(!CellData.actors.has(k) && !CellData.models.has(k)) this._bad.add(k);
    }
  },
  modelOf(ref, cells){
    const a=this.actorRow(ref.id);
    if(a) return this.actorModel(ref, a, cells);
    const m=CellData.models.get(this.low(ref.id));
    return m && !isMarkerMesh(m)? m : '';
  },
  /** `refs` drawn live beside what stands, the nearest first, their meshes asked for a batch at a time. */
  async add(refs){
    const sc=App._scene, live=App._liveRefs, R=App.R, S=this.S();
    if(!sc || !live || !R || !R.swapLive || !refs.length) return 0;
    for(const r of refs) this._asked.add(r.key);
    const t0=performance.now(), kinds=new Set();
    await this.known(refs.map(r=>r.id));
    const people=refs.filter(r=>this.actorRow(r.id)); if(people.length) await this.prepare(people);
    if(App._liveRefs!==live){ for(const r of refs) this._asked.delete(r.key); return 0; }
    const me=S? S.posOf({player:true}) : [0, 0, 0], far=r=>(r.pos[0]-me[0])**2+(r.pos[1]-me[1])**2;
    const list=refs.map(ref=>({ref, model:this.modelOf(ref, sc.cells), d:far(ref)})).filter(x=>x.model).sort((a, b)=>a.d-b.d);
    let n=0;
    for(let i=0; i<list.length; i+=this.BATCH){
      if(App._liveRefs!==live) break;
      const part=list.slice(i, i+this.BATCH), own=m=>m.startsWith(NPC_MESH_PREFIX) || m.startsWith('__');
      let got;
      try{ got=await loadMeshes(part.map(x=>own(x.model)? x.model : {path:'Meshes\\'+x.model, still:!!x.ref.still})); }catch(_){ continue; }
      if(App._liveRefs!==live) break;       // a scene built meanwhile has them already
      const picks=[], lamps=[];
      part.forEach((x, k)=>{
        const info=got[k], key=x.ref.key;
        if(!info || info.err || live.has(key) || !this.wants(x.ref)) return;
        const L=this.place(x.ref, x.model, info, sc.origin, live, lamps);
        if(L.pick) picks.push(L.pick);
        this.drawn.add(key); this.skipped.delete(key); n++;
        if(x.ref.lev) kinds.add(x.model);
      });
      if(picks.length) R.pickables=(R.pickables||[]).concat(picks);
      if(lamps.length) R.lights=(R.lights||[]).concat(lamps);
      R.dirty=true;
      if(S) S._liveSeen=null;               // put where the scripts have them (`keepLive`)
    }
    if(n && S) S._sceneSeen=null;           // their records, scripts and AI
    if(kinds.size) this.log('spawned '+list.filter(x=>x.ref.lev && this.drawn.has(x.ref.key)).length+' leveled creatures ('+kinds.size+' meshes) in '+Math.round(performance.now()-t0)+' ms, after the cell stood');
    // A scene built while these were on their way holds what it was built with; the next look adds the rest.
    if(App._liveRefs!==live) for(const r of refs) this._asked.delete(r.key);
    return n;
  },
  wants(ref){ const S=this.S(); return !!S && !S.disabled.has(ref.key) && !S.deleted.has(ref.key) && !(S.elsewhere && S.elsewhere(ref.key)); },
  place(ref, model, info, origin, live, lamps){
    const R=App.R, S=this.S(), mv=S && S.moved.get(ref.key)||{}, pos=mv.pos||ref.pos;
    const m=new Float32Array(refMatrix([pos[0]-origin[0], pos[1]-origin[1], pos[2]], mv.rot||ref.rot||[0,0,0], mv.scale!=null? mv.scale : ref.scale||1));
    const box=info.visAabb? worldAabb(info.visAabb, m) : null;
    const runs=box? [{key:ref.key, at:0, n:1, b:[box.x0, box.y0, box.z0, box.x1, box.y1, box.z1]}] : [];
    const L={arr:m, i:0, batches:[], runs, vis:info.visAabb, full:m, k:0, pick:null, model, base:model, still:!!ref.still, ask:0, spec:null, light:null, systems:null};
    if(info.parts && info.parts.length){ const add=liveBatches(L, info.parts); liveReplace(L, add); L.batches=add; }
    live.set(ref.key, L);
    const li=CellData.lights.get(this.low(ref.id)), carried=model.startsWith(NPC_MESH_PREFIX) && info.attachLight && info.attachLightDef;
    if(li || carried){
      const a=(info.attachLight||[0,0,0]).slice(), c=carried? info.attachLightDef.colour : li.colour.map(v=>(v||0)/255);
      const at=[0, 4, 8].map(o=>m[o]*a[0]+m[o+1]*a[1]+m[o+2]*a[2]+m[o+3]);
      const always=!!carried || roomIndoors(App._scene.cells) || isFireLight(ref.id, model), h=always? [-2, -2] : R.lampHours(at);
      const e={p:at, on:h[0], off:h[1], always, r:Math.max(16, (carried? info.attachLightDef.radius : li.radius)||0), c, neg:!carried && !!li.negative, refKey:ref.key};
      L.light={entry:e, a}; lamps.push(e);
    }
    if(info.particles && info.particles.length && R.addParticleSystems) L.systems=R.addParticleSystems(info.particles, m, null, model);
    if(box && info.parts.length) L.pick={id:ref.id, model, m:Array.from(m), parts:info.parts, phase:null, still:!!ref.still, aabb:box, plugin:pluginName(ref.from), refKey:ref.key,
      shape:info.colSource||'none', radius:info.colRadius||0, scale:ref.scale||1, door:ref.door||null, lock:ref.lock||null, doorDef:ref.doorDef||null, mark:'', hist:null, moved:0,
      wpos:pos.slice(), rot:(ref.rot||[0,0,0]).slice(), cellKey:'', from:ref.from, visAabb:info.visAabb, light:li||null};
    return L;
  },
  /** The scene's cell a placed thing stands in, or null. */
  cellFor(p){
    const S=this.S(), mv=S && S.moved.get(p.key), at=mv && mv.pos || p.pos;
    for(const c of (App._scene && App._scene.cells)||[]){
      if(c.kind==='int'){ if(p.cell && p.cell===this.low(c.name)) return c; }
      else if(!p.cell && Math.floor(at[0]/8192)===c.gx && Math.floor(at[1]/8192)===c.gy) return c;
    }
    return null;
  },
  /** The picture brought to what the scripts, the menus and the lists have made of the world since. */
  sync(){
    const S=this.S(), sc=App._scene;
    if(!this.play() || !S || !S.on || !sc || !App._liveRefs || this._live!==App._liveRefs || !sc.play) return;
    const hide=[], show=[], add=[], now=performance.now();
    for(const [key, h] of this.held){
      const it=S.inst.get(key);
      if(!h.t) h.t=now;
      if((it && it.locals) || S.dead.has(h.script) || S.mwOff.has(h.script) || now-h.t>this.HOLD){ this.held.delete(key); if(!S.disabled.has(key)) show.push(key); }
    }
    for(const key of S.disabled) if(this.drawn.has(key) && !this.off.has(key)) hide.push(key);
    // Sent by a script to a cell that is not loaded (PositionCell into another room): out of the picture until it is.
    const away=k=>!!(S.elsewhere && S.elsewhere(k));
    if(S._cellNow) for(const key of S._cellNow.keys()) if(this.drawn.has(key) && !this.off.has(key) && away(key)) hide.push(key);
    for(const key of this.off.keys()) if(!S.disabled.has(key) && !this.held.has(key) && !away(key)) show.push(key);
    for(const [key, ref] of this.skipped) if(!this._asked.has(key) && this.wants(ref)) add.push(ref);
    const here=new Set();
    let cells=null;
    for(const p of S.placed){
      here.add(p.key);
      if(this.drawn.has(p.key) || this._asked.has(p.key) || !this.wants(p)) continue;
      const c=this.cellFor(p); if(!c) continue;
      add.push(p);
      // The cell's own list is the cache's: a copy takes the new reference.
      if(!(c.refs||[]).some(r=>r.key===p.key)){ (cells=cells||new Map()); if(!cells.has(c)) cells.set(c, []); cells.get(c).push(p); }
    }
    if(cells) sc.cells=sc.cells.map(c=>cells.has(c)? Object.assign({}, c, {refs:(c.refs||[]).concat(cells.get(c))}) : c);
    // A placed thing taken off the list altogether (an effect that ended).
    for(const key of App._liveRefs.keys()) if(key.startsWith('scr:') && !here.has(key) && !this.off.has(key)) hide.push(key);
    this.hideAll(hide); this.showAll(show);
    // The enabled ones' AI and scripts are taken up again.
    if(show.length) S._sceneSeen=null;
    if(add.length) this.add(add).catch(e=>console.warn('Play: adding to the scene', e));
    // What waited for a scene build to be drawn live needs none now.
    if(S._needLive && [...S._liveWant].every(k=>App._liveRefs.has(k) || this._asked.has(k) || S.disabled.has(k))) S._needLive=false;
  },

  /* ---- what an actor's own leveled lists gave (r65 2) ------------------------------------------- */

  WORN:new Set(['WEAP', 'ARMO', 'CLOT', 'LIGH']),
  /** An NPC's or creature's leveled items rolled, once an actor: `got` [[id, count]], `def` the name its numbers with them go
   *  by (`scene_scripts`), `worn` how its mesh is asked for. Null for one with none; undefined while its record is not in. */
  rollFor(ref){
    if(this.rolls.has(ref.key)) return this.rolls.get(ref.key);
    const S=this.S(), M=this.M(), id=this.low(ref.id), d=S.actorDefs.get(id);
    if(!d || !M || !M.D) return undefined;
    let r=null;
    if((d.tag==='NPC_' || d.tag==='CREA') && (d.items||[]).some(([i])=>M.rec('levi', i))){
      const box={items:new Map(d.items.filter(([i])=>M.rec('levi', i)).map(([i, n])=>[this.low(i), n]))};
      M.rollLists(box);
      r=this.rolled(d.tag, id, [...box.items]);
    }
    this.rolls.set(ref.key, r);
    return r;
  },
  rolled(tag, id, got){
    const M=this.M(), text=l=>l.filter(([i])=>!/[|&?*]/.test(i)).map(([i, n])=>n===1? i : i+'*'+n).join('|');
    return {got, def:tag==='NPC_'? id+'?roll='+text(got) : '', worn:'roll='+text(got.filter(([i])=>this.WORN.has((M.rec('items', i)||{}).t)))};
  },
  /** The record of actor `key` as its rolls have it (73_wg_scripts.js `actorOf`), or null. */
  defOf(key, id){
    const r=this.play() && this.rolls.get(key), S=this.S(), d=r && S.actorDefs.get(this.low(id)); if(!d) return null;
    return Object.assign({}, r.def && S.actorDefs.get(r.def) || d, {items:d.items.filter(([i])=>!this.M().rec('levi', i)).concat(r.got)});
  },
  /** Before `refs` are drawn: their records read, their lists rolled, and the numbers of who wears what they gave. */
  async prepare(refs){
    const S=this.S(), M=this.M(); if(!S || !S.gather || !M) return;
    await Promise.all([M.load(), S.gather([{refs}]).catch(()=>{})]);
    const t0=performance.now(), names=new Set();
    for(const r of refs){
      if(!r.key || S.actors.has(r.key)) continue;
      const a=this.actorRow(r.id); if(!a || a.kind==='lev') continue;
      const x=this.rollFor(r); if(x && x.def && !S.actorDefs.has(x.def)) names.add(x.def);
    }
    if(!names.size) return;
    await S.gather([{refs:[...names].map(id=>({id}))}]).catch(()=>{});
    this.log(names.size+' NPCs with leveled items rolled and equipped in '+Math.round(performance.now()-t0)+' ms');
  },
  log(text){ if(typeof WgLog==='object' && WgLog.add) WgLog.add('Play: '+text, 'dim'); },
  /** One already standing put into what it wears now. */
  dress(ref){
    const L=App._liveRefs && App._liveRefs.get(ref.key), a=this.actorRow(ref.id); if(!L || !a || a.kind!=='npc') return;
    const base=this.actorModel(ref, a, App._scene.cells);
    if(base===L.base) return;
    L.base=base; L.pool=null; L.hold=false;
    WgAnimPool.adopt(ref.key, null).catch(()=>{});
  },
  /** An actor just made (73_wg_scripts.js `actorOf`): a saved session's takes up where it was. */
  made(A){
    if(!this.play() || A.key==='player') return;
    if(this.rolls.has(A.key)) A._listed=true;
    const st=this.states.get(A.key); if(!st) return;
    this.states.delete(A.key);
    A.hp=st.hp; A.mp=st.mp; A.fp=st.fp;
    if(st.items){ A.items.clear(); for(const [i, n] of st.items) A.items.set(i, n); A._listed=true; }
    if(st.dead){ A.dead=true; A.hp=0; A._diedAt=st.died; A._fell=st.fell||null; if(A.ai) A.ai.done=true; }
  },

  /* ---- a session's lists, kept (95_wg_play.js `saveSession`) --------------------------------------- */

  /** Every list met: [its key, 0 for none, or its spawn]. */
  save(){
    const S=this.S(), out=[...this.kept];
    for(const [lk, sk] of this.points){
      const p=sk && !S.deleted.has(sk) && S.placed.find(x=>x.key===sk);
      if(!p){ out.push([lk, 0]); continue; }
      const A=S.actors.get(sk), m=S.moved.get(sk)||{}, r=this.rolls.get(sk), d=S.actorDefs.get(this.low(p.id));
      const o={id:p.id, pos:p.pos, rot:p.rot, scale:p.scale, cell:p.cell, from:p.from};
      if(m.pos) o.at=m.pos; if(m.rot) o.turn=m.rot; if(r) o.roll=r.got; if(S.disabled.has(sk)) o.off=1; if(d && d.respawns) o.back=1;
      if(A) Object.assign(o, {hp:A.hp, mp:A.mp, fp:A.fp, items:[...A.items], dead:A.dead? 1 : 0, died:A._diedAt, fell:A._fell||''});
      else if(this.states.has(sk)) Object.assign(o, this.states.get(sk));
      out.push([lk, o]);
    }
    return out;
  },
  load(list){ if(this.points.size || !Array.isArray(list)) return; this.kept=new Map(list.filter(x=>Array.isArray(x) && x.length===2)); this._loaded=true; },
  /** Another game: no list has been met. */
  renew(){ for(const k of this.points.values()) if(k) this.drop(k); this.points.clear(); this.kept.clear(); this.states.clear(); this._in.clear(); this._live=null; },
  /** A list of a saved session met again: its spawn as it was. */
  restore(ref){
    const S=this.S(), o=this.kept.get(ref.key); this.kept.delete(ref.key);
    if(!o){ this.points.set(ref.key, null); return null; }
    const p={id:o.id, pos:o.pos, rot:o.rot, scale:o.scale||1, key:'scr:'+(++S._placeN), lev:ref.key, cell:o.cell||'', from:o.from==null? -1 : o.from, door:null, gc:false, mark:'', hist:null, moved:0};
    S.placed.push(p); this.points.set(ref.key, p.key);
    if(o.at || o.turn) S.moved.set(p.key, Object.assign({}, o.at? {pos:o.at} : {}, o.turn? {rot:o.turn} : {}));
    if(o.off) S.disabled.add(p.key);
    if(o.roll){ const a=this.actorRow(o.id); this.rolls.set(p.key, this.rolled(a && a.kind==='crea'? 'CREA' : 'NPC_', this.low(o.id), o.roll)); }
    if(o.hp!=null) this.states.set(p.key, {hp:o.hp, mp:o.mp, fp:o.fp, items:o.items, dead:o.dead, died:o.died, fell:o.fell});
    return p;
  },

  /* ---- the lists and the dead, as a cell comes in (r65) ---------------------------------------- */

  cellKey(c){ return c.kind==='int'? 'i:'+this.low(c.name) : c.gx+','+c.gy; },
  hours(){ const S=this.S(), v=n=>{ const g=S && S.global && S.global(n); return g? +g.v||0 : 0; }; return v('dayspassed')*24+v('gamehour'); },
  /** 0: the body stays; 1: it is cleared; 2: its owner lives again (`checkCorpseDecay` 0x4e28f0). */
  decay(A, now){
    if(!A || !A.dead || A._diedAt==null) return 0;
    const a=this.actorRow(A.id); if(a && a.persistent) return 0;
    const d=this.S().actorDefs.get(this.low(A.id)), back=!!(d && d.respawns);
    return this.over(back, now-A._diedAt)? back? 2 : 1 : 0;
  },
  over(back, hours){ const M=this.M(); return hours>(M? M.gm(back? 'fCorpseRespawnDelay' : 'fCorpseClearDelay', 6) : 6); },
  /** An actor's whole state forgotten: the next look at it makes it anew from its record. */
  anew(key){
    const S=this.S();
    this.rolls.delete(key); this.states.delete(key);
    S.actors.delete(key); S.moved.delete(key); S.anims.delete(key); S.inst.delete(key); S._instV++;
    if(S._cellNow) S._cellNow.delete(key);     // back in the cell that lists it
    if(S._packed) S._packed.delete(key);
  },
  /** `scanClearRespawnCorpses` 0x4e29b0 for cell `c`: the dead past their time go or live again; a list whose spawn is gone,
   *  or that gave nothing, is free to be rolled again. */
  scan(c){
    const S=this.S(), now=this.hours();
    for(const r of c.refs||[]){
      if(!r || !r.key || r.lev) continue;
      if(this.isList(r)){
        const key=this.points.get(r.key), k=this.kept.get(r.key);
        // A saved session's: a load of the game leaves the lists of the cells it opens in as they are (r65 3).
        if(k!==undefined && !this._loaded && (!k || (k.dead && this.over(k.back, now-k.died)))) this.kept.delete(r.key);
        if(key===undefined) continue;
        if(key && !S.deleted.has(key) && !this.decay(S.actors.get(key), now)) continue;
        if(key) this.drop(key);
        this.points.delete(r.key);
        continue;
      }
      const how=S.actors.has(r.key)? this.decay(S.actors.get(r.key), now) : 0;
      if(how===2) S.disabled.delete(r.key);       // disposed of, too: it comes back when its time is up
      if(how===1){ S.disabled.add(r.key); S.deleted.add(r.key); }
      else if(how===2){
        const h=r.home||r;                          // back to its start
        this.anew(r.key);
        if(r.home) S.moved.set(r.key, {pos:h.pos.slice(), rot:(h.rot||[0,0,0]).slice()});
        const L=App._liveRefs && App._liveRefs.get(r.key);
        this.prepare([h]).then(()=>this.dress(h)).catch(()=>{});
        if(L){ L.hold=false; previewMoveRef(r.key, h.pos, h.rot||[0,0,0], h.scale||1); WgAnimPool.play(L, null, true); }
        S._sceneSeen=null;
      }
    }
  },
  /** Dispose of Corpse (`expireCorpse` 0x4ebcf0, r65 4): the body gone from the world, but not one with a persistent record.
   *  Its time runs on: one that respawns lives again, and a leveled list is rolled again, no sooner than without it. */
  dispose(A){
    const a=A && this.actorRow(A.id);
    if(!A || !A.dead || (a && a.persistent)) return false;
    const S=this.S();
    S.disabled.add(A.key); S._dirtyScene=true;
    return true;
  },
  /** A spawn out of the world. */
  drop(key){
    const S=this.S(), i=S.placed.findIndex(p=>p.key===key);
    if(i>=0) S.placed.splice(i, 1);
    this.anew(key); S.disabled.add(key); S.deleted.add(key);
  },
  /** The list of `ref` rolled at the player's level and what it gives put where `ref` stands, at its scale. */
  roll(ref, c){
    const S=this.S(), M=this.M(), P=M.player();
    const id=M.rollList('levc', ref.id, Math.max(1, +(P||{}).level||1), ()=>M.rand());
    if(!id){ this.points.set(ref.key, null); return null; }
    const p={id, pos:ref.pos.slice(), rot:(ref.rot||[0,0,0]).slice(), scale:ref.scale||1, key:'scr:'+(++S._placeN), lev:ref.key,
      cell:c.kind==='int'? this.low(c.name) : '', from:ref.from==null? -1 : ref.from, door:null, gc:false, mark:'', hist:null, moved:0};
    S.placed.push(p); this.points.set(ref.key, p.key);
    return p;
  },
  /** The cells of `sc` that were not in the scene before: their dead, then their lists. A list met disabled waits until
   *  it is enabled. */
  arrived(sc){
    const S=this.S(), keys=new Set(), fresh=[], C=typeof WgCellCache==='object'? WgCellCache : null;
    if(C) C.enter(sc);
    for(const c of sc.cells||[]){
      const k=this.cellKey(c); keys.add(k);
      // New to the scene, a room or an exterior square, its 3D still cached or not: its dead are looked at each time
      // (`populateCellSceneNodes` 0x486100 begins with `scanClearRespawnCorpses`; only a square that stays in the 3x3 is
      // passed over, 0x485880).
      if(C) C.take(k);
      if(!this._in.has(k)) fresh.push(c);
    }
    this._in=keys;
    for(const c of sc.cells||[]) S.seedDisabled(c);     // a scene built before the scripts ran
    for(const c of fresh) this.scan(c);
    this._loaded=false;
    this.lists(sc);
  },
  lists(sc){
    const S=this.S(), out={};
    let n=0, none=0;
    for(const c of sc.cells||[]) for(const r of c.refs||[]){
      if(!r || !r.key || !this.isList(r) || this.points.has(r.key) || S.disabled.has(r.key) || S.deleted.has(r.key)) continue;
      const p=this.kept.has(r.key)? this.restore(r) : this.roll(r, c); if(p){ n++; out[p.id]=(out[p.id]||0)+1; } else none++;
    }
    if(n || none) S.say('', 'do', 'Leveled creatures: '+n+' placed, '+none+' lists gave none'+(n? ' ('+Object.entries(out).slice(0, 12).map(([k, v])=>v+' '+k).join(', ')+')' : ''));
    return n;
  },
  /** The dead of a scene just drawn lie as they fell; one whose record has no health is dead from the start. */
  lay(){
    const S=this.S(), live=App._liveRefs; if(!live) return;
    for(const [key, L] of live){
      const id=L.pick && this.low(L.pick.id) || '', row=id && this.actorRow(id); if(!row) continue;
      let A=S.actors.get(key);
      if(!A && (row.health===0 || this.states.has(key))){ const ref=S.refByKey(key); A=ref && S.actorDefs.has(id)? S.actorOf(S.inst.get(key)||{key, id, ref}, true) : null; if(!A) continue; }
      if(!A || !A.dead && !(row.health===0 && !A._raised && A.hp<=0)) continue;
      if(!A.dead){ A.dead=true; A.hp=0; A.combat=null; if(A.ai) A.ai.done=true; }
      if(L.hold || L._laying) continue;
      L._laying=true;
      this.pose(key, L, A);
    }
  },
  async pose(key, L, A){
    const S=this.S(), g=String(A._fell||'Death1');
    const ok=await WgAnimPool.adopt(key, null).catch(()=>false);
    if(App._liveRefs.get(key)!==L || !A.dead) return;
    const lib=ok && L.pool && WgAnimPool.ready.get(L.base), x=lib && lib[g.toLowerCase()];
    if(x){ const len=+x[0]||0, s={group:g, at:0, speed:1, from:Math.max(0, len-0.01), to:len, hold:true};
      if(WgAnimPool.set(L, [s, s, s, s], true, 'react:'+g)){ L.hold=true; App.R.dirty=true; return; } }
    const r=S.rotOf(A.t); if(Math.abs(r[0])<1){ r[0]=-Math.PI/2; S.place(A.t, {rot:r}); }
    L.hold=true;
  },
  /** An actor carries what its leveled lists gave from the moment it stands in the world (the game rolls them as it makes the
   *  actor's own copy), once. */
  carry(){
    const S=this.S(), M=this.M();
    for(const A of S.actors.values()){
      if(A.dead && A._diedAt==null) A._diedAt=Math.floor(this.hours());
      else if(!A.dead && A._diedAt!=null){ A._diedAt=null; A._raised=true; }
      if(A._listed || A.key==='player' || (A.tag!=='NPC_' && A.tag!=='CREA')) continue;
      // Made before its record's lists could be rolled: they are now, and it is dressed again.
      const r=this.rollFor({key:A.key, id:A.id}); if(r===undefined) continue;
      A._listed=true; if(!r) continue;
      for(const [i] of [...A.items]) if(M.rec('levi', i)) A.items.delete(i);
      for(const [i, n] of r.got) A.items.set(i, Math.abs(A.items.get(i)|0)+n);
      this.dress({key:A.key, id:A.id});
    }
  },

  /* ---- Play's tick ------------------------------------------------------------------------------ */

  /** Ten times a second, menus or not. */
  tick(){
    const S=this.S(), M=this.M(), sc=typeof App==='object' && App._scene;
    if(!this.play() || !(WgPlay.session && WgPlay.session.started) || !S || !S.on || !sc || !App._liveRefs || App._cellBusy) return;
    // A scene the Preview built (its spawn points and switches): built again as Play's, everything else kept.
    if(!sc.play){ if(this._scene!==sc){ this._scene=sc; sc.key=null; if(typeof schedulePreview==='function') schedulePreview(); } return; }
    if(!M || !M.D){ if(M) M.load(); return; }
    if(this._live!==App._liveRefs){ this._live=App._liveRefs; this.arrived(sc); }
    if(typeof WgCellCache==='object') WgCellCache.ring(sc);
    this.carry();
    const lists=S.disabled.size+'/'+S.deleted.size+'/'+S.placed.length; if(lists!==this._offs){ this._offs=lists; this.lists(sc); }
    this.sync();
    this.lay();
  },
  /** Play left: the Preview draws its own scene. */
  end(){
    const sc=typeof App==='object' && App._scene; this._scene=this._live=null;
    if(typeof WgCellCache==='object') WgCellCache.clear();
    if(sc && sc.play){ sc.key=null; if(typeof schedulePreview==='function') schedulePreview(); }
  },
};

/* The game's cell cache (cs-ghidra/world_and_cells.md 2.1, 2.2; archive/r44_cells.md 1.1, r106_replaced_refs_cell_cache_loot_bag.md 4).
   Morrowind.ini [General] "Exterior Cell Buffer" (25, at least 16) and "Interior Cell Buffer" (5, at least 1) size two
   lists, newest first. A cell of the 3x3 goes in at place 0 (0x489ec0), a ring cell `GameStream` loads ahead at place 9;
   the others move down one, to the gap the cell left when it was already in the list, else to the end, and what falls
   off the end is unloaded (0x4bab00). A ring cell still wanted keeps its place. A room entered again moves to the front, a
   new one goes in there and the last goes when all places are taken (0x489d20). Before the loader thread loads a ring
   cell into a full list it unloads, from place 9 up, the first cell of the 5x5 around the player that is no longer
   wanted, so the newest such (0x48fa00). In Play the page's own record of a cell (17_cell.js `CellData.cache`) goes with
   it, so a long walk no longer keeps every cell it crossed, and a cell coming back is read again as the game reads it
   again. Outside Play the Preview's cache is unbounded, as before. */
const WgCellCache={
  ext:[], int:[],        // cell keys ("gx,gy", "i:name"), newest first
  fresh:new Set(),       // keys put in since the scene last looked (`take`)
  size:{ext:25, int:5},
  dropped:0,             // cells let go this Play session (the stats)
  _ini:false, _ringKey:'',
  low(x){ return String(x==null? '' : x).toLowerCase(); },
  keyOf(c){ return c.kind==='int'? 'i:'+this.low(c.name) : c.gx+','+c.gy; },
  /** The two sizes from Morrowind.ini's text, as 0x483620 reads them: a missing key is the default, anything under the
   *  minimum (a word reads as 0) is the minimum. */
  sizes(text){
    let sec='', ext=null, int=null;
    for(const raw of String(text||'').split(/\r?\n/)){
      const line=raw.replace(/;.*$/, '').trim(); if(!line) continue;
      const h=/^\[(.*)\]$/.exec(line); if(h){ sec=h[1].trim().toLowerCase(); continue; }
      if(sec!=='general') continue;
      const m=/^([^=]+)=(.*)$/.exec(line); if(!m) continue;
      const k=m[1].trim().toLowerCase(), v=parseInt(m[2].trim(), 10);
      if(k==='exterior cell buffer') ext=isFinite(v)? v : 0;
      if(k==='interior cell buffer') int=isFinite(v)? v : 0;
    }
    return {ext:ext==null? 25 : Math.max(16, ext), int:int==null? 5 : Math.max(1, int)};
  },
  async readIni(){
    if(this._ini) return; this._ini=true;
    try{
      const buf=typeof VFS==='object' && VFS.read? await VFS.read('Morrowind.ini') : null;
      if(buf) this.size=this.sizes(new TextDecoder('latin1').decode(buf));
    }catch(_){ /* the defaults stand */ }
  },
  /** The cells the ring around the player wants kept: the 3x3, and the outer cells `GameStream` asked for. */
  wanted(sc){
    const w=new Set();
    for(const c of (sc && sc.cells)||[]) w.add(this.keyOf(c));
    const G=typeof GameStream==='object'? GameStream : null, ce=sc && sc.centre;
    if(G && G.last && ce && ce.kind!=='int' && String(G.last.key||'').startsWith(ce.gx+','+ce.gy+'|')) for(const t of G.last.cells||[]) w.add(t.x+','+t.y);
    return w;
  },
  /** `key` loaded into its list as the game puts it there (see above): a room or a cell of the 3x3 (`ring` false) at the
   *  front, a ring cell at place 9. True when it was not in the list before. TODO(r106 guess): with a full list and no
   *  cell of the 5x5 to unload for a ring cell, the last one falls off the end. */
  put(key, sc, ring){
    const room=key.startsWith('i:'), list=room? this.int : this.ext, max=room? this.size.int : this.size.ext, at=list.indexOf(key);
    if(!room && ring){
      const keep=this.wanted(sc);
      if(at>=0 && keep.has(key)) return false;
      if(at>=0) list.splice(at, 1);
      else if(list.length>=max){
        const ce=sc && sc.centre, in5=k=>{ if(!ce || ce.kind==='int') return false; const [x, y]=k.split(',').map(Number); return Math.abs(x-ce.gx)<=2 && Math.abs(y-ce.gy)<=2; };
        for(let i=9; i<list.length; i++) if(in5(list[i]) && !keep.has(list[i])){ this.drop(list.splice(i, 1)[0]); break; }
      }
      list.splice(Math.min(9, list.length), 0, key);
    }else{
      if(at>=0) list.splice(at, 1);
      list.unshift(key);
    }
    if(at<0) this.fresh.add(key);
    while(list.length>max) this.drop(list.pop());
    return at<0;
  },
  /** A cell let go: the page's record of it read again next time (any review or merged-land variant too). */
  drop(key){
    this.fresh.delete(key); this.dropped++;
    const C=typeof CellData==='object' && CellData.cache; if(!C) return;
    if(typeof WgLootBag==='object') WgLootBag.unload(key, C.get(key));
    for(const k of [...C.keys()]) if(k===key || k.startsWith(key+'|')) C.delete(k);
  },
  /** A Play scene stands: its cells are loaded (the 3x3, or the room; the exterior grid is kept while in a room). */
  enter(sc){
    if(!this._ini) this.readIni();
    for(const c of (sc && sc.cells)||[]) this.put(this.keyOf(c), sc);
  },
  /** The ring's cells `GameStream` loaded ahead go into the cache as the game's loader thread puts them there. */
  ring(sc){
    const G=typeof GameStream==='object'? GameStream : null; if(!G || !G.last || G.last.key===this._ringKey) return;
    this._ringKey=G.last.key;
    const ce=sc && sc.centre; if(!ce || ce.kind==='int' || !String(G.last.key||'').startsWith(ce.gx+','+ce.gy+'|')) return;
    for(const t of G.last.cells||[]) this.put(t.x+','+t.y, sc, true);
  },
  /** Whether `key` came into the cache since it was last looked at (and it is looked at now). */
  take(key){ const had=this.fresh.has(key); this.fresh.delete(key); return had; },
  has(key){ return this.ext.includes(key) || this.int.includes(key); },
  /** Play left: the lists start empty next time; the records already read stay. */
  clear(){ this.ext=[]; this.int=[]; this.fresh.clear(); this._ringKey=''; this.dropped=0; if(typeof WgLootBag==='object') WgLootBag.bags.clear(); },
};

/* The overflow loot bag (`Cell::unloadTempRefs` 0x4ddde0, `Cell_getOrCreateLootBag` 0x4ddc70;
   cs-ghidra/archive/r106_replaced_refs_cell_cache_loot_bag.md 5). As a cell is unloaded the game keeps what changed in its
   temporary list and counts the loose items among what it keeps: items alone (no static, door, activator, container,
   body part or creature list), none deleted, and those already in its persistent list (what was dropped or placed) too.
   Up to 2048 stay as they are; the next one makes the container LootBag on its spot, standing on the same ground, and goes
   into it with its count and its data, and from then on every changed loose item of the cell's temporary list goes into
   that bag at each unload, whatever the count. What lies in the persistent list is counted, never put in. "Changed" is record
   flag bit 1, which every setter of a reference shares, not only a move (cs-ghidra/archive/r116_unread_leftovers.md 5): in
   Play a plugin's item is changed when a script or the physics moved, turned or scaled it (`WgScripts.moved`) or a script
   enabled or disabled it (`WgScripts._changed`); what was dropped or placed is `WgScripts.placed`. TODO(r106 guess): the temporary list's order is the cell's references' order. */
const WgLootBag={
  MAX:2048,
  ID:'LootBag',
  bags:new Map(),        // cell key -> the bag's placed reference key
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  loose(id){ const M=typeof WgMenus==='object'? WgMenus : null; return !!(M && M.rec && M.rec('items', String(id||'').toLowerCase())); },
  /** Changed: moved, turned or scaled, or enabled or disabled (record flag bit 1, r116 5). */
  changed(S, k){ return !!k && (S.moved.has(k) || !!(S._changed && S._changed.has(k))); },
  gone(S, k){ return !!k && ((S.deleted && S.deleted.has(k)) || (S.disabled && S.disabled.has(k))); },
  /** The cell `key` (WgCellCache's: "gx,gy", "i:name") unloaded with its record `rec`: its changed loose items past the
   *  2048th, or all of them once it has a bag, go into the bag. Answers how many went in. */
  unload(key, rec){
    const S=this.S(); if(!S || !S.moved || !rec || !Array.isArray(rec.refs)) return 0;
    // A room's placed things carry its lower-cased name; an exterior's carry no cell and lie in the grid square they stand
    // in (WgScripts.build), so the bag there gets none either, or the exterior would never draw it.
    const room=key.startsWith('i:'), cell=room? key.slice(2) : '';
    const here=p=>room? String(p.cell||'').toLowerCase()===cell : !p.cell && S.gridKey && S.gridKey(((S.moved.get(p.key)||{}).pos) || p.pos || [0, 0])===key;
    let n=(S.placed||[]).filter(p=>here(p) && !this.gone(S, p.key) && this.loose(p.id)).length;
    let bag=this.bagOf(S, key), put=0;
    for(const r of rec.refs){
      if(!r.key || !this.changed(S, r.key) || this.gone(S, r.key) || !this.loose(r.id)) continue;
      if(!bag && n<this.MAX){ n++; continue; }
      if(!bag) bag=this.make(S, key, cell, r);
      this.into(S, bag, r); put++;
    }
    return put;
  },
  bagOf(S, key){ const k=this.bags.get(key); return k? (S.placed||[]).find(p=>p.key===k && !this.gone(S, k))||null : null; },
  /** The bag, on the spot of the item that overflows, at its height (the same ground). */
  make(S, key, cell, r){
    const m=S.moved.get(r.key)||{}, pos=(m.pos||r.pos||[0, 0, 0]).slice(0, 3);
    const bag={id:this.ID, pos, rot:[0, 0, 0], scale:1, key:'scr:'+(++S._placeN), cell, from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
    (S.placed=S.placed||[]).push(bag); S._dirtyScene=true;
    this.bags.set(key, bag.key);
    return bag;
  },
  /** One item into the bag with its count and data, and gone from the world as a take makes it. */
  into(S, bag, r){
    const C=S.actorOf({key:bag.key, id:this.ID}, true); if(!C) return;
    const M=typeof WgMenus==='object'? WgMenus : null, [id, k]=M && M.stack? M.stack(String(r.id).toLowerCase()) : [String(r.id).toLowerCase(), 1];
    const n=k*Math.max(1, (r.count|0)||1);
    S.disabled.add(r.key); if(S.deleted) S.deleted.add(r.key); S._dirtyScene=true;
    const give=data=>{
      if(typeof WgCopies==='object' && WgCopies.give) WgCopies.give(C, id, n, data);
      else{ if(!C.items) C.items=new Map(); C.items.set(id, (C.items.get(id)||0)+n); }
    };
    if(M && M.placedData) Promise.resolve(M.placedData(r, id, n)).then(give, ()=>give(null)); else give(null);
  },
};
