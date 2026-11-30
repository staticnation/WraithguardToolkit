/* The path grid mode as the Construction Set has it: right-click the ground adds a point
   (not linked, selected) while a right-drag does not add; Ctrl+click toggles the link and
   keeps the selection; X or Y held while dragging locks the move to that axis; Shift+Delete
   does nothing. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: ['src/38_wg_cellkey.js', 'src/47_wg_overlay.js', 'src/48_wg_tools.js', 'src/54_wg_pathgrid_edit.js'],
    html: '<div id="vpwrap"></div>',
    engine: () => [],
    answer: (url, b) => url === 'get' ? { grid: [0, 0], points: [[100, 100, 500], [300, 100, 500]], edges: [] }
      : { grid: [0, 0], points: b.points, edges: b.edges, queued: true },
  });
  const { w } = p;
  w.App._scene = { cells: [{ kind: 'ext', gx: 0, gy: 0, heights: new Float32Array(65 * 65) }], origin: [0, 0] };
  w.App.R.cam = { tx: 500, ty: 500, tz: 0 };
  w.WgTools.sc = () => w.App._scene;
  w.WgEditor = {
    gridOn: false, held: new Set(), canEdit: () => true, refreshPending() {}, links: () => ({}),
    projector: () => (pt => [pt[0], pt[1]]),
    onPlane: (ray, z) => [ray.eye[0], ray.eye[1], z], snapPos: v => v,
    placePoint: (x, y) => ({ local: [x, y, 480], world: [x, y, 480] }),
    currentCell: () => ({ key: '(0, 0)', label: '(0, 0)' }),
    async ask(link, body) { return w.__answer(link === 'editPathgrid' ? 'get' : 'set', body); },
  };
  w.App.R.rayAt = (x, y) => ({ eye: [x, y, 1000], dir: [0, 0, -1] });
  w.App.R.surfaceAt = (x, y) => ({ p: [x, y, 50] });
  w.App.R.cameraEye = () => [0, 0, 1000];
  const P = w.WgPath, E = w.WgEditor;
  let last = null;
  const ask = E.ask;
  E.ask = async (link, body) => { if (link === 'editPathgridSet') last = body; return ask(link, body); };
  await P.start();
  const edges = () => (last ? last.edges : []);

  // Right press that stays still: a point, not linked, selected. The press itself only
  // offers an `orbit` grab: the viewport keeps the camera until the pointer moves.
  await P.click({ clientX: 101, clientY: 99 });
  t.ok(P.sel.length === 1 && P.sel[0].i === 0, 'a point selected');
  const g = P.grab({ button: 2, clientX: 2000, clientY: 3000 });
  t.ok(g && g.orbit === true && typeof g.click === 'function' && !g.move, 'a right press is an orbit grab with a click');
  await g.click({ clientX: 2000, clientY: 3000 });
  t.ok(last && last.points.length === 3 && JSON.stringify(last.points[2]) === '[2000,3000,50]', 'right-click adds on the surface: ' + JSON.stringify(last && last.points));
  t.ok(edges().length === 0, 'right-click adds no link');
  t.ok(P.sel.length === 1 && P.sel[0].i === 2, 'the new point is the selection');

  // With nothing under the cursor: 500 units out along the view ray.
  w.App.R.surfaceAt = () => null;
  await P.rightClick({ clientX: 10, clientY: 20 });
  t.ok(JSON.stringify(last.points[3]) === '[10,20,500]', 'no hit: 500 out along the ray: ' + JSON.stringify(last.points[3]));
  w.App.R.surfaceAt = (x, y) => ({ p: [x, y, 50] });

  // A right-drag is the camera's: the viewport turns it into an orbit and never calls click.
  // (Its 5 px rule is the viewport's own; here: the grab offers no move and adds nothing.)
  const n = last.points.length;
  P.grab({ button: 2, clientX: 5, clientY: 5 });
  t.ok(last.points.length === n, 'a right press alone adds nothing');

  // Ctrl+click toggles the link, and the selection stays.
  P.sel = [{ spec: '0,0', i: 0 }];
  await P.click({ clientX: 300, clientY: 100, ctrlKey: true });
  t.ok(edges().some(e => e[0] === 0 && e[1] === 1) && edges().some(e => e[0] === 1 && e[1] === 0), 'Ctrl+click links');
  t.ok(P.sel.length === 1 && P.sel[0].i === 0, 'the previous point stays selected');
  await P.click({ clientX: 300, clientY: 100, ctrlKey: true });
  t.ok(!edges().some(e => (e[0] === 0 && e[1] === 1) || (e[0] === 1 && e[1] === 0)), 'Ctrl+click again unlinks');
  P.sel = [];
  await P.click({ clientX: 300, clientY: 100, ctrlKey: true });
  t.ok(P.sel.length === 0, 'Ctrl+click with none selected: nothing');

  // X / Y held: the move runs along that axis only.
  const dragTo = (held) => {
    E.held = new Set(held);
    const d = P.grab({ button: 0, clientX: 100, clientY: 100 });
    d.move({ clientX: 150, clientY: 130 });
    const q = P.grids.get('0,0').pts[0].slice(); d.cancel(); return q;
  };
  t.ok(JSON.stringify(dragTo([])) === '[150,130,500]', 'free move');
  t.ok(JSON.stringify(dragTo(['x'])) === '[150,100,500]', 'X held: along X only');
  t.ok(JSON.stringify(dragTo(['y'])) === '[100,130,500]', 'Y held: along Y only');
  E.held = new Set();

  // Delete: Shift+Delete is nothing; Delete removes the point and its links.
  P.sel = [{ spec: '0,0', i: 0 }];
  const before = P.grids.get('0,0').pts.length;
  t.ok(P.keys({ key: 'Delete', shiftKey: true }) === true, 'Shift+Delete is taken by the mode');
  await p.wait(5);
  t.ok(P.grids.get('0,0').pts.length === before && P.sel.length === 1, 'Shift+Delete deletes nothing');
  P.keys({ key: 'Delete' });
  await p.wait(5);
  t.ok(P.grids.get('0,0').pts.length === before - 1, 'Delete deletes the selected point');
};
