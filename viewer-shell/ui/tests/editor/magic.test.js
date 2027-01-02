/* The magic effects kept on an actor (93_wg_magic.js; cs-ghidra/archive/r45_magic.md 2, 3), landed through a fight's spell
   (92_wg_combat.js `effects`): the counters (Chameleon, Invisibility, Sanctuary, Paralyze, Silence, Levitate, Jump) and
   their queries, Charm, Command, a Summon and a Bound item from the GMSTs' records, the beast race's refusal, a recast,
   Dispel by spell type and per spell, the disease cures and Remove Curse on the actor's own list, Cure Paralyzation;
   Dispel's and Remove Curse's shared numbers (cs-ghidra/archive/r70_open_rows.md: grown each frame, never reset) and fix 21;
   and the player's body (71_wg_walk.js): the fall rule, the air, Slow Fall and the player's effects. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('mage', 'a1', [0, 0, 0]), ref('khaj', 'b1', [0, 500, 0]), ref('rat', 'c1', [500, 0, 0])] }];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: -9000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    WALK: { step: 34, radius: 29, eye: 116 },   // 06_gl.js's, for the walk's rays (a summon's place)
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '19_wg_codepatch.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js', '71_wg_walk.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, M = ctx.WgMagic, W = ctx.WgWalk;
  t.ok(M.dispelChance === 0 && M.removeCurseChance === 0, 'Dispel\'s and Remove Curse\'s shared numbers are 0 as the program starts (cs-ghidra/archive/r70_open_rows.md)');
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  let rolls = []; C.rng = () => (rolls.length ? rolls.shift() : 0.5);

  // The scene's tables (`readScene`): the magic ones ride along to the defs and `WgMagic.ids`.
  const attrs = [40, 40, 40, 40, 50, 40, 40, 40];
  const got = S.readScene({
    actors: [['mage', 'NPC_', 1], ['khaj', 'NPC_', 1], ['rat', 'CREA', 1]],
    actor_stats: [[0, 100], [0, 100], [0, 100], [0, 5], [1, 100], [1, 50], [1, 100], [1, 3], [2, 30], [2, 0], [2, 50], [2, 2]],
    actor_fight: [[0, 0, 0, 0, ...attrs, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, ...attrs, 0, 0, 0, 0, 0, 0], [2, 1, 0, 30, ...attrs, 1, 5, 2, 8, 3, 9]],
    actor_gear: [[0, 'iron dagger', 0, 0]],
    weapons: [['iron dagger', 0, 2, 5, 2, 5, 2, 5, 1, 1, 3, 200, 0], ['bound_dagger', 0, 10, 20, 10, 20, 10, 20, 1, 1, 1, 0, 1]],
    magic_ids: [[102, 'scamp_summon'], [120, 'bound_dagger'], [128, 'bound_helm']],
    actor_beast: [[1]],
    actor_afflictions: [[1, 'rust chancre', 3], [1, 'corprus', 2, 1], [1, 'ash woe', 2, 0], [1, 'hex', 4, 0]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, w] of Object.entries(got.weapons)) S.weapons.set(id, w);
  M.learn(got.magic);
  t.ok(got.actors.khaj.beast && !got.actors.mage.beast && got.actors.khaj.afflictions.length === 4 && got.actors.khaj.afflictions[1][2] === true && M.ids.get(102)[0] === 'scamp_summon',
    'the magic tables ride to the defs: ' + JSON.stringify([got.actors.khaj.afflictions, [...M.ids]]));
  const ta = { key: 'a1', id: 'mage', ref: cells[0].refs[0] }, tb = { key: 'b1', id: 'khaj', ref: cells[0].refs[1] }, tc = { key: 'c1', id: 'rat', ref: cells[0].refs[2] };
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), R = S.actorOf(tc, true), P = S.actorOf({ player: true }, true);
  const spell = (k, kind, ...fx) => S.spellDefs.set(k, { kind, cost: 5, flags: 0, effects: fx });
  // [effect, attribute, range, area, duration, least, most]
  const cast = (k, D) => C.effects(S, A, D, S.spellDefs.get(k).effects, k);

  // ---- Chameleon, Invisibility, Sanctuary: the counters and their queries.
  spell('cham50', 0, [40, -1, 1, 0, 5, 50, 50]); spell('cham30', 0, [40, -1, 1, 0, 5, 30, 30]);
  rolls = [0]; cast('cham50', B);
  t.ok(M.chameleon(B) === 50 && !M.unseen(B) && Math.abs(M.alpha(B) - 0.5) < 1e-9, 'Chameleon 50: counted, still seen, alpha 0.5: ' + M.chameleon(B));
  rolls = [0]; cast('cham30', B);
  t.ok(M.chameleon(B) === 80 && M.unseen(B), 'and 30 more from another spell: 80, over 74 unseen');
  t.ok(Math.abs(M.alpha(B) - 0.25) < 1e-9, 'a model never fades below 0.25 (the sum held at 75): ' + M.alpha(B));
  M.frame(S, 4); t.ok(M.chameleon(B) === 80, 'still on after 4 s');
  M.frame(S, 1); t.ok(M.chameleon(B) === 0 && !M.has(B, 40), 'both end at 5 s, the counter back to 0');
  spell('invis', 0, [39, -1, 1, 0, 3, 0, 0]); rolls = [0]; cast('invis', B);
  t.ok(M.invisible(B) && M.unseen(B) && M.alpha(B) === 0.05, 'Invisibility (NoMagnitude): on, unseen, alpha 0.05');
  ctx.WgAI._pCham = 40; ctx.WgAI._pInvis = false;
  t.ok(M.chameleon(P) === 40 && !M.invisible(P), 'the player\'s test switch counts as Chameleon 40');
  ctx.WgAI._pCham = 5;
  t.ok(Math.abs(M.alpha(P) - 0.75) < 1e-9, 'the player shows 0.75 from its first point of Chameleon: ' + M.alpha(P));
  ctx.WgAI._pCham = 40;
  spell('sanct', 0, [42, -1, 0, 0, 10, 25, 25]); rolls = [0]; cast('sanct', P);
  t.ok(M.sanctuary(P) === 25, 'Sanctuary 25 on the player');
  ctx.WgAI._pCham = 0;

  // ---- Area in a fight (cs-ghidra/magic.md 3.4, combat.md 15): every other living actor within area x 22.1 units of the
  // impact, the caster and the one hit left out, each with its own entry.
  spell('chamTouchArea', 0, [40, -1, 1, 33, 5, 30, 30]);   // Touch Chameleon 30, area 33 feet (729 units)
  rolls = [0, 0, 0, 0, 0, 0];
  C.castLands(S, A, B, tb, 'chamTouchArea');
  t.ok(M.chameleon(B) === 30 && M.chameleon(R) === 30 && M.chameleon(A) === 0, 'Touch: the one in reach and the rat 707 units from it, not the caster: ' + [M.chameleon(B), M.chameleon(R), M.chameleon(A)]);
  M.frame(S, 6);
  // A bolt that meets the ground: no one hit, its area still lands around the point.
  spell('chamBolt', 0, [40, -1, 2, 10, 5, 20, 20]);   // Target, area 10 feet (221 units)
  C.pending.set(9001, { k: 'chamBolt', A, fx: S.spellDefs.get('chamBolt').effects });
  rolls = [0, 0, 0, 0];
  C.boltMiss(S, { cast: 9001, p: [480, 0, 0] }, { ground: true });
  t.ok(M.chameleon(R) === 20 && M.chameleon(B) === 0 && !C.pending.has(9001), 'a bolt on the ground: its area reaches the rat by the point only: ' + [M.chameleon(R), M.chameleon(B)]);
  M.frame(S, 6);
  // An enchanted arrow that lands on the ground: its on-strike enchantment goes off there, area and all.
  S.itemEnch = S.itemEnch || new ctx.Map(); S.itemEnch.set('calm arrow', 'ench:calm');
  S.spellDefs.set('ench:calm', { type: 1, cost: 5, charge: 50, effects: [[42, -1, 2, 10, 5, 15, 15]] });
  rolls = [0, 0, 0, 0];
  t.ok(C.shotAt(S, A, [0, 480, 0], 'calm arrow') && M.sanctuary(B) === 15 && M.sanctuary(R) === 0, 'an arrow on the ground: Sanctuary 15 on the khajiit near where it landed: ' + [M.sanctuary(B), M.sanctuary(R)]);
  M.frame(S, 6);

  // ---- Fortify and Drain for a time (cs-ghidra/magic.md 5.4-5.5): put on once, taken back exactly at the end.
  {
    spell('fortInt', 0, [79, 1, 0, 0, 5, 20, 20]); spell('drainHp', 0, [18, -1, 1, 0, 5, 10, 10]); spell('fortBlade', 0, [83, -1, 0, 0, 5, 15, 15, 5]);
    const st = S.statsOf(A), int0 = st.attr[1], blade0 = st.skill[5], hp0 = R.hp;
    rolls = [0, 0, 0, 0, 0, 0];
    C.effects(S, A, A, S.spellDefs.get('fortInt').effects, 'fortInt');
    C.effects(S, A, A, S.spellDefs.get('fortBlade').effects, 'fortBlade');
    C.effects(S, A, R, S.spellDefs.get('drainHp').effects, 'drainHp');
    t.ok(S.statsOf(A).attr[1] === int0 + 20 && S.statsOf(A).skill[5] === blade0 + 15 && Math.abs(R.hp - (hp0 - 10)) < 1e-9, 'on: Intelligence +20, Long Blade +15, the rat\'s health -10: ' + [S.statsOf(A).attr[1], S.statsOf(A).skill[5], R.hp]);
    for (const X of [A, R]) C.dotsFrame(S, X, 4);
    t.ok(S.statsOf(A).attr[1] === int0 + 20 && Math.abs(R.hp - (hp0 - 10)) < 1e-9, 'still on at 4 s, not applied again');
    for (const X of [A, R]) C.dotsFrame(S, X, 1.5);
    t.ok(S.statsOf(A).attr[1] === int0 && S.statsOf(A).skill[5] === blade0 && Math.abs(R.hp - hp0) < 1e-9, 'off at the end, exactly as it was: ' + [S.statsOf(A).attr[1], S.statsOf(A).skill[5], R.hp]);
  }

  // ---- r125 1 (0x460040, 0x461f40, 0x45f490, 0x45f5c0): Damage and Restore Attribute and Skill, Burden and Feather land
  // from a spell or a potion: Damage a roll x the frame's seconds each frame, never under 0; Restore back up to what was taken;
  // Burden and Feather on the carried weight while they last.
  {
    spell('dmgStr', 0, [22, 0, 0, 0, 4, 5, 5]); spell('dmgStrNow', 0, [22, 0, 0, 0, 0, 3, 3]); spell('rstStr', 0, [74, 0, 0, 0, 5, 10, 10]);
    spell('dmgBlade', 0, [26, -1, 0, 0, 2, 4, 4, 5]); spell('rstBlade', 0, [78, -1, 0, 0, 0, 100, 100, 5]);
    spell('burd', 0, [7, -1, 0, 0, 3, 40, 40]); spell('feath', 0, [8, -1, 0, 0, 3, 25, 25]);
    S.statsOf(A).skill[5] = 30;
    const st = () => S.statsOf(A), s0 = st().attr[0], b0 = st().skill[5];
    rolls = [0, 0, 0, 0]; C.effects(S, A, A, S.spellDefs.get('dmgStr').effects, 'dmgStr');
    C.dotsFrame(S, A, 2);
    t.ok(Math.abs(st().attr[0] - (s0 - 10)) < 1e-9, 'Damage Strength 5 a second, 2 s: down 10: ' + st().attr[0]);
    C.dotsFrame(S, A, 3);
    t.ok(Math.abs(st().attr[0] - (s0 - 20)) < 1e-9 && !(A.dots || []).some(x => x.k === 'dmgStr'), 'ended at 4 s: down 20, and it stays: ' + st().attr[0]);
    C.effects(S, A, A, S.spellDefs.get('dmgStrNow').effects, 'dmgStrNow');
    t.ok(Math.abs(st().attr[0] - (s0 - 23)) < 1e-9, 'with no duration: one whole roll, 3');
    rolls = [0]; C.effects(S, A, A, S.spellDefs.get('rstStr').effects, 'rstStr'); C.dotsFrame(S, A, 5);
    t.ok(Math.abs(st().attr[0] - s0) < 1e-9, 'Restore Strength 10 a second for 5 s: back to what it was, no higher: ' + st().attr[0]);
    C.effects(S, A, A, S.spellDefs.get('dmgBlade').effects, 'dmgBlade'); C.dotsFrame(S, A, 2);
    t.ok(Math.abs(st().skill[5] - (b0 - 8)) < 1e-9, 'Damage Long Blade 4 a second, 2 s: down 8: ' + [b0, st().skill[5]]);
    C.effects(S, A, A, S.spellDefs.get('rstBlade').effects, 'rstBlade');
    t.ok(Math.abs(st().skill[5] - b0) < 1e-9, 'Restore Long Blade 100 at once: back to its base, not over: ' + st().skill[5]);
    st().skill[5] = 2; C.effects(S, A, A, S.spellDefs.get('dmgBlade').effects, 'dmgBlade'); C.dotsFrame(S, A, 2);
    t.ok(st().skill[5] === 0, 'never under 0: ' + st().skill[5]);
    st().skill[5] = 0; A._dmg = null;
    const w0 = A.move.burdenMod || 0;
    C.effects(S, A, A, S.spellDefs.get('burd').effects, 'burd'); C.effects(S, A, A, S.spellDefs.get('feath').effects, 'feath');
    t.ok(Math.abs((A.move.burdenMod || 0) - (w0 + 15)) < 1e-9, 'Burden 40 and Feather 25: the carried weight up by 15: ' + A.move.burdenMod);
    C.dotsFrame(S, A, 3.5);
    t.ok(Math.abs((A.move.burdenMod || 0) - w0) < 1e-9, 'at their end: taken back: ' + A.move.burdenMod);
  }

  // ---- A script's Cast of Burden meets Spell Absorption, not Reflect (cs-ghidra/magic.md 4.1).
  {
    S.spellEffects.set('heavy', { others: 0, list: [[7, 20, 20, 30, 1, 0]] });   // Burden 20 on Touch, 30 s
    S.spellDefs.set('heavy', { kind: 0, cost: 7, flags: 0, effects: [] });
    const wardsWas = R.dots; R.dots = [{ ward: true, left: 10, e: 68, mag: 100 }];
    const b0 = R.move.burdenMod || 0;
    S.castSpell(ta, tc, 'heavy');
    t.ok((R.move.burdenMod || 0) === b0 + 20, 'Reflect is not asked for a script\'s Cast: the Burden lands: ' + R.move.burdenMod);
    S.castSpell(ta, tc, 'heavy');   // the same again replaces it
    R.dots = wardsWas;
    const bWas = B.dots; B.dots = [{ ward: true, left: 10, e: 67, mag: 100 }]; B.mp = 1;
    const b1 = B.move.burdenMod || 0;
    const said = S.castSpell(ta, tb, 'heavy');
    t.ok((B.move.burdenMod || 0) === b1 && B.mp === 8 && /absorbed/.test(said), 'Spell Absorption takes it and pays the spell\'s cost: ' + [B.move.burdenMod, B.mp, said]);
    B.dots = bWas;
  }

  // ---- a recast of the same spell by the same caster replaces it (cs-ghidra/archive/r30.md 2).
  spell('sanct_more', 0, [42, -1, 1, 0, 10, 10, 10]); rolls = [0]; cast('sanct_more', B); rolls = [0]; cast('sanct_more', B);
  t.ok(M.sanctuary(B) === 10 && B._mg.filter(x => x.e === 42).length === 1, 'recast: one instance, 10 not 20');

  // ---- a recast ends the caster's earlier copy, all of it, before resistance (cs-ghidra/archive/r58_open.md 4).
  {
    const E = { key: 'e1', id: 'e', t: tb, dots: [], _mg: [], max: [100, 100, 100], hp: 100, mp: 100, fp: 100 };
    spell('burn', 0, [14, -1, 1, 0, 10, 5, 5], [40, -1, 1, 0, 10, 20, 20]);
    cast('burn', E); cast('burn', E);
    t.ok(E.dots.length === 1 && M.chameleon(E) === 20, 'two casts of one fire spell burn once: ' + E.dots.length);
    const was = C.resistRoll; C.resistRoll = () => 100; cast('burn', E); C.resistRoll = was;
    t.ok(E.dots.length === 0, 'a recast resisted whole still ends the old one: ' + E.dots.length);
    C.effects(S, B, E, S.spellDefs.get('burn').effects, 'burn'); cast('burn', E);
    t.ok(E.dots.length === 2, 'another caster\'s copy stays: ' + E.dots.length);
    E.dots = [];
    const n = C.newCast(); C.effects(S, A, E, S.spellDefs.get('burn').effects, 'burn', 'burn', n); C.effects(S, A, E, S.spellDefs.get('burn').effects, 'burn', 'burn', n);
    t.ok(E.dots.length === 2, 'the parts of one cast are one spell in force: ' + E.dots.length);
  }

  // ---- Spell Absorption and Reflect (cs-ghidra/archive/r58_open.md 3): each effect rolls; absorption pays the spell's cost.
  {
    const E = { key: 'e2', id: 'e2', t: tb, dots: [], _mg: [], max: [100, 100, 100], hp: 100, mp: 10, fp: 100, fight: { shields: [[67, 50, false]] } };
    spell('zap', 0, [23, -1, 1, 0, 0, 7, 7], [23, -1, 1, 0, 0, 7, 7]);
    let n = 0; const was = C.r100; C.r100 = () => (n++ ? 51 : 50);
    cast('zap', E);
    t.ok(E.mp === 15 && E.hp === 93, 'one of two absorbed, 5 magicka back: ' + [E.mp, E.hp]);
    E.fight.shields = [[68, 100, false]]; C.r100 = () => 0; A.hp = 100; E.hp = 100;
    cast('zap', E);
    t.ok(E.hp === 100 && A.hp === 86, 'reflected onto the caster: ' + [E.hp, A.hp]);
    A.hp = 100; E.fight.shields = [];
    spell('mirror', 0, [68, -1, 0, 0, 5, 100, 100]); C.effects(S, E, E, S.spellDefs.get('mirror').effects, 'mirror');
    t.ok(C.wards(S, E).length === 1, 'a Reflect in force is a ward');
    for (let i = 0; i < 6; i++) C.dotsFrame(S, E, 1);
    t.ok(!C.wards(S, E).length && E.hp === 100, 'and ends with its time');
    C.r100 = was;
    spell('calm', 0, [49, -1, 1, 0, 10, 50, 50]); C.effects(S, A, P, S.spellDefs.get('calm').effects, 'calm');
    t.ok(!M.has(P, 49), 'no Calm on the player');
  }

  // ---- an arrow is gone at the water (cs-ghidra/archive/r58_open.md 16).
  {
    const n = logged.length, gz = ctx.App.R.groundZ;
    ctx.App.R.water = { z: 0 }; ctx.App.R.groundZ = () => -1000;
    C.arrows.push({ p: [0, 0, 5], v: [0, 100, -600], shooter: A, dmg: 5, ammo: 'x', trail: [[0, 0, 5]], flown: 0 });
    C.arrowsFrame(S, 0.1);
    t.ok(!C.arrows.length && logged.slice(n).some(x => /arrow hits the water/.test(x)), 'the arrow ends at the water');
    delete ctx.App.R.water; ctx.App.R.groundZ = gz;
  }

  // ---- Paralyze: Resist Paralysis as a chance; landed, the actor does nothing; Cure Paralyzation ends it.
  spell('para', 0, [45, -1, 1, 0, 10, 0, 0]);
  rolls = [0]; cast('para', R);
  t.ok(!M.paralyzed(R) && logged.some(l => /resists Paralyze/.test(l)), 'a low roll under the saving throw: resisted');
  rolls = [0.99]; cast('para', R);
  t.ok(M.paralyzed(R) && M.mag(R, 'paralyze') === 1, 'a high roll: paralyzed (counter 1)');
  R.combat = ta; R._cb = { mode: 'melee', drawn: true }; R._moved = false;
  S.actorStep(R, 0.1, 150, 300, ctx.WgAI);
  t.ok(!R._moved && R._cb.swing == null, 'a paralyzed actor takes no step in its fight');
  R.combat = null;
  spell('cure_para', 0, [73, -1, 1, 0, 0, 1, 1]); cast('cure_para', R);
  t.ok(!M.paralyzed(R), 'Cure Paralyzation: off');

  // ---- Silence: the cast chance is 0.
  spell('fire', 0, [14, -1, 2, 0, 0, 5, 5]); spell('hush', 0, [46, -1, 1, 0, 10, 0, 0]);
  const before = C.castChance(B, 'fire');
  B.fight.resist = new Array(13).fill(0); rolls = [0.99]; cast('hush', B);
  t.ok(before > 0 && C.castChance(B, 'fire') === 0 && M.silenced(B), 'Silence: cast chance ' + before + ' to 0');

  // ---- Charm: an NPC's disposition, at most 100 in all; back at the end.
  spell('charm30', 0, [44, -1, 1, 0, 5, 30, 30]); spell('charm60', 0, [44, -1, 1, 0, 3, 60, 60]);
  rolls = [0, 0.5]; cast('charm30', B);
  t.ok(B.disp === 80, 'Charm 30 on a disposition of 50 (none): 80');
  rolls = [0, 0.5]; cast('charm60', B);
  t.ok(B.disp === 100, 'Charm 60 more: capped at 100');
  M.frame(S, 3); t.ok(B.disp === 80, 'the 60 ends: back to 80 (it had added 20)');
  M.frame(S, 2); t.ok(B.disp === 50, 'the 30 ends: 50');
  rolls = [0, 0.5]; cast('charm30', R); t.ok(R.disp == null, 'a creature is not charmed');

  // ---- Command Creature: the level test, the follow, its own package back at the end.
  spell('cmd1', 0, [118, -1, 1, 0, 5, 1, 1]); spell('cmd5', 0, [118, -1, 1, 0, 5, 5, 5]);
  R.ai = { kind: 'wander', done: false };
  cast('cmd1', R); t.ok(R.ai.kind === 'wander', 'Command 1 on a level 2 rat: dropped');
  cast('cmd5', R); t.ok(R.ai.kind === 'follow' && R.ai.who === ta, 'Command 5: the rat follows the mage');
  cast('cmd5', B); t.ok(!M.has(B, 118), 'Command Creature on an NPC: nothing');
  M.frame(S, 5); t.ok(R.ai.kind === 'wander', 'at the end its own package again');

  // ---- Bound armor in place of what fills its slot, rated as any piece: its own, a heavy one's by the skill; and off again.
  {
    const a = S.readScene({ item_defs: [['bound_cuirass', 0, 1, -1, 80, 0], ['bound_boots', 30, 5, 3, 60, 0]], item_rules: [[30, 0.0065]] });
    for (const [id, d] of Object.entries(a.armorDefs)) S.armorDefs.set(id, d);
    M.ids.set(127, ['bound_cuirass']); M.ids.set(129, ['bound_boots']); S.armorRules = a.armorRules;
    const f = A.fight, was = [f.armor, f.gear, f.skills];
    f.skills = new Array(27).fill(0); f.skills[17] = 20; f.skills[3] = 15;
    f.armor = [{ slot: 1, rating: 10, health: 50, cond: 50 }]; f.gear = { ...f.gear, ar: 0 }; C.rateGear(S, A);
    const bare = 400 * 0.0065, before = f.gear.ar;
    t.ok(Math.abs(before - (3 + 0.7 * bare)) < 1e-9, 'worn and bare: ' + before);
    spell('bcui', 0, [127, -1, 0, 0, 3, 1, 1]); spell('bboot', 0, [129, -1, 0, 0, 3, 1, 1]); cast('bcui', A); cast('bboot', A);
    t.ok(Math.abs(f.gear.ar - (24 + 3 + 0.6 * bare)) < 1e-9 && f.armor.length === 2, 'the bound ones: ' + f.gear.ar);
    M.frame(S, 4);
    t.ok(f.gear.ar === before && f.armor.length === 1 && f.armor[0].rating === 10 && !A.items.has('bound_cuirass'), 'its own back: ' + f.gear.ar);
    [f.armor, f.gear, f.skills] = was; M.ids.delete(127); M.ids.delete(129);
  }

  // ---- where a summon appears (cs-ghidra/archive/r58_open.md 2): 132.6 ahead, else left, right, behind, else on the caster; on the ground.
  {
    const G = ctx.App.R.groundZ, was = [ctx.WgWalk.aiBlocked, ctx.WgWalk.aiFloor], at = S.posOf(A.t), turn = S.rotOf;
    S.rotOf = () => [0, 0, 0]; ctx.WgWalk.aiFloor = () => at[2] - 5; ctx.App.R.groundZ = () => at[2] - 5;
    const spot = (blocked) => { let n = 0; ctx.WgWalk.aiBlocked = () => n++ < blocked; return M.placeBy(S, A.t).map((v, i) => Math.round((v - at[i]) * 10) / 10).join(); };
    const got = [0, 1, 2, 3, 4].map(spot);
    t.ok(got.join(' ') === '0,132.6,-5 -132.6,0,-5 132.6,0,-5 0,-132.6,-5 0,0,0', 'front, left, right, behind, the caster: ' + got.join(' '));
    ctx.WgWalk.aiBlocked = () => false; ctx.App.R.groundZ = () => at[2] - 1000; ctx.WgWalk.aiFloor = () => at[2] - 1000;
    t.ok(M.placeBy(S, A.t).join() === at.join(), 'a drop on every side: on the caster');
    S.rotOf = turn; ctx.App.R.groundZ = G; [ctx.WgWalk.aiBlocked, ctx.WgWalk.aiFloor] = was;
  }

  // ---- a Summon: the GMST's creature placed by the caster, following it once read; gone at the end.
  spell('scamp', 0, [102, -1, 0, 0, 4, 1, 1]);
  const placed = S.placed.length; cast('scamp', A);
  const sref = S.placed[S.placed.length - 1];
  t.ok(S.placed.length === placed + 1 && sref.id === 'scamp_summon', 'Summon Scamp: scamp_summon placed');
  S.actorDefs.set('scamp_summon', { tag: 'CREA', items: [], stats: [20, 0, 20] });
  M.frame(S, 1);
  const SC = S.actors.get(sref.key);
  t.ok(SC && SC.ai && SC.ai.kind === 'follow' && SC.ai.who === ta, 'read: it follows the caster');
  M.frame(S, 3);
  t.ok(!S.placed.includes(sref) && !S.actors.has(sref.key), 'at 4 s it is gone');
  cast('scamp', A); const sref2 = S.placed[S.placed.length - 1]; A.dead = true; M.frame(S, 0.1); A.dead = false;
  t.ok(!S.placed.includes(sref2), 'the caster dead: its summon goes');

  // ---- a Bound weapon held in place of its own, not recast; Bound Helm refused a beast race.
  spell('bdag', 0, [120, -1, 0, 0, 3, 1, 1]); spell('bhelm', 0, [128, -1, 0, 0, 3, 1, 1]);
  cast('bdag', A);
  t.ok(A.fight.gear.weapon === 'bound_dagger' && A.items.get('bound_dagger') === 1 && C.weapon(A).attack[1] === 20, 'Bound Dagger: held and carried');
  cast('bdag', A); t.ok(A._mg.filter(x => x.e === 120).length === 1 && A.items.get('bound_dagger') === 1, 'recast: NonRecastable, the old one stays');
  M.frame(S, 3);
  t.ok(A.fight.gear.weapon === 'iron dagger' && !A.items.has('bound_dagger'), 'at the end: its own dagger back, the bound one gone');
  C.effects(S, B, B, S.spellDefs.get('bhelm').effects, 'bhelm');
  t.ok(!M.has(B, 128) && logged.some(l => /cannot wear the Bound Helm/.test(l)), 'a Khajiit is refused the Bound Helm');

  // ---- Dispel: spells of type 0 only, per spell (all its effects on one roll), the slot given back.
  spell('twofold', 0, [40, -1, 1, 0, 9, 20, 20], [28, -1, 1, 0, 9, 10, 10]); spell('mighty', 5, [40, -1, 1, 0, 9, 15, 15]);
  B.dots = []; B._rs = new Array(13).fill(0);
  rolls = [0, 0, 0.5]; cast('twofold', B); rolls = [0]; cast('mighty', B);
  t.ok(M.chameleon(B) === 35 && Math.abs(C.resist(B, 3) + 10) < 1e-9, 'a spell (Chameleon 20, Weakness to Fire 10) and a power (Chameleon 15)');
  spell('dispel50', 0, [57, -1, 1, 0, 0, 50, 50]);
  rolls = [0, 0.6]; cast('dispel50', B);
  t.ok(M.chameleon(B) === 35, 'Dispel 50, rolled 60: the spell stays');
  t.ok(M.dispelChance === 50, 'the shared number is 50 after it: ' + M.dispelChance);
  rolls = [0, 0.99]; cast('dispel50', B);
  t.ok(M.chameleon(B) === 15 && Math.abs(C.resist(B, 3)) < 1e-9 && rolls.length === 0 && M.dispelChance === 100,
    'a second Dispel 50 rolled 99: the shared number is 100, so it is certain; both effects off on one roll; the power stays');

  // ---- the cures and Remove Curse on the actor's own list; a Corprus blight spared.
  spell('ccd', 0, [69, -1, 1, 0, 0, 1, 1]); spell('cbd', 0, [70, -1, 1, 0, 0, 1, 1]); spell('rc', 0, [100, -1, 1, 0, 0, 10, 10]);
  cast('ccd', B);
  t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus,ash woe,hex', 'Cure Common Disease: the disease off');
  cast('cbd', B);
  t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus,hex', 'Cure Blight Disease: Ash Woe off, Corprus spared');
  rolls = [0, 0.5]; cast('rc', B); t.ok(M.afflictions(S, B).length === 2, 'Remove Curse 10, rolled 50: the curse stays');
  rolls = [0, 0.15]; cast('rc', B);
  t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus' && M.removeCurseChance === 20, 'a second Remove Curse 10 rolled 15: its own shared number is 20, the curse off');
  // r89 5 (0x4556c0): a spell taken off the actor's own list starts the walk again, so one rolled before it is rolled again.
  {
    const ill = M.afflictions(S, B); ill.push(['hexa', 4, 0], ['hexb', 4, 0]);
    rolls = [0.5, 0.1, 0.1]; M.removeType(S, B, 4, 30, { id: 100 });
    t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus' && rolls.length === 0,
      'Remove Curse at 30: hexa rolled 50 and kept, hexb rolled 10 and off, the walk again: hexa rolled 10 and off');
  }

  // ---- Calm, Frenzy, Demoralize, Rally and Turn Undead (cs-ghidra/archive/r52_magic.md): Fight and Flee, the kind tests.
  spell('calmh', 0, [49, -1, 1, 0, 2, 20, 20]); spell('calmc', 0, [50, -1, 1, 0, 2, 20, 20]); spell('frenzyc', 0, [52, -1, 1, 0, 2, 15, 15]);
  spell('turn', 0, [101, -1, 1, 0, 2, 30, 30]);
  B.rates = [0, 50, 10, 0]; R.rates = [0, 40, 20, 0];
  rolls = [0]; cast('calmh', B);
  t.ok(B.rates[1] === 30, 'Calm Humanoid 20 on an NPC: Fight 50 - 20 = 30: ' + B.rates[1]);
  rolls = [0]; cast('calmh', R); rolls = [0]; cast('calmc', B);
  t.ok(R.rates[1] === 40 && B.rates[1] === 30 && logged.some(l => /Calm Humanoid ends at once on c1|Calm Humanoid ends at once on rat/.test(l)), 'the wrong kind: ends at once, nothing changed');
  rolls = [0]; cast('frenzyc', R);
  t.ok(R.rates[1] === 55, 'Frenzy Creature 15 on a creature: Fight 55');
  S.enemyAdd(B, ta); M.frame(S, 0.1);
  t.ok(!S.inCombat(B), 'a Calm running: the actor in combat is made to stop');
  rolls = [0]; cast('turn', R);
  t.ok(R.rates[2] === 20 && logged.some(l => /creature type is not sent/.test(l)), 'Turn Undead with no creature type: ends at once');
  R.fight.sheet = Object.assign({}, R.fight.sheet, { type: 2 }); rolls = [0]; cast('turn', R);
  t.ok(R.rates[2] === 50, 'Turn Undead 30 on an Undead creature: Flee 20 + 30');
  M.frame(S, 2);
  t.ok(B.rates[1] === 50 && R.rates[1] === 40 && R.rates[2] === 20, 'all undone at the end: ' + [B.rates[1], R.rates[1], R.rates[2]]);

  // ---- Dispel and Remove Curse with a duration (cs-ghidra/archive/r70_open_rows.md): kept, each frame adding magnitude x the
  // frame's seconds cut to a whole number to the shared number, then rolling against it.
  M.dispelChance = 0;   // as at the program's start
  rolls = [0, 0, 0.5]; cast('twofold', B);
  spell('dispelweak', 0, [57, -1, 1, 0, 5, 10, 10]);
  rolls = [0]; cast('dispelweak', B);
  for (let i = 0; i < 60; i++) M.frame(S, 1 / 60);
  t.ok(M.dispelChance === 0 && M.chameleon(B) === 35 && M.has(B, 57), 'a weak Dispel (10 x 1/60 s under 1 each frame): a second of frames adds 0, nothing rolled, the spell stays: ' + [M.dispelChance, M.chameleon(B)]);
  rolls = [0, 0.04, 0.99]; M.frame(S, 0.5);
  t.ok(M.dispelChance === 5 && M.chameleon(B) === 15 && M.has(B, 57) && rolls.length === 0, 'a frame of 0.5 s adds 5; rolled 4: the spell off; the walk starts again and the Dispel\'s own spell, rolled 99, stays');
  rolls = [0, 0.99]; M.frame(S, 4);
  t.ok(!M.has(B, 57) && M.dispelChance === 45 && M.removeCurseChance === 20, 'it runs to its end, leaving 45 behind; Remove Curse\'s own number untouched: ' + [M.dispelChance, M.removeCurseChance]);
  M.afflictions(S, B).push(['hex2', 4, false]); spell('rc3', 0, [100, -1, 1, 0, 3, 10, 10]);
  rolls = []; cast('rc3', B);
  rolls = [0, 0.99]; M.frame(S, 0.1);
  t.ok(M.afflictions(S, B).some(a => a[0] === 'hex2') && M.removeCurseChance === 21, 'Remove Curse 10 for 3 s: a frame of 0.1 s adds 1 (21), rolled 99: the curse stays');
  rolls = [0, 0.05]; M.frame(S, 0.1);
  t.ok(!M.afflictions(S, B).some(a => a[0] === 'hex2') && M.removeCurseChance === 22 && M.dispelChance === 45, 'the next frame rolls 5: the curse off; Dispel\'s number untouched');
  M.frame(S, 3);   // to its end: 3 s more adds 30 (52)
  t.ok(!M.has(B, 100) && M.removeCurseChance === 52, 'it runs to its end: ' + M.removeCurseChance);

  // ---- The Code Patch's fix 21 (Dispel only): one try at the rolled magnitude, and nothing carries over.
  ctx.WgCodePatch.forced[21] = true;
  rolls = [0, 0, 0.5]; cast('twofold', B);   // the power has run out by now: Chameleon 20 alone
  rolls = [0, 0.6]; cast('dispel50', B);
  t.ok(M.chameleon(B) === 20 && M.dispelChance === 0, 'fix 21: Dispel 50 rolled 60 stays, and the shared number is cleared');
  rolls = [0, 0.6]; cast('dispel50', B);
  t.ok(M.chameleon(B) === 20 && M.dispelChance === 0, 'fix 21: a second Dispel 50 rolled 60 stays too (nothing carried over)');
  rolls = [0, 0.05]; cast('dispelweak', B);
  t.ok(M.chameleon(B) === 0 && !M.has(B, 57) && M.dispelChance === 0, 'fix 21: a Dispel 10 for 5 s tries once at 10 (rolled 5: off) and is not kept');
  const rcWas = M.removeCurseChance; rolls = [0]; cast('rc', B);
  t.ok(M.removeCurseChance === rcWas + 10, 'fix 21 leaves Remove Curse alone: its number still grows by 10: ' + [rcWas, M.removeCurseChance]);
  ctx.WgCodePatch.forced = {};

  // ---- cs-ghidra/archive/r74_todo_guesses.md §1: add first, then roll; with a duration the magnitude is rolled again every
  // frame; a Dispel's own spell is not spared; after each removal the walk starts again at the first spell.
  spell('chamA', 0, [40, -1, 1, 0, 9, 10, 10]); spell('chamB', 0, [40, -1, 1, 0, 9, 7, 7]); spell('chamC', 0, [40, -1, 1, 0, 9, 4, 4]);
  M.dispelChance = 0; rolls = [0]; cast('chamC', B);
  rolls = [0.25]; M.chanceStep(S, B, 57, 30, 1);
  t.ok(M.dispelChance === 30 && !M.has(B, 40) && rolls.length === 0, 'the add comes first: 0 + 30, then rolled 25: the spell off');
  M.dispelChance = 40; rolls = [0]; cast('chamA', B); rolls = [0]; cast('chamB', B);
  t.ok(M.chameleon(B) === 17, 'two spells: Chameleon 10 and 7');
  rolls = [0.5, 0.1, 0.2]; M.chanceStep(S, B, 57, 0, 0);
  t.ok(M.chameleon(B) === 0 && rolls.length === 0, 'the first rolled 50 stays, the second rolled 10 goes, the walk starts again: the first rolled 20 goes');
  M.dispelChance = 0;
  spell('dispelwide', 0, [57, -1, 1, 0, 5, 0, 100]);
  rolls = [0.7]; cast('dispelwide', B);
  t.ok(M.has(B, 57) && rolls.length === 1 && M.dispelChance === 0, 'a Dispel 0 to 100 for 5 s is kept with no roll as it lands');
  rolls = [0]; M.frame(S, 1);
  t.ok(M.dispelChance === 0 && M.has(B, 57) && rolls.length === 0, 'a frame that rolls 0: adds 0, nothing rolled');
  rolls = [1 - 1e-9, 0.99]; M.frame(S, 1);
  t.ok(M.dispelChance === 100 && !M.has(B, 57) && rolls.length === 0, 'the next frame rolls 100: adds 100, and the Dispel\'s own spell, rolled 99, is taken off');
  M.dispelChance = 0;

  // ---- Invisibility ends on an attack, a potion and the worn share; Chameleon stays (cs-ghidra/archive/r52_followups.md 4).
  rolls = [0]; cast('invis', B); rolls = [0]; cast('cham30', B);
  B._cb = { swing: { phase: 'wind' } }; M.frame(S, 0.01);
  t.ok(M.invisible(B), 'winding up a swing: still invisible');
const cham0 = M.chameleon(B); B._cb.swing.phase = 'swing'; M.frame(S, 0.01);
  t.ok(!M.invisible(B) && cham0 >= 30 && M.chameleon(B) === cham0 && M.alpha(B) > 0.05, 'swinging down: the Invisibility ends, Chameleon stays: ' + [M.invisible(B), M.chameleon(B), M.alpha(B)]);
  B._cb = null;
  S.potionDefs.set('p_water', { value: 1, effects: [] }); B.items.set('p_water', 1);
  rolls = [0]; cast('invis', B); C.drink(S, B, 'p_water');
  t.ok(!M.invisible(B), 'drinking a potion ends it');
  M.add(B, 'invisibility', 1); B._enchDid = [['mg', 'invisibility', 1], ['mg', 'chameleon', 10]];
  t.ok(M.cancelInvis(S, B, 'test') === 1 && !M.invisible(B) && B._enchDid.length === 1, 'a worn enchantment\'s Invisibility goes too');
  B._enchDid = null;

  // ---- Lock and Open (cs-ghidra/archive/r52_followups.md 3) on the Preview's lock levels.
  const door = { key: 'd1', id: 'door', doorDef: {} };
  t.ok(/no lock/.test(M.lockOpen(S, door, 13, 50)) && !S.locks.has('d1'), 'Open on an object with no lock data: nothing');
  S.locks.set('d1', 30);
  M.lockOpen(S, door, 12, 20); t.ok(S.locks.get('d1') === 30, 'Lock 20 on a level 30: never lowered');
  M.lockOpen(S, door, 13, 20); t.ok(S.locks.get('d1') === 30, 'Open 20 on 30: too weak');
  M.lockOpen(S, door, 13, 30); t.ok(S.locks.get('d1') === -30 && !S.lockState(door).locked && S.lockState(door).level === 30, 'Open 30 on 30: at most the magnitude, unlocked, the level kept');
  M.lockOpen(S, door, 12, 10); t.ok(S.locks.get('d1') === 10, 'Lock 10 on an unlocked object: locked at 10');
  S.locks.delete('d1');
  S.actorDefs.set('chest', { tag: 'CONT' });
  const chest = { key: 'c9', id: 'chest', _ref: { lock: { level: 40, locked: true, key: '', trap: '' } } };
  t.ok(S.lockState(chest).locked && /too weak/.test(M.lockOpen(S, chest, 13, 20)), 'a plugin\'s lock: Open takes it');
  M.lockOpen(S, chest, 13, 40); t.ok(!S.lockState(chest).locked && S.lockState(chest).level === 40, 'and opens it');
  S.locks.delete('c9'); S.actorDefs.delete('chest');
  // An organic container (CONT Organic flag): Lock leaves it unlocked; a plain container locks (cs-ghidra/archive/r69_open_rows.md).
  S.actorDefs.set('plant', { tag: 'CONT', organic: true }); S.actorDefs.set('crate', { tag: 'CONT' });
  const plant = { key: 'p9', id: 'Plant' }, crate = { key: 'k9', id: 'crate' };
  { // At an object the hit sounds and shows, refused or not; an organic container does not glow (r72 6).
    const fl = S.flash, so = S.sound, f0 = S.spellFx.get('lk'), d0 = S.spellDefs.get('lk'), seen = [];
    S.flash = x => seen.push('glow ' + x.key); S.sound = (id, v, x) => seen.push(id + ' ' + x.key);
    S.spellFx.set('lk', { list: [[12, 1]] }); S.spellDefs.set('lk', { effects: [[12, -1, 1, 0, 0, 5, 5]] });
    M.castAtObject(S, plant, 'lk'); const refused = seen.splice(0).join();
    M.castAtObject(S, { key: 'cr8', id: 'crate' }, 'lk'); S.locks.delete('cr8');
    t.ok(refused === 'alteration hit p9' && seen.join() === 'glow cr8,alteration hit cr8', 'a refused Lock is heard, a lock taken glows too: ' + refused + ' / ' + seen);
    S.flash = fl; S.sound = so; if (f0) S.spellFx.set('lk', f0); else S.spellFx.delete('lk'); if (d0) S.spellDefs.set('lk', d0); else S.spellDefs.delete('lk'); }
  t.ok(/organic/.test(M.lockOpen(S, plant, 12, 50)) && !S.locks.has('p9') && !S.lockState(plant).locked, 'Lock 50 on an organic container: left unlocked');
  t.ok(/locked at 50/.test(M.lockOpen(S, crate, 12, 50)) && S.locks.get('k9') === 50 && S.lockState(crate).locked, 'Lock 50 on a plain container: locked at 50');
  S.locks.delete('k9'); S.actorDefs.delete('plant'); S.actorDefs.delete('crate');
  const urn = { key: 'u9', id: 'urn', _ref: { lock: { level: 10, locked: true, key: '', trap: '' } } };
  t.ok(/no door or container/.test(M.lockOpen(S, urn, 13, 50)) && S.lockState(urn).locked && /no door or container/.test(M.lockOpen(S, urn, 12, 50)) && !S.locks.has('u9'), 'neither a door nor a container: Lock and Open leave it');

  // ---- the player's body (cs-ghidra/archive/r45_magic.md 5): the fall rule, the air, Slow Fall, the player's effects.
  Object.assign(W.st, { acrobatics: 0, fatigue: 100, jump: 0, slowFall: 0, levitate: 0, levOn: false });
  W.gm = Object.assign({}, W.GM, { fFatigueBase: 1, fFatigueMult: 1 });
  t.ok(W.fall(300, false) === null && W.fall(1000, true) === null, 'a fall of 300 or into water: nothing');
  let f = W.fall(800, false);
  // d = 500; damage = 0.1 x 500 x (0.25 + 1) = 62.5; health 62.5 x 0.75; down as 0 x 1 < 62.5.
  t.ok(Math.abs(f.damage - 62.5) < 1e-9 && Math.abs(f.health - 46.875) < 1e-9 && f.down, 'Acrobatics 0, 800 units: 62.5, 46.875 health, down: ' + JSON.stringify(f));
  W.st.acrobatics = 100; f = W.fall(800, false);
  // d = 800 - 300 - 150 = 350; damage = 35 x 0.25 = 8.75; not down (100 > 8.75).
  t.ok(Math.abs(f.damage - 8.75) < 1e-9 && !f.down, 'Acrobatics 100 forgives 150 units: ' + f.damage);
  t.ok(Math.abs(W.speeds().air - 1) < 1e-9 && (W.st.acrobatics = 0, Math.abs(W.speeds().air - 0.5) < 1e-9), 'in the air: all of the move at Acrobatics 100, half at 0');
  // Slow Fall (cs-ghidra/archive/r52_magic.md): gravity stays; every frame of a fall the speed is x (1 - magnitude / 200), and no fall hurts.
  const g0 = W.speeds().gravity; W.st.slowFall = 100;
  t.ok(W.speeds().gravity === g0 && W.fall(800, false) === null, 'Slow Fall 100: the world\'s gravity, and no fall damage');
  let air = { vz: -100, z0: 900 }, vel = [100, 0];
  air.vz = W.fallSpeed(air, vel, 0.1, 500);
  t.ok(Math.abs(air.vz - (-100 - W.GRAVITY * 0.1) * 0.5) < 1e-9 && vel[0] === 50 && air.z0 === 500, 'a falling frame: (speed + gravity x dt) x 0.5, the move x 0.5, the fall height reset: ' + air.vz);
  air = { vz: 100 }; air.vz = W.fallSpeed(air, [0, 0], 0.1);
  t.ok(Math.abs(air.vz - (100 - W.GRAVITY * 0.1)) < 1e-9, 'rising: plain gravity');
  W.st.slowFall = 300; air = { vz: -10 }; air.vz = W.fallSpeed(air, null, 0.1);
  t.ok(air.vz > 0, 'past 200 a fall turns upward: ' + air.vz);
  W.st.slowFall = 0; air = { vz: -4000 }; air.vz = W.fallSpeed(air, null, 0.1);
  t.ok(air.vz === -W.TERMINAL_FALL, 'without it plain gravity, held at the terminal speed');
  // The jump's fatigue: fFatigueJumpBase + fFatigueJumpMult x encumbrance / capacity.
  W.st.encumbrance = 50; t.ok(Math.abs(W.jumpFatigue() - (3 + 10 * 0.5)) < 1e-9, 'a jump at half load costs 8 fatigue'); W.st.encumbrance = 0;
  const j0 = W.speeds().jump;
  spell('leap', 0, [9, -1, 0, 0, 10, 4, 4]); rolls = [0]; C.effects(S, P, P, S.spellDefs.get('leap').effects, 'leap');
  t.ok(W.eff('jump') === 4 && W.speeds().jump > j0 && Math.abs(W.fall(800, false).d - (800 - 300 - 4)) < 1e-9, 'Jump 4 on the player: higher, and 4 units off the fall');
  spell('float', 0, [10, -1, 0, 0, 10, 20, 20]); rolls = [0]; C.effects(S, P, P, S.spellDefs.get('float').effects, 'float');
  t.ok(W.levitating() && M.mag(P, 'levitate') === 20, 'Levitate on the player: the body levitates');

  // A new game (95_wg_play_chargen.js `newGame`: WgScripts reset) resets neither number (cs-ghidra/archive/r70_open_rows.md).
  M.dispelChance = 30; M.removeCurseChance = 7; S.reset(false);
  t.ok(M.dispelChance === 30 && M.removeCurseChance === 7, 'a new game\'s reset leaves both shared numbers as they were');
};
