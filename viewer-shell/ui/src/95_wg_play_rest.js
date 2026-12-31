/* =====================================================================================
   Wraithguard: Play's rest and wait (PLAY_PLAN.md P5), read in the game in
   cs-ghidra/archive/r52_rest_level.md 2 and 3.

   - The Rest key and a script's `ShowRestMenu` open the game's menu after its own checks;
     the hours then pass one at a time, each with the clock, the recovery, the one
     interruption roll and the magic in force moved on by an hour of game time.
   - Only a sleep that runs to its end levels up (the level-up menu is 95_wg_play_fight.js's).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayRest={
  sleeping:false,       // GetPCSleep
  run:null,             // the hours passing: {sleeping, left, total, point, timer}
  STEP:120,             // ms an hour takes on the bar (the Preview's own pace)
  rand(){ return Math.random(); },

  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  player(){ const S=this.S(); return S && S.actors? S.actors.get('player')||null : null; },
  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  gm(name, dflt){ const M=this.M(); return M? M.gm(name, dflt) : dflt; },
  word(name, dflt){ const M=this.M(); return M? M.word(name, dflt) : dflt; },
  say(text){ if(typeof WgPlay==='object' && WgPlay.say) WgPlay.say(text, 4000); },
  werewolf(){ return typeof WgAI==='object' && !!WgAI.playerWerewolf; },

  /* ---- where the player is -------------------------------------------------------------- */

  /** The player's cell: {inside, quasi, key ("x,y" or the interior's lower-case name), region}. */
  cell(){
    const S=this.S(), sc=typeof App==='object' && App._scene, c=sc && sc.centre;
    if(c && c.kind==='int') return {inside:true, quasi:!!c.quasi, key:String(c.name||'').toLowerCase(), region:''};
    const p=S && S.posOf? S.posOf({player:true}) : [0, 0, 0], gx=Math.floor(p[0]/8192), gy=Math.floor(p[1]/8192);
    const at=((sc && sc.cells)||[]).find(k=>k && k.kind!=='int' && k.gx===gx && k.gy===gy);
    return {inside:false, quasi:false, key:gx+','+gy, region:String((at && at.region)||(c && c.region)||'').toLowerCase()};
  },
  /** The CELL record's "illegal to sleep here" flag (bit 2). */
  noSleep(){ const M=this.M(), c=M && M.rec('cells', this.cell().key); return !!(c && (c.flags&4)); },

  /* ---- may the player rest (2.1, 2.2) --------------------------------------------------- */

  /** The feet are under the cell's water (ankle-deep counts). */
  wet(){
    const R=typeof App==='object' && App.R; if(!R || !R._eye) return false;
    const z=R.water && R.water.z; if(!(z>-Infinity) || !isFinite(z)) return false;
    const eye=R._eye(), height=typeof WALK==='object' && WALK.eye? WALK.eye : 124;
    return eye[2]-height<z;
  },
  airborne(){
    const R=typeof App==='object' && App.R;
    if(typeof WgWalk==='object' && WgWalk.levitating && WgWalk.levitating()) return true;
    return !!(R && R.walk && R.walkSt && R.walkSt.ground===false && !this.wet());
  },
  /** The reference under the player's feet has the script named `lava`, the whole name, case ignored: only the Rest key
   *  asks (0x41aca8, cs-ghidra/archive/r58_open.md 12). Read off the drawn mesh, from the head down to a step below the feet. */
  onLava(){
    const R=typeof App==='object' && App.R, S=this.S(); if(!R || !R._eye || !R.pickRay || !S || !S.inst) return false;
    const w=typeof WALK==='object'? WALK : {}, h=R.pickRay(R._eye(), [0, 0, -1]);
    if(!h || !h.obj || !(h.t<=(w.eye||124)+(w.step||34))) return false;
    const it=S.inst.get(h.obj.refKey);
    return !!it && String(it.script||'').toLowerCase()==='lava';
  },
  /** Whether an actor keeps the player from resting (0x564fa0): in the scene, alive, not under water, and its fight
   *  weight toward the player 100 or more. */
  enemy(B){
    const S=this.S(), AI=typeof WgAI==='object'? WgAI : null;
    if(!B || B.key==='player' || B.dead || !B.t || (B.t.key && S.disabled && S.disabled.has(B.t.key))) return false;
    // In the scene: of a loaded cell, the player's own interior indoors (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
    if(S.cellHere && !S.cellHere(B)) return false;
    if(AI && AI.swimming && AI.swimming(B)) return false;
    if((B.combat && B.combat.player) || (B.enemies||[]).some(e=>e && e.player)) return true;
    if(!AI || !AI.gs || !AI.fightScore) return false;
    const fight=(B.rates && B.rates[1])||0; if(!(fight>0)) return false;
    if(S.allies && S.allies({player:true}).includes(B)) return false;
    let up=0; if(B.flies) up=S.posOf(B.t)[2]-S.posOf({player:true})[2];
    const x=AI.fightExtras(B, {player:true}, up);
    return AI.fightScore(fight, S.dist(B.t, {player:true}), AI.dispOf(B), B.tag==='NPC_', x)>=100;
  },
  enemiesNear(){ const S=this.S(); return !!(S && S.actors && [...S.actors.values()].some(B=>this.enemy(B))); },
  /** Before CharGenState is -1 the menu opens only after EnableRest (0x610170). */
  enabled(){
    const S=this.S(), g=S && S.global? S.global('chargenstate') : null;
    return !(typeof WgChargen==='object' && WgChargen.off.has('rest') && !(g && +g.v===-1));
  },
  free(){
    const A=this.player();
    return !!A && !A.dead && !A.out && !(A.down>0) && !this.run && !(typeof WgTalk==='object' && WgTalk.open)
      && !(this.M() && this.M().holds()) && !(typeof WgVideo==='object' && WgVideo.covers && WgVideo.covers());
  },
  /** The Rest key: both refusals can show; then Wait where sleeping is illegal or as a werewolf, else Rest. */
  key(){
    if(!this.free() || (typeof WgScripts==='object' && WgScripts.controlsOff)) return false;
    if(typeof WgPlay==='object' && WgPlay.loadingScreen && WgPlay.loadingScreen()) return false;   // not over a load screen
    const no=[];
    if(this.airborne() || this.wet() || this.onLava()) no.push(this.word('sNotifyMessage1', 'You cannot rest while in the air or in water.'));
    if(this.enemiesNear()) no.push(this.word('sNotifyMessage2', 'You cannot rest with enemies nearby.'));
    if(no.length){ this.say(no.join(' ')); return true; }
    return this.open(!(this.noSleep() || this.werewolf()));
  },
  /** A script's `ShowRestMenu` (0x509583): enemies and wet feet only, and always the Rest form (a bed works in a cell
   *  that forbids sleeping). Another's bed, with an NPC seeing the player: the Trespass is filed here and no menu opens;
   *  unseen, it opens and nothing is filed (0x5096a0, cs-ghidra/archive/r58_open.md 11). */
  async fromScript(self){
    if(!(typeof WgPlay==='object' && WgPlay.on) || !this.player() || this.run) return false;
    if(this.enemiesNear()){ this.say(this.word('sNotifyMessage2', 'You cannot rest with enemies nearby.')); return false; }
    if(this.wet()){ this.say(this.word('sNotifyMessage1', 'You cannot rest while in the air or in water.')); return false; }
    if(self && self.key && !self.player && typeof WgPlayFight==='object' && WgPlayFight.refData){
      const data=await WgPlayFight.refData(self.ref||self);
      if(WgPlayFight.owned(this.player(), data)){
        if(WgPlayFight.everyone && this.S()) WgPlayFight.everyone(this.S());
        if(this.seen()){
          // The witnesses are those within fAlarmRadius; with none of them no crime is filed.
          if(WgPlayFight.crime) WgPlayFight.crime('Trespass', Object.assign({known:true}, WgPlayFight.crimeOwner? WgPlayFight.crimeOwner(data) : {}));
          this.say(this.word('sNotifyMessage64', 'You cannot sleep in another\'s bed.')); return false;
        }
      }
    }
    return this.open(true);
  },
  /** Some NPC outside the player's group sees the player (`detectPresence` 0x570a60): within the view distance, line of
   *  sight, then the sneak roll. Its sight test 0x53b200 stops at the view distance, so an NPC farther off never sees
   *  (cs-ghidra/archive/r69_open_rows.md, rated H). */
  seen(){
    const S=this.S(), AI=typeof WgAI==='object'? WgAI : null; if(!AI || !AI.sneakNoticed) return false;
    const mine=S.allies? S.allies({player:true}) : [], far=this.viewDistance(), P={player:true};
    return [...S.actors.values()].some(B=>B.key!=='player' && B.tag==='NPC_' && !B.dead && B.t && !mine.includes(B)
      && (!S.dist || S.dist(B.t, P)<=far) && (!S.los || S.los(B.t, P)) && AI.sneakNoticed(S, B, P));
  },
  /** The distance sight ends at (73_wg_scripts.js `viewDistance`). */
  viewDistance(){ const S=this.S(); return S && S.viewDistance? S.viewDistance() : 7168; },

  /* ---- the menu (0x610170) -------------------------------------------------------------- */

  /** Hours until health, magicka and fatigue are full (0x60f900): the longest of the three, each rounded up. */
  healHours(){
    const A=this.player(); if(!A || !A.max) return 0;
    const r=this.rates(A), need=(cur, max, per)=>per>0 && max-cur>0? Math.ceil((max-cur)/per-0.001) : 0;
    return Math.max(need(+A.hp||0, +A.max[0]||0, r.hp), need(+A.mp||0, +A.max[1]||0, r.mp), need(+A.fp||0, +A.max[2]||0, r.fp));
  },
  MONTHS:['Morningstar', 'Sunsdawn', 'Firstseed', 'Rainshand', 'Secondseed', 'Midyear', 'Sunsheight', 'Lastseed', 'Heartfire', 'Frostfall', 'Sunsdusk', 'Eveningstar'],
  /** The menu's first line (0x60fc40): the day and month, the days passed, the hour on a twelve-hour clock. */
  dateLine(){
    const S=this.S(), st=(S && S.state)||{}, g=k=>{ const v=S && S.global? S.global(k) : null; return v? +v.v||0 : null; };
    let h=Math.trunc(g('gamehour')||0), pm=false;
    if(h>12){ h-=12; pm=true; } if(h===12) pm=true; else if(h===0) h=12;
    const m=this.MONTHS[(+st.month||0)%12]||'', passed=g('dayspassed')==null && st.globals && st.globals.get? (st.globals.get('dayspassed')||{}).v : g('dayspassed');
    return (+st.day||1)+' '+this.word('sMonth'+m, m)+' ('+this.word('sDay', 'Day')+' '+Math.trunc(+passed||0)+') '+h+' '+this.word(pm? 'sSaveMenuHelp05' : 'sSaveMenuHelp04', pm? 'p.m.' : 'a.m.');
  },
  open(allowRest){
    const M=this.M(); if(!M || !M.dialog) return false;
    if(!this.enabled()) return false;
    let hours=1;
    const label=wgEl('div', {'data-el':'MenuRestWait_hour_text', style:'text-align:center;margin:3px'});
    const slider=wgEl('input', {type:'range', 'data-el':'MenuRestWait_slider', min:1, max:24, step:1, value:1});
    const show=()=>{ label.textContent=hours+' '+(hours===1? this.word('sHour', 'hour') : this.word('sHours', 'hours')); };
    slider.oninput=()=>{ hours=Math.max(1, Math.min(24, +slider.value|0)); show(); };
    show();
    // The game's slider: an arrow at each end moves it by one.
    const arrow=(cls, by, text)=>{ const b=wgEl('button', {class:'gm-arrow '+cls, 'aria-label':text}, by<0? '<' : '>'); b.onclick=()=>{ slider.value=Math.max(1, Math.min(24, hours+by)); slider.oninput(); }; return b; };
    const button=(el, text, go)=>{ const b=wgEl('button', {'data-el':el}, text); b.onclick=go; return b; };
    let gone=false;
    // Options' Quick save: Autosave is written before the hours pass (0x610490, 0x610640, 0x6107d0).
    const start=async(sleeping, n)=>{
      if(gone) return; gone=true;
      const Sv=typeof WgPlaySave==='object'? WgPlaySave : null;
      if(Sv && Sv.restSave && typeof WgPlayOptions==='object' && WgPlayOptions.quickSaveRest()) try{ await Sv.restSave(); }catch(_){}
      M.undialog('MenuRestWait'); this.start(sleeping, n);
    };
    const buttons=[];
    if(allowRest){
      const heal=this.healHours();
      if(heal>0) buttons.push(button('MenuRestWait_untilhealed_button', this.word('sUntilHealed', 'Until Healed'), ()=>start(true, heal)));
      buttons.push(button('MenuRestWait_rest_button', this.word('sRest', 'Rest'), ()=>start(true, hours)));
    }else buttons.push(button('MenuRestWait_wait_button', this.word('sWait', 'Wait'), ()=>start(false, hours)));
    buttons.push(button('MenuRestWait_cancel_button', this.word('sCancel', 'Cancel'), ()=>M.undialog('MenuRestWait')));
    const text=this.werewolf()? this.word('sWerewolfRestMessage', 'You cannot rest as a werewolf.')
      : allowRest? this.word('sRestMenu3', 'Rest for how long?') : this.word('sRestIllegal', 'Resting here is illegal. You may wait.');
    M.dialog('MenuRestWait', '', [wgEl('div', {'data-el':'MenuRestWait_date', style:'text-align:center'}, this.dateLine()),
      wgEl('div', {'data-el':'MenuRestWait_label', style:'text-align:center;margin:3px'}, text), label,
      wgEl('div', {class:'gm-slide', 'data-el':'MenuRestWait_scrollbar', style:'min-width:250px;margin:3px'}, arrow('l', -1, 'Less'), slider, arrow('r', 1, 'More')),
      wgEl('div', {'data-el':'MenuRestWait_buttonlayout', class:'gm-end', style:'gap:3px;margin:3px'}, buttons)], 'max-width:min(92vw,428px)');
    slider.focus();
    return true;
  },

  /* ---- the hours (0x634b90, 0x634d40, 0x6350b0) ----------------------------------------- */

  /** The hours begin: the interruption is rolled once (3.1), only for a sleep outdoors or in a room that behaves so. */
  start(sleeping, n){
    const hours=Math.max(1, n|0), c=this.cell();
    const run={sleeping:!!sleeping, left:hours, total:hours, point:-1, timer:0};
    if(sleeping && (!c.inside || c.quasi)){
      if(Math.floor(this.rand()*hours)<this.gm('fSleepRandMod', 0.5)*hours) run.point=Math.trunc(this.gm('fSleepRestMod', 0.3)*hours);
    }
    this.run=run; this.sleeping=run.sleeping;
    this.draw();
    if(typeof setInterval==='function') run.timer=setInterval(()=>this.hour(), this.STEP);
    return run;
  },
  draw(){
    const M=this.M(), r=this.run; if(!M || !M.dialog || !r) return;
    const done=r.total-r.left;
    M.dialog('MenuTimePass', '', [wgEl('div', {'data-el':'MenuTimePass_label', style:'text-align:center'}, r.sleeping? this.word('sRest', 'Rest') : this.word('sWait', 'Wait')),
      WgLook.bar(done, r.total, 'magic', done+'/'+r.total, {class:'wg-wbar', 'data-el':'MenuTimePass_scrollbar', style:'width:200px;margin:0 auto'})], 'min-width:228px');
  },
  /** One hour: the clock, everyone's recovery, the interruption, then an hour of the magic in force. */
  hour(){
    const r=this.run, S=this.S(), A=this.player(); if(!r || !S || !S.state) return false;
    this.hourPasses(r.sleeping, true);
    if(!A || A.dead){ this.stop(); return false; }
    if(r.sleeping && r.point>=0 && r.left<=r.point && !S.msg && this.interrupt()){
      this.stop();
      this.say(this.word('sSleepInterrupt', 'Your rest has been interrupted.'));
      return false;
    }
    this.hourRuns();
    r.left--;
    if(r.left<=0){ this.finish(); return false; }
    this.draw();
    return true;
  },
  /** An hour by the clock and its recovery, for rest, waiting, travel and training: the player's, and with `everyone`
   *  every living actor's; health and magicka only `sleeping`. `hourRuns` follows it. */
  hourPasses(sleeping, everyone){
    const S=this.S(), A=this.player(); if(!S) return;
    this.clockHour();
    if(A && !A.dead) this.recover(A, sleeping);
    if(everyone && S.actors) for(const B of S.actors.values()) if(B!==A && !B.dead && B.max) this.recover(B, sleeping);
  },
  /** The hour for everything that runs by the clock: used items' charge (`game_restOneHour`,
   *  cs-ghidra/archive/r60_enchanted_items.md 3), spells in force, effects over time and the effects kept on actors. */
  hourRuns(){
    const S=this.S(); if(!S || !S.actors) return;
    const scale=S.global? S.global('timescale') : null, seconds=3600/((scale && +scale.v>0)? +scale.v : 30);
    const C=typeof WgCombat==='object'? WgCombat : null;
    for(const B of S.actors.values()){
      if(B._cb) B._cb.cast=null;
      if(C && C.recharge) C.recharge(S, B, seconds);
      if(C && C.dotsFrame) C.dotsFrame(S, B, seconds);
    }
    if(S.spellsFrame) S.spellsFrame(seconds);
    if(typeof WgMagic==='object' && WgMagic.frame) WgMagic.frame(S, seconds);
  },
  /** GameHour + 1 on `st`'s calendar, the one place hours turn into days (rest, waiting, travel, training, jail): the new
   *  hour. Past 24 it becomes 0 and the day turns; a month's length is read a month late, and after month 11 comes month
   *  1, as the game has them (`advanceDay` 0x40ff50; cs-ghidra/archive/r52_rest_level.md 0, 7). */
  passHour(st, h){
    h=(+h||0)+1;
    if(!(h>24)) return h;
    const days=typeof WgTalk==='object' && WgTalk.MONTH_DAYS? WgTalk.MONTH_DAYS : [31,28,31,30,31,30,31,31,30,31,30,31];
    st.day=(+st.day||0)+1;
    const passed=st.globals && st.globals.get('dayspassed'); if(passed) passed.v=(+passed.v||0)+1;
    if(st.day>(st.month>0? days[st.month-1] : 0)){
      st.day=1; st.month=(+st.month||0)+1;
      if(st.month>=12){ st.month=1; st.year=(+st.year||0)+1; }
      if(typeof WgPlay==='object' && WgPlay.on) this.monthTurned(st);
    }
    return 0;
  },
  /** A month turned (`advanceDay` 0x40ff50): after the months left of them the containers that respawn are filled again
   *  (`respawnContainers` 0x4c3b00; cs-ghidra/archive/r58_open.md 13). */
  monthTurned(st){
    // The count is the global MonthsToRespawn, which the game makes as 1 when no plugin has it (r18): then the first turn
    // of a month fills them, and iMonthsToRespawn holds from there.
    const g=st.globals && st.globals.get('monthstorespawn'), was=st.toRespawn!=null? +st.toRespawn : g? +g.v||0 : 1, left=Math.trunc(was)-1;
    const set=v=>{ st.toRespawn=v; if(g) g.v=v; };
    if(left!==0){ set(left); return false; }
    set(+this.gm('iMonthsToRespawn', 4)||4);
    this.respawn();
    return true;
  },
  /** Every changed container with the Respawns flag is dropped: the next look makes it anew from its record, so what was
   *  put in is lost, what was taken is back and leveled lists roll again. */
  respawn(){
    const S=this.S(); if(!S || !S.actors) return;
    for(const [k, A] of S.actors){
      const d=A.tag==='CONT' && S.actorDefs && S.actorDefs.get(String(A.id||'').toLowerCase());
      if(d && d.respawns) S.actors.delete(k);
    }
  },
  /** The scene's clock set to `h`. */
  setClock(h){
    const S=this.S(), clock=typeof $==='function'? $('#p_hour') : null;
    if(clock){ clock.value=String(h); clock.dispatchEvent(new (clock.ownerDocument.defaultView.Event)('input')); }
    if(S && S.drawState) S.drawState();
  },
  /** One hour of the clock. */
  clockHour(){
    const S=this.S(), st=S && S.state; if(!st) return;
    const g=S.global('gamehour');
    this.setClock(this.passHour(st, g && g.v));
  },
  stunted(A){
    if(typeof WgMagic==='object' && WgMagic.mag && WgMagic.mag(A, 'stuntedmagicka')>0) return true;
    const M=this.M(), names=(M && M.D && M.D.effectNames)||[];
    const own=[...((A && A.spells)||[])], F=typeof WgPlayFight==='object' && WgPlayFight.started? WgPlayFight : null;
    // Not a storm's blight with nothing started (95_wg_play_fight.js `blightStep`).
    return (F? F.started(A, own) : own).some(k=>{ const sp=M && M.rec('spells', k); return !!sp && sp.type>=1 && sp.type<=4 && (sp.fx||[]).some(e=>names[e[0]]==='seffectstuntedmagicka'); });
  },
  /** An actor's recovery an hour (`restRecoverStats` 0x52b610): health and magicka (none when stunted) asleep only,
   *  fatigue always, by its Endurance and encumbrance. */
  rates(A){
    const attr=A.attr||(A.fight && A.fight.sheet && A.fight.sheet.attrs)||[], end=+attr[5]||0, int=+attr[1]||0;
    let enc=0;
    const M=this.M(), C=typeof WgCombat==='object'? WgCombat : null;
    const cap=A.key==='player' || A===this.player()? (M && M.capacity? M.capacity(A) : 0) : (C && C.capacity? C.capacity(A) : 0);
    if(cap>0) enc=(A===this.player()? M.burden(A) : C.burden(A))/cap;
    return {hp:0.1*end, mp:this.stunted(A)? 0 : this.gm('fRestMagicMult', 0.15)*int,
      fp:this.gm('fEndFatigueMult', 0.01)*end*(this.gm('fFatigueReturnBase', 1.5)+this.gm('fFatigueReturnMult', 1)*(1-enc))*3600};
  },
  recover(A, sleeping){
    if(!A || !A.max) return;
    const r=this.rates(A);
    if(sleeping){
      if(+A.hp>0 && +A.hp<+A.max[0]) A.hp=Math.min(+A.max[0], +A.hp+r.hp);
      if(+A.mp<+A.max[1]) A.mp=Math.min(+A.max[1], +A.mp+r.mp);
    }
    if(+A.fp<+A.max[2]) A.fp=Math.min(+A.max[2], +A.fp+r.fp);
  },
  /** The region's sleep list rolled until it gives a creature, and that one placed 256 units in front of the player
   *  with the player's facing. False when the region has no list. */
  interrupt(){
    const M=this.M(), S=this.S(), region=M && M.rec('regions', this.cell().region);
    if(!region || !region.sleep || !M.rec('levc', region.sleep)) return false;
    let id=null;
    for(let i=0; i<200 && !id; i++) id=M.rollList('levc', region.sleep, +(this.player()||{}).level||1, ()=>this.rand());
    if(!id) return false;
    const R=typeof App==='object' && App.R, look=R && R.cameraLook? R.cameraLook() : [0, 1, 0];
    const len=Math.hypot(look[0], look[1])||1, dx=look[0]/len, dy=look[1]/len, p=S.posOf({player:true});
    S.placed.push({id, pos:[p[0]+256*dx, p[1]+256*dy, p[2]], rot:[0, 0, Math.atan2(dx, dy)], scale:1, key:'scr:'+(++S._placeN),
      cell:S.cellOf({player:true}), from:-1, door:null, gc:false, mark:'', hist:null, moved:0});
    S._dirtyScene=true;
    return true;
  },
  /** The time-passing menu closed: awake. */
  stop(){
    const r=this.run; if(r && r.timer) clearInterval(r.timer);
    this.run=null; this.sleeping=false;
    const M=this.M(); if(M && M.undialog) M.undialog('MenuTimePass');
  },
  /** A sleep run to its end levels up when one is due (3.2); waiting never does. */
  finish(){
    const r=this.run, S=this.S(), A=this.player(), slept=!!(r && r.sleeping);
    this.stop();
    const F=typeof WgPlayFight==='object'? WgPlayFight : null;
    if(slept && !this.werewolf() && !(S && S.msg) && F && F.levelDue(A)){
      if(S.music) S.music('Special/MW_Triumph.mp3');
      F.levelMenu();
    }
  },
  /** `WakeUpPC` ends a rest. */
  wake(){ if(this.run && this.run.sleeping) this.stop(); },
  /** Play left: nothing goes on passing. */
  end(){ this.stop(); const M=this.M(); if(M && M.undialog) M.undialog('MenuRestWait'); },
  FIDELITY:['Rest and wait: the game\'s checks, hours, recovery, interruption (one creature of the region\'s sleep list) and level-up (r52_rest_level). An hour takes a fixed short time on the bar; and the Vampire\'s day sleep is as anyone\'s.'],
};
if(typeof WgPlay==='object' && WgPlay.FIDELITY) WgPlay.FIDELITY.push(...WgPlayRest.FIDELITY);
