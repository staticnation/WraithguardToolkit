/* =====================================================================================
   Wraithguard: Play's player in a fight (PLAY_PLAN.md P3).

   The player is the Scripts' actor `player` (73_wg_scripts.js) and fights by the very
   functions the NPCs fight by (92_wg_combat.js `hitChance`, `blockChance`, `damage`,
   `resolve`, `shoot`, `tick`): this file only gives it a sheet, skills and gear, reads the
   keys, picks the target under the view, and adds what the game does for the player alone:
   - Ready Weapon draws and sheathes; Use held winds the swing or the bow, its release
     strikes. The attack's direction is the movement held (`playerGameInputHandler`
     0x569bf1): forward or back thrusts, left or right slashes, else chops. Its strength
     is the time held over the wind-up's length, at most 1 (`attackMeleeSwing` 0x541530);
   - the target: the nearest actor in reach, within fCombatAngleXY of the view across and
     fCombatAngleZ up and down, in sight (0x554960, 0x554f20);
   - the critical strike (x fCombatCriticalStrikeMult) on one with no alert who fails to
     notice the player (`combatWeaponStrike` 0x556f40); an arrow at such a one is rolled
     without evasion and does the knocked down's multiplier (0x573860);
   - the difficulty, on physical blows by or at the player (`applyHealthDamage` 0x557cf0);
   - death: a panel to start again.
   - magic: Ready Magic, the spell or item picked in the magic window, Use casts it by the NPCs' own cost,
     chance and effects (`castStart`, `castRoll`): a Touch spell on the one under the view, a Target spell's bolt where
     the view looks;
   The swing's, the draw's and the cast's times are the first-person animation's text keys (`ANIM`, `hear`).

   Facts come from the game's binary notes. Copyright (c) 2026 StaticNation, GPL-2.0 as
   part of this page.
   ===================================================================================== */

const WgPlayFight={
  SHARE:[0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1],   // armor slots' shares (helmet ... shield), as `armorRating`
  held:new Set(),       // the movement actions held
  _kd:null, _paused:false, _panel:null, _box:null, _list:null, _listSig:'', _hp:null, _everyone:'',

  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  player(){ const S=this.S(); return S && S.actors? S.actors.get('player')||null : null; },

  /* ---- the sheet, the skills, what is equipped --------------------------------------------- */

  /** A new character (95_wg_play.js `spawn`): its 27 skills, the form's three over 30. */
  spawned(A, plan){
    if(!A) return;
    // A save's 27 skills when the plan has them (`spawn` set them), else 30 with the form's three.
    let sk=plan && plan.pcSkills && A.pcSkills;
    if(!sk){
      sk=new Array(27).fill(30); const s=(plan && plan.skills)||{};
      if(s.athletics!=null) sk[8]=+s.athletics||0;
      if(s.sneak!=null) sk[19]=+s.sneak||0;
      if(s.acrobatics!=null) sk[20]=+s.acrobatics||0;
    }
    A.pcSkills=sk; A.skillXp=new Array(27).fill(0); A.attrCount=new Array(8).fill(0); A.specCount=[0, 0, 0]; A.levelProgress=0; A.stat=null; A.dots=[]; A.out=false; A.down=0; A.combat=null; A.enemies=[]; A.equipped=A.equipped||new Set();
    A._cb=null; A._gearSig=null; A._spare=new Map(); A._confData=null; A._cond=new Map(); A._asked=new Set(); A._defs=new Map(); A._formGear=false; A._charge=new Map(); A._constSig=null; A._held1=null; A._wear=null; A._enchDid=null; A._enchOn=false; A._illDid=null; A._illSig=null; A._numbersHold=false; A._stolen=new Map(); A._confiscated=null;
    this._hp=null; this.closePanel();
    // The sheet's arrays are the scripts' from here: a Set or Mod before the first frame is kept.
    if(A.attr && this.S()) this.sheet(this.S(), A);
  },
  /** The player's actor as the fight reads it: the attributes and skills as its sheet (the very arrays, so a script's
   *  SetStrength or a level gained shows), its Strength and inventory for the burden. */
  sheet(S, A){
    if(!A.attr) return false;
    // Skills made elsewhere first (the talk window's) do not skip the rest of the setup.
    if(!A.pcSkills || !A._defs){ const had=A.pcSkills; this.spawned(A, null); if(had) A.pcSkills=had; }
    const f=A.fight||(A.fight={});
    if(!f.sheet || f.sheet.attrs!==A.attr) f.sheet={attrs:A.attr, creature:false, combat:0, attacks:[]};
    f.skills=A.pcSkills;
    if(!A.stat || A.stat.attr!==A.attr || A.stat.skill!==A.pcSkills) A.stat={attr:A.attr, skill:A.pcSkills, guessAttr:false, guessSkill:false};
    if(!A.items) A.items=new Map();
    const m=A.move||(A.move={});
    m.strength=+A.attr[0]||0; m.items=A.items;
    if(!m.itemWeight) m.itemWeight=id=>S.itemWeights.get(String(id).toLowerCase())||0;
    return true;
  },
  /** The start form's "Equipped" ids, once: carried (one of each, 20 of ammunition) and worn. */
  formGear(A){
    if(A._formGear) return;
    A._formGear=true;
    // The start form's spells are the character's (as AddSpell's: the magic window lists them).
    const F=typeof WgPlay==='object' && WgPlay.session && WgPlay.session.form;
    for(const k of String((F && F.spells)||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)) (A.spells||(A.spells=new Set())).add(k);
    const P=typeof WgPlay==='object' && WgPlay.session, text=(P && P.form && P.form.gear)||'';
    for(const id of String(text).split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)){
      if(!A.items.has(id)) A.items.set(id, /arrow|bolt|dart|star|knife/.test(id)? 20 : 1);
      (A.equipped||(A.equipped=new Set())).add(id);
    }
  },
  /** Every spell id the player has: the start form's, AddSpell's and a save's (`A.spells`), what its actor lists. */
  spellIds(A){
    const P=typeof WgPlay==='object' && WgPlay.session, text=(P && P.form && P.form.spells)||'';
    return [...new Set([...String(text).split(','), ...(A.spells||[]), ...((A.fight && A.fight.spells)||[])].map(x=>String(x).trim().toLowerCase()).filter(Boolean))];
  },
  /** Those it can cast: spells (type 0) and powers (5) the load order has. */
  spells(S, A){ return this.spellIds(A).filter(k=>{ const d=S.spellDefs.get(k); return d && (d.kind===0 || d.kind===5); }); },
  /** What the items the player carries are (weapon numbers, weights, armor) and its spells, asked of the program once each. */
  async learn(S, A){
    const ids=[...new Set([...(A.items||new Map()).keys(), ...(A.equipped||[]), ...this.spellIds(A)])].filter(k=>!A._asked.has(k));
    if(!ids.length || A._learning || typeof Engine!=='object') return false;
    A._learning=true;
    for(const k of ids) A._asked.add(k);
    try{
      const tb=unpackTables(await Engine.bytes('scene_scripts', {ids}));
      this.take(S, A, tb);
    }catch(_){ for(const k of ids) A._asked.delete(k); }
    A._learning=false;
    return true;
  },
  /** `scene_scripts`' tables for items (`item_defs`, `item_rules`, `weapons`) into the Scripts and the player. */
  take(S, A, tb){
    if((tb.spells || tb.item_ench) && S.readScene){
      const got=S.readScene(tb);
      for(const m of ['spellDefs', 'mgefInfo', 'spellBolts', 'spellEffects', 'spellFx', 'itemEnch']) for(const [k, x] of Object.entries(got[m]||{})) S[m].set(m==='mgefInfo'? +k : k, x);
    }
    for(const r of tb.weapons||[]) if(!S.weapons.has(r[0])) S.weapons.set(r[0], {kind:r[1], attack:r.slice(2, 8), speed:+r[8]||1, reach:+r[9]||1, weight:+r[10]||0, health:r[11]|0, enchant:!!+r[12], ignores:!!+r[13]});
    const [base, bare]=(tb.item_rules && tb.item_rules[0])||[30, 0.0065];
    A._rules={base:+base||30, bare:+bare||0};
    for(const [id, weight, slot, skill, rating, health] of tb.item_defs||[]){
      A._defs.set(id, {weight:+weight||0, slot:slot|0, skill:skill|0, rating:+rating||0, health:health|0});
      if(+weight>0) S.itemWeights.set(id, +weight);
    }
    A._gearSig=null;
  },
  /** The gear the fight reads, from what is equipped: the weapon, its ammunition, the armor's rating against the player's
   *  skills (as the game rates a piece: rating x its class's skill / iBaseArmorSkill; a bare slot Unarmored squared x the
   *  two fUnarmoredBase). A weapon's and a piece's condition is kept while it is put away. */
  gear(S, A){
    const eq=[...(A.equipped||[])].sort(), sk=A.pcSkills, idle=this.idle(A);
    const sig=eq.join('|')+'/'+[2, 3, 17, 21].map(i=>sk[i]).join(',')+'/'+A._defs.size+'/'+S.weapons.size+'/'+(A.spells? A.spells.size : 0)+'/'+(idle? idle.size : 0)+(typeof WgMenus==='object' && WgMenus.D? '+' : '');
    if(sig===A._gearSig) return A.fight.gear;
    A._gearSig=sig;
    this.constants(S, A);
    const W=S.weapons, kind=k=>W.get(k).kind, ammo=k=>kind(k)===12 || kind(k)===13;
    const hand=eq.find(k=>W.has(k) && !ammo(k))||'';
    // A bow takes arrows (12), a crossbow bolts (13).
    const takes=hand && kind(hand)===9? 12 : hand && kind(hand)===10? 13 : 0;
    const quiver=hand && kind(hand)===11? hand : eq.find(k=>W.has(k) && (takes? kind(k)===takes : ammo(k)))||'';
    const rules=A._rules||{base:30, bare:0.0065}, old=A.fight.gear, pieces=[];
    if(old && old.weapon && old.cond!=null) A._cond.set(old.weapon, old.cond);
    for(const p of A.fight.armor||[]) if(p.id && p.cond!=null) A._cond.set(p.id, p.cond);
    for(const id of eq){
      const d=A._defs.get(id); if(!d || d.slot<0 || pieces.some(p=>p.slot===d.slot)) continue;
      const rating=this.pieceRating(d.rating, d.skill, sk[d.skill], rules.base);
      pieces.push({id, slot:d.slot, rating, health:d.health, cond:A._cond.has(id)? A._cond.get(id) : d.health});
    }
    let ar=0;
    A.fight.armor=pieces.filter(p=>p.cond>0 || !p.health);
    if(A.fight.armor.length){
      const bare=(+sk[17]||0)**2*rules.bare;
      for(let i=0;i<9;i++){ const p=A.fight.armor.find(x=>x.slot===i); ar+=this.SHARE[i]*(p? p.rating : bare); }
    }
    A.fight.gear={weapon:hand, ar, shield:A.fight.armor.some(p=>p.slot===8), ammo:quiver, ammoCount:quiver? (A.items.get(quiver)|0) : 0,
      cond:hand && A._cond.has(hand)? A._cond.get(hand) : null};
    return A.fight.gear;
  },
  /** A piece's rating for this wearer (`calcItemARWithNPCBase` 0x4a0fd0): its own x the skill of its weight class /
   *  iBaseArmorSkill; a weightless one's (class -1) its own, unscaled. */
  pieceRating(rating, skill, value, base){ return skill<0? rating : rating*(+value||0)/base; },
  /** The armor rating for the menus, the one a blow meets (92_wg_combat.js `armorRating`: condition and the Shield effect
   *  counted), or null before the player's sheet is made. `defs`: [id, `item_defs` row] from the menus' records, for
   *  pieces the program has not been asked about yet. */
  armorNow(S, A, defs){
    if(!S || !A || !A.pcSkills || !A._defs || !A._cond || !A.fight || typeof WgCombat!=='object') return null;
    for(const [id, d] of defs) if(!A._defs.has(id)) A._defs.set(id, d);
    this.gear(S, A);
    return {pieces:A.fight.armor||[], ar:WgCombat.armorRating(A)};
  },
  /** The player's constant effects, from the records the menus read: the effect slots, elemental shields, Reflect and
   *  Spell Absorption of its abilities, afflictions and curses (an ability's and a curse's attribute and skill effects are
   *  in its numbers already; a disease's and a blight's go on with `illApply`), and every effect of what it
   *  wears with a constant enchantment, off and on again as that changes (92_wg_combat.js `enchApply`). A save's numbers
   *  hold what was worn then: that is only counted, to be taken back. A blight a storm gave that nothing started
   *  (`idle`) is left out: it is in the list with no effect. */
  constants(S, A){
    const M=typeof WgMenus==='object'? WgMenus : null, C=WgCombat, f=A.fight; if(!M || !M.D || !f) return;
    const worn=[...(A.equipped||[])].map(id=>{ const r=this.itemRec(id), en=r && r.ench && M.rec('ench', r.ench); return en && en.type===3? id : null; }).filter(Boolean).sort();
    const own=this.started(A, this.spellIds(A).filter(k=>{ const sp=M.rec('spells', k); return sp && sp.type>=1 && sp.type<=4; })).sort();
    const sig=worn.join('|')+'/'+own.join('|');
    if(A._constSig===sig) return;
    A._constSig=sig;
    // Its diseases' and blights' Fortify and Drain Attribute and Skill, on its numbers while it carries them (`illApply`).
    this.illApply(S, A, own.filter(k=>{ const t=M.rec('spells', k).type; return t===2 || t===3; }));
    // Damage Attribute and Skill of any of them, which wear a number down while it lasts (`wearStep`).
    this.wearing(S, A, own.map(k=>[k, M.rec('spells', k).fx||[]]).concat(worn.map(id=>['en:'+id, M.rec('ench', this.itemRec(id).ench).fx||[]])));
    if(A._enchDid) C.enchApply(S, A, false);
    // Every effect slot, as commands.rs `resist_slot` has them for NPCs: the resistances, and Fortify Attack 0, Sanctuary
    // 1, Chameleon 11, Levitate 17, Blind 21, Paralyze 22, Invisibility 23; and Water Breathing 13 (an Argonian's ability,
    // a worn ring's: the breath under water, 71_wg_walk.js `breathe`), 1 whatever its magnitude, as a NoMagnitude
    // effect's counter takes (93_wg_magic.js `NOMAG`).
    const OTHER=C.SLOT_OTHER;
    const slots=(list)=>{ const out=new Array(24).fill(0); for(const e of list){ const r=OTHER[e[0]]!=null? [OTHER[e[0]], 1] : C.resistOf(e[0]); if(r) out[r[0]]+=r[1]*(e[0]===0? 1 : (+e[6]||0)); } return out; };
    // [effect, skill, attribute, range, area, duration, least, most]; the magnitude in force (`held`) stands in the least's place.
    const inForce=(src, fx)=>fx.map((e, i)=>{ const x=e.slice(); x[6]=this.held1(A, src, i, e); x.lo=+e[6]||0; x.hi=+e[7]||0; return x; });
    const mine=own.flatMap(k=>inForce(k, M.rec('spells', k).fx||[])), on=worn.flatMap(id=>inForce('en:'+id, M.rec('ench', this.itemRec(id).ench).fx||[]));
    for(const k of [...(A._held1||new Map()).keys()]) if(![...own, ...worn.map(id=>'en:'+id)].includes(k.slice(0, k.lastIndexOf('#')))) A._held1.delete(k);
    f.resist=slots(mine); f.resistEn=slots(on);
    // Sun Damage (135) from its own abilities, diseases and curses (a vampire's) and worn constant enchantments, as health a
    // second by the sun (92_wg_combat.js `dotsFrame`, cs-ghidra/archive/r52_magic.md), rolled again each frame.
    f.sunRolls=mine.concat(on).filter(e=>e[0]===135).map(e=>[e.lo, Math.max(e.lo, e.hi)]);
    f.sunDamage=f.sunRolls.reduce((n, x)=>n+x[0], 0);
    f.shields=mine.map(e=>[e[0], e[6], false]).concat(on.map(e=>[e[0], e[6], true])).filter(s=>(s[0]>=4 && s[0]<=6) || s[0]===67 || s[0]===68);
    f.enchFx=on.map(e=>[e[0], e[2], e[1], +e[6]||0]);
    A._enchOn=true;
    if(A._numbersHold){
      A._numbersHold=false;
      A._enchDid=f.enchFx.filter(e=>e[0]===79 || e[0]===17 || e[0]===83 || e[0]===21).map(([e, attr, skill, m])=>e===79 || e===17? ['attr', attr, e===79? m : -m] : ['skill', skill, e===83? m : -m]);
      const held=A._enchDid, rest=f.enchFx.filter(e=>![79, 17, 83, 21, 80, 81, 82, 18, 19, 20].includes(e[0])), all=f.enchFx;
      f.enchFx=rest; C.enchApply(S, A, true); A._enchDid=held.concat(A._enchDid); f.enchFx=all;
    }else C.enchApply(S, A, true);
  },
  /** The diseases and blights the player carries on its attributes and skills (Static 2026-12-25): their Fortify (79, 83)
   *  and Drain (17, 21) Attribute and Skill go on its numbers as an ability's do, so they show on the stats window and in
   *  every roll, and come off exactly as they went on when it is cured (what a Drain could not take below 0 is not given
   *  back). The list is put on again whenever it changes (`constants`). A save's numbers hold them already
   *  (`_numbersHold`): then they are only counted, to be taken back. Damage Attribute and Skill (22, 26) are `wearing`'s. */
  ILL_FX:{79:['attr', 1], 17:['attr', -1], 83:['skill', 1], 21:['skill', -1]},
  illApply(S, A, ids){
    const M=typeof WgMenus==='object'? WgMenus : null; if(!M || !S || !S.famSet) return;
    const sig=ids.slice().sort().join('|');
    if(A._illSig===sig && A._illDid) return;
    A._illSig=sig;
    for(const [kind, i, d] of A._illDid||[]) S.famSet({kind, i, op:'mod'}, A.t, -d);
    const did=A._illDid=[], hold=!!A._numbersHold;
    for(const k of ids) for(const [n, e] of ((M.rec('spells', k)||{}).fx||[]).entries()){
      const f=this.ILL_FX[e[0]], m=f? this.held1(A, k, n, e) : 0; if(!f || !(m>0)) continue;
      const i=f[0]==='attr'? +e[2] : +e[1]; if(!(i>=0 && i<(f[0]==='attr'? 8 : 27))) continue;
      if(hold){ did.push([f[0], i, f[1]*m]); continue; }
      const arr=f[0]==='attr'? S.statsOf(A).attr : S.statsOf(A).skill, was=+arr[i]||0;
      S.famSet({kind:f[0], i, op:'mod', floor:f[1]>0}, A.t, f[1]*m);   // a Drain has no floor (cs-ghidra/archive/r73_reading_list.md)
      did.push([f[0], i, (+arr[i]||0)-was]);
    }
  },
  /* ---- a blight storm's disease (`WeatherBlight::simulate` 0x44efb0, cs-ghidra/sky_weather_and_render.md 12.6) ---- */

  DISEASE_CHANCE:0.05,  // `[Weather Blight] Disease Chance`'s code default (read at 0x44ee14; the retail ini has .10)
  /** Each frame of Play outdoors while Blight is one of the weathers (its weight w, current or coming): a roll of 0 to 1 at
   *  or under w x Disease Chance x the frame's seconds adds a random one of the load order's blights (`blightList`) to the
   *  player's own spells, with no resistance asked, no message and no cast (r73_reading_list §6.1). Nothing starts its
   *  effects (r75_play_plan_and_open_rows §6.1: the one starter, 0x52c9b0, runs for the player only at the starting cell,
   *  the birthsign window and a quick start, never at a load), so it is marked (`_blightIdle`, kept in Play's saves with
   *  the actor) and `constants` leaves it out: GetSpell and GetBlightDisease see it, a cure takes it, the numbers do not
   *  change. The Code Patch's fix 72 jumps over the roll. */
  blightStep(S, A, dt){
    if(!(dt>0) || !A || A.dead || (typeof WgCodePatch==='object' && WgCodePatch.on(72))) return;
    const K=typeof Sky==='object' && Sky? Sky : null; if(!K || typeof K.mix!=='function') return;
    // Outdoors, or a room that behaves like it: the weather's per-frame step tests the cell (sky_weather_and_render.md 2.1).
    if(typeof WgAI==='object' && WgAI.weatherHere && !WgAI.weatherHere()) return;
    const w=(K.mix().find(x=>x[0]==='Blight')||[0, 0])[1]; if(!(w>0)) return;
    const chance=typeof K.rec==='function'? K.rec('Blight', 'diseaseChance', this.DISEASE_CHANCE) : this.DISEASE_CHANCE;
    if(!(WgCombat.rng()<=w*chance*dt)) return;
    const list=this.blightList(); if(!list.length) return;
    const k=list[Math.min(list.length-1, Math.floor(WgCombat.rng()*list.length))];
    // One it has already stays as it is (TODO.md "Blight storm disease": a guess that the add refuses a spell in the list).
    if(this.spellIds(A).includes(k)) return;
    (A.spells||(A.spells=new Set())).add(k);
    (A._blightIdle||(A._blightIdle=new Set())).add(k);
  },
  /** The storm's list (gathered at 0x4415e0): every SPEL of type 2 with no Corprus effect (132), in the order the menus'
   *  records hold them. */
  _blights:null,
  blightList(){
    const M=typeof WgMenus==='object'? WgMenus : null, D=M && M.D; if(!D || !D.spells) return [];
    if(this._blights && this._blights.D===D) return this._blights.list;
    const list=Object.entries(D.spells).filter(([, sp])=>sp && sp.type===2 && !(sp.fx||[]).some(e=>+e[0]===132)).map(([k])=>String(k).toLowerCase());
    this._blights={D, list};
    return list;
  },
  /** The storm's blights the player still carries with nothing started, or null: a cure (93_wg_magic.js `removeType`) or
   *  RemoveSpell takes one out of `A.spells`, and its mark goes with it. */
  idle(A){
    const s=A && A._blightIdle; if(!s || !s.size) return null;
    for(const k of [...s]) if(!(A.spells && A.spells.has(k))) s.delete(k);
    return s.size? s : null;
  },
  /** `ids` less the storm's blights with nothing started: the spells whose effects are in force. */
  started(A, ids){ const s=this.idle(A); return s? ids.filter(k=>!s.has(String(k).toLowerCase())) : ids; },
  /** The same spell given another way (AddSpell, a Lua mod's add): that path starts it as usual, so the mark goes and
   *  `constants` puts its effects on (TODO.md "Blight storm disease"). */
  startIll(A, k){ const s=A && A._blightIdle; if(s && s.delete(String(k).toLowerCase())) A._gearSig=null; },
  /** The magnitude of constant effect number `i` of `src` (a spell's id, or `en:` and an item's): rolled once as it starts and
   *  held while it lasts, as the game's effects with the AppliedOnce flag are (`spellEffectEvent` 0x518460, magic.md 5.2).
   *  A new start (`constants` drops the rolls of what is gone) rolls again. */
  held1(A, src, i, e){
    const m=A._held1||(A._held1=new Map()), k=src+'#'+i, lo=+e[6]||0, hi=Math.max(lo, +e[7]||0);
    if(!m.has(k)) m.set(k, hi>lo && typeof WgCombat==='object' && WgCombat.roll? WgCombat.roll(lo, hi) : lo);
    return m.get(k);
  },
  /** The constant Damage Attribute and Skill (22, 26) in force: `list` [source, its effects]. They have no AppliedOnce flag
   *  (0x460040, 0x460240, flags 0x1d2 and 0x1d1): one with no duration takes one whole roll as it starts, then each takes a
   *  new roll x the frame's seconds off the number as long as it lasts (`wearStep`), never under 0. A cure stops it and
   *  gives nothing back. A save's numbers have had their first roll (`_numbersHold`). */
  WEAR_FX:{22:'attr', 26:'skill'},
  wearing(S, A, list){
    const had=new Set((A._wear||[]).map(x=>x.k)), now=[];
    for(const [src, fx] of list) for(const [n, e] of fx.entries()){
      const kind=this.WEAR_FX[e[0]]; if(!kind) continue;
      const i=kind==='attr'? +e[2] : +e[1]; if(!(i>=0 && i<(kind==='attr'? 8 : 27))) continue;
      const x={k:src+'#'+n, kind, i, lo:+e[6]||0, hi:Math.max(+e[6]||0, +e[7]||0)}; now.push(x);
      if(!had.has(x.k) && !A._numbersHold && !(+e[5]>0) && S.famSet) WgCombat.wearOn(S, A, {wear:{kind, i}, sign:-1}, WgCombat.roll(x.lo, x.hi));
    }
    A._wear=now;
  },
  wearStep(S, A, dt){
    if(!A._wear || !A._wear.length || !(dt>0) || A.dead || !S.famSet) return;
    // What it takes is kept as damage, so a Restore can give it back (92_wg_combat.js `wearOn`, r125 1).
    for(const x of A._wear){ const v=WgCombat.roll(x.lo, x.hi)*dt; if(v>=0.001) WgCombat.wearOn(S, A, {wear:{kind:x.kind, i:x.i}, sign:-1}, v); }
  },
  state(A){ return A._cb||(A._cb={timer:0, th:0, swing:null, drawn:false, draw:null, mode:null, strafe:0}); },

  /* ---- ready, use -------------------------------------------------------------------------- */

  /** Why the player cannot act now, or '' when it can: what a script turned off (`what`: 'fighting' for a weapon, 'magic' for
   *  a spell, each on its own, `playerGameInputHandler` 0x568910; DisablePlayerControls stops both), a menu, death or a fall. */
  refusal(A, what){
    if(!A) return 'there is no player yet';
    const C=typeof WgChargen==='object'? WgChargen : null, S=this.S();
    if(S && S.controlsOff) return 'a script has turned the controls off (DisablePlayerControls)';
    if(C && C.blocked(what||'fighting')) return what==='magic'? 'a script has turned magic off (DisablePlayerMagic)' : 'a script has turned fighting off (DisablePlayerFighting)';
    if(A.dead) return 'the player is dead';
    if(A.out || A.down>0) return 'the player is knocked down';
    if(typeof WgTalk==='object' && WgTalk.open) return 'the dialogue window is open';
    if(typeof WgMenus==='object' && WgMenus.holds && WgMenus.holds()) return 'a menu is open';
    if(typeof WgVideo==='object' && WgVideo.covers && WgVideo.covers()) return 'a video plays';
    return '';
  },
  /** Whether the player can act (`refusal`). */
  free(A, what){ return !this.refusal(A, what); },
  /** A Ready key that did nothing: the game says nothing on the screen, so the reason goes to the Log. False. */
  refused(key, why){ if(typeof WgLog==='object') WgLog.add('Play: '+key+' did nothing: '+why, 'info'); return false; },
  /** The first-person animation: its text keys time the player's draws, swings and casts, and its `Sound:` keys are
   *  heard as they pass. */
  ANIM:'xbase_anim.1st.nif',
  /** Its sound keys of `group` up to `to` seconds from the group's start, each once (`o.heard`: how far it got). */
  hear(S, o, group, to){
    const l=S.groupsKnown && S.groupsKnown(this.ANIM), want=String(group||'').toLowerCase();
    const g=l && l.find(x=>String(x[0]).toLowerCase()===want); if(!g) return;
    const from=o.heard==null? -1 : o.heard;
    // A key's own volume is stored but not used; its pitch is (0x46f4e0, 0x492b20; cs-ghidra/archive/r113_combat_magic_sound_animation.md 4).
    for(const k of g[4]||[]) if(k[1]==='sound' && k[0]>from && k[0]<=to+1e-9) S.sound(k[2], 1, null, k[4]);
    if(to>from) o.heard=to;
  },
  /** Ready Weapon: draws (the weapon group's Equip Start to Stop) or puts away. */
  toggle(){
    const S=this.S(), A=this.player(), no=S? this.refusal(A, 'fighting') : 'the Scripts are not there';
    if(no) return this.refused('Ready Weapon', no);
    if(!this.sheet(S, A)) return this.refused('Ready Weapon', 'the player has no attributes yet');
    this.gear(S, A);
    const st=this.state(A);
    if(st.swing || st.draw || st.cast || st.away>0) return this.refused('Ready Weapon', st.swing? 'a swing is under way' : st.cast? 'a spell is being cast' : st.draw? 'the weapon is being drawn' : 'the weapon is being put away');
    if(st.drawn){
      st.drawn=false; st.away=0.5;
      // The weapon group's Unequip Start to Stop, the thing out of the hand at its Detach (r39.md 4).
      const K=typeof WgAnimPool==='object'? WgAnimPool.keys(this.ANIM, this.tool(A)? 'PickProbe' : WgCombat.stance(A).group) : null, k=n=>K && K.has(n)? K.get(n) : null;
      const from=k('unequip start'), to=k('unequip stop');
      if(from!=null && to>from){ st.sheathe={g:this.tool(A)? 'PickProbe' : WgCombat.stance(A).group, t:0, start:from, detach:k('unequip detach') ?? to, stop:to, keyed:true}; st.away=to-from; }
      // Put away: the thing's Down sound at the key press.
      if(!this.toolSound(A, false)) WgCombat.handled(S, A, WgCombat.weapon(A), false);
      return true;
    }
    st.magic=false;
    this.toolSound(A, true);   // a lockpick or probe is to hand at once
    WgCombat.drawStart(S, A);
    // Fists, a lockpick and a probe have an Equip stretch of their own, with nothing to attach.
    if(!st.draw && typeof WgAnimPool==='object'){
      const g=this.tool(A)? 'PickProbe' : 'HandToHand', K=WgAnimPool.keys(this.ANIM, g), a=K && K.get('equip start'), b=K && K.get('equip stop');
      if(b>a){ st.drawn=false; st.draw={g, t:0, start:a, attach:a, stop:b, keyed:true}; }
    }
    return true;
  },
  /** The readied lockpick's or probe's sound; false with none readied. */
  toolSound(A, up){
    const t=this.tool(A); if(!t) return false;
    this.sound('Item '+(t.r.t==='PROB'? 'Probe' : 'Lockpick')+(up? ' Up' : ' Down'));
    return true;
  },
  /** Ready Magic: the chosen spell to hand, or put away; a drawn weapon is put away first. */
  toggleMagic(){
    const S=this.S(), A=this.player(), no=S? this.refusal(A, 'magic') : 'the Scripts are not there';
    if(no) return this.refused('Ready Magic', no);
    if(!this.sheet(S, A)) return this.refused('Ready Magic', 'the player has no attributes yet');
    const st=this.state(A);
    if(st.swing || st.cast) return this.refused('Ready Magic', st.swing? 'a swing is under way' : 'a spell is being cast');
    if(st.magic){ st.magic=false; return true; }
    const list=this.castables(S, A);
    // As the game: a werewolf is told, no magic to hand is not (0x568910).
    if(typeof WgAI==='object' && WgAI.playerWerewolf){ this.say(this.gmst('sWerewolfRefusal', 'A werewolf cannot do that.')); return false; }
    if(!list.length) return this.refused('Ready Magic', 'the player has no spell, power or enchanted item to cast');
    // The one chosen in the magic window, else the last one to hand, else the first.
    const m=A.readyMagic, want=m? (m.kind==='item'? 'item:' : '')+m.id : A.readySpell||'', cur=this.inHand(st);
    this.ready(S, A, list.includes(want)? want : list.includes(cur)? cur : list[0]);
    st.magic=true; st.drawn=false; st.draw=null;
    return true;
  },
  /** What Ready Magic can have to hand: the spells and powers, then 'item:' + each carried item whose enchantment casts
   *  once or when used (92_wg_combat.js `enchOf`). */
  castables(S, A){
    const items=[...(A.items||new Map())].filter(([id, n])=>{ const x=n && WgCombat.enchOf(S, id); return x && (x.sp.type===0 || x.sp.type===2); });
    return this.spells(S, A).concat(items.map(([id])=>'item:'+id).sort());
  },
  inHand(st){ return st.item? 'item:'+st.item : st.spell||''; },
  /** One of `castables` to hand: a spell, or an item, which is put on first (a scroll is not worn: 0x5e2060). */
  ready(S, A, entry){
    const st=this.state(A);
    if(!entry.startsWith('item:')){ st.item=null; st.spell=entry; A.readySpell=entry; A.readyMagic={kind:'spell', id:entry}; return true; }
    const id=entry.slice(5), x=WgCombat.enchOf(S, id), M=typeof WgMenus==='object'? WgMenus : null;
    if(!x) return false;
    st.item=id; st.spell=x.k; A.readySpell=null; A.readyMagic={kind:'item', id};
    if(M && M.slotOf && M.slotOf(M.item(id)) && !(A.equipped && A.equipped.has(id))) M.equip(id);
    return true;
  },
  /** The nth spell of the list (a click on it; the quick keys are the player's own now, 95_wg_play_quick.js). */
  pick(n){
    const S=this.S(), A=this.player(), st=A && A._cb; if(!S || !st || !st.magic || st.cast || !this.free(A, 'magic')) return false;
    const k=this.castables(S, A)[n]; if(!k) return false;
    return this.ready(S, A, k);
  },
  /** The magic window's choice (95_wg_play_menus.js `selectMagic`): a spell or an enchanted item to hand. */
  selectSpell(A, ready){
    const S=this.S(); if(!S || !A || !ready || this.state(A).cast) return false;
    return this.ready(S, A, (ready.kind==='item'? 'item:' : '')+ready.id);
  },
  /** Use with an enchanted item readied (`playerGameInputHandler` 0x568910, `process` 0x514380; cs-ghidra/archive/r60_enchanted_items.md
   *  1): it ends Invisibility, the charge is paid and it casts at once, with no roll, magicka or fatigue; the cast
   *  animation plays on. One that casts once is used up and no longer readied. */
  useItem(S, A, st){
    const C=WgCombat, id=st.item, x=C.enchOf(S, id);
    if(!x || !(Math.abs(A.items.get(id)|0)>0)){ this.unready(A); return true; }
    if(typeof WgMagic==='object') WgMagic.cancelInvis(S, A, 'it uses an enchanted item');
    const range=C.spellRange(x.k), paid=C.payCharge(S, A, id, x.sp);
    st.cast={k:x.k, t:0, range:['self', 'touch', 'target'][range]||'self', released:true};
    st.cast.T=C.castTimes(A, st.cast.range);
    if(!paid) return true;
    this.landCast(S, A, x.k, ()=>{ C.castLands(S, A, this._near, this._far, x.k); return true; });
    if(x.sp.type===0){
      const n=Math.abs(A.items.get(id)|0)-1;
      if(n>0) A.items.set(id, n); else{ A.items.delete(id); if(A.equipped) A.equipped.delete(id); A._gearSig=null; }
      this.unready(A);
    }
    return true;
  },
  /** Nothing readied any more, the magic hand down. */
  unready(A){ const st=this.state(A); st.item=null; st.spell=''; st.magic=false; A.readyMagic=null; A.readySpell=null; },
  /** A cast's release: whom a Touch effect reaches, where a Target one flies (as the view looks: aimed at a point far
   *  along it, at the height `launchBolt` adds back), then `go`, and the door or container under the view. */
  landCast(S, A, k, go){
    const C=WgCombat, range=C.spellRange(k);
    // Touch reaches as far as the readied weapon, a ranged one with no first limit (`touchReach`, cs-ghidra/archive/r77_open_rows.md 1).
    let near=range? this.aimed(S, A, range===1? C.touchReach(A) : 4096, range===1) : null;
    // Touch has a second limit: the two positions no farther apart than iMaxActivateDist or the caster's width
    // (0x5147d5; cs-ghidra/archive/r58_open.md 24).
    if(range===1 && near){ const a=S.posOf(A.t), b=S.posOf(near.t), most=Math.max((typeof WgPlay==='object' && WgPlay.reach) || 192, 2*C.BODY);
      if(Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2])>most) near=null; }
    const R=App.R, l=R.cameraLook(), p=S.posOf(A.t), H=(S.BOLT_BODY && S.BOLT_BODY.h)||128;
    const at=[p[0]+l[0]*4096, p[1]+l[1]*4096, p[2]+0.7*H+l[2]*4096-H/2];
    this.everyone(S);
    this._near=near? near : null; this._far={key:'wg:aim', id:'the view', base:{pos:at, rot:[0, 0, 0]}};
    if(!go()) return false;
    if(!(range===1 && near)) this.openAt(S, A, k);   // Touch that found an actor does not go to what is under the crosshair
    return true;
  },
  /** The game's hour count (`getSimulationTimestamp` 0x411000). */
  hours(S){
    const t=S.state||{}, h=S.global? S.global('gamehour') : null;
    return ((+t.year||0)*365+([0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][t.month|0]||0)+(+t.day||0))*24+((h && +h.v)||0);
  },
  /** Use with a spell readied: the cast begins, its magicka and fatigue paid (`castStart`). A power costs no magicka and
   *  comes back 24 game hours after it was cast. */
  cast(){
    const S=this.S(), A=this.player(), C=WgCombat; if(!S || !this.free(A, 'magic') || !this.sheet(S, A)) return false;
    const st=this.state(A), k=st.spell, sp=S.spellDefs.get(k);
    if(!st.magic || st.cast || !sp) return false;
    if(st.item) return this.useItem(S, A, st);
    const power=sp.kind===5, at=power && A._powers? A._powers.get(k) : null;
    if(at!=null && !(at+24<this.hours(S))){ this.say(this.gmst('sPowerAlreadyUsed', 'That power has been used today')); return true; }
    if(!power && (+A.mp||0)<sp.cost){ this.say('Not enough magicka'); return true; }
    const mp=A.mp;
    if(power) A.mp=(+mp||0)+sp.cost+1;
    C.castStart(S, A, null, null);
    if(power) A.mp=mp;
    st.magic=true;
    return true;
  },
  /** The cast on its way: at the release the roll, then the effects (`castRoll`): Touch on the one in reach under the view,
   *  Target as a bolt along it. */
  castStep(S, A, dt){
    const C=WgCombat, st=A._cb, c=st.cast, T=c.T;
    c.t+=dt;
    if(T.keyed){ if(c.heard==null) c.heard=T.start-1e-6; this.hear(S, c, 'SpellCast', Math.min(T.stop, T.start+c.t)); }
    if(!c.released && c.t>=T.release-T.start){
      c.released=true;
      if(this.landCast(S, A, c.k, ()=>C.castRoll(S, A, this._near, this._far, c.k))){
        // A spell (not a power) cast: its school's skill.
        const sp=S.spellDefs.get(c.k); if(sp && !sp.kind) this.used(C.castSkill(S, A, c.k), 0);
        if(sp && sp.kind===5) (A._powers||(A._powers=new Map())).set(c.k, this.hours(S));
      }
    }
    if(c.t>=T.stop-T.start) st.cast=null;
  },
  /** The attack's kind from the movement held (`playerGameInputHandler` 0x568910): forward or back a thrust, sideways a slash,
   *  both together a chop, none a chop. With the Options' Always Use Best Attack (0x56b630) the weapon's kind with the highest
   *  least and most damage together, `bestOrder`'s first; bare hands then swing any of the three, a third each. */
  attackType(w){
    if(this.bestAttack()){
      if(w && w.attack) return this.bestOrder([['slash', (+w.attack[2]||0)+(+w.attack[3]||0)], ['thrust', (+w.attack[4]||0)+(+w.attack[5]||0)], ['chop', (+w.attack[0]||0)+(+w.attack[1]||0)]])[0][0];
      if(!w){ const n=Math.floor(Math.random()*99); return n<33? 'slash' : n<66? 'chop' : 'thrust'; }
    }
    const h=this.held, ahead=h.has('forward') || h.has('back'), side=h.has('left') || h.has('right');
    return ahead===side? 'chop' : ahead? 'thrust' : 'slash';
  },
  /** The game's own sort of [kind, damage] by damage, highest first, equal ones in the order it leaves them. */
  bestOrder(list){
    const v=list.map(x=>x.slice());
    for(let i=0;i<v.length;i++) for(let j=0;j<v.length;j++) if(v[j][1]<v[i][1]){ const t=v[i]; v[i]=v[j]; v[j]=t; }
    return v;
  },
  /** Use pressed: the swing or the bow begins to wind. False when there is nothing to swing (not readied). */
  press(){
    const S=this.S(), A=this.player(), C=WgCombat; if(!S || !this.free(A, A && A._cb && A._cb.magic? 'magic' : 'fighting') || !this.sheet(S, A)) return false;
    this.gear(S, A);
    const st=this.state(A);
    if(st.magic) return this.cast();
    if(!st.drawn) return false;
    if(st.swing) return true;
    if(this.tool(A)){ const h=WgPlay.target && WgPlay.target(); if(h && h.obj) this.useTool(h.obj); return true; }
    const w=C.weapon(A), shot=!!(w && (w.kind===9 || w.kind===10 || w.kind===11));
    if(shot && !C.shoots(A)){ this.say('No ammunition readied'); return true; }
    const sw={type:shot? 'shoot' : this.attackType(w), shot, phase:'wind', t:0, s:1};
    if(!w){
      const h=+A.fight.skills[26]||0;
      Object.assign(sw, {lo:Math.trunc(0.5*h), hi:Math.trunc(h), fist:true});
    }else if(!shot){
      const i={chop:0, slash:2, thrust:4}[sw.type];
      sw.lo=+w.attack[i]||0; sw.hi=+w.attack[i+1]||0;
    }
    sw.T=C.times(S, A, sw);
    const G=typeof WgAI==='object' && WgAI.gameRate? WgAI : null, rate=G? G.gameRate({group:sw.T.group, weaponRate:G.weaponRate(A)}) : 1;
    sw.rate=rate>0? rate : 1;
    st.swing=sw;
    return true;
  },
  /** Use released: the strength is the time held over the wind-up, at most 1; then the blow's roll (or the shot). */
  release(){
    const S=this.S(), A=this.player(), st=A && A._cb, sw=st && st.swing; if(!S || !sw || sw.phase!=='wind') return false;
    const span=sw.T.max-sw.T.start;
    sw.s=span>0 && sw.T.max? Math.min(1, sw.t*sw.rate/span) : 1;
    sw.from=sw.shot? sw.T.max : WgCombat.letGo(sw.T, sw.T.start+sw.t*sw.rate);
    WgCombat.follow(sw.T, sw.s);
    sw.phase='swing'; sw.t=0;
    WgCombat.swish(S, A, sw);
    // What lies between where it was let go and where it comes down from is skipped, its sounds too.
    if(sw.T.keyed) sw.heard=Math.max(sw.heard||0, sw.from-1e-6);
    if(sw.shot) return true;
    const C=WgCombat, D=this.aimed(S, A, C.reach(A), true);
    sw.target=D; sw.inReach=!!D; sw.blocked=false;
    sw.lands=!!D && C.r100()<C.hitChance(A, D);
    if(sw.lands){ C.strikeCast(S, A, D); C.shieldBurn(S, A, D); }
    if(sw.lands && D.fight && D.fight.gear && D.fight.gear.shield && C.inFront(S, D, A.t)){
      sw.blocked=C.r100()<C.blockChance(A, D, sw.s, !D._moved);
      if(sw.blocked) sw.lands=false;
    }
    return true;
  },
  /** The blow or the shot on its way, each frame. */
  swingStep(S, A, dt){
    const C=WgCombat, st=A._cb, sw=st.swing, T=sw.T, r=sw.rate||1;
    sw.t+=dt;
    if(T.keyed){
      // The clip's time: winding up to Max Attack, then on from the release.
      const at=sw.phase==='wind'? Math.min(T.max, T.start+sw.t*r) : Math.min(T.fol? T.hit : T.stop, sw.from+sw.t*r);
      if(sw.heard==null) sw.heard=T.start-1e-6;
      this.hear(S, sw, T.group, at);
    }
    if(sw.phase!=='swing') return;
    if(sw.shot){
      if(!sw.resolved && sw.t>=Math.max(0, T.hit-T.max)/r){
        sw.resolved=true;
        this.everyone(S);
        const gr=A.fight.gear, id=gr.ammo, had=gr.ammoCount, l=App.R.cameraLook();
        sw.dir=[l[0], l[1], l[2]];
        C.shoot(S, A, null, null, sw);
        if(gr.ammoCount<had){
          const left=(A.items.get(id)||0)-1;
          if(left>0) A.items.set(id, left); else{ A.items.delete(id); A.equipped.delete(id); A._gearSig=null; }
        }
      }
    }else if(!sw.resolved && sw.t>=Math.max(0, T.hit-sw.from)/r){
      sw.resolved=true;
      const D=sw.target;
      if(D && !D.dead){
        if(sw.lands) sw.crit=this.unaware(S, D);
        if(sw.crit) this.say('Critical hit');
        C.resolve(S, A, D, sw);
        // A blow that misses or is blocked still assaults (a blow that lands does in `hurt`).
        if(!sw.lands && !D.dead) S.struck(D, A);
      }else A.fp=Math.max(0, (+A.fp||0)-C.swingCost(A));
    }
    if(sw.t>=Math.max(0.05, (T.stop-sw.from)/r)) st.swing=null;
  },
  /** Every actor the scene places, as the Scripts' actors: a target of a blow or an arrow, a witness of a crime. */
  everyone(S){
    const sc=typeof App==='object' && App._scene; if(!sc) return;
    for(const c of sc.cells||[]) for(const r of c.refs||[]){
      if(!r || !r.id || r.gc || S.actors.has(r.key) || (S.disabled && S.disabled.has(r.key))) continue;
      const id=String(r.id).toLowerCase(), d=S.actorDefs.get(id);
      if(!d || (d.tag!=='NPC_' && d.tag!=='CREA')) continue;
      S.actorOf((S.inst && S.inst.get(r.key))||{key:r.key, id, ref:r}, true);
    }
  },
  /** The nearest actor the view's blow reaches. */
  aimed(S, A, reach, half){
    this.everyone(S);
    const C=WgCombat, R=App.R, l=R.cameraLook(), p=S.posOf(A.t), eye=p[2]+116;
    const yaw=Math.atan2(l[0], l[1]), pitch=Math.asin(Math.max(-1, Math.min(1, l[2])));
    // Blows and Touch take the whole front half (the game compares the angle setting with a sine; cs-ghidra/archive/r58_open.md 24).
    const ax=half? Math.PI/2+1e-6 : C.g('fCombatAngleXY')*Math.PI/180, az=C.g('fCombatAngleZ')*Math.PI/180;
    let best=null, bd=Infinity;
    for(const B of S.actors.values()){
      if(B===A || B.dead || !B.t || (S.disabled && S.disabled.has(B.key))) continue;
      if(S.cellHere && !S.cellHere(B)) continue;   // no one of a cell left behind (cs-ghidra/archive/r71_theft_and_stairs.md)
      const q=S.posOf(B.t), dx=q[0]-p[0], dy=q[1]-p[1], flat=Math.hypot(dx, dy);
      if(flat-2*C.BODY>=reach || Math.abs(q[2]-p[2])>=reach || flat>=bd) continue;
      let turn=Math.abs(Math.atan2(dx, dy)-yaw); if(turn>Math.PI) turn=2*Math.PI-turn;
      if(turn>ax) continue;
      // Up and down: the view against the body, its feet to its head.
      const feet=Math.atan2(q[2]-eye, flat), head=Math.atan2(q[2]+C.HEIGHT-eye, flat);
      if(Math.max(0, feet-pitch, pitch-head)>az) continue;
      if(S.los && !S.los(A.t, B.t)) continue;
      best=B; bd=flat;
    }
    return best;
  },
  /** Whether a blow on D is a critical strike: D with no alert, the player's side not the criminal's, and D not noticing the
   *  player (sight, then the sneak roll: `checkIfDetectedByActor` 0x570960). */
  unaware(S, D){
    if(!D || !D.t || S.alertOf(D.t)!=null || S.alertOf({player:true})===2) return false;
    const sees=!S.los || S.los(D.t, {player:true});
    return !(sees && typeof WgAI==='object' && WgAI.sneakNoticed(S, D, {player:true}, WgCombat.r100()));
  },
  /** The player's side of the sneak roll (95_wg_play.js `stealth`): what the character has now, and the weight on its
   *  feet: `getBootsWeight` 0x526f30 looks only at clothing (shoes), so armored boots weigh nothing there; the Code Patch's
   *  fix 155 counts the boots first (cs-ghidra/code_patch.md 5.1). */
  stealthTerms(A, base){
    if(!A || !A.pcSkills || !A.attr) return base;
    let boots=0;
    const armored=typeof WgCodePatch==='object' && WgCodePatch.on(155);
    for(const id of A.equipped||[]){
      const d=A._defs && A._defs.get(id), r=this.itemRec(id);
      if(armored && d && d.slot===5){ boots=d.weight; break; }
      if(r && r.t==='CLOT' && (r.st|0)===1) boots=+r.w||0;
    }
    return Object.assign({}, base, {sneak:A.pcSkills[19], agility:A.attr[3], luck:A.attr[7], boots});
  },

  /* ---- the difficulty ----------------------------------------------------------------------- */

  /** The slider, -100 to 100 (the game's own range), 0 by default. */
  difficulty(){ let v=0; try{ v=+localStorage.getItem('wgPlayDifficulty')||0; }catch(_){} return Math.max(-100, Math.min(100, Math.round(v))); },
  setDifficulty(v){ try{ localStorage.setItem('wgPlayDifficulty', String(Math.round(+v||0))); }catch(_){} },
  /** Options' Always Use Best Attack (off at first, as a clean registry has it). */
  bestAttack(){ try{ return localStorage.getItem('wgPlayBestAttack')==='1'; }catch(_){ return false; } },
  setBestAttack(on){ try{ localStorage.setItem('wgPlayBestAttack', on? '1' : '0'); }catch(_){} },
  /** Physical damage after it (`applyHealthDamage` 0x557cf0): with d the slider over 100 and f fDifficultyMult, a blow at
   *  the player x (1 + (d <= 0 ? d / f : f x d)), one by the player x (1 + (d <= 0 ? -f x d : -d / f)). */
  scaled(A, D, hp){
    const me=D && D.key==='player', mine=A && A.key==='player';
    if(me===mine || !(typeof WgPlay==='object' && WgPlay.on)) return hp;
    const d=this.difficulty()/100, f=WgCombat.g('fDifficultyMult');
    if(!d || !f) return hp;
    return hp*(1+(me? (d<0? d/f : f*d) : (d<0? -f*d : -d/f)));
  },

  /* ---- locks, traps, whose things these are -------------------------------------------------- */

  // Locks, keys and traps come with the cell data (`o.lock`); `locks` (73_wg_scripts.js `lockState`) holds what changed.
  _ref:new Map(),       // key -> the placed reference's owner fields (`ori`'s refData)
  _asking:new Map(), _noTrap:new Set(),
  /** Whose a placed object is, asked of the program once: {owner, ownerGlobal, faction, rank}. */
  refData(o){
    const key=o && (o.refKey||o.key); if(!key || typeof Engine!=='object') return Promise.resolve({});
    if(this._ref.has(key)) return Promise.resolve(this._ref.get(key));
    let p=this._asking.get(key);
    if(!p){
      p=Promise.resolve().then(()=>Engine.call('ori', {key, model:o.model||''})).then(r=>{ if(typeof r==='string') r=JSON.parse(r); return (r && r.refData)||{}; }).catch(()=>({}))
        .then(d=>{ this._ref.set(key, d); this._asking.delete(key); return d; });
      this._asking.set(key, p);
    }
    return p;
  },
  /** Asked as the object is aimed at (95_wg_play.js `isLocked`), so activating it later need not wait. */
  peek(o){ if(o && (o.refKey||o.key)) this.refData(o); },
  /** A placed object as `lockState` and `unlockRef` take it. */
  lockRef(o){ return {key:o.refKey||o.key, id:o.id, _ref:{lock:o.lock}}; },
  trapOf(o){ const t=o && o.lock && o.lock.trap; return t && !this._noTrap.has(o.refKey||o.key)? String(t).toLowerCase() : ''; },
  /** Whose a placed thing is, to the player: 'npc', 'faction' or '' (`checkTheft` 0x52c010: another's, the reference's
   *  global 0 or none; a faction's, the player not in it or under the rank). */
  owned(A, d){
    const owner=String((d && d.owner)||'').toLowerCase(), f=String((d && d.faction)||'').toLowerCase();
    if(owner && owner!=='player'){
      const S=this.S(), g=d.ownerGlobal && S && S.global? S.global(d.ownerGlobal) : null;
      return g && +g.v? '' : 'npc';
    }
    if(!f) return '';
    const mine=A && A.factions;
    return !mine || !mine.has(f) || (mine.get? +mine.get(f)||0 : 0)<(+d.rank||0)? 'faction' : '';
  },
  /** Whose a thing is, for the crime's faction (73_wg_scripts.js `commitCrime`, cs-ghidra/archive/r114_todo_guesses.md 1): an owning NPC
   *  (whose own faction counts), else the owning faction. */
  crimeOwner(d){ const owner=String((d && d.owner)||'').trim(); return owner && owner.toLowerCase()!=='player'? {owner} : {faction:String((d && d.faction)||'')}; },
  /** The owner a thing is taken from, as its mark: 'n:' + an NPC's id or 'f:' + a faction's, '' when taking it is no theft. */
  ownerMark(A, d){
    const o=this.owned(A, d); if(!o) return '';
    return o==='npc'? 'n:'+String(d.owner).toLowerCase() : 'f:'+String(d.faction).toLowerCase();
  },
  /** A stolen thing marked with whom it was stolen from (`crimeAddStolenFlag` 0x4efee0): the mark is the kind of thing's,
   *  as the game keeps it on the item's record, so every one like it carries it. Gold takes none (0x49a7d0). */
  markStolen(A, id, mark){
    const k=String(id).toLowerCase(); if(!A || !mark || /^gold_\d+$/.test(k)) return false;
    const M=A._stolen||(A._stolen=new Map()); if(!M.has(k)) M.set(k, new Set());
    M.get(k).add(mark);
    return true;
  },
  /** Whether a thing like this was stolen from any of `marks`; from anyone, without them. */
  stolenFrom(A, id, marks){
    const s=A && A._stolen && A._stolen.get(String(id).toLowerCase()); if(!s || !s.size) return '';
    return marks? marks.find(m=>s.has(m))||'' : [...s][0];
  },
  /** The chest confiscated things go to (`crimePayFine` 0x56ae70, `crimePrisonTime` 0x56a620): the `PrisonMarker` that the
   *  Interventions' search finds from where the player is (0x48ee30, `WgPlay.marker`; cs-ghidra/magic.md 10.2), which must
   *  lead somewhere, and the first `stolen_goods` not deleted in the cell its door goes to (viewcore's `prison_chest`,
   *  cs-ghidra/archive/r73_reading_list.md 2.6): that chest's reference key, or '' when there is none. TODO(guess): a marker
   *  with no destination ends it (not skipped for the next), and a disabled or script-deleted chest still counts (TODO.md
   *  "Confiscation chest"). */
  async goodsChestKey(){
    const m=typeof WgPlay==='object' && WgPlay.marker? await WgPlay.marker('PrisonMarker') : null;
    return m && m.door && m.chest? String(m.chest) : '';
  },
  /** Every carried thing with a mark into the prison's stolen goods chest (`crimePayFine` 0x56ae70, `crimePrisonTime`
   *  0x56a620), taken off first; the marks stay. The chest is `goodsChestKey`'s; it is locked at 50, and that chest alone
   *  holds them once it is opened (95_wg_play_menus.js `container`): `_confiscated` and `_confData` are by the chest's key.
   *  With no chest nothing is taken (cs-ghidra/crime_and_stealth.md 10.4). How many kinds went. */
  async confiscate(A){
    if(!A || !A.items || ![...A.items.keys()].some(id=>this.stolenFrom(A, id))) return 0;
    const chest=await this.goodsChestKey(); if(!chest || !A.items) return 0;
    const box=chest.toLowerCase(), all=A._confiscated||(A._confiscated=new Map()), C=all.get(box)||new Map(); let kinds=0;
    const DD=A._confData||(A._confData=new Map()), D=DD.get(box)||new Map();
    for(const [id, n] of [...A.items]){
      if(!this.stolenFrom(A, id)) continue;
      if(typeof WgCopies==='object') D.set(id, (D.get(id)||[]).concat(WgCopies.take(A, id, Math.abs(n|0), '').ds));
      A.items.delete(id); C.set(id, (C.get(id)||0)+Math.abs(n|0)); kinds++;
      if(A.equipped) A.equipped.delete(id);
      if(A._tools) A._tools.delete(id);
    }
    if(kinds){
      all.set(box, C); DD.set(box, D);
      const S=this.S(); if(S && S.locks) S.locks.set(chest, 50);
      A._gearSig=null;
      const st=this.state(A); st.drawn=false; st.draw=null; st.swing=null; st.magic=false;
      if(typeof WgMenus==='object' && WgMenus.applyGear) WgMenus.applyGear(A);
    }
    return kinds;
  },
  /** PayFine and PayFineThief to someone a stolen thing was offered to: nothing is marked as theirs any more (0x56b3a0). */
  forgive(A, mark){ if(A && A._stolen && mark) for(const s of A._stolen.values()) s.delete(mark); },
  /** A crime by the player, every placed actor able to witness it. */
  crime(type, o){
    const S=this.S(); if(!S || !S.commitCrime) return;
    const go=()=>{ this.everyone(S); S.commitCrime(type, o||{}); };
    // An owner NPC whose record the scene has not read yet is read first, for its faction (73_wg_scripts.js `withOwner`).
    if(o && o.owner && S.withOwner) S.withOwner(o.owner, go); else go();
  },
  gmst(name, dflt){ const g=typeof WgMenus==='object' && WgMenus.D && WgMenus.D.gmst, v=g? g[name.toLowerCase()] : null; return v==null || v===''? dflt : v; },
  itemRec(id){ return typeof WgMenus==='object' && WgMenus.rec? WgMenus.rec('items', id) : null; },
  sound(id){ const S=this.S(); if(S && S.sound) S.sound(id, 1, null, 1); },
  /* ---- skills and levels (cs-ghidra/archive/r52_rest_level.md 4 and 5) ------------------------------- */

  /** A skill used: the record's use value for `action`, into `WgPlay.skillUse`. */
  used(skill, action, times){
    if(typeof WgPlay==='object' && WgPlay._left) return;   // no practice once Play is left
    if(typeof WgPlay!=='object' || typeof WgPlay.skillUse!=='function') return;
    const r=this.skillRec(skill), u=r && r.use, v=u? +u[action]||0 : typeof WgPlaySvc==='object' && WgPlaySvc.useValue? WgPlaySvc.useValue(skill, action) : 1;
    WgPlay.skillUse(skill, v*(times==null? 1 : times));
  },
  /** The player's movement keys for `dt` seconds (71_wg_walk.js `exercise`): Athletics by the second while running,
   *  and again while swimming (cs-ghidra/archive/r54_play_skills.md 1). None while levitating. */
  moved(dt, o){
    if(!(dt>0) || !o || !o.moving || o.mode==='fly') return;
    // Its fatigue too (92_wg_combat.js `runCost`); the player's sneaking costs none (`simulate` 0x567cb0; an NPC's does).
    const S=this.S(), A=this.player();
    if(o.run && A && S && this.sheet(S, A)) WgCombat.runCost(A, dt);
    if(o.run) this.used(8, 0, dt);
    if(o.mode==='swim') this.used(8, 1, dt);
  },
  skillRec(i){ return typeof WgMenus==='object' && WgMenus.rec? WgMenus.rec('skills', String(i)) : null; },
  skillName(i){
    const id=(typeof WgMenus==='object' && WgMenus.SKILL_IDS && WgMenus.SKILL_IDS[i])||'';
    return id? this.gmst('sSkill'+id, id.replace(/([a-z])([A-Z])/g, '$1 $2')) : 'skill '+i;
  },
  /** 'major', 'minor' or 'misc' to the player's class, and whether the skill is of its specialization. */
  skillType(A, i){
    const c=typeof WgMenus==='object' && WgMenus.classOf? WgMenus.classOf(A) : null, r=this.skillRec(i);
    return {type:c && (c.major||[]).includes(i)? 'major' : c && (c.minor||[]).includes(i)? 'minor' : 'misc', special:!!(c && r && c.spec===r.spec), attr:r? r.attr : -1, spec:r? r.spec : -1};
  },
  /** What worn constant enchantments and running effects have put on the player's attribute or skill (`kind` 'attr' or
   *  'skill'): its number less this is the base, which level-up, skill gains and training read, as the game does. */
  modOf(A, kind, i){
    let d=0;
    for(const [k, j, v] of (A && A._enchDid)||[]) if(k===kind && j===i) d+=v;
    const S=this.S();
    for(const B of (S && S.actors? S.actors.values() : [])) for(const x of B.dots||[]) if(x.fam && x.fam.kind===kind && x.fam.i===i){
      if(B===A) d-=x.v;
      if(x.gain===A) d+=x.v;
    }
    return d;
  },
  baseAttr(A, i){ return (+((A && A.attr)||[])[i]||0)-this.modOf(A, 'attr', i); },
  baseSkill(A, i){ return (+((A && A.pcSkills)||[])[i]||0)-this.modOf(A, 'skill', i); },
  /** The experience the next point takes (`getSkillProgressRequirement` 0x56a520). */
  requirement(A, i){
    const t=this.skillType(A, i), mult={major:['fMajorSkillBonus', 0.75], minor:['fMinorSkillBonus', 1], misc:['fMiscSkillBonus', 1.25]}[t.type];
    return (this.baseSkill(A, i)+1)*(+this.gmst(mult[0], mult[1]))*(t.special? +this.gmst('fSpecialSkillBonus', 0.8) : 1);
  },
  /** Experience into a skill (`exerciseSkill` 0x56a5d0), and its point when whole experience reaches the whole requirement
   *  (0x56bbe0: one point, nothing carried over), with what that counts toward the level. */
  skillUse(i, amount){
    const S=this.S(), A=this.player(); if(!S || !A || !A.pcSkills || !(i>=0 && i<27) || !amount) return false;
    const X=A.skillXp||(A.skillXp=new Array(27).fill(0));
    X[i]=Math.max(0, X[i]+(+amount||0));
    const base=this.baseSkill(A, i);
    if(base>=100 || Math.trunc(X[i])<Math.trunc(this.requirement(A, i))) return false;
    A.pcSkills[i]=(+A.pcSkills[i]||0)+1; X[i]=0; A._gearSig=null;
    const t=this.skillType(A, i), n=(k, d)=>+this.gmst(k, d), counts=A.attrCount||(A.attrCount=new Array(8).fill(0));
    const mult=t.type==='major'? 'iLevelupMajorMult' : t.type==='minor'? 'iLevelupMinorMult' : null;
    if(mult) A.levelProgress=(A.levelProgress|0)+n(mult, 1);
    if(t.attr>=0 && t.attr<8) counts[t.attr]+=n(t.type==='major'? 'iLevelupMajorMultAttribute' : t.type==='minor'? 'iLevelupMinorMultAttribute' : 'iLevelupMiscMultAttriubte', 1);
    if(t.spec>=0 && t.spec<3) (A.specCount||(A.specCount=[0, 0, 0]))[t.spec]+=n('iLevelupSpecialization', 1);
    let text='Your '+this.skillName(i)+' skill rose to '+(base+1);
    if(this.levelDue(A)) text+='. A level is due: rest.';
    this.say(text); this.sound('skillraise');
    return true;
  },
  /** A sentence's Security and Sneak points (`crimePrisonTime` 0x56a620): one of a major or minor skill adds 1 to the
   *  level's progress and 1 to its attribute's count (not the class multipliers, no specialization count). The points a
   *  sentence takes away undo nothing. */
  jailGains(A, gains){
    for(const i of gains||[]){
      const t=this.skillType(A, i); if(t.type==='misc') continue;
      A.levelProgress=(A.levelProgress|0)+1;
      if(t.attr>=0 && t.attr<8) (A.attrCount||(A.attrCount=new Array(8).fill(0)))[t.attr]++;
    }
  },
  levelDue(A){ return !!A && (A.levelProgress|0)>=+this.gmst('iLevelupTotal', 10); },
  /** The attribute's gain for this level (0x5db2b0): by its skills' increases; Strength to Agility give +1 when the gain
   *  would reach 100, the others are capped there. */
  bonus(A, i){
    const c=((A.attrCount||[])[i])|0, v=this.baseAttr(A, i);
    let b=1;
    if(c>0) b=+this.gmst(c>=10? 'iLevelUp10Mult' : 'iLevelUp0'+c+'Mult', c>=10? 5 : [2, 2, 2, 2, 3, 3, 3, 4, 4][c-1]);
    if(i<4 && v+b>=100) b=1;
    return Math.max(0, Math.min(100-v, b));
  },
  /** The picks applied (0x5da190, `postLevelUp` 0x56bdd0): the attributes, the level, the counters, the vitals, and health
   *  by fLevelUpHealthEndMult x the new Endurance. */
  levelUp(picks){
    const S=this.S(), A=this.player(); if(!S || !A || !A.attr) return false;
    const open=i=>this.baseAttr(A, i)<100;
    const want=Math.min(3, A.attr.filter((v, i)=>open(i)).length), list=[...new Set(picks)].filter(i=>i>=0 && i<8 && open(i));
    if(list.length!==want) return false;
    const was=A.attr.slice();
    const gain=list.map(i=>this.bonus(A, i));
    list.forEach((i, n)=>{ A.attr[i]=A.attr[i]+gain[n]; });
    A.level=(A.level|0||1)+1; if(A.fight) A.fight.level=A.level; if(S.state) S.state.pcLevel=A.level;
    // Over 9, not iLevelupTotal: the game's own test (`postLevelUp` 0x56bdd0, cs-ghidra/player_and_progress.md), so a load
    // order's lower total levels up again at each rest until 10 is reached, as in the game.
    if((A.levelProgress|0)>9){ A.attrCount=new Array(8).fill(0); A.levelProgress=Math.max(0, (A.levelProgress|0)-(+this.gmst('iLevelupTotal', 10))); }
    if(A.max){
      // What depends on a raised attribute is worked out again, keeping the share left (`calcDerivedStats` 0x527bc0).
      let [h, m, f]=A.max.map(v=>+v||0);
      if(list.includes(1) && was[1]>0){ const n=m*A.attr[1]/was[1]; A.mp=(m>0? (+A.mp||0)/m : 1)*n; m=n; }
      if([0, 2, 3, 5].some(i=>list.includes(i))){ const n=A.attr[0]+A.attr[2]+A.attr[3]+A.attr[5]; A.fp=(f>0? (+A.fp||0)/f : 1)*n; f=n; }
      const hp=(+this.gmst('fLevelUpHealthEndMult', 0.1))*A.attr[5];
      A.max=[h+hp, m, f]; A.hp=(+A.hp||0)+hp;
    }
    this._hp=A.hp;
    return true;
  },
  /** The level-up menu: three attributes to pick. */
  levelMenu(){
    const A=this.player(), M=typeof WgMenus==='object'? WgMenus : null; if(!A || !A.attr || !M || !M.dialog) return false;
    const names=M.ATTR_NAMES, open=i=>this.baseAttr(A, i)<100, want=Math.min(3, A.attr.filter((v, i)=>open(i)).length), picks=new Set(), next=(A.level|0||1)+1;
    // The game's layout (cs-ghidra/archive/r58_menus.md 5): the picture, the level, its text, a coin for each pick left, two
    // columns of four attributes each with its multiplier before it.
    const ok=wgEl('button', {id:'plLevelOk', 'data-el':'MenuLevelUp_Okbutton'}, this.gmst('sOK', 'OK'));
    const coins=wgEl('div', {'data-el':'MenuLevelUp_IconTop', style:'display:flex;justify-content:center;gap:20px;height:32px;align-items:center'});
    const coin=()=>{ const i=M.icon('tx_goldicon.tga', ''); i.width=30; i.height=20; return i; };
    const slots=names.map((n, i)=>{
      const b=open(i)? this.bonus(A, i) : 0, mark=wgEl('span', {style:'flex:0 0 30px;height:20px'}), row=wgEl('div', {class:'wg-pick', role:'button', tabindex:0, 'data-attr':String(i), style:'flex:1'},
        this.gmst('sAttribute'+n, n)+' '+A.attr[i]);
      if(!open(i)){ row.classList.add('off'); row.setAttribute('aria-disabled', 'true'); }
      const pick=()=>{ if(!open(i)) return; if(picks.has(i)) picks.delete(i); else if(picks.size<want) picks.add(i); else return; show(); };
      row.onclick=pick; row.onkeydown=e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); pick(); } };
      return {row, mark, el:wgEl('div', {style:'display:flex;align-items:center;height:20px'}, mark, wgEl('span', {style:'flex:0 0 28px'}, b>1? 'x'+b : ''), row)};
    });
    const show=()=>{
      wgSet(coins, Array.from({length:want-picks.size}, coin));
      slots.forEach((s, i)=>{ const on=picks.has(i); s.row.classList.toggle('on', on); s.row.setAttribute('aria-pressed', String(on)); wgSet(s.mark, on? coin() : null); });
      ok.disabled=picks.size!==want;
    };
    show();
    ok.onclick=()=>{ if(this.levelUp([...picks])) M.undialog('MenuLevelUp'); };
    const art=wgEl('img', {alt:'', width:384, height:192, style:'display:block'}), text=wgEl('div', {'data-el':'MenuLevelUp_Message', style:'width:400px;max-width:100%;margin:10px 0;box-sizing:border-box'});
    const frame=wgEl('div', {class:'gm-box', 'data-el':'MenuLevelUp_Picture', style:'width:max-content;margin:0 auto', hidden:''}, art);
    if(M.image) M.image('textures/levelup/'+this.levelPicture(A)+'.bmp').then(u=>{ if(u){ art.src=u; frame.hidden=false; } });
    this.levelText(next).then(t=>{ text.textContent=t; });
    M.dialog('MenuLevelUp', '', [frame, wgEl('div', {style:'text-align:center'}, this.gmst('sLevelUpMenu1', 'Level')+' '+next), text, coins,
      wgEl('div', {style:'display:flex;justify-content:center;gap:20px'}, wgEl('div', {'data-el':'MenuLevelUp_FirstAttributes', style:'width:190px'}, slots.slice(0, 4).map(s=>s.el)),
        wgEl('div', {'data-el':'MenuLevelUp_SecondAttributes', style:'width:190px'}, slots.slice(4).map(s=>s.el))),
      wgEl('div', {class:'gm-end', style:'margin-top:8px'}, ok)], 'max-width:min(94vw,460px);max-height:92vh');
    return true;
  },
  /** The level's text of Morrowind.ini: `[Level Up]`, the key `Level<n>`, else its `Default`. */
  async levelText(level){
    try{
      const b=typeof VFS==='object'? await VFS.read('Morrowind.ini') : null; if(!b) return '';
      let sec='', other='';
      for(const raw of new TextDecoder('latin1').decode(b).split(/\r?\n/)){
        const l=raw.trim(), h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].trim().toLowerCase(); continue; }
        const eq=l.indexOf('='); if(sec!=='level up' || eq<0) continue;
        const k=l.slice(0, eq).replace(/\s+/g, '').toLowerCase(), v=l.slice(eq+1).trim();
        if(k==='level'+level) return v; if(k==='default') other=v;
      }
      return other;
    }catch(_){ return ''; }
  },
  /** The level-up picture (`ui_MenuLevelUp_setLevelUpImage` 0x5dbb00): the specializations' increases as tenths of them all, a
   *  later match in place of an earlier one; three tests look at the counts themselves. */
  levelPicture(A){
    const n=(A.specCount||[0, 0, 0]).map(v=>+v||0), all=n[0]+n[1]+n[2], [c, m, s]=n.map(v=>all>0? Math.trunc(10*v/all) : 0);
    let p='acrobat';
    if(c>=8) p='warrior'; else if(m>=8) p='mage'; else if(s>=8) p='thief';
    if(c===4) p='rogue'; else if(c===5) p=s===3? 'scout' : 'archer'; else if(c===6) p=s===1? 'barbarian' : s===3? 'crusader' : 'knight'; else if(c===7) p='warrior';
    if(m===4) p='spellsword'; else if(m===5) p='witchhunter'; else if(m===6) p=c===2? 'sorcerer' : n[0]===3? 'healer' : 'battlemage'; else if(m===7) p='mage';
    if(s===3 && m===3) p='bard'; else if(s===5) p=n[1]===3? 'monk' : 'pilgrim'; else if(s===6) p=m===1? 'agent' : n[1]===3? 'assassin' : 'acrobat'; else if(s===7) p='thief';
    return p;
  },
  /** The Rest key: the rest and wait menu (95_wg_play_rest.js). */
  rest(){ return typeof WgPlayRest==='object' && WgPlayRest.key(); },

  /* ---- activating: the lock, the trap, a thing that is another's ------------------------------ */

  /** Before the default activation (95_wg_play.js `activate`): true when it goes no further. Asks the reference's fields
   *  first when they are not known yet, then activates again. */
  activateHook(o){
    const S=this.S(), A=this.player(); if(!S || !A || !o || !o.id) return false;
    const key=o.refKey||o.key, M=typeof WgMenus==='object'? WgMenus : null;
    const kind=M? M.kindAt(o) : null, inst=S.inst && S.inst.get(key), scripted=!!(M && M.scripted && M.scripted(inst));
    const door=!!(o.door || o.doorDef);   // a load door or a swinging one
    if(kind==='actor' || kind==='body' || kind==='item' || (!door && kind!=='container' && !scripted)) return false;
    if(key && typeof Engine==='object' && !this._ref.has(key)){ this.refData(o).then(()=>this.activateWith(o)); return true; }
    // An activator with OnActivate in its script (a bed): the activation is only noted, no crime (`Reference::activate`
    // 0x4e9743); another's bed is `ShowRestMenu`'s business (95_wg_play_rest.js, cs-ghidra/archive/r58_open.md 11).
    if(!door && kind!=='container') return false;
    return scripted? false : this.blocked(S, A, o, key);
  },
  /** A scripted door's or container's lock and trap, as its script's `Activate` opens it: true when it stays shut. */
  scriptedLock(o){
    const S=this.S(), A=this.player(), key=o && (o.refKey||o.key), M=typeof WgMenus==='object'? WgMenus : null; if(!S || !A || !key) return false;
    if(!o.door && !(M && M.kindAt(o)==='container')) return false;
    return this.blocked(S, A, o, key);
  },
  /** The activation gone on with once the fields are in. */
  activateWith(o){ if(typeof WgPlay==='object' && WgPlay.activate) WgPlay.activate(o); },
  /** A door or a container in the game's order (cs-ghidra/archive/r52_misc.md 9): the key unlocks; still locked, the rattle and no
   *  more; trapped, disarmed by the key just used, else the trap goes off and it stays shut. */
  blocked(S, A, o, key){
    const ref=this.lockRef(o), id=String((o.lock && o.lock.key)||'').toLowerCase();
    let used=false;
    if(S.lockState(ref).locked && id && A.items && (A.items.get(id)|0)>0){
      S.unlockRef(ref); used=true;
      const r=this.itemRec(id);
      this.say(((r && r.n)||o.lock.keyName||id)+' '+this.gmst('sKeyUsed', 'was used to unlock it'));
    }
    if(S.lockState(ref).locked){ this.sound(o.door? 'LockedDoor' : 'LockedChest'); return true; }
    const trap=this.trapOf(o);
    if(!trap) return false;
    this._noTrap.add(key);
    if(used){ this.sound('Disarm Trap'); return false; }
    this.sound('Open Lock Fail');
    this.spring(S, A, trap);
    return true;
  },
  /** The spell of a trap, asked for when it is not among the scene's. */
  async spell(S, A, k){
    if(!S.spellDefs.get(k) && typeof Engine==='object'){
      try{ this.take(S, A, unpackTables(await Engine.bytes('scene_scripts', {ids:[k]}))); }catch(_){}
    }
    return S.spellDefs.get(k)||null;
  },
  async spring(S, A, k){
    const sp=await this.spell(S, A, k);
    if(sp) WgCombat.effects(S, A, A, sp.effects, k);
  },

  /* ---- lockpicks and probes ------------------------------------------------------------------ */

  /** The lockpick or probe to hand: {id, r}, or null. Only one the player still carries: an id left in `equipped` with none
   *  of it in the inventory (a save's list, a script's RemoveItem) takes no Use (code audit 2026-12-27). */
  tool(A){
    for(const id of (A && A.equipped)||[]){
      if(A.items && !(Math.abs(A.items.get(id)|0)>0)) continue;
      const r=this.itemRec(id); if(r && (r.t==='LOCK' || r.t==='PROB')) return {id, r};
    }
    return null;
  },
  /** One use off it; the last one breaks it. */
  wear(A, t){ WgCopies.use(A, t.id, t.r.health); },
  /** Use with one readied on what stands under the crosshair (`attemptPickProbe` 0x4eb160; cs-ghidra/archive/r54_play_skills.md
   *  4): past the gate (`canPickProbeObject` 0x4eb0d0: nothing at all happens otherwise), Invisibility ends first
   *  (cancelInvis 0x52d200, cs-ghidra/archive/r52_followups.md 4), so the trespass after the attempt is noticed as a seen
   *  player's; then the attempt; then a Trespass when the thing is an NPC's other than the player's with no global set,
   *  or one at 0 (a faction's takes none). */
  async useTool(o){
    const S=this.S(), A=this.player(), t=A && this.tool(A); if(!S || !t || !o || !o.id) return false;
    const key=o.refKey||o.key, def=S.actorDefs.get(String(o.id).toLowerCase());
    if(def && def.tag!=='CONT') return false;
    const d=await this.refData(o);
    const q=+t.r.quality||0, skill=(+A.pcSkills[18]||0)+0.2*(+A.attr[3]||0)+0.1*(+A.attr[7]||0), ft=WgCombat.ft(A);
    if(t.r.t==='LOCK'){
      // Only a locked lock with a level takes the pick (`canPickProbeObject` 0x4eb0d0); a key-only one has none.
      const ref=this.lockRef(o), st=S.lockState(ref);
      if(!st.locked || !st.level) return false;
      this.unseen(S, A);
      this.wear(A, t);
      const chance=(+this.gmst('fPickLockMult', -10))*st.level+ft*q*skill;
      if(chance>0 && WgCombat.r100()<=chance){
        S.unlockRef(ref); this.say(this.gmst('sLockSuccess', 'The lock opens')); this.sound('Open Lock'); this.used(18, 1);
      }else{
        this.say(chance>0? this.gmst('sLockFail', 'The lockpick fails') : this.gmst('sLockImpossible', 'That lock cannot be picked')); this.sound('Open Lock Fail');
      }
    }else{
      const trap=this.trapOf(o); if(!trap) return false;
      this.unseen(S, A);
      const sp=await this.spell(S, A, trap);
      this.wear(A, t);
      const x=(skill+(+this.gmst('fTrapCostMult', -0.5))*((sp && +sp.cost)||0))*q*ft;
      if(x>0 && !(x<WgCombat.r100())){
        this._noTrap.add(key); this.say(this.gmst('sTrapSuccess', 'The trap is disarmed')); this.sound('Disarm Trap'); this.used(18, 0);
      }else{
        this.say(x>0? this.gmst('sTrapFail', 'The probe fails') : this.gmst('sTrapImpossible', 'That trap cannot be disarmed')); this.sound('Disarm Trap Fail');
      }
    }
    // Done to an NPC's: trespass (the Invisibility ended before the attempt).
    if(this.owned(A, d)==='npc') this.crime('Trespass', this.crimeOwner(d));
    return true;
  },
  /** A pick's or probe's attempt ends the player's Invisibility (cancelInvis 0x52d200). */
  unseen(S, A){ if(typeof WgMagic==='object') WgMagic.cancelInvis(S, A, 'it works a lock'); },
  /** The player's Lock or Open on the door or container under the view (93_wg_magic.js `castAtObject`). An Open (13) that
   *  lands on another's thing the player may not use (`owned`: allowed are no owner, the player's, an NPC's whose global is
   *  set and not 0, a faction's when the player has its rank) is a Trespass whether or not it unlocks (`open` 0x45fb40,
   *  the alarm at 0x45fdd1; cs-ghidra/archive/r52_followups.md 3): the very crime a pick on another's lock files (`crime`:
   *  when someone outside the player's group notices, the NPCs within fAlarmRadius witness). A Lock files none. */
  async openAt(S, A, k){
    const fx=S.spellFx && S.spellFx.get(k);
    if(!fx || !fx.list.some(([e, rg])=>(e===12 || e===13) && rg>0) || typeof WgMagic!=='object') return false;
    const h=typeof WgPlay==='object' && WgPlay.target && WgPlay.target(), o=h && h.obj; if(!o || !o.id) return false;
    const data=await this.refData(o);
    const ref=Object.assign(this.lockRef(o), {door:o.door||null, doorDef:o.doorDef||null}), txt=WgMagic.castAtObject(S, ref, k);
    // The trespass (0x45fb40): only on a door or container with lock or trap data (after a Lock of the same spell has made
    // some), whether or not the lock is too high for the spell.
    const open=fx.list.some(([e, rg])=>e===13 && rg>0), lands=WgMagic.lockable(S, ref) && S.lockState(ref).data;
    if(open && lands && this.owned(A, data)) this.crime('Trespass', this.crimeOwner(data));
    return !!txt;
  },

  /* ---- each frame (73_wg_scripts.js `actorsFrame`) ------------------------------------------ */

  /** One part of the player's frame: an error in it goes to the Log once and stops neither the player's tick, draw and
   *  swing nor the other actors after it. */
  _failed:new Set(),
  safely(what, fn){
    try{ fn(); }catch(e){
      const m='Play: '+what+': '+String((e && e.message)||e);
      if(!this._failed.has(m)){ this._failed.add(m); if(typeof WgLog==='object') WgLog.add(m, 'error'); }
    }
  },
  frame(S, A, dt){
    if(!(typeof WgPlay==='object' && WgPlay.on) || !this.sheet(S, A)) return;
    this.safely('the player\'s gear', ()=>this.prepare(S, A));
    this.safely('the player\'s fight', ()=>this.step(S, A, dt));
    // Its breath under water (71_wg_walk.js `breathe`, cs-ghidra/archive/r70_open_rows.md): after the tick, which knocks it out.
    if(typeof WgWalk==='object' && WgWalk.breathe) this.safely('the player\'s breath', ()=>WgWalk.breathe(S, A, dt));
  },
  prepare(S, A){
    // The first-person animation, asked once: its keys' times (`WgCombat.times`) and its sounds.
    if(typeof WgAnimPool==='object' && WgAnimPool.load && !WgAnimPool.libs.has(this.ANIM)) WgAnimPool.load(this.ANIM);
    if(S.groupsKnown) S.groupsKnown(this.ANIM);
    this.formGear(A);
    this.learn(S, A);
    this.gear(S, A);
    const sig=(S._sceneKey||'')+'/'+(S.actorDefs? S.actorDefs.size : 0);
    if(sig!==this._everyone){ this._everyone=sig; this.everyone(S); }
  },
  step(S, A, dt){
    if(this._hp!=null && A.hp<this._hp) this.hurtFlash();
    this._hp=A.hp;
    if(A.dead){ if(A._cb) A._cb.swing=null; this.died(A); this.draw(A); return; }
    this.wearStep(S, A, dt);
    this.blightStep(S, A, dt);
    const st=this.state(A);
    WgCombat.tick(S, A, dt);
    if(A.dead){ this.died(A); return; }
    if(A.out || A.down>0){ st.swing=null; st.cast=null; }
    if(st.away>0) st.away=Math.max(0, st.away-dt);
    if(st.sheathe){ const d=st.sheathe; d.t+=dt; if(d.t>=d.detach-d.start) d.detached=true; if(d.t>=d.stop-d.start || st.drawn || st.draw) st.sheathe=null; }
    if(st.draw){ const d=st.draw; WgCombat.drawStep(S, A, dt); if(d.keyed) this.hear(S, d, d.g, d.start+d.t); }
    if(st.swing) this.swingStep(S, A, dt);
    if(st.cast) this.castStep(S, A, dt);
    if(typeof WgPlay==='object' && WgPlay.viewStep) WgPlay.viewStep();   // a change of view that waited for these
    this.draw(A);
    this.drawSpells(S, A);
  },

  /* ---- the screen: the weapon's box, the red flash, death ---------------------------------- */

  say(text){ if(typeof WgPlay==='object' && WgPlay.say) WgPlay.say(text); },
  NAME_FOR:4,           // seconds a new weapon's or spell's name shows (`ui_MenuMulti_updateWeaponIcon` 0x5f48a0: 4.0)
  _names:null, _nameAt:0, _name:'',
  /** The name to show now, or '': the weapon's when another is worn, the spell's or item's when another is chosen, for
   *  `NAME_FOR` seconds. What the character starts with is not announced. */
  nameNow(A, now){
    const gr=A.fight && A.fight.gear, t=this.tool(A), hand=t? t.id : (gr && gr.weapon)||'', m=A.readyMagic;
    const magic=m? (m.kind==='item'? 'item:' : '')+m.id : A.readySpell||'', was=this._names;
    if(!was || was.A!==A){ this._names={A, hand, magic}; this._name=''; return ''; }
    if(was.magic!==magic){ was.magic=magic; if(magic){ this._name=this.label(magic); this._nameAt=now; } }
    if(was.hand!==hand){ was.hand=hand; const r=hand && this.itemRec(hand); this._name=hand? (r && r.n)||hand : this.gmst('sSkillHandtohand', 'Hand-to-hand'); this._nameAt=now; }
    return this._name && now-this._nameAt<this.NAME_FOR? this._name : '';
  },
  /** The name of a newly readied weapon or spell at the bars' side. */
  draw(A){
    const h=typeof WgPlay==='object' && WgPlay._hud; if(!h) return;
    let b=this._box;
    if(!b || b.parentNode!==h){
      b=this._box=document.createElement('div'); b.className='wpn';
      b.style.cssText='position:absolute;left:160px;bottom:14px;padding:2px 6px;background:rgba(0,0,0,.55);border:1px solid rgba(223,201,159,.55);font-size:11px';
      h.appendChild(b);
    }
    const text=this.nameNow(A, performance.now()/1000);
    if(b.hidden===!text && b.textContent===text) return;
    b.hidden=!text; b.textContent=text;
  },
  /** The spell list while magic is readied: a click chooses. */
  drawSpells(S, A){
    const h=typeof WgPlay==='object' && WgPlay._hud; if(!h) return;
    const st=A._cb, list=st && st.magic? this.castables(S, A) : [];
    let box=this._list;
    if(!box || box.parentNode!==h){
      box=this._list=document.createElement('div'); box.className='spl';
      box.style.cssText='position:absolute;left:8px;bottom:104px;max-height:40%;overflow:auto;pointer-events:auto;background:rgba(0,0,0,.65);border:1px solid rgba(223,201,159,.55);font-size:11px';
      h.appendChild(box); this._listSig='';
    }
    // Up for as long as a name is, from Ready Magic or another choice; the magic window has the whole of it.
    const on=st? this.inHand(st) : '', sig=list.join('|')+'/'+on, now=performance.now()/1000;
    if(sig!==this._listSig) this._listAt=now;
    box.hidden=!list.length || now-(this._listAt||0)>=this.NAME_FOR;
    if(sig===this._listSig) return;
    this._listSig=sig;
    wgSet(box, list.map((k, i)=>{
      const row=wgEl('div', {'data-spell':k, style:'padding:1px 8px;cursor:pointer'+(k===on? ';background:rgba(223,201,159,.3)' : '')}, this.label(k));
      row.addEventListener('click', ()=>this.pick(i));
      return row;
    }));
  },
  label(k){ if(!k.startsWith('item:')){ const s=typeof WgMenus==='object' && WgMenus.rec? WgMenus.rec('spells', k) : null; return (s && s.n)||k; } const r=this.itemRec(k.slice(5)); return (r && r.n)||k.slice(5); },
  hurtFlash(){
    const h=typeof WgPlay==='object' && WgPlay._hud; if(!h || !h.animate) return;
    const d=document.createElement('div');
    d.style.cssText='position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(160,0,0,.35)';
    h.appendChild(d);
    d.animate([{opacity:1}, {opacity:0}], 400).onfinish=()=>d.remove();
  },
  died(A){
    if(this._panel) return;
    const d=this._panel=document.createElement('div'); d.id='wgPlayDead';
    d.style.cssText='position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:320;background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:var(--r-box);padding:14px 18px;text-align:center';
    const again=wgEl('button', {class:'btn pri', id:'plAgain'}, 'Reload from the start'), load=wgEl('button', {class:'btn dim', id:'plLoad'}, 'Load a save…');
    again.onclick=()=>this.restart();
    load.onclick=()=>this.loadSave();
    // Play's own saves (95_wg_play_save.js): the load list over the panel's place; its Cancel brings the panel back.
    const mine=typeof WgPlaySave==='object'? wgEl('button', {class:'btn dim', id:'plLoadGame'}, 'Load game') : null;
    if(mine) mine.onclick=()=>{ this.closePanel(); WgPlaySave.loadMenu(()=>this.died(A)); };
    wgSet(d, [wgEl('h2', null, 'You have died'), wgEl('div', {style:'display:flex;gap:8px;justify-content:center'}, again, mine, load)]);
    document.body.appendChild(d);
  },
  closePanel(){ if(this._panel){ this._panel.remove(); this._panel=null; } },
  /** The world back as the load order has it: the Scripts' state, the arrows in flight, the player's actor. */
  reset(){
    this.closePanel();
    const S=this.S(); if(S && S.reset) S.reset(false);
    if(typeof WgCombat==='object') WgCombat.arrows.length=0;
    this._noTrap.clear(); this._ref.clear(); this._asking.clear();
    this._everyone=''; this._hp=null;
  },
  async restart(){
    const form=typeof WgPlay==='object' && WgPlay.session && WgPlay.session.form; if(!form) return false;
    this.wipe();
    await WgPlay.start(form);
    return true;
  },
  /** The session ended cleanly (95_wg_play_save.js `wipe`), or the world reset where that file is not loaded. */
  wipe(){ if(typeof WgPlaySave==='object' && WgPlaySave.wipe) WgPlaySave.wipe(); else this.reset(); },
  async loadSave(){
    this.wipe();
    WgPlay.card();
    await WgPlay.fromSave(WgPlay._card);
  },

  /* ---- Play's hooks (95_wg_play.js) --------------------------------------------------------- */

  /** Whether the body may not move (dead, knocked down or out). */
  stuck(){ const A=this.player(); return !!(A && (A.dead || A.out || A.down>0)); },
  /** Play holds the screen: the Scripts run (its AI and the fight are theirs), and Use and Ready Weapon are read. */
  begin(){
    const S=this.S();
    if(S){
      if(!S.on && S.setOn){ S.setOn(true); if(S._el) S._el.hidden=true; }
      S.paused=false;
      this._paused=false;
    }
    this.end();
    const move=['forward', 'back', 'left', 'right'];
    const typing=t=>t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable);
    this._kd=e=>{
      if(typing(e.target)) return;
      const acts=WgPlay.actionsFor(e.code);
      for(const a of acts) if(move.includes(a)) this.held.add(a);
      if(e.repeat) return;
      if(acts.includes('readyItem')){ e.preventDefault(); this.toggle(); }
      if(acts.includes('rest') && this.rest()) e.preventDefault();
      if(acts.includes('readyMagic')){ e.preventDefault(); this.toggleMagic(); }
      if(acts.includes('use') && this.press()) e.preventDefault();
    };
    this._ku=e=>{ const acts=WgPlay.actionsFor(e.code); for(const a of acts) this.held.delete(a); if(acts.includes('use')) this.release(); };
    // The mouse: a button pressed while another is down (the look) comes as a pointermove that names it.
    this._pd=e=>{
      const b=WgPlay.mouseOf('use'), dom=b===1? 2 : b===2? 1 : b;
      if(dom==null || e.button!==dom) return;
      const bit=dom===2? 2 : dom===1? 4 : 1;
      if(!(e.buttons&bit)){ this.release(); return; }
      if(!(App.R && e.target===App.R.cv)) return;
      if(this.press()){ e.preventDefault(); e.stopPropagation(); }
    };
    this._pu=e=>{ const b=WgPlay.mouseOf('use'), dom=b===1? 2 : b===2? 1 : b; if(e.button===dom) this.release(); };
    this._blur=()=>this.held.clear();
    window.addEventListener('keydown', this._kd); window.addEventListener('keyup', this._ku);
    window.addEventListener('pointerdown', this._pd, true); window.addEventListener('pointermove', this._pd, true);
    window.addEventListener('pointerup', this._pu, true); window.addEventListener('blur', this._blur);
  },
  end(){
    if(this._kd){
      window.removeEventListener('keydown', this._kd); window.removeEventListener('keyup', this._ku);
      window.removeEventListener('pointerdown', this._pd, true); window.removeEventListener('pointermove', this._pd, true);
      window.removeEventListener('pointerup', this._pu, true); window.removeEventListener('blur', this._blur);
      this._kd=null;
    }
    this.held.clear();
  },
  /** Leaving Play: the world it started stands still until Play is entered again. */
  leave(){
    this.end(); this.closePanel();
    const S=this.S(); if(S && S.on){ S.paused=true; this._paused=true; }
  },
  /** The start form's rows: the difficulty, and what to have equipped. */
  cardRows(form){
    const out=wgEl('span', {class:'hint'}, ' '+this.difficulty());
    const slider=wgEl('input', {type:'range', id:'plDifficulty', min:-100, max:100, step:1, value:this.difficulty()});
    slider.oninput=()=>{ this.setDifficulty(slider.value); out.textContent=' '+this.difficulty(); };
    const row=(l, c)=>wgEl('div', {class:'pr'}, wgEl('label', null, l), c);
    return [row('Difficulty', wgEl('div', null, slider, out)),
      row('Equipped', wgEl('input', {type:'text', id:'plGear', class:'fld', value:(form && form.gear)||'', placeholder:'item ids, comma separated', spellcheck:'false'})),
      row('Spells', wgEl('input', {type:'text', id:'plSpells', class:'fld', value:(form && form.spells)||'', placeholder:'spell ids, comma separated', spellcheck:'false'}))];
  },
  FIDELITY:['Fighting: the player strikes, blocks and takes blows by the NPCs\' own rules, with the critical strike and the difficulty (r52_combat). Ready Weapon and Use work; the draw, the swing and the cast take the first-person animation\'s text key times and play its sounds, with the swish, draw and put-away, hit, block and miss sounds; the body plays them (95_wg_play_body.js). The key names and times were checked against a real install\'s first-person .kf (r55); how it looks and sounds in play was not. The hit cone\'s up and down test is taken as the view against the target\'s body.',
    'Locks and crime: a door or container takes the plugins\' lock, key and trap; a lockpick or probe is worn as a weapon and used with Use; opening another\'s is no crime, picking its lock or using its bed is trespass, taking from it theft. A stolen thing marks every one like it, as the game does; who it is from knows it when it is offered, and paying a fine or jail takes it to the prison\'s stolen goods chest (any one: which prison is not kept).',
    'Skills and levels: weapon and hand to hand hits, blocks, hits on armor, casts, locks, probes, running, swimming, jumps, falls, sneaking unnoticed near someone and persuasion raise skills by the game\'s requirement and counters. A level is taken after a sleep (95_wg_play_rest.js).',
    'Magic: Ready Magic and Use cast by the NPCs\' rules; the spell or item is picked in the magic window, an enchanted item is used or strikes with its own charge, and recharges; what is worn with a constant effect takes hold on the player, an attribute it raises not raising health, magicka or fatigue with it; a power comes back 24 game hours after. Spells known: the form\'s ids, AddSpell\'s and a Morrowind save\'s.'],
};
if(typeof WgPlay==='object'){
  WgPlay.skillUse=(skill, amount)=>WgPlayFight.skillUse(skill, amount);
  if(WgPlay.FIDELITY) WgPlay.FIDELITY.push(...WgPlayFight.FIDELITY);
}
