/* =====================================================================================
   Wraithguard: Play (PLAY_PLAN.md, phase P1). A tab beside Editor where the Cell Preview becomes a
   game you walk around in.

   What P1 holds:
   - the tab, `wgPlayMode`, enter and leave (nothing is written to any plugin);
   - the start form: a cell, a spot, the character (stats, a preset or a save) and the camera;
   - the player as an actor of the Scripts' world (`WgScripts.actorOf({player:true})`);
   - the game's key map (the 34 actions, their default scan codes, the registry's packed form),
     for the walking body (`R.playKeys`); Auto Run (`R.playHeld`); the mouse at the game's rate (`R.playLook`);
   - Toggle POV tapped or held (the camera's swing round the player), and the first person's drop while sneaking;
   - the game's collision rules: 46 degree slope limit, 32 unit step (cs-ghidra/archive/r50_ui.md 6);
   - doors: a pure plan for a teleport door and the cell change through it; locks, keys, traps and sounds;
   - message boxes and the cell's name, timed as the game times them (cs-ghidra/archive/r52_misc.md 11);
   - the game's camera: FOV 75, the third person 180 units behind the head with no zoom, pulled in by what is in the
     way (cs-ghidra/archive/r52_followups.md 6); a jump's fatigue off the fatigue bar (cs-ghidra/archive/r52_magic.md);
   - the HUD in the game's proportions and the install's own colors (Morrowind.ini [FontColor]) and art: the
     crosshair mesh's texture, the compass arrow, the sneak icon and the weapon and magic slots in the game's thin border;
   - the game's videos (96_wg_video.js): the two logos on entering, the intro on a new game when
     Morrowind.ini's [PreLoad] names a first cell, and the install's videos listed on the start form.

   Facts come from the game's binary notes (cs-ghidra/archive/r50_ui.md); menu art, fonts, colors and the
   INI are read from the user's install at run time and never shipped. Keys are NOT in
   Morrowind.ini: the game keeps them in the registry (cs-ghidra/archive/r50_ui.md 5); these are its defaults.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlay={
  on:false,
  session:null,          // {form, started, cell}: the Play session in hand
  _hud:null, _card:null, _timer:0,

  /* ---- the game's keys (cs-ghidra/archive/r50_ui.md 5) ---------------------------------------------------- */

  /** The 34 actions in the game's index order: [registry value name, id used here]. */
  ACTIONS:[['Forward','forward'], ['Back','back'], ['SlideLeft','left'], ['SlideRight','right'], ['Use','use'], ['Activate','activate'],
    ['Ready Item','readyItem'], ['Ready Magic','readyMagic'], ['Crouch/Sneak','sneak'], ['Run','run'], ['Always Run','alwaysRun'],
    ['Auto Run','autoRun'], ['Jump','jump'], ['Next Weapon','nextWeapon'], ['Prev Weapon','prevWeapon'], ['Next Spell','nextSpell'],
    ['Prev Spell','prevSpell'], ['Toggle POV','pov'], ['Menu Mode','menu'], ['Journal','journal'], ['Rest','rest'], ['Quick Menu','quickMenu'],
    ['Quick1','quick1'], ['Quick2','quick2'], ['Quick3','quick3'], ['Quick4','quick4'], ['Quick5','quick5'], ['Quick6','quick6'],
    ['Quick7','quick7'], ['Quick8','quick8'], ['Quick9','quick9'], ['Quick10','quick10'], ['QuickSave','quickSave'], ['QuickLoad','quickLoad']],
  /** The game's defaults (`resetControls`): slot 1 as [device, code], device 0 keyboard (a DirectInput scan code), 1 mouse button. */
  DEFAULTS:{forward:[0,0x11], back:[0,0x1f], left:[0,0x1e], right:[0,0x20], use:[1,0], activate:[0,0x39], readyItem:[0,0x21], readyMagic:[0,0x13],
    sneak:[0,0x1d], run:[0,0x2a], alwaysRun:[0,0x3a], autoRun:[0,0x10], jump:[0,0x12], nextWeapon:[0,0x1b], prevWeapon:[0,0x1a], nextSpell:[0,0x0d],
    prevSpell:[0,0x0c], pov:[0,0x0f], menu:[1,1], journal:[0,0x24], rest:[0,0x14], quickMenu:[0,0x3b],
    quick1:[0,2], quick2:[0,3], quick3:[0,4], quick4:[0,5], quick5:[0,6], quick6:[0,7], quick7:[0,8], quick8:[0,9], quick9:[0,10], quick10:[0,11],
    quickSave:[0,0x3f], quickLoad:[0,0x43]},
  /** The game's joystick defaults, slot 2 (`resetControls`, cs-ghidra/ui_menus_and_video.md 13.1): action -> joystick button. */
  JOY_DEFAULTS:{use:1, activate:0, readyItem:2, readyMagic:3, sneak:4, run:5, jump:6, pov:9, journal:7, rest:8},
  /** A DirectInput joystick button as the browser's standard pad numbers it. Guess (TODO.md): an XInput pad
   *  through DirectInput gives A B X Y LB RB Back Start LS RS as 0-9 with the triggers on an axis, the standard layout 0-5,
   *  then 8 9 10 11 (its 6 and 7 are the triggers). */
  JOY_STD:[0, 1, 2, 3, 4, 5, 8, 9, 10, 11],
  joyStd(b){ return b<0? -1 : b<this.JOY_STD.length? this.JOY_STD[b] : b+2; },
  /** The hat (POV) as the game reads it (0x406dc0): a binding's code of 0x20 or more is a direction of the hat in steps of 45
   *  degrees, not a button; a diagonal counts for both its neighbors. Guess (TODO.md): 0x20 is up and the codes go clockwise
   *  (0x21 up-right, 0x22 right, ... 0x27 up-left), DirectInput's own POV order, and codes past 0x27 (a second hat?) hold
   *  nothing. The browser has no POV: the standard pad's D-pad (buttons 12 up, 13 down, 14 left, 15 right) is taken as the hat
   *  (TODO.md: a raw pad's hat, which some browsers give as an axis). Its direction: 0 to 7 clockwise from up, -1 centered. */
  HAT:0x20,
  hatDir(p){
    const b=i=>{ const x=p && p.buttons && p.buttons[i]; return !!x && (typeof x==='object'? (x.pressed || x.value>0.5) : +x>0.5); };
    const x=(b(15)? 1 : 0)-(b(14)? 1 : 0), y=(b(12)? 1 : 0)-(b(13)? 1 : 0);
    if(!x && !y) return -1;
    return [[7, 0, 1], [6, -1, 2], [5, 4, 3]][1-y][x+1];
  },
  /** Whether the hat held in `dir` holds the code (0x20 + 0 to 7): that direction, or a diagonal's two neighbors too. */
  hatHolds(code, dir){
    const k=code-this.HAT;
    if(k<0 || k>7 || dir<0) return false;
    return k===dir || (dir%2===1 && (k===(dir+1)%8 || k===(dir+7)%8));
  },
  /** Whether the pad holds the game's joystick code: a button (`joyStd`) under 0x20, the hat's direction from 0x20 up. */
  joyHeld(p, code){
    if(code<0) return false;
    if(code>=this.HAT) return this.hatHolds(code, this.hatDir(p));
    const b=p && p.buttons && p.buttons[this.joyStd(code)];
    return !!b && (typeof b==='object'? (b.pressed || b.value>0.5) : +b>0.5);
  },
  /** Morrowind.ini's joystick lines in `[General]` (the player's constructor, 0x565ed5-0x565eed): `Joystick X Turns` (1
   *  without a line, on only at 1), `Joystick Look Up/Down` (6) and `Joystick Look Left/Right` (3). The two look axes are read,
   *  not used: Play looks with the right stick (TODO.md). */
  JOY_INI:{xTurns:true, lookUD:6, lookLR:3},
  iniJoystick(text){
    const out=Object.assign({}, this.JOY_INI), seen=new Set(),
      keys={'joystick x turns':'xTurns', 'joystick look up/down':'lookUD', 'joystick look left/right':'lookLR'};
    let sec='';
    for(const raw of String(text||'').split(/\r?\n/)){
      const l=raw.trim(), h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].trim().toLowerCase(); continue; }
      if(sec!=='general' || l[0]===';') continue;
      const e=l.indexOf('='); if(e<0) continue;
      const id=keys[l.slice(0, e).trim().toLowerCase()]; if(!id || seen.has(id)) continue;
      seen.add(id);   // the first line of a name counts, as GetPrivateProfileInt reads it
      // The leading whole number, 0 when there is none (GetPrivateProfileInt).
      const m=/^\s*(-?\d+)/.exec(l.slice(e+1)), v=m? parseInt(m[1], 10) : 0;
      out[id]=id==='xTurns'? v===1 : v;
    }
    return out;
  },
  _joyIni:null,
  joyIni(){ return this._joyIni || this.JOY_INI; },
  /** The joystick buttons in force, action -> the game's button number: the defaults, then the registry's slot 2 where it is a
   *  joystick's (device 2; any other there leaves the action without a button), then the player's changes (`wgPlayJoy`). */
  joymap(over){
    const m={};
    for(const [name, id] of this.ACTIONS){
      m[id]=this.JOY_DEFAULTS[id]!=null? this.JOY_DEFAULTS[id] : -1;
      const dw=this._regKeys && this._regKeys[name]; if(dw==null) continue;
      const s=this.unpack(dw).slot2;
      m[id]=s.dev===2? s.code : -1;
    }
    if(over===undefined){ try{ over=JSON.parse(localStorage.getItem('wgPlayJoy')||'{}'); }catch(_){ over={}; } }
    for(const [id, v] of Object.entries(over||{})) if(id in m && Number.isFinite(+v)) m[id]=+v|0;
    return m;
  },
  /** Whether the pad drives the player now (49_wg_gamepad.js asks every frame): in the world, no menu up. Menus keep the pad's
   *  own page navigation. */
  padOwns(){
    return !!(this.on && this.session && this.session.started && !this._going && !this.loadingScreen()
      && !(typeof WgTalk==='object' && WgTalk.open) && !(typeof WgMenus==='object' && WgMenus.holds()));
  },
  _padHeld:new Set(),
  /** One action pressed or let go from the pad: as its keyboard key would be (a key event the page's own listeners take),
   *  Use through the fight and Menu Mode through the menus when they are on the mouse. */
  padAct(id, down){
    if(down===this._padHeld.has(id)) return;
    if(down) this._padHeld.add(id); else this._padHeld.delete(id);
    const code=this.codeOf(id);
    if(code){ window.dispatchEvent(new KeyboardEvent(down? 'keydown' : 'keyup', {key:code, code, bubbles:true, cancelable:true})); return; }
    if(id==='use' && typeof WgPlayFight==='object'){ if(down) WgPlayFight.press(); else WgPlayFight.release(); return; }
    if(id==='menu' && down && typeof WgMenus==='object' && WgMenus.toggle) WgMenus.toggle();
  },
  /** Everything the pad holds let go (a menu opened, Play left, the pad gone). */
  padRelease(){ this.stickSpeed=1; for(const id of [...this._padHeld]) this.padAct(id, false); },
  /** A stick's axis as DirectInput gives it to the game (`gamepadEnumCallback` 0x407010: from -100 to 100, a tenth of it dead). */
  joyAxis(v){ v=Math.max(-1, Math.min(1, +v||0)); const a=Math.abs(v); return a<=0.1? 0 : Math.trunc(Math.sign(v)*(a-0.1)/0.9*100); },
  stickSpeed:1,         // how fast the left stick walks: 0 to 1 of the pace (06_gl.js `_walkStep`)
  /** A frame of the pad in the world (49_wg_gamepad.js `apply`; 0x568910): its buttons by the joystick bindings (`joymap`); the
   *  left stick past its dead zone holds the four move actions, at the pace times the axis pushed farther x 0.02 (half way is
   *  the whole pace), and past 98 of 100 holds Run too; the right stick turns as the mouse does, a fifth of the axis in counts
   *  a frame, here at 60 frames a second. With Morrowind.ini's `Joystick X Turns` on (1, the default) the left stick's X turns
   *  the view instead of sliding. A binding of 0x20 or more is the hat's (`joyHeld`). (The game asks its INI's `Use Joystick` first, 0 in the retail one, and looks by the
   *  axes the INI names; Play reads any pad, the right stick the look.) */
  pad(p, dt, look){
    const map=this.joymap(), turns=this.joyIni().xTurns;
    const [lx, ly, rx, ry]=[0, 1, 2, 3].map(i=>this.joyAxis((p.axes||[])[i]));
    const want=new Map(), far=Math.max(Math.abs(lx), Math.abs(ly));
    for(const [, id] of this.ACTIONS){ const b=map[id]; if(b>=0) want.set(id, (want.get(id)||false) || this.joyHeld(p, b)); }
    // `Joystick X Turns` on: the left stick's X turns the view, as the right stick's does, and does not slide.
    const stick={forward:ly<0, back:ly>0, left:!turns && lx<0, right:!turns && lx>0, run:far>98};
    for(const [id, on] of Object.entries(stick)) want.set(id, (want.get(id)||false) || on);
    for(const [id, on] of want) this.padAct(id, on);
    this.stickSpeed=far? Math.min(1, far*0.02) : 1;
    if(rx || ry || far) this.active();
    const R=typeof App==='object' && App.R;
    const tx=turns? lx : 0;   // Guess (TODO.md): the left stick turns at the look's rate, a fifth of the axis in counts a frame
    if(R && R.turn && dt>0 && (rx || ry || tx)){ const m=this.mouse(), n=v=>Math.trunc(v*0.2)*60*dt; R.turn(-(n(rx)+n(tx))*m.h, n(ry)*m.v*(m.flip? -1 : 1), true); }
  },
  /** DirectInput scan code -> the browser's KeyboardEvent.code. */
  SCAN:(()=>{
    const m={0x01:'Escape', 0x0c:'Minus', 0x0d:'Equal', 0x0e:'Backspace', 0x0f:'Tab', 0x1a:'BracketLeft', 0x1b:'BracketRight', 0x1c:'Enter',
      0x1d:'ControlLeft', 0x27:'Semicolon', 0x28:'Quote', 0x29:'Backquote', 0x2a:'ShiftLeft', 0x2b:'Backslash', 0x33:'Comma', 0x34:'Period',
      0x35:'Slash', 0x36:'ShiftRight', 0x37:'NumpadMultiply', 0x38:'AltLeft', 0x39:'Space', 0x3a:'CapsLock', 0x45:'NumLock', 0x46:'ScrollLock',
      0x4a:'NumpadSubtract', 0x4e:'NumpadAdd', 0x53:'NumpadDecimal', 0x57:'F11', 0x58:'F12', 0x9d:'ControlRight', 0xb7:'PrintScreen', 0xb8:'AltRight',
      0xc7:'Home', 0xc8:'ArrowUp', 0xc9:'PageUp', 0xcb:'ArrowLeft', 0xcd:'ArrowRight', 0xcf:'End', 0xd0:'ArrowDown', 0xd1:'PageDown', 0xd2:'Insert', 0xd3:'Delete'};
    '1234567890'.split('').forEach((c, i)=>{ m[2+i]='Digit'+c; });
    'QWERTYUIOP'.split('').forEach((c, i)=>{ m[0x10+i]='Key'+c; });
    'ASDFGHJKL'.split('').forEach((c, i)=>{ m[0x1e+i]='Key'+c; });
    'ZXCVBNM'.split('').forEach((c, i)=>{ m[0x2c+i]='Key'+c; });
    for(let i=0;i<10;i++) m[0x3b+i]='F'+(i+1);
    ['Numpad7','Numpad8','Numpad9'].forEach((c, i)=>{ m[0x47+i]=c; });
    ['Numpad4','Numpad5','Numpad6'].forEach((c, i)=>{ m[0x4b+i]=c; });
    ['Numpad1','Numpad2','Numpad3','Numpad0'].forEach((c, i)=>{ m[0x4f+i]=c; });
    return m;
  })(),
  /** The registry's DWORD for one action, unpacked (`saveKeybinds` 0x406430, `loadKeybind` 0x407650): bytes high to low are
   *  slot 1 device+1, slot 1 code+1, slot 2 device+1, slot 2 code+1, 0 for unset. Slot 2 is the joystick's. */
  unpack(dw){
    dw=dw>>>0;
    const dev=b=>{ const v=b&0xff; return (v===0 || v>10)? -1 : v-1; }, code=b=>{ const v=b&0xff; return (v===0 || v>0xfe)? -1 : v-1; };
    return {slot1:{dev:dev(dw>>>24), code:code(dw>>>16)}, slot2:{dev:dev(dw>>>8), code:code(dw)}};
  },
  /** Packs it again (the game's own save). */
  pack(s1, s2){
    const f=v=>v>=0? v+1 : 0;
    return (((f(s1.dev)<<24)|(f(s1.code)<<16)|(f(s2.dev)<<8)|f(s2.code))>>>0);
  },
  /** The player's keys as the game saved them in the registry (`game_keys`), action name -> packed DWORD, or null. */
  _regKeys:null,
  async readKeys(){
    try{ let r=await Engine.call('game_keys'); if(typeof r==='string') r=JSON.parse(r); this._regKeys=r||null; }catch(_){ this._regKeys=null; }
    // What was already shown of them.
    const el=this._card && this._card.querySelector('#plKeys'); if(el) el.textContent=this.keyHint();
    if(this.on && typeof App==='object' && App.syncVpHint) App.syncVpHint();
  },
  /** The key map in force: the defaults, then the game's own rebound keys (slot 1, keyboard or mouse; an unset one is
   *  unbound), then the player's changes (`wgPlayKeys`, a JSON object action -> [device, code]) laid over. */
  keymap(over){
    const m={};
    for(const [name, id] of this.ACTIONS){
      m[id]=(this.DEFAULTS[id]||[0,-1]).slice();
      const dw=this._regKeys && this._regKeys[name]; if(dw==null) continue;
      const s=this.unpack(dw).slot1;
      m[id]=s.dev===0 || s.dev===1? [s.dev, s.code] : [0, -1];
    }
    if(over===undefined){ try{ over=JSON.parse(localStorage.getItem('wgPlayKeys')||'{}'); }catch(_){ over={}; } }
    for(const [id, v] of Object.entries(over||{})) if(m[id] && Array.isArray(v) && v.length===2) m[id]=[v[0]|0, v[1]|0];
    return m;
  },
  /** The browser's key name for an action's keyboard binding, or null (a mouse binding, or none). */
  codeOf(id, map){ const b=(map||this.keymap())[id]; return b && b[0]===0? (this.SCAN[b[1]]||null) : null; },
  /** The mouse button (the game's numbering: 0 left, 1 right, 2 middle) bound to an action, or -1. */
  mouseOf(id, map){ const b=(map||this.keymap())[id]; return b && b[0]===1? b[1] : -1; },
  /** The actions a KeyboardEvent.code runs. */
  actionsFor(code, map){
    map=map||this.keymap();
    const out=[]; for(const [, id] of this.ACTIONS){ const c=this.codeOf(id, map); if(c && c===code) out.push(id); }
    return out;
  },
  /** What a person reads for a binding: "W", "Left Mouse", "Caps Lock". */
  label(b){
    if(!b || b[1]<0) return 'none';
    if(b[0]===1) return ['Left Mouse','Right Mouse','Middle Mouse'][b[1]] || ('Mouse '+(b[1]+1));
    if(b[0]===2) return 'Joystick '+(b[1]+1);
    const c=this.SCAN[b[1]]; if(!c) return 'Key 0x'+b[1].toString(16);
    return c.replace(/^Key|^Digit/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  },

  /** What the key hint lists: the actions (one, or several under one word) and the word for them. */
  HINT:[[['forward', 'left', 'back', 'right'], 'move'], [['readyItem'], 'ready weapon'], [['readyMagic'], 'ready magic'], [['use'], 'use: swing or cast'],
    [['activate'], 'activate'], [['menu'], 'menu'], [['jump'], 'jump'], [['sneak'], 'sneak'], [['journal'], 'journal'], [['rest'], 'rest']],
  /** Play's keys in one line as they are bound now (`keymap`): the start form's and the view's bottom hint (11_events.js). */
  keyHint(map){
    map=map||this.keymap();
    return this.HINT.map(([ids, what])=>ids.map(id=>this.label(map[id])).join(' ')+' '+what).join(' \u00b7 ');
  },

  /* ---- the walking body's rules ---------------------------------------------------------- */

  /** What the game's physics world holds: the walkable slope (cos 46 degrees at the world object +0x1c), the step (32.0 at 0x7b1e1c) and
   *  the distance under which the feet count as on the floor (64.0 at 0x7b1e18), cs-ghidra/archive/r50_ui.md 6. */
  RULES:{slopeDeg:46, step:32, ground:64},
  slopeCos(){ return Math.cos(this.RULES.slopeDeg*Math.PI/180); },
  /** A floor is standing ground when its normal's up component is above the limit's cosine. */
  walkable(nz){ return Math.abs(+nz)>this.slopeCos(); },
  /** The up component of the land's normal at (x, y) from its heights `h(x, y)` a quarter step round it. */
  landNormalZ(h, x, y, e){
    e=e||16;
    const hx0=h(x-e, y), hx1=h(x+e, y), hy0=h(x, y-e), hy1=h(x, y+e);
    if(![hx0, hx1, hy0, hy1].every(v=>v!=null && isFinite(v))) return null;
    const gx=(hx1-hx0)/(2*e), gy=(hy1-hy0)/(2*e);
    return 1/Math.sqrt(1+gx*gx+gy*gy);
  },
  /** Whether a step onto a floor `rise` higher with up-normal `nz` is refused: a rise too steep to stand on. A floor lower than,
   *  or level with, the feet is always allowed (the body walks down a slope it could not climb: the game slides it). */
  slopeBlocks(rise, nz){ return rise>1 && nz!=null && !this.walkable(nz); },
  /** Whether a floor `rise` above the feet is within a step. */
  stepOk(rise){ return rise<=this.RULES.step; },

  /** Run or walk: the game walks unless Run is held, and Always Run flips that (and Auto Run walks on by itself). */
  running(held){ return !!(held.run) !== !!(held.alwaysRun); },

  /* ---- the mouse's rate (cs-ghidra/archive/r52_misc.md 10) ------------------------------------------- */

  /** The game turns by radians = mouse counts x sensitivity, with no frame time and no other factor (`playerGameInputHandler`
   *  0x568910): across by `Horizontal Sensitivity` (the world controller's +0xec), up and down by `Mouse Sensitivity` (+0xe8),
   *  both 0.002 (the constructor 0x40dcbc) unless the registry has the player's; `Mouse Flip Y` negates the up and down. */
  SENSITIVITY:0.002,
  /** The rates in force: {h, v, flip}, the registry's (`game_keys`, Windows) or the game's own. */
  mouse(){
    const g=this._regKeys||{}, rate=v=>{ v=+v; return isFinite(v) && v>0 && v<1? v : this.SENSITIVITY; };
    return {h:rate(g['Horizontal Sensitivity']), v:rate(g['Mouse Sensitivity']), flip:g['Mouse Flip Y']===true || g['Mouse Flip Y']===1};
  },
  /** Radians for a pixel the pointer moves, [across, up and down], for the renderer's look (06_gl.js `playLook`). A pixel is taken
   *  as `ratio` mouse counts (the screen's device pixels a page pixel: a guess, as the system's pointer speed stands between
   *  the two); `scale` is the Preview's look speed, 1 unless it was moved, so at its default the rate is the game's. */
  lookRates(ratio, scale){
    const m=this.mouse(), k=(+ratio>0? +ratio : 1)*(+scale>0? +scale : 1);
    if(this._swing && this.swingRates) return this.swingRates(k);
    return [m.h*k, m.v*k*(m.flip? -1 : 1)];
  },

  /* ---- Auto Run (cs-ghidra/archive/r45_magic.md 4.4) ----------------------------------------------------- */

  /** A press of Auto Run turns it on or off; while on, Forward is held for the player whenever no direction key is, and a
   *  direction key held or pressed turns it off (`playerGameInputHandler` 0x568910, +0x5b8). Nothing moves while the
   *  controls are off or a menu holds the world; it stays on for after. */
  _autoRun:false,
  toggleAutoRun(){
    if(typeof WgScripts==='object' && WgScripts.controlsOff) return false;   // the controller does not run (+0x5b0)
    this._autoRun=!this._autoRun;
    return true;
  },
  /** The keys the walking body reads (06_gl.js `playHeld`): the held ones, with Forward while Auto Run is on. */
  autoRunKeys(keys){
    const k=keys||{};
    if(!this._autoRun) return k;
    if(k.W || k.S || k.A || k.D){ this._autoRun=false; return k; }
    if((typeof WgScripts==='object' && WgScripts.controlsOff) || (typeof WgMenus==='object' && WgMenus.holds()) || (typeof WgTalk==='object' && WgTalk.open)
      || (typeof WgPlayFight==='object' && WgPlayFight.stuck())) return k;
    return Object.assign({}, k, {W:true});
  },

  /* ---- the sneak's drop (cs-ghidra/archive/r62_first_person.md 1, cs-ghidra/archive/r58_open.md 8) ------------------------------ */

  /** In the first person a sneaking player's eye and body stand `i1stPersonSneakDelta` x race height lower (`updateCameraTransforms`
   *  0x542e60); the third person's pivot does not move. The setting is the load order's, else the game's 10. */
  sneakDrop(){
    const M=typeof WgMenus==='object'? WgMenus : null, d=M && M.gm? M.gm('i1stPersonSneakDelta', 10) : 10;
    return Math.max(0, +d||0)*this.raceHeight();
  },

  /* ---- doors ----------------------------------------------------------------------------- */

  /** A teleport door's plan, the pure part of going through it: `door` is a reference's door data
   *  ({cell, pos, rot}: the Preview's own, `doorTarget` in 18_cellpreview.js). Null for a door that goes nowhere.
   *  `cell` is the load spec, `pos` where the player stands and `rot` the heading (the ESM's, clockwise from +Y). */
  doorPlan(door, cellSize){
    if(!door || !Array.isArray(door.pos)) return null;
    const C=cellSize||8192, raw=String(door.cell==null? '' : door.cell);
    const pos=[+door.pos[0]||0, +door.pos[1]||0, +door.pos[2]||0];
    const rot=(Array.isArray(door.rot) && +door.rot[2]) || (typeof door.rot==='number'? door.rot : 0);
    if(raw.trim()) return {kind:'int', cell:'int:'+raw, name:raw, pos, rot};
    const x=Math.floor(pos[0]/C), y=Math.floor(pos[1]/C);
    return {kind:'ext', cell:x+','+y, x, y, pos, rot};
  },
  /** The camera heading (the Preview's `az`: the eye's bearing from the pivot) for a player facing `rot`. The player looks along
   *  (sin rot, cos rot), the eye is behind it. */
  azFor(rot){ return Math.atan2(Math.cos(rot), Math.sin(rot))+Math.PI; },
  /** Exterior cell of a world position. */
  cellAt(x, y, cellSize){ const C=cellSize||8192; return [Math.floor(x/C), Math.floor(y/C)]; },

  /* ---- activation and doors ---------------------------------------------------------------- */

  reach:192,            // iMaxActivateDist: the load order's (`game_settings`' activate), else the game's usual 192
  FADE:1000,            // ms: the fade out before a cell change and in after it (cs-ghidra/archive/r50_play_research.md 2.4)
  _going:false,
  async readReach(){
    try{
      let g=await Engine.call('game_settings'); if(typeof g==='string') g=JSON.parse(g);
      const v=+(g && g.activate); if(v>0) this.reach=v;
      const p=(g && g.play)||{};
      if(+p.fMessageTimePerChar>0) this.msgPerChar=+p.fMessageTimePerChar;
      this._words=p.words||{};
    }catch(_){}
  },
  /** A game setting's word (the load order's), else the game's English. */
  WORDS:{sTo:'to', sLockLevel:'Lock Level', sUnlocked:'Unlocked', sTrapped:'Trapped', sKeyUsed:'used to open lock', sTeleportDisabled:'You cannot teleport from here'},
  word(k){ return (this._words && this._words[k]) || this.WORDS[k]; },
  /** What stands under the crosshair within reach of the head: the Preview's pick, or null. */
  target(){
    const R=App.R; if(!R || !R.pickRay || !R._eye || !R.cameraLook) return null;
    const h=R.pickRay(R._eye(), R.cameraLook(), this.reach+1);
    return h && h.t<=this.reach? h : null;
  },
  /** Where a teleport door leads, as the Preview's cell picker names it (18_cellpreview.js `doorTarget`). */
  leads(door){ return door && typeof doorTarget==='function'? doorTarget(door) : null; },
  /** The aimed thing's lock now (73_wg_scripts.js `lockState`: the plugins' and what scripts did). */
  lockOf(obj){
    const S=typeof WgScripts==='object'? WgScripts : null;
    return S && S.lockState && obj? S.lockState({key:obj.refKey||obj.key, _ref:{lock:obj.lock}}) : {locked:false, level:0, data:false};
  },
  isLocked(obj){ if(typeof WgPlayFight==='object') WgPlayFight.peek(obj);   // the reference's own fields, asked ahead
    return this.lockOf(obj).locked; },
  /** Whether the reference's trap is still set. */
  isTrapped(obj){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null;   // 95_wg_play_fight.js takes traps off
    return !!(obj && obj.lock && obj.lock.trap && !(F && F._noTrap && F._noTrap.has(obj.refKey||obj.key)));
  },
  /** A door's or container's lock row (cs-ghidra/archive/r70_open_rows.md, H): locked, "Lock Level: N"; unlocked, "Lock Level:
   *  Unlocked" (sLockLevel with sUnlocked, not sUnlocked alone). Which unlocked ones show it is M (TODO.md "Tooltips"):
   *  those where a level remains, as cs-ghidra/archive/r52_misc.md 9 has it. Null for none. */
  lockLine(st){
    if(!st) return null;
    if(st.locked) return this.word('sLockLevel')+': '+st.level;
    return st.level>0? this.word('sLockLevel')+': '+this.word('sUnlocked') : null;
  },
  /** The tooltip's lines for what is aimed at, or null: a door's name, where a load door leads, its lock and trap
   *  (cs-ghidra/archive/r52_misc.md 9, the rows' order M); an actor's name. */
  tipFor(hit){
    const o=hit && hit.obj, to=o && this.leads(o.door);
    // An item or container's (95_wg_play_menus.js), else an actor's name (95_wg_play_talk.js).
    if(!to && !(o && o.doorDef)) return o && ((typeof WgMenus==='object' && WgMenus.tipFor(o)) || (typeof WgTalk==='object'? WgTalk.tipFor(o) : null));
    const name=(o.doorDef && o.doorDef.name) || '', lines=name? [name] : [];
    if(to){ if(name) lines.push(this.word('sTo')); lines.push(to.label||to.name); }
    const lk=this.lockLine(this.lockOf(o)); if(lk) lines.push(lk);
    if(this.isTrapped(o)) lines.push(this.word('sTrapped'));
    return lines.length? lines : null;
  },
  /** A sound record of the load order, at the player, through the Preview's sound. */
  sound(id){
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(id && S && S.sound) S.sound(String(id), 1, {player:true});
  },
  /** The Activate key (`obj`: activated again once its fields are in). Activating anything ends the player's
   *  Invisibility (cancelInvis 0x52d200). */
  activate(obj){
    if(!obj && typeof WgScripts==='object' && WgScripts.controlsOff) return false;   // DisablePlayerControls: the Activate key is ignored, the tooltip stays (`checkPlayerActivationTarget` 0x41ca50)
    if(this._going || (typeof WgTalk==='object' && WgTalk.open) || (typeof WgMenus==='object' && WgMenus.holds())) return false;   // nothing behind a menu
    const h=obj? null : this.target(), o=obj||(h && h.obj);
    const P=(typeof WgScripts==='object' && WgScripts.actors)? WgScripts.actors.get('player') : null;
    if(o && P && typeof WgMagic==='object' && WgMagic.cancelInvis) WgMagic.cancelInvis(WgScripts, P, 'it activates');
    if(o && typeof WgPlayFight==='object' && WgPlayFight.activateHook(o)) return true;   // its lock, trap, owner
    if(o && typeof WgMenus==='object' && WgMenus.activate(o)) return true;   // an item, a container, a body, a script's OnActivate
    if(o && o.doorDef && !o.door) return this.useDoor(o);   // a swinging door
    if(o && !this.leads(o.door) && typeof WgTalk==='object') return WgTalk.activate(o);   // someone to talk to
    if(!o || !this.leads(o.door)) return false;
    if(this.isLocked(o)){ this.sound('LockedDoor'); return false; }
    this.goThrough(o.door, o.doorDef);
    return true;
  },
  /* ---- swinging doors (cs-ghidra/archive/r52_misc.md 9, 14) ------------------------------------------- */

  SWING:{angle:Math.PI/2, speed:Math.PI/2},   // a quarter turn at a quarter turn a second (`updateDoorMovement` 0x4e7210)
  _doors:new Map(),   // ref key -> {t, def, base, a, dir}: how far it stands from its placed angle, and which way it goes
  _swingRaf:0,
  /** A swinging door activated (`Reference::activate` 0x4e9610): closed or closing, it opens with the open sound; open or
   *  opening, it closes with the close sound; the other sound is stopped first. */
  useDoor(o){
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(!S || !S.place || !o || !o.refKey) return false;
    if(this.isLocked(o)){ this.sound('LockedDoor'); return false; }
    let d=this._doors.get(o.refKey);
    // Put back by a reset of the Scripts since: it is where it was placed again.
    if(d && Math.abs(S.rotOf(d.t)[2]-(d.base+d.a))>1e-3) d=null;
    if(!d){
      // Key and id only: `place` takes a `_ref` as the reference it moves, and a lock-only stand-in has no key or position,
      // so the door would never be drawn turning (Static 2026-12-25: the sounds played and the door stood shut). The lock
      // is read from `o` (`isLocked` above).
      const t={key:o.refKey, id:o.id};
      d={t, def:o.doorDef||{}, base:S.rotOf(t)[2], a:0, dir:0};
      this._doors.set(o.refKey, d);
    }
    const open=d.dir<0 || (d.dir===0 && d.a<=0.01);
    const id=open? d.def.open : d.def.close, other=open? d.def.close : d.def.open;
    if(other && S.oneShotsStop) S.oneShotsStop(d.t, String(other).toLowerCase());
    if(id && S.sound) S.sound(String(id), 1, d.t);
    d.dir=open? 1 : -1;
    this.swingLoop();
    return true;
  },
  /** The door's drawn box in its own space and its scale, or null while it is not drawn. */
  doorBox(d){
    const picks=(App.R && App.R.pickables)||null;
    if(d._of!==picks){ d._of=picks; const o=(picks||[]).find(x=>x.refKey===d.t.key); d._box=o && o.visAabb? {b:o.visAabb, s:+o.scale||1} : null; }
    return d._box;
  },
  /** How far `p` (world units, the feet) stands from the door `d` turned by `a`, level with the ground; Infinity above or below it. */
  doorGap(d, p, a, box){
    const S=WgScripts, q=S.posOf(d.t), r=S.rotOf(d.t), m=refMatrix([0,0,0], [r[0], r[1], d.base+a], 1), v=[p[0]-q[0], p[1]-q[1], p[2]-q[2]];
    const l=i=>(m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2])/box.s, x=l(0), y=l(1), z=l(2), b=box.b;
    if(z>b.z1 || z+this.BODY_TALL/box.s<b.z0) return Infinity;
    return Math.hypot(Math.max(b.x0-x, 0, x-b.x1), Math.max(b.y0-y, 0, y-b.y1))*box.s;
  },
  /* A body against a door (cs-ghidra/world_and_cells.md 8.3): the actor's own collision box, half its width and its height. The
     box is the skeleton's, not scaled by the race (`MACT::setupCollision` 0x52b9d0); these are base_anim's (OpenMW's default
     actor size). `DOOR_AHEAD`: how far ahead along its step a stopped walker's door is looked for, `DOOR_NEAR`: how far off a
     door is looked at at all (Play's own; the game sweeps the body). `DOOR_ASK`: how long a walker waits for a door's script
     it asked (Play's own: the game asks again at each touch). `ASIDE`: a step out of an opening leaf's way (0x5510a7). */
  DOOR_BODY:29, BODY_TALL:133, DOOR_AHEAD:[0, 25, 50], DOOR_NEAR:400, DOOR_ASK:1250, ASIDE:{ms:500},
  /** Who is in the way of the door `d` turning on to `a`: touched, and on the side the leaf moves to (cs-ghidra/archive/r67_teleports.md 3). */
  inDoorWay(d, a){
    const S=WgScripts, box=this.doorBox(d); if(!box) return [];
    const hit=t=>{ const p=S.posOf(t), g=this.doorGap(d, p, a, box); return g<this.DOOR_BODY && g<this.doorGap(d, p, d.a, box)-1e-6; };
    const out=[]; if(hit({player:true})) out.push({key:'player'});
    for(const A of S.actors.values()) if(A.key!=='player' && !A.dead && A.t && !S.disabled.has(A.key) && (S.cellHere? S.cellHere(A) : S.here(A)) && hit(A.t)) out.push(A);   // `cellHere`: cs-ghidra/archive/r71_theft_and_stairs.md
    return out;
  },
  /** Whether the actor opens swinging doors it walks into (`WalkingVsActivator` 0x550df0): an NPC, or a creature with the Biped
   *  or the Weapon and Shield flag, in a fight, with a package that is no wander and not done, or in the lasting state a
   *  fight leaves (on its way back to its post). */
  opensDoors(A){
    if(!A || A.dead || !(A.tag==='NPC_' || (A.tag==='CREA' && A.biped))) return false;
    return !!(A.combat || A._arrest || A._back || (A.ai && !A.ai.done && A.ai.kind!=='wander'));
  },
  _npcAsked:new Map(),   // door ref key -> the door's pick: its script was asked OnActivate by an NPC, so its `Activate` swings it
  /** The swinging door an actor walks into, activated as the game does it (0x550df0, then the plain activation 0x4e9610;
   *  cs-ghidra/world_and_cells.md 8.3): one with a lock record only when it is locked and the actor carries its key (then
   *  unlocked for good, its trap taken off with it; a creature's key opens nothing); its script asked first when it has
   *  OnActivate (then its own `Activate` swings it, `npcActivated`); else it opens, or shuts when it stands open. One already
   *  opening is left. True while the leaf turns: the actor waits (Play's own; the game's walks on against it). */
  npcDoor(A, p, fx, fy){
    const S=WgScripts, picks=(App.R && App.R.pickables)||[], now=performance.now();
    if(A._doorWait){
      const d=this._doors.get(A._doorWait.key);
      if((d && d.dir) || A._doorWait.until>now) return true;
      A._doorWait=null;
    }
    if(!this.opensDoors(A)) return false;
    for(const o of picks){
      if(!o || !o.doorDef || o.door || !o.refKey || S.disabled.has(o.refKey)) continue;
      const t={key:o.refKey, id:o.id, _ref:{lock:o.lock}}, q=S.posOf(t); if(Math.hypot(q[0]-p[0], q[1]-p[1])>this.DOOR_NEAR) continue;
      const d=this._doors.get(o.refKey) || {t, base:S.rotOf(t)[2], a:0, dir:0}, box=this.doorBox(d);
      if(!box || d.dir>0) continue;
      if(!this.DOOR_AHEAD.some(k=>this.doorGap(d, [p[0]+fx*k, p[1]+fy*k, p[2]], d.a, box)<this.DOOR_BODY)) continue;
      const st=S.lockState({key:o.refKey, _ref:{lock:o.lock}}), key=String((o.lock && o.lock.key)||'').toLowerCase();
      if(o.lock || st.data){
        if(!st.locked || !key || A.tag!=='NPC_' || !(A.items && A.items.get(key)>0)) return false;
        S.unlockRef(t);
        // The key just used takes the trap off too.
        const F=typeof WgPlayFight==='object'? WgPlayFight : null;
        if(F && F.trapOf && F.trapOf(o)){ F._noTrap.add(o.refKey); if(S.sound) S.sound('Disarm Trap', 1, t); }
      }
      const inst=S.inst && S.inst.get(o.refKey); let ask=0;
      if(inst && typeof WgMenus==='object' && WgMenus.scripted && WgMenus.scripted(inst)){
        inst._activate=true; this._npcAsked.set(o.refKey, o); ask=now+this.DOOR_ASK;
        if(S.say) S.say(A.id, 'do', A.id+' activates '+(o.id||'a door')+': its script is asked');
      }else if(!this.useDoor(o)) return false;
      A._doorWait={key:o.refKey, until:ask}; return true;
    }
    return false;
  },
  /** An NPC's Activate package (or a script's Activate with it) on a load door takes it through (the plain activation 0x4e9610's
   *  load door branch: the door's open sound at the player, then `cellChangeNonPlayerMobile` to the door's marker;
   *  cs-ghidra/archive/r77_open_rows.md 5). Walking into one does nothing (`npcDoor`). True when it went. The lock and trap come
   *  first, in the order anyone's activation takes them (0x4e9610; cs-ghidra/archive/r114_todo_guesses.md 5): the door's key in
   *  the NPC's own inventory unlocks it for good; still locked, the LockedDoor sound at the door and nothing more; then a trap
   *  goes off on the NPC and the door does not open that time, unless the key was just used, which disarms it. TODO(r77
   *  guess): a follower of the player is moved as one the player leads (`moveFollowers`). TODO(r114 guess): the trap's sounds
   *  (Disarm Trap, Open Lock Fail: the player's, `blocked`) are played at the door. */
  npcThroughDoor(A, t){
    const S=typeof WgScripts==='object'? WgScripts : null, V=typeof WgPlaySvc==='object'? WgPlaySvc : null;
    if(!this.on || !S || !V || !V.moveFollowers || !A || !t || !t.key) return false;
    const o=((App.R && App.R.pickables)||[]).find(x=>x && x.refKey===t.key && x.door), at=!o && S.sceneCellOf? S.sceneCellOf(t.key) : null;
    const door=(o && o.door) || (at && at.r && at.r.door), plan=door? this.doorPlan(door) : null;
    if(!plan || !this.leads(door)) return false;
    if(o && this.npcBlocked(S, A, o, t)) return false;
    this.sound(o && o.doorDef && o.doorDef.open);   // at the player, as the game plays it
    V.moveFollowers([A], plan.kind==='int'? plan.name : '', plan.pos, +plan.rot||0);
    if(S.say) S.say(A.id, 'do', A.id+' goes through '+(t.id||'a door')+' to '+(plan.kind==='int'? plan.name : plan.cell));
    return true;
  },
  /** An NPC's activation of a locked or trapped door (`npcThroughDoor`): true when it stops there. */
  npcBlocked(S, A, o, t){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, ref={key:o.refKey, _ref:{lock:o.lock}};
    const id=String((o.lock && o.lock.key)||'').toLowerCase();
    let used=false;
    if(this.isLocked(o) && id && A.items && (A.items.get(id)|0)>0){ S.unlockRef(ref); used=true; }
    if(this.isLocked(o)){ if(S.sound) S.sound('LockedDoor', 1, t); return true; }
    const trap=F && F.trapOf? F.trapOf(o) : '';
    if(!trap) return false;
    F._noTrap.add(o.refKey);
    if(used){ if(S.sound) S.sound('Disarm Trap', 1, t); return false; }
    if(S.sound) S.sound('Open Lock Fail', 1, t);
    if(F.spring) F.spring(S, A, trap);
    return true;
  },
  /** A door's script's `Activate` on itself after an NPC walked into it: the door swings. False when no NPC asked it. */
  npcActivated(t){
    const o=t && this._npcAsked.get(t.key); if(!o) return false;
    this._npcAsked.delete(t.key);
    return this.useDoor(o);
  },
  _asides:new Map(),   // actor key -> {A, until, dir}: stepping out of a moving leaf's way
  /** The way out of an opening leaf's way: square to the shut leaf, to the side it opens to, wherever the leaf stands now
   *  (`collideVsReferenceBBox` 0x551df0). The leaf runs from the hinge: the box's corner within 10 units of the origin; with
   *  neither there, by the quarter `p` stands in. */
  doorOut(d, p, box){
    const b=box.b, r=d.base, q=WgScripts.posOf(d.t); let lx=b.x1-b.x0, ly=b.y1-b.y0;
    if(Math.hypot(b.x1, b.y1)<10){ lx=-lx; ly=-ly; }
    else if(Math.hypot(b.x0, b.y0)>=10){
      const vx=p[0]-q[0], vy=p[1]-q[1], c=Math.cos(r), s=Math.sin(r), T=Math.PI*2, a=(Math.atan2(vx*s+vy*c, vx*c-vy*s)+T)%T;
      if(a>Math.PI/4 && a<Math.PI*1.25){ lx=-lx; ly=-ly; }
    }
    // A quarter turn the way the door opens, then the door's own turn.
    const nx=ly, ny=-lx, l=Math.hypot(nx, ny)||1, c=Math.cos(r), s=Math.sin(r);
    return [(nx*c+ny*s)/l, (ny*c-nx*s)/l];
  },
  /** Someone other than the player whom an opening leaf touches turns at once and runs out of its way (`WalkingVsActivator`
   *  0x5510a7), half a second from the last touch, its own walk held meanwhile (`asideNow`). */
  stepAside(A, d, box){
    const S=WgScripts, dir=this.doorOut(d, S.posOf(A.t), box);
    this._asides.set(A.key, {A, until:performance.now()+this.ASIDE.ms, dir, speed:typeof WgAI==='object' && WgAI.speeds? WgAI.speeds(A).run : 300});
    const rot=S.rotOf(A.t); rot[2]=Math.atan2(dir[0], dir[1]); S.place(A.t, {rot});
  },
  /** Whether the actor is stepping out of a door's way now: then its own walk waits (73_wg_scripts.js `stepTo`). */
  asideNow(A){ const s=A && this._asides.get(A.key); return !!s && s.until>performance.now(); },
  /** `dt` seconds of the steps aside; false when none is left. A wall or an object stops one, as it stops a walk. */
  asideStep(dt){
    const S=WgScripts, W=typeof WgWalk==='object'? WgWalk : null, o=(App._scene && App._scene.origin)||[0,0], now=performance.now();
    for(const [k, s] of this._asides){
      if(s.until<=now || s.A.dead || !S.actors.has(k)){ this._asides.delete(k); continue; }
      const p=S.posOf(s.A.t), dx=s.dir[0]*s.speed*dt, dy=s.dir[1]*s.speed*dt;
      if(W && W.aiBlocked && W.aiBlocked([p[0]-o[0], p[1]-o[1], p[2]], dx, dy)) continue;
      S.place(s.A.t, {pos:[p[0]+dx, p[1]+dy, p[2]]});
    }
    return this._asides.size>0;
  },
  /** `dt` seconds of every moving door; false when none moves. One with someone in its way goes no further, silent, and tries
   *  again the next frame; whoever an opening one touches but the player steps aside (a closing one only waits). */
  swingStep(dt){
    const S=WgScripts; let moving=dt<1 && this.asideStep(dt);
    for(const d of this._doors.values()){
      if(!d.dir) continue;
      const way=dt<1? this.inDoorWay(d, Math.max(0, Math.min(this.SWING.angle, d.a+d.dir*this.SWING.speed*dt))) : [];
      if(way.length){
        if(!d.jam && S.oneShotsStop) for(const id of [d.def.open, d.def.close]) if(id) S.oneShotsStop(d.t, String(id).toLowerCase());
        const box=this.doorBox(d);
        if(d.dir>0) for(const A of way) if(A.key!=='player' && A.t && box) this.stepAside(A, d, box);
        d.jam=moving=true; continue;
      }
      d.jam=false;
      d.a=Math.max(0, Math.min(this.SWING.angle, d.a+d.dir*this.SWING.speed*dt));
      const r=S.rotOf(d.t); r[2]=d.base+d.a; S.place(d.t, {rot:r});
      if((d.dir>0 && d.a>=this.SWING.angle) || (d.dir<0 && d.a<=0)){
        d.dir=0;
        // The body's collision shapes are built again round where the door now stands.
        const W=typeof WgWalk==='object'? WgWalk : null;
        if(W){ W._picksRef=null; if(W._ai) W._ai._picksRef=null; }
      }else moving=true;
    }
    return moving;
  },
  /** Runs while a door moves; the doors stand still in a menu, as the game's do. */
  swingLoop(){
    if(this._swingRaf || typeof requestAnimationFrame!=='function') return;
    let last=performance.now();
    const frame=()=>{
      this._swingRaf=0;
      if(!this.on) return;
      const now=performance.now(), dt=Math.min(0.1, Math.max(0, (now-last)/1000)); last=now;
      const S=typeof WgScripts==='object'? WgScripts : null;
      const held=(S && S.paused) || (typeof WgTalk==='object' && WgTalk.open) || (typeof WgMenus==='object' && WgMenus.holds && WgMenus.holds());
      if(held || this.swingStep(dt)) this._swingRaf=requestAnimationFrame(frame);
    };
    this._swingRaf=requestAnimationFrame(frame);
  },
  /** Through a load door as the player: the followers near enough come along (95_wg_play_services.js `followerList`). */
  goThrough(door, def){
    const V=typeof WgPlaySvc==='object'? WgPlaySvc : null;
    return this.goDoor(door, def, V && V.followerList && V.moveFollowers? V.followerList() : null);
  },
  /** Through a teleport door: fade out, the loading bar, the cell on the far side, the player at its marker, fade in.
   *  `party`: who is taken along; no one by a spell, jail or a script. */
  async goDoor(door, def, party){
    const plan=this.doorPlan(door), to=this.leads(door);
    if(!plan || !to || this._going) return false;
    this._going=this.arriving=true; if(typeof WgScripts==='object') WgScripts.jumped=true;
    this.shutMenus();
    this.sound(def && def.open);   // the door record's open sound, at the player
    const third=!!(App.R && App.R.thirdDist>0);
    try{
      await this.fade(1);
      this.loading(0.1);
      const before=App._scene, along=party && party.length && typeof WgPlaySvc==='object'? party : null;
      if(along) WgPlaySvc.moveFollowers(along, plan.kind==='int'? plan.name : '', plan.pos, +plan.rot||0);
      App.mode='cell'; App.cellSel=to; App._streamStep=null;
      // As `goThroughDoor` does: the build centers on the marker the player lands on.
      if(typeof CellKey==='object') App._doorAim={pos:plan.pos.slice(), rot:+plan.rot[2]||0, key:CellKey.doorKey(to)};
      if(typeof syncCellButton==='function') syncCellButton();
      schedulePreview();
      const ok=await this.sceneChanged(before);
      if(ok && this.on) await this.standing(plan.pos);
      this.loading(1);
      if(ok && this.on){
        this.place({pos:plan.pos, rot:plan.rot, third});
        if(along) WgPlaySvc.besidePlayer(along, WgScripts.posOf({player:true}), +plan.rot||0);
      }
      return ok;
    }finally{
      this.arriving=false;
      this.loading(null);
      await this.fade(0);
      this._going=false;
    }
  },
  /** The console's CenterOnCell and CenterOnExterior (95_wg_play_options.js `centerOn`): fade out, the cell `to` ({kind:'int',
   *  name} or {kind:'ext', x, y}) loaded, the player set down where `arrive(scene)` says, fade in. `arrive(null)` is asked
   *  before the load (an exterior's middle is known then, to aim the build), `arrive(App._scene)` after it: {pos, rot} in world
   *  units and radians, a pos with no height stands on the land there (OpenMW's `getHeightAt`). No sound, no one taken along.
   *  False when nothing loaded. */
  async goCell(to, arrive){
    if(!to || this._going || !this.on || !this.session || !this.session.started) return false;
    this._going=this.arriving=true; if(typeof WgScripts==='object') WgScripts.jumped=true;
    this.shutMenus();
    const third=!!(App.R && App.R.thirdDist>0);
    try{
      await this.fade(1);
      this.loading(0.1);
      const before=App._scene, aim=arrive(null);
      App.mode='cell'; App.cellSel=to; App._streamStep=null;
      if(aim && aim.pos && typeof CellKey==='object') App._doorAim={pos:aim.pos.slice(0, 2).concat(+aim.pos[2]||0), rot:+aim.rot||0, key:CellKey.doorKey(to)};
      if(typeof syncCellButton==='function') syncCellButton();
      schedulePreview();
      const ok=await this.sceneChanged(before);
      const plan=ok && this.on? arrive(App._scene) : null;
      if(plan && plan.pos){
        await this.standing(plan.pos);
        const R=App.R, o=(App._scene && App._scene.origin)||[0,0], pos=plan.pos.slice();
        if(pos[2]==null){
          const lx=pos[0]-o[0], ly=pos[1]-o[1], gz=R && R.groundZ? R.groundZ(lx, ly) : null;
          pos[2]=gz!=null && isFinite(gz)? gz : (R && R._floorAt? R._floorAt(lx, ly, 1e5) : null) || 0;
        }
        this.loading(1);
        if(this.on) this.place({pos, rot:+plan.rot||0, third});
      }else this.loading(1);
      return ok;
    }finally{
      this.arriving=false;
      this.loading(null);
      await this.fade(0);
      this._going=false;
    }
  },
  /** A load begins: Menu Mode's windows and an open book or the journal go (a script's or a spell's move can come with one up). */
  shutMenus(){
    if(typeof WgMenus==='object' && WgMenus.open) WgMenus.close();
    if(Boolean(globalThis.WgPlayBooks) && globalThis.WgPlayBooks.cur) globalThis.WgPlayBooks.close();
  },
  arriving:false,       // a cell change is under way and the player not yet put down: the body stands still (06_gl.js `_loop`)
  /** Waits for the collision round where the player will stand (71_wg_walk.js `near`; world units, null: where the camera is), 20
   *  seconds at most. Without it the floor found is the land under it: the sea bed below a ship, the ground inside a rock. */
  async standing(pos){
    const R=App.R, W=typeof WgWalk==='object'? WgWalk : null; if(!R || !W || !W.near) return false;
    const o=(App._scene && App._scene.origin)||[0,0], e=pos? null : R._eye(), was=this.arriving, t0=Date.now();
    let t=0; this.arriving=true;
    try{
      const ok=await Promise.race([W.near(e || [pos[0]-o[0], pos[1]-o[1]]).catch(()=>false), new Promise(r=>{ t=setTimeout(()=>r(false), 20000); })]);
      if(typeof WgLog==='object' && WgLog.add) WgLog.add('Play: '+(ok? 'the floor at the arrival came in ' : 'no collision at the arrival after ')+((Date.now()-t0)/1000).toFixed(1)+' s', ok? 'dim' : 'warn');
      return ok;
    }finally{ clearTimeout(t); this.arriving=was; }
  },
  /** Waits for another scene than `before` to be up and drawn (false after `max` ms). */
  async sceneChanged(before, max){
    const t0=Date.now();
    while(Date.now()-t0<(max||180000)){
      if(App._scene!==before && await this.sceneReady(200)) return true;
      await new Promise(r=>setTimeout(r, 120));
    }
    return false;
  },
  /** The screen black (1) or clear (0), over FADE ms. */
  fade(to){
    const h=this._hud, f=h && h.querySelector('.fade'); if(!f) return Promise.resolve();
    f.style.transition='opacity '+this.FADE+'ms linear'; f.style.opacity=String(to);
    return new Promise(r=>setTimeout(r, this.FADE));
  },
  /** The loading bar (the game's `MenuLoading`: a label and a fill, at 0.87 x 0.91 of the screen); null hides it. */
  loading(frac){
    const h=this._hud, box=h && h.querySelector('.load'); if(!box) return;
    box.hidden=frac==null;
    if(frac!=null && this._lookNote) this._lookNote.hidden=true;
    if(frac!=null) box.querySelector('i').style.width=Math.round(Math.max(0, Math.min(1, frac))*100)+'%';
  },

  /** How far the cell's load is (0 to 1, 16_gamedata_ui.js `Busy`), on whichever loading bar is up. */
  loadShare(frac){
    if(frac==null || !isFinite(frac)) return;
    const h=this._hud, box=h && h.querySelector('.load');
    if(box && !box.hidden) this.loading(Math.max(0.1, frac));
    if(typeof WgPlaySplash==='object' && WgPlaySplash.shown) WgPlaySplash.progress(Math.max(0.1, frac));
  },

  /** Mark, Recall and the Interventions (0x463580, 0x463650, 0x463820, 0x463900; cs-ghidra/archive/r67_teleports.md). Refused with a
   *  message while teleporting is off. Mark keeps the place, the facing and the cell; Recall with no mark, and an
   *  Intervention that finds no marker, do nothing and say nothing. An Intervention keeps the way the player faces. The player goes
   *  alone. */
  async teleport(what){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !this.session) return false;
    if(typeof WgChargen==='object' && WgChargen.off.has('teleport')){ this.say(this.word('sTeleportDisabled')); return false; }
    const at=S.posOf({player:true}), rz=S.rotOf({player:true})[2], c=App._scene && App._scene.centre, room=c && c.kind==='int'? String(c.name||'') : '';
    if(what==='mark'){ this.session.mark={cell:room, pos:at, rot:[0, 0, rz]}; S.say('', 'do', 'Mark: '+(room||'outside')+' '+at.map(Math.round).join(', '));
      if(typeof WgPlayMap==='object'){ WgPlayMap._hudAt=null; if(WgPlayMap.repaint) WgPlayMap.repaint(); } return true; }
    if(what==='recall') return this.session.mark? this.goDoor(this.session.mark) : false;
    const m=await this.marker(what==='divine'? 'DivineMarker' : 'TempleMarker');
    return m && this.on? this.goDoor({cell:m.cell, pos:m.pos, rot:[0, 0, rz]}) : false;
  },
  /** The marker the game goes to from here (`nearest_marker`, viewcore's usage.rs), or null. */
  async marker(id){
    const at=WgScripts.posOf({player:true}), c=App._scene && App._scene.centre;
    try{
      const r=await Engine.call('nearest_marker', {id, room:c && c.kind==='int'? String(c.name||'') : '', x:at[0], y:at[1]});
      return typeof r==='string'? JSON.parse(r) : r||null;
    }catch(e){ if(typeof WgLog==='object' && WgLog.add) WgLog.add('Play: '+id+' was not looked up: '+String((e && e.message)||e), 'warn'); return null; }
  },
  /** A script's Position or PositionCell on the player (73_wg_scripts.js): `pos` in world units, `deg` the
   *  heading in degrees, `cell` PositionCell's name (null for Position). False outside a Play session. */
  scriptMove(pos, deg, cell){
    if(!this.on || !this.session || !this.session.started) return false;
    const rot=(+deg||0)*Math.PI/180, third=!!(App.R && App.R.thirdDist>0);
    const at=App._scene && App._scene.centre, inside=!!(at && at.kind==='int');
    const want=String(cell||'').trim(), here=inside && (cell==null || String(at.name||'').toLowerCase()===want.toLowerCase());
    if(here){
      const o=App._scene.origin||[0,0], plan={pos, rot, third}, W=typeof WgWalk==='object'? WgWalk : null;
      const ok=this.place(plan);
      // Far off in the same room: put down again once the floor there is in.
      if(ok && W && W.worldAt && !W.worldAt(W, [pos[0]-o[0], pos[1]-o[1]])){ const sc=App._scene; this.standing(pos).then(()=>{ if(this.on && !this._going && App._scene===sc) this.place(plan); }); }
      return ok;
    }
    const name=want && this.isInterior(want)? want : '';
    this.goDoor({cell:name, pos, rot:[0, 0, rot]});
    return true;
  },

  /* ---- the player ------------------------------------------------------------------------ */

  ATTRS:['Strength','Intelligence','Willpower','Agility','Speed','Endurance','Personality','Luck'],
  /** The start form's defaults (a golden in the tests). */
  FORM:{cell:'', spot:'view', x:0, y:0, z:0, name:'Player', race:'Dark Elf', sex:'f', cls:'Acrobat', person:'first',
    attr:[50,50,50,50,50,50,50,50], athletics:30, acrobatics:30, sneak:30, level:1, preset:'trained'},
  /** Health, magicka and fatigue from the attributes (level 1, no race or birthsign multipliers): the game's sums. */
  vitals(attr, level){
    const [str, int, wil, agi, , end]=attr;
    const lv=Math.max(1, level|0);
    const hp=Math.floor((str+end)/2)+Math.floor(0.1*end*(lv-1));
    return {hp, mp:int, fp:str+wil+agi+end};
  },
  /** The plan for a form: where the player starts and as whom. Pure. */
  startPlan(f){
    f=Object.assign({}, this.FORM, f||{});
    const attr=(f.attr||this.FORM.attr).map(v=>Math.max(0, Math.min(255, Math.round(+v||0))));
    // A save's own health, magicka and fatigue (its maxima hold what the sums leave out: race, birthsign, spells),
    // while the form's attributes and level are still the save's.
    const now=f.now && f.now.level===Math.max(1, f.level|0) && f.now.attr.every((x, i)=>x===+attr[i])? f.now : null;
    const v=now? {hp:now.max[0], mp:now.max[1], fp:now.max[2]} : this.vitals(attr, f.level);
    const spec=String(f.cell||'').trim();
    let target=null;
    if(/^-?\d+\s*,\s*-?\d+$/.test(spec)) target=spec.replace(/\s+/g, '');
    else if(spec) target='name:'+spec;
    const pos=f.spot==='xyz'? [+f.x||0, +f.y||0, +f.z||0] : null;
    // A save's facing (its z rotation, radians) and what its player carries and has equipped (`fromSave`).
    const rot=pos && f.rot!=null && isFinite(+f.rot)? +f.rot : null;
    const carry=f.carry && (f.carry.inventory || f.carry.equipped)? Object.assign({}, f.carry, {inventory:f.carry.inventory||[], equipped:f.carry.equipped||[]}) : null;
    return {target, pos, rot, carry, third:f.person==='third', name:String(f.name||'Player'), race:String(f.race||''), sex:f.sex==='m'? 'm' : 'f', cls:String(f.cls||''),
      level:Math.max(1, f.level|0), attr, skills:{athletics:+f.athletics||0, acrobatics:+f.acrobatics||0, sneak:+f.sneak||0}, vitals:v,
      // What is left of each (health at least 1: a start is alive).
      now:now? [Math.max(1, now.cur[0]), now.cur[1], now.cur[2]] : null,
      // A save's 27 skills, with the form's three over them; null without (the dialogue then takes 30 for the rest).
      pcSkills:Array.isArray(f.skills) && f.skills.length===27? f.skills.map((x, i)=>i===8? +f.athletics||0 : i===19? +f.sneak||0 : i===20? +f.acrobatics||0 : +x||0) : null};
  },
  /** The player as the Scripts' actor: stats, vitals and the walk body's sliders. */
  spawn(plan){
    const S=(typeof WgScripts==='object')? WgScripts : null;
    const A=S? S.actorOf({player:true}, true) : null;
    if(A){
      A.name=plan.name; A.race=plan.race; A.cls=plan.cls; A.sex=plan.sex; A.level=plan.level;
      A.max=[plan.vitals.hp, plan.vitals.mp, plan.vitals.fp]; A.dead=false;
      [A.hp, A.mp, A.fp]=plan.now || A.max;
      // The skills the dialogue reads (95_wg_play_talk.js `pcSkills`): this character's, not the last one's.
      if(plan.pcSkills) A.pcSkills=plan.pcSkills.slice(); else delete A.pcSkills;
      A.attr=plan.attr.slice(); A.fight=A.fight||{}; A.fight.level=plan.level; A.fight.str=plan.attr[0]; A.fight.agi=plan.attr[3];
      A.move=A.move||{}; A.move.speed=plan.attr[4]; A.move.athletics=plan.skills.athletics;
      if(S.state) S.state.pcLevel=plan.level;
      if(typeof WgPlayFight==='object') WgPlayFight.spawned(A, plan);
    }
    if(typeof WgWalk==='object'){
      const tired=plan.now && plan.vitals.fp>0? Math.round(Math.max(0, Math.min(1, plan.now[2]/plan.vitals.fp))*100) : 100;
      Object.assign(WgWalk.st, {speed:plan.attr[4], athletics:plan.skills.athletics, acrobatics:plan.skills.acrobatics, fatigue:tired});
      if(WgWalk.keep) WgWalk.keep();
    }
    return A;
  },

  /* ---- the HUD: the game's proportions, the install's colors (cs-ghidra/archive/r50_ui.md 2, 4) --------------- */

  /** The INI's colors when the install's own cannot be read (the stock Morrowind.ini). */
  COLORS:{health:[200,60,30], magic:[53,69,159], fatigue:[0,150,60], misc:[0,205,205], weapon_fill:[200,60,30], magic_fill:[200,60,30],
    normal:[202,165,96], normal_over:[223,201,159], header:[223,201,159], background:[0,0,0], notify:[223,201,159]},
  /** The HUD's sizes in pixels at the game's own scale: three 65 x 12 bars; a 36 x 36 frame with a 32 x 32 icon and a 36 x 6 bar; a
   *  65 x 65 map frame with the compass; a 32 x 32 sneak icon. */
  HUD:{bar:[65,12], slot:[36,36], icon:[32,32], slotBar:[36,6], map:[65,65], sneak:[32,32]},
  /** `[FontColor]` of a Morrowind.ini text: {name: [r, g, b]} (the keys without `color_`). */
  parseColors(text){
    const out={}; let sec='';
    for(const raw of String(text||'').split(/\r?\n/)){
      const l=raw.trim(); if(!l || l[0]===';') continue;
      const h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].toLowerCase(); continue; }
      if(sec!=='fontcolor') continue;
      const m=/^color_([a-z_]+)\s*=\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(l);
      if(m) out[m[1].toLowerCase()]=[+m[2], +m[3], +m[4]].map(v=>Math.max(0, Math.min(255, v)));
    }
    return out;
  },
  iniAlwaysRun(text){
    let sec='';
    for(const raw of String(text||'').split(/\r?\n/)){
      const l=raw.trim(), h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].trim().toLowerCase(); continue; }
      const m=sec==='general' && /^always run\s*=\s*(-?\d+)/i.exec(l); if(m) return +m[1]!==0;
    }
    return false;
  },
  /** Colors in force: the defaults under the install's. */
  colors(ini){ return Object.assign({}, this.COLORS, ini||this._ini||{}); },
  css(c){ return 'rgb('+c.join(',')+')'; },
  /** The bars for the player: [{id, cur, max, frac, color}] in the game's order (health, magicka, fatigue). */
  bars(A, ini){
    const col=this.colors(ini);
    if(!A) return [];
    const row=(id, cur, max, c)=>({id, cur:Math.max(0, +cur||0), max:Math.max(0, +max||0), frac:max>0? Math.max(0, Math.min(1, cur/max)) : 0, color:c});
    return [row('health', A.hp, (A.max||[])[0], col.health), row('magic', A.mp, (A.max||[])[1], col.magic), row('fatigue', A.fp, (A.max||[])[2], col.fatigue)];
  },

  /* ---- the install's own HUD art (cs-ghidra/archive/r50_ui.md 2, 3): read at run time, never shipped ----------- */

  _art:new Map(),
  /** A texture of the install (loose or in a BSA) as an image URL, or null. */
  art(path){
    const k=String(path).toLowerCase().replace(/\\/g,'/');
    if(this._art.has(k)) return this._art.get(k);
    const p=(async()=>{
      try{
        const t=readTextureBytes(await Engine.bytes('texture_data',{path:k, bc:false, maxSize:512, bcx:[]}));
        const l=t.levels[0];
        if(t.kind==='file'){
          const mime=l.data[0]===0xFF? 'image/jpeg' : l.data[0]===0x42? 'image/bmp' : 'image/png';
          return URL.createObjectURL(new Blob([l.data], {type:mime}));
        }
        return rgbaToDataURL({w:l.w, h:l.h, data:l.data}, 512);
      }catch(_){ return null; }
    })();
    this._art.set(k, p);
    return p;
  },
  /** The crosshair is a mesh, `Meshes\menu_target.nif` (loaded by `TES3Game_initialize`): a flat 32 x 32 square. Its texture is
   *  the name the file holds (a replacer may name another), else the stock `target.tga`. */
  async crosshairTexture(){
    let name='target.tga';
    try{
      const buf=await VFS.read('meshes/menu_target.nif');
      const text=buf? new TextDecoder('latin1').decode(buf) : '';
      const at=text.indexOf('NiSourceTexture'), m=at<0? null : /[\w \-.\\\/]+\.(tga|dds|bmp)/i.exec(text.slice(at+15));
      if(m) name=m[0].trim().replace(/\\/g,'/').replace(/^textures\//i,'');
    }catch(_){}
    return 'textures/'+name;
  },
  /** The parts of the game's thin border (`menu_thin_border.nif`): four 2 x 2 corners, and edges 2 thick stretched along the side. */
  BORDER:['top_left_corner','top','top_right_corner','left','right','bottom_left_corner','bottom','bottom_right_corner'],
  /** A HUD frame: the eight border parts round what it holds. */
  frameEl(cls, title){
    const d=document.createElement('div'); d.className='nf '+cls; if(title) d.title=title;
    for(const part of this.BORDER){ const i=document.createElement('i'); i.dataset.part=part; d.appendChild(i); }
    return d;
  },
  /** Puts the art on the HUD's elements as it arrives; until it does (or without it) the plain lines stand in. */
  async loadArt(){
    const h=this._hud; if(!h || typeof Engine!=='object' || !Engine.bytes) return;
    const set=(img, url)=>{ if(!url) return false; img.src=url; img.hidden=false; return true; };
    const jobs=[
      this.crosshairTexture().then(p=>this.art(p)).then(u=>{ const x=h.querySelector('.xh'); if(x && set(x.querySelector('img'), u)) x.classList.add('art'); }),
      this.art('textures/compass.tga').then(u=>{ const i=h.querySelector('.map img'); if(i) set(i, u); }),
      this.art('icons/k/stealth_sneak.tga').then(u=>{ const i=h.querySelector('.sneak img'); if(i) set(i, u); }),
      Promise.all(this.BORDER.map(n=>this.art('textures/menu_thin_border_'+n+'.tga'))).then(urls=>{
        if(!urls.every(Boolean)) return;
        for(const f of h.querySelectorAll('.nf')){ f.classList.add('art');
          for(const i of f.querySelectorAll('i[data-part]')) i.style.backgroundImage='url("'+urls[this.BORDER.indexOf(i.dataset.part)]+'")'; }
      }),
    ];
    await Promise.all(jobs);
  },

  /* ---- the compass and the sneak icon ------------------------------------------------------ */

  /** The player's heading (the ESM's: clockwise from north, +Y) from the camera's `az`; the inverse of `azFor`. */
  headingFor(az){ return Math.atan2(-Math.cos(az), -Math.sin(az)); },
  /** The arrow turned to the player's heading on the map under it (95_wg_play_map.js): north up, an interior's by its marker. */
  drawCompass(){
    const i=this._hud && this._hud.querySelector('.map img'), R=App.R;
    if(!i || !R || !R.cam) return;
    const map=typeof WgPlayMap==='object'? WgPlayMap : null; if(map) map.hud();
    const a=this.headingFor(R.cam.az)-(map? map.north() : 0);
    if(a!==this._heading || !i.style.transform){ this._heading=a; i.style.transform='translate(-50%,-50%) rotate('+a.toFixed(4)+'rad)'; }
  },
  compassLoop(){
    if(this._mapRaf || typeof requestAnimationFrame!=='function') return;
    const frame=()=>{ this._mapRaf=0; if(!this.on) return; this.drawCompass(); this._mapRaf=requestAnimationFrame(frame); };
    this._mapRaf=requestAnimationFrame(frame);
  },
  /** The sneak roll's player terms are the Play character's own (the Scripts panel's stand-in record is the Preview's). */
  stealth(base){
    const form=(this.session && this.session.plan) || null, A=(typeof WgScripts==='object' && WgScripts.actors)? WgScripts.actors.get('player') : null;
    if(!form) return base;
    const out=Object.assign({}, base, {sneaking:false, sneak:form.skills.sneak, agility:form.attr[3], luck:form.attr[7],
      fatigue:A && A.max && A.max[2]>0? Math.max(0, Math.min(1, A.fp/A.max[2])) : base.fatigue});
    // What the character has now (a skill gained, the boots worn: 95_wg_play_fight.js).
    return typeof WgPlayFight==='object'? WgPlayFight.stealthTerms(A, out) : out;
  },
  /** The icon shows while sneaking goes unnoticed: every fSneakUseDelay (1 s) each living actor within fSneakUseDist (500) that
   *  sees the player rolls to notice (the rule of OpenMW's `Actors::updateSneaking`). A window that ends unnoticed with
   *  someone that near exercises Sneak (cs-ghidra/archive/r54_play_skills.md 1). */
  SNEAK:{dist:500, delay:1000},
  _sneakAt:0, _sneakSeen:false, _sneakNear:false,
  sneakHidden(now){
    const R=App.R; if(!R || !R._sneaking){ this._sneakAt=0; return false; }
    now=now==null? Date.now() : now;
    if(!this._sneakAt || now-this._sneakAt>=this.SNEAK.delay){
      if(this._sneakAt && this._sneakNear && !this._sneakSeen && typeof WgPlayFight==='object') WgPlayFight.used(19, 0);
      this._sneakAt=now; this._sneakSeen=false; this._sneakNear=false;
      const S=typeof WgScripts==='object'? WgScripts : null, W=typeof WgAI==='object'? WgAI : null, P={player:true};
      if(S && S.actors && W && W.sneakNoticed){
        const mine=S.allies? S.allies(P) : [];
        const near=[...S.actors.values()].filter(B=>B.key!=='player' && B.t && !B.dead && !(B.t.key && S.disabled && S.disabled.has(B.t.key))
          && !mine.includes(B) && (!S.cellHere || S.cellHere(B)) && S.dist(B.t, P)<=this.SNEAK.dist);   // the loaded cells' (cs-ghidra/archive/r71_theft_and_stairs.md)
        this._sneakNear=near.length>0;
        this._sneakSeen=near.some(B=>(!S.los || S.los(B.t, P)) && W.sneakNoticed(S, B, P));
      }
    }
    return !this._sneakSeen;
  },

  /* ---- the button, the tab --------------------------------------------------------------- */

  button(){
    if($('#btnPlay') || (typeof WgMeshView==='object' && WgMeshView.on)) return;
    const after=$('#btnEditor')||$('#btnReport'); if(!after) return;
    const b=document.createElement('button');
    b.className='btn dim'; b.id='btnPlay'; b.textContent='Play';
    b.title='Walk around in the Cell Preview as a game: the game\'s keys, collision, doors and HUD';
    b.onclick=()=> this.on? this.leave() : this.enter();
    after.insertAdjacentElement('afterend', b);
  },

  /* ---- enter and leave ------------------------------------------------------------------- */

  async enter(){
    if(this.on) return;
    if(typeof WgLand==='object' && WgLand.on) await WgLand.leave();
    if(typeof WgEditor==='object' && WgEditor.on) WgEditor.leave();
    this.on=true;
    this._left=false;
    this.snapshot();
    document.body.classList.add('wgPlayMode');
    this._lookOff=false; this.syncChrome();   // the logos and what follows fill the window
    if(typeof App==='object' && App.syncVpHint) App.syncVpHint();
    const i=document.querySelector('#brand i'); if(i){ this._brand=i.textContent; i.textContent='Play'; }
    document.title='Wraithguard - Play';
    const b=$('#btnPlay'); if(b) b.classList.add('on');
    this._art.clear(); this._sneakAt=0; this._place=''; this._slotKey=null;
    this.styles(); this.readIni(); this.readReach(); this.readKeys();
    if(typeof WgMenus==='object') { WgMenus.forget(); WgMenus.load(); }   // the load order may have changed; read ahead, so that no menu waits for it
    if(typeof WgPlaySplash==='object') WgPlaySplash.forget();
    this.restoreSession();
    if(this.session && this.session.started && this.session.plan){ this.resume(); }
    else { await this.logos(); if(this.on && !(typeof WgPlayOptions==='object' && WgPlayOptions.title && WgPlayOptions.title())) this.card(); }
  },
  /* ---- the Preview as it was -------------------------------------------------------------- */

  /** What Play changes outside itself, taken on entering and put back on leaving: the Scripts' on and pause state,
   *  the walking body's numbers (which are saved) and the navigation scheme. */
  WALK_KEYS:['speed','athletics','acrobatics','encumbrance','fatigue','feet'],
  walkValues(){
    const o={}; if(typeof WgWalk==='object' && WgWalk.st) for(const k of this.WALK_KEYS) o[k]=WgWalk.st[k];
    return o;
  },
  snapshot(){
    const S=typeof WgScripts==='object'? WgScripts : null, R=typeof App==='object'? App.R : null;
    this._before={on:!!(S && S.on), paused:!!(S && S.paused), walk:this.walkValues(), nav:R? R.nav : null};
    // Two worlds: the Preview's running Scripts keep theirs while Play has its own (put aside on leaving, `restore`).
    const mine=this.session && this.session.started? this._playWorld||null : null;
    if(S && S.on && S.swapWorld) this._previewWorld=S.swapWorld(mine);
    else if(S && mine && S.swapWorld) S.swapWorld(mine);   // the Scripts were turned off in the Preview since: Play's world comes back
    this._playWorld=null;
  },
  /** Scripts that Play turned on are taken off the Preview with their world kept for the next visit (`WgScripts.suspend`). */
  restore(){
    const b=this._before; if(!b) return; this._before=null;
    const S=typeof WgScripts==='object'? WgScripts : null, R=typeof App==='object'? App.R : null;
    if(S){
      S.paused=b.paused;
      if(b.on && S.swapWorld){ this._playWorld=S.swapWorld(this._previewWorld||null); this._previewWorld=null; if(!S.on && S.setOn) S.setOn(true); }
      else if(!b.on && S.on && S.suspend) S.suspend();
    }
    if(typeof WgWalk==='object' && WgWalk.st){ this._playWalk=this.walkValues(); Object.assign(WgWalk.st, b.walk); if(WgWalk.keep) WgWalk.keep(); }
    if(b.nav && R && R.setNav && R.nav!==b.nav) R.setNav(b.nav);
    const C=typeof WgChargen==='object'? WgChargen : null;
    if(C){
      this._playSwitches={off:[...(C.off||[])], allowed:Object.assign({}, C.allowed)};
      if(C.hush) C.hush(); if(C.dropHead) C.dropHead();
    }
  },
  /** Back into the session that was left. A player the Scripts no longer have (they were reset) is made again. */
  resume(){
    const plan=this.session.plan, S=typeof WgScripts==='object'? WgScripts : null;
    const gone=!!(S && S.actors && !S.actors.get('player'));
    if(gone){ this.spawn(plan); this.carry(plan.carry); }
    // The camera as it was left (`third` keeps the session's last toggle), not the start form's choice.
    const third=this.session.third!=null? this.session.third : plan.third;
    this.place(Object.assign({}, plan, {pos:null, third}));
    if(!gone && this._playWalk && typeof WgWalk==='object') Object.assign(WgWalk.st, this._playWalk);
    const C=typeof WgChargen==='object'? WgChargen : null, sw=this._playSwitches;
    if(C && sw){ if(C.off){ C.off.clear(); for(const x of sw.off) C.off.add(x); } if(C.allowed) Object.assign(C.allowed, sw.allowed); }
    this.hud(); this.begin();
    if(S && S.unsuspend) S.unsuspend();
  },
  leave(){
    if(!this.on) return;
    this.on=false;
    this._left=true;
    if(typeof WgPlayOptions==='object' && WgPlayOptions.closeTitle) WgPlayOptions.closeTitle();
    this._gen=(this._gen||0)+1;
    document.body.classList.remove('wgPlayMode');
    this.syncChrome();   // the Preview's interface back
    const i=document.querySelector('#brand i'); if(i && this._brand!=null) i.textContent=this._brand;
    document.title='Wraithguard - Cell Preview';
    const b=$('#btnPlay'); if(b) b.classList.remove('on');
    this.saveSession();
    if(typeof WgPlayFight==='object') WgPlayFight.leave();
    if(typeof WgTalk==='object') WgTalk.close(true);
    if(typeof WgVideo==='object') WgVideo.stopAll();
    if(typeof WgPlaySplash==='object') WgPlaySplash.hide();
    this.stop();
    if(typeof WgPlaySpawn==='object') WgPlaySpawn.end();
    this.restore();
    if(this._card) this._card.hidden=true;
    if(this._hud) this._hud.hidden=true;
    if(typeof App==='object' && App.syncVpHint) App.syncVpHint();
  },
  /** A Play session keeps its changes (globals, journal and its entries, the topics heard, the books read, the quick keys): written on leaving, read on entering. */
  saveSession(){
    const S=(typeof WgScripts==='object')? WgScripts : null; if(!S || !S.state) return null;
    const st=S.state, snap={globals:[...(st.globals||new Map())], journal:[...(st.journal||new Map())], entries:(st.entries||[]).slice(), heard:(st.heard||[]).slice(), day:st.day, month:st.month, year:st.year, toRespawn:st.toRespawn,
      form:this.session? this.session.form : null, mark:(this.session && this.session.mark)||null, quick:(this.session && this.session.quick)||null, booksRead:Boolean(globalThis.WgPlayBooks)? [...globalThis.WgPlayBooks.read] : [], spawns:typeof WgPlaySpawn==='object'? WgPlaySpawn.save() : [],
      made:typeof WgPlayCraft==='object'? WgPlayCraft.save() : null};
    try{ localStorage.setItem('wgPlaySession', JSON.stringify(snap)); }catch(_){}
    return snap;
  },
  restoreSession(){
    const S=(typeof WgScripts==='object')? WgScripts : null; if(!S || !S.state) return null;
    let snap=null; try{ snap=JSON.parse(localStorage.getItem('wgPlaySession')||'null'); }catch(_){}
    if(!snap) return null;
    const st=S.state;
    if(Array.isArray(snap.globals)) for(const [k, v] of snap.globals) st.globals.set(k, v);
    if(Array.isArray(snap.journal)) for(const [k, v] of snap.journal) st.journal.set(k, v);
    if(Array.isArray(snap.entries)) st.entries=snap.entries.filter(e=>e && typeof e.topic==='string' && typeof e.text==='string');
    if(Array.isArray(snap.heard)) st.heard=snap.heard.filter(e=>e && typeof e.topic==='string' && typeof e.text==='string');
    for(const k of ['day','month','year','toRespawn']) if(snap[k]!=null) st[k]=snap[k];
    if(Array.isArray(snap.booksRead) && Boolean(globalThis.WgPlayBooks)) for(const k of snap.booksRead) globalThis.WgPlayBooks.read.add(String(k).toLowerCase());
    if(typeof WgPlaySpawn==='object') WgPlaySpawn.load(snap.spawns);
    if(snap.made && typeof WgPlayCraft==='object') WgPlayCraft.load(snap.made);   // the potions, spells and enchantments made
    if(snap.form && !this.session) this.session={form:snap.form, started:false};
    if(this.session && snap.mark && Array.isArray(snap.mark.pos) && !this.session.mark) this.session.mark=snap.mark;
    if(this.session && Array.isArray(snap.quick) && snap.quick.length===10 && !this.session.quick && typeof WgQuick==='object')
      this.session.quick=snap.quick.map(v=>WgQuick.valid(v)? v : null);
    return snap;
  },

  /** Morrowind.ini's colors, from the install (the page reads the INI the way the game does). */
  async readIni(){
    try{
      const buf=await VFS.read('Morrowind.ini');
      const text=buf? new TextDecoder('latin1').decode(buf) : '';
      // The player's own steps: `[General] PC Footstep Volume` (0x46c710; 71_wg_walk.js `footLevel`).
      { const m=/^\s*PC Footstep Volume\s*=\s*([\d.]+)/im.exec(text); this._pcFoot=m? Math.max(0, +m[1]||0) : 1; }
      if(text){ this._ini=this.parseColors(text); if(this._hud) this.drawHud(); }
      // Morrowind.ini's `[General] Always Run` (the player's constructor 0x565eab; 0 when it is not there: Run is held).
      if(this._alwaysRun==null){ this._alwaysRun=this.iniAlwaysRun(text); if(this._held) this._held.alwaysRun=this._alwaysRun; }
      // Its joystick lines (0x565ed5-0x565eed): `Joystick X Turns` and the look axes.
      this._joyIni=this.iniJoystick(text);
    }catch(_){ /* the stock colors stand */ }
  },

  /* ---- the game's videos (cs-ghidra/archive/r50_play_research.md 1.5, 1.6) ------------------------------------------ */

  /** The logos and the intro play unless the start form's switch is off (a Wraithguard switch: the game has none). */
  videosOn(){ try{ return localStorage.getItem('wgPlayVideos')!=='0'; }catch(_){ return true; } },
  setVideos(v){ try{ localStorage.setItem('wgPlayVideos', v? '1' : '0'); }catch(_){} },
  _logosDone:false, _introDone:false,
  /** What the install holds, or null with no player or no answer. */
  async videoInfo(){
    if(typeof WgVideo!=='object' || !Engine.has || !Engine.has()) return null;
    try{ return await WgVideo.list(); }catch(_){ return null; }
  },
  /** The game's start: the company logo (`TES3Game_initialize`, the game's sound paused), then the first time the main menu
   *  opens in a run the Morrowind logo with the title track under it (`ui_mainMenu`). Once a run each, Esc skips both. */
  async logos(){
    if(!this.videosOn() || (this._logosDone && this._introDone)) return false;
    const info=await this.videoInfo(); if(!info) return false;
    if(!this._logosDone){ this._logosDone=true; await WgVideo.play(WgVideo.nameOf('companyLogo', info), {esc:true, pauseMusic:true}); }
    if(!this._introDone && this.on){ this._introDone=true; await WgVideo.play(WgVideo.nameOf('morrowindLogo', info), {esc:true, pauseMusic:false, titleMusic:true}); }
    return true;
  },
  /** A new game's intro (`game_startNewGame`): after the first `[PreLoad]` cell has loaded, and only when there is one; the
   *  game's sound paused, Esc skips. */
  async intro(){
    if(!this.videosOn()) return false;
    const info=await this.videoInfo(); if(!info || !WgVideo.introPlays(info)) return false;
    await WgVideo.play(WgVideo.nameOf('newGame', info), {esc:true, pauseMusic:true});
    return true;
  },
  /** The start form's video list: each of the install's videos with a button that plays it (Esc skips), and which ones the
   *  game plays on its own. */
  async videoCard(d){
    const box=d && d.querySelector('#plVideos'); if(!box) return;
    const info=await this.videoInfo();
    const list=box.querySelector('.vl');
    if(!info){ wgSet(list, wgEl('div', {class:'hint'}, 'The videos come from your install\'s Video folder: none could be listed here.')); return; }
    const role=n=>{ const r=[]; for(const [slot, what] of [['companyLogo', 'at the start'], ['morrowindLogo', 'the main menu\'s logo'], ['newGame', 'the new game\'s intro']])
      if(WgVideo.nameOf(slot, info).toLowerCase()===n.toLowerCase()) r.push(what); return r.join(', '); };
    box.querySelector('summary').textContent='Videos ('+info.videos.length+')';
    const rows=info.videos.map(n=>{
      const b=wgEl('button', {class:'btn dim', title:'Play it over the whole window (Esc skips)'}, 'Play');
      b.onclick=()=>WgVideo.play(n, {esc:true, pauseMusic:true});
      const r=role(n);
      return wgEl('div', {class:'vr'}, b, wgEl('span', null, n), r? wgEl('span', {class:'hint'}, ' '+r) : null);
    });
    const intro=WgVideo.introPlays(info)? 'A new game plays the intro (Morrowind.ini\'s [PreLoad] names a first cell).'
      : 'No intro on a new game: Morrowind.ini\'s [PreLoad] names no first cell ("Cell 0"), and the game then plays none.';
    wgSet(list, rows.length? rows : wgEl('div', {class:'hint'}, 'Your install\'s Video folder holds no .bik files.'), wgEl('div', {class:'hint'}, intro));
  },

  /* ---- starting ---------------------------------------------------------------------------- */

  /** Starts a session from a form: loads the cell, stands the player in it, shows the HUD. */
  async start(form){
    if(typeof WgChargen==='object') WgChargen.reset();
    const plan=this.startPlan(form);
    this._doors.clear(); this._asides.clear(); this._npcAsked.clear();
    // A place marked before stays marked, but not into a save's game.
    // The quick keys too (a save's own are not read).
    const keep=!(form && form.carry) && this.session;
    this.session={form:Object.assign({}, form), started:true, plan, mark:(keep && this.session.mark)||null, quick:(keep && this.session.quick)||null};
    this._playWalk=null; this._playSwitches=null;
    if(form && form.carry && typeof WgPlaySpawn==='object') WgPlaySpawn.renew();   // a save is another world
    // Play left while this waits (the cell, the intro): nothing more is put on the Preview.
    const gen=this._gen, left=()=>{ if(gen===this._gen) return false; this.session.started=false; return true; };
    this.spawn(plan);
    // Starting from a save is the game's load: a Splash picture behind the bar until the cell is drawn (r50 2.4).
    const splash=form && form.carry && typeof WgPlaySplash==='object'? WgPlaySplash : null;
    if(splash) await splash.show();
    try{
      if(plan.target){
        let spec=plan.target;
        if(spec.startsWith('name:')) spec=this.resolveName(spec.slice(5))||spec;
        await this.loadCell(spec, plan.pos);
      }
    }finally{ if(splash) splash.hide(); }
    if(left()) return null;
    // A new game: the intro after the first cell has loaded (r50 1.6), before the player stands in it. Starting from a save
    // is the game's load, which plays none.
    if(!(form && form.carry)) await this.intro();
    if(left()) return null;
    await this.standing(plan.pos);
    if(left()) return null;
    this.place(plan);
    this.carry(plan.carry);
    if(typeof WgPlaySvc==='object') WgPlaySvc.merchants.clear();
    if(Boolean(globalThis.WgPlayBooks)) globalThis.WgPlayBooks.forget();   // a new game has read no books
    if(typeof WgTalk==='object' && WgTalk.forget) WgTalk.forget();   // nor heard of any topic (another game's list goes)
    if(form && form.carry && typeof WgPlayMap==='object') WgPlayMap.forget();   // another character's map
    if(this._card) this._card.hidden=true;
    this.hud();
    this.begin();
    return plan;
  },
  /** What a save's player carries and has equipped, on the player once the cell is up (loading a cell starts the Scripts' actors
   *  afresh). Null without a save's things. */
  carry(c){
    const S=(typeof WgScripts==='object')? WgScripts : null; if(!c || !S || !S.actorOf) return null;
    const A=S.actorOf({player:true}, true); if(!A) return null;
    if(!A.items) A.items=new Map();
    A.items.clear();
    for(const [id, n] of c.inventory||[]) A.items.set(String(id).toLowerCase(), n|0);
    if(S.wear) S.wear(A, c.equipped||[]); else A.equipped=new Set((c.equipped||[]).map(x=>String(x).toLowerCase()));
    // What the save's player knows (its race's and birthsign's are among them), and the charges left.
    if(c.spells && c.spells.length) A.spells=new Set(c.spells.map(x=>String(x).toLowerCase()));
    A._charge=new Map((c.charges||[]).map(([id, n])=>[String(id).toLowerCase(), +n||0]));
    A._stolen=new Map(); if(typeof WgPlayFight==='object') for(const [id, faction, owner] of c.stolen||[]) WgPlayFight.markStolen(A, id, (faction? 'f:' : 'n:')+String(owner).toLowerCase());
    A.factions=new Map((c.factions||[]).map(([id, rank])=>[String(id).toLowerCase(), +rank||0]));
    A._numbersHold=true;   // its attributes and skills are what they were with this worn (95_wg_play_fight.js `constants`)
    return A;
  },
  /** Where a save's player stands, as the start form's fields: an interior by its name, an exterior as the grid cell under the
   *  position (the save names an exterior by its region or town, which is not a cell), the spot the saved x y z and the facing its z
   *  rotation. `interior(name)` answers when the save itself does not say. Pure; null without a place. */
  saveStart(place, interior){
    if(!place || !Array.isArray(place.pos)) return null;
    const [x, y, z]=place.pos.map(v=>Math.round((+v||0)*100)/100), name=String(place.cell||'').trim();
    const inside=place.interior!=null? !!place.interior : !!(name && interior && interior(name));
    const cell=inside? name : Math.floor(x/8192)+','+Math.floor(y/8192);
    return {cell, spot:'xyz', x, y, z, rot:Array.isArray(place.rot)? +place.rot[2]||0 : 0};
  },
  /** A save's stats (`walk_player_from_save`) as the start form's fields: the eight attributes and the 27 skills, with
   *  Athletics, Acrobatics and Sneak in their own boxes. From a Morrowind save also the level, race, class and sex, and
   *  `now`: the save's health, magicka and fatigue (current, maximum), kept while the attributes and level are its. Pure. */
  saveStats(r){
    const n=v=>Math.round(+v||0), skills=(r.skills||[]).map(n);
    const out={attr:(r.attributes||[]).map(n), skills};
    if(skills.length===27) Object.assign(out, {athletics:skills[8], sneak:skills[19], acrobatics:skills[20]});
    if(out.attr.length!==8) delete out.attr;
    if(+r.level>0) out.level=+r.level|0;
    if(r.race) out.race=String(r.race);
    if(r.class) out.cls=String(r.class);
    if(r.female!=null) out.sex=r.female? 'f' : 'm';
    const three=[r.health, r.magicka, r.fatigue];
    if(out.attr && three.every(Boolean)) out.now={cur:three.map(x=>+x[0]||0), max:three.map(x=>+x[1]||0), attr:out.attr.slice(), level:out.level||1};
    return out;
  },
  /** An interior of the load order by its exact name (no case). */
  isInterior(name){
    const q=String(name||'').trim().toLowerCase(); if(!q || typeof GameData!=='object' || !GameData.cellList) return false;
    if(Array.isArray(GameData.interiors)) return GameData.interiors.some(c=>String(c.name||'').toLowerCase()===q);
    return (GameData.cellList(true)||[]).some(c=>c.kind==='int' && String(c.name||c.label||'').toLowerCase()===q);
  },
  /** A cell name to a load spec, from the install's cell list ("Balmora, Council Club" -> "int:Balmora, Council Club"). */
  resolveName(name){
    const q=String(name||'').trim().toLowerCase(); if(!q || typeof GameData!=='object' || !GameData.cellList) return null;
    const list=GameData.cellList(true)||[];
    const hit=list.find(c=>String(c.label||c.name||'').toLowerCase()===q) || list.find(c=>String(c.label||c.name||'').toLowerCase().includes(q));
    if(!hit) return null;
    return hit.kind==='int'? 'int:'+hit.name : hit.x+','+hit.y;
  },
  /** The cell `spec` names loaded (45_wg_nav.js), and waited for until it stands. `pos`: where the player will stand, for
   *  what is loaded first. The load is only asked for here and begins a moment after (`schedulePreview`), so
   *  `schedulePreview` counts it as under way: waited on as it was, the cell on screen passed for the new one, and the intro played over the
   *  load it was meant to follow, stuttering with it. */
  async loadCell(spec, pos){
    if(typeof WgNav!=='object') return this.sceneReady();
    App._playAt=pos? pos.slice() : null;
    App._streamStep=null;
    try{ await WgNav.go(spec); return await this.sceneReady(180000); }
    finally{ App._playAt=null; }
  },
  /** Waits (a few seconds at most) for the scene of the chosen cell to be drawn. */
  async sceneReady(max){
    const t0=Date.now();
    while(Date.now()-t0<(max||30000)){
      // The load is over once the cell stands (18_cellpreview.js `cellStands`): in Play no card says so.
      const bz=document.getElementById('busy'), loading=!!(typeof App==='object' && App._cellBusy) || !!(bz && bz.offsetParent);
      if(App._scene && App.R && !loading) return true;
      await new Promise(r=>setTimeout(r, 120));
    }
    return false;
  },
  /** Puts the body on its feet at the plan's spot (or where the camera stands), in the walking scheme. */
  place(plan){
    const R=App.R; if(!R) return false;
    const o=(App._scene && App._scene.origin)||[0,0];
    R.thirdDist=0;
    if(typeof WgPlayOptions==='object') WgPlayOptions.drawCross();
    if(plan.pos){
      const c=R.cam;
      c.tx=plan.pos[0]-o[0]; c.ty=plan.pos[1]-o[1]; c.tz=plan.pos[2]+116; c.dist=1;
      if(plan.rot!=null) c.az=this.azFor(plan.rot);
    }
    if(R.setNav) R.setNav('walk');
    if(R._walkLand) R._walkLand(plan.pos? plan.pos[2] : null);   // onto what is under the marker, not over it
    R.playKeys=e=>this.keyHook(e);
    R.playRules=this;
    R.playLook=()=>this.lookRates(typeof devicePixelRatio==='number'? devicePixelRatio : 1, R.lookSensitivity? R.lookSensitivity() : 1);
    R.playHeld=k=>this.autoRunKeys(k);
    this.fov(true);
    this.third(plan.third);
    return true;
  },
  /** The game's camera (`updateCameraMode` 0x542570, cs-ghidra/archive/r52_followups.md 6): the third person stands 180 units
   *  behind the pivot, with no wheel zoom (the walking camera ignores the wheel); FOV 75 degrees, across (cs-ghidra/archive/r5.md 3). What
   *  is in the way (0x5434f0) scales the offset by the hit's fraction of it, at least 0.1, then pulls it 3 units toward
   *  the pivot. The pivot is the player's position plus race height x 124 (`lift`: that over the walking body's eye). */
  CAM:{dist:180, minFrac:0.1, pull:3, fov:75, height:124, eye:116},
  /** How far above the walking eye the third person's pivot stands, for the player's race and sex (RACE's height;
   *  1 while the records are not read). */
  lift(){ return this.raceHeight()*this.CAM.height-this.CAM.eye; },
  /** The player's race height for its sex (RACE's), 1 while the records are not read. */
  raceHeight(){
    const S=typeof WgScripts==='object'? WgScripts : null, A=S && S.actors && S.actors.get('player');
    const r=A && typeof WgMenus==='object' && WgMenus.rec? WgMenus.rec('races', A.race) : null;
    const h=r && r.h? +r.h[A.sex==='f'? 1 : 0] : 0;
    return h>0? h : 1;
  },
  /** First or third person. The pivot is the head and the camera stands `d` behind it in the third. */
  third(on, d){
    const R=App.R; if(!R) return;
    d=d||this.CAM.dist;
    this._viewWait=false;   // a view set outright is no longer waited for
    const was=R.thirdDist>0;
    if(on && typeof WgMenus==='object' && WgMenus.load) WgMenus.load();   // the race's height, for the pivot
    if(on && !was){ const e=R._eye? R._eye() : R.cameraEye(); R.cam.tx=e[0]; R.cam.ty=e[1]; R.cam.tz=e[2]; R.thirdDist=d; R.cam.dist=d; this.camStep(); this.camLoop(); if(typeof WgPlayBody==='object') WgPlayBody.start(); }
    // Back to the head: the pivot, not where the camera stood behind it.
    else if(!on && was){ const c=R.cam, e=[c.tx, c.ty, c.tz], ce=Math.cos(c.el); R.thirdDist=0; c.dist=1;
      c.tx=e[0]-ce*Math.cos(c.az); c.ty=e[1]-ce*Math.sin(c.az); c.tz=e[2]-Math.sin(c.el); }
    if(this.session) this.session.third=!!on;
    if(typeof WgPlayOptions==='object') WgPlayOptions.drawCross();   // none in the third person (r77 6)
    R.dirty=true;
  },
  /** How far behind the pivot `p` the third-person camera stands along `u` (unit, from the pivot toward the camera):
   *  the full offset, or where `ray(o, d, max)` (the objects) or the land under `ground(x, y)` (outdoors; null indoors)
   *  first stands in the way, as the game takes it. */
  cameraDist(p, u, ray, ground, full){
    const D=full>0? full : this.CAM.dist;
    let t=D;
    const h=ray? ray(p, u, D) : null;
    if(h && isFinite(h.t) && h.t<t) t=h.t;
    const g=ground? this.landHit(p, u, t, ground) : null;
    if(g!=null && g<t) t=g;
    if(!(t<D)) return D;
    return Math.max(this.CAM.minFrac, t/D)*D-this.CAM.pull;
  },
  /** Where a ray from `p` along `u` first goes under the land within `max`, or null: steps of 16 units, then halved. */
  landHit(p, u, max, ground){
    const under=s=>{ const z=ground(p[0]+u[0]*s, p[1]+u[1]*s); return z!=null && isFinite(z) && z>p[2]+u[2]*s; };
    let a=0;
    for(let s=Math.min(16, max); ; s=Math.min(s+16, max)){
      if(under(s)){
        let b=s;
        for(let i=0;i<8;i++){ const m=(a+b)/2; if(under(m)) b=m; else a=m; }
        return b;
      }
      if(s>=max) return null;
      a=s;
    }
  },
  /** The third person's camera distance now, after what is in the way (`cameraDist`). */
  camStep(){
    const R=App.R, c=R.cam, sw=this._swing;
    let up=this.lift(), full=this.CAM.dist;
    // The swing: round the look point, its height kept between the swing's two bounds (`swingBounds`).
    if(sw){ const b=this.swingBounds(sw.dist); c.el=Math.max(b.lo, Math.min(b.hi, c.el)); up=b.up; full=sw.dist/Math.cos(c.el); }
    const ce=Math.cos(c.el), u=[ce*Math.cos(c.az), ce*Math.sin(c.az), Math.sin(c.el)];
    if(R.thirdLift!==up){ R.thirdLift=up; R.dirty=true; }
    const d=this.cameraDist([c.tx, c.ty, c.tz+up], u, R._walkRay? (o, dd, m)=>R._walkRay(o, dd, m) : null, R.groundZ? (x, y)=>R.groundZ(x, y) : null, full);
    if(Math.abs(c.dist-d)>1e-3){ c.dist=d; R.dirty=true; }
  },
  /** Every frame in the third person (`camStep`); not while a cell loads: what stands there is another cell's. */
  camLoop(){
    if(this._camRaf || typeof requestAnimationFrame!=='function') return;
    const frame=()=>{
      this._camRaf=0;
      const R=App.R;
      if(!this.on || !R || !R.cam || !(R.thirdDist>0)) return;
      if(!this.arriving) this.camStep();
      this._camRaf=requestAnimationFrame(frame);
    };
    this._camRaf=requestAnimationFrame(frame);
  },
  /* ---- Toggle POV held: the camera's swing (cs-ghidra/archive/r58_open.md 8) ---------------------------- */

  /** Let go within 0.25 s, Toggle POV changes first and third person; held longer, the camera swings round the player until
   *  it is let go, and then stands where it was. `updateCameraTransforms` 0x542e60: the distance is across, 140 at first and
   *  kept from one swing to the next, a wheel notch 8 of it (counts / 15) from 75 to 500; the camera stands race height x 124
   *  plus its own lift up, the lift a quarter of the body's height at each start, a mouse count 0.25 of it, from -50 to 100 x
   *  race height; it goes round 1/120 radian a count, from where the last swing or idle camera stood (north of the player at
   *  first: `_swingAng`, clockwise from north), and looks at the player at race height x 100. The player does not turn
   *  meanwhile (cs-ghidra/archive/r45_magic.md 4.8); it walks the way it faced. */
  // Not `SWING`: that is the door's setting above, and one object cannot hold two keys of a name.
  POV_SWING:{hold:0.25, dist:140, min:75, max:500, look:100, pivot:124, low:-50, high:100, lift:0.25, wheel:8, around:1/120, up:0.25},
  _swingAng:0, _swingDist:0,   // the game's own, kept: the angle round the player and the distance (0: the first)
   _pov:null, _swing:null,
  /** For a swing `dist` across: the camera's pitch bounds `lo`..`hi` and the look point's lift over the walking eye `up`. */
  swingBounds(dist){
    const S=this.POV_SWING, h=this.raceHeight(), D=dist>0? dist : S.dist, over=S.pivot-S.look;   // the lifts, over the look point
    return {lo:Math.atan2((over+S.low)*h, D), hi:Math.atan2((over+S.high)*h, D), up:S.look*h-this.CAM.eye};
  },
  /** The mouse's rates while it swings, as `lookRates` gives them (`k` counts a pixel): Mouse Flip Y does not reach it. */
  swingRates(k){
    const S=this.POV_SWING, D=(this._swing && this._swing.dist)||S.dist, c=Math.cos((App.R && App.R.cam && App.R.cam.el)||0);
    return [S.around*k, S.up*k*c*c/D];
  },
  povDown(){
    if(this._pov) return;
    this._pov={timer:setTimeout(()=>{ const p=this._pov; if(p && !this._swing && !this.swingStart()) p.late=true; }, this.POV_SWING.hold*1000)};
  },
  povUp(){
    const p=this._pov; this._pov=null; if(!p) return;
    clearTimeout(p.timer);
    if(this._swing) this.swingEnd(); else{ this._viewWait=true; this.viewStep(); }
  },
  _viewWait:false,   // a change of view asked for and not made yet: one flag, however often it is asked
  /** Whether a change of view must wait (`updateCameraMode` 0x542570; cs-ghidra/archive/r81_open_rows.md 4): a body slot
   *  plays an animation group of 128 or more: a swing, a cast, a weapon drawn or put away, a block. A knockdown (KnockDown 34,
   *  KnockOut 35, cs-ghidra/animation_and_nif.md 6) is under 128, so it holds nothing. Never for a dead one. */
  viewHeld(){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, A=F && F.player? F.player() : null; if(!A || A.dead) return false;
    const st=A._cb, h=A._bodyAct;
    return !!((st && (st.swing || st.cast || st.draw || st.sheathe)) || (h && h.group==='Shield' && ((App.R && App.R._uvSecs)||0)<h.until));
  },
  /** Each frame of the fight (95_wg_play_fight.js `step`) and each tick: the change of view that waited, or the swing of a key still held, once nothing holds it off. */
  viewStep(){
    const p=this._pov; if(!this._viewWait && !(p && p.late)) return;
    if(this.viewHeld()) return;
    if(this._viewWait){ this._viewWait=false; this.third(!(App.R && App.R.thirdDist>0)); }
    if(p && p.late && !this._swing){ p.late=false; this.swingStart(); }
  },
  swingStart(){
    const R=typeof App==='object' && App.R; if(!R || !R.cam || !this.on) return false;
    const c=R.cam, first=!(R.thirdDist>0);
    if(first && this.viewHeld()) return false;   // the swing is seen from the third person: `viewStep` or the idle clock asks again
    const S=this.POV_SWING, D=this._swingDist>0? this._swingDist : S.dist;
    this._swing={first, az:c.az, el:c.el, dist:D};
    R.walkAz=c.az;                       // the player keeps its heading (06_gl.js `_walkStep`, 73_wg_scripts.js `rotOf`)
    if(first) this.third(true, D);
    c.az=Math.PI/2-this._swingAng;
    c.el=Math.atan2((S.pivot-S.look)*this.raceHeight()+S.lift*this.BODY_TALL, D);
    this._wheel=e=>{
      if(!this._swing || !e.deltaY) return;
      e.preventDefault();
      // The camera keeps its height as it comes nearer or goes farther.
      const was=this._swing.dist, d=Math.max(S.min, Math.min(S.max, was+Math.sign(e.deltaY)*S.wheel));
      this._swing.dist=this._swingDist=d; c.el=Math.atan2(Math.tan(c.el)*was, d);
    };
    window.addEventListener('wheel', this._wheel, {passive:false, capture:true});
    this.camStep();
    R.dirty=true;
    return true;
  },
  /* ---- the idle camera (vanity mode; cs-ghidra/player_and_progress.md 2.2 step 11 and 7.4) -------------------------- */

  /** After fVanityDelay (30 s) with nothing pressed the camera swings slowly round the player, clockwise from above, 0.05
   *  radians a second, from where the swing's camera last stood and at its distance (0x542530, 0x542e60). What counts as input
   *  (`playerGameInputHandler` 0x568910): `IDLE_ACTS`, Use with a weapon or magic ready, the mouse moving, a stick; not the
   *  wheel, nor Activate, a quick key or a menu's key. Not while a script has turned vanity off (DisableVanityMode), a window
   *  is up or the player is down. */
  IDLE_ACTS:new Set(['forward', 'back', 'left', 'right', 'readyItem', 'readyMagic', 'sneak', 'run', 'alwaysRun', 'autoRun', 'jump', 'nextWeapon', 'prevWeapon', 'nextSpell', 'prevSpell', 'pov']),
  VANITY:{delay:30, turn:0.05},
  _idleT:0, _vanity:false,
  /** Something pressed or moved: the idle clock starts again, and the idle camera ends. */
  active(){ this._idleT=0; if(this._vanity) this.vanityEnd(); },
  /** Whether action `id` counts as input for the idle camera. */
  wakes(id){
    if(id!=='use') return this.IDLE_ACTS.has(id);
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, A=F && F.player && F.player(), st=A && F.state? F.state(A) : null;
    return !!(st && (st.drawn || st.magic));
  },
  /** An event of the page, as the idle clock takes it. */
  idleEvent(e){
    if(e.type==='pointermove'){ if(e.movementX || e.movementY || e.movementX===undefined) this.active(); return; }
    let acts=[];
    if(e.type==='keydown') acts=this.actionsFor(e.code);
    else{ const m=this.keymap(), b=e.button===1? 2 : e.button===2? 1 : e.button; for(const [, id] of this.ACTIONS) if(this.mouseOf(id, m)===b) acts.push(id); }
    if(acts.some(id=>this.wakes(id))) this.active();
  },
  vanityDelay(){ const M=typeof WgMenus==='object' && WgMenus.gm? WgMenus : null, v=M? +M.gm('fVanityDelay', this.VANITY.delay) : this.VANITY.delay; return v>0? v : this.VANITY.delay; },
  /** `dt` seconds of the idle clock (`tick`): past the delay the idle camera begins, and turns while it runs. */
  vanityStep(dt){
    const R=typeof App==='object' && App.R;
    if(!this.on || !R || !R.cam || !this.session || !this.session.started) return;
    const off=(typeof WgChargen==='object' && WgChargen.off && WgChargen.off.has('vanity')) || !this.inWorld() || this._pov || (this._swing && !this._vanity)
      || (typeof WgScripts==='object' && WgScripts.controlsOff);
    if(off){ this._idleT=0; if(this._vanity) this.vanityEnd(); return; }
    // A key still held is input every frame.
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, h=this._held||{};
    if((F && F.held && F.held.size) || h.run || this._autoRun || (R.fly && R.fly.keys && R.fly.keys.C)){ this.active(); return; }
    if(this._vanity){ R.cam.az-=this.VANITY.turn*dt; this.camStep(); R.dirty=true; return; }
    this._idleT+=dt;
    if(this._idleT>=this.vanityDelay() && this.swingStart()) this._vanity=true;
  },
  /** The idle camera is over: the change back to the first person is only asked for and then waits as any other does, for a
   *  swing, a cast or a knockdown (0x542530, cs-ghidra/archive/r103_drops_and_view.md 5). `now`: at once (the end of Play). */
  vanityEnd(now){ this._vanity=false; this._idleT=0; if(this._swing) this.swingEnd(!!now); },
  /** The swing is over. `now`: back to the first person at once, whatever plays (the end of Play). */
  swingEnd(now){
    this._vanity=false;
    const R=typeof App==='object' && App.R, s=this._swing; this._swing=null;
    if(this._wheel){ window.removeEventListener('wheel', this._wheel, {capture:true}); this._wheel=null; }
    if(!R || !s) return;
    { const T=Math.PI*2; this._swingAng=((Math.PI/2-R.cam.az)%T+T)%T; }
    R.walkAz=null; R.cam.az=s.az; R.cam.el=s.el;
    if(s.first && !now && this.viewHeld()){ this._viewWait=true; R.thirdDist=R.cam.dist=this.CAM.dist; this.camStep(); if(typeof WgPlayOptions==='object') WgPlayOptions.drawCross(); }
    else if(s.first) this.third(false); else if(R.thirdDist>0) this.camStep();
    R.dirty=true;
  },
  /** The game's field of view while Play holds the camera: 75 degrees across, the height's from the window's shape. */
  fov(on){
    const R=App.R; if(!R) return;
    if(on && typeof WgPlayBody==='object') WgPlayBody.start();
    if(on && !this._fovFn){
      this._fovFn=()=>{ const cv=R.cv, w=(cv && (cv.width||cv.clientWidth))||0, h=(cv && (cv.height||cv.clientHeight))||0;
        const half=Math.tan(this.CAM.fov*Math.PI/360);
        return w>0 && h>0? 2*Math.atan(half*h/w) : 2*Math.atan(half*0.75); };
      R.fovY=this._fovFn;
    }else if(!on && this._fovFn){ if(R.fovY===this._fovFn) delete R.fovY; this._fovFn=null; }
    R.dirty=true;
  },
  /** The walking body's key hook (06_gl.js `keyOf`): the letter the body reads for this key under the game's map, or null for
   *  any key it does not move by (a window up, the player down, a script's switch, or not a walking key). */
  keyHook(e){
    const c=e && e.code; if(!c) return null;
    if(typeof WgTalk==='object' && WgTalk.open) return null;   // a menu is up: the body stands still
    if(typeof WgPlayFight==='object' && WgPlayFight.stuck()) return null;   // dead, knocked down or out
    if(typeof WgMenus==='object' && WgMenus.holds()) return null;
    const acts=this.actionsFor(c);
    // What a script turned off stops a press, never a release (a held key would stick).
    const C=typeof WgChargen==='object' && e.type!=='keyup'? WgChargen : null;
    if(C && typeof WgScripts==='object' && WgScripts.controlsOff) return null;
    for(const a of acts){
      if(a==='jump' && C && C.off.has('jumping')) return null;
      if(a==='forward') return 'W'; if(a==='back') return 'S'; if(a==='left') return 'A'; if(a==='right') return 'D';
      if(a==='jump') return 'J'; if(a==='sneak') return 'C';
    }
    if(c==='KeyL' || c==='KeyE' || c==='KeyQ') return null;   // the Preview's own levitate and fly keys are not the game's
    return null;
  },
  /** The body's walking test (06_gl.js `_walkStep`): walk unless Run is held (Always Run flips it). */
  walking(){ return !this.running(this._held||{}); },
  /* ---- the mouse -------------------------------------------------------------------------- */

  _lookOff:false,       // the pointer was let go (Shift+Esc, another window): a click in the view takes it back
  /** A load screen is up: a door's, travel's or a teleport's fade and bar until the player stands, or a new game's or a save's
   *  Splash picture. The game opens no menu over one (Menu Mode, the journal and rest wait for the world). */
  loadingScreen(){
    const bar=this._hud && this._hud.querySelector('.load');
    return !!(this._going || this.arriving || (bar && !bar.hidden) || (typeof WgPlaySplash==='object' && WgPlaySplash.shown)
      || (typeof WgChargen==='object' && WgChargen._starting));
  },
  /** Whether the player's keys reach the world now: no menu, conversation or load screen up, and the player can act (the
   *  game's input mode -1, cs-ghidra/archive/r45_magic.md 4.6). */
  inWorld(){
    return !this.loadingScreen() && !(typeof WgTalk==='object' && WgTalk.open) && !(typeof WgMenus==='object' && WgMenus.holds())
      && !(typeof WgPlayFight==='object' && WgPlayFight.stuck());
  },
  /** Whether the mouse turns the head now: Play runs, and nothing is up that needs the pointer. */
  wantsLook(){
    if(!this.on || !this._lookDown || this._lookOff || !(this.session && this.session.started)) return false;
    if(this._card && !this._card.hidden) return false;
    if(typeof WgTalk==='object' && WgTalk.open) return false;
    if(typeof WgMenus==='object' && WgMenus.holds()) return false;
    if(typeof WgVideo==='object' && WgVideo._cur) return false;
    for(const id of ['wgSvc', 'wgTalkMsg', 'wgPlayDead']){ const el=document.getElementById(id); if(el && !el.hidden && el.style.display!=='none') return false; }
    return true;
  },
  /** The look follows `wantsLook` (06_gl.js `freeLook`): asked at each tick, and at once when a menu opens or shuts. */
  syncLook(){
    const R=typeof App==='object' && App.R; if(!R || !R.freeLook) return false;
    const on=this.wantsLook(), is=R.freeLook(on);
    let n=this._lookNote;
    const loading=this.loadingScreen();   // not over a loading screen
    const show=!!(!loading && this.on && this._lookOff && this.session && this.session.started && !(typeof WgMenus==='object' && WgMenus.holds()));
    if(show && !n && this._hud && this._hud.parentNode){ n=this._lookNote=wgEl('div', {id:'wgPlayLook'}, 'Click the view to look around'); this._hud.parentNode.appendChild(n); }
    if(n) n.hidden=!show;
    this.syncChrome();
    return is;
  },
  /** The Preview's own interface (the top bar, both columns, the bottom bar, the view's buttons, sliders and hints) hides
   *  while Play holds the view, so the game fills the window (Static 2026-12-25: "auto hide in playmode so it gets full
   *  window ... unless shift esc brings the focus out"). Shift+Esc (or another window) brings it back with the pointer, a
   *  click in the view hides it again; the start card shows it, since Leave and the Preview's settings are there. Play's
   *  own windows (HUD, menus, main menu, console, books, videos, conversations) live in #vpwrap and stay. */
  chromeHidden(){
    return !!(this.on && !this._lookOff && !(this._card && !this._card.hidden));
  },
  syncChrome(){
    const b=typeof document==='object' && document.body; if(!b) return false;
    const hide=this.chromeHidden();
    if(b.classList.contains('wgPlayFull')!==hide) b.classList.toggle('wgPlayFull', hide);   // #vpwrap's ResizeObserver resizes the view
    return hide;
  },
  letGo(){ this._lookOff=true; this.syncLook(); },
  begin(){
    this.unlisten();
    this._held={alwaysRun:!!this._alwaysRun};
    this._lookOff=false;
    this._lookDown=e=>{
      if(!this._lookOff || e.button!==0 || !(App.R && e.target===App.R.cv)) return;
      this._lookOff=false; this.syncLook();
      e.preventDefault(); e.stopImmediatePropagation();       // the click that takes the view back is no swing
    };
    // Shift+Esc lets the mouse go (Static 2026-12-24: "maybe shift esc is better to free mouse, so esc works like the game"):
    // a plain Esc is the game's, which opens Options (95_wg_play_options.js).
    // It also brings back the Preview's interface (`syncChrome`), so it works with a game window up too, not only while looking.
    this._lookEsc=e=>{ if(e.code==='Escape' && e.shiftKey && !e.repeat && this.on && !this._lookOff && this.session && this.session.started){ e.preventDefault(); this.letGo(); } };
    // What the service windows read, asked for ahead once the cell's own load is done with the engine (95_wg_play_services.js).
    setTimeout(()=>{ if(this.on && typeof WgPlaySvc==='object' && WgPlaySvc.ahead) WgPlaySvc.ahead(); }, 8000);
    this._lookBlur=()=>this.letGo();
    // Where the browser holds the pointer (no shell), its own Esc lets it go without a key reaching the page.
    this._lookLock=()=>{ if(!document.pointerLockElement && this.wantsLook() && !(App.R && App.R.onCursor)) this.letGo(); };
    window.addEventListener('pointerdown', this._lookDown, true); window.addEventListener('keydown', this._lookEsc);
    window.addEventListener('blur', this._lookBlur); document.addEventListener('pointerlockchange', this._lookLock);
    // Any input ends the idle camera and starts its clock again (`active`).
    this._idle=e=>this.idleEvent(e);
    for(const n of ['keydown', 'pointerdown', 'pointermove']) window.addEventListener(n, this._idle, true);
    this._kd=e=>{ const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable)) return;
      const acts=this.actionsFor(e.code); if(acts.includes('run')) this._held.run=true;
      if(acts.includes('alwaysRun') && !e.repeat){ this._alwaysRun=this._held.alwaysRun=!this._held.alwaysRun; }
      // A direction pressed ends Auto Run; Auto Run's own key turns it on or off.
      if(acts.some(a=>a==='forward' || a==='back' || a==='left' || a==='right')) this._autoRun=false;
      if(acts.includes('autoRun') && !e.repeat && this.inWorld()){ e.preventDefault(); this.toggleAutoRun(); }
      if(acts.includes('pov') && !e.repeat && this.inWorld() && !(typeof WgChargen==='object' && WgChargen.off.has('viewswitch'))){ e.preventDefault(); this.povDown(); }
      if(acts.includes('activate') && !e.repeat){ e.preventDefault(); this.activate(); }
      // QuickSave and QuickLoad (95_wg_play_save.js), on the game's keys or the registry's.
      if(typeof WgPlaySave==='object' && (acts.includes('quickSave') || acts.includes('quickLoad'))) WgPlaySave.key(acts, e); };
    this._ku=e=>{ const acts=this.actionsFor(e.code); if(acts.includes('run')) this._held.run=false; if(acts.includes('pov')) this.povUp(); };
    window.addEventListener('keydown', this._kd); window.addEventListener('keyup', this._ku);
    this._timer=setInterval(()=>{ this.tick(); this.viewStep(); this.vanityStep(0.1); }, 100);
    this.compassLoop();
    if(typeof WgPlayFight==='object') WgPlayFight.begin();
    if(typeof WgMenus==='object') WgMenus.begin();
    if(typeof WgQuick==='object') WgQuick.begin();
    if(typeof WgPlayOptions==='object') WgPlayOptions.begin();
    if(typeof WgChargen==='object') WgChargen.resume();
    // A script's MessageBox still waiting from before Play was left is drawn again.
    if(typeof WgScripts==='object' && WgScripts.msg && WgScripts.drawMsg) WgScripts.drawMsg();
  },
  unlisten(){
    if(this._lookDown){
      window.removeEventListener('pointerdown', this._lookDown, true); window.removeEventListener('keydown', this._lookEsc);
      window.removeEventListener('blur', this._lookBlur); document.removeEventListener('pointerlockchange', this._lookLock);
      this._lookDown=this._lookEsc=this._lookBlur=this._lookLock=null;
    }
    { const R=typeof App==='object' && App.R; if(R && R.freeLook) R.freeLook(false); if(this._lookNote) this._lookNote.hidden=true; }
    if(this._kd) window.removeEventListener('keydown', this._kd);
    if(this._ku) window.removeEventListener('keyup', this._ku);
    this._kd=this._ku=null;
    if(this._idle){ for(const n of ['keydown', 'pointerdown', 'pointermove']) window.removeEventListener(n, this._idle, true); this._idle=null; }
    if(this._vanity) this.vanityEnd(true);
    if(typeof WgMenus==='object') WgMenus.end();
    if(typeof WgQuick==='object') WgQuick.end();
    if(typeof WgPlayOptions==='object') WgPlayOptions.end();
    if(typeof WgPlayMap==='object') WgPlayMap.leave();
    if(this._timer){ clearInterval(this._timer); this._timer=0; }
  },
  /** Play's hold on the walking body let go. */
  stop(){
    this.unlisten();
    this.padRelease();
    // A door caught mid-swing ends its swing.
    if(this._swingRaf && typeof cancelAnimationFrame==='function') cancelAnimationFrame(this._swingRaf);
    this._swingRaf=0; this._asides.clear(); this._npcAsked.clear();
    if(typeof WgScripts==='object' && WgScripts.place && this._doors && [...this._doors.values()].some(d=>d.dir)) this.swingStep(10);
    if(this._pov){ clearTimeout(this._pov.timer); this._pov=null; }
    this._viewWait=false;
    if(this._swing) this.swingEnd(true);
    this._autoRun=false;
    const R=App && App.R; if(R){ R.playKeys=null; R.playRules=null; R.playLook=null; R.playHeld=null; R.walkAz=null; if(R.thirdDist>0) this.third(false); this.fov(false); }
    if(this._camRaf && typeof cancelAnimationFrame==='function') cancelAnimationFrame(this._camRaf);
    this._camRaf=0;
    if(this._mapRaf && typeof cancelAnimationFrame==='function') cancelAnimationFrame(this._mapRaf);
    this._mapRaf=0;
  },
  /** The body jumped (71_wg_walk.js `jumped`): its fatigue off the player's bar (cs-ghidra/archive/r52_magic.md "The jump's
   *  cost and skill use"), and the body's Fatigue percent follows. */
  jumped(cost){
    const A=(typeof WgScripts==='object' && WgScripts.actors)? WgScripts.actors.get('player') : null;
    if(!A || !(A.max && A.max[2]>0)) return;
    A.fp=Math.max(0, (+A.fp||0)-(+cost||0));
    this.syncFatigue(A);
    if(typeof WgPlayFight==='object') WgPlayFight.used(20, 0);   // Acrobatics for the jump
  },
  /** The walking body's Fatigue percent from the player's bar (the jump's height and the fall's cost read it). */
  syncFatigue(A){
    if(!A || !(A.max && A.max[2]>0) || typeof WgWalk!=='object') return;
    WgWalk.st.fatigue=Math.max(0, Math.min(100, 100*(+A.fp||0)/A.max[2]));
  },
  tick(){
    this.syncLook();
    if(typeof WgMenus==='object' && WgMenus.pinTick) WgMenus.pinTick();
    if(typeof WgPlaySpawn==='object') WgPlaySpawn.tick();
    // Controls off or a menu up: what was held when it began stops too.
    const fly=App.R && App.R.fly;
    if(this.on && fly && fly.keys && ((typeof WgScripts==='object' && WgScripts.controlsOff) || (typeof WgMenus==='object' && WgMenus.holds()))) for(const k of Object.keys(fly.keys)) delete fly.keys[k];
    if(this.on) this.syncFatigue((typeof WgScripts==='object' && WgScripts.actors)? WgScripts.actors.get('player') : null);
    if(this.on && typeof WgMenus==='object') WgMenus.encumber();
    if(this.on && typeof WgPlayMap==='object') WgPlayMap.step();
    if(this.on && this._hud && !this._hud.hidden){ this.drawHud(); this.drawTip(); }
  },
  drawTip(){
    const h=this._hud, tip=h && h.querySelector('.tip'); if(!tip) return;
    const lines=this._going? null : this.tipFor(this.target());
    // Ten times a second: the page is touched only when it says something else.
    const says=lines? lines.join('\n') : null;
    if(says===this._tipSays && tip.hidden===!lines && (!lines || tip.firstChild)) return;
    this._tipSays=says;
    tip.hidden=!lines;
    if(lines) wgSet(tip, lines.map(l=>wgEl('div', null, l)));
  },

  /* ---- the card (start form), the HUD ------------------------------------------------------ */

  styles(){
    if($('#wgPlayCss')) return;
    const st=document.createElement('style'); st.id='wgPlayCss';
    st.textContent=`
#wgPlayCard{position:fixed;left:50%;top:calc(var(--top-h,40px) + 24px);transform:translateX(-50%);z-index:300;width:min(560px,94vw);max-height:calc(100vh - 90px);overflow:auto;
  background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:var(--r-box);padding:12px 14px;font-size:12px;box-shadow:0 8px 30px rgba(0,0,0,.45)}
#wgPlayCard[hidden]{display:none}
.wgPlayMode #vphintWalk{display:none}
.wgPlayFull #topbar,.wgPlayFull #left,.wgPlayFull #right,.wgPlayFull #vpbar,.wgPlayFull #vpTop,.wgPlayFull #vptools,
.wgPlayFull #vpSpeed,.wgPlayFull #vphint,.wgPlayFull #stats,.wgPlayFull #legend,.wgPlayFull #doorTip{display:none!important}
#wgPlayCard h2{margin:0 0 8px;font-size:15px}
#wgPlayCard .pr{display:grid;grid-template-columns:130px 1fr;gap:4px 8px;align-items:center;margin:4px 0}
#wgPlayCard .pr input[type=text],#wgPlayCard .pr input[type=number],#wgPlayCard .pr select{width:100%;box-sizing:border-box}
#wgPlayCard .att{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 8px}
#wgPlayCard .att label{display:flex;flex-direction:column;font-size:11px;color:var(--tx2)}
#wgPlayCard .bar{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
#wgPlayCard .hint,#wgPlayCard .fid{color:var(--tx3);font-size:11px;margin-top:6px}
#wgPlayCard .vids .vl{max-height:180px;overflow:auto;margin-top:4px}
#wgPlayCard .vids .vr{display:flex;gap:6px;align-items:center;margin:2px 0}
#wgPlayCard .vids .vr .hint{margin:0}
#wgPlayHud{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:40;font-family:inherit}
#wgPlayHud[hidden]{display:none}
/* The console's ToggleMenus (95_wg_play_options.js toggleMenus, 0x583e24): every window Play keeps in the view, the HUD, the
   tooltips and the cursor hidden; the view itself and the Preview's own messages stay. */
body.wg-tm #vpwrap>:not(#gl):not(#toasts):not(#vpover),body.wg-tm #wgTip{display:none!important}
body.wg-tm #vpwrap,body.wg-tm #vpwrap *{cursor:none!important}
#wgPlayHud .bars{position:absolute;left:8px;bottom:8px;display:flex;flex-direction:column;gap:2px}
#wgPlayHud .fb{position:relative;width:65px;height:12px;box-sizing:border-box;border:1px solid rgba(223,201,159,.55);background:rgba(0,0,0,.55)}
#wgPlayHud .fb i{position:absolute;left:0;top:0;bottom:0}
#wgPlayHud .xh{position:absolute;left:50%;top:50%;width:0;height:0}
#wgPlayHud .xh b{position:absolute;background:rgba(223,201,159,.85)}
#wgPlayHud .xh.art b{display:none}
#wgPlayHud .xh img{position:absolute;left:-16px;top:-16px;width:32px;height:32px;max-width:none}
#wgPlayHud .tip{position:absolute;left:50%;top:calc(50% + 28px);transform:translateX(-50%);padding:3px 8px;background:rgba(0,0,0,.7);border:1px solid rgba(223,201,159,.6);white-space:nowrap}
#wgPlayHud .fade{position:absolute;left:0;top:0;right:0;bottom:0;background:#000;opacity:0}
#wgPlayHud .load{position:absolute;left:87%;top:91%;transform:translate(-50%,-50%);padding:4px 8px;border:1px solid rgba(223,201,159,.55);background:rgba(0,0,0,.75);text-align:center}
#wgPlayHud .load[hidden]{display:none}
#wgPlayHud .load div{width:130px;height:8px;margin-top:3px;background:#000}
#wgPlayHud .load i{display:block;height:100%;width:0;background:currentColor}
#wgPlayHud .msg{position:absolute;left:50%;top:10px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px}
#wgPlayHud .msg[hidden],#wgPlayHud .place[hidden]{display:none}
#wgPlayHud .msg div{padding:3px 10px;background:rgba(0,0,0,.65)}
#wgPlayHud .place{position:absolute;right:8px;bottom:78px;white-space:nowrap}
#wgPlayHud .nf{position:absolute;box-sizing:border-box;background:rgba(0,0,0,.55)}
#wgPlayHud .nf i{position:absolute;background-repeat:no-repeat;background-size:100% 100%}
#wgPlayHud .nf:not(.art){border:1px solid rgba(223,201,159,.55)}
#wgPlayHud .nf i[data-part$=corner]{width:2px;height:2px}
#wgPlayHud .nf i[data-part=top],#wgPlayHud .nf i[data-part=bottom]{left:2px;right:2px;height:2px}
#wgPlayHud .nf i[data-part=left],#wgPlayHud .nf i[data-part=right]{top:2px;bottom:2px;width:2px}
#wgPlayHud .nf i[data-part^=top]{top:0}
#wgPlayHud .nf i[data-part^=bottom]{bottom:0}
#wgPlayHud .nf i[data-part=left],#wgPlayHud .nf i[data-part$=left_corner]{left:0}
#wgPlayHud .nf i[data-part=right],#wgPlayHud .nf i[data-part$=right_corner]{right:0}
#wgPlayHud .map{right:8px;bottom:8px;width:65px;height:65px;overflow:hidden}
#wgPlayHud .map img{position:absolute;left:50%;top:50%;width:32px;height:32px;max-width:none}
#wgPlayHud .sneak{left:157px;bottom:14px;width:36px;height:36px}
#wgPlayHud .sneak[hidden]{display:none}
#wgPlayHud .sneak img{position:absolute;left:2px;top:2px;width:32px;height:32px}
#wgPlayHud .wslot,#wgPlayHud .mslot{bottom:14px;width:36px;height:36px}
#wgPlayHud .wslot{left:77px}
#wgPlayHud .mslot{left:117px}
#wgPlayHud .wslot img,#wgPlayHud .mslot img{position:absolute;left:2px;top:2px;width:32px;height:32px}
#wgPlayHud :is(.wslot,.mslot).ench{background:var(--mini,none) 2px 2px/32px 32px no-repeat}
#wgPlayHud .sb{position:absolute;bottom:8px;width:36px;height:6px;box-sizing:border-box;border:1px solid rgba(223,201,159,.55);background:rgba(0,0,0,.55)}
#wgPlayHud .sb[hidden],#wgPlayHud .slotname[hidden]{display:none}
#wgPlayHud .fx{position:absolute;right:79px;bottom:8px;display:flex;flex-direction:column-reverse;align-items:flex-end}
#wgPlayHud .fl{display:flex;padding:1px;border:1px solid rgba(223,201,159,.55)}
#wgPlayHud .fx[hidden],#wgPlayHud .fx img[hidden],#wgPlayHud .npc[hidden]{display:none}
#wgPlayHud .fx img{width:16px;height:16px}
#wgPlayHud .npc{position:absolute;left:8px;bottom:52px;width:65px;height:12px;box-sizing:border-box;border:1px solid rgba(223,201,159,.55);background:rgba(0,0,0,.55)}
#wgPlayHud .npc i{position:absolute;left:0;top:0;bottom:0}
#wgPlayHud .breath{position:absolute;left:50%;top:5%;transform:translate(-50%,-50%);border:5px solid rgba(223,201,159,.55);padding:2px;background:rgba(0,0,0,.55);text-align:center}
:root[data-gm~="thick"] #wgPlayHud .breath{border:4px solid #8b7a4f;border-image:var(--gm-thick) 4 repeat;padding:5px}
#wgPlayHud .breath[hidden]{display:none}
#wgPlayHud .breath b{display:block;font-weight:normal;margin-bottom:2px}
#wgPlayHud .breath span{display:block;position:relative;width:200px;height:10px}
#wgPlayHud .breath i{position:absolute;left:0;top:0;bottom:0}
#wgPlayHud.foe .slotname{bottom:68px}
#wgPlayHud .sb i{position:absolute;left:0;top:0;bottom:0}
#wgPlayHud .wslot-bar{left:77px}
#wgPlayHud .mslot-bar{left:117px}
#wgPlayHud .slotname{position:absolute;left:10px;bottom:56px;white-space:nowrap}
#wgPlayHud.nox .xh{display:none}
#wgPlayHud img[hidden]{display:none}
#wgPlayLook{position:absolute;left:50%;top:40%;transform:translateX(-50%);z-index:41;pointer-events:none;padding:4px 10px;background:rgba(0,0,0,.7);border:1px solid rgba(223,201,159,.6)}
#wgPlayLook[hidden]{display:none}`;
    document.head.appendChild(st);
  },
  card(){
    this.styles();
    let d=this._card;
    const f=Object.assign({}, this.FORM, (this.session && this.session.form)||{});
    if(!d){ d=document.createElement('div'); d.id='wgPlayCard'; document.body.appendChild(d); this._card=d; }
    d.hidden=false;
    this.syncChrome();   // the card is the Preview's: its interface shows with it
    const opt=(v, t, sel)=>wgEl('option', Object.assign({value:v}, sel? {selected:''} : {}), t);
    const attrs=this.ATTRS.map((n, i)=>wgEl('label', null, n, wgEl('input', {type:'number', min:0, max:255, 'data-a':i, value:f.attr[i], class:'fld'})));
    const row=(l, c)=>wgEl('div', {class:'pr'}, wgEl('label', null, l), c);
    wgSet(d, [wgEl('h2', null, 'Play: start'),
      row('Cell', wgEl('input', {type:'text', id:'plCell', class:'fld', value:f.cell, placeholder:'a cell name, "x,y", or empty for the one open', spellcheck:'false'})),
      row('Spot', wgEl('select', {id:'plSpot', class:'fld'}, opt('view', 'Where the camera stands', f.spot==='view'), opt('xyz', 'x y z (world units)', f.spot==='xyz'))),
      row('x y z', wgEl('div', {style:'display:flex;gap:4px'}, ['x','y','z'].map(k=>wgEl('input', {type:'number', id:'pl_'+k, class:'fld', value:f[k]})))),
      row('Name', wgEl('input', {type:'text', id:'plName', class:'fld', value:f.name, spellcheck:'false'})),
      row('Race, class', wgEl('div', {style:'display:flex;gap:4px'}, wgEl('input', {type:'text', id:'plRace', class:'fld', value:f.race}), wgEl('input', {type:'text', id:'plCls', class:'fld', value:f.cls}))),
      row('Sex', wgEl('select', {id:'plSex', class:'fld'}, opt('f', 'Female', f.sex==='f'), opt('m', 'Male', f.sex==='m'))),
      row('Camera', wgEl('select', {id:'plPerson', class:'fld'}, opt('first', 'First person', f.person==='first'), opt('third', 'Third person', f.person==='third'))),
      row('Videos', wgEl('label', {style:'padding:0', title:'The company and Morrowind logos when Play opens, and the intro on Start when Morrowind.ini\'s [PreLoad] names a first cell, as the game plays them. Esc skips each.'},
        wgEl('input', {type:'checkbox', id:'plVideosOn', checked:this.videosOn()}), ' The logos and the intro')),
      typeof WgPlayFight==='object'? WgPlayFight.cardRows(f) : null,
      wgEl('div', {class:'att'}, attrs),
      row('Athletics, Acrobatics, Sneak', wgEl('div', {style:'display:flex;gap:4px'}, ['athletics','acrobatics','sneak'].map(k=>wgEl('input', {type:'number', min:0, max:255, id:'pl_'+k, class:'fld', value:f[k]})))),
      f.carry? wgEl('div', {class:'hint', id:'plCarry'}, 'From the save: '+(f.carry.inventory||[]).length+' kinds of item, '+(f.carry.equipped||[]).length+' equipped'+((f.carry.spells||[]).length? ', '+f.carry.spells.length+' spells, powers and abilities' : '')+'.') : null,
      wgEl('div', {class:'bar'}, typeof WgPlayLua==='object'? wgEl('button', {class:'btn dim', id:'plMods', title:'Which of the load order\'s Lua mods run in Play'}, 'Lua mods') : null, wgEl('button', {class:'btn dim', id:'plSave', title:'Start from a save: a Morrowind save gives where the player stands, the stats, what the player carries and has equipped; an OpenMW save the stats and what the player carries'}, 'From a save…'), typeof WgPlaySave==='object'? wgEl('button', {class:'btn dim', id:'plLoadGame', title:'Load one of Play\'s own saves (Save in the main menu, or QuickSave)'}, 'Load game') : null, typeof WgChargen==='object'? wgEl('button', {class:'btn dim', id:'plNew', title:'A new game as the game starts one: the prison ship, and character creation as the load order\'s scripts run it'}, 'New game') : null, wgEl('button', {class:'btn pri', id:'plGo'}, 'Start')),
      wgEl('div', {class:'hint'}, 'New game starts on the prison ship with character creation; Start is the shortcut: a character in a cell. The mouse looks around and the game fills the window; Shift+Esc lets the mouse go and brings back the Preview\'s menus and buttons, and a click in the view takes it back. Esc opens the game\'s main menu, and the key left of 1 the console.'),
      wgEl('div', {class:'hint'}, 'Keys: ', wgEl('span', {id:'plKeys'}, this.keyHint())),
      wgEl('details', {class:'vids', id:'plVideos'}, wgEl('summary', null, 'Videos'), wgEl('div', {class:'vl'}, wgEl('div', {class:'hint'}, 'Reading your install\'s Video folder...'))),
      this.fidelityCard()]);
    const fresh=d.querySelector('#plNew'); if(fresh) fresh.onclick=()=>WgChargen.newGame();
    const mine=d.querySelector('#plLoadGame'); if(mine) mine.onclick=()=>{ d.hidden=true; WgPlaySave.loadMenu(()=>this.card()); };
    const mods=d.querySelector('#plMods'); if(mods) mods.onclick=()=>WgPlayLua.panel();
    d.querySelector('#plGo').onclick=()=>this.start(this.readForm(d));
    d.querySelector('#plVideosOn').onchange=e=>this.setVideos(e.target.checked);
    this.videoCard(d);
    d.querySelector('#plSave').onclick=()=>this.fromSave(d);
  },
  readForm(d){
    const g=id=>d.querySelector('#'+id), n=id=>+g(id).value||0;
    const f={cell:g('plCell').value.trim(), spot:g('plSpot').value, x:n('pl_x'), y:n('pl_y'), z:n('pl_z'), name:g('plName').value, race:g('plRace').value, cls:g('plCls').value,
      sex:g('plSex').value, person:g('plPerson').value, attr:[...d.querySelectorAll('[data-a]')].map(i=>+i.value||0),
      athletics:n('pl_athletics'), acrobatics:n('pl_acrobatics'), sneak:n('pl_sneak')};
    const gear=d.querySelector('#plGear'); if(gear && gear.value.trim()) f.gear=gear.value.trim();
    const spells=d.querySelector('#plSpells'); if(spells && spells.value.trim()) f.spells=spells.value.trim();
    // A save's things stay with the character; its facing only while the spot is still the save's.
    const was=(this.session && this.session.form)||{};
    if(was.carry) f.carry=was.carry;
    if(was.skills) f.skills=was.skills;
    if(was.level) f.level=was.level;
    if(was.now) f.now=was.now;
    if(was.rot!=null && f.spot==='xyz' && f.x===was.x && f.y===was.y && f.z===was.z) f.rot=was.rot;
    return f;
  },
  /** Start from a save, picked once: the stats (`WgWalk.fromSave`), the game state (`WgScripts.fromSave`: globals, journal,
   *  bounty, what the player carries and has equipped, the factions joined and their ranks) and, from a Morrowind save, where the
   *  player stands. */
  async fromSave(d){
    let p;
    try{ p=await Engine.pick('open',{filters:[{name:'Saves (OpenMW, Morrowind)', extensions:['omwsave','ess']}]}); }catch(_){ return; }
    if(!p) return;
    const base=this.readForm(d), form=Object.assign({}, base);
    if(typeof WgWalk==='object'){
      const r=await WgWalk.fromSave(p);
      if(r) Object.assign(form, this.saveStats(r));
    }
    const g=(typeof WgScripts==='object' && WgScripts.fromSave)? await WgScripts.fromSave(p) : null;
    if(g){
      if(g.name) form.name=g.name;
      const at=this.saveStart(g.place, n=>this.isInterior(n));
      if(at) Object.assign(form, at);
      form.carry={inventory:g.inventory||[], equipped:g.equipped||[], spells:g.spells||[], charges:g.charges||[], stolen:g.stolen||[], factions:g.factions||[]};
    }
    this.session=Object.assign(this.session||{started:false}, {form});
    this.card();
  },
  /** The Fidelity card: what Play does not do as the game does. Hidden until opened. */
  FIDELITY:[
    'Rules: movement, jump and falls follow the game (r16, r26, r45), and a jump\'s fatigue (r52); slope 46 degrees and a 32 unit step are the exe\'s (r50).',
    'Camera: FOV 75; the third person stands 180 units behind the head with no zoom and is pulled in by objects and the land, as the game does (r52), round a pivot at the race\'s height x 124. There is no vanity mode.',
    'Activate works on doors, people, containers, bodies, books and things to take; the tooltip shows where a door leads or who stands there. Doors and containers take the lock, key and trap the load order and scripts have, a load door plays its open sound; a swinging door turns a quarter turn in a second with its sounds and waits, silent, for whoever stands in its way; NPCs and two-legged creatures open the doors they walk into, and one a leaf touches steps aside. How near a leaf touches a body, and the way and length of that step, are Play\'s own until read in the game.',
    'Cells: as in the game, only the scripts of the room you are in, or of the 3x3 squares round you outdoors, run; a cell you leave keeps its things and their scripts\' values, and they go on when you come back. The game\'s cell cache (Morrowind.ini\'s Exterior and Interior Cell Buffer, 25 and 5) decides when a cell is read again. An NPC or creature that walks into the next square, and anything a script\'s Position or PositionCell sends to another cell, is in that cell from then on. Not read in the game yet (guesses): that the walk moves an actor into the next cell; that an outdoor cell you walk back into while it is still cached keeps its dead as they were; that looping sounds stop at a door or a teleport but not at a step into the next square; that a left cell\'s looping sound stops.',
    'Dialogue: the game\'s window, picks, result scripts, Choice and the arrest (cs-ghidra/archive/r52_dialogue.md). Text macros that need a faction\'s rank names come later. The player\'s skills other than the form\'s three start at 30.',
    'Services: the windows have the game\'s parts and sizes (cs-ghidra/archive/r58_menus.md) in your install\'s art and font. Barter prices your worn weapons, armor and tools by their wear (Play keeps no light time left; a filled soul gem at its value x the soul), restocks when the window opens, and fills leveled lists once per session. Training has no fade, and its two hours give back only fatigue (spells in force do not run on). Travel has no fade, map line or guild guide sound, runs no spells or AI for its hours, and its followers all stand on the arrival spot. A repair mends the copy picked; each copy keeps its own condition. A taunt or intimidate starts no fight of its own on the spot.',
    'Voice lines: Hello, Idle, Hit, Attack and Flee are picked as the game picks them; the mouth does not move yet (the head\'s talk keys are not read).',
    'Videos: the logos play when Play opens, then the first main menu comes up with the Morrowind logo behind it and the intro on Start, after the cell loads, when Morrowind.ini\'s [PreLoad] names a first cell; the start form\'s switch for them is Wraithguard\'s own. The video\'s sound follows the Preview\'s master volume (whether the game\'s does is unread).',
    'HUD: the crosshair, compass arrow, sneak icon and their borders are your install\'s art. The local map is drawn by the Preview\'s renderer a moment after a cell stands, and a save\'s own explored squares and notes are not read. Bare hands show the Hand-to-hand skill\'s icon in the weapon slot (the game\'s own path for it was not read); an enchanted item\'s icon stands on the inventory\'s magic glow. The row of active effects (left of the map, one 16 pixel icon an effect) and the health bar of the one you last struck (above your bars, for fNPCHealthBarTime then fading) are placed as OpenMW places them: the game\'s layout for them is not read. Under water the breath bar shows at the top\'s middle in color_misc (its place and color are guesses), and the breath comes back whole as you surface.',
    'Main menu, Options and console: Esc opens the main menu, as in the game (Return, New, Save, Load, Options, Credits, Exit; the buttons\' order, words, questions and pictures are guesses), and Shift+Esc lets the mouse go and shows the Preview\'s interface again, which hides while Play has the view (Wraithguard\'s own). Options, from the main menu, has the Preview\'s three volumes (no separate voice and footsteps), the difficulty, Always Run and Subtitles for the session, and Wraithguard\'s all topics and videos switches; its parts and words follow OpenMW (the game\'s window is not read). The key left of 1 opens the console: a line runs as a one-line script with the object you click as its reference, and a function that answers prints its value; the console-only commands (coc, tgm, tcl and the like) are not run.',
    'Saves: Save and Load in the main menu, and QuickSave and QuickLoad on their keys (F5 and F9 unless rebound), keep and bring back the whole session in Wraithguard\'s own format, in the browser storage beside the page (Export and Import move one to a file and back). They are not Morrowind saves; the load list can write one as an .ess, with the player and the globals (not the world\'s changes, and not tried in the game yet). The save and load lists\' parts and words, the messages, and when the game refuses to save are guesses (the game\'s save menus are not read). A save made with Lua mods keeps what they saved; animations, sounds and spells in flight start again on a load, and a script waiting on a video or partway through a block starts it again. New Game, Load and the death panel\'s buttons end the game in hand cleanly first.',
    'Keys: on Windows, the keys you rebound in the game are read from the registry, with the mouse sensitivity and Mouse Flip Y; elsewhere the game\'s defaults. The mouse turns by the game\'s radians a count, a page pixel taken as one count a screen pixel. The order Next and Previous Weapon and Spell go in, and what a quick key does, are OpenMW\'s (not read in the game yet). A game controller is the game\'s joystick: its buttons by the game\'s joystick bindings (the registry\'s on Windows), the left stick moves and the right stick looks; with Morrowind.ini\'s Joystick X Turns on (as it is without the line) the left stick\'s left and right turn instead of sliding, and a binding to the hat (POV) is the D-pad. The view\'s sway and the idle orbit camera are not there.',
    'New game: the prison ship and character creation run as the load order\'s scripts do. The menus have the game\'s parts and sizes in your install\'s art and font, and the race menu turns the head as it is drawn. From a save: a Morrowind save gives where the player stands, the stats (with current health, magicka and fatigue, level, race, class and sex), what the player carries and has equipped, the factions joined and their ranks, and the spells it knows (one made in the save is in the save alone, so it cannot be cast; an OpenMW save\'s spells are not read); the cells and references a save changed are not read yet.',
    'OpenMW Lua mods run in Play on an OpenMW setup, each on or off in Lua mods, with one box for all of them (all on at first, as in the game; the Preview keeps its own switches). They get Play\'s player, menus, keys, fights and effects; the rules underneath stay Morrowind\'s, not OpenMW\'s, and what a mod may still miss is in viewer-shell/PLAY_LUA.md. MWSE mods: only the few calls the Preview answers.'],
  fidelityCard(){
    return wgEl('details', {class:'fid', id:'plFid'}, wgEl('summary', null, 'Fidelity: known differences from the game'), wgEl('ul', null, this.FIDELITY.map(t=>wgEl('li', null, t))));
  },
  /** The HUD overlay on the viewport. */
  hud(){
    this.styles();
    const wrap=$('#vpwrap')||document.body;
    let h=this._hud;
    if(!h){
      h=document.createElement('div'); h.id='wgPlayHud'; this._hud=h;
      h.innerHTML='<div class="fade"></div><div class="bars"></div><div class="xh"><img alt="" hidden></div><div class="tip" hidden></div><div class="msg" hidden></div><div class="place" hidden></div><div class="load" hidden><span>Loading...</span><div><i></i></div></div>';
      wrap.appendChild(h);
      const xh=h.querySelector('.xh');
      for(const [w, hh, l, t] of [[2, 8, -1, -12], [2, 8, -1, 4], [8, 2, -12, -1], [8, 2, 4, -1]]){
        const b=document.createElement('b'); b.style.cssText='width:'+w+'px;height:'+hh+'px;left:'+l+'px;top:'+t+'px'; xh.appendChild(b);
      }
      for(const [cls, title] of [['map','Map'], ['sneak','Sneaking unnoticed']]){
        const f=this.frameEl(cls, title), img=document.createElement('img'); img.alt=''; img.hidden=true; f.appendChild(img); h.appendChild(f);
      }
      h.querySelector('.sneak').hidden=true;
      // The weapon and magic slots: a 36 x 36 frame round a 32 x 32 icon, a 36 x 6 bar under it; the picked one's name over them.
      for(const [cls, title] of [['wslot','Weapon'], ['mslot','Magic']]){
        const f=this.frameEl(cls, title), img=document.createElement('img'); img.alt=''; img.hidden=true; f.appendChild(img); h.appendChild(f);
        const b=document.createElement('div'); b.className='sb '+cls+'-bar'; b.hidden=true; b.appendChild(document.createElement('i')); h.appendChild(b);
      }
      const nm=document.createElement('div'); nm.className='slotname'; nm.hidden=true; h.appendChild(nm);
    }
    h.hidden=false;
    this.drawHud();
    this.loadArt();
  },
  drawHud(){
    const h=this._hud; if(!h) return;
    const A=(typeof WgScripts==='object' && WgScripts.actors)? WgScripts.actors.get('player') : null;
    const col=this.colors(), box=h.querySelector('.bars');
    h.style.color=this.css(col.normal);
    h.querySelector('.msg').style.color=this.css(col.notify);
    const rows=this.bars(A);
    while(box.children.length<rows.length){ const d=document.createElement('div'); d.className='fb'; d.appendChild(document.createElement('i')); box.appendChild(d); }
    rows.forEach((r, i)=>{ const d=box.children[i], bar=d.firstChild; d.dataset.id=r.id; d.title=r.id+' '+Math.round(r.cur)+' / '+Math.round(r.max);
      bar.style.width=(r.frac*100)+'%'; bar.style.background=this.css(r.color); });
    this.drawCompass();
    this.drawPlace();
    const sn=h.querySelector('.sneak'); if(sn) sn.hidden=!this.sneakHidden();
    this.drawSlots(A);
    this.drawEffects(A);
    this.drawFoe();
    this.drawBreath(A);
  },
  /** The breath window (0x62fdb0 builds it, 0x6300e0, 0x630190 updates its bar `MenuSwimFillBar`; cs-ghidra/archive/r74_todo_guesses.md
   *  6.5, ui_menus_and_video.md 5), shown while the player's head is under water and its breath runs (71_wg_walk.js `breathBar`):
   *  a window of its own centered at half the screen's width and a twentieth down, the label sBreath over a 200 x 10 bar, border
   *  5, padding 2, no numbers. The bar is 0, 0.8, 0.8 at alpha 0.8; out of breath it is full and red, its alpha 0.6666 + 0.3333 x
   *  a sine that advances 8 a second. */
  BREATH:{size:[200,10], border:5, pad:2, color:[0,204,204], alpha:0.8, empty:[255,0,0], pulse:8},
  /** The out-of-breath bar's alpha `secs` after it emptied: 0.6666 + 0.3333 x sin(8 x secs) (r74 6.5). */
  breathPulse(secs){ return 0.6666+0.3333*Math.sin(this.BREATH.pulse*Math.max(0, +secs||0)); },
  drawBreath(A, now){
    const h=this._hud; if(!h) return;
    let win=h.querySelector('.breath');
    if(!win){
      win=document.createElement('div'); win.className='breath';
      const lab=document.createElement('b'), box=document.createElement('span'); box.dataset.el='MenuSwimFillBar'; box.appendChild(document.createElement('i'));
      win.appendChild(lab); win.appendChild(box); h.appendChild(win);
    }
    const b=typeof WgWalk==='object' && WgWalk.breathBar? WgWalk.breathBar(A) : null;
    win.hidden=!b;
    if(!b){ this._breathOut=null; return; }
    const M=typeof WgMenus==='object' && WgMenus.word? WgMenus : null, B=this.BREATH, bar=win.querySelector('i');
    // The window's frame is the game's fixed frame art (`ui_createFixedFrame`: menu_thick_border, 4; cs-ghidra/archive/
    // r87_storm_breath_witnesses.md 5, H), as the other fixed frames have it (95_wg_play_look.js), a plain line until the art is
    // read. TODO(r104 4 guess): the label's color is color_normal: TODO.md "Breath under water".
    win.firstChild.textContent=M? M.word('sBreath', 'Breath') : 'Breath';
    win.firstChild.style.color=this.css(this.colors().normal);
    const t=(now!=null? now : performance.now())/1000;
    if(b.cur<=0){
      if(this._breathOut==null) this._breathOut=t;
      // TODO(r74 6.5): "red" as 255, 0, 0 and the sine's 8 as radians a second are guesses: TODO.md "Breath under water".
      bar.style.width='100%'; bar.style.background='rgba('+B.empty.join(',')+','+this.breathPulse(t-this._breathOut)+')';
    } else {
      this._breathOut=null;
      bar.style.width=(b.frac*100)+'%'; bar.style.background='rgba('+B.color.join(',')+','+B.alpha+')';
    }
  },

  /* ---- the HUD's active-effects row and the target's health bar (cs-ghidra/ui_menus_and_video.md 5) --------------- */

  /** The effects in force on the player, as the magic window's top row has them (95_wg_play_menus.js `inForce`): [{id,
   *  icon, name}]. */
  effects(A){
    const M=typeof WgMenus==='object'? WgMenus : null; if(!A || !M || !M.inForce || !M.D) return [];
    const active=M.inForce(A); if(!Array.isArray(active)) return [];
    return active.map(e=>{ const r=M.rec('effects', e)||{}, key=((M.D.effectNames)||[])[e]||'';
      return {id:e, icon:r.icon? 'icons/'+r.icon : '', name:M.word(key, 'Effect '+e)}; });
  },
  /** The icons left of the local map box, 16 x 16, one a magic effect however many spells give it, in the order they came
   *  (0x5e2480): as many a row as the room between the slots and the map holds, the first row at the bottom, up to three,
   *  each in the thin border (0x5f3180). */
  drawEffects(A){
    const h=this._hud; if(!h) return;
    let row=h.querySelector('.fx');
    if(!row){ row=document.createElement('div'); row.className='fx'; row.dataset.el='MenuMulti_magic_icons'; h.appendChild(row); }
    const list=this.effects(A), sig=list.map(x=>x.id).join(',');
    if(row.dataset.sig===sig) return;
    row.dataset.sig=sig; row.textContent='';
    const room=(h.clientWidth||0)-79-200, many=room>=16? Math.floor(room/16) : 21, lines=[];
    list.forEach((x, i)=>{
      const n=Math.min(2, Math.floor(i/many)), line=lines[n]||(lines[n]=row.appendChild(Object.assign(document.createElement('div'), {className:'fl'})));
      const img=document.createElement('img'); img.alt=''; img.title=x.name; img.dataset.effect=String(x.id); img.hidden=true;
      line.appendChild(img);
      if(x.icon && typeof Engine==='object' && Engine.bytes) this.art(x.icon).then(u=>{ if(u){ img.src=u; img.hidden=false; } });
    });
    row.hidden=!list.length;
  },
  /** The actor the player last struck or swung at and missed (73_wg_scripts.js `hurt`, `struck`; 92_wg_combat.js): its bar
   *  shows for fNPCHealthBarTime seconds, the last fNPCHealthBarFade of them fading to half, then it is gone
   *  (0x5f73d0, 0x5f74c0; asked by 0x557cf0 and, on a miss, 0x555290). */
  noteFoe(B){
    if(!B || B.key==='player' || !B.max) return;
    this._foe={A:B, at:performance.now()};
    this.drawFoe();
  },
  /** The target's bar now: {frac, alpha} or null when none shows. `now` in ms. */
  foeBar(now){
    const f=this._foe; if(!f || !f.A) return null;
    const M=typeof WgMenus==='object'? WgMenus : null, g=(k, d)=>M && M.gm? M.gm(k, d) : d;
    const show=Math.max(0, +g('fNPCHealthBarTime', 3))*1000, fade=Math.max(0, +g('fNPCHealthBarFade', 0.5))*1000, t=(now==null? performance.now() : now)-f.at;
    if(t>=show){ this._foe=null; return null; }
    const max=+(f.A.max||[])[0]||0, hp=Math.max(0, +f.A.hp||0);
    return {frac:max>0? Math.min(1, hp/max) : 0, alpha:fade>0? Math.min(1, ((show-t)/fade+1)/2) : 1};
  },
  drawFoe(){
    const h=this._hud; if(!h) return;
    let bar=h.querySelector('.npc');
    if(!bar){ bar=document.createElement('div'); bar.className='npc'; bar.dataset.el='MenuMulti_npc_health_bar'; bar.appendChild(document.createElement('i')); h.appendChild(bar); }
    const b=this.foeBar();
    bar.hidden=!b; h.classList.toggle('foe', !!b);
    if(!b) return;
    bar.style.opacity=String(b.alpha);
    bar.firstChild.style.width=(b.frac*100)+'%'; bar.firstChild.style.background=this.css(this.colors().health);
  },

  /* ---- the weapon and magic slots (cs-ghidra/archive/r50_ui.md 2; the name's 4 seconds: cs-ghidra/archive/r52_misc.md 11) ------------- */

  /** What the two slots show: {weapon, magic}, each {id, name, icon, frac}, `frac` null for no bar. The weapon is the one in the
   *  right hand at its condition, bare hands the Hand-to-hand icon (`HAND_ICON`, 0x5f3a85); the magic is the
   *  readied spell, its first effect's icon (the plain magic icon without one), or the readied item at its charge. Condition and
   *  charge are the inventory's own reads (95_wg_play_menus.js `condition`, `chargeLeft`), kept in one place. */
  HAND_ICON:'icons/k/stealth_handtohand.dds',
  slots(A){
    const M=typeof WgMenus==='object'? WgMenus : null, frac=(v, max)=>max>0? Math.max(0, Math.min(1, (+v||0)/max)) : null;
    const out={weapon:{id:'', name:'', icon:'', frac:null, ench:false}, magic:{kind:'', id:'', name:'', icon:'', frac:null, ench:false}};
    if(!A || !M || !M.item) return out;
    const w=M.weaponInHand? M.weaponInHand(A) : '';
    if(w){ const r=M.item(w), max=+r.health||0;
      out.weapon={id:w, name:r.n||w, icon:r.icon? 'icons/'+r.icon : '', frac:max>0? frac(M.condition(A, w, max), max) : null, ench:!!r.ench}; }
    else{
      out.weapon.name=M.word? M.word('sSkillHandtohand', 'Hand to Hand') : 'Hand to Hand';
      out.weapon.icon=this.HAND_ICON;
    }
    const R=A.readyMagic;
    if(R && R.id && R.kind==='item'){
      const r=M.item(R.id), en=r.ench && M.rec('ench', r.ench), max=en? +en.charge||0 : 0;
      out.magic={kind:'item', id:R.id, name:r.n||R.id, icon:r.icon? 'icons/'+r.icon : '', frac:en && en.type!==0 && max>0? frac(M.chargeLeft(A, R.id, en), max) : null, ench:!!r.ench};
    }else if(R && R.id){
      const sp=M.rec('spells', R.id)||{}, e=(sp.fx||[])[0], fx=e && M.rec('effects', e[0]);
      out.magic={kind:'spell', id:R.id, name:sp.n||R.id, icon:fx && fx.icon? 'icons/'+fx.icon : 'textures/menu_icon_magic_mini.tga', frac:null, ench:false};
    }
    return out;
  },
  /** The slots on the HUD: icons as they arrive (the record's, else the install's default icon), the bars in
   *  color_weapon_fill and color_magic_fill, and a newly picked weapon's or spell's name for 4 seconds. */
  drawSlots(A){
    const h=this._hud; if(!h) return;
    const s=this.slots(A), col=this.colors();
    for(const [cls, x, color] of [['wslot', s.weapon, col.weapon_fill], ['mslot', s.magic, col.magic_fill]]){
      const f=h.querySelector('.'+cls), bar=h.querySelector('.'+cls+'-bar'); if(!f || !bar) continue;
      const img=f.querySelector('img');
      f.title=x.name||'';
      // Under an enchanted item's icon, `menu_icon_magic_mini.tga` 32 x 32 (MenuMulti_enchantment_icon, 0x5f3a2a, 0x5f4cde).
      f.classList.toggle('ench', !!x.ench);
      if(x.ench && !f._mini && typeof Engine==='object' && Engine.bytes){ f._mini=true; this.art('textures/menu_icon_magic_mini.tga').then(u=>{ if(u) f.style.setProperty('--mini', 'url("'+u+'")'); }); }
      if(img && img.dataset.src!==x.icon){
        img.dataset.src=x.icon; img.hidden=true; img.removeAttribute('src');
        const want=x.icon;
        if(want && typeof Engine==='object' && Engine.bytes)
          this.art(want).then(u=>u||this.art('icons/default icon.tga')).then(u=>{ if(u && img.dataset.src===want){ img.src=u; img.hidden=false; } });
      }
      bar.hidden=x.frac==null;
      if(x.frac!=null){ bar.firstChild.style.width=(x.frac*100)+'%'; bar.firstChild.style.background=this.css(color); }
    }
    const key={w:s.weapon.id, m:s.magic.kind+':'+s.magic.id};
    const was=this._slotKey; this._slotKey=key;
    if(!was) return;   // the first look at the slots names nothing
    if(key.w!==was.w) this.slotName(s.weapon.id? s.weapon.name : '');   // bare hands are not named (0x5f48a0)
    else if(key.m!==was.m) this.slotName(s.magic.id? s.magic.name : '');
  },
  /** The picked weapon's or spell's name over the slots for 4 seconds (0x5f4cde, 0x5f51eb). */
  slotName(n){
    const el=this._hud && this._hud.querySelector('.slotname'); if(!el) return;
    el.textContent=n||''; el.hidden=!n;
    clearTimeout(this._slotT);
    if(n) this._slotT=setTimeout(()=>{ el.hidden=true; }, 4000);
  },
  /* ---- messages and names (cs-ghidra/archive/r52_misc.md 11) --------------------------------------------------- */

  msgPerChar:0.1,   // fMessageTimePerChar (the exe's default)
  MSGS:3,
  /** A message box: it lasts its length x fMessageTimePerChar seconds with no minimum; three at once, a fourth drops the
   *  oldest (`ui_messagePlayer` 0x5f90c0). `ms` sets the time instead (a voice line's subtitle). */
  say(text, ms){
    const h=this._hud, box=h && h.querySelector('.msg'); if(!box) return;
    const d=document.createElement('div'); d.textContent=text; box.appendChild(d);
    while(box.children.length>this.MSGS){ const old=box.firstChild; clearTimeout(old._t); old.remove(); }
    box.hidden=false;
    d._t=setTimeout(()=>{ d.remove(); if(!box.children.length) box.hidden=true; }, ms||this.msgMs(text));
  },
  msgMs(text){ return Math.round(String(text).length*this.msgPerChar*1000); },
  /** The name of the cell the player stands in: an interior's, or the named exterior square under the player. */
  placeName(){
    const sc=App._scene, c=sc && (sc.centre||(sc.cells||[])[0]);
    if(!c) return '';
    if(c.kind==='int') return String(c.name||'');
    const R=App.R, o=sc.origin||[0,0]; if(!R || !R.cam || typeof GameData!=='object' || !GameData.grid) return '';
    const [x, y]=this.cellAt(R.cam.tx+o[0], R.cam.ty+o[1]), g=GameData.grid.get(x+','+y);
    return g && g.name? String(g.name) : '';
  },
  /** The cell's name above the map for 4 seconds when it changes (0x5f536b). */
  drawPlace(){
    const el=this._hud && this._hud.querySelector('.place'); if(!el || this._going) return;
    const n=this.placeName(); if(n===this._place) return;
    this._place=n; el.textContent=n; el.hidden=!n;
    clearTimeout(this._placeT);
    if(n) this._placeT=setTimeout(()=>{ el.hidden=true; }, 4000);
  },
};
