/* =====================================================================================
   Wraithguard: the first-person body (06_gl.js's walking camera, `R.walkBody`).

   - Its pace is OpenMW's, from the body's stats and the load order's game settings
     (`game_settings`' `move`): walk fMinWalkSpeed + Speed% of (fMaxWalkSpeed - fMinWalkSpeed),
     less fEncumberedMoveEffect of the encumbrance; run that times fBaseRunMultiplier +
     Athletics% of fAthleticsRunBonus; sneak fSneakSpeedMultiplier of the walk; swim the walk
     or run times (1 + Swift Swim%) times fSwimRunBase + Athletics% of fSwimRunAthleticsMult;
     levitate fMinFlySpeed + (Speed + Levitate)% of (fMaxFlySpeed - fMinFlySpeed); the jump
     fJumpAcrobaticsBase + (Acrobatics up to 50 / 15) ^ fJumpAcroMultiplier, 3 x
     fJumpAcroMultiplier a point past 50, 64 a point of Jump, by the encumbrance, the run and
     fatigue terms, then (x - G) / 3 with G the world's gravity, -627.2 (the exe's G at
     [[world+0x5c]+0xc] is unresolved, cs-ghidra/archive/r45_magic.md 5.2: taking it as the gravity is the
     inference OpenMW's (x + 627.2) / 3 agrees with); in the air the keys move the body at
     fJumpMoveBase + Acrobatics% of fJumpMoveMult of its pace, at most all (5.1), on top of the momentum it left the
     ground with (the jump's forward part), which they cannot brake or turn (cs-ghidra/archive/r53_review.md); a fall past fFallDamageDistanceMin
     costs health by the exe's fall rule (`fall`, 5.3); a jump costs fFatigueJumpBase + fFatigueJumpMult
     x the encumbrance in Play's fatigue (`jumped`); Slow Fall scales the whole fall speed by 1 -
     magnitude / 200 every frame, and no fall hurts while it runs (`fallSpeed`, cs-ghidra/archive/r52_magic.md); Water Walking stands on the water; a sideways step is 3/4 (OpenMW's strafing; the exe's integrator has a literal 0.75 too, but which axis
     it scales is an inference: medium confidence, cs-ghidra/archive/r16.md 5c). The
     stats are sliders (whole numbers, 0-255), a preset, or a save's player (`walk_player_from_save`).
   - It collides with the objects' collision shapes (`collision_bundle`): a mesh's
     RootCollisionNode, else its drawn triangles, and nothing for a mesh with no collision,
     as OpenMW has it - not with every drawn triangle, as the camera's picking does. Actors
     stand in the way as upright cylinders.
   - It hears its own steps (Preview's Sounds on): the left and right foot by the boots'
     weight (FootBare/footLight/FootMed/footHeavy), FootWater wading, DefaultLand(Water)
     landing; at the footsteps volume. Swimming is silent: the game's swim steps are
     SoundGen SwimLeft/SwimRight text keys, which it does not play for the player (the
     Preview invented "Swim Left/Right" ids before).
   - The step timing is the Preview's own: this body has no animation here, so a foot comes
     down every stride length (70 walking, 110 running, 60 sneaking, 180 a stroke). The game
     fires a step when the walk cycle's text key passes (an actor's, `91_wg_animsound.js`).

   The formulas and sound ids are read from OpenMW's behaviour (apps/openmw/mwclass/npc.cpp,
   GPL-3: a reference for what the game does, not code). Copyright (c) 2026 StaticNation,
   GPL-2.0 as part of this page.
   ===================================================================================== */
const WgWalk={
  st:{speed:50, athletics:30, acrobatics:30, encumbrance:0, fatigue:100, levitate:0, jump:0, swiftSwim:0, slowFall:0,
      waterWalking:0, levOn:false, feet:'bare', footVol:20, collide:true},
  KEEP:['speed','athletics','acrobatics','encumbrance','fatigue','levitate','jump','swiftSwim','slowFall','waterWalking','levOn','feet','footVol','collide'],
  STATS:[['speed','Speed','The attribute: walking, running and levitating speed'],
    ['athletics','Athletics','The skill: running and swimming speed'],
    ['acrobatics','Acrobatics','The skill: how high the body jumps'],
    ['encumbrance','Encumbrance %','How much of what the body can carry it carries: slower, and lower jumps; over 100 it cannot move'],
    ['fatigue','Fatigue %','How rested the body is: a tired body jumps lower'],
    ['levitate','Levitate','The effect\'s magnitude (L turns levitation on and off)'],
    ['jump','Jump','The effect\'s magnitude: 64 units of jump a point'],
    ['swiftSwim','Swift Swim','The effect\'s magnitude: a percent faster in water'],
    ['slowFall','Slow Fall','The effect\'s magnitude: the fall speed x (1 - magnitude / 200) every frame, and no fall damage (past 200 the body bobs)'],
    ['waterWalking','Water Walking','The effect (1 on, 0 off): the body stands on the water']],
  PRESETS:{
    fresh:{label:'A new character', speed:40, athletics:5, acrobatics:5},
    trained:{label:'Athletics and Acrobatics as majors', speed:50, athletics:30, acrobatics:30},
    seasoned:{label:'Well into the game', speed:70, athletics:60, acrobatics:60},
    master:{label:'Mastered (100)', speed:100, athletics:100, acrobatics:100},
    boosted:{label:'Fortified to 255', speed:255, athletics:255, acrobatics:255},
  },
  // Morrowind's defaults, until the load order's are read. fJumpRunMultiplier is the exe's own
  // fallback, 1.2 (cs-ghidra/archive/r16.md 5a; OpenMW's is 1); Morrowind.esm sets its own, which wins.
  // The exe's own values (cs-ghidra/archive/r9.md 1), as `game_settings`' fallbacks: what the game uses when no plugin sets one.
  GM:{fMinWalkSpeed:150, fMaxWalkSpeed:300, fBaseRunMultiplier:1.5, fAthleticsRunBonus:1.5, fEncumberedMoveEffect:0.75,
      fSneakSpeedMultiplier:0.5, fSwimRunBase:0.5, fSwimRunAthleticsMult:0.1, fSwimHeightScale:0.9, fMinFlySpeed:5,
      fMaxFlySpeed:300, fJumpAcrobaticsBase:128, fJumpAcroMultiplier:4, fJumpRunMultiplier:1.2, fJumpEncumbranceBase:0.5,
      fJumpEncumbranceMultiplier:1, fFatigueBase:1, fFatigueMult:1,
      // The air and the fall (cs-ghidra/archive/r45_magic.md 5.1, 5.3), the exe's own defaults.
      fJumpMoveBase:0.5, fJumpMoveMult:0.5, fFallDamageDistanceMin:300, fFallDistanceBase:0, fFallDistanceMult:0.1,
      fFallAcroBase:0.25, fFallAcroMult:0.01,
      // The jump's fatigue (cs-ghidra/archive/r52_magic.md "The jump's cost and skill use"), the exe's own defaults.
      fFatigueJumpBase:3, fFatigueJumpMult:10},
  GRAVITY:9.8*64,         // -627.2 units/s^2: the game's own float (cs-ghidra/archive/r26.md 8); 64 units to the meter
  TERMINAL_FALL:4005.5,   // units/s: the game clamps fall velocity z here (physics settings +0x18; cs-ghidra/archive/r28.md 3), reached after 6.39 s
  BODY_H:128,             // was the height swimming was measured against; now `headHeight` (+0x366), see `swimDepth`
  gm:null, _gmSig:undefined,
  _el:null, _stride:0, _left:false, _sounds:new Map(),
  // The collision world: shapes by mesh, and the triangles of the objects near the body.
  _shapes:new Map(), _world:null, _picksRef:null, _building:false, _builtAt:null,
  /* The actors' own collision world (73_wg_scripts.js `stepTo`): the same shapes, built
     around the camera and kept apart from the body's, which follows the body. */
  _ai:{_world:null, _picksRef:null, _building:false, _builtAt:null},
  CELL:256, NEAR:12000,
  /** Collision asks out at once (`make`). */
  ASKS_AT_ONCE:4,
  /** A square's key in a world's grid (`make`, `rayIn`): a number, not a string made a step (Static 2027-01-02, "hard to
   *  test at 5 fps": several rays a step of every actor walking). One for each square within 8 million units of 0. */
  sq(gx, gy){ return (gx+32768)*65536+(gy+32768); },

  restore(){
    try{
      const v=JSON.parse(localStorage.getItem('wgWalk')||'{}');
      for(const k of this.KEEP) if(v[k]!=null) this.st[k]=v[k];
    }catch(_){}
  },
  keep(){
    try{ const v={}; for(const k of this.KEEP) v[k]=this.st[k]; localStorage.setItem('wgWalk', JSON.stringify(v)); }catch(_){}
  },

  /** On the renderer, once it is there. */
  attach(){
    const R=App.R; if(!R || R.walkBody===this) return;
    this.restore();
    R.walkBody=this;
    const b=$('#tbBody'); if(b && !b._wired){ b._wired=true; b.onclick=()=>this.toggle(); }
    window.addEventListener('keydown', e=>{
      if(!R.walk || e.code!=='KeyL' || e.ctrlKey || e.altKey || e.metaKey) return;
      const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault(); this.setLevitate(!this.st.levOn);
    });
  },

  /** The load order's movement settings (read again when the install changes). */
  async settings(){
    const sig=(typeof GameData==='object')? GameData.sig : null;
    if(this.gm && this._gmSig===sig) return this.gm;
    this._gmSig=sig;
    try{ const g=await Engine.call('game_settings'); this.gm=Object.assign({}, this.GM, (g && g.move)||{}); }
    catch(_){ this.gm=Object.assign({}, this.GM); }
    return this.gm;
  },
  g(k){ const m=this.gm||this.GM; return +(m[k]!=null? m[k] : this.GM[k]); },

  /** A magnitude of the body: its slider, plus what the player's running effects add (93_wg_magic.js: a Levitate,
   *  Jump, Swift Swim, Slow Fall or Water Walking cast on the player in a fight). */
  eff(k){ return (+this.st[k]||0)+(typeof WgMagic==='object' && typeof WgScripts==='object' && WgScripts.actors? WgMagic.mag(WgScripts.actors.get('player'), k) : 0); },
  levitating(){ return !!(this.st.levOn && this.st.levitate>0) || (typeof WgMagic==='object' && this.eff('levitate')>(+this.st.levitate||0)); },
  waterWalking(){ return this.eff('waterWalking')>0; },
  setLevitate(on){
    this.st.levOn=!!on;
    if(on && !(this.st.levitate>0)) this.st.levitate=10;
    this.keep(); this.draw();
    if(App.R) App.R.walkSt.ground=false;
    if(typeof toast==='function') toast(on? 'Levitating (L to stop)' : 'Levitation off', 'ok', 1500);
  },

  /** How a jump's launch speed `vz` splits (the exe, FUN_00541ca0, cs-ghidra/archive/r16.md 5a; medium confidence on
   *  the split): a standing jump goes straight up; one while walking or running goes 0.707 up and
   *  0.707 forward along the move direction. Returns {up, fwd}, both in the units of `vz`. The
   *  walking camera (06_gl.js `_walkStep`) uses it, keeping `fwd` as the airborne momentum, at the moment of the
   *  jump: the jump's fatigue is taken then (`jumped`). */
  launch(vz, moving){ this.jumped(); const k=moving? Math.SQRT1_2 : 1; return {up:vz*k, fwd:moving? vz*Math.SQRT1_2 : 0}; },
  /** A jump's fatigue (`fatigueUseJump`, cs-ghidra/archive/r52_magic.md "The jump's cost and skill use"): fFatigueJumpBase +
   *  fFatigueJumpMult x encumbrance / capacity (the Encumbrance slider is that ratio in percent). */
  jumpFatigue(){ return this.g('fFatigueJumpBase')+this.g('fFatigueJumpMult')*Math.max(0, +this.st.encumbrance||0)/100; },
  /** The body jumped: Play takes the cost off the player's fatigue bar (95_wg_play.js `jumped`). Outside Play the
   *  Fatigue slider is a percent with no bar to take it from, so it stays. The game also exercises Acrobatics (its jump
   *  use) once airborne; the Preview keeps no skill uses yet. */
  jumped(){ if(typeof WgPlay==='object' && WgPlay.on && WgPlay.jumped) WgPlay.jumped(this.jumpFatigue()); },

  /** OpenMW's speeds for the body as it stands (units a second), and its jump. */
  speeds(){
    if(!this.gm) this.settings();
    const s=this.st, g=k=>this.g(k);
    const enc=Math.max(0, +s.encumbrance||0)/100, fat=Math.max(0, Math.min(100, +s.fatigue))/100;
    const speed=+s.speed||0, ath=+s.athletics||0, acro=+s.acrobatics||0;
    // The world's gravity: Slow Fall does not weaken it, it scales the fall speed itself (`fallSpeed`).
    const gravity=this.GRAVITY;
    // In the air the move is scaled by min(1, fJumpMoveBase + fJumpMoveMult x Acrobatics / 100) (cs-ghidra/archive/r45_magic.md 5.1).
    const air=Math.min(1, g('fJumpMoveBase')+g('fJumpMoveMult')*acro/100);
    if(enc>1) return {walk:0, run:0, sneak:0, swimWalk:0, swimRun:0, fly:0, jump:0, jumpWalk:0, gravity, air, terminal:this.TERMINAL_FALL, swimDepth:this.swimDepth(), strafe:0.75, back:0.75};
    let walk=g('fMinWalkSpeed')+0.01*speed*(g('fMaxWalkSpeed')-g('fMinWalkSpeed'));
    walk=Math.max(0, walk*(1-g('fEncumberedMoveEffect')*enc));
    const run=walk*(0.01*ath*g('fAthleticsRunBonus')+g('fBaseRunMultiplier'));
    const sneak=walk*g('fSneakSpeedMultiplier');
    const swimMult=(1+0.01*this.eff('swiftSwim'))*(g('fSwimRunBase')+0.01*ath*g('fSwimRunAthleticsMult'));
    let fly=g('fMinFlySpeed')+0.01*(speed+this.eff('levitate'))*(g('fMaxFlySpeed')-g('fMinFlySpeed'));
    fly=Math.max(0, fly*(1-g('fEncumberedMoveEffect')*enc));
    const a=Math.min(acro, 50), b=Math.max(0, acro-50);
    let x=g('fJumpAcrobaticsBase')+Math.pow(Math.max(0, a)/15, g('fJumpAcroMultiplier'));
    x+=3*b*g('fJumpAcroMultiplier');
    x+=this.eff('jump')*64;
    x*=g('fJumpEncumbranceBase')+g('fJumpEncumbranceMultiplier')*(1-enc);
    x*=this.fatigueTerm();
    // (v - G) / 3, G = -627.2 (see the head of this file): the world's own gravity.
    const jumpWalk=(x+this.GRAVITY)/3;
    x=(x*g('fJumpRunMultiplier')+this.GRAVITY)/3;   // running (the game's default stance)
    return {walk, run, sneak, swimWalk:walk*swimMult, swimRun:run*swimMult, fly, jump:x, jumpWalk, gravity, air, terminal:this.TERMINAL_FALL,
      swimDepth:this.swimDepth(), strafe:0.75, back:0.75};
  },

  /** One frame in the air (06_gl.js `_walkStep`): the vertical speed `w.vz` (units a second, up) after `dt` seconds.
   *  Plain gravity, held at the terminal fall speed. Under Slow Fall (cs-ghidra/archive/r52_magic.md "Slow Fall") every frame of
   *  a fall (`vz` below 0) takes speed = (speed - gravity x dt) x k, k = 1 - magnitude / 200, and no other gravity; the
   *  momentum `vel` (not the keys' move) is x k too while in the air, and the fall height is reset (`w.z0` to `feet`), so no fall
   *  hurts. So it is a top fall speed that depends on the frame time; at 200 the body creeps down at a frame's gravity,
   *  and past it k is negative: a fall turns upward, gravity brakes it, and it bobs (the arithmetic as the game has it). */
  fallSpeed(w, vel, dt, feet){
    const G=this.GRAVITY, term=this.TERMINAL_FALL, m=this.eff('slowFall');
    let vz=+w.vz||0;
    if(m>0){
      const k=1-m/200;
      if(vel){ vel[0]*=k; vel[1]*=k; }
      if(feet!=null) w.z0=feet;
      vz=vz<0? (vz-G*dt)*k : vz-G*dt;
    }else vz-=G*dt;
    return Math.max(vz, -term);
  },

  /** fatigueTerm: max(0, fFatigueBase - fFatigueMult x (1 - fatigue / its most)). */
  fatigueTerm(){ return Math.max(0, this.g('fFatigueBase')-this.g('fFatigueMult')*(1-Math.max(0, Math.min(100, +this.st.fatigue))/100)); },
  /** A landing after a fall of `fall` units (the exe's 0x5295d0, cs-ghidra/archive/r45_magic.md 5.3): from the height where the
   *  body left the ground, not the top of a jump; none into water. Past fFallDamageDistanceMin (300): d = fall - 300 -
   *  1.5 x Acrobatics - Jump, at least 0; damage = (fFallDistanceBase + fFallDistanceMult x d) x (fFallAcroBase +
   *  fFallAcroMult x (100 - Acrobatics)); health lost = damage x (1 - 0.25 x fatigueTerm) when damage is above 0; knocked
   *  down when Acrobatics x fatigueTerm is under the damage. Null for a fall that does nothing, and under Slow Fall. */
  fall(fall, wet){
    if(wet || !(fall>this.g('fFallDamageDistanceMin'))) return null;
    if(this.eff('slowFall')>0) return null;   // Slow Fall resets the fall height every frame (cs-ghidra/archive/r52_magic.md)
    const A=+this.st.acrobatics||0, ft=this.fatigueTerm();
    const d=Math.max(0, fall-this.g('fFallDamageDistanceMin')-1.5*A-this.eff('jump'));
    const dmg=(this.g('fFallDistanceBase')+this.g('fFallDistanceMult')*d)*(this.g('fFallAcroBase')+this.g('fFallAcroMult')*(100-A));
    return {fall, d, damage:dmg, health:dmg>0? dmg*(1-0.25*ft) : 0, down:A*ft<dmg};
  },
  lastFall:null,

  /* ---- breath under water (cs-ghidra/archive/r70_open_rows.md, cs-ghidra/archive/r74_todo_guesses.md 6, H) ------------------ */

  /** Whether the head is under water: the feet + `headHeight` below the water's surface, set at each step of the walk (06_gl.js
   *  `_walkStep`). A swimmer floats with its feet fSwimHeightScale x 128 under the surface, so swimming along the top is not under. */
  headUnder:false,
  feetUnder:false,   // the feet under the water's surface (06_gl.js), for one knocked out (`underWater`)
  /** The body box's height, the same for every race (the box is counter-scaled; r74 3.4). */
  BODY_TALL:133,
  /** How far over the feet the game tests for water over the head: +0x366, the body box's height x the race's height for
   *  its sex (r74 3.4, 6.1, 0x5299f0), not the eye; a sneak does not change it. The race's height is Play's (95_wg_play.js
   *  `raceHeight`, 1 while the records are not read). */
  headHeight(){
    const P=typeof WgPlay==='object' && WgPlay.raceHeight? WgPlay : null, h=P? +P.raceHeight() : 1;
    return this.BODY_TALL*(h>0? h : 1);
  },
  /** How deep the feet go before the body swims: fSwimHeightScale x the same race-scaled height (+0x366) the breath test
   *  uses (cs-ghidra/player_and_progress.md 6.2, cs-ghidra/archive/r74_todo_guesses.md 3.4, H), so the head of a swimmer at the
   *  surface stays over it for every race (with 128 a race under 0.87 high drowned swimming along the top). */
  swimDepth(){ return this.g('fSwimHeightScale')*this.headHeight(); },
  /** Play's player's breath: seconds left (null: full), the seconds to the next Drowning Damage sound, and whose. */
  breath:null, _choke:0, _breathOf:null,
  /** The exe's own defaults (cs-ghidra/player_and_progress.md 6.2), when the load order's are not read. */
  BREATH_GM:{fHoldBreathTime:20, fSuffocationDamage:3},
  breathGm(k){
    const P=typeof WgPlayFight==='object' && WgPlayFight.gmst? WgPlayFight : null, v=P? +P.gmst(k, this.BREATH_GM[k]) : NaN;
    return isFinite(v)? v : this.BREATH_GM[k];
  },
  /** How long the player holds its breath: fHoldBreathTime. The exe has fHoldBreathEndMult (0.5) beside it; r74 6.3 found
   *  no use of it (M), so it is not used (TODO.md "Breath under water"). */
  holdMax(){ return Math.max(0, this.breathGm('fHoldBreathTime')); },
  /** Water Breathing on `A`: its effect slot 13 (+0x324; while above 0 the timer does not run, player_and_progress 6.2):
   *  a spell's, an ability's (the Argonians' is a Water Breathing ability), a worn constant enchantment's, a script's
   *  ModWaterBreathing (92_wg_combat.js `resist`). */
  waterBreathing(A){ const C=typeof WgCombat==='object'? WgCombat : null; return !!(A && C && C.resist && C.resist(A, 13)>0); },
  /** `dt` seconds of the player's breath, in Play's frame (95_wg_play_fight.js `frame`, so a menu stops it as it stops the
   *  rest of the world), as the game's per-frame actor update does it (r70, r74 6, H): with the head under water and no
   *  Water Breathing, the breath runs down from fHoldBreathTime; knocked down, knocked out or with fatigue under 0 it is
   *  gone at once; at 0 every frame takes fSuffocationDamage x the frame's time from health (0x567cb0 at 0x568112; not
   *  scaled by the difficulty, combat 7.6), and Drown plays when that kills (sound.md, `applyHealthDamage` 0x557cf0).
   *  Out of the water, or under Water Breathing, the breath is full again at once (r74 6.3). Guess (TODO.md "Breath under
   *  water"): the Drowning Damage sound and the log line once a second out of breath, the first as it
   *  runs out. The player only (NPCs do not swim in Play). */
  /** Whether `A` cannot breathe for the water (`canBreathe` 0x5299f0; cs-ghidra/archive/r115_todo_guesses_2.md 5): the head under
   *  the surface, or knocked out with the feet under it, however shallow. */
  underWater(A){ return !!this.headUnder || (!!this.feetUnder && !!(A && A.out)); },
  breathe(S, A, dt){
    if(!A) return;
    if(this._breathOf!==A){ this._breathOf=A; this.breath=null; this._choke=0; }
    if(!(dt>0)) return;
    if(A.dead || !this.underWater(A) || this.waterBreathing(A)){ this.breath=null; this._choke=0; return; }
    const max=this.holdMax();
    if(this.breath==null || this.breath>max) this.breath=max;
    if(A.out || +A.down>0 || (+A.fp||0)<0) this.breath=0;
    else this.breath=Math.max(0, this.breath-dt);
    if(this.breath>0){ this._choke=0; return; }
    const n=this.breathGm('fSuffocationDamage');
    if(!(n>0) || !S || !S.hurt) return;
    const C=typeof WgCombat==='object' && WgCombat.noise? WgCombat : null;
    // The console's ToggleGodMode: the player loses nothing (73_wg_scripts.js `hurt`).
    if(!(S.god && A.key==='player')) A.hp=(+A.hp||0)-n*dt;
    // Each frame's damage starts Drowning Damage only when it is not already playing on the actor, so it plays end to end
    // (cs-ghidra/archive/r87_storm_breath_witnesses.md 5); the log line goes with each start.
    const on=id=>!!(S.soundOn && S.soundOn(A.key==='player'? {player:true} : (A.t||A), id));
    if(!on('Drowning Damage')){
      if(C) C.noise(S, A, 'Drowning Damage');
      if(S.say) S.say(A.id||'player', 'do', 'the player drowns: '+Math.round(n*10)/10+' a second');
      if(S.drawState) S.drawState();
    }
    // Dead under 1, as the actor tick has it: `hurt` with nothing more lays it down (73_wg_scripts.js); Drown the same way.
    if(+A.hp<1){ S.hurt(A, 0, null, null); if(A.dead && C && !on('Drown')) C.noise(S, A, 'Drown'); }
  },
  /** The breath bar (`MenuSwimFillBar`, cs-ghidra/ui_menus_and_video.md 5): {cur, max, frac} while the head is under
   *  water and the breath runs, else null (none shows). */
  breathBar(A){
    if(!A || A.dead || !this.underWater(A) || this.waterBreathing(A)) return null;
    const max=this.holdMax(), cur=this.breath==null || this._breathOf!==A? max : Math.min(max, this.breath);
    return {cur, max, frac:max>0? Math.max(0, Math.min(1, cur/max)) : 0};
  },

  /* ---- collision --------------------------------------------------------------------- */

  /** The place renderer coordinates are of: which room (or the world outside) and where its origin is. */
  space(){
    const s=(typeof App==='object' && App._scene)||null;
    if(this._spOf===s && this._sp!=null) return this._sp;
    const c=s && s.centre, o=(s && s.origin)||[0,0];
    this._spOf=s;
    return this._sp=(c && c.kind==='int'? 'i:'+String(c.name||'').toLowerCase() : 'ext')+'|'+o[0]+','+o[1];
  },
  /** `S`'s collision world, or null when there is none of the place on screen: the one of the cell just left stands until
   *  the new one is built, and its walls and floors are nowhere here. */
  worldOf(S){ const W=S._world; return W && (W.space==null || W.space===this.space())? W : null; },
  /** The same, reaching `o` (one built for an arrival, `near`, holds only what is round it). */
  worldAt(S, o){ const W=this.worldOf(S); return W && !(W.reach>0 && Math.hypot(o[0]-W.at[0], o[1]-W.at[1])>W.reach-256)? W : null; },
  /** Whether what an actor at (x, y) stands on is not known yet: it keeps its height till then. */
  floorUnknown(x, y){ return !!this.st.collide && !this.worldAt(this._ai, [x, y]); },
  ARRIVE:2048,
  /** The collision round `at` (renderer units), waited for: what an arrival stands on. The whole is built after it (`watch`). */
  async near(at){
    const R=App.R, picks=R && R.pickables, on=[this, this._ai];
    if(!this.st.collide || !picks || on.every(S=>this.worldAt(S, at))) return true;
    const sp=this.space(), W=await this.make(picks, [at[0], at[1]], this.ARRIVE, false);
    if(sp!==this.space()) return false;
    for(const S of on) if(!this.worldAt(S, at)){ S._world=W; S._builtAt=[at[0], at[1]]; S._picksRef=null; }
    return true;
  },
  /** A ray against the collision world: the nearest hit within `max`, null for none, or
   *  undefined while the world is not built (06_gl.js then asks the drawn meshes). */
  ray(o, d, max){
    if(!this.st.collide) return undefined;
    const R=App.R; if(!R) return undefined;
    this.watch(o);
    const W=this.worldAt(this, o); if(!W) return undefined;
    return this.rayIn(W, o, d, max);
  },
  /** A ray against a built world: the nearest hit within `max`, or null. */
  rayIn(W, o, d, max){
    max=max||1e5;
    /* Only the squares the ray passes through, in order, and stopping at the first that holds a hit nearer than its far
       side: a triangle is in every square its box touches, so where the ray meets it is in one of them. This took the
       eight round each as well and tried every triangle in them, some thousands a ray in a town - several rays a step of
       the body, and three a step of every actor walking (Static, 2026-12-22: "bad fps in first person camera mode"). */
    // `num`: a world `make` built keys its squares by number (`sq`); one put together by hand keeps "gx,gy".
    const T=W.tris, G=W.grid, num=!!W.num, C=this.CELL, ox=o[0], oy=o[1], oz=o[2], dx=d[0], dy=d[1], dz=d[2];
    // Which ray last tried a triangle: one that spans squares is tried once.
    const n=T.length/9|0;
    if(!W._seen || W._seen.length<n){ W._seen=new Uint32Array(n); W._ray=0; }
    if(W._ray>=0xfffffff0){ W._seen.fill(0); W._ray=0; }
    const seen=W._seen, ray=++W._ray;
    let best=Infinity, bestI=-1;
    let gx=Math.floor(ox/C), gy=Math.floor(oy/C);
    const sx=dx>0? 1 : dx<0? -1 : 0, sy=dy>0? 1 : dy<0? -1 : 0;
    const ax=sx? C/Math.abs(dx) : Infinity, ay=sy? C/Math.abs(dy) : Infinity;
    let tx=sx? ((sx>0? (gx+1)*C : gx*C)-ox)/dx : Infinity, ty=sy? ((sy>0? (gy+1)*C : gy*C)-oy)/dy : Infinity;
    const L=Math.min(max, 5.5*C), flat=dz===0;
    for(;;){
      const out=Math.min(tx, ty), list=G.get(num? this.sq(gx, gy) : gx+','+gy);
      if(list) for(let q=0;q<list.length;q++){
        const i=list[q];
        if(seen[i]===ray) continue;
        seen[i]=ray;
        const j=i*9;
        if(flat){   // a level ray: a triangle wholly above or below it
          const a=T[j+2], b=T[j+5], c=T[j+8];
          if((a>oz && b>oz && c>oz) || (a<oz && b<oz && c<oz)) continue;
        }else if(!sx && !sy){   // straight down (or up): one wholly to a side
          const a=T[j], b=T[j+3], c=T[j+6];
          if((a>ox && b>ox && c>ox) || (a<ox && b<ox && c<ox)) continue;
          const e=T[j+1], f=T[j+4], g=T[j+7];
          if((e>oy && f>oy && g>oy) || (e<oy && f<oy && g<oy)) continue;
        }
        const t=this.hit(o, d, T, j);
        if(t>=0 && t<best && t<=max){ best=t; bestI=i; }
      }
      if(!sx && !sy) break;
      if(best<=out || out>L) break;
      if(tx<ty){ gx+=sx; tx+=ax; } else { gy+=sy; ty+=ay; }
    }
    if(!(best<Infinity)) return null;
    // The hit triangle's up-normal (either face), for the game's slope rule (95_wg_play.js).
    const j=bestI*9, e1=[T[j+3]-T[j], T[j+4]-T[j+1], T[j+5]-T[j+2]], e2=[T[j+6]-T[j], T[j+7]-T[j+1], T[j+8]-T[j+2]];
    const nx=e1[1]*e2[2]-e1[2]*e2[1], ny=e1[2]*e2[0]-e1[0]*e2[2], nzz=e1[0]*e2[1]-e1[1]*e2[0], nl=Math.hypot(nx, ny, nzz);
    // And the whole normal (`n`, unit; which face is not known): the way a body slides along a wall it meets (`wallIn`).
    return {t:best, nz:nl>0? Math.abs(nzz)/nl : 1, n:nl>0? [nx/nl, ny/nl, nzz/nl] : [0, 0, 1]};
  },
  /** The up-normal of the collision floor straight below `o`, or null (none, or the world not built). */
  floorNz(o){
    const W=this.worldOf(this); if(!W || !this.st.collide) return null;
    const h=this.rayIn(W, o, [0, 0, -1], 4096);
    return h && h.nz!=null? h.nz : null;
  },
  /** The normal of the collision floor straight below `o` (unit, `rayIn`'s), or null. */
  floorN(o){
    const W=this.worldOf(this); if(!W || !this.st.collide) return null;
    const h=this.rayIn(W, o, [0, 0, -1], 4096);
    return h && h.n? h.n : null;
  },
  /** Möller-Trumbore, both faces: the distance along d, or -1. */
  hit(o, d, T, j){
    const ax=T[j], ay=T[j+1], az=T[j+2];
    const e1x=T[j+3]-ax, e1y=T[j+4]-ay, e1z=T[j+5]-az, e2x=T[j+6]-ax, e2y=T[j+7]-ay, e2z=T[j+8]-az;
    const px=d[1]*e2z-d[2]*e2y, py=d[2]*e2x-d[0]*e2z, pz=d[0]*e2y-d[1]*e2x;
    const det=e1x*px+e1y*py+e1z*pz;
    if(Math.abs(det)<1e-9) return -1;
    const inv=1/det, sx=o[0]-ax, sy=o[1]-ay, sz=o[2]-az;
    const u=(sx*px+sy*py+sz*pz)*inv; if(u<0 || u>1) return -1;
    const qx=sy*e1z-sz*e1y, qy=sz*e1x-sx*e1z, qz=sx*e1y-sy*e1x;
    const v=(d[0]*qx+d[1]*qy+d[2]*qz)*inv; if(v<0 || u+v>1) return -1;
    const t=(e2x*qx+e2y*qy+e2z*qz)*inv;
    return t>=0? t : -1;
  },
  /** An actor where the body would stand: an upright cylinder from its bounds. One it already stands in (`from`, a follower
   *  set down at the same door) does not hold it: it may step away. */
  actorAt(x, y, feet, r, from){
    const in_=(ax, ay, rr)=>{ const d=Math.hypot(x-ax, y-ay); return d<rr && !(from && Math.hypot(from[0]-ax, from[1]-ay)<rr && d>=Math.hypot(from[0]-ax, from[1]-ay)); };
    const W=this.worldOf(this); if(!W || !this.st.collide) return false;
    // While the Scripts run their actors walk: where each stands now, not where it stood
    // when the world was built (73_wg_scripts.js).
    if(typeof WgScripts==='object' && WgScripts.on){
      const o=(App._scene && App._scene.origin)||[0,0];
      for(const A of WgScripts.actors.values()){
        if(A.key==='player' || A.dead || WgScripts.disabled.has(A.key) || (WgScripts.isBody && !WgScripts.isBody(A))) continue;   // a container's or activator's state is no body
        // Only an actor of the loaded cells, the player's own interior indoors: one of a cell left behind is no body here
        // (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
        if(WgScripts.cellHere && !WgScripts.cellHere(A)) continue;
        const q=WgScripts.posOf(A.t), qx=q[0]-o[0], qy=q[1]-o[1];
        if(feet+WALK.eye<q[2] || feet>q[2]+128) continue;
        if(in_(qx, qy, 30+r)) return true;
      }
    }
    const moving=typeof WgScripts==='object' && WgScripts.on? WgScripts.actors : null;
    for(const a of W.actors){
      if(moving && a.key && moving.has(a.key)) continue;   // where it stands now, above
      if(feet+WALK.eye<a.z0 || feet>a.z1) continue;
      if(in_(a.x, a.y, a.r+r)) return true;
    }
    return false;
  },
  isActor(p){
    if(String(p.model||'').startsWith('__npc/')) return true;
    return typeof CellData==='object' && CellData.actors && CellData.actors.has(String(p.id||'').toLowerCase());
  },
  /** Builds the world again when the scene's objects change or the body walks far from
   *  where it was built. */
  watch(o, S){
    S=S||this;
    const R=App.R, picks=(R && R.pickables)||null;
    const far=S._builtAt && Math.hypot(o[0]-S._builtAt[0], o[1]-S._builtAt[1])>this.NEAR/3;
    // One under way for the place left behind is not waited for.
    if((picks!==S._picksRef || far) && (!S._building || (S._buildingIn!=null && S._buildingIn!==this.space()))){
      /* The body and the actors about it stand in one place: the other's world, when it is of this scene and as near, is
         taken as it is - two were built, the same triangles, at every step to a new cell. */
      const T=S===this? this._ai : this;
      if(T._world && T._picksRef===picks && T._builtAt && Math.hypot(o[0]-T._builtAt[0], o[1]-T._builtAt[1])<=this.NEAR/3){
        S._world=T._world; S._picksRef=picks; S._builtAt=T._builtAt; return;
      }
      if(T._building && T._buildingFor===picks) return;   // on its way: taken when it is in
      this.build(picks, [o[0], o[1]], S);
    }
  },
  /* ---- Walls, slopes and steps (cs-ghidra/archive/r71_theft_and_stairs.md, H) -------------------------------------------------------
     The game's actors, the player among them, slide along walls instead of stopping, walk slopes less steep than 46
     degrees, and are lifted onto steps under 32 units. An actor's collision is a step box under a body box that starts 32
     above its feet (`MACT_setupCollision` 0x52b9d0, the float 32 at 0x7b1e1c), and a floor is stood on only when its
     normal's up part is over cos 46 degrees (`FUN_00552290`; cs-ghidra/player_and_progress.md 6.1). Here the body box
     is level rays from the feet (`AI_RAYS`, and 06_gl.js `_wall` for the player), and the floor where it would stand
     a ray down (`topIn`). How far past a hit the floor is looked for and how the rise of a step is measured are not
     in r71: guesses (TODO.md "Walls, slopes and steps"). */
  /** cos 46 degrees: a surface whose normal's up part is over this is walked on, not a wall (player_and_progress 6.1). */
  SLOPE_COS:Math.cos(46*Math.PI/180),
  /** How far past (and short of) where a body ray met something the floor is looked for, to tell a step from a wall (a guess). */
  STEP_PROBE:2,
  /** A floor ahead rising less than this share of the step's length is not a climb (the slope rule; a guess). */
  RISE_MIN:0.05,
  /** Less of a step than this share left along a wall is no slide: head-on, the step stops (a guess). */
  SLIDE_MIN:0.01,
  /** An actor's body rays: [height over the feet, reach past the step]. The lowest just over the step box (its top, 32,
   *  is where the body box starts; it was a step + 4), reaching half the body ahead; the chest's, as before, all of it.
   *  The heights and reaches are Play's own, not the game's box (TODO.md "Walls, slopes and steps"). */
  aiRays(){ return [[WALK.step+0.5, WALK.radius/2], [WALK.eye*0.6, WALK.radius]]; },
  /** The walkable rule: a surface with up-normal `nz` is stood on (unknown counts as walkable). */
  walkableNz(nz){ return nz==null || Math.abs(nz)>this.SLOPE_COS; },
  /** Whether what a level body ray along `d` met (`h`, `rayIn`'s {nz, n}) is a slope walked up, not a wall: its normal,
   *  turned to face the body, points up at more than cos 46 degrees. An overhang (the underside of a stair run, a
   *  sloping ceiling) faces down and is a wall, though its |nz| is the same as a ramp's. With no whole normal known,
   *  the up part alone (`nz`). */
  slopeAhead(h, d){
    if(!h || h.nz==null) return false;
    const n=h.n, s=n? n[0]*d[0]+n[1]*d[1] : 0;
    const up=n && Math.abs(s)>1e-6? (s>0? -n[2] : n[2]) : h.nz;
    return up>this.SLOPE_COS;
  },
  /** `n`'s level part, of unit length and turned to face against `d` (toward the body that met it); null for a level surface. */
  facing(n, d){
    if(!n) return null;
    const l=Math.hypot(n[0], n[1]); if(!(l>1e-6)) return null;
    let x=n[0]/l, y=n[1]/l;
    if(x*d[0]+y*d[1]>0){ x=-x; y=-y; }
    return [x, y];
  },
  /** Whether what a body ray from a body with its feet at `o` = [x, y, feet] met `t` ahead along `d`, at the height `z`,
   *  is a step onto which it is lifted rather than a wall: its top is under a step (`WALK.step`, 32) over the floor the
   *  body's front stands over, short of it - the feet, or a tread nearer within a step of them, since the body's front
   *  meets the next riser before its middle is over the first - and above `z` (else the floor was looked for from inside
   *  it: taller than a step), and walkable. `top(x, y, z)`: the first surface under z there, {z, nz} or null. */
  stepUp(top, o, d, t, z){
    const S=WALK.step, feet=o[2], P=this.STEP_PROBE, hx=o[0]+d[0]*t, hy=o[1]+d[1]*t;
    const b=top(hx-d[0]*P, hy-d[1]*P, feet+S), base=b && b.z>feet? b.z : feet;
    const f=top(hx+d[0]*P, hy+d[1]*P, base+S);
    return !!f && f.z>=z-0.5 && f.z<base+S && f.z<feet+2*S && this.walkableNz(f.nz);
  },
  /** What stands in the way of a body with its feet at `o` = [x, y, feet] stepping (dx, dy): null for nothing, else
   *  {t, n} - n the wall's level normal facing the body (null when unknown, so no slide). `ray(o, d, max)`: the nearest
   *  hit {t, nz, n} or null; `top(x, y, z, normal)`: the first surface under z at (x, y), {z, nz, n} (n and nz asked for
   *  with `normal`), or null; `rays`: [[height over the feet, reach past the step]]; `slope`: the floor ahead steeper
   *  than 46 degrees that rises is a wall too (the player's walk has its own, 06_gl.js `_wall`).
   *  - What a body ray meets is no wall when it slopes less than 46 degrees (walked up: the floor follows it), or is a
   *    step (`stepUp`): the body goes on, and its floor (`aiFloor`) lifts it once over it.
   *  The probe ahead (`top`) is one point; where the body then stands is its footprint's floor (`aiFloor`, `bodyFloor`). */
  wallIn(ray, top, o, dx, dy, rays, slope){
    const l=Math.hypot(dx, dy); if(!(l>0)) return null;
    const d=[dx/l, dy/l, 0], feet=o[2];
    for(const [up, past] of rays){
      const z=feet+up, reach=l+past, h=ray([o[0], o[1], z], d, reach);
      if(!h || !(h.t<reach)) continue;
      if(this.slopeAhead(h, d)) continue;   // a slope it walks up (an overhang facing down is a wall)
      if(this.stepUp(top, o, d, h.t, z)) continue;
      return {t:h.t, n:this.facing(h.n, d)};
    }
    if(slope){
      const x=o[0]+dx, y=o[1]+dy, f=top(x, y, feet+WALK.step, false);
      if(f && f.z-feet>l*this.RISE_MIN){
        const g=f.nz!=null? f : top(x, y, feet+WALK.step, true);
        if(g && !this.walkableNz(g.nz)) return {t:l, n:this.facing(g.n, d), slope:true};
      }
    }
    return null;
  },
  /** The step (dx, dy) slid along the wall `w` met (`wallIn`): its part into the wall taken off. Null when the wall's
   *  normal is not known, or next to nothing is left (head-on). */
  slid(w, dx, dy){
    if(!w || !w.n) return null;
    const [nx, ny]=w.n, into=dx*nx+dy*ny, l=Math.hypot(dx, dy);
    if(!(into<0)) return null;
    const mx=dx-into*nx, my=dy-into*ny;
    return Math.hypot(mx, my)>l*this.SLIDE_MIN? [mx, my] : null;
  },
  /** The first surface under `z` at (x, y) (renderer units) an actor stands on: the higher of the land and the collision
   *  world `W` there, {z, nz, n, land}, or null. `normal`: the land's normal too (the collision's always comes). */
  topIn(W, x, y, z, normal){
    const R=App.R, gz=R && R.groundZ? R.groundZ(x, y) : null;
    let best=gz!=null && isFinite(gz) && gz<=z+0.5? {z:gz, land:true} : null;
    if(W){ const h=this.rayIn(W, [x, y, z], [0, 0, -1], 4096); if(h && isFinite(h.t) && (!best || z-h.t>best.z)) best={z:z-h.t, nz:h.nz, n:h.n}; }
    if(best && best.land && normal){ const n=this.landNormal(x, y); if(n){ best.n=n; best.nz=n[2]; } }
    return best;
  },
  /** The land's unit normal at (x, y) from its heights a quarter step round it (95_wg_play.js `landNormalZ`), or null. */
  landNormal(x, y, e){
    const R=App.R; if(!R || !R.groundZ) return null;
    e=e||16;
    const h=[R.groundZ(x-e, y), R.groundZ(x+e, y), R.groundZ(x, y-e), R.groundZ(x, y+e)];
    if(!h.every(v=>v!=null && isFinite(v))) return null;
    const gx=(h[1]-h[0])/(2*e), gy=(h[3]-h[2])/(2*e), l=Math.sqrt(1+gx*gx+gy*gy);
    return [-gx/l, -gy/l, 1/l];
  },
  /** The actors' collision world, built around the camera (the actors that walk are the ones near it, 77_wg_ai.js NEAR),
   *  or null: not built yet, or the Collision shapes off. */
  aiWorld(o){
    if(!this.st.collide) return null;
    const R=App.R; if(!R) return null;
    const c=R.cam, at=c? [c.tx, c.ty] : [o[0], o[1]];
    this.watch(at, this._ai);
    return this.worldOf(this._ai);
  },
  /** How long a leg of `lineIn` is: `rayIn` walks its squares no further than 5.5 of them (1408). */
  SIGHT_LEG:1280,
  /** Whether the collision world `W` holds anything between `a` and `b` (renderer units): a ray from one to the other
   *  through its triangles, both faces (`rayIn`), so a wall blocks from either side (cs-ghidra/archive/r71_theft_and_stairs.md, H: the
   *  sight ray, 73_wg_scripts.js `los`). Actors are not in `W` (`make` keeps them apart), so neither end's own body and
   *  no other actor stands in the way. */
  lineIn(W, a, b){
    const d=[b[0]-a[0], b[1]-a[1], b[2]-a[2]], len=Math.hypot(d[0], d[1], d[2]);
    if(!(len>0)) return false;
    const u=[d[0]/len, d[1]/len, d[2]/len], L=this.SIGHT_LEG;
    for(let s=0; s<len; s+=L){
      const m=Math.min(L, len-s), h=this.rayIn(W, [a[0]+u[0]*s, a[1]+u[1]*s, a[2]+u[2]*s], u, m);
      if(h && h.t<m) return true;
    }
    return false;
  },
  /** What an actor at `o` (renderer units, its feet) stepping (dx, dy) meets in the collision world `W` (`wallIn`). */
  aiWall(W, o, dx, dy){
    return this.wallIn((a, d, m)=>this.rayIn(W, a, d, m), (x, y, z, n)=>this.topIn(W, x, y, z, n), o, dx, dy, this.aiRays(), true);
  },
  /** Whether an actor's step from `o` (renderer units) along (dx, dy), straight, runs into what the body collides with
   *  (`aiWall`): a wall, a ledge of a step or more, a slope over 46 degrees. False while the world is not built yet, or
   *  with the Collision shapes off. */
  aiBlocked(o, dx, dy){
    if(!(Math.hypot(dx, dy)>0)) return false;
    const W=this.aiWorld(o); if(!W) return false;
    return !!this.aiWall(W, o, dx, dy);
  },
  /** An actor's step from `o` (renderer units) along (dx, dy), as the game's actors move (r71): {m, wall} - m the step
   *  it takes (as asked; slid along the wall it met; null for none: the slid step is blocked too, or head-on), wall what
   *  it met (null for nothing; a door's swing is asked of it, 73_wg_scripts.js `stepTo`). */
  aiMove(o, dx, dy){
    if(!(Math.hypot(dx, dy)>0)) return {m:[dx, dy], wall:null};
    const W=this.aiWorld(o); if(!W) return {m:[dx, dy], wall:null};
    const w=this.aiWall(W, o, dx, dy); if(!w) return {m:[dx, dy], wall:null};
    const m=this.slid(w, dx, dy);
    return {m:m && !this.aiWall(W, o, m[0], m[1])? m : null, wall:w};
  },
  /** The body's floor from its footprint (cs-ghidra/archive/r71_theft_and_stairs.md, cs-ghidra/archive/r74_todo_guesses.md 4.1, H;
   *  0x552290, 0x553180): a ray at the middle first, and only when its floor is over `FOOT_ASK` (2) from the feet (or it
   *  finds none) a ray at each of the body box's four corners, a corner's floor winning only when it is higher. So a body
   *  half over a step's edge is lifted once its middle meets the step, and one at a ledge's edge stays up until its
   *  middle and all four corners are off it; on level floor (the middle within 2) the corners are not asked at all.
   *  `at(x, y, middle)`: the floor a body's feet can stand on at (x, y) - within a step (32) over them, as `aiFloor` and
   *  06_gl.js `_floorAt` find it - as {z} or null. No slope test on a corner (r74 4.1): the slope rule is the one on the
   *  step ahead (`wallIn`, 06_gl.js `_wall`: going up a face needs under 46 degrees), not on where the corners land. The
   *  corners are those of the actor's own box (`BOX`, r74 3.4), turned with its heading `h` (radians, clockwise from +Y,
   *  as an actor's z rotation) and scaled by `s` (its reference's scale, 1 if not given); `box` a creature's own half-widths
   *  [across, along] (73_wg_scripts.js `bodyBox`, r89 1), else `BOX`. Null when no ray has a floor. */
  FOOT:[[1, 1], [1, -1], [-1, 1], [-1, -1]],
  /** The body box's half-widths (r74 3.4, H: the collision box is counter-scaled by race, so every race has the same one,
   *  29.28 and 28.48 half wide): [across (x), along the heading (y)] (cs-ghidra/archive/r89_play_guesses.md 1, H). The
   *  player's and every NPC's; a creature has its own (`bodyFloor`'s `box`). */
  BOX:[29.28, 28.48],
  /** How far the middle ray's floor may be from the feet before the corners are asked (r74 4.1, H). */
  FOOT_ASK:2,
  /** The edge stop (cs-ghidra/archive/r74_todo_guesses.md 4.2, H, 0x552290): a corner that alone still holds the body, with
   *  the floor under its middle more than max(`EDGE_DROP` 64, its width) lower, stops an NPC at the edge (`edgeStop`). */
  EDGE_DROP:64,
  /** What the last `bodyFloor` found when a corner won over the middle: {mid (the middle's floor, null for none), z (the
   *  corner's), w (the box's width, scaled)}; null when the middle's floor stood. */
  held:null,
  bodyFloor(at, x, y, feet, h, s, box){
    this.held=null;
    const m=at(x, y, true);
    let best=m && isFinite(m.z)? m.z : null;
    if(best!=null && !(Math.abs(best-feet)>this.FOOT_ASK)) return best;
    const mid=best, k=(s>0? s : 1), B=box && box[0]>0 && box[1]>0? box : this.BOX, hx=B[0]*k, hy=B[1]*k, c=Math.cos(h||0), n=Math.sin(h||0);
    let corner=false;
    for(const [a, b] of this.FOOT){
      // The box's corner (a across, b along the heading), turned: across is (cos h, -sin h), along is (sin h, cos h).
      const u=a*hx, v=b*hy, f=at(x+u*c+v*n, y-u*n+v*c, false);
      if(!f || !isFinite(f.z)) continue;
      if(best==null || f.z>best){ best=f.z; corner=true; }
    }
    // The edge stop's width: the larger of the box's two sizes, as the game keeps them (r89 2; TODO.md "The edge stop").
    if(corner) this.held={mid, z:best, w:Math.max(hx, hy)};
    return best;
  },
  /** Whether the body `bodyFloor` just stood is held only by a corner over a drop: the middle's floor more than
   *  max(`EDGE_DROP`, the larger of the box's sizes) under the new height, the corner's floor + 2 (r74 4.2, r89 2, H; the
   *  exemptions are the caller's, 73_wg_scripts.js `edgeFree`). No floor under the middle is no stop. The sizes taken as the
   *  box's half-widths (29.28 and 28.48, scaled) are a guess (TODO.md "The edge stop"). `feet` is not read. */
  edgeStop(feet){
    const H=this.held;
    if(!H) return false;
    // No floor at all under the middle is no edge stop: the actor is simply placed (cs-ghidra/archive/r89_play_guesses.md 2,
    // H). The drop is from the new height (the winning floor + 2) to the middle's floor; the winning floor is a corner's, an
    // object's (the corners ask no land).
    if(H.mid==null) return false;
    return H.z+2-H.mid>Math.max(this.EDGE_DROP, H.w);
  },
  /** Where an actor standing at (x, y) with its feet at `feet` (renderer units) stands: as
   *  the walking camera finds its floor (06_gl.js `_floorAt`), the higher of the land and
   *  the first collision surface under a step above its feet - so it climbs stairs and
   *  raised floors up to a step high, walks down off them, and has a floor indoors, where
   *  there is no land. `gz` is the land's height there (null for none). Null for nothing
   *  found (the world not built yet, Collision shapes off, nothing under it). `body`: the
   *  floor under the body's footprint, its middle and, when that is over 2 from the feet, its box's four corners
   *  (`bodyFloor`, r71, r74 4.1), not only under (x, y) - for a walking actor; a spot asked for something else stays one
   *  point. `h`, `s`, `box`: the actor's heading, scale and (a creature's) own box, which turn, scale and size its box
   *  (`bodyFloor`). */
  aiFloor(x, y, feet, gz, body, h, s, box){
    const top=feet+WALK.step, R=App.R;
    let W=null;
    if(this.st.collide){
      const c=R && R.cam;
      if(c) this.watch([c.tx, c.ty], this._ai);
      W=this.worldOf(this._ai);
    }
    // The land is asked once, under the middle; the corners ask the objects alone (cs-ghidra/archive/r89_play_guesses.md 2, H).
    const at=(px, py, mid)=>{
      const g=mid? gz : null;
      let best=null;
      if(g!=null && isFinite(g) && g<=top+0.5) best={z:g};
      if(W){ const r=this.rayIn(W, [px, py, top], [0, 0, -1], 4096); if(r && isFinite(r.t)){ const z=top-r.t; if(best==null || z>best.z) best={z}; } }
      return best;
    };
    if(body) return this.bodyFloor(at, x, y, feet, h, s, box);
    const f=at(x, y, true);
    return f? f.z : null;
  },
  async build(picks, at, S){
    S=S||this;
    const run=S._run=(S._run|0)+1;
    S._building=true; S._buildingFor=picks; S._buildingIn=this.space();
    try{
      const W=await this.make(picks, at, 0, !!this.worldOf(S));   // the first one at once: until it stands the drawn meshes are asked
      if(S._run===run){ S._world=W; S._picksRef=picks; S._builtAt=at; }
    }finally{ if(S._run===run){ S._building=false; S._buildingFor=null; } }
  },
  _fails:0,
  /** The collision of what stands round `at`: all of it (`NEAR`), or what comes within `reach`. `gently`: a few milliseconds at a time. */
  async make(picks, at, reach, gently){
    const space=this.space();
    let partial=false;
    // The world before stands meanwhile: a town's is a tenth of a second and more.
    let slice=performance.now();
    const breath=async()=>{ if(performance.now()-slice>4){ await new Promise(r=>setTimeout(r, 0)); slice=performance.now(); } };
    const off=(v, a, b)=>v<a? a-v : v>b? v-b : 0;
    const by=reach>0? p=>p.aabb && isFinite(p.aabb.x0)? Math.hypot(off(at[0], p.aabb.x0, p.aabb.x1), off(at[1], p.aabb.y0, p.aabb.y1))<reach
      : Math.hypot(p.m[3]-at[0], p.m[7]-at[1])<reach*2 : p=>Math.hypot(p.m[3]-at[0], p.m[7]-at[1])<this.NEAR;
    const near=(picks||[]).filter(p=>p && p.m && by(p));
    const actors=[], solid=[];
    for(const p of near){
      if(this.isActor(p)){
        const a=p.aabb;
        if(a) actors.push({key:p.refKey, x:(a.x0+a.x1)/2, y:(a.y0+a.y1)/2, z0:a.z0, z1:a.z1, r:Math.min(40, Math.max(18, Math.min(a.x1-a.x0, a.y1-a.y0)/2))});
        else actors.push({key:p.refKey, x:p.m[3], y:p.m[7], z0:p.m[11], z1:p.m[11]+128, r:30});
      }else if(p.model && p.model!==(typeof CORPSE_SLAB==='string'? CORPSE_SLAB : '')) solid.push(p);
    }
    const want=[...new Set(solid.map(p=>p.model))].filter(m=>!this._shapes.has(m));
    /* The asks go out together, a few at a time, rather than each after the last came back (Static 2027-01-02: a door "took
       forever", the player waiting on this floor): a town past a door is several of them. Each answer is read in the order
       asked, as before, so what is kept, and what a failure counts, is the same. */
    const parts=[]; for(let i=0;i<want.length;i+=150) parts.push(want.slice(i, i+150));
    const ask=part=>Engine.bytes('collision_bundle',{meshes:part.map(m=>/^meshes[\\/]/i.test(m)? m : 'meshes\\'+m)}).then(buf=>({buf}), err=>({err}));
    const slots=parts.map(()=>{ let res; const p=new Promise(r=>{ res=r; }); return {p, res}; });
    let next=0;
    const worker=async()=>{ while(next<parts.length){ const k=next++; slots[k].res(await ask(parts[k])); } };
    for(let k=0;k<Math.min(this.ASKS_AT_ONCE, parts.length);k++) worker();
    for(let i=0;i<parts.length;i++){
      const part=parts[i], got=await slots[i].p;
      let buf=got.buf;
      // A failed ask is asked again at the next build, a few times: no floor for good is a fall through it.
      if(got.err){ partial=true; if(++this._fails>5) for(const m of part) this._shapes.set(m, null); continue; }
      slice=performance.now();
      const dv=new DataView(buf); let o=8; const n=dv.getUint32(4,true);
      for(let j=0;j<n;j++){
        const pl=dv.getUint16(o,true); o+=2+pl;
        const bl=dv.getUint32(o,true); o+=4; const s=o; o+=bl;
        if(bl<9){ this._shapes.set(part[j], null); continue; }
        const shape=dv.getUint8(s+4), nt=dv.getUint32(s+5,true);
        this._shapes.set(part[j], shape===2? {shape, f:new Float32Array(0)} : {shape, f:new Float32Array(buf.slice(s+9, s+9+nt*36))});
      }
    }
    let count=0;
    for(const p of solid){ const sh=this._shapes.get(p.model); if(sh) count+=sh.f.length/9; }
    const tris=new Float32Array(count*9), grid=new Map(), C=this.CELL;
    let t=0;
    for(const p of solid){
      const sh=this._shapes.get(p.model); if(!sh || !sh.f.length) continue;
      if(gently) await breath();
      const m=p.m, f=sh.f;
      for(let i=0;i+8<f.length;i+=9){
        let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
        for(let v=0;v<3;v++){
          const x=f[i+v*3], y=f[i+v*3+1], z=f[i+v*3+2];
          const wx=m[0]*x+m[1]*y+m[2]*z+m[3], wy=m[4]*x+m[5]*y+m[6]*z+m[7], wz=m[8]*x+m[9]*y+m[10]*z+m[11];
          tris[t*9+v*3]=wx; tris[t*9+v*3+1]=wy; tris[t*9+v*3+2]=wz;
          if(wx<x0) x0=wx; if(wx>x1) x1=wx; if(wy<y0) y0=wy; if(wy>y1) y1=wy;
        }
        for(let gx=Math.floor(x0/C); gx<=Math.floor(x1/C); gx++)
          for(let gy=Math.floor(y0/C); gy<=Math.floor(y1/C); gy++){
            const k=this.sq(gx, gy); let l=grid.get(k); if(!l){ l=[]; grid.set(k, l); } l.push(t);
          }
        t++;
      }
    }
    return {tris, grid, num:true, actors, count:t, space, at, reach, partial};
  },

  /* ---- sound ------------------------------------------------------------------------- */

  FEET:{bare:['FootBareLeft','FootBareRight'], light:['footLightLeft','footLightRight'],
        medium:['FootMedLeft','FootMedRight'], heavy:['footHeavyLeft','footHeavyRight']},
  /** The body moved `dist`: a foot down every stride - the Preview's own timing (this body has
   *  no animation to read the game's text keys from): about 70 units a step walking, 110
   *  running, 60 sneaking, 180 a stroke. */
  step(dist, o){
    if(o.mode==='fly' || (o.mode==='walk' && !o.ground)) { this._stride=0; return; }
    this._stride+=dist;
    const L=o.mode==='swim'? 180 : o.sneak? 60 : o.running? 110 : 70;
    if(this._stride<L) return;
    this._stride-=L; this._left=!this._left;
    const side=this._left? 0 : 1;
    // Swimming: the default SwimLeft and SwimRight generators' sounds (cs-ghidra/archive/r58_open.md 27).
    if(o.mode==='swim'){
      if(typeof WgAnimSound==='object') WgAnimSound.gensOf('player').then(g=>{ if(g && g[2+side]) this.play(g[2+side], o.sneak? 0.5 : 1); });
      return;
    }
    // A werewolf running with no weapon drawn plays no step (0x46f4e0, the mobile flag's bit 10; cs-ghidra/archive/
    // r113_combat_magic_sound_animation.md 4): 91_wg_animsound.js `wolfRun`.
    if(typeof WgAnimSound==='object' && WgAnimSound.wolfRun && WgAnimSound.wolfRun({key:'player'}, !!o.running)) return;
    const id=o.wading? ['FootWaterLeft','FootWaterRight'][side]
      : (this.FEET[this.st.feet]||this.FEET.bare)[side];
    this.play(id, o.sneak? 0.5 : 1);
  },
  /** `dt` seconds of the body's movement keys (06_gl.js): in Play, Athletics (95_wg_play_fight.js `moved`). */
  exercise(dt, o){ if(typeof WgPlay==='object' && WgPlay.on && typeof WgPlayFight==='object') WgPlayFight.moved(dt, o); },
  /** Down after a fall or a jump: DefaultLand, or DefaultLandWater in water, at the full footsteps volume whatever the speed
   *  (0x5259f0; cs-ghidra/archive/r75_play_plan_and_open_rows.md 6.3); `air`, whether it was in the air at all (a swimmer walking
   *  ashore was not); `fall`, how far below where it left the
   *  ground it landed: the fall's cost (`fall`) said and kept for the panel. In Play a landing that far also exercises
   *  Acrobatics (its fall use), hurt or not (cs-ghidra/archive/r54_play_skills.md 1). */
  land(wet, fall, air){
    if(air) this.play(wet? 'DefaultLandWater' : 'DefaultLand', 1);
    const f=this.fall(fall, wet); if(!f) return;
    if(typeof WgPlay==='object' && WgPlay.on && typeof WgPlayFight==='object') WgPlayFight.used(20, 1);
    this.lastFall=f;
    if(f.health>0 || f.down){ if(typeof toast==='function') toast('Fell '+Math.round(f.fall)+' units: '+(Math.round(f.health*10)/10)+' health'+(f.down? ', knocked down' : ''), 'warn', 2500); this.hint(); }
  },
  /** A fall that ends in deep water (0x5620d0): DefaultLandWater. */
  splash(){ this.play('DefaultLandWater', 1); },
  async play(id, gain){
    if(typeof WgSound!=='object' || !WgSound.place.on) return;
    let d=this._sounds.get(id);
    if(d===undefined){
      try{ const rows=await Engine.call('sound_records',{ids:[id]}); d=Array.isArray(rows) && rows[0]? rows[0] : null; }
      catch(_){ d=null; }
      this._sounds.set(id, d);
    }
    if(!d) return;
    const P=typeof WgPlay==='object' && WgPlay.on? WgPlay : null;
    // The footsteps slider and the step's own share go into the record's byte before the game's curve (r113 1).
    WgSound.oneShot(Object.assign({}, d, {own:!!P, mult:gain*this.footLevel()*(P && P._pcFoot!=null? P._pcFoot : 1)}));
  },
  /** How loud footsteps are, 0 to 1: this panel's own in the Preview, Options' Footsteps in Play (95_wg_play_options.js). */
  footLevel(){
    const O=typeof WgPlayOptions==='object' && typeof WgPlay==='object' && WgPlay.on? WgPlayOptions : null;
    return Math.max(0, +(O && O.ownVolume? O.ownVolume('footsteps') : this.st.footVol)||0)/100;
  },

  /* ---- the panel --------------------------------------------------------------------- */

  toggle(){
    if(this._el && !this._el.hidden){ this._el.hidden=true; $('#tbBody')?.classList.remove('on'); return; }
    this.panel(); this._el.hidden=false; $('#tbBody')?.classList.add('on');
  },
  panel(){
    if(this._el) return this.draw();
    const d=document.createElement('div');
    d.id='wgWalkPanel'; d.className='ori'; d.hidden=true;
    d.dataset.anywhere='';   // the Preview's own: shown docked outside the Editor too (51_wg_editor_ui.js)
    d.innerHTML='<div class="orihead"><b>First-person body</b><span style="flex:1"></span>'+
      '<button class="btn dim ic" id="wgWalkX" title="Close">&#x2715;</button></div><div class="oribody" id="wgWalkBody"></div>';
    if(typeof WgUI==='object' && WgUI.mount) WgUI.mount(d); else ($('#vpwrap')||document.body).appendChild(d);
    d.querySelector('#wgWalkX').onclick=()=>this.toggle();
    this._el=d;
    this.draw();
  },
  draw(){
    const box=this._el && this._el.querySelector('#wgWalkBody'); if(!box) return;
    const s=this.st, sp=this.speeds();
    const opt=(v, t)=>wgEl('option', {value:v}, t);
    // Whole numbers, 0-255, as the game keeps them (Static, 2026-11-03: "0-255 better call,
    // whole numbers not floats").
    const whole=v=>Math.max(0, Math.min(255, Math.round(+v||0)));
    const rows=[wgEl('div', {class:'row'}, wgEl('label', null, 'Preset'), wgEl('div', {class:'ctl'},
      wgEl('select', {class:'fld', id:'wgWalkPre'}, opt('', 'Choose…'),
        Object.entries(this.PRESETS).map(([k,p])=>opt(k, p.label+' ('+p.speed+' / '+p.athletics+' / '+p.acrobatics+')'))),
      ' ', wgEl('button', {class:'btn sm', id:'wgWalkSave', title:'The player\'s Speed, Athletics, Acrobatics and fatigue from an OpenMW save'}, 'From a save…')))];
    for(const [k, label, tip] of this.STATS){
      const pct=k==='encumbrance' || k==='fatigue';
      const max=k==='encumbrance'? 110 : k==='fatigue'? 100 : k==='waterWalking'? 1 : 255;
      const v=pct? Math.round(+s[k]||0) : whole(s[k]);
      s[k]=v;
      rows.push(wgEl('div', {class:'row'}, wgEl('label', {title:tip}, label), wgEl('div', {class:'ctl'}, wgEl('div', {class:'rng'},
        wgEl('input', {type:'range', min:0, max, step:1, value:v, 'data-k':k}),
        wgEl('input', {class:'fld val', style:'width:62px', type:'number', min:0, max, step:1, value:v, 'data-n':k})))));
    }
    rows.push(wgEl('div', {class:'row'}, wgEl('label', {title:'What the steps sound like: the boots\' armor weight'}, 'Feet'), wgEl('div', {class:'ctl'},
      wgEl('select', {class:'fld', id:'wgWalkFeet'}, opt('bare','Bare (or shoes)'), opt('light','Light boots'), opt('medium','Medium boots'), opt('heavy','Heavy boots')))));
    rows.push(wgEl('div', {class:'row'}, wgEl('label', {title:'How loud the steps are, under the Preview\'s sound volume (OpenMW\'s footsteps volume is 20 by default). The step timing is the Preview\'s own, by stride length: this body has no animation to take the game\'s text keys from.'}, 'Footsteps'),
      wgEl('div', {class:'ctl'}, wgEl('div', {class:'rng'},
        wgEl('input', {type:'range', min:0, max:100, step:1, value:(+s.footVol||0), id:'wgWalkVol'}), wgEl('span', {class:'val'}, String(+s.footVol||0))))));
    rows.push(wgEl('div', {class:'lrow', style:'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0'},
      wgEl('button', {class:'btn sm'+(this.levitating()? ' pri' : ''), id:'wgWalkLev', title:'Levitate (L): fly where you look, E up and Q down'}, 'Levitate'),
      wgEl('button', {class:'btn sm'+(s.collide? ' pri' : ''), id:'wgWalkCol', title:'Collide with the objects\' collision shapes, as the game does; off, with what is drawn'}, 'Collision shapes')));
    const n=v=>Math.round(v);
    rows.push(wgEl('div', {class:'hint'}, 'Walk '+n(sp.walk)+' · run '+n(sp.run)+' · sneak '+n(sp.sneak)+' · swim '+n(sp.swimWalk)+'/'+n(sp.swimRun)+
      ' · levitate '+n(sp.fly)+' units a second · jump '+n(sp.jump*sp.jump/(2*Math.max(1, sp.gravity)))+' units high. '+
      (this.lastFall? 'Last fall '+n(this.lastFall.fall)+' units: '+(Math.round(this.lastFall.health*10)/10)+' health'+(this.lastFall.down? ', knocked down' : '')+'. ' : '')+
      'Shift walks, Ctrl sneaks, Space jumps, L levitates; in water or levitating, W goes where you look, E up, Q down.'+
      (this._world? ' Colliding with '+this._world.count.toLocaleString()+' triangles nearby.' : '')));
    wgSet(box, rows);
    const feet=box.querySelector('#wgWalkFeet'); feet.value=s.feet||'bare';
    feet.onchange=()=>{ s.feet=feet.value; this.keep(); };
    box.querySelectorAll('input[data-k]').forEach(r=>r.oninput=()=>{
      const k=r.dataset.k; s[k]=Math.round(+r.value);
      box.querySelector('[data-n="'+k+'"]').value=s[k]; this.keep(); this.hint();
    });
    box.querySelectorAll('input[data-n]').forEach(r=>r.onchange=()=>{
      const k=r.dataset.n, pct=k==='encumbrance' || k==='fatigue';
      let v=Math.round(parseFloat(r.value)); if(!isFinite(v)) v=0;
      s[k]=pct? Math.max(0, Math.min(k==='fatigue'? 100 : 110, v)) : whole(v);
      this.keep(); this.draw();
    });
    box.querySelector('#wgWalkVol').oninput=e=>{ s.footVol=+e.target.value; e.target.nextElementSibling.textContent=s.footVol; this.keep(); };
    box.querySelector('#wgWalkPre').onchange=e=>{
      const p=this.PRESETS[e.target.value]; if(!p) return;
      Object.assign(s, {speed:p.speed, athletics:p.athletics, acrobatics:p.acrobatics}); this.keep(); this.draw();
    };
    box.querySelector('#wgWalkSave').onclick=()=>this.fromSave();
    box.querySelector('#wgWalkLev').onclick=()=>this.setLevitate(!s.levOn);
    box.querySelector('#wgWalkCol').onclick=()=>{ s.collide=!s.collide; this.keep(); this.draw(); };
  },
  /** The speeds line again, without rebuilding the sliders under the pointer. */
  hint(){ clearTimeout(this._hintT); this._hintT=setTimeout(()=>this.draw(), 400); },

  /** The stats from a save (OpenMW or Morrowind `.ess`): the one at `path`, else one picked. */
  async fromSave(path){
    let p=path;
    if(!p){ try{ p=await Engine.pick('open',{filters:[{name:'Saves (OpenMW, Morrowind)', extensions:['omwsave','ess']}]}); }catch(_){ return; } }
    if(!p) return;
    try{
      let r=await Engine.call('walk_player_from_save',{path:String(p)});
      if(typeof r==='string') r=JSON.parse(r);
      const s=this.st;
      s.speed=Math.round(r.attributes[4]*100)/100;
      s.athletics=Math.round(r.skills[8]*100)/100;
      s.acrobatics=Math.round(r.skills[20]*100)/100;
      const f=r.fatigue||[1,1]; s.fatigue=f[1]>0? Math.round(Math.max(0, Math.min(1, f[0]/f[1]))*100) : 100;
      this.keep(); this.draw();
      toast((r.name||'The player')+': Speed '+s.speed+', Athletics '+s.athletics+', Acrobatics '+s.acrobatics,'ok',4000);
      return r;   // {name, skills: [27], attributes: [8], fatigue}: Play's start form takes them all
    }catch(e){ toast(String(e.message||e),'err',6000); }
  },
};
