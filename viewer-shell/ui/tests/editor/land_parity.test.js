/* Land quads are cut by checkerboard parity, as Morrowind.exe and the Construction Set build
   them (cs-ghidra/archive/r13.md section 3): the page's two height queries (Cell.heightAt in
   17_cell.js, landHeightAt in 18_cellpreview.js) and the mesh index buffer (cellTerrain) have
   to agree on a quad that is not planar, on both parities. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async (t) => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');
  const cut = (text, from, to) => { const a = text.indexOf(from); const b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not found: ' + from); return text.slice(a, b); };
  const cellSrc = src('17_cell.js'), prevSrc = src('18_cellpreview.js');
  const ctx = vm.createContext({ Float32Array, Uint32Array, Math });
  vm.runInContext('const CellLayers={of:()=>[]}; const WgLandBlend={ring:l=>l}; const LAND_VERTS=65; const LAND_SUBDIV=4; const clamp=(v,a,b)=>Math.min(Math.max(v,a),b);', ctx);
  vm.runInContext(cut(prevSrc, 'function landHeightAt', '/** The ground under a point in *viewport*'), ctx);
  vm.runInContext('var Cellish={' + cut(cellSrc, 'heightAt(cell,lx,ly){', '  /* `normalAt`').replace(/\},\s*$/, '}') + '};', ctx);
  vm.runInContext(cut(prevSrc, 'function terrainSpan', '/** Wraithguard: what a square with no land') + cut(prevSrc, 'function cellTerrain', '/** The ground height inside one cell'), ctx);
  const N = 65, H = new Float32Array(N * N);
  H[1] = 100;        // vertex (1, 0)
  H[N] = 300;        // vertex (0, 1)
  const cell = { heights: H };
  const both = (lx, ly) => [ctx.landHeightAt(cell, lx, ly), ctx.Cellish.heightAt(cell, lx, ly)];
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  const want = (lx, ly, z, what) => both(lx, ly).forEach((g, i) => t.ok(near(g, z), what + ' (' + ['landHeightAt', 'heightAt'][i] + '): ' + g + ' want ' + z));
  // Quad (0, 0), same parity, cut (0,0)-(1,1): the middle is 0 (the other diagonal: 200).
  want(64, 64, 0, 'same-parity quad, middle');
  want(96, 32, 50, 'same-parity quad, lower triangle');
  want(32, 96, 150, 'same-parity quad, upper triangle');
  // Quad (1, 0) and (0, 1), different parity, cut (x+1,y)-(x,y+1): the middles are 0 (not 50, not 150).
  want(192, 64, 0, 'odd quad (1,0), middle');
  want(64, 192, 0, 'odd quad (0,1), middle');
  // A different-parity quad away from the middle: quad (1, 0), tx .25 ty .25 is under the cut, on (1,0),(2,0),(1,1).
  want(160, 32, 100 * 0.5, 'odd quad, under the cut');

  // The mesh agrees: for every quad of a bumpy cell, the triangle the index buffer gives a point
  // is the one the height query evaluates.
  const B = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) B[y * N + x] = ((x * 37 + y * 91) % 17) * 12;
  const bumpy = { heights: B, normals: null, colours: null };
  const mesh = ctx.cellTerrain(bumpy, null, 0).mesh;
  const plane = (a, b, c, px, py) => {
    const P = k => [mesh.pos[k * 3], mesh.pos[k * 3 + 1], mesh.pos[k * 3 + 2]];
    const [A, Bb, C] = [P(a), P(b), P(c)];
    const d = (Bb[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (Bb[1] - A[1]);
    const u = ((px - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (py - A[1])) / d;
    const v = ((Bb[0] - A[0]) * (py - A[1]) - (px - A[0]) * (Bb[1] - A[1])) / d;
    return u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 ? A[2] + u * (Bb[2] - A[2]) + v * (C[2] - A[2]) : null;
  };
  let bad = 0, checked = 0;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) for (const [fx, fy] of [[.2, .1], [.8, .9], [.3, .6], [.7, .4], [.5, .5]]) {
    const lx = (x + fx) * 128, ly = (y + fy) * 128, px = lx - 4096, py = ly - 4096;
    const q = (y * 64 + x) * 6;
    let z = null;
    for (let k = 0; k < 6 && z === null; k += 3) z = plane(mesh.idx[q + k], mesh.idx[q + k + 1], mesh.idx[q + k + 2], px, py);
    checked++;
    if (z === null || !near(z, ctx.landHeightAt(bumpy, lx, ly)) || !near(z, ctx.Cellish.heightAt(bumpy, lx, ly))) bad++;
  }
  t.ok(bad === 0, 'mesh and height queries disagree at ' + bad + ' of ' + checked + ' points');
};
