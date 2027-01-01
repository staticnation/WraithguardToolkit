/* Wraithguard: the magic effects the Preview keeps on an actor beyond its health, magicka, fatigue and resistances
   (viewer-shell/cs-ghidra/archive/r45_magic.md 2, 3), for the spells its fights cast (92_wg_combat.js `effects` hands them here):
   - the effects the game keeps as a magnitude on the actor (its counters): Swift Swim (1), Water Walking (2), Jump (9),
     Levitate (10), Slow Fall (11), Invisibility (39), Chameleon (40), Sanctuary (42), Paralyze (45) and Silence (46).
     Each is rolled once as it starts (resisted by its slot: Paralyze by Resist Paralysis as a chance, Silence by Resist
     Magicka as a chance, the others never), added to the counter for its duration and taken back at its end. A NoMagnitude
     effect (Water Walking, Invisibility, Paralyze, Silence) counts 1. What reads them: `chameleon`, `invisible`,
     `sanctuary`, `unseen` (for the AI and the hit roll), `paralyzed` (the actor does nothing: 73_wg_scripts.js
     `actorStep`), `silenced` (its cast chance is 0: 92_wg_combat.js `castChance`), and the player's body
     (71_wg_walk.js: Levitate, Jump, Swift Swim, Water Walking, Slow Fall add to its own);
   - Charm (44): an NPC's disposition up by the magnitude, capped so the total stays at or under 100, taken back at its
     end (the Preview has no disposition of its own: 50, as the fight score takes none);
   - Command Creature and Humanoid (118, 119): a creature (118) or an NPC (119), not the player, whose level is at most
     the magnitude follows the caster (a follow package; it stops fighting the caster) and goes back to its own package
     at the end; a weaker magnitude drops the effect;
   - Summons (102-116, 134, 137-142): the creature the effect's GMST names (`magic_ids`) is placed by the caster and
     follows it; it is taken away at the end, or when the caster dies;
   - Bound items (120-125, 127-131): the item the GMST names joins the caster's inventory (a weapon is held in place of
     its own, which comes back at the end); a beast race is refused Bound Helm and Bound Boots (sNotifyMessage13/14);
   - Calm, Frenzy, Demoralize and Rally Humanoid and Creature (49-56) and Turn Undead (101) (cs-ghidra/archive/r52_magic.md):
     Calm takes the magnitude off the actor's Fight, Frenzy adds it; Demoralize and Turn Undead add it to Flee, Rally
     takes it off; resisted by Resist Magicka, truncated toward zero, undone at the end. A Humanoid one ends at once on
     a creature, a Creature one on anything else, Turn Undead on anything but an Undead creature (type 2). While a Calm
     runs, an actor in combat is made to stop (every frame);
   - Dispel (57), Cure Common Disease (69), Cure Blight Disease (70) and Remove Curse (100) take spells off by type
     (`removeType`, the game's 0x4556c0): every running spell of type 0, 3, 2 or 4, each on its own roll rand%100 <= the
     chance (the cures' 100), all its effects ended and taken back; the cures and Remove Curse also take the disease,
     blight or curse out of the actor's own spell list; a blight with Corprus is spared. Dispel's and Remove Curse's
     chance is one number each shared by every actor and cast (`dispelChance` 0x7c830c, `removeCurseChance` 0x7c8310,
     cs-ghidra/archive/r70_open_rows.md): 0 as the page starts, never reset (not by a cast, an effect's end, a load or a new game)
     and not saved; each frame the effect runs adds its magnitude (rolled again each frame) x the frame's seconds cut to a
     whole number, then rolls when it is over 0 (`chanceStep`; cs-ghidra/archive/r52_magic.md: Remove Curse runs every frame;
     r74_todo_guesses §1: a Dispel's own spell is not spared, and after each removal the walk starts again at the first
     spell, so the survivors are rolled again). The Code Patch's fix 21 (Dispel only):
     one try at the rolled magnitude and the number cleared. Cure Poison
     (72) and Cure Paralyzation (73) end every Poison (27) or Paralyze (45) at once;
   - Invisibility ends (`cancelInvis`, cs-ghidra/archive/r52_followups.md 4) while its actor swings down, hits or casts, and as
     it activates something, drinks a potion, tries a lockpick or probe, casts from an enchanted item or tries a repair
     tool; Chameleon stays (Play has no alchemy or recharge window, the other two);
   - Lock (12) and Open (13) on a door or container (`lockable`) that a script's Cast or the player's spell names
     (`lockOpen`, cs-ghidra/archive/r52_followups.md 3); the player's Open on another's is a Trespass (95_wg_play_fight.js
     `openAt`).
   A recast of the same spell by the same caster replaces what it had on that actor (cs-ghidra/archive/r30.md 2); a Bound effect is
   NonRecastable (flag 0x4000): the one running stays and the recast lands nothing.
   Not modeled: the fade of an invisible or chameleon model (`alpha` gives the game's numbers, nothing draws them),
   Levitate refused by DisableLevitation (no such switch in the Preview), and these effects the
   game was read for but the Preview has no place for (cs-ghidra/archive/r52_magic.md, cs-ghidra/archive/r46_todo.md 6): Light's radius, Night Eye,
   Corprus, Vampirism. Sun Damage (135) is 92_wg_combat.js's, a health loss scaled by `sunScale`. Soultrap (58) fills
   its caster's smallest fitting gem as its creature dies
   (95_wg_play_craft.js `trap`, cs-ghidra/magic.md 8.9). Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page. */
'use strict';

const WgMagic={
  /** The counters (cs-ghidra/archive/r45_magic.md 2: the actor record's +0x324, +0x32c, +0x328, +0x330, +0x334, slow fall's entry, +0x34c, +0x31c,
   *  +0x2f4, +0x348, +0x340), by effect id. */
  COUNTER:{0:'waterBreathing', 1:'swiftSwim', 2:'waterWalking', 9:'jump', 10:'levitate', 11:'slowFall', 39:'invisibility', 40:'chameleon',
    42:'sanctuary', 45:'paralyze', 46:'silence', 47:'blind'},
  NOMAG:new Set([0, 2, 39, 45, 46]),   // the effect table's NoMagnitude bit (0x8): the counter takes 1
  /** The spell type each list removal takes (0x4556c0) and its chance: null = the effect's shared number (`chanceStep`). */
  BY_TYPE:{57:[0, null], 69:[3, 100], 70:[2, 100], 100:[4, null]},
  BY_EFFECT:{72:27, 73:45},          // Cure Poison, Cure Paralyzation (0x455880, 100%)
  /** Calm, Frenzy, Demoralize, Rally and Turn Undead (cs-ghidra/archive/r52_magic.md): [the rating (1 Fight, 2 Flee), its sign, the kind
   *  it takes: h a humanoid (no creature), c a creature, u an Undead creature]. */
  MIND:{49:[1, -1, 'h'], 50:[1, -1, 'c'], 51:[1, 1, 'h'], 52:[1, 1, 'c'], 53:[2, 1, 'h'], 54:[2, 1, 'c'], 55:[2, -1, 'h'],
    56:[2, -1, 'c'], 101:[2, 1, 'u']},
  TELEPORT:{60:'mark', 61:'recall', 62:'divine', 63:'almsivi'},   // the player's alone, done once as they land (cs-ghidra/archive/r45_magic.md)
  ids:new Map(),                     // effect id -> [record ids] (`magic_ids`: the GMSTs 1457-1490)
  /** Dispel's and Remove Curse's chances (cs-ghidra/archive/r70_open_rows.md: the game's 0x7c830c and 0x7c8310): one number each,
   *  shared by every actor, caster and cast, 0 as the program (the page) starts and never reset or saved. */
  dispelChance:0,
  removeCurseChance:0,

  summon(e){ return (e>=102 && e<=116) || e===134 || (e>=137 && e<=142); },
  bound(e){ return (e>=120 && e<=125) || (e>=127 && e<=131); },
  /** Whether this effect is kept here (92_wg_combat.js `effects` hands it over). */
  handles(e){
    return this.COUNTER[e]!=null || e===44 || e===118 || e===119 || this.summon(e) || this.bound(e) ||
      this.BY_TYPE[e]!=null || this.BY_EFFECT[e]!=null || this.MIND[e]!=null || this.TELEPORT[e]!=null || e===58;
  },
  C(){ return typeof WgCombat==='object'? WgCombat : null; },
  name(D){ return D.key==='player'? 'the player' : D.id; },

  /* ---- the data (`scene_scripts`: `magic_ids`, `actor_beast`, `actor_afflictions`) ---- */
  /** Read in 73_wg_scripts.js `readScene`: a beast-race NPC's def gets `beast`, an actor's own blights, diseases and
   *  curses `afflictions` [[spell id, type, has Corprus]]; returns {ids:{effect: [record ids]}}. */
  readTables(tb, rows){
    for(const [row] of tb.actor_beast||[]) if(rows[row]) rows[row].beast=true;
    for(const [row, k, type, corprus] of tb.actor_afflictions||[]) if(rows[row]) (rows[row].afflictions=rows[row].afflictions||[]).push([k, type, !!corprus]);
    const ids={};
    for(const [e, id] of tb.magic_ids||[]) (ids[e]=ids[e]||[]).push(String(id));
    return {ids};
  },
  learn(m){ for(const [e, list] of Object.entries((m && m.ids)||{})) this.ids.set(+e, list); },
  def(S, A){ return A && A.id && S.actorDefs? S.actorDefs.get(A.id) : null; },
  /** Its own blights, diseases and curses still on it: [[id, type, corprus]] (its record's, less what a cure took). */
  afflictions(S, A){
    if(!A._ill){ const d=this.def(S, A); A._ill=((d && d.afflictions)||[]).map(x=>x.slice()); }
    return A._ill;
  },

  /* ---- the queries ---- */
  /** A counter's sum now (0 for none): 'chameleon', 'invisibility', 'sanctuary', 'paralyze', 'silence', 'levitate',
   *  'waterWalking', 'waterBreathing', 'jump', 'slowFall', 'swiftSwim'. The effects alone; `chameleon` and `invisible` add the player's
   *  test switches. */
  mag(A, name){ return (A && A._mgc && +A._mgc[name])||0; },
  /** Chameleon in percent (the game's +0x31c, not capped): the effects on it, and for the player the Scripts panel's
   *  test switch (77_wg_ai.js `playerChameleon`) as well. The AI's sight and greeting tests treat over 74 as unseen;
   *  the hit roll takes min(100, fCombatInvisoMult x it) off (92_wg_combat.js `hitChance`, through the slot `resist` reads). */
  chameleon(A){
    let v=this.mag(A, 'chameleon');
    if(A && (A.key==='player' || A.player) && typeof WgAI==='object') v+=+WgAI.playerChameleon||0;
    return v;
  },
  /** Invisibility on it (the game's +0x34c nonzero): an effect, or for the player the test switch. */
  invisible(A){
    if(this.mag(A, 'invisibility')>0) return true;
    return !!(A && (A.key==='player' || A.player) && typeof WgAI==='object' && WgAI.playerInvisible);
  },
  /** Sanctuary's magnitude (+0x2f4): what an attacker's hit chance loses (`hitChance`, through the slot `resist` reads). */
  sanctuary(A){ return this.mag(A, 'sanctuary'); },
  /** Not seen by the AI's tests (cs-ghidra/archive/r27.md 6, cs-ghidra/archive/r42_fight.md 3): invisible, or Chameleon over 74. */
  unseen(A){ return this.invisible(A) || this.chameleon(A)>74; },
  paralyzed(A){ return this.mag(A, 'paralyze')>0; },
  silenced(A){ return this.mag(A, 'silence')>0; },
  /** The model's opacity the game gives it (0x542030; not drawn by the Preview): invisible 0.25 for the player, 0.05 for
   *  another actor (cs-ghidra/archive/r52_followups.md 4), 1 once the Invisibility is gone; else Chameleon (`chameleon`
   *  0x460be0, cs-ghidra/magic.md 8): its sum held at most 75, and the player's at least 25, then 1 - sum / 100, so a
   *  model never goes below 0.25 and the player shows 0.75 or less from its first point; with no Chameleon, 1. */
  alpha(A){
    if(this.invisible(A)) return A && (A.key==='player' || A.player)? 0.25 : 0.05;
    const v=this.chameleon(A);
    if(!(v>0)) return 1;
    let n=Math.min(75, v);
    if(A && (A.key==='player' || A.player)) n=Math.max(25, n);
    return 1-n/100;
  },
  /** Whether effect `e` is running on it (one kept here, or a health, magicka, fatigue, resist or weakness one). */
  has(A, e){ return !!A && (((A._mg||[]).some(x=>x.e===e)) || ((A.dots||[]).some(x=>x.e===e))); },

  /* ---- Sun Damage (135, 0x464bb0; `calcSunDamageScalar` 0x440630; cs-ghidra/archive/r52_magic.md, cs-ghidra/magic.md) ---- */
  /** The share of a Sun Damage's magnitude lost as health each second now, 0..1 (92_wg_combat.js `effects`, `dotsFrame`;
   *  never resisted). 0 with no sky and indoors, unless the room behaves as outdoors; else max(glare x day,
   *  fMagicSunBlockedMult x day). `day` is the sun's visibility by the clock (25_sky.js `sunVis`: 0 at night, up over
   *  Sunrise Duration, 1 until Sunset Time, down over Sunset Duration); `glare` the weather's Glare View, blended to the
   *  incoming weather's by the transition over its Clouds Maximum Percent (25_sky.js `cloudOpacity`: the incoming value
   *  once past it). */
  sunScale(){
    const K=typeof Sky==='object'? Sky : null; if(!K || !K.has || !K.has()) return 0;
    const R=typeof App==='object' && App? App.R : null, room=R && R.opts && R.opts.room;
    if(room && !room.quasi) return 0;
    const T=K.timing(), h=K._hourSeen!=null? K._hourSeen : K.hour, day=K.sunVis(((+h||0)%24+24)%24, T);
    if(!(day>0)) return 0;
    const gv=w=>{ const wi=K.data.ini.weathers[w]; return wi && wi.glareView!=null && isFinite(wi.glareView)? Math.max(0, Math.min(1, +wi.glareView)) : 1; };
    let glare=gv(K.weather);
    if(K.next && K.blend>0 && K.next!==K.weather){
      const c=(K.data.ini.weathers[K.next]||{}).cloudsMaxPercent;   // 1 when the ini has none, as 25_sky.js `ramp` takes it
      glare+=(gv(K.next)-glare)*K.cloudOpacity(K.blend, c!=null && isFinite(c)? +c : 1);
    }
    return Math.max(0, Math.min(1, Math.max(glare*day, this.sunBlocked()*day)));
  },
  /** fMagicSunBlockedMult (GMST 1495): the load order's in Play (all its settings), else the exe's own default, 0.5
   *  (its settings table, 0x79bccc). */
  sunBlocked(){
    const g=typeof WgMenus==='object' && WgMenus.D && WgMenus.D.gmst, v=g? g.fmagicsunblockedmult : null;
    return v!=null && v!=='' && isFinite(v)? +v : 0.5;
  },

  /* ---- landing ---- */
  /** Effect `e` of spell `k` (null: not a spell) from `A` lands on `D`: [least, most], `dur` seconds. */
  land(S, A, D, e, lo, hi, dur, k){
    const C=this.C(); if(!D || D.dead || !C) return;
    if(this.TELEPORT[e]!=null){ if(D.key==='player' && typeof WgPlay==='object' && WgPlay.on && WgPlay.teleport) WgPlay.teleport(this.TELEPORT[e]); return; }
    if(this.BY_EFFECT[e]!=null) return this.removeEffect(S, D, this.BY_EFFECT[e], e);
    if(this.BY_TYPE[e]!=null){
      const [type, chance]=this.BY_TYPE[e];
      const fix21=e===57 && typeof WgCodePatch==='object' && WgCodePatch.on(21);
      // With a duration, Dispel and Remove Curse run every frame (0x461cc0, 0x461d40; cs-ghidra/archive/r52_magic.md,
      // r70): kept for it, `frame` rolls the magnitude again each frame (neither has AppliedOnce, r74_todo_guesses §1.2),
      // adds and rolls. Guess (TODO.md "Dispel and Remove Curse"): one whose range is 0 is kept all the same.
      if(chance==null && !fix21 && dur>=1){
        const was=(D._mg||[]).find(x=>x.e===e && x.k===k && k!=null && x.by===A);
        if(was) this.end(S, D, was, 'recast');
        (D._mg=D._mg||[]).push({e, k, by:A, left:dur, dur, lo, hi});
        return;
      }
      const m=C.roll(lo, hi); if(!(m>0)) return;
      if(chance!=null){ this.removeType(S, D, type, chance, e); return; }   // the cures: 100, once
      // The Code Patch's fix 21 (0x461cc0): a Dispel tries once at its rolled magnitude, and the shared number is cleared.
      if(fix21){ this.removeType(S, D, type, m, e); this.dispelChance=0; return; }
      // Guess (TODO.md "Dispel and Remove Curse"): with no duration the effect runs as one second, its magnitude whole
      // (one roll, r74_todo_guesses §1.2).
      this.chanceStep(S, D, e, m, 1);
      return;
    }
    // An effect that lasts: no duration, nothing (it starts and ends at once).
    if(!(dur>=1)) return;
    const was=(D._mg||[]).find(x=>x.e===e && x.k===k && k!=null && x.by===A);
    if(was && this.bound(e)){ S.say(D.id, 'do', this.label(e)+' is already on '+this.name(D)+' (not recast)'); return; }
    if(was) this.end(S, D, was, 'recast');
    // Calm and the rest end at once on the wrong kind of actor (cs-ghidra/archive/r52_magic.md): before anything is rolled.
    if(this.MIND[e]!=null && !this.mindTakes(S, D, e)) return;
    // Resisted (92_wg_combat.js `resistRoll`): Paralyze and Silence by a chance, Charm, Calm to Rally and Turn Undead by
    // Resist Magicka; the others never.
    const r=C.resistSlot(e)>=0? C.resistRoll(A, D, e, k) : 0;
    if(r>=100-0.001){ S.say(D.id, 'do', this.name(D)+' resists '+this.label(e)); return; }
    const rolled=C.roll(lo, hi);
    const x={e, k, by:A, left:dur, dur};
    if(this.COUNTER[e]!=null){
      x.v=this.NOMAG.has(e)? 1 : rolled*(1-r/100);
      if(!(x.v>0)) return;
      x.name=this.COUNTER[e];
      this.add(D, x.name, x.v);
      if(e===45 && D._cb){ D._cb.swing=null; D._cb.cast=null; }
    }else if(e===44){
      // Charm (0x4611f0, through 0x54dc90): NPCs only, the total kept at or under 100.
      if(D.key==='player' || D.tag!=='NPC_') return;
      const now=D.disp==null? 50 : +D.disp;
      x.v=Math.max(0, Math.min(rolled*(1-r/100), 100-now));
      D.disp=now+x.v;
    }else if(e===118 || e===119){
      // Command (0x4651c0): a creature for 118, an NPC for 119, never the player; level at most the magnitude.
      if(D.key==='player' || D===A || D.tag!==(e===118? 'CREA' : 'NPC_')) return;
      const lvl=(D.fight && +D.fight.level)||1;
      if(!(rolled>0) || rolled<lvl){ S.say(D.id, 'do', this.label(e)+' '+rolled+' is too weak for '+this.name(D)+' (level '+lvl+')'); return; }
      x.ai=D.ai; x.packages=D.packages;
      D.ai={kind:'follow', who:A.t, left:Infinity, goal:null, repeat:false, done:false, args:[], own:true}; D._route=null;
      if(D.enemies) D.enemies=D.enemies.filter(t=>!S.sameRef(t, A.t));
      if(D.combat && S.sameRef(D.combat, A.t)) D.combat=null;
    }else if(this.MIND[e]!=null){
      // Fight or Flee up or down by the magnitude, cut toward zero (a whole-number field: cs-ghidra/archive/r52_magic.md); undone at `end`.
      const [i, sign]=this.MIND[e];
      x.rate=i; x.v=Math.trunc(sign*rolled*(1-r/100));
      D.rates=(D.rates||[0, 0, 0, 0]).slice(); D.rates[i]=(+D.rates[i]||0)+x.v;
    }else if(e===58){
      // Soultrap (0x463270, cs-ghidra/magic.md 8.9): only on a creature with a soul; the gem is filled as it dies (`frame`).
      const P=typeof WgPlayCraft==='object'? WgPlayCraft : null;
      if(D.tag!=='CREA' || !P || !(P.soulOf(D.id)>0)){ if(A && A.key==='player' && P) P.say(P.word('sMagicInvalidTarget', 'Invalid target.')); return; }
    }else if(this.summon(e)){
      if(!this.spawn(S, A, D, x)) return;
    }else if(this.bound(e)){
      if(!this.equip(S, D, x)) return;
    }
    (D._mg=D._mg||[]).push(x);
    S.say(D.id, 'do', this.label(e)+(x.v!=null && !this.NOMAG.has(e)? ' '+Math.round(x.v*10)/10 : '')+' on '+this.name(D)+' for '+dur+' s');
  },
  add(D, name, v){ (D._mgc=D._mgc||{})[name]=(+D._mgc[name]||0)+v; },
  label(e){
    const L={1:'Swift Swim', 2:'Water Walking', 9:'Jump', 10:'Levitate', 11:'Slow Fall', 39:'Invisibility', 40:'Chameleon',
      42:'Sanctuary', 44:'Charm', 45:'Paralyze', 46:'Silence', 57:'Dispel', 69:'Cure Common Disease', 70:'Cure Blight Disease',
      72:'Cure Poison', 73:'Cure Paralyzation', 100:'Remove Curse', 118:'Command Creature', 119:'Command Humanoid',
      60:'Mark', 61:'Recall', 62:'Divine Intervention', 63:'Almsivi Intervention', 12:'Lock', 13:'Open', 49:'Calm Humanoid', 50:'Calm Creature', 51:'Frenzy Humanoid', 52:'Frenzy Creature',
      53:'Demoralize Humanoid', 54:'Demoralize Creature', 55:'Rally Humanoid', 56:'Rally Creature', 101:'Turn Undead'};
    return L[e] || (this.summon(e)? 'Summon' : this.bound(e)? 'Bound item' : 'effect '+e)+' ('+e+')';
  },

  /* ---- summons and bound items ---- */
  /** Where a summon appears (`game_summonCreature` 0x4664c0, `game_placeAtActor_pickLogic` 0x45d7a0; cs-ghidra/archive/r58_open.md 2):
   *  132.6 units from the caster, in front, else to its left, its right, behind, the first with no wall on the way and
   *  ground under it, set down on that ground; with none, the caster's own place. The creature's width (which lengthens
   *  the game's rays) is not known here. */
  PLACE:132.6,
  placeBy(S, t){
    const p=S.posOf(t), r=S.rotOf(t), d=this.PLACE, W=typeof WgWalk==='object'? WgWalk : null, A=typeof App==='object'? App : null;
    const o=(A && A._scene && A._scene.origin)||[0,0], drop=(typeof WgAI==='object' && +WgAI.gs.ai.fFallDamageDistanceMin)||300;
    for(const [x, y] of [[0, 1], [-1, 0], [1, 0], [0, -1]]){
      const v=S.local? S.local(r, [x*d, y*d, 0]) : [x*d, y*d, 0], q=[p[0]+v[0], p[1]+v[1], p[2]];
      if(W && W.aiBlocked && W.aiBlocked([p[0]-o[0], p[1]-o[1], p[2]], v[0], v[1])) continue;
      const gz=A && A.R && A.R.groundZ? A.R.groundZ(q[0]-o[0], q[1]-o[1]) : null;
      const floor=W && W.aiFloor? W.aiFloor(q[0]-o[0], q[1]-o[1], p[2]+100, gz) : gz;
      // Outdoors a spot passes when the land is not a damaging fall below; otherwise something must be right under it.
      if(gz!=null? p[2]-gz>=drop && !(floor!=null && p[2]-floor<64) : floor!=null && p[2]-floor>=64) continue;
      if(floor!=null) q[2]=floor;
      return q;
    }
    return p.slice();
  },
  /** A summon starts (0x4664c0): its creature placed by the caster (`placeBy`), taken by the scene like a PlaceAtMe; it
   *  follows the caster once its record is read (`frame`). */
  spawn(S, A, D, x){
    const id=(this.ids.get(x.e)||[])[0];
    if(!id){ S.say(D.id, 'do', this.label(x.e)+': its GMST names no creature (the load order sets none)'); return false; }
    const t=D.t, r=S.rotOf(t);
    const ref={id, pos:this.placeBy(S, t), rot:[r[0]||0, r[1]||0, r[2]||0], scale:1, key:'scr:'+(++S._placeN), cell:S.cellOf? S.cellOf(t) : null,
      from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
    S.placed.push(ref); S._dirtyScene=true;
    x.ref=ref; x.joined=false;
    return true;
  },
  /** A bound item starts (0x465b70 weapons, 0x466270 armor): into the caster's inventory, a weapon held in place of its
   *  own. Bound Helm and Bound Boots are refused a beast race (state 6). */
  equip(S, D, x){
    const list=this.ids.get(x.e)||[];
    if(!list.length){ S.say(D.id, 'do', this.label(x.e)+': its GMST names no item (the load order sets none)'); return false; }
    if(x.e===128 || x.e===129){
      const M=typeof WgMenus==='object'? WgMenus : null, d=D.key==='player'? M && M.rec && M.rec('races', D.race) : this.def(S, D);
      if(d && d.beast){
        if(D.key==='player') M.say(M.word(x.e===128? 'sNotifyMessage13' : 'sNotifyMessage14', 'A beast race cannot wear this.'));
 S.say(D.id, 'do', this.name(D)+' cannot wear '+(x.e===128? 'the Bound Helm' : 'the Bound Boots')+' (a beast race)'); return false; }
    }
    if(D.items) for(const id of list) D.items.set(id, (D.items.get(id)||0)+1);
    x.items=list.slice();
    const C=this.C();
    if(C && (x.e>=127 || D.key==='player')) x.was=C.wearBound(S, D, x.items);
    else if(x.e<=125){
      const gr=D.fight && (D.fight.gear=D.fight.gear||{weapon:'', ar:0, shield:false, ammo:'', ammoCount:0, _bare:true});
      if(gr){ x.held={weapon:gr.weapon, cond:gr.cond}; gr.weapon=list[0]; gr.cond=null; if(D._cb){ D._cb.mode=null; D._cb.drawn=false; } }
    }
    return true;
  },

  /* ---- ending ---- */
  /** An effect kept here ends (its time up, a recast, a Dispel or cure, its caster's death): what it changed taken back. */
  end(S, D, x, why){
    const i=(D._mg||[]).indexOf(x); if(i<0) return;
    D._mg.splice(i, 1);
    if(x.name) this.add(D, x.name, -x.v);
    else if(x.e===44) D.disp=(D.disp==null? 50 : +D.disp)-x.v;
    else if(x.rate!=null){ D.rates=(D.rates||[0, 0, 0, 0]).slice(); D.rates[x.rate]=(+D.rates[x.rate]||0)-x.v; }
    else if(x.e===118 || x.e===119){ D.ai=x.ai||null; D.packages=x.packages||null; D._route=null; }
    else if(x.ref){
      const j=S.placed.indexOf(x.ref); if(j>=0) S.placed.splice(j, 1);
      if(S.disabled) S.disabled.add(x.ref.key);
      if(S.actors) S.actors.delete(x.ref.key);
      S._dirtyScene=true;
    }else if(x.items){
      if(D.items) for(const id of x.items){ const n=(D.items.get(id)||0)-1; if(n>0) D.items.set(id, n); else D.items.delete(id); }
      if(x.was && this.C()) this.C().endBound(S, D, x.items, x.was);
      const gr=D.fight && D.fight.gear;
      if(x.held && gr && gr.weapon===x.items[0]){
        if(gr._bare) D.fight.gear=null; else { gr.weapon=x.held.weapon; gr.cond=x.held.cond; }
        if(D._cb){ D._cb.mode=null; D._cb.drawn=false; }
      }
    }
    if(why!=='recast') S.say(D.id, 'do', this.label(x.e)+' ends on '+this.name(D)+(why && why!=='time'? ' ('+why+')' : ''));
  },
  /** Each frame (73_wg_scripts.js): every actor's effects counted down (the last frame cut to what is left) and ended at
   *  0; a summon ends with its caster's death, and follows its caster once the scene has its creature. Invisibility ends
   *  while its actor swings down, hits or casts (0x460d30, cs-ghidra/archive/r52_followups.md 4: the swing past its release, the
   *  whole cast); a Calm stops its actor's fight; a Dispel or Remove Curse rolls its magnitude again, adds to its shared
   *  number and rolls against it (`chanceStep`; cs-ghidra/archive/r52_magic.md, r70, r74_todo_guesses §1); a Dispel can take
   *  its own spell off. */
  frame(S, dt){
    for(const D of S.actors.values()){
      const cb=D._cb;
      if(cb && (cb.cast || (cb.swing && cb.swing.phase==='swing')) && this.mag(D, 'invisibility')>0) this.cancelInvis(S, D, cb.cast? 'it casts' : 'it attacks');
      if(!D._mg || !D._mg.length) continue;
      for(const x of D._mg.slice()){
        if(D._mg.indexOf(x)<0) continue;   // ended meanwhile (a Remove Curse this frame)
        if((x.e===49 || x.e===50) && !D.dead && S.inCombat && S.inCombat(D)){
          S.combatEnd(D); S.say(D.id, 'do', this.label(x.e)+': '+this.name(D)+' stops fighting');
        }
        if(x.e===57 || x.e===100){ this.chanceStep(S, D, x.e, x.lo!=null? this.C().roll(x.lo, x.hi) : x.m, dt); if(D._mg.indexOf(x)<0) continue; }
        if(x.ref && !x.joined && S.actorDefs.has(x.ref.id)){
          const B=S.actorOf({key:x.ref.key, id:x.ref.id, ref:x.ref}, true);
          if(B){ x.joined=true; B.ai={kind:'follow', who:D.t, left:Infinity, goal:null, repeat:false, done:false, args:[], own:true}; B.summonedBy=D.key; }
        }
        // Soultrap: once its creature is dead, the caster's gems are searched and the effect ends, filled or not (8.9).
        if(x.e===58 && D.dead){ if(typeof WgPlayCraft==='object') WgPlayCraft.trap(S, D, x); this.end(S, D, x, 'its creature died'); continue; }
        x.left-=Math.min(dt, x.left);
        if(x.ref && D.dead) this.end(S, D, x, 'its caster died');
        else if(x.left<=0) this.end(S, D, x, 'time');
      }
    }
  },
  /** Whether a Calm, Frenzy, Demoralize, Rally or Turn Undead holds on `D` (cs-ghidra/archive/r52_magic.md): a Humanoid one ends at once
   *  on a creature, a Creature one on anything else (the player and NPCs), Turn Undead on anything but a creature whose
   *  record type is Undead (2: the creature's type comes from `actor_fight`; a page that has none is told so). */
  mindTakes(S, D, e){
    const kind=this.MIND[e][2], crea=D.tag==='CREA', no=why=>{ S.say(D.id, 'do', this.label(e)+' ends at once on '+this.name(D)+' ('+why+')'); return false; };
    if(kind==='h') return crea? no('a creature') : true;
    if(!crea) return no(kind==='c'? 'not a creature' : 'not an Undead creature');
    if(kind==='c') return true;
    const sh=D.fight && D.fight.sheet, type=sh && sh.type;
    if(type==null) return no('its creature type is not sent to the page');
    return type===2? true : no('not Undead');
  },
  /** Every Invisibility on `D` ends (cancelInvis 0x52d200, cs-ghidra/archive/r52_followups.md 4: as it activates something
   *  (73_wg_scripts.js, 95_wg_play.js `activate`), drinks a potion (92_wg_combat.js `drink`), tries a lockpick or probe
   *  (95_wg_play_fight.js `useTool`), casts from an enchanted item (95_wg_play_fight.js `useItem`) or tries a repair tool
   *  (95_wg_play_services.js `useTool`); `frame` as it swings or casts. Play has no alchemy window and no recharge with a
   *  soul gem, the other two): the spells' and potions' (`end`), and the share its worn constant enchantments put on
   *  (92_wg_combat.js `enchApply`), which comes back only when they are put on again. Chameleon is not touched. Answers
   *  how many ended. */
  cancelInvis(S, D, why){
    if(!D) return 0;
    let n=0;
    for(const x of (D._mg||[]).slice()) if(x.e===39){ n++; this.end(S, D, x, why); }
    if(D._enchDid){
      const keep=[];
      for(const d of D._enchDid){ if(d[0]==='mg' && d[1]==='invisibility'){ n++; this.add(D, 'invisibility', -d[2]); } else keep.push(d); }
      if(keep.length!==D._enchDid.length){ D._enchDid=keep; S.say(D.id, 'do', 'Invisibility (worn) ends on '+this.name(D)+' ('+why+')'); }
    }
    return n;
  },
  /** Whether Lock and Open take reference `t` (0x45f9a0, 0x45fb40: a door or a container, cs-ghidra/archive/r52_followups.md
   *  3): a placed door (the scene's reference has a door record, `doorDef`, or a load door, `door`) or one whose base is
   *  a container (`actorDefs`' CONT). */
  lockable(S, t){
    if(!t || t.player) return false;
    const r=S.refOf? S.refOf(t) : null, def=S.actorDefs && S.actorDefs.get(String(t.id||'').toLowerCase());
    return !!(t.door || t.doorDef || (r && (r.door || r.doorDef)) || (def && def.tag==='CONT'));
  },
  /** Lock (12) and Open (13) land on reference `t` with magnitude `m` (cs-ghidra/archive/r52_followups.md 3), on the Preview's
   *  lock levels (73_wg_scripts.js `lockState`: the plugins', then a script's Lock and Unlock). Only a door or a container
   *  (`lockable`); anything else is told so and left. Lock leaves an organic container alone (its base's vfunc +0x174,
   *  the CONT Organic flag 0x1, `actorDefs`' `organic`; cs-ghidra/archive/r69_open_rows.md); Open does not ask. Lock locks at the
   *  magnitude when the object is unlocked or its level is lower, never lowering one. Open needs lock data already (a plugin's lock or trap, or a level a script set) and unlocks when the
   *  level is at most the magnitude ("Open Lock", sMagicOpenSuccess); it leaves the trap alone. The player's Open on
   *  another's thing is a Trespass (95_wg_play_fight.js `openAt`). Answers the log text. */
  lockOpen(S, t, e, m){
    if(!t || !t.key || !(m>0)) return '';
    const st=S.lockState(t), lv=st.locked? st.level : 0, who=t.id||'it';
    if(!this.lockable(S, t)) return (e===12? 'Lock ' : 'Open ')+m+': '+who+' is no door or container';
    if(e===12){
      // Refused without a word to the player; the hit is still seen and heard (`castAtObject`; cs-ghidra/archive/r72_guesses_and_rows.md 6, H).
      const def=S.actorDefs && S.actorDefs.get(String(t.id||'').toLowerCase());
      if(def && def.tag==='CONT' && def.organic) return 'Lock '+m+': '+who+' is an organic container (Lock leaves it)';
      if(lv>0 && lv>=m) return 'Lock '+m+': '+who+' stays locked at '+lv;
      S.locks.set(t.key, m); return 'Lock '+m+': '+who+' locked at '+m;
    }
    if(!st.data) return 'Open '+m+': '+who+' has no lock';
    if(lv>m) return 'Open '+m+': too weak for '+who+'\'s lock ('+lv+')';
    S.unlockRef(t); return 'Open '+m+': '+who+' unlocked (sMagicOpenSuccess)';
  },
  /** A script's Cast at a reference that is no actor, or the player's spell at what stands under the view
   *  (95_wg_play_fight.js `openAt`): the spell's Touch and Target Lock and Open land on it (`lockOpen`),
   *  each magnitude rolled once. The magnitudes come with the spells the scene's actors cast (`spellDefs`); a spell only
   *  `spellFx` knows is told so. The effect's hit shows and sounds whatever came of it, a refused Lock's too, but an
   *  organic container does not glow (cs-ghidra/archive/r72_guesses_and_rows.md 6, H): the Preview's glow and Alteration's hit sound, the
   *  school of both. Answers the log text, '' when the spell has neither effect. */
  castAtObject(S, t, k){
    const fx=S.spellFx && S.spellFx.get(k);
    if(!fx || !fx.list.some(([e, rg])=>(e===12 || e===13) && rg>0)) return '';
    const sp=S.spellDefs && S.spellDefs.get(k), C=this.C();
    if(!sp || !C) return 'its Lock and Open magnitudes are not sent to the page';
    const out=[];
    for(const [e, , range, , , lo, hi] of sp.effects) if((e===12 || e===13) && range>0){ const txt=this.lockOpen(S, t, e, C.roll(lo, hi)); if(txt) out.push(txt); }
    if(out.length){
      const def=S.actorDefs && S.actorDefs.get(String(t.id||'').toLowerCase());
      if(S.flash && !(def && def.organic)) S.flash(t);
      if(S.sound) S.sound('alteration hit', 1, t, 1);
    }
    return out.join('; ');
  },
  /** One frame of a Dispel (57) or Remove Curse (100) of magnitude `m` on `D` (cs-ghidra/archive/r70_open_rows.md): `m` x `secs`
   *  cut to a whole number is added to the effect's shared number (`dispelChance`, `removeCurseChance`), and the spells
   *  of its type are rolled against that number (`removeType`: rand%100 <= it). The add comes first, and the remover is
   *  called only while the number is over 0 (cs-ghidra/archive/r74_todo_guesses.md §1.1: 0x461cc0, 0x461d40, 0x4556c0). */
  chanceStep(S, D, e, m, secs){
    const key=e===57? 'dispelChance' : 'removeCurseChance';
    this[key]+=Math.trunc((+m||0)*(+secs||0));
    if(this[key]>0) this.removeType(S, D, this.BY_TYPE[e][0], this[key], e);
  },
  /** Dispel, the disease cures and Remove Curse (0x4556c0): each running spell of `type` on `D` (by spell and caster,
   *  one instance as the game keeps it; a spell the page has no record of counts as type 0) goes when rand%100 <=
   *  `chance`, every effect of it ended and taken back; for a disease, blight or curse its own spell list too (a blight
   *  with Corprus spared). A Dispel's own spell is not spared, and after each removal the walk starts again at the first
   *  spell, so those that stayed are rolled again (cs-ghidra/archive/r74_todo_guesses.md §1.3, §1.4). */
  removeType(S, D, type, chance, e){
    const C=this.C(), kind=k=>{ const d=k!=null && S.spellDefs? S.spellDefs.get(k) : null; return d? d.kind : 0; };
    const groups=new Map(), key=(k, by)=>k+'|'+(by && by.key);
    for(const x of D.dots||[]) if(x.k!=null && kind(x.k)===type){ const g=key(x.k, x.by); (groups.get(g)||groups.set(g, {dots:[], mg:[]}).get(g)).dots.push(x); }
    for(const x of D._mg||[]) if(x.k!=null && kind(x.k)===type){ const g=key(x.k, x.by); (groups.get(g)||groups.set(g, {dots:[], mg:[]}).get(g)).mg.push(x); }
    let n=0;
    const left=[...groups.values()];
    for(let i=0; i<left.length; ){
      if(!(C.r100()<=chance)){ i++; continue; }
      const g=left.splice(i, 1)[0]; i=0;   // removed: the walk starts again at the first spell
      n++;
      for(const x of g.dots){ const j=D.dots.indexOf(x); if(j<0) continue; C.dotOff(S, D, x); D.dots.splice(j, 1); }
      for(const x of g.mg) if(D._mg.indexOf(x)>=0) this.end(S, D, x, this.label(e));
    }
    const gone=[];
    if(type>=2 && type<=4){
      // A spell taken off the actor's own list starts the walk again at the first, as a removed effect does (0x4556c0;
      // cs-ghidra/archive/r89_play_guesses.md 5): those rolled before it are rolled again.
      const ill=this.afflictions(S, D), had=new Set(ill.map(a=>a[0]));
      for(let i=0; i<ill.length; ){
        const a=ill[i];
        if(a[1]===type && !(type===2 && a[2]) && C.r100()<=chance){ ill.splice(i, 1); gone.push(a[0]); i=0; }
        else i++;
      }
      // The player's own list is Play's (`A.spells`, 95_wg_play_fight.js), a storm's blight with nothing started among them:
      // each of its spells of the type is rolled the same way and taken out of it, the walk starting again after each.
      if(D.key==='player' && D.spells){
        const mine=[...D.spells].filter(k=>{ if(had.has(k)) return false; const t=this.spellType(S, k); return !!t && t.type===type && !(type===2 && t.corprus); });
        for(let i=0; i<mine.length; ){
          if(C.r100()<=chance){ const k=mine.splice(i, 1)[0]; D.spells.delete(k); gone.push(k); i=0; }
          else i++;
        }
      }
    }
    if(n || gone.length) S.say(D.id, 'do', this.label(e)+': '+(n? n+' spell'+(n>1? 's' : '')+' ended' : '')+(n && gone.length? ', ' : '')+(gone.length? gone.join(', ')+' cured' : '')+' on '+this.name(D));
  },
  /** A spell's SPEL type and whether it holds Corprus (132), from the Scripts' definitions or the menus' records; null for
   *  neither. */
  spellType(S, k){
    const d=S && S.spellDefs && S.spellDefs.get(k);
    if(d) return {type:d.kind, corprus:(d.effects||[]).some(x=>+x[0]===132)};
    const M=typeof WgMenus==='object' && WgMenus.D && WgMenus.rec? WgMenus : null, r=M && M.rec('spells', k);
    return r? {type:r.type, corprus:(r.fx||[]).some(e=>+e[0]===132)} : null;
  },
  /** Cure Poison and Cure Paralyzation (0x455880): every running effect `id` on `D` ends. */
  removeEffect(S, D, id, e){
    let n=0;
    if(D.dots){ const keep=[]; for(const x of D.dots){ if(x.e===id){ n++; this.C().dotOff(S, D, x); } else keep.push(x); } D.dots=keep; }
    for(const x of (D._mg||[]).slice()) if(x.e===id){ n++; this.end(S, D, x, this.label(e)); }
    if(n) S.say(D.id, 'do', this.label(e)+': '+n+' effect'+(n>1? 's' : '')+' off '+this.name(D));
  },
};
