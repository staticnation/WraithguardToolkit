/* The magic effects kept on an actor (93_wg_magic.js; cs-ghidra/r45_magic.md 2, 3), landed through a fight's spell
   (92_wg_combat.js `effects`): the counters (Chameleon, Invisibility, Sanctuary, Paralyze, Silence, Levitate, Jump) and
   their queries, Charm, Command, a Summon and a Bound item from the GMSTs' records, the beast race's refusal, a recast,
   Dispel by spell type and per spell, the disease cures and Remove Curse on the actor's own list, Cure Paralyzation;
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
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '19_wg_codepatch.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js', '71_wg_walk.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, M = ctx.WgMagic, W = ctx.WgWalk;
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
  M.frame(S, 4); t.ok(M.chameleon(B) === 80, 'still on after 4 s');
  M.frame(S, 1); t.ok(M.chameleon(B) === 0 && !M.has(B, 40), 'both end at 5 s, the counter back to 0');
  spell('invis', 0, [39, -1, 1, 0, 3, 0, 0]); rolls = [0]; cast('invis', B);
  t.ok(M.invisible(B) && M.unseen(B) && M.alpha(B) === 0.05, 'Invisibility (NoMagnitude): on, unseen, alpha 0.05');
  ctx.WgAI._pCham = 40; ctx.WgAI._pInvis = false;
  t.ok(M.chameleon(P) === 40 && !M.invisible(P), 'the player\'s test switch counts as Chameleon 40');
  spell('sanct', 0, [42, -1, 0, 0, 10, 25, 25]); rolls = [0]; cast('sanct', P);
  t.ok(M.sanctuary(P) === 25, 'Sanctuary 25 on the player');
  ctx.WgAI._pCham = 0;

  // ---- a recast of the same spell by the same caster replaces it (r30.md 2).
  spell('sanct_more', 0, [42, -1, 1, 0, 10, 10, 10]); rolls = [0]; cast('sanct_more', B); rolls = [0]; cast('sanct_more', B);
  t.ok(M.sanctuary(B) === 10 && B._mg.filter(x => x.e === 42).length === 1, 'recast: one instance, 10 not 20');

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
  rolls = [0, 0.3]; cast('dispel50', B);
  t.ok(M.chameleon(B) === 15 && Math.abs(C.resist(B, 3)) < 1e-9 && rolls.length === 0, 'rolled 30: both its effects off on one roll; the power stays');

  // ---- the cures and Remove Curse on the actor's own list; a Corprus blight spared.
  spell('ccd', 0, [69, -1, 1, 0, 0, 1, 1]); spell('cbd', 0, [70, -1, 1, 0, 0, 1, 1]); spell('rc', 0, [100, -1, 1, 0, 0, 10, 10]);
  cast('ccd', B);
  t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus,ash woe,hex', 'Cure Common Disease: the disease off');
  cast('cbd', B);
  t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus,hex', 'Cure Blight Disease: Ash Woe off, Corprus spared');
  rolls = [0, 0.5]; cast('rc', B); t.ok(M.afflictions(S, B).length === 2, 'Remove Curse 10, rolled 50: the curse stays');
  rolls = [0, 0.05]; cast('rc', B); t.ok(M.afflictions(S, B).map(a => a[0]).join() === 'corprus', 'rolled 5: the curse off');

  // ---- the player's body (r45_magic.md 5): the fall rule, the air, Slow Fall, the player's effects.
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
  const g0 = W.speeds().gravity; W.st.slowFall = 100;
  t.ok(Math.abs(W.speeds().gravity - g0 / 2) < 1e-9, 'Slow Fall 100: half the gravity');
  W.st.slowFall = 0;
  const j0 = W.speeds().jump;
  spell('leap', 0, [9, -1, 0, 0, 10, 4, 4]); rolls = [0]; C.effects(S, P, P, S.spellDefs.get('leap').effects, 'leap');
  t.ok(W.eff('jump') === 4 && W.speeds().jump > j0 && Math.abs(W.fall(800, false).d - (800 - 300 - 4)) < 1e-9, 'Jump 4 on the player: higher, and 4 units off the fall');
  spell('float', 0, [10, -1, 0, 0, 10, 20, 20]); rolls = [0]; C.effects(S, P, P, S.spellDefs.get('float').effects, 'float');
  t.ok(W.levitating() && M.mag(P, 'levitate') === 20, 'Levitate on the player: the body levitates');
};
