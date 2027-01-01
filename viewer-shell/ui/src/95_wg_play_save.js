/* =====================================================================================
   Wraithguard: Play's saves, its main menu and a clean restart (PLAY_PLAN.md P5).

   Static, 2026-12-24: "the persistent game design is not quite what Im envisioning, while I like to jump in and out of modes,
   not having a save is lame, and not being able to restart it was lame when I hit bugs".

   - Saves: named slots, and QuickSave and QuickLoad on their keys (F5 and F9, the game's defaults in `WgPlay.DEFAULTS`, or
     the registry's rebound ones). Our own format (`wraithguard-play-save`, JSON), kept in the browser's IndexedDB beside the
     page, with export and import to a file. A save holds the whole of Play's session: the Scripts' world (globals, the
     journal and its entries, the date, every script instance's locals, the global scripts, the disabled, deleted, moved and
     placed references, locks, the dead counts, the levels SetLevel gave, every actor with what it carries and wears, its
     health, magicka and fatigue, its AI package and its fight), the leveled spawns, the doors' angles, the potions and spells
     made, the books read, the topics known, the explored map, the merchants' gold and stock, the traps disarmed, character
     creation's switches, the Mark, the quick keys, the hour and the weather, where the player stands and the camera, and
     what OpenMW Lua mods saved (`onSave`). The load list also exports a save as a Morrowind `.ess` (`exportEss`: the
     player and the globals so far; the world's changes are later steps, PLAY_PLAN.md).
   - A clean restart (`wipe`): every window shut, every timer, loop and listener of Play stopped, the Scripts' world reset, the
     Lua stopped, and every part's own session state forgotten. New Game and Load go through it, so a bug can be left
     behind without restarting the program.
   - The main menu's Save and Load (95_wg_play_options.js `mainPick`) open this file's save and load lists, and its New goes
     through `wipe` (95_wg_play_chargen.js `newGame`). The lists are the game's (cs-ghidra/ui_menus_and_video.md 14.2: a
     click on a save loads it or opens the name box over it); Delete, Export and Import are Wraithguard's own.

   Switching between Play and the other pages keeps the session as before (95_wg_play.js `leave`, `resume`).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlaySave={
  FORMAT:'wraithguard-play-save', VERSION:1,
  QUICK:'quicksave',      // the quicksave's slot (one, written over each time, as the game's Quiksave.ess, 0x41b0d3)
  AUTO:'autosave',        // the save before a rest or a wait (Autosave.ess, 0x610490)
  DB:'wgPlaySaves',
  _db:null, _mem:null,    // the IndexedDB connection; `_mem` the slots kept in memory where the browser has none
  _busy:false,            // a save or a load under way

  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  P(){ return typeof WgPlay==='object'? WgPlay : null; },
  word(k, d){ const M=this.M(); return M && M.word? M.word(k, d) : d; },

  /* ---- the codec: a graph of Maps, Sets and objects as JSON ---------------------------------------

     What the session holds is a graph, not a tree: an actor's `move.items` is its `items`, a merchant's `items` is its
     `stock` and the actor's inventory while trading, a script instance is an actor's `t`, an actor in another's list of
     enemies is the actor itself. `encode` keeps that: a Map, Set, array or object met twice is written once and named by
     `$i`, and `{$id}` points back at it, so `decode` gives back the same shape (cycles too). Maps are `{$m:[[k, v]...]}`,
     Sets `{$s:[...]}`, typed arrays `{$ta:name, v:[...]}`, a number that JSON cannot hold `{$n:'Infinity'}`, undefined
     `{$u:1}`, a function `{$f:1}` (read back as undefined; `fix` makes the known ones again). A key of an object that
     begins with $ is written with one more $. An instance of a class (an element, a GL object, a promise) is left out.
     `o.skip(v)` -> 'drop' leaves a value out (a property holding it is not written), or an object {key, id, ...} writes a
     reference of the scene by its key (`{$r}`), which `o.ref(r)` turns back into that scene's reference. */
  tag(v){ return Object.prototype.toString.call(v).slice(8, -1); },
  plain(v){ const p=Object.getPrototypeOf(v); return p===null || p===Object.prototype || (p && p.constructor && p.constructor.name==='Object' && Object.getPrototypeOf(p)===null); },
  encode(root, o){
    o=o||{};
    const skip=o.skip||(()=>null), seen=new Map(), ids=new Map(), MAX=200;
    let n=0;
    const kind=v=>{
      const t=this.tag(v);
      if(t==='Map' || t==='Set' || t==='Array' || t==='Date') return t;
      if(ArrayBuffer.isView(v) && t!=='DataView') return 'typed';
      return this.plain(v)? 'Object' : null;
    };
    // First pass: how often each container is met (those met twice get a name).
    const count=(v, d)=>{
      if(!v || typeof v!=='object' || d>MAX) return;
      if(skip(v)) return;
      const k=kind(v); if(!k) return;
      const c=seen.get(v)||0; seen.set(v, c+1); if(c) return;
      if(k==='Map') for(const [a, b] of v){ count(a, d+1); count(b, d+1); }
      else if(k==='Set' || k==='Array') for(const x of v) count(x, d+1);
      else if(k==='Object') for(const key of Object.keys(v)) count(v[key], d+1);
    };
    count(root, 0);
    const DROP={};
    const walk=(v, d)=>{
      if(v===undefined) return {$u:1};
      if(v===null || typeof v==='boolean' || typeof v==='string') return v;
      if(typeof v==='number') return Number.isFinite(v)? v : {$n:String(v)};
      if(typeof v==='bigint') return Number(v);
      if(typeof v==='function') return {$f:1};
      if(typeof v!=='object' || d>MAX) return DROP;
      const s=skip(v);
      if(s==='drop') return DROP;
      if(s && typeof s==='object') return {$r:s};
      const k=kind(v); if(!k) return DROP;
      if(ids.has(v)) return {$id:ids.get(v)};
      const shared=(seen.get(v)||0)>1, id=shared? ++n : 0;
      if(shared) ids.set(v, id);
      const named=x=>{ if(id) x.$i=id; return x; };
      if(k==='Date') return named({$d:v.getTime()});
      if(k==='typed') return named({$ta:this.tag(v), v:Array.from(v)});
      if(k==='Map'){ const out=named({$m:[]}); for(const [a, b] of v){ const ka=walk(a, d+1), vb=walk(b, d+1); if(ka!==DROP && vb!==DROP) out.$m.push([ka, vb]); } return out; }
      if(k==='Set'){ const out=named({$s:[]}); for(const x of v){ const e=walk(x, d+1); if(e!==DROP) out.$s.push(e); } return out; }
      if(k==='Array'){
        const list=[]; for(const x of v){ const e=walk(x, d+1); list.push(e===DROP? null : e); }
        return id? {$l:list, $i:id} : list;
      }
      const out={};
      for(const key of Object.keys(v)){ const e=walk(v[key], d+1); if(e!==DROP) out[key.startsWith('$')? '$'+key : key]=e; }
      if(id) out.$i=id;
      return out;
    };
    const r=walk(root, 0);
    return r===DROP? null : r;
  },
  decode(tree, o){
    o=o||{};
    const ids=new Map(), refer=o.ref||(r=>Object.assign({}, r)), self=this;
    const keep=(x, id)=>{ if(id) ids.set(id, x); return x; };
    const walk=v=>{
      if(v===null || typeof v!=='object') return v;
      if(Array.isArray(v)) return v.map(walk);
      if('$id' in v) return ids.get(v.$id);
      if('$u' in v || '$f' in v) return undefined;
      if('$n' in v) return Number(v.$n);
      if('$r' in v) return refer(v.$r);
      if('$d' in v) return keep(new Date(v.$d), v.$i);
      if('$ta' in v){ const C=(typeof globalThis==='object' && globalThis[v.$ta]) || null; return keep(C && C.from? C.from(v.v||[]) : (v.v||[]).slice(), v.$i); }
      if('$m' in v){ const m=keep(new Map(), v.$i); for(const [a, b] of v.$m||[]) m.set(walk(a), walk(b)); return m; }
      if('$s' in v){ const s=keep(new Set(), v.$i); for(const x of v.$s||[]) s.add(walk(x)); return s; }
      if('$l' in v){ const a=keep([], v.$i); for(const x of v.$l||[]) a.push(walk(x)); return a; }
      const out=keep({}, v.$i);
      for(const key of Object.keys(v)){
        if(key==='$i') continue;
        const x=walk(v[key]); if(x!==undefined) out[key.startsWith('$$')? key.slice(1) : key]=x;
      }
      return out;
    };
    void self;
    return walk(tree);
  },

  /* ---- what the session is ----------------------------------------------------------------------- */

  /** The Scripts' fields a save keeps: their world as the scripts and the AI have left it. Not kept: what is read again from
   *  the load order (records, parsed scripts, the actors' definitions), what is drawn (animations, bolts in flight, sounds),
   *  the scripts that errored (a load gives each a new start) and the log. */
  SCRIPT_KEYS:['state', 'inst', 'globalRun', 'disabled', '_changed', '_seeded', 'deleted', 'deadCount', 'locks', 'controlsOff', 'moved', 'placed', '_placeN',
    '_startAt', '_levelSet', '_held', '_away', '_cellNow', '_homeRef', 'actors', '_kept', 'topics', '_packed', '_castN', 'msg', '_idOff'],
  /** The spawns' own (95_wg_play_spawn.js): which list gave what, and what each roll gave. What the scene drew is not kept. */
  SPAWN_KEYS:['points', 'rolls', 'kept', 'states'],

  /** The scene's references, as the codec leaves them out: an object a script instance or an actor holds of the scene
   *  (its `ref`, `_ref`) is the next scene's, found again by its key. What Play placed is kept whole, and so is the load
   *  order's reference of one a script moved to another cell (`_homeRef`: the next scene draws it from there). */
  sceneRefs(S){
    const placed=new Set((S && S.placed)||[]), out=new Set(), sc=typeof App==='object' && App._scene;
    if(S && S._homeRef) for(const h of S._homeRef.values()) if(h && h.ref) placed.add(h.ref);
    if(sc){ for(const c of sc.cells||[]){ out.add(c); for(const r of c.refs||[]) if(r && !placed.has(r)) out.add(r); } out.add(sc); if(sc.centre) out.add(sc.centre); }
    return out;
  },
  /** Where the player stands: the cell to load (`WgPlay.loadCell`'s spec), the position, the heading and the camera. */
  where(){
    const S=this.S(), sc=typeof App==='object' && App._scene, c=sc && sc.centre;
    const pos=S? S.posOf({player:true}).map(v=>Math.round(v*100)/100) : [0, 0, 0], rot=S? +S.rotOf({player:true})[2]||0 : 0;
    const inside=!!(c && c.kind==='int');
    const cell=inside? 'int:'+String(c.name||'') : Math.floor(pos[0]/8192)+','+Math.floor(pos[1]/8192);
    const R=typeof App==='object' && App.R;
    return {cell, name:inside? String(c.name||'') : String((c && c.name)||''), interior:inside, pos, rot, third:!!(R && R.thirdDist>0)};
  },
  /** The whole session as one object (encoded at once, so what two parts share stays shared). */
  gather(){
    const S=this.S(), P=this.P(); if(!S || !P || !P.session) return null;
    const scripts={}; for(const k of this.SCRIPT_KEYS) scripts[k]=S[k];
    const Sp=typeof WgPlaySpawn==='object'? WgPlaySpawn : null, spawn={};
    if(Sp) for(const k of this.SPAWN_KEYS) spawn[k]=Sp[k];
    const C=typeof WgChargen==='object'? WgChargen : null, M=this.M(), T=typeof WgTalk==='object'? WgTalk : null;
    const sky=typeof Sky==='object'? {weather:Sky.weather, next:Sky.next||null, blend:+Sky.blend||0} : null;
    const sess=Object.assign({}, P.session); delete sess.started;
    return {
      scripts, spawn,
      play:{session:sess, doors:P._doors, walk:P.walkValues? P.walkValues() : null, alwaysRun:!!P._alwaysRun},
      chargen:C? {off:C.off, allowed:M && M.allowed? Object.assign({}, M.allowed) : null} : null,
      books:typeof WgPlayBooks==='object'? WgPlayBooks.read : null,
      topics:T && T.known? T.known() : null,
      map:typeof WgPlayMap==='object' && WgPlayMap.save? WgPlayMap.save() : null,
      merchants:typeof WgPlaySvc==='object'? WgPlaySvc.merchants : null,
      made:typeof WgPlayCraft==='object'? WgPlayCraft.save() : null,
      traps:typeof WgPlayFight==='object'? WgPlayFight._noTrap : null,
      time:{hour:typeof App==='object' && App.hour!=null? +App.hour : null, sky}};
  },
  /** What the save list shows of a save without reading the whole of it. */
  meta(slot, name, at){
    const S=this.S(), A=S && S.actors && S.actors.get('player'), st=(S && S.state)||{};
    return {slot, name:String(name||''), made:new Date().toISOString(), player:(A && A.name)||'', level:(A && +A.level)||1,
      cell:at.name || at.cell, day:st.day, month:st.month, year:st.year, hour:typeof App==='object' && App.hour!=null? +App.hour : null};
  },
  /** The save in hand, as the record kept: {format, version, meta, where, state, lua}. Null outside a started session. */
  async snapshot(slot, name){
    const P=this.P(), S=this.S();
    if(!P || !S || !P.session || !P.session.started) return null;
    const at=this.where(), refs=this.sceneRefs(S);
    // The scene's own references are found again by key in the next scene (`ref`, `_ref` and the cells are dropped).
    const state=this.encode(this.gather(), {skip:v=>refs.has(v)? 'drop' : null});
    const rec={format:this.FORMAT, version:this.VERSION, meta:this.meta(slot, name, at), where:at, state, lua:null};
    // What OpenMW Lua mods save (`onSave`), asked for now; the world's state is already taken.
    const L=typeof WgPlayLua==='object'? WgPlayLua : null;
    if(L && L.running && L.running()){ try{ await L.save(); }catch(_){} }
    if(L && L.saved) rec.lua=JSON.parse(JSON.stringify(L.saved));
    return rec;
  },

  /* ---- where saves are kept: IndexedDB (two stores: `meta` for the list, `data` for the save) ------------------------ */

  db(){
    if(this._db) return this._db;
    const I=typeof indexedDB==='object' && indexedDB? indexedDB : null;
    if(!I) return this._db=Promise.resolve(null);
    return this._db=new Promise(ok=>{
      let r; try{ r=I.open(this.DB, 1); }catch(_){ ok(null); return; }
      r.onupgradeneeded=()=>{ const d=r.result; for(const s of ['meta', 'data']) if(!d.objectStoreNames.contains(s)) d.createObjectStore(s, {keyPath:'slot'}); };
      r.onsuccess=()=>ok(r.result); r.onerror=()=>ok(null); r.onblocked=()=>ok(null);
    });
  },
  mem(){ return this._mem||(this._mem=new Map()); },
  tx(d, stores, mode, fn){
    return new Promise((ok, no)=>{
      let t, out; try{ t=d.transaction(stores, mode); }catch(e){ no(e); return; }
      t.oncomplete=()=>ok(out); t.onerror=()=>no(t.error); t.onabort=()=>no(t.error);
      out=fn(t);
    });
  },
  req(r){ return new Promise((ok, no)=>{ r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }); },
  async put(rec){
    const d=await this.db();
    if(!d){ this.mem().set(rec.meta.slot, JSON.parse(JSON.stringify(rec))); return true; }
    await this.tx(d, ['meta', 'data'], 'readwrite', t=>{ t.objectStore('meta').put(rec.meta); t.objectStore('data').put({slot:rec.meta.slot, rec}); });
    return true;
  },
  async get(slot){
    const d=await this.db();
    if(!d){ const r=this.mem().get(slot); return r? JSON.parse(JSON.stringify(r)) : null; }
    let got=null; await this.tx(d, ['data'], 'readonly', t=>{ this.req(t.objectStore('data').get(slot)).then(x=>{ got=x? x.rec : null; }); });
    return got;
  },
  /** Every save's meta, the newest first. */
  async list(){
    const d=await this.db();
    let all=[];
    if(!d) all=[...this.mem().values()].map(r=>r.meta);
    else await this.tx(d, ['meta'], 'readonly', t=>{ this.req(t.objectStore('meta').getAll()).then(x=>{ all=x||[]; }); });
    return all.filter(m=>m && m.slot).sort((a, b)=>String(b.made).localeCompare(String(a.made)));
  },
  async remove(slot){
    const d=await this.db();
    if(!d){ this.mem().delete(slot); return true; }
    await this.tx(d, ['meta', 'data'], 'readwrite', t=>{ t.objectStore('meta').delete(slot); t.objectStore('data').delete(slot); });
    return true;
  },
  newSlot(){ return 's'+Date.now().toString(36)+Math.random().toString(36).slice(2, 6); },
  /** A save's name as the list shows it when none was typed: the player and the place. */
  defaultName(){ const S=this.S(), A=S && S.actors && S.actors.get('player'), at=this.where(); return ((A && A.name)||'Player')+' - '+(at.name || at.cell); },

  /* ---- saving and loading ------------------------------------------------------------------------ */

  /** Whether the game would save now (0x5fcf90): character creation over (`CharGenState` -1), no dialogue, the player alive;
   *  and Play's own: a started session, nothing loading. A reason, '' when it may. */
  whyNot(){
    const P=this.P(); if(!P || !P.on || !P.session || !P.session.started) return 'no game';
    if(this._busy) return 'busy';
    if(P.loadingScreen && P.loadingScreen()) return 'loading';
    if(typeof WgTalk==='object' && WgTalk.open) return 'dialogue';
    if(typeof WgChargen==='object' && (WgChargen.menu || WgChargen._starting)) return 'chargen';
    const S=this.S(), A=S && S.actors && S.actors.get('player'), g=S && S.global? S.global('chargenstate') : null;
    if(g && +g.v>0) return 'chargen';   // a game begun from the start form never had character creation: 0
    if(A && A.dead) return 'dead';
    return '';
  },
  /** Saves into `slot` (a new one when none) under `name`. True when it is kept. */
  async save(slot, name){
    const why=this.whyNot(); if(why) return false;
    this._busy=true;
    try{
      slot=slot||this.newSlot();
      const rec=await this.snapshot(slot, name||this.defaultName());
      if(!rec) return false;
      await this.put(rec);
      return true;
    }catch(e){
      if(typeof toast==='function') toast('The game was not saved: '+String((e && e.message)||e), 'err', 6000);
      return false;
    }finally{ this._busy=false; }
  },
  /** QuickSave: the one quicksave slot written over. The game shows its loading window with sNotifyMessage4 while it writes
   *  (0x4bbc30) and no line after; Play's is a HUD line. */
  async quickSave(){
    const why=this.whyNot(), P=this.P();
    if(why){ if(why==='dead' || why==='dialogue' || why==='chargen') P && P.say && P.say(this.word('sSaveGameDenied', 'You cannot save the game right now.')); return false; }
    if(P && P.say) P.say(this.word('sNotifyMessage4', 'Saving...'));
    return this.save(this.QUICK, 'Quicksave');   // Morrowind.ini [SaveNames] Quiksave's default
  },
  /** The save before the hours of a rest or a wait, when Options has it on (0x610490, 0x610640, 0x6107d0). */
  async restSave(){
    if(!(typeof WgPlayOptions==='object' && WgPlayOptions.quickSaveRest && WgPlayOptions.quickSaveRest()) || this.whyNot()) return false;
    return this.save(this.AUTO, 'Autosave');
  },
  async quickLoad(){
    if(this._busy) return false;
    const rec=await this.get(this.QUICK);
    return rec? this.load(rec) : false;   // no question, and with no quicksave the game says nothing (0x4c4530)
  },

  /** A clean end of the session: every window shut, every loop, timer and listener of Play stopped, the Scripts' world and the
   *  Lua reset, and each part's session state forgotten, as the program just opened. Play stays on (its page and HUD); the
   *  session is null until a new game or a load gives one. */
  wipe(){
    const P=this.P(), S=this.S(); if(!P) return false;
    const call=(o, f, ...a)=>{ try{ if(o && typeof o[f]==='function') return o[f](...a); }catch(e){ if(typeof WgLog==='object' && WgLog.add) WgLog.add('Play: '+f+' on a restart: '+String((e && e.message)||e), 'warn'); } return null; };
    const has=n=>typeof globalThis==='object' && globalThis[n] && typeof globalThis[n]==='object'? globalThis[n] : null;
    // The windows: the main menu, Options and the console, the save list, the dialogue, books, rest, the quick keys, character creation, Menu Mode.
    this.close();
    call(has('WgPlayOptions'), 'end');
    call(has('WgTalk'), 'close', true);
    const B=has('WgPlayBooks'); if(B && B.cur) call(B, 'close');
    call(has('WgPlayRest'), 'end');
    call(has('WgQuick'), 'end');
    call(has('WgVideo'), 'stopAll');
    call(has('WgPlaySplash'), 'hide');
    // Play's own loops, listeners and camera (the door swings end, the third person goes, the timers stop).
    call(P, 'stop');
    if(P._doors) P._doors.clear(); if(P._asides) P._asides.clear(); if(P._npcAsked) P._npcAsked.clear();
    P._autoRun=false; P._playWalk=null; P._playSwitches=null; P._going=false; P.arriving=false;
    // The breath under water (71_wg_walk.js `breathe`): the head out until the first step in the loaded world finds water.
    { const Wk=typeof WgWalk==='object'? WgWalk : null; if(Wk){ Wk.headUnder=false; Wk.feetUnder=false; Wk.breath=null; Wk._choke=0; Wk._breathOf=null; } }
    call(P, 'loading', null);
    { const h=P._hud, f=h && h.querySelector && h.querySelector('.fade'); if(f){ f.style.transition=''; f.style.opacity='0'; } }
    // The fight (the death panel, arrows in flight) and the Scripts' world, then everything the Scripts' reset leaves to its parts.
    call(has('WgPlayFight'), 'reset');
    const Cb=has('WgCombat'); if(Cb){ if(Cb.arrows) Cb.arrows.length=0; if(Cb.pending && Cb.pending.clear) Cb.pending.clear(); }
    if(S){ if(S.on) call(S, 'setOn', false); else call(S, 'reset', false); S.paused=false; S._suspended=false; }
    const C=has('WgChargen'); call(C, 'reset'); if(C){ C.menu=null; }
    const Mn=this.M(); if(Mn){ call(Mn, 'end'); Mn._msg=null; }
    call(has('WgPlaySpawn'), 'forget'); const Sp=has('WgPlaySpawn'); if(Sp) Sp._loaded=false;
    const L=has('WgPlayLua'); if(L){ call(L, 'reset'); call(L, 'forget'); }
    call(has('WgPlayMap'), 'forget');
    call(has('WgPlayBooks'), 'forget');
    call(has('WgTalk'), 'forget');
    const V=has('WgPlaySvc'); if(V && V.merchants) V.merchants.clear();
    const Cr=has('WgPlayCraft'); if(Cr && Cr.made) for(const t of Object.keys(Cr.made)) Cr.made[t]={};
    try{ localStorage.removeItem('wgPlaySession'); }catch(_){}
    P.session=null;
    if(P._card) P._card.hidden=true;
    return true;
  },

  /** A save brought back: the session wiped, the save's world put in the Scripts, its cell loaded, the player where it stood. */
  async load(rec){
    const P=this.P(), S=this.S();
    if(!P || !S || this._busy || !this.valid(rec)) return false;
    if(P.loadingScreen && P.loadingScreen() && !(typeof WgPlayFight==='object' && WgPlayFight._panel)) return false;
    this._busy=true;
    const splash=typeof WgPlaySplash==='object'? WgPlaySplash : null;
    try{
      this.wipe();
      if(splash) await splash.show();
      const at=rec.where;
      const st=this.decode(rec.state, {ref:r=>r})||{};
      this.put_(st, rec);
      // The scene is built with the save's world over it (17_cell.js `live` asks the Scripts for `overlay` while they are on):
      // on from here, their frames not yet running.
      S.on=true;
      if(typeof App==='object') App._scene=null;
      await P.loadCell(at.cell, at.pos);
      if(!P.on) return false;
      S.setOn(true); if(S._el) S._el.hidden=true;
      await P.standing(at.pos);
      if(!P.on) return false;
      P.place({pos:at.pos, rot:at.rot, third:!!at.third});
      if(splash) splash.hide();
      P.hud(); P.begin();
      return true;
    }catch(e){
      if(typeof toast==='function') toast('The save did not load: '+String((e && e.message)||e), 'err', 6000);
      return false;
    }finally{ this._busy=false; if(splash) splash.hide(); }
  },
  valid(rec){ return !!(rec && rec.format===this.FORMAT && rec.version>=1 && rec.version<=this.VERSION && rec.where && Array.isArray(rec.where.pos) && rec.state); },
  /** The decoded save into each part (`load`, before the cell is loaded). */
  put_(st, rec){
    const P=this.P(), S=this.S();
    const sc=st.scripts||{};
    for(const k of this.SCRIPT_KEYS) if(sc[k]!==undefined) S[k]=sc[k];
    // What a cleared world starts with, where the save had none.
    for(const k of ['inst', 'globalRun', 'moved', 'locks', 'deadCount', '_startAt', '_levelSet', '_held', '_away', '_cellNow', '_homeRef', 'actors', '_kept'])
      if(!(S[k] instanceof Map)) S[k]=new Map();
    for(const k of ['disabled', '_changed', '_seeded', 'deleted', 'topics']) if(!(S[k] instanceof Set)) S[k]=new Set();
    if(!Array.isArray(S.placed)) S.placed=[];
    if(!(S._packed instanceof Set)) S._packed=new Set();
    if(!S.state || !(S.state.globals instanceof Map)) S.state=Object.assign({day:16, month:7, year:427, entries:[], heard:[], pcBountySuspended:false}, S.state||{}, {globals:new Map()});
    if(!(S.state.journal instanceof Map)) S.state.journal=new Map();
    S._globalsRead=true;   // the save's globals and global scripts stand: the load order's start scripts are not started again
    S._instV=(S._instV|0)+1;
    this.fix(S);
    // Leveled spawns.
    const Sp=typeof WgPlaySpawn==='object'? WgPlaySpawn : null;
    if(Sp && st.spawn){ for(const k of this.SPAWN_KEYS) if(st.spawn[k] instanceof Map) Sp[k]=st.spawn[k]; Sp._loaded=true; }
    // Play's session: the form and plan, the Mark, the quick keys, the camera; the doors' angles (each stands where it was).
    const pl=st.play||{}, sess=Object.assign({}, pl.session||{}, {started:true});
    if(sess.plan) sess.plan=Object.assign({}, sess.plan, {newGame:false});
    sess.luaBegun=true;    // the Lua mods get what they saved, not a new game's start (95_wg_play_lua.js `extra`)
    P.session=sess;
    if(pl.doors instanceof Map){ for(const d of pl.doors.values()) if(d) d.dir=0; P._doors=pl.doors; }
    if(pl.walk && typeof WgWalk==='object' && WgWalk.st){ Object.assign(WgWalk.st, pl.walk); if(WgWalk.keep) WgWalk.keep(); }
    if(pl.alwaysRun!=null) P._alwaysRun=!!pl.alwaysRun;
    // Character creation's switches.
    const C=typeof WgChargen==='object'? WgChargen : null, M=this.M();
    if(C && st.chargen){ if(st.chargen.off instanceof Set){ C.off.clear(); for(const x of st.chargen.off) C.off.add(x); } if(st.chargen.allowed && M && M.allowed) Object.assign(M.allowed, st.chargen.allowed); }
    // The books read, the topics known, the explored map, the merchants, the made records, the traps disarmed.
    const B=typeof WgPlayBooks==='object'? WgPlayBooks : null; if(B && st.books instanceof Set) for(const k of st.books) B.read.add(String(k).toLowerCase());
    const T=typeof WgTalk==='object'? WgTalk : null;
    if(T && st.topics instanceof Set){ T._known=new Set([...st.topics].map(x=>String(x).toLowerCase())); try{ localStorage.setItem('wgPlayTopics', JSON.stringify([...T._known])); }catch(_){} }
    if(st.map && typeof WgPlayMap==='object' && WgPlayMap.restore) WgPlayMap.restore(st.map);
    if(st.merchants instanceof Map && typeof WgPlaySvc==='object') WgPlaySvc.merchants=st.merchants;
    if(st.made && typeof WgPlayCraft==='object') WgPlayCraft.load(st.made);
    if(st.traps instanceof Set && typeof WgPlayFight==='object'){ WgPlayFight._noTrap.clear(); for(const k of st.traps) WgPlayFight._noTrap.add(k); }
    // The hour and the weather.
    const tm=st.time||{};
    if(tm.hour!=null && typeof App==='object' && App.setHour) App.setHour(+tm.hour);
    else if(tm.hour!=null){ const h=typeof $==='function' && $('#p_hour'); if(h){ h.value=String(tm.hour); h.dispatchEvent(new Event('input')); } }
    if(tm.sky && typeof Sky==='object' && Sky.WEATHERS){ const i=Sky.WEATHERS.indexOf(tm.sky.weather); if(i>=0 && Sky.setImmediate) Sky.setImmediate(i); }
    // What the Lua mods saved, for their `onLoad` (95_wg_play_lua.js `read`).
    const L=typeof WgPlayLua==='object'? WgPlayLua : null;
    if(L && rec.lua && rec.lua.data){ L.saved={name:String(rec.lua.name||''), data:rec.lua.data}; try{ localStorage.setItem(L.SAVE, JSON.stringify(L.saved)); }catch(_){} }
    // The partial session Play keeps for the next visit (95_wg_play.js `saveSession`) follows the loaded game.
    if(P.saveSession) P.saveSession();
  },
  /** What the codec could not keep, made again: an actor's item weights (a function of the Scripts'), a script waiting on a
   *  video or partway through a block starts its block again. */
  fix(S){
    for(const A of S.actors.values()){
      if(!A || typeof A!=='object') continue;
      if(A.move && A.move.items && typeof A.move.itemWeight!=='function') A.move.itemWeight=id=>S.itemWeights.get(String(id).toLowerCase())||0;
      if(A.key==='player') A.t={player:true};
      else if(!A.t || typeof A.t!=='object') A.t=S.inst.get(A.key)||{key:A.key, id:A.id};
    }
    for(const run of [...S.globalRun.values(), ...S.inst.values()]){ if(!run) continue; run.resume=null; run.binkWait=null; }
    if(S.msg && !(S.msg.run && S.msg.buttons)) S.msg=null;
  },

  /* ---- New Game ---------------------------------------------------------------------------------- */

  /** The main menu's New Game: the session wiped, then the game's new game (95_wg_play_chargen.js `newGame`). */
  async newGame(){
    if(this._busy) return false;
    this.close();
    if(typeof WgChargen==='object' && WgChargen.newGame) return WgChargen.newGame();
    return false;
  },

  /* ---- the main menu and the save and load lists ------------------------------------------------------ */

  /** The windows of this file that may be up. */
  NAMES:['MenuInputSave', 'MenuSave', 'MenuLoad'],
  shown(){ const M=this.M(); return !!(M && M._dlg && M._dlg.some(x=>this.NAMES.includes(x.name))); },
  close(){ const M=this.M(); if(!M || !M.undialog) return false; const was=this.shown(); for(const n of this.NAMES) M.undialog(n); if(was && typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook(); return was; },
  /** Back to the main menu (95_wg_play_options.js), as the lists' Cancel and Esc go. */
  back(){ this.close(); if(typeof WgPlayOptions==='object' && WgPlayOptions.main) WgPlayOptions.main(); },
  btn(name, text, fn, o){ const b=wgEl('button', Object.assign({'data-el':name}, o||{}), text); b.onclick=fn; return b; },
  when(m){
    const S=this.S(), R=typeof WgPlayRest==='object'? WgPlayRest : null;
    let game='';
    if(m && m.day!=null && R && R.dateLine){ try{ game=R.dateLine({day:m.day, month:m.month, year:m.year, hour:m.hour}); }catch(_){ game=''; } }
    if(!game && m && m.day!=null) game=m.day+'/'+((+m.month|0)+1)+'/'+m.year;
    void S;
    const real=m && m.made? new Date(m.made) : null;
    return [game, real && !isNaN(real)? real.toLocaleString() : ''].filter(Boolean).join(', ');
  },
  /** One save of a list: its name, what the game's tooltip tells of it (cell, player, level, day, when it was written), and
   *  Wraithguard's own small buttons. A click on it is `pick`. */
  row(m, pick, own){
    const label=wgEl('span', {style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}, m.name);
    const sub=wgEl('div', {class:'hint', style:'font-size:11px;opacity:.8'}, [m.player? m.player+(m.level? ' ('+m.level+')' : '') : '', m.cell||'', this.when(m)].filter(Boolean).join(' - '));
    const r=wgEl('div', {'data-slot':m.slot, class:'wg-row', style:'display:flex;flex-direction:column;cursor:pointer;padding:3px 4px;border-bottom:1px solid var(--line,#444)'},
      wgEl('div', {style:'display:flex;align-items:center;gap:4px'}, label, own), sub);
    r.onclick=e=>{ if(!(e.target && e.target.closest && e.target.closest('button'))) pick(m, r); };
    return r;
  },
  /** Delete, asked by a second press (Wraithguard's own: the game has no way to delete a save). */
  delBtn(m, then){
    const d=this.btn('MenuLoad_delete', 'Delete', async()=>{ if(!d.dataset.sure){ d.dataset.sure='1'; d.textContent='Delete?'; return; } await this.remove(m.slot); then(); }, {title:'Delete this save', style:'font-size:11px'});
    return d;
  },
  LIST:'width:min(92vw,420px);max-height:86vh',
  /** The save list (MenuSave, 0x611350): a new save's row, then the saves, the newest first; a click opens the name box. */
  async saveMenu(){
    const M=this.M(); if(!M || this._busy) return false;
    if(this.whyNot()){ const P=this.P(); if(P && P.say) P.say(this.word('sSaveGameDenied', 'You cannot save the game right now.')); return false; }
    this.close();
    const rows=wgEl('div', {'data-el':'MenuSave_SaveScroll', style:'height:46vh;overflow:auto;margin:6px 0'});
    const draw=l=>{
      const fresh=wgEl('div', {'data-slot':'', class:'wg-row', style:'cursor:pointer;padding:3px 4px'}, this.word('sSaveMenu1', 'New save'));
      fresh.onclick=()=>this.nameBox(null);
      wgSet(rows, [fresh, ...l.map(m=>this.row(m, x=>this.nameBox(x), [this.delBtn(m, async()=>draw(await this.list()))]))]);
    };
    draw(await this.list());
    M.dialog('MenuSave', this.word('sSaveGame', 'Save Game'), [rows, wgEl('div', {style:'display:flex;justify-content:flex-end'},
      this.btn('MenuSave_Cancelbutton', this.word('sCancel', 'Cancel'), ()=>this.back()))], this.LIST);
    return true;
  },
  /** The name of a save (MenuInputSave, 0x5c89b0, 0x5c8d70): 31 characters, empty for a new save, `over`'s own for one to
   *  write over, which is asked (sMessage4); a new save needs a name (sNotifyMessage65). Cancel leaves the list too. */
  nameBox(over){
    const M=this.M(), W=(k, d)=>this.word(k, d);
    const name=wgEl('input', {'data-el':'MenuInputSave_NameSpace', type:'text', maxlength:'31', spellcheck:'false', value:over? over.name : '', style:'width:280px;box-sizing:border-box'});
    const write=async()=>{ if(await this.save(over? over.slot : null, name.value.trim())) this.close(); else M.undialog('MenuInputSave'); };
    const ok=()=>{
      if(over){ WgPlayOptions.ask(W('sMessage4', 'Write over this save?'), write); return; }
      if(!name.value.trim()){ const P=this.P(); if(P && P.say) P.say(W('sNotifyMessage65', 'The save needs a name.')); return; }
      write();
    };
    name.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter'){ e.preventDefault(); ok(); } };
    M.dialog('MenuInputSave', '', [name, wgEl('div', {style:'display:flex;gap:6px;justify-content:flex-end;margin-top:6px'},
      this.btn('MenuInputSave_OkNextbutton', W('sOK', 'OK'), ok), this.btn('MenuInputSave_Cancelbutton', W('sCancel', 'Cancel'), ()=>this.back()))], 'min-width:300px');
    setTimeout(()=>{ try{ name.focus(); name.select(); }catch(_){} }, 0);
    return true;
  },
  /** The load list (MenuLoad, 0x5dce20, 0x5dd1e0): a click on a save loads it, asked (sMessage1) while a game is on and the
   *  player lives. Export, Import and Delete are Wraithguard's own. `cancel`: what its Cancel does (the main menu again
   *  unless given: the death panel gives its own). */
  async loadMenu(cancel){
    const M=this.M(); if(!M || this._busy) return false;
    this.close();
    const go=async m=>{ const rec=await this.get(m.slot); if(!rec) return; this.close(); await this.load(rec); };
    const pick=m=>{
      const P=this.P(), S=this.S(), A=S && S.actors && S.actors.get('player');
      if(P && P.session && P.session.started && !(A && A.dead)) WgPlayOptions.ask(this.word('sMessage1', 'Load this save? What is not saved will be lost.'), ()=>go(m));
      else return go(m);
    };
    const rows=wgEl('div', {'data-el':'MenuLoad_SaveScroll', style:'height:46vh;overflow:auto;margin:6px 0'});
    const small={style:'font-size:11px'};
    const draw=l=>wgSet(rows, l.length? l.map(m=>this.row(m, pick, [
      this.btn('MenuLoad_export', 'Export', ()=>this.exportSlot(m.slot), Object.assign({title:'Write this save to a file (Wraithguard\'s own format)'}, small)),
      this.btn('MenuLoad_ess', '.ess', ()=>this.exportEss(m.slot), Object.assign({title:'Write this save as a Morrowind .ess: the player and the globals, loading you where you stand'}, small)),
      this.delBtn(m, async()=>draw(await this.list()))])) : wgEl('div', {class:'hint'}, 'No saves yet.'));
    draw(await this.list());
    this._cancel=typeof cancel==='function'? cancel : null;
    const inn=this.btn('MenuLoad_import', 'Import...', async()=>{ if(await this.importFile()) draw(await this.list()); }, {title:'Add a save from a file written by Export'});
    M.dialog('MenuLoad', this.word('sLoadGame', 'Load Game'), [rows, wgEl('div', {style:'display:flex;gap:6px;justify-content:space-between'}, inn,
      this.btn('MenuLoad_Okbutton', this.word('sCancel', 'Cancel'), ()=>this.cancel()))], this.LIST);
    return true;
  },
  /** The load list's Cancel (and Esc): back to the main menu, or to what opened it. */
  cancel(){ const f=this._cancel; this._cancel=null; if(f){ this.close(); f(); } else this.back(); },
  /** One save to a file the person picks (`Engine.saveAs`). */
  async exportSlot(slot){
    const rec=await this.get(slot); if(!rec || typeof Engine!=='object' || !Engine.saveAs) return null;
    const safe=String(rec.meta && rec.meta.name || 'save').replace(/[^\w .,-]+/g, '_').slice(0, 60)||'save';
    try{ return await Engine.saveAs(safe+'.wgsave', JSON.stringify(rec), [{name:'Wraithguard Play save', extensions:['wgsave']}]); }
    catch(e){ if(typeof toast==='function') toast('The save was not written: '+String((e && e.message)||e), 'err', 6000); return null; }
  },
  /** A save read from a file (an Export's), added to the list under a new slot. */
  importText(text){
    let rec; try{ rec=JSON.parse(String(text||'')); }catch(_){ return null; }
    if(!this.valid(rec) || !rec.meta) return null;
    rec.meta=Object.assign({}, rec.meta, {slot:this.newSlot()});
    return rec;
  },
  importFile(){
    return new Promise(ok=>{
      const i=wgEl('input', {type:'file', accept:'.wgsave,application/json', style:'display:none'});
      i.onchange=()=>{
        const f=i.files && i.files[0]; i.remove(); if(!f){ ok(false); return; }
        const r=new FileReader();
        r.onload=async()=>{ const rec=this.importText(r.result); if(!rec){ if(typeof toast==='function') toast('That file is not a Play save', 'warn', 5000); ok(false); return; } await this.put(rec); ok(true); };
        r.onerror=()=>ok(false);
        r.readAsText(f);
      };
      document.body.appendChild(i); i.click();
    });
  },

  /* ---- Export as Morrowind save (PLAY_PLAN.md P5, the .ess plan's step 1: the player and the globals) ---------- */

  /** The quick keys' kinds in a Morrowind save: a thing, or magic (a spell or an enchanted thing). */
  ESS_QUICK:{item:1, magic:2},
  /** What constant effects and timed ones have put on the player's numbers: {attr: [8], skill: [27], hp, mp, fp}: its worn
   *  constant enchantments' Fortify and Drain (`_enchDid`), its diseases' and blights' (`_illDid`), the Absorb Attribute and
   *  Skill it is under or gained, and its timed Fortify and Drain of an attribute, a skill, health, magicka or fatigue. The
   *  export takes it off the base numbers, and off the current ones all but what goes with the save in SPLM (`kept`, from
   *  `essActive`: those the game takes back when they end); without an effect in force, in the game nothing would ever take
   *  it back. */
  essMods(A, actors, kept){
    const out={attr:new Array(8).fill(0), skill:new Array(27).fill(0), hp:0, mp:0, fp:0};
    const put=(k, i, v)=>{ if((k==='attr' || k==='skill') && i in out[k]) out[k][i]+=+v||0; else if(k==='hp' || k==='mp' || k==='fp') out[k]+=+v||0; };
    const did={attr:new Array(8).fill(0), skill:new Array(27).fill(0), hp:0, mp:0, fp:0};
    for(const [k, i, v] of [...(Array.isArray(A._enchDid)? A._enchDid : []), ...(Array.isArray(A._illDid)? A._illDid : [])]){
      put(k, i, v);
      if(Array.isArray(did[k])){ if(i in did[k]) did[k][i]+=+v||0; }else if(k in did) did[k]+=+v||0;
    }
    // A worn thing, disease or blight that goes with the save keeps its share on the current numbers (no more than those hold).
    const keep=(d, v)=>!v || !d || Math.sign(v)!==Math.sign(d)? 0 : Math.sign(d)*Math.min(Math.abs(v), Math.abs(d));
    if(kept){
      for(const k of ['attr', 'skill']) for(const [i, v] of (kept[k]||[]).entries()) out[k][i]-=keep(did[k][i], v);
      for(const k of ['hp', 'mp', 'fp']) out[k]-=keep(did[k], +kept[k]||0);
    }
    const stays=kept && kept.dots instanceof Set? kept.dots : null;
    for(const B of actors) for(const x of (B && Array.isArray(B.dots) && B.dots)||[]){
      if(!x || (stays && stays.has(x))) continue;
      if(x.fam){
        if(B===A) put(x.fam.kind, x.fam.i, -x.v);
        if(x.gain===A) put(x.fam.kind, x.fam.i, x.v);
      }else if(B===A && x.once) put(x.once.kind==='stat'? x.once.k : x.once.kind, x.once.i, x.v);
    }
    return out;
  },
  /** The effects SPLM carries more for (INAM for Disintegrate and the bound things, CNAM for a summons): what they would name
   *  is not kept, so they are left out (TODO.md "Play's .ess export"). Vampirism's VNAM the writer gives. */
  essExtra(e){ return e===37 || e===38 || (e>=120 && e<=125) || (e>=127 && e<=131) || (e>=102 && e<=116) || e===134 || (e>=137 && e<=142); },
  /** What effect `e` at magnitude `m` adds to the actor's 24 effect slots, as `constants` counts a constant source's
   *  (95_wg_play_fight.js; 92_wg_combat.js `SLOT_OTHER`, `resistOf`), and a counter's slot (`SLOT_COUNTER`, 93_wg_magic.js
   *  `COUNTER`, NoMagnitude ones 1): [slot, value], or null. */
  essSlot(e, m){
    const C=typeof WgCombat==='object' && WgCombat? WgCombat : null, G=typeof WgMagic==='object' && WgMagic? WgMagic : null; if(!C) return null;
    if(C.SLOT_OTHER && C.SLOT_OTHER[e]!=null) return [C.SLOT_OTHER[e], e===0? 1 : m];
    const r=C.resistOf? C.resistOf(e) : null; if(r) return [r[0], r[1]*m];
    const name=G && G.COUNTER? G.COUNTER[e] : null, slot=name && C.SLOT_COUNTER? Object.keys(C.SLOT_COUNTER).find(k=>C.SLOT_COUNTER[k]===name) : null;
    return slot!=null? [+slot, G.NOMAG && G.NOMAG.has(e)? 1 : m] : null;
  },
  /** The spells in force on the player, as SPLM carries them (0x4544e0, 0x4545b0; r73_reading_list 5.3): its abilities,
   *  diseases, blights and curses (kind 1; a storm's blight that nothing started is not in force, 95_wg_play_fight.js
   *  `blightStep`), what it wears with a constant enchantment (kind 2, with the thing), and what it cast on itself or drank that
   *  still runs (a spell 1, a thing's enchantment 2, a potion 3), each effect with its magnitude, the time it has run, the
   *  share resisted and its state. Only what the player cast on itself: another's spell names a caster the export does not
   *  write, and the game drops a spell whose caster or target it does not know. Left out: a source the load order has not
   *  (made in Play, a Lua mod's), an eaten ingredient, and the effects that need more than Play keeps (`essExtra`).
   *  Answers {list, kept, slots}: `kept` what of the numbers stays with it (`essMods`), `slots` what it adds to the effect
   *  slots beyond the abilities'. `carried` the ids written (lower case), `made(id)` one made in Play, `stamp` the game's
   *  clock now in hours (`essClock`), `scale` the timescale. None is aimed at a reference, so none names one (TNAM, r116 1). */
  /** The game's clock in hours, as a spell in force keeps its cast time (SPDT +44; cs-ghidra/archive/r116_unread_leftovers.md 1):
   *  (year x 365 + the days before the month + the day) x 24 + the hour. The month counts from 0, as the Month global does. */
  ESS_MONTH_DAYS:[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
  essClock(year, month, day, hour){
    const m=Math.max(0, Math.min(11, month|0)), before=this.ESS_MONTH_DAYS.slice(0, m).reduce((a, b)=>a+b, 0);
    return ((year|0)*365+before+(day|0))*24+(+hour||0);
  },
  essActive(A, row, carried, made, stamp, scale){
    const list=[], kept={dots:new Set(), attr:new Array(8).fill(0), skill:new Array(27).fill(0), hp:0, mp:0, fp:0}, slots=new Array(24).fill(0);
    const lc=x=>String(x).toLowerCase(), held=A._held1 instanceof Map? A._held1 : new Map(), fxOf=r=>Array.isArray(r && r.fx)? r.fx : [];
    const mag1=(src, i, e)=>{ const k=src+'#'+i; return Math.round(held.has(k)? +held.get(k)||0 : +e[6]||0); };
    // Every working effect is in state 5, a Fortify too: 8 is Corprus's own for one call, and an effect loaded in 8 adds its
    // magnitude on every update and never runs out (cs-ghidra/archive/r97_saved_effects.md 1). A load starts no working effect
    // again, so the change already in the numbers counts once (r97 2).
    const state=()=>5;
    const slot=(e, m)=>{ const x=this.essSlot(e, m); if(x && x[0]>=0 && x[0]<24) slots[x[0]]+=x[1]; };
    const each=v=>v instanceof Set || Array.isArray(v)? [...v] : [];
    // What a constant effect puts on the numbers, which stays with it (`essMods`): Fortify and Drain of an attribute or a skill,
    // and (`vitals`) of health, magicka and fatigue.
    const share=(e, f, m, vitals)=>{
      if(e===79 || e===17){ const a=+f[2]; if(a>=0 && a<8) kept.attr[a]+=e===79? m : -m; }
      else if(e===83 || e===21){ const a=+f[1]; if(a>=0 && a<27) kept.skill[a]+=e===83? m : -m; }
      else if(vitals && ((e>=80 && e<=82) || (e>=18 && e<=20))){ const k=['hp', 'mp', 'fp'][e>=80? e-80 : e-18]; kept[k]+=e>=80? m : -m; }
    };
    // Its own spells of type 1 to 4 (TODO.md "Play's .ess export": a disease, blight and curse as kind 1, as an ability).
    const idle=new Set(each(A._blightIdle).map(lc)), seen=new Set();
    for(const k of [...each(A.spells), ...each(A.fight && A.fight.spells)].map(lc)){
      if(seen.has(k) || idle.has(k) || made(k)) continue; seen.add(k);
      const sp=row('spells', k); if(!sp || !(sp.type>=1 && sp.type<=4)) continue;
      const effects=fxOf(sp).map((e, i)=>[i, +e[0], e]).filter(([, e])=>!this.essExtra(e))
        .map(([i, e, f])=>({index:i, effect:e, magnitude:mag1(k, i, f), time:0, resisted:0, sum:0, state:state(e), f}));
      // A disease's and a blight's Fortify and Drain are on the current numbers (95_wg_play_fight.js `illApply`, `_illDid`).
      for(const x of effects){ if(sp.type===2 || sp.type===3) share(x.effect, x.f, x.magnitude, false); delete x.f; }
      if(effects.length) list.push({kind:1, id:k, cast:stamp, effects});
    }
    // What it wears with a constant enchantment, carried and written: its share of the numbers and the slots stays.
    const worn=[...new Set(each(A.equipped).map(e=>String(e).split('\u0001')[0]))];
    for(const id of worn){
      const r=row('items', id), en=r && r.ench? row('ench', r.ench) : null;
      if(!en || en.type!==3 || !carried.has(lc(id))) continue;
      const effects=[];
      for(const [i, f] of fxOf(en).entries()){
        const e=+f[0], m=mag1('en:'+id, i, f); if(this.essExtra(e)) continue;
        share(e, f, m, true);
        slot(e, m);
        effects.push({index:i, effect:e, magnitude:m, time:0, resisted:0, sum:0, state:state(e)});
      }
      // +124 is the item's own name (r116 1).
      if(effects.length) list.push({kind:2, id:lc(r.ench), item:String(id), name:String(r.n||id), cast:stamp, effects});
    }
    // What it cast on itself or drank that still runs: one spell in force a cast (`src` and `cast`, 92_wg_combat.js `effects`).
    const groups=new Map();
    for(const x of [...(Array.isArray(A.dots)? A.dots : []), ...(Array.isArray(A._mg)? A._mg : [])]){
      if(!x || x.by!==A || x.src==null || !(+x.left>0)) continue;
      const g=String(x.src)+'|'+String(x.cast);
      (groups.get(g)||groups.set(g, []).get(g)).push(x);
    }
    for(const xs of groups.values()){
      const src=String(xs[0].src);
      let kind=0, id='', item=null, rec=null;
      if(/^potion:/i.test(src)){ id=lc(src.slice(7)); rec=row('items', id); kind=rec && !made(id)? 3 : 0; }
      else if(/^ench:/i.test(src)){
        id=lc(src.slice(5)); rec=row('ench', id);
        // The thing that cast it: the first one written with that enchantment (TODO.md "Play's .ess export").
        item=[...carried].find(c=>{ const r=row('items', c); return r && r.ench && lc(r.ench)===id; })||null;
        kind=rec && item? 2 : 0;
      }else if(!/^ingredient:/i.test(src)){ id=lc(src); rec=row('spells', id); kind=rec && !made(id)? 1 : 0; }
      if(!kind) continue;
      const fx=fxOf(rec), used=new Set(), effects=[];
      let ran=0;
      for(const x of xs){
        const e=+x.e;
        if(this.essExtra(e) || x.dis || x.fam || (e>=85 && e<=89)) continue;
        // Its place in the source's effects: the first of that effect not yet taken, Self first (TODO.md "Play's .ess export").
        const at=[...fx.keys()].filter(i=>+fx[i][0]===e && !used.has(i)).sort((a, b)=>(+fx[a][3]===0? 0 : 1)-(+fx[b][3]===0? 0 : 1));
        let i=at.length? at[0] : 0; if(!at.length) while(used.has(i)) i++;
        used.add(i);
        const t=Math.max(0, (+x.dur||0)-(+x.left||0)); ran=Math.max(ran, t);
        const m=x.mag!=null? +x.mag : x.v!=null? +x.v : +x.lo||0;
        const sum=x.once || x.slot!=null || x.name? +x.v||0 : 0;
        effects.push({index:i, effect:e, magnitude:Math.round(m)||0, time:t, resisted:x.keep!=null? Math.max(0, Math.min(100, (1-x.keep)*100)) : 0, sum, state:state(e)});
        kept.dots.add(x);
        if(x.slot!=null && x.slot>=0 && x.slot<24) slots[x.slot]+=+x.v||0;
        else if(x.name && typeof WgCombat==='object' && WgCombat && WgCombat.SLOT_COUNTER){ const s=Object.keys(WgCombat.SLOT_COUNTER).find(k=>WgCombat.SLOT_COUNTER[k]===x.name); if(s!=null) slots[+s]+=+x.v||0; }
      }
      if(!effects.length) continue;
      const out={kind, id, cast:stamp-ran*scale/3600, effects};
      if(item){ const ir=row('items', item); out.item=String(item); out.name=String((ir && ir.n)||item); }
      list.push(out);
    }
    return {list, kept, slots};
  },
  /** The copies of `id` that have data of their own, as the .ess writes them after the stack's NPCO (0x4998e0): {health,
   *  charge, soul, worn}. Play's copies (`WgCopies`, 95_wg_play_menus.js): the active one (the fight's reading first) and the
   *  others in `_spare`; a copy as new has none, nor do ammunition and thrown weapons (worn as the whole stack). XHLT is the
   *  condition or the uses left, else the record's best, else 0; XCHG the charge of an enchanted thing, else its enchantment's
   *  whole; XSOL a gem's soul in its place (when XCHG goes and XHLT 0: guesses, TODO.md "Play's .ess export"). Play keeps no
   *  owner, script or light time on a copy. `row`: a load order's record. */
  /** Whether the worn entry of `id` is one left on a copy that is gone (95_wg_play_menus.js `WgCopies.wornGone`: the worn copy
   *  enchanted from, the game's way). The .ess export leaves it out: it names no copy carried, and what the game writes for it
   *  (0x4998e0) is open (TODO.md "Enchanting a worn item"). */
  essGone(A, id){
    const k=String(id).split('\u0001')[0].toLowerCase(), E=A && A.equipped;
    return A && A._wornGone instanceof Set && A._wornGone.has(k) && (E instanceof Set? E.has(k) : Array.isArray(E) && E.some(e=>String(e).toLowerCase()===k));
  },
  essCopies(A, id, n, row){
    const r=row('items', id)||{}, en=r.ench? row('ench', r.ench) : null, k=String(id).toLowerCase(), f=A.fight||{};
    if(r.t==='WEAP' && (r.st|0)>=11) return [];
    // A light's time left is its copy's `c`, at most the record's light time (r104 3).
    const most=r.t==='LIGH'? +r.time : +r.health, best=most>0? most : 0, full=en && +en.charge>0? +en.charge : null;
    // What is not as new (`WgCopies.norm`).
    const norm=d=>{
      if(!d) return null;
      const o={};
      if(d.c!=null && Number.isFinite(+d.c) && !(best && +d.c>=best)) o.c=Math.max(0, +d.c);
      if(d.u!=null && Number.isFinite(+d.u) && !(best && +d.u>=best)) o.u=+d.u;
      if(d.q!=null && Number.isFinite(+d.q) && !(full!=null && +d.q>=full)) o.q=+d.q;
      if(d.s) o.s=String(d.s).toLowerCase();
      return Object.keys(o).length? o : null;
    };
    const got=(m, key)=>A[m] instanceof Map && A[m].has(k)? A[m].get(k) : undefined;
    const d0={c:got('_cond'), u:got('_tools'), q:got('_charge'), s:got('_soul')};
    const p=(f.armor||[]).find(x=>x && x.id===k);
    if(p && p.cond!=null) d0.c=p.cond; else if(f.gear && f.gear.weapon===k && f.gear.cond!=null) d0.c=f.gear.cond;
    // A worn entry left on a gone copy holds the active data: none of the copies carried is it, nor worn.
    const gone=this.essGone(A, k);
    const worn=!gone && [...(A.equipped instanceof Set || Array.isArray(A.equipped)? A.equipped : [])].some(e=>String(e).split('\u0001')[0].toLowerCase()===k);
    const act=gone? null : norm(d0), spare=(A._spare instanceof Map && A._spare.get(k))||[];
    // TODO.md "Play's .ess export": the worn (active) copy first, then the others as Play holds them.
    // A worn enchanted thing as new gets data of its own, so that a spell in force names it (SPLM +120) and the load finds it:
    // with none the game makes data no stack has and the spell never ends (cs-ghidra/archive/r116_unread_leftovers.md 1).
    const own=!act && worn && !!en? {} : act;
    const list=(own? [[own, worn]] : []).concat(spare.map(d=>[norm(d), false]).filter(x=>x[0]));
    return list.slice(0, Math.max(0, n)).map(([d, w])=>{
      // A light's XHLT is its time left, a float (r104 3).
      if(r.t==='LIGH'){ const out={time:d.c!=null? +d.c : best}; if(w) out.worn=true; return out; }
      const out={health:d.c!=null? Math.trunc(d.c) : d.u!=null? Math.trunc(d.u) : best};
      if(d.s) out.soul=d.s;
      else if(full!=null) out.charge=d.q!=null? d.q : full;
      if(w) out.worn=true;
      return out;
    });
  },
  /** What `play_write_ess` (toolscore::save_ess_write) writes from a save of ours: the save's name, the masters (the load order's
   *  .esm and .esp), the player (name, race, head and hair, class, birthsign, sex, level, reputation, attributes, skills, the
   *  progress in each and toward the level, health, magicka, fatigue, its effect slots, spells, the spells in force on it (SPLM,
   *  `essActive`; the current numbers then keep what those put on), what it carries (with each copy's own condition, charge or
   *  soul, `essCopies`) and wears,
   *  factions with their reputations and expulsions, topics, the Mark, quick keys, what a script has turned off, bounty), where it
   *  stands and in what weather, the globals (GameHour, Day, Month and Year as Play's clock has them) and the date for the header.
   *  World changes, the journal, kills and the rest are later steps (PLAY_PLAN.md). Null for a record that is not a save. */
  essSnapshot(rec){
    if(!this.valid(rec)) return null;
    const g=this.decode(rec.state)||{}, sc=g.scripts||{}, st=sc.state||{}, A=(sc.actors instanceof Map && sc.actors.get('player'))||{};
    const sess=(g.play && g.play.session)||{}, plan=sess.plan||{}, form=sess.form||{}, M=this.M();
    const arr=v=>v instanceof Set? [...v] : Array.isArray(v)? v : v instanceof Map? [...v.keys()] : [];
    const n=(v, d)=>Number.isFinite(+v)? +v : d;
    const row=(table, id)=>M && M.rec? M.rec(table, id) : null;
    const max=Array.isArray(A.max)? A.max : [], actors=sc.actors instanceof Map? [...sc.actors.values()] : [], mods=this.essMods(A, actors);
    const vital=(cur, i, mod)=>[Math.max(0, n(cur, n(max[i], 0))-mod), n(max[i], n(cur, 0))];
    // The name the game knows a cell by: a room's own; outside the square's, else its region's, else the word for neither
    // (`WgPlayMap.outName`, as the game's 0x4e2590). A name it has no cell for would put the player somewhere else.
    const outside=(cell, name)=>typeof WgPlayMap==='object' && WgPlayMap.outName? WgPlayMap.outName(cell) : name;
    const square=p=>[Math.floor(n(p[0], 0)/8192), Math.floor(n(p[1], 0)/8192)];
    const hour=g.time && g.time.hour!=null? +g.time.hour : null;
    // The globals, the clock's four as Play has the date and the hour.
    const globals=new Map();
    if(st.globals instanceof Map) for(const x of st.globals.values()) if(x && x.name) globals.set(String(x.name).toLowerCase(), [String(x.name), String(x.kind||'f').charAt(0).toLowerCase(), n(x.v, 0)]);
    const clock=(name, kind, v)=>{ if(v==null || !Number.isFinite(+v)) return; const k=name.toLowerCase(), was=globals.get(k); globals.set(k, [was? was[0] : name, was? was[1] : kind, +v]); };
    clock('GameHour', 'f', hour); clock('Day', 's', st.day); clock('Month', 's', st.month); clock('Year', 's', st.year);
    const val=name=>{ const x=globals.get(name); return x? x[2] : 0; };
    const w=rec.where||{}, plugins=(typeof GameData==='object' && GameData.plugins)||[], pos=(w.pos||[0, 0, 0]).map(x=>n(x, 0));
    // Potions, spells and enchanted things made in Play have no record in the load order: left out until the save carries them.
    const own=id=>{ const k=String(id).toLowerCase(); return Object.values(g.made||{}).some(t=>t && typeof t==='object' && k in t); };
    const items=A.items instanceof Map? [...A.items].filter(([id, c])=>+c>0 && !own(id)).map(([id, c])=>{
      const r=row('items', id), out=[String(id), Math.round(+c), r? String(r.n||'') : String(id)], copies=this.essCopies(A, id, Math.round(+c), row);
      if(copies.length) out.push(copies);
      return out;
    }) : [];
    // Every faction that knows the player: joined (0x1), expelled (0x2), or a reputation alone.
    const ranks=A.factions instanceof Map? A.factions : new Map(A.factions && typeof A.factions==='object'? Object.entries(A.factions) : []), out=new Set(arr(A.facOut)), rep=A.facRep instanceof Map? A.facRep : new Map();
    const factions=[...new Set([...ranks.keys(), ...out, ...rep.keys()])].map(id=>[String(id), n(ranks.get(id), 0), Math.trunc(n(rep.get(id), 0)), (ranks.has(id)? 1 : 0)|(out.has(id)? 2 : 0)]);
    // A class of the load order goes by its id; one made in Play goes with the save.
    const C=A.classDef, cls=String((C && C.id)||A.cls||form.cls||''), made=C && !row('classes', C.id)? {name:String(C.n||C.id||''), attributes:(C.fav||[]).map(x=>n(x, 0)), spec:n(C.spec, 0), major:(C.major||[]).map(x=>n(x, 0)), minor:(C.minor||[]).map(x=>n(x, 0)), desc:String(C.desc||'')} : null;
    const attr=(Array.isArray(A.attr)? A.attr : plan.attr||[]).slice(0, 8).map(x=>n(x, 0)), skills=(Array.isArray(A.pcSkills)? A.pcSkills : plan.pcSkills||[]).slice(0, 27).map(x=>n(x, 0));
    // The spells in force (SPLM): what goes with them stays on the current numbers and in the effect slots, the game taking it
    // back as each ends; the rest comes off (`essMods`).
    const active=this.essActive(A, row, new Set(items.map(x=>String(x[0]).toLowerCase())), own, this.essClock(n(val('year'), 427), n(val('month'), 0), n(val('day'), 1), n(hour, 0)), n(val('timescale'), 0)||30);
    const now=this.essMods(A, actors, active.kept);
    let resist=arr(A.fight && A.fight.resist).map(x=>n(x, 0));
    if(active.slots.some(v=>v)){ resist=resist.concat(new Array(Math.max(0, 24-resist.length)).fill(0)).map((v, i)=>v+(active.slots[i]||0)); }
    const off=arr(g.chargen && g.chargen.off).map(String); if(sc.controlsOff) off.push('controls');
    const mark=sess.mark && Array.isArray(sess.mark.pos)? sess.mark : null, sky=(g.time && g.time.sky)||{};
    const weather=name=>{ const i=typeof Sky==='object' && Sky.WEATHERS? Sky.WEATHERS.indexOf(name) : -1; return i<0? null : i; };
    return {
      name:String((rec.meta && rec.meta.name)||''),
      masters:plugins.map(p=>String((p && p.name)||p||'')).filter(x=>/\.(esm|esp)$/i.test(x)).map(x=>[x, 0]),
      player:{
        name:String(A.name||form.name||''), race:String(A.race||form.race||''), head:String(A.head||''), hair:String(A.hair||''), class:cls, classDef:made,
        sign:String(A.sign||''), female:(A.sex||form.sex)==='f', level:n(A.level, 0)||n(st.pcLevel, 0)||1, reputation:n(A.reputation, 0),
        attributes:attr.map((v, i)=>Math.max(0, v-mods.attr[i])), skills:skills.map((v, i)=>Math.max(0, v-mods.skill[i])),
        now:{attributes:attr.map((v, i)=>Math.max(0, v-now.attr[i])), skills:skills.map((v, i)=>Math.max(0, v-now.skill[i]))}, active:active.list,
        progress:arr(A.skillXp).map(x=>n(x, 0)), levelProgress:n(A.levelProgress, 0), attrCount:arr(A.attrCount).map(x=>n(x, 0)), specCount:arr(A.specCount).map(x=>n(x, 0)),
        health:vital(A.hp, 0, now.hp), magicka:vital(A.mp, 1, now.mp), fatigue:vital(A.fp, 2, now.fp),
        // The game works the most magicka out again as it loads: intelligence x this.
        magickaMult:attr[1]>0 && +max[1]>0? max[1]/attr[1] : null,
        resist,
        spells:arr(A.spells).map(String).filter(id=>!own(id)), items, carried:items.reduce((t, [id, c])=>t+c*n((row('items', id)||{}).w, 0), 0),
        equipped:arr(A.equipped).filter(k=>!this.essGone(A, k)).map(k=>String(k).split('\u0001')[0]), factions, topics:arr(g.topics).map(String),
        quick:arr(sess.quick).map(q=>q && this.ESS_QUICK[q.type] && q.id && !own(q.id)? [this.ESS_QUICK[q.type], String(q.id)] : null),
        mark:mark? {cell:mark.cell? String(mark.cell) : outside(square(mark.pos).join(','), ''), grid:mark.cell? [0, 0] : square(mark.pos), pos:mark.pos.map(x=>n(x, 0)), rot:n(mark.rot && mark.rot[2], 0)} : null,
        off, third:!!w.third, bounty:n(st.pcBounty, 0), suspended:!!st.pcBountySuspended},
      place:{cell:w.interior? String(w.name||'') : String(outside(String(w.cell||''), String(w.name||''))||''), interior:!!w.interior, grid:w.interior? [0, 0] : square(pos),
        known:!!w.interior || !(typeof GameData==='object' && GameData.grid && GameData.grid.size) || GameData.grid.has(String(w.cell||'')), pos, rot:[0, 0, n(w.rot, 0)]},
      weather:{now:weather(sky.weather), next:weather(sky.next), blend:n(sky.blend, 0)},
      globals:[...globals.values()],
      hour, day:val('day'), month:val('month'), year:val('year'), days:val('dayspassed')};
  },
  /** One save written as a Morrowind `.ess` to a file the person picks. The path, or null. */
  async exportEss(slot){
    // The load order's records first, when they are not read yet (the names that put what is carried in the game's order).
    const M=this.M(); if(M && !M.D && M.load){ try{ await M.load(); }catch(_){} }
    const rec=await this.get(slot), snap=this.essSnapshot(rec);
    if(!snap || typeof Engine!=='object' || !Engine.pick || !Engine.call) return null;
    const safe=String(rec.meta && rec.meta.name || 'save').replace(/[^\w .,-]+/g, '_').slice(0, 60)||'save';
    try{
      const path=await Engine.pick('save', {defaultPath:safe+'.ess', filters:[{name:'Morrowind save', extensions:['ess']}]});
      if(!path) return null;
      const cfg=(typeof window==='object' && window.__WG_VIEW__ && window.__WG_VIEW__.cfg)||'';
      await Engine.call('play_write_ess', {path, cfg, snapshot:JSON.stringify(snap)});
      if(typeof toast==='function') toast('Written as a Morrowind save: the player and the globals (the world\'s changes come later)', 'ok', 6000);
      return path;
    }catch(e){ if(typeof toast==='function') toast('The Morrowind save was not written: '+String((e && e.message)||e), 'err', 6000); return null; }
  },

  /* ---- Play's hooks: the keys (95_wg_play.js `begin`) ---------------------------------------------- */

  /** QuickSave and QuickLoad on their keys, in the world. */
  key(acts, e){
    if(!acts || e.repeat) return false;
    const P=this.P();
    if(acts.includes('quickSave')){ if(!(P && P.inWorld && P.inWorld())) return false; e.preventDefault(); this.quickSave(); return true; }
    if(acts.includes('quickLoad')){ if(this._busy || (P && P.loadingScreen && P.loadingScreen())) return false; e.preventDefault(); this.quickLoad(); return true; }
    return false;
  },
};
