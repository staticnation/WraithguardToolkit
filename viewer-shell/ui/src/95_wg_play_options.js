/* =====================================================================================
   Wraithguard: Play's Options window and console (PLAY_PLAN.md P4).

   - Options: Esc with nothing up opens it, as the game's Esc opens its menu; Shift+Esc lets the mouse go (95_wg_play.js,
     Static 2026-12-24), so a plain Esc is the game's and the mouse stays the game's mouse. The sound sliders are the Preview's own three (master, effects, music), the difficulty is the
     fight's (95_wg_play_fight.js), Always Run the one its key turns, Subtitles Morrowind.ini's [General] Subtitles for the
     session; the "all topics" switch and the videos' switch are Wraithguard's own. The world holds while it is up.
     The window's parts and words are a guess after OpenMW's settings window (the game's MenuPrefs builder is not read).
   - Console: the key left of 1 (scan code 0x29, one of the three fixed keys, cs-ghidra/archive/r50_ui.md 5) shows or hides
     it. A line runs as a one-line script (73_wg_scripts.js), with the object clicked in the view as its reference, as the
     game's console takes the picked one; `player->` and any id work as in a script. A function that answers a value
     prints it. The console-only commands (coc, tgm, tcl and the rest) are not run yet.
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
  /** The window's settings, as {id: value}: what the rows show and change. */
  values(){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    const out={};
    for(const [k] of this.SOUND) out[k]=this.volume(k);
    out.difficulty=F? F.difficulty() : 0;
    out.alwaysRun=!!(P && P._alwaysRun);
    out.subtitles=!!(T && T.subtitles && T.subtitles());
    out.allTopics=!!(T && T.allTopics && T.allTopics());
    out.videos=!!(P && P.videosOn && P.videosOn());
    return out;
  },
  /** One setting changed: true when it took. */
  set(k, v){
    const P=typeof WgPlay==='object'? WgPlay : null, F=typeof WgPlayFight==='object'? WgPlayFight : null, T=typeof WgTalk==='object'? WgTalk : null;
    if(this.SOUND.some(x=>x[0]===k)) return this.setVolume(k, v);
    if(k==='difficulty'){ if(!F) return false; F.setDifficulty(Math.max(-100, Math.min(100, +v||0))); return true; }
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
    ret.onclick=()=>this.close();
    M.dialog('MenuPrefs', W('sOptions', 'Options'), [
      wgEl('div', {class:'wg-head', style:'margin:2px 0'}, W('sAudio', 'Audio')),
      this.SOUND.map(([k, , w, d])=>slider(k, W(w, d), 0, 100)),
      wgEl('div', {class:'wg-head', style:'margin:8px 0 2px'}, W('sPrefs', 'Preferences')),
      slider('difficulty', W('sDifficulty', 'Difficulty'), -100, 100),
      check('alwaysRun', W('sAlwaysRun', 'Always Run')),
      check('subtitles', W('sSubtitles', 'Subtitles'), 'Morrowind.ini\'s [General] Subtitles, for this session (the file is only read)'),
      wgEl('div', {class:'wg-head', style:'margin:8px 0 2px'}, 'Wraithguard'),
      check('allTopics', 'All topics in dialogue', 'Not the game\'s rule: the game lists only the topics the player has learned'),
      check('videos', 'The logos and the intro', 'Whether Play plays the logos on entering and the intro on a new game'),
      wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:10px'}, ret)],
      'min-width:340px;max-width:min(92vw,460px);max-height:86vh');
    return true;
  },
  close(){
    if(!this.shown()) return false;
    WgMenus.undialog('MenuPrefs');
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    if(typeof WgTalk==='object' && WgTalk.open && WgTalk.draw) WgTalk.draw();
    return true;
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
    if(!S || !S.parse || !S.block){ this.print('The scripts are not running.', 'error'); return this._out.slice(-1); }
    const name='(console)';
    // Said again each time: the scripts' log keeps a skipped function's line once a script.
    if(S._logged) for(const k of [...S._logged]) if(k.startsWith(name+'|')) S._logged.delete(k);
    let sc;
    try{ sc=S.parse('begin console\n'+text+'\nend'); }catch(e){ this.print(String((e && e.message)||e), 'error'); return this._out.slice(-1); }
    const st=(sc && sc.body)||[];
    if(!st.length){ this.print('Nothing to run in that line.', 'error'); return this._out.slice(-1); }
    const s=st[0];
    if(s.k==='call' && this.CONSOLE_ONLY.has(s.fn)){ this.print(s.raw.split(/\s+/)[0]+' is a console command Play does not run yet.', 'error'); return this._out.slice(-1); }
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
    // After the windows' own Esc (each closes itself first): a plain Esc no one took. Shift+Esc is Play's, which lets the mouse go.
    this._kd=e=>{
      if(!P.on || e.repeat) return;
      if(e.code==='Backquote' && !typing(e.target)){
        e.preventDefault();
        if(this._con) this.closeConsole(); else this.console();
        return;
      }
      if(e.code!=='Escape' || e.shiftKey || e.defaultPrevented || typing(e.target)) return;
      if(this.shown()){ e.preventDefault(); this.close(); return; }
      if(P.inWorld && !P.inWorld()) return;
      if(this.show()) e.preventDefault();
    };
    window.addEventListener('keydown', this._kd);
  },
  end(){
    if(this._kd){ window.removeEventListener('keydown', this._kd); this._kd=null; }
    this.closeConsole(); this.close();
    this._sel=null;
  },
};
