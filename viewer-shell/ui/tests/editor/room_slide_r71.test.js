/* Actors sliding past each other (77_wg_ai.js `room`; 73_wg_scripts.js `stepTo`, `go`; cs-ghidra/archive/r71_theft_and_stairs.md):
   the game's actors slide past one another instead of pushing, and one making no progress counts as blocked. Static:
   NPCs stuck on stairs, walking in place.
   - Two NPCs walking head-on along one line slide past each other, and both reach where they go.
   - One a little off the line slides along the other's circle (the part of its step into it taken off).
   - One pressed against an actor standing straight in its way counts as blocked: the timer runs, it no longer counts
     as walking, the leg is given up, and what holds it up is said once in the log. */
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

  // A step a little off the line: it slides along the other's circle, the part heading into it taken off.
  A.ai = null; B.ai = null; A._route = null; B._route = null; A._moving = false; B._moving = false;
  S.place(a, { pos: [1000, 1000, 0] }); S.place(b, { pos: [1000, 1060, 0] });
  const p = [1010, 1010, 0];
  W.room('a1', p, [1000, 1000, 0]);
  t.ok(Math.abs(p[0] - 1010) < 1e-6 && Math.abs(p[1] - 1000) < 1e-6 && W.lastRoom && W.lastRoom.id === 'walker_b',
    'only the part of the step into the other is taken off: ' + JSON.stringify(p) + ' on ' + JSON.stringify(W.lastRoom));
  // Not stepping from anywhere known and already inside: put out of it the shortest way, as before.
  const q = [1000, 1030, 0];
  W.room('nobody', q);
  t.ok(Math.abs(Math.hypot(q[0] - 1000, q[1] - 1060) - W.ROOM) < 1e-6, 'one already inside is put out: ' + JSON.stringify(q.map(Math.round)));

  // Pressed against one standing straight in its way: no progress, so blocked - it does not walk in place forever.
  S.place(a, { pos: [1000, 1000, 0], rot: [0, 0, 0] }); S.place(b, { pos: [1000, 1056.5, 0] });
  S.ai(a, 'travel', ['1000', '1600', '0'], { self: a }, true);
  const logBefore = S.log.length;
  let sawTimer = false, gaveUp = false, walkedInPlace = false;
  for (let i = 0; i < 30; i++) {
    now += 50; S.frame(0.05);
    if (A._blockedT > 0) sawTimer = true;
    if (sawTimer && A._blockedT === 0) gaveUp = true;
    if (A._blockedT > 0 && (A._moving || A._moved)) walkedInPlace = true;
  }
  const at = S.posOf(a);
  t.ok(sawTimer && gaveUp, 'the blocked timer runs and the leg is given up: ' + A._blockedT);
  t.ok(!walkedInPlace, 'while held it no longer counts as walking');
  t.ok(Math.hypot(at[0] - 1000, at[1] - 1056.5) >= W.ROOM - 1e-3 && Math.abs(at[0] - 1000) < 1, 'and stands where it met it, out of its room: ' + JSON.stringify(flat(at)));
  const said = S.log.slice(logBefore).filter(l => /walker_a is held up: it slid on walker_b/.test(l.text));
  t.ok(said.length >= 1 && said.every(l => !(l.n > 1)), 'what holds it up is said as it first counts as blocked, not every frame: ' + JSON.stringify(said));
};
