/* Actors sliding past each other (77_wg_ai.js `room`; 73_wg_scripts.js `stepTo`, `go`; cs-ghidra/archive/r71_theft_and_stairs.md,
   cs-ghidra/archive/r74_todo_guesses.md 4.3, 0x5511d0): the game's actors slide past one another instead of pushing. Static:
   NPCs stuck on stairs, walking in place.
   - Two NPCs walking head-on along one line slide past each other, and both reach where they go.
   - One a little off the line keeps 0.99 of the way to the other's circle and slides the rest along it (the part of
     it into the circle, along the contact normal, taken off).
   - Head on (a dot under -0.7) the normal is turned by a quarter of its perpendicular: one walking straight at another
     standing in its way goes round it, to its own right, and gets where it goes. */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('walker_a', 'a1', [1000, 1000, 0]), ref('walker_b', 'b1', [1600, 1000, 0])] }];
  let now = 0;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => now }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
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
  const S = ctx.WgScripts, W = ctx.WgAI;
  S.on = true;
  await S.gather();
  const a = { key: 'a1', id: 'walker_a' }, b = { key: 'b1', id: 'walker_b' };
  const A = S.actorOf(a, true), B = S.actorOf(b, true);
  const flat = q => [Math.round(q[0]), Math.round(q[1])];

  // Head-on along y = 1000: each walks to where the other stands.
  S.ai(a, 'travel', ['1600', '1000', '0'], { self: a }, true);
  S.ai(b, 'travel', ['1000', '1000', '0'], { self: b }, true);
  let closest = Infinity, aDone = false, bDone = false;
  for (let i = 0; i < 400 && !(aDone && bDone); i++) {
    now += 50; S.frame(0.05);
    closest = Math.min(closest, S.dist(a, b));
    aDone = aDone || Math.hypot(S.posOf(a)[0] - 1600, S.posOf(a)[1] - 1000) <= 64;
    bDone = bDone || Math.hypot(S.posOf(b)[0] - 1000, S.posOf(b)[1] - 1000) <= 64;
  }
  t.ok(aDone && bDone, 'head-on, they slide past each other and both get where they go: ' + JSON.stringify([flat(S.posOf(a)), flat(S.posOf(b))]));
  t.ok(closest >= W.ROOM - 1, 'never closer than the room each keeps: ' + closest.toFixed(1));

  // A step a little off the line: 0.99 of the way to the circle kept, the rest slid along it (the contact normal's part off).
  A.ai = null; B.ai = null; A._route = null; B._route = null; A._moving = false; B._moving = false;
  S.place(a, { pos: [1000, 1000, 0] }); S.place(b, { pos: [1000, 1060, 0] });
  const p = [1010, 1010, 0];
  W.room('a1', p, [1000, 1000, 0]);
  {
    // Meets the circle at t: |(10t, 10t - 60)| = 56; normal there; dot -0.65 (not head on), no turn.
    const tc = (6 - Math.sqrt(36 - 4 * 2.32)) / 2, cx = 10 * tc, cy = 10 * tc - 60, nx = cx / 56, ny = cy / 56;
    const rx = 10 * (1 - tc), ry = 10 * (1 - tc), into = rx * nx + ry * ny;
    const ex = 1000 + 10 * 0.99 * tc + rx - into * nx, ey = 1000 + 10 * 0.99 * tc + ry - into * ny;
    t.ok(Math.abs(p[0] - ex) < 1e-6 && Math.abs(p[1] - ey) < 1e-6 && W.lastRoom && W.lastRoom.id === 'walker_b',
      '0.99 of the way to the circle kept, the rest slid along it: ' + JSON.stringify(p) + ' (' + [ex, ey] + ') on ' + JSON.stringify(W.lastRoom));
  }
  // Head on: straight into it, the normal turned a quarter of its perpendicular - it slides to its own right (+x heading +y).
  {
    const h = [1000, 1010, 0];
    W.room('a1', h, [1000, 1000, 0]);
    t.ok(h[0] > 1000.5 && Math.hypot(h[0] - 1000, h[1] - 1060) >= W.ROOM - 1e-6, 'head on (dot under -0.7), it is turned to its right, not stopped: ' + JSON.stringify(h));
    const h2 = [1000, 1010, 0];
    W.room('player', h2, [1000, 1000, 0]);
    t.ok(Math.abs(h2[0] - 1000) < 1e-6, 'never for the player: ' + JSON.stringify(h2));
  }
  // Not stepping from anywhere known and already inside: put out of it the shortest way, as before.
  const q = [1000, 1030, 0];
  W.room('nobody', q);
  t.ok(Math.abs(Math.hypot(q[0] - 1000, q[1] - 1060) - W.ROOM) < 1e-6, 'one already inside is put out: ' + JSON.stringify(q.map(Math.round)));

  // One standing straight in its way: head on, the normal turned, it goes round it and gets where it goes (r74 4.3).
  S.place(a, { pos: [1000, 1000, 0], rot: [0, 0, 0] }); S.place(b, { pos: [1000, 1300, 0] });
  S.ai(a, 'travel', ['1000', '1600', '0'], { self: a }, true);
  let near = Infinity, there = false, right = false;
  for (let i = 0; i < 400 && !there; i++) {
    now += 50; S.frame(0.05);
    near = Math.min(near, S.dist(a, b));
    if (Math.abs(S.posOf(a)[1] - 1300) < 20 && S.posOf(a)[0] > 1000) right = true;
    there = Math.hypot(S.posOf(a)[0] - 1000, S.posOf(a)[1] - 1600) <= 64;
  }
  t.ok(there && right, 'it goes round one standing in its way, by its right, and gets there: ' + JSON.stringify(flat(S.posOf(a))));
  t.ok(near >= W.ROOM - 1, 'never inside its room: ' + near.toFixed(1));
};
