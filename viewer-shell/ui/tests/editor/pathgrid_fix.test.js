/* Path grid mode's "Fix invalid points" (F11), the Construction Set's FixInvalidPoints:
   exterior sea / under-land points, an interior's below its water, exact duplicates, then
   unlinked points; the count in a toast; nothing to fix sends nothing; one undo. */
'use strict';
const { page } = require('./harness');

async function run(t, { grid, points, edges, scene, label }) {
  const p = page({
    modules: ['src/38_wg_cellkey.js', 'src/47_wg_overlay.js', 'src/48_wg_tools.js', 'src/54_wg_pathgrid_edit.js'],
    html: '<div id="vpwrap"></div>',
    engine: () => [],
    answer: (url, b) => url === 'get' ? { grid, points, edges }
      : { grid, points: b.points, edges: b.edges, queued: true },
  });
  const { w } = p;
  w.App._scene = Object.assign({ origin: [0, 0] }, scene);
  w.landHeightAt = (c, x, y) => c.land;   // flat land per cell
  w.WgTools.sc = () => w.App._scene;
  const posts = [];
  w.WgEditor = {
    gridOn: false, held: new Set(), canEdit: () => true, refreshPending() {}, links: () => ({}),
    projector: () => (pt => [pt[0], pt[1]]), snapPos: v => v,
    currentCell: () => ({ key: grid ? '(0, 0)' : 'int:Room', label }),
    async ask(link, body) { if (link === 'editPathgridSet') posts.push(body); return w.__answer(link === 'editPathgrid' ? 'get' : 'set', body); },
  };
  w.CellKey.spec = () => (grid ? '0,0' : 'int:Room');
  await w.WgPath.start();
  w.__toasts.length = 0;
  return { P: w.WgPath, w, posts, toasts: w.__toasts, wait: p.wait };
}

module.exports = async (t) => {
  const ext = (land) => ({ cells: [{ kind: 'ext', gx: 0, gy: 0, land }] });
  const link = (...pairs) => pairs.flatMap(([a, b]) => [[a, b], [b, a]]);

  // Exterior: sea point gone, under-land raised to land + 5, under-land with land <= 0 gone, above land kept.
  {
    const pts = [[10, 10, -50], [20, 10, 80], [30, 10, 700], [40, 10, 300], [50, 10, 200], [60, 10, 100]];
    // land 200: (10,10,-50) is under the land and the land > 0: raised; so use per-point land below.
    const r = await run(t, { grid: [0, 0], points: pts, edges: link([0, 1], [1, 2], [2, 3], [3, 4], [4, 5]), scene: ext(200), label: '(0, 0)' });
    r.w.landHeightAt = (c, x) => ({ 10: -20, 20: 200, 30: 200, 40: 200, 50: 200, 60: 200 })[x];
    // pt0: z -50 < land -20 and land <= 0: removed. pt1: z 80 < 200: raised to 205.
    // pt2 z 700 above land, kept. pt3 z 300 kept. pt4 z 200 == land, z >= 0: kept. pt5 z 100 < 200: raised to 205.
    r.P.keys({ key: 'F11' });
    await r.wait(5);
    const g = r.P.grids.get('0,0');
    t.ok(JSON.stringify(g.pts) === '[[20,10,205],[30,10,700],[40,10,300],[50,10,200],[60,10,205]]', 'exterior: ' + JSON.stringify(g.pts));
    t.ok(r.toasts.some(m => m === 'Fixed 3 path grid points'), 'count message: ' + JSON.stringify(r.toasts));
    t.ok(r.posts.length === 1, 'one change sent');
    // Undo: one step puts it all back.
    r.P.keys({ key: 'z', ctrlKey: true });
    await r.wait(5);
    t.ok(r.P.grids.get('0,0').pts.length === 6 && r.P.grids.get('0,0').pts[1][2] === 80, 'undo restores the grid');
    t.ok(r.posts.length === 2, 'undo sent one change');
  }

  // Sea: on or above the land (land 0 here) with z < 0 -> gone; land 0 and z 0 stays.
  {
    const r = await run(t, { grid: [0, 0], points: [[1, 1, -5], [2, 1, 0], [3, 1, 40]], edges: link([0, 1], [1, 2]), scene: ext(-300), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    const g = r.P.grids.get('0,0');
    t.ok(JSON.stringify(g.pts) === '[[2,1,0],[3,1,40]]' && JSON.stringify(g.edges) === '[[0,1],[1,0]]', 'sea point removed, links reindexed: ' + JSON.stringify([g.pts, g.edges]));
    t.ok(r.toasts.includes('Fixed 1 path grid point'), 'singular count: ' + JSON.stringify(r.toasts));
  }

  // Interior: with water, strictly below it is removed (equal stays); without the flag, kept.
  {
    const room = (water) => ({ cells: [{ kind: 'int', water }] });
    const pts = [[1, 1, -100], [2, 1, 0], [3, 1, 50]];
    let r = await run(t, { grid: null, points: pts, edges: link([0, 1], [1, 2]), scene: room(0), label: 'Room' });
    r.P.fixInvalid(); await r.wait(5);
    t.ok(JSON.stringify(r.P.grids.get('int:Room').pts) === '[[2,1,0],[3,1,50]]', 'interior: below the water removed, at it kept');
    r = await run(t, { grid: null, points: pts, edges: link([0, 1], [1, 2]), scene: room(null), label: 'Room' });
    r.P.fixInvalid(); await r.wait(5);
    t.ok(r.posts.length === 0 && r.toasts.some(m => /nothing to fix/.test(m)), 'no water: nothing removed: ' + JSON.stringify(r.toasts));
  }

  // Duplicates: exact removed (first kept), a near one kept.
  {
    const r = await run(t, { grid: [0, 0], points: [[5, 5, 90], [5, 5, 90], [5, 5, 90.5], [9, 9, 90]], edges: link([0, 2], [1, 3], [2, 3]), scene: ext(0), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    const g = r.P.grids.get('0,0');
    // The posted points are rounded by the page, so check the in-memory ones before the round trip answer.
    t.ok(g.pts.length === 3 && g.pts[0][2] === 90 && r.toasts.includes('Fixed 1 path grid point'), 'exact duplicate removed, near one kept: ' + JSON.stringify([g.pts, r.toasts]));
  }

  // Unlinked: one with no links, and one orphaned by an earlier removal (its only neighbor in the sea).
  {
    const r = await run(t, { grid: [0, 0], points: [[1, 1, 10], [2, 1, -20], [3, 1, 10], [4, 1, 10], [5, 1, 10]], edges: link([1, 2], [3, 4]), scene: ext(-500), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    const g = r.P.grids.get('0,0');
    // pt1 in the sea gone; pt2 orphaned by it, pt0 never linked: both gone; 3-4 stay.
    t.ok(JSON.stringify(g.pts) === '[[4,1,10],[5,1,10]]' && JSON.stringify(g.edges) === '[[0,1],[1,0]]', 'unlinked and orphaned removed: ' + JSON.stringify([g.pts, g.edges]));
    t.ok(r.toasts.includes('Fixed 3 path grid points'), 'count: ' + JSON.stringify(r.toasts));
  }

  // Nothing to fix: says so, sends no change, adds no undo step.
  {
    const r = await run(t, { grid: [0, 0], points: [[1, 1, 50], [2, 1, 60]], edges: link([0, 1]), scene: ext(0), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    t.ok(r.posts.length === 0 && r.P.undoStack.length === 0 && r.toasts.some(m => /nothing to fix/.test(m)), 'nothing to fix: ' + JSON.stringify(r.toasts));
  }

  // Empty grid and an over-large one: a warning only.
  {
    let r = await run(t, { grid: [0, 0], points: [], edges: [], scene: ext(0), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    t.ok(r.posts.length === 0 && r.toasts.some(m => /empty/.test(m)), 'empty grid warns: ' + JSON.stringify(r.toasts));
    const big = Array.from({ length: 2001 }, (_, i) => [i, 0, -9]);
    r = await run(t, { grid: [0, 0], points: big, edges: [], scene: ext(0), label: '(0, 0)' });
    r.P.fixInvalid(); await r.wait(5);
    t.ok(r.posts.length === 0 && r.P.grids.get('0,0').pts.length === 2001 && r.toasts.some(m => /2000/.test(m)), 'over 2000 warns only: ' + JSON.stringify(r.toasts));
  }
};
