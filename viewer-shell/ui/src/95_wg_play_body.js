/* The player's own two bodies in Play, as the game has them (cs-ghidra/archive/r62_first_person.md): the one others see, drawn in the
   third person, and the first person's (`&first`: the `.1st` skeleton, its own chest and hands), drawn by a pass of its own
   over the world (06_gl.js `setArms`). The engine puts both together from race, looks and what is worn
   (`WgMenus.figurePath`); both stay loaded and a switch only shows one and hides the other. They play the groups of the
   shared animation pool: the moves on the legs, and over them what the fight says (95_wg_play_fight.js): the draw, the swing
   by its own keys, the shot, the cast, the hit, the block, the fall, death. They are no scene reference: nothing picks them
   or walks into them. */
const WgPlayBody={
  on:true,
  _b:{}, _raf:0, _bad:new Set(), _n:0,

  /** The groups only the player needs, besides `WgAnimPool.GROUPS` (the names of the exe's table). */
  EXTRA:(()=>{
    const out=['PickProbe', 'SwimHit1', 'SwimHit2', 'SwimHit3', 'SwimKnockDown', 'SwimKnockOut', 'SwimDeath', 'SwimDeath2', 'SwimDeath3', 'SwimTurnLeft', 'SwimTurnRight'];
    for(const m of ['SwimWalk', 'SwimRun']) for(const d of ['Back', 'Left', 'Right']) out.push(m+d);
    for(const m of ['SneakBack', 'SneakLeft', 'SneakRight', 'Jump']) for(const x of ['', 'hh', '1h', '2c', '2w']) out.push(m+x);
    return out;
  })(),
  CAMERA:'__wg_camera',      // the empty part at the first-person skeleton's camera (viewcore npc.rs)

  player(){ return typeof WgPlayFight==='object'? WgPlayFight.player() : null; },
  /** Whether a body is to be seen now. */
  wanted(){
    const R=typeof App==='object' && App.R;
    return !!(this.on && typeof WgPlay==='object' && WgPlay.on && R && R.swapLive && R.moveInstance && App._scene);
  },
  /** Starts following the player; it ends by itself outside Play. */
  start(){
    if(this._raf || typeof requestAnimationFrame!=='function') return;
    const go=()=>{
      this._raf=0;
      const play=typeof WgPlay==='object' && WgPlay.on; this._idle=play? 0 : (this._idle|0)+1;
      if(!this.on || this._idle>600){ this._idle=0; this.drop(); return; }      // Play was left
      this.safely(()=>{ if(this.wanted()) this.frame(); else for(const b of Object.values(this._b)) this.hide(b); });
      if(this.on) this._raf=requestAnimationFrame(go);
    };
    this._raf=requestAnimationFrame(go);
  },
  /** An error turns the bodies off and leaves Play be. */
  safely(fn){ try{ fn(); }catch(e){ this.on=false; this.drop(); console.warn('Play: the player\'s body is off after an error', e); if(typeof WgLog==='object') WgLog.add('Play: the player\'s body is off: '+((e && e.message)||e), 'error'); } },
  drop(){
    for(const b of Object.values(this._b)) this.hide(b);
    this._b={};
    if(typeof App==='object' && App.R && App.R.beforeDraw===this._hook) App.R.beforeDraw=null;
  },
  HEAD:40,   // units: the third person's camera nearer than this to its pivot stands in the head, and the body is not drawn
  /** Whether the camera stands inside the body (a wall right behind it, as at a door). */
  inHead(){ const R=App.R; return !!(R && R.thirdDist>0 && R.cam && R.cam.dist<this.HEAD); },
  first(){ return !(App.R && App.R.thirdDist>0); },

  /* ---- what is asked of the engine -------------------------------------------------------------- */

  /** The body's name for the engine; the weapon in hand from the moment the draw attaches it to the one it lets go. Held, a
   *  thing that leaves the off hand busy takes the shield and the light off it, as the drawn stance does (0x52d5b0: the same
   *  type byte as the paper doll's, so a lockpick or probe named past 24 characters too; cs-ghidra/archive/r117_open_rows.md 3). */
  path(A, first){
    const M=typeof WgMenus==='object'? WgMenus : null, st=A._cb||{}; if(!M || !M.D) return '';
    const held=!!(st.drawn || (st.draw && st.draw.attached) || (st.sheathe && !st.sheathe.detached));
    const p=M.figurePath(A, held, held && M.offHandDrop? M.offHandDrop(A) : null);
    return p && first? p.replace('?look&', '?look&first&') : p;
  },
  /** The pool of a body: its race's and sex's own files (73_wg_scripts.js `animName`), with the player's extra groups. */
  _pools:new Map(),
  pool(path){
    const name=WgScripts.animName(path); let p=this._pools.get(name);
    if(!p){
      p=(async()=>{
        const [lib, got]=await Promise.all([WgAnimPool.load(name), Engine.call('anim_pool', {models:[name], groups:this.EXTRA}).catch(()=>null)]);
        const more=typeof got==='string'? JSON.parse(got) : got;
        return lib? Object.assign({}, (more && more[name])||null, lib) : null;
      })();
      this._pools.set(name, p);
      p.then(l=>{ if(!l) this._pools.delete(name); }, ()=>this._pools.delete(name));
    }
    return p;
  },
  async load(kind, path){
    const b=this._b[kind]||(this._b[kind]={kind, first:kind==='first', parts:null, real:null, arr:new Float32Array(12)});
    if(b.ask===path || this._bad.has(path)) return;
    b.ask=path;
    let info=null, lib=null;
    try{ [[info], lib]=await Promise.all([loadMeshes([path]), this.pool(path)]); }catch(_){}
    if(b.ask!==path || this._b[kind]!==b) return;
    b.ask='';
    if(!info || info.err || !info.parts || !info.parts.length){ this._bad.add(path); return; }
    const seen=!!b.real; this.hide(b);
    const own=info.parts.map(p=>WgAnimPool.ownPart(p, true));
    b.eye=own.find(p=>p.name===this.CAMERA)||null;
    b.path=path; b.name=WgScripts.animName(path); b.parts=own; b.lib=lib;
    // What `WgAnimPool.set` works on: every part, drawn or not.
    b.L={batches:own.map(part=>({part})), pool:lib? {lib} : null, base:b.name, spec:null};
    if(seen) this.safely(()=>this.frame());
  },

  /** What of the player stands among the scene's own batches: the third person's body, when it is shown. */
  drawn(){ const b=this._b.third; return (b && b.real)||[]; },

  /* ---- shown and hidden ------------------------------------------------------------------------- */

  show(b){
    const R=App.R; if(b.real && b.R===R && b.scene===App._scene) return;
    this.hide(b);
    b.R=R; b.scene=App._scene; b.at=null; b.v=[0, 0]; b.L.spec=null;
    this.pose(b); b.arr.set(this.matrix(b));
    const L={arr:b.arr, runs:null, batches:[]}, add=liveBatches(L, b.parts.filter(p=>p!==b.eye));
    if(b.first){ if(R.setArms) R.setArms(add); } else liveReplace(L, add);
    b.real=add;
  },
  hide(b){
    const add=b && b.real; if(!add) return;
    b.real=null;
    if(App.R!==b.R) return;
    if(b.first){ if(b.R.setArms) b.R.setArms([]); }
    else if(b.scene===App._scene) liveReplace({batches:add}, []);   // a scene built again has let them go
  },

  /* ---- where ------------------------------------------------------------------------------------- */

  /** The third person's stands under the eye and turns with the look. The first person's has its skeleton's camera at the
   *  eye and turns about it with the look's heading and three quarters of its pitch, all of it in a swing or cast, back over two
   *  seconds after one (r62 1); sneaking takes the eye's drop off it with the camera (06_gl.js `camLift`). */
  matrix(b){
    const S=WgScripts, p=S.posOf({player:true}), o=(App._scene && App._scene.origin)||[0, 0], rot=S.rotOf({player:true});
    const m=refMatrix([p[0]-o[0], p[1]-o[1], p[2]], rot, 1);
    if(!b.first && this.inHead()) for(const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m[i]=0;   // drawn at no size, where it stands
    if(!b.first || !App.R.cameraLook) return m;
    const l=App.R.cameraLook(), t=Math.asin(Math.max(-1, Math.min(1, l[2])))*this.follow(this.player());
    const x=Math.cos(rot[2]), y=-Math.sin(rot[2]), c=Math.cos(t), s=Math.sin(t), k=1-c;
    const q=[[c+x*x*k, x*y*k, y*s], [x*y*k, c+y*y*k, -x*s], [-y*s, x*s, c]], e=[p[0]-o[0], p[1]-o[1], p[2]+116+(App.R.camLift? App.R.camLift() : 0)], cam=this.cameraOf(b), out=new Array(12);
    for(let i=0; i<3; i++){
      for(let j=0; j<3; j++) out[i*4+j]=q[i][0]*m[j]+q[i][1]*m[4+j]+q[i][2]*m[8+j];
      out[i*4+3]=e[i]-(out[i*4]*cam[0]+out[i*4+1]*cam[1]+out[i*4+2]*cam[2]);
    }
    return out;
  },
  /** The share of the pitch the first-person body follows (`updateFirstPersonTransform` 0x5684e0): all of it in a swing or a
   *  cast (`isInAttackAnim` 0x5567d0; a pick or probe too, which Play has no clip for), then back to three quarters over two
   *  seconds (cs-ghidra/archive/r79_open_rows.md 2). */
  follow(A){
    const now=performance.now()/1000;
    if(A && A._cb && (A._cb.swing || A._cb.cast)){ this._swung=now; return 1; }
    const left=this._swung==null? 0 : 2-(now-this._swung);
    return left>0? 0.75+0.25*(1-(2-left)*0.5) : 0.75;
  },
  /** Where the skeleton's camera is in the first-person body's own space at this moment of its clip. */
  cameraOf(b){
    const p=b.eye; if(!p) return [0, 0, 116];
    const n=p.anim && p.anim.nodes, v=p.pos; if(!n || !n.length) return [v[0], v[1], v[2]];
    const T=animChainTS(n, App.R.clock? App.R.clock() : App.R._uvSecs||0), m=T.m, s=T.s;
    return [0, 1, 2].map(i=>m[9+i]+(m[i*3]*v[0]+m[i*3+1]*v[1]+m[i*3+2]*v[2])*s);
  },
  /** Just before the frame is drawn, so the body is where this frame's camera is. */
  place(){
    const b=this._shown; if(!b || !b.real || b.R!==App.R || b.scene!==App._scene) return;
    const m=new Float32Array(this.matrix(b));
    let moved=false; for(let i=0; i<12; i++) if(Math.abs(m[i]-b.arr[i])>1e-4){ moved=true; break; }
    if(!moved) return;
    b.arr.set(m); for(const x of b.real) b.R.moveInstance(x, 0, m);
  },
  frame(){
    const A=this.player(); if(!A) return;
    if(A.dead && this.first() && WgPlay.third) WgPlay.third(true);          // dying is seen from outside (r62 6)
    for(const kind of ['third', 'first']){ const path=this.path(A, kind==='first'), b=this._b[kind]; if(path && (!b || b.path!==path)) this.load(kind, path); }
    const kind=this.first()? 'first' : 'third', b=this._b[kind], other=this._b[kind==='first'? 'third' : 'first'];
    if(other) this.hide(other);
    if(!b || !b.parts) return;
    this._shown=b; this.show(b);
    this.pace(b);
    this.pose(b);
    // The torso follows the look while a shot plays, the first person's arms do not (92_wg_combat.js `torsoFrame`).
    if(!b.first && b.real && typeof WgCombat==='object' && WgCombat.tilt && b.R.cameraLook){
      const w=A.dead? 0 : WgCombat.aimWeight(A._cb && A._cb.swing), s=w? w*b.R.cameraLook()[2] : 0;
      if(s || b.tilted===b.real){ b.tilted=s? b.real : null; WgCombat.tilt(b.real, s); }
    }
    if(b.R.beforeDraw!==this._hook) b.R.beforeDraw=this._hook;
  },
  /** The speed over the last few frames, [forward, right] in units a second. */
  pace(b){
    const now=performance.now(), S=WgScripts, p=S.posOf({player:true});
    if(b.at==null){ b.at=now; b.last=p; }
    const dt=(now-b.at)/1000; if(dt<0.08) return;
    const dx=(p[0]-b.last[0])/dt, dy=(p[1]-b.last[1])/dt, z=S.rotOf({player:true})[2], s=Math.sin(z), c=Math.cos(z);
    b.v=[dx*s+dy*c, dx*c-dy*s]; b.last=p; b.at=now;
    if(Math.hypot(b.v[0], b.v[1])>4000) b.v=[0, 0];  // put somewhere else
  },

  /* ---- what it plays ---------------------------------------------------------------------------- */

  /** The group of the legs (cs-ghidra/archive/r44_anim.md 1b): `w` is {v:[forward, right], run, sneak, swim, air, sfx}, `has(group)` what the
   *  files have; '' standing still. The stance's own group first, then the plain one. Pure. */
  legs(w, has){
    const one=g=>has(g+(w.sfx||''))? g+(w.sfx||'') : has(g)? g : '';
    if(w.air && !w.swim && one('Jump')) return one('Jump');
    const [f, r]=w.v; if(Math.hypot(f, r)<8) return '';
    const dir=Math.abs(f)>=Math.abs(r)? (f>=0? 'Forward' : 'Back') : r>0? 'Right' : 'Left';
    const kinds=w.swim? [w.run? 'SwimRun' : 'SwimWalk', 'SwimWalk'] : w.sneak? ['Sneak', 'Walk'] : w.run? ['Run', 'Walk'] : ['Walk'];
    for(const k of kinds) if(one(k+dir)) return one(k+dir);
    for(const k of kinds) if(one(k+'Forward')) return one(k+'Forward');
    return '';
  },
  /** The text keys of a group in `lib`, by name. */
  keys(lib, group){ const g=lib && lib[String(group).toLowerCase()], m=new Map(); if(g) for(const [t, k] of g[2]||[]) if(!m.has(k)) m.set(k, +t); return m; },
  /** A time of the fight's clip (the first-person one its times are read from) in this body's own clip of the group: between
   *  the same keys, as far along. Pure. */
  warp(from, to, t){
    const p=[...from].filter(([k])=>to.has(k)).map(([k, a])=>[a, to.get(k)]).sort((x, y)=>x[0]-y[0] || x[1]-y[1]);
    if(!p.length) return t;
    if(t<=p[0][0]) return p[0][1]+(t-p[0][0]);
    for(let i=1; i<p.length; i++) if(t<=p[i][0]){ const [a, x]=p[i-1], [c, y]=p[i]; return c>a? x+(y-x)*(t-a)/(c-a) : y; }
    const z=p[p.length-1]; return z[1]+(t-z[0]);
  },
  /** What the arms do over the legs: {group, from, to, t, speed, id} in the fight's clip times, `t` how long it has
   *  run; null for nothing. `all`: the legs too; `left`: the left arm alone. */
  act(A, st, now){
    const id=o=>o._bid||(o._bid=++this._n), h=A._bodyAct;
    if(A.dead){ if(!A._bodyDeath) A._bodyDeath={g:A._deathGroup || (typeof WgCombat==='object'? WgCombat.deathGroup(A) : 'Death1'), at:now}; return {group:A._bodyDeath.g, t:now-A._bodyDeath.at, all:true, id:'dead'}; }
    A._bodyDeath=null;
    if(h && (h.hold? !(A.down>0 || A.out) : now>=h.until)) A._bodyAct=null;
    else if(h && (h.hold || h.left || !(st.swing || st.cast || st.draw))) return Object.assign({t:now-h.at, all:true, id:id(h)}, h);
    const sw=st.swing;
    if(sw && sw.T && sw.T.keyed){
      const T=sw.T, r=sw.rate||1;
      if(sw.phase==='wind') return {group:T.group, from:T.start, to:T.max, t:sw.t, speed:r, id:id(sw)+'w'};
      const from=sw.from==null? T.minHit : sw.from, hit=(T.hit-from)/r;
      if(T.fol && sw.t>=hit) return {group:T.group, from:T.fol[0], to:T.fol[1], t:sw.t-hit, speed:r, id:id(sw)+'f'};
      return {group:T.group, from, to:T.fol? T.hit : T.stop, t:sw.t, speed:r, id:id(sw)+'s'};
    }
    const c=st.cast; if(c && c.T && c.T.keyed) return {group:'SpellCast', from:c.T.start, to:c.T.stop, t:c.t, id:id(c)};
    const d=st.draw || st.sheathe; if(d && d.keyed) return {group:d.g, from:d.start, to:d.stop, t:d.t, id:id(d)};
    return null;
  },
  /** A reaction of the player's (92_wg_combat.js `react`): a hit, a block, a knockdown. */
  react(A, group, hold){
    const b=this._shown, g=b && b.lib && b.lib[group.toLowerCase()]; if(!g || !b.real) return false;
    const now=(App.R && App.R._uvSecs)||0;
    A._bodyAct={group, hold:!!hold, left:group==='Shield', at:now, until:now+(+g[0]||0)};
    return true;
  },
  /** The rate the shown body's walk or run plays at, for a follower of the player to ease toward (77_wg_ai.js `leadOf`); null standing. */
  leadRate(){ return this._shown && this._leadRate>0? this._leadRate : null; },
  /** How long a group of the shown body is, or 0. */
  length(group){ const b=this._shown, g=b && b.lib && b.lib[String(group).toLowerCase()]; return g? +g[0]||0 : 0; },
  pose(b){
    const L=b.L, A=this.player(); if(!L || !L.pool || !A) return;
    const R=App.R, lib=b.lib, has=g=>!!lib[String(g).toLowerCase()], now=R._uvSecs||0, st=A._cb||{}, C=typeof WgCombat==='object'? WgCombat : null, W=typeof WgAI==='object'? WgAI : null;
    const tool=typeof WgPlayFight==='object' && WgPlayFight.tool && WgPlayFight.tool(A), k=tool? {group:'PickProbe', sfx:'1h'} : C? C.stance(A) : {group:'HandToHand', sfx:'hh'};
    const sfx=st.drawn? k.sfx : '', swim=!!(W && W.gs && A.t && W.swimming(A)), run=!WgPlay.walking(), sneak=!!R._sneaking;
    let low=this.legs({v:b.v||[0, 0], run, sneak, swim, air:!!(R.walk && R.walkSt && R.walkSt.ground===false), sfx}, has), rate=1;
    const spell=!!st.magic, idle=!low;
    if(!low){
      const s={crossbow:!!st.drawn && k.group==='Crossbow', sneak, swim, spell, sfx, has};
      low=W && W.chooseIdle? W.chooseIdle(0, false, s) : has('Idle'+sfx)? 'Idle'+sfx : 'Idle';
    }else if(W && W.playRate && W.rateKind(low)==='move'){
      // A werewolf's run is played x fWereWolfRunMult, with no weapon drawn (cs-ghidra/archive/r130_animation.md 3, H); the pace is not.
      rate=W.playRate(b.name, low, Math.hypot(b.v[0], b.v[1]), 1, {werewolfRun:run && !!W.playerWerewolf && !st.drawn});
    }
    // What a follower of the player eases its legs toward (77_wg_ai.js `leadOf`; r130 2): the shown body's walk or run.
    this._leadRate=(low && W && W.rateKind && W.rateKind(low)==='move' && rate>0)? rate : null;
    if(!has(low)) low='Idle';
    if(!has(low)) return;
    const act=this.act(A, st, now), on=act && has(act.group)? act : null;
    // Whether standing legs join in, by the fight's rule (92_wg_combat.js `legsCopy`).
    const still=!!on && idle && (C && C.legsCopy? C.legsCopy(on.group, low, {sneak, swim}) : !swim);
    const torch=!on && has('Torch') && this.torch(A), ready=spell && !on && has('IdleSpell');
    const label=low+'*'+rate+'|'+(on? on.group+'@'+on.id : ready? 'spell' : '')+(torch? '|torch' : '');
    if(label===L.spec) return;
    // The legs go on where they are when only the arms change.
    if(b.low!==low+'*'+rate){ b.low=low+'*'+rate; b.lowAt=now; }
    const base={group:low, at:b.lowAt, speed:rate}, sl=[base, base, base, base];
    if(ready){ const s={group:'IdleSpell', at:now, speed:1}; sl[1]=sl[2]=sl[3]=s; }
    if(on){ const s=this.stretch(b, on, now); for(const i of this.parts(on, still)) sl[i]=s; }
    if(torch) sl[2]={group:'Torch', at:now, speed:1};
    if(!WgAnimPool.set(L, sl, true, label)) L.spec=label;
    R.dirty=true;
  },
  /** Which slots (0 the legs, 2 the left arm) an `act` plays on: a block the left arm, a reaction all of
   *  them, a swing, cast or draw the torso and arms, and with `still` (standing legs that join in, 92_wg_combat.js `legsCopy`)
   *  the legs too. Pure. */
  parts(on, still){ return on.left? [2] : on.all || still? [0, 1, 2, 3] : [1, 2, 3]; },
  /** An `act` as a slot of this body: held on its last frame, in its own clip's times. */
  stretch(b, a, now){
    if(a.from==null) return {group:a.group, at:now-(a.t||0), speed:1, from:0, to:+b.lib[a.group.toLowerCase()][0]||0, hold:true};
    const mine=this.keys(b.lib, a.group), fight=(typeof WgPlayFight==='object' && WgAnimPool.keys(WgPlayFight.ANIM, a.group)) || mine;
    const from=this.warp(fight, mine, a.from), to=Math.max(from, this.warp(fight, mine, a.to)), span=a.to-a.from;
    const speed=(a.speed||1)*(span>0? (to-from)/span : 1);
    return {group:a.group, at:now-(a.t||0), speed:speed>0? speed : 1, from, to, hold:true};
  },
  /** Whether a light is carried in the left hand: not beside a weapon in both hands. */
  torch(A){
    const M=WgMenus, st=A._cb||{}, w=typeof WgCombat==='object' && st.drawn? WgCombat.weapon(A) : null;
    if(w && [2, 4, 5, 6, 8, 9, 10].includes(w.kind)) return false;
    return [...(A.equipped||[])].some(id=>{ const r=M.item(id); return r && r.t==='LIGH'; });
  },
};
WgPlayBody._hook=()=>WgPlayBody.safely(()=>WgPlayBody.place());
