/* Who sees a theft (cs-ghidra/archive/r71_theft_and_stairs.md; cs-ghidra/crime_and_stealth.md 5.1-5.3, 11.2): only NPCs, and only those in
   the player's own cell when the player is indoors. An NPC of an interior visited before keeps its own cell's coordinates,
   near the same origin, and is no witness; a creature in the room never notices a theft. (The setup is crime_r48.test.js's.) */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  // The room the player is in, and the interior it came from: both near the origin.
  const office = { kind: 'int', name: 'Census Office', refs: [ref('clerk', 'c1', [200, 0, 0]), ref('rat', 'r1', [0, 200, 0])] };
  const ship = { kind: 'int', name: 'Imperial Prison Ship', refs: [ref('jiub', 'j1', [150, 150, 0])] };
  const R = { _uvSecs: 0, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] };
  const store = new Map();
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], centre: { kind: 'int', name: 'Imperial Prison Ship' }, cells: [ship] }, R }, WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat;
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  C.rng = () => 0.5;
  const skills = new Array(27).fill(30);
  const ids = ['clerk', 'rat', 'jiub'];
  const got = S.readScene({
    actors: ids.map(id => [id, id === 'rat' ? 'CREA' : 'NPC_', 1]),
    actor_stats: ids.flatMap((_, r) => [[r, 100], [r, 50], [r, 200]]),
    actor_fight: ids.map((_, r) => [r, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0, 0, 0]),
    actor_skills: ids.map((_, r) => [r, ...skills]),
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  const tk = (c, i) => ({ key: c.refs[i].key, id: c.refs[i].id, ref: c.refs[i] });
  // Jiub is made on the ship; then the player goes to the Census Office and the ship leaves the scene (`actors` keeps Jiub).
  const J = S.actorOf(tk(ship, 0), true);
  ctx.App._scene = { origin: [0, 0], centre: { kind: 'int', name: 'Census Office' }, cells: [office] };
  const K = S.actorOf(tk(office, 0), true), Rt = S.actorOf(tk(office, 1), true);
  S.actorOf({ player: true }, true);
  const P0 = { player: true };
  for (const X of [J, K, Rt]) { X.rates = [0, 0, 0, 100]; X.disp = 50; }
  const fresh = () => { logged.length = 0; S.state.pcBounty = 0; S.state.crimeStamp = 0; for (const X of [J, K, Rt]) { X._crimeStamp = 0; X._arrestBit = false; X._fightChange = 0; X._dispChange = 0; X.enemies = []; X.combat = null; X._alert = null; } };
  t.ok(S.dist(J.t, P0) < 4096 && S.dist(K.t, P0) < 4096 && S.dist(Rt.t, P0) < 4096, 'all three stand within fAlarmRadius of the player');

  // ---- 1. In Play: the clerk in the room sees the theft and is the witness; Jiub of the ship is neither.
  ctx.WgPlay = { on: true, stealth: s => s };
  fresh();
  let out = S.commitCrime('Theft', { value: 100 });
  t.ok(out.join() === 'clerk', 'Play: the clerk in the room is the one witness: ' + out);
  t.ok(logged.some(l => /^clerk sees the theft/.test(l)) && !logged.some(l => /^jiub /.test(l)), 'the Scripts log names the clerk, never Jiub: ' + logged.join(' | '));
  t.ok(S.crimeHere(K) && !S.crimeHere(J), 'crimeHere: the clerk yes, Jiub (a cell left) no');

  // ---- 2. The clerk out of the way (disabled): nobody can see it. Jiub has line of sight and is close, but in another
  // interior; the rat is in the room, but a creature never notices a theft.
  fresh(); S.disabled.add('c1');
  out = S.commitCrime('Theft', { value: 100 });
  t.ok(out.length === 0 && S.bounty() === 0, 'Play: only Jiub (another interior) and the rat (a creature) near: no one sees the theft: ' + out);
  // The rat does notice an Attack (detectAttack counts creatures); the witnesses are still only NPCs of the room.
  fresh();
  const atk = S.commitCrime('Attack', { victim: tk(office, 1) });
  t.ok(!atk.includes('jiub'), 'Play: Jiub is no witness of an Attack in the office either: ' + atk);
  S.disabled.delete('c1');

  // ---- 3. Outside Play (the Preview, both interiors in the scene): the same cell test by the player's interior.
  ctx.WgPlay = { on: false, stealth: s => s };
  ctx.App._scene = { origin: [0, 0], centre: { kind: 'int', name: 'Census Office' }, cells: [office, ship] };
  fresh(); S.disabled.add('c1');
  out = S.commitCrime('Theft', { value: 100 });
  t.ok(out.length === 0, 'Preview: Jiub in the ship (in the scene, close, in sight) does not see a theft in the office: ' + out);
  S.disabled.delete('c1');
  fresh();
  out = S.commitCrime('Theft', { value: 100 });
  t.ok(out.join() === 'clerk', 'Preview: the clerk in the office does: ' + out);

  // ---- 4. Outdoors no cell test but the loaded cells: an exterior NPC counts, an interior's does not.
  const yard = { kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('clerk', 'c2', [300, 0, 0])] };
  ctx.App._scene = { origin: [0, 0], centre: { kind: 'ext', gx: 0, gy: 0 }, cells: [yard, ship] };
  const K2 = S.actorOf(tk(yard, 0), true); K2.rates = [0, 0, 0, 100];
  t.ok(S.crimeHere(K2) && !S.crimeHere(J), 'outdoors: the yard\'s NPC is looked at, the ship\'s is not');
};
