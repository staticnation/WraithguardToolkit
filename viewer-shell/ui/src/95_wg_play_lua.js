/* =====================================================================================
   Wraithguard: OpenMW Lua mods in Play (viewer-shell/PLAY_LUA.md).

   The Lua itself runs as in the Preview (74_wg_lua.js, viewcore luarun.lua); this file gives
   it Play's player and does what the scripts ask of it (viewcore luaplay.lua is the other
   side):
   - sent with each frame, the parts that changed: attributes, skills, level, class, what is
     worn and readied, effects in force, the bounty, factions, the menus that are open, the
     camera, the keys and mouse buttons by the game actions they mean;
   - done for them: those same things changed, menus opened and closed, a mod's window in
     place of the game's, spells and effects, the player moved, their look and controls;
   - asked of them first, where a mod can change what happens: an activation, a skill's use and a
     skill's raise by a trainer, a book or a sentence (OpenMW's I.SkillProgression), a blow on
     someone a mod watches (I.Combat);
   - the session: what the scripts save is kept in the browser with Play's own session.
   Each mod is on or off in the Lua mods panel. Play keeps its own switches, apart from the Preview's: every Lua mod of
   the load order and OpenMW's own scripts run at first, as in the game (MWSE's few calls are off), and a tick box at the
   panel's top turns them all on or off (Static 2026-12-25). While Play runs, the Scripts panel's switches are Play's.
   A menu open or a script's pause holds the world, and the scripts run on.

   Other modules' functions are put behind this one's at the end of the file (`hook`), so
   that without a Lua mod turned on Play runs exactly as it did.
   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayLua={
  live:false,            // Play has the Lua: its player is sent
  standing:false,        // the world stood still this frame (told to the scripts)
  _sent:new Map(), _events:[], _hold:new Set(), _btn:new Set(), _press:[], _mouse:[], _wheel:null, _mm:[0, 0],
  virtual:[],            // the UI modes scripts opened that no window of Play's stands for
  hidden:new Set(),      // the game windows a mod draws in their place (I.UI.registerWindow)
  over:{move:false, combat:false, ui:false}, ctl:null,
  _opening:new Map(), _blow:null, _blows:new Map(), _blowN:0, _acting:null, _target:null,
  saved:null, SAVE:'wgPlayLua', AUTOSAVE:120000, _savedAt:0, _saving:null,

  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  player(){ const S=this.S(); return S && S.actors? S.actors.get('player')||null : null; },
  running(){ return this.live && WgLua.running; },
  /** What the scripts have (the last answer's `status.play`), or null. */
  st(){ const s=this.running() && WgLua._status; return (s && s.play)||null; },
  /** Whether the Lua is answering (a question to it is not left hanging). */
  answering(){ return this.running() && !!this.st() && performance.now()-(this._heard||0)<1500; },

  /* ---- starting, saving, stopping ------------------------------------------------------------ */

  /* Play's own Lua switches: the keys turned off (`WgLua.key`), kept in the browser; none at first but MWSE's. */
  OFF:'wgPlayLuaOff',
  offs(){
    if(!this._offs){ let v=null; try{ v=JSON.parse(localStorage.getItem(this.OFF)||'null'); }catch(_){}
      this._offs=new Set(Array.isArray(v)? v.map(String) : ['@mwse']); }
    return this._offs;
  },
  keepOffs(){ try{ localStorage.setItem(this.OFF, JSON.stringify([...this.offs()])); }catch(_){} },
  isOff(p){ return this.offs().has(WgLua.key(p)); },
  /** Every switch Play knows: OpenMW's own scripts, MWSE's, and each script of the load order. */
  async known(){
    let list=[]; try{ list=await WgLua.scriptList(); }catch(_){}
    return this._known=['@builtins', '@mwse', ...list.map(r=>r.path)].map(p=>WgLua.key(p));
  },
  /** Play's switches as WgLua's while Play runs (its `keepOn` writes them back here, not to the Preview's). */
  keepOn(on){ const o=this.offs(); for(const k of this._known||[]) if(on.has(k)) o.delete(k); else o.add(k); this.keepOffs(); },
  /** Turn scripts on or off in Play: WgLua's while Play runs (which starts the Lua again), else only Play's list. */
  setOff(paths, off){
    if(this.live && WgLua.keepOn){ WgLua.setOff(paths, off); return; }
    const o=this.offs(); for(const p of [].concat(paths)){ const k=WgLua.key(p); if(off) o.add(k); else o.delete(k); }
    this.keepOffs();
  },
  /** Play holds the screen: the Lua (again) with its player, and with what its scripts saved. */
  async begin(){
    const S=this.S(); if(!S) return false;
    if(!this.live){ this._preview=WgLua.running; this._previewOn=new Set(WgLua.on); }   // the Preview's own run and switches, back on leave
    { const known=await this.known(), o=this.offs(); WgLua.on=new Set(known.filter(k=>!o.has(k))); WgLua.keepOn=on=>this.keepOn(on); }
    this.reset(); this.live=true; this.listen();
    const n=this._run=(this._run|0)+1;
    for(let i=0; i<200 && n===this._run && !(S._globalsRead && this.player()); i++) await new Promise(r=>setTimeout(r, 50));
    if(typeof WgMenus==='object') await WgMenus.load();
    if(n!==this._run || !WgPlay.on) return false;
    if(WgLua.running) await WgLua.stop();       // the Preview's own run, without a player
    // OpenMW's own scripts alone are no reason to start it: Play's own camera, controls and windows stand in for them.
    if(![...WgLua.on].some(k=>k!=='@builtins' && k!=='@mwse')) return false;
    await WgLua.start();
    return WgLua.running;
  },
  reset(){
    this.release();     // the keys and the field of view a script held
    this._sent.clear(); this._events=[]; this._press=[]; this._mouse=[]; this._wheel=null; this._mm=[0, 0]; this._hold.clear(); this._btn.clear();
    this.virtual=[]; this.hidden.clear(); this.over={move:false, combat:false, ui:false}; this.ctl=null; this._opening.clear(); this._acting=null; this._contSig=null; this._target=null;
    this.standing=false; this.god=false; this._savedAt=Date.now();
    for(const b of this._blows.values()) this.strike(b);
    this._blows.clear();
  },
  /** What the Lua starts with (74_wg_lua.js `start`): the player, and what was saved under this character's name. */
  extra(extra){
    if(!this.live) return extra||null;
    this._sent.clear();
    const S=this.S(), P=WgPlay.session||{}, fresh=!!(P.plan && P.plan.newGame && !P.luaBegun), out={};
    WgLua._sentA.clear(); WgLua._sentJ.clear(); WgLua._sentP='';
    // What was pressed or happened while it started waits for the first frame.
    const mine={_events:[], _press:[], _mouse:[], _wheel:null, _mm:[0, 0], _wantSave:false}, its={_keys:[], _acts:[], _console:[]};
    const swap=(o, q)=>{ for(const k of Object.keys(q)){ const v=o[k]; o[k]=q[k]; q[k]=v; } };
    // A mod window's clicks and typing too (75_wg_luaui.js `take`).
    const ui=typeof WgLuaUI==='object'? WgLuaUI : null, theirs=ui? {events:[]} : null;
    swap(this, mine); swap(WgLua, its); if(ui) swap(ui, theirs);
    let f; try{ f=WgLua.delta(0); }finally{ swap(this, mine); swap(WgLua, its); if(ui) swap(ui, theirs); }
    for(const k of ['player', 'hour', 'day', 'month', 'year', 'weather', 'globals', 'actors', 'journal', 'play']) if(f[k]!==undefined) out[k]=f[k];
    out.play=Object.assign(out.play||{}, {newGame:fresh});
    if(!fresh){ const d=this.read(); if(d) out.saved=d; }
    P.luaBegun=true;
    // The first frame sends the whole scene again.
    WgLua.sent.clear(); WgLua._all=true; this._sent.clear();
    return Object.assign({}, extra||{}, {state:out});
  },
  read(){
    const A=this.player();
    let d=this.saved; if(!d) try{ if(localStorage.getItem('wgPlaySession')) d=JSON.parse(localStorage.getItem(this.SAVE)||'null'); }catch(_){}
    return d && d.data && A && d.name===(A.name||'')? d.data : null;
  },
  /** Asks the scripts for what they save (`onSave`), and keeps it. Resolves when it is kept, or after 3 s. */
  save(){
    if(!this.running()) return Promise.resolve(false);
    if(this._saving) return this._saving;
    this._savedAt=Date.now();
    return this._saving=new Promise(done=>{
      this._saveDone=done; this._wantSave=true;
      const t0=Date.now(), ask=()=>{
        if(!this._saveDone) return;
        if(!WgLua.running || Date.now()-t0>3000){ this.kept(null); return; }
        if(!WgLua.busy) WgLua.frame(0);
        setTimeout(ask, 60);
      };
      ask();
    });
  },
  kept(data){
    const done=this._saveDone; this._saveDone=null; this._saving=null; this._wantSave=false;
    if(data){
      const A=this.player();
      this.saved={name:(A && A.name)||'', data};
      try{ localStorage.setItem(this.SAVE, JSON.stringify(this.saved)); }
      catch(_){ WgLua.say('', 'warn', 'what the Lua mods saved does not fit in the browser\'s storage: it is kept until the program closes'); }
    }
    if(done) done(!!data);
  },
  /** A new character: nothing of the last one's. */
  forget(){ this.saved=null; try{ localStorage.removeItem(this.SAVE); }catch(_){} },
  async leave(){
    if(!this.live) return;
    this.unlisten(); this.release();
    { const r=document.getElementById('wgLuaUI'); if(r) r.style.zIndex='6'; }
    const n=this._run=(this._run|0)+1;
    await this.save();
    if(n!==this._run) return;           // entered again meanwhile
    this.reset(); this.live=false;
    await WgLua.stop();
    WgLua.keepOn=null; if(this._previewOn){ WgLua.on=this._previewOn; this._previewOn=null; }
    const S=this.S(), again=this._preview; this._preview=false;
    if(again && S && S.on && n===this._run) await S.startLua();
  },

  /* ---- the frame: whether the world stands, and at what pace --------------------------------- */

  /** 73_wg_scripts.js `frame`: `menus`, a window of Play's is up. Answers whether the world stands; the scripts run then
   *  too (`onFrame`, the menus' own events). With OpenMW's UI script on, its pause decides (I.UI.setPauseOnMode). */
  stands(menus, dt){
    if(!this.running()) return menus;
    const st=this.st()||{}, modes=this.modes(), sig=modes.join();
    if(sig!==this._modeSig){ this._modeSig=sig; this._modeAt=performance.now(); }
    const settled=performance.now()-this._modeAt>250;
    const stand=menus? !(st.ui && modes.length && settled && !st.paused) : !!st.paused;
    this.standing=stand;
    if(stand) WgLua.frame(dt);
    return stand;
  },
  /** world.setSimulationTimeScale on what the scripts' world does (actors, spells, arrows); the player's own step is not scaled. */
  scaled(dt){ const st=this.st(), k=st && st.scale!=null? +st.scale : 1; return k===1 || !(k>=0)? dt : dt*k; },
  tick(){
    if(!this.running()) return;
    // The mods' own windows: over the HUD, and over the game's menus while those are up.
    { const r=document.getElementById('wgLuaUI'), z=WgMenus.holds() || (typeof WgTalk==='object' && WgTalk.open)? '311' : '45'; if(r && r.style.zIndex!==z) r.style.zIndex=z; }
    if(Date.now()-this._savedAt>this.AUTOSAVE && !this._saving) this.save();
    for(const [id, b] of this._blows) if(performance.now()-b.t>1500){ this._blows.delete(id); this.strike(b); }
    if(this._acting && performance.now()-this._acting.at>1500) this._acting=null;
    if(this.ctl && this.ctl.move) this.drive(this.ctl);
  },

  /* ---- what is sent -------------------------------------------------------------------------- */

  r(x, k){ k=k||1000; return Math.round((+x||0)*k)/k; },
  /** What is added to an attribute or skill just now (worn enchantments, absorbs, what scripts added) and its damage:
   *  [in the array, damage, beside it]. A value a Drain took below 0 stays negative here: the Lua's stat API is a modding
   *  API that shows the current value as it is (OpenMW, MWSE), not one of the game's reads, which take it as 0
   *  (cs-ghidra/archive/r73_reading_list.md). */
  mods(A, kind, i){
    let m=0;
    for(const [k, j, d] of A._enchDid||[]) if(k===kind && j===i) m+=+d||0;
    for(const x of A.dots||[]) if(x.fam && x.fam.kind===kind && x.fam.i===i) m-=+x.v||0;
    for(const B of this.S().actors.values()) for(const x of B.dots||[]) if(x.gain===A && x.fam && x.fam.kind===kind && x.fam.i===i) m+=+x.v||0;
    const L=A._luaMod||{}, D=A._luaDmg||{}, k=kind+i;
    return [m+(+L[k]||0), +D[k]||0, kind==='attr' && i===0? (A.move && +A.move.strengthMod)||0 : 0];
  },
  rows(A, kind, arr){ return arr.map((v, i)=>{ const [m, d, beside]=this.mods(A, kind, i); return [this.r(v-m+d), this.r(m+beside), this.r(d)]; }); },
  ATTR_OF:new Set([17, 22, 74, 79, 85]), SKILL_OF:new Set([21, 26, 78, 83, 89]),
  /** The effects in force: [effect, attribute or skill or -1, magnitude, source, seconds left, duration, least, most, kind] (luaplay.lua). */
  effects(A){
    const out=[], M=typeof WgMenus==='object'? WgMenus : null, row=(...x)=>{ x[3]=String(x[3]).replace(/^ench:/, ''); out.push(x); };
    for(const x of A._mg||[]) row(x.e, -1, this.r(x.v!=null? Math.abs(x.v) : x.m||1), x.k||'', Math.ceil(x.left), x.dur||0, this.r(x.v!=null? Math.abs(x.v) : x.m||1), this.r(x.v!=null? Math.abs(x.v) : x.m||1), 0);
    for(const x of A.dots||[]){
      const m=x.fam? x.v : x.slot!=null? Math.abs(x.v) : x.mag!=null? x.mag : x.lo;
      row(x.e, x.fam? x.fam.i : -1, this.r(m), x.k||'', Math.ceil(x.left), x.dur||0, this.r(x.lo!=null? x.lo : m), this.r(x.hi!=null? x.hi : m), 0);
    }
    const constant=(fx, src, kind)=>{ for(const e of fx||[]) row(e[0], this.SKILL_OF.has(e[0])? e[1] : this.ATTR_OF.has(e[0])? e[2] : -1, this.r(((+e[6]||0)+(+e[7]||0))/2)||1, src, -1, 0, +e[6]||0, +e[7]||0, kind); };
    if(M && M.D){
      for(const id of A.equipped||[]){ const it=M.item(id), en=it.ench && M.rec('ench', it.ench); if(en && en.type===3) constant(en.fx, id, 1); }
      const F=typeof WgPlayFight==='object' && WgPlayFight.started? WgPlayFight : null, mine=[...((A.key==='player'? A.spells : A.cspells)||[])];
      // A storm's blight with nothing started has no effect in force (95_wg_play_fight.js `blightStep`).
      for(const k of A.key==='player' && F? F.started(A, mine) : mine){ const sp=M.rec('spells', k); if(sp && sp.type>=1 && sp.type<=4) constant(sp.fx, k, 2); }
    }
    for(const [k, v] of Object.entries(A._luaFx||{})) if(v){ const [e, a]=k.split('|'); row(+e, +a, this.r(v), '', -1, 0, this.r(v), this.r(v), 2); }
    return out;
  },
  SLOT:{helmet:0, cuirass:1, greaves:2, lpauldron:3, rpauldron:4, lhand:5, rhand:6, boots:7, shirt:8, pants:9, skirt:10, robe:11, ring:12, amulet:14, belt:15, weapon:16, shield:17, ammo:18},
  worn(A){
    const M=WgMenus, out=[]; let ring=0;
    for(const id of A.equipped||[]){ const s=this.SLOT[M.slotOf(M.item(id))]; if(s!=null) out.push([s===12? 12+(ring++? 1 : 0) : s, id]); }
    return out.sort((a, b)=>a[0]-b[0]);
  },
  AR:[0, 1, 3, 4, 2, 7, 5, 6, 17],      // the fight's armor slots (helmet .. shield) as OpenMW's
  /** An actor's part (74_wg_lua.js `delta`), into `a`: attributes, skills, level, effects, what it wears. */
  actor(k, A, a){
    if(!this.live) return;
    const S=this.S(), pl=k==='player', F=A.fight||{};
    if(pl && typeof WgPlayFight==='object') WgPlayFight.sheet(S, A);
    const attr=A.stat? A.stat.attr : F.sheet && F.sheet.attrs, skill=A.stat && !A.stat.guessSkill? A.stat.skill : F.skills;
    if(attr) a.attributes=this.rows(A, 'attr', [...attr].slice(0, 8).map(Number));
    if(skill) a.skills=this.rows(A, 'skill', [...skill].slice(0, 27).map(Number));
    if(pl) return;
    a.level=S.levelOf? S.levelOf(A) : A.level|0;
    a.fx=this.effects(A);
    a.eq=(F.armor||[]).filter(p=>p.id).map(p=>[this.AR[p.slot], p.id]);
    const g=F.gear||{}; if(g.weapon) a.eq.push([16, g.weapon]); if(g.ammo) a.eq.push([18, g.ammo]);
    const cb=A._cb; a.stance=cb && (cb.cast || cb.mode==='spell')? 2 : cb && cb.drawn? 1 : 0;
    const W=typeof WgAI==='object'? WgAI : null, d=W && W.dispOf && A.tag==='NPC_'? W.dispOf(A) : null; if(d!=null) a.dispNow=Math.max(0, Math.min(100, Math.round(d)));
    const m=typeof WgPlaySvc==='object' && WgPlaySvc.merchants && WgPlaySvc.merchants.get(k); if(m) a.gold=Math.trunc(+m.gold||0); else if(A._luaGold!=null) a.gold=A._luaGold;
    if(F.spells && F.spells.length) a.spells=[...F.spells];
  },
  classRec(A){ const c=typeof WgMenus==='object' && WgMenus.classOf(A); return c? {id:String(c.id||c.n||'custom').toLowerCase(), name:c.n||c.id, major:c.major||[], minor:c.minor||[], attrs:c.attrs||c.attr||[], spec:c.spec|0} : null; },
  /** The player and Play's state, whole; `add` sends what changed of it. */
  state(){
    const S=this.S(), A=this.player(), M=WgMenus, F=WgPlayFight, R=App.R, C=typeof WgChargen==='object'? WgChargen : null; if(!A) return null;
    const cls=this.classRec(A), W=typeof WgWalk==='object'? WgWalk.st : {}, fly=R && R.fly, vel=(fly && fly.vel)||[0, 0, 0], cb=A._cb||{};
    const o=(App._scene && App._scene.origin)||[0, 0], at=e=>[this.r(e[0]+o[0], 10), this.r(e[1]+o[1], 10), this.r(e[2], 10)];
    const pace=typeof WgAI==='object' && A.move? WgAI.speeds(A) : null;
    const water=R && R.water? R.water.z : null, eye=R && R._eye? R._eye() : [0, 0, 0];
    const off={}; if(C) for(const k of C.off) off[k]=true; if(S.controlsOff) off.controls=true;
    const g=S.global? S.global('chargenstate') : null, ts=S.global? S.global('timescale') : null;
    const st={
      name:A.name||'', race:String(A.race||'').toLowerCase(), male:A.sex!=='f', head:A.head||'', hair:A.hair||'', class:cls? cls.id : String(A.cls||'').toLowerCase(), classRec:cls||false,
      level:A.level||1, levelProgress:A.levelProgress|0, reputation:+A.reputation||0, attrCount:(A.attrCount||new Array(8).fill(0)).slice(), specCount:(A.specCount||[0, 0, 0]).slice(),
      progress:(A.skillXp||[]).map((x, i)=>this.r((+x||0)/Math.max(0.001, F.requirement(A, i)))),
      burden:this.r(M.burden(A), 100), capacity:this.r(M.capacity(A), 100), walk:Math.round(pace? pace.walk : 0), run:Math.round(pace? pace.run : 0), pace:Math.round(Math.hypot(vel[0], vel[1])),
      swimming:!!(R && R.walk && water!=null && isFinite(water) && water-(eye[2]-116)>80), ground:!(R && R.walk && R.walkSt && R.walkSt.ground===false),
      stuck:!!F.stuck(), down:A.down>0, sign:String(A.sign||'').toLowerCase(), crime:S.bounty? S.bounty() : 0, chargen:!!(g && +g.v>0),
      factions:Object.fromEntries([...new Set([...((A.factions && A.factions.keys && A.factions.keys())||[]), ...((A.facRep && A.facRep.keys())||[])])].map(k=>
        [k, [A.factions && A.factions.has(k)? (+A.factions.get(k)||0)+1 : 0, (A.facRep && A.facRep.get(k))||0, !!(A.facOut && A.facOut.has(k))]])),
      werewolf:typeof WgAI==='object' && !!WgAI.playerWerewolf,
      equipped:this.worn(A), cond:this.conditions(A), charge:Object.fromEntries(A._charge||[]), copies:this.copies(A),
      stance:cb.magic? 2 : cb.drawn || cb.draw? 1 : 0, ready:A.readyMagic? [A.readyMagic.kind, A.readyMagic.id] : false,
      spells:F.spellIds(A), powers:Object.fromEntries([...(A._powers||[])].filter(([, t])=>t+24>F.hours(S)).map(([k])=>[k, true])), fx:this.effects(A),
      off, shut:Object.fromEntries(Object.entries(M.allowed).filter(([, v])=>!v).map(([k])=>[k[0].toUpperCase()+k.slice(1), true])),
      modes:this.modes(), windows:this.windows(), standing:this.standing, held:[...this._hold], buttons:[...this._btn], watched:this.watched(),
      cam:R && R.cam? {mode:R.thirdDist>0? 2 : 1, pos:at(R.cameraEye()), eye:at(eye), dist:R.thirdDist>0? this.r(R.cam.dist, 10) : 0, fov:R.fovY? this.r(R.fovY()) : 1, base:WgPlay._fovFn? this.r(WgPlay._fovFn()) : 1} : null,
      timescale:ts && +ts.v>0? +ts.v : null,
    };
    const D=M.D; if(D && D.skills) st.gains=Array.from({length:27}, (_, i)=>((D.skills[i]||{}).use)||[1, 1, 1, 1]);
    return st;
  },
  conditions(A){
    const out={};
    for(const [id] of A.items||[]){ const h=WgMenus.item(id).health; if(h>0){ const c=WgMenus.condition(A, id, h); if(c!==h) out[id]=this.r(c); } }
    return out;
  },
  /** The kinds whose copies are not all alike (`WgCopies`): {id: [[which, count, condition or uses, charge, worn]...]},
   *  each row its own object to the Lua, as OpenMW keeps a copy with its own data apart from the stack. `which` is the
   *  row's `at` as a string ('w' the one in use, 'f' those as new, a number for the others); a kind of one row is left out
   *  (its object is the kind's, as before). */
  // TODO(guess): a worn copy apart from its kind's others, and a tool's uses as its condition (TODO.md, Play's Lua guesses).
  copies(A){
    const out={}, C=typeof WgCopies==='object'? WgCopies : null; if(!C || !A.items) return out;
    for(const [id, n] of A.items){
      if(Math.abs(n|0)<2 || C.whole(id)) continue;
      const has=m=>!!(A[m] && A[m].has(id));
      if(!(A._spare && A._spare.has(id)) && !(A.equipped && A.equipped.has(id)) && !has('_cond') && !has('_tools') && !has('_charge')) continue;
      const rows=C.list(A, id); if(rows.length<2) continue;
      out[id]=rows.map(x=>{ const d=x.d||{}, c=d.c!=null? d.c : d.u; return [String(x.at), x.n, c!=null? this.r(c) : null, d.q!=null? this.r(d.q) : null, x.worn? 1 : 0]; });
    }
    return out;
  },
  /** A row's `at` as the Lua sent it back. */
  atOf(at){ at=String(at==null? '' : at); return /^\d+$/.test(at)? +at : at; },
  /** A copy's condition (`k` 'c', or 'u' for a tool's uses) or charge ('q') set by a script: a row of several copies is
   *  one stack's data, so all of them change (cut out and given back with it). */
  copySet(A, id, at, k, v){
    const C=WgCopies, r=WgMenus.item(id); at=this.atOf(at);
    if(k==='c' && (r.t==='REPA' || r.t==='LOCK' || r.t==='PROB')) k='u';
    if(at==='w' || at===''){ const d=Object.assign({}, C.active(A, id)||{}); d[k]=v; C.setActive(A, id, C.norm(id, d)); return; }
    const row=C.list(A, id).find(x=>x.at===at); if(!row) return;
    const d=Object.assign({}, row.d||{}, {[k]:v}), got=C.take(A, id, row.n, at==='f'? 'f' : row.d);
    C.give(A, id, got.n, new Array(got.n).fill(0).map(()=>Object.assign({}, d)));
  },
  /** Whether an NPC near could see the player: asked once a second (it casts rays). */
  watched(){
    const t=performance.now();
    if(!(t-(this._watchT||-1e9)<1000)){ this._watchT=t; try{ this._watch=typeof WgPlayRest==='object' && !!WgPlayRest.seen(); }catch(_){ this._watch=false; } }
    return !!this._watch;
  },
  /** The frame's `play`: what changed since the last one sent, and what happened. */
  add(out){
    if(!this.live) return;
    this.containers();
    const st=this.state(), p={}; if(!st) return;
    for(const [k, v] of Object.entries(st)){ const s=JSON.stringify(v); if(this._sent.get(k)!==s){ this._sent.set(k, s); if(v!=null) p[k]=v; } }
    if(p.modes) this._setAt=null;
    if(p.modes && this._target) p.target=this._target;
    if(this._events.length){ p.events=this._events; this._events=[]; }
    if(this._press.length){ p.actions=this._press; this._press=[]; }
    if(this._mouse.length){ p.mouse=this._mouse; this._mouse=[]; }
    if(this._wheel){ p.wheel=this._wheel; this._wheel=null; }
    if(this._mm[0] || this._mm[1]){ p.mm=this._mm; this._mm=[0, 0]; }
    if(this._wantSave){ p.save=true; this._wantSave=false; }
    out.play=p;
  },
  /** What the scene's containers hold, read once a scene: a script may look into one nobody has opened. */
  containers(){
    const S=this.S(), sig=(S._sceneKey||'')+'/'+S.actorDefs.size; if(sig===this._contSig) return;
    this._contSig=sig;
    for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]){
      const d=r && r.key && S.actorDefs.get(String(r.id).toLowerCase());
      if(d && d.tag==='CONT') S.actorOf(S.inst.get(r.key)||{key:r.key, id:String(r.id).toLowerCase(), ref:r}, true);
    }
  },
  event(e){ if(this.running()){ this._events.push(e); if(this._events.length>200) this._events.shift(); } },

  /* ---- the keys and the mouse ---------------------------------------------------------------- */

  /** Play's actions as OpenMW numbers them (openmw.input's ACTION). */
  ACTION:Object.assign({forward:7, back:8, left:5, right:6, use:10, activate:9, readyItem:28, readyMagic:29, sneak:24, run:17, alwaysRun:23, autoRun:12, jump:11,
    nextWeapon:21, prevWeapon:20, nextSpell:19, prevSpell:18, pov:30, menu:3, journal:14, rest:13, quickMenu:41, quickSave:25, quickLoad:26},
  Object.fromEntries(Array.from({length:10}, (_, i)=>['quick'+(i+1), 31+i]))),
  act(ids, down){
    for(const id of ids){ const n=this.ACTION[id]; if(n==null) continue;
      if(down && !this._hold.has(n)){ this._hold.add(n); this._press.push(n); } else if(!down) this._hold.delete(n); }
  },
  listen(){
    this.unlisten();
    const typing=t=>!!(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.tagName==='SELECT' || t.isContentEditable));
    const ours=e=>!(e.target && e.target.closest && e.target.closest('header, #toolbar, #wgPlayMods, #wgPlayCard'));
    const button=(b, down)=>{
      const n=[1, 2, 3, 4, 5][b]; if(!n || this._btn.has(n)===down) return;
      if(down) this._btn.add(n); else this._btn.delete(n);
      this._mouse.push([n, down]);
      const g=[0, 2, 1][b]; if(g==null) return;
      this.act(WgPlay.ACTIONS.map(x=>x[1]).filter(id=>WgPlay.mouseOf(id)===g), down);
    };
    const on=[
      ['keydown', e=>{ if(!this.running() || e.repeat || typing(e.target)) return;
        // A mod's own window on the screen: Esc shuts it, as it shuts the game's.
        if(e.code==='Escape' && this.virtual.length){ e.preventDefault(); e.stopPropagation(); this.virtual.pop(); if(WgPlay.syncLook) WgPlay.syncLook(); return; }
        this.act(WgPlay.actionsFor(e.code), true); }],
      ['keyup', e=>this.act(WgPlay.actionsFor(e.code), false)],
      ['pointerdown', e=>{ if(this.running() && ours(e)) button(e.button, true); }],
      // A button pressed or let go while another is down comes as a move that names it.
      ['pointermove', e=>{ if(!this.running()) return; this._mm[0]+=+e.movementX||0; this._mm[1]+=+e.movementY||0;
        if(e.button>=0) button(e.button, !!(e.buttons&([1, 4, 2, 8, 16][e.button]||0))); }],
      ['pointerup', e=>button(e.button, false)],
      ['wheel', e=>{ if(!this.running() || !ours(e)) return; const w=this._wheel||(this._wheel=[0, 0]), v=-Math.sign(e.deltaY||0); w[0]+=v; w[1]+=Math.sign(e.deltaX||0); if(v) this._press.push(v>0? 48 : 49); }],
      ['blur', ()=>{ this._hold.clear(); this._btn.clear(); }],
    ];
    for(const [n, f] of on) window.addEventListener(n, f, n==='wheel'? {capture:true, passive:true} : true);
    this._off=()=>{ for(const [n, f] of on) window.removeEventListener(n, f, true); };
  },
  unlisten(){ if(this._off){ this._off(); this._off=null; } },

  /** A script moves the player (`self.controls` with its own numbers, or I.Controls' overrides): the body's keys by them. */
  drive(c){
    const k=App.R && App.R.fly && App.R.fly.keys; if(!k) return;
    if(typeof WgMenus==='object' && WgMenus.holds()) return;
    k.W=c.m>0.5; k.S=c.m<-0.5; k.D=c.s>0.5; k.A=c.s<-0.5; k.C=!!c.sneak;
    const h=WgPlay._held||(WgPlay._held={}); h.run=!!c.run!==!!h.alwaysRun;
  },
  /** The movement keys and the pace `drive` held are let go (a Run key still down repeats, and so holds again). */
  undrive(){
    const k=App.R && App.R.fly && App.R.fly.keys;
    if(k) for(const n of ['W', 'S', 'A', 'D', 'C', 'J']) k[n]=false;
    if(WgPlay._held) WgPlay._held.run=false;
  },
  release(){
    if(this.ctl) this.undrive();
    if(this.ctl && this.ctl.use) WgPlayFight.release();
    this.ctl=null;
    if(this._fov && App.R && App.R.fovY===this._fov){ if(WgPlay._fovFn) App.R.fovY=WgPlay._fovFn; else delete App.R.fovY; App.R.dirty=true; }
    this._fov=null;
    const xh=WgPlay._hud && WgPlay._hud.querySelector('.xh'); if(xh) xh.style.visibility='';
  },

  /* ---- the menus as OpenMW's UI modes --------------------------------------------------------- */

  CHARGEN:{name:'ChargenName', race:'ChargenRace', choice:'ChargenClass', quiz:'ChargenClassGenerate', result:'ChargenClassGenerate', pick:'ChargenClassPick', create:'ChargenClassCreate',
    birth:'ChargenBirth', review:'ChargenClassReview'},
  SERVICE:{barter:'Barter', training:'Training', travel:'Travel', spells:'SpellBuying', repair:'MerchantRepair', spellmaking:'SpellCreation', enchanting:'Enchanting'},
  DIALOG:{MenuAlchemy:'Alchemy', MenuEnchantment:'Enchanting', MenuContents:'Container', MenuRestWait:'Rest', MenuLevelUp:'LevelUp', MenuBook:'Book', MenuScroll:'Scroll', MenuJournal:'Journal'},
  /** The modes whose windows are up, the last on top; then the ones only scripts show. */
  own(){
    const out=[], C=typeof WgChargen==='object'? WgChargen : null, V=typeof WgPlaySvc==='object'? WgPlaySvc : null;
    if(WgMenus.open) out.push('Interface');
    if(typeof WgTalk==='object' && WgTalk.open) out.push('Dialogue');
    if(V && V.open){ const m=V.kind==='repair' && V.toolId? 'Repair' : this.SERVICE[V.kind]; if(m) out.push(m); }
    for(const d of WgMenus._dlg){ const m=this.DIALOG[d.name]; if(m) out.push(m); }
    if(C && C.menu && this.CHARGEN[C.menu]) out.push(this.CHARGEN[C.menu]);
    // A sentence served, and a load screen: the bar alone through a door, the splash picture's at a game's start or a load.
    // TODO(guess): when OpenMW pushes Jail, Loading and LoadingWallpaper (TODO.md, Play's Lua guesses).
    if(this._jail>0) out.push('Jail');
    if(typeof WgPlay==='object' && WgPlay.loadingScreen && WgPlay.loadingScreen()) out.push(typeof WgPlaySplash==='object' && WgPlaySplash.shown? 'LoadingWallpaper' : 'Loading');
    return out;
  },
  modes(){
    const out=this.own(), t=performance.now();
    for(const [m, at] of this._opening){ if(out.includes(m) || t-at>3000) this._opening.delete(m); else out.push(m); }
    return out.concat(this.virtual.filter(m=>!out.includes(m)));
  },
  WINDOW:{Stats:'stats', Map:'map', Inventory:'inventory', Magic:'magic'},
  /** The windows of a mode by OpenMW's window ids, where they are not the mode's own name (luaplay.lua MODE_WINDOWS says the
   *  same). Character creation and the load screens have none a script can name. */
  // TODO(guess): read OpenMW's scripts/omw/ui.lua windows by mode (TODO.md, Play's Lua guesses).
  MODE_WINDOWS:{Barter:['Trade', 'Inventory'], Container:['Container', 'Inventory'], Companion:['Companion', 'Inventory'], Rest:['WaitDialog'], LevelUp:['LevelUpDialog'],
    Jail:['JailScreen'], Enchanting:['EnchantingDialog'], QuickKeysMenu:['QuickKeys'], Loading:[], LoadingWallpaper:[], MainMenu:[]},
  windowsOf(m){ return this.MODE_WINDOWS[m] || (m.startsWith('Chargen')? [] : [m]); },
  windows(){
    const out=[];
    for(const m of this.own()){
      if(m==='Interface') out.push(...Object.keys(this.WINDOW).filter(w=>WgMenus.allowed[this.WINDOW[w]] && !this.hidden.has(w)));
      else out.push(...this.windowsOf(m));
    }
    return [...new Set(out)];
  },
  /** The menus' keys (`WINDOWS` of 95_wg_play_menus.js) a mod's window stands in for. */
  covers(k){ return this.live && Object.keys(this.WINDOW).some(w=>this.WINDOW[w]===k && this.hidden.has(w)); },
  /** `want` was worked out by the scripts from the modes they were last told: a window opened since is no part of it, and stays. */
  setModes(want, target){
    let told=[]; try{ told=JSON.parse(this._sent.get('modes')||'[]'); }catch(_){}
    if(this._setAt) told=told.concat(this._setAt);
    this._setAt=want.slice();
    this._target=target||null;
    this._sent.delete('modes');          // the scripts hear what came of it, whatever was told last
    for(const m of this.own()) if(!want.includes(m) && told.includes(m)) this.shut(m);
    this._opening.clear();
    this.virtual=this.virtual.filter(m=>want.includes(m));
    const have=this.own();
    for(const m of want) if(!have.includes(m) && !this.virtual.includes(m)){ if(this.open(m, target)) this._opening.set(m, performance.now()); else this.virtual.push(m); }
    if(WgPlay.syncLook) WgPlay.syncLook();
  },
  shut(m){
    if(m==='Interface') WgMenus.close();
    else if(m==='Dialogue') WgTalk.close();
    else if(Object.values(this.SERVICE).includes(m) || m==='Repair') WgPlaySvc.hide();
    else for(const [d, n] of Object.entries(this.DIALOG)) if(n===m){ if(d==='MenuContents') WgMenus.closeContainer(true); else if(d==='MenuAlchemy' && typeof WgPlayCraft==='object') WgPlayCraft.closeAlchemy(); else if(d==='MenuEnchantment' && typeof WgPlayCraft==='object') WgPlayCraft.closeSelf(); else if((d==='MenuBook' || d==='MenuScroll' || d==='MenuJournal') && Boolean(globalThis.WgPlayBooks)) globalThis.WgPlayBooks.close(); else WgMenus.undialog(d); }
  },
  /** One of Play's own windows opened for a mode: false when Play has none, or a mod has replaced it. */
  open(m, key){
    if(this.hidden.has(m)) { if(m==='Container') this.fill(key); return false; }
    const o=key && key!=='player'? this.thing(key) : null;
    if(m==='Interface'){ WgMenus.show(); return true; }
    if(m==='Container' && o){ WgMenus.container(o); return true; }
    if(m==='Dialogue' && o){ WgTalk.talkTo(o, {}); return true; }
    if(m==='Rest' && typeof WgPlayRest==='object') return !!WgPlayRest.open(true);
    if(m==='LevelUp') return !!WgPlayFight.levelMenu();
    if((m==='Book' || m==='Scroll') && o && Boolean(globalThis.WgPlayBooks)) return globalThis.WgPlayBooks.activate(o);
    if(m==='Journal' && Boolean(globalThis.WgPlayBooks)){ globalThis.WgPlayBooks.journal(); return true; }
    if(m==='Alchemy' && typeof WgPlayCraft==='object'){ WgPlayCraft.alchemy(); return true; }
    const svc=Object.keys(WgPlaySvc.KINDS).find(k=>this.SERVICE[WgPlaySvc.KINDS[k]]===m);
    if(svc && WgTalk.open){ WgPlaySvc.show(svc); return true; }
    if(!this._noMenu) this._noMenu=new Set();
    if(!this._noMenu.has(m)){ this._noMenu.add(m); WgLua.say('', 'skip', 'I.UI: Play has no window for '+m+(svc? ' outside a conversation' : '')+'; the mode is open for the scripts'); }
    return false;
  },
  /** A container's contents made ready for a mod's own window (its lists rolled once, as when the game's opens). */
  fill(key){
    const S=this.S(), t=key && this.thing(key), C=t && S.actorOf(t, true);
    if(C && WgMenus.D) WgMenus.rollLists(C);
    return C;
  },
  /** What a key names, as the menus and the talk take it. */
  thing(key){
    const p=App.R && (App.R.pickables||[]).find(o=>o.refKey===key), t=WgLua.thing(key);
    return p? Object.assign({}, p, {key}) : t;
  },

  /* ---- what the scripts are asked first --------------------------------------------------------- */

  /** The Activate key: told to the scripts (onActivated, onActivate, I.Activation), which let it go on or not. */
  activate(go){
    const S=this.S(), st=this.st();
    if(!this.answering() || !st.activate || S.controlsOff || WgPlay._going || (typeof WgTalk==='object' && WgTalk.open) || WgMenus.holds()) return go();
    const h=WgPlay.target(), o=h && h.obj, key=o && (o.refKey||o.key);
    if(!key || !WgLua.sent.has(key)) return go();
    if(this._acting) return true;
    this._acting={key, o, at:performance.now()};
    WgLua.activate(key);
    return true;
  },
  /** One of MWSE's report-only events (`luaplay.lua` `MW_BUILD`): what Play did, told to the MWSE mods that registered
   *  for it (the status's `mwse` list) after it happened, so nothing in it can block or change the action (PLAY_LUA.md). */
  mw(name, o){
    const st=this.st();
    if(!st || !this.running() || !(st.mwse||[]).includes(name)) return;
    this.event(Object.assign({e:'mw', n:name}, o));
  },
  /** The player's skill `i` as it stands (a raise's new level). */
  skillNow(i){ const S=this.S(), P=S && S.actors && S.actors.get('player'); return P && P.pcSkills? +P.pcSkills[i]||0 : undefined; },
  /** A skill used: OpenMW's I.SkillProgression counts it when its scripts run, else Play. MWSE's exerciseSkill hears
   *  it either way, with the progress the use is worth (the record's use value x `times`). */
  used(go, skill, action, times){
    const st=this.st();
    if(skill>=0 && skill<27 && typeof WgPlayFight==='object' && WgPlayFight.skillRec){
      const r=WgPlayFight.skillRec(skill), u=r && r.use;
      this.mw('exerciseSkill', {i:skill, p:(u? +u[action|0]||0 : 1)*(times==null? 1 : +times)});
    }
    if(!this.answering() || !st.skill || !(skill>=0 && skill<27)) return go();
    this.event({e:'skill', i:skill, use:action|0, scale:times==null? undefined : +times});
  },
  /** Whether a raise goes to the scripts: OpenMW's skill scripts answer `_onSkillLevelUp` (luaplay.lua `status`). */
  raises(){ const st=this.st(); return this.answering() && !!st.raise; },
  /** A skill's point from a trainer, a book or a day in prison (`source` 'trainer', 'book', 'jail'): I.SkillProgression's
   *  skillLevelUp with its handlers, whose default handler sets the skill and the level's counters and says so; else
   *  Play's own (`go`). Null when the scripts took it. */
  raised(go, skill, source){
    if(!(skill>=0 && skill<27) || !this.raises()){
      // MWSE's skillRaised: from Play's counter (`skillUse`, with this source), or here when the raise went round it.
      const was=this.skillNow(skill); this._raiseSrc=source; this._mwRaised=false;
      let r; try{ r=go(); }finally{ this._raiseSrc=null; }
      if(!this._mwRaised && this.skillNow(skill)>was) this.mw('skillRaised', {i:skill, source, level:this.skillNow(skill)});
      return r;
    }
    this.event({e:'raise', i:skill, source});
    this.mw('skillRaised', {i:skill, source});
    return null;
  },
  /** A blow while `go` works it out: the health it takes from someone a mod's hit handler watches goes through that first. */
  blow(A, D, info, go){
    const st=this.st();
    if(!D || !this.answering() || !(st.hit||[]).includes(D.key)) return go();
    const b=this._blow={A, D, info, sent:false};
    try{ go(); }finally{ this._blow=null; }
    if(!b.sent && info.miss) this.event(Object.assign({e:'hit', key:D.key, by:A && A.key, hit:false, hp:0}, info.about));
  },
  /** `WgScripts.hurt` during such a blow: true when it was held for the scripts. */
  held(D, n, by){
    const b=this._blow; if(!b || b.D!==D || b.A!==by || !(n>0)) return false;
    b.sent=true;
    const id=++this._blowN;
    this._blows.set(id, {key:D.key, by:by && by.key, hp:n, fp:0, mp:0, t:performance.now()});
    this.event(Object.assign({e:'hit', id, key:D.key, by:by && by.key, hit:true, hp:n}, b.info.about));
    return true;
  },
  strike(b){
    const S=this.S(), D=S && S.actors && S.actors.get(b.key), A=b.by? S.actors.get(b.by)||null : null; if(!D || D.dead) return;
    if(b.mp) D.mp=Math.max(0, (+D.mp||0)-b.mp);
    if(b.fp) D.fp=(+D.fp||0)-b.fp;
    if(b.hp>0){ if(D.hp-b.hp<=1) D._deathGroup=WgCombat.deathGroup(D); S.hurt(D, Math.round(b.hp*10)/10, A, null); }
    else if(b.hp<0) D.hp=Math.min(D.max[0], D.hp-b.hp);
  },

  /* ---- what comes back --------------------------------------------------------------------------- */

  statSet(A, kind, i, f, v){
    const S=this.S(), kd=kind==='skills'? 'skill' : 'attr', k=kd+i, st=S.statsOf(A), arr=kd==='skill'? st.skill : st.attr;
    const [m, d, beside]=this.mods(A, kd, i), base=(+arr[i]||0)-m+d;
    let to;
    if(f==='base') to=v+m-d;
    else if(f==='modifier'){ const L=A._luaMod||(A._luaMod={}); const by=v-(m+beside); L[k]=(+L[k]||0)+by; to=base+m+by-d; }
    else { const D=A._luaDmg||(A._luaDmg={}); D[k]=Math.max(0, v); to=base+m-D[k]; }
    // `famSet`'s Mod keeps the walk's and the fight's copies in step.
    S.famSet({kind:kd, i, op:'mod'}, A.t||{player:true}, to-(+arr[i]||0));
    A._gearSig=null;
    if(A.key==='player' && kd==='attr' && i===4 && typeof WgWalk==='object') WgWalk.st.speed=arr[4];
    if(A.key==='player' && kd==='skill' && typeof WgWalk==='object'){ if(i===8) WgWalk.st.athletics=arr[8]; if(i===20) WgWalk.st.acrobatics=arr[20]; }
    if(A.key==='player') WgMenus.encumber(A);
  },
  A(key){ const S=this.S(); return key==='player' || key==null? this.player() : S.actorOf(WgLua.thing(key), true); },
  effectEnd(A, e, arg){
    const S=this.S();
    if(e===39 && WgMagic.mag(A, 'invisibility')>0) WgMagic.cancelInvis(S, A, 'a script ends it');
    for(const x of (A._mg||[]).slice()) if(x.e===e) WgMagic.end(S, A, x, 'a script');
    for(const x of (A.dots||[]).slice()) if(x.e===e && (arg<0 || !x.fam || x.fam.i===arg)){ WgCombat.dotOff(S, A, x); A.dots.splice(A.dots.indexOf(x), 1); }
    for(const k of Object.keys(A._luaFx||{})){ const [j, a]=k.split('|').map(Number); if(j===e && (arg<0 || a===arg)) this.effectAdd(A, e, a, -A._luaFx[k]); }
  },
  effectAdd(A, e, arg, v){
    const S=this.S(), M=WgMagic, fx=A._luaFx||(A._luaFx={}), k=e+'|'+arg, res=WgCombat.resistOf(e);
    fx[k]=this.r((+fx[k]||0)+v); if(!fx[k]) delete fx[k];
    if(M.COUNTER[e]!=null) M.add(A, M.COUNTER[e], v);
    else if(res){ const rs=(A._rs=A._rs||new Array(24).fill(0)); rs[res[0]]=(+rs[res[0]]||0)+res[1]*v; }
    else if((e===79 || e===17) && arg>=0) this.statSet(A, 'attributes', arg, 'modifier', this.mods(A, 'attr', arg)[0]+this.mods(A, 'attr', arg)[2]+(e===79? v : -v));
    else if((e===83 || e===21) && arg>=0) this.statSet(A, 'skills', arg, 'modifier', this.mods(A, 'skill', arg)[0]+(e===83? v : -v));
  },
  async use(id){
    const S=this.S(), A=this.player(), M=WgMenus, r=M.item(id); if(!A || !(Math.abs(A.items.get(id)|0)>0)) return;
    if(M.slotOf(r)) M.equip(id);
    else if((r.t==='ALCH' || r.t==='INGR') && typeof WgPlayItems==='object'){ if(r.t==='INGR' || WgPlayItems.potionDef(id)) WgPlayItems.use(id); else WgLua.say('', 'skip', 'UseItem: '+id+' has no effects Play knows'); }   // drunk or eaten as from the pack (95_wg_play_items.js)
    else if(r.t==='ALCH'){
      if(!S.potionDefs.has(id)) try{ const got=S.readScene(unpackTables(await Engine.bytes('scene_scripts', {ids:[id]}))); for(const m of ['potionDefs', 'mgefInfo']) for(const [k, x] of Object.entries(got[m]||{})) S[m].set(m==='mgefInfo'? +k : k, x); }catch(_){}
      WgCombat.drink(S, A, id); M.encumber(A);
    }else if(r.t==='REPA') WgPlaySvc.openRepair(id);
    else WgLua.say('', 'skip', 'UseItem: Play has no use for '+id+' yet');
    if(M.open) M.draw();
  },
  FX:{
    plStat(e){ const A=this.A(e.key); if(A) this.statSet(A, e.kind, e.i, e.f, +e.v||0); },
    plProgress(e){ const A=this.player(); if(A) (A.skillXp||(A.skillXp=new Array(27).fill(0)))[e.i]=(+e.v||0)*WgPlayFight.requirement(A, e.i); },
    plLevel(e){ const A=this.player(); if(!A) return;
      if(e.f==='progress') A.levelProgress=Math.trunc(+e.v||0); else if(e.f==='reputation') A.reputation=+e.v||0;
      else { A.level=Math.max(1, Math.trunc(+e.v||1)); if(A.fight) A.fight.level=A.level; this.S().state.pcLevel=A.level; } },
    plCount(e){ const A=this.player(); if(A) (A[e.what]||(A[e.what]=new Array(e.what==='specCount'? 3 : 8).fill(0)))[e.i]=+e.v||0; },
    plCrime(e){ this.S().state.pcBounty=Math.max(0, +e.v|0); },
    plSign(e){ const A=this.player(); if(A) A.sign=e.id; },
    plTopic(e){ WgTalk.learn(e.id); this.S().topics.add(e.id); },
    plFaction(e){ const A=this.player(); if(!A) return;
      const F=A.factions instanceof Map? A.factions : (A.factions=new Map(Object.entries(A.factions||{})));
      if(e.rank>0) F.set(e.id, e.rank-1); else F.delete(e.id);
      (A.facRep||(A.facRep=new Map())).set(e.id, +e.rep||0);
      const O=A.facOut||(A.facOut=new Set()); if(e.out) O.add(e.id); else O.delete(e.id); },
    plDisp(e){ const A=this.A(e.key); if(A) A.disp=+e.v||0; },
    plGold(e){ const A=this.A(e.key), m=WgPlaySvc.merchants.get(e.key); if(m) m.gold=+e.v||0; else if(A) A._luaGold=+e.v||0; },
    plDown(e){ const A=this.player(); if(A) A.down=e.on? WgCombat.downFor(A) : 0; },
    plCond(e){ const A=this.player(); if(e.at!=null && A) this.copySet(A, e.id, e.at, 'c', +e.v||0); else WgPlaySvc.setCondition(e.id, +e.v||0); if(WgMenus.open) WgMenus.draw(); },
    plCharge(e){ const A=this.player(); if(!A) return; if(e.at!=null) this.copySet(A, e.id, e.at, 'q', +e.v||0); else (A._charge||(A._charge=new Map())).set(e.id, +e.v||0); },
    /** One copy (or a row of them) moved to another holder with its condition and charge (`moveInto` of a copy's object). */
    plMove(e){
      const F=this.A(e.from), D=this.A(e.to), id=String(e.id).toLowerCase(); if(!F || !D || !F.items || !D.items) return;
      const got=WgCopies.take(F, id, Math.max(0, e.n|0), this.atOf(e.at)); WgCopies.give(D, id, got.n, got.ds);
      for(const A of [F, D]) if(A.key==='player'){ if(!A.items.get(id)) A.equipped.delete(id); WgMenus.applyGear(A); }
      if(WgMenus.open) WgMenus.draw(); if(WgMenus._cont) WgMenus.drawContainer();
    },
    plEquip(e){ const A=this.player(), want=new Set(e.ids); if(!A) return;
      for(const id of [...A.equipped]) if(!want.has(id)) WgMenus.unequip(id);
      for(const id of want) if(!A.equipped.has(id)) WgMenus.equip(id);
      if(WgMenus.open) WgMenus.draw(); },
    plStance(e){ const A=this.player(), F=WgPlayFight; if(!A) return; const st=F.state(A), now=st.magic? 2 : st.drawn || st.draw? 1 : 0; if(now===e.v) return;
      this._mine=true; try{ if(e.v===2 || (e.v===0 && now===2)) F.toggleMagic(); else F.toggle(); }finally{ this._mine=false; } },
    plReady(e){ WgMenus.selectMagic(e.kind, e.id); if(WgMenus.open) WgMenus.draw(); },
    plSpell(e){ const A=this.player(); if(!A) return; const L=A.spells||(A.spells=new Set()); if(e.on){ L.add(e.id); if(typeof WgPlayFight==='object' && WgPlayFight.startIll) WgPlayFight.startIll(A, e.id); } else L.delete(e.id); if(WgMenus.open) WgMenus.draw(); },
    plEffect(e){ const A=this.A(e.key); if(!A) return; if(e.op==='remove') this.effectEnd(A, e.e, e.arg); else this.effectAdd(A, e.e, e.arg, +e.v||0); },
    plUnspell(e){ const S=this.S(), A=this.A(e.key); if(!A) return;
      for(const x of (A._mg||[]).slice()) if(x.k===e.id) WgMagic.end(S, A, x, 'a script');
      for(const x of (A.dots||[]).slice()) if(x.k===e.id){ WgCombat.dotOff(S, A, x); A.dots.splice(A.dots.indexOf(x), 1); } },
    plSpellOn(e){ const S=this.S(), C=WgCombat, D=this.A(e.key), A=e.caster? this.A(e.caster) : null; if(!D) return;
      const list=(e.fx||[]).map(([i, a, lo, hi, dur, sk])=>[i, sk? -1 : a, 0, 0, dur, lo, hi, sk? a : -1]), was=C.resistRoll;
      if(e.sure) C.resistRoll=()=>0;
      try{ C.effects(S, A, D, list, e.id); }finally{ C.resistRoll=was; } },
    plSwitch(e){ if(e.what==='controls') this.S().controlsOff=!e.on; else if(typeof WgChargen==='object'){ if(e.on) WgChargen.off.delete(e.what); else WgChargen.off.add(e.what); } },
    plOver(e){ this.over={move:!!e.move, combat:!!e.combat, ui:!!e.ui}; },
    plControls(e){
      const c=e.c||null, was=this.ctl;
      if(!c){ this.release(); return; }
      if(c.move && !(was && was.move)){ const k=App.R && App.R.fly && App.R.fly.keys; if(k) for(const n of Object.keys(k)) k[n]=false; }
      else if(!c.move && was && was.move) this.undrive();
      this.ctl=c;
      if(c.move){ this.drive(c); if(c.jump){ const k=App.R.fly.keys; k.J=true; setTimeout(()=>{ k.J=false; }, 120); } }
      const use=!!c.use, had=!!(was && was.use);
      this._mine=true; try{ if(use && !had) WgPlayFight.press(); else if(had && !use) WgPlayFight.release(); }finally{ this._mine=false; }
    },
    plLook(e){ const R=App.R; if(!R || !R.cam) return; R.cam.az=WgPlay.azFor(WgPlay.headingFor(R.cam.az)+(+e.y||0)); R.cam.el=Math.max(-1.5, Math.min(1.5, R.cam.el+(+e.p||0))); R.dirty=true; },
    plCam(e){ const R=App.R; if(!R || !R.cam) return;
      if(e.mode) WgPlay.third(e.mode===2);
      if(e.yaw!=null) R.cam.az=WgPlay.azFor(+e.yaw);
      if(e.pitch!=null) R.cam.el=Math.max(-1.5, Math.min(1.5, +e.pitch));
      if(e.fov!=null){ const v=Math.max(0.02, Math.min(3, +e.fov)); R.fovY=this._fov=()=>v; }
      if(e.crosshair!=null){ const xh=WgPlay._hud && WgPlay._hud.querySelector('.xh'); if(xh) xh.style.visibility=e.crosshair? '' : 'hidden'; }
      R.dirty=true; },
    plTeleport(e){
      const deg=(+e.rz||0)*180/Math.PI, sc=App._scene, out=!e.cell && sc && sc.centre && sc.centre.kind!=='int', [x, y]=WgPlay.cellAt(e.pos[0], e.pos[1]);
      // A place in a square already drawn: at once, as a short jump should be.
      if(out && (sc.cells||[]).some(c=>c.gx===x && c.gy===y)) WgPlay.place({pos:e.pos, rot:+e.rz||0, third:App.R.thirdDist>0});
      else WgPlay.scriptMove(e.pos, deg, String(e.cell||'')); },
    plCommit(e){ const S=this.S(), type={0:'Theft', 1:'Attack', 2:'Killing', 3:'Trespass', 4:'Trespass', 5:'Pickpocket'}[e.kind]; if(!type) return;
      WgPlayFight.everyone(S); S.commitCrime(type, {value:+e.v||0, victim:e.victim? WgLua.thing(e.victim) : null}); },
    plFill(e){ this.fill(e.key); },
    plUse(e){ this.use(e.id); },
    plHit(e){ const b=e.id && this._blows.get(e.id); if(e.id){ if(!b) return; this._blows.delete(e.id); } if(e.hit) this.strike({key:e.key, by:e.by, hp:+e.hp||0, fp:+e.fp||0, mp:+e.mp||0}); },
    plModes(e){ this.setModes(e.modes||[], e.target); },
    plWindow(e){ if(e.off) this.hidden.add(e.window); else this.hidden.delete(e.window); if(WgMenus.open) WgMenus.draw(); },
    plBox(e){ const ok=wgEl('button', {'data-el':'MenuMessage_button'}, WgMenus.word('sOK', 'OK')); ok.onclick=()=>WgMenus.undialog('MenuMessageLua');
      WgMenus.dialog('MenuMessageLua', '', [wgEl('div', {style:'text-align:center;white-space:pre-wrap;margin:6px 10px'}, String(e.text)), wgEl('div', {style:'text-align:center'}, ok)]); },
    plSaved(e){ this.kept(e.data); },
  },

  /* ---- the mods panel ----------------------------------------------------------------------------- */

  /** The load order's Lua mods: [{key, name, paths, on, errors}], a mod by the content file that registers it. */
  async modList(){
    const list=await WgLua.scriptList(), by=new Map();
    for(const r of list) for(const f of r.files.length? r.files : ['Other scripts']){ if(!by.has(f)) by.set(f, []); by.get(f).push(r.path); }
    const row=(key, name, paths)=>({key, name, paths, on:paths.filter(p=>!this.isOff(p)).length, errors:paths.reduce((n, p)=>n+(WgLua.errs.get(WgLua.key(p))||0), 0)});
    return [...by].map(([f, ps])=>row(f, f.replace(/\.(omwscripts|omwaddon|omwgame|esp|esm)$/i, ''), ps)).sort((a, b)=>a.name.localeCompare(b.name, 'en', {sensitivity:'base'}));
  },
  async panel(){
    let el=document.getElementById('wgPlayMods');
    if(el){ el.remove(); return null; }
    el=wgEl('div', {id:'wgPlayMods', style:'position:fixed;right:16px;top:calc(var(--top-h,40px) + 12px);z-index:320;width:min(380px,92vw);max-height:70vh;overflow:auto;background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:var(--r-box);padding:10px 12px;font-size:12px'});
    document.body.appendChild(el);
    if(WgPlay.on && WgPlay.letGo && WgPlay.session && WgPlay.session.started) WgPlay.letGo();
    await this.drawPanel(el);
    return el;
  },
  async drawPanel(el){
    const close=wgEl('button', {class:'btn dim', style:'float:right'}, 'Close'); close.onclick=()=>el.remove();
    const head=[close, wgEl('h2', {style:'margin:0 0 6px;font-size:14px'}, 'Lua mods')];
    if(typeof wgSetupProbe==='function' && !(await wgSetupProbe()).openmw){
      wgSet(el, head, wgEl('div', {class:'hint'}, 'This setup is Morrowind\'s own, and the game runs no Lua mods. They run in Play on an OpenMW setup.'));
      return;
    }
    const mods=await this.modList();
    const row=(label, state, title, set)=>{
      const cb=wgEl('input', {type:'checkbox', checked:state==='on' || null}); if(state!=='on') cb.checked=false; cb.indeterminate=state==='some';
      cb.onchange=()=>set(cb.checked);
      return wgEl('label', {style:'display:flex;gap:6px;align-items:center;padding:2px 0', title}, cb, label);
    };
    const set=async(paths, on)=>{
      let add=paths, more=[];
      if(on){ const [all]=await WgLua.withNeeds(paths); more=all.filter(p=>!paths.includes(p) && this.isOff(p)); add=all; }
      this.setOff(add, !on);
      if(more.length) WgLua.say('', 'do', 'turned on with it: '+more.map(p=>p==='@builtins'? 'OpenMW\'s own scripts' : p).join(', '));
      this.restart();
      if(el.isConnected) this.drawPanel(el);
    };
    const one=(key, label, title)=>row(label, this.isOff(key)? 'off' : 'on', title, on=>set([key], on));
    // One tick box for all of them (OpenMW's own scripts and every mod; MWSE's stays its own): ticked when all are on.
    const every=['@builtins', ...mods.flatMap(m=>m.paths)], onN=every.filter(p=>!this.isOff(p)).length;
    const all=row(wgEl('b', null, 'All'), onN===every.length? 'on' : onN? 'some' : 'off', 'Turn every Lua mod and OpenMW\'s own scripts on or off', on=>set(every, on));
    all.dataset.el='wgPlayModsAll';
    wgSet(el, head, all,
      one('@builtins', 'OpenMW\'s own scripts', 'OpenMW\'s built-in Lua, read from your install: most mods need them'),
      mods.map(m=>row(wgEl('span', null, m.name, m.errors? wgEl('span', {class:'hint'}, ' '+m.errors+(m.errors===1? ' error' : ' errors')) : null), m.on===m.paths.length? 'on' : m.on? 'some' : 'off', m.paths.join('\n'), on=>set(m.paths, on))),
      mods.length? null : wgEl('div', {class:'hint'}, 'This load order has no Lua mods.'),
      one('@mwse', 'MWSE mods (a small part of MWSE only)', 'Play has no MWSE: only events, timers and the simplest tes3 calls answer, so most MWSE mods will not work'),
      wgEl('div', {class:'hint', style:'margin-top:6px'}, 'In Play every Lua mod of the load order runs at first, as in the game; the Preview keeps its own switches. A change starts the Lua again with what the mods have saved. What a script says is in the Scripts panel.'));
  },
  /** The switches changed while Play runs (`WgLua.setOff` starts a running Lua again by itself). */
  restart(){ if(this.live && !WgLua.running) this.begin(); },
  button(){
    const p=document.getElementById('btnPlay'); let b=document.getElementById('btnPlayMods');
    if(!WgPlay.on || !p){ if(b) b.remove(); const el=document.getElementById('wgPlayMods'); if(el) el.remove(); return; }
    if(b) return;
    b=wgEl('button', {class:'btn dim', id:'btnPlayMods', title:'Which Lua mods run in Play'}, 'Lua mods'); b.onclick=()=>this.panel();
    p.insertAdjacentElement('afterend', b);
  },

  /* ---- the hooks ------------------------------------------------------------------------------------ */

  /** `obj[name]` behind `fn(go, ...args)`: `go()` is what stood there, with the same arguments (or the ones given). */
  hook(obj, name, fn){
    const was=obj && obj[name]; if(typeof was!=='function') return;
    obj[name]=function(...a){ return fn((...b)=>was.apply(this, b.length? b : a), ...a); };
  },
  bind(){
    const T=this;
    for(const [k, f] of Object.entries(this.FX)) WgLua.FX[k]=e=>f.call(T, e);
    // An inventory's change, a message and an activation, Play's way.
    const inv=WgLua.FX.inv; WgLua.FX.inv=function(e){
      // A copy's own object taken from: that copy goes, with what it had.
      const C=T.live && e.at!=null && e.n<0 && T.A(e.key);
      if(C && C.items) WgCopies.take(C, String(e.id).toLowerCase(), -e.n, T.atOf(e.at)); else inv.call(this, e);
      if(!T.live) return; const A=T.A(e.key);
      if(A && A.key==='player'){ if(!A.items.get(String(e.id).toLowerCase())) A.equipped.delete(String(e.id).toLowerCase()); WgMenus.applyGear(A); }
      if(WgMenus.open) WgMenus.draw(); if(WgMenus._cont) WgMenus.drawContainer(); };
    const msg=WgLua.FX.msg; WgLua.FX.msg=function(e){ if(!T.live) return msg.call(this, e); this.say('', 'do', 'message: '+e.text); WgPlay.say(String(e.text)); };
    // Debug.toggleGodMode: nothing takes the player's health; Debug.reloadLua: from Play's own start.
    const dbg=WgLua.FX.debug; WgLua.FX.debug=function(e){
      if(!T.live) return dbg.call(this, e);
      if(e.what==='god'){ T.god=e.on!==false; this.say(String(e.by||''), 'do', 'god mode '+(T.god? 'on' : 'off')+' (Debug.toggleGodMode)'); }
      else if(e.what==='reload'){ this.say(String(e.by||''), 'do', 'Lua scripts started again (Debug.reloadLua)'); setTimeout(()=>{ if(T.live) WgLua.start(); }, 0); }
      else dbg.call(this, e); };
    const act=WgLua.FX.activate; WgLua.FX.activate=function(e){
      if(!T.live || (e.by && e.by!=='player')) return act.call(this, e);
      const a=T._acting; T._acting=null;
      const o=a && a.key===e.key? a.o : T.thing(e.key);
      if(o) WgPlay.activate(o); else act.call(this, e); };
    this.hook(WgLua, 'apply', (go, a)=>{ T._heard=performance.now(); return go(); });
    this.hook(WgLua, 'start', async go=>{ if(T.live && WgLua.running) await T.save(); return go(); });
    this.hook(WgPlay, 'enter', async go=>{ const r=go(); T.button(); await r; T.button(); return r; });   // from the Land view Play is on only later
    this.hook(WgPlay, 'begin', go=>{ const r=go(); T.begin(); return r; });
    this.hook(WgPlay, 'leave', go=>{ const r=go(); T.button(); T.leave(); return r; });
    this.hook(WgPlay, 'activate', (go, obj)=>obj? go() : T.activate(go));
    this.hook(WgPlay, 'tick', go=>{ const r=go(); T.tick(); return r; });
    this.hook(WgPlay, 'place', (go, plan)=>{ const r=go(); if(r && plan && plan.pos && WgPlay.session && WgPlay.session.started) T.event({e:'teleported'}); return r; });
    this.hook(WgPlay, 'keyHook', (go, e)=>{ const k=go(); return k && T.ctl && T.ctl.move && T.running()? null : k; });
    if(typeof WgPlayFight==='object'){
      this.hook(WgPlayFight, 'used', (go, i, a, n)=>T.used(go, i, a, n));
      // MWSE's report-only events from the player's fight and tools (`mw`).
      this.hook(WgPlayFight, 'skillUse', (go, i)=>{ const r=go(); if(r===true){ T._mwRaised=true; T.mw('skillRaised', {i, source:T._raiseSrc||'progress', level:T.skillNow(i)}); } return r; });
      this.hook(WgPlayFight, 'useTool', (go, o)=>{
        const A=WgPlayFight.player(), t=A && WgPlayFight.tool && WgPlayFight.tool(A), key=o && (o.refKey||o.key);
        return Promise.resolve(go()).then(ok=>{ if(ok && t && t.r) T.mw(t.r.t==='LOCK'? 'lockPick' : 'trapDisarm', {key, tool:t.id}); return ok; });
      });
      for(const n of ['press', 'toggle', 'toggleMagic']) this.hook(WgPlayFight, n, go=>T.over.combat && T.running() && !T._mine? false : go());
    }
    if(typeof WgMenus==='object'){
      this.hook(WgMenus, 'holds', go=>go() || (T.live && T.virtual.length>0));
      this.hook(WgMenus, 'toggle', go=>{ if(T.running()){ if(T.over.ui) return Promise.resolve(false); if(T.virtual.length){ T.virtual=[]; if(WgPlay.syncLook) WgPlay.syncLook(); return Promise.resolve(false); } } return go(); });
      this.hook(WgMenus, 'container', (go, o)=>{ const key=o && (o.refKey||o.key); T._target=key||null; if(!T.running() || !T.hidden.has('Container')) return go(); T.fill(key); T.virtual=['Container']; if(WgPlay.syncLook) WgPlay.syncLook(); return Promise.resolve(true); });
    }
    // The services' uses (Speechcraft, Mercantile, a repair tool's Armorer) and the raises with their source.
    if(typeof WgPlaySvc==='object'){
      this.hook(WgPlaySvc, 'useSkill', (go, skill, amount, use, scale)=>use==null? go() : T.used(go, skill, use, scale));
      this.hook(WgPlaySvc, 'trainPoint', (go, P, i)=>T.raised(go, i, 'trainer'));
    }
    if(Boolean(globalThis.WgPlayBooks)) this.hook(globalThis.WgPlayBooks, 'point', (go, A, i)=>T.raised(go, i, 'book'));
    if(typeof WgTalk==='object'){
      this.hook(WgTalk, 'jailSkills', (go, P, plan)=>{ if(!T.raises()) return go(); for(const i of plan.drawn||[]) T.event({e:'raise', i, source:'jail'}); return null; });
      this.hook(WgTalk, 'serve', go=>{ T._jail=(T._jail|0)+1; let r; try{ r=go(); }catch(e){ T._jail--; throw e; } const out=()=>{ T._jail--; }; Promise.resolve(r).then(out, out); return r; });
    }
    if(typeof WgPlaySvc==='object') this.hook(WgPlaySvc, 'merchant', go=>{ const m=go(), A=WgPlaySvc.who && WgPlaySvc.who.A; if(m && A && A._luaGold!=null){ m.gold=A._luaGold; A._luaGold=null; } return m; });
    if(typeof WgTalk==='object') this.hook(WgTalk, 'talkTo', (go, t)=>{ T._target=(t && (t.refKey||t.key))||null; return go(); });
    if(typeof WgCombat==='object'){
      const about=(A, sw, source)=>{ const w=WgCombat.weapon(A), g=(A.fight||{}).gear||{}; return {weapon:sw && sw.fist? undefined : w? g.weapon : undefined, ammo:source==='ranged'? g.ammo||undefined : undefined,
        source, type:({chop:0, slash:1, thrust:2})[String((sw && sw.type)||'').toLowerCase()], strength:sw && sw.s!=null? T.r(sw.s) : 1}; };
      this.hook(WgCombat, 'resolve', (go, S, A, D, sw)=>sw && sw.shot? go() : T.blow(A, D, {miss:!!(sw && sw.inReach && !sw.lands && !sw.blocked), about:about(A, sw, 'melee')}, go));
      this.hook(WgCombat, 'arrowLands', (go, S, a, end)=>T.blow(a.shooter, end && end.hit, {miss:false, about:about(a.shooter, null, 'ranged')}, go));
      this.hook(WgCombat, 'drink', (go, S, A, k)=>{ const r=go(); if(A && T.live) T.event({e:'consume', key:A.key, id:k}); return r; });
      this.hook(WgCombat, 'drink', (go, S, A, k)=>{ const r=go(); if(A) T.mw('equip', {key:A.key, id:k}); return r; });
      this.hook(WgCombat, 'resolve', (go, S, A, D, sw)=>{ if(A) T.mw('attack', {key:A.key, target:D && D.key}); return go(); });
      this.hook(WgCombat, 'castLands', (go, S, A, fa, foe, k)=>{ const r=go(); if(A) T.mw('spellCasted', {key:A.key, k, target:fa && fa.key}); return r; });
    }
    if(typeof WgScripts==='object'){
      // Health actually taken (a blow held for an OpenMW hit handler is told when it lands): MWSE's damaged, then death.
      this.hook(WgScripts, 'hurt', (go, D, n, by)=>{
        const was=D && D.dead, hp=D? +D.hp : 0, r=go();
        if(D){ const lost=hp-(+D.hp); if(lost>0) T.mw('damaged', {key:D.key, by:by && by.key, hp:lost}); if(D.dead && !was) T.mw('death', {key:D.key, by:by && by.key}); }
        return r;
      });
      this.hook(WgScripts, 'crimeSeen', (go, B, ev)=>{ const r=go(); if(r && B) T.mw('crimeWitnessed', {key:B.key, type:ev && ev.type, value:ev && ev.value, victim:ev && ev.victim && ev.victim.key}); return r; });
    }
    if(typeof WgMenus==='object'){
      this.hook(WgMenus, 'equip', (go, id)=>{ const r=go(); if(r) T.mw('equipped', {key:'player', id:typeof WgCopies==='object'? WgCopies.split(id)[0] : String(id)}); return r; });
      this.hook(WgMenus, 'unequip', (go, id)=>{ const r=go(); if(r) T.mw('unequipped', {key:'player', id:String(id)}); return r; });
    }
    if(typeof WgPlaySvc==='object') this.hook(WgPlaySvc, 'makeOffer', (go, offer)=>{
      const asked=WgPlaySvc.total? WgPlaySvc.total() : 0, A=WgPlaySvc.who && WgPlaySvc.who.A, r=go();
      T.mw('barterOffer', {key:A && A.key, success:!!r, value:asked, offer:offer==null? asked : Math.trunc(offer)});
      return r;
    });
    if(typeof WgScripts==='object'){
      this.hook(WgScripts, 'hurt', (go, D, n, by)=>{ if(T.god && T.live && D && D.key==='player' && n>0) return; if(T._blow && T.held(D, n, by)) return; const was=D && D.dead, r=go(); if(D && D.dead && !was && T.live) T.event({e:'died', key:D.key}); return r; });
    }
    if(typeof WgChargen==='object') this.hook(WgChargen, 'newGame', go=>{ T.forget(); return go(); });
  },
};
WgPlayLua.bind();
