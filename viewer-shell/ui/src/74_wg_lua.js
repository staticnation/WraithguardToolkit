/* =====================================================================================
   Wraithguard: OpenMW Lua in the scene (the Preview's Scripts, beside MWScript).

   The Lua runs in the engine (viewcore::luarun), on the install's own LuaJIT where it finds
   one and Lua 5.4 where not: OpenMW's built-ins from its resources folder (I.AI,
   activation, the music playlists, weather) and the load order's registered scripts, each
   on what it is registered for - GLOBAL, PLAYER, and NPC, CREATURE, LIGHT, DOOR and the
   rest on every loaded object of that type.

   This side keeps the engine's copy of the scene current and does what the scripts did.
   Each frame it sends what changed (objects, the player, the clock, the weather, MWScript's
   globals and locals, actors, what is playing, activations) and applies what comes back,
   through the same layer as MWScript's (73_wg_scripts.js): objects enabled and disabled,
   moved, scaled, created and removed; sounds and music; the weather and the hour;
   globals; actors' health, inventories and AI packages; messages; the models scripts put
   on objects (`addVfx`, `world.vfx.spawn`); the Lua console's lines and the HUD's
   visibility. One frame is in flight at a time. Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgLua={
  running:false, busy:false, note:'', backend:'', resources:'', _status:null,
  /** A mod a page made, added to the next start: `{files, scripts, tableExt}` (`lua_run_start`). */
  extra:null,
  types:new Map(),       // lowercased object id -> record tag
  sent:new Map(),        // object key -> what was last sent of it (a signature)
  _sentG:new Map(), _sentA:new Map(), _sentL:new Map(), _sentJ:new Map(), _sentP:'',
  _dt:0, _acts:[], _all:true,
  /** What was typed into the Scripts panel's Lua console, for the next frame; its lines, its mode
   *  (`ui.setConsoleMode`: '' until `luap`, `luag` or `luas`), and the HUD's visibility. */
  _console:[], conLines:[], conMode:'', hud:true,
  /** The models drawn for addVfx and world.vfx.spawn (`vfxAdd`). */
  vfx:[], _vfxN:0,
  /* Which scripts run (Static: "give ability to filter/turn on/off lua scripts that run (eg
     selective running)"; 2026-11-23: "can we start with all LUA mods turned off by default"):
     the ones turned on - registered scripts' paths, lower case, `@builtins` for OpenMW's own
     (viewcore luarun `OFF_BUILTINS`) and `@mwse` for the MWSE mods. Nothing runs until it is
     turned on in Which scripts run. Kept across sessions (`wgLuaOn`; the old `wgLuaOff`,
     where everything ran unless turned off, is not carried over). */
  on:(()=>{ try{ return new Set(JSON.parse(localStorage.getItem('wgLuaOn')||'[]')); }catch(_){ return new Set(); } })(),
  _list:null,

  say(path, kind, text){
    // Tools → HTN AI's run on FluadHTN reads its planner's events here (82_wg_htn.js `fromLua`).
    if(typeof WgHtn==='object' && WgHtn.run && WgHtn.fromLua(path, kind, text)) return;
    // Wraithguard: each script's errors counted, for its badge in the Scripts panel (Static 2026-11-23).
    if(kind==='error' && path) this.errs.set(this.key(path), (this.errs.get(this.key(path))||0)+1);
    WgScripts.say(path? String(path).replace(/^scripts\//i, '') : 'lua', kind==='print'? 'do' : kind, text);
  },
  /** Each script's errors since the Lua started, and its time a step (ms, smoothed), by `key`. */
  errs:new Map(), cost:new Map(),
  /** What each script needs on with it (the engine's `lua_deps`), read once. */
  deps:null,
  async loadDeps(){
    if(this.deps) return this.deps;
    let dir=''; try{ dir=localStorage.getItem('wgOpenMWDir')||''; }catch(_){ }
    try{ this.deps=await Engine.call('lua_deps', {openmw:dir||null}) || {}; }catch(_){ this.deps={}; }
    return this.deps;
  },
  /** `paths` and every script they need, by what provides their interfaces, recursively:
   *  `[all, [[script, interface, provider]...]]` for the ones added. */
  async withNeeds(paths){
    const D=await this.loadDeps(), have=new Set(paths.map(p=>this.key(p))), out=[...paths], why=[];
    const q=[...paths];
    while(q.length){
      const p=q.shift();
      const needs=D[p] || D[Object.keys(D).find(k=>this.key(k)===this.key(p))] || [];
      for(const n of needs){
        for(const by of n.by||[]){
          if(have.has(this.key(by))) continue;
          have.add(this.key(by)); out.push(by); q.push(by); why.push([p, n.interface, by]);
        }
      }
    }
    return [out, why];
  },
  weathers(){
    const w=typeof $==='function' && $('#p_weather');
    return w && w.options && w.options.length? [...w.options].map(o=>o.text||o.value||'') : ['Clear','Cloudy','Foggy','Overcast','Rain','Thunderstorm','Ashstorm','Blight','Snow','Blizzard'];
  },

  /** The engine's Lua started; the whole scene is sent with the first frame. */
  async start(){
    await this.stop();
    // OpenMW's alone: the game's engine (an MO2 or Morrowind.ini install) runs no Lua.
    if(typeof wgSetupProbe==='function' && !(await wgSetupProbe()).openmw){
      this.say('', 'skip', 'OpenMW Lua is not run: this is '+wgSetupWords(wgSetupKind())+', and the game\'s engine runs no Lua scripts');
      return;
    }
    let got;
    let dir=''; try{ dir=localStorage.getItem('wgOpenMWDir')||''; }catch(_){ }
    // The engine is told what not to run: everything not turned on.
    const off=['@builtins', '@mwse', ...(await this.scriptList()).map(r=>this.key(r.path))].filter(k=>!this.on.has(k));
    /* Static 2026-11-23 ("these are off so why are they running?"): the menu-only scripts are not
       listed (nothing of theirs is drawn here), so they were never in `off` and every one ran.
       One runs with its own mod: when a script of the same content file, or of the same
       scripts/<mod>/ folder, is on. */
    off.push(...this.menuOff());
    // A mod a page made, run with the load order's (Tools → HTN AI's run on FluadHTN).
    const extra=typeof WgPlayLua==='object'? WgPlayLua.extra(this.extra) : this.extra||null;   // Play's player
    try{ got=await Engine.call('lua_run_start',{weathers:this.weathers(), openmw:dir||null, off, extra}); }
    catch(e){ this.say('', 'error', 'OpenMW Lua did not start: '+String(e && e.message || e)); return; }
    this.note=got.note||''; this.backend=got.backend||''; this.resources=got.resources||'';
    if(!got.answer){ if(this.note) this.say('', 'skip', this.note); return; }
    this.running=true; this._all=true;
    this.errs.clear(); this.cost.clear();
    this.sent.clear(); this._sentG.clear(); this._sentA.clear(); this._sentL.clear(); this._sentJ.clear(); this._lockSeen=null; this._sentP=''; this._sentAn='';
    // OpenMW's playlists choose the music while its built-ins run.
    if(this.resources && typeof WgSound==='object') WgSound.place.scriptMusic=true;
    this.say('', 'do', 'OpenMW Lua on '+this.backend+(this.note? ' - '+this.note : '')+(off.length? ' ('+off.length+' off - Lua mods start turned off; turn them on in Which scripts run)' : ''));
    this.listenKeys();
    this.apply(got.answer);
    await this.gather();
  },
  /** The OpenMW folder chosen (its LuaJIT and its built-in scripts), kept, and the Lua
   *  started again on it. */
  async chooseOpenMW(){
    let p=null; try{ p=await Engine.pick('open',{directory:true}); }catch(_){ }
    if(!p) return;
    try{ localStorage.setItem('wgOpenMWDir', String(p)); }catch(_){ }
    if(this.running) await this.start();
    if(typeof WgScripts==='object' && WgScripts.drawState) WgScripts.drawState();
  },
  /** Keys over the Preview (not typed into a field), for the player scripts while the Lua runs. */
  listenKeys(){
    if(this._keysOn || typeof window==='undefined') return;
    this._keysOn=true; this._keys=[];
    const on=(e, down)=>{
      if(!this.running || e.repeat) return;
      const t=e.target, typing=t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.tagName==='SELECT' || t.isContentEditable);
      if(typing) return;
      const code=typeof WgLuaUI==='object'? WgLuaUI.scancode(e.code) : 0; if(!code) return;
      this._keys.push({code, down, symbol:e.key && e.key.length===1? e.key : '', shift:e.shiftKey, ctrl:e.ctrlKey, alt:e.altKey});
      if(this._keys.length>64) this._keys.shift();
    };
    window.addEventListener('keydown', e=>on(e, true), true);
    window.addEventListener('keyup', e=>on(e, false), true);
  },
  async stop(){
    const was=this.running;
    this.running=false; this.busy=false; this._dt=0; this._acts=[]; this._status=null;
    if(typeof WgLuaUI==='object') WgLuaUI.clear();
    if(typeof WgSound==='object') WgSound.place.scriptMusic=false;
    this.vfxClear(); this._console=[]; this.conMode=''; this.hud=true;
    if(was){ try{ await Engine.call('lua_run_stop',{}); }catch(_){ } }
  },
  /** The record types of the scene's objects (which decide the scripts they get). */
  async gather(){
    if(!this.running) return;
    const ids=new Set();
    for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r && r.id) ids.add(String(r.id).toLowerCase());
    for(const p of WgScripts.placed) ids.add(String(p.id).toLowerCase());
    const ask=[...ids].filter(id=>!this.types.has(id));
    if(ask.length){
      // WGTB (`lua_scene`): `types` [id, record type].
      try{ for(const [id, tg] of unpackTables(await Engine.bytes('lua_scene',{ids:ask})).types||[]) this.types.set(id, tg); }catch(_){ }
      for(const id of ask) if(!this.types.has(id)) this.types.set(id, '');
    }
    this._all=true;
  },
  activate(key){ if(this.running) this._acts.push({key, by:'player'}); },

  /* ---- which scripts run ------------------------------------------------------------- */

  /** The load order's registered scripts, `[{path, flags, files}]` (the engine's `lua_scene`). */
  async scriptList(){
    if(this._list) return this._list;
    try{
      const tb=unpackTables(await Engine.bytes('lua_scene',{ids:[]}));
      const rows=(tb.scripts||[]).map(([p])=>({path:String(p), flags:[], files:[]}));
      for(const [i, f] of tb.script_flags||[]) if(rows[i]) rows[i].flags.push(String(f));
      // The content files that register it (`.omwscripts`, `.omwaddon`): the by-file mode.
      for(const [i, f] of tb.script_files||[]) if(rows[i]) rows[i].files.push(String(f));
      this._list=rows.filter(r=>!r.flags.length || r.flags.some(f=>f!=='MENU' && f!=='LOAD'));
      this._menus=rows.filter(r=>!this._list.includes(r));
      this._note=(tb.head && tb.head[0] && tb.head[0][0]) || '';
    }catch(_){ this._list=[]; }
    return this._list;
  },
  key(path){ return String(path).replace(/\\/g, '/').toLowerCase(); },
  /** The menu-only scripts whose mod is off (see `start`): none of their file's or folder's scripts on. */
  menuOff(){
    const top=p=>{ const m=/^scripts\/([^/]+)\//.exec(this.key(p)); return m? m[1] : null; };
    const onFiles=new Set(), onTops=new Set();
    for(const r of this._list||[]) if(this.on.has(this.key(r.path))){
      for(const f of r.files||[]) onFiles.add(String(f).toLowerCase());
      const t=top(r.path); if(t) onTops.add(t);
    }
    return (this._menus||[]).filter(r=>!this.on.has(this.key(r.path)) &&
      !(r.files||[]).some(f=>onFiles.has(String(f).toLowerCase())) && !onTops.has(top(r.path))).map(r=>this.key(r.path));
  },
  isOff(path){ return !this.on.has(this.key(path)); },
  /** Turn scripts on or off (`paths`, or `@builtins`); a running Lua starts again without them. */
  setOff(paths, off){
    for(const p of [].concat(paths)){ const k=this.key(p); if(off) this.on.delete(k); else this.on.add(k); }
    // While Play runs, these are Play's own switches (95_wg_play_lua.js `keepOn`), kept apart from the Preview's.
    if(this.keepOn) this.keepOn(this.on);
    else try{ localStorage.setItem('wgLuaOn', JSON.stringify([...this.on])); }catch(_){ }
    if(this.running){
      clearTimeout(this._restartT);
      this._restartT=setTimeout(()=>{ if(this.running) this.start().then(()=>{ if(typeof WgScripts==='object') WgScripts.drawLive(); }); }, 400);
    }
  },


  /* ---- what is sent ------------------------------------------------------------------ */

  /** One object as the engine's scene holds it; with its model and the renderer's matrix
   *  where it is drawn, for the collision nearby.castRay casts against. */
  desc(key, r, cell){
    const S=WgScripts, t=this.t(key, r);
    const p=S.posOf(t), q=S.rotOf(t), m=S.moved.get(key);
    const ext=!cell || cell.kind!=='int';
    const pk=this._picks && this._picks.get(key);
    return {id:String(r.id).toLowerCase(), tag:this.types.get(String(r.id).toLowerCase())||'', pos:p.map(x=>Math.round(x*100)/100), rot:q.map(x=>Math.round(x*1e4)/1e4),
      model:pk && pk.model || undefined, m:pk && pk.m? pk.m.map(x=>Math.round(x*1e4)/1e4) : undefined,
      scale:m && m.scale!=null? m.scale : (r.scale||1), enabled:!S.disabled.has(key),
      // A teleport door's destination (types.Door.destPosition...), and a lock MWScript set (types.Lockable).
      door:r.door? {pos:r.door.pos, rot:r.door.rot, cell:r.door.cell||''} : undefined, lock:S.locks.has(key) || r.lock? (st=>st.locked? st.level||1 : 0)(S.lockState({key, _ref:r})) : undefined,
      // The level it had before it was unlocked: `lock` with none given locks it at that again.
      lockWas:S.locks.has(key) || r.lock? (st=>st.locked? undefined : st.level||undefined)(S.lockState({key, _ref:r})) : undefined,
      cell:ext? {name:(cell && cell.name)||'', ext:true, gx:Math.floor(p[0]/8192), gy:Math.floor(p[1]/8192), region:(cell && cell.region)||''} : {name:cell.name||'', ext:false}};
  },
  t(key, r){ return WgScripts.inst.get(key) || {key, id:String(r.id).toLowerCase(), _ref:r, base:{pos:(r.pos||[0,0,0]).slice(), rot:(r.rot||[0,0,0]).slice()}}; },
  refOf(key){ for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r.key===key) return r; return null; },
  cellOfRef(key){ for(const c of (App._scene && App._scene.cells)||[]) if((c.refs||[]).some(r=>r.key===key)) return c; return null; },
  /** What changed since the last frame sent. */
  delta(dt){
    const S=WgScripts, out={dt};
    // What is drawn where, by key (the renderer's own matrices, in the scene's frame).
    const R=App.R;
    if(R && R.pickables!==this._picksOf){ this._picksOf=R.pickables; this._picks=new Map((R.pickables||[]).filter(o=>o.refKey).map(o=>[o.refKey, o])); this._all=true; }
    out.origin=(App._scene && App._scene.origin)||[0,0];
    const objects={}, seen=new Set();
    // The locks MWScript (or a spell, a key, a pick) changed since the last frame: their objects again, so the scripts'
    // Lockable reads what the tooltip and the door do (Static 2026-12-27: the Census Office door a script unlocked stayed
    // locked to the Lua, and a lockpicking mod refused its activation with "no lockpicks").
    const seenLock=this._lockSeen||(this._lockSeen=new Map()), lockKeys=[];
    for(const [k, v] of S.locks) if(seenLock.get(k)!==v){ seenLock.set(k, v); lockKeys.push(k); }
    for(const k of [...seenLock.keys()]) if(!S.locks.has(k)){ seenLock.delete(k); lockKeys.push(k); }
    const one=(key, r, cell)=>{
      seen.add(key);
      const d=this.desc(key, r, cell), sig=JSON.stringify(d);
      if(this.sent.get(key)!==sig){ this.sent.set(key, sig); objects[key]=d; }
    };
    if(this._all){
      // The whole scene: every object of the cells loaded, the scripts' own too. One the
      // scripts disabled is out of the scene but still there.
      for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r && r.key && r.id && !r.gc) one(r.key, r, c);
      for(const k of S.disabled) if(this.sent.has(k)) seen.add(k);
      for(const p of S.placed) if(!seen.has(p.key) && !this.isVfx(p.key)) one(p.key, p, p.cell? {kind:'int', name:p.cell} : null);
      for(const k of [...this.sent.keys()]) if(!seen.has(k)){ this.sent.delete(k); objects[k]=false; }
      this._all=false;
    }else{
      // Between scene builds only what the scripts move, place or switch can change.
      const keys=new Set([...S.moved.keys(), ...S.disabled, ...S.placed.map(p=>p.key), ...(this._wasOff||[]), ...lockKeys]);
      for(const k of keys){
        if(this.isVfx(k)) continue;   // the scripts' effects are the page's, not objects of the scene
        const p=S.placed.find(q=>q.key===k);
        if(p){ one(k, p, p.cell? {kind:'int', name:p.cell} : null); continue; }
        const it=S.inst.get(k), r=(it && it._ref) || this.refOf(k);
        if(r) one(k, r, this.cellOfRef(k));
        else if(this.sent.has(k)){ const was=JSON.parse(this.sent.get(k)); const en=!S.disabled.has(k); if(was.enabled!==en){ was.enabled=en; this.sent.set(k, JSON.stringify(was)); objects[k]=was; } }
      }
    }
    this._wasOff=new Set(S.disabled);
    if(Object.keys(objects).length) out.objects=objects;
    // The player (the camera), the clock and the weather.
    const pp=S.posOf({player:true}), az=R && R.cam? R.cam.az : 0, c=App._scene && App._scene.centre;
    // The view's pitch for openmw.camera: the renderer's elevation, positive looking down as OpenMW's pitch is.
    const el=R && R.cam? +R.cam.el||0 : 0;
    const player={pos:pp.map(x=>Math.round(x)), yaw:Math.round(Math.atan2(-Math.cos(az), -Math.sin(az))*1e3)/1e3, pitch:Math.round(el*1e3)/1e3,
      cell:c && c.kind==='int'? Object.assign({name:c.name||'', ext:false}, c.water!=null? {water:c.water} : {}) : {name:(c && c.name)||'', ext:true, gx:Math.floor(pp[0]/8192), gy:Math.floor(pp[1]/8192)}};
    const ps=JSON.stringify(player); if(ps!==this._sentP){ this._sentP=ps; out.player=player; }
    const h=typeof $==='function' && $('#p_hour'), w=typeof $==='function' && $('#p_weather');
    out.hour=h? +h.value : 12; out.day=S.state.day; out.month=S.state.month; out.year=S.state.year;
    out.weather=w? Math.max(0, w.selectedIndex) : 0;
    out.musicPlaying=typeof WgSound==='object' && !!WgSound.place.music;
    // MWScript's globals, the actors and MWScript's locals: what changed.
    const globals={};
    for(const [k, g] of S.state.globals){ const sig=g.kind+':'+g.v; if(this._sentG.get(k)!==sig){ this._sentG.set(k, sig); globals[k]={name:g.name, kind:g.kind, v:g.v}; } }
    if(Object.keys(globals).length) out.globals=globals;
    const actors={};
    for(const [k, A] of S.actors){
      const a={hp:A.hp, mp:A.mp, fp:A.fp, max:A.max, dead:A.dead, items:Object.fromEntries(A.items),
        ai:A.ai? {kind:A.ai.kind, done:!!A.ai.done, target:A.ai.who && (A.ai.who.player? 'player' : A.ai.who.key) || null, dest:A.ai.goal||null} : null,
        combat:A.combat? (A.combat.player? 'player' : A.combat.key) : null,
        // Its AI ratings and pace, for types.Actor.stats.ai and getWalkSpeed / getRunSpeed.
        rates:A.rates||null, ...(typeof WgAI==='object' && A.move? (()=>{ const p=WgAI.speeds(A); return {walk:Math.round(p.walk), run:Math.round(p.run)}; })() : {})};
      if(typeof WgPlayLua==='object') WgPlayLua.actor(k, A, a);
      const sig=JSON.stringify(a); if(this._sentA.get(k)!==sig){ this._sentA.set(k, sig); actors[k]=a; }
    }
    if(Object.keys(actors).length) out.actors=actors;
    // The groups scripts are playing (openmw.animation's isPlaying, getActiveGroup), whole when one changes.
    const anims={}; for(const k of S.anims.keys()) anims[k]=S.animSlots(k);
    const as=JSON.stringify(anims); if(as!==this._sentAn){ this._sentAn=as; out.anims=anims; }
    const mw={};
    // Global scripts too (StartScript's), by `global:<id>`, for world.mwscript.getGlobalScript.
    for(const [k, it] of [...S.inst, ...[...S.globalRun.values()].map(g=>[g.key, g])]){
      if(!it.locals) continue;
      const vars={}; for(const [n, l] of it.locals) vars[n]=l.v;
      const m={script:it.script, vars}, sig=JSON.stringify(m);
      if(this._sentL.get(k)!==sig){ this._sentL.set(k, sig); mw[k]=m; }
    }
    if(Object.keys(mw).length) out.mwlocals=mw;
    // The journal (types.Player.quests).
    const jr={};
    for(const [k, v] of S.state.journal) if(this._sentJ.get(k)!==v){ this._sentJ.set(k, v); jr[k]=v; }
    if(Object.keys(jr).length) out.journal=jr;
    // Keys pressed over the Preview since the last frame (player scripts' hotkeys).
    if(this._keys && this._keys.length){ out.keys=this._keys; this._keys=[]; }
    // What was typed into the Lua console since (the player scripts' onConsoleCommand).
    if(this._console.length){ out.console=this._console; this._console=[]; }
    const now=performance.now(), playing=[...S.loops.keys()];
    for(const [k, until] of S.playing) if(until>now) playing.push(k);
    out.sounds=playing;
    if(this._acts.length){ out.activations=this._acts; this._acts=[]; }
    // The scripts' windows: what was clicked or typed, and the screen they are drawn on.
    if(typeof WgLuaUI==='object'){ const ev=WgLuaUI.take(); if(ev.length) out.ui=ev; out.screen=WgLuaUI.screen(); }
    if(typeof WgPlayLua==='object') WgPlayLua.add(out);
    return out;
  },

  /** One frame: sent when the last has come back (the time between is added up). */
  frame(dt){
    if(!this.running) return;
    this.vfxFrame();
    this._dt+=dt;
    if(this.busy) return;
    const step=this._dt; this._dt=0;
    let body;
    const made=performance.now();
    try{ body=JSON.stringify(this.delta(step)); }catch(e){ this.say('', 'error', 'the scene for Lua: '+String(e && e.message || e)); return; }
    this.busy=true;
    const sent=performance.now();
    return Engine.call('lua_run_step',{frame:body}).then(a=>{
      this.busy=false;
      const trip=performance.now()-sent;
      if(typeof WgPerf==='object'){
        WgPerf.trip(trip);
        // Where it went (Static 2026-11-24): the program's part says its own times (`host`), the
        // worker its reading and scripts (`status.t`); the rest is the call across and the pipe.
        const h=a && a.host, t=a && a.status && a.status.t;
        if(h && WgPerf.tripPart){
          const dec=t? +t.dec||0 : 0, run=t? +t.run||0 : 0;
          WgPerf.tripPart({page:sent-made, ipc:Math.max(0, trip-h.col-h.call), collision:h.col, pipe:Math.max(0, h.call-h.worker),
            read:dec, scripts:run, write:Math.max(0, h.worker-dec-run)});
        }
      }
      if(!this.running) return;
      if(typeof WgPerf==='object') WgPerf.time('lua.apply', ()=>this.apply(a)); else this.apply(a);
      // Each script's time this step, smoothed for the Scripts panel's cost column.
      const c=a && a.status && a.status.cost;
      if(c) for(const k of new Set([...Object.keys(c), ...this.cost.keys()])){
        const key=this.key(k), was=this.cost.get(key)||0, now=+c[k]||0;
        this.cost.set(key, was*0.9+now*0.1);
      }
    })
      .catch(e=>{ this.busy=false; if(!this.running) return; this.say('', 'error', 'OpenMW Lua stopped: '+String(e && e.message || e)); this.stop(); });
  },

  /* ---- what comes back ---------------------------------------------------------------- */

  apply(a){
    if(!a) return;
    for(const l of a.log||[]) this.say(l.path, l.kind, l.text);
    for(const e of a.effects||[]){
      const fx=this.FX[e.k];
      if(!fx){ this.say('', 'skip', 'an effect the page does not know: '+e.k); continue; }
      try{ fx.call(this, e); }catch(err){ this.say('', 'error', e.k+': '+String(err && err.message || err)); }
    }
    if(a.status) this._status=a.status;
  },
  /** A thing the scripts name by key, as the scene layer takes it. */
  thing(key){
    if(key==='player') return {player:true, key:'player', id:'player'};
    const S=WgScripts, it=S.inst.get(key); if(it) return it;
    const p=S.placed.find(q=>q.key===key); if(p) return {key, id:String(p.id).toLowerCase(), base:{pos:p.pos.slice(), rot:p.rot.slice()}};
    const r=this.refOf(key);
    return r? this.t(key, r) : null;
  },
  name(key){ const t=this.thing(key); return t? t.id : String(key); },
  FX:{
    enable(e){ const S=WgScripts; const did=e.on? S.disabled.delete(e.key) : (!S.disabled.has(e.key) && (S.disabled.add(e.key), true)); if(did){ S._dirtyScene=true; this.say('', 'do', (e.on? 'enabled ' : 'disabled ')+this.name(e.key)); } },
    place(e){
      const t=this.thing(e.key); if(!t || t.player) return;
      const ch={};
      if(e.pos) ch.pos=e.pos;
      if(e.rz!=null){ const r=WgScripts.rotOf(t); r[2]=e.rz; ch.rot=r; }
      if(e.scale!=null) ch.scale=e.scale;
      // An actor a script moves fights its own AI's walk: who did it is said, once a script and actor.
      if(e.pos && e.by && WgScripts.actorOf(t, true)){ const k='mv|'+e.by+'|'+t.key; if(!this._movedSaid) this._movedSaid=new Set(); if(!this._movedSaid.has(k)){ this._movedSaid.add(k); this.say(e.by, 'do', 'moved actor '+(t.id||t.key)); } }
      WgScripts.place(t, ch);
    },
    create(e){
      const S=WgScripts;
      S.placed.push({id:e.id, pos:e.pos, rot:[0,0,e.rz||0], scale:1, key:e.key, cell:e.cell? String(e.cell).toLowerCase() : '', from:-1, door:null, gc:false, mark:'', hist:null, moved:0});
      S._dirtyScene=true; this.say('', 'do', 'placed '+e.id+' at '+e.pos.map(Math.round).join(' '));
    },
    remove(e){
      const S=WgScripts, i=S.placed.findIndex(p=>p.key===e.key);
      if(i>=0) S.placed.splice(i, 1); else S.disabled.add(e.key);
      S._dirtyScene=true; this.say('', 'do', 'removed '+this.name(e.key));
    },
    teleportPlayer(e){ this.say('', 'do', 'teleport the player to '+(e.cell||'')+' '+(e.pos||[]).map(Math.round).join(' ')+' (the camera stays)'); },
    sound3d(e){
      const t=this.thing(e.key), S=WgScripts;
      if(e.loop){ S.loop(t, String(e.id), e.vol==null? 1 : e.vol, {run:{script:'lua'}}); return; }
      this.say('', 'do', 'playSound3d '+e.id+' at '+(t && t.id || 'the player')); S.sound(String(e.id), e.vol==null? 1 : e.vol, t && !t.player? t : null);
    },
    stop3d(e){ WgScripts.loopStop(e.key+'|'+String(e.id).toLowerCase()); },
    sound(e){ this.say('', 'do', 'playSound '+e.id); WgScripts.sound(String(e.id), e.vol==null? 1 : e.vol, null); },
    say(e){ this.say('', 'do', 'say '+e.file+(e.text? ': '+e.text : '')); WgScripts.voice(String(e.file), this.thing(e.key)); },
    anim(e){
      const t=this.thing(e.key); if(!t || t.player) return;
      const loops=e.loops==null? 0 : (e.loops<0 || e.loops>1e6)? Infinity : e.loops;
      const p=WgScripts.playAnim(e.key, String(e.group), loops, e.speed>0? e.speed : 1, 'openmw.animation', {mask:e.mask|0 || 15, queued:!!e.queued,
        startKey:e.startKey||null, stopKey:e.stopKey||null, startPoint:+e.startPoint||0});
      this.say('', 'do', 'animation '+e.group+(p? '' : ' (queued)')+' on '+this.name(e.key));
    },
    animStop(e){ WgScripts.stopAnim(e.key, e.group||''); },
    animClear(e){ WgScripts.clearQueue(e.key); },
    // OpenMW's Lua controls: `self:enableAI(false)` takes the engine's AI off the actor, and
    // `self.controls` moves it (73_wg_scripts.js `actorsFrame`).
    aiEnable(e){ const t=this.thing(e.key); const A=t && WgScripts.actorOf(t, true); if(A){ A.luaAI=e.on!==false; this.say('', 'do', 'AI '+(A.luaAI? 'back on' : 'taken off')+' '+A.id+' by a Lua script'); } },
    controls(e){ const t=this.thing(e.key); const A=t && WgScripts.actorOf(t, true); if(A) A.ctl={m:+e.m||0, s:+e.s||0, y:+e.y||0, run:!!e.run}; },
    music(e){ this.say('', 'do', 'music '+e.path); WgScripts.music(String(e.path)); },
    stopMusic(){ if(typeof WgSound==='object' && WgSound.musicStop) WgSound.musicStop(); },
    weather(e){
      const w=typeof $==='function' && $('#p_weather'); if(!w) return;
      const names=this.weathers().map(s=>String(s).toLowerCase()), i=names.indexOf(String(e.name).toLowerCase());
      if(i>=0 && w.selectedIndex!==i){ w.selectedIndex=i; w.dispatchEvent(new Event('change')); this.say('', 'do', 'weather '+names[i]); }
    },
    hour(e){ const el=typeof $==='function' && $('#p_hour'); if(el){ el.value=String(((e.v%24)+24)%24); el.dispatchEvent(new Event('input')); } },
    global(e){ const g=WgScripts.state.globals.get(e.name); if(g){ g.v=e.v; this._sentG.set(e.name, g.kind+':'+g.v); WgScripts.drawState(); } },
    mwlocal(e){
      const k=String(e.key||''), it=k.startsWith('global:')? WgScripts.globalRun.get(k.slice(7)) : WgScripts.inst.get(k);
      const l=it && it.locals && it.locals.get(e.name); if(l) l.v=l.kind==='float'? +e.v||0 : Math.trunc(+e.v||0);
    },
    journal(e){ const k=String(e.id).toLowerCase(), v=Math.trunc(+e.v||0); WgScripts.state.journal.set(k, v); this._sentJ.set(k, v); if(WgScripts.drawState) WgScripts.drawState(); this.say('', 'do', 'journal '+k+' '+v); },
    msg(e){ this.say('', 'do', 'message: '+e.text); if(typeof toast==='function') try{ toast(String(e.text), 'ok', 3000); }catch(_){ } },
    dyn(e){
      const A=WgScripts.actorOf(this.thing(e.key)); if(!A) return;
      const f=['hp','mp','fp'][e.which];
      if(e.base!=null) A.max[e.which]=e.base;
      /* The script worked from what it was last sent, some frames ago: its change is put on what the actor has now. As an
         absolute value, a script that sets fatigue every frame undid the fatigue come back since, and a blow's damage. */
      if(e.cur!=null){ const mx=+((A.max||[])[e.which])||0; A[f]=e.was!=null && e.cur>0 && !(mx>0 && e.cur>=mx)? (+A[f]||0)+(e.cur-e.was) : e.cur; }
      if(e.which===0) WgScripts.hurt(A, 0, null, null);
      WgScripts.drawState();
    },
    inv(e){
      const A=WgScripts.actorOf(this.thing(e.key)); if(!A) return;
      const k=String(e.id).toLowerCase(), now=Math.max(0, (A.items.get(k)||0)+e.n);
      if(now) A.items.set(k, now); else{ A.items.delete(k); if(typeof WgCopies==='object') WgCopies.clear(A, k); }
      this.say('', 'do', (e.n>0? 'gave ' : 'took ')+Math.abs(e.n)+' '+k+(e.n>0? ' to ' : ' from ')+A.id); WgScripts.drawState();
    },
    ai(e){
      const S=WgScripts, t=this.thing(e.key); if(!t) return;
      const o=e.opt||{}, who=o.target? this.thing(o.target) : null, d=o.dest;
      const a=e.kind==='wander'? [o.distance||0, o.duration||0, 0].concat(Array.isArray(o.idle)? o.idle : []) :
        e.kind==='travel'? (d? d : []) :
        e.kind==='activate'? [who? who.id : ''] :
        [who? (who.player? 'player' : who.id) : 'player', o.duration||0].concat(d||[]);
      S.ai(t, e.kind, a, {run:{script:'lua'}});
      const A=S.actorOf(t); if(A && A.ai && who) A.ai.who=who;
      this.say('', 'do', 'AI '+e.kind+' for '+t.id);
    },
    aiClear(e){ const A=WgScripts.actorOf(this.thing(e.key)); if(A){ A.ai=null; A.combat=null; } },
    combat(e){ const S=WgScripts, A=S.actorOf(this.thing(e.key)), foe=e.target? this.thing(e.target) : null; if(A && foe){ A.combat=foe.player? {player:true} : foe; this.say('', 'do', A.id+' attacks '+foe.id); } },
    activate(e){ const it=WgScripts.inst.get(e.key); if(it){ it._activate=true; this.say(it.script, 'do', 'activated ('+it.id+')'); } },
    ui(e){ if(typeof WgLuaUI==='object') WgLuaUI.draw(e.id, e.layer, e.tree); },
    uiDestroy(e){ if(typeof WgLuaUI==='object') WgLuaUI.remove(e.id); },
    // The Lua console (OpenMW's console/*.lua): a line printed to it, and the mode a script set.
    console(e){ this.conPut(String(e.text==null? '' : e.text), String(e.color||'ffffff')); },
    consoleMode(e){ this.conMode=String(e.mode||''); this.conDraw(); },
    // ui._setHudVisibility (I.UI.setHudVisibility, OpenMW's ToggleHUD): the scripts' HUD layer shown or hidden.
    hud(e){ this.hud=e.on!==false; if(typeof WgLuaUI==='object' && WgLuaUI.setHud) WgLuaUI.setHud(this.hud); this.say('', 'do', 'HUD '+(this.hud? 'shown' : 'hidden')); },
    vfx(e){ this.vfxAdd(e); },
    vfxStop(e){ this.vfxRemove(e); },
    // openmw.debug's toggles (luarun.lua `DEBUG`): AI and MWScript act on the Preview's own; the
    // rest are kept by the scripts and said here.
    debug(e){
      const S=WgScripts, on=e.on!==false, by=String(e.by||'');
      if(e.what==='ai'){ for(const A of (S.actors && S.actors.values? S.actors.values() : [])) A.luaAI=on; this.say(by, 'do', 'AI '+(on? 'back on' : 'off')+' for every actor (Debug.toggleAI)'); }
      else if(e.what==='mwscript'){ S.mwDebugOff=!on; this.say(by, 'do', 'MWScript '+(on? 'running again' : 'stopped')+' (Debug.toggleMWScript)'); }
      else if(e.what==='reload'){ this.say(by, 'do', 'Lua scripts started again (Debug.reloadLua)'); setTimeout(()=>{ if(S.on) S.startLua(); }, 0); }
      else if(e.what==='screenshot') this.say(by, 'do', 'screenshot asked (Debug.takeScreenshot): Views → Screenshot saves the view');
      else if(e.what==='shaders') this.say(by, 'do', 'shaders reloaded (Debug.triggerShaderReload): the Preview\'s are built in');
      else this.say(by, 'do', String(e.what).replace(/^render:/, 'render mode ')+' '+(on? 'on' : 'off')+' (kept for the scripts, not drawn in the Preview)');
    },
    // types.Lockable's lock and unlock: the same lock MWScript's GetLocked, Lock and Unlock use.
    lock(e){ if(e.level>0) WgScripts.locks.set(e.key, e.level|0); else WgScripts.unlockRef({key:e.key}); this.say('', 'do', (e.level>0? 'locked '+this.name(e.key)+' at '+(e.level|0) : 'unlocked '+this.name(e.key))); },
    // types.Door.activateDoor: said; the Preview does not turn a door.
    door(e){ this.say('', 'do', (e.open? 'opened ' : 'closed ')+this.name(e.key)+' (types.Door.activateDoor)'); },
    // core.quit: OpenMW quits to the OS; here the Lua run's scripts stop.
    quit(e){ this.say(String(e.by||''), 'do', 'core.quit: the game would quit here, so every Lua script is stopped'); },
  },

  /* ---- the Lua console ---------------------------------------------------------------- */

  /** A command typed into the Scripts panel's console, sent with the next frame. */
  consoleSend(text){
    const t=String(text==null? '' : text);
    if(!this.running){ this.conPut('OpenMW Lua is not running', 'ff2222'); return; }
    this.conPut((this.conMode? this.conMode+' ' : '')+'> '+t, 'aaaaaa');
    this._console.push(t);
  },
  conPut(text, color){
    for(const line of String(text).split('\n')) this.conLines.push({text:line, color:/^[0-9a-f]{6}$/i.test(color)? color : 'ffffff'});
    if(this.conLines.length>300) this.conLines.splice(0, this.conLines.length-300);
    this.conDraw();
  },
  conDraw(){
    const el=typeof document==='object' && document.getElementById && document.getElementById('wgScrConOut'); if(!el) return;
    const m=document.getElementById('wgScrConMode'); if(m) m.textContent=this.conMode? '('+this.conMode+')' : '';
    el.innerHTML='';
    for(const l of this.conLines.slice(-120)){ const d=document.createElement('div'); d.style.color='#'+l.color; d.textContent=l.text; el.appendChild(d); }
    el.scrollTop=el.scrollHeight;
  },

  /* ---- the scripts' effects (addVfx, world.vfx.spawn) ------------------------------------ */

  /* OpenMW draws the model on the object (MWRender::Animation::addEffect: on `boneName`, or the
     object's root) or at a place (world.vfx.spawn); a looping one stays until removed, a one-shot
     one goes when its controllers have run. Here each is an object the page places
     (WgScripts.placed, by a model id of its own in CellData.models) and draws live, so the
     scene's own mesh, particle and controller code draws it; one on an object is moved with it
     each frame. Not followed: the bone (it stands at the object's origin), the particle texture
     override and the ambient light. How long a one-shot mesh's controllers run is not known to
     the page: it is taken down after `VFX_ONCE` seconds. */
  VFX_ONCE:2,
  isVfx(key){ return String(key).startsWith('lua:vfx:'); },
  vfxAdd(e){
    const S=WgScripts;
    const model=String(e.model||'').replace(/\//g, '\\').replace(/^\\+/, '').replace(/^meshes\\/i, '');
    if(!model) return;
    const t=e.key!=null? this.thing(e.key) : null;
    if(e.key!=null && !t) return;
    const at=e.pos? e.pos.slice(0, 3).map(x=>+x||0) : S.posOf(t);
    const id='__vfx:'+model.toLowerCase();
    if(typeof CellData==='object' && CellData.models) CellData.models.set(id, model);
    const key='lua:vfx:'+(++this._vfxN);
    const ref={id, pos:at, rot:[0, 0, 0], scale:+e.scale||1, key, cell:t? S.cellOf(t) : S.cellOf({player:true}), from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
    S.placed.push(ref);
    // Drawn live (its own batches), so it can be moved with the object without a scene build.
    S._liveWant.add(key); S._needLive=true; S._dirtyScene=true;
    const now=typeof performance==='object'? performance.now() : 0;
    this.vfx.push({key, ref, on:e.key!=null? String(e.key) : null, id:String(e.id||''), world:e.key==null, until:e.loop? Infinity : now+this.VFX_ONCE*1000});
    if(e.bone && !this._vfxBone){ this._vfxBone=true; this.say('', 'skip', 'addVfx: drawn at the object\'s origin; the bone it names ('+e.bone+') is not followed'); }
    this.say('', 'do', 'vfx '+model+(t? ' on '+(t.id||t.key) : ' at '+at.map(Math.round).join(' '))+(e.loop? ' (looping)' : ''));
  },
  /** removeVfx (`id`), removeAllVfx (no id), world.vfx.remove (`world`, its id; '' the ones without one). */
  vfxRemove(e){
    const keep=[];
    for(const v of this.vfx){
      const hit=e.world? (v.world && v.id===String(e.id||'')) : (v.on===String(e.key) && (e.id==null || v.id===String(e.id)));
      if(hit) this.vfxDrop(v); else keep.push(v);
    }
    this.vfx=keep;
  },
  vfxDrop(v){
    const S=WgScripts, i=S.placed.indexOf(v.ref);
    if(i>=0) S.placed.splice(i, 1);
    S.moved.delete(v.key); S._liveWant.delete(v.key); S._dirtyScene=true;
  },
  /** Each frame: a one-shot one past its time taken down; one on an object moved to where the object is. */
  vfxFrame(){
    if(!this.vfx.length) return;
    const S=WgScripts, now=performance.now(), keep=[];
    for(const v of this.vfx){
      const t=v.on!=null? this.thing(v.on) : null;
      if(now>=v.until || (v.on!=null && (!t || S.disabled.has(v.on)))){ this.vfxDrop(v); continue; }
      keep.push(v);
      if(t) S.place({key:v.key, ref:v.ref}, {pos:S.posOf(t)});
    }
    this.vfx=keep;
  },
  vfxClear(){ for(const v of this.vfx) this.vfxDrop(v); this.vfx=[]; },
  /** For the panel: the last frame's count of running scripts. */
  status(){ return this._status; },
};
