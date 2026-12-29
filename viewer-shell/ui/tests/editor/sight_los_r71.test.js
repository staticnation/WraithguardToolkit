/* Line of sight (73_wg_scripts.js `los`, `headOf`; 71_wg_walk.js `lineIn`; cs-ghidra/archive/r71_theft_and_stairs.md, H): a ray from the
   observer's head to the target's through the collision shapes, both faces, the actors' own bodies not in it. Static:
   a theft seen with no NPC in view (the drawn-mesh ray, back faces culled, went through a wall from behind).
   - A wall between observer and target blocks, from either side, the player looking and being looked at too.
   - A low table between them, under head height, does not.
   - An open line sees, a long one too (past one leg of `rayIn`), and a wall at its far end still blocks it.
   - With no collision world yet, the drawn meshes are asked as before. */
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
// A wall across x (y -600..600, z 0..300), one-sided as drawn: its corners wound one way only.
const wall = x => [[x, -600, 0], [x, 600, 0], [x, 600, 300], [x, -600, 300]];
// A table top at z from x0 to x1 (y -100..100) and its front, a box under head height.
const table = (x0, x1, z) => [[[x0, -100, z], [x1, -100, z], [x1, 100, z], [x0, 100, z]], [[x0, -100, 0], [x0, 100, 0], [x0, 100, z], [x0, -100, z]]];

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('watcher', 'n1', [0, 0, 0]), ref('thief', 'n2', [1000, 0, 0])] }];
  const picks = [];
  let drawn = null;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array, Uint32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} },
    document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {},
    schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells }, _liveRefs: new Map([['n1', {}], ['n2', {}]]),
      // The player's feet at (0, 0, 0): the camera's pivot a step of 1 behind, at the eye.
      R: { groundZ: () => 0, pickables: picks, cam: { tx: -1, ty: 0, tz: 116, dist: 1, az: 0, el: 0 }, walk: false,
        pickRay: (e, d, max) => drawn ? drawn(e, d, max) : null } },
    WgSound: { place: { on: false } },
    WALK: { eye: 116, walk: 150, run: 300, step: 32, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) {
        if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [],
          actors: { watcher: { tag: 'NPC_', items: [], stats: [100, 50, 80] }, thief: { tag: 'NPC_', items: [], stats: [100, 50, 80] } } };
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
  const W1 = { key: 'n1', id: 'watcher' }, W2 = { key: 'n2', id: 'thief' }, P = { player: true };
  S.actorOf(W1, true); S.actorOf(W2, true);
  const use = quads => Object.assign(Wk._ai, { _world: world(quads, Wk.CELL), _picksRef: picks, _builtAt: [0, 0], _building: false });
  const at = (who, pos) => S.place(who, { pos, rot: [0, 0, 0] });

  t.ok(S.headOf(P) === 116 && S.headOf(W1) === 116, 'heads at Play\'s eye height, 116: ' + S.headOf(P) + ', ' + S.headOf(W1));

  // An open line sees.
  use([]);
  at(W1, [0, 0, 0]); at(W2, [1000, 0, 0]);
  t.ok(S.los(W1, W2) && S.los(W2, W1), 'an open line sees, both ways');
  // Sight ends at the view distance (cs-ghidra/archive/r72_guesses_and_rows.md 1), held to 2500..7168.
  { const vd = S.viewDistance; S.viewDistance = () => 900; t.ok(!S.los(W1, W2), 'past the view distance nothing is seen'); S.viewDistance = vd;
    const sky = ctx.Sky, far = v => { ctx.Sky = { data: { renderer: { fog: { viewingDistance: v } } } }; return S.viewDistance(); };
    t.ok(S.viewDistance() === 7168 && far(10000) === 7168 && far(4000) === 4000 && far(100) === 2500, 'the distance: 7168, or an OpenMW install\'s held to the game\'s limits');
    const was = [ctx.WgPlay, ctx.WgPlayOptions]; ctx.WgPlay = { on: true }; ctx.WgPlayOptions = { viewDist: () => 3000 };
    const own = far(4000); ctx.WgPlay.on = false; t.ok(own === 3000 && far(4000) === 4000, 'in Play its Options\' slider comes first');
    [ctx.WgPlay, ctx.WgPlayOptions] = was; ctx.Sky = sky; }

  // A wall at x 500 between them blocks from either side, its drawn face or its back.
  use([wall(500)]);
  t.ok(!S.los(W1, W2), 'a wall between them blocks the watcher at x 0');
  t.ok(!S.los(W2, W1), 'and the one at x 1000, from the wall\'s other side');
  at(W2, [-1000, 0, 0]);
  t.ok(S.los(W1, W2), 'the wall behind the watcher is not between them');
  // The player too: the theft's observer looking at the player, and the player at it.
  at(W2, [1000, 0, 0]);
  t.ok(!S.los(W2, P) && !S.los(P, W2), 'between an NPC and the player it blocks both ways');
  at(W1, [300, 0, 0]);
  t.ok(S.los(W1, P), 'an NPC on the player\'s side of it sees the player');

  // A low table (top at 80, under head height) between them does not block; a tall cupboard (top at 200) does.
  at(W1, [0, 0, 0]);
  use(table(400, 600, 80));
  t.ok(S.los(W1, W2) && S.los(W2, P), 'a low table between them does not block');
  use(table(400, 600, 200));
  t.ok(!S.los(W1, W2), 'a cupboard over head height does');

  // A long line, past one leg of `rayIn` (1408): open, it sees; a wall near its far end blocks it.
  use([]);
  at(W2, [3000, 0, 0]);
  t.ok(S.los(W1, W2), 'a long open line sees');
  use([wall(2800)]);
  t.ok(!S.los(W1, W2) && !S.los(W2, W1), 'a wall near the far end of a long line blocks, both ways');

  // A bigger actor's head stands higher: scale 2, at 232, sees over a cupboard of 200 that hides one of scale 1.
  at(W2, [1000, 0, 0]);
  use(table(400, 600, 200));
  S.place(W1, { pos: [0, 0, 0], rot: [0, 0, 0], scale: 2 }); S.place(W2, { pos: [1000, 0, 0], rot: [0, 0, 0], scale: 2 });
  t.ok(S.headOf(W1) === 232, 'scale 2: the head at 232: ' + S.headOf(W1));
  t.ok(S.los(W1, W2), 'two big actors see over the cupboard');
  S.place(W1, { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }); S.place(W2, { pos: [1000, 0, 0], rot: [0, 0, 0], scale: 1 });

  // No collision world (not built yet, or the Collision shapes off): the drawn meshes are asked.
  Object.assign(Wk._ai, { _world: null });
  drawn = () => ({ t: 400, obj: { refKey: 'wall' } });
  t.ok(!S.los(W1, W2), 'with no collision world, a drawn wall hides it');
  drawn = null;
  t.ok(S.los(W1, W2), 'and nothing drawn, it sees');
  use([wall(500)]); Wk.st.collide = false;
  t.ok(S.los(W1, W2), 'the Collision shapes off: the collision wall is not asked');
  Wk.st.collide = true;
};
