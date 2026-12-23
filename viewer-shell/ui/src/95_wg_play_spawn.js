/* What Play draws of a cell that the Preview draws otherwise (cs-ghidra/r65_leveled_spawns.md):
   - a placed leveled creature list is never drawn: as its cell comes in, its list is rolled once and what it gives stands
     there, a reference of its own (`WgScripts.placed`), so everything that knows actors knows it;
   - what is disabled is not drawn, picked or walked into, and comes back when it is enabled, in the frame it happens and
     without the scene being built again; so do things dropped, taken, summoned and placed by scripts;
   - a scripted thing whose script can disable it is held back until that script has run once, so it does not flash;
   - the dead lie, and are cleared or live again by the load order's own delays, as their cell comes in. */
const WgPlaySpawn={
  points:new Map(),   // a list's reference key -> the key of what it gave, null for nothing
  held:new Map(),     // reference key -> {script, t}: drawn hidden until its script has run
  off:new Map(),      // reference key -> what brings it back (`hide`)
  skipped:new Map(),  // reference key -> the reference: left out of the scene as it was built, for being disabled
  drawn:new Set(),    // the reference keys the scene was built with, or that were added since
  _asked:new Set(), _bad:new Set(), _in:new Set(), _scene:null, _live:null, _busy:false,
  HOLD:5000,          // a held thing whose script never ran is shown after this (ms)
  BATCH:12,           // how many references' meshes are asked for at once

  play(){ return typeof WgPlay==='object' && !!WgPlay.on; },
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  low(x){ return String(x==null? '' : x).toLowerCase(); },
  actorRow(id){ return typeof CellData==='object' && CellData.actors? CellData.actors.get(this.low(id)) : null; },
  isList(ref){ const a=ref && this.actorRow(ref.id); return !!a && a.kind==='lev'; },
  forget(){ for(const x of [this.points, this.held, this.off, this.skipped, this.drawn, this._asked, this._bad, this._in]) x.clear(); this._scene=this._live=null; },

  /* ---- building a scene (18_cellpreview.js) ------------------------------------------------- */

  /** Whether the scene leaves `ref` out: a leveled list, or a disabled thing (kept for when it is enabled). */
  leaves(ref){
    if(this.isList(ref)) return true;
    const S=this.S();
    if(!ref.key || !S || !(S.disabled.has(ref.key) || ref.znam && !S._seeded.has(ref.key))) return false;
    if(this._next) this._next.set(ref.key, ref);
    return true;
  },
  /** The mesh an actor is drawn from in Play: the dead are bodies, not the Preview's slab. */
  actorModel(ref, a, cells){
    if(a.kind==='lev') return '';
    return a.kind==='npc'? NPC_MESH_PREFIX+(ref.id||'')+npcFlags(roomAmbientSum(cells)) : a.twin||a.model||'';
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
    await this.known(refs.map(r=>r.id));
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
      });
      if(picks.length) R.pickables=(R.pickables||[]).concat(picks);
      if(lamps.length) R.lights=(R.lights||[]).concat(lamps);
      R.dirty=true;
      if(S) S._liveSeen=null;               // put where the scripts have them (`keepLive`)
    }
    if(n && S) S._sceneSeen=null;           // their records, scripts and AI
    // A scene built while these were on their way holds what it was built with; the next look adds the rest.
    if(App._liveRefs!==live) for(const r of refs) this._asked.delete(r.key);
    return n;
  },
  wants(ref){ const S=this.S(); return !!S && !S.disabled.has(ref.key) && !S.deleted.has(ref.key); },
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
    for(const key of this.off.keys()) if(!S.disabled.has(key) && !this.held.has(key)) show.push(key);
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

  /* ---- the lists and the dead, as a cell comes in (r65) ---------------------------------------- */

  cellKey(c){ return c.kind==='int'? 'i:'+this.low(c.name) : c.gx+','+c.gy; },
  hours(){ const S=this.S(), v=n=>{ const g=S && S.global && S.global(n); return g? +g.v||0 : 0; }; return v('dayspassed')*24+v('gamehour'); },
  /** 0: the body stays; 1: it is cleared; 2: its owner lives again (`checkCorpseDecay` 0x4e28f0). */
  decay(A, now){
    if(!A || !A.dead || A._diedAt==null) return 0;
    const a=this.actorRow(A.id); if(a && a.persistent) return 0;
    const S=this.S(), M=this.M(), d=S.actorDefs.get(this.low(A.id)), back=!!(d && d.respawns);
    const over=now-A._diedAt>(M? M.gm(back? 'fCorpseRespawnDelay' : 'fCorpseClearDelay', 6) : 6);
    return over? back? 2 : 1 : 0;
  },
  /** An actor's whole state forgotten: the next look at it makes it anew from its record. */
  anew(key){
    const S=this.S();
    S.actors.delete(key); S.moved.delete(key); S.anims.delete(key); S.inst.delete(key); S._instV++;
    if(S._packed) S._packed.delete(key);
  },
  /** `scanClearRespawnCorpses` 0x4e29b0 for cell `c`: the dead past their time go or live again; a list whose spawn is gone,
   *  or that gave nothing, is free to be rolled again. */
  scan(c){
    const S=this.S(), now=this.hours();
    for(const r of c.refs||[]){
      if(!r || !r.key || r.lev) continue;
      if(this.isList(r)){
        const key=this.points.get(r.key);
        if(key===undefined) continue;
        if(key && !S.deleted.has(key) && !this.decay(S.actors.get(key), now)) continue;
        if(key) this.drop(key);
        this.points.delete(r.key);
        continue;
      }
      const how=S.actors.has(r.key)? this.decay(S.actors.get(r.key), now) : 0;
      if(how===1){ S.disabled.add(r.key); S.deleted.add(r.key); }
      else if(how===2){
        const h=r.home||r;                          // back to its start
        this.anew(r.key);
        if(r.home) S.moved.set(r.key, {pos:h.pos.slice(), rot:(h.rot||[0,0,0]).slice()});
        const L=App._liveRefs && App._liveRefs.get(r.key);
        if(L){ L.hold=false; previewMoveRef(r.key, h.pos, h.rot||[0,0,0], h.scale||1); WgAnimPool.play(L, null, true); }
        S._sceneSeen=null;
      }
    }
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
    const S=this.S(), keys=new Set(), fresh=[];
    for(const c of sc.cells||[]){ const k=this.cellKey(c); keys.add(k); if(!this._in.has(k)) fresh.push(c); }
    this._in=keys;
    for(const c of sc.cells||[]) S.seedDisabled(c);     // a scene built before the scripts ran
    for(const c of fresh) this.scan(c);
    this.lists(sc);
  },
  lists(sc){
    const S=this.S(), out={};
    let n=0, none=0;
    for(const c of sc.cells||[]) for(const r of c.refs||[]){
      if(!r || !r.key || !this.isList(r) || this.points.has(r.key) || S.disabled.has(r.key) || S.deleted.has(r.key)) continue;
      const p=this.roll(r, c); if(p){ n++; out[p.id]=(out[p.id]||0)+1; } else none++;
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
      if(!A && row.health===0){ const ref=S.refByKey(key); A=ref && S.actorDefs.has(id)? S.actorOf(S.inst.get(key)||{key, id, ref}, true) : null; if(!A) continue; }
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
      A._listed=true;
      this.wornLists(S, M, A);
      M.rollLists(A);
    }
  },

  /** A list the engine has dressed this NPC from (it picks one item of each list, npc.rs `level_item`) gives what is seen
   *  on it, so that the body holds what it wore; the game rolls first and dresses by that. */
  wornLists(S, M, A){
    const f=A.fight||{}, worn=new Set([f.gear && f.gear.weapon, f.gear && f.gear.ammo, ...(f.armor||[]).map(p=>p.id)].filter(Boolean).map(x=>this.low(x)));
    if(!worn.size) return;
    const find=(id, depth)=>{ const x=M.rec('levi', id); if(!x) return worn.has(this.low(id))? this.low(id) : null;
      if(depth<8) for(const e of x.list||[]){ const got=find(e[0], depth+1); if(got) return got; } return null; };
    for(const [id, n] of [...A.items]){
      if(!M.rec('levi', id)) continue;
      const got=find(id, 0); if(!got) continue;
      worn.delete(got); A.items.delete(id); A.items.set(got, Math.abs(A.items.get(got)|0)+Math.abs(n|0));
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
    this.carry();
    const lists=S.disabled.size+'/'+S.deleted.size+'/'+S.placed.length; if(lists!==this._offs){ this._offs=lists; this.lists(sc); }
    this.sync();
    this.lay();
  },
  /** Play left: the Preview draws its own scene. */
  end(){
    const sc=typeof App==='object' && App._scene; this._scene=this._live=null;
    if(sc && sc.play){ sc.key=null; if(typeof schedulePreview==='function') schedulePreview(); }
  },
};
