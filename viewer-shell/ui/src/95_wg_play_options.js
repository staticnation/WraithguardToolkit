/* =====================================================================================
   Wraithguard: Play's Options window and console (PLAY_PLAN.md P4).

   - The main menu (MenuOptions): Esc with nothing up opens it, as the game's Esc does (Static 2026-12-25: "I meant for it to
     open the menu the original game is mapped to"); Shift+Esc lets the mouse go and shows the Preview's interface (95_wg_play.js, Static 2026-12-24 and 12-25), so a
     plain Esc is the game's and the mouse stays the game's mouse. Its buttons are the game's (cs-ghidra/r47_ida_names.tsv,
     `UIId_MenuOptions_*` 0x5faa60..0x5fab20): Return, New (a new game, asked first, after a clean end of the session: 95_wg_play_save.js
     `wipe`), Save and Load (the save and load lists of 95_wg_play_save.js), Options (the window below, which goes back to this menu), Credits (`mw_credits.bik`, as
     `ui_MenuOptions_CreditsButton_onClick` 0x5fd740 plays it) and Exit (leaves Play, asked first). Which of them show, the
     questions and the pictures are the game's (`ui_mainMenu` 0x5fc540, `ui_buildMainMenu` 0x5fb660; `MAIN`, `hides`).
   - Options: from the main menu's Options. The game's pages Preferences, Audio and Video (0x600fd0, 0x5a10d0, 0x6372a0; the
     last one used opens first), and Wraithguard's own page. Video has the view distance alone (`viewDist`). The master, effects and music sliders are the Preview's own three, the
     difficulty is the fight's (95_wg_play_fight.js), Subtitles Morrowind.ini's [General] Subtitles for the session.
     Preferences has the game's three sliders under the difficulty, always shown (0x600fd0): the help delay (`helpDelay`, the
     menus' tooltips, 95_wg_play_menus.js `tip`), the menus' transparency (`menuAlpha`, every window's back at once,
     95_wg_play_look.js `paint`) and the AI distance (`aiDistance`, 73_wg_scripts.js `actorsFrame`). Controls and Video's other
     rows are not here (cs-ghidra 14.3).
   - Console: the key left of 1 (scan code 0x29, one of the three fixed keys, cs-ghidra/archive/r50_ui.md 5) shows or hides
     it. A line runs as a one-line script (73_wg_scripts.js), with the object clicked in the view as its reference, as the
     game's console takes the picked one (0x5b29b0); `player->` and any id work as in a script. A function that answers a value
     prints it. Of the console-only commands Play runs those in `COMMANDS`; the rest say they are not run yet.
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
  /** Voice and Footsteps, the game's two other sound sliders, 0 to 100, kept in the browser. Voice (100) scales every line
   *  spoken, a Say and a dialogue's Voice alike (0x50b97e, 0x528f80); Footsteps (65, the exe's 163 of 250) every step
   *  (0x46f4e0). Neither is under Effects; Master is over all but the music. */
  OWN:{voice:['wgPlayVoiceVol', 100], footsteps:['wgPlayFootVol', 65]},
  OWN_SOUND:['voice', 'footsteps'],
  ownVolume(k){
    const [key, dflt]=this.OWN[k]; let v=dflt;
    try{ const x=localStorage.getItem(key); if(x!=null && x!=='') v=+x; }catch(_){}
    return Math.max(0, Math.min(100, Math.round(isFinite(v)? v : dflt)));
  },
  voiceVolume(){ return this.ownVolume('voice'); },
  setOwnVolume(k, v){ try{ localStorage.setItem(this.OWN[k][0], String(Math.max(0, Math.min(100, Math.round(+v||0))))); }catch(_){ return false; } return true; },
  /** The game's view distance slider (`MenuVideo_RenderSlider`, 0x6372a0, 0x638140): 0 to 4668 over 2500, so 2500 to 7168.
   *  Kept in the browser; null while it was never moved, when an OpenMW install's own distance stands (73_wg_scripts.js
   *  `viewDistance`, 25_sky.js `farView`). It ends both the fog and what anyone can see, as the game's does. */
  VIEW:{key:'wgPlayViewDist', min:2500, max:7168},
  viewDist(){
    let v=NaN; try{ v=parseFloat(localStorage.getItem(this.VIEW.key)); }catch(_){}   // no storage: never moved
    return isFinite(v)? Math.max(this.VIEW.min, Math.min(this.VIEW.max, v)) : null;
  },
  /** The distance set (null: back to the install's own); the view is drawn again with it. */
  setViewDist(v){
    try{
      if(v==null) localStorage.removeItem(this.VIEW.key);
      else localStorage.setItem(this.VIEW.key, String(Math.max(this.VIEW.min, Math.min(this.VIEW.max, Math.round(+v||0)))));
    }catch(_){ return false; }
    if(typeof App==='object' && App && App.R) App.R.dirty=true;
    return true;
  },
  /** Where the slider stands: the distance sight ends at now. */
  viewNow(){ const v=this.viewDist(); return v!=null? v : typeof WgScripts==='object' && WgScripts.viewDistance? WgScripts.viewDistance() : this.VIEW.max; },
  /** The three sliders under the difficulty (0x600fd0), each 0 to 100, kept in the browser as the view distance is (the game
   *  keeps them in the registry as Help Delay, Menu Alpha and AIDistance, `writeRegistrySettings` 0x4293a0; no Morrowind.ini key
   *  holds them). Defaults (the constructor 0x40dac0): help delay 0, menu alpha 0.8, AI distance 1/6 (kept unrounded, so 2000
   *  exactly). cs-ghidra/archive/r73_reading_list.md 5.1. */
  PREFS:{helpDelay:['wgPlayHelpDelay', 0], menuAlpha:['wgPlayMenuAlpha', 80], aiDistance:['wgPlayAIDistance', 100/6]},
  pref(k){
    const [key, dflt]=this.PREFS[k]; let v=dflt;
    try{ const x=localStorage.getItem(key); if(x!=null && x!=='') v=+x; }catch(_){}
    return Math.max(0, Math.min(100, isFinite(v)? v : dflt));
  },
  setPref(k, v){
    try{ localStorage.setItem(this.PREFS[k][0], String(Math.max(0, Math.min(100, Math.round(+v||0))))); }catch(_){ return false; }
    if(k==='menuAlpha' && typeof WgLook==='object' && WgLook.paint) WgLook.paint();
    return true;
  },
  /** The wait before a tooltip, in seconds: the slider x 0.02, so 0 to 2 (0x595f30). */
  helpDelay(){ return this.pref('helpDelay')*0.02; },
  /** The alpha of every `color_background` element, 0 to 1, all at once (`ui_MenuOptions_updateMenuTransparency` 0x602030).
   *  TODO.md "Options sliders": the slider over 100 as the alpha, sFull (clear) at 0 and sNone (solid) at 100, is a guess. */
  menuAlpha(){ return this.pref('menuAlpha')/100; },
  /** The AI distance in units: 1000 + 6000 x the slider's fraction, 2000 at first (0x602170, 0x571510). */
  aiDistance(){ return 1000+6000*this.pref('aiDistance')/100; },
  /** A switch of the window's kept in the browser: Quick save (before a rest or a wait) and the crosshair, both on at first
   *  (the constructor 0x40dac0). */
  kept(k){ try{ return localStorage.getItem(k)!=='0'; }catch(_){ return true; } },
  quickSaveRest(){ return this.kept('wgPlayRestSave'); },
  crosshair(){ return this.kept('wgPlayCross'); },
  /** Whether the videos' sound follows the Master volume: not the game's rule, so off at first. */
  videoMaster(){ try{ return localStorage.getItem('wgPlayVideoMaster')==='1'; }catch(_){ return false; } },
  /** Whether a worn piece enchanted from comes off as it is used up (95_wg_play_craft.js `makeEnchantment`): not the game's rule
   *  (it leaves the worn entry on the freed copy, cs-ghidra/archive/r90_magic_and_player.md §1), so off at first. */
  enchantTakeOff(){ try{ return localStorage.getItem('wgPlayEnchantTakeOff')==='1'; }catch(_){ return false; } },
  /** Whether rain and snow are hidden behind what is nearer (44_wg_precip.js `depthAsGame`): not the game's rule (it draws them
   *  over walls and roofs, cs-ghidra/archive/r77_open_rows.md 7), so off at first. */
  precipDepth(){ try{ return localStorage.getItem('wgPlayPrecipDepth')==='1'; }catch(_){ return false; } },
  /** Whether Play draws the Preview's cells pill's rings (2 or 3) about the game's 3x3 outdoors (18_cellpreview.js
   *  `adjacentRings`; Static 2027-01-02, "Add the wider view"): not the game's, which loads the 3x3 alone, so off at first.
   *  Drawn only: the scripts and actors of the cells past the 3x3 stand still (73_wg_scripts.js `scriptCells`, `cellHere`). */
  wideView(){ try{ return localStorage.getItem('wgPlayWideView')==='1'; }catch(_){ return false; } },
  /** The crosshair as Options has it, and never in the third person: the game's main loop hides "Center Target" each frame
   *  then, and a change of view shows it again in the first (0x41ab9f to 0x41ac08, 0x542570; cs-ghidra/archive/r77_open_rows.md 6).
   *  Asked again whenever the view changes (95_wg_play.js `third`, `place`, `swingEnd`). */
  drawCross(){
    const h=typeof WgPlay==='object' && WgPlay._hud, third=!!(typeof App==='object' && App && App.R && App.R.thirdDist>0);
    if(h) h.classList.toggle('nox', !this.crosshair() || third);
  },
  /** The window's settings, as {id: value}: what the rows show and change. */
  values(){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    const out={};
    for(const [k] of this.SOUND) out[k]=this.volume(k);
    for(const k of this.OWN_SOUND) out[k]=this.ownVolume(k);
    out.difficulty=F? F.difficulty() : 0;
    for(const k of Object.keys(this.PREFS)) out[k]=this.pref(k);
    out.alwaysRun=!!(P && P._alwaysRun);
    out.bestAttack=!!(F && F.bestAttack && F.bestAttack());
    out.restSave=this.quickSaveRest(); out.crosshair=this.crosshair();
    out.viewDistance=this.viewNow(); out.viewInstall=this.viewDist()==null;
    out.subtitles=!!(T && T.subtitles && T.subtitles());
    out.allTopics=!!(T && T.allTopics && T.allTopics());
    out.videos=!!(P && P.videosOn && P.videosOn());
    out.videoMaster=this.videoMaster();
    out.enchantTakeOff=this.enchantTakeOff();
    out.precipDepth=this.precipDepth();
    out.wideView=this.wideView();
    try{ out.musicShuffle=localStorage.getItem('wgPlayMusicShuffle')==='1'; }catch(_){ out.musicShuffle=false; }   // 63_wg_sound.js `musicShuffle`
    return out;
  },
  /** One setting changed: true when it took. */
  set(k, v){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    if(this.SOUND.some(x=>x[0]===k)) return this.setVolume(k, v);
    if(this.OWN_SOUND.includes(k)) return this.setOwnVolume(k, v);
    if(k==='difficulty'){ if(!F) return false; F.setDifficulty(Math.max(-100, Math.min(100, +v||0))); return true; }
    if(Object.prototype.hasOwnProperty.call(this.PREFS, k)) return this.setPref(k, v);
    if(k==='bestAttack'){ if(!F || !F.setBestAttack) return false; F.setBestAttack(!!v); return true; }
    if(k==='alwaysRun'){ if(!P) return false; P._alwaysRun=!!v; if(P._held) P._held.alwaysRun=!!v; return true; }
    if(k==='restSave' || k==='crosshair'){
      try{ localStorage.setItem(k==='restSave'? 'wgPlayRestSave' : 'wgPlayCross', v? '1' : '0'); }catch(_){ return false; }
      if(k==='crosshair') this.drawCross();
      return true;
    }
    if(k==='viewDistance') return this.setViewDist(+v||0);
    if(k==='viewInstall') return this.setViewDist(v? null : this.viewNow());
    if(k==='subtitles'){ if(!T) return false; T._subs=!!v; return true; }
    if(k==='allTopics'){ try{ localStorage.setItem('wgTalkAllTopics', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='videos'){ try{ localStorage.setItem('wgPlayVideos', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='videoMaster'){ try{ localStorage.setItem('wgPlayVideoMaster', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='enchantTakeOff'){ try{ localStorage.setItem('wgPlayEnchantTakeOff', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='precipDepth'){ try{ localStorage.setItem('wgPlayPrecipDepth', v? '1' : '0'); }catch(_){ return false; } return true; }
    if(k==='wideView'){ try{ localStorage.setItem('wgPlayWideView', v? '1' : '0'); }catch(_){ return false; }
      if(typeof schedulePreview==='function') schedulePreview();   // the cells drawn change: the scene is built again
      return true; }
    if(k==='musicShuffle'){ try{ localStorage.setItem('wgPlayMusicShuffle', v? '1' : '0'); }catch(_){ return false; } return true; }
    return false;
  },
  _page:'prefs',        // the page shown last, which opens first (`global_MenuOptions_selectedTab`, 0x5fd4f0)
  /** The window up; `again`: another page of it, already open. */
  show(again){
    const M=typeof WgMenus==='object'? WgMenus : null;
    if(!M || this.shown() || !(again || this._fromTitle || this.free())) return false;
    const W=(k, d)=>this.word(k, d), v=this.values();
    const slider=(k, label, o)=>{
      o=o||{}; const to=o.to||(x=>x), head=wgEl('div', null, o.head? o.head(v[k]) : label);
      const s=wgEl('input', {type:'range', 'data-opt':k, 'aria-label':label, min:0, max:o.max||100, step:1, value:o.at? o.at(v[k]) : v[k], style:'width:100%'});
      s.oninput=()=>{ this.set(k, to(+s.value)); if(o.head) head.textContent=o.head(this.values()[k]); };
      return wgEl('div', {'data-el':'Menu'+k, style:'margin:4px 0 8px'}, head, s, o.ends? wgEl('div', {style:'display:flex;justify-content:space-between'}, wgEl('span', null, o.ends[0]), wgEl('span', null, o.ends[1])) : null);
    };
    // The game's switches: a button saying On or Off, then the name.
    const sw=(k, label, title)=>{
      const b=wgEl('button', {'data-opt':k, 'aria-label':label}), say=()=>{ const on=!!this.values()[k]; b.textContent=on? W('sOn', 'On') : W('sOff', 'Off'); b.setAttribute('aria-pressed', on? 'true' : 'false'); };
      b.onclick=()=>{ this.set(k, !this.values()[k]); say(); }; say();
      return wgEl('div', {title:title||'', style:'display:flex;align-items:center;gap:8px;margin:2px 4px'}, b, wgEl('span', null, label));
    };
    const PAGES={
      prefs:[W('sPrefs', 'Prefs'), ()=>[
        // 0 to 180 round 90, the difficulty -1 to 1, shown out of 100 (0x602300).
        slider('difficulty', W('sDifficulty', 'Difficulty'), {max:180, at:x=>Math.round(x*0.9)+90, to:x=>Math.trunc((x-90)/0.9), head:x=>W('sDifficulty', 'Difficulty')+' ('+x+')', ends:[W('sEasy', 'Easy'), W('sHard', 'Hard')]}),
        // Then the help delay, the menus' transparency and the AI distance, each 0 to 100, always shown (0x600fd0).
        slider('helpDelay', W('sMenu_Help_Delay', 'Menu Help Delay'), {at:Math.round, ends:[W('sFast', 'Fast'), W('sSlow', 'Slow')]}),
        slider('menuAlpha', W('sTransparency_Menu', 'Menu Transparency'), {at:Math.round, ends:[W('sFull', 'Full'), W('sNone', 'None')]}),
        slider('aiDistance', W('sAIDistance', 'AI Distance'), {at:Math.round, ends:[W('sNear', 'Near'), W('sFar', 'Far')]}),
        sw('restSave', W('sQuick_Save', 'Quick save'), 'A save called Autosave is written before every rest and wait'),
        sw('bestAttack', W('sBestAttack', 'Always Use Best Attack'), 'A weapon swings its strongest attack whatever the movement held'),
        sw('subtitles', W('sSubtitles', 'Subtitles'), 'Morrowind.ini\'s [General] Subtitles, for this session (the file is only read)'),
        sw('crosshair', W('sCursorOff', 'Crosshair'))]],
      audio:[W('sAudio', 'Audio'), ()=>[...[['master', 'sMaster', 'Master'], ['voice', 'sVoice', 'Voice'], ['effects', 'sEffects', 'Effects'], ['footsteps', 'sFootsteps', 'Footsteps'], ['music', 'sMusic', 'Music']]
        .map(([k, w, d], i)=>slider(k, W(w, d), i===4? {ends:[W('sLow', 'Low'), W('sHigh', 'High')]} : null))]],
      video:[W('sVideo', 'Video'), ()=>[
        slider('viewDistance', W('sRender_Distance', 'View Distance'), {max:this.VIEW.max-this.VIEW.min, at:x=>x-this.VIEW.min, to:x=>x+this.VIEW.min, ends:[W('sNear', 'Near'), W('sFar', 'Far')]})]],
      own:['Wraithguard', ()=>[
        sw('alwaysRun', 'Always Run', 'As its key turns it'),
        sw('allTopics', 'All topics in dialogue', 'Not the game\'s rule: the game lists only the topics the player has learned'),
        sw('viewInstall', 'OpenMW\'s view distance', 'On, the viewing distance of the install\'s settings.cfg; off, the Video page\'s slider, which turns this off when moved'),
        sw('videos', 'The logos and the intro', 'Whether Play plays the logos on entering and the intro on a new game'),
        sw('videoMaster', 'Videos follow the Master volume', 'Not the game\'s rule: the game plays its videos at their own loudness, whatever its volumes; takes effect from the next video'),
        // cs-ghidra/archive/r69_open_rows.md: the game picks each track afresh, so one can play twice in a row; off is the game's rule.
        sw('musicShuffle', 'Shuffled music', 'Not the game\'s rule: the game picks each track afresh at random, so one can play twice in a row; on, every track of the list plays once before any repeats'),
        sw('enchantTakeOff', 'Enchanting takes a worn piece off', 'Not the game\'s rule: the game leaves a worn piece used up in enchanting on its worn list, worn with nothing carried behind it; on, the piece comes off as it goes'),
        sw('precipDepth', 'Rain and snow behind walls', 'Not the game\'s rule: the game draws its rain and snow with no depth test, over walls, roofs and ground nearer than a drop; on, what is nearer hides them'),
        sw('wideView', 'Wider view', 'Not the game\'s: outdoors, the Preview\'s cells setting (2 or 3 rings) is drawn about the game\'s own 3x3. Drawn only: the scripts and actors of the cells past the 3x3 stand still, as the game does not load them. Off, Play loads the 3x3 alone, as the game.')]],
    };
    if(!PAGES[this._page]) this._page='prefs';
    const tabs=Object.entries(PAGES).map(([k, [name]])=>{ const b=wgEl('button', {'data-page':k, 'aria-pressed':k===this._page? 'true' : 'false'}, name); b.onclick=()=>{ this._page=k; M.undialog('MenuPrefs'); this.show(true); }; return b; });
    const ok=wgEl('button', {'data-el':'MenuPrefs_Okbutton'}, W('sOK', 'OK'));
    ok.onclick=()=>this.close(true);
    M.dialog('MenuPrefs', '', [wgEl('div', {style:'display:flex;justify-content:center;margin-bottom:10px'}, tabs), wgEl('div', {style:'min-height:250px'}, PAGES[this._page][1]()),
      wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:10px'}, ok)], 'width:min(92vw,360px);max-height:86vh');
    return true;
  },
  /** Options shut; `back`: its OK or Esc, which goes back to the main menu when it was opened from there. */
  close(back){
    if(!this.shown()) return false;
    WgMenus.undialog('MenuPrefs');
    const main=this._fromMain, title=this._fromTitle; this._fromMain=this._fromTitle=false;
    if(title){ const c=this._title && this._title.querySelector('[data-el=MenuOptions_col]'); if(c) c.style.visibility=''; return true; }
    if(back && main && this.main()) return true;
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    if(typeof WgTalk==='object' && WgTalk.open && WgTalk.draw) WgTalk.draw();
    return true;
  },

  /* ---- the main menu (MenuOptions) --------------------------------------------------------------- */

  /** The buttons, top to bottom, as `ui_buildMainMenu` 0x5fb660 stacks them: [id, our word while its picture is not there, the
   *  picture's name]. Each is a picture 120 x 50 with no frame: `menu_<name>.tga`, `_over` under the pointer, `_pressed` held. */
  MAIN:[['return', 'Return', 'return'], ['new', 'New', 'newgame'], ['save', 'Save', 'savegame'], ['load', 'Load', 'loadgame'],
    ['options', 'Options', 'options'], ['credits', 'Credits', 'credits'], ['exit', 'Exit', 'exitgame']],
  /** Whether the main menu leaves a button out (0x5fc540, 0x5feb30): Credits once a game is on, and in a game Return for the
   *  dead, and Save for the dead, in dialogue, before character creation is over and when the menu was opened over Menu Mode. */
  hides(k){
    if(k==='credits') return true;
    const Sv=typeof WgPlaySave==='object'? WgPlaySave : null, why=Sv && Sv.whyNot? Sv.whyNot() : '';
    if(k==='return') return why==='dead';
    if(k==='save') return why==='dead' || why==='dialogue' || why==='chargen' || !!(typeof WgMenus==='object' && WgMenus.open);
    return false;
  },
  _fromMain:false,      // Options was opened from the main menu: its OK goes back to it
  _fromTitle:false,     // the same for the first main menu, before a game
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
  /** Whether Esc opens the main menu over what is up (0x597f20): Menu Mode, or a container that is no companion's. The other
   *  windows (dialogue, barter, rest, questions, the quick keys, a quantity) turn it away. */
  overMenus(){
    const M=typeof WgMenus==='object'? WgMenus : null;
    if(!M || (M.modOver && M.modOver())) return false;
    return M._dlg && M._dlg.length? !!(M.plainContainer && M.plainContainer()) : !!M.open;
  },
  /** The main menu up: true when it opened. */
  main(){
    const M=typeof WgMenus==='object'? WgMenus : null;
    if(!M || this.mainShown() || this.shown() || !this.free()) return false;
    const col=wgEl('div', {style:'display:flex;flex-direction:column;align-items:center'});
    for(const [k, w] of this.MAIN){
      if(this.hides(k)) continue;
      const off=this.mainOff(k), b=this.mainButton(k, w, off);
      b.onclick=()=>this.mainPick(k);
      col.appendChild(b);
    }
    // No frame and no backing: only the pictures, in the middle of the screen (0x5fb660 empties the frame's picture; 0.5, 0.5).
    M.dialog('MenuOptions', '', [], '', col);
    return true;
  },
  /** One main menu button: its word, and its picture once the install's is read. */
  mainButton(k, w, off){
    const b=wgEl('button', {'data-el':'MenuOptions_'+k, 'data-main':k, title:off, disabled:off? '' : null, style:'width:120px;height:50px;flex:none'}, w);
    if(off) b.disabled=true;
    this.mainArt(b, k);
    return b;
  },
  /** The install's pictures for a button (0x5fb660), when it has them: the word until then. */
  mainArt(b, k){
    const P=typeof WgPlay==='object'? WgPlay : null, m=this.MAIN.find(x=>x[0]===k); if(!P || !P.art || !m) return;
    const one=async n=>{ for(const x of ['.tga', '.dds']){ const u=await Promise.resolve(P.art('textures/menu_'+n+x)).catch(()=>null); if(u) return u; } return null; };
    Promise.all(['', '_over', '_pressed'].map(s=>one(m[2]+s))).then(([idle, over, down])=>{
      if(!idle || !b.isConnected) return;
      const img=wgEl('img', {src:idle, alt:b.textContent, draggable:'false', style:'display:block;width:120px;height:50px'});
      const show=u=>()=>{ if(!b.disabled) img.src=u||idle; };
      b.onpointerenter=show(over); b.onpointerleave=show(idle); b.onpointerdown=show(down); b.onpointerup=show(over);
      b.style.cssText+=';padding:0;border:0;background:none'; if(b.disabled) b.style.opacity='.5';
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

  /** Its buttons: the game's with no game going (0x5fc540: no Return and no Save), and Wraithguard's Start, the start form. */
  TITLE:[['new', 'New'], ['load', 'Load'], ['options', 'Options'], ['start', 'Start'], ['credits', 'Credits'], ['exit', 'Exit']],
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
   *  behind the buttons (cs-ghidra/ui_menus_and_video.md 12.5, settled), which stand in the middle, 95 % of the room left
   *  above them (`positionYProportional` 0x5fb660). Black when the install has none. True when up. */
  title(){
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(!P || !P.on || this.titleShown()) return false;
    const back=wgEl('div', {id:'wgPlayTitle', 'data-el':'MenuOptions', style:'position:fixed;inset:0;z-index:60;background:#000;display:flex;flex-direction:column;align-items:center'});
    const img=wgEl('img', {alt:'', style:'position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:none'});
    back.appendChild(img);
    if(P.art) (async()=>{
      for(const f of ['textures/menu_morrowind.tga', 'textures/menu_morrowind.dds']){
        const u=await Promise.resolve(P.art(f)).catch(()=>null);
        if(u){ if(back.isConnected){ img.src=u; img.style.display='block'; } return; }
      }
    })();
    const col=wgEl('div', {'data-el':'MenuOptions_col', style:'position:relative;display:flex;flex-direction:column;align-items:center'});
    for(const [k, w] of this.TITLE){
      const b=this.mainButton(k, w, this.titleOff(k));
      b.onclick=()=>this.titlePick(k);
      col.appendChild(b);
    }
    const room=n=>wgEl('div', {style:'flex:'+n+' 1 0'});
    back.append(room(95), col, room(5));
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
    // The game asks before it ends here too (0x5fda70); New does not, with no game to lose (0x5fcc40).
    if(k==='exit') return this.ask(this.word('sMessage2', 'Leave Play?'), ()=>{ this.closeTitle(); P.leave(); });
    // Options stands over the splash with the buttons away, as the game hides the menu under it (0x5fd4f0).
    if(k==='options'){ this._fromTitle=true; if(!this.show()){ this._fromTitle=false; return false; } this._title.querySelector('[data-el=MenuOptions_col]').style.visibility='hidden'; return true; }
    this.closeTitle();
    if(k==='new') return WgChargen.newGame();
    if(k==='load') return WgPlaySave.loadMenu(()=>this.title());
    if(k==='start') return P.card();
    return false;
  },
  /** A question over the main menu with the game's Yes and No; `yes` runs on Yes (the game's MenuMessage takes no Esc). */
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
    // The questions' words are the game's: sNotifyMessage54 (0x5fcc40) and sMessage2 (0x5fda70). The dead are not asked.
    if(k==='new' && this.hides('return')){ this.closeMain(); WgChargen.newGame(); return true; }
    if(k==='new') return this.ask(this.word('sNotifyMessage54', 'Start a new game? What is not saved will be lost.'), ()=>{ this.closeMain(); WgChargen.newGame(); });
    if(k==='exit') return this.ask(this.word('sMessage2', 'Leave Play?'), ()=>{ this.closeMain(); if(typeof WgPlay==='object' && WgPlay.leave) WgPlay.leave(); });
    return false;
  },

  /* ---- the console ---------------------------------------------------------------------------- */

  _con:null,            // the console's element while it is up
  _sel:null,            // the reference picked: {key, id}
  _out:[],              // the lines shown: {text, kind}
  _hist:[],             // the lines typed
  /** The game's console words that are not script functions (its own help list, 0x504a00, and 0x5028a0's switch); those not in
   *  `COMMANDS` are said not to be run. */
  CONSOLE_ONLY:new Set(['bc', 'betacomment', 'pt', 'purgetextures', 'sa', 'showanimation', 'tb', 'toggleborders', 'tg', 'togglegrid', 'tl', 'togglelights',
    'ts', 'togglesky', 'tw', 'toggleworld', 'sct', 'stopcelltest', 'ssg', 'showscenegraph', 't3d', 'testthreedmodels', 'tcb', 'togglecollisionboxes',
    'tcg', 'togglecollisiongrid', 'tcs', 'togglecombatstats', 'tfh', 'togglefullhelp', 'tds', 'toggledialoguestats', 'tdt', 'toggledebugtext',
    'tks', 'togglekillstats', 'tlf', 'toggleloadfade', 'tms', 'togglemagicstats', 'tpg', 'togglepathgrid', 'tso', 'togglescriptoutput',
    'tst', 'togglestats', 'tts', 'toggletexturestring', 'tvm', 'togglevanitymode', 'twa', 'togglewater', 'twf', 'togglewireframe',
    'moto', 'moveonetoone', 'testcells', 'testinteriorcells', 'togglescripts', 'filljournal', 'menutest', 'outputrefcounts', 'outputobjcounts']),
  /** The console-only commands Play runs: name -> its function, given the words after it (quotes taken off), as the game's
   *  handlers do them (cs-ghidra/ui_menus_and_video.md 14.6). SaveGame, LoadGame and QuitGame take Play's own saves and page. */
  COMMANDS:{
    coc(a){ return this.centerOn(a.join(' ')); }, centeroncell(a){ return this.centerOn(a.join(' ')); },
    coe(a){ return this.centerOnExterior(a); }, centeronexterior(a){ return this.centerOnExterior(a); },
    tgm(){ return this.flip('god', 'God Mode'); }, togglegodmode(){ return this.flip('god', 'God Mode'); },
    tcl(){ return this.collision(); }, togglecollision(){ return this.collision(); },
    tai(){ return this.flip('aiOff', 'AI', true); }, toggleai(){ return this.flip('aiOff', 'AI', true); },
    ra(){ return this.resetActors(); }, resetactors(){ return this.resetActors(); },
    tm(){ return this.toggleMenus(); }, togglemenus(){ return this.toggleMenus(); },
    sv(){ return this.showVars(); }, showvars(){ return this.showVars(); },
    show(a){ return this.showOne(a[0]); },
    sg(){ return this.showGroup(false); }, showgroup(){ return this.showGroup(false); },
    st(){ return this.showGroup(true); }, showtargets(){ return this.showGroup(true); },
    ori(){ return this.refInfo(); }, outputrefinfo(){ return this.refInfo(); },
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
  /** A switch of the scripts' (`god`, `aiOff`) turned, said as the game says it ("God Mode -> On"; `inverted`: On when off). */
  flip(key, label, inverted){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S){ this.print('The scripts are not running.', 'error'); return true; }
    S[key]=!S[key];
    if(key==='god') S._godV=null;
    this.print(label+' -> '+((inverted? !S[key] : S[key])? 'On' : 'Off'));
    return true;
  },
  /** ToggleCollision (0x118, cs-ghidra/archive/r73_reading_list.md 5.2): collision off for everyone and their speeds zeroed. No
   *  one collides or falls (73_wg_scripts.js `collideOff`), the player does not jump and goes along the look's pitch at its
   *  usual pace (06_gl.js `noclip`). On again, everyone is put on the ground: the player here (`ground`), the others by
   *  73_wg_scripts.js `groundAll`. */
  collision(){
    const R=typeof App==='object' && App.R; if(!R){ this.print('No view to walk in.', 'error'); return true; }
    R.noclip=!R.noclip;
    if(R.fly && R.fly.vel) R.fly.vel=[0, 0, 0];
    if(R.walkSt){ R.walkSt.vz=0; R.walkSt.mom=null; R.walkSt.z0=null; }
    if(!R.noclip){
      this.ground(R);
      if(typeof WgScripts==='object' && WgScripts.groundAll) WgScripts.groundAll();
    }
    R.dirty=true;
    this.print('Collision -> '+(R.noclip? 'Off' : 'On'));
    return true;
  },
  /** The player put on the ground: on the floor under the feet, else on the land when it is above them. True when it stands.
   *  TODO.md "tcl": how the game finds the ground here is not read (as `groundAll`). */
  ground(R){
    if(!R._eye || !R._floorAt || !R._moveEye || typeof WALK!=='object'){ if(R.walkSt) R.walkSt.ground=false; return false; }
    const e=R._eye(), feet=e[2]-WALK.eye;
    let z=R._floorAt(e[0], e[1], feet);
    const land=R.groundZ? R.groundZ(e[0], e[1]) : null;
    if(land!=null && isFinite(land) && (z==null || z<land)) z=land;
    if(z==null || !isFinite(z)){ if(R.walkSt) R.walkSt.ground=false; return false; }
    R._moveEye([0, 0, z-feet]);
    if(R.walkSt) R.walkSt.ground=true;
    return true;
  },
  /** CenterOnCell: the cell of that name, an interior or a named exterior (the install's cell list, `resolveName`; an
   *  exact name first), or the square of an exterior (`game_centerOnCell` 0x45d2d0). */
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
    // Facing north, on the land or on the water over it (0x45d2d0).
    const rot=0, pos=[(x+0.5)*C, (y+0.5)*C, null];
    P.goCell({kind:'ext', x, y, name:named? named.name||'' : '', label:(named && named.name? named.name+'  ' : '')+'('+x+', '+y+')'}, ()=>({pos, rot}));
    return true;
  },
  /** Where CenterOnCell stands the player in a room `sc`: at its first DoorMarker, else at its first reference, facing north
   *  (0x45d2d0). */
  inside(sc){
    const refs=[]; for(const c of (sc && sc.cells)||[]) for(const r of c.refs||[]) if(r && r.pos) refs.push(r);
    const at=refs.find(r=>String(r.id||'').toLowerCase()==='doormarker') || refs[0];
    return {pos:at? [0, 1, 2].map(i=>+at.pos[i]||0) : [0, 0, 0], rot:0};
  },
  /** ToggleFogOfWar: the maps show all of every square they have, explored or not (for the session). */
  fog(){
    const W=typeof WgPlayMap==='object'? WgPlayMap : null; if(!W || !W.toggleFog){ this.print('No map to show.', 'error'); return true; }
    this.print('Fog of War -> '+(W.toggleFog()? 'Off' : 'On'));
    return true;
  },
  /** FillMap: every named outside cell marked on the world map, as ShowMap marks one (0x5028a0 case 0x13e, 0x4c8480). */
  fillMap(){
    const W=typeof WgPlayMap==='object'? WgPlayMap : null; if(!W || !W.markAll){ this.print('No map to fill.', 'error'); return true; }
    this.print('FillMap: '+W.markAll()+' places marked');
    return true;
  },
  /** FixMe: the player put 128 units off, on the first side of four that is free: ahead at first, then right, behind, left,
   *  each call going on from the side the last one took; the facing stays, and with no side free nothing moves (0x5028a0 case
   *  0x131, 0x45d490). The game tries a side with a ray at the eye's height; Play asks that the body can stand there. */
  _fixSide:2,
  fixMe(){
    const R=typeof App==='object' && App.R, P=this.playing(); if(!P) return true;
    if(!R || !R._floorAt || !R._blocked || !R._eye || typeof WALK!=='object'){ this.print('No view to walk in.', 'error'); return true; }
    const e=R._eye(), feet=e[2]-WALK.eye, at=this.freeSpot(R, e, feet, P.headingFor && R.cam? P.headingFor(R.cam.az) : 0);
    if(!at){ this.print('FixMe: no side is free.', 'error'); return true; }
    R._moveEye([at[0]-e[0], at[1]-e[1], at[2]+WALK.eye-e[2]]);
    if(R.walkSt){ R.walkSt.vz=0; R.walkSt.mom=null; R.walkSt.ground=true; }
    R.dirty=true;
    this.print('FixMe: moved '+Math.round(Math.hypot(at[0]-e[0], at[1]-e[1]))+' units');
    return true;
  },
  /** The first free side of `e` (the eye; `feet` its feet) for a body facing `az` (clockwise from north): [x, y, floor]. */
  freeSpot(R, e, feet, az){
    const NEXT=[3, 2, 0, 1], DEG=[0, 180, 270, 90];   // the sides' order and angles (0x45d5f0, 0x78847c)
    for(let k=0, side=NEXT[this._fixSide]; k<4; k++, side=NEXT[side]){
      const a=(+az||0)+DEG[side]*Math.PI/180, x=e[0]+128*Math.sin(a), y=e[1]+128*Math.cos(a), f=R._floorAt(x, y, feet+128);
      if(f==null || feet-f>=300) continue;   // a drop of fFallDamageDistanceMin
      const eye=[x, y, f+WALK.eye];
      if([[16, 0], [-16, 0], [0, 16], [0, -16]].every(([dx, dy])=>!R._blocked(eye, f, dx, dy))){ this._fixSide=side; return [x, y, f]; }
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
  /** ResetActors: every actor loaded put back at the place its plugin gives it, stopped; it is not turned, healed or raised,
   *  and a fight goes on (`ProcessManager::resetActor` 0x570f40). */
  resetActors(){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !S.actors){ this.print('The scripts are not running.', 'error'); return true; }
    for(const A of S.actors.values()){
      if(A.key==='player' || A.dead || !A.t || (S.here && !S.here(A))) continue;
      const r=S.refOf? S.refOf(A.t) : null; if(!r || !r.pos) continue;
      A._route=null; A._post=null; A._back=false;
      S.place(A.t, {pos:r.pos.slice()});
    }
    this.print('Actors Reset');
    return true;
  },
  _tm:false,            // ToggleMenus has the menus hidden
  /** ToggleMenus (0x11e, 0x583e24; cs-ghidra/archive/r73_reading_list.md 5.2): every window, the HUD, the tooltips and the cursor
   *  hidden (the page's `wg-tm`, 95_wg_play.js's rules), an open dialogue shut (0x5be5b0) and the console with them; opening the
   *  console brings them all back (`console`, 0x5b2d90). */
  toggleMenus(){
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(!P || !P._hud){ this.print('No HUD to hide.', 'error'); return true; }
    const off=!this._tm;
    this.print('Menus -> '+(off? 'Off' : 'On'));
    this.menusHidden(off);
    return true;
  },
  /** The menus hidden (`off`) or shown again. */
  menusHidden(off){
    off=!!off; this._tm=off;
    if(typeof document==='object' && document.body) document.body.classList.toggle('wg-tm', off);
    if(!off) return false;
    if(typeof WgTalk==='object' && WgTalk.open && WgTalk.close) WgTalk.close();   // 0x5be5b0
    if(typeof WgMenus==='object' && WgMenus.hideTip) WgMenus.hideTip();
    this.closeConsole();
    return true;
  },
  /** A number as the console shows a variable: a short or a long whole, a float to four places (0x5028a0). */
  num4(l){ const v=l && typeof l==='object'? +l.v||0 : +l||0, k=String((l && l.kind)||'').charAt(0); return k==='s' || k==='l'? String(Math.trunc(v)) : v.toFixed(4); },
  /** The running script of the picked object, or null. */
  picked(){ const S=typeof WgScripts==='object'? WgScripts : null, x=this._sel, it=x && S && S.inst && S.inst.get(x.key); return it && it.locals? it : null; },
  /** One script's variables, a line each. */
  listVars(it, id){
    // The locals as 73_wg_scripts.js keeps them: a Map of name -> {kind, v}, made at the script's first run.
    const name=it.script||id||'', vars=typeof it.locals.entries==='function'? [...it.locals.entries()] : Object.entries(it.locals), at=l=>'slf'.indexOf(String((l && l.kind)||'f').charAt(0));
    if(!vars.length){ this.print('No variables in script '+name); return; }
    for(const [k, l] of vars.slice().sort((a, b)=>at(a[1])-at(b[1]))) this.print(name+'->'+k+' = '+this.num4(l));
  },
  /** ShowVars: the picked object's script's variables, shorts, longs, then floats; with none picked, or one with no script,
   *  every global and the running global scripts' variables (0x5028a0 case 0x10e). */
  showVars(){
    const S=typeof WgScripts==='object'? WgScripts : null, it=this.picked();
    if(it){ this.listVars(it, this._sel.id); return true; }
    if(!S || !S.state || typeof (S.state.globals||{}).entries!=='function'){ this.print('The scripts are not running.', 'error'); return true; }
    this.print('--- Globals');
    for(const [k, g] of S.state.globals) this.print((g.name||k)+' = '+this.num4(g));
    this.print('--- Global scripts');
    for(const [k, run] of S.globalRun||[]) if(run && run.locals) this.listVars(run, k);
    return true;
  },
  /** Show x: one variable of the picked object's script, or a global (case 0x10d). */
  showOne(name){
    const S=typeof WgScripts==='object'? WgScripts : null, k=String(name||'').toLowerCase(), it=this.picked();
    if(!k){ this.print('Show needs a variable.', 'error'); return true; }
    const l=it && it.locals.get && [...it.locals].find(([n])=>String(n).toLowerCase()===k);
    if(l){ this.print((it.script||this._sel.id)+'->'+l[0]+' = '+this.num4(l[1])); return true; }
    const g=S && S.global? S.global(k) : null;
    if(g) this.print((g.name||name)+' = '+this.num4(g)); else this.print('No variable '+name+'.', 'error');
    return true;
  },
  /** ShowGroup, ShowTargets: the ids of the picked actor's friends, or of those it fights (cases 0x133, 0x134). */
  showGroup(foes){
    const S=typeof WgScripts==='object'? WgScripts : null, x=this._sel, A=x && S && S.actors && S.actors.get(x.key);
    if(!A){ this.print('Pick an actor in the view first.', 'error'); return true; }
    const ids=foes? (A.enemies||[]).map(e=>e.player? 'player' : e.id) : S.allies(A.t).filter(B=>B!==A).map(B=>B.key==='player'? 'player' : B.id);
    for(const id of ids) this.print(String(id));
    if(!ids.length) this.print('None.', 'quiet');
    return true;
  },
  /** OutputRefInfo: the picked object, its file and its cell (case 0x13b; the game also gives its two file indexes). */
  refInfo(){
    const S=typeof WgScripts==='object'? WgScripts : null, x=this._sel;
    if(!x){ this.print('OutputRefInfo needs a picked object.', 'error'); return true; }
    const r=S && S.refByKey? S.refByKey(x.key) : null;
    this.print('Reference - '+x.id);
    this.print('  key - '+x.key);
    this.print('  cell - '+(S && S.cellOf? S.cellOf(this.self())||'outside' : '?'));
    if(r && r.pos) this.print('  at - '+r.pos.map(v=>(+v||0).toFixed(2)).join(', '));
    return true;
  },
  /** A line's value printed: a function that answers one. */
  answers(fn){ return /^get/.test(fn) || fn==='menumode' || fn==='cellchanged' || fn==='onactivate' || fn==='onpcadd' || fn==='onpcequip' || fn==='onpcdrop' || fn==='ondeath' || fn==='onknockout' || fn==='onmurder' || fn==='samefaction' || fn==='hasitemequipped' || fn==='isactor' || fn==='isfemale' || fn==='isguard' || fn==='iswerewolf' || fn==='playerisinjail'; },
  /** The functions whose answer the game prints whole ("%s >> %0.0f"); the others have two places (0x505770). */
  WHOLE:new Set(['xbox', 'pcget3rdperson', 'getmasserphase', 'getsecundaphase', 'getattacked', 'getcommondisease', 'getblightdisease', 'getdetected']),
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
        this.print(s.raw.replace(/^.*?->\s*/, '').split(/[\s,]+/)[0]+' >> '+(typeof v==='number'? v.toFixed(this.WHOLE.has(s.fn)? 0 : 2) : v));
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
    if(this._tm) this.menusHidden(false);   // opening the console brings back what ToggleMenus hid (0x5b2d90)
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
    this.end(); this.drawCross();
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
      // The game's Esc does nothing while a question or the save's name is up (0x41b00f: MenuMessage, MenuInputSave).
      if(this.askShown() || (typeof WgMenus==='object' && WgMenus._dlg && WgMenus._dlg.some(x=>x.name==='MenuInputSave'))){ e.preventDefault(); return; }
      // The save and load lists go back to the main menu (95_wg_play_save.js), as their Cancel does.
      if(typeof WgPlaySave==='object' && WgPlaySave.shown()){ e.preventDefault(); if(WgMenus._dlg.some(x=>x.name==='MenuLoad')) WgPlaySave.cancel(); else WgPlaySave.back(); return; }
      if(this.shown()){ e.preventDefault(); this.close(true); return; }
      if(this.mainShown()){ e.preventDefault(); this.closeMain(); return; }
      if(P.inWorld && !P.inWorld() && !this.overMenus()) return;
      if(this.main()) e.preventDefault();
    };
    window.addEventListener('keydown', this._kd);
  },
  end(){
    if(this._kd){ window.removeEventListener('keydown', this._kd); this._kd=null; }
    this.closeConsole(); this.close(); this.closeMain(); this.closeTitle();
    if(this._tm) this.menusHidden(false);
    this._sel=null;
  },
};
