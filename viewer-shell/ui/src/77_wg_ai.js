/* =====================================================================================
   Wraithguard: the Preview's actors' AI, the routes and the motion (Static, 2026-11-18:
   "AI ... I feel the scripts will want that too").

   The packages themselves are the scripts' layer's (73_wg_scripts.js `ai`, `actorsFrame`):
   MWScript's AiWander, AiTravel, AiFollow, AiEscort and AiActivate, StartCombat, and OpenMW
   Lua's I.AI through 74_wg_lua.js. This is what carries them out the way the game does:

   - routes over OpenMW's navmesh when one has been chosen (the viewer's navmesh overlay,
     `wg.navDb`): A* over its polygons, through the middles of the edges they share - OpenMW's
     own actors walk it; else over the loaded cells' pathgrids (the `pathgrid` command, the
     points Morrowind's AI walks): A* from the grid point nearest the actor to the one nearest
     where it is going, the exterior cells' grids joined where their points meet across a
     border. With neither, a straight line;
   - the record's own pace, the exe's (cs-ghidra/archive/r9.md section 1): walk from its Speed by
     fMinWalkSpeed ... fMaxWalkSpeed (a creature's fMinWalkSpeedCreature ...), run and swim from
     its Athletics (`speeds`); it moves at that pace, the walk or run animation is played at the
     rate that matches it (`playRate`, the game's rate with the clip's speed as its reference:
     cs-ghidra/archive/r44_anim.md 1e), not the other way round;
   - greetings (Morrowind.exe, viewer-shell/cs-ghidra/archive/r8.md): only the player; within Hello x
     iGreetDistanceMultiplier units (3D, no disposition), armed once and again only past twice
     that; the actor turns to the player for iGreetDuration seconds, cancelled past
     fGreetDistanceReset; not for a follow, escort or activate package. Its "Hello" Voice line
     is picked as the exe does (cs-ghidra/archive/r9.md section 2, `helloPick`: the first INFO of the topic, in its
     order, whose filters pass) and played (`hello`, hook `onHello`);
   - fleeing: the exe's flee score against its fight score (`fleeScore`, `fightScore`), at 100
     it runs - to a random pathgrid node, else straight away - until fFleeDistance from its foe;
   - fight start: `fightScore` / `fightStarts` (Fight, the distance and, for an NPC, its
     disposition), at 100 within 7168 units; flee wins when its score is higher; the look once a
     second (`look`, cs-ghidra/archive/r42_fight.md 1): joining an ally's fight, the guards' rule, the Fight
     score against the player's side, the bounty confront and stepping away from a fight within 640;
   - room: a moving actor keeps out of another's;
   - wander: a grid point within the package's distance of where it began, walked to; there,
     each frame while no idle plays (the game has no AI tick: cs-ghidra/archive/r52_anim.md 4), each
     of the 8 idle slots rolls rand%100 against int(fIdleChanceMultiplier x its chance), the
     highest roll below its threshold winning (`pickIdle`, `wanderTick`), else it walks on; the group played is the game's for its
     state (`chooseIdle`: crossbow, sneak, swim, spell, an actor outdoors in wind over fStromWindSpeed IdleStorm, then the idle or the weapon's
     stance);
   - the walk: `WalkForward` (`RunForward` when it runs) on the actor's mesh while it moves,
     its idle when it stops (73_wg_scripts.js `playAnim`, `by: 'AI'`). A group a script plays
     on it wins: the AI's walk stands aside until it ends.

   The actors still step rather than glide (the scene is rebuilt a few times a second; TODO,
   The viewer). Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
/** The AI's game settings with Morrowind.exe's own defaults (viewer-shell/cs-ghidra/archive/r8.md, the
 *  exe's GMST table read in Ghidra); the load order's replace them (`game_settings`' `ai`; the
 *  ESM may override some of these, r8 did not verify which). */
const AI_GMSTS={
  iGreetDistanceMultiplier:10, iGreetDuration:3, fGreetDistanceReset:512,
  fAIFleeFleeMult:1.0, fAIFleeHealthMult:10.0, fFleeDistance:3000,
  iFightDistanceBase:20, fFightDistanceMultiplier:0.005, fFightDispMult:1.0,
  fIdleChanceMultiplier:1.0,
  // Movement (cs-ghidra/archive/r9.md section 1): the exe's defaults; Morrowind.esm sets its own.
  fMinWalkSpeed:150, fMaxWalkSpeed:300, fMinWalkSpeedCreature:5, fMaxWalkSpeedCreature:300,
  fEncumberedMoveEffect:0.75, fBaseRunMultiplier:1.5, fAthleticsRunBonus:1.5,
  fSwimRunBase:0.5, fSwimRunAthleticsMult:0.1,
  // An NPC's sneak (its walk, and so its run and swim, times this) and the fly pace's range (cs-ghidra/archive/r9.md 1: 0x4af, 0x3cf, 0x3d0).
  fSneakSpeedMultiplier:0.5, fMinFlySpeed:5, fMaxFlySpeed:300,
  // The sneak roll (cs-ghidra/archive/r50_stealth.md 1, `sneakNoticed`) and the fall distance `canReach` stands within: the exe's own defaults.
  fSneakDistanceBase:0.5, fSneakDistanceMultiplier:0.0005, fSneakViewMult:1.5, fSneakNoViewMult:0.5, fSneakSkillMult:1, fSneakBootMult:-0.5, fFallDamageDistanceMin:300,
  // Play's player in a fight (95_wg_play_fight.js): the critical strike, the difficulty, the reach's cone.
  fCombatCriticalStrikeMult:4, fDifficultyMult:5, fCombatAngleXY:60, fCombatAngleZ:60,
  // cs-ghidra/archive/r16.md: capacity is fEncumbranceStrMult x Strength; iWereWolfFightMod adds to an NPC's fight score against a werewolf.
  fEncumbranceStrMult:5, iWereWolfFightMod:100,
  // A low-level NPC's flee from a werewolf (cs-ghidra/archive/r16.md 1c, cs-ghidra/archive/r42_fight.md 2.1) and the bounty confront (cs-ghidra/archive/r42_fight.md 1.2).
  iWereWolfFleeMod:100, iWereWolfLevelToAttack:20, iCrimeThreshold:100, iCrimeThresholdMultiplier:10,
  // A werewolf's run plays faster by this (the animation rate only, cs-ghidra/archive/r9.md 1; the Preview has no werewolf actors yet).
  fWereWolfRunMult:1.5,
  // Head tracking's range and its factor indoors, and how deep an actor stands to swim (cs-ghidra/archive/r9.md; the unpatched exe's
  // defaults, checked in /Morrowind.Original.exe's GMST table, cs-ghidra/archive/r36.md).
  fMaxHeadTrackDistance:400, fInteriorHeadTrackMult:0.5, fSwimHeightScale:0.9,
  // A fight (92_wg_combat.js `g`; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md): the unpatched exe's defaults.
  fFatigueBase:1, fFatigueMult:1, fCombatKODamageMult:2, fCombatArmorMinMult:0.25, fHandtoHandHealthPer:0.1, fFatigueAttackBase:1, fFatigueAttackMult:1, fWeaponFatigueMult:0.2, fKnockDownMult:0.5, iKnockDownOddsBase:25, iKnockDownOddsMult:25, fCombatDistance:128, fHandToHandReach:0.7, fCombatDelayNPC:0.1, fCombatDelayCreature:0.1, fSwingBlockBase:0.5, fSwingBlockMult:0.5, iBlockMinChance:5, iBlockMaxChance:50, fFatigueBlockBase:1, fFatigueBlockMult:1, fWeaponFatigueBlockMult:0.2, fFatigueReturnBase:1.5, fFatigueReturnMult:1, fEndFatigueMult:0.01,
  // The rest a fight reads (92_wg_combat.js `GS`, the exe's defaults): wear, shots, casts, the choice of an attack, recharging.
  fWeaponDamageMult:0.1, fProjectileMinSpeed:400, fProjectileMaxSpeed:1000, fThrownWeaponMinSpeed:100, fThrownWeaponMaxSpeed:500,
  fProjectileThrownStoreChance:75, fAIMagicSpellMult:3, fAIRangeMagicSpellMult:5, fAIMeleeArmorMult:1, fAIMeleeWeaponMult:2, fAIRangeMeleeWeaponMult:5,
  fEffectCostMult:0.5, fFatigueSpellBase:1, fFatigueSpellMult:1, fTargetSpellMaxSpeed:1000, fCombatInvisoMult:0.2, fElementalShieldMult:0.1,
  fMagicItemRechargePerSecond:0.00277777, fFatigueRunBase:1.5, fFatigueRunMult:1.5,
  // The storm idle's wind (cs-ghidra/archive/r74_todo_guesses.md 5; the game's own spelling; the exe's default, editcore/data/gmst_names.txt).
  fStromWindSpeed:0.7,
  // How much that wind speeds or slows a walk (`stormWalk`, cs-ghidra/archive/r74_todo_guesses.md 4.4; the exe's default).
  fStromWalkMult:0.2,
};
/** The crime code's game settings with Morrowind.exe's own defaults (cs-ghidra/archive/r48_crimes.md 6, read from the exe's GMST
 *  table: `crimeWitnessed` 0x530fb0, `updateBounty` 0x55be50, `checkAlarmRadius` 0x5704b0). Kept apart from `AI_GMSTS`
 *  for their readers (`gs.crime`); the engine sends both (commands.rs `AI_GMSTS`), a setting the load order has in place
 *  of the default here. fAlarmRadius is the masters' shipped 2000 (cs-ghidra/archive/r85_data_rows.md 7), what a load order
 *  with no setting of its own still has from Morrowind.esm. */
const CRIME_GMSTS={
  fAlarmRadius:2000, iCrimeKilling:1000, iCrimeAttack:40, iCrimePickPocket:25, iCrimeTresspass:5, fCrimeStealing:1, iWereWolfBounty:10000,
  iDispAttackMod:-20, fDispAttacking:-10, fDispStealing:-0.1, fDispPickPocketMod:-25, iDispTresspass:-20, iDispKilling:-50,
  iFightAttack:100, iFightAttacking:50, fFightStealing:0.1, iFightPickpocket:25, iFightTrespass:25, iFightKilling:50
};
const WgAI={
  grid:null,            // {pts:[[x,y,z]], adj:[[i...]]} over the loaded cells, or null
  _for:'', _busy:null, _busyFor:'',
  /** What an actor's model has no group for (`model|group`), so the walk is not asked again. */
  lacks:new Set(),
  /** Two exterior grids' points this close across a border are one path. */
  JOIN:384,
  /** The navmesh as a graph, when one was chosen and read: {polys:[{v, c}], adj:[[[j, mid]...]]}. */
  nav:null, _navFor:'',
  /** The game's settings the walk and the AI are worked out by (`game_settings`): `ai` starts as
   *  the exe's defaults (`AI_GMSTS`) and takes the load order's where it sets them. (`game_settings`'
   *  `move` is the first-person body's, OpenMW's: 71_wg_walk.js.) */
  gs:{ai:Object.assign({}, AI_GMSTS), crime:Object.assign({}, CRIME_GMSTS)},
  _gsRead:false,
  /** Why the last Hello voice did not play (empty when it did). */
  helloNote:'',
  /** How far apart two actors keep. The Preview's own number: the exe has no such constant (it
   *  measures with the actors' bounding boxes; cs-ghidra/archive/r16.md 1d), so do not call it the game's. */
  ROOM:56,
  /** Two actors head on (`room`; cs-ghidra/archive/r74_todo_guesses.md 4.3, H, 0x5511d0): the step's way and the contact normal
   *  meeting at a dot under `HEAD_ON` (-0.7), the normal is turned by `HEAD_TURN` (a quarter) of its perpendicular, always
   *  the same way round, so they pass; `KEEP` (0.99) of the way to the contact is kept. */
  HEAD_ON:-0.7, HEAD_TURN:0.25, KEEP:0.99,
  /** How far an actor notices another to fight (FUN_00530750). */
  FIGHT_RANGE:7168,
  /** How far a fleeing actor runs from its foe before it stops (fFleeDistance). */
  get FLEE(){ return this.gs.ai.fFleeDistance; },
  /** Called with the actor when its greeting starts: plays its "Hello" Voice line (`hello`).
   *  Replaceable (a test, a script layer); null plays nothing. */
  onHello(A){ return WgAI.hello(A); },

  /** The loaded cells' pathgrids as one graph, read when the cells change. */
  async load(){
    const cells=(App._scene && App._scene.cells)||[];
    const specs=[...new Set(cells.map(c=>CellKey.spec(c)).filter(Boolean))];
    const key=specs.join('|');
    if(key===this._for) return this.grid;
    if(this._busy && this._busyFor===key) return this._busy;
    this._busyFor=key;
    this._busy=(async()=>{
      let grids=[];
      try{
        /* WGTB (`pathgrid`, commands.rs): `grids` [spec, from], `points` [grid, x, y, z] in
           world units, `edges` [grid, a, b]. */
        const tb=unpackTables(await Engine.bytes('pathgrid',{cells:specs}));
        grids=(tb.grids||[]).map(([spec])=>({spec, points:[], edges:[]}));
        for(const [g,x,y,z] of tb.points||[]) if(grids[g]) grids[g].points.push([+x, +y, +z]);
        for(const [g,a,b] of tb.edges||[]) if(grids[g]) grids[g].edges.push([a|0, b|0]);
      }catch(_){ grids=[]; }
      this.grid=this.build(grids);
      await this.loadNav(specs, key);
      if(!this._gsRead){
        this._gsRead=true;
        try{ this.takeSettings(await Engine.call('game_settings')); }catch(_){ }
      }
      this._for=key; this._busy=null;
      return this.grid;
    })();
    return this._busy;
  },
  /** `game_settings`' `ai` over the exe's defaults: a setting the load order has replaces the default (the AI's
   *  in `gs.ai`, the crimes' in `gs.crime`); one it lacks comes as null and keeps it. */
  takeSettings(g){
    for(const [k, v] of Object.entries((g&&g.ai)||{})){
      if(v==null) continue;
      if(k in this.gs.ai) this.gs.ai[k]=+v; else if(k in this.gs.crime) this.gs.crime[k]=+v;
    }
  },
  /** OpenMW's navmesh for the loaded cells, when one has been chosen (the navmesh overlay's
   *  `wg.navDb`), as a graph of polygons for the agent nearest an actor's size. */
  async loadNav(specs, key){
    let db=''; try{ db=localStorage.getItem('wg.navDb')||''; }catch(_){ }
    if(!db || typeof WgTools!=='object' || !WgTools.readNav){ this.nav=null; return; }
    if(this._navFor===db+'|'+key) return;
    try{
      const d=WgTools.readNav(await Engine.bytes('navmesh',{cells:specs, db}));
      this.nav=this.buildNav(d.polys, this.agentOf(d.agents));
    }catch(_){ this.nav=null; }
    this._navFor=db+'|'+key;
  },
  /** The agent an actor walks as: the one nearest OpenMW's default half extents. */
  agentOf(agents){
    let best=0, bd=Infinity;
    (agents||[]).forEach((a, i)=>{ const h=a.h||[0,0,0], d=Math.abs(h[0]-29.27)+Math.abs(h[1]-28.48)+Math.abs(h[2]-66.5); if(d<bd){ bd=d; best=i; } });
    return best;
  },
  /** The agent's polygons, each with its middle, joined where two share an edge (the edge's
   *  middle the point to walk through). Null with none. */
  buildNav(polys, agent){
    const P=[], adj=[], edges=new Map();
    const vk=(v, i)=>Math.round(v[i*3])+','+Math.round(v[i*3+1])+','+Math.round(v[i*3+2]);
    for(const p of polys||[]){
      if(p.a!==agent) continue;
      const v=p.v, n=v.length/3|0; if(n<3) continue;
      const c=[0,0,0]; for(let i=0;i<n;i++){ c[0]+=v[i*3]; c[1]+=v[i*3+1]; c[2]+=v[i*3+2]; }
      c[0]/=n; c[1]/=n; c[2]/=n;
      const id=P.length; P.push({v, c}); adj.push([]);
      for(let i=0;i<n;i++){
        const j=(i+1)%n, a=vk(v, i), b=vk(v, j), k=a<b? a+'|'+b : b+'|'+a;
        const e0=[v[i*3], v[i*3+1], v[i*3+2]], e1=[v[j*3], v[j*3+1], v[j*3+2]];
        const mid=[(e0[0]+e1[0])/2, (e0[1]+e1[1])/2, (e0[2]+e1[2])/2];
        const was=edges.get(k);
        if(was==null) edges.set(k, {id, mid});
        else if(was.id!==id){ adj[id].push([was.id, mid, e0, e1]); adj[was.id].push([id, mid, e0, e1]); }
      }
    }
    return P.length? {polys:P, adj} : null;
  },
  /** The navmesh polygon a point stands on (the nearest one below or above it among those
   *  whose outline holds it), else the one whose middle is nearest. */
  navAt(p){
    const N=this.nav; if(!N) return -1;
    let best=-1, bz=Infinity;
    N.polys.forEach((q, i)=>{
      const v=q.v, n=v.length/3|0;
      let inside=false;
      for(let a=0, b=n-1; a<n; b=a++){
        const xa=v[a*3], ya=v[a*3+1], xb=v[b*3], yb=v[b*3+1];
        if(((ya>p[1])!==(yb>p[1])) && (p[0]<(xb-xa)*(p[1]-ya)/(yb-ya)+xa)) inside=!inside;
      }
      if(inside){ const dz=Math.abs(q.c[2]-p[2]); if(dz<bz && dz<256){ bz=dz; best=i; } }
    });
    if(best>=0) return best;
    let bd=Infinity;
    N.polys.forEach((q, i)=>{ const d=Math.hypot(q.c[0]-p[0], q.c[1]-p[1], 2*(q.c[2]-p[2])); if(d<bd){ bd=d; best=i; } });
    return best;
  },
  /** A route over the navmesh: the middles of the edges crossed, then `to`. Null when the
   *  navmesh does not join the two (the pathgrid is tried then). */
  routeNav(from, to){
    const N=this.nav; if(!N) return null;
    const a=this.navAt(from), b=this.navAt(to);
    if(a<0 || b<0) return null;
    if(a===b) return [to.slice()];
    const C=i=>N.polys[i].c, h=i=>Math.hypot(C(i)[0]-C(b)[0], C(i)[1]-C(b)[1], C(i)[2]-C(b)[2]);
    const g=new Map([[a,0]]), came=new Map(), shut=new Set(), open=[[h(a), a]];
    while(open.length){
      let m=0; for(let i=1;i<open.length;i++) if(open[i][0]<open[m][0]) m=i;
      const [, i]=open.splice(m, 1)[0];
      if(i===b) break;
      if(shut.has(i)) continue;
      shut.add(i);
      for(const [j, mid, e0, e1] of N.adj[i]){
        if(shut.has(j)) continue;
        const c=g.get(i)+Math.hypot(C(i)[0]-mid[0], C(i)[1]-mid[1])+Math.hypot(mid[0]-C(j)[0], mid[1]-C(j)[1]);
        if(c<(g.has(j)? g.get(j) : Infinity)){ g.set(j, c); came.set(j, [i, mid, e0, e1]); open.push([c+h(j), j]); }
      }
    }
    if(!came.has(b)) return null;
    // The edges crossed, each as [left, right] seen walking from the one polygon into the next.
    const portals=[];
    for(let i=b; came.has(i); i=came.get(i)[0]){
      const [from_, , e0, e1]=came.get(i), dir=[C(i)[0]-C(from_)[0], C(i)[1]-C(from_)[1]];
      const side=dir[0]*(e0[1]-C(from_)[1])-dir[1]*(e0[0]-C(from_)[0]);
      portals.unshift(side>0? [e0, e1] : [e1, e0]);
    }
    return this.funnel(from, portals, to);
  },
  /** The shortest way through a row of portals ([left, right] each): the simple stupid
   *  funnel - the route turns only at a portal's corner, so it hugs the inside of a bend
   *  rather than zig-zagging through the edges' middles. Ends with `to`. */
  funnel(from, portals, to){
    const P=[[from, from], ...portals, [to, to]];
    const cross=(a, b, c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);   // > 0: c left of a->b
    const same=(a, b)=>Math.abs(a[0]-b[0])<1e-6 && Math.abs(a[1]-b[1])<1e-6;
    const out=[];
    let apex=from, left=P[0][0], right=P[0][1], ai=0, li=0, ri=0;
    for(let i=1;i<P.length;i++){
      const [l, r]=P[i];
      // The right side: narrower, or past the left (a turn at the left corner).
      if(cross(apex, right, r)>=0){
        if(same(apex, right) || cross(apex, left, r)<0){ right=r; ri=i; }
        else{ out.push(left.slice()); apex=left; ai=li; left=right=apex; li=ri=ai; i=ai; continue; }
      }
      // The left side, the same the other way.
      if(cross(apex, left, l)<=0){
        if(same(apex, left) || cross(apex, right, l)>0){ left=l; li=i; }
        else{ out.push(right.slice()); apex=right; ai=ri; left=right=apex; li=ri=ai; i=ai; continue; }
      }
    }
    out.push(to.slice());
    // A corner reached twice (the end portal is a point) is one corner.
    return out.filter((p, i)=>i===0 || !same(p, out[i-1]));
  },

  /* ---- pace, greetings, fleeing, room --------------------------------------------------- */

  /** An actor's pace in units a second, the exe's (cs-ghidra/archive/r9.md section 1, over `gs.ai`):
   *  - NPC walk = fMinWalkSpeed + (fMaxWalkSpeed - fMinWalkSpeed) x Speed/100, times
   *    (1 - fEncumberedMoveEffect x burden/capacity) when `move.burden` and `move.capacity` are
   *    known (capacity may be given as `move.strength`: fEncumbranceStrMult x Strength; the Preview
   *    has no item weights, so `encumbrance` derives the burden when the caller has them), then
   *    times the race's weight for its sex, `move.weight` (RADT; unknown: 1). The unpatched game's walk
   *    has no race term, but it draws the body scaled by that weight and the steps carry with it, so a
   *    heavier race covers more ground (the Morrowind Code Patch's fix 73 divides by the weight to cancel
   *    that, which is what cs-ghidra/archive/r16.md 2 read in a patched exe; cs-ghidra/archive/r33.md);
   *  - creature walk = fMinWalkSpeedCreature + (fMaxWalkSpeedCreature - fMinWalkSpeedCreature) x Speed/100
   *    (no race weight);
   *  - run = (fBaseRunMultiplier + fAthleticsRunBonus x Athletics/100) x walk (a creature has no Athletics: 0);
   *  - an NPC that sneaks (`A.sneak`; the movement flag's bit 10): its walk x fSneakSpeedMultiplier, and so its run and
   *    swim too (cs-ghidra/archive/r9.md 1: the run and swim are worked from that walk). Nothing in the Preview sets `sneak` yet (its
   *    actors do not sneak: ForceSneak is not run), so it is there for a layer that does;
   *  - swim = (fSwimRunBase + fSwimRunAthleticsMult x Athletics/100) x the walk (`swimWalk`) or the run (`swimRun`),
   *    x (1 + Swift Swim/100) (`effect`: the actor's Swift Swim magnitude, 0x5270b0);
   *  - fly (`fly`, FUN_005271f0) = (fMaxFlySpeed - fMinFlySpeed) x (Speed/100 + Levitate/100) + fMinFlySpeed, x the
   *    same encumbrance factor (a creature's too); the one pace of an actor that flies (`flying`: a creature with the
   *    Flies flag, or Levitate on it), run or not, ahead of the swim (the dispatcher 0x53e1a0's order).
   *  An NPC or creature whose burden is above its capacity (strictly) does not move (cs-ghidra/archive/r16.md 1e):
   *  every pace is 1 and `stopped` is true. Each pace is at least 1, so a pace is never a divisor of 0. */
  speeds(A){
    const g=this.gs.ai, m=(A && A.move)||{speed:50, athletics:30, creature:false};
    const sp=Math.max(0, +m.speed||0), cr=!!m.creature, ath=cr? 0 : Math.max(0, +m.athletics||0);
    const one=v=>Math.max(1, v), enc=this.encumbrance(m);
    if(enc.stopped) return {walk:1, run:1, swimWalk:1, swimRun:1, fly:1, stopped:true};
    let walk=cr? g.fMinWalkSpeedCreature+0.01*sp*(g.fMaxWalkSpeedCreature-g.fMinWalkSpeedCreature)
              : g.fMinWalkSpeed+0.01*sp*(g.fMaxWalkSpeed-g.fMinWalkSpeed);
    const encF=enc.known && enc.capacity>0? Math.max(0, 1-g.fEncumberedMoveEffect*enc.burden/enc.capacity) : 1;
    if(!cr) walk*=encF;
    if(!cr && A && A.sneak) walk*=g.fSneakSpeedMultiplier;
    // The Code Patch's fix 73, when the Preview has it switched on: no race term.
    if(!cr && +m.weight>0 && !(typeof WgCodePatch==='object' && WgCodePatch.on(73))) walk*=+m.weight;
    const run=(g.fBaseRunMultiplier+g.fAthleticsRunBonus*0.01*ath)*walk;
    const sw=(g.fSwimRunBase+g.fSwimRunAthleticsMult*0.01*ath)*(1+0.01*Math.max(0, this.effect(A, 'swiftSwim')));
    const lev=this.effect(A, 'levitate');
    const fly=encF*((g.fMaxFlySpeed-g.fMinFlySpeed)*(0.01*sp+(lev>0? 0.01*lev : 0))+g.fMinFlySpeed);
    return {walk:one(walk), run:one(run), swimWalk:one(sw*walk), swimRun:one(sw*run), fly:one(fly), stopped:false};
  },
  /** 93_wg_magic.js's `WgMagic` when the page has it (the player's and actors' active effects), else null: then the
   *  Preview's switches (`playerInvisible`, `playerChameleon`) and the actor's own fields stand in. */
  magic(){ return typeof WgMagic!=='undefined' && WgMagic? WgMagic : null; },
  /** An effect's magnitude on an actor (`name`: WgMagic's, as 'swiftSwim', 'levitate'): `WgMagic.mag` when the page has
   *  it, or the actor's own field of that name, the larger; 0 when neither knows it. */
  effect(A, name){
    if(!A) return 0;
    const M=this.magic();
    let v=+A[name]||0;
    if(M && typeof M.mag==='function'){ try{ v=Math.max(v, +M.mag(A, name)||0); }catch(_){ } }
    return v;
  },
  /** Whether an actor moves at its fly pace (the movement flag's bit 13, cs-ghidra/archive/r9.md 1): a creature with the Flies flag
   *  (`flies`, from its record) or one with Levitate on it (`effect`). */
  flying(A){ return !!(A && (A.flies || this.effect(A, 'levitate')>0)); },
  /** An actor's burden against its capacity (cs-ghidra/archive/r16.md 4, cs-ghidra/archive/r27.md 5): capacity = `move.capacity`, else
   *  fEncumbranceStrMult x its current Strength: `move.strength` (the record's) plus `move.strengthMod`
   *  (Fortify less Drain Strength from its abilities), not below 0; burden = `move.burden`, else the sum of
   *  weight x |count| over `move.items` (a Map or [[id, count]]) by `move.itemWeight(id)`, plus
   *  `move.burdenMod` (Burden less Feather from its abilities), not below 0. `known` when both are;
   *  `stopped` when burden is above capacity (equal still moves; a Strength drained to 0 carries nothing). */
  encumbrance(m){
    const g=this.gs.ai; m=m||{};
    const base=+m.strength>0? +m.strength : 0, str=base>0? Math.max(0, base+(+m.strengthMod||0)) : 0;
    const capacity=+m.capacity>0? +m.capacity : g.fEncumbranceStrMult*str;
    let burden=(m.burden!=null && +m.burden>=0)? +m.burden : NaN;
    if(isNaN(burden) && m.items && typeof m.itemWeight==='function'){
      burden=0; for(const [id, n] of (m.items instanceof Map? m.items.entries() : m.items)) burden+=(+m.itemWeight(id)||0)*Math.abs(+n||0);
    }
    if(burden>=0) burden=Math.max(0, burden+(+m.burdenMod||0));
    const known=(capacity>0 || (base>0 && !(+m.capacity>0))) && burden>=0;
    return {capacity, burden: burden>=0? burden : 0, known, stopped: known && burden>capacity};
  },
  swimming(A){
    const R=App.R, w=R && R.water; if(!w || !(w.z>-Infinity)) return false;
    const p=WgScripts.posOf(A.t);
    return w.z-p[2]>(+this.gs.ai.fSwimHeightScale||0.9)*128;
  },
  /** An NPC's disposition as the AI takes it (the fight score, the Hello filter; cs-ghidra/archive/r16.md 1a): `A.disp` when something
   *  set it, else its record's stored byte (every NPC record has one, the auto-calculated form too; clamped 0..100 as
   *  the loader does), read once through the engine's `lua_record` (`baseDisposition`) and null until it is in (no
   *  term). The game's own value adds the actor's running modifier and the player's terms (fDispRaceMod for a shared
   *  race, Personality, faction rank, bounty, disease, a drawn weapon: FUN_004da330), which need a player the Preview
   *  does not have. A creature has none: null. */
  dispOf(A){
    if(!A || A.tag!=='NPC_') return null;
    if(A.disp!=null && A.disp!=='') return +A.disp;
    if(A.baseDisp!=null) return A.baseDisp;
    this.askDisp(A);
    return null;
  },
  askDisp(A){
    if(A._dispAsked || !A.id || typeof Engine!=='object' || !Engine.call) return A._dispRead||null;
    A._dispAsked=true;
    try{
      A._dispRead=Promise.resolve(Engine.call('lua_record', {tag:'NPC_', id:A.id})).then(r=>{
        const d=r && Number(r.baseDisposition);
        if(!r || !isFinite(d)) return;
        A.baseDisp=Math.max(0, Math.min(100, d<0? d+256 : d));
        // ModDisposition results that ran before the byte was in (95_wg_play_talk.js), now on top of it.
        if(A.dispAdd){ if(A.disp==null || A.disp==='') A.disp=Math.max(0, Math.min(100, A.baseDisp+A.dispAdd)); delete A.dispAdd; }
      }, ()=>{});
    }catch(_){ }
    return A._dispRead||null;
  },
  /** The exe's flee score (FUN_00538d60) against a foe `dist` away: 0 with no flee value, else
   *  iFightDistanceBase - fFightDistanceMultiplier x dist + the value, which is Flee itself from
   *  100 up, else fAIFleeFleeMult x Flee + (1 - health fraction) x fAIFleeHealthMult, or iWereWolfFleeMod
   *  for `wolf` (an NPC below iWereWolfLevelToAttack whose foe is a werewolf: cs-ghidra/archive/r42_fight.md 2.1, `wolfFlee`). (A fleer
   *  with Flee 0 drops the flee at once, 2.4 b: the callers test the stat.) */
  fleeScore(flee, hpFrac, dist, wolf){
    const g=this.gs.ai, f=+flee||0;
    const v=f>=100? f : wolf? g.iWereWolfFleeMod : g.fAIFleeFleeMult*f+(1-Math.min(1, Math.max(0, hpFrac)))*g.fAIFleeHealthMult;
    return v===0? 0 : g.iFightDistanceBase-g.fFightDistanceMultiplier*dist+v;
  },
  /** Whether the werewolf term replaces A's flee value against `foe` (cs-ghidra/archive/r42_fight.md 2.1): A is an NPC whose level is below
   *  iWereWolfLevelToAttack and the foe has the werewolf flag (+0x10 bit 10). The Preview's actors are never werewolves;
   *  the player has the flag when its werewolf form is on (`playerWerewolf`, the Scripts panel's test switch: the
   *  Preview has no transformation). */
  wolfFlee(A, foe){
    if(!A || A.tag!=='NPC_' || !foe || !(foe.player || foe.key==='player') || !this.playerWerewolf) return false;
    const lvl=+A.level || (A.fight && +A.fight.level) || 1;
    return lvl<this.gs.ai.iWereWolfLevelToAttack;
  },
  /** The exe's fight score against a target `dist` away (FUN_00530a20, cs-ghidra/archive/r16.md 1c): Fight, plus
   *  iWereWolfFightMod for an NPC against a werewolf, plus the distance term when that is above 0
   *  (the distance less the vertical separation for a flying or swimming actor), plus
   *  fFightDispMult x (50 - disposition) for an NPC (`disp`: the live disposition, else its base;
   *  unknown is 50, no term). Attacks at 100 (`fightStarts`).
   *  `x` (all optional, all off unless a caller knows them; `fightExtras` makes it):
   *  `invisible` (the target's Invisibility, nonzero) or `chameleon` (its Chameleon, above 74): 0 at once, before the guard
   *  rule (cs-ghidra/archive/r27.md 6; the exe's early 100s for an enemy already listed are not modeled, so nothing comes before it);
   *  the guard rule (cs-ghidra/archive/r42_fight.md 1.3 rule 4): `guard` (the actor's class id is "guard") against a target in combat
   *  (`fighting`, its flag bit 16) that is a werewolf (`werewolf`: the player a known werewolf, the Global
   *  `PCKnownWerewolf` nonzero) or a lone aggressor creature (`aggressor`: its group's alert state 1 and a group of one):
   *  100 at once; `werewolf` alone: the fight mod for an NPC; `vertical` (the height between the
   *  two, for a flying or swimming actor).
   *  `pursuit` (the guard's fourth branch, cs-ghidra/archive/r48_guards.md 2: the player in combat with a bounty whose arrest was settled,
   *  the "bounty suspended" byte, and the guard not itself arresting): 100 as well. */
  fightScore(fight, dist, disp, npc, x){
    const g=this.gs.ai, f=+fight||0; x=x||{};
    if(+x.invisible || +x.chameleon>74) return 0;
    if(npc && x.guard && x.fighting && (x.werewolf || x.aggressor || x.pursuit)) return 100;
    let v=f;
    if(npc && x.werewolf) v+=g.iWereWolfFightMod;
    let s=v;
    if(v>0) s+=g.iFightDistanceBase-g.fFightDistanceMultiplier*Math.max(0, dist-Math.abs(+x.vertical||0));
    if(npc) s+=g.fFightDispMult*(50-(disp==null? 50 : +disp));
    return s;
  },
  /** What `fightScore` is told about a target, for the actor `A` (`actorOf`'s state): `target` is
   *  `{player:true}` (the default) or another actor's state.
   *  - `guard`: A's class id is "guard" (`A.guard`, from the engine: its record's class, case-insensitive).
   *  - `fighting`: the target is in combat (`inCombat`: the player's own enemy list, 73_wg_scripts.js `pcFighting`).
   *  - Against the player: `werewolf` when the Global `PCKnownWerewolf` is nonzero (a known werewolf: that
   *    global, not the form flag), and the player's Invisibility and Chameleon (`playerStatus`).
   *  - Against a creature: `aggressor` when its group's alert state is 1 (it struck first: 73_wg_scripts.js `alertOf`)
   *    and its group is itself alone (cs-ghidra/archive/r42_fight.md 1.3 rule 4; cs-ghidra/archive/r16.md 1c read "its first enemy an NPC and fewer than
   *    2 enemies" there, r42 is the later reading and is followed). An actor's Invisibility and Chameleon (`hiddenFrom`).
   *  - `vertical`, when given. */
  fightExtras(A, target, vertical){
    const x={}, S=typeof WgScripts==='object'? WgScripts : null;
    if(A && A.guard) x.guard=true;
    if(vertical) x.vertical=vertical;
    if(!target || target.player || target.key==='player'){
      if(this.playerKnownWerewolf()) x.werewolf=true;
      const ps=this.playerStatus();
      if(ps.invisible) x.invisible=1;
      if(ps.chameleon>0) x.chameleon=ps.chameleon;
      if(S && this.inCombat(S, {key:'player'})) x.fighting=true;
      // The guard's crime-pursuit branch (0x530a20, cs-ghidra/archive/r48_guards.md 2): a bounty, the bounty-suspended byte set (an arrest
      // refused or its talk done), the guard not arresting itself (its flag bit 20, `_arrestBit`) and the character made.
      if(A && A.guard && !A._arrestBit && S && S.bounty && S.bounty()>0 && S.state && S.state.pcBountySuspended) x.pursuit=true;
    }else{
      if(this.inCombat(S, target)) x.fighting=true;
      if(target.key && this.hiddenFrom(target)) x.invisible=1;
      if(target.tag==='CREA' && S && S.alertOf && S.allies && target.t && S.alertOf(target.t)===1 && S.allies(target.t).length<2) x.aggressor=true;
    }
    return x;
  },
  /** Whether B (an actor's state, or `{key:'player'}`) is in combat as the scores test it (its flag bit 16): the player
   *  by its own enemy list (73_wg_scripts.js `pcFighting`), an actor by a target or an enemy list. */
  inCombat(S, B){
    if(!B) return false;
    if(B.player || B.key==='player') return !!(S && S.pcFighting && S.pcFighting());
    return !!(B.combat || (B.enemies && B.enemies.length));
  },

  /* ---- the look (cs-ghidra/archive/r42_fight.md 1: the scan 0x558bc0 and the reaction chooser 0x530750) ---- */
  /** What an actor not engaged does on its look, once a second (73_wg_scripts.js `actorStep`): {kind, T, score} or null.
   *  Candidates: the player, then every other living, enabled actor not in its ally group, within 7168 units, of a loaded
   *  cell and, indoors, of the player's own interior (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md). For each, in the game's order of
   *  assignment, avoid (`avoidScore`), fight (`fightFor`) and, against the player, the bounty confront (`alarmScore`); a
   *  score counts at 100 and at least the best so far, so the last such wins. Then it must see the target (the notice
   *  test's line of sight, then the sneak roll `sneakNoticed` when the target is the player). The greeting is the Preview's own
   *  step (`greet`). An actor in a fight or walking up to arrest the player (mode 9) does not look. */
  look(S, A){
    if(!S || !A || A.dead || A.combat || A._arrest) return null;
    const group=S.allies(A.t), mine=new Set(group), P=S.actorOf({player:true}, true), pcSide=S.allies({player:true}), lists={group, pcSide};
    const cands=[];
    if(P && !P.dead && !pcSide.includes(A)) cands.push({player:true});
    /* One past FIGHT_RANGE is passed over below whatever else it is, so it is left out here first, before its cell is asked
       (Static 2027-01-02, "hard to test at 5 fps"): the same candidates reach the scores, in the same order. */
    const me=S.posAt? S.posAt(A.t) : S.posOf(A.t), FR=this.FIGHT_RANGE;
    for(const B of S.actors.values()){
      if(B===A || B.key==='player' || !B.t || B.dead || mine.has(B) || (B.tag!=='NPC_' && B.tag!=='CREA')) continue;
      { const q=S.posAt? S.posAt(B.t) : S.posOf(B.t); if(!(Math.hypot(me[0]-q[0], me[1]-q[1], me[2]-q[2])<=FR)) continue; }
      if(B.t.key && S.disabled && S.disabled.has(B.t.key)) continue;
      // Only an actor of the loaded cells, the player's own interior indoors (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
      if(S.cellHere && !S.cellHere(B)) continue;
      cands.push(B.t);
    }
    let best=0, pick=null;
    const offer=(kind, T, sc)=>{ if(sc>=100 && sc>=best){ best=sc; pick={kind, T, score:sc}; } };
    for(const T of cands){
      const B=T.player? P : S.actorOf(T, true), d=S.dist(A.t, T);
      if(!B || !(d<=this.FIGHT_RANGE)) continue;
      offer('avoid', T, this.avoidScore(S, A, B, T, d));
      offer('fight', T, this.fightFor(S, A, B, T, d, lists));
      if(T.player) offer('confront', T, this.alarmScore(S, A));
    }
    if(!pick) return null;
    // What it picked it must be able to attack (`isTargetAttackable` with no sneak test, 0x5309d2), see (the same line of sight)
    // and, a player who sneaks or is hidden, notice: the sneak roll (`checkIfDetectedByActor`, 0x5309e9; cs-ghidra/archive/r50_stealth.md 1).
    if(typeof S.targetAttackable==='function' && !S.targetAttackable(A, pick.T, false)) return null;
    if(S.los && !S.los(A.t, pick.T)) return null;
    if(pick.T.player && !this.sneakNoticed(S, A, pick.T)) return null;
    return pick;
  },
  /** The fight's score against T (0x530a20 `MACT::aiActionFightWeighting`, cs-ghidra/archive/r42_fight.md 1.3), B its state: a hidden
   *  target 0; an ally of A's in combat with T in its enemy list: 100 (it joins, at any distance); the guard rule
   *  (`fightScore`); then only a target on the player's side (the player, its followers and escorts) is scored, by Fight,
   *  distance and disposition, and only with "fight on sight" on (`fightNear`), and not when its flee would win (the
   *  Preview's, as `startsFight`). `lists`: A's ally group and the player's side, when the caller has them. */
  /** `o.asked`: the score as a menu asks it (sActorInCombat, 95_wg_play_items.js `wouldAttack`): no flee veto and no
   *  sneak or sight test (cs-ghidra/archive/r95_would_attack_music_ripples_drain.md 1, r90_magic_and_player.md 3). */
  fightFor(S, A, B, T, d, lists, o){
    const asked=!!(o && o.asked);
    if(!asked && this.hiddenFrom(T.player? T : B)) return 0;
    const L=lists||{group:S.allies(A.t), pcSide:S.allies({player:true})};
    for(const M of L.group){
      if(M===A) continue;
      if(M.t && S.sameRef(M.t, T)) return 0;
      if(this.inCombat(S, M) && (M.enemies||[]).some(e=>S.sameRef(e, T))) return 100;
    }
    const npc=A.tag==='NPC_';
    let vertical=0;
    if(A.t && (A.flies || this.swimming(A))) vertical=S.posOf(A.t)[2]-S.posOf(T)[2];
    const x=this.fightExtras(A, T.player? null : B, vertical);
    if(npc && x.guard && x.fighting && (x.werewolf || x.aggressor || x.pursuit)) return 100;
    if(!T.player && !L.pcSide.includes(B)) return 0;
    if(!this.fightNear) return 0;
    const sc=this.fightScore((A.rates && A.rates[1])||0, d, this.dispOf(A), npc, x);
    return sc>=100 && (asked || !this.flees(A, d, x))? sc : 0;
  },
  /** The step-away score (0x531d70, `MACT::aiActionLookAtWeighting` in MWSE's IDA names; cs-ghidra/archive/r42_fight.md 1.4): 100 when A is
   *  not in combat and its idle flag (+0xc0, set as its own fight ended: 73_wg_scripts.js `combatEnd`) is clear, T is seen,
   *  in combat and within 640 units, and A is not in T's enemy list. Its idle flag is the exe's `persistedAIState` (+0xc0,
   *  cs-ghidra/archive/r48_guards.md 3); 0x564df0 is `AIPlanner::getActivePackage`, whose own veto is not modeled: an actor with an
   *  unfinished package that is not a Wander, or a Wander with no range as its only package, does not step away
   *  (`packageHolds`); the distance is under 640, not up to it. */
  avoidScore(S, A, B, T, d){
    if(A.combat || A._idleFlag || !(d<640)) return 0;
    if(this.packageHolds(A)) return 0;
    if(this.hiddenFrom(T.player? T : B) || !this.inCombat(S, T.player? T : B)) return 0;
    if((B.enemies||[]).some(e=>S.sameRef(e, A.t))) return 0;
    // 0x521b50 / 0x521b60: A in T's ally group, or in its enemy list (cs-ghidra/archive/r48_guards.md 3), either way no step away.
    if(!T.player && S.allies(T).includes(A)) return 0;
    return 100;
  },
  /** The package veto of the step away (0x564df0 `AIPlanner::getActivePackage`; cs-ghidra/archive/r48_guards.md 3, read from the disassembly of
   *  0x531d70): an active package that is not done and is anything but a Wander holds the actor; a Wander with no distance
   *  holds it only when it is the planner's one package. A finished or missing package does not. */
  packageHolds(A){
    const ai=A && A.ai; if(!ai || ai.done) return false;
    if(ai.kind!=='wander') return true;
    return !(ai.range>0) && !(A.packages && A.packages.length>1);
  },
  /** The bounty confront's score against the player (0x531870, `MACT::aiActionAlarmWeighting`; cs-ghidra/archive/r42_fight.md 1.2, corrected by
   *  cs-ghidra/archive/r48_guards.md 1): a GUARD only (the class id "guard": 0x52d770 is `MACT::isGuard`, not a package test) that is not
   *  knocked down or out, with Alarm, the player not knocked down, seen (Invisibility off, Chameleon under 75), a bounty at
   *  iCrimeThreshold or more (73_wg_scripts.js `bounty`) and the bounty not suspended (`pcBountySuspended`: the player's
   *  byte +0x668, cleared by a crime): Alarm + 0.1 x bounty, counted at 100. */
  alarmScore(S, A){
    if(!A || A.tag!=='NPC_' || !A.guard || A.down || A.out) return 0;
    const alarm=(A.rates && A.rates[3])||0, b=S && S.bounty? +S.bounty()||0 : 0;
    if(!alarm || this.playerUnseen() || !(b>=this.gs.ai.iCrimeThreshold)) return 0;
    if(S.state && S.state.pcBountySuspended) return 0;
    const sc=alarm+0.1*b;
    return sc>=100? sc : 0;
  },
  /** Whether the player is a known werewolf as the AI reads it (`GUESS_IsPlayerWerewolfState` 0x56dd20,
   *  `MACP::getIsKnownWerewolf` in MWSE's IDA names; cs-ghidra/archive/r27.md 4): the Global `PCKnownWerewolf` nonzero. */
  playerKnownWerewolf(){
    const S=typeof WgScripts==='object'? WgScripts : null;
    const k=S && S.state && S.state.globals && S.state.globals.get('pcknownwerewolf');
    return !!(k && +k.v!==0);
  },
  /** The player's werewolf form (its flag word's bit 10, cs-ghidra/archive/r42_fight.md 2.1-2.2): the Preview has no transformation, so a
   *  test switch in the Scripts panel's game state stands in. Kept in `wg.aiPlayerWerewolf`. */
  _pWolf:null,
  get playerWerewolf(){
    if(this._pWolf==null){ let v=''; try{ v=localStorage.getItem('wg.aiPlayerWerewolf')||''; }catch(_){ } this._pWolf=v==='1'; }
    return this._pWolf;
  },
  setPlayerWerewolf(on){
    this._pWolf=!!on;
    try{ localStorage.setItem('wg.aiPlayerWerewolf', on? '1' : '0'); }catch(_){ }
  },
  /** The player's Invisibility (on or off) and Chameleon (a percent): its active effects when 93_wg_magic.js is on
   *  the page (`WgMagic.invisible`, `WgMagic.chameleon` on WgScripts' actor 'player'), each joined with the Preview's
   *  test switches (`playerInvisible`, `playerChameleon`), so either makes it so. */
  playerStatus(){
    let invisible=!!this.playerInvisible, chameleon=+this.playerChameleon||0;
    const M=this.magic(), S=typeof WgScripts==='object'? WgScripts : null, P=M && S && S.actors && S.actors.get('player');
    if(P){
      try{ if(typeof M.invisible==='function' && M.invisible(P)) invisible=true; }catch(_){ }
      try{ if(typeof M.chameleon==='function') chameleon=Math.max(chameleon, +M.chameleon(P)||0); }catch(_){ }
    }
    return {invisible, chameleon};
  },
  /** Whether the player cannot be seen as the exe's tests have it (cs-ghidra/archive/r27.md 6): Invisibility nonzero or
   *  Chameleon above 74 (`playerStatus`). The greeting, the fight score and head tracking all stop. */
  playerUnseen(){ const s=this.playerStatus(); return s.invisible || s.chameleon>74; },
  /* The player's status for the tests (the Preview has no player effects): kept in `wg.aiPlayerInvisible` and
     `wg.aiPlayerChameleon`, set in the Scripts panel's game state. Chameleon is a percent, 0 to 100. */
  _pInvis:null, _pCham:null,
  get playerInvisible(){
    if(this._pInvis==null){ let v=''; try{ v=localStorage.getItem('wg.aiPlayerInvisible')||''; }catch(_){ } this._pInvis=v==='1'; }
    return this._pInvis;
  },
  setPlayerInvisible(on){
    this._pInvis=!!on;
    try{ localStorage.setItem('wg.aiPlayerInvisible', on? '1' : '0'); }catch(_){ }
  },
  get playerChameleon(){
    if(this._pCham==null){ let v=''; try{ v=localStorage.getItem('wg.aiPlayerChameleon')||''; }catch(_){ } this._pCham=Math.max(0, Math.min(100, Math.trunc(+v)||0)); }
    return this._pCham;
  },
  setPlayerChameleon(n){
    this._pCham=Math.max(0, Math.min(100, Math.trunc(+n)||0));
    try{ localStorage.setItem('wg.aiPlayerChameleon', String(this._pCham)); }catch(_){ }
  },
  /* The player's stealth for the sneak roll (the Preview has no player sheet): whether it sneaks (movement flag bit 10), its
     Sneak skill, Agility and Luck, the weight of its boots and its fatigue as a fraction of its most. Kept as JSON in
     `wg.aiPlayerStealth`, set in the Scripts panel's game state. Off by default: not sneaking, no boots and no Chameleon
     or Invisibility, the roll cannot beat anyone, so every look is noticed as before. */
  _pStealth:null,
  get playerStealth(){
    if(!this._pStealth){
      let o={}; try{ o=JSON.parse(localStorage.getItem('wg.aiPlayerStealth')||'{}')||{}; }catch(_){ o={}; }
      this._pStealth=this.stealthOf(o);
    }
    return this._pStealth;
  },
  /** A stealth record with every field a number in its range (what a stored or typed value may be anything). */
  stealthOf(o){
    o=o||{};
    const n=(v, d, lo, hi)=>{ v=Number(v); return o && isFinite(v) && v===v? Math.max(lo, Math.min(hi, v)) : d; };
    return {sneaking:!!o.sneaking, sneak:n(o.sneak, 50, 0, 1000), agility:n(o.agility, 50, 0, 1000), luck:n(o.luck, 50, 0, 1000), boots:n(o.boots, 0, 0, 1000), fatigue:n(o.fatigue, 1, 0, 1)};
  },
  setPlayerStealth(o){
    this._pStealth=this.stealthOf(Object.assign({}, this.playerStealth, o||{}));
    try{ localStorage.setItem('wg.aiPlayerStealth', JSON.stringify(this._pStealth)); }catch(_){ }
    return this._pStealth;
  },
  /** The sneak roll (`ProcessManager::detectSneak` 0x570600, cs-ghidra/archive/r50_stealth.md 1): whether `A` notices `T` once it sees it. Only
   *  the player is ever hidden (any other target: noticed). The player's term is
   *    fatigue term x (Sneak x fSneakSkillMult + 0.2 Agility + 0.1 Luck, only while it sneaks, + boots' weight x fSneakBootMult)
   *    x (fSneakDistanceBase + distance x fSneakDistanceMultiplier) + its Chameleon (+ 100 with Invisibility);
   *  the observer's is (its Sneak + 0.2 Agility + 0.1 Luck - its Blind) x its fatigue term x fSneakViewMult when the player is
   *  within 90 degrees of where it faces, else fSneakNoViewMult. The player is unnoticed when a roll of 0 to 99 is under
   *  the first less the second. The player sneaks when its switch (`playerStealth`) says so or Ctrl is held in the walking body.
   *  `roll`: that roll, for a test (else a random one). */
  sneakNoticed(S, A, T, roll){
    if(!T || !T.player || !S || !A) return true;
    const g=this.gs.ai, P=typeof WgPlay==='object' && WgPlay.on? WgPlay : null, ps=P? P.stealth(this.playerStealth) : this.playerStealth, st=this.playerStatus(),
      R=typeof App==='object'? App.R : null, sneaking=ps.sneaking || !!(R && R.walk && R._sneaking);
    const p=S.posOf(A.t), q=S.posOf(T), rot=S.rotOf? S.rotOf(A.t) : [0, 0, 0];
    const diff=Math.abs(S.angleTo? S.angleTo(+rot[2]||0, Math.atan2(q[0]-p[0], q[1]-p[1])) : 0)*180/Math.PI;
    const view=diff<90? +g.fSneakViewMult : +g.fSneakNoViewMult;
    const ft=(r)=>Math.max(0, (+g.fFatigueBase)-(+g.fFatigueMult)*(1-r));
    // A Sneak, Agility or Luck a Drain took below 0 is read as 0, the player's and the observer's (cs-ghidra/archive/r73_reading_list.md).
    const z=v=>Math.max(0, +v||0);
    const sk=(sneaking? z(ps.sneak)*(+g.fSneakSkillMult)+0.2*z(ps.agility)+0.1*z(ps.luck) : 0)+ps.boots*(+g.fSneakBootMult);
    const dist=Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]);
    const mine=ft(ps.fatigue)*sk*((+g.fSneakDistanceBase)+dist*(+g.fSneakDistanceMultiplier))+Math.trunc(st.chameleon||0)+(st.invisible? 100 : 0);
    const C=typeof WgCombat==='object'? WgCombat : null, stats=typeof S.statsOf==='function'? S.statsOf(A) : null;
    const sneak=stats? z(stats.skill[19]) : 0, agi=stats? z(stats.attr[3]) : 50, luck=stats? z(stats.attr[7]) : 50;
    const blind=C && C.resist? Math.trunc(+C.resist(A, 21)||0) : 0;
    const mx=A.max && +A.max[2], fr=mx>0? (+A.fp||0)/mx : 1;
    const theirs=(sneak+0.2*agi+0.1*luck-blind)*view*ft(fr);
    const r=roll!=null? roll : Math.floor(Math.random()*100);
    return !(r<mine-theirs);
  },
  /** Whether `A` can get to a point (`MACT::canReachPosition` 0x528630, cs-ghidra/archive/r50_stealth.md 2), as `targetAttackable` asks it: the
   *  game's last test is `canStandAtPosition`: a floor within fFallDamageDistanceMin under the point (the land's, or an object's
   *  surface). The earlier shortcuts (an actor on a path package, one fleeing) are the Preview's own walk, taken as reaching.
   *  A point on the actor, or with no floor known: reachable. */
  canReach(S, A, T){
    if(!S || !T) return true;
    const q=S.posOf(T), p=S.posOf(A.t);
    if(Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1])+Math.abs(q[2]-p[2])===0) return true;
    if(typeof S.floorAt!=='function' || (T.player && !(typeof App==='object' && App.R && App.R.walk))) return true;   // the player's point is a floor's only in the walking body
    let z=null; try{ z=S.floorAt(q, null, 0); }catch(_){ z=null; }
    if(z==null || !isFinite(z)) return true;
    return q[2]-z<(+this.gs.ai.fFallDamageDistanceMin||300);
  },
  /** Whether an actor starts a fight: score at 100 and the other within 7168 units. */
  fightStarts(fight, dist, disp, npc, x){
    return dist<=this.FIGHT_RANGE && this.fightScore(fight, dist, disp, npc, x)>=100;
  },
  /** Whether the Preview's actors start a fight on their own by proximity (cs-ghidra/archive/r8.md 3): off unless
   *  asked (Scripts panel, "Game state"), because a mod that sets Fight high makes a town
   *  hostile the moment the camera walks in. Kept in `wg.aiFightNear`. */
  _fightNear:null,
  /** In Play it is the game's rule, always: the switch is the Preview's. */
  get fightNear(){
    if(typeof WgPlay==='object' && WgPlay && WgPlay.on) return true;
    if(this._fightNear==null){ let v=''; try{ v=localStorage.getItem('wg.aiFightNear')||''; }catch(_){ } this._fightNear=v==='1'; }
    return this._fightNear;
  },
  setFightNear(on){
    this._fightNear=!!on;
    try{ localStorage.setItem('wg.aiFightNear', on? '1' : '0'); }catch(_){ }
  },
  /* ---- head tracking (cs-ghidra/archive/r9.md section 3, Morrowind.exe FUN_0046f910) --------------------- */
  /** The exe's numbers: fMaxHeadTrackDistance (400; the load order's, `gs.ai`) times the target's scale over the
   *  actor's, times fInteriorHeadTrackMult (0.5) in a room not flagged to behave like an exterior;
   *  in front only; a target counts when |sin yaw| <= 0.7 or |sin pitch| <= 0.9; the turn is
   *  those sines clamped to 0.6 and 0.8, taken as radians (cs-ghidra/archive/r52_followups.md 7). `EYE`: how high an eye
   *  stands over the feet (scene units, times scale), standing in for the exe's bounding-box height. `RATE`: the
   *  game's ease, 0.2 of the way a tick at 15 ticks a second, so 3 a second of the way to the target; `SNAP`: under
   *  this the head is there (cs-ghidra/archive/r52_anim.md 5). */
  HEAD:{YAW_SIN:0.7, PITCH_SIN:0.9, YAW_CAP:0.6, PITCH_CAP:0.8, RATE:3, SNAP:0.01, EYE:116, BONE:'bip01 head'},
  /** Whether actors turn their heads to look at others. On by default; kept in `wg.aiHeadTrack`. */
  _headTrack:null,
  get headTrack(){
    if(this._headTrack==null){ let v=''; try{ v=localStorage.getItem('wg.aiHeadTrack')||''; }catch(_){ } this._headTrack=v!=='0'; }
    return this._headTrack;
  },
  setHeadTrack(on){
    this._headTrack=!!on;
    try{ localStorage.setItem('wg.aiHeadTrack', on? '1' : '0'); }catch(_){ }
  },
  /** Where `self` ({pos, yaw, scale}: feet, heading about z as the rotation has it, 0 facing +y)
   *  looks, among `others` ({pos, scale, ...}): the nearest valid one wins. `indoors`: the cell is
   *  an interior without "behave like exterior". Returns {target, yaw, pitch, sinYaw, sinPitch,
   *  dist} (yaw positive to the actor's left, pitch positive up, radians: the sines clamped and used as the angles
   *  themselves, as the game's head does, r52_followups 7) or null. */
  headTarget(self, others, indoors){
    const H=this.HEAD, ss=self.scale||1;
    const fx=Math.sin(self.yaw), fy=Math.cos(self.yaw);
    const g=this.gs.ai, base=(+g.fMaxHeadTrackDistance||0)*(indoors? (+g.fInteriorHeadTrackMult||0) : 1);
    let best=null;
    for(const o of others){
      if(!o || o===self.ref) continue;
      const dx=o.pos[0]-self.pos[0], dy=o.pos[1]-self.pos[1], dz=o.pos[2]-self.pos[2];
      const dist=Math.hypot(dx, dy, dz);
      if(!(dist<=base*((o.scale||1)/ss))) continue;
      // The front half-plane only: the target is not behind the heading.
      if(fx*dx+fy*dy<0) continue;
      // Eye to eye.
      const ex=dx, ey=dy, ez=dz+(H.EYE*(o.scale||1)-H.EYE*ss);
      const h=Math.hypot(ex, ey), d3=Math.hypot(ex, ey, ez);
      const sy=h>1e-6? (ex*-fy+ey*fx)/h : 0;     // toward the actor's left: (-cos, sin) of the heading, i.e. (-fy, fx)
      const sp=d3>1e-6? ez/d3 : 0;
      if(!(Math.abs(sy)<=H.YAW_SIN || Math.abs(sp)<=H.PITCH_SIN)) continue;
      if(best && dist>=best.dist) continue;
      best={target:o, dist, sinYaw:sy, sinPitch:sp};
    }
    if(!best) return null;
    const cl=(v, m)=>Math.max(-m, Math.min(m, v));
    best.yaw=cl(best.sinYaw, H.YAW_CAP);
    best.pitch=cl(best.sinPitch, H.PITCH_CAP);
    return best;
  },
  /** One step of the head toward where it should be (`to`: {yaw, pitch}, or null: the game clears its targets to 0
   *  after each step, so a head with nothing to look at eases back ahead). The game's (cs-ghidra/archive/r52_anim.md 5): each
   *  angle moves 0.2 x ticks of the way, ticks being 15 / frames per second - 3 x dt, about 3 a second, the same at
   *  any frame rate - and is set to its target once it is within 0.01. */
  headEase(cur, to, dt){
    const H=this.HEAD, k=Math.min(1, H.RATE*Math.max(0, dt)), ty=to? to.yaw : 0, tp=to? to.pitch : 0;
    const one=(c, t)=>Math.abs(t-c)<H.SNAP? t : c+(t-c)*k;
    cur.yaw=one(cur.yaw, ty); cur.pitch=one(cur.pitch, tp);
    return cur;
  },
  /** Whether an actor takes part in head tracking, as the one looking or the one looked at (the caller 0x56f4d0, cs-ghidra/archive/r9.md 3,
   *  cs-ghidra/archive/r44_anim.md "Head tracking"): not dead or dying (state 0x12/0x13; the Preview's `dead`, `dying`), not disabled, able
   *  to act (CanActorAct 0x527580: fatigue at or above 0, not knocked down or out; cs-ghidra/archive/r39_backlog.md), and not
   *  paralysed (+0x348 at 1 or more: `paralyzed`, which nothing in the Preview sets yet). */
  headCan(B){
    if(!B || B.dead || B.dying) return false;
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(S && S.disabled && B.key && S.disabled.has(B.key)) return false;
    if(B.out || +B.down>0 || +B.fp<0) return false;
    return !(+B.paralyzed>=1);
  },
  /** Whether a target is hidden from the one looking (cs-ghidra/archive/r9.md 3: its Invisibility nonzero or its Chameleon at 75 or more,
   *  checked both ways): the player by `playerUnseen`, an actor by `WgMagic.unseen` when 93_wg_magic.js is on the page,
   *  or by `invisible` (nonzero) and `chameleon` (a percent) on its state. */
  hiddenFrom(B){
    if(!B) return true;
    if(B.player || B.key==='player') return this.playerUnseen();
    const M=this.magic();
    if(M && typeof M.unseen==='function'){ try{ if(M.unseen(B)) return true; }catch(_){ } }
    return !!+B.invisible || +B.chameleon>=75;
  },
  /** One frame of an actor's head (73_wg_scripts.js `actorsFrame`): the nearest other actor or the
   *  player (the camera) in range and in front, eased toward, written onto the actor's live batches
   *  (`R.setBoneTurn`). Only actors that can take part look or are looked at (`headCan`, `hiddenFrom`); one
   *  away from the camera, or fighting (the Preview's own rule), looks ahead. Eased the game's way (`headEase`), and
   *  held while a menu is up (MenuMode: the game does not ease then, r52_anim 5). The game turns the head's own
   *  rotation about its X by the angle held within 0.6, then about Z by the one within 0.8 (r52_followups 7; the
   *  order M); the Preview's turn (06_gl.js `setBoneTurn`) is the yaw about the node's up axis, then the pitch, put
   *  before the node's rotation, and is kept. */
  headFrame(A, dt){
    const S=WgScripts, R=App.R, L=App._liveRefs && App._liveRefs.get(A.key);
    if(!L || !R || typeof R.setBoneTurn!=='function' || !L.batches) return;
    const st=A._head||(A._head={yaw:0, pitch:0, no:new WeakSet()});
    let to=null;
    if(this.headTrack && this.headCan(A) && !A.combat && this.near(A)){
      const sc=App._scene, cells=(sc && sc.cells)||[];
      const indoors=typeof roomIndoors==='function'? roomIndoors(cells) : false;
      const scaleOf=t=>{ const m=S.moved.get(t.key), r=S.refOf(t); return (m && m.scale!=null? m.scale : (r && r.scale)) || 1; };
      const self={pos:S.posOf(A.t), yaw:S.rotOf(A.t)[2], scale:scaleOf(A.t), ref:null};
      /* `headTarget`'s own range and front tests asked first, so only one it could pick is asked the rest (Static
         2027-01-02, "hard to test at 5 fps": outdoors each actor near the camera tested every actor of the loaded cells,
         each with its cell, every frame). One it would pass over is not handed to it, so what it picks is as before. */
      const g=this.gs.ai, base=(+g.fMaxHeadTrackDistance||0)*(indoors? (+g.fInteriorHeadTrackMult||0) : 1);
      const fx=Math.sin(self.yaw), fy=Math.cos(self.yaw), ss=self.scale||1, at=S.posAt? t=>S.posAt(t) : t=>S.posOf(t);
      const others=[];
      for(const B of S.actors.values()){
        if(B===A || !B.t || B.key==='player') continue;
        const q=at(B.t), dx=q[0]-self.pos[0], dy=q[1]-self.pos[1], sc=scaleOf(B.t);
        if(!(Math.hypot(dx, dy, q[2]-self.pos[2])<=base*((sc||1)/ss)) || fx*dx+fy*dy<0) continue;
        if((S.isBody && !S.isBody(B)) || !this.headCan(B) || this.hiddenFrom(B)) continue;
        if(S.cellHere && !S.cellHere(B)) continue;   // one of a cell left behind is not there to look at (cs-ghidra/archive/r71_theft_and_stairs.md)
        others.push({pos:q.slice(), scale:sc, key:B.key});
      }
      if(!this.playerUnseen()) others.push({pos:S.posOf({player:true}), scale:1, key:'player'});
      to=this.headTarget(self, others, indoors);
    }
    if(!to && !st.yaw && !st.pitch) return;
    if(!(S.menuOpen && S.menuOpen())) this.headEase(st, to, dt);
    for(const b of L.batches){
      if(st.no.has(b)) continue;
      if(R.setBoneTurn(b, this.HEAD.BONE, st.yaw, st.pitch)===false && (st.yaw || st.pitch)) st.no.add(b);
    }
  },
  /** Whether an actor not yet fighting starts one against the player (the camera stands in for
   *  the player) as the exe's fight score has it (`fightStarts`: 100 within 7168 units). One
   *  whose flee score wins does not start. False with the setting off. */
  startsFight(A, d){
    if(!this.fightNear || !A || A.dead || A.combat || A.key==='player') return false;
    const fight=(A.rates && A.rates[1])||0, npc=A.tag==='NPC_';
    // A flying or swimming actor's vertical separation is taken off the distance (`fightScore`; cs-ghidra/archive/r16.md 1c): a creature with the Flies flag (`A.flies`, from its record) or one in deep water.
    let vertical=0;
    if(typeof WgScripts==='object' && A.t && (A.flies || this.swimming(A))){ const p=WgScripts.posOf(A.t), q=WgScripts.posOf({player:true}); vertical=p[2]-q[2]; }
    const x=this.fightExtras(A, null, vertical);
    if(!this.fightStarts(fight, d, this.dispOf(A), npc, x)) return false;
    return !this.flees(A, d, x);
  },
  /** Whether a fighter runs from a foe `dist` away: its flee score counts at 100 and wins when
   *  it is higher than its fight score (told `x`, as `fightScore` takes it, when given). */
  flees(A, dist, x){
    const flee=(A.rates && A.rates[2])||0, max=(A.max && A.max[0])||100;
    if(!flee || !(max>0)) return false;
    const fs=this.fleeScore(flee, Math.max(0, A.hp)/max, dist);
    if(fs<100) return false;
    return fs>this.fightScore((A.rates && A.rates[1])||0, dist, this.dispOf(A), A.tag==='NPC_', x);
  },
  /** Whether a fighter flees, decided with its mode (cs-ghidra/archive/r42_fight.md 2.2): the flee score counts at 100 and wins
   *  only above both its weapon's score and its best attack spell's (`C`: 92_wg_combat.js). Against `foe` (its target)
   *  the werewolf term may stand in for the value (`wolfFlee`). And a score strictly above 100 flees even when it does
   *  not win, while the player is a known werewolf (the Global `PCKnownWerewolf`, `playerKnownWerewolf`) and A is not a
   *  creature, or the player is in werewolf form (`playerWerewolf`): with any foe, as the branch reads. */
  fleeWins(A, dist, C, foe){
    const flee=(A.rates && A.rates[2])||0, max=(A.max && A.max[0])||100;
    if(!flee || !(max>0)) return false;
    const fs=this.fleeScore(flee, Math.max(0, A.hp)/max, dist, this.wolfFlee(A, foe));
    if(fs<100) return false;
    const sp=C.spellPick(A);
    if(fs>C.weaponScore(A) && fs>(sp? sp.score : 0)) return true;
    return fs>100 && ((this.playerKnownWerewolf() && A.tag!=='CREA') || this.playerWerewolf);
  },
  /** Where a fleeing actor runs first: a random pathgrid node (the exe takes rand % count of
   *  its cell's; here the loaded grid's within a cell's reach of it), or null with none. */
  fleeNode(p, rnd){
    const G=this.grid; if(!G) return null;
    const c=G.pts.filter(q=>Math.hypot(q[0]-p[0], q[1]-p[1])<=8192);
    return c.length? c[Math.floor((rnd? rnd() : Math.random())*c.length)].slice() : null;
  },
  /** With no node to run to: straight away from the foe, fFleeDistance off. */
  fleePoint(p, foe){
    let dx=p[0]-foe[0], dy=p[1]-foe[1], d=Math.hypot(dx, dy);
    if(d<1e-3){ dx=1; dy=0; d=1; }
    return [p[0]+dx/d*this.FLEE, p[1]+dy/d*this.FLEE, p[2]];
  },
  /** One turn of the exe's turn-to-point (FUN_005268f0): within 15 degrees the heading is set
   *  on the point, else it turns 15 degrees toward it. True once within 45 degrees. */
  turnTo(t, at){
    const S=WgScripts, p=S.posOf(t), r=S.rotOf(t), z=Math.atan2(at[0]-p[0], at[1]-p[1]);
    let e=z-r[2]; e=Math.atan2(Math.sin(e), Math.cos(e));
    const step=Math.PI/12;
    r[2]=Math.abs(e)<=step? z : r[2]+Math.sign(e)*step;
    S.place(t, {rot:r});
    return Math.abs(e)<=Math.PI/4;
  },
  /** The greeting, as Morrowind.exe has it (cs-ghidra/archive/r8.md section 1): only the player is greeted, at
   *  less than Hello x iGreetDistanceMultiplier (3D, no disposition check). Armed once: after it
   *  starts it does not again until the player has been past twice that distance. For
   *  iGreetDuration seconds the actor turns to the player, cancelled once the player is past
   *  fGreetDistanceReset. Not for a follow, escort or activate package. True while it greets (a
   *  wanderer stands for it). Not while the player is unseen (Invisibility nonzero or Chameleon above 74,
   *  cs-ghidra/archive/r8.md and cs-ghidra/archive/r27.md 6: `playerUnseen`, the Preview's two switches): no greeting starts and one under way ends. */
  greet(A, dt){
    const hello=(A.rates && A.rates[0])||0, S=WgScripts, g=this.gs.ai;
    if(!hello || A.key==='player') return false;
    const gr=A._greet||(A._greet={armed:true, left:0});
    if(this.playerUnseen()){ gr.left=0; return false; }
    if(A.ai && !A.ai.done && ['follow', 'escort', 'activate'].includes(A.ai.kind)){ gr.left=0; return false; }
    const p=S.posOf(A.t), pl=S.posOf({player:true}), d=Math.hypot(pl[0]-p[0], pl[1]-p[1], pl[2]-p[2]);
    const reach=hello*g.iGreetDistanceMultiplier;
    if(!gr.armed && d>2*reach) gr.armed=true;
    if(gr.armed && d<reach){
      gr.armed=false; gr.left=g.iGreetDuration;
      S.say(A.id, 'do', A.id+' greets the player');
      if(typeof this.onHello==='function') this.onHello(A);
    }
    if(gr.left>0){
      if(d>g.fGreetDistanceReset){ gr.left=0; return false; }
      this.turnTo(A.t, pl);
      gr.left-=dt||0;
      return true;
    }
    return false;
  },
  /* ---- the "Hello" Voice line (cs-ghidra/archive/r9.md section 2) ------------------------------------------ */

  /** Whether one Voice INFO passes for this speaker, in the exe's order of tests (FUN_004b0190):
   *  deleted, speaker id, cell (a case-insensitive prefix of the player's cell name), the
   *  player's faction and rank (none named: the player's rank in the speaker's faction), disposition, race, class, faction, the speaker's rank, sex.
   *  `info`: {deleted, speaker_id, speaker_race, speaker_class, speaker_faction, speaker_cell,
   *  player_faction, disposition, speaker_rank, speaker_sex, player_rank}; `npc`: {id, race,
   *  class, faction, rank, sex, disp}; `ctx`: {cells: the names of the player's cells, pcFactions:
   *  Map of lowercased faction -> the player's rank}. Left out where the Preview cannot know it
   *  (a field of `npc` or `ctx` missing): that test passes. Also left out: the INFO's 6 condition
   *  slots (`filters`) and the Choice gate - the Preview has no dialogue state. */
  helloMatch(info, npc, ctx){
    const lo=v=>String(v==null? '' : v).trim().toLowerCase(), set=v=>v!=null && String(v).trim()!=='';
    const n=npc||{}, c=ctx||{};
    if(info.deleted) return false;
    if(set(info.speaker_id) && lo(info.speaker_id)!==lo(n.id)) return false;
    if(set(info.speaker_cell) && c.cells && c.cells.length && !c.cells.some(x=>lo(x).startsWith(lo(info.speaker_cell)))) return false;
    // The player's faction and rank, as the Rust filter (editcore dialogue_graph.rs `speaker_ok`):
    // a PC faction: a member, at a rank at or above the byte (-1: any), no "byte 0 = not a member"
    // rule; no PC faction and a byte not -1: the player's rank in the speaker's faction, at or above
    // the byte, a non-member counting as -1 (cs-ghidra/archive/r73_reading_list.md). A speaker with no faction is
    // not tested there (TODO.md "PC rank with no PC faction"). A rank Map value null: a member at a
    // rank not known, which passes.
    const need=info.player_rank==null || info.player_rank===''? -1 : Math.trunc(+info.player_rank);
    if(set(info.player_faction)){
      if(c.pcFactions){
        const k=lo(info.player_faction), have=c.pcFactions.get(k);
        if(!c.pcFactions.has(k) || (need>=0 && have!=null && have<need)) return false;
      }
    }else if(need!==-1 && set(n.faction) && c.pcFactions){
      const k=lo(n.faction), have=c.pcFactions.get(k);
      if(c.pcFactions.has(k)? (have!=null && have<need) : need>-1) return false;
    }
    if(info.disposition>0 && n.disp!=null && info.disposition>n.disp) return false;
    if(set(info.speaker_race) && n.race!=null && lo(info.speaker_race)!==lo(n.race)) return false;
    if(set(info.speaker_class) && n.class!=null && lo(info.speaker_class)!==lo(n.class)) return false;
    if(set(info.speaker_faction) && n.faction!=null && lo(info.speaker_faction)!==lo(n.faction)) return false;
    if(info.speaker_rank>0 && n.rank!=null && n.rank<info.speaker_rank) return false;
    const sx=lo(info.speaker_sex);
    if((sx==='male' || sx==='female') && n.sex && sx!==lo(n.sex)) return false;
    return true;
  },
  /** The line the game plays: the first of `infos` (the topic's responses in its order) that
   *  `helloMatch` passes, else null. No random choice: the variety is the order and the filters. */
  helloPick(infos, npc, ctx){
    for(const i of infos||[]) if(this.helloMatch(i, npc, ctx)) return i;
    return null;
  },
  /** An editRecord view's fields as {path: value}. */
  fieldMap(v){ const o={}; for(const f of (v && v.fields)||[]) o[f.path]=f.value; return o; },
  /** A Voice INFO from its editRecord view. */
  helloInfo(id, v){
    const f=this.fieldMap(v), num=x=>(x==null || x==='' || isNaN(+x))? null : +x;
    return {id, deleted:/DELETED/i.test(String(f.flags||'')), sound:String(f.sound_path||''),
      speaker_id:f.speaker_id, speaker_race:f.speaker_race, speaker_class:f.speaker_class, speaker_faction:f.speaker_faction,
      speaker_cell:f.speaker_cell, player_faction:f.player_faction, disposition:num(f['data.disposition']),
      speaker_rank:num(f['data.speaker_rank']), speaker_sex:f['data.speaker_sex'], player_rank:num(f['data.player_rank'])};
  },
  /** The actor as the Voice filters see it, from its NPC_ record (editRecord). */
  helloNpc(id, v){
    const f=this.fieldMap(v), num=x=>(x==null || x==='' || isNaN(+x))? null : +x;
    return {id, race:String(f.race||''), class:String(f.class||''), faction:String(f.faction||''), rank:num(f['data.rank']),
      sex:/FEMALE/i.test(String(f.npc_flags||''))? 'Female' : 'Male', disp:num(f['data.disposition'])};
  },
  /** The Hello line for an actor, read through the Editor's links (`editTopics`, `editTopic`,
   *  `editRecord`: the same the Dialogue window uses), the INFOs fetched one by one in the
   *  topic's order until one passes. {info, file} (the Sound-relative path), null when none
   *  passes, or {missing} naming what the Preview lacks (no Editor on an OpenMW setup). */
  async helloLine(A){ return this.voiceLine(A, 'hello'); },
  /** The line of a Voice topic (`hello`, `attack`) for an actor, as `helloLine` describes. A creature (Code Patch fix 119)
   *  is matched by its id alone: the NPC filters have nothing to read on it. */
  async voiceLine(A, name){
    // Play: the game's own pick, every condition answered (95_wg_play_talk.js, r52 4).
    if(typeof WgTalk==='object' && WgTalk.canTalk()) return WgTalk.voiceLine(A, name);
    const E=typeof WgEditor==='object'? WgEditor : null;
    if(!E || !E.canEdit || !E.canEdit()) return {missing:'the Editor open on an OpenMW setup (the Preview reads dialogue through its links)'};
    const sig=typeof GameData==='object'? String(GameData.sig) : '';
    const C=(this._hello && this._hello.sig===sig)? this._hello : (this._hello={sig, topics:new Map(), infos:new Map(), npcs:new Map()});
    let topic=C.topics.get(name);
    if(!topic){
      const list=await E.ask('editTopics', {});
      const voice=(list||[]).filter(t=>String(t.type).toLowerCase()==='voice');
      const re=new RegExp('^'+name, 'i');
      const top=voice.find(t=>String(t.id).toLowerCase()===name) || voice.find(t=>re.test(t.id));
      if(!top) return {missing:'a Voice topic named '+name[0].toUpperCase()+name.slice(1)+' in the load order'};
      topic=await E.ask('editTopic', {topic:top.id}); C.topics.set(name, topic);
    }
    const key=String(A.id).toLowerCase();
    let npc=C.npcs.get(key);
    if(!npc){
      npc=A.tag==='CREA'? {id:A.id, race:'', class:'', faction:'', rank:null, sex:'', disp:null, creature:true}
                        : this.helloNpc(A.id, await E.ask('editRecord', {tag:'NPC_', id:A.id}));
      C.npcs.set(key, npc);
    }
    // The live disposition when something set it, else the record's (`dispOf`) when the Editor's view gave none.
    const dp=this.dispOf(A);
    if((A.disp!=null && A.disp!=='') || (npc.disp==null && dp!=null)) npc=Object.assign({}, npc, {disp:dp});
    const cells=((App._scene && App._scene.cells)||[]).map(c=>c.name).filter(Boolean);
    const ctx={cells};
    const lo=v=>String(v||'').toLowerCase();
    for(const r of (topic && topic.responses)||[]){
      if(r.deleted) continue;
      // The row's summary names who and what it is for ("who: x, race: y"): a plain mismatch there
      // is skipped without reading the record.
      const sm=String(r.speaker||''), who=/(?:^|, )who: (.*?)(?=, (?:race|class|faction|cell|player faction):|, \d+ condition|$)/.exec(sm);
      if(who && lo(who[1])!==lo(npc.id)) continue;
      let info=C.infos.get(r.id);
      if(!info){ info=this.helloInfo(r.id, await E.ask('editRecord', {tag:'INFO', id:r.id})); C.infos.set(r.id, info); }
      // A creature takes only a line made for it by id (the race, class and sex filters are an NPC's).
      if(npc.creature && lo(info.speaker_id)!==lo(npc.id)) continue;
      if(this.helloMatch(info, npc, ctx)) return info.sound? {info, file:info.sound} : {info, file:''};
    }
    return null;
  },
  /** The Attack voice (cs-ghidra/archive/r40_mcp_b.md fix 119; cs-ghidra/archive/r40_combat.md 4.3): AddEnemy (0x530470) and the swing's start
   *  (0x5411c0, a target that is no creature) have an NPC say a line of the Voice topic Attack; the Code Patch's fix 119
   *  lets creatures speak too (never the player). How often the game picks a line (0x528f80) is not read: the Preview
   *  speaks when the actor is not already speaking. `why`: 'enemy' or 'swing'. */
  async attackVoice(A, target, why){
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(!S || !A || A.dead || A.key==='player' || A._helloBusy) return null;
    const creature=A.tag==='CREA', patched=typeof WgCodePatch==='object' && WgCodePatch.on(119);
    if(creature && !patched) return null;
    if(A.tag!=='NPC_' && !creature) return null;
    if(why==='swing'){ const T=target && S.actorOf(target, true); if(T && T.tag==='CREA') return null; }
    // Play: each swing at a non-creature speaks with iVoiceAttackOdds percent (r52 4); entering a fight always.
    if(why==='swing' && typeof WgTalk==='object' && WgTalk.canTalk() && !WgTalk.odds('iVoiceAttackOdds')) return null;
    if(S.soundOn && A.t && S.soundOn(A.t, '\x23say')) return null;
    A._helloBusy=true;
    try{
      const r=await this.voiceLine(A, 'attack');
      if(r && r.file){ S.say(A.id, 'do', A.id+' says '+r.info.id+' ('+r.file+')'); S.voice(r.file, A.t); }
      return r;
    }catch(e){ return null; }
    finally{ A._helloBusy=false; }
  },
  /** Plays an actor's Hello line (the greeting's `onHello`): once at a time per actor, at the
   *  actor, through the Preview's sounds (`WgScripts.voice`). Silent when it cannot be read;
   *  `helloNote` says why. */
  async hello(A){
    const S=WgScripts;
    if(A._helloBusy || (S.soundOn && A.t && S.soundOn(A.t, '\x23say'))) return null;
    A._helloBusy=true;
    try{
      const r=await this.helloLine(A);
      this.helloNote=r && r.missing? 'No Hello voice: needs '+r.missing : r? '' : 'No Hello line passes for '+A.id;
      if(r && r.file){ S.say(A.id, 'do', A.id+' says '+r.info.id+' ('+r.file+')'); S.voice(r.file, A.t); }
      return r;
    }catch(e){ this.helloNote='Hello voice failed: '+String(e && e.message || e); return null; }
    finally{ A._helloBusy=false; }
  },
  /** Room: `p`, where a moving actor is about to stand, kept out of every other actor's circle (`ROOM` across, within
   *  128 in height). As the game's actors do (cs-ghidra/archive/r71_theft_and_stairs.md, H; 0x5511d0), one meeting another
   *  slides past it rather than pushing or being pushed back: of its step from `from` (where it stands now; its own
   *  position when not given) `KEEP` (0.99) of the way to where it meets the other's circle is kept, and of the rest only
   *  the part heading into the circle (along the contact normal, from the other's centre to the meeting point) is taken
   *  off, the part along it kept. Head on (the step's way and the normal at a dot under `HEAD_ON`, -0.7) the normal is
   *  first turned by a quarter of its perpendicular, always the same way round, so the two pass; never for the player
   *  (r74 4.3, H). Whether the other walks too does not count. One already inside another's circle (placed there, or no
   *  step known) is put out of it the shortest way, as before. `lastRoom` names the actor it slid on last (null for
   *  none), for `stepTo`'s report of a held-up walk. The circle (56) and the height window (128) are the Preview's own:
   *  the game's actors meet with their boxes (r71). */
  room(key, p, from){
    const S=WgScripts;
    this.lastRoom=null;
    if(!from){ const A=key && S.actors && S.actors.get(key); from=A && A.t? S.posOf(A.t) : null; }
    const f=from? [from[0], from[1]] : null;
    // One other circle, centred on `q`.
    const one=(q, who)=>{
      const R=this.ROOM, dx=p[0]-q[0], dy=p[1]-q[1], d=Math.hypot(dx, dy);
      if(!(d<R) || !(Math.abs(p[2]-q[2])<128)) return;
      const fx=f? f[0]-q[0] : 0, fy=f? f[1]-q[1] : 0, fd=Math.hypot(fx, fy);
      if(!f || fd<R-1e-3){
        if(d<1e-3){ p[0]+=R; } else { p[0]+=dx/d*(R-d); p[1]+=dy/d*(R-d); }
        this.lastRoom=who; return;
      }
      // Where the step meets the circle: the first t in [0, 1] with |from - q + t step| = R.
      const mx=p[0]-f[0], my=p[1]-f[1], a=mx*mx+my*my, b=2*(fx*mx+fy*my), c=fx*fx+fy*fy-R*R, disc=b*b-4*a*c;
      const tc=a>1e-12 && disc>0? Math.max(0, Math.min(1, (-b-Math.sqrt(disc))/(2*a))) : 0;
      const cx=fx+mx*tc, cy=fy+my*tc, cl=Math.hypot(cx, cy)||1, m=Math.sqrt(a);
      let nx=cx/cl, ny=cy/cl;
      /* Head on (r74 4.3, H): the normal turned by a quarter of its perpendicular. Which way round (here (-ny, nx), to the
         mover's own right) and that the dot is the step's way with the contact normal are guesses (TODO.md "Actors
         sliding past each other"). */
      if(key!=='player' && m>1e-9 && (mx*nx+my*ny)/m<this.HEAD_ON){
        nx+=-ny*this.HEAD_TURN; ny+=(cx/cl)*this.HEAD_TURN;
        const l=Math.hypot(nx, ny); nx/=l; ny/=l;
      }
      // 0.99 of the way to the contact kept; the rest of the step slides, its part into the circle taken off.
      const k=this.KEEP*tc, rx=mx*(1-tc), ry=my*(1-tc), into=rx*nx+ry*ny;
      p[0]=f[0]+mx*k+rx-Math.min(0, into)*nx; p[1]=f[1]+my*k+ry-Math.min(0, into)*ny;
      // A slide along a turned normal (or a rounding) short of the circle is put on it.
      const ex=p[0]-q[0], ey=p[1]-q[1], e=Math.hypot(ex, ey);
      if(e<R && e>1e-6){ p[0]=q[0]+ex/e*R; p[1]=q[1]+ey/e*R; }
      this.lastRoom=who;
    };
    // The player too, while the camera walks as the player's body (its feet under the eye); it is counted as standing.
    const R=App.R;
    if(R && R.walk) one(S.posOf({player:true}), {player:true, id:'player'});
    /* Where the other stands is asked first, the rest only of one close enough to meet (Static 2027-01-02, "hard to test at
       5 fps": outdoors every walker was tested against every actor of the loaded cells, each with its cell, every frame).
       `one` changes nothing for a circle it does not meet (farther than ROOM across or 128 in height), so the answer and
       the order of the ones met are as before. */
    const RM=this.ROOM, pos=S.posAt? t=>S.posAt(t) : t=>S.posOf(t);
    for(const B of S.actors.values()){
      if(B.key===key || B.key==='player') continue;
      const q=pos(B.t);
      if(!(Math.abs(p[0]-q[0])<RM && Math.abs(p[1]-q[1])<RM && Math.abs(p[2]-q[2])<128)) continue;
      if(B.dead || S.disabled.has(B.key) || (S.isBody && !S.isBody(B))) continue;
      // Only an actor of the loaded cells, the player's own interior indoors: one of a cell left behind stands at its own
      // cell's coordinates and takes no room here (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
      if(S.cellHere && !S.cellHere(B)) continue;
      one(q, {key:B.key, id:B.id});
    }
    return p;
  },
  /** One graph from the grids: each grid's points and edges (both ways), and the exterior
   *  grids' points that meet across a border joined. */
  build(grids){
    const pts=[], adj=[], ext=[], cell=[];
    for(const g of grids){
      const base=pts.length, isExt=!!CellKey.grid(g.spec);
      for(const p of g.points){ pts.push(p); adj.push([]); ext.push(isExt? base : -1); cell.push(g.spec); }
      for(const [a,b] of g.edges){
        const i=base+a, j=base+b;
        if(i===j || i>=pts.length || j>=pts.length) continue;
        if(!adj[i].includes(j)) adj[i].push(j);
        if(!adj[j].includes(i)) adj[j].push(i);
      }
    }
    if(!pts.length) return null;
    // Across borders: a bucket of the exterior points near each cell's edge.
    const near=p=>{ const fx=((p[0]%8192)+8192)%8192, fy=((p[1]%8192)+8192)%8192; return fx<this.JOIN || fx>8192-this.JOIN || fy<this.JOIN || fy>8192-this.JOIN; };
    const B=new Map(), cs=this.JOIN, bk=(x,y)=>Math.floor(x/cs)+','+Math.floor(y/cs);
    pts.forEach((p,i)=>{ if(ext[i]<0 || !near(p)) return; const k=bk(p[0],p[1]); if(!B.has(k)) B.set(k,[]); B.get(k).push(i); });
    for(const [k, list] of B){
      const [bx,by]=k.split(',').map(Number);
      for(const i of list) for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++){
        for(const j of B.get((bx+dx)+','+(by+dy))||[]){
          if(j<=i || ext[i]===ext[j]) continue;
          const a=pts[i], b=pts[j];
          if(Math.hypot(a[0]-b[0], a[1]-b[1])<=this.JOIN && Math.abs(a[2]-b[2])<256){ adj[i].push(j); adj[j].push(i); }
        }
      }
    }
    return {pts, adj, cell};
  },
  /** The grid point nearest `p`, a height difference counting double (the floor above is
   *  not the one to walk from). -1 with no grid. */
  nearest(p){
    const G=this.grid; if(!G) return -1;
    let best=-1, bd=Infinity;
    for(let i=0;i<G.pts.length;i++){
      const q=G.pts[i], d=Math.hypot(q[0]-p[0], q[1]-p[1], 2*(q[2]-p[2]));
      if(d<bd){ bd=d; best=i; }
    }
    return best;
  },
  /** The points to walk from `from` to `to`: grid points on the way, then `to` itself. A
   *  straight line when there is no grid, the two are close, or the grid does not join them. */
  route(from, to){
    if(!from || !to) return [to];
    // OpenMW's navmesh first, when one was chosen and it joins the two.
    const nv=this.nav && this.routeNav(from, to);
    if(nv) return nv;
    const G=this.grid;
    if(!G) return [to];
    if(Math.hypot(to[0]-from[0], to[1]-from[1])<256 && Math.abs(to[2]-from[2])<128) return [to];
    const a=this.nearest(from), b=this.nearest(to);
    if(a<0 || b<0 || a===b) return [to];
    const P=G.pts, h=i=>Math.hypot(P[i][0]-P[b][0], P[i][1]-P[b][1], P[i][2]-P[b][2]);
    // A* with a small binary heap.
    const g=new Map([[a,0]]), came=new Map(), open=[[h(a), a]], shut=new Set();
    const push=(f,i)=>{ open.push([f,i]); let k=open.length-1; while(k>0){ const u=(k-1)>>1; if(open[u][0]<=open[k][0]) break; [open[u],open[k]]=[open[k],open[u]]; k=u; } };
    const pop=()=>{ const top=open[0], last=open.pop(); if(open.length){ open[0]=last; let k=0; for(;;){ const l=2*k+1, r=l+1; let m=k; if(l<open.length && open[l][0]<open[m][0]) m=l; if(r<open.length && open[r][0]<open[m][0]) m=r; if(m===k) break; [open[m],open[k]]=[open[k],open[m]]; k=m; } } return top; };
    let found=false;
    while(open.length){
      const [, i]=pop();
      if(i===b){ found=true; break; }
      if(shut.has(i)) continue;
      shut.add(i);
      for(const j of G.adj[i]){
        if(shut.has(j)) continue;
        const c=g.get(i)+Math.hypot(P[i][0]-P[j][0], P[i][1]-P[j][1], P[i][2]-P[j][2]);
        if(c<(g.has(j)? g.get(j) : Infinity)){ g.set(j, c); came.set(j, i); push(c+h(j), j); }
      }
    }
    // No way through the grid: straight at it, marked a path failure (a wanderer counts them: `wanderPoint`).
    if(!found){ const r=[to]; r.failed=true; return r; }
    const path=[];
    for(let i=b; i!==undefined; i=came.get(i)) path.unshift(P[i].slice());
    // The first point is skipped when the second is nearer from here (it is behind), and
    // when the actor already stands on it.
    if(path.length>1){ const d=(p,q)=>Math.hypot(p[0]-q[0], p[1]-q[1]); if(d(from, path[0])<48 || d(from, path[1])<d(path[0], path[1])) path.shift(); }
    path.push(to.slice());
    return path;
  },
  PATH_FAILS:7,   // points in a row with no way to them that drop a wander's grid (0x533d00: a seventh, the count over 5 before it)
  /** Where a wanderer at `pos` goes next (`AIPackageWander` 0x533d00, cs-ghidra/archive/r58_open.md 10). `range` or more from
   *  `home`: back to it. Else any point of its cell's path grid, with no test of range or height (the walk itself stops
   *  at `range`: `strayed`); with no grid, 128 + rand % (range - 128) off home on x and on y, either way on each.
   *  `noGrid`: seven path failures in a row dropped the grid for this wander, which then goes as without one
   *  (cs-ghidra/ai_and_actors.md 3.1). */
  wanderPoint(home, range, pos, noGrid){
    const at=pos||home;
    if(this.strayed(at, home, range)) return home.slice();
    const G=noGrid? null : this.grid;
    if(G){
      const spec=Math.floor(at[0]/8192)+','+Math.floor(at[1]/8192);
      let c=G.pts.filter((q, i)=>G.cell[i]===spec);
      if(!c.length) c=G.pts.filter((q, i)=>String(G.cell[i]).startsWith('int:'));
      if(c.length) return c[Math.floor(Math.random()*c.length)].slice();
    }
    const span=Math.max(1, Math.trunc(range)-128), off=()=>(128+Math.floor(Math.random()*32768)%span)*(Math.random()<0.5? -1 : 1);
    return [home[0]+off(), home[1]+off(), home[2]];
  },
  /** Whether `pos` is the wander's distance or more from `home` (`flat`: height left out, for a flyer). */
  strayed(pos, home, range, flat){
    return Math.hypot(pos[0]-home[0], pos[1]-home[1], flat? 0 : pos[2]-home[2])>=range;
  },
  /** The idle a wanderer plays when none is playing (FUN_00533be0): each of the package's 8
   *  idle slots (Idle2 ... Idle9) rolls rand % 100 (`rand`: a function giving [0, 1), else
   *  Math.random) and is a candidate when the roll is below int(fIdleChanceMultiplier x its
   *  chance); the highest roll wins (a roll of 0 never does), else null and it walks on. Matches PickWanderIdle
   *  (cs-ghidra/archive/r44_anim.md 2); the group then played is `chooseIdle`'s. */
  pickIdle(chances, rand){
    const m=this.gs.ai.fIdleChanceMultiplier, rn=rand||Math.random;
    let best=null, top=0;
    for(let i=0;i<8;i++){
      const roll=Math.floor(rn()*100)%100, thr=Math.trunc(m*Math.max(0, +(chances||[])[i]||0));
      if(roll<thr && roll>top){ top=roll; best='Idle'+(i+2); }
    }
    return best;
  },

  /** The idle groups by the game's group number (cs-ghidra/archive/r44_anim.md 1b): 0 Idle, 1-8 Idle2-Idle9, 9-12 the stances' (Idlehh,
   *  Idle1h, Idle2c, Idle2w), 13 IdleSwim, 14 IdleSpell, 15 IdleCrossbow, 16 IdleSneak, 17 IdleStorm (outdoors in strong wind: cs-ghidra/archive/r69_open_rows.md). */
  IDLES:['Idle', 'Idle2', 'Idle3', 'Idle4', 'Idle5', 'Idle6', 'Idle7', 'Idle8', 'Idle9', 'Idlehh', 'Idle1h', 'Idle2c', 'Idle2w', 'IdleSwim', 'IdleSpell', 'IdleCrossbow', 'IdleSneak', 'IdleStorm'],
  /** The idle the game plays (ChooseIdleGroup 0x53ded0, cs-ghidra/archive/r44_anim.md 1b), in its order: a drawn crossbow (weapon type 10)
   *  IdleCrossbow; sneaking, when the model has it, IdleSneak; in water, when it has it, IdleSwim; a spell readied
   *  IdleSpell; an actor outdoors in strong wind facing against it (`st.storm`, `stormNow`), when the model has it, IdleStorm (the storm idle
   *  outdoors in strong wind, cs-ghidra/archive/r69_open_rows.md: where it stands in the game's order is a guess, TODO.md); else
   *  `index` -1 the plain Idle, a wander idle (`wander`) the group of that number (1-8: Idle2-Idle9),
   *  otherwise the number plus the drawn weapon's stance (`st.sfx`: hh, 1h, 2c, 2w; none 0). A group the model lacks:
   *  the plain number's, and that lacking too, Idle. `st`: {crossbow, sneak, swim, spell, sfx, has(group)} (`has`
   *  left out: every group is there; `storm`: see `idleState`). */
  chooseIdle(index, wander, st){
    st=st||{};
    const has=typeof st.has==='function'? g=>!!st.has(g) : ()=>true, I=this.IDLES;
    const n=index==null || index<0? 0 : Math.min(8, index|0);
    let g;
    if(st.crossbow) g='IdleCrossbow';
    else if(st.sneak && has('IdleSneak')) g='IdleSneak';
    else if(st.swim && has('IdleSwim')) g='IdleSwim';
    else if(st.spell) g='IdleSpell';
    else if(st.storm && has('IdleStorm')) g='IdleStorm';
    else if(index==null || index<0) g='Idle';
    else if(wander) g=I[n];
    else g=I[n+({hh:9, '1h':10, '2c':11, '2w':12}[String(st.sfx||'').toLowerCase()]||0)] || I[n];
    if(has(g)) return g;
    return has(I[n])? I[n] : 'Idle';
  },
  /** What `chooseIdle` is told about an actor: in water (`swimming`); a readied spell, a drawn crossbow and its weapon's
   *  stance while it fights (92_wg_combat.js: `_cb.mode` spell or util, `_cb.drawn`, `stance`); sneaking from `A.sneak`
   *  (nothing in the Preview sets it: its actors do not sneak); `storm` for an actor out of a fight while `stormNow` has
   *  strong wind where it stands and it faces against it (`facesStorm`). Any actor: the game tests no kind there, so a
   *  creature whose model has IdleStorm plays it too (cs-ghidra/archive/r74_todo_guesses.md 5.3, M: TODO.md); `has`
   *  from the model's groups (`groupsKnown`, else every group). */
  idleState(A){
    const S=WgScripts, C=typeof WgCombat==='object'? WgCombat : null, cb=A && A._cb;
    const st={swim:!!(A && A.t && this.swimming(A)), sneak:!!(A && A.sneak), spell:!!(cb && (cb.mode==='spell' || cb.mode==='util')), crossbow:false, sfx:''};
    st.storm=!!(A && A.t && !A.combat && this.facesStorm(A, this.stormNow(S.posOf(A.t))));
    if(C && A && A.combat && cb && cb.drawn){ const s=C.stance(A); st.sfx=s.sfx||''; st.crossbow=s.group==='Crossbow'; }
    const model=A && A.key && S.modelOfKey? S.modelOfKey(A.key) : '', list=model && S.groupsKnown && S.groupsKnown(model);
    if(list && list.length){ const have=new Set(list.map(x=>String(x[0]).toLowerCase())); st.has=g=>have.has(String(g).toLowerCase()); }
    return st;
  },
  /** Whether the cell the camera is in has weather: an exterior or a room that behaves like one (cell flag 0x80,
   *  cs-ghidra/sky_weather_and_render.md 2.1); a plain interior has none. */
  weatherHere(){
    const R=typeof App==='object' && App? App.R : null, room=R && R.opts && R.opts.room;
    if(room && !room.quasi) return false;
    // A room that behaves as outdoors has no `opts.room` (18_cellpreview.js lights it as an exterior), so the cell itself is asked.
    const sc=typeof App==='object' && App? App._scene : null;
    return !(sc && sc.centre && sc.centre.kind==='int' && !sc.centre.quasi);
  },
  /** The wind the storm idle answers (0x5404f6 to 0x540762, cs-ghidra/archive/r74_todo_guesses.md 5.1), or null: only the
   *  wind's speed counts, not the kind of weather. It must be over fStromWindSpeed (`gs.ai`; 0.7 in the exe). The speed
   *  taken is the blend's own Wind Speed (each weather's record value x its weight, 0 to 1 as the ini has them), not the
   *  sky's walking speed (Wind Speed x 8, 25_sky.js `windBase`): which of the two 0x5404f6 compares is not read (a guess,
   *  TODO.md "Storm idle"). The cell is an exterior or a room that behaves like one (r74 5.1): a plain interior has none.
   *  `pos` (world x, y): where the wind's way is taken, for the ash and blight storms' blowing away from Red Mountain
   *  (25_sky.js `windNow`). Returns {speed, dir}: dir the wind's way there as a unit [x, y] (null with no way). */
  stormNow(pos){
    const K=typeof Sky==='object' && Sky? Sky : null;
    if(!K || typeof K.mix!=='function') return null;
    if(!this.weatherHere()) return null;
    let speed=0;
    for(const [n, w] of K.mix()) speed+=(typeof K.rec==='function'? Math.max(0, K.rec(n, 'windSpeed', 0)) : 0)*w;
    const lim=+((this.gs && this.gs.ai && this.gs.ai.fStromWindSpeed)!=null? this.gs.ai.fStromWindSpeed : AI_GMSTS.fStromWindSpeed);
    if(!(speed>lim)) return null;
    const v=typeof K.windNow==='function'? K.windNow(pos? [pos[0], pos[1]] : null) : [0, 0], sp=Math.hypot(v[0], v[1]);
    return {speed, dir:sp>0? [v[0]/sp, v[1]/sp] : null};
  },
  /** Whether the actor faces so the storm idle plays (0x5407c0 `isFacingStormWind`, cs-ghidra/archive/r74_todo_guesses.md 5.2):
   *  the dot of its facing (its heading, [sin, cos]) and the wind's way under -0.5. The game turns nobody: one not
   *  facing so keeps its own idle. That the vectors are these two, so that the test means facing against (into) the
   *  wind, is M (TODO.md "Storm idle"). `s`: `stormNow`'s. */
  facesStorm(A, s){
    if(!s || !s.dir || !A || !A.t) return false;
    const z=WgScripts.rotOf(A.t)[2];
    return Math.sin(z)*s.dir[0]+Math.cos(z)*s.dir[1] < -0.5;
  },
  /** What storm wind does to a walk's speed (`movementPhysics` 0x53e270, cs-ghidra/archive/r74_todo_guesses.md 4.4, H): an
   *  actor that moves outdoors in wind over fStromWindSpeed (`stormNow`) and is not submerged goes at its speed x
   *  (1 + fStromWalkMult x the dot of its way and the wind's): with the wind faster, into it slower, across it unchanged.
   *  `way`: the move this frame ([x, y], any length; nothing moving is 1); `pos`: where (world x, y; the actor's own when
   *  left out); `under`: submerged (the caller's swim test). Returns the factor, 1 when none of it applies. That both are
   *  unit ways (so the factor runs 1 - 0.2 to 1 + 0.2) and that "submerged" is the swim test are guesses (TODO.md "Storm
   *  walk"). */
  stormWalk(A, way, pos, under){
    if(under || !way) return 1;
    const l=Math.hypot(+way[0]||0, +way[1]||0); if(!(l>0)) return 1;
    const at=pos || (A && A.t && typeof WgScripts==='object'? WgScripts.posOf(A.t) : null);
    const s=this.stormNow(at); if(!s || !s.dir) return 1;
    const g=this.gs && this.gs.ai, m=+((g && g.fStromWalkMult)!=null? g.fStromWalkMult : AI_GMSTS.fStromWalkMult);
    return 1+m*(way[0]*s.dir[0]+way[1]*s.dir[1])/l;
  },
  /** One frame of a wanderer with no point to walk to (UpdateWanderTick 0x533f10 and PickWanderIdle 0x533be0,
   *  cs-ghidra/archive/r44_anim.md 2): while an idle it chose plays, nothing ('idle'); else one roll (`pickIdle`) - a winner is played
   *  ('idle'), none walks it on ('walk'). Once a frame, no timer and no count: the next roll is at the next frame after
   *  the idle ends. The game has no AI tick: its AI decides for every actor every frame, its frame time held to 0.2 s
   *  (r52_anim 4); the Preview's actors' step (73_wg_scripts.js `actorsFrame`) is every drawn frame, held the same, so
   *  the odds per roll are the game's per frame. */
  wanderTick(A, ai, rand){
    const own=this.own(A.key);
    if(own && own.loops!==Infinity) return 'idle';
    const idle=this.pickIdle(ai.idle, rand);
    if(!idle) return 'walk';
    this.idle(A.key, idle, A);
    return 'idle';
  },

  /* ---- the walk ------------------------------------------------------------------------- */

  /** How near the camera an actor's walk and idles are played. */
  NEAR:4096,
  near(A){
    const S=WgScripts, p=S.posOf(A.t), c=S.posOf({player:true});
    return !(App.R && App.R.cam) || Math.hypot(p[0]-c[0], p[1]-c[1])<=this.NEAR;
  },
  /** Whether a script (not the AI) is playing a group on `key`. */
  scripted(key){
    const st=WgScripts.anims.get(key);
    return !!st && st.slots.some(p=>p && p.by!=='AI');
  },
  /** The AI's own play on `key`, if any. */
  own(key){
    const st=WgScripts.anims.get(key);
    return st? st.slots.find(p=>p && p.by==='AI') || null : null;
  },
  /** `group` looped on the actor by the AI (the walk, the run), or nothing when a script is
   *  playing something or its model lacks the group. Played at `playRate` (eased toward `lead`'s, a follower's leader:
   *  `leadOf`); when the mesh for that exact rate is
   *  not built yet, at the nearest rate that is (`standIn`) - the feet a little off the ground rather than the actor
   *  gliding in its idle pose or held still - and its own is asked for (`upgrade`) and takes over when it is in.
   *  A walk near the end of its route is slowed by the game's speed scale (`walkScale`, r52_anim 2; the distance is
   *  to where the route ends, the Preview's "where it is going"). */
  loop(key, group, pace, lead){
    const S=WgScripts;
    if(this.scripted(key)) return;
    const cur=this.own(key);
    const A=S.actors && S.actors.get(key), to=A && A._route && A._route.to;
    let scale=A && +A._speedScale>0? +A._speedScale : 1;
    if(A && to && A.t){ const p=S.posOf(A.t); scale=this.walkScale(A, Math.hypot(to[0]-p[0], to[1]-p[1]), !!A._running); }
    const model=S.modelOfKey(key), exact=this.playRate(model, group, pace, this.stretch(key), {lead, scale}), use=this.standIn(model, group, exact);
    if(cur && cur.group.toLowerCase()===group.toLowerCase()){
      // Playing. Its own rate's mesh has come in since: the walk starts over at that rate (one hop in the stride).
      if(cur.speed!==exact && use===exact) this._restart(key, cur, group, exact);
      // Played at a stand-in, and its own is not in yet: asked for, once.
      else if(cur.speed!==exact) this.upgrade(key, model, group, exact);
      return;
    }
    if(this.lacks.has(model+'|'+group.toLowerCase())) return;
    if(cur) S.stopAnim(key, cur.group);
    S.playAnim(key, group, Infinity, use, 'AI', {quiet:true, at:0, onLack:()=>this.lacks.add(model+'|'+group.toLowerCase())});
    if(use!==exact) this.upgrade(key, model, group, exact);
  },
  _restart(key, cur, group, rate){
    const S=WgScripts;
    S.stopAnim(key, cur.group);
    S.playAnim(key, group, Infinity, rate, 'AI', {quiet:true, at:0});
  },
  /** The rates of a model's group the engine has built (a swap that went through, or `warm`'s build), as a set. */
  builtRates(model, group){ return (this.built && this.built.get(String(model)+'|'+String(group).toLowerCase())) || new Set(); },
  markBuilt(model, group, rate){
    const m=(this.built=this.built||new Map()), k=String(model)+'|'+String(group).toLowerCase();
    if(!m.has(k)) m.set(k, new Set());
    m.get(k).add(rate);
  },
  /** The rate to play now: `rate` itself when its mesh is built, else the built one nearest to it, else `rate` (the first of
   *  a model: it is built on demand, and `warm` holds the actor until it is). */
  standIn(model, group, rate){
    const have=this.builtRates(model, group);
    if(!have.size || have.has(rate)) return rate;
    let best=null;
    for(const r of have) if(best==null || Math.abs(r-rate)<Math.abs(best-rate)) best=r;
    return best;
  },
  /** The mesh of an actor's own rate asked for, once, in the background; `loop` swaps to it when it is built. */
  upgrade(key, model, group, rate){
    const U=(this._upgrading=this._upgrading||new Map());
    if(U.has(key+'|'+rate) || typeof previewWarmActor!=='function') return;
    U.set(key+'|'+rate, 1);
    Promise.resolve(previewWarmActor(key, group+'@0'+(rate!==1? '*'+rate : ''))).then(ok=>{ if(ok) this.markBuilt(model, group, rate); }, ()=>{}).then(()=>{ U.delete(key+'|'+rate); });
  },
  /* ---- the playback rate (cs-ghidra/archive/r44_anim.md 1e, cs-ghidra/archive/r9.md 1: 0x540a90) ----------------------------------------- */
  /** Which rate a group plays at in the game, by its name (cs-ghidra/archive/r44_anim.md 1e, the group numbers of 1b): 'move' for the
   *  locomotion groups 0x2b-0x7f (swim, walk, run, sneak and jump, each stance's), 'turn' for the turns among them
   *  (SwimTurn, Turn of each stance; SpellTurn is not one), 'weapon' for 0x8a-0x8f (Crossbow, BowAndArrow, ThrowWeapon,
   *  WeaponOneHand, WeaponTwoHand, WeaponTwoWide), '' for the rest (1: idles, hits, deaths, HandToHand, SpellCast...). */
  rateKind(group){
    const g=String(group||'').toLowerCase().replace(/(hh|1h|2c|2w)$/, '');
    if(/^(swim)?turn(left|right)$/.test(g)) return 'turn';
    if(/^(walk|run|sneak|swimwalk|swimrun)(forward|back|left|right)$/.test(g) || g==='jump') return 'move';
    if(/^(crossbow|bowandarrow|throwweapon|weapononehand|weapontwohand|weapontwowide)$/.test(g)) return 'weapon';
    return '';
  },
  /** Whether a locomotion group goes sideways (neither the forward nor the back flag: the game's x 0.75). */
  strafes(group){ return /(left|right)(hh|1h|2c|2w)?$/i.test(String(group||'')) && this.rateKind(group)==='move'; },
  /** The game's rate for a group (cs-ghidra/archive/r44_anim.md 1e; cs-ghidra/archive/r9.md 1, "Animation rate"; cs-ghidra/archive/r52_anim.md 2-3), `o`:
   *  - a locomotion group: speed / ref x `scale`, clamped to 0..10, the speed x 0.75 when it goes sideways and x
   *    fWereWolfRunMult for a werewolf's run (`werewolfRun`); 1 when `airborne` or the reference is unknown. `speed`:
   *    how fast it moves (units a second); `ref`: how fast the group moves the body, the game's stored short per
   *    group (anim +0x3aa): the root's travel across the ground from Loop Start to Loop Stop over that time, truncated
   *    (r52_anim 1; the Preview's from the clip, `playRate`). `scale` is the AI state's speed scale (+0x34): 1, or
   *    0.7 to 1.0 for a walk near where it is going (`walkScale`, r52_anim 2);
   *  - a turn: `scale` when the actor's mode byte (+0x228) is 2 (`turnScaled`; its meaning is not read), else 1;
   *  - a weapon group (crossbow, bow, thrown, one-hand, two-hand, two-wide): the weapon rate (anim +0x4dc,
   *    `weaponRate`): the readied weapon's Speed, 1 with none (r52_anim 3); 1 unless given;
   *  - anything else (idles, hand to hand, casting, hits, deaths): 1;
   *  - a locomotion or weapon group of a dead or paralyzed actor (`stopped`): 0, as the game sets both rates. */
  gameRate(o){
    o=o||{};
    const k=this.rateKind(o.group), sc=+o.scale>0? +o.scale : 1;
    if(k==='turn') return o.turnScaled? sc : 1;
    if(o.stopped && (k==='move' || k==='weapon')) return 0;
    if(k==='weapon') return +o.weaponRate>0? +o.weaponRate : 1;
    if(k!=='move' || o.airborne || !(+o.ref>0)) return 1;
    let sp=Math.max(0, +o.speed||0);
    if(this.strafes(o.group)) sp*=0.75;
    if(o.werewolfRun) sp*=+this.gs.ai.fWereWolfRunMult||1;
    return Math.min(10, Math.max(0, sp/+o.ref*sc));
  },
  /** The weapon rate (anim +0x4dc, r52_anim 3): the Speed of the weapon it has readied (92_wg_combat.js `weapon`),
   *  1.0 with none; 0 for an actor dead or paralyzed (the game refills a 0 from the weapon at the next swing).
   *  The weapon groups play at it (`gameRate`); hand to hand and casting at 1. */
  weaponRate(A){
    if(!A || A.dead || A.dying || +A.paralyzed>=1) return 0;
    const C=typeof WgCombat==='object'? WgCombat : null;
    let w=null;
    try{ w=C && typeof C.weapon==='function'? C.weapon(A) : null; }catch(_){ w=null; }
    return w && +w.speed>0? +w.speed : 1;
  },
  /** The AI state's speed scale (+0x34) after one step of a walk toward a point `d` units away across the ground
   *  (`slowMovementNearTarget` 0x53ec70, r52_anim 2), kept on the actor (`_speedScale`, 1 to begin with). Only while
   *  it walks (`running` clear): a scale under 1 is first put back to 1; then, for 64 < d < 512, (d / 64 + 2) x 0.1
   *  (halved first when the old scale was above 2), held within 0.7 to 1.0 - 0.7 up to 320 units out, 1.0 at 512.
   *  Running, or d of 64 or less or 512 or more, leaves it. */
  walkScale(A, d, running){
    if(!A) return 1;
    let sc=+A._speedScale>0? +A._speedScale : 1;
    if(!running){
      if(sc<1) sc=1;
      if(d>64 && d<512){
        let n=(d/64+2)*0.1;
        if(sc>2) n*=0.5;
        sc=Math.max(0.7, Math.min(1, n));
      }
    }
    A._speedScale=sc;
    return sc;
  },
  /** The game's arrival at a point it walks to (`onWalkToTarget` 0x53ed30, r52_anim 2): |dx| + |dy| within
   *  max(64, speed x frame time x rate). (A creature's distance is less half its bound height, which the Preview
   *  has not got.) */
  arrived(dx, dy, speed, dt, rate){
    return Math.abs(dx)+Math.abs(dy)<=Math.max(64, (+speed||0)*Math.max(0, +dt||0)*(+rate||0));
  },
  /** A follower's rate eased toward its leader's (cs-ghidra/archive/r44_anim.md 1e): when the leader's is lower, its own within 200 units
   *  is the leader's, from 200 to 600 it rises linearly (x 0.0025 a unit) to its own, past 600 it is its own. */
  followRate(own, lead, dist){
    if(!(lead<own) || !(dist<600)) return own;
    if(dist<=200) return lead;
    return lead+(own-lead)*(dist-200)*0.0025;
  },
  /** A rate on the Preview's steps of 0.05 (each rate of a built walk is a mesh of its own): at least one step. */
  rateStep(r){ return Math.max(0.05, Math.round((+r||0)*20)/20); },
  /** The leader a following actor eases its rate toward (`followRate`): {rate, dist} when it follows (AiFollow) an
   *  actor whose walk or run the AI plays, else null. The player leads by its body's rate in Play (95_wg_play_body.js
   *  `leadRate`; cs-ghidra/archive/r130_animation.md 2, H: the leader is the package's target, the player too, its rate read
   *  from its own animation), and by none where no body is shown. */
  leadOf(A){
    const S=WgScripts, ai=A && A.ai;
    if(!ai || ai.done || ai.kind!=='follow' || !ai.who) return null;
    if(ai.who.player){
      const r=typeof WgPlayBody==='object' && WgPlayBody.leadRate? WgPlayBody.leadRate() : null;
      return r>0? {rate:r, dist:S.dist(A.t, ai.who)} : null;
    }
    if(!ai.who.key) return null;
    const own=this.own(ai.who.key);
    if(!own || this.rateKind(own.group)!=='move' || !(own.speed>0)) return null;
    return {rate:own.speed, dist:S.dist(A.t, ai.who)};
  },
  /** How fast a group is played for an actor moving at `pace` (units a second), the game's way (`gameRate`) with the
   *  clip as its reference: the group's speed across the ground (`anim_groups`' fourth number: viewcore anim.rs
   *  `velocity`, the root's XY travel from Loop Start to Loop Stop over that time, as the game measures it, r52_anim
   *  1), truncated as the game stores it, as the body is drawn (`stretch`) - its feet keep the ground. 1 until the groups are known, or for a group that does not travel. On
   *  the Preview's steps of 0.05 (`rateStep`) unless `o.exact` (an adopted actor's links play any rate): each rate of a
   *  built walk is a mesh of its own, and an exact two decimals meant a town's people - each with its own Speed, and
   *  its race's weight - asked for dozens of them, and waited, or glided, for the last. `o`: `gameRate`'s `scale`,
   *  `weaponRate`, `werewolfRun`, and `lead` ({rate, dist}: a follower's leader, `followRate`). */
  playRate(model, group, pace, stretch, o){
    o=o||{};
    const list=WgScripts.groupsKnown && WgScripts.groupsKnown(model);
    const g=list && list.find(x=>String(x[0]).toLowerCase()===String(group).toLowerCase());
    // The stride is the clip's as the body is drawn: an NPC is stretched along its walk by its race's weight
    // (viewcore npc.rs) and a reference by its scale, and its feet cover that much more ground a cycle.
    // The game stores the clip's speed truncated to a whole number (r52_anim 1).
    const vel=g && Math.trunc(+g[3])*(stretch>0? stretch : 1);
    const k=this.rateKind(group);
    if(k==='move' && !(vel>1 && pace>0)) return 1;
    let r=this.gameRate({group, speed:pace, ref:vel, scale:o.scale, weaponRate:o.weaponRate, werewolfRun:o.werewolfRun});
    if(o.lead && k==='move') r=this.followRate(r, +o.lead.rate, +o.lead.dist);
    return o.exact? r : this.rateStep(r);
  },
  /** How much longer than the clip's an actor's stride is drawn: its race's weight (npc.rs stretches the body
   *  across by it, along the walk too) times its reference's scale. 1 when neither is known. Since the pace is
   *  multiplied by the weight as the game has it (`speeds`, cs-ghidra/archive/r33.md), a rate against the clip alone
   *  played a Nord's legs 25% faster than the ground they covered. */
  stretch(key){
    const S=WgScripts, A=S.actors && S.actors.get(key), r=S.inst && S.inst.get(key);
    const w=A && A.move && +A.move.weight>0 && !A.move.creature? +A.move.weight : 1;
    const sc=r && +r.scale>0? +r.scale : 1;
    return w*sc;
  },
  /** The AI's looping walk off the actor, back to its idle (the plain one, the mesh's own; in water IdleSwim and so on:
   *  `chooseIdle` with no index, played looping when it is not the plain Idle); an idle it chose is left to end. The
   *  storm idle turns nobody (cs-ghidra/archive/r74_todo_guesses.md 5.2). */
  still(key, A){
    const cur=this.own(key);
    if(cur && cur.loops!==Infinity) return;
    const g=A? this.chooseIdle(0, false, this.idleState(A)) : 'Idle';
    if(g!=='Idle'){ this.loop(key, g, 0); return; }
    if(cur) WgScripts.stopAnim(key, cur.group);
  },
  /** An idle played once on the actor by the AI (a wanderer's wait): `group` (Idle2 ... Idle9, `pickIdle`'s) as the game
   *  picks it for the actor `A` (`chooseIdle`: in water IdleSwim, and so on). False when it is not played. */
  idle(key, group, A){
    if(this.scripted(key) || !group) return false;
    const m=/^idle(\d)$/i.exec(group);
    if(m && A) group=this.chooseIdle(+m[1]-1, true, this.idleState(A));
    const model=WgScripts.modelOfKey(key);
    if(this.lacks.has(model+'|'+group.toLowerCase())) return false;
    const cur=this.own(key); if(cur) WgScripts.stopAnim(key, cur.group);
    WgScripts.playAnim(key, group, 0, 1, 'AI', {quiet:true, onLack:()=>this.lacks.add(model+'|'+group.toLowerCase())});
    return true;
  },
};
