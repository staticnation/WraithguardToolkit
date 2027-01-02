/* (resist.test.js: the setup is combat.test.js's.) A melee fight (92_wg_combat.js; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md) and the enemies behind it (73_wg_scripts.js `enemyAdd`,
   `retarget`, `combatEnd`, `hurt`): the reach, the stance, the swing's type and strength, the hit and block chances, the
   damage through armor, a fist on fatigue, the knockdown, the death group; StartCombat, a blow drawing the victim in,
   StopCombat by ally groups, a death taking the body out of every list; and two NPCs fighting until one falls. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('duelist_a', 'a1', [0, 0, 0]), ref('duelist_b', 'b1', [0, 1000, 0]), ref('mudcrab', 'c1', [5000, 0, 0])] }];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: -9000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('19_wg_codepatch.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('92_wg_combat.js') + '\n' + src('93_wg_magic.js'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat;
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  let rolls = []; const rng = () => (rolls.length ? rolls.shift() : 0.5);
  C.rng = rng;

  // The scene's tables as the program sends them (`readScene`): two NPCs with skills, a longsword, a spear, a shield.
  const skills = (o) => { const s = new Array(27).fill(20); for (const [k, v] of Object.entries(o)) s[+k] = v; return s; };
  const attrs = (str, agi, end, luck) => [str, 40, 40, agi, 50, end, 40, luck];
  const got = S.readScene({
    actors: [['duelist_a', 'NPC_', 1], ['duelist_b', 'NPC_', 1], ['mudcrab', 'CREA', 1]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [1, 100], [1, 50], [1, 200], [2, 30], [2, 0], [2, 50]],
    actor_fight: [[0, 0, 0, 0, ...attrs(60, 50, 50, 40), 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, ...attrs(40, 60, 50, 40), 0, 0, 0, 0, 0, 0], [2, 1, 0, 30, ...attrs(30, 30, 30, 30), 1, 5, 2, 8, 3, 9]],
    actor_skills: [[0, ...skills({ 5: 60, 0: 30 })], [1, ...skills({ 7: 55, 0: 40 })]],
    actor_gear: [[0, 'iron longsword', 12.5, 1], [1, 'iron spear', 8, 0]],
    weapons: [['iron longsword', 1, 2, 12, 3, 10, 1, 8, 1.35, 1, 20, 400, 0], ['iron spear', 6, 2, 4, 2, 4, 4, 15, 1, 1.8, 13, 300]],
    actor_armor: [[0, 1, 10, 100], [1, 1, 10, 100]],
    // B: an ability's Resist Fire 30, a worn ring's Resist Normal Weapons 50.
    actor_resists: [[1, 3, 30, 0], [1, 12, 0, 50]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, w] of Object.entries(got.weapons)) S.weapons.set(id, w);
  t.ok(got.actors.duelist_a.fighter.attrs[0] === 60 && got.actors.duelist_a.skills[5] === 60 && got.actors.duelist_a.gear.weapon === 'iron longsword' && got.actors.mudcrab.fighter.creature && got.actors.mudcrab.fighter.attacks[2][1] === 9 && got.weapons['iron spear'].reach === 1.8,
    'the fight tables ride to the page: ' + JSON.stringify([got.actors.duelist_a.gear, got.actors.mudcrab.fighter.attacks]));
  const ta = { key: 'a1', id: 'duelist_a', ref: cells[0].refs[0] }, tb = { key: 'b1', id: 'duelist_b', ref: cells[0].refs[1] }, tc = { key: 'c1', id: 'mudcrab', ref: cells[0].refs[2] };
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), M = S.actorOf(tc, true);

  // ---- the slots (cs-ghidra/archive/r40_combat.md 1): the ability always; the ring on from load, off after a fight, back at the next
  // (cs-ghidra/archive/r52_followups.md 1).
  t.ok(B.fight.resist[3] === 30 && C.resist(B, 3) === 30 && C.resist(B, 12) === 50, 'Resist Fire 30 from the ability; the ring\'s Resist Normal Weapons 50 is on from load');
  S.enemyAdd(B, ta);
  t.ok(C.resist(B, 12) === 50, 'in a fight the ring is still on, once');
  // A weapon blow: x (1 - 50/100) before armor; a fist is not reduced.
  B.fight.armor = []; const sw = { lo: 10, hi: 10, type: 'chop' };
  const hit = C.damage(A, B, sw, 1);
  t.ok(Math.abs(hit.raw - 10 * (0.5 + 0.6) * C.condOf(A) * 0.5) < 1e-9, 'the sword\'s damage halved by Resist Normal Weapons: ' + hit.raw);
  // r126 1 (0x5568f0): a weapon whose WPDT flag ignores the resistance (silver, dwarven, glass, ebony, daedric) is not reduced.
  t.ok(got.weapons['iron longsword'].ignores === false, 'the table\'s last column: no flag');
  S.weapons.get('iron longsword').ignores = true;
  const silver = C.damage(A, B, sw, 1);
  t.ok(Math.abs(silver.raw - 10 * (0.5 + 0.6) * C.condOf(A)) < 1e-9 && !silver.immune, 'a flagged weapon: Resist Normal Weapons does not count: ' + silver.raw);
  S.weapons.get('iron longsword').ignores = false;
  {
    const keep = B.fight.resist[12]; B.fight.resist[12] = 50; B._enchOn = false; B.fight.resist[12] = 100;
    const nil = C.damage(A, B, sw, 1);
    t.ok(nil.raw === 0 && nil.immune === true, 'at exactly 100: nothing, and the blow says so for the player\'s message: ' + JSON.stringify([nil.raw, nil.immune]));
    B.fight.resist[12] = keep;
  }
  // An arrow (r126 1): the resistance counts only when neither the bow nor the arrow is enchanted or flagged.
  {
    S.weapons.set('long bow', { kind: 9, attack: [1, 10, 0, 0, 0, 0], speed: 1, reach: 1, weight: 8, health: 500, enchant: false, ignores: false });
    S.weapons.set('iron arrow', { kind: 12, attack: [1, 5, 0, 0, 0, 0], speed: 1, reach: 1, weight: 0.1, health: 0, enchant: false, ignores: false });
    S.weapons.set('silver arrow', { kind: 12, attack: [1, 5, 0, 0, 0, 0], speed: 1, reach: 1, weight: 0.1, health: 0, enchant: false, ignores: true });
    const keepR = B.fight.resist[12], keepA = B.fight.armor, keepE = A.enemies;
    B.fight.resist[12] = 50; B._enchOn = false; B.fight.armor = []; A.enemies = [tb];
    const shot = ammo => { const hp = B.hp = 100; rolls = [0, 0.99, 0.99, 0.99, 0.99]; C.arrowLands(S, { shooter: A, dmg: 10, s: 1, ammo, bow: 'long bow', p: [0, 0, 0] }, { hit: B }); return hp - B.hp; };
    const iron = shot('iron arrow'), silverShot = shot('silver arrow');
    t.ok(Math.abs(iron - 5) < 0.11 && Math.abs(silverShot - 10) < 0.11, 'an iron arrow halved by Resist Normal Weapons 50, a silver one whole: ' + [iron, silverShot]);
    B.fight.resist[12] = keepR; B.fight.armor = keepA; A.enemies = keepE; B.hp = 100; B.dead = false;
  }
  // r127 1: every contact ends a shot, a wall too: each step of the flight is asked of the collision world.
  {
    const keepW = ctx.WgWalk;
    const flyAt = wall => {
      ctx.WgWalk = wall ? { aiWorld: () => ({}), rayIn: (W, o, d, max) => (o[0] < 100 && o[0] + d[0] * max >= 100 ? { t: (100 - o[0]) / d[0] } : null) } : undefined;
      C.arrows.length = 0; logged.length = 0;
      const a = { p: [0, 5000, 100], v: [1000, 0, 0], shooter: A, dmg: 10, s: 1, ammo: 'iron arrow', bow: 'long bow', trail: [[0, 5000, 100]], flown: 0 };
      C.arrows.push(a); C.arrowsFrame(S, 0.2);
      return { x: a.p[0], gone: !C.arrows.includes(a), said: logged.join(' | ') };
    };
    const open = flyAt(false), hit = flyAt(true);
    t.ok(!open.gone && open.x > 190, 'nothing in the way: it flies on: ' + JSON.stringify(open));
    t.ok(hit.gone && Math.abs(hit.x - 100) < 1e-6 && /hits a wall/.test(hit.said), 'a wall at x = 100: it ends there: ' + JSON.stringify(hit));
    ctx.WgWalk = keepW; C.arrows.length = 0;
  }
  S.combatEnd(B);
  t.ok(C.resist(B, 12) === 0, 'the fight over: the ring comes off (unpatched)');
  S.enemyAdd(B, ta); t.ok(C.resist(B, 12) === 50, 'the next fight: it is back'); S.combatEnd(B);
  ctx.WgCodePatch.forced[190] = true; S.enemyAdd(B, ta); S.combatEnd(B);
  t.ok(C.resist(B, 12) === 50, 'fix 190 on: it stays after the fight');
  ctx.WgCodePatch.forced = {}; B._enchOn = false;

  // ---- the worn constant enchantments' other effects (cs-ghidra/archive/r40_combat.md 1.2): off after a fight, on with the next.
  B.fight.enchFx = [[79, 3, -1, 20], [83, -1, 5, 10], [80, -1, -1, 25], [40, -1, -1, 30], [45, -1, -1, 5], [17, 6, -1, 50]];
  const agi0 = C.attr(B, 3), lb0 = B.fight.skills[5], hp0 = B.hp, per0 = C.attr(B, 6);
  t.ok(ctx.WgMagic.chameleon(B) === 0, 'after a fight: none of it');
  S.enemyAdd(B, ta);
  t.ok(C.attr(B, 3) === agi0 + 20 && B.fight.skills[5] === lb0 + 10 && B.hp === hp0 + 25 && ctx.WgMagic.chameleon(B) === 30 && ctx.WgMagic.paralyzed(B) && C.attr(B, 6) === Math.max(0, per0 - 50),
    'in a fight: Agility +20, Long Blade +10, health +25 (no cap), Chameleon 30, Paralyze, Personality drained: ' + [C.attr(B, 3), B.fight.skills[5], B.hp, ctx.WgMagic.chameleon(B), C.attr(B, 6)]);
  S.enemyAdd(B, tc); t.ok(C.attr(B, 3) === agi0 + 20, 'a second enemy puts nothing on again');
  S.combatEnd(B);
  t.ok(C.attr(B, 3) === agi0 && B.fight.skills[5] === lb0 && B.hp === hp0 && ctx.WgMagic.chameleon(B) === 0 && !ctx.WgMagic.paralyzed(B) && C.attr(B, 6) === per0,
    'the fight over: all of it off, exactly: ' + [C.attr(B, 3), B.fight.skills[5], B.hp, C.attr(B, 6)]);
  ctx.WgCodePatch.forced[190] = true; S.enemyAdd(B, ta); S.combatEnd(B);
  t.ok(C.attr(B, 3) === agi0 + 20, 'fix 190: kept after the fight');
  ctx.WgCodePatch.forced = {}; S.enemyAdd(B, ta); B._enchOn = true; ctx.WgCombat.enchApply(S, B, false); B._enchOn = false; S.combatEnd(B);
  t.ok(C.attr(B, 3) === agi0, 'taken off');
  B.fight.enchFx = null;

  // ---- an effect's roll: the slot plus a saving throw under one point (Fire Damage on B, a spell-less source).
  rolls = [0.99]; const r = C.resistRoll(A, B, 14, null);
  t.ok(r >= 30 && r < 31, 'Fire Damage on B: its 30 plus under one point: ' + r);
  t.ok(C.resistRoll(A, B, 23, null) === 0, 'Damage Health consults no slot');
  rolls = [0.99]; t.ok(C.resistRoll(A, B, 22, null) < 1, 'Drain Health: Resist Magicka (none) only');
  // Fire Damage 20, no duration: 20 x (1 - r/100).
  const hp = B.hp; rolls = [0, 0.5]; C.effects(S, A, B, [[14, 0, 1, 0, 0, 20, 20]], null);
  t.ok(B.hp < hp - 13 && B.hp > hp - 14.1, 'Fire Damage 20 on Resist Fire 30: about 14 lost: ' + (hp - B.hp));
  B.hp = hp;
  // A Weakness to Fire 50 for 2 s (Resist Magicka 0): in the slot while it runs, taken back exactly.
  rolls = [0, 0.5]; C.effects(S, A, B, [[28, 0, 2, 0, 2, 50, 50]], null);
  t.ok(Math.abs(C.resist(B, 3) - (30 - 50)) < 1e-9, 'Weakness to Fire 50: the slot at -20');
  C.dotsFrame(S, B, 1); t.ok(Math.abs(C.resist(B, 3) + 20) < 1e-9, 'still running after 1 s');
  C.dotsFrame(S, B, 1.5); t.ok(Math.abs(C.resist(B, 3) - 30) < 1e-9, 'ended: back to 30');
  // Resisted whole: Resist Fire 100 lands nothing.
  B.fight.resist[3] = 100; rolls = [0.5]; C.effects(S, A, B, [[14, 0, 1, 0, 0, 20, 20]], null);
  t.ok(B.hp === hp && logged.some(l => /resists/.test(l)), 'at 100 the effect does not land');
  // Paralyze is a chance: resisted when the roll less the slot is under the saving throw.
  B.fight.resist[10] = 0; rolls = [0.99]; t.ok(C.resistRoll(A, B, 45, null) === 0, 'Paralyze, a high roll over the save: not resisted');
  rolls = [0]; t.ok(C.resistRoll(A, B, 45, null) === 100, 'a low roll under the save: resisted whole');

  // ---- Absorb Fatigue 10, no duration (cs-ghidra/archive/r40_combat.md 5): B loses what A gains, A up to its most.
  B.fight.resist[3] = 30; A.fp = 150; B.fp = 100; A.max[2] = 155;
  rolls = [0, 0.5]; C.effects(S, A, B, [[88, 0, 1, 0, 0, 10, 10]], null);
  t.ok(Math.abs(B.fp - 90) < 1e-9 && A.fp === 155, 'Absorb Fatigue 10: B 100 to 90, A 150 to its most 155: ' + [B.fp, A.fp]);
  // Over 2 s: re-rolled each frame, x the frame's seconds, the same amount each way.
  A.fp = 50; B.fp = 100; rolls = [0]; C.effects(S, A, B, [[88, 0, 1, 0, 2, 10, 10]], null);
  C.dotsFrame(S, B, 1); C.dotsFrame(S, B, 1);
  t.ok(Math.abs(B.fp - 80) < 1e-9 && Math.abs(A.fp - 70) < 1e-9, 'Absorb Fatigue 10 for 2 s: 20 each way: ' + [B.fp, A.fp]);

  // ---- Absorb Attribute and Skill (85, 89; cs-ghidra/archive/r40_combat.md 5): once at the start, back at the end.
  rolls = [0, 0.5]; C.effects(S, A, B, [[85, 0, 1, 0, 2, 10, 10, -1]], null);
  t.ok(C.attr(B, 0) === 30 && C.attr(A, 0) === 70 && S.statsOf(B).attr[0] === 30, 'Absorb Strength 10: B 40 to 30, A 60 to 70: ' + [C.attr(B, 0), C.attr(A, 0)]);
  C.dotsFrame(S, B, 1); t.ok(C.attr(B, 0) === 30, 'still absorbed after 1 s (no change per frame)');
  C.dotsFrame(S, B, 1.5); t.ok(C.attr(B, 0) === 40 && C.attr(A, 0) === 60 && !B.dots.some(x => x.fam), 'ended: both back');
  // Long Blade (skill 5): B's 20 to 10, A's 60 to 70 (its sword's skill); its hit chance follows.
  const hc = C.hitChance(A, B);
  S.spellDefs.set('absorb_blade', { kind: 0, cost: 5, flags: 0, effects: [[89, -1, 1, 0, 2, 10, 10, 5]] });
  rolls = [0, 0.5]; C.effects(S, A, B, [[89, -1, 1, 0, 2, 10, 10, 5]], 'absorb_blade');
  t.ok(B.fight.skills[5] === 10 && C.skill(A) === 70 && C.hitChance(A, B) === Math.round(hc + 10 * C.ft(A)), 'Absorb Long Blade 10: A fights at 70: ' + [B.fight.skills[5], C.skill(A)]);
  // Floored at 0, given back no higher than before; a Dispel ends it early and gives it back.
  S.spellDefs.set('drain_str', { kind: 0, cost: 5, flags: 0, effects: [[85, 0, 1, 0, 30, 50, 50, -1]] });
  S.statsOf(B).attr[0] = 5;
  rolls = [0.99, 0.5]; C.effects(S, A, B, [[85, 0, 1, 0, 30, 50, 50, -1]], 'drain_str');
  const got85 = B.dots.find(x => x.e === 85);
  t.ok(C.attr(B, 0) === 0 && Math.abs(C.attr(A, 0) - (60 + got85.v)) < 1e-9, 'B floored at 0; A gains the whole roll (' + got85.v + ')');
  rolls = [0, 0.5, 0]; C.effects(S, A, B, [[57, 0, 1, 0, 0, 100, 100]], null);
  t.ok(C.attr(B, 0) === 5 && C.attr(A, 0) === 60 && B.fight.skills[5] === 20 && C.skill(A) === 60 && !B.dots.some(x => x.fam), 'Dispel 100: Strength back to 5 (not past it), both Absorbs undone: ' + [C.attr(B, 0), C.attr(A, 0), B.fight.skills[5], C.skill(A)]);
  S.statsOf(B).attr[0] = 40;

  // ---- the heal and buff choice (cs-ghidra/archive/r40_combat.md 2): a 33% roll; health under half: Absorb, Fortify or Restore Health.
  S.spellDefs.set('heal_small', { kind: 0, cost: 5, flags: 0, effects: [[75, 0, 0, 0, 0, 10, 10]] });
  S.spellDefs.set('heal_big', { kind: 0, cost: 12, flags: 0, effects: [[75, 0, 0, 0, 0, 30, 30]] });
  S.spellDefs.set('fire_bite', { kind: 0, cost: 6, flags: 0, effects: [[14, 0, 1, 0, 0, 5, 5]] });
  A.fight.spells = ['heal_small', 'heal_big', 'fire_bite']; A.mp = 50; A.max[1] = 50; A.hp = A.max[0] * 0.4;
  const pickScore = k => S.spellDefs.get(k).cost * C.castChance(A, k);
  rolls = [0.5]; t.ok(C.utilityPick(S, A, B) === null, 'the roll 50 is not under 33: nothing');
  rolls = [0.1]; const u = C.utilityPick(S, A, B);
  const better = pickScore('heal_big') >= pickScore('heal_small') ? 'heal_big' : 'heal_small';
  t.ok(u === better, 'health 40%: the heal with the best cost x chance: ' + u + ' (' + [pickScore('heal_small'), pickScore('heal_big')] + ')');
  A.hp = A.max[0]; rolls = [0.1]; t.ok(C.utilityPick(S, A, B) === null, 'healthy, the target not casting: nothing');
  A.mp = 4; A.hp = A.max[0] * 0.4; rolls = [0.1]; t.ok(C.utilityPick(S, A, B) === null, 'magicka 4: neither heal is affordable');
  A.mp = 50; A._cb = { timer: 0, th: 0, mode: null, drawn: false }; rolls = [0.1]; C.decide(S, A, B);
  t.ok(A._cb.mode === 'util' && C.reachFor(A) === Infinity, 'decided: a heal, cast at any distance');

  // ---- cures (cs-ghidra/archive/r40_combat.md 2.3): a Fire Damage running on A (10 for 5 s: 50, no roll) is countered by Resist Fire;
  // a Dispel whose most (5) is under the effect's magnitude is passed over.
  A.hp = A.max[0];
  S.spellDefs.set('resist_fire', { kind: 0, cost: 8, flags: 0, effects: [[90, 0, 0, 0, 30, 20, 20]] });
  S.spellDefs.set('dispel_weak', { kind: 0, cost: 30, flags: 0, effects: [[57, 0, 0, 0, 0, 5, 5]] });
  A.fight.spells = ['resist_fire', 'dispel_weak']; A.dots = [];
  rolls = [0, 0.5]; C.effects(S, B, A, [[14, 0, 1, 0, 5, 10, 10]], null);
  t.ok(A.dots.length === 1 && A.dots[0].dur === 5, 'a Fire Damage for 5 s running on A');
  rolls = [0.1]; t.ok(C.utilityPick(S, A, B) === 'resist_fire', 'a fire on it: Resist Fire, not the weak Dispel');
  A.dots[0].mag = 4; A.dots[0].lo = A.dots[0].hi = 4;
  rolls = [0.1, 0.5]; t.ok(C.utilityPick(S, A, B) === null, 'a small one (4 x 5 under 26): only on rand % 100 < 25');
  rolls = [0.1, 0.2]; t.ok(C.utilityPick(S, A, B) === 'dispel_weak', 'on the 25% roll: Dispel 5 now holds it (cost 30 beats 8)');
  A.dots = []; A._rs = new Array(13).fill(0);

  // ---- summons and Bound items (2.1): no roll, after the heal choice; a summon comes within 1024 to cast.
  S.spellDefs.set('summon_scamp', { kind: 0, cost: 20, flags: 0, effects: [[102, 0, 0, 0, 60, 1, 1]] });
  S.spellDefs.set('bound_dagger', { kind: 0, cost: 10, flags: 0, effects: [[120, 0, 0, 0, 60, 1, 1]] });
  A.fight.spells = ['bound_dagger', 'summon_scamp'];
  t.ok(C.summonPick(S, A) === 'summon_scamp' && C.boundPick(S, A) === 'bound_dagger', 'a summon and a Bound Dagger known');
  A._cb = { timer: 0, th: 0, mode: null, drawn: false }; rolls = [0.5]; C.decide(S, A, B);
  t.ok(A._cb.mode === 'util' && A._cb.spell === 'summon_scamp' && C.reachFor(A) === 1024, 'the 33% roll failed: the summon, cast within 1024');
  A._mg = [{ e: 102, ref: { key: 'scr:1' }, left: 60 }];
  A._cb = { timer: 0, th: 0, mode: null, drawn: false }; rolls = [0.5]; C.decide(S, A, B);
  t.ok(A._cb.spell === 'bound_dagger' && C.reachFor(A) === Infinity, 'its scamp already out: the Bound Dagger, at any distance');
  A._mg = []; A.mp = 5; t.ok(C.summonPick(S, A) === null && C.boundPick(S, A) === null, 'magicka 5: neither affordable');
  A.mp = 50;
  // ---- the mode checked before each step (0x539410; cs-ghidra/archive/r131_combat_functions.md 4): a Target spell or a summon's
  // approach is dropped while a summon is out, a Target spell also when the target is deep.
  S.spellDefs.set('fire_dart', { kind: 0, cost: 6, flags: 0, effects: [[14, 0, 2, 0, 0, 5, 5]] });
  A._cb = { timer: 0, th: 0, mode: 'spell', spell: 'fire_dart', drawn: true };
  t.ok(!C.modeDropped(S, A, B.t), 'a Target spell, no summon out, the target dry: kept');
  A._mg = [{ e: 102, ref: { key: 'scr:1' }, left: 60 }];
  t.ok(C.modeDropped(S, A, B.t), 'its scamp out: dropped, chosen again');
  A._cb = { timer: 0, th: 0, mode: 'util', spell: 'summon_scamp', reach: 1024, drawn: true };
  t.ok(C.modeDropped(S, A, B.t), 'a summon\'s approach with one out: dropped (mode 6 ends once it is there)');
  A._cb = { timer: 0, th: 0, mode: 'spell', spell: 'fire_bite', drawn: true };
  t.ok(!C.modeDropped(S, A, B.t), 'a Touch spell: not asked');
  A._mg = []; A._cb = { timer: 0, th: 0, mode: 'spell', spell: 'fire_dart', drawn: true };
  ctx.App.R.water = { z: 100 + 0.9 * 128 + 64 + 1 }; const bz = S.posOf(B.t)[2];
  ctx.App.R.water.z = bz + 0.9 * 128 + 64 + 1; t.ok(C.modeDropped(S, A, B.t), 'the target past its swim height and 64: dropped');
  ctx.App.R.water.z = bz + 0.9 * 128 + 64 - 1; t.ok(!C.modeDropped(S, A, B.t), 'just under it: kept');
  delete ctx.App.R.water; A._cb = { timer: 0, th: 0, mode: null, drawn: false };

  // ---- potions (2.6): before the spells, no roll, no magicka; the highest value; one drunk, then decided again.
  S.potionDefs.set('p_heal', { value: 35, effects: [[75, 0, 0, 0, 0, 20, 20]] });
  S.potionDefs.set('p_heal_big', { value: 60, effects: [[75, 0, 0, 0, 0, 40, 40]] });
  S.potionDefs.set('p_fire_ward', { value: 10, effects: [[90, 0, 0, 0, 30, 50, 50]] });
  S.potionDefs.set('p_bound', { value: 5, effects: [[121, 0, 0, 0, 30, 1, 1]] });
  A.items.set('p_heal', 2); A.items.set('p_heal_big', 1); A.items.set('p_fire_ward', 1);
  A.hp = A.max[0];
  t.ok(C.potionPick(S, A, B) === null, 'healthy, nothing on it: no potion');
  A.hp = A.max[0] * 0.4;
  t.ok(C.potionPick(S, A, B) === 'p_heal_big', 'under half health: the dearer Restore Health');
  A.items.set('p_bound', 1); t.ok(C.potionPick(S, A, B) === 'p_heal_big', 'one best runs through every search: the dearer potion, not the Bound item\'s');
  S.potionDefs.get('p_bound').value = 60; t.ok(C.potionPick(S, A, B) === 'p_bound', 'a tie: the earlier search (the Bound items\')');
  S.potionDefs.get('p_bound').value = 0; A.hp = A.max[0]; t.ok(C.potionPick(S, A, B) === null, 'a potion of value 0 is never taken');
  A.hp = A.max[0] * 0.4; S.potionDefs.get('p_bound').value = 5; A.items.delete('p_bound');
  S.potionDefs.set('p_shield', { value: 90, effects: [[3, 0, 0, 0, 30, 10, 10]] }); A.items.set('p_shield', 1);
  t.ok(C.potionPick(S, A, B, 0) === 'p_heal_big' && C.potionPick(S, A, B, 1) === 'p_shield', 'a situational buff only in its mode: Shield with a weapon in hand');
  A.items.delete('p_shield');
  A._cb = { timer: 0, th: 0, mode: null, drawn: false }; C.decide(S, A, B);
  t.ok(A._cb.mode === 'drink' && A._cb.potion === 'p_heal_big', 'decided: drink it');
  const hp1 = A.hp; rolls = [0, 0.5]; C.step(S, A, tb, B, 0.05, 100, 200);
  t.ok(Math.abs(A.hp - (hp1 + 40)) < 1e-9 && !A.items.has('p_heal_big') && A._cb.mode === null, 'drunk: health +40, the bottle gone, the mode cleared: ' + A.hp);
  A.hp = A.max[0];
  rolls = [0, 0.5]; C.effects(S, B, A, [[14, 0, 1, 0, 5, 10, 10]], null);
  t.ok(C.potionPick(S, A, B) === 'p_fire_ward', 'a fire on it: the Resist Fire potion');
  A._inForce = new Map([['p_fire_ward', C.clock() + 30]]);
  t.ok(C.potionPick(S, A, B) === null, 'one already in force is passed over');
  A._inForce = new Map(); A.dots = []; A._rs = new Array(13).fill(0);
  for (const k of ['p_heal', 'p_fire_ward']) A.items.delete(k);
  A._cb = null; A.fight.spells = ['heal_small', 'heal_big', 'fire_bite'];

  // ---- Dispel and Cure Poison (cs-ghidra/archive/r45_magic.md 2).
  B.dots = []; B._rs = new Array(13).fill(0); B.fight.resist[3] = 0; B.fight.resist[9] = 0;
  rolls = [0, 0.5]; C.effects(S, A, B, [[27, 0, 1, 0, 5, 2, 2]], 'venom');
  rolls = [0, 0.5]; C.effects(S, A, B, [[28, 0, 1, 0, 5, 20, 20]], 'weak');
  t.ok(B.dots.length === 2 && Math.abs(C.resist(B, 3) + 20) < 1e-9, 'a Poison and a Weakness to Fire running');
  rolls = [0, 0.5]; C.effects(S, A, B, [[72, 0, 1, 0, 0, 1, 1]], null);
  t.ok(B.dots.length === 1 && B.dots[0].e === 28, 'Cure Poison: the Poison off, the Weakness stays');
  rolls = [0, 0.5, 0]; C.effects(S, A, B, [[57, 0, 1, 0, 0, 100, 100]], null);
  t.ok(B.dots.length === 0 && Math.abs(C.resist(B, 3)) < 1e-9, 'Dispel 100: the Weakness off, its slot given back');

  // ---- cs-ghidra/archive/r48_harmful.md: the resist slots are integers; every harmful effect with a counter row is cured.
  B.dots = []; B._rs = new Array(24).fill(0); B.fight.resist[3] = 0;
  const rr = C.resistRoll; C.resistRoll = () => 33;
  rolls = [0, 0.5]; C.effects(S, A, B, [[90, 0, 1, 0, 5, 15, 15]], null);
  t.ok(B._rs[3] === 10 && Number.isInteger(B._rs[3]), 'Resist Fire 15 less a third: 10.05 cut to 10 in the slot: ' + B._rs[3]);
  C.dotsFrame(S, B, 6); t.ok(B._rs[3] === 0 && B.dots.length === 0, 'ended: the same 10 comes off, back to 0');
  rolls = [0, 0.5]; C.effects(S, A, B, [[28, 0, 1, 0, 5, 15, 15]], null);
  t.ok(B._rs[3] === -10, 'Weakness to Fire 15 less a third: -10.05 cut toward zero to -10: ' + B._rs[3]);
  C.dotsFrame(S, B, 6); t.ok(B._rs[3] === 0, 'ended: back to 0');
  C.resistRoll = rr;

  t.ok(JSON.stringify(C.COUNTERS[7]) === '[57,8]' && JSON.stringify(C.COUNTERS[24]) === '[57,76,81,87]' && JSON.stringify(C.COUNTERS[37]) === '[57,3,5,6,4]' &&
    JSON.stringify(C.COUNTERS[45]) === '[73,57]' && JSON.stringify(C.COUNTERS[28]) === '[4,90,57]' && C.COUNTERS[12].length === 0 && C.COUNTERS[142].length === 1,
    'the counter table: Burden, Damage Magicka, Disintegrate, Paralyze, Weakness to Fire, an empty row, the last row');

  A.dots = []; A._mg = [];
  A.dots.push({ slot: 3, v: -20, mag: 20, left: 5, dur: 5, e: 28 }, { slot: 3, v: 20, mag: 20, left: 5, dur: 5, e: 90 });
  A._mg.push({ e: 45, name: 'paralyze', v: 1, left: 3, dur: 3 });
  rolls = [0.9, 0.9, 0.9, 0.9];
  t.ok(JSON.stringify(C.hurts(A)) === '[[28,20]]', 'a Weakness is cured, a Resist is not; a Paralyze of 1 for 3 s needs the 25% roll: ' + JSON.stringify(C.hurts(A)));
  rolls = [0.1, 0.1];
  t.ok(JSON.stringify(C.hurts(A)) === '[[28,20],[45,1]]', 'the 25% roll passes: the Paralyze joins');
  S.mgefInfo.set(28, { school: 0, flags: 0, base: 0, speed: 1 });
  rolls = [0.1, 0.1]; t.ok(JSON.stringify(C.hurts(A)) === '[[45,1]]', 'the effect table\'s flags win: Weakness without the Harmful bit is not harmful');
  S.mgefInfo.delete(28);
  A.dots = []; A._mg = [];
};
