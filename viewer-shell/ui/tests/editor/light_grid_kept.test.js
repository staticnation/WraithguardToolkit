/* The lamp grid kept while the lamps stay the same (src/06_gl.js `_lightGrid`; Static 2027-01-02, "hard to test at 5 fps"):
   it was laid out and its three textures specified anew every frame drawn. The same lamps make the same grid, so it is
   built once and kept; a lamp that moves, changes colour or falloff, or a reach that changes builds it again; and where a
   column overflowed (its lamps ranked by the eye's height), a new eye height does too. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async (t) => {
  const gl = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8');
  const a = gl.indexOf('  _lightGrid(list, p, col, att, eye){'), b = gl.indexOf('\n  }\n', a) + 4;
  let uploads = 0, bounds = 1;
  const G = { TEXTURE0: 0, TEXTURE_2D: 1, activeTexture() {}, createTexture: () => ({}), bindTexture() {}, texParameteri() {},
    texImage2D() { uploads++; } };
  const ctx = { Math, Float32Array, Int32Array, Array };
  vm.createContext(ctx);
  vm.runInContext('var LIGHT_BIN=1024, LIGHT_BIN_MAX=64, LIGHT_GRID_MAX=96; var R={' + gl.slice(a, b) + '};', ctx);
  const R = ctx.R; R.gl = G; R.lampModel = () => ({ bounds });
  const lamps = n => { const list = [], p = new Float32Array(n * 4), col = new Float32Array(n * 4), att = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { list.push({ p: [i * 300, 0, 0], r: 256 }); p.set([i * 300, 0, 0, 256], i * 4); col.set([1, 1, 1, 1], i * 4); att.set([0, 0, 1, 0], i * 4); }
    return { list, p, col, att }; };
  let L = lamps(5);
  R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 0]);
  t.ok(uploads === 3 && R._lgrid.n === 5, 'built: three textures: ' + uploads);
  L = lamps(5); R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 50]);
  t.ok(uploads === 3, 'the same lamps next frame (new arrays, the same numbers): kept, the eye\'s height not asked: ' + uploads);
  L = lamps(5); L.col[0] = 0.5; R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 50]);
  t.ok(uploads === 6, 'a colour changed (a window at dusk): built again: ' + uploads);
  L = lamps(5); L.col[0] = 0.5; L.p[4] = 301; L.list[1].p[0] = 301; R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 50]);
  t.ok(uploads === 9, 'a lamp moved: again: ' + uploads);
  bounds = 2; R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 50]);
  t.ok(uploads === 12, 'the reach changed: again: ' + uploads);
  L = lamps(4); R._lightGrid(L.list, L.p, L.col, L.att, [0, 0, 50]);
  t.ok(uploads === 15 && R._lgrid.n === 4, 'one lamp fewer: again');
  // A column over its cap: the ranking reads the eye's height, so a new height builds it again.
  const many = lamps(70); for (let i = 0; i < 70; i++) { many.list[i].p[0] = 0; many.p[i * 4] = 0; many.list[i].p[2] = i; many.p[i * 4 + 2] = i; }
  R._lightGrid(many.list, many.p, many.col, many.att, [0, 0, 0]); const u = uploads;
  R._lightGrid(many.list, many.p, many.col, many.att, [0, 0, 0]);
  t.ok(uploads === u && R._lgrid.over, 'an overflowing grid at the same eye height: kept');
  R._lightGrid(many.list, many.p, many.col, many.att, [0, 0, 40]);
  t.ok(uploads === u + 3, 'and at another: built again: ' + (uploads - u));
};
