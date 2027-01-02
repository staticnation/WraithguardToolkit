/* The AI's crowd tests asked the cheap way first (77_wg_ai.js `room`, `headFrame`, `look`; Static 2027-01-02, "hard to test at
   5 fps"): outdoors every walker was tested against every actor of the loaded cells, each with its cell, every frame. Where
   the other stands is asked first now, the rest only of one that could count. The answers must be the ones a full test of
   every actor gives: a crowd far off changes nothing, and the ones at the very edge of each range still count. */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos, scale) => ({ id, key, pos, rot: [0, 0, 0], scale: scale || 1 });
  const refs = [ref('me', 'm', [0, 0, 0]), ref('edge', 'e', [55.9, 0, 127.9]), ref('high', 'h', [10, 0, 128]), ref('big', 'b', [0, 0, 0], 2)];
  for (let i = 0; i < 200; i++) refs.push(ref('far' + i, 'f' + i, [3000 + i * 40, 3000, 0]));
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs }];
  const actors = {}; for (const r of refs) actors[r.id] = { tag: 'NPC_', items: [], stats: [100, 50, 80] };
  const calls = [];
  const ctx = {
    console, Math, JSON, Map, Set, WeakSet, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {}, schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells }, _liveRefs: new Map([['m', { batches: [{}] }]]),
      R: { groundZ: () => 0, pickables: [], cam: { tx: -90000, ty: -90000, tz: 116, dist: 1, az: 0, el: 0 }, walk: false,
        setBoneTurn: (b, n, yaw, pitch) => { calls.push([yaw, pitch]); return true; } } },
    WgSound: { place: { on: false } }, WALK: { eye: 116, walk: 150, run: 300, step: 34, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) { if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [], actors }; return {}; },
    },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('71_wg_walk.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  S.on = true; await S.gather();
  for (const r of refs) S.actorOf({ key: r.key, id: r.id }, true);
  const J = JSON.stringify;

  // The spacing: the one just inside ROOM across and 128 in height is met; the one 128 up is not; the crowd far off is never.
  S.place({ key: 'b', id: 'big' }, { pos: [9000, 9000, 0] });
  const p = [1, 0, 0];
  W.room('m', p);
  t.ok(W.lastRoom && W.lastRoom.key === 'e' && Math.abs(Math.hypot(p[0] - 55.9, p[1]) - W.ROOM) < 1e-6,
    'the one at the edge of the circle and of the height still takes its room: ' + J(p) + ' ' + J(W.lastRoom));
  S.place({ key: 'e', id: 'edge' }, { pos: [5000, 5000, 0] });
  const q = [1, 0, 0]; W.room('m', q);
  t.ok(!W.lastRoom && J(q) === '[1,0,0]', 'and one 128 up, or far off, takes none: ' + J(q));
  const q2 = [3000.5, 3000, 0]; W.room('m', q2);
  t.ok(W.lastRoom && W.lastRoom.key === 'f0', 'a crowd met is met as before: ' + J(W.lastRoom));

  // The head: the nearest in range and in front; a bigger one counts farther off (the range times its scale).
  const g = W.gs.ai, base = +g.fMaxHeadTrackDistance || 0;
  t.ok(base > 0, 'a head-track range: ' + base);
  S.place({ key: 'h', id: 'high' }, { pos: [9000, -9000, 0] });
  S.place({ key: 'b', id: 'big' }, { pos: [0, base * 2 - 1, 0] });
  const A = S.actors.get('m'); A.tag = 'NPC_';
  W.near = () => true;
  calls.length = 0; W.headFrame(A, 10);
  t.ok(calls.length === 1 && Math.abs(calls[0][0]) < 1e-9, 'the big one at twice the range less one is looked at: ' + J(calls));
  S.place({ key: 'b', id: 'big' }, { pos: [0, base * 2 + 1, 0] });
  A._head = null; calls.length = 0; W.headFrame(A, 10);
  t.ok(calls.length === 0, 'and one past it is not: ' + J(calls));
};
