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
     through `wipe` (95_wg_play_chargen.js `newGame`). The lists' parts and words are a guess (the game's MenuSave and
     MenuLoad builders are not read, TODO.md "Play's saves").

   Switching between Play and the other pages keeps the session as before (95_wg_play.js `leave`, `resume`).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlaySave={
  FORMAT:'wraithguard-play-save', VERSION:1,
  QUICK:'quicksave',      // the quicksave's slot (one, written over each time, as the game's Quicksave)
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
  SCRIPT_KEYS:['state', 'inst', 'globalRun', 'disabled', '_seeded', 'deleted', 'deadCount', 'locks', 'controlsOff', 'moved', 'placed', '_placeN',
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

  /** Whether the game would save now: a started session, nothing loading, no dialogue, no character creation menu, the
   *  player alive. (Which of these the game itself checks is not read: TODO.md.) A reason, '' when it may. */
  whyNot(){
    const P=this.P(); if(!P || !P.on || !P.session || !P.session.started) return 'no game';
    if(this._busy) return 'busy';
    if(P.loadingScreen && P.loadingScreen()) return 'loading';
    if(typeof WgTalk==='object' && WgTalk.open) return 'dialogue';
    if(typeof WgChargen==='object' && (WgChargen.menu || WgChargen._starting)) return 'chargen';
    const S=this.S(), A=S && S.actors && S.actors.get('player');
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
  /** QuickSave: the one quicksave slot written over, and the game's line. */
  async quickSave(){
    const why=this.whyNot(), P=this.P();
    if(why){ if(why==='dead' || why==='dialogue' || why==='chargen') P && P.say && P.say(this.word('sSaveGameDenied', 'You cannot save the game right now.')); return false; }
    const ok=await this.save(this.QUICK, this.word('sQuick_save', 'Quicksave'));
    if(ok && P && P.say) P.say(this.word('sGameSaved', 'Game saved'));
    return ok;
  },
  async quickLoad(){
    if(this._busy) return false;
    const rec=await this.get(this.QUICK);
    if(!rec){ const P=this.P(); if(P && P.say) P.say(this.word('sNoQuicksave', 'There is no quicksave')); return false; }
    return this.load(rec);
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
    for(const k of ['disabled', '_seeded', 'deleted', 'topics']) if(!(S[k] instanceof Set)) S[k]=new Set();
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
  NAMES:['MenuSave', 'MenuLoad'],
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
  row(m, pick, del){
    const label=wgEl('span', {style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}, (m.slot===this.QUICK? this.word('sQuick_save', 'Quicksave')+': ' : '')+m.name);
    const sub=wgEl('div', {class:'hint', style:'font-size:11px;opacity:.8'}, [m.player? m.player+(m.level? ' ('+m.level+')' : '') : '', m.cell||'', this.when(m)].filter(Boolean).join(' - '));
    const d=this.btn('MenuLoad_delete', this.word('sDelete', 'Delete'), null, {title:'Delete this save', style:'margin-left:6px'});
    d.onclick=e=>{ e.stopPropagation(); if(d.dataset.sure){ del(m); } else { d.dataset.sure='1'; d.textContent=this.word('sDelete', 'Delete')+'?'; } };
    const r=wgEl('div', {'data-slot':m.slot, class:'wg-row', style:'display:flex;flex-direction:column;cursor:pointer;padding:3px 4px;border-bottom:1px solid var(--line,#444)'},
      wgEl('div', {style:'display:flex;align-items:center'}, label, d), sub);
    r.onclick=()=>pick(m, r);
    return r;
  },
  /** The save list: a name to type (or a save to write over), Save, Cancel, and export and import (Wraithguard's own). */
  async saveMenu(){
    const M=this.M(); if(!M || this._busy) return false;
    if(this.whyNot()){ const P=this.P(); if(P && P.say) P.say(this.word('sSaveGameDenied', 'You cannot save the game right now.')); return false; }
    this.close();
    const list=await this.list();
    let over=null;
    const name=wgEl('input', {'data-el':'MenuSave_name', type:'text', spellcheck:'false', value:this.defaultName(), style:'width:100%;box-sizing:border-box'});
    const go=this.btn('MenuSave_save', this.word('sSave', 'Save'), async()=>{
      go.disabled=true;
      const ok=await this.save(over? over.slot : null, name.value.trim()||this.defaultName());
      if(ok){ this.close(); const P=this.P(); if(P && P.say) P.say(this.word('sGameSaved', 'Game saved')); } else go.disabled=false;
    });
    const rows=wgEl('div', {'data-el':'MenuSave_list', style:'max-height:46vh;overflow:auto;margin:6px 0'});
    const draw=l=>wgSet(rows, l.length? l.map(m=>this.row(m, (x, r)=>{ over=x; name.value=x.name; go.textContent=this.word('sOverwrite', 'Overwrite');
      for(const e of rows.children) e.style.background=''; r.style.background='var(--sel,rgba(255,255,255,.12))'; }, async x=>{ await this.remove(x.slot); if(over && over.slot===x.slot){ over=null; go.textContent=this.word('sSave', 'Save'); } draw(await this.list()); })) : wgEl('div', {class:'hint'}, 'No saves yet.'));
    draw(list);
    name.oninput=()=>{ if(over && name.value!==over.name){ over=null; go.textContent=this.word('sSave', 'Save'); for(const e of rows.children) e.style.background=''; } };
    name.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter'){ e.preventDefault(); go.click(); } if(e.key==='Escape'){ e.preventDefault(); this.back(); } };
    M.dialog('MenuSave', this.word('sSaveGame', 'Save Game'), [name, rows, wgEl('div', {style:'display:flex;gap:6px;justify-content:flex-end'},
      this.btn('MenuSave_cancel', this.word('sCancel', 'Cancel'), ()=>this.back()), go)], 'min-width:380px;max-width:min(92vw,560px);max-height:86vh');
    setTimeout(()=>{ try{ name.focus(); name.select(); }catch(_){} }, 0);
    return true;
  },
  /** The load list: pick a save and Load, Delete, export one to a file, import one. `cancel`: what its Cancel does (the main
   *  menu again unless given: the death panel gives its own). */
  async loadMenu(cancel){
    const M=this.M(); if(!M || this._busy) return false;
    this.close();
    let pick=null;
    const go=this.btn('MenuLoad_load', this.word('sLoad', 'Load'), async()=>{ if(!pick) return; go.disabled=true; const rec=await this.get(pick.slot); if(!rec){ go.disabled=false; return; } this.close(); await this.load(rec); }, {disabled:''});
    const out=this.btn('MenuLoad_export', 'Export…', async()=>{ if(pick) await this.exportSlot(pick.slot); }, {disabled:'', title:'Write the picked save to a file (Wraithguard\'s own format)'});
    const ess=this.btn('MenuLoad_ess', 'Export as Morrowind save…', async()=>{ if(pick) await this.exportEss(pick.slot); }, {disabled:'', title:'Write the picked save as a Morrowind .ess: the player and the globals, loading you where you stand'});
    const inn=this.btn('MenuLoad_import', 'Import…', async()=>{ if(await this.importFile()) draw(await this.list()); }, {title:'Add a save from a file written by Export'});
    const rows=wgEl('div', {'data-el':'MenuLoad_list', style:'max-height:50vh;overflow:auto;margin:6px 0'});
    const draw=l=>{ pick=null; go.disabled=true; out.disabled=true; ess.disabled=true;
      wgSet(rows, l.length? l.map(m=>this.row(m, (x, r)=>{ pick=x; go.disabled=false; out.disabled=false; ess.disabled=false; for(const e of rows.children) e.style.background=''; r.style.background='var(--sel,rgba(255,255,255,.12))'; },
        async x=>{ await this.remove(x.slot); draw(await this.list()); })) : wgEl('div', {class:'hint'}, 'No saves yet.')); };
    draw(await this.list());
    rows.ondblclick=()=>{ if(pick) go.click(); };
    this._cancel=typeof cancel==='function'? cancel : null;
    const back=this.btn('MenuLoad_cancel', this.word('sCancel', 'Cancel'), ()=>this.cancel());
    M.dialog('MenuLoad', this.word('sLoadGame', 'Load Game'), [rows, wgEl('div', {style:'display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap'}, inn, out, ess, back, go)], 'min-width:380px;max-width:min(92vw,560px);max-height:86vh');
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

  /** What `play_write_ess` (toolscore::save_ess_write) writes from a save of ours: the masters (the load order's .esm and .esp),
   *  the player (name, race, class, birthsign, sex, level, attributes, skills, health, magicka, fatigue, spells, what it carries
   *  and wears, factions, bounty), where it stands, the globals (GameHour, Day, Month and Year as Play's clock has them) and the
   *  hour and day for the header. World changes, the journal, kills and the rest are later steps (PLAY_PLAN.md). Null for a
   *  record that is not a save. Attributes and skills are written as base and current alike (Play keeps one value). */
  essSnapshot(rec){
    if(!this.valid(rec)) return null;
    const g=this.decode(rec.state)||{}, sc=g.scripts||{}, st=sc.state||{}, A=(sc.actors instanceof Map && sc.actors.get('player'))||{};
    const sess=(g.play && g.play.session)||{}, plan=sess.plan||{}, form=sess.form||{};
    const arr=v=>v instanceof Set? [...v] : Array.isArray(v)? v : v instanceof Map? [...v.keys()] : [];
    const n=(v, d)=>Number.isFinite(+v)? +v : d;
    const max=Array.isArray(A.max)? A.max : [];
    const vital=(cur, i)=>[n(cur, n(max[i], 0)), n(max[i], n(cur, 0))];
    const factions=A.factions instanceof Map? [...A.factions] : A.factions && typeof A.factions==='object'? Object.entries(A.factions) : [];
    const hour=g.time && g.time.hour!=null? +g.time.hour : null;
    // The globals, the clock's four as Play has the date and the hour.
    const globals=new Map();
    if(st.globals instanceof Map) for(const x of st.globals.values()) if(x && x.name) globals.set(String(x.name).toLowerCase(), [String(x.name), String(x.kind||'f').charAt(0).toLowerCase(), n(x.v, 0)]);
    const clock=(name, kind, v)=>{ if(v==null || !Number.isFinite(+v)) return; const k=name.toLowerCase(), was=globals.get(k); globals.set(k, [was? was[0] : name, was? was[1] : kind, +v]); };
    clock('GameHour', 'f', hour); clock('Day', 's', st.day); clock('Month', 's', st.month); clock('Year', 's', st.year);
    const days=globals.get('dayspassed');
    const w=rec.where||{}, plugins=(typeof GameData==='object' && GameData.plugins)||[];
    return {
      masters:plugins.map(p=>String((p && p.name)||p||'')).filter(x=>/\.(esm|esp)$/i.test(x)).map(x=>[x, 0]),
      player:{
        name:String(A.name||form.name||''), race:String(A.race||form.race||''), class:String((A.classDef && A.classDef.id)||A.cls||form.cls||''),
        sign:String(A.sign||''), female:(A.sex||form.sex)==='f', level:n(A.level, 0)||n(st.pcLevel, 0)||1,
        attributes:(Array.isArray(A.attr)? A.attr : plan.attr||[]).slice(0, 8).map(x=>n(x, 0)),
        skills:(Array.isArray(A.pcSkills)? A.pcSkills : plan.pcSkills||[]).slice(0, 27).map(x=>n(x, 0)),
        health:vital(A.hp, 0), magicka:vital(A.mp, 1), fatigue:vital(A.fp, 2),
        spells:arr(A.spells).map(String),
        items:A.items instanceof Map? [...A.items].filter(([, c])=>+c>0).map(([id, c])=>[String(id), Math.round(+c)]) : [],
        equipped:arr(A.equipped).map(String),
        factions:factions.map(([id, r])=>[String(id), n(r, 0)]),
        bounty:n(st.pcBounty, 0), suspended:!!st.pcBountySuspended},
      place:{cell:String(w.name||''), interior:!!w.interior, pos:(w.pos||[0, 0, 0]).map(x=>n(x, 0)), rot:[0, 0, n(w.rot, 0)]},
      globals:[...globals.values()],
      hour, day:days? days[2] : n(st.day, 0)};
  },
  /** One save written as a Morrowind `.ess` to a file the person picks. The path, or null. */
  async exportEss(slot){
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
