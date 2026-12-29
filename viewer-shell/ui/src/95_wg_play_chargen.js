/* =====================================================================================
   Wraithguard: Play's new game and character creation (PLAY_PLAN.md P4).

   A new game is the game's own (cs-ghidra/archive/r50_play_research.md 3 and 4): the player on the
   prison ship, `CharGenState` 1, and `Main` started, which starts the load order's `CharGen`
   script. From there the load order's scripts drive it: each calls its menu
   (EnableNameMenu, EnableRaceMenu, ...) through 73_wg_scripts.js, which hands it here.

   - The numbers are `calcActorAutoSpells`' at level 1 (r50 3.3): computed whole from race,
     sex, class and birthsign, so an edit from the stat review never leaves old ones (the game does the same: each
     menu closed back to the review runs the birthsign's OK again, `ui_MenuBirthSign_onOKWithStatReview` 0x5a9300).
   - The class quiz's questions are the user's own Morrowind.ini `[Question 1..10]`, read at
     run time; its scoring is the game's (r50 3.4).
   - Lists: playable races and classes by name, every birthsign by name (cs-ghidra/archive/r52_misc.md 12).
   Element names are the game's (cs-ghidra/archive/r46_tables.md), as `data-el`. No game text is kept here:
   the words come from the load order's game settings.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgChargen={
  menu:null,            // the menu up: 'name', 'race', 'choice', 'quiz', 'result', 'pick', 'create', 'birth' or 'review'
  c:null,               // the character being made: {name, race, female, head, hair, cls, sign}
  off:new Set(),        // what the scripts have turned off: 'jumping', 'fighting', 'magic', 'viewswitch', 'vanity'
  _review:false,        // the open menu was reached from the stat review
  _quiz:null,

  M(){ return WgMenus; },
  /** A session not begun as a new game: nothing turned off, every menu allowed. */
  reset(){ this.close(); this.hush(); this.off.clear(); this.c=null; this._custom=null; this._picked=null; this._result=null;
    if(typeof WgMenus==='object') for(const k of Object.keys(WgMenus.allowed)) WgMenus.allowed[k]=true; },
  blocked(what){ return this.off.has(what) || !!(typeof WgScripts==='object' && WgScripts.controlsOff); },

  /* ---- the rules (pure) ------------------------------------------------------------------ */

  /** The playable races by name. */
  races(D){ return this.byName(Object.values((D && D.races)||{}).filter(r=>r.playable)); },
  classes(D){ return this.byName(Object.values((D && D.classes)||{}).filter(r=>r.playable)); },
  signs(D){ return this.byName(Object.values((D && D.signs)||{})); },
  byName(list){ return list.sort((a, b)=>String(a.n||a.id).toLowerCase().localeCompare(String(b.n||b.id).toLowerCase(), 'en')); },
  /** The skin heads (part 0) or hairs (part 1) of a race and sex that a player may take, as Morrowind.exe 0x60aeb0 offers
   *  them (cs-ghidra/archive/r70_open_rows.md): playable, the race and sex, skin, head or hair; no vampire test and no first-person
   *  test, so a playable vampire head or a part named "1st" is offered too. In load order, not sorted: `order` is the
   *  part's place (playdata.rs; a new part at the end, 0x4c0cee and 0x4f1a40, a replaced one in its place, 0x4c0d34).
   *  A part a plugin deletes is left out (TODO.md: whether 0x60aeb0's list skips deleted records). */
  parts(D, race, female, part){
    const k=String(race||'').toLowerCase();
    return Object.values((D && D.heads)||{}).map((h, i)=>[h, h && Number.isFinite(h.order)? h.order : i])
      .filter(([h])=>h && h.part===part && String(h.race||'').toLowerCase()===k && !!h.female===!!female && h.playable)
      .sort((a, b)=>a[1]-b[1]).map(([h])=>h.id);
  },
  /** The character the game computes for a race, a sex, a class and a birthsign (records of `play_data`):
   *  {attr, skills, hp, mp, fp, abilities, spells}. */
  compute(c){
    const M=this.M(), D=M.D, race=M.rec('races', c.race), cls=c.cls, sign=M.rec('signs', c.sign);
    const cap=v=>Math.min(100, Math.round(v));
    const attr=M.ATTR_NAMES.map((_, i)=>{ const p=race && race.attr && race.attr[i];
      return cap((p? p[c.female? 1 : 0] : 30)+(cls && (cls.fav||[]).includes(i)? 10 : 0)); });
    const bonus=new Map(((race && race.skills)||[]).map(([s, b])=>[s, b]));
    const skills=M.SKILL_IDS.map((_, i)=>{
      const major=cls && (cls.major||[]).includes(i), minor=cls && (cls.minor||[]).includes(i), rec=M.rec('skills', i);
      return cap((major? 30 : minor? 15 : 5)+(cls && rec && rec.spec===cls.spec? 5 : 0)+(bonus.get(i)||0));
    });
    // Health from the numbers before any ability (the birthsign OK computes, then applies the abilities).
    const hp=Math.floor((attr[0]+attr[5])/2);
    const given=[...new Set([...((race && race.spells)||[]), ...((sign && sign.spells)||[])])];
    let mult=M.gm('fPCbaseMagickaMult', 1);
    for(const id of given){
      const sp=M.rec('spells', id); if(!sp || sp.type!==1) continue;
      for(const [fx, skill, at, , , , mag] of sp.fx||[]){
        if(fx===79 && at>=0) attr[at]+=mag;
        else if(fx===83 && skill>=0) skills[skill]+=mag;
        else if(fx===84) mult+=0.1*mag;
      }
    }
    const mp=Math.trunc(attr[1]*mult+1e-6), fp=attr[0]+attr[2]+attr[3]+attr[5];
    return {attr, skills, hp, mp, fp, abilities:given, spells:this.startSpells(D, {attr, skills, mp, known:given})};
  },
  /** The spells a new character starts with (r50 3.3): player start spells it can pay for and cast well enough,
   *  at most iAutoPCSpellMax, a dearer one taking the cheapest one's place. */
  startSpells(D, p){
    const M=this.M(), out=[];
    const least=M.gm('iAutoSpellAttSkillMin', 70), chance=M.gm('fAutoPCSpellChance', 50), max=M.gm('iAutoPCSpellMax', 100);
    const A={pcSkills:p.skills};
    for(const [id, sp] of Object.entries((D && D.spells)||{})){
      if(sp.type!==0 || !(sp.flags&2) || (sp.cost|0)>p.mp || p.known.includes(id)) continue;
      if((sp.fx||[]).some(e=>(e[1]>=0 && p.skills[e[1]]<least) || (e[2]>=0 && p.attr[e[2]]<least))) continue;
      if(!(sp.flags&4)){
        const school=M.spellSchool(A, sp); if(school==null) continue;
        if(2*p.skills[school]-(sp.cost|0)+0.2*p.attr[2]+0.1*p.attr[7]<chance) continue;
      }
      if(out.length<max){ out.push({id, cost:sp.cost|0}); continue; }
      let low=0; for(let i=1;i<out.length;i++) if(out[i].cost<out[low].cost) low=i;
      if(out.length && (sp.cost|0)>out[low].cost) out[low]={id, cost:sp.cost|0};
    }
    return out.map(x=>x.id);
  },

  /* ---- the class quiz (r50 3.4) ----------------------------------------------------------- */

  /** `[Question 1]` to `[Question 10]` of a Morrowind.ini: [{q, answers:[combat, magic, stealth], sound}]. */
  parseQuiz(text){
    const out=[]; let cur=null;
    for(const raw of String(text||'').split(/\r?\n/)){
      const l=raw.trim();
      const h=/^\[(.+)\]$/.exec(l);
      if(h){ const n=/^question\s+(\d+)$/i.exec(h[1].trim()); cur=n && +n[1]>=1 && +n[1]<=10? (out[+n[1]-1]={q:'', answers:['','',''], sound:''}) : null; continue; }
      const eq=l.indexOf('='); if(!cur || eq<0) continue;
      const k=l.slice(0, eq).trim().toLowerCase(), v=l.slice(eq+1).trim();
      const a={answerone:0, answertwo:1, answerthree:2}[k];
      if(a!==undefined) cur.answers[a]=v; else if(k==='question') cur.q=v; else if(k==='sound') cur.sound=v;
    }
    return out.length===10 && [...out.keys()].every(i=>out[i] && out[i].q && out[i].answers.every(Boolean))? out : null;
  },
  /** The game's class for the quiz's points (combat, magic, stealth; ten in all): the first rule that matches.
   *  Bard never comes out, and 3 / 3 / 4 gives the Warrior. */
  quizClass(c, m, s){
    if(c>=8) return 'Warrior';
    if(m>=8) return 'Mage';
    if(s>=8) return 'Thief';
    if(c===7) return 'Warrior';
    if(c===6) return s===1? 'Barbarian' : s===3? 'Crusader' : 'Knight';
    if(c===5) return s===3? 'Scout' : 'Archer';
    if(c===4) return 'Rogue';
    if(m===7) return 'Mage';
    if(m===6) return c===2? 'Sorcerer' : c===3? 'Healer' : 'Battlemage';
    if(m===5) return 'Witchhunter';
    if(m===4) return 'Spellsword';
    if(s===7) return 'Thief';
    if(s===6) return m===1? 'Agent' : m===3? 'Assassin' : 'Acrobat';
    if(s===5) return m===3? 'Monk' : 'Pilgrim';
    return 'Warrior';
  },
  /** The class record the game takes for that result: by the text of its game setting (the Sorcerer's is `sSorceror`). */
  classNamed(name){
    const M=this.M(), text=M.word(name==='Sorcerer'? 'sSorceror' : 's'+name, name);
    return M.rec('classes', text) || this.classes(M.D).find(c=>String(c.n||'').toLowerCase()===text.toLowerCase()) || null;
  },

  /* ---- the new game ----------------------------------------------------------------------- */

  /** A new game as `game_startNewGame` leaves it (r50 4): the menus off, the date, the player of the `player`
   *  record on the prison ship, `CharGenState` 1 and `Main` running. */
  async newGame(){
    const M=this.M(), P=WgPlay, S=typeof WgScripts==='object'? WgScripts : null;
    if(!S || this._starting) return false;
    // The game in hand ends cleanly first: no window, timer, loop or world of it is left (95_wg_play_save.js `wipe`).
    if(typeof WgPlaySave==='object' && WgPlaySave.wipe) WgPlaySave.wipe();
    this._starting=true;
    // The game's load screen: a Splash picture behind the bar from the start until the first cell is drawn, then the intro (r50 2.4).
    const splash=typeof WgPlaySplash==='object'? WgPlaySplash : null;
    try{
      if(splash) await splash.show();
      if(!await M.load()){ toast('A new game needs the load order\'s records, and none could be read', 'warn', 5000); return false; }
      if(S.on) S.setOn(false); else S.reset(false);
      try{ localStorage.removeItem('wgPlaySession'); }catch(_){}
      M.end(); this.reset();
      if(typeof WgPlaySvc==='object') WgPlaySvc.merchants.clear();
      if(typeof WgTalk==='object' && WgTalk.forget) WgTalk.forget();   // a new game has heard of no topic
      const form=Object.assign({}, P.FORM, {cell:'int:Imperial Prison Ship', name:'', race:'', cls:'', attr:new Array(8).fill(30), athletics:5, acrobatics:5, sneak:5});
      const plan=Object.assign(P.startPlan(form), {pos:[61, -135, 24], rot:340*Math.PI/180, newGame:true});
      P.session={form, started:true, plan};
      await P.loadCell('int:Imperial Prison Ship', plan.pos);
      if(splash) splash.hide();
      await P.intro();
      if(!P.on) return false;
      S.setOn(true); if(S._el) S._el.hidden=true;
      await S.loadGlobals();
      S.state.day=16; S.state.month=7; S.state.year=427;
      const hour=$('#p_hour'); if(hour){ hour.value='9'; hour.dispatchEvent(new Event('input')); }
      const g=S.state.globals.get('chargenstate');
      if(g) g.v=1; else S.state.globals.set('chargenstate', {name:'CharGenState', kind:'s', v:1});
      const A=P.spawn(plan);
      if(A){
        A.pcSkills=new Array(27).fill(5); A.items=new Map(); A.equipped=new Set(); A.spells=new Set();
        for(const [id, n] of ((M.rec('player', 'player')||{}).items)||[]){ A.items.set(id, Math.abs(n)); if(M.slotOf(M.item(id))) A.equipped.add(id); }
        M.applyGear(A);
      }
      this.c={name:'', race:'', female:false, head:'', hair:'', cls:null, sign:''};
      for(const k of Object.keys(M.allowed)) M.allowed[k]=false;
      this.off.add('rest');   // no rest until a script's EnableRest
      if(P.standing) await P.standing(plan.pos);
      if(!P.on) return false;
      P.place(plan);
      if(P._card) P._card.hidden=true;
      P.hud(); P.begin();
      S.start('Main');
      return true;
    }finally{ this._starting=false; if(splash) splash.hide(); }
  },
  /** A script's chargen call (73_wg_scripts.js): a menu to open, or something turned on or off. */
  script(fn){
    const M=this.M();
    const allow=/^enable(stats|inventory|magic|map)menu$/.exec(fn);
    if(allow){ M.allowed[allow[1]]=true; if(M.open) M.draw(); return; }
    const sw=/^(enable|disable)(?:player)?(jumping|fighting|magic|viewswitch|vanitymode|rest)$/.exec(fn);
    if(sw){ const what=sw[2]==='vanitymode'? 'vanity' : sw[2]; if(sw[1]==='enable') this.off.delete(what); else this.off.add(what); return; }
    const open={enablenamemenu:'name', enableracemenu:'race', enableclassmenu:'choice', enablebirthmenu:'birth', enablestatreviewmenu:'review'}[fn];
    if(open && typeof WgPlay==='object' && WgPlay.on) return this.open(open);
  },
  /** Opens a chargen menu (the records read first; scripts wait meanwhile, as in Menu Mode). */
  async open(name, fromReview){
    const M=this.M();
    this.menu=name;            // held from now, so the calling script sees MenuMode at once
    if(!M.D){
      // The name needs no record. The others say that they are coming: the scripts and the player wait for them.
      if(name==='name'){ this._review=!!fromReview; if(!this.c) this.c=this.fromActor(M.player()); M.close(); this.show(name); M.load(); return true; }
      M.dialog('chargen', '', wgEl('div', {style:'padding:4px 20px'}, 'Loading...'), 'min-width:120px');
    }
    if(!M.D && !await M.load()){ this.menu=null; M.undialog('chargen'); toast('This menu needs the load order\'s records, and none could be read', 'warn', 5000); return false; }
    if(this.menu!==name) return false;
    if(!this.c) this.c=this.fromActor(M.player());
    this._review=!!fromReview;
    M.close();
    this.show(name);
    return true;
  },
  /** A character not begun by `newGame` (a script opening a chargen menu later): what the player already is. */
  fromActor(A){
    A=A||{};
    return {name:A.name||'', race:String(A.race||'').toLowerCase(), female:A.sex==='f', head:A.head||'', hair:A.hair||'',
      cls:A.classDef||this.M().rec('classes', A.cls)||null, sign:String(A.sign||'').toLowerCase()};
  },
  show(name){
    const M=this.M();
    M.undialog('chargen');
    if(name!=='race') this.dropHead();
    this.menu=name;
    // The parts and sizes are the game's (cs-ghidra/archive/r58_menus.md 5).
    const [el, title, nodes]=this['ui_'+name](), at=[...document.querySelectorAll('[data-dlg="chargen"] .gm-pane')].map(p=>[p.dataset.el, p.scrollTop]);
    const d=M.dialog('chargen', title, wgEl('div', {'data-el':el, style:'display:flex;flex-direction:column;gap:4px'}, nodes), 'max-width:96vw;max-height:94vh');
    for(const x of d.body.querySelectorAll('.gm-pane .on')) if(x.scrollIntoView) x.scrollIntoView({block:'nearest'});
    for(const [k, top] of at){ const p=k && d.body.querySelector('[data-el="'+k+'"]'); if(p) p.scrollTop=top; }
    const first=d.body.querySelector('input, [data-first]'); if(first && first.focus) try{ first.focus(); }catch(_){}
  },
  close(){ this.menu=null; this._headAsk=null; this.dropHead(); this.hush(); this._review=false; this._quiz=null; if(typeof WgMenus==='object') WgMenus.undialog('chargen'); },
  /** Play entered again with a menu still to answer. */
  resume(){ if(!this.menu) return; if(this.M().D) this.show(this.menu); else this.open(this.menu, this._review); },
  /** After a menu's OK: back to the stat review it came from, else gone. */
  done(){ if(this._review){ this._review=false; this.show('review'); } else this.close(); },

  /* ---- the character on the player -------------------------------------------------------- */

  /** What has been chosen, written to the player: name, race and looks at once; the numbers when a class and a
   *  birthsign stand (the birthsign's OK is where the game computes, r50 3.2). */
  apply(numbers){
    const M=this.M(), c=this.c, A=M.player(); if(!A || !c) return null;
    const race=M.rec('races', c.race);
    if(c.name) A.name=c.name;
    if(race){ A.race=race.id; A.sex=c.female? 'f' : 'm'; A.head=c.head; A.hair=c.hair;
      A.move=A.move||{}; A.move.weight=+((race.wt||[])[c.female? 1 : 0])||0; }
    if(c.cls){ A.cls=c.cls.n||c.cls.id; A.classDef=c.cls; }
    const P=typeof WgPlay==='object' && WgPlay.session;
    if(P && P.plan) Object.assign(P.plan, {name:A.name, race:A.race||'', sex:c.female? 'f' : 'm', cls:A.cls||''});
    if(P && P.form) Object.assign(P.form, {name:A.name, race:A.race||'', sex:c.female? 'f' : 'm', cls:A.cls||''});
    if(!numbers || !c.sign) return A;
    const r=this.compute(c);
    A.sign=c.sign; A.level=1;
    A.attr=r.attr.slice(); A.pcSkills=r.skills.slice(); A.stat=null;
    A.max=[r.hp, r.mp, r.fp]; A.hp=r.hp; A.mp=r.mp; A.fp=r.fp;
    A.spells=new Set([...r.abilities, ...r.spells]);
    A.fight=A.fight||{}; A.fight.level=1; A.fight.str=r.attr[0]; A.fight.agi=r.attr[3]; A.fight.sheet=null;
    A.move=A.move||{}; A.move.speed=r.attr[4]; A.move.athletics=r.skills[8]; A.move.strength=r.attr[0];
    const skills={athletics:r.skills[8], acrobatics:r.skills[20], sneak:r.skills[19]};
    if(P && P.plan) Object.assign(P.plan, {attr:r.attr.slice(), pcSkills:r.skills.slice(), skills, vitals:{hp:r.hp, mp:r.mp, fp:r.fp}});
    if(P && P.form) Object.assign(P.form, {attr:r.attr.slice(), skills:r.skills.slice()}, skills);
    if(typeof WgScripts==='object' && WgScripts.state) WgScripts.state.pcLevel=1;
    if(typeof WgWalk==='object'){ Object.assign(WgWalk.st, {speed:r.attr[4], athletics:r.skills[8], acrobatics:r.skills[20]}); if(WgWalk.keep) WgWalk.keep(); }
    M.encumber(A);
    return A;
  },

  /* ---- the menus: each answers [element name, title, nodes] ------------------------------- */

  w(name, dflt){ return this.M().word(name, dflt); },
  button(el, text, run, attrs){
    const b=wgEl('button', Object.assign({'data-el':el}, attrs||{}), text);
    b.onclick=()=>run();
    return b;
  },
  bar(...buttons){ return wgEl('div', {class:'gm-end', style:'margin-top:4px'}, buttons); },
  /** A picture 256 x 128 in the game's thin frame (`Textures\<path>`), the frame hidden while there is none. */
  picture(el, path){
    const i=wgEl('img', {alt:'', width:256, height:128, style:'display:block'}), box=wgEl('div', {class:'gm-box', 'data-el':el, style:'width:max-content;height:max-content;visibility:hidden'}, i);
    if(path && typeof Engine==='object' && Engine.bytes) this.M().image('textures/'+path).then(u=>{ if(u){ i.src=u; box.style.visibility=''; } });
    return box;
  },
  /** A class's picture: the level-up one of its name, the Warrior's for a class with none. */
  classArt(cls){
    const box=this.picture('MenuChooseClass_description', ''), i=box.firstChild, M=this.M();
    if(typeof Engine==='object' && Engine.bytes) M.image('textures/levelup/'+String((cls && (cls.id||cls.n))||'').toLowerCase()+'.bmp').then(u=>u||M.image('textures/levelup/warrior.bmp')).then(u=>{ if(u){ i.src=u; box.style.visibility=''; } });
    return cls && cls.desc? M.tip(box, ()=>[cls.n||cls.id, cls.desc]) : box;
  },
  /** A list to choose one of: rows [{id, name}], the chosen one marked. */
  list(el, rows, chosen, pick, size){
    const box=wgEl('div', {class:'gm-pane', 'data-el':el, style:size||'width:170px;height:160px'});
    for(const r of rows){
      const it=wgEl('div', {class:'wg-pick'+(r.id===chosen? ' on' : ''), 'data-id':r.id, role:'button', tabindex:0}, r.name);
      it.onkeydown=e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); pick(r.id); } };
      it.onclick=()=>pick(r.id);
      box.appendChild(it);
    }
    return box;
  },
  /** Abilities, powers or spells as the birthsign menu lists them: the name, then each effect with its icon. */
  spellRows(ids){
    const M=this.M();
    return (ids||[]).map(id=>M.rec('spells', id)).filter(Boolean).map(sp=>wgEl('div', null, wgEl('div', {class:'gm-hd'}, sp.n||sp.id), (sp.fx||[]).map(e=>{
      const m=M.rec('effects', e[0]), i=M.icon(m && m.icon, ''); i.width=i.height=16;
      return wgEl('div', {style:'display:flex;gap:5px;margin:2px 4px'}, i, wgEl('span', null, M.effectText(e)));
    })));
  },

  ui_name(){
    const input=wgEl('input', {type:'text', 'data-el':'MenuName_NameSpace', maxlength:31, value:this.c.name, spellcheck:'false', style:'flex:1;min-width:0;border:0;margin:0 5px;outline:none'});
    const ok=()=>{
      const v=String(input.value||'').trim();
      if(!v){ this.M().say(this.w('sNotifyMessage37', 'You need to type in your name.')); return; }
      this.c.name=v; this.apply(false); this.done();
    };
    input.addEventListener('keydown', e=>{ if(e.key==='Enter') ok(); e.stopPropagation(); });
    return ['MenuName', this.w('sName', 'Name'), [wgEl('div', {class:'gm-box', style:'width:300px;height:30px;display:flex;align-items:center'}, input), this.bar(this.button('MenuName_OkNextbutton', this.w('sOK', 'OK'), ok))]];
  },

  /** The head in its frame, drawn by the Preview's renderer from the head's and the hair's own meshes (they share one
   *  origin, upright, the face toward -Y), and the slider that turns it. Without a renderer the chosen parts' names stand
   *  there. */
  turn:60,
  head(c){
    const cv=wgEl('canvas', {width:222, height:222, hidden:''}), names=wgEl('div', null, c.female? 'Female' : 'Male', wgEl('div', null, c.head), wgEl('div', null, c.hair));
    const slide=wgEl('input', {type:'range', 'data-el':'MenuRaceSex_Slider', min:0, max:100, step:2, value:this.turn, 'aria-label':'Turn the head'});
    slide.oninput=()=>{ this.turn=+slide.value; this.drawHead(cv); };
    const arrow=(cls, by, text)=>{ const b=wgEl('button', {class:'gm-arrow '+cls, 'aria-label':text}, by<0? '<' : '>'); b.onclick=()=>{ slide.value=this.turn+by; slide.oninput(); }; return b; };
    this.headMesh(cv, names, c);
    return [wgEl('div', {class:'gm-box', 'data-el':'MenuRaceSex_Head', style:'width:240px;height:230px;margin:4px;display:flex;align-items:center;justify-content:center;text-align:center;overflow-wrap:anywhere'}, cv, names),
      wgEl('div', {class:'gm-slide', style:'margin:4px'}, arrow('l', -2, 'Turn left'), slide, arrow('r', 2, 'Turn right'))];
  },
  dropHead(){ const h=this._head; this._head=null; if(h && typeof App==='object' && App.R===h.R) h.R.thumbEnd(h.h); },
  async headMesh(cv, names, c){
    const ask=this._headAsk={}, M=this.M(), R=typeof App==='object' && App.R;
    if(!R || !R.thumbBegin || typeof loadMeshes!=='function') return;
    const path=id=>{ const m=(M.rec('heads', id)||{}).model; return m? {path:/^meshes[\\/]/i.test(m)? m : 'Meshes\\'+m, still:true} : null; };
    const want=[path(c.head), path(c.hair)]; if(!want[0]) return;
    let got; try{ got=await loadMeshes(want.filter(Boolean)); }catch(_){ return; }
    if(this._headAsk!==ask || App.R!==R || !cv.isConnected) return;
    const parts=got.map(m=>(m && !m.err && m.parts)||[]); if(!parts[0].length) return;
    this.dropHead();
    const h=R.thumbBegin(parts.flat()); if(!h) return;
    Object.assign(h, this.headFrame(parts[0], parts[1]||[]));
    this._head={h, R};
    if(this.drawHead(cv)){ cv.hidden=false; names.hidden=true; }
  },
  /** Where the head's picture looks and how much it holds ({c, rz, rxy}), from the parts as they are drawn: the whole
   *  head and its hair, however it is turned; of hair longer than the head, half a head's height below the chin. */
  headFrame(head, hair){
    const box=ps=>{ const lo=[Infinity, Infinity, Infinity], hi=[-Infinity, -Infinity, -Infinity];
      for(const p of ps) for(let i=0; i<p.pos.length; i++){ const k=i%3, v=p.pos[i]; if(v<lo[k]) lo[k]=v; if(v>hi[k]) hi[k]=v; }
      return [lo, hi]; };
    const [lo, hi]=box(head), all=[...head, ...hair], [lo2, hi2]=box(all), tall=hi[2]-lo[2];
    const z0=Math.max(lo2[2], lo[2]-tall/2), z1=hi2[2], c=[(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, (z0+z1)/2];
    let r=0;
    for(const p of all) for(let i=0; i<p.pos.length; i+=3) if(p.pos[i+2]>=z0) r=Math.max(r, Math.hypot(p.pos[i]-c[0], p.pos[i+1]-c[1]));
    return {c, rz:(z1-z0)/2, rxy:r};
  },
  drawHead(cv){
    const h=this._head; if(!h || App.R!==h.R) return false;
    try{
      const p=h.R.thumbDraw(h.h, -Math.PI/2+(this.turn-50)/50*Math.PI, cv.width, {el:0}); if(!p) return false;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.data.buffer, p.data.byteOffset||0, p.w*p.h*4), p.w, p.h), 0, 0);
      return true;
    }catch(_){ return false; }
  },
  ui_race(){
    const M=this.M(), c=this.c, races=this.races(M.D);
    if(!races.some(r=>r.id.toLowerCase()===c.race) && races[0]) c.race=races[0].id.toLowerCase();
    const race=M.rec('races', c.race)||{};
    const heads=this.parts(M.D, c.race, c.female, 0), hairs=this.parts(M.D, c.race, c.female, 1);
    if(!heads.includes(c.head)) c.head=heads[0]||'';
    if(!hairs.includes(c.hair)) c.hair=hairs[0]||'';
    const again=()=>{ this.show('race'); this.apply(false); };
    const step=(list, key, by)=>()=>{ if(list.length) c[key]=list[(list.indexOf(c[key])+by+list.length)%list.length]; again(); };
    const flip=()=>{ c.female=!c.female; again(); };
    const sex=this.w('sRaceMenu2', 'Change Sex'), face=this.w('sRaceMenu3', 'Change Face'), hair=this.w('sRaceMenu4', 'Change Hair');
    // Each row: an arrow, the words, an arrow; what is chosen now is their tooltip.
    const row=(name, text, now, back, forward)=>wgEl('div', {style:'display:flex;align-items:center'},
      this.button('MenuRaceSex_Change'+name+'buttonBack', '<', back, {class:'gm-arrow l', 'aria-label':text+' (back)', style:'margin:4px'}),
      wgEl('div', {class:'gm-hd', title:now, style:'flex:1;text-align:center'}, text),
      this.button('MenuRaceSex_Change'+name+'buttonForward', '>', forward, {class:'gm-arrow r', 'aria-label':text, style:'margin:4px'}));
    return ['MenuRaceSex', '', [
      wgEl('div', {style:'display:flex;gap:4px;flex-wrap:wrap'},
        wgEl('div', {style:'width:248px'}, wgEl('div', {class:'gm-hd', style:'margin:4px'}, this.w('sRaceMenu1', 'Appearance')),
          this.head(c),
          row('Sex', sex, c.female? 'Female' : 'Male', flip, flip),
          row('Face', face, c.head, step(heads, 'head', -1), step(heads, 'head', 1)),
          row('Hair', hair, c.hair, step(hairs, 'hair', -1), step(hairs, 'hair', 1))),
        wgEl('div', {style:'width:330px'}, wgEl('div', {class:'gm-hd', style:'margin:4px'}, this.w('sRaceMenu5', 'Race')),
          wgEl('div', {style:'display:flex;gap:8px'},
            this.list('MenuRaceSex_RaceList', races.map(r=>({id:r.id.toLowerCase(), name:r.n||r.id})), c.race, id=>{ c.race=id; again(); }, 'width:146px;height:160px;margin:4px 0 4px 8px'),
            wgEl('div', {'data-el':'MenuRaceSex_Skills', style:'width:160px;margin-top:4px'}, wgEl('div', {class:'gm-hd'}, this.w('sBonusSkillTitle', 'Skill Bonus')),
              ((race.skills)||[]).filter(([, b])=>b).map(([s, b])=>M.row(M.skillName(s), b, null, ()=>{ const r=M.rec('skills', String(s)); return r? [M.skillName(s), r.desc||''] : null; })))),
          wgEl('div', {'data-el':'MenuRaceSex_Specials', style:'margin:10px 4px 4px;min-height:120px'}, wgEl('div', {class:'gm-hd'}, this.w('sRaceMenu7', 'Specials')),
            (race.spells||[]).map(id=>M.rec('spells', id)).filter(Boolean).map(sp=>M.tip(wgEl('div', null, sp.n||sp.id), ()=>[sp.n||sp.id].concat((sp.fx||[]).map(e=>M.effectText(e)))))))),
      this.bar(this._review? this.button('MenuRaceSex_Backbutton', this.w('sBack', 'Back'), ()=>this.done()) : null,
        this.button('MenuRaceSex_Okbutton', this.w('sOK', 'OK'), ()=>{ this.apply(this._review); this.done(); }))]];
  },

  ui_choice(){
    const go=(el, key, dflt, run)=>this.button(el, this.w(key, dflt), run, {style:'padding:0 8px 3px;margin:0 auto'});
    return ['MenuClassChoice', '', [
      go('MenuClassChoice_Questionbutton', 'sClassChoiceMenu1', 'Answer questions', ()=>this.startQuiz()),
      go('MenuClassChoice_PickClassbutton', 'sClassChoiceMenu2', 'Pick from the class list', ()=>this.show('pick')),
      go('MenuClassChoice_CreateClassbutton', 'sClassChoiceMenu3', 'Create a custom class', ()=>this.show('create')),
      this._review? this.bar(this.button('MenuClassChoice_Backbutton', this.w('sBack', 'Back'), ()=>this.done())) : null]];
  },

  /** The install's Morrowind.ini questions, in the game's own code page. */
  async readQuiz(){
    try{ const b=await VFS.read('Morrowind.ini'); return b? this.parseQuiz(new TextDecoder('windows-1252').decode(b)) : null; }catch(_){ return null; }
  },
  async startQuiz(){
    const questions=await this.readQuiz();
    if(!questions){ this.M().say('The class questions are in Morrowind.ini, and none could be read there.'); return false; }
    this._quiz={questions, at:0, points:[0, 0, 0], order:null};
    this.show('quiz');
    return true;
  },
  /** One of the six orders a question shows its answers in. */
  ORDERS:[[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]],
  ui_quiz(){
    const Q=this._quiz, q=Q.questions[Q.at];
    const order=this.ORDERS[Math.floor(Math.random()*6)%6];
    this.voice(q.sound);
    const names=['MenuQuestionAnswer_answerone', 'MenuQuestionAnswer_answertwo', 'MenuQuestionAnswer_answerthree'];
    return ['MenuQuestionAnswer', '', [
      wgEl('div', {class:'gm-box', style:'margin:4px'}, wgEl('div', {'data-el':'MenuQuestionAnswer_question', style:'width:500px;max-width:80vw;text-align:center;white-space:pre-wrap;margin:4px'}, q.q)),
      wgEl('div', {style:'width:424px;max-width:80vw;margin:8px auto 4px;display:flex;flex-direction:column;gap:8px'},
        order.map((k, i)=>this.button(names[i], q.answers[k], ()=>this.answer(k), {'data-answer':k, style:'width:400px;max-width:100%;white-space:normal;text-align:left;padding:0 8px 3px'})))]];
  },
  answer(k){
    const Q=this._quiz; if(!Q) return;
    Q.points[k]++; Q.at++;
    if(Q.at<Q.questions.length){ this.show('quiz'); return; }
    const cls=this.classNamed(this.quizClass(...Q.points));
    this._quiz=null; this.hush();   // the last question's line stops with the quiz
    if(!cls){ this.M().say('The load order has no class for that result.'); this.show('choice'); return; }
    this._result=cls;
    this.show('result');
  },
  /** A question's spoken line (`Sound`, under Data Files\Sound). */
  async voice(path){
    this.hush();
    if(!path || typeof Audio!=='function' || typeof VFS!=='object') return;
    try{
      const b=await VFS.read('sound/'+String(path).replace(/\\/g, '/'));
      if(!b || this.menu!=='quiz') return;
      const url=URL.createObjectURL(new Blob([b], {type:/\.mp3$/i.test(path)? 'audio/mpeg' : 'audio/wav'}));
      this._voice=new Audio(url);
      const p=this._voice.play(); if(p && p.catch) p.catch(()=>{});
    }catch(_){}
  },
  hush(){ if(this._voice){ try{ this._voice.pause(); }catch(_){} this._voice=null; } },

  /** A class in the game's three columns, 155 wide: what it favors, its major skills, its minor ones. */
  classFacts(cls){
    const M=this.M(); if(!cls) return null;
    const spec=['Combat', 'Magic', 'Stealth'][cls.spec]||'';
    const col=(el, kids)=>wgEl('div', {'data-el':el, style:'width:155px;margin:4px'}, kids), head=(k, d)=>wgEl('div', {class:'gm-hd'}, this.w(k, d));
    const skills=ids=>(ids||[]).map(i=>M.tip(wgEl('div', null, M.skillName(i)), ()=>{ const r=M.rec('skills', String(i)); return r? [M.skillName(i)+' ('+M.attrName(r.attr)+')', r.desc||''] : null; }));
    return wgEl('div', {style:'display:flex'},
      col('MenuChooseClass_Favorite', [head('sChooseClassMenu1', 'Specialization:'), wgEl('div', null, this.w('sSpecialization'+spec, spec)),
        wgEl('div', {class:'gm-hd', style:'margin-top:5px'}, this.w('sChooseClassMenu2', 'Favorite Attributes:')), (cls.fav||[]).map(i=>wgEl('div', null, M.attrName(i)))]),
      col('MenuChooseClass_Major', [head('sSkillClassMajor', 'Major Skills'), skills(cls.major)]), col('MenuChooseClass_Minor', [head('sSkillClassMinor', 'Minor Skills'), skills(cls.minor)]));
  },
  ui_result(){
    const cls=this._result;
    return ['MenuClassMessage', '', [
      wgEl('div', {style:'width:310px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center'}, this.classArt(cls),
        wgEl('div', {'data-el':'MenuClassMessage_class_text'}, this.w('sMessageQuestionAnswer1', 'Your class:')),
        wgEl('div', {'data-el':'MenuClassMessage_class'}, cls.n||cls.id), wgEl('div', null, cls.desc||'')),
      this.bar(this.button('MenuClassMessage_cancel_button', this.w('sCancel', 'Cancel'), ()=>this.show('choice')),
        this.button('MenuClassMessage_ok_button', this.w('sOK', 'OK'), ()=>this.takeClass(cls)))]];
  },
  takeClass(cls){ this.c.cls=cls; this.hush(); this.apply(this._review); this.done(); },

  ui_pick(){
    const M=this.M(), list=this.classes(M.D);
    if(!this._picked || !list.includes(this._picked)) this._picked=(this.c.cls && list.find(x=>x.id===this.c.cls.id))||list[0]||null;
    const cls=this._picked;
    return ['MenuChooseClass', '', [
      wgEl('div', {style:'display:flex;gap:8px;margin:4px'},
        this.list('MenuChooseClass_ClassScroll', list.map(x=>({id:x.id, name:x.n||x.id})), cls && cls.id, id=>{ this._picked=list.find(x=>x.id===id); this.show('pick'); }, 'width:190px;height:136px'),
        this.classArt(cls)),
      this.classFacts(cls),
      this.bar(this.button('MenuChooseClass_Backbutton', this.w('sBack', 'Back'), ()=>this.show('choice')),
        this.button('MenuChooseClass_Okbutton', this.w('sOK', 'OK'), ()=>{ if(cls) this.takeClass(cls); }))]];
  },

  /** The custom class's guards in the game's order, or '' when it may be made (r50 3.5, r52_misc 12). */
  customProblem(d){
    if(d.fav[0]===d.fav[1]) return this.w('sNotifyMessage25', 'Pick two different favorite attributes.');
    const ten=d.major.concat(d.minor);
    if(new Set(ten).size!==ten.length) return this.w('sNotifyMessage24', 'A skill may be picked once.');
    if(!(d.spec>=0)) return this.w('sNotifyMessage26', 'Pick a specialization.');
    if(!String(d.name).trim()) return 'The class needs a name.';
    return '';
  },
  ui_create(){
    const M=this.M();
    // The window opens filled in: a name, Combat, Strength and Intelligence, the first ten skills; it keeps what was
    // chosen after OK, so going back to it shows the choices (cs-ghidra/archive/r70_open_rows.md).
    // TODO(r70): the default name's text and its GMST (sCustomClassName is a guess), and which of the first ten skills
    // are major and which minor (0-4 major, 5-9 minor is a guess): read ui_buildCreateClassMenu 0x5b8d40.
    const d=this._custom||(this._custom={name:this.w('sCustomClassName', 'Custom Class'), spec:0, fav:[0, 1], major:[0, 1, 2, 3, 4], minor:[5, 6, 7, 8, 9], desc:''});
    // A pick already in another slot swaps the two slots, as the game does, in place of an error (r70).
    const pick=(lists, list, i, x)=>{
      if(list[i]===x) return;
      for(const L of lists){ const j=L.indexOf(x); if(j>=0 && !(L===list && j===i)) L[j]=list[i]; }
      list[i]=x;
      this.show('create');
    };
    const select=(el, options, value, set)=>{
      const s=wgEl('select', {'data-el':el}, options.map(([v, t])=>wgEl('option', Object.assign({value:v}, v===value? {selected:true} : {}), t)));
      s.onchange=()=>set(+s.value);
      return s;
    };
    const attrs=M.ATTR_NAMES.map((_, i)=>[i, M.attrName(i)]), skills=M.SKILL_IDS.map((_, i)=>[i, M.skillName(i)]);
    const specs=[[-1, this.w('sSpecialization', 'Specialization')]].concat(['Combat', 'Magic', 'Stealth'].map((n, i)=>[i, this.w('sSpecialization'+n, n)]));
    const five=['One', 'Two', 'Three', 'Four', 'Five'];
    const col=(head, el, list)=>wgEl('div', {style:'width:150px;margin:4px;display:flex;flex-direction:column;gap:3px'}, wgEl('div', {class:'wg-head'}, head),
      list.map((v, i)=>select(el+five[i], skills, v, x=>pick([d.major, d.minor], list, i, x))));
    const name=wgEl('input', {type:'text', 'data-el':'MenuCreateClass_Classname', maxlength:31, value:d.name, spellcheck:'false', style:'flex:1;min-width:0;border:0;outline:none'});
    name.oninput=()=>{ d.name=name.value; };
    const desc=wgEl('textarea', {'data-el':'MenuCreateClass_DescriptionButton', rows:3, placeholder:this.w('sCreateClassMenu1', 'Class Description')});
    desc.value=d.desc; desc.oninput=()=>{ d.desc=desc.value; };
    const ok=()=>{
      const why=this.customProblem(d); if(why){ M.say(why); return; }
      this.takeClass({id:d.name.trim(), n:d.name.trim(), spec:d.spec, fav:d.fav.slice(), major:d.major.slice(), minor:d.minor.slice(),
        desc:d.desc.trim()||this.w('sUserDefinedClass', 'User Defined Class'), playable:true});
    };
    return ['MenuCreateClass', '', [
      wgEl('div', {style:'display:flex;align-items:center'}, wgEl('span', {class:'gm-hd', style:'margin:4px'}, this.w('sName', 'Name')),
        wgEl('div', {class:'gm-box', style:'width:250px;height:30px;display:flex;align-items:center'}, name)),
      wgEl('div', {style:'display:flex;flex-wrap:wrap'},
        wgEl('div', {style:'width:150px;margin:4px;display:flex;flex-direction:column;gap:3px'},
          wgEl('div', {class:'wg-head'}, this.w('sChooseClassMenu1', 'Specialization:')), select('MenuCreateClass_Special', specs, d.spec, v=>{ d.spec=v; }),
          wgEl('div', {class:'wg-head'}, this.w('sChooseClassMenu2', 'Favorite Attributes:')),
          select('MenuCreateClass_AttributeOne', attrs, d.fav[0], v=>pick([d.fav], d.fav, 0, v)), select('MenuCreateClass_AttributeTwo', attrs, d.fav[1], v=>pick([d.fav], d.fav, 1, v))),
        col(this.w('sSkillClassMajor', 'Major Skills'), 'MenuCreateClass_MajorSkill', d.major),
        col(this.w('sSkillClassMinor', 'Minor Skills'), 'MenuCreateClass_MinorSkill', d.minor)),
      desc,
      this.bar(this.button('MenuCreateClass_Backbutton', this.w('sBack', 'Back'), ()=>this.show('choice')),
        this.button('MenuCreateClass_Okbutton', this.w('sOK', 'OK'), ok))]];
  },

  ui_birth(){
    const M=this.M(), c=this.c, signs=this.signs(M.D);
    if(!signs.some(s=>s.id.toLowerCase()===c.sign) && signs[0]) c.sign=signs[0].id.toLowerCase();
    const sign=M.rec('signs', c.sign)||{};
    const of=types=>(sign.spells||[]).filter(id=>{ const sp=M.rec('spells', id); return sp && types.includes(sp.type); });
    const part=(el, list)=>wgEl('div', {'data-el':el}, list);
    const art=this.picture('MenuBirthSign_DescriptionLayout', sign.tex||'');
    if(sign.desc) M.tip(art, ()=>[sign.n||'', sign.desc]);
    return ['MenuBirthSign', '', [
      wgEl('div', {style:'display:flex;gap:6px'},
        this.list('MenuBirthSign_BirthSignScroll', signs.map(s=>({id:s.id.toLowerCase(), name:s.n||s.id})), c.sign, id=>{ c.sign=id; this.show('birth'); }, 'width:195px;height:136px'), art),
      wgEl('div', {class:'gm-sb', 'data-el':'MenuBirthSign_Description', style:'width:465px;max-width:90vw;height:180px;overflow:auto'},
        part('MenuBirthSign_Abilities', this.spellRows(of([1]))), part('MenuBirthSign_Spells', this.spellRows(of([0]))), part('MenuBirthSign_Powers', this.spellRows(of([5])))),
      this.bar(this._review? this.button('MenuBirthSign_Backbutton', this.w('sBack', 'Back'), ()=>this.done()) : null,
        this.button('MenuBirthSign_Okbutton', this.w('sOK', 'OK'), ()=>{ this.apply(true); this.done(); }))]];
  },

  ui_review(){
    const M=this.M(), c=this.c, A=this.apply(true)||M.player();
    const race=M.rec('races', c.race), sign=M.rec('signs', c.sign);
    // Four buttons with what each chose at the right, the bars, the attributes; the skills and spells in a pane (cs-ghidra/archive/r58_menus.md 5).
    const pick=(el, label, value, menu)=>wgEl('div', {class:'gm-row'}, this.button(el, label, ()=>{ this._review=true; this.show(menu); }), wgEl('span', null, value||'-'));
    const skills=(A && A.pcSkills)||[], cls=c.cls||{}, taken=new Set([...(cls.major||[]), ...(cls.minor||[])]), max=(A && A.max)||[0, 0, 0];
    const box=(...kids)=>wgEl('div', {class:'gm-box', style:'flex:none'}, kids), list=[];
    const group=(el, head, rows)=>{ if(list.length) list.push(WgLook.divider()); list.push(wgEl('div', {'data-el':el}, wgEl('div', {class:'wg-head'}, head), wgEl('div', {class:'wg-in'}, rows))); };
    const of=ids=>ids.map(i=>M.row(M.skillName(i), Math.floor(skills[i]||0), 'MenuStatReview_skill', ()=>{ const r=M.rec('skills', String(i)); return r? [M.skillName(i)+' ('+M.attrName(r.attr)+')', r.desc||''] : null; }));
    const spells=types=>[...((A && A.spells)||[])].map(id=>M.rec('spells', id)).filter(sp=>sp && types.includes(sp.type)).map(sp=>M.tip(wgEl('div', null, sp.n||sp.id), ()=>[sp.n||sp.id].concat((sp.fx||[]).map(e=>M.effectText(e)))));
    group('MenuStatReview_major_layout', this.w('sSkillClassMajor', 'Major Skills'), of(cls.major||[]));
    group('MenuStatReview_minor_layout', this.w('sSkillClassMinor', 'Minor Skills'), of(cls.minor||[]));
    group('MenuStatReview_misc_layout', this.w('sSkillClassMisc', 'Misc. Skills'), of(M.SKILL_IDS.map((_, i)=>i).filter(i=>!taken.has(i))));
    for(const [k, d, types] of [['sTypeAbility', 'Abilities', [1]], ['sTypePower', 'Powers', [5]], ['sTypeSpell', 'Spells', [0]]]){ const l=spells(types); if(l.length) group('MenuStatReview_spellslayout', this.w(k, d), l); }
    return ['MenuStatReview', '', [
      wgEl('div', {style:'display:flex;gap:4px;height:min(368px,74vh)'},
        wgEl('div', {class:'gm-sb', 'data-el':'MenuStatReview_left_main', style:'width:262px;overflow:hidden auto;display:flex;flex-direction:column;gap:8px;padding:4px;box-sizing:border-box'},
          box(pick('MenuStatReview_name', this.w('sName', 'Name'), c.name, 'name'), pick('MenuStatReview_race', this.w('sRace', 'Race'), race && (race.n||race.id), 'race'),
            pick('MenuStatReview_class', this.w('sClass', 'Class'), cls.n||cls.id, 'choice'), pick('MenuStatReview_birth', this.w('sBirthSign', 'Sign'), sign && (sign.n||sign.id), 'birth')),
          box(M.bar(this.w('sHealth', 'Health'), max[0], max[0], 'health', 'MenuStatReview_health_layout'), M.bar(this.w('sMagic', 'Magicka'), max[1], max[1], 'magic', 'MenuStatReview_magica_layout'),
            M.bar(this.w('sFatigue', 'Fatigue'), max[2], max[2], 'fatigue', 'MenuStatReview_fatigue_layout')),
          box(M.ATTR_NAMES.map((n, i)=>M.row(M.attrName(i), Math.floor(M.attr(A, i)), 'MenuStatReview_attribute_'+n.toLowerCase())))),
        wgEl('div', {class:'gm-pane', 'data-el':'MenuStatReview_scroll_pane', style:'width:262px;margin:4px'}, list)),
      this.bar(this.button('MenuStatReview_Okbutton', this.w('sOK', 'OK'), ()=>this.close()))]];
  },
};
