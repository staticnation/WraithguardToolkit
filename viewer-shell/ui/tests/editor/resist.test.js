/* (resist.test.js: the setup is combat.test.js's.) A melee fight (92_wg_combat.js; cs-ghidra/r10.md, r38.md) and the enemies behind it (73_wg_scripts.js `enemyAdd`,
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
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('19_wg_codepatch.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('92_wg_combat.js'), ctx);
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

  // ---- the slots (r40_combat.md 1): the ability always, the ring only while B fights.
  t.ok(B.fight.resist[3] === 30 && C.resist(B, 3) === 30 && C.resist(B, 12) === 0, 'Resist Fire 30 from the ability; the ring is off outside a fight');
  S.enemyAdd(B, ta);
  t.ok(C.resist(B, 12) === 50, 'in a fight the ring\'s Resist Normal Weapons 50 is on');
  // A weapon blow: x (1 - 50/100) before armor; a fist is not reduced.
  B.fight.armor = []; const sw = { lo: 10, hi: 10, type: 'chop' };
  const hit = C.damage(A, B, sw, 1);
  t.ok(Math.abs(hit.raw - 10 * (0.5 + 0.6) * C.condOf(A) * 0.5) < 1e-9, 'the sword\'s damage halved by Resist Normal Weapons: ' + hit.raw);
  S.combatEnd(B);
  t.ok(C.resist(B, 12) === 0, 'the fight over: the ring comes off (unpatched)');
  ctx.WgCodePatch.forced[190] = true; S.enemyAdd(B, ta); S.combatEnd(B);
  t.ok(C.resist(B, 12) === 50, 'fix 190 on: it stays after the fight');
  ctx.WgCodePatch.forced = {}; B._enchOn = false;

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
};
