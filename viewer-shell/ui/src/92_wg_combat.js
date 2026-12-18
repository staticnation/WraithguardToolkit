/* Wraithguard: a melee fight in the Preview as the unpatched Morrowind.exe runs it (viewer-shell/cs-ghidra/r10.md, r38.md).
   An actor with a target (73_wg_scripts.js `enemyAdd`, `retarget`) is moved and swung here each step (`step`):
   - reach: the weapon's reach (at least 1) x fCombatDistance (128); bare-handed, or a creature with no weapon,
     fHandToHandReach (0.7) x 128. In reach when the height between them is under it and the distance less half of each
     body is under it. Out of reach it runs at the target when more than 128 away across the ground, else walks; in reach
     it stands and faces it (the game's strafing, a few frames at a time, is left out);
   - when to swing: a timer that runs while it is ready; past its threshold a new one is drawn, fCombatDelayNPC (or
     ...Creature) + min(rand%100 x 0.01, 0.9), and it swings once the timer is past that too (r38.md 1: about 0.8 s);
   - which swing: with a weapon its three attacks ranked by least + most, the best 81%, the middle 10%, the worst 9%;
     bare-handed, an even third each; a creature its three attacks by thirds;
   - how hard: s = min(1, 0.1 + rand%100 x 0.01), held until the time / the weapon's speed reaches s or the swing's Max
     Attack key, whichever is first;
   - at the release (r38.md 3): still in reach and in front, the hit roll; a hit, the defender's block if it has a shield;
   - at the Hit key: the swing's fatigue, the damage (the attack's least + (most - least) x s, x (0.5 + Strength / 100) with a
     weapon - fDamageStrengthBase / Mult are the Code Patch's; a fist trunc(0.5 x Hand to Hand) to trunc(Hand to Hand), to
     fatigue, not health, unless the target is down; x fCombatKODamageMult on a target that is down or paralyzed), the
     armor (the total rating: d x d / (d + AR), at least d x fCombatArmorMinMult and 1; none for a creature), the health, then a knockdown
     (fKnockDownMult x Agility at most the damage before armor, and rand%100 at least iKnockDownOddsBase + Agility x
     iKnockDownOddsMult / 100) or else a stagger (Hit1 to Hit5); a death picks DeathKnockDown when down, else Death1-5 by
     fifths.
   Animation (r38.md 2): the legs play the stance's idle or move (suffix hh, 1h, 2c, 2w by the drawn weapon's group), the
   torso and arms the weapon group's stretch of the swing (from its Start to Max Attack, held, then from Min Hit to the
   follow-through's Stop by its strength), set on the actor's own links (18_cellpreview.js `WgAnimPool.set`); an actor the
   pool has not adopted fights by the same numbers, unanimated. The hit roll takes the effect slots (Attack Bonus, Sanctuary,
   Blind, Paralysis, Chameleon, Invisibility) and the armor rating the Shield slot (`hitChance`, `armorRating`; r10.md 3).
   Not modeled: the critical strike on an unaware target and the difficulty (it scales only blows by or at the player). */
'use strict';

const WgCombat={
  /** The unpatched exe's own values (editcore/data/gmst_names.txt); the load order's replace them (`g`). */
  GS:{fFatigueBase:1, fFatigueMult:1, fCombatKODamageMult:2, fCombatArmorMinMult:0.25, fHandtoHandHealthPer:0.1,
      fFatigueAttackBase:1, fFatigueAttackMult:1, fWeaponFatigueMult:0.2, fKnockDownMult:0.5, iKnockDownOddsBase:25,
      iKnockDownOddsMult:25, fCombatDistance:128, fHandToHandReach:0.7, fCombatDelayNPC:0.1, fCombatDelayCreature:0.1,
      fSwingBlockBase:0.5, fSwingBlockMult:0.5, iBlockMinChance:5, iBlockMaxChance:50, fFatigueBlockBase:1,
      fFatigueBlockMult:1, fWeaponFatigueBlockMult:0.2, fFatigueReturnBase:1.5, fFatigueReturnMult:1,
      // r39.md 2-4: wear, bows and thrown weapons, spells.
      fWeaponDamageMult:0.1, fProjectileMinSpeed:400, fProjectileMaxSpeed:1000, fThrownWeaponMinSpeed:100,
      fThrownWeaponMaxSpeed:500, fProjectileThrownStoreChance:75, fAIMagicSpellMult:3, fAIRangeMagicSpellMult:5,
      fAIMeleeArmorMult:1, fAIMeleeWeaponMult:2, fAIRangeMeleeWeaponMult:5, fEffectCostMult:0.5, fFatigueSpellBase:1,
      fFatigueSpellMult:1, fTargetSpellMaxSpeed:1000,
      // r10.md 3: the hit roll's Chameleon and Invisibility terms.
      fCombatInvisoMult:0.2},
  BODY:30,              // half an actor's width, as the reach test takes it off each body (the Preview has no size per actor)
  KNOCKED:1.5,          // seconds down for an actor whose KnockDown group is not in the pool (the game's is that clip's length)
  rng:Math.random,
  g(k){ const a=typeof WgAI==='object' && WgAI.gs && WgAI.gs.ai; const v=a && a[k]; return v!=null && isFinite(+v)? +v : this.GS[k]; },
  r100(){ return Math.floor(this.rng()*100); },
  /** The game's 3-second pulse (cs-ghidra/r42_fight.md 4: a timer that sets a byte for one frame every 3.0 s, and every
   *  actor in a fight chooses its action again). Truthy at the actor's first step of a fight (`.first`) and when a new
   *  3-second period has begun since its last. */
  newPulse(A){
    const i=Math.floor(this.clock()/3);
    if(A._pulse===i) return false;
    const first=A._pulse==null; A._pulse=i;
    return {first};
  },
  /** How far a fleer runs from a foe before it stands (cs-ghidra/r42_fight.md 2.3): the foe's reach (a weapon's reach x
   *  fCombatDistance, bare hands' share of it); a bow, a thrown weapon or a spell (1000 or more): it never stands. */
  fleeClear(F){
    if(!F) return Infinity;
    const m=F._cb && F._cb.mode;
    if(m==='ranged' || m==='spell') return Infinity;
    const r=this.reach(F);
    return r>=1000? Infinity : r;
  },
  /** The scene's clock in seconds (the renderer's), for what stays in force. */
  clock(){ return (typeof App==='object' && App.R && +App.R._uvSecs)||0; },

  /* ---- what an actor fights with ---- */
  /** Its sheet: attributes (Strength, Intelligence, Willpower, Agility, Speed, Endurance, Personality, Luck), skills, its
   *  weapon and armor (73_wg_scripts.js `actorOf`'s `fight`); null pieces are middling numbers. */
  attr(A, i){ const s=A.fight && A.fight.sheet; return s && s.attrs? +s.attrs[i]||0 : (i===0? (A.fight && A.fight.str)||50 : i===3? (A.fight && A.fight.agi)||50 : 50); },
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
   *  Shield effect's slot (18, a script's ArmorBonus) adds to it (r10.md 3). */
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
  /** Its skill with what it swings: a creature's combat skill, else the skill of its weapon's type. */
  skill(A){
    if(this.creature(A)) return +A.fight.sheet.combat||0;
    const sk=A.fight && A.fight.skills, w=this.weapon(A);
    return sk? +sk[this.skillOf(w? w.kind : null)]||0 : (A.fight && A.fight.attack)||35;
  },
  /** fatigueTerm (r10.md): max(0, fFatigueBase - fFatigueMult x (1 - fatigue / its most)). */
  ft(A){ const mx=(A.max && +A.max[2])||0; const f=mx>0? (+A.fp||0)/mx : 1; return Math.max(0, this.g('fFatigueBase')-this.g('fFatigueMult')*(1-f)); },
  /** How far it reaches (r38.md 1). */
  reach(A){
    const w=this.weapon(A), d=this.g('fCombatDistance');
    if(!w) return this.g('fHandToHandReach')*d;
    return Math.max(1, +w.reach||1)*d;
  },
  /** The weapon group it fights with, and its stance suffix (r38.md 2): bare hands HandToHand (hh); a creature with no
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

  /* ---- the rolls (r10.md, r38.md 3) ---- */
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
  /** The hit roll's chance, a percentage (no floor, no cap; r10.md 3): the attacker's Attack Bonus (effect slot 0) +
   *  fatigue term x (skill + 0.2 Agility + 0.1 Luck), less its Blind (slot 21), less the defender's evasion: min(100,
   *  Sanctuary (slot 1)) + fatigue term x (0.2 Agility + 0.1 Luck), none when it cannot move (down, out, fatigue under 0,
   *  Paralysis (slot 22) 1 or more), and each of its Chameleon (11) and Invisibility (23) x fCombatInvisoMult, at most
   *  100 each. The slots are `resist`'s: constant effects, effects running, a script's Set / Mod. */
  hitChance(A, D){
    const atk=this.resist(A, 0)+this.ft(A)*(this.skill(A)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7));
    const still=D.dead || D.down || D.out || (+D.fp||0)<0 || this.resist(D, 22)>=1;
    const ev=still? 0 : Math.min(100, this.resist(D, 1))+this.ft(D)*(0.2*this.attr(D, 3)+0.1*this.attr(D, 7));
    const m=this.g('fCombatInvisoMult'), hid=Math.min(100, this.resist(D, 11)*m)+Math.min(100, this.resist(D, 23)*m);
    return Math.round(atk-this.resist(A, 21)-(ev+hid));
  },
  /** The block's chance (r10.md): the defender's Block against the attacker's skill, clamped to iBlockMin / MaxChance. */
  blockChance(A, D, s, still){
    const sk=D.fight && D.fight.skills? +D.fight.skills[0]||0 : 0;
    let c=this.ft(D)*(this.g('fSwingBlockBase')+this.g('fSwingBlockMult')*s)*(sk+0.2*this.attr(D, 3)+0.1*this.attr(D, 7));
    if(still) c*=1.25;
    c-=this.ft(A)*(this.skill(A)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7));
    return Math.max(this.g('iBlockMinChance'), Math.min(this.g('iBlockMaxChance'), Math.round(c)));
  },
  /** What the blow does (r38.md 3): {health, fatigue, raw} before the target's own state is changed. */
  damage(A, D, sw, s){
    const w=this.weapon(A);
    let d=sw.lo+(sw.hi-sw.lo)*s;
    if(w) d*=(0.5+this.attr(A, 0)*0.01)*this.condOf(A);
    // Resist Normal Weapons (slot 12, r40_combat.md 1.5): a weapon with no enchantment; not a fist or a creature's attack.
    if(w && !w.enchant) d*=1-this.resist(D, 12)/100;
    // The Code Patch's fix 40, when switched on: a fist's damage x Strength / 40 (the unpatched damage at 40, 2.5 x at 100).
    if(sw.fist && typeof WgCodePatch==='object' && WgCodePatch.on(40)) d*=this.attr(A, 0)/40;
    const raw=d;
    const ko=D.down || D.out;
    // x fCombatKODamageMult on a target knocked down or paralyzed (r10.md 3: Paralysis, effect slot 22, at 1 or more).
    if(ko || this.resist(D, 22)>=1) d*=this.g('fCombatKODamageMult');
    // The critical strike (x fCombatCriticalStrikeMult on an unaware target) is the player's only (r39.md 1): not here.
    if(sw.fist && !ko) return {health:0, fatigue:d, raw};
    if(sw.fist) d*=this.g('fHandtoHandHealthPer');
    // Armor: an NPC's (and the player's) total rating; a creature has none.
    const ar=this.armorRating(D), before=d;
    if(ar>0 && d>0){
      const x=Math.max(d/(d+ar), this.g('fCombatArmorMinMult'));
      d=Math.max(1, d*x);
    }
    return {health:d, fatigue:0, raw, absorbed:Math.max(0, before-d)};
  },
  /** What a swing costs in fatigue (paid at its hit frame, hit or miss). */
  swingCost(A){
    const cap=this.capacity(A), w=this.weapon(A);
    return this.g('fFatigueAttackBase')+this.g('fFatigueAttackMult')*(cap>0? this.burden(A)/cap : 0)+this.g('fWeaponFatigueMult')*(w? +w.weight||0 : 0);
  },
  capacity(A){ const e=typeof WgAI==='object' && A.move? WgAI.encumbrance(A.move) : null; return e && e.capacity>0? e.capacity : 0; },
  burden(A){ const e=typeof WgAI==='object' && A.move? WgAI.encumbrance(A.move) : null; return e? e.burden : 0; },
  /** Knocked down (r38.md 3): fKnockDownMult x Agility at most the damage before armor, and rand%100 at least
   *  iKnockDownOddsBase + Agility x iKnockDownOddsMult / 100. */
  knocks(D, raw){
    const agi=this.attr(D, 3);
    return this.g('fKnockDownMult')*agi<=raw && this.r100()>=this.g('iKnockDownOddsBase')+agi*this.g('iKnockDownOddsMult')*0.01;
  },
  /** The death group (r38.md 3): DeathKnockOut when out, DeathKnockDown when down, else by fifths of rand%100 (0-19 Death5 ... 80-99 Death1). */
  deathGroup(D){ if(D.out) return 'DeathKnockOut'; if(D.down) return 'DeathKnockDown'; return 'Death'+(5-Math.floor(this.r100()/20)); },

  /* ---- a fighter's step ---- */
  /** Every actor's tick (cs-ghidra/r39.md 1): fatigue comes back at fFatigueReturnBase + fFatigueReturnMult x Endurance a
   *  second whatever it does (the exe's; the defaults are its placeholders, the load order's are used), capped at its
   *  most; fatigue under 0 knocks it out (`knockOut`), and one knocked out stands once its fatigue is above 0. A knockdown
   *  lies for its KnockDown group's length. */
  tick(S, A, dt){
    this.dotsFrame(S, A, dt);
    if(A.dead) return;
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
    S.say(A.id, 'do', A.id+' is knocked out');
    this.react(S, A, 'KnockOut', true);
  },
  /** How long a knockdown lies: its KnockDown group's length (r39.md 1), or `KNOCKED`. */
  downFor(A){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key), lib=L && typeof WgAnimPool==='object' && WgAnimPool.ready.get(L.base);
    const g=lib && lib.knockdown;
    return g && +g[0]>0? +g[0] : this.KNOCKED;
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
      return {group, start, max, minHit:max, hit:rel, stop, keyed:true};
    }
    if(K && start!=null){
      const max=k(t+' max attack') ?? start, minHit=k(t+' min hit') ?? max, hit=k(t+' hit') ?? minHit;
      const fol=sw.s<0.33? 'small' : sw.s<0.66? 'medium' : 'large';
      const stop=k(t+' '+fol+' follow stop') ?? k(t+' stop') ?? k('stop') ?? hit+0.3;
      return {group, start, max, minHit, hit, stop, keyed:true};
    }
    return {group, start:0, max:0.35, minHit:0.35, hit:0.55, stop:0.9, keyed:false};
  },
  model(A){ const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key); return L? L.base : null; },
  swingStart(S, A, fa){
    const shot=this.shoots(A) && A._cb.mode==='ranged';
    const sw=shot? {type:'shoot', shot:true, foe:A.combat} : this.pickSwing(A); sw.s=this.strength();
    sw.T=this.times(S, A, sw);
    // Held until the time over the weapon's speed reaches s, or the Max Attack key (r38.md 1).
    const w=this.weapon(A), sp=w? Math.max(0.1, +w.speed||1) : 1;
    sw.hold=Math.min(sw.s*sp, Math.max(0, sw.T.max-sw.T.start));
    sw.t=0; sw.phase='wind'; sw.target=fa;
    A._cb.swing=sw;
  },
  swingStep(S, A, fa, foe, dt, inReach){
    const sw=A._cb.swing, T=sw.T;
    S.face(A.t, S.posOf(foe));
    sw.t+=dt;
    if(sw.phase==='wind' && sw.t>=sw.hold && sw.shot){ sw.phase='swing'; sw.t=0; this.anim(S, A); }
    if(sw.phase==='wind' && sw.t>=sw.hold){
      sw.phase='swing'; sw.t=0;
      // The release: still in reach and in front, the hit roll; then the block.
      const front=this.inFront(S, A, foe);
      sw.lands=inReach && front && !fa.dead && this.r100()<this.hitChance(A, fa);
      sw.inReach=inReach;
      sw.blocked=false;
      if(sw.lands && fa.fight && fa.fight.gear && fa.fight.gear.shield && this.inFront(S, fa, A.t)){
        sw.blocked=this.r100()<this.blockChance(A, fa, sw.s, !fa._moved);
        if(sw.blocked) sw.lands=false;
      }
      this.anim(S, A);
    }
    if(sw.phase==='swing' && !sw.resolved && sw.t>=Math.max(0, T.hit-T.minHit)){
      sw.resolved=true;
      this.resolve(S, A, fa, sw);
    }
    if(sw.phase==='swing' && sw.t>=Math.max(0.05, T.stop-T.minHit)){ A._cb.swing=null; this.anim(S, A); }
    return true;
  },
  inFront(S, A, foe){
    const p=S.posOf(A.t), q=S.posOf(foe), yaw=S.rotOf(A.t)[2]||0;
    return Math.sin(yaw)*(q[0]-p[0])+Math.cos(yaw)*(q[1]-p[1])>0;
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
      this.react(S, D, 'Shield');
      return;
    }
    if(!sw.lands){ S.say(who, 'do', who+' misses '+on+' ('+sw.type+')'); return; }
    const x=this.damage(A, D, sw, sw.s);
    if(x.fatigue>0){ D.fp=(+D.fp||0)-x.fatigue; S.say(who, 'do', who+' punches '+on+': '+Math.round(x.fatigue)+' fatigue'); }
    const down=!D.down && !D.out && x.raw>0 && this.knocks(D, x.raw);
    if(x.absorbed>0) this.armorWear(S, D, Math.trunc(x.absorbed));
    if(x.health>0){
      if(D.hp-x.health<=1) D._deathGroup=this.deathGroup(D);
      S.hurt(D, Math.round(x.health*10)/10, A, null);
    }else if(x.fatigue>0) S.hurt(D, 0, A, null);
    if(D.dead) return;
    // A fist's fatigue at or under 0: knocked out (r39.md 1: the fatigue change's own test, 0 counts).
    if(x.fatigue>0 && (+D.fp||0)<=0){ this.knockOut(S, D); return; }
    if(down){ D.down=this.downFor(D); this.react(S, D, 'KnockDown', true); S.say(on, 'do', on+' is knocked down'); }
    else if(!D.down && !D.out && x.health>0) this.react(S, D, 'Hit'+(1+this.r100()%5));
  },
  /* ---- animation (r38.md 2) ---- */
  /** Whether this module animates A (an actor the pool has adopted). */
  animates(A){ const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key); return !!(L && L.pool); },
  /** The stance's slots on the actor's own links: legs the idle or move, torso and arms the swing's stretch. */
  anim(S, A, force){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key);
    if(!L || !L.pool || typeof WgAnimPool!=='object' || L.hold) return;
    const now=(App.R && App.R._uvSecs)||0, st=this.stance(A), sfx=st.sfx, has=g=>WgAnimPool.keys(L.base, g)!=null;
    // A hit or a block plays through first (`react`).
    if(!force && A._reactUntil && now<A._reactUntil) return;
    const pick=(g)=>has(g+sfx)? g+sfx : g;
    const cb=A._cb||{}, side=cb.strafe;
    // Standing, the game's idle (77_wg_ai.js `chooseIdle`, ChooseIdleGroup: r44_anim.md 1b): a drawn crossbow's, a readied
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
      if(!sw._at || sw._phaseAt!==sw.phase){ sw._at=now; sw._phaseAt=sw.phase; }
      upper=wind? {group:T.group, at:sw._at, speed:1, from:T.start, to:T.max, hold:true} : {group:T.group, at:sw._at, speed:1, from:T.minHit, to:T.stop, hold:true};
      label='fight:'+lower+'|'+T.group+':'+sw.phase+'@'+sw._at;
    }else label='fight:'+lower;
    // The legs' move at the game's rate (77_wg_ai.js `playRate`, r44_anim.md 1e): its pace over the group's own speed,
    // a sidestep's x 0.75; the stance's idle at 1.
    const W=typeof WgAI==='object'? WgAI : null;
    let rate=1;
    if(W && A._moved && W.rateKind(lower)==='move'){ const pc=W.paceOf? W.paceOf(A) : W.speeds(A); rate=W.playRate(S.modelOfKey? S.modelOfKey(A.key) : L.base, lower, A._running? pc.run : pc.walk, W.stretch(A.key)); }
    if(rate!==1) label+='*'+rate;
    if(!force && L.spec===label) return;
    const low={group:lower, at:now, speed:rate};
    WgAnimPool.set(L, [low, upper||low, upper||low, upper||low], false, label);
  },
  /** A reaction on the whole body, held on its last frame when `hold` (a knockdown) or `death`. */
  react(S, D, group, hold){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(D.key);
    if(!L || !L.pool || typeof WgAnimPool!=='object' || WgAnimPool.keys(L.base, group)==null) return false;
    const now=(App.R && App.R._uvSecs)||0, len=WgAnimPool.ready.get(L.base)[group.toLowerCase()][0];
    const s={group, at:now, speed:1, from:0, to:len, hold:true};
    L.hold=false;
    const ok=WgAnimPool.set(L, [s, s, s, s], false, 'react:'+group+'@'+now);
    // A hit plays through once; its next step sets the stance again (`anim`). A knockdown lies until `down` runs out.
    if(ok) D._reactUntil=hold? Infinity : now+len;
    return ok;
  },
  /** A death (73_wg_scripts.js `hurt`): its group held on its last frame, and the actor left lying in it. False when the
   *  pool cannot play it (the caller lays the body down as before). */
  die(S, D){
    const g=D._deathGroup || this.deathGroup(D);
    D._deathGroup=null;
    const ok=this.react(S, D, g, true);
    if(ok){ const L=App._liveRefs.get(D.key); if(L) L.hold=true; S.say(D.id, 'do', D.id+' falls ('+g+')'); }
    return ok;
  },

  /* ---- a fighter's step (r38.md, r39.md 2-4) ---- */
  /** One step of A fighting foe (its actor fa). Its mode (`decide`): a weapon (melee, or a bow, crossbow or thrown weapon
   *  with ammunition), bare hands, or a spell. With sight of the target (`S.los`) it draws (`drawStep`: the weapon group
   *  from Equip Start to Equip Stop on the torso and arms, the weapon in hand at Equip Attach; bare hands at once; a
   *  creature never), and meanwhile moves: out of reach it runs at the target when more than 128 away across the ground,
   *  else walks; in reach it stands, faces it, sometimes steps aside (`strafe`), and swings, shoots or casts on the timer
   *  (r38.md 1) once drawn. True: this moved it. */
  step(S, A, foe, fa, dt, walk, run){
    const st=A._cb||(A._cb={timer:0, th:0, swing:null, drawn:false, draw:null, mode:null, strafe:0});
    if(A.down || A.out) return true;
    if(!st.mode) this.decide(S, A, fa);
    const p=S.posOf(A.t), q=S.posOf(foe), dx=q[0]-p[0], dy=q[1]-p[1], dz=q[2]-p[2];
    const across=Math.hypot(dx, dy), d3=Math.hypot(across, dz), R=this.reachFor(A);
    const ranged=st.mode==='ranged' || st.mode==='spell' || st.mode==='util';
    const inReach=ranged? d3<=R : Math.abs(dz)<R && d3-2*this.BODY<R;
    const sees=!S.los || S.los(A.t, foe);
    if(st.swing) return this.swingStep(S, A, fa, foe, dt, inReach);
    if(st.cast) return this.castStep(S, A, fa, foe, dt);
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
    // When to swing, shoot or cast (r38.md 1): the timer runs while it is ready.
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
   *  (r39.md 2); a Target spell max(fTargetSpellMaxSpeed, 1000) x its bolt's speed, a Touch one 128, a Self one anywhere. */
  reachFor(A){
    const st=A._cb||{};
    if(st.mode==='ranged'){ const am=this.ammo(A); return Math.max(this.g('fProjectileMaxSpeed'), 1000)*(am? +am.speed||1 : 1); }
    if(st.mode==='util') return Infinity;   // a heal or buff: at any distance, once it sees the target
    if(st.mode==='spell' && st.spell){
      const r=this.spellRange(st.spell);
      if(r===2) return Math.max(this.g('fTargetSpellMaxSpeed'), 1000)*this.boltSpeed(st.spell);
      if(r===1) return this.g('fCombatDistance');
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
   *  Target effect, else fAIMagicSpellMult; a tie to the later. */
  spellPick(A){
    let best=null, bestS=0;
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S) return null;
    for(const k of (A.fight && A.fight.spells)||[]){
      const sp=S.spellDefs.get(k); if(!sp || sp.kind!==0 || !sp.effects.length) continue;
      const info=sp.effects.map(e=>S.mgefInfo.get(e[0])||{flags:0});
      if(!info.some(i=>i.flags&0x10) || info.some(i=>i.flags&0x10000)) continue;
      if(sp.cost>(+A.mp||0)) continue;
      const target=sp.effects.some(e=>e[2]===2);
      const sc=this.g(target? 'fAIRangeMagicSpellMult' : 'fAIMagicSpellMult')*sp.cost*this.castChance(A, k);
      if(sc>=bestS && sc>0){ bestS=sc; best=k; }
    }
    return best? {k:best, score:bestS} : null;
  },
  /** The AI's heal and buff choice (r40_combat.md 2.1-2.4, the unpatched ChooseCombatAction): with spells and any
   *  magicka, on rand % 100 < 33, a spell (type 0 or power 5) holding, in this order, Absorb, Fortify or Restore Health
   *  (86, 80, 75) when health is under half, the same for Fatigue (88, 82, 77) under half, and Silence, Reflect or Resist
   *  Magicka (46, 68, 93) when the target has a spell ready. One best over them all: cost x cast chance, affordable, not
   *  already in force on it, a tie to the later. Null: nothing. (Cures for effects on it, summons and bound items: not
   *  modeled.) */
  utilityPick(S, A, fa){
    const list=(A.fight && A.fight.spells)||[];
    if(!list.length || !((+A.mp||0)>0) || !(this.r100()<33)) return null;
    const ratio=(v, i)=>{ const m=A.max && +A.max[i]; return m>0? (+v||0)/m : 1; };
    const want=[];
    if(ratio(A.hp, 0)<0.5) want.push(86, 80, 75);
    if(ratio(A.fp, 2)<0.5) want.push(88, 82, 77);
    const B=fa && fa.combat!==undefined? fa : null;
    if(B && B._cb && B._cb.mode==='spell' && B._cb.drawn) want.push(46, 68, 93);
    const now=this.clock();
    let best=null, bestS=0;
    for(const e of want) for(const k of list){
      const sp=S.spellDefs.get(k); if(!sp || (sp.kind!==0 && sp.kind!==5) || !sp.effects.some(x=>x[0]===e)) continue;
      if(A._inForce && A._inForce.get(k)>now) continue;
      if(sp.cost>(+A.mp||0)) continue;
      const sc=sp.cost*this.castChance(A, k);
      if(bestS<=sc){ bestS=sc; best=k; }
    }
    return best && bestS>0? best : null;
  },
  /** The mode, decided when it has none (r39.md 3): a spell when its score is above the weapon's; a bow when it shoots;
   *  else its weapon or bare hands. It keeps it until its magicka is 0 or its spell or weapon is gone. */
  decide(S, A, fa){
    const st=A._cb;
    // A heal or a buff first (r40_combat.md 2): on a 33% roll, cast at any distance and again every cadence until its
    // magicka runs out.
    const u=this.utilityPick(S, A, fa);
    if(u){ st.mode='util'; st._was='util'; st.spell=u; st.drawn=true; S.say(A.id, 'do', A.id+' readies '+u); return; }
    const sp=this.spellPick(A), ws=this.weaponScore(A), was=st._was, drawnWas=st.drawn;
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
    if(!d.attached && d.t>=d.attach-d.start){ d.attached=true; if(typeof previewDrawWeapon==='function') previewDrawWeapon(A.key, true); }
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
    const gr=A.fight && A.fight.gear; if(!gr || gr.cond==null) return;
    gr.cond-=n;
    if(gr.cond<=0){
      S.say(A.id, 'do', A.id+'\'s '+gr.weapon+' breaks');
      gr.weapon=''; gr.cond=null;
      if(A._cb){ A._cb.mode=null; A._cb.drawn=false; }
      if(typeof previewDrawWeapon==='function') previewDrawWeapon(A.key, false);
    }
  },
  /** The slot a blow wears (r39.md 4: rand%100, cuirass 30, shield, the pauldrons, greaves, helmet and boots 10 each, the
   *  gauntlets 5 each): an empty slot nothing; a piece the armor took off the blow; at 0 it is taken off. */
  armorWear(S, D, n){
    if(!(n>0)) return;
    const r=this.r100(), slot=r<30? 1 : r<40? 8 : r<50? 2 : r<60? 3 : r<70? 4 : r<80? 0 : r<90? 5 : r<95? 6 : 7;
    const p=((D.fight && D.fight.armor)||[]).find(x=>x.slot===slot);
    if(!p) return;
    p.cond-=n;
    if(p.cond<=0) this.breakPiece(S, D, p);
  },
  breakPiece(S, D, p){
    const list=D.fight.armor, i=list.indexOf(p); if(i>=0) list.splice(i, 1);
    if(p.slot===8 && D.fight.gear) D.fight.gear.shield=false;
    S.say(D.id, 'do', D.id+'\'s armor ('+['helmet', 'cuirass', 'left pauldron', 'right pauldron', 'greaves', 'boots', 'left gauntlet', 'right gauntlet', 'shield'][p.slot]+') breaks');
  },

  /* ---- bows, crossbows and thrown weapons (r39.md 2) ---- */
  arrows:[],
  /** The release of a shot: the swing's fatigue, the ammunition spent, the damage fixed now (the bow's chop range plus its
   *  ammunition's - a thrown weapon is its own, so twice its own - by the strength, the Strength factor and the bow's
   *  condition), the bow worn (max(1, trunc(0.1 x the damage))), and the arrow launched: from 0.9 of the body's height and
   *  0.7 of its width ahead, at the target's position plus 0.7 of its height, at Min + (Max - Min) x s x the ammunition's
   *  speed, falling 22.5 units a second each second. It lands only on the shooter's enemies; the hit roll is made then. */
  shoot(S, A, fa, foe, sw){
    const w=this.weapon(A), am=this.ammo(A), gr=A.fight.gear;
    if(!w || !am) return;
    A.fp=Math.max(0, (+A.fp||0)-this.swingCost(A));
    gr.ammoCount--;
    const thrown=w.kind===11, lo=(+w.attack[0]||0)+(+am.attack[0]||0), hi=(+w.attack[1]||0)+(+am.attack[1]||0);
    const dmg=(lo+(hi-lo)*sw.s)*(0.5+this.attr(A, 0)*0.01)*this.condOf(A);
    if(!thrown) this.wear(S, A, Math.max(1, Math.trunc(this.g('fWeaponDamageMult')*dmg)));
    if(thrown && gr.ammoCount<=0){ gr.weapon=''; gr.cond=null; A._cb.mode=null; A._cb.drawn=false; }
    const p=S.posOf(A.t), q=S.posOf(foe), yaw=S.rotOf(A.t)[2]||0, h=128, wide=2*this.BODY;
    const from=[p[0]+Math.sin(yaw)*0.7*wide, p[1]+Math.cos(yaw)*0.7*wide, p[2]+0.9*h], to=[q[0], q[1], q[2]+0.7*h];
    const d=[to[0]-from[0], to[1]-from[1], to[2]-from[2]], len=Math.hypot(...d)||1;
    const lo2=this.g(thrown? 'fThrownWeaponMinSpeed' : 'fProjectileMinSpeed'), hi2=this.g(thrown? 'fThrownWeaponMaxSpeed' : 'fProjectileMaxSpeed');
    const speed=(lo2+(hi2-lo2)*sw.s)*(+am.speed||1);
    this.arrows.push({p:from, v:d.map(x=>x/len*speed), shooter:A, dmg, ammo:gr.ammo, trail:[from.slice()], flown:0});
    S.say(A.id, 'do', A.id+' shoots ('+Math.round(speed)+' units a second, '+gr.ammoCount+' left)');
  },
  /** The arrows' flight each frame: falling, the first enemy of the shooter whose body it enters is hit (another actor: it
   *  is gone), the ground ends it. */
  arrowsFrame(S, dt){
    if(!this.arrows.length) return;
    const R=App.R, o=(App._scene && App._scene.origin)||[0, 0];
    for(const a of this.arrows.slice()){
      let left=dt, end=null;
      while(left>1e-9 && !end){
        const t=Math.min(left, 0.02); left-=t;
        a.v[2]-=22.5*t;
        a.p=[a.p[0]+a.v[0]*t, a.p[1]+a.v[1]*t, a.p[2]+a.v[2]*t];
        a.flown+=Math.hypot(a.v[0], a.v[1], a.v[2])*t;
        const gz=R && R.groundZ? R.groundZ(a.p[0]-o[0], a.p[1]-o[1]) : null;
        if(gz!=null && a.p[2]<gz){ end={ground:true}; break; }
        for(const B of S.actors.values()){
          if(B===a.shooter || B.dead || !B.move) continue;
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
    if(!end.hit){ S.say(who, 'do', who+'\'s arrow '+(end.ground? 'hits the ground' : 'is gone')); return; }
    const D=end.hit;
    // Only the shooter's enemies (a non-player's arrow): another actor it passes into makes it vanish.
    if(A.key!=='player' && !(A.enemies||[]).some(e=>S.sameRef(e, D.t))){ S.say(who, 'do', who+'\'s arrow vanishes into '+D.id); return; }
    if(this.r100()>=this.hitChance(A, D)){ S.say(who, 'do', who+'\'s arrow misses '+D.id); return; }
    let d=a.dmg;
    if(D.down || D.out || this.resist(D, 22)>=1) d*=this.g('fCombatKODamageMult');
    const raw=d, ar=this.armorRating(D);
    if(ar>0 && d>0){ const x=Math.max(d/(d+ar), this.g('fCombatArmorMinMult')); d=Math.max(1, d*x); this.armorWear(S, D, Math.trunc(raw-d)); }
    if(D.hp-d<=1) D._deathGroup=this.deathGroup(D);
    S.hurt(D, Math.round(d*10)/10, A, null);
    // The arrow kept by whoever it hit, fProjectileThrownStoreChance of the time (never the player's).
    if(D.key!=='player' && D.items && this.r100()<this.g('fProjectileThrownStoreChance')) D.items.set(a.ammo, (D.items.get(a.ammo)||0)+1);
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
    // Silenced (effect 46, the actor's +0x340 non-zero; r39_spells.md 2.1): 0, before a power or a sure spell's 100.
    if(typeof WgMagic==='object' && WgMagic.silenced(A)) return 0;
    if(sp.kind===5 || (sp.flags&4)) return 100;
    const sk=A.fight && A.fight.skills;
    const skillOf=e=>{ const info=S.mgefInfo.get(e[0]); return sk? +sk[this.SCHOOL_SKILL[info? info.school : 2]]||0 : this.skill(A); };
    let skill=50, least=Infinity;
    for(const e of sp.effects){ const v=2*skillOf(e)-this.effectCost(e); if(v<least){ least=v; skill=skillOf(e); } }
    return this.ft(A)*(0.1*this.attr(A, 7)+(2*skill-sp.cost)+0.2*this.attr(A, 2));
  },
  spellRange(k){ const sp=WgScripts.spellDefs.get(k); return sp && sp.effects.length? sp.effects[0][2] : 0; },
  boltSpeed(k){ const b=WgScripts.spellBolts.get(k); return b? (+b.speed||1000)/1000 : 1; },
  /** A cast begins (r39.md 3): its magicka and fatigue paid now (short of magicka: nothing paid, it fizzles), its group
   *  SpellCast from the key set of its first effect's range. */
  castStart(S, A, fa, foe){
    const st=A._cb, k=st.spell, sp=S.spellDefs.get(k);
    if(!sp || (+A.mp||0)<=0){ st.mode=null; return; }
    const range=['self', 'touch', 'target'][this.spellRange(k)]||'self';
    if((+A.mp||0)<sp.cost){ S.say(A.id, 'do', A.id+' tries '+k+': not enough magicka'); st.mode=null; return; }
    A.mp-=sp.cost;
    const cap=this.capacity(A); A.fp=Math.max(0, (+A.fp||0)-sp.cost*this.g('fFatigueSpellBase')*this.g('fFatigueSpellMult')*(cap>0? this.burden(A)/cap : 0));
    const K=this.model(A) && typeof WgAnimPool==='object'? WgAnimPool.keys(this.model(A), 'SpellCast') : null;
    const kk=n=>K && K.has(n)? K.get(n) : null, a=kk(range+' start'), rel=kk(range+' release'), b=kk(range+' stop');
    st.cast={k, t:0, range, T:a!=null && rel!=null? {start:a, release:rel, stop:b ?? rel+0.3, keyed:true} : {start:0, release:0.5, stop:0.9, keyed:false}, target:fa, foe};
  },
  castStep(S, A, fa, foe, dt){
    const st=A._cb, c=st.cast, T=c.T;
    S.face(A.t, S.posOf(foe));
    c.t+=dt;
    if(!c.released && c.t>=T.release-T.start){
      c.released=true;
      const chance=this.castChance(A, c.k), roll=Math.min(32767, Math.floor(this.rng()*32768))*100/32767;
      if(roll>chance){ S.say(A.id, 'do', A.id+'\'s '+c.k+' fails ('+Math.round(chance)+'%)'); }
      else this.castLands(S, A, fa, foe, c.k);
    }
    if(c.t>=T.stop-T.start){ st.cast=null; if((+A.mp||0)<=0) st.mode=null; }
    this.anim(S, A);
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
    this.effects(S, A, A, sp.effects.filter(e=>e[2]===0), k);
    if(sp.effects.some(e=>e[2]===1)) this.effects(S, A, fa, sp.effects.filter(e=>e[2]===1), k);
    if(sp.effects.some(e=>e[2]===2)){
      const cast=++this._cast; this.pending.set(cast, {k, A, fx:sp.effects.filter(e=>e[2]===2)});
      const spec=S.spellBolts.get(k);
      if(spec) S.launchBolt(A.t, foe, k, spec, A.id, cast); else{ if(S.inForceAdd) S.inForceAdd(fa, k, 2); this.effects(S, A, fa, sp.effects.filter(e=>e[2]===2), k); }
    }
  },
  _cast:0,
  pending:new Map(),
  /** A combat bolt landing (73_wg_scripts.js `endBolt`): its Target effects here too. */
  boltHit(S, b, hit){
    const p=this.pending.get(b.cast); if(!p) return;
    this.pending.delete(b.cast);
    const D=S.actorOf(hit, true); if(D) this.effects(S, p.A, D, p.fx, p.k);
  },
  /** The resistance slot each effect consults (cs-ghidra/r40_combat.md 1.3): Fire, Frost, Shock, Poison and Paralyze
   *  their own only; Burden, Drain, Damage, Weakness, Charm, Silence, Blind, Sound, Calm to Rally, Absorb and Turn Undead
   *  Resist Magicka (2); every other effect none. */
  resistSlot(e){
    if(e===14) return 3; if(e===16) return 4; if(e===15) return 5; if(e===27) return 9; if(e===45) return 10;
    if(e===7 || (e>=17 && e<=26) || (e>=28 && e<=36) || e===44 || (e>=46 && e<=56) || (e>=85 && e<=89) || e===101) return 2;
    return -1;
  },
  /** The slot a Resist (+) or Weakness (-) effect adds to (r40_combat.md 1.1), or null. */
  resistOf(e){
    const R={93:2, 90:3, 91:4, 92:5, 94:6, 95:7, 96:8, 97:9, 99:10, 98:12}, W={31:2, 28:3, 29:4, 30:5, 32:6, 33:7, 34:8, 35:9, 36:12};
    return R[e]!=null? [R[e], 1] : W[e]!=null? [W[e], -1] : null;
  },
  /** An actor's resistance in a slot (r40_combat.md 1.2): its abilities', its worn constant enchantments' while they are on
   *  (from its first enemy to the fight's end), and the Resist and Weakness effects running on it. No clamp. Any of the
   *  24 effect slots (r40_combat.md 1.1, r43_script.md 3), with what a script's Set / Mod put there (`_ss`, 73_wg_scripts.js
   *  `famSet`). */
  resist(D, slot){
    if(slot<0) return 0;
    const f=D && D.fight, run=D && D._rs, ss=D && D._ss;
    return ((f && f.resist && +f.resist[slot])||0)+((D && D._enchOn && f && f.resistEn && +f.resistEn[slot])||0)+((run && +run[slot])||0)+((ss && +ss[slot])||0);
  },
  /** The resistance an effect lands with (r40_combat.md 1.4), rolled once as it starts: the target's slot plus a saving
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
   *  (r40_combat.md 1.2), which add to the target's slot for their duration. One with no duration rolls once
   *  (min + trunc(rand / 32767 x (max - min))); one with a duration is rolled again every frame and applied x the frame's
   *  seconds for its duration (`dotsFrame`). Each is resisted by the share it rolled as it started (`resistRoll`); one
   *  resisted whole does not land. `k`: the spell, when it is one (its caster's cast chance enters the saving throw). */
  effects(S, A, D, list, k){
    if(!D || D.dead) return;
    for(const [e, , , , dur, lo, hi] of list){
      const res=this.resistOf(e);
      const stat=e===23 || e===14 || e===15 || e===16 || e===27? 'hp' : e===24? 'mp' : e===25? 'fp' : e===75? 'hp' : e===76? 'mp' : e===77? 'fp'
        : e===86? 'hp' : e===87? 'mp' : e===88? 'fp' : null;
      // Absorb Health, Magicka, Fatigue (86-88, r40_combat.md 5): the target loses what the caster (an actor) gains.
      const absorb=e>=86 && e<=88 && A && A!==D? A : null;
      // The effects kept on the actor (counters, Charm, Command, summons, bound items) and the list removals (Dispel,
      // the cures, Remove Curse): 93_wg_magic.js (cs-ghidra/r45_magic.md 2, 3).
      if(typeof WgMagic==='object' && WgMagic.handles(e)){ WgMagic.land(S, A, D, e, lo, hi, dur, k); continue; }
      if(!stat && !res) continue;
      const r=this.resistRoll(A, D, e, k);
      if(Math.abs(r-100)<0.001){ S.say(D.id, 'do', D.id+' resists '+(k||'the effect')); continue; }
      const keep=1-r/100;
      if(res){
        if(!(dur>=1)) continue;   // a Resist or Weakness with no duration starts and ends at once
        const v=res[1]*this.roll(lo, hi)*keep;
        (D._rs=D._rs||new Array(13).fill(0))[res[0]]+=v;
        (D.dots=D.dots||[]).push({slot:res[0], v, left:dur, by:A, e, spell:!!k, k});
        continue;
      }
      const sign=e>=75 && e<=77? 1 : -1;
      if(!(dur>=1)){ const v=sign*this.roll(lo, hi)*keep; if(Math.abs(v)>=0.001){ this.statChange(S, A, D, stat, v); if(absorb) this.gain(absorb, stat, -v); } continue; }
      (D.dots=D.dots||[]).push({stat, sign, lo, hi, left:dur, by:A, keep, absorb, e, spell:!!k, k});
    }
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
  /** An Absorb's caster side: the amount the target lost, up to the stat's most (r40_combat.md 5). */
  gain(C, stat, v){
    if(!C || C.dead || !(v>0)) return;
    const i=stat==='hp'? 0 : stat==='mp'? 1 : 2, key=stat==='hp'? 'hp' : stat==='mp'? 'mp' : 'fp';
    C[key]=Math.min(C.max && C.max[i]!=null? +C.max[i] : Infinity, (+C[key]||0)+v);
  },
  /** Each frame, each effect in force: rolled again and applied x the frame's seconds, the last frame cut to what is left. */
  dotsFrame(S, A, dt){
    if(!A.dots || !A.dots.length) return;
    for(const x of A.dots.slice()){
      const t=Math.min(dt, x.left); x.left-=t;
      // A Resist or Weakness: in the slot while it runs, taken back exactly at its end.
      if(x.slot!=null){ if(x.left<=0){ A._rs[x.slot]-=x.v; A.dots.splice(A.dots.indexOf(x), 1); } continue; }
      if(t>0 && !A.dead){
        const v=x.sign*this.roll(x.lo, x.hi)*(x.keep==null? 1 : x.keep)*t;
        if(Math.abs(v)>=0.001){ this.statChange(S, x.by, A, x.stat, v); if(x.absorb) this.gain(x.absorb, x.stat, -v); }
      }
      if(x.left<=0) A.dots.splice(A.dots.indexOf(x), 1);
    }
  },
};
