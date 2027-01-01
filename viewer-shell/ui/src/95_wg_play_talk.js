/* =====================================================================================
   Wraithguard: Play's dialogue window, result scripts, the arrest and voice lines
   (PLAY_PLAN.md P2; the game's rules in cs-ghidra/archive/r52_dialogue.md).

   - Talking: Activate on an NPC or creature (or ForceGreeting, or a guard's arrest) opens the game's
     dialogue window (`MACT::greeting` 0x529260): refused for a dead, knocked down or out speaker, or
     one with fatigue below 0. Menu mode: the world holds still (73_wg_scripts.js `frame`), scripts run
     with MenuMode on.
   - The pick is the engine's own (`editDialoguePlay` with `state.game`, editcore dialogue_game.rs):
     every condition answered from the running game, the disposition as the game computes it, the
     fine's globals for a guard. The window shows the greeting, then each topic clicked under its name,
     the text's links (a link shown teaches its topic), Choice lines in the answer colors, Goodbye.
   - The result script runs at once after its text, through the Preview's interpreter, with the
     speaker as its reference and the speaker's own locals (`DialogueInfo::runScript` 0x4b1e40).
     Choice, Goodbye, ModDisposition and SetDisposition are answered here (73_wg_scripts.js `call`).
   - The arrest (r52 7): no menu of its own. The guard greets with the ordinary greeting; the data's
     Choice lines and PayFine, PayFineThief, GoToJail and Goodbye do the rest. The jail sentence runs
     once the window has closed (`goToJail` 0x56b5d0, `crimePrisonTime` 0x56a620).
   - Voice (`MACT::sayDialogueVoice` 0x528f80, r52 4): Hello, Idle, Hit, Attack and Flee lines picked by
     the engine with the disposition tested; refused when the speaker is knocked down or out, its
     fatigue is below 0 or a sound already plays on it; a line with a result runs it; subtitles when
     Morrowind.ini says so. Lip sync's level (r52 5) is worked out; the head's talk keys are not sent
     by the engine yet, so the mouth does not move.

   Facts come from the game's binary notes; words on screen are the install's own GMSTs, read at run
   time and never shipped. Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgTalk={
  open:false,            // the window is up (MenuMode; the world holds still)
  who:null,              // {t, A, id, tag, name, creature, services, disposition, speaker}
  log:[],                // [{head, segs, notice, error}]: what the window has said, oldest first
  choices:null,          // [{label, n, bye}] on screen: the last result's Choice (or Goodbye)
  choiceTopic:'',        // the topic those choices belong to
  topics:[],             // the topics the speaker answers (the engine's list)
  gm:{},                 // the window's words (the install's GMSTs, from the engine's answer)
  _seq:0,                // counts the questions: an answer that comes after the window closed or a newer one is dropped
  _wait:null,            // the topic clicked while an answer was out: asked when it is in
  _el:null, _busy:false, _jail:null, _inResult:false, _arrest:false,

  /** The commands 73_wg_scripts.js hands here. */
  CMDS:{choice:1, goodbye:1, moddisposition:1, setdisposition:1},
  /** The window's colors when the install's cannot be read: the stock Morrowind.ini's [FontColor]. */
  COLORS:{normal:[202,165,96], normal_over:[223,201,159], header:[223,201,159], link:[112,126,207], link_over:[143,155,218],
    answer:[150,50,30], answer_over:[223,201,159], notify:[223,201,159], health:[200,60,30], disabled:[179,168,135]},
  /** The 27 skills in the game's order, their GMST names (the jail's message). */
  SKILLS:['Block','Armorer','Mediumarmor','Heavyarmor','Bluntweapon','Longblade','Axe','Spear','Athletics','Enchant','Destruction','Alteration',
    'Illusion','Conjuration','Mysticism','Restoration','Alchemy','Unarmored','Security','Sneak','Acrobatics','Lightarmor','Shortblade',
    'Marksman','Mercantile','Speechcraft','Handtohand'],
  /** The dialogue function names (lower case) for the player's skills, in the same order. */
  PC_SKILLS:['pcblock','pcarmorer','pcmediumarmor','pcheavyarmor','pcbluntweapon','pclongblade','pcaxe','pcspear','pcathletics','pcenchant',
    'pcdestruction','pcalteration','pcillusion','pcconjuration','pcmysticism','pcrestoration','pcalchemy','pcunarmored','pcsecurity','pcsneak',
    'pcacrobatics','pclightarmor','pcshortblade','pcmarksman','pcmercantile','pcspeechcraft','pchandtohand'],
  PC_ATTRS:['pcstrength','pcintelligence','pcwillpower','pcagility','pcspeed','pcendurance','pcpersonality','pcluck'],
  /** The days of each month (the game's calendar), for the days a sentence passes. */
  MONTH_DAYS:[31,28,31,30,31,30,31,31,30,31,30,31],
  /** The voice topics (r52 4), by the names the AI asks for. */
  VOICES:{hello:'Hello', idle:'Idle', intruder:'Intruder', thief:'Thief', hit:'Hit', attack:'Attack', flee:'Flee'},

  /* ---- what the rest of the page asks ---------------------------------------------------- */

  /** The world holds still: a conversation (or the jail's message) is up. */
  holds(){ return this.open; },
  /** Play is on, so its window takes the dialogue (the engine's links are checked when it opens). */
  canTalk(){ return typeof WgPlay==='object' && WgPlay.on && typeof WgEditor==='object' && typeof WgEditor.ask==='function'; },
  /** Whether the player knows every topic (a switch on the window, not the game's rule). */
  allTopics(){ try{ return localStorage.getItem('wgTalkAllTopics')==='1'; }catch(_){ return false; } },

  /* ---- the player's topics (player +0x674): learned from links shown, AddTopic and a save -- */

  known(){
    if(!this._known){ let a=[]; try{ a=JSON.parse(localStorage.getItem('wgPlayTopics')||'[]'); }catch(_){} this._known=new Set((a||[]).map(x=>String(x).toLowerCase())); }
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(S && S.topics) for(const k of S.topics) this._known.add(String(k).toLowerCase());
    return this._known;
  },
  /** A game started (new, from a save or the start card): the list begins empty. The game's topics are learned only from links in
   *  text shown, AddTopic and a save (r52 3), so a new game knows none until its first greeting; a save's own list is not read yet. */
  forget(){
    this._known=new Set();
    try{ localStorage.removeItem('wgPlayTopics'); }catch(_){}
  },
  learn(name){
    const k=String(name||'').toLowerCase(); if(!k) return false;
    const K=this.known(); if(K.has(k)) return false;
    K.add(k);
    try{ localStorage.setItem('wgPlayTopics', JSON.stringify([...K])); }catch(_){}
    return true;
  },
  /** The topics the left pane lists: those the speaker answers that the player knows, sorted by name with case ignored and
   *  accented letters beside their base letter (`dialogueAddTopic` 0x56a470). */
  listed(answers, all){
    const K=this.known();
    return (answers||[]).filter(t=>all || K.has(String(t).toLowerCase())).slice().sort((a, b)=>String(a).localeCompare(String(b), 'en', {sensitivity:'base'}) || (a<b? -1 : a>b? 1 : 0));
  },

  /* ---- the game state the engine's pick reads ------------------------------------------ */

  player(){ const S=typeof WgScripts==='object'? WgScripts : null; return S && S.actors? S.actors.get('player')||null : null; },
  /** The player's 27 skills: the start form's three, the rest at its 30 until something changes them (the jail). */
  pcSkills(P){
    if(!P) return this.SKILLS.map(()=>30);
    if(!Array.isArray(P.pcSkills)){
      const w=typeof WgWalk==='object' && WgWalk.st? WgWalk.st : {};
      P.pcSkills=this.SKILLS.map(()=>30);
      if(w.athletics!=null) P.pcSkills[8]=+w.athletics||0;
      if(w.sneak!=null) P.pcSkills[19]=+w.sneak||0;
      if(w.acrobatics!=null) P.pcSkills[20]=+w.acrobatics||0;
    }
    return P.pcSkills;
  },
  gold(P){ return P && P.items? (P.items.get('gold_001')||0) : 0; },
  /** PC Clothing Modifier (0x4b105a; cs-ghidra/archive/r112_dialogue_leftovers.md 7): the record values of the armor and clothing the
   *  player wears, summed. */
  clothingModifier(P){
    const M=typeof WgMenus==='object' && WgMenus.item? WgMenus : null; if(!M || !P || !P.equipped) return 0;
    let v=0; for(const id of P.equipped){ const r=M.item(String(id).toLowerCase()); if(r && (r.t==='ARMO' || r.t==='CLOT')) v+=+r.v||0; }
    return v;
  },
  /** The `state` of an `editDialoguePlay` request in Play: the player, the shared game state and `game`, the running game's
   *  answers to the function conditions (r52 1.2). */
  stateFor(who){
    const S=typeof WgScripts==='object'? WgScripts : null, P=this.player(), W=typeof WgAI==='object'? WgAI : null;
    const A=who && who.A, values={};
    if(P){
      const max=P.max||[], pct=(c, m)=>m>0? c/m*100 : 0;
      values.pchealthpercent=pct(+P.hp||0, +max[0]||0); values.pchealth=+P.hp||0; values.pcmagicka=+P.mp||0; values.pcfatigue=+P.fp||0;
      (P.attr||[]).forEach((v, i)=>{ if(this.PC_ATTRS[i]) values[this.PC_ATTRS[i]]=+v||0; });
      this.pcSkills(P).forEach((v, i)=>{ values[this.PC_SKILLS[i]]=v; });
      values.pcgold=this.gold(P);
      // The conditions Play did not answer (cs-ghidra/archive/r112_dialogue_leftovers.md 7; dialogue_and_journal.md 4.4): PC Reputation;
      // PC Common and Blight Disease, a spell of SPEL type 3 or 2 in the player's list (as GetCommonDisease reads it); PC
      // Corprus and PC Vampire, the effect on the player; PC Clothing Modifier, the summed record value of the armor and
      // clothing worn (0x4b105a).
      values.pcreputation=+P.reputation||0;
      if(S && S.hasSpellType){ values.pccommondisease=S.hasSpellType(P, 3)? 1 : 0; values.pcblightdisease=S.hasSpellType(P, 2)? 1 : 0; }
      if(S && S.effectOn){ values.pccorprus=S.effectOn(P, 132)? 1 : 0; values.pcvampire=S.effectOn(P, 133)? 1 : 0; }   // Corprus 132, Vampirism 133
      values.pcclothingmodifier=this.clothingModifier(P);
    }
    const bounty=S && S.bounty? S.bounty() : 0;
    values.pccrimelevel=bounty;
    values.detected=W && W.playerUnseen && W.playerUnseen()? 0 : 1;
    if(A){
      const max=A.max||[];
      values.healthpercent=+max[0]>0? (+A.hp||0)/+max[0]*100 : 0;
      values.level=+A.level||0;
      values.talkedtopc=A._talked? 1 : 0;
      values.attacked=A.attacked? 1 : 0;
      ['hello','fight','flee','alarm'].forEach((k, i)=>{ values[k]=(A.rates && +A.rates[i])||0; });
      // Creature Target (dialogue_and_journal.md 4.4): 1 when the speaker's target is a creature, 2 when it is a werewolf (the
      // player in werewolf form), else 0. The speaker's own Reputation is its record's (editcore `play`).
      const T=A.combat, B=T && !T.player && S && S.actorOf? S.actorOf(T, true) : null;
      values.creaturetarget=T && T.player? (W && W.playerWerewolf? 2 : 0) : B && B.tag==='CREA'? 1 : 0;
    }
    const dead={}; if(S && S.deadCount) for(const [k, n] of S.deadCount) dead[k]=n;
    const items={}; if(P && P.items) for(const [k, n] of P.items) items[k]=n;
    const locals={}; if(who && who.inst && who.inst.locals) for(const [n, l] of who.inst.locals) locals[n]=l.v;
    const game={values, dead, personality:P && P.attr? +P.attr[6]||0 : 50, bounty, gold:this.gold(P), diseased:false, weaponDrawn:false,
      // Rank Requirement compares the sheet's attributes and skills (r52 1.2).
      baseAttributes:P && P.attr? P.attr.slice(0, 8).map(v=>+v||0) : [], baseSkills:P? this.pcSkills(P).slice() : []};
    const base=A && W && W.dispOf? W.dispOf(A) : null;
    if(base!=null) game.baseDisposition=base;
    const st=S? S.state : null;
    // A short or long global is a float in the record, sent cut toward zero as a script reads it (r107 §2; a guess for the filter, TODO.md).
    const globals=st? Object.fromEntries([...st.globals].map(([k, g])=>[k, g.kind==='f'? g.v : Math.trunc(+g.v||0)])) : {};
    // The clock's globals are the running clock, not their records' start values.
    if(st) for(const k of ['gamehour','day','month','year']){ const g=S.global(k); if(g) globals[k]=g.v; }
    // The Weather condition: the current weather's index; indoors it is not sent, and the condition fails (r52 1.2).
    const sc=(typeof App==='object' && App._scene)||{}, sky=typeof $==='function'? $('#p_weather') : null;
    if(!(sc.centre && sc.centre.kind==='int')) values.weather=sky? Math.max(0, sky.selectedIndex) : 0;
    // The player's factions (`WgScripts.playerFactions`): joined with the rank, expelled, the reputation in each. A `pcFaction`
    // of '-' says that the player is known to be in no faction.
    const F=S && S.playerFactions && P? S.playerFactions() : P, joined=(F && F.factions instanceof Map)? F.factions : new Map();
    return {pcSex:P && P.sex==='m'? 'Male' : 'Female', pcRace:(P && P.race)||'', pcFaction:joined.size? '' : '-', pcRank:null, factions:Object.fromEntries(joined), pcLevel:(P && +P.level)||1, npcRank:null, newGame:true,
      expelled:F && F.facOut? [...F.facOut] : [], factionReputation:F && F.facRep? Object.fromEntries(F.facRep) : {},
      globals, journal:st? Object.fromEntries(st.journal) : {}, items, locals, game};
  },
  /** The cell the player is in, by name (the conditions' Cell and NotCell). */
  cellName(){
    const sc=(typeof App==='object' && App._scene)||{}, c=sc.centre||(sc.cells||[])[0];
    return c? String(c.name||'') : '';
  },
  /** One question to the engine: a topic (empty: the greeting), a choice, or a voice line. */
  async ask(who, topic, choice, voice){
    const E=WgEditor;
    if(E.nativeLinks) await E.nativeLinks();
    const body={speaker:who.id, topic:topic||'', choice:choice|0, cell:this.cellName(), disposition:50, strict:false, state:this.stateFor(who)};
    if(voice) body.voice=true;
    const r=await E.ask('editDialoguePlay', body);
    if(r && r.gmst) Object.assign(this.gm, r.gmst);
    // A slow answer says where its time went.
    if(r && r.took) this.note('do', who, 'the answer took '+Object.entries(r.took).map(([k, v])=>k+' '+v).join(', ')+' (milliseconds)');
    return r;
  },
  /** The fine's globals a greeting sets (`crimeCalcFineGlobals` 0x52d7a0, r52 7.1), into the running game, so the guard's
   *  result scripts can take CrimeGoldDiscount and the rest from the player. */
  setGlobals(values){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!values || !S || !S.state) return;
    for(const [name, v] of Object.entries(values)){
      const k=name.toLowerCase(), g=S.state.globals.get(k);
      if(g) g.v=Math.fround(+v); // a 32-bit float whatever its kind, cut only where a script reads it (r107 §2)
      else S.state.globals.set(k, {name, kind:'f', v:+v});
    }
  },
  /** A menu is up: the keys held for walking are let go (their release is not seen while it is). */
  halt(){ const R=typeof App==='object' && App.R; if(R && R.fly) R.fly.keys={}; },
  word(id, dflt){ const v=this.gm[id]; return v!=null && String(v).trim()? String(v) : dflt; },

  /* ---- the speaker ------------------------------------------------------------------------ */

  /** A scene object (a pick's `obj`, or a script's target) as the one spoken to, or null when it is no actor. */
  speakerOf(o){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !o) return null;
    const key=o.refKey||o.key, id=String(o.id||'').toLowerCase(); if(!key || !id) return null;
    const inst=S.inst && S.inst.get(key);
    const t=inst || (o.key && o.id? o : {key, id, ref:S.refByKey? S.refByKey(key) : null});
    if(!S.isActorRef(t)) return null;
    const A=S.actorOf(t, true); if(!A) return null;
    return {t, A, id, tag:A.tag, inst:inst||null, creature:A.tag==='CREA', name:this.nameFor(id), services:[], disposition:null};
  },
  /** Why the game would not greet now (`MACT::greeting` refuses), or ''. */
  refusal(A){
    if(!A) return 'no one';
    if(A.dead || A.dying) return 'dead';
    if(A.out) return 'knocked out';
    if(+A.down>0) return 'knocked down';
    if((+A.fp||0)<0) return 'too tired';
    return '';
  },
  /** The crosshair's name for an actor (the tooltip). */
  tipFor(o){ const who=this.speakerOf(o); return who? [who.name].filter(Boolean) : null; },
  /** An actor's name from what the page has, before the engine's answer; the id where nothing has it. */
  nameFor(id){
    const def=typeof WgScripts==='object' && WgScripts.actorDefs? WgScripts.actorDefs.get(id) : null;
    return (def && def.name) || (this._names && this._names.get(id)) || (typeof WgMenus==='object' && WgMenus.nameOf? WgMenus.nameOf(id) : '') || id;
  },
  /** The Activate key on an object: an actor is spoken to. */
  activate(o){
    if(this.open || this._busy) return false;
    const who=this.speakerOf(o); if(!who) return false;
    const why=this.refusal(who.A);
    if(why){ if(typeof WgPlay==='object') WgPlay.say(why==='dead'? who.id+' is dead' : (who.id+' cannot talk now ('+why+')')); return true; }
    // An NPC in a fight, or one that would attack the player on sight, is not spoken to: sActorInCombat (95_wg_play_items.js
    // `inCombat`; cs-ghidra/archive/r73_reading_list.md). WgMenus.open_ asks first; this is for a caller that comes straight here.
    const I=typeof WgPlayItems==='object'? WgPlayItems : null;
    if(I && I.inCombat(who.A)){ if(typeof WgPlay==='object') WgPlay.say(this.word('sActorInCombat', I.combatWord())); return true; }
    this.talkTo(who.t, {});
    return true;
  },

  /* ---- the conversation ------------------------------------------------------------------- */

  /** Opens the window with `t`'s greeting (`greeting` 0x529260): Greeting 0 to 9, the first that passes, its text, then its result.
   *  `opt.arrest`: a guard reaching the player. */
  async talkTo(t, opt){
    if(this.open || this._busy) return false;
    // Over whatever menu is up, at once: `greeting` makes no test of Menu Mode. A video or a load screen is waited for.
    if(this.held()){ this.later(t, opt); return false; }
    const who=this.speakerOf(t);
    if(!who) return false;
    if(this.refusal(who.A)) return false;
    const q=++this._seq;
    this._busy=true; this._wait=null;
    this._arrest=!!(opt && opt.arrest);
    this.who=who; this.log=[]; this.choices=null; this.choiceTopic=''; this.topics=[]; this._shown=null;
    this.open=true;
    const menus=typeof WgMenus==='object' && !!WgMenus.holds();
    this.halt();
    // The speaker stays as it stands: neither an activation nor ForceGreeting turns it (0x4e9610, 0x529260), the world being
    // held; one that faces the player turned to greet before (77_wg_ai.js `greet`).
    this.draw();
    if(this._el && this._el.style) this._el.style.zIndex=menus? '321' : '';   // over the menus it was forced over (320), under the main menu
    try{
      // Its record's disposition first, so the greeting's conditions and a result's ModDisposition start from it.
      const W=typeof WgAI==='object'? WgAI : null;
      // Beside the greeting: the engine reads the byte from the record itself when it is not sent.
      const byte=W && W.askDisp && W.dispOf(who.A)==null? W.askDisp(who.A) : null;
      const [r]=await Promise.all([this.ask(who, '', 0), byte]);
      if(q!==this._seq) return false;
      this.take(r);
      this.setGlobals(r && r.globals);
      who.A._talked=true;
      // The topic list again when the greeting's result ran: it may have set what their responses test.
      if(r && r.line) this.said(r.line, '');
    }catch(e){
      if(q!==this._seq) return false;
      this.log.push({error:String(e && e.message || e).replace(/^Wraithguard answered 400:\s*/, '')});
      this.draw();
      if(this._arrest){ this.close(); return false; }
    }finally{ this.free(q); }
    this.draw();
    return true;
  },
  /** A response said and its result run; the topic list is then made again beside the window, which takes clicks meanwhile:
   *  the choices a result puts up are the player's at once, as in the game. (They were dead until the list was in, seconds on
   *  a big load order: Static, 2026-12-23, `Unlock the slave's bracers` clicked again and again.) */
  said(line, head){
    this.say(line, head);
    if(String(line.script||'').trim()) this.refresh();
  },
  /** The question `q` is over: the window takes clicks again, and a topic clicked meanwhile is asked. */
  free(q){
    if(q!==this._seq) return;
    this._busy=false;
    const t=this._wait; this._wait=null;
    if(t && this.open) this.topic(t);
  },
  /** An answer's speaker, topics, disposition and services into the window's state. */
  take(r){
    if(!r || !this.who) return;
    const w=this.who, sp=r.speaker||{};
    w.name=sp.name||w.id; w.speaker=sp;
    if(sp.creature!=null) w.creature=!!sp.creature;
    if(r.disposition!=null) w.disposition=+r.disposition;
    if(Array.isArray(r.services)) w.services=r.services.slice();
    this.topics=Array.isArray(r.topics)? r.topics.slice() : [];
    this.dropLinks();
    (this._names=this._names||new Map()).set(w.id, w.name);
  },
  /** The topic list made again: a topic that was in it and is not now has its links in the text so far turned to plain
   *  text, for good (0x5be6c0; cs-ghidra/archive/r75_play_plan_and_open_rows.md 2.2). */
  dropLinks(){
    const now=new Set(this.listed(this.topics, false).map(t=>String(t).toLowerCase())), was=this._shown; this._shown=now;
    const gone=was? [...was].filter(t=>!now.has(t)) : []; if(!gone.length) return;
    for(const x of this.log) for(const s of x.segs||[]) if(s.topic && gone.includes(String(s.topic).toLowerCase())) s.dead=true;
  },
  /** A response said: its text (links teach their topics) under `head`, then its result script. */
  say(line, head){
    const text=String(line.text||'');
    const segs=(line.segments||[]).map(s=>s.topic? s : {t:this.fill(s.t, this.who||{})});
    if(text.trim() || segs.length) this.log.push({head, segs});
    // A topic's answer goes to the journal's topic pages, with who said it (95_wg_play_books.js `heard`).
    if(head && Boolean(globalThis.WgPlayBooks) && globalThis.WgPlayBooks.heard) globalThis.WgPlayBooks.heard(head, this.who && this.who.name, segs.length? segs.map(s=>s.t).join('') : this.fill(text, this.who||{}));
    for(const s of segs) if(s.topic) this.learn(s.topic);
    this.dropLinks();
    this.draw();
    const before=new Map((typeof WgScripts==='object' && WgScripts.state)? WgScripts.state.journal : []);
    this._lineTopic=line.topic||'';
    this.runResult(line.script, this.who, line.id, line.fate);
    // A quest's index raised by the result: the notice line under the response (`sJournalEntry`, r52 3).
    const J=typeof WgScripts==='object' && WgScripts.state? WgScripts.state.journal : null;
    if(J && [...J].some(([q, i])=>i>(before.get(q)||0))) this.log.push({notice:this.word('sJournalEntry', 'Your journal has been updated.')});
    this.draw();
  },
  /** The words after % (or ^) the game fills in, in its own order: the first that the text begins with counts, any case
   *  (`substituteTextMacros` 0x40be50, its table at 0x775b3c; cs-ghidra/archive/r66_books.md 1). */
  MACROS:['name', 'race', 'class', 'faction', 'rank', 'cell', 'pcname', 'pcrace', 'pcclass', 'pcrank', 'nextpcrank', 'pccrimelevel', 'actionforward',
    'actionback', 'actionslideleft', 'actionslideright', 'actionuse', 'actionactivate', 'actionreadyitem', 'actionreadymagic', 'actioncrouch', 'actionrun',
    'actiontogglerun', 'actionautorun', 'actionjump', 'actionnextweapon', 'actionprevweapon', 'actionnextspell', 'actionprevspell', 'actiontogglepov',
    'actionmenumode', 'actionjournal', 'actionrestmenu'],
  /** The Action words by Play's names for them (95_wg_play.js `ACTIONS`). */
  ACTION_IDS:{slideleft:'left', slideright:'right', readyitem:'readyItem', readymagic:'readyMagic', crouch:'sneak', togglerun:'alwaysRun', autorun:'autoRun',
    nextweapon:'nextWeapon', prevweapon:'prevWeapon', nextspell:'nextSpell', prevspell:'prevSpell', menumode:'menu', restmenu:'rest'},
  /** A text with its macros filled as the game fills them, for `who` (the speaker; without one the player, as in books and
   *  message boxes). A word it has nothing for leaves its % alone; a word that is no macro is a global variable's value (a
   *  float with one decimal), else stays as written. */
  fill(text, who){
    const s=String(text==null? '' : text); if(!/[%^]/.test(s)) return s;
    const S=typeof WgScripts==='object'? WgScripts : null;
    let out='', i=0;
    while(i<s.length){
      if(s[i]!=='%' && s[i]!=='^'){ out+=s[i++]; continue; }
      const rest=s.slice(i+1), k=this.MACROS.find(m=>rest.slice(0, m.length).toLowerCase()===m);
      if(k){ out+=this.macro(k, who)||'%'; i+=1+k.length; continue; }
      const word=(/^[a-z0-9_-]+/i.exec(rest)||[''])[0], g=word && S && S.state && S.state.globals? S.state.globals.get(word.toLowerCase()) : null;
      if(g){ out+=g.kind==='f'? (+g.v||0).toFixed(1) : String(Math.trunc(+g.v||0)); i+=1+word.length; }
      else{ out+='%'; i++; }
    }
    return out;
  },
  /** One macro's word (lower case), '' where the game has none to say. */
  macro(k, who){
    const P=this.player()||{}, M=typeof WgMenus==='object' && WgMenus.rec? WgMenus : null, pc=!who;
    const sp=who? (who.speaker||{name:who.name}) : {name:P.name, race:P.race, class:P.cls, faction:'', rank:-1};
    const named=(table, id)=>{ const r=M && id? M.rec(table, id) : null; return (r && r.n)||String(id||''); };
    const fac=sp.faction? String(sp.faction).toLowerCase() : '', F=fac && M? M.rec('factions', fac) : null;
    const rank=n=>String((F && F.ranks && F.ranks[Math.max(0, n)])||''), mine=fac && P.factions && P.factions.has && P.factions.has(fac)? +P.factions.get(fac)||0 : -1;
    switch(k){
      case 'name': return String(sp.name||'');
      case 'race': return named('races', sp.race);
      case 'class': return pc? this.macro('pcclass') : named('classes', sp.class);
      case 'faction': return fac? named('factions', sp.faction) : '';
      case 'rank': return rank(sp.rank==null? 0 : +sp.rank);
      case 'cell': return this.cellName();
      case 'pcname': return String(P.name||'');
      case 'pcrace': return named('races', P.race);
      case 'pcclass': return String((P.classDef && P.classDef.n)||named('classes', P.cls));
      case 'pcrank': return rank(mine);
      case 'nextpcrank': return rank(mine<0? 0 : Math.min(9, mine+1));
      case 'pccrimelevel': return String(typeof WgScripts==='object' && WgScripts.bounty? Math.trunc(WgScripts.bounty()) : 0);
      case 'actiontogglepov': return '';   // the game has no case for it
    }
    if(k.startsWith('action') && typeof WgPlay==='object' && WgPlay.keymap && WgPlay.label){
      const id=k.slice(6), b=WgPlay.keymap()[this.ACTION_IDS[id]||id]; return b? WgPlay.label(b) : '';
    }
    return '';
  },
  /** A topic clicked (`game_clickDialogueTopic` 0x5c0960): ignored while choices are on screen; the pick, else Info Refusal; a
   *  response with text is said under the topic's name, then the topic list is made again. */
  async topic(name){
    if(!this.open || (this.choices && this.choices.length)) return false;
    if(this._busy){ this._wait=name; return false; }
    const q=++this._seq;
    this._busy=true;
    try{
      const r=await this.ask(this.who, name, 0);
      if(q!==this._seq) return false;
      this.take(r);
      const line=r && r.line;
      if(line && String(line.text||'').trim()) this.said(line, name);
    }catch(e){ if(q===this._seq) this.log.push({error:String(e && e.message || e)}); }
    finally{ this.draw(); this.free(q); }
    return true;
  },
  /** A choice clicked (0x5bff00): the choices go, the same topic is picked again with that number, said and run. Goodbye (the
   *  command, or a Choice reading sGoodbye with 1) closes the window instead. `at`: its place on screen (two may share a number). */
  async choose(n, at){
    const all=this.choices||[], c=at!=null && all[at]? all[at] : all.find(x=>x.n===n);
    if(!this.open || this._busy || !c) return false;
    this.choices=null; this._wait=null;
    if(c.bye){ this.close(); return true; }
    const q=++this._seq;
    this._busy=true;
    this.draw();
    try{
      const r=await this.ask(this.who, this.choiceTopic, c.n);
      if(q!==this._seq) return false;
      this.take(r);
      if(r && r.line) this.said(r.line, '');
      // The game shows nothing either; the Log says so.
      else this.note('do', this.who, 'no response to the choice "'+c.label+'" ('+c.n+') in the topic "'+this.choiceTopic+'"');
    }catch(e){ if(q===this._seq) this.log.push({error:String(e && e.message || e)}); }
    finally{ this.draw(); this.free(q); }
    return true;
  },
  /** The topic list made again after a result ran (it may have set what their responses test), and the disposition. */
  async refresh(){
    if(!this.open || !this.who) return;
    const q=this._seq, k=this._again=(this._again||0)+1;
    try{ const r=await this.ask(this.who, '', 0); if(q===this._seq && k===this._again && this.open){ this.take(r); this.draw(); } }catch(_){ }
  },
  /** A line about a conversation in the Log. */
  note(kind, who, text){ if(typeof WgScripts==='object' && WgScripts.say) WgScripts.say('(dialogue '+((who && who.id)||'')+')', kind, text); },
  /** The window's Goodbye button: nothing while other choices are unanswered. */
  goodbye(){
    if(!this.open) return false;
    if(this.choices && this.choices.some(c=>!c.bye)) return false;
    this.close(); return true;
  },
  /** The window closed: the world goes on; a jail sentence given in it runs now. */
  /** Whether the dialogue has to wait: a video or a load screen covers the view. */
  held(){
    return !!((typeof WgVideo==='object' && WgVideo.covers && WgVideo.covers())
      || (typeof WgPlay==='object' && WgPlay.loadingScreen && WgPlay.loadingScreen()));
  },
  _later:null,
  /** A greeting asked for while `held()`: the newest kept, tried again until the windows are shut or Play is left. */
  later(t, opt){
    this._later={t, opt};
    if(this._laterTimer || typeof setTimeout!=='function') return;
    const again=()=>{
      this._laterTimer=0;
      const w=this._later; if(!w) return;
      if(!(typeof WgPlay==='object' && WgPlay.on)){ this._later=null; return; }
      if(this.held() || this.open || this._busy){ this._laterTimer=setTimeout(again, 250); return; }
      this._later=null; this.talkTo(w.t, w.opt);
    };
    this._laterTimer=setTimeout(again, 250);
  },
  close(quiet){
    if(quiet){ this._later=null; if(this._laterTimer){ clearTimeout(this._laterTimer); this._laterTimer=0; } }
    // The box of its own (the jail's days) goes too.
    const box=typeof document==='object'? document.getElementById('wgTalkMsg') : null;
    if(box && !box.hidden){ box.hidden=true; this._msg=false; this.open=false; }
    if(!this.open && !this._el) return;
    if(typeof WgPlaySvc==='object') WgPlaySvc.closed(this.who);   // its temporary disposition dropped
    this._seq++;   // an answer still out is for a window that is gone
    this.open=false; this.choices=null; this._busy=false; this._wait=null; this._hidden=false;
    if(this._el) this._el.hidden=true;
    const b=this._jail; this._jail=null;
    if(b!=null && !quiet) this.serve(b);
  },

  /* ---- result scripts --------------------------------------------------------------------- */

  /** A response's result, compiled from its source and run at once, with the speaker as its reference and the speaker's script
   *  locals (`DialogueInfo::runScript` 0x4b1e40). `fate`: what the game does with a result that has a mistake, as the engine's
   *  check of it answers (`editcore` `mwscript::Fate`, the same one Script Edit words its errors by; r112_dialogue_leftovers §6):
   *  a line that starts with no function ends the compile, so the lines before it run and it and the rest do not (on the first
   *  line nothing does); any other mistake refuses the whole result, not one line of it runs. Either is said in the Log first,
   *  as the game shows its error before anything runs. */
  runResult(src, who, id, fate){
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(!S || !src || !String(src).trim() || !who) return false;
    const name='(dialogue '+(id||who.id)+')';
    let text=String(src);
    if(fate && fate.line>0){
      // The result's lines as the check numbers them: CR LF, CR and LF each end one.
      const lines=text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n'), at=fate.line|0;
      const here=' (line '+at+' of the result: '+(lines[at-1]||'').trim()+'; '+String(fate.why||'')+')';
      if(fate.kind==='refused'){ S.say(name, 'error', 'the game refuses this result: not one line of it runs'+here); return true; }
      if(fate.kind==='cut'){
        S.say(name, 'error', 'the game stops compiling this result at a line that starts with no function: '
          +(fate.runs==='before'? 'the lines before it run, it and the rest do not' : 'no line comes before it, so nothing runs')+here);
        text=lines.slice(0, at-1).join('\n');
        if(!text.trim()) return true;
      }
    }
    const sc=S.parse(text);
    const run={script:name, locals:(who.inst && who.inst.locals) || new Map()};
    const ctx={run, self:who.inst || who.t, sc, steps:0, line:0, dialogue:true};
    // PlayBink (cs-ghidra/archive/r50_play_research.md 1.2) returns when its video ends: the result then goes on from the next statement,
    // as a running script does (73_wg_scripts.js `binkWait`), and the topic list is made again.
    const go=resumed=>{
      const J=(S.state && S.state.journal) || new Map(), before=new Map(J);
      this._inResult=true;
      try{ S.block(sc.body, ctx); }
      catch(e){
        if(e && e.bink){
          const next=how=>{ if(how==='stopped') return; ctx.resume=e.path; ctx.pos=[]; ctx.steps=0; go(true); };
          Promise.resolve(WgVideo.play(e.file, {esc:e.esc, pauseMusic:true})).then(next, next);
          return;
        }
        if(e!==S.RETURN) S.say(name, 'error', String(e && e.message || e)+(ctx.line? ' (line '+ctx.line+' of the result: '+(String(src).split(/\r?\n/)[ctx.line-1]||'').trim()+')' : ''));
      }
      finally{ this._inResult=false; }
      if(resumed && this.open){
        if([...J].some(([q, i])=>i>(before.get(q)||0))) this.log.push({notice:this.word('sJournalEntry', 'Your journal has been updated.')});
        this.draw(); this.refresh();
      }
    };
    go(false);
    return true;
  },
  /** Choice, Goodbye, ModDisposition, SetDisposition (73_wg_scripts.js `call` asks): true when answered here. */
  command(fn, a, t, ctx, did){
    const S=WgScripts;
    if(fn==='choice' || fn==='goodbye'){
      if(!ctx || !ctx.dialogue || !this.open) return false;
      const bye=this.word('sGoodbye', 'Goodbye');
      if(fn==='goodbye') this.choices=(this.choices||[]).concat([{label:bye, n:1, bye:true}]);
      else{
        const out=[];
        for(let i=0; i+1<a.length; i+=2){ const label=String(a[i]), n=+a[i+1]|0; out.push({label, n, bye:label===bye && n===1}); }
        // Each Choice adds its lines under those already up (0x5bff00 appends them).
        this.choices=(this.choices||[]).concat(out);
      }
      this.choiceTopic=this.choiceTopicOf();
      if(did) did(fn==='goodbye'? 'Goodbye' : 'Choice '+this.choices.map(c=>c.label).join(' | '));
      this.draw();
      return true;
    }
    if(fn==='moddisposition' || fn==='setdisposition'){
      const A=S.actorOnly(t); if(!A || A.tag!=='NPC_') return true;
      const W=typeof WgAI==='object'? WgAI : null, n=Math.trunc(S.num(a[0]));
      const read=W? W.dispOf(A) : null, byte=read!=null? read : 50;
      if(fn==='setdisposition'){ A.disp=Math.max(0, Math.min(100, n)); delete A.dispAdd; }
      // The record's byte not in yet: the change is kept and added to it when it is (`WgAI.askDisp`).
      else if(read==null && W && W.askDisp && W.askDisp(A)) A.dispAdd=(A.dispAdd||0)+n;
      else{
        // The byte moves by n, held so that the computed disposition stays within 0..100 (`modDisposition` 0x4d5d20).
        const here=this.who && this.who.A===A && this.who.disposition!=null? this.who.disposition : byte;
        const to=Math.max(0, Math.min(100, here+n));
        A.disp=byte+(to-here);
        if(this.who && this.who.A===A) this.who.disposition=to;
      }
      if(did) did((fn==='moddisposition'? 'ModDisposition ' : 'SetDisposition ')+n);
      this.draw();
      return true;
    }
    return false;
  },
  /** The topic a result's Choice belongs to: the response's own (a greeting's is its Greeting N). */
  choiceTopicOf(){ return this._lineTopic||''; },

  /* ---- the arrest's jail (r52 7.3) --------------------------------------------------------- */

  /** GoToJail with `bounty`: the sentence, run once the window has closed (73_wg_scripts.js has already cleared the bounty). */
  jail(bounty){
    if(this.open) this._jail=bounty;
    else this.serve(bounty);
  },
  /** The plan of a sentence: the days (bounty / iDaysinPrisonMod, at least 1) and the skill each day changes (one of the 27,
   *  uniformly: Security or Sneak up 1, any other down 1, held to 0..100 as `modSkillCapped` 0x401060 does). `gains` is the
   *  Security or Sneak of each day that drew one, capped or not: each counts toward the level. `rand` in [0, 1). Pure. */
  sentence(bounty, mod, skills, rand){
    const days=Math.max(1, Math.floor((+bounty||0)/Math.max(1, +mod||100)));
    const now=(skills||this.SKILLS.map(()=>30)).slice(), changes=[], gains=[], drawn=[];
    const r=rand||Math.random;
    for(let d=0; d<days; d++){
      const i=Math.min(26, Math.floor(r()*27));
      const up=i===18 || i===19;
      drawn.push(i);
      if(up) gains.push(i);
      if(up? now[i]>=100 : now[i]<=0) continue;
      now[i]+=up? 1 : -1;
      changes.push({skill:i, up, to:now[i]});
    }
    return {days, skills:now, changes, gains, drawn};
  },
  /** `printf` for the game's messages: %s and %d (and %i) in order. */
  fmt(t, ...args){ let k=0; return String(t).replace(/%[sdi]/g, ()=>String(args[k++]==null? '' : args[k-1])); },
  /** Serves a sentence: the prison marker's door, days of the clock, the other actors restored, a skill a day, the message. */
  async serve(bounty){
    const S=typeof WgScripts==='object'? WgScripts : null, P=this.player();
    const mod=+this.gm.iDaysinPrisonMod>0? +this.gm.iDaysinPrisonMod : 100;
    const plan=this.sentence(bounty, mod, this.pcSkills(P));
    const w=typeof WgWalk==='object' && WgWalk.st? WgWalk.st : null;
    if(P && this.jailSkills(P, plan)!==null && w){ w.athletics=plan.skills[8]; w.sneak=plan.skills[19]; w.acrobatics=plan.skills[20]; }
    if(S){
      // Days x 24 passes of the hourly clock (cs-ghidra/archive/r52_dialogue.md 7.3), on rest's calendar.
      if(typeof WgPlayRest==='object'){
        const g=S.global('gamehour'); let h=(g && +g.v)||0;
        for(let i=0; i<plan.days*24; i++) h=WgPlayRest.passHour(S.state, h);
        WgPlayRest.setClock(h);
      }
      // The player sleeps the sentence through: days x 24 of its sleeping recovery (`restRecoverStats` 0x52b610 from
      // `crimePrisonTime` 0x56a620, cs-ghidra/crime_and_stealth.md 9.3), so Stunted Magicka gives it no magicka back.
      const R=typeof WgPlayRest==='object' && WgPlayRest.recover? WgPlayRest : null;
      if(P && P.max){
        if(R) for(let i=0; i<plan.days*24; i++) R.recover(P, true);
        else{ P.hp=P.max[0]; P.mp=P.max[1]; P.fp=P.max[2]; }
      }
      // Other actors' health, magicka (not if Stunted) and fatigue back (r52 7.3, cs-ghidra/crime_and_stealth.md 9.3).
      for(const A of S.actors.values()) if(A.key!=='player' && !A.dead && A.max){
        A.hp=A.max[0]; A.fp=A.max[2];
        if(!(R && R.stunted && R.stunted(A))) A.mp=A.max[1];
      }
      if(S.drawState) S.drawState();
    }
    const where=await this.prisonDoor();
    if(where && typeof WgPlay==='object' && WgPlay.goDoor) await WgPlay.goDoor(where);
    // Then the stolen goods go to the prison's chest, the marker looked for from the prison (`crimePrisonTime` 0x56a620:
    // moved, the days, then confiscation; cs-ghidra/crime_and_stealth.md 9.3, 10.4). TODO(guess): that the marker search
    // runs after the move (TODO.md "Confiscation chest").
    if(P && typeof WgPlayFight==='object' && WgPlayFight.confiscate) await WgPlayFight.confiscate(P);
    const lines=[this.fmt(plan.days===1? this.word('sNotifyMessage42', 'You have been in prison for 1 day.') : this.word('sNotifyMessage43', 'You have been in prison for %d days.'), plan.days)];
    const last=new Map(); for(const c of plan.changes) last.set(c.skill, c);
    for(const [i, c] of last){
      const nm=this.word('sSkill'+this.SKILLS[i], this.SKILLS[i]);
      lines.push(this.fmt(c.up? this.word('sNotifyMessage39', 'Your %s skill increased to %d.') : this.word('sNotifyMessage44', 'Your %s skill decreased to %d.'), nm, c.to));
    }
    if(!where) lines.push('(Play: no prison marker is in the cells loaded, so you stay where you are.)');
    if(S) S.say('', 'do', 'GoToJail: '+plan.days+' day'+(plan.days===1? '' : 's')+' in prison');
    this.message(lines);
    return plan;
  },
  /** The sentence's skills, into the same array (the fight's sheet and the scripts read it), and what the gains count toward
   *  the level. 95_wg_play_lua.js puts the Lua's I.SkillProgression before it (source 'jail', a day at a time), and
   *  answers null when the Lua took them. TODO(guess): the prison message still lists Play's drawn changes; whether OpenMW
   *  words it from the skills after the handlers (TODO.md, Play's Lua guesses). */
  jailSkills(P, plan){
    plan.skills.forEach((v, i)=>{ P.pcSkills[i]=v; });
    if(typeof WgPlayFight==='object' && WgPlayFight.jailGains) WgPlayFight.jailGains(P, plan.gains);
    return true;
  },
  /** The prison marker's door as the game finds it (`WgPlay.marker`: any cell; cs-ghidra/archive/r67_teleports.md 2), else the nearest of the loaded
   *  cells, or null. */
  async prisonDoor(){
    const m=typeof WgPlay==='object' && WgPlay.marker? await WgPlay.marker('PrisonMarker') : null;
    if(m && m.door) return m.door;
    const S=typeof WgScripts==='object'? WgScripts : null, sc=typeof App==='object' && App._scene;
    if(!S || !sc) return null;
    const me=S.posOf({player:true});
    let best=null, bd=Infinity;
    for(const c of sc.cells||[]) for(const r of c.refs||[]){
      if(!r || String(r.id||'').toLowerCase()!=='prisonmarker' || !r.door) continue;
      const p=r.pos||[0,0,0], d=Math.hypot(p[0]-me[0], p[1]-me[1], p[2]-me[2]);
      if(d<bd){ bd=d; best=r.door; }
    }
    return best;
  },

  /* ---- voice lines (r52 4) ------------------------------------------------------------------- */

  /** A roll at a GMST's percent odds (iVoiceAttackOdds, iVoiceHitOdds): 0 when the load order has not been read for it. */
  odds(id, rand){ const p=+this.gm[id]||0; return p>0 && (rand||Math.random)()*100<p; },
  /** Whether `A` may speak now (the refusals of `sayDialogueVoice`): not knocked down or out, fatigue at 0 or more, nothing
   *  playing on it. (Under water is not checked.) */
  canVoice(A){
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(!A || A.key==='player' || A.dead || A.out || +A.down>0 || (+A.fp||0)<0) return false;
    if(S && S.soundOn && A.t && S.soundOn(A.t, '\x23say')) return false;
    return true;
  },
  /** The line of a voice topic for `A` (77_wg_ai.js `voiceLine` asks in Play): {info:{id}, file, text}, null when none passes or it
   *  may not speak, or {missing}. The line's result runs here; the caller plays the file. */
  async voiceLine(A, name){
    if(!this.canVoice(A)) return null;
    const who=this.speakerOf(A.t); if(!who) return null;
    let r;
    try{ r=await this.ask(who, this.VOICES[String(name).toLowerCase()]||name, 0, true); }
    catch(e){ return {missing:String(e && e.message || e)}; }
    const line=r && r.line; if(!line) return null;
    if(line.text && this.subtitles() && typeof WgPlay==='object') WgPlay.say(line.text, 4000);
    this.runResult(line.script, who, line.id, line.fate);
    if(line.sound) this.lipLoad(A, line.sound);
    return {info:{id:line.id}, file:String(line.sound||''), text:String(line.text||'')};
  },
  /** Says a voice topic now, at the actor (Hit, Flee, Idle: the triggers this page adds in Play). */
  async speak(A, name){
    if(!this.canTalk() || !this.canVoice(A) || A._helloBusy) return null;
    A._helloBusy=true;
    try{
      const r=await this.voiceLine(A, name);
      if(r && r.file && typeof WgScripts==='object'){ WgScripts.say(A.id, 'do', A.id+' says '+r.info.id+' ('+r.file+')'); WgScripts.voice(r.file, A.t); }
      return r;
    }catch(_){ return null; }
    finally{ A._helloBusy=false; }
  },
  /** A damaging blow (73_wg_scripts.js `hurt`): Hit with iVoiceHitOdds percent, always on a death. */
  onHurt(A, died){ if(this.canTalk() && A && A.key!=='player' && A.tag==='NPC_' && (died || this.odds('iVoiceHitOdds'))) this.speak(A, 'hit'); },
  /** The first time it flees: Flee, once. */
  onFlee(A){ if(this.canTalk() && A && !A._fleeVoiced){ A._fleeVoiced=true; this.speak(A, 'flee'); } },
  /** One tick of Idle lines: an NPC (not the player) with Hello above 0 says one when rand() % 10000 < fVoiceIdleOdds x the
   *  tick's seconds, within 3000 units and in sight of the player. */
  idleTick(dt, rand){
    const S=typeof WgScripts==='object'? WgScripts : null, odds=+this.gm.fVoiceIdleOdds||0;
    if(S && this.gm.fVoiceIdleOdds==null) this.askGmst(S);
    if(!S || !this.canTalk() || this.open || !(odds>0)) return 0;
    const r=rand||Math.random; let n=0;
    for(const A of S.actors.values()){
      if(A.key==='player' || A.tag!=='NPC_' || !((A.rates && +A.rates[0])>0) || A.combat || A._helloBusy) continue;
      if(!this.idleBody(A)) continue;   // a weapon stance, a walk or any group past the plain idles says none (cs-ghidra/archive/r101_who_is_near.md)
      if(S.cellHere && !S.cellHere(A)) continue;   // an NPC of a cell left behind says nothing here (cs-ghidra/archive/r71_theft_and_stairs.md)
      if(Math.floor(r()*32768)%10000>=odds*dt) continue;
      if(S.dist(A.t, {player:true})>3000 || (S.los && !S.los(A.t, {player:true}))) continue;
      this.speak(A, 'idle'); n++;
    }
    return n;
  },
  /** Whether an NPC's lower body is in one of the plain idles, the only groups an idle line is rolled in: Idle, Idle2 to Idle9,
   *  the group numbers under Idlehh (0x53fba0, cs-ghidra/archive/r101_who_is_near.md, H). So an NPC in a weapon's stance (Idlehh,
   *  Idle1h, Idle2c, Idle2w) says none, nor one in IdleSwim, IdleSpell, IdleCrossbow, IdleSneak or IdleStorm. TODO(r101 guess): a walk
   *  or any other group is taken as past them too, by the group numbers of cs-ghidra/archive/r44_anim.md 1b, and with nothing
   *  played on the lower body (the mesh's own pose) as Idle. */
  idleBody(A){
    const S=typeof WgScripts==='object'? WgScripts : null, st=S && S.anims && A && S.anims.get(A.key), p=st && st.slots && st.slots[0];
    return !p || /^idle[2-9]?$/i.test(String(p.group||''));
  },
  /** The load order's GMSTs before anyone has been spoken to (the voice lines' odds are among them): one voice question
   *  about the first NPC, asked once, its line neither said nor run. */
  askGmst(S){
    if(this._gmAsked || !this.canTalk()) return this._gmAsked||null;
    let who=null;
    for(const A of S.actors.values()) if(A.key!=='player' && A.tag==='NPC_' && A.t && (who=this.speakerOf(A.t))) break;
    if(!who) return null;
    this._gmAsked=this.ask(who, this.VOICES.hit||'Hit', 0, true).catch(()=>{});
    return this._gmAsked;
  },
  /** Morrowind.ini's [General] Subtitles. */
  subtitles(){ return !!this._subs; },
  async readIni(){
    try{
      const buf=typeof VFS==='object'? await VFS.read('Morrowind.ini') : null;
      const text=buf? new TextDecoder('latin1').decode(buf) : '';
      const m=/^\s*Subtitles\s*=\s*(\d+)/mi.exec(text); this._subs=!!(m && +m[1]);
    }catch(_){ }
  },

  /* ---- lip sync's level (r52 5) ----------------------------------------------------------- */

  /** One level per MP3 frame (1152 samples): the sample of largest magnitude, as 16-bit (`LoadSoundFile` 0x401db0). `ch`: a
   *  Float32Array of the decoded voice. */
  peaks(ch, frame){
    const F=frame||1152, out=[];
    for(let i=0; i<ch.length; i+=F){ let m=0; for(let j=i; j<Math.min(ch.length, i+F); j++){ const v=Math.abs(ch[j]); if(v>m) m=v; } out.push(Math.min(32767, Math.round(m*32768))); }
    return out;
  },
  /** The head's level at `secs` into a voice: |peak| / 32768 for its frame; a WAV (no table) 0.5; past the end -1. */
  level(lip, secs){
    if(!lip) return -1;
    if(secs<0 || secs>lip.dur) return -1;
    if(!lip.peaks) return 0.5;
    const f=Math.floor(secs*lip.rate/1152);
    return f<lip.peaks.length? Math.max(0, Math.min(1, lip.peaks[f]/32768)) : -1;
  },
  /** The voice's level table, for the actor's head (kept by ref key): the head's talk morph follows it (18_cellpreview.js
   *  `WgBlink`, on the head mesh's Talk Start and Talk Stop text keys). */
  async lipLoad(A, file){
    if(typeof WgSound!=='object' || !WgSound.playable || !A) return null;
    try{
      const buf=await WgSound.playable({file:String(file)});
      const mp3=/\.mp3$/i.test(String(file));
      const lip={t0:performance.now()/1000, dur:buf.duration, rate:buf.sampleRate, peaks:mp3? this.peaks(buf.getChannelData(0)) : null};
      (this.lips=this.lips||new Map()).set(A.key, lip);
      return lip;
    }catch(_){ return null; }
  },
  /** The lip sync level of the actor at `key` now (-1 when it does not speak). */
  lipLevel(key){ const l=this.lips && this.lips.get(key); return l? this.level(l, performance.now()/1000-l.t0) : -1; },

  /* ---- the window ------------------------------------------------------------------------- */

  colors(){ const ini=typeof WgPlay==='object' && WgPlay._ini? WgPlay._ini : {}; return Object.assign({}, this.COLORS, ini); },
  css(c){ return 'rgb('+c.join(',')+')'; },
  styles(){
    if(typeof $==='function' && $('#wgTalkCss')) return;
    const st=document.createElement('style'); st.id='wgTalkCss';
    // The frame, panes, buttons and font are the shared look's (95_wg_play_look.js); the parts and sizes the game's
    // (cs-ghidra/archive/r58_menus.md 4).
    st.textContent=`
#wgTalk{position:absolute;inset:0;z-index:60;pointer-events:none}
#wgTalk[hidden],#wgTalkMsg[hidden]{display:none}
#wgTalk .wg-win{position:absolute;pointer-events:auto;left:max(4%,calc(50% - 380px));top:10%;width:min(760px,92%);height:min(480px,80%)}
#wgTalk .cols{flex:1;min-height:0;display:flex}
#wgTalk .tx{flex:1;margin:4px}
#wgTalk .tx .h{color:var(--wgt-header);margin-top:.5em}
#wgTalk .tx p{margin:0}
#wgTalk a:hover{text-decoration:none}
#wgTalk .tx .ln{color:var(--wgt-link);cursor:pointer}
#wgTalk .tx .ln:hover{color:var(--wgt-link-over)}
#wgTalk .tx .ch{display:block;color:var(--wgt-answer);cursor:pointer}
#wgTalk .tx .ch:first-of-type{margin-top:1em}
#wgTalk .tx .ch:hover{color:var(--wgt-answer-over)}
#wgTalk .tx .nt{color:var(--wgt-notify);margin-top:1em}
#wgTalk .tx .er{color:#e5534b}
#wgTalk .tr{flex:0 0 174px;min-width:0;display:flex;flex-direction:column}
#wgTalk .dp{height:19px;margin:4px}
#wgTalk .tp{flex:1;margin:4px}
#wgTalk .tp a{display:block;color:var(--wgt-normal);cursor:pointer}
#wgTalk .tp a:hover{color:var(--wgt-normal-over)}
#wgTalk .tp a.sv{color:var(--wgt-disabled)}
#wgTalk .all{color:var(--wgt-disabled);margin:0 4px;white-space:nowrap;overflow:hidden}
#wgTalk .bye{margin:4px}
#wgTalkMsg{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);z-index:61;max-width:min(428px,90%);text-align:center;pointer-events:auto}
#wgTalkMsg p{margin:3px 5px}
#wgTalkMsg button{margin:5px auto 0}`;
    document.head.appendChild(st);
  },
  /** The window's CSS colors on `el`: the install's [FontColor]. */
  paint(el){
    const c=this.colors();
    for(const k of ['normal','normal_over','header','link','link_over','answer','answer_over','notify','health','disabled']) el.style.setProperty('--wgt-'+k.replace('_', '-'), this.css(c[k]||this.COLORS[k]));
  },
  /** The colors, and the shared look with the menus' own rules. */
  dress(el){ if(typeof WgMenus==='object' && WgMenus.prepare) WgMenus.prepare(); else WgLook.prepare(); this.paint(el); },
  host(){ return (typeof $==='function' && $('#vpwrap')) || document.body; },
  /** The left pane's services (Persuasion first, not for a creature; Companion Share when the speaker's script has `companion`
   *  above 0), in the install's words. */
  serviceRows(){
    const w=this.who; if(!w) return [];
    const words={Persuasion:'sPersuasion', Barter:'sBarter', Spells:'sSpells', Travel:'sTravel', Training:'sTraining', Spellmaking:'sSpellmaking',
      Enchanting:'sEnchanting', Repair:'sRepair', 'Companion Share':'sCompanionShare'};
    const out=w.creature? [] : ['Persuasion'];
    for(const s of w.services||[]) out.push(s);
    const comp=w.inst && w.inst.locals && w.inst.locals.get('companion');
    if(comp && comp.kind==='short' && +comp.v>0) out.push('Companion Share');
    return out.map(s=>({id:s, label:this.word(words[s], s)}));
  },
  /** Whether a service has its window (95_wg_play_services.js). */
  hasService(id){ return id==='Companion Share'? typeof WgMenus==='object' && !!WgMenus.share : typeof WgPlaySvc==='object' && WgPlaySvc.has(id); },
  /** Companion Share: the dialogue window is hidden, not closed, while the companion's things are open as a container,
   *  and comes back when the share ends (cs-ghidra/archive/r73_reading_list.md; 95_wg_play_menus.js `share`). */
  async companionShare(){
    const w=this.who; if(!w || !w.A || typeof WgMenus!=='object' || !WgMenus.share) return false;
    this._hidden=true; if(this._el) this._el.hidden=true;
    const back=()=>{ this._hidden=false; if(this.open && this.who===w) this.draw(); };
    const ok=await WgMenus.share(w.t, w.name, w.inst, back);
    if(!ok) back();
    return ok;
  },
  draw(){
    if(typeof document!=='object') return;
    this.styles();
    let el=this._el;
    if(!el){ el=document.createElement('div'); el.id='wgTalk'; this._el=el; this.host().appendChild(el); }
    el.hidden=!this.open || !!this._hidden;
    if(!this.open || this._hidden) return;
    this.dress(el);
    const w=this.who||{}, all=this.allTopics();
    const txt=wgEl('div', {class:'tx gm-pane', 'data-el':'MenuDialog_scroll_pane'});
    for(const x of this.log){
      if(x.error){ txt.appendChild(wgEl('p', {class:'er'}, x.error)); continue; }
      if(x.notice){ txt.appendChild(wgEl('p', {class:'nt'}, x.notice)); continue; }
      if(x.head) txt.appendChild(wgEl('div', {class:'h'}, x.head));
      txt.appendChild(wgEl('p', null, (x.segs||[]).map(s=>s.topic && !s.dead? wgEl('span', {class:'ln', 'data-tt':s.topic}, s.t) : s.t)));
    }
    if(this.choices && this.choices.length) this.choices.forEach((c, i)=>txt.appendChild(wgEl('a', {class:'ch', 'data-tc':c.n, 'data-ti':i}, c.label)));
    const disp=w.disposition==null? null : Math.max(0, Math.min(100, w.disposition));
    const tp=wgEl('div', {class:'tp gm-pane', 'data-el':'MenuDialog_topics_pane'}), at=el.querySelector('.tp');
    for(const s of this.serviceRows()) tp.appendChild(this.hasService(s.id)? wgEl('a', {'data-ts':s.id}, s.label) : wgEl('a', {class:'sv', 'data-ts':s.id, title:'Comes in a later phase of Play'}, s.label));
    tp.appendChild(WgLook.divider());
    for(const t of this.listed(this.topics, all)) tp.appendChild(wgEl('a', {'data-tt':t}, t));
    const win=wgEl('div', {class:'wg-win drag', 'data-el':'MenuDialog'}, WgLook.title(w.name||w.id||''),
      wgEl('div', {class:'in'}, wgEl('div', {class:'cols'}, txt,
        wgEl('div', {class:'tr'},
          w.creature || disp==null? null : WgLook.bar(disp, 100, 'magic', disp+'/100', {class:'wg-wbar dp', 'data-el':'MenuDialog_disposition', title:this.word('sDisposition', 'Disposition')+' '+disp}),
          tp,
          wgEl('label', {class:'all', title:'Not the game\'s rule: the game lists only the topics the player has learned'}, wgEl('input', {type:'checkbox', id:'wgTalkAll', checked:all}), ' all topics'),
          wgEl('button', {id:'wgTalkBye', class:'bye', 'data-el':'MenuDialog_button_bye'}, this.word('sGoodbye', 'Goodbye'))))));
    // Moved and sized as Menu Mode's windows are, and remembered with them (95_wg_play_menus.js).
    const M=typeof WgMenus==='object'? WgMenus : null, W=el.clientWidth, H=el.clientHeight;
    if(M && M.movable && W>0 && H>0){
      if(!M._states && M.readStates) M.readStates().then(()=>{ if(this.open && !this._msg) this.draw(); });
      const pw=Math.min(760/W, 0.92), ph=Math.min(480/H, 0.8);
      M.movable('talk', win, [(1-pw)/2, (1-ph)/2, pw, ph], el);
    }
    const scroll=at? at.scrollTop : 0;
    wgSet(el, win);
    tp.scrollTop=scroll;
    txt.scrollTop=txt.scrollHeight;
    el.querySelectorAll('[data-tt]').forEach(a=>a.onclick=()=>this.topic(a.dataset.tt));
    el.querySelectorAll('[data-tc]').forEach(a=>a.onclick=()=>this.choose(+a.dataset.tc, +a.dataset.ti));
    el.querySelectorAll('[data-ts]').forEach(a=>a.onclick=()=>{ if(a.dataset.ts==='Companion Share' && this.hasService(a.dataset.ts)) this.companionShare(); else if(this.hasService(a.dataset.ts)) WgPlaySvc.show(a.dataset.ts); else if(typeof WgPlay==='object') WgPlay.say(a.textContent+' comes in a later phase of Play'); });
    el.querySelector('#wgTalkBye').onclick=()=>this.goodbye();
    el.querySelector('#wgTalkAll').onchange=e=>{ try{ localStorage.setItem('wgTalkAllTopics', e.target.checked? '1' : '0'); }catch(_){} this.draw(); };
  },
  /** A game message with OK (the jail's), the world held while it is up. */
  message(lines){
    if(typeof document!=='object') return;
    this.styles();
    let m=typeof $==='function'? $('#wgTalkMsg') : null;
    if(!m){ m=document.createElement('div'); m.id='wgTalkMsg'; this.host().appendChild(m); }
    this.dress(m); m.className='wg-win fix';
    m.hidden=false; this.open=true; this._msg=true; this.halt();
    wgSet(m, (lines||[]).map(l=>wgEl('p', null, l)), wgEl('button', {id:'wgTalkOk'}, this.word('sOK', 'OK')));
    m.querySelector('#wgTalkOk').onclick=()=>{ m.hidden=true; this._msg=false; this.open=false; };
  },

  /** Begins with the page: the voice odds and the window's words read, Idle lines while Play runs. */
  init(){
    if(this._tick || typeof setInterval!=='function') return;
    let last=0;
    this._tick=setInterval(()=>{
      if(!(typeof WgPlay==='object' && WgPlay.on && WgPlay.session && WgPlay.session.started)) return;
      if(!this._ready){ this._ready=true; this.readIni(); }
      const now=performance.now()/1000, dt=last? Math.min(1, now-last) : 0; last=now;
      if(dt>0) this.idleTick(dt);
    }, 250);
  },
};
WgTalk.init();
