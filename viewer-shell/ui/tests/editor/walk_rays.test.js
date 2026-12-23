/* The rays the walking body, the actors and the crosshair ask (71_wg_walk.js `rayIn`; 06_gl.js `pickRay`): the grid walk
   answers what trying every triangle answers, whichever way the ray goes, and `max` leaves out only what lies past it. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'src');

module.exports = async (t) => {
  const cut = (file, re, end) => { const s = fs.readFileSync(path.join(SRC, file), 'utf8'), i = s.search(re), j = s.slice(i).search(end); if (i < 0 || j < 0) throw new Error('no ' + re); return s.slice(i, i + j); };
  const ctx = { Math, Infinity, Uint32Array };
  vm.createContext(ctx);
  vm.runInContext('var W={CELL:256,\n' + cut('71_wg_walk.js', /^  rayIn\(W/m, /^  \/\*\* The up-normal of the collision floor/m) +
    cut('71_wg_walk.js', /^  hit\(o, d, T, j\)\{/m, /^  \/\*\* An actor where/m) + '};\nvar P=class{' + cut('06_gl.js', /^  pickRay\(eye,d/m, /^  \/\*\* Where the ray meets an object's/m) + '}; var pick=new P();', ctx);
  const { W, pick } = ctx;
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = 3000, T = new Float32Array(N * 9), grid = new Map(), C = 256;
  for (let k = 0; k < N; k++) {
    const c = [(r() - 0.5) * 3000, (r() - 0.5) * 3000, r() * 400], s = 30 + r() * 500;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let v = 0; v < 3; v++) { for (let a = 0; a < 3; a++) T[k * 9 + v * 3 + a] = c[a] + (r() - 0.5) * s; const x = T[k * 9 + v * 3], y = T[k * 9 + v * 3 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gy = Math.floor(y0 / C); gy <= Math.floor(y1 / C); gy++) { const q = gx + ',' + gy; if (!grid.has(q)) grid.set(q, []); grid.get(q).push(k); }
  }
  const world = { tris: T, grid };
  let wrong = 0, hits = 0;
  for (let i = 0; i < 400; i++) {
    const a = r() * 6.283, o = [(r() - 0.5) * 2000, (r() - 0.5) * 2000, r() * 400], m = i % 4;
    const d = m === 0 ? [0, 0, -1] : m === 1 ? [Math.cos(a), Math.sin(a), 0] : m === 2 ? [Math.sign(r() - 0.5), 0, 0] : [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.8];
    const max = m === 0 ? 4096 : 40 + r() * 900;
    let best = Infinity; for (let k = 0; k < N; k++) { const h = W.hit(o, d, T, k * 9); if (h >= 0 && h <= max && h < best) best = h; }
    const got = W.rayIn(world, o, d, max);
    if (best < Infinity) hits++;
    if ((got ? got.t : Infinity) !== best) wrong++;
  }
  t.ok(!wrong && hits > 100, 'the grid walk finds what every triangle tried finds: ' + wrong + ' wrong of 400, ' + hits + ' hits');

  const box = (x, tHit) => ({ aabb: { x0: x, y0: -10, z0: -10, x1: x + 20, y1: 10, z1: 10 }, tHit });
  const near = box(50, 60), far = box(300, 310), wide = box(180, 199);
  pick.pickables = [far, wide, near]; let tried = 0;
  pick._hitParts = (o, e, d, limit) => { tried++; return o.tHit < limit ? o.tHit : null; };
  t.ok(pick.pickRay([0, 0, 0], [1, 0, 0]).obj === near && tried === 1, 'the nearest, and no farther box tried');
  near.tHit = Infinity; tried = 0;
  t.ok(pick.pickRay([0, 0, 0], [1, 0, 0]).obj === wide, 'a box missed: the next');
  t.ok(pick.pickRay([0, 0, 0], [1, 0, 0], 193) === null && pick.pickRay([0, 0, 0], [0, 1, 0]) === null, 'nothing within reach: null, though a box begins there');
};
