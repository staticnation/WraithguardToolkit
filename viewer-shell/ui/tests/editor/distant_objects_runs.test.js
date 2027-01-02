/* Distant objects drawn only where a pass can see them (src/58_wg_distant_objects.js `refresh`, src/18_cellpreview.js
   `cellRuns`, src/06_gl.js `_groupable`; Static 2027-01-02, "hard to test at 5 fps"): a batch's copies come by tile, each
   tile a run with its box, so the camera's pass, the reflection and each shadow cascade draw only the runs in view; they
   stay out of the material groups. And in Play, where the install does not say, no distant land or objects, as the
   unpatched game draws none (src/57_wg_distant.js `wanted`). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const cp = fs.readFileSync(path.join(UI, 'src', '18_cellpreview.js'), 'utf8');
  const a = cp.indexOf('function cellRuns('), b = cp.indexOf('\n}\n', a) + 3;
  const gl = fs.readFileSync(path.join(UI, 'src', '06_gl.js'), 'utf8');
  const ga = gl.indexOf('  _groupable(b){'), gb = gl.indexOf('\n  }\n', ga) + 4;
  const built = [];
  const ident = () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const ctx = {
    Math, JSON, Map, Set, Promise, Object, Array, String, Number, Float32Array, isFinite, performance: { now: () => 0 },
    App: { mode: 'cell', R: null }, Sky: { data: { renderer: {} } },
    Engine: { async bytes() { return 'tb'; } },
    unpackTables: () => ({ meta: [[4, 0, 0]], models: [['rock.nif', 100, 0]],
      refs: [[0, 90000, 10, 0, 0, 0, 0, 1], [0, 100, 20, 0, 0, 0, 0, 1], [0, 90100, 30, 0, 0, 0, 0, 1], [0, 200, 70000, 0, 0, 0, 0, 1]] }),
    loadMeshes: async (paths) => paths.map(() => ({ parts: [{ idx: new Uint16Array(3) }], visAabb: { x0: -1, y0: -1, z0: -1, x1: 1, y1: 1, z1: 1 } })),
    refMatrix: (p) => { const m = ident(); m[9] = p[0]; m[10] = p[1]; m[11] = p[2]; return m; },
    worldAabb: (v, m) => ({ x0: m[9] - 1, y0: m[10] - 1, z0: m[11] - 1, x1: m[9] + 1, y1: m[10] + 1, z1: m[11] + 1 }),
  };
  vm.createContext(ctx);
  vm.runInContext(cp.slice(a, b) + '\n' + src('57_wg_distant.js') + '\n' + src('58_wg_distant_objects.js') + '\nvar GL={' + gl.slice(ga, gb) + '};', ctx);
  const R = { lightGpu: false, dirty: false, statics: null, _dropVao() {}, setStatics(l) { this.statics = l; },
    buildStaticBatch(part, inst) { const bt = { part, n: inst.n, mats: inst.m, groups: inst.groups, count: 3 }; built.push(bt); return bt; } };
  const D = ctx.WgDistantObjects;
  await D.refresh(R, { kind: 'ext', gx: 0, gy: 0 }, [0, 0], 1, []);
  const bt = built[0];
  t.ok(built.length === 1 && bt && bt.n === 4, 'one batch for the model, all four copies: ' + J(built.map(x => x.n)));
  t.ok(bt.groups && bt.groups.length === 3, 'a run for each tile the copies stand in: ' + J(bt && bt.groups));
  const xs = bt ? [0, 1, 2, 3].map(k => bt.mats[k * 12 + 9]) : [];
  t.ok(J(xs) === J([100, 200, 90000, 90100]), 'each tile\'s copies together: ' + J(xs));
  t.ok(bt && bt.groups.every(g => g.b && g.b.length === 6) && bt.groups.map(g => g.n).join() === '1,1,2', 'each run with its box: ' + J(bt && bt.groups));
  t.ok(bt && bt.noGroup && !ctx.GL._groupable(Object.assign({ skin: null, texKey: null }, bt)), 'drawn on its own, not in the material groups');
  t.ok(ctx.GL._groupable({ n: 1, part: {}, mats: [], groups: [{}], texKey: null }), 'a cell\'s own batch is still grouped');
  t.ok(R.statics && R.statics.includes(bt), 'and joined to the scene');

  // The default: on where the install does not say, in the Preview; off in Play, as the game.
  const W = ctx.WgDistant;
  t.ok(W.wanted() === true, 'the Preview draws distant land where the install does not say');
  ctx.WgPlay = { on: true };
  t.ok(W.wanted() === false && D.wanted() === false, 'Play does not, nor the objects on it');
  ctx.Sky.data.renderer.distantLand = true;
  t.ok(W.wanted() === true, 'an install that draws it still does in Play');
  delete ctx.Sky.data.renderer.distantLand; W.on = true;
  t.ok(W.wanted() === true, 'and so does the Preview\'s own switch');
};
