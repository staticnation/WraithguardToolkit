/* Walls, slopes and steps for the actors (71_wg_walk.js `wallIn`, `stepUp`, `aiMove`; 73_wg_scripts.js `stepTo`;
   cs-ghidra/archive/r71_theft_and_stairs.md, H): the game's actors slide along walls instead of stopping, walk slopes less steep than
   46 degrees, and are lifted onto steps under 32 units. Static: NPCs stuck on stairs.
   - An NPC walking diagonally into a wall slides along it.
   - A 30 degree ramp is walked up; a 50 degree slope stops it at its foot.
   - Stairs of 20-unit risers and 16-unit treads are climbed to the top.
   - A 40-unit ledge stops it; a 30-unit one is stepped onto.
   - The floor is the middle's and, when that is over 2 from the feet, the highest of it and the body box's four corners,
     turned with its heading and scaled (`aiFloor` with `body`, `bodyFloor`; r71, r74 4.1): with its middle short of a
     step on the land it stays on the land; at a ledge's edge with a corner still over the ledge it stays up, and wholly
     past it, it drops; turned, a corner reaches further.
   - The edge stop (r74 4.2): an NPC walking on its own that only a corner holds over a drop of more than max(64, its
     width) stops at the edge; one on a path walks off, and a 50 drop is walked off.
   (The player's slide along a wall: walk_body.) */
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
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('walker', 'n1', [-300, 0, 0])] }];
  let now = 0;
  const picks = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array, Uint32Array,
    performance: { now: () => now }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} },
    document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {},
    schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells }, _liveRefs: new Map([['n1', {}]]),
      R: { groundZ: () => 0, pickables: picks, cam: { tx: 0, ty: 0, tz: 0, dist: 1, az: 0, el: 0 }, walk: false } },
    WgSound: { place: { on: false } },
    // 06_gl.js's body, as the page has it.
    WALK: { eye: 116, walk: 150, run: 300, step: 32, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) {
        if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [], actors: { walker: { tag: 'NPC_', items: [], stats: [100, 50, 80] } } };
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

  // A wall across x = 500, walked into at about 27 degrees off head-on: it slides along it, up the wall, short of it.
  {
    const path = walk([riser(500, 0, 300, 3000)], [0, 0, 0], [2000, 1000, 0]);
    const touch = path.find(q => q[0] > 440);
    const end = path[path.length - 1];
    t.ok(path.every(q => q[0] < 500), 'never through the wall: x ' + r(Math.max(...path.map(q => q[0]))));
    t.ok(touch && end[1] > touch[1] + 300, 'slides along it, not stopping where it met it: met at y ' + (touch && r(touch[1])) + ', ends at y ' + r(end[1]));
    t.ok(Wk.slid({ n: [-1, 0] }, 1, 0) === null && Wk.slid(null, 1, 1) === null, 'head-on (or no normal known), nothing to slide by');
  }

  // A 30 degree ramp from x 0 to 400 onto a floor: walked up, the floor following it.
  {
    const hi = 400 * Math.tan(Math.PI / 6);
    const ramp = [[0, -600, 0], [400, -600, hi], [400, 600, hi], [0, 600, 0]];
    const path = walk([ramp, level(400, 1200, hi)], [-300, 0, 0], [900, 0, hi]);
    const end = path[path.length - 1];
    t.ok(end[0] > 820 && Math.abs(end[2] - hi) < 1, 'a 30 degree ramp is walked up: ends at ' + JSON.stringify(end.map(r)));
    const mid = path.find(q => q[0] > 200);
    // On it, the floor is its uphill corners' (28.48 up the ramp): its middle is over 2 from its feet, so the corners are asked, and the highest wins (`bodyFloor`, r74 4.1).
    t.ok(mid && Math.abs(mid[2] - (mid[0] + 28.48) * Math.tan(Math.PI / 6)) < 4, 'standing on it on the way, on its uphill corners: ' + JSON.stringify(mid && mid.map(r)));
  }

  // A 50 degree slope: steeper than 46, so the floor ahead is a wall; head-on, it stops at its foot.
  {
    const hi = 400 * Math.tan(50 * Math.PI / 180);
    const slope = [[0, -600, 0], [400, -600, hi], [400, 600, hi], [0, 600, 0]];
    const path = walk([slope, level(400, 1200, hi)], [-300, 0, 0], [900, 0, hi], 120);
    const end = path[path.length - 1];
    t.ok(path.every(q => q[0] < 12 && q[2] < 12), 'a 50 degree slope is not climbed: at most ' + JSON.stringify([r(Math.max(...path.map(q => q[0]))), r(Math.max(...path.map(q => q[2])))]));
    t.ok(end[0] > -40, 'it walked to its foot first: x ' + r(end[0]));
  }

  // Stairs: ten risers of 20 and treads of 16 (a pitch of 51 degrees, steeper than the slope rule: steps, not a slope).
  {
    const q = [];
    for (let k = 1; k <= 10; k++) { q.push(riser(16 * (k - 1), 20 * (k - 1), 20 * k)); q.push(level(16 * (k - 1), k < 10 ? 16 * k : 900, 20 * k)); }
    const path = walk(q, [-300, 0, 0], [500, 0, 200]);
    const end = path[path.length - 1];
    t.ok(end[0] > 420 && Math.abs(end[2] - 200) < 1, 'stairs of 20 and 16 are climbed to the top: ends at ' + JSON.stringify(end.map(r)));
    t.ok(!Wk.aiBlocked([-10, 0, 0], 5, 0), 'the stairs are no wall to a straight step at their foot either');
  }

  // A 40-unit ledge (a step or more): it stops at its face. A 30-unit one (under a step) is stepped onto.
  {
    const path = walk([riser(0, 0, 40), level(0, 1200, 40)], [-300, 0, 0], [400, 0, 40], 120);
    t.ok(path.every(q => q[0] < 0 && q[2] < 1), 'a 40-unit ledge blocks: at most x ' + r(Math.max(...path.map(q => q[0]))) + ', z ' + r(Math.max(...path.map(q => q[2]))));
    t.ok(Wk.aiBlocked([-10, 0, 0], 5, 0), 'and is a wall to a straight step');
    const up = walk([riser(0, 0, 30), level(0, 1200, 30)], [-300, 0, 0], [400, 0, 30], 120);
    const end = up[up.length - 1];
    t.ok(end[0] > 300 && Math.abs(end[2] - 30) < 1, 'a 30-unit one is stepped onto: ends at ' + JSON.stringify(end.map(r)));
  }
  // The floor from the body's middle and, when that is over 2 from the feet, its box's four corners, turned with its heading
  // (r71, r74 4.1: 0x552290, 0x553180; the box 29.28 across, 28.48 along, r74 3.4).
  {
    Object.assign(Wk._ai, { _world: world([riser(0, 0, 30), level(0, 1200, 30)], Wk.CELL), _picksRef: picks, _builtAt: [0, 0], _building: false });
    t.ok(Wk.aiFloor(-10, 0, 0, 0) === 0, 'one point: its middle, short of the step, is on the land');
    t.ok(Wk.aiFloor(-10, 0, 0, 0, true) === 0, 'the body: middle 10 short of a 30-unit step on the land at its feet: the corners are not asked, on the land, ' + Wk.aiFloor(-10, 0, 0, 0, true));
    t.ok(Math.abs(Wk.aiFloor(5, 0, 0, 0, true) - 30) < 1e-3, 'its middle over the step: on it, ' + Wk.aiFloor(5, 0, 0, 0, true));
    // Corners asked only when the middle's floor is over 2 from the feet.
    {
      let asked = 0;
      const at = (x, y, mid) => { if (!mid) asked++; return { z: mid ? 1.5 : 30 }; };
      t.ok(Wk.bodyFloor(at, 0, 0, 0, 0, 1) === 1.5 && asked === 0, 'the middle within 2 of the feet: its floor, no corner asked (' + asked + ')');
      asked = 0;
      t.ok(Wk.bodyFloor((x, y, mid) => { if (!mid) asked++; return { z: mid ? -3 : 30 }; }, 0, 0, 0, 0, 1) === 30 && asked === 4, 'over 2 from them: the four corners asked, a higher one wins (' + asked + ')');
      asked = 0;
      t.ok(Wk.bodyFloor((x, y, mid) => { if (!mid) asked++; return mid ? null : { z: 7 }; }, 0, 0, 0, 0, 1) === 7 && asked === 4, 'no floor under the middle: the corners');
      t.ok(Wk.bodyFloor((x, y, mid) => ({ z: mid ? -10 : -20 }), 0, 0, 0, 0, 1) === -10, 'a lower corner does not win');
    }
    // A ledge at 100 (x < 0) over a floor at 0.
    const ledge = [level(-1200, 0, 100), riser(0, 0, 100), level(0, 1200, 0)];
    Object.assign(Wk._ai, { _world: world(ledge, Wk.CELL) });
    t.ok(Math.abs(Wk.aiFloor(20, 0, 100, null, true) - 100) < 1e-3, 'at a ledge\'s edge, its middle 20 past it, the back corners still over it: stays up, ' + Wk.aiFloor(20, 0, 100, null, true));
    t.ok(Math.abs(Wk.aiFloor(20, 0, 100, null)) < 1e-3, '(the middle alone would drop)');
    t.ok(Math.abs(Wk.aiFloor(40, 0, 100, null, true)) < 1e-3, 'wholly past it, square to it: drops to the floor below, ' + Wk.aiFloor(40, 0, 100, null, true));
    // Turned 45 degrees, a corner reaches 41 out along x (29.28 and 28.48 on the diagonal): at 35 past the edge it still holds the body up.
    t.ok(Math.abs(Wk.aiFloor(35, 0, 100, null, true, Math.PI / 4) - 100) < 1e-3, 'a body turned 45 degrees, 35 past the edge: a corner still over the ledge, up, ' + Wk.aiFloor(35, 0, 100, null, true, Math.PI / 4));
    // r89 1: a creature has its own box, half its model's in x (across) and y (along): a rat's 10 wide steps off the ledge
    // where a person's 29.28 still holds it up; a big one's 60 holds it up further out.
    t.ok(Math.abs(Wk.aiFloor(20, 0, 100, null, true, 0, 1, [10, 10])) < 1e-3, 'a small creature\'s box, 20 past the edge: it drops, ' + Wk.aiFloor(20, 0, 100, null, true, 0, 1, [10, 10]));
    t.ok(Math.abs(Wk.aiFloor(50, 0, 100, null, true, 0, 1, [60, 20]) - 100) < 1e-3, 'a wide creature\'s box, 50 past the edge: still up, ' + Wk.aiFloor(50, 0, 100, null, true, 0, 1, [60, 20]));
    // r89 4: the land is sampled every 128 from the observer, then at the target; a sample with no land ends the test.
    {
      const keepG = ctx.App.R.groundZ, keepSc = ctx.App._scene.centre;
      ctx.App._scene.centre = { kind: 'ext' };
      ctx.App.R.groundZ = (x) => (x >= 60 && x < 120 ? 100 : 0);
      t.ok(S.landIn([0, 0, 50], [300, 0, 50]) === false, 'a ridge between two samples (60 to 120): not seen, as the game misses it');
      ctx.App.R.groundZ = (x) => (x >= 100 && x < 160 ? 100 : 0);
      t.ok(S.landIn([0, 0, 50], [300, 0, 50]) === true, 'a ridge under the sample at 128: it blocks');
      ctx.App.R.groundZ = (x) => (x >= 200 ? null : x >= 250 ? 100 : 0);
      t.ok(S.landIn([0, 0, 50], [300, 0, 50]) === false, 'no land at a sample: the land test ends');
      ctx.App.R.groundZ = (x) => (x >= 290 ? 100 : 0);
      t.ok(S.landIn([0, 0, 50], [300, 0, 50]) === true, 'the target itself under the land: blocked');
      ctx.App.R.groundZ = keepG; ctx.App._scene.centre = keepSc;
    }
    {
      const keepL = ctx.App._liveRefs;
      ctx.App._liveRefs = new Map([['cr1', { vis: { x0: -40, x1: 40, y0: -15, y1: 25, z0: 0, z1: 50 } }], ['cr2', { vis: { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 60 } }]]);
      S.actorDefs.set('test_beast', { tag: 'CREA' }); S.actorDefs.set('test_person', { tag: 'NPC_' });
      t.ok(JSON.stringify(S.bodyBox({ key: 'cr1', id: 'test_beast' })) === '[40,20]', 'a creature\'s box: half its model\'s in x and y: ' + JSON.stringify(S.bodyBox({ key: 'cr1', id: 'test_beast' })));
      t.ok(JSON.stringify(S.bodyBox({ key: 'cr2', id: 'test_beast' })) === '[30,30]', 'a box with no width: the bounding radius each way');
      t.ok(S.bodyBox({ key: 'cr1', id: 'test_person' }) === null && S.bodyBox({ player: true }) === null, 'an NPC and the player keep the shared box');
      ctx.App._liveRefs = keepL; S.actorDefs.delete('test_beast'); S.actorDefs.delete('test_person');
    }
    t.ok(Math.abs(Wk.aiFloor(35, 0, 100, null, true, 0)) < 1e-3, '(square to it, the same spot drops)');
    t.ok(Math.abs(Wk.aiFloor(35, 0, 100, null, true, 0, 1.3) - 100) < 1e-3, 'a body scaled 1.3, square to it: its bigger box still over the ledge, up');
    // The edge stop (r74 4.2, 0x552290): only a corner holding it, its middle's floor 100 down (over max(64, its width)),
    // an NPC walking on its own stops at the edge.
    ctx.App.R.groundZ = () => null;
    const path = walk(ledge, [-300, 0, 100], [400, 0, 0], 120);
    t.ok(path.every(q => q[0] <= 0.5 && Math.abs(q[2] - 100) < 1) && path[path.length - 1][0] > -40, 'a 100 drop: it walks to the edge and stops there, up: ' + JSON.stringify(path[path.length - 1].map(r)));
    // One on a path (routed through points) is exempt: up while a corner is over the ledge, then down.
    const route0 = ctx.WgAI.route;
    ctx.WgAI.route = (f, to) => [[f[0] + 1, f[1], f[2]], to];
    const onPath = walk(ledge, [-300, 0, 100], [400, 0, 0], 120);
    ctx.WgAI.route = route0;
    const edge = onPath.filter(q => q[0] > 2 && q[0] < 27), off = onPath.filter(q => q[0] > 60);
    t.ok(edge.length > 0 && edge.every(q => Math.abs(q[2] - 100) < 1), 'one on a path walks off the ledge, up while a corner is over it: ' + JSON.stringify(edge.map(q => q.map(r))));
    t.ok(off.length > 0 && off[off.length - 1][2] < 1, 'and down once wholly off: ' + JSON.stringify(off.length && off[off.length - 1].map(r)));
    // A drop of 50 (under 64) is no edge: it walks off.
    const low = [level(-1200, 0, 50), riser(0, 0, 50), level(0, 1200, 0)];
    const down = walk(low, [-300, 0, 50], [400, 0, 0], 120);
    ctx.App.R.groundZ = () => 0;
    t.ok(down[down.length - 1][0] > 300 && down[down.length - 1][2] < 1, 'a 50 drop is walked off: ' + JSON.stringify(down[down.length - 1].map(r)));
    // The rule itself (r89 2): the drop from the new height (the corner's floor + 2) over max(64, the larger of the box's
    // sizes); no floor under the middle is no stop; Follow is exempt, and a package on the path planner that is not Wander.
    Wk.held = { mid: 30, z: 100, w: 29.28 }; t.ok(Wk.edgeStop(100) === true, '72 down: a stop');
    Wk.held = { mid: 40, z: 100, w: 29.28 }; t.ok(Wk.edgeStop(100) === false, '62 down: none');
    Wk.held = { mid: 38.5, z: 100, w: 29.28 }; t.ok(Wk.edgeStop(100) === false && (Wk.held.mid = 37, Wk.edgeStop(100)) === true, 'the 2 over the floor counts: 63.5 down is none, 65 a stop');
    Wk.held = { mid: 30, z: 100, w: 80 }; t.ok(Wk.edgeStop(100) === false, '72 down for a creature 80 its larger size: none, its size is the limit');
    Wk.held = { mid: null, z: 100, w: 29.28 }; t.ok(Wk.edgeStop(100) === false, 'no floor at all under the middle: no stop, it is simply placed');
    Wk.held = null;
    A.ai = { kind: 'follow', done: false }; t.ok(S.edgeFree(walker) === true, 'a follower is exempt');
    A.ai = { kind: 'escort', done: false }; A._route = null; t.ok(S.edgeFree(walker) === false, 'an escort off a path is not');
    A._route = { path: true }; t.ok(S.edgeFree(walker) === true, 'an escort on a path is');
    A.ai = { kind: 'wander', done: false }; t.ok(S.edgeFree(walker) === false, 'a wander on a path is not');
    A.ai = null; A._route = null; t.ok(S.edgeFree(walker) === false && S.edgeFree({ player: true }) === true, 'one walking on its own is not; the player is');
  }
};
