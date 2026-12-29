/* Two holes in the walls (88g, review of r71's walls and room; 71_wg_walk.js `slopeAhead`, 73_wg_scripts.js `stepTo`):
   - An overhang facing down (the underside of a stair run, 40 degrees) is a wall, not a slope walked up: its |nz| is a
     ramp's, but its normal turned to the body points down. It was walked into, the body ending inside the wedge.
   - The room's slide round another actor (77_wg_ai.js `room`) is asked of the walls too: sliding round one standing
     ahead never carries the walker through a wall beside it; held there, it stands (no progress, blocked).
   cs-ghidra/archive/r71_theft_and_stairs.md. */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

/** A collision world of quads (four corners each), each triangle in every square of its box, as `make` lays it out. */
function world(quads, C) {
  const t = [];
  for (const [a, b, c, d] of quads) t.push(...a, ...b, ...c, ...a, ...c, ...d);
  const tris = new Float32Array(t), grid = new Map(), n = tris.length / 9;
  for (let i = 0; i < n; i++) {
    const xs = [tris[i * 9], tris[i * 9 + 3], tris[i * 9 + 6]], ys = [tris[i * 9 + 1], tris[i * 9 + 4], tris[i * 9 + 7]];
    for (let gx = Math.floor(Math.min(...xs) / C); gx <= Math.floor(Math.max(...xs) / C); gx++)
      for (let gy = Math.floor(Math.min(...ys) / C); gy <= Math.floor(Math.max(...ys) / C); gy++) {
        const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
      }
  }
  return { tris, grid, actors: [], count: n };
}
// Level quads: a floor at z from x0 to x1 (y -600..600); a riser at x from z0 to z1.
const level = (x0, x1, z) => [[x0, -600, z], [x1, -600, z], [x1, 600, z], [x0, 600, z]];
const riser = (x, z0, z1, w) => [[x, -(w || 600), z0], [x, w || 600, z0], [x, w || 600, z1], [x, -(w || 600), z1]];

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('walker', 'n1', [-300, 0, 0]), ref('stander', 'n2', [-5, 100, 0])] }];
  let now = 0;
  const picks = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array, Uint32Array,
    performance: { now: () => now }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} },
    document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {},
    schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells }, _liveRefs: new Map([['n1', {}], ['n2', {}]]),
      R: { groundZ: () => 0, pickables: picks, cam: { tx: 0, ty: 0, tz: 0, dist: 1, az: 0, el: 0 }, walk: false } },
    WgSound: { place: { on: false } },
    // 06_gl.js's body, as the page has it.
    WALK: { eye: 116, walk: 150, run: 300, step: 32, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) {
        if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [], actors: { walker: { tag: 'NPC_', items: [], stats: [100, 50, 80] }, stander: { tag: 'NPC_', items: [], stats: [100, 50, 80] } } };
        if (c === 'anim_groups') return '{}';
        return {};
      },
    },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('71_wg_walk.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, Wk = ctx.WgWalk;
  S.on = true;
  await S.gather();
  const walker = { key: 'n1', id: 'walker' };
  const A = S.actorOf(walker, true);
  const r = v => Math.round(v);

  // One walk: the world, where it starts, where it goes; the frames it took and where it ended.
  const walk = (quads, from, to, frames) => {
    Object.assign(Wk._ai, { _world: world(quads, Wk.CELL), _picksRef: picks, _builtAt: [0, 0], _building: false });
    A.ai = null; A._route = null; A._moving = false; A._blockedT = 0;
    S.place(walker, { pos: from.slice(), rot: [0, 0, Math.atan2(to[0] - from[0], to[1] - from[1])] });
    S.ai(walker, 'travel', to.map(String), { self: walker }, true);
    const path = [];
    for (let i = 0; i < (frames || 300); i++) { now += 50; S.frame(0.05); path.push(S.posOf(walker).slice()); }
    return path;
  };

  {
    const B = S.actorOf({ key: 'n2', id: 'stander' }, true);
    S.place({ key: 'n2', id: 'stander' }, { pos: [-5, 100, 0] });
    // A wall along x = 35 (a thin quad, y -600..600), the walker going up y at x 0: the stander ahead, a little left.
    const wall = [[35, -600, 0], [35, 600, 0], [35, 600, 300], [35, -600, 300]];
    const path = walk([wall], [0, -200, 0], [0, 500, 0], 200);
    const mx = Math.max(...path.map(q => q[0]));
    t.ok(mx < 35, 'sliding round the one standing ahead, never through the wall beside it: max x ' + r(mx));
    t.ok(B && Math.abs(S.posOf({ key: 'n2' })[0] + 5) < 1e-6, 'the one standing is not pushed');
    S.place({ key: 'n2', id: 'stander' }, { pos: [5000, 5000, 0] });
  }
  {
    // The underside of a stair run: 40 degrees, from z 200 at x 0 down to the floor at x 238, open below.
    const L = 200 / Math.tan(40 * Math.PI / 180);
    const under = [[0, -600, 200], [L, -600, 0], [L, 600, 0], [0, 600, 200]];
    const path = walk([under], [-300, 0, 0], [600, 0, 0], 200);
    const mx = Math.max(...path.map(q => q[0]));
    t.ok(mx < 155 - 29 + 2, 'an overhang facing down is a wall: stops short of where its chest meets it, max x ' + r(mx));
    t.ok(Wk.slopeAhead({ nz: 0.77, n: [-0.64, 0, 0.77] }, [1, 0, 0]) && !Wk.slopeAhead({ nz: 0.77, n: [-0.64, 0, -0.77] }, [1, 0, 0]), 'a ramp facing up is walked, the same tilt facing down is not');
    t.ok(Wk.slopeAhead({ nz: 0.77, n: [0.64, 0, -0.77] }, [1, 0, 0]), 'whichever face the triangle has (both faces)');
  }
};
