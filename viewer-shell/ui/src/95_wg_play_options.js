/* =====================================================================================
   Wraithguard: Play's Options window and console (PLAY_PLAN.md P4).

   - The main menu (MenuOptions): Esc with nothing up opens it, as the game's Esc does (Static 2026-12-25: "I meant for it to
     open the menu the original game is mapped to"); Shift+Esc lets the mouse go and shows the Preview's interface (95_wg_play.js, Static 2026-12-24 and 12-25), so a
     plain Esc is the game's and the mouse stays the game's mouse. Its buttons are the game's (cs-ghidra/r47_ida_names.tsv,
     `UIId_MenuOptions_*` 0x5faa60..0x5fab20): Return, New (a new game, asked first, after a clean end of the session: 95_wg_play_save.js
     `wipe`), Save and Load (the save and load lists of 95_wg_play_save.js), Options (the window below, which goes back to this menu), Credits (`mw_credits.bik`, as
     `ui_MenuOptions_CreditsButton_onClick` 0x5fd740 plays it) and Exit (leaves Play, asked first). The buttons' order, their
     words, the two questions and the install's button pictures (`menu_<name>_idle.dds`, `_over`) are guesses (TODO.md).
   - Options: from the main menu's Options. The sound sliders are the Preview's own three (master, effects, music), the difficulty is the
     fight's (95_wg_play_fight.js), Always Run the one its key turns, Subtitles Morrowind.ini's [General] Subtitles for the
     session; the "all topics" switch and the videos' switch are Wraithguard's own. The world holds while it is up.
     The window's parts and words are a guess after OpenMW's settings window (the game's MenuPrefs builder is not read).
   - Console: the key left of 1 (scan code 0x29, one of the three fixed keys, cs-ghidra/archive/r50_ui.md 5) shows or hides
     it. A line runs as a one-line script (73_wg_scripts.js), with the object clicked in the view as its reference, as the
     game's console takes the picked one; `player->` and any id work as in a script. A function that answers a value
     prints it. Of the console-only commands Play runs coc, coe, tgm, tcl, tai, ra, tm, sv, help and qqq (`COMMANDS`, after
     OpenMW's); the rest say they are not run yet.
   - Neither opens over a load screen, a video, the death panel or a message box.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayOptions={
  /* ---- what may open ------------------------------------------------------------------------- */

  /** Whether a window of this file is up, so the world holds (95_wg_play_menus.js `holds`). */
  holds(){ return !!this._con; },
  /** Whether the player may open one now: Play running, nothing else in the way. */
  free(){
    const P=typeof WgPlay==='object'? WgPlay : null, M=typeof WgMenus==='object'? WgMenus : null;
    if(!P || !P.on || !(P.session && P.session.started)) return false;
    if(P.loadingScreen && P.loadingScreen()) return false;
    if(M && M.blocked && M.blocked()) return false;
    if(typeof WgTalk==='object' && WgTalk.open) return false;
    if(typeof WgChargen==='object' && WgChargen.menu) return false;
    return true;
  },

  /* ---- Options -------------------------------------------------------------------------------- */

  word(k, d){ return typeof WgMenus==='object' && WgMenus.word? WgMenus.word(k, d) : d; },
  shown(){ return !!(typeof WgMenus==='object' && WgMenus._dlg && WgMenus._dlg.some(x=>x.name==='MenuPrefs')); },
  /** The Preview's sound sliders (11_events.js): {id: [slider, value 0 to 100]}. A slider moved here moves the Preview's. */
  SOUND:[['master', '#p_sndvol', 'sMaster', 'Master'], ['effects', '#p_sndfx', 'sEffects', 'Effects'], ['music', '#p_musvol', 'sMusic', 'Music']],
  volume(which){
    const s=this.SOUND.find(x=>x[0]===which), el=s && document.querySelector(s[1]);
    if(el) return +el.value||0;
    const P=typeof WgSound==='object' && WgSound.place, v=P && (which==='master'? P.vol : which==='effects'? P.fxVol : P.musVol);
    return v==null? 100 : Math.round(v*100);
  },
  setVolume(which, v){
    v=Math.max(0, Math.min(100, Math.round(+v||0)));
    const s=this.SOUND.find(x=>x[0]===which); if(!s) return false;
    const el=document.querySelector(s[1]);
    if(el){ el.value=String(v); el.dispatchEvent(new Event('input')); return true; }
    if(typeof WgSound!=='object') return false;
    if(which==='master') WgSound.placeVolume(v/100); else if(which==='effects') WgSound.placeEffects(v/100); else WgSound.placeMusicVolume(v/100);
    return true;
  },
  /** Voice and Footsteps, the game's two other sound sliders (MenuAudio's five: Master, Voice, Effects, Footsteps, Music):
   *  Play's own, 0 to 100. Voice scales every spoken line (73_wg_scripts.js `voice`), kept in the browser; Footsteps is the
   *  walking body's steps volume (71_wg_walk.js `footVol`, its panel's slider too). GUESS: the order of the rows and their
   *  GMST words (sVoice, sFootsteps) after OpenMW's; the game's MenuAudio builder is not read (TODO.md). */
  voiceVolume(){ let v=100; try{ const x=localStorage.getItem('wgPlayVoiceVol'); if(x!=null && x!=='') v=+x; }catch(_){} return Math.max(0, Math.min(100, Math.round(isFinite(v)? v : 100))); },
  OWN_SOUND:['voice', 'footsteps'],
  ownVolume(k){
    if(k==='voice') return this.voiceVolume();
    const W=typeof WgWalk==='object' && WgWalk.st; return W? Math.max(0, Math.min(100, Math.round(+W.footVol||0))) : 0;
  },
  setOwnVolume(k, v){
    v=Math.max(0, Math.min(100, Math.round(+v||0)));
    if(k==='voice'){ try{ localStorage.setItem('wgPlayVoiceVol', String(v)); }catch(_){ return false; } return true; }
    if(typeof WgWalk!=='object' || !WgWalk.st) return false;
    WgWalk.st.footVol=v; if(WgWalk.keep) WgWalk.keep(); if(WgWalk.draw && WgWalk._el && !WgWalk._el.hidden) WgWalk.draw();
    return true;
  },
  /** The window's settings, as {id: value}: what the rows show and change. */
  values(){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    const out={};
    for(const [k] of this.SOUND) out[k]=this.volume(k);
    for(const k of this.OWN_SOUND) out[k]=this.ownVolume(k);
    out.difficulty=F? F.difficulty() : 0;
    out.alwaysRun=!!(P && P._alwaysRun);
    out.bestAttack=!!(F && F.bestAttack && F.bestAttack());
    out.subtitles=!!(T && T.subtitles && T.subtitles());
    out.allTopics=!!(T && T.allTopics && T.allTopics());
    out.videos=!!(P && P.videosOn && P.videosOn());
    return out;
  },
  /** One setting changed: true when it took. */
  set(k, v){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    if(this.SOUND.some(x=>x[0]===k)) return this.setVolume(k, v);
    if(this.OWN_SOUND.includes(k)) return this.setOwnVolume(k, v);
    if(k==='difficulty'){ if(!F) return false; F.setDifficulty(Math.max(-100, Math.min(100, +v||0))); return true; }
    if(k==='bestAttack'){ if(!F || !F.setBestAttack) return false; F.setBestAttack(!!v); return true; }
    if(k==='alwaysRun'){ if(!P) return false; P._alwaysRun=!!v; if(P._held) P._held.alwaysRun=!!v; return true; }
    if(k==='subtitles'){ if(!T) return false; T._subs=!!v; return true; }
    if(k==='allTopics'){ try{ localStorage.setItem('wgTalkAllTopics', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='videos'){ try{ localStorage.setItem('wgPlayVideos', v? '1' : '0'); }catch(_){ return false; } return true; }
    return false;
  },
  show(){
    const M=typeof WgMenus==='object'? WgMenus : null;
    if(!M || this.shown() || !this.free()) return false;
    const W=(k, d)=>this.word(k, d), v=this.values();
    const slider=(k, label, min, max)=>{
      const out=wgEl('span', {class:'wg-val', style:'min-width:3em;text-align:right'}, String(v[k]));
      const s=wgEl('input', {type:'range', 'data-opt':k, min, max, step:1, value:v[k], style:'flex:1'});
      s.oninput=()=>{ this.set(k, s.value); out.textContent=String(this.values()[k]); };
      return wgEl('div', {class:'wg-row', 'data-el':'MenuPrefs_'+k, style:'align-items:center;margin:3px 0'}, wgEl('span', {style:'min-width:7em'}, label), s, out);
    };
    const check=(k, label, title)=>{
      const c=wgEl('input', {type:'checkbox', 'data-opt':k, checked:!!v[k]});
      c.onchange=()=>this.set(k, c.checked);
      return wgEl('label', {'data-el':'MenuPrefs_'+k, title:title||'', style:'display:flex;align-items:center;gap:6px;margin:3px 0;cursor:pointer'}, c, label);
    };
    const ret=wgEl('button', {'data-el':'MenuPrefs_return'}, W('sReturn', 'Return'));
    ret.onclick=()=>this.close(true);
    M.dialog('MenuPrefs', W('sOptions', 'Options'), [
      wgEl('div', {class:'wg-head', style:'margin:2px 0'}, W('sAudio', 'Audio')),
      [['master', 'sMaster', 'Master'], ['voice', 'sVoice', 'Voice'], ['effects', 'sEffects', 'Effects'], ['footsteps', 'sFootsteps', 'Footsteps'], ['music', 'sMusic', 'Music']]
        .map(([k, w, d])=>slider(k, W(w, d), 0, 100)),
      wgEl('div', {class:'wg-head', style:'margin:8px 0 2px'}, W('sPrefs', 'Preferences')),
      slider('difficulty', W('sDifficulty', 'Difficulty'), -100, 100),
      check('alwaysRun', W('sAlwaysRun', 'Always Run')),
      check('bestAttack', W('sBestAttack', 'Always Use Best Attack'), 'A weapon swings its strongest attack whatever the movement held'),
      check('subtitles', W('sSubtitles', 'Subtitles'), 'Morrowind.ini\'s [General] Subtitles, for this session (the file is only read)'),
      wgEl('div', {class:'wg-head', style:'margin:8px 0 2px'}, 'Wraithguard'),
      check('allTopics', 'All topics in dialogue', 'Not the game\'s rule: the game lists only the topics the player has learned'),
      check('videos', 'The logos and the intro', 'Whether Play plays the logos on entering and the intro on a new game'),
      wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:10px'}, ret)],
      'min-width:340px;max-width:min(92vw,460px);max-height:86vh');
    return true;
  },
  /** Options shut; `back`: its Return or Esc, which goes back to the main menu when it was opened from there. */
  close(back){
    if(!this.shown()) return false;
    WgMenus.undialog('MenuPrefs');
    const main=this._fromMain; this._fromMain=false;
    if(back && main && this.main()) return true;
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    if(typeof WgTalk==='object' && WgTalk.open && WgTalk.draw) WgTalk.draw();
    return true;
  },

  /* ---- the main menu (MenuOptions) --------------------------------------------------------------- */

  /** The buttons, top to bottom: [id, word]. The order and the English words are a guess (TODO.md "Play's menus"). */
  MAIN:[['return', 'Return'], ['new', 'New'], ['save', 'Save'], ['load', 'Load'], ['options', 'Options'], ['credits', 'Credits'], ['exit', 'Exit']],
  _fromMain:false,      // Options was opened from the main menu: its Return goes back to it
  mainShown(){ return !!(typeof WgMenus==='object' && WgMenus._dlg && WgMenus._dlg.some(x=>x.name==='MenuOptions')); },
  askShown(){ return !!(typeof WgMenus==='object' && WgMenus._dlg && WgMenus._dlg.some(x=>x.name==='MenuOptions_ask')); },
  /** Why a button cannot be used now, or '' when it can. */
  mainOff(k){
    const Sv=typeof WgPlaySave==='object'? WgPlaySave : null;
    if(k==='save' || k==='load'){
      if(!Sv) return 'Play keeps no saves here';
      if(k==='save'){ const why=Sv.whyNot(); return why? 'You cannot save now ('+why+')' : ''; }
    }
    if(k==='new' && !(typeof WgChargen==='object' && WgChargen.newGame)) return 'A new game needs character creation, which is not loaded';
    return '';
  },
  /** The main menu up: true when it opened. */
  main(){
    const M=typeof WgMenus==='object'? WgMenus : null;
    if(!M || this.mainShown() || this.shown() || !this.free()) return false;
    const col=wgEl('div', {style:'display:flex;flex-direction:column;align-items:stretch;gap:4px;min-width:180px'});
    for(const [k, w] of this.MAIN){
      const off=this.mainOff(k);
      const b=wgEl('button', {'data-el':'MenuOptions_'+k, 'data-main':k, title:off, disabled:off? '' : null, style:'min-height:2em'}, w);
      if(off) b.disabled=true;
      b.onclick=()=>this.mainPick(k);
      this.mainArt(b, k);
      col.appendChild(b);
    }
    M.dialog('MenuOptions', '', [col], 'min-width:200px;max-width:min(92vw,300px)');
    return true;
  },
  /** The install's picture for a button, when it has one (a guess at the game's names, TODO.md): the word until then. */
  mainArt(b, k){
    const P=typeof WgPlay==='object'? WgPlay : null; if(!P || !P.art || typeof Engine!=='object' || !Engine.bytes) return;
    Promise.all(['idle', 'over'].map(s=>Promise.resolve(P.art('textures/menu_'+k+'_'+s+'.dds')).catch(()=>null))).then(([idle, over])=>{
      if(!idle || !b.isConnected) return;
      const img=wgEl('img', {src:idle, alt:b.textContent, style:'display:block;margin:auto;max-height:2em'});
      if(over){ b.onpointerenter=()=>{ img.src=over; }; b.onpointerleave=()=>{ img.src=idle; }; }
      wgSet(b, img);
    });
  },
  closeMain(){
    if(typeof WgMenus!=='object') return false;
    const was=this.mainShown() || this.askShown();
    WgMenus.undialog('MenuOptions_ask'); WgMenus.undialog('MenuOptions');
    if(was && typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    return was;
  },
  /* ---- the first main menu, before a game (`ui_mainMenu` 0x5fc540) ------------------------------- */

  /** Its buttons: the game's with no game going (Return and Save have nothing to act on), then Wraithguard's Start, the
   *  start form. Which buttons the game shows with no game is a guess (TODO.md "Play's menus"). */
  TITLE:[['new', 'New'], ['load', 'Load'], ['start', 'Start'], ['credits', 'Credits'], ['exit', 'Exit']],
  _title:null,          // the first main menu's element while it is up
  titleShown(){ return !!(this._title && this._title.isConnected); },
  /** Why a first-menu button cannot be used now, or ''. */
  titleOff(k){
    if(k==='load' && typeof WgPlaySave!=='object') return 'Play keeps no saves here';
    if(k==='new' && !(typeof WgChargen==='object' && WgChargen.newGame)) return 'A new game needs character creation, which is not loaded';
    if(k==='credits' && typeof WgVideo!=='object') return 'The videos are not loaded';
    return '';
  },
  /** The game's main menu as it first opens, after the logos: the static `Textures\menu_morrowind.tga` fills the window
   *  behind the buttons (cs-ghidra/ui_menus_and_video.md 12.5, settled). Black when the install has none. True when up. */
  title(){
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(!P || !P.on || this.titleShown()) return false;
    const back=wgEl('div', {id:'wgPlayTitle', 'data-el':'MenuOptions', style:'position:fixed;inset:0;z-index:60;background:#000;display:flex;align-items:flex-end;justify-content:center'});
    const img=wgEl('img', {alt:'', style:'position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:none'});
    back.appendChild(img);
    if(P.art) (async()=>{
      for(const f of ['textures/menu_morrowind.tga', 'textures/menu_morrowind.dds']){
        const u=await Promise.resolve(P.art(f)).catch(()=>null);
        if(u){ if(back.isConnected){ img.src=u; img.style.display='block'; } return; }
      }
    })();
    const col=wgEl('div', {style:'position:relative;display:flex;flex-direction:column;gap:4px;min-width:180px;margin-bottom:12vh'});
    for(const [k, w] of this.TITLE){
      const off=this.titleOff(k);
      const b=wgEl('button', {'data-el':'MenuOptions_'+k, 'data-main':k, title:off, style:'min-height:2em'}, w);
      if(off) b.disabled=true;
      b.onclick=()=>this.titlePick(k);
      if(k!=='start') this.mainArt(b, k);
      col.appendChild(b);
    }
    back.appendChild(col);
    document.body.appendChild(back);
    this._title=back;
    return true;
  },
  closeTitle(){ const was=this.titleShown(); if(this._title) this._title.remove(); this._title=null; return was; },
  /** A first-menu button pressed. */
  titlePick(k){
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(this.titleOff(k) || !P) return false;
    if(k==='credits'){
      // Over the menu; it stays when they end (cs-ghidra/ui_menus_and_video.md 12.5).
      Promise.resolve(WgVideo.list? WgVideo.list().catch(()=>null) : null).then(info=>WgVideo.play(WgVideo.nameOf('credits', info), {esc:true, pauseMusic:false}));
      return true;
    }
    this.closeTitle();
    if(k==='new') return WgChargen.newGame();
    if(k==='load') return WgPlaySave.loadMenu(()=>this.title());
    if(k==='start') return P.card();
    if(k==='exit') return P.leave();
    return false;
  },
  /** A question over the main menu with the game's Yes and No; `yes` runs on Yes. */
  ask(text, yes){
    const M=WgMenus, W=(k, d)=>this.word(k, d);
    const y=wgEl('button', {'data-el':'MenuOptions_ask_yes'}, W('sYes', 'Yes')), n=wgEl('button', {'data-el':'MenuOptions_ask_no'}, W('sNo', 'No'));
    y.onclick=()=>{ M.undialog('MenuOptions_ask'); yes(); };
    n.onclick=()=>M.undialog('MenuOptions_ask');
    M.dialog('MenuOptions_ask', '', [wgEl('div', {style:'margin:4px 0 10px'}, text), wgEl('div', {style:'display:flex;justify-content:center;gap:8px'}, y, n)],
      'min-width:260px;max-width:min(92vw,420px)');
    return true;
  },
  /** A main menu button pressed. */
  mainPick(k){
    if(this.mainOff(k)) return false;
    if(k==='return') return this.closeMain();
    if(k==='save'){ this.closeMain(); return WgPlaySave.saveMenu(); }
    if(k==='load'){ this.closeMain(); return WgPlaySave.loadMenu(); }
    if(k==='options'){ this.closeMain(); this._fromMain=true; if(!this.show()){ this._fromMain=false; this.main(); return false; } return true; }
    if(k==='new') return this.ask('Start a new game? What is not saved will be lost.', ()=>{ this.closeMain(); WgChargen.newGame(); });
    if(k==='exit') return this.ask('Leave Play?', ()=>{ this.closeMain(); if(typeof WgPlay==='object' && WgPlay.leave) WgPlay.leave(); });
    if(k==='credits'){
      this.closeMain();
      const V=typeof WgVideo==='object'? WgVideo : null; if(!V) return false;
      // The credits play with the game's sound on and Esc skipping (cs-ghidra/ui_menus_and_video.md 12.5, its Esc open).
      Promise.resolve(V.list? V.list().catch(()=>null) : null).then(info=>V.play(V.nameOf('credits', info), {esc:true, pauseMusic:false}));
      return true;
    }
    return false;
  },

  /* ---- the console ---------------------------------------------------------------------------- */

  _con:null,            // the console's element while it is up
  _sel:null,            // the reference picked: {key, id}
  _out:[],              // the lines shown: {text, kind}
  _hist:[],             // the lines typed
  /** The game's console abbreviations of script functions it also takes (the console-only ones are not run). */
  CONSOLE_ONLY:new Set(['coc', 'coe', 'centeroncell', 'centeronexterior', 'tgm', 'togglegodmode', 'tcl', 'togglecollision', 'tai', 'toggleai',
    'tcb', 'togglecombatstats', 'tm', 'togglemenus', 'twf', 'togglewireframe', 'tb', 'toggleborders', 'tfh', 'togglefullhelp',
    'tfow', 'togglefogofwar', 'tg', 'togglegrid', 'tkm', 'togglekillstats', 'tmg', 'togglemenugrid', 'tw', 'togglewater',
    'twa', 'togglewaterawareness', 'ts', 'togglesky', 'tst', 'togglestats', 'tcg', 'togglecollisiongrid', 'tct', 'toggleloadfade',
    'ra', 'resetactors', 'fixme', 'sv', 'show', 'showvars', 'sva', 'showscenegraph', 'ssg', 'help', 'fillmap', 'filljournal',
    'bc', 'betacomment', 'tpg', 'togglepathgrid', 'qqq', 'quitgame', 'savegame', 'loadgame']),
  /** The console-only commands Play runs: name -> its function, given the words after it (quotes taken off). Their effects follow
   *  OpenMW's console (the game's own console handlers are not read, TODO.md "Play's console commands"). */
  COMMANDS:{
    coc(a){ return this.centerOn(a.join(' ')); }, centeroncell(a){ return this.centerOn(a.join(' ')); },
    coe(a){ return this.centerOnExterior(a); }, centeronexterior(a){ return this.centerOnExterior(a); },
    tgm(){ return this.flip('god', 'God mode'); }, togglegodmode(){ return this.flip('god', 'God mode'); },
    tcl(){ return this.collision(); }, togglecollision(){ return this.collision(); },
    tai(){ return this.flip('aiOff', 'AI', true); }, toggleai(){ return this.flip('aiOff', 'AI', true); },
    ra(){ return this.resetActors(); }, resetactors(){ return this.resetActors(); },
    tm(){ return this.toggleMenus(); }, togglemenus(){ return this.toggleMenus(); },
    sv(){ return this.showVars(); }, showvars(){ return this.showVars(); },
    help(){ this.print('Console commands Play runs: '+[...new Set(Object.keys(this.COMMANDS).filter(k=>k.length<=4))].join(', ')+'. Any script line runs too.'); return true; },
    tfow(){ return this.fog(); }, togglefogofwar(){ return this.fog(); },
    fillmap(){ return this.fillMap(); },
    fixme(){ return this.fixMe(); },
    savegame(a){ return this.saveGame(a.join(' ')); },
    loadgame(a){ return this.loadGame(a.join(' ')); },
    qqq(){ this.print('Leaving Play.'); setTimeout(()=>{ if(typeof WgPlay==='object' && WgPlay.leave) WgPlay.leave(); }, 0); return true; },
    quitgame(){ return this.COMMANDS.qqq.call(this); },
  },
  /** The words of a console line: the first one (any `ref->` taken off) lower case, then its arguments, a quoted one whole,
   *  commas between them dropped as the game's parser does. */
  words(text){
    const out=[], re=/"([^"]*)"|([^\s,"]+)/g; let m;
    const line=String(text||'').replace(/^\s*[\w.'-]+\s*->\s*/, '');
    while((m=re.exec(line))) out.push(m[1]!=null? m[1] : m[2]);
    if(out.length) out[0]=out[0].toLowerCase();
    return out;
  },
  /** A console-only command run, said and answered: true when the line was one (handled, or said not to be run yet). */
  command(text){
    const w=this.words(text), name=w[0]||'', fn=Object.prototype.hasOwnProperty.call(this.COMMANDS, name)? this.COMMANDS[name] : null;
    if(fn){ try{ fn.call(this, w.slice(1)); }catch(e){ this.print(String((e && e.message)||e), 'error'); } return true; }
    if(this.CONSOLE_ONLY.has(name)){ this.print(String(text).trim().split(/\s+/)[0].replace(/^.*->/, '')+' is a console command Play does not run yet.', 'error'); return true; }
    return false;
  },
  /** Play's session, else a line saying why not (false). */
  playing(){
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(P && P.on && P.session && P.session.started) return P;
    this.print('Only in a Play session.', 'error'); return null;
  },
  /** A switch of the scripts' (`god`, `aiOff`) turned, said as the game says it ("God mode -> On"; `inverted`: On when off). */
  flip(key, label, inverted){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S){ this.print('The scripts are not running.', 'error'); return true; }
    S[key]=!S[key];
    if(key==='god' && S[key] && S.actors && S.godFill) S.godFill(S.actors.get('player'));
    this.print(label+' -> '+((inverted? !S[key] : S[key])? 'On' : 'Off'));
    return true;
  },
  /** ToggleCollision: the body flies through walls and floors (06_gl.js `noclip`); off again, it walks and falls. */
  collision(){
    const R=typeof App==='object' && App.R; if(!R){ this.print('No view to walk in.', 'error'); return true; }
    R.noclip=!R.noclip;
    if(!R.noclip && R.walkSt){ R.walkSt.ground=false; R.walkSt.vz=0; }
    this.print('Collision -> '+(R.noclip? 'Off' : 'On'));
    return true;
  },
  /** CenterOnCell: the cell of that name, an interior or a named exterior (the install's cell list, `resolveName`; an
   *  exact name first). Indoors the player stands just inside a door of the room that leads out, else at the middle of what
   *  is in it; outdoors at the middle of the cell, on the land. */
  centerOn(name){
    const P=this.playing(); if(!P) return true;
    const q=String(name||'').trim(); if(!q){ this.print('CenterOnCell needs a cell name.', 'error'); return true; }
    const spec=P.resolveName? P.resolveName(q) : null;
    if(!spec){ this.print('No cell named '+q+'.', 'error'); return true; }
    if(spec.startsWith('int:')){
      const cell=spec.slice(4);
      this.print('CenterOnCell '+cell);
      this.closeConsole();
      P.goCell({kind:'int', name:cell, label:cell.trim()}, sc=>sc? this.inside(sc) : null);
      return true;
    }
    const [x, y]=spec.split(',').map(Number);
    return this.toExterior(P, x, y, 'CenterOnCell '+q);
  },
  /** CenterOnExterior x, y: the middle of that exterior cell, on the land. */
  centerOnExterior(a){
    const P=this.playing(); if(!P) return true;
    const x=Number(a[0]), y=Number(a[1]);
    if(!Number.isInteger(x) || !Number.isInteger(y)){ this.print('CenterOnExterior needs a cell\'s x and y.', 'error'); return true; }
    return this.toExterior(P, x, y, 'CenterOnExterior '+x+' '+y);
  },
  toExterior(P, x, y, said){
    const C=8192, named=typeof GameData==='object' && GameData.grid? GameData.grid.get(x+','+y) : null;
    this.print(said+(named && named.name? ' ('+named.name+')' : ''));
    this.closeConsole();
    // The facing is kept (OpenMW's coe turns no one); the height is the land's once it is in.
    const R=typeof App==='object' && App.R, rot=R && R.cam && P.headingFor? P.headingFor(R.cam.az) : 0, pos=[(x+0.5)*C, (y+0.5)*C, null];
    P.goCell({kind:'ext', x, y, name:named? named.name||'' : '', label:(named && named.name? named.name+'  ' : '')+'('+x+', '+y+')'}, ()=>({pos, rot}));
    return true;
  },
  /** Where CenterOnCell stands the player in a room `sc`: 96 units in from its first door that leads out, toward the middle
   *  of the room's things; with no such door, that middle. A guess (OpenMW goes to the far side's door marker that leads in,
   *  which needs that other cell read; TODO.md). */
  inside(sc){
    const refs=[]; for(const c of (sc && sc.cells)||[]) for(const r of c.refs||[]) if(r && r.pos) refs.push(r);
    if(!refs.length) return {pos:[0, 0, 0], rot:0};
    const mid=[0, 1, 2].map(i=>refs.reduce((s, r)=>s+(+r.pos[i]||0), 0)/refs.length);
    const door=refs.find(r=>r.door && r.door.pos);
    if(!door) return {pos:mid, rot:0};
    const dx=mid[0]-door.pos[0], dy=mid[1]-door.pos[1], d=Math.hypot(dx, dy)||1, k=Math.min(96, d)/d;
    // Facing the room: the game's heading is clockwise from north (+y).
    return {pos:[door.pos[0]+dx*k, door.pos[1]+dy*k, +door.pos[2]||0], rot:Math.atan2(dx, dy)};
  },
  /** ResetActors: every actor of the cells loaded back where its reference stands in the plugins, its fight and its walk
   *  dropped (the dead stay dead). Those a script sent to another cell stay there (a guess, TODO.md). */
  /** ToggleFogOfWar: the maps show all of every square they have, explored or not (for the session). */
  fog(){
    const W=typeof WgPlayMap==='object'? WgPlayMap : null; if(!W || !W.toggleFog){ this.print('No map to show.', 'error'); return true; }
    this.print('Fog of war -> '+(W.toggleFog()? 'Off' : 'On'));
    return true;
  },
  /** FillMap: every outside square counted as explored, kept with the map and its saves. */
  fillMap(){
    const W=typeof WgPlayMap==='object'? WgPlayMap : null; if(!W || !W.fillAll){ this.print('No map to fill.', 'error'); return true; }
    W.fillAll(); this.print('FillMap: the world map is explored');
    return true;
  },
  /** FixMe: the player moved out of what holds it, to the nearest place round it where it can stand and step away (rings
   *  of 64 units out to 512, 16 ways each, a floor under it within 128 units up or down). Play's guess until read
   *  (TODO.md: the game's own FixMe handler). */
  fixMe(){
    const R=typeof App==='object' && App.R, P=this.playing(); if(!P) return true;
    if(!R || !R._floorAt || !R._blocked || !R._eye || typeof WALK!=='object'){ this.print('No view to walk in.', 'error'); return true; }
    const e=R._eye(), feet=e[2]-WALK.eye, at=this.freeSpot(R, e, feet);
    if(!at){ this.print('FixMe: nowhere free within 512 units.', 'error'); return true; }
    R._moveEye([at[0]-e[0], at[1]-e[1], at[2]+WALK.eye-e[2]]);
    if(R.walkSt){ R.walkSt.vz=0; R.walkSt.mom=null; R.walkSt.ground=true; }
    R.dirty=true;
    this.print('FixMe: moved '+Math.round(Math.hypot(at[0]-e[0], at[1]-e[1]))+' units');
    return true;
  },
  /** The nearest spot round `e` (the eye; `feet` its feet) the body can stand on and step away from: [x, y, floor]. */
  freeSpot(R, e, feet){
    for(let r=64; r<=512; r+=64) for(let k=0; k<16; k++){
      const a=k*Math.PI/8, x=e[0]+r*Math.cos(a), y=e[1]+r*Math.sin(a);
      const f=R._floorAt(x, y, feet+128);
      if(f==null || Math.abs(f-feet)>128+WALK.step) continue;
      const eye=[x, y, f+WALK.eye];
      if([[16, 0], [-16, 0], [0, 16], [0, -16]].every(([dx, dy])=>!R._blocked(eye, f, dx, dy))) return [x, y, f];
    }
    return null;
  },
  /** SaveGame "name": Play's save under that name (a new slot each time). */
  async saveGame(name){
    const V=typeof WgPlaySave==='object'? WgPlaySave : null; if(!V){ this.print('Saves are not here.', 'error'); return true; }
    const why=V.whyNot && V.whyNot(); if(why){ this.print(String(why), 'error'); return true; }
    const ok=await V.save(null, String(name||'').trim()||undefined);
    this.print(ok? 'Saved'+(name? ' as '+name : '') : 'The game was not saved.', ok? undefined : 'error');
    return true;
  },
  /** LoadGame "name": the newest of Play's saves with that name (case ignored). */
  async loadGame(name){
    const V=typeof WgPlaySave==='object'? WgPlaySave : null; if(!V){ this.print('Saves are not here.', 'error'); return true; }
    const q=String(name||'').trim().toLowerCase(); if(!q){ this.print('LoadGame needs a save\'s name.', 'error'); return true; }
    const m=(await V.list()).find(x=>String(x.name||'').toLowerCase()===q);
    if(!m){ this.print('No save named '+name+'.', 'error'); return true; }
    this.closeConsole();
    const rec=await V.get(m.slot);
    if(!rec || !(await V.load(rec))) this.print('That save would not load.', 'error');
    return true;
  },
  resetActors(){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !S.actors){ this.print('The scripts are not running.', 'error'); return true; }
    let n=0;
    for(const A of S.actors.values()){
      if(A.key==='player' || A.dead || !A.t || (S.here && !S.here(A))) continue;
      const r=S.refOf? S.refOf(A.t) : null; if(!r || !r.pos) continue;
      if(S.combatEnd && A.combat) S.combatEnd(A);
      A.combat=null; A._route=null; A._post=null; A._back=false;
      S.place(A.t, {pos:r.pos.slice(), rot:(r.rot||[0, 0, 0]).slice()});
      n++;
    }
    this.print('ResetActors: '+n+' put back.');
    return true;
  },
  /** ToggleMenus: the HUD hidden or shown (the windows Menu Mode opens still show). */
  toggleMenus(){
    const P=typeof WgPlay==='object'? WgPlay : null, h=P && P._hud;
    if(!h){ this.print('No HUD to hide.', 'error'); return true; }
    const off=h.classList.toggle('wg-tm');
    this.print('Menus -> '+(off? 'Off' : 'On'));
    return true;
  },
  /** ShowVars: the picked object's script and its local variables, as the game lists them. */
  showVars(){
    const S=typeof WgScripts==='object'? WgScripts : null, x=this._sel;
    if(!x){ this.print('Pick an object in the view first.', 'error'); return true; }
    const it=S && S.inst && S.inst.get(x.key);
    if(!it || !it.locals){ this.print(x.id+' has no script running.'); return true; }
    // The locals as 73_wg_scripts.js keeps them: a Map of name -> {kind, v}, made at the script's first run.
    const vars=typeof it.locals.entries==='function'? [...it.locals.entries()] : Object.entries(it.locals);
    const val=l=>{ const v=l && typeof l==='object'? l.v : l; return typeof v==='number'? +v.toFixed(4) : v; };
    this.print((it.script||x.id)+': '+(vars.length? vars.map(([k, l])=>k+' = '+val(l)).join(', ') : 'no local variables'));
    return true;
  },
  /** A line's value printed: a function that answers one. */
  answers(fn){ return /^get/.test(fn) || fn==='menumode' || fn==='cellchanged' || fn==='onactivate' || fn==='onpcadd' || fn==='onpcequip' || fn==='onpcdrop' || fn==='ondeath' || fn==='onknockout' || fn==='onmurder' || fn==='samefaction' || fn==='hasitemequipped' || fn==='isactor' || fn==='isfemale' || fn==='isguard' || fn==='iswerewolf' || fn==='playerisinjail'; },
  print(text, kind){
    this._out.push({text:String(text), kind:kind||''});
    if(this._out.length>200) this._out.splice(0, this._out.length-200);
    this.drawLines();
  },
  /** What the console's line has as its reference: the picked object's script instance, else the object. */
  self(){
    const S=typeof WgScripts==='object'? WgScripts : null, x=this._sel; if(!S || !x) return null;
    return (S.inst && S.inst.get(x.key)) || {key:x.key, id:x.id, ref:S.refByKey? S.refByKey(x.key) : null};
  },
  /** One line run as a script of one line: what it printed, as {text, kind}. */
  run(line){
    const S=typeof WgScripts==='object'? WgScripts : null, text=String(line||'').trim(), out=[];
    if(!text) return out;
    this.print('> '+text, 'in');
    // The console's own commands first: they are not script functions (`command`).
    { const from=this._out.length; if(this.command(text)) return this._out.slice(from); }
    if(!S || !S.parse || !S.block){ this.print('The scripts are not running.', 'error'); return this._out.slice(-1); }
    const name='(console)';
    // Said again each time: the scripts' log keeps a skipped function's line once a script.
    if(S._logged) for(const k of [...S._logged]) if(k.startsWith(name+'|')) S._logged.delete(k);
    let sc;
    try{ sc=S.parse('begin console\n'+text+'\nend'); }catch(e){ this.print(String((e && e.message)||e), 'error'); return this._out.slice(-1); }
    const st=(sc && sc.body)||[];
    if(!st.length){ this.print('Nothing to run in that line.', 'error'); return this._out.slice(-1); }
    const s=st[0];
    const from=this._out.length, logFrom=(S.log||[]).length;
    const ctx={run:{script:name, locals:new Map()}, self:this.self(), sc, steps:0, line:0, console:true};
    try{
      if(s.k==='call' && this.answers(s.fn)){
        const v=S.fn({k:'fn', name:s.fn, ref:s.ref, args:s.args}, ctx);
        this.print((s.ref? s.ref+'->' : '')+s.raw.replace(/^\S+->/, '').split(/\s+/)[0]+' >> '+(typeof v==='number'? +v.toFixed(4) : v));
      }else S.block(st, ctx);
    }catch(e){ if(e!==S.RETURN) this.print(String((e && e.message)||e), 'error'); }
    for(const l of (S.log||[]).slice(logFrom)) if(l.script===name) this.print(l.text, l.kind);
    if(this._out.length===from) this.print('Done.', 'quiet');
    return this._out.slice(from);
  },
  /** The object under the pointer, picked: the console's reference until another is. */
  pick(hit){
    const o=hit && hit.obj; if(!o || !o.id){ this._sel=null; this.drawTitle(); return null; }
    this._sel={key:o.refKey||o.key, id:String(o.id)};
    this.drawTitle();
    return this._sel;
  },
  drawTitle(){
    const t=this._con && this._con.querySelector('[data-el=MenuConsole_selected]');
    if(t) t.textContent=this._sel? this._sel.id : '';
  },
  drawLines(){
    const box=this._con && this._con.querySelector('[data-el=MenuConsole_scroll]'); if(!box) return;
    wgSet(box, this._out.map(l=>wgEl('div', {'data-kind':l.kind, style:'white-space:pre-wrap'+(l.kind==='error'? ';color:var(--gm-negative,#c83c3c)' : l.kind==='in'? ';color:var(--gm-header)' : '')}, l.text)));
    box.scrollTop=box.scrollHeight;
  },
  console(){
    if(this._con) return true;
    if(!this.free() || this.shown() || (typeof WgMenus==='object' && WgMenus.open)) return false;
    const M=WgMenus; M.prepare();
    const win=M.win('MenuConsole', '', 'position:absolute;left:2%;top:2%;width:min(96%,720px);height:42%', {fixed:true});
    const input=wgEl('input', {'data-el':'MenuConsole_input', spellcheck:'false', autocomplete:'off', style:'width:100%;box-sizing:border-box;font-family:var(--mono,monospace)'});
    wgSet(win.body, [wgEl('div', {'data-el':'MenuConsole_selected', class:'wg-head', style:'min-height:1.2em'}),
      wgEl('div', {'data-el':'MenuConsole_scroll', style:'flex:1;min-height:0;overflow:auto;font-family:var(--mono,monospace);margin:2px 0'}), input]);
    win.body.style.cssText+=';display:flex;flex-direction:column';
    let at=this._hist.length;
    input.onkeydown=e=>{
      if(e.code==='Backquote' || e.code==='Escape'){ e.preventDefault(); e.stopPropagation(); this.closeConsole(); return; }
      if(e.key==='Enter'){ e.preventDefault(); const v=input.value; if(v.trim()){ this._hist.push(v); if(this._hist.length>50) this._hist.shift(); } at=this._hist.length; input.value=''; this.run(v); return; }
      if(e.key==='ArrowUp' && this._hist.length){ e.preventDefault(); at=Math.max(0, at-1); input.value=this._hist[at]||''; }
      if(e.key==='ArrowDown' && this._hist.length){ e.preventDefault(); at=Math.min(this._hist.length, at+1); input.value=this._hist[at]||''; }
      e.stopPropagation();   // typed words are not the game's keys
    };
    const root=this._con=wgEl('div', {id:'wgConsole', style:'position:absolute;inset:0;z-index:312;pointer-events:none'}, win.el);
    win.el.style.pointerEvents='auto';
    M.view().appendChild(root);
    // A click in the view picks the object under the pointer (the view keeps the click; the world holds meanwhile).
    const R=typeof App==='object' && App.R;
    this._pick=e=>{ if(!this._con || e.button!==0 || !R || e.target!==R.cv || !R.pickAt) return; this.pick(R.pickAt(e.clientX, e.clientY)); setTimeout(()=>input.focus(), 0); };
    window.addEventListener('click', this._pick, true);
    this.drawTitle(); this.drawLines();
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    setTimeout(()=>input.focus(), 0);
    return true;
  },
  closeConsole(){
    if(!this._con) return false;
    this._con.remove(); this._con=null;
    if(this._pick){ window.removeEventListener('click', this._pick, true); this._pick=null; }
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    return true;
  },

  /* ---- Play's hooks (95_wg_play.js `begin`, `unlisten`) ------------------------------------------- */

  begin(){
    this.end();
    const P=WgPlay, typing=t=>t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable);
    // After the windows' own Esc (each closes itself first): a plain Esc no one took opens the main menu, and shuts what of
    // it is up (the question, Options back to the menu, the menu). Shift+Esc is Play's, which lets the mouse go.
    this._kd=e=>{
      if(!P.on || e.repeat) return;
      if(e.code==='Backquote' && !typing(e.target)){
        e.preventDefault();
        if(this._con) this.closeConsole(); else this.console();
        return;
      }
      if(e.code!=='Escape' || e.shiftKey || e.defaultPrevented || typing(e.target)) return;
      if(this.askShown()){ e.preventDefault(); WgMenus.undialog('MenuOptions_ask'); return; }
      // The save and load lists go back to the main menu (95_wg_play_save.js), as their Cancel does.
      if(typeof WgPlaySave==='object' && WgPlaySave.shown()){ e.preventDefault(); if(WgMenus._dlg.some(x=>x.name==='MenuLoad')) WgPlaySave.cancel(); else WgPlaySave.back(); return; }
      if(this.shown()){ e.preventDefault(); this.close(true); return; }
      if(this.mainShown()){ e.preventDefault(); this.closeMain(); return; }
      if(P.inWorld && !P.inWorld()) return;
      if(this.main()) e.preventDefault();
    };
    window.addEventListener('keydown', this._kd);
  },
  end(){
    if(this._kd){ window.removeEventListener('keydown', this._kd); this._kd=null; }
    this.closeConsole(); this.close(); this.closeMain(); this.closeTitle();
    this._sel=null;
  },
};
