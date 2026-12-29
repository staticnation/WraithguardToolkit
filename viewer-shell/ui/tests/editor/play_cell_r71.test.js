/* The same cell test beyond crimes (cs-ghidra/archive/r71_theft_and_stairs.md, H; 73_wg_scripts.js `cellHere`): `actors` keeps the actors
   of an interior left behind, at their own cell's coordinates, near the same origin as the room the player is in. Such an
   actor does not think or walk (`actorsFrame`), is no body for the player (71_wg_walk.js `actorAt`) and takes no room from
   one that walks (77_wg_ai.js `room`); an actor of the player's own room still does all three. In Play (the ship left the
   scene) and in the Preview (both interiors in the scene, the player in the office). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  // The room the player is in, and the interior it came from, both about the origin; Jiub stands where the clerk does.
  const office = { kind: 'int', name: 'Census Office', refs: [ref('clerk', 'c1', [200, 0, 0])] };
  const ship = { kind: 'int', name: 'Imperial Prison Ship', refs: [ref('jiub', 'j1', [-200, 0, 0])] };
  const R = { _uvSecs: 0, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [], walk: false };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], centre: ship, cells: [ship] }, R }, WgSound: { place: { on: false } },
    WALK: { eye: 116, walk: 150, run: 300, step: 34, radius: 29 },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '71_wg_walk.js', '73_wg_scripts.js', '77_wg_ai.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, Wk = ctx.WgWalk, AI = ctx.WgAI;
  S.say = () => {}; S.drawState = () => {};
  S.on = true;
  const tk = (c, i) => ({ key: c.refs[i].key, id: c.refs[i].id, ref: c.refs[i] });
  // Jiub is made on the ship; then the player goes to the Census Office.
  const J = S.actorOf(tk(ship, 0), true); J.tag = 'NPC_';
  ctx.App._scene = { origin: [0, 0], centre: office, cells: [office] };
  const K = S.actorOf(tk(office, 0), true); K.tag = 'NPC_';
  S.actorOf({ player: true }, true);
  // Who thinks and walks this frame: `actorStep` is the AI's step.
  const stepped = [];
  S.actorStep = A => stepped.push(A.id);
  // The player's body against actors only: an empty collision world.
  Wk.st.collide = true;
  Wk._world = { tris: new Float32Array(0), grid: new Map(), actors: [], count: 0 };
  const blocks = x => Wk.actorAt(x, 0, 0, 29);
  const roomAt = x => { const p = [x, 0, 0]; AI.room('other', p); return Math.round(p[0]) !== x || Math.round(p[1]) !== 0; };

  const check = (how) => {
    stepped.length = 0;
    S.actorsFrame(0.05);
    t.ok(stepped.includes('clerk'), how + ': the clerk of the room thinks and walks: ' + stepped);
    t.ok(!stepped.includes('jiub'), how + ': Jiub of the ship left behind does not: ' + stepped);
    t.ok(blocks(200), how + ': the clerk is a body the player cannot walk into');
    t.ok(!blocks(-200), how + ': Jiub is no unseen body in the room');
    t.ok(roomAt(210), how + ': an actor stepping onto the clerk is kept out of its room');
    t.ok(!roomAt(-190), how + ': one stepping where Jiub stood in the ship is not pushed');
    t.ok(S.cellHere(K) && !S.cellHere(J) && S.crimeHere(K) && !S.crimeHere(J), how + ': cellHere and crimeHere agree');
  };

  // ---- 1. In Play: the ship left the scene.
  ctx.WgPlay = { on: true };
  check('Play');

  // ---- 2. The Preview with both interiors in the scene: the player's interior (the scene's centre) only.
  ctx.WgPlay = { on: false };
  ctx.App._scene = { origin: [0, 0], centre: office, cells: [office, ship] };
  check('Preview');

  // ---- 3. Jiub keeps its state: back on the ship, it thinks again and the clerk is the one left behind.
  ctx.App._scene = { origin: [0, 0], centre: ship, cells: [ship, office] };
  stepped.length = 0; S.actorsFrame(0.05);
  t.ok(stepped.includes('jiub') && !stepped.includes('clerk') && S.actors.get('j1') === J, 'back on the ship Jiub goes on, the clerk waits: ' + stepped);

  // ---- 4. No scene centre (no cell known): every actor counts, as before.
  ctx.App._scene = { origin: [0, 0], cells: [office, ship] };
  t.ok(S.cellHere(K) && S.cellHere(J), 'no centre: no cell test');
};
