/* The NPC's weapon choice in a fight (92_wg_combat.js `weaponPick` / `takePick`; `ChooseCombatAction` 0x538f00 scoring
   each inventory weapon, 0x5375a0; cs-ghidra/combat.md 14.2, cs-ghidra/archive/r70_open_rows.md): never a weapon at condition 0,
   and when the best-scoring weapon is broken no weapon at all, not the next best (cs-ghidra/archive/r74_todo_guesses.md 7.4), no bow, crossbow or thrown weapon while it swims itself, the bow on land as before; a broken weapon stays in the
   inventory at 0 and is not picked again; creatures and the player pick nothing. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('archer', 'a1', [0, 0, 0]), ref('brute', 'b1', [0, 1000, 0]), ref('mudcrab', 'c1', [5000, 0, 0])] }];
  const R = { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: -9000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('92_wg_combat.js'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat;
  S.say = () => {}; S.drawState = () => {};
  C.rng = () => 0.5;

  const skills = (o) => { const s = new Array(27).fill(20); for (const [k, v] of Object.entries(o)) s[+k] = v; return s; };
  const attrs = [50, 40, 40, 50, 50, 50, 40, 40];
  // Weapons: [id, kind, chop lo/hi, slash lo/hi, thrust lo/hi, speed, reach, weight, health].
  const got = S.readScene({
    actors: [['archer', 'NPC_', 1], ['brute', 'NPC_', 1], ['mudcrab', 'CREA', 1]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [1, 100], [1, 50], [1, 200], [2, 30], [2, 0], [2, 50]],
    actor_fight: [[0, 0, 0, 0, ...attrs, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, ...attrs, 0, 0, 0, 0, 0, 0], [2, 1, 0, 30, ...attrs, 1, 5, 2, 8, 3, 9]],
    actor_skills: [[0, ...skills({ 23: 40, 22: 40 })], [1, ...skills({ 5: 60, 22: 30 })]],
    actor_gear: [[0, 'long bow', 0, 0, 'iron arrow', 20], [1, 'iron longsword', 0, 0, '', 0]],
    weapons: [
      ['long bow', 9, 1, 10, 0, 0, 0, 0, 1, 1, 8, 400],
      ['iron arrow', 12, 1, 5, 0, 0, 0, 0, 1, 1, 0.1, 0],
      ['iron dagger', 0, 3, 5, 3, 5, 4, 5, 2.5, 1, 3, 200],
      ['iron longsword', 1, 2, 12, 3, 10, 1, 8, 1.35, 1, 20, 400],
      ['iron throwing knife', 11, 2, 6, 0, 0, 0, 0, 1, 1, 0.5, 0],
    ],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, w] of Object.entries(got.weapons)) S.weapons.set(id, w);
  const ta = { key: 'a1', id: 'archer', ref: cells[0].refs[0] }, tb = { key: 'b1', id: 'brute', ref: cells[0].refs[1] }, tc = { key: 'c1', id: 'mudcrab', ref: cells[0].refs[2] };
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), M = S.actorOf(tc, true);
  A.items.set('long bow', 1); A.items.set('iron arrow', 20); A.items.set('iron dagger', 1);
  B.items.set('iron longsword', 1); B.items.set('iron dagger', 1);

  // ---- on land: the bow (x fAIRangeMeleeWeaponMult 5, arrows' chop most added) over the dagger, as before.
  let p = C.weaponPick(S, A);
  t.ok(p && p.id === 'long bow' && Math.abs(p.score - 0.4 * 15 * 5) < 1e-9, 'on land the archer keeps its bow: ' + JSON.stringify(p));
  A._cb = { timer: 0, th: 0, mode: null, drawn: false }; C.decide(S, A, B);
  t.ok(A._cb.mode === 'ranged' && A.fight.gear.weapon === 'long bow', 'on land it shoots: ' + JSON.stringify([A._cb.mode, A.fight.gear.weapon]));

  // ---- swimming itself (r70): no ranged weapon; the dagger. Water 500 over its feet (WgAI `swimming`).
  R.water = { z: 500 };
  p = C.weaponPick(S, A);
  t.ok(p && p.id === 'iron dagger', 'a swimming archer with a bow and a dagger picks the dagger: ' + JSON.stringify(p));
  A._cb = { timer: 0, th: 0, mode: null, drawn: true, _was: 'ranged' }; C.decide(S, A, B);
  t.ok(A._cb.mode === 'melee' && A.fight.gear.weapon === 'iron dagger' && !A._cb.drawn, 'in the water it takes the dagger in hand and draws it: ' + JSON.stringify([A._cb.mode, A.fight.gear.weapon, A._cb.drawn]));
  // A thrown weapon is ranged too.
  A.items.set('iron throwing knife', 10);
  p = C.weaponPick(S, A);
  t.ok(p && p.id === 'iron dagger', 'nor a thrown weapon while swimming: ' + JSON.stringify(p));
  A.fight.gear.weapon = 'long bow'; A.items.delete('iron dagger');
  p = C.weaponPick(S, A);
  t.ok(p && p.id === '', 'a swimmer with only ranged weapons: bare hands: ' + JSON.stringify(p));
  A.items.set('iron dagger', 1); A.items.delete('iron throwing knife');
  // Out of the water: the bow again, its arrows back in the quiver.
  R.water = null;
  A._cb = { timer: 0, th: 0, mode: null, drawn: false }; C.decide(S, A, B);
  t.ok(A._cb.mode === 'ranged' && A.fight.gear.weapon === 'long bow' && A.fight.gear.ammo === 'iron arrow' && A.fight.gear.ammoCount === 20, 'back on land the bow and its arrows: ' + JSON.stringify(A.fight.gear));
  // A shot takes one arrow out of its inventory too (cs-ghidra/combat.md 15.8).
  C.shoot(S, A, { t: tb }, B, { s: 1 });
  t.ok(A.fight.gear.ammoCount === 19 && A.items.get('iron arrow') === 19, 'a shot spends an arrow from the quiver and the inventory: ' + [A.fight.gear.ammoCount, A.items.get('iron arrow')]);

  // ---- condition 0 (r70): never picked; the best broken, no weapon at all, not the next best (r74 7.4).
  p = C.weaponPick(S, B);
  t.ok(p && p.id === 'iron longsword', 'the sound longsword first: ' + JSON.stringify(p));
  B.fight.gear.cond = 0;
  p = C.weaponPick(S, B);
  t.ok(p && p.id === '', 'the best weapon (longsword) at condition 0 in hand: no weapon, not the dagger (r74 7.4): ' + JSON.stringify(p));
  B._cb = { timer: 0, th: 0, mode: null, drawn: false }; C.decide(S, B, A);
  t.ok(B.fight.gear.weapon === '' && B._cb.mode === 'melee', 'it fights with its fists: ' + JSON.stringify([B.fight.gear, B._cb.mode]));
  // A broken weapon that is not the best does not stop the best being taken.
  B.fight.gear.weapon = 'iron longsword'; B.fight.gear.cond = 400; B._cond = new Map([['iron dagger', 0]]);
  p = C.weaponPick(S, B);
  t.ok(p && p.id === 'iron longsword', 'a broken dagger, the sound longsword best: the longsword is taken: ' + JSON.stringify(p));
  // Broken by wear: stays in its inventory at 0 and is never taken again.
  B.fight.gear.weapon = 'iron longsword'; B.fight.gear.cond = 3; B._cond = null;
  C.wear(S, B, 5);
  t.ok(B.fight.gear.weapon === '' && B.items.get('iron longsword') === 1 && B._cond && B._cond.get('iron longsword') === 0, 'worn to 0: off its hand, kept at condition 0: ' + JSON.stringify([B.fight.gear, [...(B._cond || [])]]));
  p = C.weaponPick(S, B);
  t.ok(p && p.id === '', 'the broken longsword is not picked again, nor the dagger in its place (r74 7.4): ' + JSON.stringify(p));
  B.items.delete('iron dagger');
  p = C.weaponPick(S, B);
  t.ok(p && p.id === '', 'only a broken weapon: bare hands: ' + JSON.stringify(p));
  // The broken longsword still scores best over a thrown knife: no weapon (r74 7.4).
  B.items.set('iron throwing knife', 5);
  p = C.weaponPick(S, B);
  t.ok(p && p.id === '', 'a broken best longsword over a thrown knife: no weapon (r74 7.4): ' + JSON.stringify(p));
  // A weapon with no condition data (no health) is not "broken".
  B.items.delete('iron longsword');
  p = C.weaponPick(S, B);
  t.ok(p && p.id === 'iron throwing knife', 'a thrown weapon without condition data is still picked: ' + JSON.stringify(p));
  B.items.set('iron longsword', 1);

  // A weapon put away keeps its wear: taken back later, it is not mended (`takePick` keeps it in `A._cond`).
  B.items.set('iron dagger', 1); B.fight.gear.weapon = 'iron longsword'; B.fight.gear.cond = 150; B._cond = null;
  C.takePick(S, B, { id: 'iron dagger' });
  t.ok(B.fight.gear.cond === 200, 'the dagger taken in hand is at its own condition, not the longsword\'s: ' + JSON.stringify(B.fight.gear));
  C.takePick(S, B, { id: 'iron longsword' });
  t.ok(B.fight.gear.weapon === 'iron longsword' && B.fight.gear.cond === 150, 'a longsword swapped away and back keeps its condition: ' + JSON.stringify(B.fight.gear));

  // ---- creatures and the player choose nothing.
  t.ok(C.weaponPick(S, M) === null, 'a creature picks no weapon');
  t.ok(C.weaponPick(S, S.actorOf({ player: true }, true)) === null, 'the player is not picked for');
};
