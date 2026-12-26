
/* =====================================================================================
   Wraithguard: a game controller in the viewer - the Steam Deck's controls or any pad
   the system reports, through the browser's Gamepad API (WebKitGTK reads it through
   libmanette, WebView2 through Windows). Standard (Xbox-style) mapping only, so any
   controller works the same; Steam's ISteamInput is not used (it needs the Steamworks
   SDK and an app id of our own) - Steam hands a non-Steam-game shortcut a standard pad.

   Two modes, A switches between them (Robin's design):

   FLY - the pad moves the camera.
     right stick   look / orbit (as dragging the mouse)
     left stick    WASD: fly forward/back/sideways at the stick's pace
                   orbit: slide the pivot across the ground
     RT / LT       up / down the world's vertical axis (both schemes; analog)
     RB / LB       orbit: zoom in / out      WASD: faster / slower
     Y             switch orbit <-> WASD
     D-pad         step to the neighbouring cell (as the cell arrows)

   CURSOR - the pad is a mouse, for the menus and everything else.
     left stick    move the cursor (faster the further it is pushed)
     right stick   scroll what is under the cursor
     RT            left click            LT   right click
     X             Shift+click (through a door, in the viewport)
     D-pad         left/right nudge a focused slider (a focused list: see MENUS)
     B             Escape (close the dialog / panel)

   MENUS - whichever mode, while a menu (the Q menu, a flyout), a dialog or a panel is open
   with the focus in it, or the page has the focus outside the 3D view, the pad works the
   page's controls as a keyboard would (`nav`, below):
     D-pad         the focus moves to the nearest control in that direction (by its box);
                   on a list or a number field left/right change the value
     A             click the focused control (a checkbox toggles)
     B             Escape (close the menu or dialog)
   Each is a function on the key binding page (slots 20-25). Nothing is open and the 3D view
   has the focus: the D-pad is the cell arrows as before. With the shell the real pointer is
   put on the focused control (the `cursor_park` command).

   A real mouse or touch (the Deck's trackpads) always works as itself, and moving it
   leaves FLY mode; a dialog opening switches to CURSOR. Nothing here writes anything;
   the camera moves through the renderer's own turn, fly and orbit goal, so smoothing and
   every other camera rule apply to the pad as to the mouse.
   Copyright (c) 2026 StaticNation.
   ===================================================================================== */
const WgPad={
  DEAD:0.16,            // stick dead zone (a Deck's sticks rest a few hundredths off centre)
  LOOK:2.6,             // radians a second at full deflection
  CURSOR:1100,          // cursor pixels a second at full deflection
  mode:'fly',
  enabled:true,         // Settings' "Game controller" (the viewer profile's `gamepad`)
  _raf:0, _last:0, _prev:[], _cx:0, _cy:0, _el:null, _badge:null, _hover:null,

  /** Run from Steam: a pad's cursor mode stays off - the Deck's trackpad is the cursor. */
  steam(){ return !!((window.__WG_VIEW__||{}).steam); },
  /** Settings' switch: off, the pad is ignored. */
  setEnabled(on){
    this.enabled=!!on;
    if(!this.enabled) this.stop();
    else if(this.pad()) this.start();
  },

  init(){
    if(typeof navigator==='undefined' || !navigator.getGamepads) return;
    // The ring is the pad's: a real press puts it away.
    window.addEventListener('pointerdown',e=>{
      if(!e.isTrusted) return;
      document.body.classList.remove('wgPadNav');
      document.querySelectorAll('.wgPadFocus').forEach(x=>x.classList.remove('wgPadFocus'));
    },true);
    window.addEventListener('gamepadconnected',()=>{ if(this.enabled) this.start(); });
    window.addEventListener('gamepaddisconnected',()=>{ if(!this.pad()) this.stop(); });
    // A real mouse or touch takes over: out of FLY (Robin: "keep touch as mouse input
    // always ... and make that automatically exit the fly around mode").
    window.addEventListener('pointermove',e=>{
      if(!e.isTrusted || !this._raf) return;
      if(Math.abs(e.movementX||0)+Math.abs(e.movementY||0)<3) return;
      this._cx=e.clientX; this._cy=e.clientY;
      if(this.mode==='fly') this.setMode('cursor', true);
      this.showCursor(false);   // the system pointer is the cursor now
    },true);
    if(this.pad() && this.enabled) this.start();
  },
  pad(){
    try{ for(const p of navigator.getGamepads()||[]) if(p && p.connected) return p; }catch(_){ }
    return null;
  },
  /** Whether a pad is being read. */
  active(){ return !!this._raf; },
  start(){
    if(this._raf) return;
    this._last=0;
    if(!this._cx){ this._cx=innerWidth/2; this._cy=innerHeight/2; }
    this.setMode(this.mode);
    this._raf=requestAnimationFrame(t=>this.tick(t));
  },
  stop(){
    if(this._raf) cancelAnimationFrame(this._raf);
    this._raf=0;
    const R=App.R; if(R && R.fly) R.fly.pad=null;
    this.showCursor(false);
    if(this._badge) this._badge.hidden=true;
  },

  /* ---- the cursor and the mode badge ---- */
  cursorEl(){
    if(this._el) return this._el;
    const d=document.createElement('div');
    d.id='wgPadCursor';
    d.style.cssText='position:fixed;left:0;top:0;width:18px;height:18px;margin:-2px 0 0 -2px;'+
      'pointer-events:none;z-index:500;border-left:2px solid var(--ac,#e6a33a);'+
      'border-top:2px solid var(--ac,#e6a33a);transform:rotate(-12deg);'+
      'filter:drop-shadow(0 0 2px #000)';
    d.hidden=true;
    document.body.appendChild(d);
    return (this._el=d);
  },
  showCursor(on){
    const d=this.cursorEl();
    d.hidden=!on;
    if(on){ d.style.left=this._cx+'px'; d.style.top=this._cy+'px'; }
  },
  badge(){
    if(this._badge) return this._badge;
    const b=document.createElement('div');
    b.id='wgPadMode';
    b.style.cssText='position:fixed;left:50%;bottom:34px;transform:translateX(-50%);z-index:480;'+
      'pointer-events:none;font-size:11px;padding:3px 10px;border-radius:10px;'+
      'background:rgba(20,20,20,.82);color:var(--tx2,#ccc);border:1px solid var(--line2,#444)';
    document.body.appendChild(b);
    return (this._badge=b);
  },
  setMode(m, byMouse){
    this.mode=m==='cursor' && !this.steam()? 'cursor' : 'fly';
    const R=App.R; if(R && R.fly && this.mode!=='fly') R.fly.pad=null;
    if(this.mode==='cursor' && !byMouse) this.showCursor(true);
    if(this.mode==='fly') this.showCursor(false);
    const b=this.badge();
    b.hidden=false;
    b.textContent=this.mode==='fly'
      ? 'Pad: fly - A cursor · RT/LT up/down · RB/LB '+((R&&R.nav==='wasd')? 'speed' : 'zoom')+' · Y orbit/WASD'
      : 'Pad: cursor - A fly · RT click · LT right-click · X shift-click · B back';
    if(this.mode==='fly' && this.steam()) b.textContent=b.textContent.replace('A cursor · ','');
    clearTimeout(this._badgeT);
    this._badgeT=setTimeout(()=>{ if(this._badge) this._badge.hidden=true; }, 3500);
  },

  /* ---- reading the pad ---- */
  axis(v){
    v=+v||0; const a=Math.abs(v);
    if(a<this.DEAD) return 0;
    return Math.sign(v)*(a-this.DEAD)/(1-this.DEAD);
  },
  /** Function `i` (the standard layout's button number) as pressed: read from the button
   *  the key binding page puts it on (69_wg_keys.js). */
  level(p,i){
    const j=typeof WgKeys==='object'? WgKeys.padButton(i) : i;
    const b=p.buttons[j]; return b? (typeof b==='object'? (b.value||(b.pressed?1:0)) : +b) : 0;
  },
  /** True on the frame a button goes down. Every button is read every frame. */
  edges(p){
    const out=[];
    for(let i=0;i<Math.max(26,p.buttons.length);i++){
      const now=this.level(p,i)>0.5;
      out[i]=now && !this._prev[i];
      this._prev[i]=now;
    }
    return out;
  },
  modalOpen(){ return !!document.querySelector('.modal:not([hidden])'); },

  tick(t){
    this._raf=0;
    const p=this.pad();
    if(!p){ this.stop(); return; }
    const dt=this._last? Math.min(0.1,(t-this._last)/1000) : 0; this._last=t;
    try{ this.apply(p,dt); }catch(e){ console.warn('gamepad:',e); }
    this._raf=requestAnimationFrame(tt=>this.tick(tt));
  },

  apply(p,dt){
    // Play in the world (95_wg_play.js `padOwns`): the pad is the game's joystick, by the game's joystick bindings.
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(P && P.padOwns && P.padOwns()){ this.edges(p); this._inPlay=true; P.pad(p,dt,this.LOOK); return; }
    if(this._inPlay){ this._inPlay=false; if(P && P.padRelease) P.padRelease(); }
    const down=this.edges(p);
    // A menu, a dialog or a panel with the focus in it: the pad is its keyboard first.
    this.nav(p,down);
    // A dialog needs the cursor: one opening while flying switches over.
    if(this.mode==='fly' && this.modalOpen()) this.setMode('cursor');
    if(down[0]) this.setMode(this.mode==='fly'? 'cursor' : 'fly');
    if(this.mode==='fly') this.fly(p,dt,down); else this.cursor(p,dt,down);
  },

  /* ---- FLY ---- */
  fly(p,dt,down){
    const R=App.R; if(!R || !R.cam) return;
    const ax=p.axes||[];
    const lx=this.axis(ax[0]), ly=this.axis(ax[1]), rx=this.axis(ax[2]), ry=this.axis(ax[3]);
    const vert=this.level(p,7)-this.level(p,6);   // RT up, LT down
    const wasd=R.nav==='wasd';

    if((rx||ry) && dt>0){ const k=this.LOOK*dt; R.turn(-rx*k, ry*k, wasd); }

    if(wasd && R.fly){
      R.fly.pad=[-ly, lx, Math.abs(vert)>0.05? vert : 0];
      if(down[4]) R.setFlySpeed(R.fly.speed/1.4, true);
      if(down[5]) R.setFlySpeed(R.fly.speed*1.4, true);
    }else if(dt>0){
      if(R.fly) R.fly.pad=null;
      const g=R._orbitGoal? R._orbitGoal() : null;
      if(g){
        const c=R.cam, ca=Math.cos(c.az), sa=Math.sin(c.az);
        const v=g.dist*0.9*dt;   // a pace that scales with how far out the view is
        if(lx||ly){
          g.tx+=(ca*ly - sa*lx)*v;
          g.ty+=(sa*ly + ca*lx)*v;
          R.dirty=true;
        }
        if(Math.abs(vert)>0.05){ g.tz+=vert*v; R.dirty=true; }
        const z=(this.level(p,5)>0.5?1:0)-(this.level(p,4)>0.5?1:0);   // RB in, LB out
        if(z){
          const nd=Math.max(40,Math.min(60000,g.dist*Math.exp(-z*1.6*dt))), k=g.dist>0? nd/g.dist : 1;
          /* Zoom to cursor (Settings) has no pointer to follow in FLY, so it zooms to
             what is in the middle of the view - the wheel's own rule (06_gl.js), with
             the screen centre as the pointer: that point stays put on screen. */
          // Found once per press (a ray through the scene), not every frame it is held.
          if(this._zAnchor===undefined){
            const r=R.opts.zoomToCursor && R._zoomAnchor && R.cv? R.cv.getBoundingClientRect() : null;
            this._zAnchor=r? R._zoomAnchor(r.left+r.width/2, r.top+r.height/2) : null;
          }
          const P=this._zAnchor;
          if(P && k!==1){
            g.tx=P[0]+(g.tx-P[0])*k; g.ty=P[1]+(g.ty-P[1])*k; g.tz=P[2]+(g.tz-P[2])*k;
          }
          g.dist=nd;
          R.dirty=true;
        }else this._zAnchor=undefined;
      }
    }
    if(down[3] && R.setNav){ R.setNav(wasd? 'orbit' : 'wasd'); this.setMode('fly'); }
    const dirs={12:'n', 13:'s', 14:'w', 15:'e'};
    for(const i in dirs) if(down[+i] && R.onArrowClick) R.onArrowClick(dirs[i]);
  },

  /* ---- CURSOR ---- */
  cursor(p,dt,down){
    const ax=p.axes||[];
    const lx=this.axis(ax[0]), ly=this.axis(ax[1]), ry=this.axis(ax[3]), rx=this.axis(ax[2]);
    if((lx||ly) && dt>0){
      // Squared, so a small push is precise and a full one crosses the screen.
      const s=this.CURSOR*dt;
      this._cx=Math.max(0,Math.min(innerWidth-1, this._cx+Math.sign(lx)*lx*lx*s));
      this._cy=Math.max(0,Math.min(innerHeight-1, this._cy+Math.sign(ly)*ly*ly*s));
      this.showCursor(true);
      this.hover();
    }
    if((rx||ry) && dt>0) this.scroll(rx*900*dt, ry*900*dt);
    if(down[7]) this.click(0, false);
    if(down[6]) this.click(2, false);
    if(down[2]) this.click(0, true);
    if(down[1]) this.key('Escape');
    // The D-pad on a slider or a list is `nav`'s (it ran first and took the buttons it used).
    const f=document.activeElement;
    if(f && f.tagName==='INPUT' && f.type==='range'){
      const d=(down[15]?1:0)-(down[14]?1:0);
      if(d) this.step(f,d);
    }
  },

  /* ---- MENUS: the D-pad moves the focus ---- */
  /** What the pad drives as a keyboard now: `{root, menu}` for an open flyout, `{root}` for an
   *  open dialog, or a panel / the page with the focus in it; null when nothing is open and
   *  the focus is in the 3D view (or nowhere), where the D-pad flies. */
  navScope(){
    const fly=document.querySelector('.edFly.edFlyRoot');
    if(fly) return {root:fly, menu:true};
    const modals=document.querySelectorAll('.modal:not([hidden])');
    if(modals.length) return {root:modals[modals.length-1]};
    const a=document.activeElement, R=typeof App==='object'? App.R : null;
    if(!a || a===document.body || a===document.documentElement || (R && a===R.cv) || a.id==='gl') return null;
    return {root:a.closest('.edPanel,.edDlg,#edDlg')||document.body};
  },
  /** Controls the focus can go to inside `root`: shown, enabled, not in a closed submenu. */
  navTargets(root){
    const sel='button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex],[role=button],[role=menuitem],[role=checkbox],[role=tab]';
    return [...root.querySelectorAll(sel)].filter(el=>{
      if(el.disabled || el.closest('[hidden],[inert]') || el.getAttribute('aria-disabled')==='true') return false;
      if(el.getAttribute('tabindex')==='-1' && !/menuitem/.test(el.getAttribute('role')||'')) return false;
      const sub=el.closest('.edFlySub'); if(sub && !sub.parentElement.classList.contains('open')) return false;
      const r=el.getBoundingClientRect(); return r.width>0 && r.height>0;
    });
  },
  /** The nearest control from `cur` in direction `dir` ('u','d','l','r'): the gap along the
   *  direction counts once, a miss across it three times, how far off-centre a little. */
  navPick(cur, list, dir){
    const c=cur.getBoundingClientRect(), horiz=dir==='l' || dir==='r', sgn=dir==='r' || dir==='d'? 1 : -1;
    const cx=c.left+c.width/2, cy=c.top+c.height/2;
    let best=null, bs=Infinity;
    for(const el of list){
      if(el===cur || cur.contains(el) || el.contains(cur)) continue;
      const r=el.getBoundingClientRect(), ex=r.left+r.width/2, ey=r.top+r.height/2;
      const dp=(horiz? ex-cx : ey-cy)*sgn;
      if(dp<=0.5) continue;
      const gap=Math.max(0, horiz? (sgn>0? r.left-c.right : c.left-r.right) : (sgn>0? r.top-c.bottom : c.top-r.bottom));
      const miss=Math.max(0, horiz? Math.max(r.top-c.bottom, c.top-r.bottom) : Math.max(r.left-c.right, c.left-r.right));
      const off=Math.abs(horiz? ey-cy : ex-cx);
      const s=gap+dp*0.1+miss*3+off*0.5;
      if(s<bs){ bs=s; best=el; }
    }
    return best;
  },
  focusRing(el){
    document.querySelectorAll('.wgPadFocus').forEach(x=>{ if(x!==el) x.classList.remove('wgPadFocus'); });
    if(el) el.classList.add('wgPadFocus');
    document.body.classList.add('wgPadNav');
  },
  /** The real pointer to the middle of `el`, where the shell can (`cursor_park` is the
   *  window's `set_cursor_position`); the pad's own cursor follows either way. */
  pointTo(el){
    const r=el.getBoundingClientRect(), x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2);
    this._cx=x; this._cy=y;
    if(this._el && !this._el.hidden) this.showCursor(true);
    try{ if(typeof Engine==='object' && Engine.has && Engine.has()) Engine.call('cursor_park',{x,y}).catch(()=>{}); }catch(_){ }
  },
  focusEl(el){
    try{ el.focus({preventScroll:true}); }catch(_){ return; }
    if(el.scrollIntoView) try{ el.scrollIntoView({block:'nearest',inline:'nearest'}); }catch(_){ }
    this.focusRing(el);
    this.pointTo(el);
  },
  /** A list or number stepped by `d` (+1/-1) with the events a user's change has. */
  step(f,d){
    if(f.tagName==='SELECT'){
      const i=Math.max(0,Math.min(f.options.length-1,f.selectedIndex+d));
      if(i===f.selectedIndex) return;
      f.selectedIndex=i;
    }else{
      const was=f.value;
      try{ (d>0? f.stepUp : f.stepDown).call(f); }catch(_){ return; }
      if(f.value===was) return;
    }
    f.dispatchEvent(new Event('input',{bubbles:true})); f.dispatchEvent(new Event('change',{bubbles:true}));
  },
  /** Buttons read this frame: the menu functions' buttons (slots 20-25) are taken - every
   *  other function sharing one of those physical buttons is cleared from `down`, so A does
   *  not also switch modes. True when the pad was driving a menu. */
  nav(p,down){
    const fns={20:'u',21:'d',22:'l',23:'r',24:'ok',25:'no'};
    const hit=Object.keys(fns).filter(s=>down[+s]);
    if(!hit.length) return false;
    const sc=this.navScope(); if(!sc) return false;
    for(const s of hit){
      const phys=typeof WgKeys==='object'? WgKeys.padButton(+s) : +s;
      for(let i=0;i<20;i++) if((typeof WgKeys==='object'? WgKeys.padButton(i) : i)===phys) down[i]=false;
    }
    for(const s of hit) this.navDo(sc, fns[s]);
    return true;
  },
  navDo(sc, act){
    const a=document.activeElement, inside=a && a!==document.body && sc.root.contains(a);
    const cur=inside? a : null;
    if(act==='no'){ this.key('Escape', inside? a : sc.root); return; }
    if(sc.menu){
      // The menu's own keys (WgUI.menuKey): items, submenus, Enter.
      const k={u:'ArrowUp',d:'ArrowDown',l:'ArrowLeft',r:'ArrowRight',ok:'Enter'}[act];
      if(!inside){ const f=typeof WgUI==='object'? WgUI.menuItems(sc.root)[0] : null; if(f) this.focusEl(f); return; }
      this.key(k, a);
      const n=document.activeElement; if(n && n!==a){ this.focusRing(n); this.pointTo(n); }
      return;
    }
    const field=cur && (cur.tagName==='SELECT' || (cur.tagName==='INPUT' && /^(number|range)$/.test(cur.type)));
    if(act==='ok'){
      if(!cur) return;
      if(cur.tagName==='SELECT') this.step(cur,1);
      else if(cur.tagName==='TEXTAREA' || (cur.tagName==='INPUT' && !/^(button|submit|reset|checkbox|radio|file|color|image)$/.test(cur.type))) this.key('Enter', cur);
      else cur.click();   // a checkbox toggles; a button is pressed
      return;
    }
    if((act==='l' || act==='r') && field){ this.step(cur, act==='r'? 1 : -1); return; }
    const list=this.navTargets(sc.root);
    if(!cur){
      // Nothing of the scope focused yet: the first control, reading order.
      const first=list.slice().sort((x,y)=>{ const a=x.getBoundingClientRect(), b=y.getBoundingClientRect(); return (a.top-b.top)||(a.left-b.left); })[0];
      if(first) this.focusEl(first);
      return;
    }
    if(cur.tagName==='TEXTAREA' || (cur.tagName==='INPUT' && /^(text|search|email|url|password|tel)$/.test(cur.type) && (act==='l' || act==='r'))) return;   // the caret's
    const to=this.navPick(cur, list, act);
    if(to) this.focusEl(to); else this.focusRing(cur);
  },
  /** What is under the pad's cursor (never the cursor itself: it takes no pointer events). */
  target(){ return document.elementFromPoint(this._cx,this._cy); },
  pointerInit(button){
    return {bubbles:true, cancelable:true, composed:true, clientX:this._cx, clientY:this._cy,
            screenX:this._cx, screenY:this._cy, button, buttons:button===2? 2 : 1,
            pointerId:999, pointerType:'mouse', isPrimary:true};
  },
  hover(){
    const el=this.target(); if(!el) return;
    const o=this.pointerInit(0); o.buttons=0;
    if(el!==this._hover){
      if(this._hover){ this._hover.dispatchEvent(new PointerEvent('pointerout',o)); this._hover.dispatchEvent(new MouseEvent('mouseout',o)); }
      el.dispatchEvent(new PointerEvent('pointerover',o)); el.dispatchEvent(new MouseEvent('mouseover',o));
      this._hover=el;
    }
    el.dispatchEvent(new PointerEvent('pointermove',o));
    el.dispatchEvent(new MouseEvent('mousemove',o));
  },
  click(button, shift){
    const el=this.target(); if(!el) return;
    const R=App.R;
    // The viewport answers a click with a pick (06_gl.js `up`); asked directly, since a
    // scripted press cannot capture the pointer the way its drag handling expects.
    if(R && el===R.cv){
      const ev={clientX:this._cx, clientY:this._cy, button, shiftKey:!!shift};
      if(button===0){
        const a=R.onArrowClick && R.arrowAt? R.arrowAt(this._cx,this._cy) : null;
        if(a){ R.onArrowClick(a.dir,a); return; }
        if(R.onPick && R.pickAt) R.onPick(R.pickAt(this._cx,this._cy), ev);
      }else{
        el.dispatchEvent(new MouseEvent('contextmenu',Object.assign(this.pointerInit(2),{shiftKey:!!shift})));
      }
      return;
    }
    const o=Object.assign(this.pointerInit(button),{shiftKey:!!shift});
    if(button===2){ el.dispatchEvent(new MouseEvent('contextmenu',o)); return; }
    el.dispatchEvent(new PointerEvent('pointerdown',o));
    el.dispatchEvent(new MouseEvent('mousedown',o));
    if(el.focus) try{ el.focus({preventScroll:true}); }catch(_){ }
    el.dispatchEvent(new PointerEvent('pointerup',o));
    el.dispatchEvent(new MouseEvent('mouseup',o));
    // A checkbox's label, a button, a link: the real activation, which also fires `click`.
    if(el.click) el.click(); else el.dispatchEvent(new MouseEvent('click',o));
  },
  scroll(dx,dy){
    let el=this.target();
    while(el && el!==document.body){
      const cs=getComputedStyle(el);
      if((/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight>el.clientHeight) ||
         (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth>el.clientWidth)){ el.scrollBy(dx,dy); return; }
      el=el.parentElement;
    }
    // Over the viewport: the wheel, which zooms (orbit) or sets the pace (WASD).
    const R=App.R;
    if(R && this.target()===R.cv && Math.abs(dy)>4){
      R.cv.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:this._cx,clientY:this._cy,deltaY:dy*4}));
    }
  },
  key(k,to){
    const t=to||document.activeElement||document.body;
    t.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:k,bubbles:true,cancelable:true}));
    t.dispatchEvent(new KeyboardEvent('keyup',{key:k,code:k,bubbles:true,cancelable:true}));
  },
};
WgPad.init();
