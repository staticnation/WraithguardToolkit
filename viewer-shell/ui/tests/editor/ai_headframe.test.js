/* Head tracking wired into the actors' frame (73_wg_scripts.js `actorsFrame` -> 77_wg_ai.js
   `headFrame`): a live actor's batches are turned toward the player (the camera) in range and in
   front, eased, and brought back when it is off, dead, or nothing is near. */
'use strict';
const { addTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const store = new Map();
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('guard_b', 'n1', [0, 0, 0])] }];
  const cam = { tx: 100, ty: 200, tz: 116, dist: 0, el: 0, az: 0 };   // the player at (100, 200): front, left of nothing - to the right of +y
  const calls = [];
  const batch = { live: true };
  const R = { _uvSecs: 5, groundZ: () => 0, cam, pickables: [], setBoneTurn: (b, n, yaw, pitch) => { calls.push([b, n, yaw, pitch]); return true; } };
  const ctx = {
    console, Math, JSON, Map, Set, WeakSet, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R, _liveRefs: new Map([['n1', { batches: [batch] }]]) },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const A = S.actorOf({ key: 'n1', id: 'guard_b' }, true);
  A.tag = 'NPC_';
  // The player is at (100, 200), the actor at the origin facing +y: 224 away, in front, to the right (sin yaw 0.447).
  S.actorsFrame(0.1);
  const last = () => calls[calls.length - 1];
  t.ok(calls.length === 1 && last()[0] === batch && last()[1] === 'bip01 head', 'the actor\'s batch is turned: ' + JSON.stringify(last()));
  t.ok(last()[2] < 0 && Math.abs(last()[2] + 0.5 * Math.asin(100 / Math.hypot(100, 200))) < 1e-6, 'toward the player (right: negative yaw), half way after 0.1 s');
  S.actorsFrame(0.2);
  t.ok(Math.abs(last()[2] + Math.asin(100 / Math.hypot(100, 200))) < 1e-6, 'and all the way a moment later');
  W.setHeadTrack(false);
  S.actorsFrame(0.1);
  t.ok(last()[2] > -0.3 && last()[2] < 0, 'off: it eases back');
  for (let i = 0; i < 40; i++) S.actorsFrame(0.1);
  t.ok(last()[2] === 0 && last()[3] === 0, 'to rest');
  const n = calls.length; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'and nothing more is asked of the renderer');
  W.setHeadTrack(true);
  cam.ty = -300; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'the player behind: it looks ahead');
  cam.ty = 200; A.dead = true; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'a dead actor does not look');
};
