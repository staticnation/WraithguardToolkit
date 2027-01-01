/* =====================================================================================
   Wraithguard: Play's item use and pickpocketing (PLAY_PLAN.md P3).

   - A potion clicked in the inventory is drunk as an NPC drinks one in a fight
     (92_wg_combat.js `drink`, mode 9 0x54a120: its effects on the drinker as an alchemy
     source, Invisibility ended, cs-ghidra/archive/r52_followups.md 4). One potion each click.
   - An ingredient clicked is eaten (0x5d1b40, cs-ghidra/player_and_progress.md 15).
   - Activate on a living NPC while sneaking, or on one knocked out, opens its pockets in the Contents window
     (cs-ghidra/crime_and_stealth.md 4.3). Each stack taken and the window's closing roll against being caught (0x52afd0);
     caught, it is a Pickpocket crime that everyone near sees (the victim's Fight change x 4, iCrimePickPocket 25) and the
     window closes. What is taken is marked as stolen from the victim (r61_stolen_goods.md 1, H).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayItems={
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  /** A roll of 0 to 99 (the fight's, so a test can seed it). */
  r100(){ return typeof WgCombat==='object' && WgCombat.r100? WgCombat.r100() : Math.floor(Math.random()*100); },
  gmst(name, dflt){ return typeof WgPlayFight==='object' && WgPlayFight.gmst? +WgPlayFight.gmst(name, dflt) : dflt; },
  /** An actor's skill and attribute now: `statsOf` reads the player's sheet and an NPC's record alike. */
  skill(A, i){ const S=this.S(), st=S && S.statsOf? S.statsOf(A) : null; return st? Math.max(0, +st.skill[i]||0) : 0; },
  attr(A, i){ const S=this.S(), st=S && S.statsOf? S.statsOf(A) : null; return st? Math.max(0, +st.attr[i]||0) : 0; },
  ft(A){ return typeof WgCombat==='object' && WgCombat.ft? WgCombat.ft(A) : 1; },
  sound(id){ if(typeof WgPlay==='object' && WgPlay.sound) WgPlay.sound(id); },
  /** An effect's table row for the fight's magic (`mgefInfo`), from the load order's MGEF when the scene sent none. */
  effectInfo(e){
    const S=this.S(); if(!S || !S.mgefInfo) return null;
    if(!S.mgefInfo.has(e)){
      const m=typeof WgMenus==='object' && WgMenus.rec? WgMenus.rec('effects', String(e)) : null;
      if(m) S.mgefInfo.set(e, {school:+m.school||0, flags:+m.flags|0, base:+m.cost||0, speed:1});
    }
    return S.mgefInfo.get(e)||null;
  },

  /* ---- using an item from the inventory ------------------------------------------------------ */

  /** The inventory's click on something that is not worn: a potion is drunk, an ingredient eaten. True when it was used. */
  use(id){
    const r=typeof WgMenus==='object'? WgMenus.item(id) : null;
    if(!r) return false;
    if(r.t==='ALCH') return this.drink(id);
    if(r.t==='INGR') return this.eat(id);
    return false;
  },
  /** A potion's effects as the fight keeps them ([effect, attribute, range, area, duration, low, high, skill]), from the
   *  record Play has (playdata: [effect, skill, attribute, range, area, duration, low, high]) when the scene sent none. */
  potionDef(id){
    const S=this.S(), k=String(id).toLowerCase(); if(!S) return null;
    if(!S.potionDefs.has(k)){
      const r=WgMenus.item(k); if(r.t!=='ALCH' || !Array.isArray(r.fx)) return null;
      S.potionDefs.set(k, {value:+r.v||0, effects:r.fx.map(([e, sk, at, range, area, dur, lo, hi])=>[e, at, range, area, dur, lo, hi, sk==null? -1 : sk])});
    }
    const d=S.potionDefs.get(k);
    for(const e of d.effects) this.effectInfo(e[0]);
    return d;
  },
  /** One potion drunk by the player: the NPCs' own drink (its effects on the drinker, Invisibility ended, one fewer). */
  drink(id){
    const S=this.S(), A=WgMenus.player(), k=WgCopies.split(id)[0]; if(!S || !A || !(Math.abs(A.items.get(k)|0)>0)) return false;
    if(!this.potionDef(k)) return false;
    WgCombat.drink(S, A, k);
    this.sound('Swallow');   // 0x5cf1a7
    WgMenus.encumber(A);
    return true;
  },
  /** One ingredient eaten (0x5d1b40): only its first effect, and with none there nothing happens at all. A roll of 0 to 99
   *  over x = (Alchemy + 0.2 Intelligence + 0.1 Luck) x the fatigue term has no effect; else y = roll / min(x, 100) x 0.25 x x
   *  is the duration (1 for an effect with no duration; it can be 0), and the magnitude y x (no duration? 1 : 0.05) / (0.1 x
   *  the effect's base cost), at least 1 (1 for one with no magnitude), in an area of 1. The ingredient is used up either
   *  way; Alchemy's use 1 on success, which ends Invisibility as a potion does. `roll`: for a test. Answers the effect given,
   *  or null. */
  eat(id, roll){
    const S=this.S(), A=WgMenus.player(), k=WgCopies.split(id)[0]; if(!S || !A || !(Math.abs(A.items.get(k)|0)>0)) return null;
    const r=WgMenus.item(k), ing=r.ingr; if(r.t!=='INGR') return null;
    const e=ing && ing[0]? +ing[0][0] : -1; if(!(e>=0)) return null;
    this.sound('Swallow');
    WgCopies.take(A, k, 1, '');
    if(typeof WgPlayLua==='object' && WgPlayLua.live && WgPlayLua.event) WgPlayLua.event({e:'consume', key:'player', id:k});
    WgMenus.encumber(A);
    const x=(this.skill(A, 16)+0.2*this.attr(A, 1)+0.1*this.attr(A, 7))*this.ft(A);
    const n=roll!=null? roll : this.r100();
    if(n>x){ WgMenus.say(WgMenus.word('sNotifyMessage50', '%s had no effect.').replace('%s', r.n||k)); return null; }
    const info=this.effectInfo(e)||{flags:0, base:1}, flags=info.flags|0, noDur=!!(flags&0x4), noMag=!!(flags&0x8);
    const y=n/Math.min(x, 100)*0.25*x;
    const dur=noDur? 1 : Math.trunc(y);
    const mag=noMag? 1 : Math.max(1, Math.trunc((noDur? y : 0.05*y)/(0.1*(+info.base||1))));
    const fx=[e, +ing[2][0], 0, 1, dur, mag, mag, +ing[1][0]];
    if(typeof WgMagic==='object' && WgMagic.cancelInvis) WgMagic.cancelInvis(S, A, 'it eats an ingredient');
    WgCombat.effects(S, A, A, [fx], null, 'ingredient:'+k);
    if(typeof WgPlayFight==='object') WgPlayFight.used(16, 1);
    return fx;
  },

  /* ---- pickpocketing ------------------------------------------------------------------------- */

  /** Whether Activate on this pick is a pickpocket (0x4e96f0): a living NPC, the player sneaking or the NPC knocked out. One
   *  that refuses with sActorInCombat (`inCombat`) has none. */
  canPick(o){
    const R=typeof App==='object'? App.R : null; if(!R) return null;
    const V=this.npcAt(o);
    if(!V || V.dead || !(R._sneaking || V.out) || this.inCombat(V)) return null;
    return V;
  },
  /** The NPC's state for a pick, or null when it is no NPC. */
  npcAt(o){
    const S=this.S(); if(!S || !o) return null;
    const key=o.refKey||o.key, id=String(o.id||'').toLowerCase(), def=S.actorDefs && S.actorDefs.get(id);
    if(!key || !def || def.tag!=='NPC_') return null;
    return (S.inst && S.inst.get(key) && S.actorOf(S.inst.get(key), true)) || S.actorOf({key, id}, true) || null;
  },
  /** Whether a living NPC activated refuses with sActorInCombat (0x4e96f0; cs-ghidra/crime_and_stealth.md 4.3,
   *  cs-ghidra/archive/r73_reading_list.md, H): one in a fight and not knocked out, or whose enemy is the player (`fighting`), or one that
   *  would attack the player on sight (`wouldAttack`). It is the same for talk as for the pickpocket (r73): such an NPC is
   *  neither spoken to nor robbed. */
  /** sActorInCombat (r95 1, r90 3): an NPC fighting the player (knocked out too) or whose fight score to the player is not 0;
   *  a living creature in any fight (behavior 3), knocked out or not, with no score asked. */
  inCombat(V){
    if(!V || V.dead) return false;
    if(V.tag==='CREA') return !!(V.combat || (V.enemies||[]).length);
    if(V.tag!=='NPC_') return false;
    return this.fighting(V) || this.wouldAttack(V);
  },
  fighting(V){ return !!((V.combat && !V.out) || (V.combat && V.combat.player) || (V.enemies||[]).some(e=>e && e.player)); },
  /** Whether V's fight score to the player (`getActionWeightFight` 0x530a20: 77_wg_ai.js `fightFor`) is not 0, as the menu asks
   *  it: no flee veto and no line-of-sight or sneak test (cs-ghidra/archive/r95_would_attack_music_ripples_drain.md 1,
   *  r90_magic_and_player.md 3). */
  wouldAttack(V){
    const S=this.S(), W=typeof WgAI==='object'? WgAI : null; if(!S || !W || !W.fightFor || !V || !V.t) return false;
    const T={player:true}, P=S.actorOf(T, true); if(!P || P.dead) return false;
    const d=S.dist? S.dist(V.t, T) : 0;
    try{ return +W.fightFor(S, V, P, T, d, null, {asked:true})>0; }catch(_){ return false; }
  },
  /** The game's line for an NPC that refuses (sActorInCombat). */
  combatWord(){ const M=typeof WgMenus==='object'? WgMenus : null; return (M && M.word && M.word('sActorInCombat', 'This character is in combat.')) || 'This character is in combat.'; },
  /** Knocked down or out, or with fatigue below 0 (0x527580): what is taken from it needs no roll and is a theft. */
  helpless(V){ return !!(V.out || +V.down>0 || +V.fp<0); },
  /** Activate while sneaking: the victim's pockets in the Contents window. True when it opened. */
  async pickpocket(o){
    const V=this.canPick(o); if(!V) return false;
    const M=WgMenus;
    await M.load();
    M.rollLists(V);
    M._cont={C:V, name:M.nameOf(o.id, o.name), body:false, owner:'', o, worth:0, pick:{victim:V, id:String(o.id).toLowerCase()}};
    M.drawContainer();
    return true;
  },
  /** What the victim wears or holds, which is not offered (0x633d10); of more than one of the same clothing, one is not. */
  worn(V){
    const out=new Set([...(V.equipped||[])].map(x=>String(x).toLowerCase())), f=V.fight||{};
    if(f.gear && f.gear.weapon) out.add(String(f.gear.weapon).toLowerCase());
    if(f.gear && f.gear.ammo) out.add(String(f.gear.ammo).toLowerCase());
    for(const p of f.armor||[]) if(p && p.id) out.add(String(p.id).toLowerCase());
    return out;
  },
  /** (Agility x 0.2 + Luck x 0.1 + Sneak + add) x the fatigue term. */
  term(A, add){ return ((add||0)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7)+this.skill(A, 19))*this.ft(A); },
  /** Caught? (0x52afd0, unpatched): t = 2 x the thief's term - the victim's term with 10 x fPickPocketMod x the stack's
   *  value added; under Sneak / iPickMinChance, caught when a roll of 0 to 99 is over trunc(Sneak / iPickMinChance), else when
   *  it is over trunc(min(t, iPickMaxChance)). */
  caught(V, value, roll){
    const A=WgMenus.player(), mod=this.gmst('fPickPocketMod', 0.5), lo=this.gmst('iPickMinChance', 5), hi=this.gmst('iPickMaxChance', 75);
    const t=2*this.term(A, 0)-this.term(V, 10*mod*(value||0)), floor=this.skill(A, 19)/(lo||1);
    const n=roll!=null? roll : this.r100();
    return t<floor? n>Math.trunc(floor) : n>Math.trunc(Math.min(t, hi));
  },
  /** The crime: seen by everyone near without a test, the victim too. */
  busted(c){
    const S=this.S(), V=c.pick.victim;
    if(typeof WgPlayFight==='object') WgPlayFight.everyone(S);
    if(S && S.commitCrime) S.commitCrime('Pickpocket', {victim:V.t, known:true});
  },
  /** A stack moved in the pickpocket window (0x5b4d70). Nothing can be put in (0x5b5d00: silently). Taking rolls first, on the
   *  worth of the whole stack however many are taken, and practises Sneak (use 1); from one that is down there is no roll and
   *  no practice, and its worth is a theft, seen or not, as the window closes. */
  move(key, n, take, roll){
    const M=WgMenus, c=M._cont, A=M.player(); if(!c || !c.pick || !A || !take) return false;
    const [id]=WgCopies.split(key), have=Math.abs(c.C.items.get(id)|0), v=+M.item(id).v||0;
    const free=have-(this.worn(c.C).has(id)? (M.item(id).t==='CLOT'? 1 : have) : 0);
    n=Math.min(n, free); if(!(n>0)) return false;
    const down=this.helpless(c.C);
    // Caught: that stack stays. The window shuts, which rolls as any closing does (0x595450 calls 0x5b7330), so there can be a
    // second crime; Take All goes on to the next stack first.
    if(!down && this.caught(c.C, v*free, roll)){ this.busted(c); if(!c.all) M.closeContainer(); return false; }
    const got=WgCopies.take(c.C, id, n, WgCopies.split(key)[1], true);
    if(!got.n) return false;
    const [to_id, each]=M.stack(id);
    WgCopies.give(A, to_id, got.n*each, got.ds);
    if(typeof WgPlayFight==='object' && WgPlayFight.markStolen) WgPlayFight.markStolen(A, to_id, 'n:'+c.pick.id);
    if(down) c.worth=(c.worth||0)+v*got.n;
    else if(typeof WgPlayFight==='object') WgPlayFight.used(19, 1);
    M.applyGear(A);
    return true;
  },
  /** The window closed (0x5b7330): one more roll, with no value, and the theft from one that was down. */
  close(c, roll){
    if(!c || !c.pick) return;
    if(this.caught(c.C, 0, roll)) this.busted(c);
    // From a person's pockets: the faction is that person's own (73_wg_scripts.js `commitCrime`, r114 1).
    if(c.worth>0) WgMenus.theft(c.worth, '', c.pick.victim && c.pick.victim.t);
  },
};
if(typeof WgPlay==='object' && Array.isArray(WgPlay.FIDELITY)) WgPlay.FIDELITY.push(
  'Items: a potion is drunk as the NPCs drink one; an ingredient eaten gives its first effect by the game\'s roll on Alchemy, Intelligence and Luck.',
  'Pickpocketing: Activate on a person while sneaking, or on one knocked out. The roll for each stack and the one as the window closes are the game\'s; caught, everyone near knows. Nothing can be put into its pockets.');
