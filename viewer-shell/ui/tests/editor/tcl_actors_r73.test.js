/* The console's ToggleCollision for every actor (0x118, 0x55eeac, 0x5638ad; cs-ghidra/archive/r73_reading_list.md 5.2, H):
   off, no actor collides or falls - an NPC walks through what holds it and through the others, at the height it has, and one
   standing still is not dropped (73_wg_scripts.js `collideOff`, `stepTo`, `byControls`, `settleActor`); on again, every actor is
   put on the ground (`groundAll`). */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('walker_a', 'a1', [1000, 1000, 200]), ref('walker_b', 'b1', [1600, 1000, 0])] }];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} },
    document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {},
    schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells }, _liveRefs: new Map([['a1', {}], ['b1', {}]]),
      R: { groundZ: () => 0, pickables: [], cam: { tx: -5000, ty: -5000, tz: 116, dist: 1, az: 0, el: 0 }, walk: false } },
    WgSound: { place: { on: false } },
    WALK: { eye: 116, walk: 150, run: 300, step: 34, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) {
        if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [],
          actors: { walker_a: { tag: 'NPC_', items: [], stats: [100, 50, 80] }, walker_b: { tag: 'NPC_', items: [], stats: [100, 50, 80] } } };
        if (c === 'anim_groups') return '{}';
        return {};
      },
    },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('71_wg_walk.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI, R = ctx.App.R;
  S.on = true;
  await S.gather();
  const a = { key: 'a1', id: 'walker_a' }, b = { key: 'b1', id: 'walker_b' };
  const A = S.actorOf(a, true), B = S.actorOf(b, true);
  S._dt = 0.05;

  // With collision on, a wall in its way holds it.
  const wasMove = ctx.WgWalk.aiMove;
  ctx.WgWalk.aiMove = () => ({ m: null, wall: null });
  S.place(a, { pos: [1000, 1000, 200], rot: [0, 0, Math.PI / 2] });
  t.ok(!S.collideOff() && S.stepTo(a, [1600, 1000, 200], 20, 10) === 'blocked' && S.posOf(a)[0] === 1000, 'collision on: the wall holds it');

  // tcl: through the wall, and at the height it has (the land at 0 under it).
  R.noclip = true;
  let rooms = 0; const wasRoom = W.room; W.room = function () { rooms++; return wasRoom.apply(this, arguments); };
  const r = S.stepTo(a, [1600, 1000, 200], 20, 10), p = S.posOf(a);
  t.ok(S.collideOff() && r === false && p[0] > 1000 && p[2] === 200 && rooms === 0, 'tcl: it walks through the wall, keeps its height and is not kept from the others: ' + J([r, p, rooms]));
  // Through the other actor too: b stands on its line.
  S.place(b, { pos: [1100, 1000, 200] });
  for (let i = 0; i < 20; i++) S.stepTo(a, [1600, 1000, 200], 20, 10);
  t.ok(S.posOf(a)[0] > 1300 && Math.abs(S.posOf(a)[1] - 1000) < 1e-6 && S.posOf(a)[2] === 200, 'and straight through the one in its way: ' + J(S.posOf(a)));
  W.room = wasRoom; ctx.WgWalk.aiMove = wasMove;

  // A Lua script's controls: no floor either.
  S.place(a, { pos: [1000, 1000, 200], rot: [0, 0, 0] });
  A.ctl = { y: 0, m: 1, s: 0, run: false };
  S.byControls(A, 0.1, { walk: 100, run: 200 });
  t.ok(S.posOf(a)[1] > 1000 && S.posOf(a)[2] === 200, 'moved by its controls, it stays at its height: ' + J(S.posOf(a)));
  A.ctl = null;

  // Standing still it is not dropped (no gravity).
  ctx.WgPlay = { on: true };
  let settled = 0; const wasPlace = S.place;
  S.place = function (tt, c) { if (c && c.pos) settled++; return wasPlace.apply(this, arguments); };
  S.settleActor(A, W);
  t.ok(settled === 0, 'standing still it does not fall');
  S.place = wasPlace;

  // On again: everyone put on the ground; the player is Play's (95_wg_play_options.js `ground`).
  S.place(a, { pos: [1000, 1000, 200] }); S.place(b, { pos: [1600, 1000, -50] });
  R.noclip = false; ctx.WgPlay.on = false;   // (in Play a floor not yet come in keeps it where it is: `floorAt`)
  const n = S.groundAll();
  t.ok(n === 2 && S.posOf(a)[2] === 0 && S.posOf(b)[2] === 0, 'on again: each is put on the ground, one under the land up onto it: ' + J([n, S.posOf(a), S.posOf(b)]));
  S.disabled.add('b1'); S.place(b, { pos: [1600, 1000, 300] });
  t.ok(S.groundAll() === 0 && S.posOf(b)[2] === 300, 'a disabled one is left');
  S.disabled.delete('b1');
  void B;
};
