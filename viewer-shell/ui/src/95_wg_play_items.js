/* =====================================================================================
   Wraithguard: Play's item use and pickpocketing (PLAY_PLAN.md P3).

   - A potion clicked in the inventory is drunk as an NPC drinks one in a fight
     (92_wg_combat.js `drink`, mode 9 0x54a120: its effects on the drinker as an alchemy
     source, Invisibility ended, cs-ghidra/archive/r52_followups.md 4). One potion each click.
   - An ingredient clicked is eaten. `game_eatIngredient` 0x5d1ea8 is NOT read
     (cs-ghidra/archive/r52_rest_level.md 4.3 names it, L): the roll below is a guess after OpenMW's
     behaviour, marked on the Fidelity card and in TODO.md's Ghidra list.
   - Activate on a living NPC while sneaking opens its pockets in the Contents window.
     Each stack taken and the window's closing roll against being caught; caught, it is a
     Pickpocket crime with the victim as its witness (cs-ghidra/archive/r48_crimes.md 3, 4: the
     victim's Fight change x 4, iCrimePickPocket 25) and the window closes. The roll itself
     (0x52afd0, cs-ghidra/archive/r46_mwse.md `GUESS_RollPickpocketSuccess`) is NOT read: a guess,
     marked as the ingredient's is. What is taken is marked as stolen from the victim
     (r61_stolen_goods.md 1, H).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayItems={
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  /** A roll of 0 to 99 (the fight's, so a test can seed it). */
  r100(){ return typeof WgCombat==='object' && WgCombat.r100? WgCombat.r100() : Math.floor(Math.random()*100); },
  gmst(name, dflt){ return typeof WgPlayFight==='object' && WgPlayFight.gmst? +WgPlayFight.gmst(name, dflt) : dflt; },
  /** An actor's skill and attribute now: `statsOf` reads the player's sheet and an NPC's record alike. */
  skill(A, i){ const S=this.S(), st=S && S.statsOf? S.statsOf(A) : null; return st? +st.skill[i]||0 : 0; },
  attr(A, i){ const S=this.S(), st=S && S.statsOf? S.statsOf(A) : null; return st? +st.attr[i]||0 : 0; },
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
    this.sound('Drink');   // the load order's sound of that name (which sound the game plays is not read)
    WgMenus.encumber(A);
    return true;
  },
  /** One ingredient eaten (`game_eatIngredient` 0x5d1ea8: not read). Play's guess, after OpenMW's behaviour: only its first
   *  effect; a roll of 0 to 99 over x = (Alchemy + 0.2 Intelligence + 0.1 Luck) x the fatigue term has no effect; else
   *  y = roll / min(x, 100) x 0.25 x x gives the duration (1 for an effect with no duration) and the magnitude
   *  floor(y x (no duration? 1 : 0.05) / (0.1 x the effect's base cost)), at least 1 (1 for one with no magnitude). The
   *  ingredient is used up either way; Alchemy's use 1 on success. `roll`: for a test. Answers the effect given, or null. */
  eat(id, roll){
    const S=this.S(), A=WgMenus.player(), k=WgCopies.split(id)[0]; if(!S || !A || !(Math.abs(A.items.get(k)|0)>0)) return null;
    const r=WgMenus.item(k), ing=r.ingr; if(r.t!=='INGR') return null;
    WgCopies.take(A, k, 1, '');
    this.sound('Swallow');   // the load order's sound of that name (not read in the exe)
    if(typeof WgMagic==='object' && WgMagic.cancelInvis) WgMagic.cancelInvis(S, A, 'it eats an ingredient');
    if(typeof WgPlayLua==='object' && WgPlayLua.live && WgPlayLua.event) WgPlayLua.event({e:'consume', key:'player', id:k});
    WgMenus.encumber(A);
    const e=ing && ing[0] && +ing[0][0];
    const x=(this.skill(A, 16)+0.2*this.attr(A, 1)+0.1*this.attr(A, 7))*this.ft(A);
    const n=roll!=null? roll : this.r100();
    // No effect: Play's own words (the game's message is not read).
    if(!(e>=0) || n>x){ WgMenus.say((r.n||k)+' has no effect.'); return null; }
    const info=this.effectInfo(e)||{flags:0, base:1}, flags=info.flags|0, noDur=!!(flags&0x4), noMag=!!(flags&0x8);
    const y=n/Math.min(x, 100)*0.25*x;
    const dur=noDur? 1 : Math.trunc(y);
    const mag=noMag? 1 : Math.max(1, Math.floor((noDur? y : 0.05*y)/(0.1*(+info.base||1))));
    const fx=[e, +ing[2][0], 0, 0, dur, mag, mag, +ing[1][0]];
    WgCombat.effects(S, A, A, [fx], null, 'ingredient:'+k);
    if(typeof WgPlayFight==='object') WgPlayFight.used(16, 1);
    return fx;
  },

  /* ---- pickpocketing ------------------------------------------------------------------------- */

  /** Whether Activate on this pick is a pickpocket: the player sneaking, a living NPC (not knocked down or out) that is not
   *  in a fight. (Which of these the game asks is not read: the activation's branch into `UI_showContentsMenu` 0x5b4220.) */
  canPick(o){
    const S=this.S(), R=typeof App==='object'? App.R : null; if(!S || !o || !R || !R._sneaking) return null;
    const key=o.refKey||o.key, id=String(o.id||'').toLowerCase(), def=S.actorDefs && S.actorDefs.get(id);
    if(!def || def.tag!=='NPC_') return null;
    const V=(S.inst && S.inst.get(key) && S.actorOf(S.inst.get(key), true)) || S.actorOf({key, id}, true);
    if(!V || V.dead || V.out || +V.down>0 || V.combat) return null;
    return V;
  },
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
  /** What the victim wears or holds, which cannot be taken (a guess: not read). */
  worn(V){
    const out=new Set([...(V.equipped||[])].map(x=>String(x).toLowerCase())), f=V.fight||{};
    if(f.gear && f.gear.weapon) out.add(String(f.gear.weapon).toLowerCase());
    if(f.gear && f.gear.ammo) out.add(String(f.gear.ammo).toLowerCase());
    for(const p of f.armor||[]) if(p && p.id) out.add(String(p.id).toLowerCase());
    return out;
  },
  /** (Agility x 0.2 + Luck x 0.1 + Sneak + add) x the fatigue term. */
  term(A, add){ return ((add||0)+0.2*this.attr(A, 3)+0.1*this.attr(A, 7)+this.skill(A, 19))*this.ft(A); },
  /** Caught? Play's guess for 0x52afd0 (not read), after OpenMW's behaviour: t = 2 x the thief's term - the victim's term
   *  with 10 x fPickPocketMod x the stack's value added; under Sneak / iPickMinChance, caught when a roll of 0 to 99 is over
   *  trunc(Sneak / iPickMinChance), else when it is over trunc(min(t, iPickMaxChance)). */
  caught(V, value, roll){
    const A=WgMenus.player(), mod=this.gmst('fPickPocketMod', 0.3), lo=this.gmst('iPickMinChance', 5), hi=this.gmst('iPickMaxChance', 75);
    const t=2*this.term(A, 0)-this.term(V, 10*mod*(value||0)), floor=this.skill(A, 19)/(lo||1);
    const n=roll!=null? roll : this.r100();
    return t<floor? n>Math.trunc(floor) : n>Math.trunc(Math.min(t, hi));
  },
  /** The crime: the victim saw it (its Fight change x 4, `crimeSeen`); the window closes, nothing more is taken. */
  busted(c){
    const S=this.S(), V=c.pick.victim;
    WgMenus._cont=null; WgMenus.undialog('MenuContents');
    if(typeof WgPlayFight==='object') WgPlayFight.everyone(S);
    if(S && S.commitCrime) S.commitCrime('Pickpocket', {victim:V.t, known:true});
  },
  /** A stack moved in the pickpocket window. Taking rolls first (the stack's whole value); putting into the victim's pockets
   *  does not (a guess). A stack taken is stolen from the victim and practises Sneak (use 1, a guess at the use: 0x5b5971
   *  is in the window's code, r52_rest_level.md 4.3). */
  move(key, n, take, roll){
    const M=WgMenus, c=M._cont, A=M.player(); if(!c || !c.pick || !A) return false;
    const [id]=WgCopies.split(key);
    if(take){
      if(this.worn(c.C).has(id)) return false;
      const count=Math.min(n, Math.abs(c.C.items.get(id)|0)); if(!count) return false;
      if(this.caught(c.C, (+M.item(id).v||0)*count, roll)){ this.busted(c); return false; }
    }
    const got=take? WgCopies.take(c.C, id, n, WgCopies.split(key)[1], true) : WgCopies.take(A, id, n, WgCopies.split(key)[1]);
    if(!got.n) return false;
    const [to_id, each]=take? M.stack(id) : [id, 1];
    WgCopies.give(take? A : c.C, to_id, got.n*each, got.ds);
    if(take){
      if(typeof WgPlayFight==='object' && WgPlayFight.markStolen) WgPlayFight.markStolen(A, to_id, 'n:'+c.pick.id);
      if(typeof WgPlayFight==='object') WgPlayFight.used(19, 1);
    }
    M.applyGear(A);
    return true;
  },
  /** The window closed: one more roll, with no value (a guess, as `caught`). */
  close(c, roll){
    if(!c || !c.pick) return;
    if(this.caught(c.C, 0, roll)) this.busted(c);
  },
};
if(typeof WgPlay==='object' && Array.isArray(WgPlay.FIDELITY)) WgPlay.FIDELITY.push(
  'Items: a potion is drunk as the NPCs drink one. Eating an ingredient (its first effect, the roll on Alchemy, Intelligence and Luck) is a guess after OpenMW: the game\'s own routine is not read yet.',
  'Pickpocketing: Activate on a person while sneaking. The roll for each stack and the one as the window closes are a guess after OpenMW (fPickPocketMod, iPickMinChance, iPickMaxChance; the game\'s own is not read yet), as are hiding what the victim wears and putting things into its pockets with no roll. Caught, it is the game\'s Pickpocket crime with the victim as its witness.');
