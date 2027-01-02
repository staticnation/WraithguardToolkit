/* Wraithguard: a melee fight in the Preview as the unpatched Morrowind.exe runs it (viewer-shell/cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md).
   An actor with a target (73_wg_scripts.js `enemyAdd`, `retarget`) is moved and swung here each step (`step`):
   - reach: the weapon's reach (at least 1) x fCombatDistance (128); bare-handed, or a creature with no weapon,
     fHandToHandReach (0.7) x 128. In reach when the height between them is under it and the distance less half of each
     body is under it. Out of reach it runs at the target when more than 128 away across the ground, else walks; in reach
     it stands and faces it (the game's strafing, a few frames at a time, is left out);
   - when to swing: a timer that runs while it is ready; past its threshold a new one is drawn, fCombatDelayNPC (or
     ...Creature) + min(rand%100 x 0.01, 0.9), and it swings once the timer is past that too (cs-ghidra/archive/r38.md 1: about 0.8 s);
   - which swing: with a weapon its three attacks ranked by least + most, the best 81%, the middle 10%, the worst 9%;
     bare-handed, an even third each; a creature its three attacks by thirds;
   - how hard: s = min(1, 0.1 + rand%100 x 0.01), held until the time / the weapon's speed reaches s or the swing's Max
     Attack key, whichever is first;
   - at the release (cs-ghidra/archive/r38.md 3): still in reach and in front, the hit roll; a hit, the defender's block if it has a shield;
   - at the Hit key: the swing's fatigue, the damage (the attack's least + (most - least) x s, x (0.5 + Strength / 100) with a
     weapon - fDamageStrengthBase / Mult are the Code Patch's; a fist trunc(0.5 x Hand to Hand) to trunc(Hand to Hand), to
     fatigue, not health, unless the target is down or paralyzed; x fCombatKODamageMult on a target that is down or out), the
     armor (the total rating: d x d / (d + AR), at least d x fCombatArmorMinMult and 1; none for a creature), the health, then a knockdown
     (fKnockDownMult x Agility at most the damage before armor, and rand%100 at least iKnockDownOddsBase + Agility x
     iKnockDownOddsMult / 100) or else a stagger (Hit1 to Hit5); a death picks DeathKnockDown when down, else Death1-5 by
     fifths.
   Animation (cs-ghidra/archive/r38.md 2): the legs play the stance's idle or move (suffix hh, 1h, 2c, 2w by the drawn weapon's group), the
   torso and arms the weapon group's stretch of the swing (from its Start to Max Attack, held, then from Min Hit to the
   follow-through's Stop by its strength), set on the actor's own links (18_cellpreview.js `WgAnimPool.set`); an actor the
   pool has not adopted fights by the same numbers, unanimated. The hit roll takes the effect slots (Attack Bonus, Sanctuary,
   Blind, Paralysis, Chameleon, Invisibility) and the armor rating the Shield slot (`hitChance`, `armorRating`; cs-ghidra/archive/r10.md 3).
   The critical strike on an unaware target and the difficulty are the player's: Play's fight (95_wg_play_fight.js) sets
   `sw.crit` and `scaled`. */
'use strict';

const WgCombat={
  /** The unpatched exe's own values (editcore/data/gmst_names.txt); the load order's replace them (`g`, sent by
   *  commands.rs `AI_GMSTS`: a setting that list lacks never gets the load order's value). */
  GS:{fFatigueBase:1, fFatigueMult:1, fCombatKODamageMult:2, fCombatArmorMinMult:0.25, fHandtoHandHealthPer:0.1, fElementalShieldMult:0.1, fMagicItemRechargePerSecond:0.00277777,
      fFatigueAttackBase:1, fFatigueAttackMult:1, fWeaponFatigueMult:0.2, fKnockDownMult:0.5, iKnockDownOddsBase:25,
      iKnockDownOddsMult:25, fCombatDistance:128, fHandToHandReach:0.7, fCombatDelayNPC:0.1, fCombatDelayCreature:0.1,
      fSwingBlockBase:0.5, fSwingBlockMult:0.5, iBlockMinChance:5, iBlockMaxChance:50, fFatigueBlockBase:1,
      fFatigueBlockMult:1, fWeaponFatigueBlockMult:0.2, fFatigueReturnBase:1.5, fFatigueReturnMult:1, fFatigueRunBase:1.5, fFatigueRunMult:1.5,
      // r39.md 2-4: wear, bows and thrown weapons, spells.
      fWeaponDamageMult:0.1, fProjectileMinSpeed:400, fProjectileMaxSpeed:1000, fThrownWeaponMinSpeed:100,
      fThrownWeaponMaxSpeed:500, fProjectileThrownStoreChance:75, fAIMagicSpellMult:3, fAIRangeMagicSpellMult:5,
      fAIMeleeArmorMult:1, fAIMeleeWeaponMult:2, fAIRangeMeleeWeaponMult:5, fEffectCostMult:0.5, fFatigueSpellBase:1,
      fFatigueSpellMult:1, fTargetSpellMaxSpeed:1000,
      // cs-ghidra/archive/r10.md 3: the hit roll's Chameleon and Invisibility terms.
      fCombatInvisoMult:0.2,
      // The player's critical strike on an unaware target (95_wg_play_fight.js).
      fCombatCriticalStrikeMult:4},
  HEIGHT:128,           // an actor's height (the Preview has none per actor: the launch point and the aim take it)
  BODY:30,              // half an actor's width, as the reach test takes it off each body (the Preview has no size per actor)
  POTION_GAP:6,         // the Code Patch's fix 24: the gap between two potions, in seconds simulated
  KNOCKED:1.5,          // seconds down for an actor whose KnockDown group is not in the pool (the game's is that clip's length)
  rng:Math.random,
  g(k){ const a=typeof WgAI==='object' && WgAI.gs && WgAI.gs.ai; const v=a && a[k]; return v!=null && isFinite(+v)? +v : this.GS[k]; },
  r100(){ return Math.floor(this.rng()*100); },
  /** The game's 3-second pulse (cs-ghidra/archive/r42_fight.md 4: a timer that sets a byte for one frame every 3.0 s, and every
   *  actor in a fight chooses its action again). Truthy at the actor's first step of a fight (`.first`) and when a new
   *  3-second period has begun since its last. */
  newPulse(A){
    const i=Math.floor(this.clock()/3);
    if(A._pulse===i) return false;
    const first=A._pulse==null; A._pulse=i;
    return {first};
  },
  /** How far a fleer runs from a foe before it stands (cs-ghidra/archive/r42_fight.md 2.3): the foe's reach (a weapon's reach x
   *  fCombatDistance, bare hands' share of it); a bow, a thrown weapon or a spell (1000 or more): it never stands. */
  fleeClear(F){
    if(!F) return Infinity;
    // The Code Patch's fix 134: fFleeDistance alone, whatever the foe fights with (cs-ghidra/archive/r40_mcp_b.md, 0x549da0).
    if(typeof WgCodePatch==='object' && WgCodePatch.on(134)) return this.g('fFleeDistance')||3000;
    const m=F._cb && F._cb.mode;
    if(m==='ranged' || m==='spell') return Infinity;
    const r=this.reach(F);
    return r>=1000? Infinity : r;
  },
  /** The scene's clock in seconds (the renderer's), for what stays in force. */
  clock(){ return (typeof App==='object' && App.R && +App.R._uvSecs)||0; },

  /* ---- what an actor fights with ---- */
  /** Its sheet: attributes (Strength, Intelligence, Willpower, Agility, Speed, Endurance, Personality, Luck), skills, its
   *  weapon and armor (73_wg_scripts.js `actorOf`'s `fight`); null pieces are middling numbers. An attribute a Drain took
   *  below 0 is read as 0 (cs-ghidra/archive/r73_reading_list.md). */
  attr(A, i){ const s=A.fight && A.fight.sheet; return s && s.attrs? Math.max(0, +s.attrs[i]||0) : (i===0? (A.fight && A.fight.str)||50 : i===3? (A.fight && A.fight.agi)||50 : 50); },
  /** Its current Strength (`calcWeaponDamage` 0x556660 reads `strength.getCurrent`, cs-ghidra/archive/r48_combat_stats.md 1): the sheet's
   *  value and what modifies it, the abilities', worn enchantments' and spells' Fortify and Drain Strength
   *  (73_wg_scripts.js `move.strengthMod`), not below 0. A blow's damage takes this one; the other attributes the sheet's. */
  strengthNow(A){ return Math.max(0, this.attr(A, 0)+((A.move && +A.move.strengthMod)||0)); },
  weapon(A){
    const gr=A.fight && A.fight.gear, id=gr && gr.weapon;
    const w=id && typeof WgScripts==='object'? WgScripts.weapons.get(id)||null : null;
    if(w && gr.cond==null) gr.cond=w.health>0? w.health : null;   // its own condition, worn down by its blows (r39.md 4)
    return w;
  },
  /** A weapon's condition over its best (damage scales by it, r39.md 4); 1 without condition data. */
  condOf(A){ const w=this.weapon(A), gr=A.fight && A.fight.gear; return w && w.health>0 && gr && gr.cond!=null? Math.max(0, gr.cond)/w.health : 1; },
  /** The armor rating now (r39.md 4): each piece's rating x its condition over its best and its slot's share, the empty
   *  slots' bare share (what the program's total at full condition leaves over); nothing worn at all: no reduction. The
   *  Shield effect's slot (18, a script's ArmorBonus) adds to it (cs-ghidra/archive/r10.md 3). */
  armorRating(D){
    if(this.creature(D)) return 0;
    const gr=D.fight && D.fight.gear, pieces=(D.fight && D.fight.armor)||[], sh=Math.max(0, this.resist(D, 18));
    if(!gr || !pieces.length) return sh;
    const SH=[0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1];
    const full=pieces.reduce((t, p)=>t+SH[p.slot]*p.rating, 0);
    let ar=Math.max(0, (+gr.ar||0)-full);
    for(const p of pieces) ar+=SH[p.slot]*p.rating*(p.health>0? Math.max(0, p.cond)/p.health : 1);
    return ar+sh;
  },
  creature(A){ return !!(A.fight && A.fight.sheet && A.fight.sheet.creature); },
  /** The skill a weapon type is used with (WPDT's type); Hand to Hand (26) with none. */
  skillOf(kind){ return kind==null? 26 : kind===0? 22 : kind<=2? 5 : kind<=5? 4 : kind===6? 7 : kind<=8? 6 : kind<=11? 23 : 26; },
  /** Its skill with what it swings: a creature's combat skill, else the skill of its weapon's type; a drained-negative one
   *  as 0 (cs-ghidra/archive/r73_reading_list.md). */
  skill(A){
    if(this.creature(A)) return Math.max(0, +A.fight.sheet.combat||0);
    const sk=A.fight && A.fight.skills, w=this.weapon(A);
    return sk? Math.max(0, +sk[this.skillOf(w? w.kind : null)]||0) : (A.fight && A.fight.attack)||35;
  },
  /** fatigueTerm (cs-ghidra/archive/r10.md): max(0, fFatigueBase - fFatigueMult x (1 - fatigue / its most)). */
  ft(A){ const mx=(A.max && +A.max[2])||0; const f=mx>0? (+A.fp||0)/mx : 1; return Math.max(0, this.g('fFatigueBase')-this.g('fFatigueMult')*(1-f)); },
  /** How far it reaches (cs-ghidra/archive/r38.md 1). A weapon's reach under 1 counts as 1 (0x5584c0); the Code Patch's fix 96 takes it as
   *  it is. Bare hands reach fHandToHandReach, but 1 while Play's player has a spell chosen (+0x378 at 0x5584f5; the same fix
   *  drops that test; cs-ghidra/code_patch.md 5.2). */
  reach(A){
    const w=this.weapon(A), d=this.g('fCombatDistance');
    const patched=typeof WgCodePatch==='object' && WgCodePatch.on(96);
    if(!w) return (!patched && A && A.key==='player' && (A.readyMagic || A.readySpell)? 1 : this.g('fHandToHandReach')||1)*d;
    const r=+w.reach||1;
    return (patched? r : Math.max(1, r))*d;
  },
  /** How far a Touch spell reaches (0x554f20 through 0x554c30 / 0x554ba0: `getActorAttackReach` 0x5584c0, times fCombatDistance;
   *  cs-ghidra/archive/r77_open_rows.md 1): the readied melee weapon's reach as a blow's (`reach`, at least 1 unpatched); no weapon,
   *  with magic readied, 1 x fCombatDistance (not fHandToHandReach); a bow, crossbow or thrown weapon max(1000,
   *  fProjectileMaxSpeed) x its ammunition's speed, so no first limit. The second limit (iMaxActivateDist or the caster's
   *  width) is the caster's own (95_wg_play_fight.js `landCast`). */
  touchReach(A){
    const w=this.weapon(A), d=this.g('fCombatDistance');
    if(w && (w.kind===9 || w.kind===10 || w.kind===11)){ const am=this.ammo(A); return Math.max(this.g('fProjectileMaxSpeed'), 1000)*(am? +am.speed||1 : 1); }
    return w? this.reach(A) : d;
  },
  /** The weapon group it fights with, and its stance suffix (cs-ghidra/archive/r38.md 2): bare hands HandToHand (hh); a creature with no
   *  weapon its own Attack1-3. */
  stance(A){
    const w=this.weapon(A);
    if(!w) return this.creature(A)? {group:null, sfx:''} : {group:'HandToHand', sfx:'hh'};
    const k=w.kind;
    if(k===2 || k===4 || k===8) return {group:'WeaponTwoHand', sfx:'2c'};
    if(k===5 || k===6) return {group:'WeaponTwoWide', sfx:'2w'};
    if(k===9) return {group:'BowAndArrow', sfx:'1h'};
    if(k===10) return {group:'Crossbow', sfx:'1h'};
    if(k===11) return {group:'ThrowWeapon', sfx:'1h'};
    return {group:'WeaponOneHand', sfx:'1h'};
  },

  /* ---- the rolls (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md 3) ---- */
  /** The swing: its type and its range [least, most]. */
  pickSwing(A){
    const w=this.weapon(A);
    if(this.creature(A) && !w){
      const r=this.r100(), i=r<33? 0 : r<66? 1 : 2, at=A.fight.sheet.attacks[i]||[0, 0];
      return {type:'attack'+(i+1), group:'Attack'+(i+1), lo:+at[0]||0, hi:+at[1]||0};
    }
    if(!w){
      const h=A.fight && A.fight.skills? +A.fight.skills[26]||0 : 30, r=this.r100();
      return {type:r<33? 'slash' : r<66? 'chop' : 'thrust', lo:Math.trunc(0.5*h), hi:Math.trunc(1.0*h), fist:true};
    }
    // WPDT's order: chop, slash, thrust (least, most each).
    const all=[['chop', w.attack[0], w.attack[1]], ['slash', w.attack[2], w.attack[3]], ['thrust', w.attack[4], w.attack[5]]];
    const ranked=all.slice().sort((a, b)=>(b[1]+b[2])-(a[1]+a[2]));
    const r=this.r100(), x=r<81? ranked[0] : r<91? ranked[1] : ranked[2];
    return {type:x[0], lo:+x[1]||0, hi:+x[2]||0};
  },
  /** The swing's strength: min(1, 0.1 + rand%100 x 0.01). */
  strength(){ return Math.min(1, 0.1+this.r100()*0.01); },
  /** The hit roll's chance, a percentage (no floor, no cap; cs-ghidra/archive/r10.md 3): the attacker's Attack Bonus (effect slot 0) +
   *  fatigue term x (skill + 0.2 Agility + 0.1 Luck), less its Blind (slot 21), less the defender's evasion: min(100,
   *  Sanctuary (slot 1)) + fatigue term x (0.2 Agility + 0.1 Luck), none when it cannot move (down, out, fatigue under 0,
   *  Paralysis (slot 22) 1 or more), and each of its Chameleon (11) and Invisibility (23) x fCombatInvisoMult, at most
   *  100 each. The slots are `resist`'s: constant effects, effects running, a script's Set / Mod. */
  hitChance(A, D, unaware){
    const atk=this.resist(A, 0)+this.ft(A)*(this.skill(A)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7));
    const still=D.dead || D.down || D.out || (+D.fp||0)<0 || this.resist(D, 22)>=1;
    // `unaware`: the player's arrow at one who has not seen it (`MobileProjectile::onActorCollision` 0x573860).
    const ev=still || unaware? 0 : Math.min(100, this.resist(D, 1))+this.ft(D)*(0.2*this.attr(D, 3)+0.1*this.attr(D, 7));
    // The Chameleon and Invisibility terms sit in the same block as the evasion: a target whose fatigue is under 0 has none
    // of the three (game_combatHitRoll 0x555290, cs-ghidra/archive/r48_combat_stats.md 2); a knocked down or paralyzed one keeps them.
    const m=this.g('fCombatInvisoMult'), hid=(+D.fp||0)<0? 0 : Math.min(100, this.resist(D, 11)*m)+Math.min(100, this.resist(D, 23)*m);
    return Math.round(atk-this.blindTerm(A)-(ev+hid));
  },
  /** What Blind (slot 21) takes off the hit roll. Unpatched, the effect adds to the slot with its sign turned round on the
   *  player (0x4615e8), so a blinded player hits better by it; what a script's Set / Mod put there counts as it is. The Code
   *  Patch's fix 25 takes the turn out (cs-ghidra/code_patch.md 4). */
  blindTerm(A){
    const v=this.resist(A, 21);
    if(!A || A.key!=='player' || (typeof WgCodePatch==='object' && WgCodePatch.on(25))) return v;
    return 2*(+(A._ss && A._ss[21])||0)-v;
  },
  /** The block's chance (cs-ghidra/archive/r10.md): the defender's Block against the attacker's skill, clamped to iBlockMin / MaxChance. */
  blockChance(A, D, s, still){
    const sk=D.fight && D.fight.skills? +D.fight.skills[0]||0 : 0;
    let c=this.ft(D)*(this.g('fSwingBlockBase')+this.g('fSwingBlockMult')*s)*(sk+0.2*this.attr(D, 3)+0.1*this.attr(D, 7));
    if(still) c*=1.25;
    c-=this.ft(A)*(this.skill(A)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7));
    return Math.max(this.g('iBlockMinChance'), Math.min(this.g('iBlockMaxChance'), Math.round(c)));
  },
  /** What the blow does (cs-ghidra/archive/r38.md 3): {health, fatigue, raw} before the target's own state is changed. */
  damage(A, D, sw, s){
    const w=this.weapon(A);
    let d=sw.lo+(sw.hi-sw.lo)*s;
    if(w) d*=(0.5+this.strengthNow(A)*0.01)*this.condOf(A);
    // Resist Normal Weapons (slot 12, cs-ghidra/archive/r40_combat.md 1.5): a weapon with no enchantment and no WPDT flag that
    // ignores it (silver, dwarven, glass, ebony, daedric: `beatsNormal`, r126 1); not a fist or a creature's attack.
    const rn=w && !this.beatsNormal(w)? this.resist(D, 12) : 0;
    if(rn) d*=1-rn/100;
    // The Code Patch's fix 40, when switched on: a fist's damage x Strength / 40 (the unpatched damage at 40, 2.5 x at 100).
    if(sw.fist && typeof WgCodePatch==='object' && WgCodePatch.on(40)) d*=this.strengthNow(A)/40;
    // The critical strike on an unaware target, the player's only (`sw.crit`, 95_wg_play_fight.js).
    if(sw.crit) d*=this.g('fCombatCriticalStrikeMult');
    const raw=d;
    const ko=D.down || D.out;
    // x fCombatKODamageMult on a target knocked down or out; not on a paralyzed one (cs-ghidra/archive/r52_misc.md 1b).
    if(ko) d*=this.g('fCombatKODamageMult');
    // A fist goes to fatigue unless the target is down, out or paralyzed (effect slot 22 at 1 or more).
    if(sw.fist && !ko && this.resist(D, 22)<1) return {health:0, fatigue:d, raw};
    if(sw.fist) d*=this.g('fHandtoHandHealthPer');
    // Armor: an NPC's (and the player's) total rating; a creature has none.
    const ar=this.armorRating(D), before=d;
    let pre=d;
    if(ar>0 && d>0){
      const x=Math.max(d/(d+ar), this.g('fCombatArmorMinMult'));
      pre=d*x; d=Math.max(1, pre);
    }
    // `taken`: what the armor took before the floor of 1, for the hit's sound (applyAR 0x54d820; cs-ghidra/archive/
    // r113_combat_magic_sound_animation.md 3); `absorbed` after it, for the wear.
    // `immune`: the target's Resist Normal Weapons is exactly 100 and counted, for the player's message (r126 1).
    return {health:d, fatigue:0, raw, absorbed:Math.max(0, before-d), taken:Math.max(0, before-pre), immune:rn===100};
  },
  /** Whether a weapon or its ammunition passes Resist Normal Weapons over: enchanted, or its WPDT flag bit 0 (0x5568f0;
   *  cs-ghidra/archive/r126_blow_against_play.md 1). */
  beatsNormal(w){ return !!(w && (w.enchant || w.ignores)); },
  /** Physical damage after the difficulty (`applyHealthDamage` 0x557cf0): only Play's player has one. */
  scaled(A, D, hp){ return typeof WgPlayFight==='object'? WgPlayFight.scaled(A, D, hp) : hp; },
  /** The player's miss shows the target's health bar as a hit does (`game_combatHitRoll` 0x555290; 95_wg_play.js `noteFoe`). */
  foeSeen(A, D){ if(A.key==='player' && typeof WgPlay==='object' && WgPlay.on && WgPlay.noteFoe) WgPlay.noteFoe(D); },
  /** What a swing costs in fatigue (paid at its hit frame, hit or miss). */
  swingCost(A){
    const cap=this.capacity(A), w=this.weapon(A);
    return this.g('fFatigueAttackBase')+this.g('fFatigueAttackMult')*(cap>0? this.burden(A)/cap : 0)+this.g('fWeaponFatigueMult')*(w? +w.weight||0 : 0);
  },
  capacity(A){ const e=typeof WgAI==='object' && A.move? WgAI.encumbrance(A.move) : null; return e && e.capacity>0? e.capacity : 0; },
  burden(A){ const e=typeof WgAI==='object' && A.move? WgAI.encumbrance(A.move) : null; return e? e.burden : 0; },
  /** Knocked down (cs-ghidra/archive/r38.md 3): fKnockDownMult x Agility at most the damage before armor, and rand%100 at least
   *  iKnockDownOddsBase + Agility x iKnockDownOddsMult / 100. */
  knocks(D, raw){
    const agi=this.attr(D, 3);
    return this.g('fKnockDownMult')*agi<=raw && this.r100()>=this.g('iKnockDownOddsBase')+agi*this.g('iKnockDownOddsMult')*0.01;
  },
  /** The death group (cs-ghidra/archive/r38.md 3): DeathKnockOut when out, DeathKnockDown when down, else by fifths of rand%100 (0-19 Death5 ... 80-99 Death1). */
  deathGroup(D){ if(D.out) return 'DeathKnockOut'; if(D.down) return 'DeathKnockDown'; return 'Death'+(5-Math.floor(this.r100()/20)); },

  /* ---- a fighter's step ---- */
  /** Every actor's tick (cs-ghidra/r39.md 1): fatigue comes back at fFatigueReturnBase + fFatigueReturnMult x Endurance a
   *  second whatever it does (the exe's; the defaults are its placeholders, the load order's are used), capped at its
   *  most; fatigue under 0 knocks it out (`knockOut`), and one knocked out stands once its fatigue is above 0. A knockdown
   *  lies for its KnockDown group's length. */
  tick(S, A, dt){
    this.track(S, A, dt);
    this.dotsFrame(S, A, dt);
    if(A.dead) return;
    this.recharge(S, A, dt);
    const mx=(A.max && +A.max[2])||0;
    if(mx>0 && dt>0) A.fp=Math.min(mx, (+A.fp||0)+dt*(this.g('fFatigueReturnBase')+this.g('fFatigueReturnMult')*this.attr(A, 5)));
    if(!A.out && (+A.fp||0)<0) this.knockOut(S, A);
    else if(A.out && (+A.fp||0)>0){ A.out=false; A.down=0; A._reactUntil=0; S.say(A.id, 'do', A.id+' gets up'); this.anim(S, A, true); }
    if(A.down>0 && !A.out){ A.down-=dt; if(A.down<=0){ A.down=0; A._reactUntil=0; this.anim(S, A, true); } }
  },
  /** Knocked out (r39.md 1): fatigue at or under 0 after a blow's fatigue, or under 0 at a tick. Down until its fatigue is
   *  above 0, the KnockOut group held meanwhile; it takes double damage and cannot dodge (`damage`, `hitChance`). */
  knockOut(S, A){
    if(A.out || A.dead) return;
    A.out=true; A.down=Infinity; if(A._cb) A._cb.swing=null;
    A._ev=(A._ev|0)|0x20;   // OnKnockout (cs-ghidra/archive/r39_settle.md 7: set as fatigue under 0 puts it in state 0xf)
    S.say(A.id, 'do', A.id+' is knocked out');
    this.react(S, A, 'KnockOut', true);
  },
  /** Running's cost, `dt` seconds of it (`fatigueUseRun` 0x527800; cs-ghidra/archive/r39_down.md 2): fFatigueRunBase + fFatigueRunMult x
   *  burden / capacity a second, never under 0, so running knocks no one out. The same while swimming with Run: the game
   *  has costs of its own for a swim, but its test for them never passes in the unpatched exe (0x5278b1). */
  runCost(A, dt){
    if(!A || A.dead || !(dt>0) || !(A.max && +A.max[2]>0) || !(+A.fp>0)) return;
    const cap=this.capacity(A);
    A.fp=Math.max(0, A.fp-dt*(this.g('fFatigueRunBase')+this.g('fFatigueRunMult')*(cap>0? this.burden(A)/cap : 0)));
  },
  /** How long a knockdown lies: its KnockDown group's length (r39.md 1), or `KNOCKED`. */
  downFor(A){
    if(A.key==='player' && typeof WgPlayBody==='object') return WgPlayBody.length('KnockDown')||this.KNOCKED;
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key), lib=L && typeof WgAnimPool==='object' && WgAnimPool.ready.get(L.base);
    const g=lib && lib.knockdown;
    return g && +g[0]>0? +g[0] : this.KNOCKED;
  },
  /** The follow-through by the swing's strength: a stretch of its own in the clip, which the game jumps to at the Hit key
   *  (0x5415f0, SwingHit: under 0.33 Small, under 0.66 Medium, else Large). `T.fol` is its [start, stop]; `T.stop` the
   *  time the swing ends as if it went on from the Hit. `k(name)` reads a key of the attack. */
  follow(T, s, k){
    if(k) T.follows={small:[k('small follow start'), k('small follow stop')], medium:[k('medium follow start'), k('medium follow stop')], large:[k('large follow start'), k('large follow stop')]};
    const f=T.follows && T.follows[s<0.33? 'small' : s<0.66? 'medium' : 'large'];
    if(f && f[0]!=null && f[1]>=f[0]){ T.fol=f; T.stop=T.hit+(f[1]-f[0]); }
    return T;
  },
  /** Where in the clip the blow comes down from, let go at `at` (a clip time, 0x5415f0): full wound, from Max Attack; let
   *  go sooner, as much nearer Min Hit as it was short of Max Attack. */
  letGo(T, at){
    if(!T.keyed || !(T.max>T.minAttack)) return T.keyed? T.max : T.minHit;
    const short=Math.max(0, Math.min(1, (T.max-at)/(T.max-T.minAttack)));
    return T.max+Math.max(0, T.minHit-T.max)*short;
  },
  /** The swing's times from its group's text keys (`WgAnimPool.keys`), or a plain stand-in when the actor has none. */
  times(S, A, sw){
    const st=this.stance(A), group=sw.group || st.group, model=this.model(A);
    const K=group && model && typeof WgAnimPool==='object'? WgAnimPool.keys(model, group) : null, t=sw.type;
    const k=n=>K && K.has(n)? K.get(n) : null;
    const start=k(t+' start') ?? k('start');
    // A shot: launched at its Release key (r39.md 2); no strength-sized follow-through.
    if(K && start!=null && t==='shoot'){
      const max=k('shoot max attack') ?? start, rel=k('shoot release') ?? max, stop=k('shoot follow stop') ?? rel+0.3;
      return {group, start, max, minHit:max, hit:rel, stop, aimMin:k('shoot min attack') ?? max, aimEnd:k('shoot follow start') ?? rel, keyed:true};
    }
    if(K && start!=null){
      const max=k(t+' max attack') ?? start, minHit=k(t+' min hit') ?? max, hit=k(t+' hit') ?? minHit;
      const T={group, start, minAttack:k(t+' min attack') ?? start, max, minHit, hit, stop:k(t+' stop') ?? k('stop') ?? hit+0.3, keyed:true};
      return this.follow(T, sw.s, n=>k(t+' '+n));
    }
    return {group, start:0, max:0.35, minHit:0.35, hit:0.55, stop:0.9, keyed:false};
  },
  model(A){
    // Play's player has no placed body: its times are the first-person animation's (95_wg_play_fight.js `ANIM`).
    if(A.key==='player' && typeof WgPlayFight==='object' && typeof WgPlay==='object' && WgPlay.on) return WgPlayFight.ANIM;
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key); return L? L.base : null;
  },
  /* ---- the sounds the game's code plays in a fight (cs-ghidra/archive/r55_weapon_sounds.md) ---- */
  noise(S, A, id, pitch, vol, flat){ if(S.sound) S.sound(id, vol==null? 1 : vol, A.key==='player'? null : A.t, pitch||1, flat); },
  /** The swing's swish as the blow comes down (`swingAnimationStateMachine` 0x5415f0): fists and thrown weapons too,
   *  none for a bow or a crossbow; the harder the swing, the higher. */
  swish(S, A, sw){
    const w=this.weapon(A);
    if(!(w && (w.kind===9 || w.kind===10))) this.noise(S, A, 'Weapon Swish', 0.75+0.4*sw.s);
  },
  /** A readied thing's own sound, `up` as it is drawn (`playItemUpDownSound` 0x411050): by the weapon's type, the
   *  game giving axes the bow's. */
  handled(S, A, w, up){
    if(!w) return;
    const k=w.kind|0, name=['Shortblade','Longblade','Longblade','Blunt','Blunt','Blunt','Spear','Bow','Bow','Bow','Crossbow'][k]||'Blunt';
    this.noise(S, A, 'Item Weapon '+name+(up? ' Up' : ' Down'));
  },
  swingStart(S, A, fa){
    const shot=this.shoots(A) && A._cb.mode==='ranged';
    const sw=shot? {type:'shoot', shot:true, foe:A.combat} : this.pickSwing(A); sw.s=this.strength();
    sw.T=this.times(S, A, sw);
    // The weapon groups play at the weapon rate, the readied weapon's Speed; hand to hand at 1 (77_wg_ai.js `gameRate`,
    // cs-ghidra/archive/r52_anim.md 3). The key times are the clip's, so each phase takes its clip time over the rate.
    const W=typeof WgAI==='object' && WgAI.gameRate? WgAI : null;
    const rate=W? W.gameRate({group:sw.T.group, weaponRate:W.weaponRate(A)}) : 1;
    sw.rate=rate>0? rate : 1;
    // Held until the time over the weapon's speed reaches s, or the Max Attack key (cs-ghidra/archive/r38.md 1).
    const w=this.weapon(A), sp=w? Math.max(0.1, +w.speed||1) : 1;
    sw.hold=Math.min(sw.s*sp, Math.max(0, sw.T.max-sw.T.start)/sw.rate);
    sw.t=0; sw.phase='wind'; sw.target=fa;
    A._cb.swing=sw;
    // The swing's attack voice (BeginAttackSwing 0x5411c0; 77_wg_ai.js `attackVoice`).
    if(typeof WgAI==='object' && WgAI.attackVoice) WgAI.attackVoice(A, A.combat, 'swing');
  },
  swingStep(S, A, fa, foe, dt, inReach){
    const sw=A._cb.swing, T=sw.T;
    S.face(A.t, S.posOf(foe));
    sw.t+=dt;
    if(sw.phase==='wind' && sw.t>=sw.hold && sw.shot){ sw.phase='swing'; sw.t=0; this.swish(S, A, sw); this.anim(S, A); }
    if(sw.phase==='wind' && sw.t>=sw.hold){
      sw.from=this.letGo(T, T.start+sw.t*(sw.rate||1));
      sw.phase='swing'; sw.t=0; this.swish(S, A, sw);
      // The release: still in reach and in front, the hit roll; then the block.
      const front=this.inFront(S, A, foe);
      sw.lands=inReach && front && !fa.dead && this.r100()<this.hitChance(A, fa);
      sw.inReach=inReach;
      sw.blocked=false;
      if(sw.lands){ this.strikeCast(S, A, fa); this.shieldBurn(S, A, fa); }
      if(sw.lands && fa.fight && fa.fight.gear && fa.fight.gear.shield && this.inFront(S, fa, A.t)){
        sw.blocked=this.r100()<this.blockChance(A, fa, sw.s, !fa._moved);
        if(sw.blocked) sw.lands=false;
      }
      this.anim(S, A);
    }
    const r=sw.rate||1;
    const from=sw.from ?? T.minHit;
    if(sw.phase==='swing' && !sw.resolved && sw.t>=Math.max(0, T.hit-from)/r){
      sw.resolved=true;
      this.resolve(S, A, fa, sw);
    }
    if(sw.phase==='swing' && sw.t>=Math.max(0.05, (T.stop-from)/r)){ A._cb.swing=null; this.anim(S, A); }
    return true;
  },
  inFront(S, A, foe){
    const p=S.posOf(A.t), q=S.posOf(foe), yaw=S.rotOf(A.t)[2]||0;
    return Math.sin(yaw)*(q[0]-p[0])+Math.cos(yaw)*(q[1]-p[1])>0;
  },
  /** The elemental shields of the one hit burn the attacker, on every hit roll that succeeds, an arrow's too and before any
   *  block (0x555620-0x55578e, cs-ghidra/archive/r60_enchanted_items.md 5): each Fire, Lightning or Frost Shield running on it does
   *  fElementalShieldMult x its magnitude, less the attacker's resistance to that element plus what it saves: the share of
   *  its fatigue left x 1.25 x (Destruction + 0.2 Willpower + 0.1 Luck), less rand's 0 to 100, never under 0; at most
   *  100. The difficulty counts for the player burned, not for one the player's shield burns. */
  shieldBurn(S, A, D){
    if(!A || !D || A.dead) return;
    const f=D.fight, on=(D.dots||[]).filter(x=>x.e>=4 && x.e<=6 && x.left>0).map(x=>[x.e, x.mag])
      .concat(((f && f.shields)||[]).filter(x=>x[0]>=4 && x[0]<=6 && (!x[2] || D._enchOn)));
    for(const [e, m] of on){
      if(!(m>0) || A.dead) continue;
      const full=(A.max && +A.max[2])||0, tired=full>0? Math.max(0, +A.fp||0)/full : 1, sk=A.fight && A.fight.skills;
      const save=tired*1.25*((sk? +sk[10]||0 : this.skill(A))+0.2*this.attr(A, 2)+0.1*this.attr(A, 7));
      const roll=Math.min(32767, Math.floor(this.rng()*32768))*100/32767;
      const keep=Math.min(100, this.resist(A, e===4? 3 : e===5? 5 : 4)+Math.max(0, save-roll));
      let d=(1-keep*0.01)*this.g('fElementalShieldMult')*m;
      if(A.key==='player') d=this.scaled(D, A, d);
      if(!(d>0.001)) continue;
      S.say(A.id||'?', 'do', (D.id||'?')+'\'s '+['fire', 'lightning', 'frost'][e-4]+' shield burns '+(A.id||'?')+': '+Math.round(d*10)/10);
      this.noise(S, A, 'Health Damage');
      S.hurt(A, Math.round(d*10)/10, null, null);
    }
  },
  /* ---- enchantments that cast (cs-ghidra/archive/r60_enchanted_items.md) ---- */
  /** An item's enchantment that casts, as a spell: {k, sp}, or null. */
  enchOf(S, id){ const k=S.itemEnch && S.itemEnch.get(id), sp=k && S.spellDefs.get(k); return sp? {k, sp} : null; },
  /** The charge an actor's item has left (its best until it is used). The Preview keeps one for all copies of an item. */
  chargeOf(A, id, sp){ const m=A && A._charge; return m && m.has(id)? m.get(id) : +sp.charge||0; },
  /** What one use costs it: (110 - Enchant) x the enchantment's cost / 100, at least 1; cast once, nothing. */
  enchCost(A, sp){
    if(sp.type===0) return 0;
    const sk=A.fight && A.fight.skills;
    return Math.max(1, 0.01*(110-(sk? +sk[9]||0 : this.skill(A)))*(+sp.cost||0));
  },
  /** The use paid (0x514ed7): both cut to whole numbers and compared; the player's Enchant trained (use value 1 when used,
   *  3 on strike). False when the charge falls short: the first effect's school's failure sound, and the player told. */
  payCharge(S, A, id, sp){
    const cost=this.enchCost(A, sp), left=this.chargeOf(A, id, sp);
    if(sp.type!==0 && Math.trunc(left)<Math.trunc(cost)){
      if(A.key==='player'){
        const e=sp.effects[0], info=e && S.mgefInfo.get(e[0]);
        this.noise(S, A, 'Spell Failure '+['Alteration', 'Conjuration', 'Destruction', 'Illusion', 'Mysticism', 'Restoration'][info? info.school|0 : 2]);
        if(typeof WgPlayFight==='object') WgPlayFight.say(WgPlayFight.gmst('sMagicInsufficientCharge', 'The item has too little charge left'));
      }
      return false;
    }
    if(sp.type!==0){
      (A._charge||(A._charge=new Map())).set(id, left-cost);
      if(A.key==='player' && typeof WgPlayFight==='object') WgPlayFight.used(9, sp.type===2? 1 : 3);
    }
    return true;
  },
  /** A blow's hit roll succeeded: a readied weapon of type 0-8 that casts on strike does, blocked or not (0x555290). */
  strikeCast(S, A, D){
    const id=A.fight && A.fight.gear && A.fight.gear.weapon, w=this.weapon(A), x=w && w.kind<9? this.enchOf(S, id) : null;
    if(!x || x.sp.type!==1 || !this.payCharge(S, A, id, x.sp)) return false;
    this.castLands(S, A, D, D.t, x.k);
    return true;
  },
  /** An arrow, a bolt or a thrown weapon that hit casts its own on-strike enchantment, at a fresh one's full charge: all of
   *  it lands there (0x573860). */
  shotCast(S, A, D, id){
    const x=this.enchOf(S, id); if(!x || x.sp.type!==1) return false;
    S.say(A.id, 'do', A.id+'\'s '+id+' casts '+x.k.slice(5));
    const own=x.sp.effects.filter(e=>e[2]===0), on=x.sp.effects.filter(e=>e[2]!==0);
    const cast=this.newCast();
    if(own.length) this.effects(S, A, A, own, x.k, x.k, cast);
    if(on.length) this.effects(S, A, D, on, x.k, x.k, cast);
    if(S.inForceAdd){ S.inForceAdd(A, x.k, 0); S.inForceAdd(D, x.k, 1); S.inForceAdd(D, x.k, 2); }
    // Its area around the one it hit (0x5175c0, cs-ghidra/magic.md 3.4).
    if(on.length && D && D.t) this.area(S, A, S.midBody? {point:S.midBody(D.t)} : D.t, on, x.k, cast, D);
    return true;
  },
  /** An arrow, bolt or thrown weapon that met the land or the water: its on-strike enchantment goes off at `p`; only its
   *  area reaches anyone (cs-ghidra/combat.md 15). */
  shotAt(S, A, p, id){
    const x=id && this.enchOf(S, id); if(!x || x.sp.type!==1) return false;
    const on=x.sp.effects.filter(e=>e[2]!==0);
    if(!on.some(e=>+e[3]>0)) return false;
    S.say(A.id, 'do', A.id+'\'s '+id+' casts '+x.k.slice(5)+' where it lands');
    return this.area(S, A, {point:p}, on, x.k, this.newCast(), null)>0;
  },
  /** Used items gain fMagicItemRechargePerSecond a second up to their best (0x4107f0). */
  recharge(S, A, secs){
    const m=(A && A._charge)||new Map(), spare=A && A._spare; if(!(m.size || (spare && spare.size)) || !(secs>0)) return;
    const per=this.g('fMagicItemRechargePerSecond')*secs;
    // The copies not in use too (95_wg_play_menus.js `WgCopies`).
    for(const [id, l] of spare||[]) for(let i=l.length-1; i>=0; i--){
      const x=l[i].q!=null && this.enchOf(S, id); if(!x) continue;
      l[i].q+=per; if(l[i].q<x.sp.charge) continue;
      delete l[i].q; if(l[i].c==null && l[i].u==null) l.splice(i, 1);
    }
    for(const [id, v] of m){
      const x=this.enchOf(S, id); if(!x) continue;
      if(v+per>=x.sp.charge) m.delete(id); else m.set(id, v+per);
    }
  },
  /** The Hit key: the fatigue it cost, then what lands. */
  resolve(S, A, D, sw){
    // A shot: launched at the Release key, its hit rolled where it lands (`shoot`).
    if(sw.shot){ this.shoot(S, A, D, sw.foe, sw); return; }
    A.fp=Math.max(0, (+A.fp||0)-this.swingCost(A));
    const who=A.id||'?', on=D.id||'?';
    // The weapon wears at the hit frame when its target is still in reach (r39.md 4): max(1, trunc(fWeaponDamageMult x the
    // blow's damage before armor)); a miss stores 0 (1 lost), a block the full blow.
    if(sw.inReach && !sw.fist && this.weapon(A)){
      const stored=sw.lands || sw.blocked? this.damage(A, D, sw, sw.s).raw : 0;
      this.wear(S, A, Math.max(1, Math.trunc(this.g('fWeaponDamageMult')*stored)));
    }
    if(sw.blocked){
      const sh=((D.fight && D.fight.armor)||[]).find(p=>p.slot===8);
      if(sh){ sh.cond-=Math.trunc(this.damage(A, D, sw, sw.s).raw); if(sh.cond<=0) this.breakPiece(S, D, sh); }
      const w=this.weapon(A), cap=this.capacity(D);
      D.fp=Math.max(0, (+D.fp||0)-(this.g('fFatigueBlockBase')+this.g('fFatigueBlockMult')*(cap>0? this.burden(D)/cap : 0)+this.g('fWeaponFatigueBlockMult')*(w? +w.weight||0 : 0)));
      S.say(who, 'do', on+' blocks '+who+'\'s '+sw.type);
      // The shield's own sound, from where the striker stands (0x5575e3 takes the striker's reference).
      this.noise(S, A, this.armorSound(D, sh));
      this.react(S, D, 'Shield');
      this.practice(D, 0);
      return;
    }
    if(!sw.lands){
      if(A.key==='player' && sw.inReach) this.noise(S, A, 'Miss');
      if(sw.inReach) this.foeSeen(A, D);
      S.say(who, 'do', who+' misses '+on+' ('+sw.type+')'); return;
    }
    const x=this.damage(A, D, sw, sw.s);
    // The player's weapon on a target whose Resist Normal Weapons is exactly 100 (0x5568f0, r126 1).
    if(x.immune && A.key==='player' && typeof WgPlayFight==='object' && WgPlayFight.say) WgPlayFight.say(WgPlayFight.gmst('sMagicTargetResistsWeapons', 'Your weapon has no effect.'));
    if(x.fatigue>0){ D.fp=(+D.fp||0)-x.fatigue; S.say(who, 'do', who+' punches '+on+': '+Math.round(x.fatigue)+' fatigue'); }
    const down=!D.down && !D.out && x.raw>0 && this.knocks(D, x.raw);
    // Only a weapon wears the armor it hits: claws and fists take nothing off it (`applyPhysicalHit` 0x556a5f, the word it
    // hands to `applyAR`; the Code Patch changes it). The slot is still rolled, for its sound and the player's skill.
    if(x.absorbed>0 || x.health>0) this.armorWear(S, D, this.weapon(A)? Math.trunc(x.absorbed||0) : 0, {taken:x.taken!=null? x.taken : x.absorbed||0, left:x.health, s:sw.s});
    if(x.fatigue>0 || x.raw>1) this.practice(A, this.skillOf(sw.fist? null : (this.weapon(A)||{}).kind));
    // A fist's blow on the fatigue bar sounds one of two ways (`applyFatigueDamage` 0x5581b0); health lost, its own
    // (`applyHealthDamage` 0x557cf0).
    if(x.fatigue>0) this.noise(S, D, this.r100()%2? 'Hand to Hand Hit 2' : 'Hand To Hand Hit');
    if(x.health>0) this.noise(S, D, sw.crit? 'Critical Damage' : 'Health Damage');
    if(x.health>0){
      const hp=this.scaled(A, D, x.health);   // the difficulty, for a blow by or at Play's player
      if(D.hp-hp<=1) D._deathGroup=this.deathGroup(D);
      S.hurt(D, Math.round(hp*10)/10, A, null);
    }else if(x.fatigue>0){
      S.hurt(D, 0, A, null);
      if(typeof WgTalk==='object') WgTalk.onHurt(D, false);   // fatigue damage says Hit too (r52 4)
    }
    if(D.dead) return;
    // A fist's fatigue at or under 0: knocked out (r39.md 1: the fatigue change's own test, 0 counts).
    if(x.fatigue>0 && (+D.fp||0)<=0){ this.knockOut(S, D); return; }
    if(down){ D.down=this.downFor(D); this.react(S, D, 'KnockDown', true); S.say(on, 'do', on+' is knocked down'); }
    else if(!D.down && !D.out && x.health>0) this.react(S, D, 'Hit'+(1+this.r100()%5));
  },
  /* ---- animation (cs-ghidra/archive/r38.md 2) ---- */
  /** Whether this module animates A (an actor the pool has adopted). */
  animates(A){ const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key); return !!(L && L.pool); },
  /** The ranged aim over the spine while a bow, a crossbow or a thrown weapon plays (`proceduralAnimation` 0x46e970;
   *  cs-ghidra/animation_and_nif.md 10.2, H): Spine1 turned by the aim's sine x 0.75 about its Z and x -0.25 about its Y,
   *  Spine2 by x 0.5 and x -0.5. The turns' sense and order are M: this way an upward aim leans a body turned side on to
   *  its bow back along the shot. */
  AIM_SPINE:[['bip01 spine1', -0.25, 0.75], ['bip01 spine2', -0.5, 0.5]],
  /** How much of the aim a shot shows at this moment of its clip, 0 to 1: up from Shoot Start to Shoot Min Attack, whole
   *  until Shoot Release, down to 0 at Shoot Follow Start. Pure. */
  aimWeight(sw){
    const T=sw && sw.shot && sw.T; if(!T || !T.keyed) return 0;
    const r=sw.rate||1, c=sw.phase==='wind'? Math.min(T.max, T.start+sw.t*r) : (sw.from ?? T.minHit)+sw.t*r;
    if(c<T.aimMin) return Math.max(0, (c-T.start)/(T.aimMin-T.start));
    if(c<=T.hit) return 1;
    return c<T.aimEnd? 1-(c-T.hit)/(T.aimEnd-T.hit) : 0;
  },
  /** The batches of one body tilted by `s`, the aim's sine times its weight (0: upright). */
  tilt(batches, s){
    const R=App.R; if(!R || !R.setBoneTilt) return;
    for(const b of batches||[]) for(const [name, y, z] of this.AIM_SPINE) R.setBoneTilt(b, name, s*y, s*z);
  },
  /** An actor's torso this frame: tilted by its last shot's aim (`_aimSin`, set as the shot leaves), so it draws at the
   *  one before's and turns to the new one at the release (cs-ghidra/archive/r72_guesses_and_rows.md 9). */
  torsoFrame(A){
    const L=App._liveRefs && App._liveRefs.get(A.key), s=A.dead? 0 : (A._aimSin||0)*this.aimWeight(A._cb && A._cb.swing);
    if(!L || !L.batches || !(s || A._tilted)) return;
    A._tilted=s!==0; this.tilt(L.batches, s);
  },
  /** Whether standing legs that hold `lower` play the upper body's `group` too (cs-ghidra/archive/r72_guesses_and_rows.md 7, H): never while
   *  sneaking; a readied spell's idle gives way only to SpellCast; in water, a model with SwimAttack1 copies only the
   *  swims' own groups, one without keeps its IdleSwim. */
  legsCopy(group, lower, o){
    if(o.moved || o.sneak) return false;
    if(lower==='IdleSpell') return group==='SpellCast';
    if(o.swim) return o.swimAttack? /^swim/i.test(group) : lower!=='IdleSwim';
    return true;
  },
  /** The stance's slots on the actor's own links: legs the idle or move, torso and arms the swing's, cast's or draw's stretch; standing
   *  still, the legs that stretch too (`legsCopy`). Legs that stop in mid-swing take the swing from its Start key and trail
   *  the arms until the game next forces the swing's time: at the top, the release and the follow-through
   *  (cs-ghidra/archive/r72_guesses_and_rows.md 7; how it looks M). */
  anim(S, A, force){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key);
    if(!L || !L.pool || typeof WgAnimPool!=='object' || L.hold) return;
    const now=(App.R && App.R._uvSecs)||0, st=this.stance(A), sfx=st.sfx, has=g=>WgAnimPool.keys(L.base, g)!=null;
    // A hit or a block plays through first (`react`).
    if(!force && A._reactUntil && now<A._reactUntil) return;
    const pick=(g)=>has(g+sfx)? g+sfx : g;
    const cb=A._cb||{}, side=cb.strafe;
    // Standing, the game's idle (77_wg_ai.js `chooseIdle`, ChooseIdleGroup: cs-ghidra/archive/r44_anim.md 1b): a drawn crossbow's, a readied
    // spell's, in water IdleSwim, else the drawn weapon's stance idle.
    const W0=typeof WgAI==='object'? WgAI : null;
    const idleOf=()=>W0? W0.chooseIdle(0, false, {crossbow:!!cb.drawn && st.group==='Crossbow', spell:cb.mode==='spell' || cb.mode==='util', swim:!!(A.t && W0.swimming(A)), sfx:cb.drawn? sfx : '', has})
      : (has('Idle'+sfx)? 'Idle'+sfx : 'Idle');
    const lower=A._moved? pick(side && !A._running? (side<0? 'WalkLeft' : 'WalkRight') : A._running? 'RunForward' : 'WalkForward') : idleOf();
    const sw=cb.swing;
    let upper=null, label;
    // Drawing (Equip Start to Stop) or casting (SpellCast by its range's keys) on the torso and arms (r39.md 3, 4).
    const dr=cb.draw, ca=cb.cast;
    if(!sw && dr && dr.keyed){ upper={group:dr.g, at:(cb._drawAt=cb._drawAt||now), speed:1, from:dr.start, to:dr.stop, hold:true}; }
    else if(!sw && ca && ca.T.keyed){ upper={group:'SpellCast', at:(ca._at=ca._at||now), speed:1, from:ca.T.start, to:ca.T.stop, hold:true}; }
    if(!dr) cb._drawAt=0;
    if(upper){ label='fight:'+lower+'|'+upper.group+'@'+upper.at; }
    else if(sw && sw.T.keyed){
      const T=sw.T, wind=sw.phase==='wind';
      const part=sw.phase+(!wind && !sw.shot && sw.resolved && T.fol? '+' : '');   // the follow-through is its own stretch
      if(!sw._at || sw._phaseAt!==part){ sw._at=now; sw._phaseAt=part; }
      const sr=sw.rate||1;   // the weapon rate (`swingStart`)
      upper=wind? {group:T.group, at:sw._at, speed:sr, from:T.start, to:T.max, hold:true} : part.endsWith('+')? {group:T.group, at:sw._at, speed:sr, from:T.fol[0], to:T.fol[1], hold:true}
        : {group:T.group, at:sw._at, speed:sr, from:sw.from ?? T.minHit, to:T.fol? T.hit : T.stop, hold:true};
      label='fight:'+lower+'|'+T.group+':'+part+'@'+sw._at;
    }else label='fight:'+lower;
    // The legs' move at the game's rate (77_wg_ai.js `playRate`, cs-ghidra/archive/r44_anim.md 1e): its pace over the group's own speed,
    // a sidestep's x 0.75; the stance's idle at 1.
    const W=typeof WgAI==='object'? WgAI : null;
    let rate=1;
    if(W && A._moved && W.rateKind(lower)==='move'){ const pc=W.paceOf? W.paceOf(A) : W.speeds(A); rate=W.playRate(S.modelOfKey? S.modelOfKey(A.key) : L.base, lower, A._running? pc.run : pc.walk, W.stretch(A.key)); }
    if(rate!==1) label+='*'+rate;
    const wet=!!(A.t && W0 && W0.swimming(A)), known=wet && S.groupsKnown && S.modelOfKey? S.groupsKnown(S.modelOfKey(A.key)) : null;
    const copy=!!upper && this.legsCopy(upper.group, lower, {moved:A._moved, sneak:A.sneak, swim:wet, swimAttack:!!known && known.some(g=>String(g).toLowerCase()==='swimattack1')});
    let legs=copy? upper : null;
    if(upper && !copy && !A._moved) label+='|own';
    if(upper && sw && sw.T.keyed){
      if(!copy){ sw._legsOff=true; sw._late=null; }
      else if(sw._legsOff){ sw._legsOff=false; sw._late={part:sw._phaseAt, at:now}; }
      const late=sw._late, T=sw.T, top=sw.phase==='wind' && (now-sw._at)*(sw.rate||1)>=T.max-T.start;
      if(late && (late.part!==sw._phaseAt || top)) sw._late=null;
      else if(late){ legs={group:T.group, at:late.at, speed:sw.rate||1, from:T.start, to:upper.to, hold:true}; label+='|late'+late.at; }
    }
    if(!force && L.spec===label) return;
    const low={group:lower, at:now, speed:rate};
    WgAnimPool.set(L, [legs||low, upper||low, upper||low, upper||low], false, label);
  },
  /** A reaction on the whole body, held on its last frame when `hold` (a knockdown) or `death`. */
  react(S, D, group, hold){
    if(D.key==='player') return typeof WgPlayBody==='object' && WgPlayBody.react(D, group, hold);
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(D.key);
    if(!L || !L.pool || typeof WgAnimPool!=='object' || WgAnimPool.keys(L.base, group)==null) return false;
    const now=(App.R && App.R._uvSecs)||0, len=WgAnimPool.ready.get(L.base)[group.toLowerCase()][0];
    const s={group, at:now, speed:1, from:0, to:len, hold:true};
    L.hold=false;
    const ok=WgAnimPool.set(L, [s, s, s, s], false, 'react:'+group+'@'+now);
    // A hit plays through once; its next step sets the stance again (`anim`). A knockdown lies until `down` runs out.
    if(ok){ D._reactUntil=hold? Infinity : now+len; D._reactLen=len; }
    return ok;
  },
  /** A death (73_wg_scripts.js `hurt`): its group held on its last frame, and the actor left lying in it. False when the
   *  pool cannot play it (the caller lays the body down as before). */
  die(S, D){
    const g=D._deathGroup || this.deathGroup(D);
    D._deathGroup=null; D._lie=g; D._laid=false;
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(D.key), ok=this.react(S, D, g, true);
    // The face is set once, as the death animation ends (18_cellpreview.js `WgBlink.time`; cs-ghidra/archive/r130_animation.md 1).
    if(ok) D._faceAt=((App.R && App.R._uvSecs)||0)+(+D._reactLen||0);
    if(ok){ D._fell=g; if(L){ L.hold=true; if(typeof previewLieBox==='function') previewLieBox(D.key, D._reactUntil); } S.say(D.id, 'do', D.id+' falls ('+g+')'); }
    // Drawn, but its animations not in yet: `keep` lays it down once they are.
    else if(L && !L.pool && typeof WgAnimPool==='object' && WgAnimPool.on && !WgAnimPool.ready.has(L.base)){ L._kept=false; return true; }
    return ok;
  },
  /** What a scene built again forgets of an actor (each build makes its drawn actors anew: 18_cellpreview.js `_liveRefs`),
   *  put back once for each new one: a dead one lies at the end of its death group, one knocked down or out stays down,
   *  a fighter has its drawn weapon in its hand. */
  keep(S, A){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key);
    if(!L || L._kept || typeof WgAnimPool!=='object') return;
    L._kept=true;
    if(L.hold || A._laid) return;
    const armed=!!(A._cb && A._cb.drawn && this.weapon(A)) && typeof previewDrawWeapon==='function';
    if(!A.dead && !A.down && !A.out && !(A.combat && armed)) return;
    const mine=()=>App._liveRefs.get(A.key)===L;
    Promise.resolve(armed? previewDrawWeapon(A.key, true) : null).then(()=>mine() && WgAnimPool.adopt(A.key)).then(()=>{
      if(!mine() || L.hold) return;
      const g=A.dead? (A._lie || (A._lie=this.deathGroup(A))) : A.out? 'KnockOut' : A.down>0? 'KnockDown' : null;
      if(!g) return;
      const lib=L.pool && WgAnimPool.ready.get(L.base), k=lib && lib[g.toLowerCase()];
      if(!k){
        // No such group: laid on its back, as `hurt` does.
        if(A.dead && !A._laid){ A._laid=true; const r=S.rotOf(A.t); r[0]=-Math.PI/2; S.place(A.t, {rot:r}); }
        return;
      }
      const now=(App.R && App.R._uvSecs)||0, len=+k[0]||0, s={group:g, at:now-len, speed:1, from:0, to:len, hold:true};
      if(!WgAnimPool.set(L, [s, s, s, s], true, 'react:'+g)) return;
      if(A.dead){ L.hold=true; if(typeof previewLieBox==='function') previewLieBox(A.key, now); }
      else A._reactUntil=Infinity;
    }).catch(()=>{});
  },

  /* ---- a fighter's step (cs-ghidra/archive/r38.md, r39.md 2-4) ---- */
  /** One step of A fighting foe (its actor fa). Its mode (`decide`): a weapon (melee, or a bow, crossbow or thrown weapon
   *  with ammunition), bare hands, or a spell. With sight of the target (`S.los`) it draws (`drawStep`: the weapon group
   *  from Equip Start to Equip Stop on the torso and arms, the weapon in hand at Equip Attach; bare hands at once; a
   *  creature never), and meanwhile moves: out of reach it runs at the target when more than 128 away across the ground,
   *  else walks; in reach it stands, faces it, sometimes steps aside (`strafe`), and swings, shoots or casts on the timer
   *  (cs-ghidra/archive/r38.md 1) once drawn. True: this moved it. */
  step(S, A, foe, fa, dt, walk, run){
    const st=A._cb||(A._cb={timer:0, th:0, swing:null, drawn:false, draw:null, mode:null, strafe:0});
    if(A.down || A.out) return true;
    if(!st.mode) this.decide(S, A, fa);
    /* The mode is checked before each step (0x539410; cs-ghidra/archive/r131_combat_functions.md 4, H): a Target spell, or a
       summon's approach, is dropped while a summon of its own is out, and a Target spell also when the target is under
       water past its swim height and 64; the whole choice is then made again at once (potions, the heal or buff roll, the
       attack spell), so a caster with its summon beside it chooses again each step. */
    if(st.mode && !st.cast && !st.swing && this.modeDropped(S, A, foe)){ st.mode=null; this.decide(S, A, fa); }
    const p=S.posOf(A.t), q=S.posOf(foe), dx=q[0]-p[0], dy=q[1]-p[1], dz=q[2]-p[2];
    const across=Math.hypot(dx, dy), d3=Math.hypot(across, dz), R=this.reachFor(A);
    const ranged=st.mode==='ranged' || st.mode==='spell' || st.mode==='util';
    const inReach=ranged? d3<=R : Math.abs(dz)<R && d3-2*this.BODY<R;
    const sees=!S.los || S.los(A.t, foe);
    if(st.swing) return this.swingStep(S, A, fa, foe, dt, inReach);
    if(st.cast) return this.castStep(S, A, fa, foe, dt);
    if(st.mode==='drink' && sees){ this.drink(S, A, st.potion); st.mode=null; st.potion=null; this.anim(S, A); return true; }
    if(sees && !st.drawn && !st.draw) this.drawStart(S, A);
    if(st.draw) this.drawStep(S, A, dt);
    if(!inReach || !sees){
      st.timer=0; st.strafe=0;
      A._running=across>this.g('fCombatDistance');
      S.go(A, q, A._running? run : walk, ranged? Math.max(1, R*0.9) : Math.max(1, R*0.8+2*this.BODY), dt, true);
      this.anim(S, A);
      return true;
    }
    S.face(A.t, q);
    A._running=false;
    // Backing off: only for a bow or spell whose reach is under 1000 (r39.md 2, 3; normal arrows and bolts never do).
    if(ranged && R<1000 && d3<R*0.5){ S.go(A, [p[0]-dx, p[1]-dy, p[2]], run, 1, dt, true); S.face(A.t, q); this.anim(S, A); return true; }
    this.strafe(S, A, walk, dt);
    S.face(A.t, q);
    if(!st.drawn){ this.anim(S, A); return true; }
    // When to swing, shoot or cast (cs-ghidra/archive/r38.md 1): the timer runs while it is ready.
    st.timer+=dt;
    if(st.timer>=st.th){
      st.th=this.g(this.creature(A)? 'fCombatDelayCreature' : 'fCombatDelayNPC')+Math.min(this.r100()*0.01, 0.9);
      if(st.timer>=st.th){
        st.timer=0;
        if(st.mode==='spell' || st.mode==='util') this.castStart(S, A, fa, foe); else this.swingStart(S, A, fa);
      }
    }
    this.anim(S, A);
    return true;
  },
  /** How far it attacks from: melee `reach`; a bow or thrown weapon max(fProjectileMaxSpeed, 1000) x its ammunition's speed
   *  (r39.md 2); a Target spell max(fTargetSpellMaxSpeed, 1000) x its bolt's speed, a Touch one as far as its weapon (`touchReach`,
   *  r77 1), a Self one anywhere. */
  reachFor(A){
    const st=A._cb||{};
    if(st.mode==='ranged'){ const am=this.ammo(A); return Math.max(this.g('fProjectileMaxSpeed'), 1000)*(am? +am.speed||1 : 1); }
    if(st.mode==='util') return st.reach||Infinity;   // a heal or buff: at any distance, once it sees the target; a summon within 1024
    if(st.mode==='spell' && st.spell){
      const r=this.spellRange(st.spell);
      if(r===2) return Math.max(this.g('fTargetSpellMaxSpeed'), 1000)*this.boltSpeed(st.spell);
      if(r===1) return this.touchReach(A);
      return Infinity;
    }
    return this.reach(A);
  },
  /** Its ammunition: a bow's arrows or a crossbow's bolts while it has some; a thrown weapon itself. */
  ammo(A){
    const gr=A.fight && A.fight.gear;
    if(!gr || !gr.ammo || !(gr.ammoCount>0) || typeof WgScripts!=='object') return null;
    return WgScripts.weapons.get(gr.ammo)||null;
  },
  /** Whether its weapon shoots: a bow (9) or crossbow (10) with ammunition, or a thrown weapon (11) it still has. */
  shoots(A){ const w=this.weapon(A); return !!(w && (w.kind===9 || w.kind===10 || w.kind===11) && this.ammo(A)); },
  /** A weapon's condition now: the one in hand its fight's own, another its kept one (`A._cond`, as Play's menus read it),
   *  else as new; null for a weapon with no condition data (no health). */
  condNow(A, id, w){
    if(!(w && w.health>0)) return null;
    const gr=A.fight && A.fight.gear;
    if(gr && gr.weapon===id && gr.cond!=null) return gr.cond;
    return A._cond && A._cond.has(id)? +A._cond.get(id) : w.health;
  },
  /** The copy of a weapon in the best condition (0x5375a0; cs-ghidra/archive/r89_play_guesses.md 6): the one in hand or kept
   *  (`condNow`), the others not as new (`A._spare`, Play's `WgCopies`) and, when some are left as new, one of those.
   *  {c, at}: `at` null for the active copy, a number for one of the others, 'f' for one as new; c null for a weapon with
   *  no condition data. A tie keeps the active copy, then the first (a guess, TODO.md "Weapon choice"). */
  bestCopy(A, id, w){
    const cur=this.condNow(A, id, w), out={c:cur, at:null};
    if(cur==null || typeof WgCopies!=='object' || !A.items) return out;
    const n=Math.abs(A.items.get(id)|0), sp=(A._spare && A._spare.get(id))||[], gr=A.fight && A.fight.gear;
    const act=(gr && gr.weapon===id && gr.cond!=null) || !!(A._cond && A._cond.has(id));
    sp.forEach((d, i)=>{ const c=d && d.c!=null? +d.c : w.health; if(c>out.c){ out.c=c; out.at=i; } });
    if(n-(act? 1 : 0)-sp.length>0 && w.health>out.c){ out.c=w.health; out.at='f'; }
    return out;
  },
  /** The NPC's choice of weapon at each decision (`ChooseCombatAction` 0x538f00 scoring each inventory weapon, 0x5375a0;
   *  cs-ghidra/combat.md 14.2, cs-ghidra/archive/r70_open_rows.md): what it carries and what it holds, scored as `weaponScore` (a
   *  bow or crossbow with arrows or bolts of its class in the inventory, the first such stack's chop most added, x
   *  fAIRangeMeleeWeaponMult; a thrown weapon x the same; melee x fAIMeleeWeaponMult), a tie to the later. Never one at
   *  condition 0 (r70): the condition is tested only for the best-scoring weapon, and when every copy of it is at 0 no
   *  weapon is chosen at all, not the next best (cs-ghidra/archive/r74_todo_guesses.md 7.4, 0x5375a0). No bow, crossbow or
   *  thrown weapon in the water (`tooWet`, r74 7.1). A bow or crossbow scores with the first stack of its ammunition in the
   *  inventory's order, not the quiver's (r74 7.3, 0x5374d0); a thrown weapon needs no ammunition, and its model the
   *  ThrowWeapon group (r74 7.2). Of the best weapon's copies the one in the best condition is taken, those at 0 passed
   *  over (`bestCopy`, r89 6). Creatures and the player choose nothing: null. `{id, score, at}`, id '' for none, `at` the
   *  copy (`bestCopy`). */
  weaponPick(S, A){
    if(!A || A.key==='player' || this.creature(A) || !A.fight || typeof WgScripts!=='object') return null;
    const W=WgScripts.weapons, gr=A.fight.gear, items=A.items||new Map(), sk=A.fight.skills;
    const wet=this.tooWet(A);
    // Its model's groups (`groupsKnown`): a thrown weapon needs ThrowWeapon (r74 7.2, H). Not known yet: no test.
    const gl=A.key && WgScripts.groupsKnown && WgScripts.modelOfKey? WgScripts.groupsKnown(WgScripts.modelOfKey(A.key)) : null;
    const canThrow=!(gl && gl.length) || gl.some(g=>String(Array.isArray(g)? g[0] : g).toLowerCase()==='throwweapon');
    // What it held from the start but its list does not name (a leveled list's pick) stays one of its weapons.
    if(gr && gr.weapon && !items.has(gr.weapon) && A._held0==null) A._held0=gr.weapon;
    const ids=[]; if(A._held0 && !items.has(A._held0)) ids.push(A._held0);
    if(gr && gr.weapon && !items.has(gr.weapon) && gr.weapon!==A._held0) ids.push(gr.weapon);
    for(const [id, n] of items) if(n>0 && W.has(id) && !(W.get(id).kind>=12)) ids.push(id);
    const ammoOf=k=>{ for(const [id, n] of items){ const x=n>0 && W.get(id); if(x && x.kind===k) return x; } return null; };
    const armor=this.g('fAIMeleeArmorMult')*this.armorRating(A);
    let best='', bestS=-Infinity, bestC=null, bestAt=null;
    for(const id of ids){
      const w=W.get(id); if(!w) continue;
      // Its condition is scored with it, and tested only once the best is known (r74 7.4). Guess (TODO.md "Weapon
      // choice"): only a weapon with condition data (health above 0) carries copies with data of their own.
      const cp=this.bestCopy(A, id, w), c=cp.c;
      const ranged=w.kind===9 || w.kind===10 || w.kind===11;
      if(ranged && wet) continue;
      let most, mult='fAIMeleeWeaponMult';
      if(w.kind===9 || w.kind===10){
        const am=ammoOf(w.kind+3);   // the first stack that fits, in the inventory's order (r74 7.3, 0x5374d0)
        if(!am) continue;   // no ammunition of its class: 0
        most=(+w.attack[1]||0)+(+am.attack[1]||0); mult='fAIRangeMeleeWeaponMult';
      } else if(w.kind===11){
        if(!canThrow) continue;   // no ThrowWeapon group in its model (r74 7.2)
        if(!((gr && gr.weapon===id? gr.ammoCount : items.get(id))>0)) continue;   // none of the stack left
        most=+w.attack[1]||0; mult='fAIRangeMeleeWeaponMult';
      }
      else most=Math.max(+w.attack[1]||0, +w.attack[3]||0, +w.attack[5]||0);
      const skill=sk? +sk[this.skillOf(w.kind)]||0 : (A.fight.attack||35);
      const sc=skill/100*most*this.g(mult)+armor;
      if(sc>=bestS){ bestS=sc; best=id; bestC=c; bestAt=cp.at; }
    }
    // Every copy of the best at 0 (r74 7.4, 0x5375a0): no weapon, not the next best. `bestCopy` is the best of its copies.
    if(best && bestC!=null && !(bestC>0)) best='';
    return {id:best, score:best? bestS : armor, at:best? bestAt : null};
  },
  /** The water test of the weapon score (cs-ghidra/archive/r74_todo_guesses.md 7.1, H, 0x5376f9 to 0x537728): no ranged weapon
   *  when the shooter swims (WgAI `swimming`), or its feet are under the water and the water's level is over `WET_RANGED`
   *  (0.7) x (its feet's z + its height). The whole world height is scaled, not the body: at a water level of 0 it means
   *  the top of its box is under. Its height is the actor's own (`bodyHeight` unscaled: 133 for an NPC, r74 3.1). */
  WET_RANGED:0.7,
  tooWet(A){
    if(!A || !A.t || typeof WgScripts!=='object') return false;
    const Wa=typeof WgAI==='object'? WgAI : null;
    if(Wa && Wa.swimming && Wa.swimming(A)) return true;
    const w=App.R && App.R.water; if(!w || !(w.z>-Infinity)) return false;
    const S=WgScripts, z=S.posOf(A.t)[2], h=S.headOf && S.SIGHT_ABOVE!=null? S.headOf(A.t)-S.SIGHT_ABOVE : (S.BODY_HEIGHT||133);
    return z<w.z && w.z>this.WET_RANGED*(z+h);
  },
  /** The pick taken in hand (0x52c770): a new weapon at its kept condition, a bow's or crossbow's best stack of its
   *  class (the highest chop most, the first of equals: cs-ghidra/combat.md 15.8) in the quiver, a thrown weapon's own
   *  stack; none: bare hands. True when what it holds changed. */
  takePick(S, A, pick){
    if(!pick) return false;
    const gr=A.fight.gear||(A.fight.gear={weapon:'', ar:0, shield:false, ammo:'', ammoCount:0});
    const W=WgScripts.weapons, items=A.items||new Map(), w=pick.id? W.get(pick.id) : null, same=gr.weapon===pick.id;
    if(same && !(w && (w.kind===9 || w.kind===10) && !(gr.ammoCount>0))) return false;
    // The weapon put away keeps its wear (`A._cond`, what `condNow` reads), so taking it back later does not mend it.
    if(!same && gr.weapon && gr.cond!=null) (A._cond||(A._cond=new Map())).set(gr.weapon, gr.cond);
    // The copy picked is the one taken (`bestCopy`, r89 6): it becomes the active copy, the one active before goes among the
    // others (Play's `WgCopies.wear`).
    if(!same && pick.at!=null && typeof WgCopies==='object' && WgCopies.wear && A.items) WgCopies.wear(A, pick.id, pick.at);
    // The new one's condition read before it is in hand (`condNow` reads the hand's own for the weapon in hand).
    if(!same){ const c=w && w.health>0? this.condNow(A, pick.id, w) : null; gr.weapon=pick.id; gr.cond=c; }
    if(w && (w.kind===9 || w.kind===10)){
      let am='', hi=-Infinity;
      for(const [id, n] of items){ const x=n>0 && W.get(id); if(x && x.kind===w.kind+3 && (+x.attack[1]||0)>hi){ hi=+x.attack[1]||0; am=id; } }
      gr.ammo=am; gr.ammoCount=am? items.get(am)|0 : 0;
    } else if(w && w.kind===11){ gr.ammo=pick.id; gr.ammoCount=items.get(pick.id)|0; }
    if(same) return false;   // the next stack in the quiver, the bow kept in hand
    S.say(A.id, 'do', A.id+' takes '+(pick.id? 'its '+pick.id : 'to its fists'));
    return true;
  },

  /* ---- the mode: weapon, bare hands or a spell (r39.md 3: 0x538f00) ---- */
  /** The weapon's score: skill / 100 x its best most damage x fAIMeleeWeaponMult (a bow or crossbow with ammunition
   *  fAIRangeMeleeWeaponMult, its arrows' chop most added), plus fAIMeleeArmorMult x its armor rating. */
  weaponScore(A){
    const w=this.weapon(A); if(!w) return this.g('fAIMeleeArmorMult')*this.armorRating(A);
    const shoot=this.shoots(A), am=shoot? this.ammo(A) : null;
    const most=shoot? (+w.attack[1]||0)+(am && am!==w? +am.attack[1]||0 : 0) : Math.max(+w.attack[1]||0, +w.attack[3]||0, +w.attack[5]||0);
    return this.skill(A)/100*most*this.g(shoot? 'fAIRangeMeleeWeaponMult' : 'fAIMeleeWeaponMult')+this.g('fAIMeleeArmorMult')*this.armorRating(A);
  },
  /** The best attack spell's score (r39.md 3): of its spells of type 0 with a harmful effect and none the AI never casts
   *  to attack (flag 0x10000), that it can pay for: mult x cost x its cast chance, mult fAIRangeMagicSpellMult with a
   *  Target effect, else fAIMagicSpellMult; a tie to the later. None in force on itself already, and none with a Target
   *  effect at one in the water. */
  spellPick(A){
    let best=null, bestS=0; const now=this.clock(), W=typeof WgAI==='object'? WgAI : null, wet=!!(A.combat && W && W.swimming && W.swimming(A.combat.player? {t:A.combat, key:'player'} : {t:A.combat}));
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S) return null;
    for(const k of (A.fight && A.fight.spells)||[]){
      const sp=S.spellDefs.get(k); if(!sp || sp.kind!==0 || !sp.effects.length) continue;
      const info=sp.effects.map(e=>S.mgefInfo.get(e[0])||{flags:0});
      if(!info.some(i=>i.flags&0x10) || info.some(i=>i.flags&0x10000)) continue;
      if(sp.cost>(+A.mp||0) || (A._inForce && A._inForce.get(k)>now)) continue;
      const target=sp.effects.some(e=>e[2]===2); if(target && wet) continue;
      const sc=this.g(target? 'fAIRangeMagicSpellMult' : 'fAIMagicSpellMult')*sp.cost*this.castChance(A, k);
      if(sc>=bestS && sc>0){ bestS=sc; best=k; }
    }
    return best? {k:best, score:bestS} : null;
  },
  /** The effects that counter an effect running on it (cs-ghidra/archive/r40_combat.md 2.3, cs-ghidra/archive/r48_harmful.md 1: the whole table at 0x787950, 20
   *  bytes a row, one row per effect id 0-142, up to five counters in the game's order; a later one wins a tie in
   *  `findSpell`). An empty row (12, 13, 67, 68, 117, 126, 133, 135, 136) has none: the node still passes the test and
   *  draws its roll, and nothing is found. Dispel (57) is in nearly every row. */
  COUNTERS:{
    0:[57], 1:[57], 2:[57], 3:[57], 4:[57], 5:[57], 6:[57], 7:[57,8],
    8:[57], 9:[57], 10:[57], 11:[57], 12:[], 13:[], 14:[57,90,4], 15:[57,92,5],
    16:[57,91,6], 17:[57,74,79,85], 18:[57,75,80,86], 19:[57,76,81,87], 20:[57,77,82,88], 21:[57,78,83,89], 22:[57,74,79,85], 23:[57,75,80,86],
    24:[57,76,81,87], 25:[57,77,82,88], 26:[57,78,83,89], 27:[72,97,57], 28:[4,90,57], 29:[6,91,57], 30:[5,92,57], 31:[93,57],
    32:[94,57], 33:[95,57], 34:[96,57], 35:[97,57], 36:[98,57], 37:[57,3,5,6,4], 38:[57,3,5,6,4], 39:[57],
    40:[57], 41:[57], 42:[57], 43:[57], 44:[57], 45:[73,57], 46:[57], 47:[57],
    48:[57], 49:[57,51], 50:[57,52], 51:[57,49], 52:[57,50], 53:[57,55], 54:[57,56], 55:[57,53],
    56:[57,54], 57:[57], 58:[57], 59:[57], 60:[57], 61:[57], 62:[57], 63:[57],
    64:[57], 65:[57], 66:[57], 67:[], 68:[], 69:[57,32], 70:[57,33], 71:[57,34],
    72:[57,35], 73:[57], 74:[57,85,17,22], 75:[57,86,18,23], 76:[57,87,19,24], 77:[57,88,20,25], 78:[57,89,21,26], 79:[57,85,17,22],
    80:[57,86,18,23], 81:[57,87,19,24], 82:[57,88,20,25], 83:[57,89,21,26], 84:[57], 85:[57,85,17,22], 86:[57,86,18,23], 87:[57,87,19,24],
    88:[57,88,20,25], 89:[57,89,21,26], 90:[57,28], 91:[57,29], 92:[57,30], 93:[57,31], 94:[57,32], 95:[57,33],
    96:[57,34], 97:[57,35], 98:[57,36], 99:[57], 100:[57], 101:[57,55], 102:[57], 103:[57],
    104:[57], 105:[57], 106:[57], 107:[57], 108:[57], 109:[57], 110:[57], 111:[57],
    112:[57], 113:[57], 114:[57], 115:[57], 116:[57], 117:[], 118:[57,118], 119:[57,119],
    120:[57], 121:[57], 122:[57], 123:[57], 124:[57], 125:[57], 126:[], 127:[57],
    128:[57], 129:[57], 130:[57], 131:[57], 132:[71], 133:[], 134:[57], 135:[],
    136:[], 137:[57], 138:[57], 139:[57], 140:[57], 141:[57], 142:[57]},
  /** The effects the game counts as harmful when it makes the node (cs-ghidra/archive/r48_harmful.md 1: the byte +0x10, made as bit 0x10 of
   *  the effect's table flags): the Harmful flag of the effect table sent by the program (`mgefInfo`); this vanilla set when
   *  the table has no row for it (Burden, the Drain and Damage and Poison effects, Weakness, Disintegrate, Paralyze). */
  HARMFUL:new Set([7, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 45]),
  harmful(e){
    const S=typeof WgScripts==='object'? WgScripts : null, m=S && S.mgefInfo && S.mgefInfo.get(e);
    return m? !!((+m.flags||0)&0x10) : this.HARMFUL.has(e);
  },
  BOUND:[120, 121, 122, 123, 124, 125, 127, 128, 129, 130, 131],   // the Bound effects the AI casts (126 skipped: 0x538f00)
  /** Its stat over its most (0 health, 1 magicka, 2 fatigue); 1 with no most. */
  ratio(A, i){ const v=[A.hp, A.mp, A.fp][i], m=A.max && +A.max[i]; return m>0? (+v||0)/m : 1; },
  /** The harmful effects running on it that the AI tries to cure (cs-ghidra/archive/r40_combat.md 2.3, 0x538140; cs-ghidra/archive/r48_harmful.md 1): each effect
   *  node whose byte +0x10 is set (the effect's Harmful flag, `harmful`) with a row in `COUNTERS`, one whose magnitude x
   *  duration is under 26 only on rand % 100 < 25. Its magnitude is the last rolled (a damage over time is rolled again each
   *  frame; a Resist or Weakness, Absorb and a kept effect: the one roll). [[effect, magnitude], ...] */
  hurts(A){
    const out=[];
    for(const x of [...(A.dots||[]), ...(A._mg||[])]){
      if(!this.COUNTERS[x.e] || !(x.left>0) || !this.harmful(x.e)) continue;
      const m=x.mag!=null? x.mag : (x.fam || x.slot!=null || x.name!=null)? Math.abs(+x.v||0) : +x.lo||0;
      if(m*(x.dur!=null? +x.dur : x.left)<26 && !(this.r100()<25)) continue;
      out.push([x.e, m]);
    }
    return out;
  },
  /** FindSpellWithEffect (cs-ghidra/archive/r40_combat.md 2.2, 0x537d40): of its spells (type 0) and powers (5), one with effect `e` in a
   *  slot (the first such slot; `mag`: that slot's most at least it), not already in force on it, that it can pay for;
   *  the best cost x cast chance so far wins, a tie to the later. `best` {k, s} is shared across the calls. */
  findSpell(S, A, e, best, mag){
    const now=this.clock();
    for(const k of (A.fight && A.fight.spells)||[]){
      const sp=S.spellDefs.get(k); if(!sp || (sp.kind!==0 && sp.kind!==5)) continue;
      const x=sp.effects.find(f=>f[0]===e); if(!x) continue;
      if(mag && !(+x[6]>=mag)) continue;
      if(A._inForce && A._inForce.get(k)>now) continue;
      if(sp.cost>(+A.mp||0)) continue;
      const sc=sp.cost*this.castChance(A, k);
      if(best.s<=sc){ best.s=sc; best.k=k; }
    }
    return best;
  },
  /** Whether its target holds a spell ready (the target's flag +0x10 bit 14): the counter-buffs' test (2.4). */
  casting(fa){ const B=fa && fa.combat!==undefined? fa : null; return !!(B && B._cb && (B._cb.mode==='spell' || B._cb.mode==='util') && B._cb.drawn); },
  /** The AI's heal and buff choice (cs-ghidra/archive/r40_combat.md 2.1-2.4, the unpatched ChooseCombatAction): with spells and any
   *  magicka, on rand % 100 < 33, a spell (type 0 or power 5) holding, in this order, Absorb, Fortify or Restore Health
   *  (86, 80, 75) when health is under half, the same for Fatigue (88, 82, 77) under half, a counter to each harmful
   *  effect running on it (`hurts`, `COUNTERS`: its most at least that effect's magnitude), then the situational buffs
   *  of the mode it is in (`situationalWant`, 0x538240: `mode` is the game's, `gameMode`; 0 at a fight's first choice) and
   *  last Silence, Reflect or Resist Magicka (46, 68, 93) when the target has a spell ready (that block runs after the
   *  mode's, whatever the mode: 0x5382da). ONE roll and ONE best over them all (`findSpell`: the highest cost x chance,
   *  a tie to the later). Null: nothing. (The most damaged attribute or skill's Restore never fires in the game: 0.1.) */
  utilityPick(S, A, fa, mode){
    const list=(A.fight && A.fight.spells)||[];
    if(!list.length || !((+A.mp||0)>0) || !(this.r100()<33)) return null;
    const best={k:null, s:0};
    if(this.ratio(A, 0)<0.5) for(const e of [86, 80, 75]) this.findSpell(S, A, e, best);
    if(this.ratio(A, 2)<0.5) for(const e of [88, 82, 77]) this.findSpell(S, A, e, best);
    for(const [h, m] of this.hurts(A)) for(const e of this.COUNTERS[h]) this.findSpell(S, A, e, best, m);
    for(const e of this.situationalWant(S, A, fa, mode|0)) this.findSpell(S, A, e, best);
    if(this.casting(fa)) for(const e of [46, 68, 93]) this.findSpell(S, A, e, best);
    return best.k && best.s>0? best.k : null;
  },
  /** With no roll, after the heal and buff choice (2.1): a summon (102-116; FindSpellWithEffect's rules) when none of its
   *  own is out (an effect node with byte +0x11: a summon 93_wg_magic.js keeps on it), else a Bound weapon or armor piece
   *  (`BOUND`). Null: neither. */
  summonPick(S, A){
    if(!((A.fight && A.fight.spells)||[]).length || (A._mg||[]).some(x=>x.ref)) return null;
    const best={k:null, s:0};
    for(let e=102;e<=116;e++) this.findSpell(S, A, e, best);
    return best.k && best.s>0? best.k : null;
  },
  boundPick(S, A){
    if(!((A.fight && A.fight.spells)||[]).length) return null;
    const best={k:null, s:0};
    for(const e of this.BOUND) this.findSpell(S, A, e, best);
    return best.k && best.s>0? best.k : null;
  },
  /** The potions it carries (cs-ghidra/archive/r40_combat.md 2.6): the ids in its inventory the scene has an ALCH record for. */
  potions(S, A){ return [...((A.items && A.items.entries())||[])].filter(([k, n])=>n>0 && S.potionDefs && S.potionDefs.has(k)).map(([k])=>k); },
  /** One search for a potion (`CombatSession::selectAlchWithEffect` 0x538330, a counter's `selectCounterAlchemy` 0x538400):
   *  of `list` those holding any of `effects` in a slot (`mag`: that slot's most at least it) and not in force on it; one
   *  takes `best` ({k, v}) when its value (ALDT) is above it. One `best` runs through every search of a choice. */
  potionWith(S, A, list, effects, mag, best){
    const now=this.clock();
    for(const k of list){
      const d=S.potionDefs.get(k), x=d.effects.find(f=>effects.includes(f[0])); if(!x) continue;
      if(mag && !(+x[6]>=mag)) continue;
      if(A._inForce && A._inForce.get(k)>now) continue;
      if(d.value>best.v){ best.v=d.value; best.k=k; }
    }
  },
  /** The potion block (cs-ghidra/archive/r40_combat.md 2.6, cs-ghidra/archive/r50_stealth.md 5), before the spells on every decision, with no roll and no
   *  magicka: the Bound items' potions; under half health, Absorb, Fortify or Restore Health; under half fatigue, the same
   *  for Fatigue; the counters to each harmful effect running on it (`hurts`); the situational buffs of the mode it is in
   *  (`situationalWant`, the potion's twin 0x538850; `mode` the game's, `gameMode`); against a target with a spell ready,
   *  Silence, Reflect or Resist Magicka. All share one best: the dearest potion any of them finds (a tie: the first; a
   *  value of 0 never). Summon potions never do in the game (0.2: the pick is wiped): none here. Null: none. */
  potionPick(S, A, fa, mode){
    const list=this.potions(S, A); if(!list.length) return null;
    // The Code Patch's fix 24 (cs-ghidra/archive/r40_mcp_b.md, caves 0x736d60, 0x736d88, 0x736da0): a gap of 6 between two
    // potions, and Fortify or Restore Magicka (81, 76) under
    // half magicka after the health kinds.
    const mcp24=typeof WgCodePatch==='object' && WgCodePatch.on(24);
    // Both times rounded to the second, so a gap is more than 5 and up to 6 (0x736d60; cs-ghidra/archive/r58_open.md 1).
    if(mcp24 && A._drankAt!=null && Math.round(this.clock())-Math.round(A._drankAt)<this.POTION_GAP) return null;
    const best={k:null, v:0}, find=(effects, mag)=>this.potionWith(S, A, list, effects, mag, best);
    for(const e of this.BOUND) find([e]);
    if(this.ratio(A, 0)<0.5) for(const e of [86, 80, 75]) find([e]);
    if(mcp24 && this.ratio(A, 1)<0.5) for(const e of [81, 76]) find([e]);
    if(this.ratio(A, 2)<0.5) for(const e of [88, 82, 77]) find([e]);
    for(const [h, m] of this.hurts(A)) find(this.COUNTERS[h], m);
    for(const e of this.situationalWant(S, A, fa, mode|0, true)) find([e]);
    if(this.casting(fa)) for(const e of [46, 68, 93]) find([e]);
    return best.k;
  },
  /** Mode 9 (0x54a120): one of the potion drunk, its effects on itself as an alchemy source (no caster's chance in the
   *  saving throw: `effects` with no spell), in force until its longest effect ends. The next step decides again (the
   *  unpatched game has no cooldown between potions: the Code Patch's fix 24 adds one). */
  drink(S, A, k){
    const d=S.potionDefs.get(k), n=(A.items.get(k)||0)-1;
    if(n>0) A.items.set(k, n); else A.items.delete(k);
    if(!d) return;
    S.say(A.id, 'do', A.id+' drinks '+k); A._drankAt=this.clock();
    // Drinking a potion ends the Invisibility it had (cancelInvis 0x52d200 at 0x514c5e, cs-ghidra/archive/r52_followups.md 4).
    if(typeof WgMagic==='object') WgMagic.cancelInvis(S, A, 'it drinks a potion');
    const dur=Math.max(0, ...d.effects.map(e=>+e[4]||0));
    if(dur>=1) (A._inForce=A._inForce||new Map()).set(k, this.clock()+dur);
    this.effects(S, A, A, d.effects, null, 'potion:'+k);
  },
  /** The game's controller mode (+0x28, cs-ghidra/archive/r42_fight.md) for the Preview's: 1 a weapon in hand, 2 a bow or thrown
   *  weapon, 3 bare hands (a creature's own attacks too), 4 / 5 a Touch / Target attack spell, 7 fleeing, 8 a heal or
   *  buff; 0 none yet. */
  gameMode(A){
    if(A._fleeing) return 7;
    const st=A._cb, m=st && st.mode;
    if(m==='melee') return this.weapon(A)? 1 : 3;
    if(m==='ranged') return 2;
    if(m==='util') return 8;
    if(m==='spell'){ const r=this.spellRange(st.spell); return r===1? 4 : r===2? 5 : 0; }
    return 0;
  },
  /** The situational buffs' effect ids in the order the game asks for them (cs-ghidra/archive/r40_combat.md 2.4: 0x538240,
   *  `CombatSession::selectSpellDefensive` in MWSE's IDA names), by the mode the fighter is in when it chooses again (`gameMode`;
   *  the game reaches the choice at its first step with mode 0, and in a mode on the 3-second pulse, cs-ghidra/archive/r42_fight.md 4): 1, 3, 4 (a
   *  weapon, bare hands, a Touch spell): Levitate (10) when it cannot fly itself (`flies`, the base record's predicate, M) and
   *  the target stands more than 128 higher or flies (77_wg_ai.js `flying`), then Sanctuary (42), then Shield (3); 2, 5 (a bow,
   *  a Target spell): Chameleon (40); 7 (fleeing): Invisibility (39), then Chameleon (40). Other modes: none. With no target
   *  the game asks for nothing. `utilityPick` takes these into its one roll and one best; `potionPick` asks for the potion's
   *  twin (`potion`: its Levitate rule). */
  situationalWant(S, A, fa, mode, potion){
    if(!fa) return [];
    if(mode===2 || mode===5) return [40];
    if(mode===7) return [39, 40];
    if(mode!==1 && mode!==3 && mode!==4) return [];
    const W=typeof WgAI==='object'? WgAI : null, p=S.posOf(A.t), q=fa.t? S.posOf(fa.t) : null, want=[];
    // The potion's twin (0x538850) wants it for a flying target even when the drinker flies itself.
    const up=!!(W && W.flying(fa));
    if(q && (!A.flies? (p[2]+128<q[2] || up) : (!!potion && up))) want.push(10);
    want.push(42, 3);
    return want;
  },
  /** The mode, decided when it has none (r39.md 3): a spell when its score is above the weapon's; a bow when it shoots;
   *  else its weapon or bare hands. It keeps it until its magicka is 0 or its spell or weapon is gone. */
  decide(S, A, fa){
    const st=A._cb;
    st.reach=0;
    // A potion first (cs-ghidra/archive/r40_combat.md 2.6): drunk at its next step (`step`), and decided again.
    const pot=this.potionPick(S, A, fa, 0);
    if(pot){ st.mode='drink'; st.potion=pot; return; }
    // A heal or a buff (cs-ghidra/archive/r40_combat.md 2): on a 33% roll, cast at any distance and again every cadence until its magicka
    // runs out. With no roll a summon (mode 6: it comes within 1024 of the target to cast), else a Bound item (mode 8).
    // The pulse has rolled already for this choice (`rolled`, 73_wg_scripts.js `actorStep`): one roll a choice.
    const u=st.rolled? null : this.utilityPick(S, A, fa, 0); st.rolled=false;
    const sm=u? null : this.summonPick(S, A), bd=u || sm? null : this.boundPick(S, A);
    if(u || sm || bd){
      st.mode='util'; st._was='util'; st.spell=u || sm || bd; st.drawn=true; if(sm) st.reach=1024;
      S.say(A.id, 'do', A.id+' readies '+st.spell);
      return;
    }
    // The weapon: the best it carries taken in hand (r70: none at condition 0, no ranged one while it swims).
    const swapped=this.takePick(S, A, this.weaponPick(S, A));
    const sp=this.spellPick(A), ws=this.weaponScore(A), was=st._was, drawnWas=st.drawn && !swapped;
    if(sp && sp.score>ws){ st.mode='spell'; st.spell=sp.k; }
    else if(this.shoots(A)) st.mode='ranged';
    else st.mode='melee';
    st.drawn=this.creature(A) || (st.mode==='melee' && !this.weapon(A));   // a creature never draws; bare hands are drawn at once
    if(st.mode==='spell') st.drawn=true;
    // Chosen again on the pulse: the same weapon stays in hand.
    if(was===st.mode && drawnWas) st.drawn=true;
    st._was=st.mode;
    S.say(A.id, 'do', A.id+' fights with '+(st.mode==='spell'? 'the spell '+st.spell : st.mode==='ranged'? 'its '+A.fight.gear.weapon : this.weapon(A)? 'its '+A.fight.gear.weapon : 'its fists'));
  },

  /** Whether A's mode ends before this step (`step`; 0x539410, r131 4): mode 5, a Target spell, and mode 6, a summon's
   *  approach (`util` with the 1024 reach), while an effect of A's is a summon (`_mg` with a reference, as `summonPick`
   *  asks); mode 5 too while the target is deeper than its swim height (fSwimHeightScale x 128, as `WgAI.swimming`) and 64.
   *  TODO(r131 4): the swim height is the target's own (its height x the scale), here 128 as `swimming` has it; and whether a
   *  cast or a swing under way ends with its mode was not read: here it finishes (TODO.md). */
  modeDropped(S, A, foe){
    const st=A._cb, target=st.mode==='spell' && this.spellRange(st.spell)===2, summon=st.mode==='util' && st.reach===1024;
    if(!target && !summon) return false;
    if((A._mg||[]).some(x=>x.ref)) return true;
    if(!target || !foe) return false;
    const R=typeof App==='object' && App.R, w=R && R.water, W=typeof WgAI==='object'? WgAI : null;
    if(!w || !(w.z>-Infinity)) return false;
    const swim=(W && W.gs && +W.gs.ai.fSwimHeightScale) || 0.9;
    return w.z-S.posOf(foe)[2]>swim*128+64;
  },

  /* ---- drawing and putting away (r39.md 4) ---- */
  drawStart(S, A){
    const st=A._cb, w=this.weapon(A), g=this.stance(A).group;
    if(!w || !g){ st.drawn=true; return; }
    const K=this.model(A) && typeof WgAnimPool==='object'? WgAnimPool.keys(this.model(A), g) : null;
    const k=n=>K && K.has(n)? K.get(n) : null;
    const start=k('equip start'), attach=k('equip attach'), stop=k('equip stop');
    st.draw=start!=null && stop!=null? {g, t:0, start, attach:attach ?? stop, stop, keyed:true} : {g, t:0, start:0, attach:0.3, stop:0.5, keyed:false};
  },
  drawStep(S, A, dt){
    const st=A._cb, d=st.draw; d.t+=dt;
    if(!d.attached && d.t>=d.attach-d.start){ d.attached=true; this.handled(S, A, this.weapon(A), true); if(typeof previewDrawWeapon==='function') previewDrawWeapon(A.key, true); }
    if(d.t>=d.stop-d.start){ st.draw=null; st.drawn=true; }
  },
  /** At the end of its fight a non-player puts its weapon away (r39.md 4: Unequip Start to Detach to Stop). */
  sheathe(S, A){
    const st=A._cb; if(!st || !st.drawn || !this.weapon(A) || A.key==='player') return;
    st.drawn=false; st.mode=null;
    const g=this.stance(A).group, K=g && this.model(A) && typeof WgAnimPool==='object'? WgAnimPool.keys(this.model(A), g) : null;
    const k=n=>K && K.has(n)? K.get(n) : null, a=k('unequip start'), b=k('unequip stop');
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key);
    if(L && L.pool && a!=null && b!=null){
      const now=(App.R && App.R._uvSecs)||0, up={group:g, at:now, speed:1, from:a, to:b, hold:true}, low={group:'Idle', at:now, speed:1};
      WgAnimPool.set(L, [low, up, up, up], false, 'sheathe@'+now);
      A._reactUntil=now+(b-a);
    }
    if(typeof previewDrawWeapon==='function') setTimeout(()=>previewDrawWeapon(A.key, false), 0);
  },

  /* ---- strafing (r39.md 4: 0x549b80) ---- */
  /** In reach, each step: rand%100 at most 20 ends a sidestep; otherwise one goes on, and none starts on 99 (to its left)
   *  or 97-98 (to its right). Sideways at 0.75 of its walk, still facing its target. A creature that is not Biped never
   *  does (the Preview does not know which are: no creature does). */
  strafe(S, A, walk, dt){
    const st=A._cb;
    if(this.creature(A)){ st.strafe=0; return; }
    const r=this.r100();
    if(r<=20) st.strafe=0;
    else if(!st.strafe) st.strafe=r===99? -1 : (r===97 || r===98)? 1 : 0;
    if(!st.strafe) return;
    const p=S.posOf(A.t), yaw=S.rotOf(A.t)[2]||0, right=[Math.cos(yaw), -Math.sin(yaw)], v=0.75*walk*dt*st.strafe;
    S.place(A.t, {pos:[p[0]+right[0]*v, p[1]+right[1]*v, p[2]]});
    A._moved=true;
  },

  /* ---- wear (r39.md 4) ---- */
  wear(S, A, n){
    const gr=A.fight && A.fight.gear; if(!gr || gr.cond==null || (S.god && A.key==='player')) return;   // god mode (0x55840f)
    gr.cond-=n;
    if(gr.cond<=0){
      S.say(A.id, 'do', A.id+'\'s '+gr.weapon+' breaks');
      const id=gr.weapon; gr.weapon=''; gr.cond=null;
      // It stays in the inventory at condition 0 (cs-ghidra/combat.md 11.4), never picked again (r70, `weaponPick`).
      if(A.key!=='player' && id) (A._cond||(A._cond=new Map())).set(id, 0);
      if(A._cb){ A._cb.mode=null; A._cb.drawn=false; }
      if(typeof previewDrawWeapon==='function') previewDrawWeapon(A.key, false);
      if(A.key==='player') this.broke(S, A, id);
    }
  },
  /** Play's player's broken weapon or armor: kept at condition 0 (mended by repair), taken off as the game unequips it, and
   *  the gear the fight reads built again. */
  broke(S, D, id){
    (D._cond||(D._cond=new Map())).set(id, 0);
    if(D.equipped) D.equipped.delete(id);
    const M=typeof WgMenus==='object'? WgMenus : null, P=typeof WgPlayFight==='object'? WgPlayFight : null;
    if(M && M.D && M.applyGear) M.applyGear(D);
    D._gearSig=null;
    if(P && P.gear && D.pcSkills && D.fight) P.gear(S, D);
  },
  /** A skill used in a fight: Play's player only (95_wg_play_fight.js `used`, its first use value). */
  practice(A, skill){ if(A && A.key==='player' && skill>=0 && typeof WgPlayFight==='object') WgPlayFight.used(skill, 0); },
  /** The slot a blow wears (r39.md 4: rand%100, cuirass 30, shield, the pauldrons, greaves, helmet and boots 10 each, the
   *  gauntlets 5 each): an empty slot nothing; a piece the armor took off the blow; at 0 it is taken off. `hit`: the blow's
   *  split, {taken, left, s}, for the sound's volume (`armorHitVolume`). */
  armorWear(S, D, n, hit){
    // The slot is rolled on every hit, even with nothing taken off (`applyAR` 0x54d820): the struck piece sounds by its
    // weight class, and Play's player practices its skill.
    if(this.creature(D)) return;
    const r=this.r100(), slot=r<30? 1 : r<40? 8 : r<50? 2 : r<60? 3 : r<70? 4 : r<80? 0 : r<90? 5 : r<95? 6 : 7;
    const p=((D.fight && D.fight.armor)||[]).find(x=>x.slot===slot);
    // Play's player hit there: the piece's skill, a bare slot's Unarmored.
    this.practice(D, p? this.armorSkill(D, p) : 17);
    if(!p) return;
    const v=this.armorHitVolume(hit);
    this.noise(S, D, this.armorSound(D, p), 1, v.vol, v.flat);
    if(!(n>0)) return;
    p.cond-=n;
    if(p.cond<=0) this.breakPiece(S, D, p);
  },
  /** The skill a worn piece's weight class is rated by: 3 Heavy, 2 Medium, 21 Light (a weightless piece too: `getWeightClass`
   *  0x4a0f30). The piece carries it, else the player's item table does. */
  armorSkill(D, p){
    const def=p && D._defs && D._defs.get(p.id), k=p && p.skill!=null? p.skill : def? def.skill : -1;
    return k===3 || k===2? k : 21;
  },
  armorSound(D, p){ const k=this.armorSkill(D, p); return (k===3? 'Heavy' : k===2? 'Medium' : 'Light')+' Armor Hit'; },
  /** The armor hit's volume (`applyAR` 0x54d8e0-0x54d970, cs-ghidra/sound.md 9): when the armor took at least twice what
   *  was left, the full byte 250 whatever the master and effects sliders say (`flat`, past them); else the sliders' product
   *  x (200 + the whole part of 50 x the swing) / 250, so 80 to 100 percent of them. A volume byte is the two sliders'
   *  product / 250 (sound.md 2), so 250 is both sliders full, Play's gain 1. The Code Patch's fix 38, when switched on:
   *  the jump to the full case is gone (two NOPs at 0x54d906; cs-ghidra/archive/r113_combat_magic_sound_animation.md 3), so it
   *  is always the sliders x (200 + 50 x the swing) / 250. With no split given: the swing's full share, through the sliders. */
  armorHitVolume(hit){
    if(!hit) return {vol:1, flat:false};
    const taken=+hit.taken||0, left=+hit.left||0;
    if(taken>=2*left && !(typeof WgCodePatch==='object' && WgCodePatch.on(38))) return {vol:1, flat:true};
    const s=Math.max(0, Math.min(1, +hit.s||0));
    return {vol:(200+Math.floor(50*s))/250, flat:false};
  },
  /** An actor's whole rating at full condition worked out again after a piece goes on or off (`gear.ar`): each slot's share
   *  of its piece or of the bare skin (Unarmored squared x the two fUnarmoredBase). Play's player's is its own `gear`'s. */
  rateGear(S, D){
    const f=D.fight, sk=f && f.skills; if(!sk || !f.gear || D.key==='player') return;
    const SH=[0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1], list=f.armor||[], bare=(+sk[17]||0)**2*S.armorRules.bare;
    f.gear.ar=list.length? SH.reduce((t, s, i)=>{ const p=list.find(x=>x.slot===i); return t+s*(p? p.rating : bare); }, 0) : 0;
    f.gear.shield=list.some(p=>p.slot===8);
  },
  /** Bound armor put on in place of what fills its slots (0x465de0); its rating as any piece's (`calcItemARWithNPCBase`
   *  0x4a0fd0): its own x the skill of its weight class / iBaseArmorSkill, a weightless one's its own, unscaled. What came
   *  off is returned, for `endBound`. */
  wearBound(S, D, ids){
    const was=[], f=D.fight; if(!f) return was;
    if(D.key==='player'){
      const eq=D.equipped||(D.equipped=new Set()), slot=id=>{ const d=S.armorDefs.get(id)||(D._defs && D._defs.get(id)); return d? d.slot : -1; };
      const arm=id=>S.weapons.has(id) && !(S.weapons.get(id).kind>=12);
      for(const id of ids){
        for(const x of [...eq]) if(x!==id && (arm(id)? arm(x) : slot(id)>=0 && slot(x)===slot(id))){ eq.delete(x); was.push(x); }
        eq.add(id);
      }
      D._gearSig=null;
      return was;
    }
    const sk=f.skills; if(!sk || this.creature(D)) return was;
    if(!f.gear) f.gear={weapon:'', ar:0, shield:false, ammo:'', ammoCount:0};
    const list=f.armor=(f.armor||[]).slice();
    for(const id of ids){
      const d=S.armorDefs.get(id); if(!d) continue;
      const i=list.findIndex(p=>p.slot===d.slot); if(i>=0) was.push(list.splice(i, 1)[0]);
      list.push({id, slot:d.slot, rating:d.skill<0? d.rating : d.rating*(+sk[d.skill]||0)/S.armorRules.base, health:d.health, cond:d.health, skill:d.skill});
    }
    this.rateGear(S, D);
    return was;
  },
  /** The Bound things off again and what they took the place of back on, as far as its slot is still free and it is still had. */
  endBound(S, D, ids, was){
    if(D.key==='player'){
      const eq=D.equipped; if(!eq) return;
      for(const id of ids) if(!(D.items && D.items.get(id)>0)) eq.delete(id);
      for(const id of was||[]) if(D.items && D.items.get(id)>0) eq.add(id);
      D._gearSig=null;
      return;
    }
    const f=D.fight; if(!f || !f.armor) return;
    f.armor=f.armor.filter(p=>!ids.includes(p.id));
    for(const p of was||[]) if(!f.armor.some(x=>x.slot===p.slot)) f.armor.push(p);
    this.rateGear(S, D);
  },
  breakPiece(S, D, p){
    const list=D.fight.armor, i=list.indexOf(p); if(i>=0) list.splice(i, 1);
    this.rateGear(S, D);
    if(p.slot===8 && D.fight.gear) D.fight.gear.shield=false;
    if(D.key==='player' && p.id) this.broke(S, D, p.id);
    S.say(D.id, 'do', D.id+'\'s armor ('+['helmet', 'cuirass', 'left pauldron', 'right pauldron', 'greaves', 'boots', 'left gauntlet', 'right gauntlet', 'shield'][p.slot]+') breaks');
  },

  /** Disintegrate Weapon (37) and Armor (38) landing (cs-ghidra/magic.md 8.11; 0x460780, 0x4608c0): on NPCs and the
   *  player only, never resisted (resist slot 0). Unpatched, one with a duration takes, each frame, its magnitude x the
   *  frame's seconds cut to a whole number (`dotsFrame`, `disintegrateStep`), so at usual frame rates a small one takes
   *  nothing; it ends at once when there is nothing to take it from. The Code Patch's fix 112: magnitude x duration (1
   *  with none) at once, a weapon as new too. */
  disintegrate(S, A, D, e, lo, hi, dur, k){
    if(this.creature(D)) return;
    if(typeof WgCodePatch==='object' && WgCodePatch.on(112)){ this.disintegrateStep(S, D, e, this.roll(lo, hi)*(dur>=1? dur : 1), true); return; }
    // One with no duration: rolled once and taken whole (0x518460, cs-ghidra/magic.md 8.11).
    if(!(dur>=1)){ this.disintegrateStep(S, D, e, this.roll(lo, hi)); return; }
    if(!this.disintegrateStep(S, D, e, 0)) return;
    (D.dots=D.dots||[]).push({dis:true, lo, hi, mag:lo, left:dur, dur, by:A, e, spell:!!k, k});
  },
  /** The game's slots Disintegrate Armor takes in turn (cs-ghidra/archive/r72_guesses_and_rows.md 8, H): shield, cuirass, left and right
   *  pauldron, left and right bracer (9, 10), left and right gauntlet, helmet, greaves, boots. */
  DISINTEGRATE_ORDER:[8, 1, 2, 3, 9, 10, 6, 7, 0, 4, 5],
  /** A worn piece's own slot in the game: a bracer, kept in its gauntlet's slot (6, 7) here, is 9 or 10 by its record. */
  ownSlot(p){
    if(p.slot!==6 && p.slot!==7) return p.slot;
    const r=p.id && typeof WgMenus==='object' && WgMenus.item? WgMenus.item(p.id) : null;
    return r && r.t==='ARMO' && (r.st===9 || r.st===10)? p.slot+3 : p.slot;
  },
  /** One part of a Disintegrate on `D`'s piece: `amount` cut to a whole number comes off its condition. The weapon's is
   *  the one worn, and unpatched only one worn down already (the game takes a copy that drops an as-new item's data,
   *  `canonicalCopy` 0x465420, and with no data the effect ends); the armor's is the worn piece itself, in
   *  `DISINTEGRATE_ORDER`. Under 1 the piece is taken off at condition 0. False: the effect ends (nothing to take it
   *  from, or the piece gone). */
  disintegrateStep(S, D, e, amount, patched){
    const n=Math.trunc(+amount||0), gr=D.fight && D.fight.gear;
    if(e===37){
      const w=gr && this.weapon(D);
      if(!w || gr.cond==null || !(w.health>0)) return false;
      if(!patched && gr.cond>=w.health) return false;
      if(n>0) this.wear(S, D, n);
      return gr.cond!=null && !!gr.weapon;
    }
    const list=(D.fight && D.fight.armor)||[], p=this.DISINTEGRATE_ORDER.reduce((f, s)=>f || list.find(x=>this.ownSlot(x)===s), null);
    if(!p) return false;
    if(n>0) p.cond-=n;
    if(p.cond<1){ p.cond=0; this.breakPiece(S, D, p); return false; }
    return true;
  },

  /* ---- bows, crossbows and thrown weapons (r39.md 2) ---- */
  arrows:[],
  /** The release of a shot: the swing's fatigue, the ammunition spent, the damage fixed now (the bow's chop range plus its
   *  ammunition's - a thrown weapon is its own, so twice its own - by the strength, the Strength factor and the bow's
   *  condition), the bow worn (max(1, trunc(0.1 x the damage))), and the arrow launched: from 0.9 of the body's height and
   *  0.7 of its width ahead, aimed by `aim` (the lead on a moving target), at Min + (Max - Min) x s x the ammunition's
   *  speed, falling 22.5 units a second each second. It lands only on the shooter's enemies; the hit roll is made then. */
  shoot(S, A, fa, foe, sw){
    const w=this.weapon(A), am=this.ammo(A), gr=A.fight.gear, bow=gr.weapon, ammoId=gr.ammo;
    if(!w || !am) return;
    const dir=sw.dir || this.aim(S, A, fa, foe, w.kind===11, am);   // `dir`: where Play's player looks
    A.fp=Math.max(0, (+A.fp||0)-this.swingCost(A));
    gr.ammoCount--;
    // One taken out of an NPC's inventory as well (0x528200 via 0x499550, cs-ghidra/combat.md 15.8), so the next
    // weapon choice (`weaponPick`) counts what is left.
    if(A.key!=='player' && A.items && A.items.has(gr.ammo)){ const n=(A.items.get(gr.ammo)|0)-1; if(n>0) A.items.set(gr.ammo, n); else A.items.delete(gr.ammo); }
    const thrown=w.kind===11, lo=(+w.attack[0]||0)+(+am.attack[0]||0), hi=(+w.attack[1]||0)+(+am.attack[1]||0);
    const dmg=(lo+(hi-lo)*sw.s)*(0.5+this.strengthNow(A)*0.01)*this.condOf(A);
    if(!thrown) this.wear(S, A, Math.max(1, Math.trunc(this.g('fWeaponDamageMult')*dmg)));
    if(thrown && gr.ammoCount<=0){ gr.weapon=''; gr.cond=null; A._cb.mode=null; A._cb.drawn=false; }
    const p=S.posOf(A.t), yaw=S.rotOf(A.t)[2]||0, wide=2*this.BODY;
    const from=[p[0]+Math.sin(yaw)*0.7*wide, p[1]+Math.cos(yaw)*0.7*wide, p[2]+0.9*this.HEIGHT];
    const lo2=this.g(thrown? 'fThrownWeaponMinSpeed' : 'fProjectileMinSpeed'), hi2=this.g(thrown? 'fThrownWeaponMaxSpeed' : 'fProjectileMaxSpeed');
    const speed=(lo2+(hi2-lo2)*sw.s)*(+am.speed||1);
    A._aimSin=+dir[2]||0;   // what its torso tilts by from now on (`torsoFrame`)
    this.arrows.push({p:from, v:dir.map(x=>x*speed), shooter:A, dmg, s:sw.s, ammo:ammoId, bow:bow||ammoId, trail:[from.slice()], flown:0});
    S.say(A.id, 'do', A.id+' shoots ('+Math.round(speed)+' units a second, '+gr.ammoCount+' left)');
  },
  /** Where a shot is aimed (cs-ghidra/archive/r40_combat.md 3, the unpatched 0x572970): a unit vector. From S, the shooter's position
   *  0.9 of its height up, at T, the target's position. The plain aim, when the target is within 512 units of the
   *  shooter's feet, its speed x 1.25 (v) is at most 1 a second, or its movement (D, its route's goal less T; with no
   *  goal T itself, the game's quirk) is at most 1 long: the shooter's own facing, pitched at 0.7 of the target's
   *  height. Else the lead, two guesses of the time of flight at R = max(the ammunition's speed, 1) x
   *  fProjectileMaxSpeed (a thrown weapon fThrownWeaponMaxSpeed; under 1: 1000), along D across the ground only: L1 =
   *  |T - S| / R x v, P1 = T + L1 x n; L2 = |P1 - S| / R x v, P2 = T + L2 x n; turned to P2, pitched at the target's
   *  height x 0.7 when |P1 - S| is under R, else x 1, over the distance to P2 with the height between S and T in it (as
   *  the game writes it). A target gone or dead: the facing, level. */
  aim(S, A, D, foe, thrown, am){
    const p=S.posOf(A.t), yaw0=S.rotOf(A.t)[2]||0, H=this.HEIGHT;
    const dirOf=(yaw, el)=>[Math.sin(yaw)*Math.cos(el), Math.cos(yaw)*Math.cos(el), Math.sin(el)];
    if(!foe || !D || D.dead) return dirOf(yaw0, 0);
    const s=[p[0], p[1], p[2]+0.9*H], T=S.posOf(foe), Ht=H;
    let G=this.g(thrown? 'fThrownWeaponMaxSpeed' : 'fProjectileMaxSpeed'); if(G<1) G=1000;
    const R=Math.max(+am.speed||0, 1)*G, v=(+D._spd||0)*1.25;
    const goal=D._route && D._route.to, zero=!goal || (!goal[0] && !goal[1] && !goal[2]);
    const Dv=zero? T.slice() : [goal[0]-T[0], goal[1]-T[1], goal[2]-T[2]];
    const plain=Math.hypot(T[0]-p[0], T[1]-p[1], T[2]-p[2])<=512 || v<=1 || Dv[0]*Dv[0]+Dv[1]*Dv[1]+Dv[2]*Dv[2]<=1;
    if(plain) return dirOf(yaw0, Math.atan2(T[2]+0.7*Ht-s[2], Math.hypot(T[0]-s[0], T[1]-s[1])));
    const hl=Math.hypot(Dv[0], Dv[1]), n=hl<=1e-6? [0, 0] : [Dv[0]/hl, Dv[1]/hl];
    const d3=Math.hypot(T[0]-s[0], T[1]-s[1], T[2]-s[2]);
    const L1=d3/R*v, P1=[T[0]+L1*n[0], T[1]+L1*n[1], T[2]];
    const d1=Math.hypot(P1[0]-s[0], P1[1]-s[1], P1[2]-s[2]), hf=d1<R? 0.7 : 1;
    const L2=d1/R*v, P2=[T[0]+L2*n[0], T[1]+L2*n[1]];
    const yaw=Math.atan2(P2[0]-s[0], P2[1]-s[1]);
    return dirOf(yaw, Math.atan2(T[2]+hf*Ht-s[2], Math.hypot(P2[0]-s[0], P2[1]-s[1], T[2]-s[2])));
  },
  /** An actor's speed over its last frame, units a second (the game's +0x64, its last displacement, x what makes it a
   *  rate: cs-ghidra/archive/r40_combat.md 3), for the arrow lead. */
  track(S, A, dt){
    if(!A || !A.t || !(dt>0)) return;
    const p=S.posOf(A.t), o=A._lastP;
    A._spd=o? Math.hypot(p[0]-o[0], p[1]-o[1], p[2]-o[2])/dt : 0;
    A._lastP=p.slice();
  },
  /** The arrows' flight each frame: falling, the first enemy of the shooter whose body it enters is hit (another actor: it
   *  is gone); the water, the ground, or a wall, door, rock or floor it flies into ends it (every contact ends a shot,
   *  0x573820; cs-ghidra/archive/r127_shots_and_targets.md 1): each step of its bent path is asked of the collision world the
   *  actors walk in (71_wg_walk.js `aiWorld`, `rayIn`), the land still by its height. */
  arrowsFrame(S, dt){
    // The player's speed (the actors' is taken at their tick), for the lead of a shot at it.
    const P=S.actors && S.actors.get('player'); if(P) this.track(S, P, dt);
    if(!this.arrows.length) return;
    const R=App.R, o=(App._scene && App._scene.origin)||[0, 0], Wk=typeof WgWalk==='object'? WgWalk : null;
    for(const a of this.arrows.slice()){
      let left=dt, end=null;
      // TODO(r127 1 guess): the actors' collision world stands in for the game's (an AvoidNode's shape, which a shot flies
      // through in the game, is not told apart), and it is the one round the camera: TODO.md "Shots through walls".
      const W=Wk && Wk.aiWorld? Wk.aiWorld([a.p[0]-o[0], a.p[1]-o[1]]) : null;
      while(left>1e-9 && !end){
        const t=Math.min(left, 0.02); left-=t;
        a.v[2]-=22.5*t;
        const was=a.p[2];
        a.p=[a.p[0]+a.v[0]*t, a.p[1]+a.v[1]*t, a.p[2]+a.v[2]*t];
        a.flown+=Math.hypot(a.v[0], a.v[1], a.v[2])*t;
        // The water's surface takes it (`onWaterCollision` 0x573790).
        if(S.meetsWater && S.meetsWater(was, a.p[2])){ end={water:true}; break; }
        if(W && Wk.rayIn){
          const q=[a.p[0]-a.v[0]*t, a.p[1]-a.v[1]*t, was], d=[a.p[0]-q[0], a.p[1]-q[1], a.p[2]-q[2]], l=Math.hypot(d[0], d[1], d[2]);
          const h=l>1e-9? Wk.rayIn(W, [q[0]-o[0], q[1]-o[1], q[2]], d.map(x=>x/l), l) : null;
          if(h && isFinite(h.t) && h.t<=l){ a.p=q.map((x, i)=>x+d[i]/l*h.t); end={wall:true}; break; }
        }
        const gz=R && R.groundZ? R.groundZ(a.p[0]-o[0], a.p[1]-o[1]) : null;
        if(gz!=null && a.p[2]<gz){ end={ground:true}; break; }
        for(const B of S.actors.values()){
          if(B===a.shooter || B.dead || !B.move || (S.isBody && !S.isBody(B))) continue;
          if(S.cellHere && !S.cellHere(B)) continue;   // no body of a cell left behind (cs-ghidra/archive/r71_theft_and_stairs.md)
          const q=S.posOf(B.t);
          if(Math.hypot(a.p[0]-q[0], a.p[1]-q[1])<=S.BOLT_BODY.r && a.p[2]>=q[2] && a.p[2]<=q[2]+S.BOLT_BODY.h){ end={hit:B}; break; }
        }
        if(!end && a.flown>32768) end={gone:true};
      }
      a.trail.push(a.p.slice()); if(a.trail.length>6) a.trail.shift();
      if(end){ this.arrows.splice(this.arrows.indexOf(a), 1); this.arrowLands(S, a, end); }
    }
    this.drawArrows(S);
  },
  arrowLands(S, a, end){
    const A=a.shooter, who=A.id;
    if(!end.hit){
      S.say(who, 'do', who+'\'s arrow '+(end.water? 'hits the water' : end.ground? 'hits the ground' : end.wall? 'hits a wall' : 'is gone'));
      // An object, the land or the water: its cast-on-strike enchantment goes off there, area and all (0x573820, 0x573670 ->
      // 0x5175c0, `onWaterCollision` 0x573790; cs-ghidra/combat.md 15, r127 1).
      if(end.water || end.ground || end.wall) this.shotAt(S, A, a.p.slice(), a.ammo);
      return;
    }
    const D=end.hit;
    // Only the shooter's enemies (a non-player's arrow): another actor it passes into makes it vanish.
    if(A.key!=='player' && !(A.enemies||[]).some(e=>S.sameRef(e, D.t))){ S.say(who, 'do', who+'\'s arrow vanishes into '+D.id); return; }
    // The player's shot at one who has not seen it: no evasion, and the knocked down's multiplier (0x573860).
    const unaware=A.key==='player' && typeof WgPlayFight==='object' && WgPlayFight.unaware(S, D);
    if(this.r100()>=this.hitChance(A, D, unaware)){ this.foeSeen(A, D); S.say(who, 'do', who+'\'s arrow misses '+D.id); return; }
    this.shieldBurn(S, A, D);
    this.shotCast(S, A, D, a.ammo);
    let d=a.dmg;
    // Resist Normal Weapons (0x5568f0, r126 1): it counts only when neither the bow nor the ammunition is enchanted or flagged
    // to ignore it (a thrown weapon is both).
    if(!this.beatsNormal(S.weapons.get(a.bow)) && !this.beatsNormal(S.weapons.get(a.ammo))) d*=1-this.resist(D, 12)/100;
    if(unaware || D.down || D.out) d*=this.g('fCombatKODamageMult');   // not for paralysis (cs-ghidra/archive/r52_misc.md 1b)
    const raw=d, ar=this.armorRating(D);
    // The armor sound's swing is the shot's own stored strength (0x573860, 0x556ac2; r113 §3).
    // What was taken is before the floor of 1, what is left after it (r113 §3).
    if(ar>0 && d>0){ const x=Math.max(d/(d+ar), this.g('fCombatArmorMinMult')), pre=d*x; d=Math.max(1, pre); this.armorWear(S, D, Math.trunc(raw-d), {taken:raw-pre, left:d, s:a.s}); }
    else if(d>0) this.armorWear(S, D, 0, {taken:0, left:d, s:a.s});
    d=this.scaled(A, D, d);
    if(raw>1) this.practice(A, 23);   // a projectile: Marksman, a thrown one too
    if(D.hp-d<=1) D._deathGroup=this.deathGroup(D);
    if(d>0) this.noise(S, D, 'Health Damage');
    S.hurt(D, Math.round(d*10)/10, A, null);
    // The arrow kept by whoever it hit, fProjectileThrownStoreChance of the time (never the player's).
    if(D.key!=='player' && D.items && !(S.weapons.get(a.ammo)||{}).enchant && this.r100()<this.g('fProjectileThrownStoreChance')) D.items.set(a.ammo, (D.items.get(a.ammo)||0)+1);
    if(D.dead) return;
    if(!D.down && !D.out && raw>0 && this.knocks(D, raw)){ D.down=this.downFor(D); this.react(S, D, 'KnockDown', true); }
    else if(!D.down && !D.out) this.react(S, D, 'Hit'+(1+this.r100()%5));
  },
  drawArrows(S){
    const R=App.R; if(!R || !R.setOverlay || typeof OvlLines==='undefined') return;
    const o=(App._scene && App._scene.origin)||[0, 0], L=new OvlLines(), sh=p=>[p[0]-o[0], p[1]-o[1], p[2]];
    for(const a of this.arrows) for(let i=1;i<a.trail.length;i++) L.seg(sh(a.trail[i-1]), sh(a.trail[i]), [0.85, 0.75, 0.55, 0.3+0.7*i/a.trail.length]);
    R.setOverlay('wg_arrows', L.size? L : null);
  },

  /* ---- spells (r39.md 3) ---- */
  /** The skill of a magic school (0 Alteration ... 5 Restoration). */
  SCHOOL_SKILL:[11, 13, 10, 12, 14, 15],
  /** An effect's cost (0x4aa700): base x 0.05 x area + base x 0.1 x (least + most) / 2 x max(1, duration), x 1.5 for
   *  Target, x fEffectCostMult. */
  effectCost(e){
    const info=typeof WgScripts==='object' && WgScripts.mgefInfo.get(e[0]); const base=info? info.base : 1;
    const [, , range, area, dur, lo, hi]=e;
    return (base*0.05*area+base*0.1*(lo+hi)/2*Math.max(1, dur))*(range===2? 1.5 : 1)*this.g('fEffectCostMult');
  },
  /** The cast chance (0x4aa950): fatigue term x (0.1 Luck + (2 x skill - the spell's cost) + 0.2 Willpower), the skill
   *  that of the effect whose 2 x skill - its cost is the least; a spell that always succeeds (flag 4) or a power: 100. */
  castChance(A, k){
    const S=typeof WgScripts==='object'? WgScripts : null, sp=S && S.spellDefs.get(k); if(!sp) return 0;
    if(S.god && A.key==='player') return 100;   // the console's god mode (0x4aab7c)
    // Silenced (effect 46, the actor's +0x340 non-zero; cs-ghidra/archive/r39_spells.md 2.1): 0, before a power or a sure spell's 100.
    if(sp.kind===10) return 100;   // an enchantment's never fails (r60 1)
    if(typeof WgMagic==='object' && WgMagic.silenced(A)) return 0;
    if(sp.kind===5 || (sp.flags&4)) return 100;
    const sk=A.fight && A.fight.skills;
    const skillOf=e=>{ const info=S.mgefInfo.get(e[0]); return sk? +sk[this.SCHOOL_SKILL[info? info.school : 2]]||0 : this.skill(A); };
    const worst=this.castEffect(sp, skillOf), skill=worst? skillOf(worst) : 50;
    return this.ft(A)*(0.1*this.attr(A, 7)+(2*skill-sp.cost)+0.2*this.attr(A, 2));
  },
  /** The effect a spell's chance goes by: the least of twice its school's skill less its cost. */
  castEffect(sp, skillOf){ let out=null, least=Infinity; for(const e of sp.effects){ const v=2*skillOf(e)-this.effectCost(e); if(v<least){ least=v; out=e; } } return out; },
  /** The skill a cast of `k` practices: that effect's school's. */
  castSkill(S, A, k){
    const sp=S.spellDefs.get(k), sk=(A.fight && A.fight.skills)||[], of=e=>{ const info=S.mgefInfo.get(e[0]); return this.SCHOOL_SKILL[info? info.school : 2]; };
    const e=sp && this.castEffect(sp, x=>+sk[of(x)]||0);
    return e? of(e) : -1;
  },
  spellRange(k){ const sp=WgScripts.spellDefs.get(k); return sp && sp.effects.length? sp.effects[0][2] : 0; },
  boltSpeed(k){ const b=WgScripts.spellBolts.get(k); return b? (+b.speed||1000)/1000 : 1; },
  /** A cast begins (r39.md 3): its magicka and fatigue paid now (short of magicka: nothing paid, it fizzles), its group
   *  SpellCast from the key set of its first effect's range. */
  castStart(S, A, fa, foe){
    const st=A._cb, k=st.spell, sp=S.spellDefs.get(k);
    const sure=S.god && A.key==='player';   // god mode: cast without the magicka for it, what there is still spent (0x514e59)
    if(!sp || (!sure && (+A.mp||0)<=0)){ st.mode=null; return; }
    const range=['self', 'touch', 'target'][this.spellRange(k)]||'self';
    if(!sure && (+A.mp||0)<sp.cost){ S.say(A.id, 'do', A.id+' tries '+k+': not enough magicka'); st.mode=null; return; }
    A.mp=sure? Math.max(0, (+A.mp||0)-sp.cost) : A.mp-sp.cost;
    // Its fatigue (0x514380): unpatched the base multiplies, base x mult x burden / capacity x the cost; the Code Patch's
    // fix 74 adds it, (base + mult x burden / capacity) x the cost (cs-ghidra/code_patch.md, fix 74).
    const cap=this.capacity(A), ratio=cap>0? this.burden(A)/cap : 0, fb=this.g('fFatigueSpellBase'), fm=this.g('fFatigueSpellMult');
    const per=(typeof WgCodePatch==='object' && WgCodePatch.on(74))? fb+fm*ratio : fb*fm*ratio;
    A.fp=Math.max(0, (+A.fp||0)-sp.cost*per);
    st.cast={k, t:0, range, T:this.castTimes(A, range), target:fa, foe};
  },
  /** The cast animation's times by its range ('self', 'touch', 'target'), from its text keys, or a stand-in. */
  castTimes(A, range){
    const K=this.model(A) && typeof WgAnimPool==='object'? WgAnimPool.keys(this.model(A), 'SpellCast') : null;
    const kk=n=>K && K.has(n)? K.get(n) : null, a=kk(range+' start'), rel=kk(range+' release'), b=kk(range+' stop');
    return a!=null && rel!=null? {start:a, release:rel, stop:b ?? rel+0.3, keyed:true} : {start:0, release:0.5, stop:0.9, keyed:false};
  },
  castStep(S, A, fa, foe, dt){
    const st=A._cb, c=st.cast, T=c.T;
    S.face(A.t, S.posOf(foe));
    c.t+=dt;
    if(!c.released && c.t>=T.release-T.start){
      c.released=true;
      this.castRoll(S, A, fa, foe, c.k);
    }
    if(c.t>=T.stop-T.start){ st.cast=null; if((+A.mp||0)<=0) st.mode=null; }
    this.anim(S, A);
    return true;
  },
  /** The release: the roll against the cast chance, then what lands. False when the cast fails. */
  castRoll(S, A, fa, foe, k){
    const chance=this.castChance(A, k), roll=Math.min(32767, Math.floor(this.rng()*32768))*100/32767;
    if(roll>chance){ S.say(A.id, 'do', A.id+'\'s '+k+' fails ('+Math.round(chance)+'%)'); return false; }
    this.castLands(S, A, fa, foe, k);
    return true;
  },
  /** A successful cast: Self effects on the caster, Touch on its target, Target as bolts (`launchBolt`); the four effects
   *  the scripts already model through `castSpell`, the health, magicka and fatigue ones here (`effects`). */
  castLands(S, A, fa, foe, k){
    const sp=S.spellDefs.get(k);
    S.say(A.id, 'do', A.id+' casts '+k);
    // In force on it until its longest Self effect ends (the heal and buff choice passes it over meanwhile).
    const dur=Math.max(0, ...sp.effects.filter(e=>e[2]===0).map(e=>+e[4]||0));
    if(dur>=1) (A._inForce=A._inForce||new Map()).set(k, this.clock()+dur);
    // In force for the scripts' GetEffect and GetSpellEffects (73_wg_scripts.js `inForceAdd`): Self on it, Touch on its target.
    if(S.inForceAdd){ S.inForceAdd(A, k, 0); S.inForceAdd(fa, k, 1); }
    const cast=this.newCast();
    this.effects(S, A, A, sp.effects.filter(e=>e[2]===0), k, k, cast);
    // Touch: on the one in reach, and its area around it (0x517b40).
    if(sp.effects.some(e=>e[2]===1) && fa){
      const touch=sp.effects.filter(e=>e[2]===1);
      this.effects(S, A, fa, touch, k, k, cast);
      if(fa.t) this.area(S, A, fa.t, touch, k, cast, fa);
    }
    if(sp.effects.some(e=>e[2]===2)){
      this.pending.set(cast, {k, A, fx:sp.effects.filter(e=>e[2]===2)});
      const spec=S.spellBolts.get(k);
      if(spec) S.launchBolt(A.t, foe, k, spec, A.id, cast);
      else{
        this.pending.delete(cast);
        if(S.inForceAdd) S.inForceAdd(fa, k, 2);
        const fx=sp.effects.filter(e=>e[2]===2);
        this.effects(S, A, fa, fx, k, k, cast);
        if(fa && fa.t) this.area(S, A, S.midBody? {point:S.midBody(fa.t)} : fa.t, fx, k, cast, fa);
      }
    }
  },
  /** An impact's area (`FUN_005702b0` from the Touch 0x517b40 and the Target impact 0x5175c0; cs-ghidra/magic.md 3.4):
   *  each effect of `list` with an area reaches every other living actor within area x 22.1 units of `at` (73_wg_scripts.js
   *  `areaActors`: a reference, or `{point}` for a contact with no actor), the caster and `skip` (the one hit, already
   *  hit) left out. Each gets its own entry, so its own roll and resist (`effects`). A Self effect's area is never read
   *  (magic.md 3.1). Answers how many it reached. */
  area(S, A, at, list, k, cast, skip){
    const fx=(list||[]).filter(e=>+e[2]>0 && +e[3]>0);
    if(!fx.length || !S.areaActors || !at) return 0;
    const by=new Map();
    for(const e of fx) for(const B of S.areaActors(at, +e[3], A && A.t)){
      if(!B || B===A || B===skip || B.dead) continue;
      if(!by.has(B)) by.set(B, []);
      by.get(B).push(e);
    }
    for(const [B, l] of by){
      if(S.inForceAdd) S.inForceAdd(B, k, l[0][2]);
      this.effects(S, A, B, l, k, k, cast);
    }
    if(by.size) S.say(A? A.id : '', 'do', k+'\'s area reaches '+[...by.keys()].map(B=>B.key==='player'? 'the player' : B.id).join(', '));
    return by.size;
  },
  _cast:0,
  pending:new Map(),
  /** A combat bolt landing (73_wg_scripts.js `endBolt`): its Target effects here too. */
  boltHit(S, b, hit){
    const p=this.pending.get(b.cast); if(!p) return;
    this.pending.delete(b.cast);
    const D=S.actorOf(hit, true); if(D) this.effects(S, p.A, D, p.fx, p.k, p.k, b.cast);
    // And its area around where it hit (0x5175c0), the one hit left out.
    this.area(S, p.A, {point:b.p.slice()}, p.fx, p.k, b.cast, D);
  },
  /** A combat bolt that met a wall, an object, the land or the water (73_wg_scripts.js `endBolt`): no one is hit, but
   *  every contact is the same impact, so its area still lands around the point (cs-ghidra/magic.md 3.3; the water:
   *  0x574da0, r58_open 16). At its range (`gone`) nothing. */
  boltMiss(S, b, end){
    const p=this.pending.get(b.cast); if(!p) return;
    this.pending.delete(b.cast);
    if(end && (end.wall || end.ground || end.water)) this.area(S, p.A, {point:b.p.slice()}, p.fx, p.k, b.cast, null);
  },
  /** The resistance slot each effect consults (cs-ghidra/archive/r40_combat.md 1.3): Fire, Frost, Shock, Poison and Paralyze
   *  their own only; Burden, Drain, Damage, Weakness, Charm, Silence, Blind, Sound, Calm to Rally, Absorb and Turn Undead
   *  Resist Magicka (2); every other effect none. */
  resistSlot(e){
    if(e===14) return 3; if(e===16) return 4; if(e===15) return 5; if(e===27) return 9; if(e===45) return 10;
    if(e===7 || (e>=17 && e<=26) || (e>=28 && e<=36) || e===44 || (e>=46 && e<=56) || (e>=85 && e<=89) || e===101) return 2;
    return -1;
  },
  /** The slot a Resist (+) or Weakness (-) effect adds to (cs-ghidra/archive/r40_combat.md 1.1), or null. Fire, Lightning and Frost Shield
   *  (4, 5, 6: 0x45f310, 0x45f410, 0x45f390) add their magnitude to the resistance of their element. Shield (3) adds to slot 18, the
   *  armor bonus `armorRating` reads (MWSE's IDA names: EffectAttribute_Shield = 0x12; not resisted). */
  resistOf(e){
    const R={93:2, 90:3, 91:4, 92:5, 94:6, 95:7, 96:8, 97:9, 99:10, 98:12, 3:18, 4:3, 5:5, 6:4}, W={31:2, 28:3, 29:4, 30:5, 32:6, 33:7, 34:8, 35:9, 36:12};
    return R[e]!=null? [R[e], 1] : W[e]!=null? [W[e], -1] : null;
  },
  /** An actor's resistance in a slot (cs-ghidra/archive/r40_combat.md 1.2): its abilities', its worn constant enchantments' while they are on
   *  (from load; off after a fight ends and on again at the next: cs-ghidra/archive/r52_followups.md 1), and the Resist and
   *  Weakness effects running on it. No clamp. Any of the
   *  24 effect slots (cs-ghidra/archive/r40_combat.md 1.1, cs-ghidra/archive/r43_script.md 3), with what a script's Set / Mod put there (`_ss`, 73_wg_scripts.js
   *  `famSet`). */
  resist(D, slot){
    if(slot<0) return 0;
    const f=D && D.fight, run=D && D._rs, ss=D && D._ss;
    return ((f && f.resist && +f.resist[slot])||0)+((D && D._enchOn && f && f.resistEn && +f.resistEn[slot])||0)+((run && +run[slot])||0)+((ss && +ss[slot])||0)+this.counterIn(D, slot);
  },
  /** The other effects a constant source puts in a slot (95_wg_play_fight.js `constants`; 95_wg_play_save.js `essSlot`): Fortify
   *  Attack 0, Sanctuary 1, Chameleon 11, Levitate 17, Blind 21, Paralyze 22, Invisibility 23 and Water Breathing 13. */
  SLOT_OTHER:{117:0, 42:1, 40:11, 10:17, 47:21, 45:22, 39:23, 0:13},
  /** The effect slots 93_wg_magic.js keeps as counters (cs-ghidra/archive/r45_magic.md 2: the actor's +0x2f0 + 4 x slot): Sanctuary (1),
   *  Chameleon (11), Water Breathing (13), Water Walking (14), Swift Swim (15), Jump (16), Levitate (17), Silence (20), Paralysis (22),
   *  Invisibility (23). The hit roll, `GetEffect`-style reads and a script's Get<Effect> take them through `resist`. */
  SLOT_COUNTER:{1:'sanctuary', 11:'chameleon', 13:'waterBreathing', 14:'waterWalking', 15:'swiftSwim', 16:'jump', 17:'levitate', 20:'silence', 21:'blind', 22:'paralyze', 23:'invisibility'},
  /** A counter's running part of its slot (cs-ghidra/archive/r48_combat_stats.md 2): the sum 93_wg_magic.js keeps less what the actor's worn
   *  constant enchantments put on it (`enchApply`), which the slot's enchantment share (`resistEn`) already holds. */
  counterIn(D, slot){
    const nm=this.SLOT_COUNTER[slot], M=typeof WgMagic==='object'? WgMagic : null;
    if(!nm || !M || !D || !D._mgc) return 0;
    let c=M.mag(D, nm);
    if(c && D._enchOn) for(const [k, i, d] of D._enchDid||[]) if(k==='mg' && i===nm) c-=d;
    return c;
  },
  /** A worn constant enchantment's other effects on (`on`) or off (cs-ghidra/archive/r52_followups.md 1: equipping the item puts
   *  them on, so they are on from load (73_wg_scripts.js `actorOf`); a fight's end, 0x558720, takes them off for anyone
   *  but the player, unless the Code Patch's fix 190 keeps them; the next fight's start, 0x52cf40, puts them back), beyond
   *  its effect slots (`resist`'s `resistEn`) and its Burden, Feather and Strength (73_wg_scripts.js `move`, always on):
   *  Fortify and Drain Attribute and Skill (73_wg_scripts.js `famSet`'s Mod), Fortify and Drain Health, Magicka and
   *  Fatigue on the current value (an enchantment is no ability: no cap on a Fortify), and the magnitudes 93_wg_magic.js
   *  keeps (Chameleon, Sanctuary, Invisibility, Levitate, Paralyze and the rest; a NoMagnitude one counts 1). Not
   *  resisted, the low end of each (the base game's are fixed). Off takes back exactly what on changed; a health it
   *  takes under 1 is a death. */
  enchApply(S, A, on){
    if(!on){
      for(const [k, i, d] of A._enchDid||[]){
        if(k==='attr' || k==='skill') S.famSet({kind:k, i, op:'mod'}, A.t, -d);
        else if(k==='burden'){ if(A.move) A.move.burdenMod=(+A.move.burdenMod||0)-d; }
        else if(k==='mg' && typeof WgMagic==='object') WgMagic.add(A, i, -d);
        else if(!A.dead){ A[k]=(+A[k]||0)-d; if(k==='hp' && A.hp<1) S.hurt(A, 0, null, null); }
      }
      A._enchDid=null;
      return;
    }
    const did=A._enchDid=[], fx=(A.fight && A.fight.enchFx)||[], M=typeof WgMagic==='object'? WgMagic : null;
    for(const [e, attr, skill, m] of fx){
      if(!(m>0) || A.dead) continue;
      // Play's player has no `actor_consts` of its own: its Strength, Burden and Feather go on and off here too.
      if(A.key==='player' && (e===7 || e===8)){ if(A.move){ const v=e===7? m : -m; A.move.burdenMod=(+A.move.burdenMod||0)+v; did.push(['burden', 0, v]); } continue; }
      const fam=(e===79 || e===17) && attr>=(A.key==='player'? 0 : 1) && attr<8? {kind:'attr', i:attr} : (e===83 || e===21) && skill>=0 && skill<27? {kind:'skill', i:skill} : null;
      if(fam){
        const arr=fam.kind==='attr'? S.statsOf(A).attr : S.statsOf(A).skill, was=arr[fam.i];
        S.famSet({kind:fam.kind, i:fam.i, op:'mod', floor:e===79 || e===83}, A.t, e===79 || e===83? m : -m);
        did.push([fam.kind, fam.i, arr[fam.i]-was]);
      }else if((e>=80 && e<=82) || (e>=18 && e<=20)){
        const k=['hp', 'mp', 'fp'][e>=80? e-80 : e-18], was=+A[k]||0;
        // A Drain has no floor (cs-ghidra/archive/r73_reading_list.md): fatigue below 0 knocks out; health below 1 is death.
        A[k]=e>=80? was+m : was-m;
        did.push([k, 0, A[k]-was]);
        if(k==='hp' && A.hp<1) S.hurt(A, 0, null, null);
      }else if(M && M.COUNTER[e]!=null){
        const v=M.NOMAG.has(e)? 1 : m;
        M.add(A, M.COUNTER[e], v); did.push(['mg', M.COUNTER[e], v]);
      }
    }
  },
  /** The resistance an effect lands with (cs-ghidra/archive/r40_combat.md 1.4), rolled once as it starts: the target's slot plus a saving
   *  throw of (Willpower + Luck / 10) x fatigueTerm, over the caster's cast chance x 50 for a spell; under 1 point for an
   *  effect with a magnitude, a chance for Paralyze and Silence. At most 100, no lower bound. */
  resistRoll(A, D, e, k){
    const slot=this.resistSlot(e); if(slot<0) return 0;
    const base=this.resist(D, slot);
    let save=(this.attr(D, 2)+0.1*this.attr(D, 7))*this.ft(D);
    const cc=k && A && !A.dead? this.castChance(A, k) : 100;
    if(cc) save=save/cc*50;
    const noMag=e===45 || e===46;
    let roll=Math.min(32767, Math.floor(this.rng()*32768))*100/32767;
    if(noMag) roll-=base;
    const extra=save<=roll? 0 : noMag? 100 : save<100? roll/save : roll*0.01;
    return Math.min(base+extra, 100);
  },
  /** The health, magicka and fatigue effects (r39.md 3): Damage Health (23), Fire (14), Shock (15), Frost (16), Poison
   *  (27), Damage Magicka (24) and Fatigue (25), and Restore Health, Magicka and Fatigue (75-77); and Resist and Weakness
   *  (cs-ghidra/archive/r40_combat.md 1.2), which add to the target's slot for their duration, and Absorb Attribute and Skill (85, 89:
   *  `absorbStat`). One with no duration rolls once
   *  (min + trunc(rand / 32767 x (max - min))); one with a duration is rolled again every frame and applied x the frame's
   *  seconds for its duration (`dotsFrame`). Each is resisted by the share it rolled as it started (`resistRoll`); one
   *  resisted whole does not land. `k`: the spell, when it is one (its caster's cast chance enters the saving throw). */
  effects(S, A, D, list, k, src, cast, reflected){
    if(!D || D.dead) return;
    // `src`: what a later use of the same thing replaces (the spell; a potion its own name); `cast`: one cast's number,
    // its Self, Touch and Target parts one spell in force (cs-ghidra/archive/r58_open.md 4).
    if(src==null) src=k;
    if(cast==null) cast=this.newCast();
    // Another actor's effects meet the target's Spell Absorption and Reflect first (`turnAway`).
    const back=[];
    if(A && A!==D && !reflected) list=this.turnAway(S, A, D, list, k, back);
    const before=new Set([...(D.dots||[]), ...(D._mg||[])]);
    // A harmful effect from another actor is a hit for the fight's sides (the spell hit 0x516d90: 73_wg_scripts.js `struck`).
    if(A && A!==D && S.struck && list.some(e=>((S.mgefInfo.get(e[0])||{}).flags|0)&0x10)) S.struck(D, A, true);
    for(const [e, attr, , , dur, lo, hi, skill] of list){
      // The caster's earlier copy of it ends first, all its effects, whether or not this one is resisted (0x516d90); a
      // NonRecastable effect instead does not land while that one runs.
      if(src!=null && !this.recast(S, A, D, src, cast, e)) continue;
      // Calm to Rally and Turn Undead never land on the player (effect flag 0x10000, cs-ghidra/archive/r58_open.md 3).
      if(D.key==='player' && ((e>=49 && e<=56) || e===101)) continue;
      // Spell Absorption and Reflect in force: what `turnAway` rolls against.
      if(e===67 || e===68){
        if(dur>=1) (D.dots=D.dots||[]).push({ward:true, mag:this.roll(lo, hi), left:dur, dur, by:A, e, spell:!!k, k});
        continue;
      }
      const res=this.resistOf(e);
      const stat=e===23 || e===14 || e===15 || e===16 || e===27? 'hp' : e===24? 'mp' : e===25? 'fp' : e===75? 'hp' : e===76? 'mp' : e===77? 'fp'
        : e===86? 'hp' : e===87? 'mp' : e===88? 'fp' : e===135? 'hp' : null;
      // Sun Damage (135, cs-ghidra/archive/r52_magic.md): health, never resisted, each second scaled by the sun now (93_wg_magic.js
      // `sunScale`: 0 indoors and at night).
      const sun=e===135;
      // Absorb Health, Magicka, Fatigue (86-88, cs-ghidra/archive/r40_combat.md 5): the target loses what the caster (an actor) gains.
      const absorb=e>=86 && e<=88 && A && A!==D? A : null;
      // The effects kept on the actor (counters, Charm, Command, summons, bound items) and the list removals (Dispel,
      // the cures, Remove Curse): 93_wg_magic.js (cs-ghidra/archive/r45_magic.md 2, 3).
      if(typeof WgMagic==='object' && WgMagic.handles(e)){ WgMagic.land(S, A, D, e, lo, hi, dur, k); continue; }
      // Disintegrate Weapon and Armor (37, 38): a worn piece's condition, never resisted (`disintegrate`).
      if(e===37 || e===38){ this.disintegrate(S, A, D, e, lo, hi, dur, k); continue; }
      // Fortify and Drain of an attribute, a skill, health, magicka or fatigue for a time (79, 17, 83, 21, 80-82, 18-20): put
      // on once, rolled once, and taken back exactly at the end (AppliedOnce, cs-ghidra/magic.md 5.4-5.5). A spell's changes
      // the current value only, not the most (0x519850: the +4 modifier is an ability's); a Fortify has no cap.
      // Damage and Restore of an attribute or a skill (22, 26, 74, 78; 0x460040, 0x460240, 0x461f40, 0x462250;
      // cs-ghidra/archive/r125_effect_handlers.md 1, H): no AppliedOnce flag, so a new roll x the frame's seconds each frame while it
      // lasts, one whole roll with no duration. Damage takes the number down, never under 0 (one already under stays), and
      // what it took is kept (`_dmg`); Restore gives back no more than that, so no higher than the base. Damage meets Resist
      // Magicka.
      const wear=(e===22 || e===74)? {kind:'attr', i:+attr} : (e===26 || e===78)? {kind:'skill', i:skill==null? -1 : +skill} : null;
      if(wear){
        if(!(wear.i>=0 && wear.i<(wear.kind==='attr'? 8 : 27))) continue;
        const r=this.resistRoll(A, D, e, k);
        if(Math.abs(r-100)<0.001){ S.say(D.id, 'do', D.id+' resists '+(k||'the effect')); continue; }
        const x={wear, sign:e===74 || e===78? 1 : -1, lo, hi, keep:1-r/100, left:dur, dur, by:A, e, spell:!!k, k};
        if(!(dur>=1)){ this.wearOn(S, D, x, this.roll(lo, hi)*x.keep); continue; }
        (D.dots=D.dots||[]).push(x);
        continue;
      }
      // Burden and Feather (7, 8; 0x45f490, 0x45f5c0, r125 1, H): the carried weight up or down while it lasts, put on once and
      // taken back at the end (`move.burdenMod`, as an ability's is); Burden meets Resist Magicka.
      const once=(e===79 || e===17)? {kind:'attr', i:+attr} : (e===83 || e===21)? {kind:'skill', i:skill==null? -1 : +skill}
        : (e>=80 && e<=82)? {kind:'stat', k:['hp', 'mp', 'fp'][e-80]} : (e>=18 && e<=20)? {kind:'stat', k:['hp', 'mp', 'fp'][e-18]}
        : (e===7 || e===8)? {kind:'burden'} : null;
      if(once){
        if(!(dur>=1)) continue;   // put on and taken off at once
        const r=this.resistRoll(A, D, e, k);
        if(Math.abs(r-100)<0.001){ S.say(D.id, 'do', D.id+' resists '+(k||'the effect')); continue; }
        const up=e===79 || e===83 || (e>=80 && e<=82) || e===7, m=this.roll(lo, hi)*(1-r/100);
        const v=this.onceOn(S, D, once, up? m : -m);
        if(v==null) continue;
        (D.dots=D.dots||[]).push({once, v, mag:m, left:dur, dur, by:A, e, spell:!!k, k});
        continue;
      }
      const fam=e===85? {kind:'attr', i:+attr, op:'mod'} : e===89? {kind:'skill', i:skill==null? -1 : +skill, op:'mod'} : null;
      if(!stat && !res && !fam) continue;
      const r=this.resistRoll(A, D, e, k);
      if(Math.abs(r-100)<0.001){ S.say(D.id, 'do', D.id+' resists '+(k||'the effect')); continue; }
      const keep=1-r/100;
      if(fam){ this.absorbStat(S, A, D, e, fam, this.roll(lo, hi)*keep, dur, k); continue; }
      if(res){
        if(!(dur>=1)) continue;   // a Resist or Weakness with no duration starts and ends at once
        // The slots are integers (cs-ghidra/archive/r48_harmful.md 2, 0x519110): the share is cut toward zero as it is added, and the same stored
        // value comes off at the end (`dotOff`).
        const rolled=this.roll(lo, hi), v=Math.trunc(res[1]*rolled*keep);
        const rs=(D._rs=D._rs||new Array(24).fill(0)); rs[res[0]]=(+rs[res[0]]||0)+v;   // 24 slots: Shield's is 18
        (D.dots=D.dots||[]).push({slot:res[0], v, mag:rolled, left:dur, dur, by:A, e, spell:!!k, k});
        continue;
      }
      const sign=e>=75 && e<=77? 1 : -1;
      if(!(dur>=1)){ let v=sign*this.roll(lo, hi)*keep*(sun? this.sunNow() : 1); if(e===25) v=this.fatigueFloor(D, v); if(Math.abs(v)>=0.001){ this.statChange(S, A, D, stat, v); if(absorb) this.gain(absorb, stat, -v); } continue; }
      (D.dots=D.dots||[]).push({stat, sign, lo, hi, left:dur, dur, by:A, keep, absorb, e, spell:!!k, k, sun});
    }
    if(src!=null) for(const x of [...(D.dots||[]), ...(D._mg||[])]) if(!before.has(x)){ x.src=src; x.cast=cast; }
    // What was reflected lands on the caster, whose own Reflect and Absorption are not asked.
    if(back.length) this.effects(S, A, A, back, k, src, cast, true);
  },
  /** The Spell Absorption (67) and Reflect (68) on `D`, one entry each, `[effect, magnitude]`: its abilities', blights',
   *  diseases' and curses', its worn constant enchantments' while they are on, and those running on it. They do not add
   *  up (cs-ghidra/archive/r58_open.md 3). */
  wards(S, D){
    const out=[];
    // The player's too once Play has read its constant effects (95_wg_play_fight.js `constants`), worn ones included.
    if(D.key==='player' && !(D.fight && D.fight.shields)){
      const P=typeof WgPlayFight==='object'? WgPlayFight : null;
      // A blight a storm gave with nothing started is no source (95_wg_play_fight.js `blightStep`).
      for(const k of P? P.started(D, P.spellIds(D)) : D.spells||[]){
        const sp=S.spellDefs.get(k);
        if(sp && sp.kind>=1 && sp.kind<=4) for(const x of sp.effects) if(x[0]===67 || x[0]===68) out.push([x[0], x[5]]);
      }
    }else for(const x of (D.fight && D.fight.shields)||[]) if((x[0]===67 || x[0]===68) && (!x[2] || D._enchOn)) out.push([x[0], x[1]]);
    for(const x of D.dots||[]) if(x.ward && x.left>0) out.push([x.e, x.mag]);
    return out;
  },
  /** Each effect of `list` from `A` rolls against each of `D`'s wards in turn (`spellHit` 0x516d90): rand % 100 at or under
   *  the magnitude. Absorbed: it does not land, and D gets the whole spell's cost in magicka, up to its most (none from a
   *  potion). Reflected (never the player's own effects of flag 0x10000): put on `back`. Answers what still lands. */
  turnAway(S, A, D, list, k, back){
    const wards=this.wards(S, D); if(!wards.length) return list;
    const sp=k!=null? S.spellDefs.get(k) : null;
    return list.filter(row=>{
      const e=row[0], kept=A.key==='player' && (e===12 || e===13 || (e>=49 && e<=56) || e===58 || e===101);
      for(const [w, mag] of wards){
        if(!(this.r100()<=mag) || (w===68 && kept)) continue;
        if(w===68){ S.say(D.id, 'do', D.id+' reflects '+(k||'the effect')+' back at '+A.id); back.push(row); return false; }
        this.absorbPay(S, D, k, sp);
        return false;
      }
      return true;
    });
  },
  /** An absorbed effect (`onAbsorbMagicka` 0x519900): the target gets the whole spell's cost in magicka, up to its most. */
  absorbPay(S, D, k, sp){
    if(sp===undefined) sp=k!=null? S.spellDefs.get(k) : null;
    const cost=sp? +sp.cost||0 : 0, most=D.max && D.max[1]!=null? +D.max[1] : Infinity;
    if(cost>0) D.mp=Math.min(most, (+D.mp||0)+cost);
    S.say(D.id, 'do', D.id+' absorbs '+(k||'the effect')+(cost>0? ' (+'+cost+' magicka)' : ''));
  },
  /** One effect of a script's Cast or ExplodeSpell reaching `D` (73_wg_scripts.js `castSpell`; cs-ghidra/magic.md 4.1):
   *  only Spell Absorption is asked, since Reflect is not for a script's targeted Cast (+0x14). Each Absorption rolls on
   *  its own (rand % 100 <= magnitude); true when one takes the effect, `D` then given the spell's cost. */
  absorbs(S, D, k){
    if(!D) return false;
    for(const [w, mag] of this.wards(S, D)){
      if(w!==67 || !(this.r100()<=mag)) continue;
      this.absorbPay(S, D, k);
      return true;
    }
    return false;
  },
  /** A cast's number: below zero, apart from the scripts' own (73_wg_scripts.js `castSpell`). */
  newCast(){ return --this._cast; },
  /** Before effect `e` of `src` from `A` lands on `D` (cs-ghidra/archive/r58_open.md 4): the same caster's earlier copy of it on D
   *  is ended, every effect of it (what `effects` put there, and `castSpell`'s Burden, Feather and Strength). False: `e`
   *  is NonRecastable and a copy is running, so it does not land and the copy stays. */
  recast(S, A, D, src, cast, e){
    const old=x=>x.src===src && x.by===A && x.cast!==cast;
    const dots=(D.dots||[]).filter(old), mg=(D._mg||[]).filter(old);
    const fk=A? src+'|'+A.key : null, fx=fk && D.fx && D.fx.get(fk), fxOld=!!fx && fx.cast!==cast;
    if(!dots.length && !mg.length && !fxOld) return true;
    const magic=typeof WgMagic==='object'? WgMagic : null;
    if((((S.mgefInfo.get(e)||{}).flags|0)&0x4000) || (magic && magic.bound(e))){
      S.say(D.id, 'do', src+' is already on '+D.id+' (not recast)'); return false;
    }
    for(const x of dots){ this.dotOff(S, D, x); D.dots.splice(D.dots.indexOf(x), 1); }
    for(const x of mg) if(magic) magic.end(S, D, x, 'recast');
    if(fxOld){ D.move.burdenMod-=fx.b; D.move.strengthMod-=fx.st; D.fx.delete(fk); }
    return true;
  },
  roll(lo, hi){
    const draw=Math.min(32767, Math.floor(this.rng()*32768)), span=Math.max(lo, hi)-lo;
    // The Code Patch's fix 20, when switched on: every value equally likely.
    return (typeof WgCodePatch==='object' && WgCodePatch.on(20))? lo+Math.trunc(draw/32768*(span+1)) : lo+Math.trunc(draw/32767*span);
  },
  statChange(S, A, D, stat, v){
    if(stat==='hp'){
      if(v<0){ if(D.hp+v<=1) D._deathGroup=this.deathGroup(D); S.hurt(D, Math.round(-v*100)/100, A, null); }
      else D.hp=Math.min(D.max[0], D.hp+v);
    }else if(stat==='mp') D.mp=Math.max(0, Math.min(D.max[1], (+D.mp||0)+v));
    else{ D.fp=Math.min(D.max[2], (+D.fp||0)+v); }
  },
  /** A loss of fatigue by Damage Fatigue (25): unpatched it stops at 0, so it never knocks anyone out (0x460300;
   *  cs-ghidra/code_patch.md, fix 18); with the Code Patch's fix 18 it goes on below 0. A gain is as it is. Drain Fatigue
   *  (20) does not come here: a Drain has no floor (cs-ghidra/archive/r73_reading_list.md, which corrects stack 84). */
  fatigueFloor(D, v){
    if(!(v<0) || (typeof WgCodePatch==='object' && WgCodePatch.on(18))) return v;
    return Math.max(v, -Math.max(0, +D.fp||0));
  },
  /** Sun Damage's scale now (93_wg_magic.js `sunScale`), 0 with no magic module. */
  sunNow(){ return typeof WgMagic==='object' && WgMagic.sunScale? WgMagic.sunScale() : 0; },
  /** An Absorb's caster side: the amount the target lost, up to the stat's most (cs-ghidra/archive/r40_combat.md 5). */
  gain(C, stat, v){
    if(!C || C.dead || !(v>0)) return;
    const i=stat==='hp'? 0 : stat==='mp'? 1 : 2, key=stat==='hp'? 'hp' : stat==='mp'? 'mp' : 'fp';
    C[key]=Math.min(C.max && C.max[i]!=null? +C.max[i] : Infinity, (+C[key]||0)+v);
  },
  /** Absorb Attribute (85) and Absorb Skill (89; cs-ghidra/archive/r40_combat.md 5, the handlers 0x4627f0 and 0x462cc0): applied once at
   *  the start, `v` (the one roll less its resistance) off the target's attribute or skill (floored at 0, 73_wg_scripts.js
   *  `famSet`'s Mod) and onto the caster's when the caster is another actor (no cap); at the end (`dotOff`) the target
   *  gets `v` back, no higher than it was before, and the caster loses it (floored at 0). With no duration it starts and
   *  ends at once: nothing. */
  absorbStat(S, A, D, e, fam, v, dur, k){
    if(!(dur>=1) || !(v>=0.001) || !S.famSet || !S.statsOf || !(fam.i>=0 && fam.i<(fam.kind==='attr'? 8 : 27))) return;
    const arr=fam.kind==='attr'? S.statsOf(D).attr : S.statsOf(D).skill, pre=arr[fam.i];
    if(!S.famSet(fam, D.t, -v)) return;
    const gain=A && A!==D && !A.dead && A.t && S.famSet(fam, A.t, v)? A : null;
    (D.dots=D.dots||[]).push({fam, v, pre, gain, left:dur, dur, by:A, e, spell:!!k, k});
    S.say(D.id, 'do', (gain? gain.id+' absorbs ' : D.id+' loses ')+(Math.round(v*10)/10)+' '+(fam.kind==='attr'? S.ATTRS[fam.i] : S.SKILLS[fam.i])+(gain? ' from '+D.id : '')+' for '+dur+' s');
  },
  /** An effect in force on D ends (its time up, a Dispel or a cure): a Resist or Weakness's share taken out of its slot,
   *  an Absorb Attribute or Skill given back (`absorbStat`). The caller takes it off the list. */
  /** A Fortify or Drain for a time put on `D`: `v` added to the attribute, skill or current health, magicka or fatigue;
   *  answers what it changed, for its end to take back, or null when there is nothing. A Drain has no floor: it can take
   *  any of them below 0 (cs-ghidra/archive/r73_reading_list.md); a negative attribute or skill is read as 0 (`attr`, `skill`,
   *  73_wg_scripts.js `famGet`), negative fatigue is real and knocks out. */
  /** A Damage or Restore of an attribute or skill by `v` (the dot `x`): Damage down, never under 0, with what it took kept in
   *  `D._dmg` (`{attr:[8], skill:[27]}`); Restore up by no more than what was taken (r125 1). Answers the change. */
  wearOn(S, D, x, v){
    if(!(v>=0.001) || D.dead || !S.famSet || !S.statsOf || !D.t) return 0;
    const w=x.wear, dm=(D._dmg=D._dmg||{attr:new Array(8).fill(0), skill:new Array(27).fill(0)}), arr=()=>S.statsOf(D)[w.kind==='attr'? 'attr' : 'skill'];
    const was=+arr()[w.i]||0;
    if(x.sign<0){ if(!S.famSet({kind:w.kind, i:w.i, op:'mod'}, D.t, -v)) return 0; }
    else{ const up=Math.min(v, +dm[w.kind][w.i]||0); if(!(up>0) || !S.famSet({kind:w.kind, i:w.i, op:'mod', floor:false}, D.t, up)) return 0; }
    const d=(+arr()[w.i]||0)-was;
    dm[w.kind][w.i]=Math.max(0, (+dm[w.kind][w.i]||0)-d);
    return d;
  },
  onceOn(S, D, once, v){
    if(!(Math.abs(v)>=0.001)) return null;
    if(once.kind==='burden'){
      if(!D.move) return null;
      D.move.burdenMod=(+D.move.burdenMod||0)+v;
      return v;
    }
    if(once.kind==='stat'){
      if(D.dead) return null;
      D[once.k]=(+D[once.k]||0)+v;
      if(once.k==='hp' && D.hp<1) S.hurt(D, 0, null, null);
      return v;
    }
    if(!S.famSet || !S.statsOf || !(once.i>=0 && once.i<(once.kind==='attr'? 8 : 27))) return null;
    const arr=once.kind==='attr'? S.statsOf(D).attr : S.statsOf(D).skill, was=+arr[once.i]||0;
    if(!S.famSet({kind:once.kind, i:once.i, op:'mod', floor:!(v<0)}, D.t, v)) return null;
    return (+S.statsOf(D)[once.kind==='attr'? 'attr' : 'skill'][once.i]||0)-was;
  },
  dotOff(S, D, x){
    if(x.slot!=null && D._rs) D._rs[x.slot]-=x.v;
    // A Fortify or Drain for a time: exactly what it changed, taken back.
    if(x.once){
      if(x.once.kind==='burden'){ if(D.move) D.move.burdenMod=(+D.move.burdenMod||0)-x.v; }
      else if(x.once.kind==='stat'){ if(!D.dead){ D[x.once.k]=(+D[x.once.k]||0)-x.v; if(x.once.k==='hp' && D.hp<1) S.hurt(D, 0, null, null); } }
      else if(S.famSet) S.famSet({kind:x.once.kind, i:x.once.i, op:'mod'}, D.t, -x.v);
    }
    if(x.fam && S.famSet){
      const arr=x.fam.kind==='attr'? S.statsOf(D).attr : S.statsOf(D).skill, cur=arr[x.fam.i];
      S.famSet({kind:x.fam.kind, i:x.fam.i, op:'mod'}, D.t, Math.max(cur, Math.min(cur+x.v, x.pre))-cur);
      if(x.gain && !x.gain.dead) S.famSet({kind:x.fam.kind, i:x.fam.i, op:'mod'}, x.gain.t, -x.v);
    }
  },
  /** Each frame, each effect in force: rolled again and applied x the frame's seconds, the last frame cut to what is left. */
  dotsFrame(S, A, dt){
    // The player's own Sun Damage (a vampire's ability: 95_wg_play_fight.js `constants` sums it), each second by the sun now, its
    // magnitude rolled again each frame (0x518460: it has no AppliedOnce flag).
    const own=A.fight && (A.fight.sunRolls && A.fight.sunRolls.length? A.fight.sunRolls.reduce((n, r)=>n+this.roll(r[0], r[1]), 0) : +A.fight.sunDamage);
    if(own>0 && dt>0 && !A.dead){ const v=own*this.sunNow()*dt; if(v>=0.001) this.statChange(S, null, A, 'hp', -v); }
    if(!A.dots || !A.dots.length) return;
    for(const x of A.dots.slice()){
      const t=Math.min(dt, x.left); x.left-=t;
      // A Resist or Weakness: in the slot while it runs, taken back exactly at its end; an Absorb Attribute or Skill
      // given back at its end.
      if(x.slot!=null || x.fam || x.ward || x.once){ if(x.left<=0){ this.dotOff(S, A, x); A.dots.splice(A.dots.indexOf(x), 1); } continue; }
      // Damage and Restore of an attribute or skill: a new roll x the frame's seconds (`wearOn`).
      if(x.wear){
        if(t>0 && !A.dead) this.wearOn(S, A, x, this.roll(x.lo, x.hi)*x.keep*t);
        if(x.left<=0) A.dots.splice(A.dots.indexOf(x), 1);
        continue;
      }
      // Disintegrate: each frame's part cut to a whole number before it comes off; it ends with nothing to take it from.
      if(x.dis){
        const go=t>0 && !A.dead && this.disintegrateStep(S, A, x.e, (x.mag=this.roll(x.lo, x.hi))*t);
        if(!go || x.left<=0) A.dots.splice(A.dots.indexOf(x), 1);
        continue;
      }
      if(t>0 && !A.dead){
        x.mag=this.roll(x.lo, x.hi);
        let v=x.sign*x.mag*(x.keep==null? 1 : x.keep)*t*(x.sun? this.sunNow() : 1);
        if(x.e===25) v=this.fatigueFloor(A, v);
        if(Math.abs(v)>=0.001){ this.statChange(S, x.by, A, x.stat, v); if(x.absorb) this.gain(x.absorb, x.stat, -v); }
      }
      if(x.left<=0) A.dots.splice(A.dots.indexOf(x), 1);
    }
  },
};
