/* How land textures meet (06_wg_landblend.js; cs-ghidra/archive/r56_land_blend.md): the neighbor a square
   takes and its 25 vertex alphas as Morrowind.exe and the Construction Set work them out, cell
   borders, OpenMW's mix, and the Preview's switch between them. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { page, EDITOR, source } = require('./harness');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');

/* Every way four textures can be the same or not: own, north, west, northwest (0: none), what is
   drawn over the own one, and the vertices' alphas from the south-west, row by row (f full, h half).
   Read off both programs' own instructions, stepped through for each (r56, 4). */
const CASES = `
0000 -
0001 1 000000000000000h0000fh000
0010 1 fh000fh000fh000h000000000
0011 1 fh000fh000fh000fh000fh000
0012 1 fh000fh000fh000h000000000
0100 1 00000000000000000hhh0hfff
0101 1 000000000000000hhhhhfffff
0102 1 00000000000000000hhh0hfff
0110 1 fh000fh000fh000hhhhh0hfff
0111 1 fh000fh000fh000fhhhhfffff
0112 1 fh000fh000fh000hhhhhhhfff
0120 1 00000000000000000hhh0hfff
0121 1 000000000000000hhhhhfffff
0122 1 00000000000000000hhh0hfff
0123 1 00000000000000000hhh0hfff
1000 0 fh000fh000fh000ffhhhfffff
1001 0 fh000fh000fh000hhhhh0hfff
1002 0 fh000fh000fh000hhhhhhhfff
1010 0 000000000000000hhhhhfffff
1011 0 00000000000000000hhh0hfff
1012 0 00000000000000000hhh0hfff
1020 0 000000000000000hhhhhfffff
1021 0 00000000000000000hhh0hfff
1022 0 00000000000000000hhh0hfff
1023 0 00000000000000000hhh0hfff
1100 0 fh000fh000fh000fh000fh000
1101 0 fh000fh000fh000h000000000
1102 0 fh000fh000fh000h000000000
1110 0 000000000000000h0000fh000
1111 -
1112 2 000000000000000h0000fh000
1120 2 fh000fh000fh000h000000000
1121 2 fh000fh000fh000h000000000
1122 2 fh000fh000fh000fh000fh000
1123 2 fh000fh000fh000h000000000
1200 2 00000000000000000hhh0hfff
1201 2 00000000000000000hhh0hfff
1202 2 000000000000000hhhhhfffff
1203 2 00000000000000000hhh0hfff
1210 2 00000000000000000hhh0hfff
1211 2 00000000000000000hhh0hfff
1212 2 000000000000000hhhhhfffff
1213 2 00000000000000000hhh0hfff
1220 2 fh000fh000fh000hhhhhhhfff
1221 2 fh000fh000fh000hhhhh0hfff
1222 2 fh000fh000fh000fhhhhfffff
1223 2 fh000fh000fh000hhhhhhhfff
1230 2 00000000000000000hhh0hfff
1231 2 00000000000000000hhh0hfff
1232 2 000000000000000hhhhhfffff
1233 2 00000000000000000hhh0hfff
1234 2 00000000000000000hhh0hfff`.trim().split('\n').map(l => l.split(' '));

module.exports = async (t) => {
  const ctx = { Math, Map, Object, Uint8Array, DEFAULT_LTEX: '_land_default' };
  vm.createContext(ctx);
  vm.runInContext(src('06_wg_landblend.js').replace(/^const WgLandBlend=/m, 'var WgLandBlend='), ctx);
  const B = ctx.WgLandBlend, P = 18, TS = 16;
  const say = a => [...a].map(v => (v === 255 ? 'f' : v === 127 ? 'h' : v === 0 ? '0' : '?')).join('');

  for (const [q, want, alphas] of CASES) {
    const r = B.patch(...[...q].map(Number));
    t.ok(want === '-' ? r === null : r && r.t === +want && say(r.a) === alphas,
      'own, north, west, northwest ' + q + ': ' + want + ' ' + (alphas || '') + ', got ' + (r ? r.t + ' ' + say(r.a) : '-'));
  }

  /* A cell from a function of the square (ring included): layers as the engine sends them. */
  const layersOf = (id) => {
    const by = new Map();
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
      const k = id(i - 1, j - 1);
      if (!by.has(k)) by.set(k, { id: k, blend: new Uint8Array(P * P), size: P, coverage: 0 });
      by.get(k).blend[j * P + i] = 255;
    }
    return [...by.values()];
  };
  const shares = (style, L, x, y) => {
    const o = {}; let sum = 0;
    for (const [k, v] of B.shares(style, B.grid(L), B.none(L), x, y)) { o[L[k].id] = v; sum += v; }
    t.ok(Math.abs(sum - 1) < 1e-9, 'the shares at ' + x + ', ' + y + ' sum to one: ' + sum);
    return o;
  };
  const near = (a, b) => Math.abs((a || 0) - b) < 1e-9;

  // Across cell borders: grass here, sand in the cells to the north and west, rock to the south and east.
  {
    const L = layersOf((i, j) => (j < 0 || i > 15 ? 'rock' : i < 0 || j > 15 ? 'sand' : 'grass'));
    for (const style of ['morrowind', 'openmw']) {
      t.ok(near(shares(style, L, 8.5, 16).sand, 1) && near(shares(style, L, 0, 8.5).sand, 1), style + ': the next cell\'s texture is whole on the north and west borders');
      t.ok(near(shares(style, L, 8.5, 15.5).sand, 0) && near(shares(style, L, 0.5, 8.5).sand, 0), style + ': and gone 256 units in');
      t.ok(near(shares(style, L, 8.5, 0).grass, 1) && near(shares(style, L, 16, 8.5).grass, 1), style + ': nothing comes in from the south or east');
    }
    t.ok(near(shares('morrowind', L, 8.5, 15.75).sand, 127 / 255) && near(shares('openmw', L, 8.5, 15.75).sand, 0.5), 'half between');
  }

  // Across a triangle, not by the square: the corner vertex alone, on the two ways a quad is cut.
  {
    const L = layersOf((i, j) => (i === 7 && j === 8 ? 'sand' : 'grass'));   // northwest of (8, 7)
    // Vertices of (8, 7): 20 full, 15 and 21 half, 16 none; quad (0, 3) is odd, cut from 16 to 20.
    t.ok(near(shares('morrowind', L, 8.125, 7.875).sand, 0.5), 'the middle of the cut from the full corner to the empty one: ' + shares('morrowind', L, 8.125, 7.875).sand);
    t.ok(near(shares('openmw', L, 8.125, 7.875).sand, 0.5625), 'OpenMW: three quarters of three quarters: ' + shares('openmw', L, 8.125, 7.875).sand);
  }

  // The shader's texture: a square's own layer and its neighbor's beside each vertex's alpha.
  {
    const L = layersOf((i, j) => (j >= 8 ? 'sand' : 'grass')), m = B.morrowind(B.grid(L), B.none(L)), W = 80;
    const at = (i, j, k) => [...m.slice(((j * 5 + (k / 5 | 0)) * W + i * 5 + k % 5) * 4).slice(0, 3)];
    const g = L.findIndex(l => l.id === 'grass'), s = L.findIndex(l => l.id === 'sand');
    t.ok(m.length === W * W * 4 && at(3, 7, 22).join() === [255, g, s].join() && at(3, 7, 17).join() === [127, g, s].join() && at(3, 7, 12).join() === [0, g, s].join(), 'the square under the line fades north: ' + at(3, 7, 22));
    t.ok(at(3, 8, 2).join() === [0, s, s].join(), 'the one over it is its own alone');
  }

  // The default texture is "none" to the game: the northwest square passes over its west when
  // north and northwest have no texture (the border pass asks about those two only).
  {
    const D = '_land_default';
    const L = layersOf((i, j) => (j > 15 ? D : i < 0 ? 'sand' : 'grass'));
    t.ok(near(shares('morrowind', L, 0, 15.25).sand, 0) && near(shares('morrowind', L, 0, 15.25)[D], 1), 'the northwest square takes none for its west');
    t.ok(near(shares('morrowind', L, 0, 14.25).sand, 1), 'the one south of it takes the sand');
    t.ok(near(shares('openmw', L, 0, 15.25).sand, 1), 'OpenMW has no such case');
  }

  // A neighbor known to have no land wears the default texture; the cell's own layers stay as they were.
  {
    const L = layersOf(() => 'grass'), R = B.ring(L, (dx, dy) => dy === 1);
    t.ok(R.length === 2 && R[1].id === '_land_default' && R[1].blend[17 * P + 4] === 255 && R[0].blend[17 * P + 4] === 0 && R[0].blend[16 * P + 4] === 255, 'the north ring is the default texture');
    t.ok(L.length === 1 && L[0].blend[17 * P + 4] === 255, 'and the layers handed in are untouched');
    t.ok(B.ring(L, () => false) === L, 'nothing to change, nothing copied');
    t.ok(near(shares('morrowind', R, 5.5, 16)._land_default, 1), 'so the land fades to it');
  }
  t.ok(B.grid([]) === null && B.grid([{ id: 'x', blend: null }]) === null, 'layers without maps have no grid');

  // The switch, with the page's own control, listener and settings list: Morrowind's until OpenMW's
  // is picked, written into the profile, and put back from one.
  const select = /<select[^>]*id="p_landblend"[\s\S]*?<\/select>/.exec(src('02_body.html'))[0];
  const listener = src('11_events.js').split('\n').find(l => l.includes("$('#p_landblend')"));
  const { w, d } = page({ modules: EDITOR, html: select, engine: () => ({}), answer: () => ({}) });
  w.eval(source('src/06_wg_landblend.js').replace(/^const WgLandBlend=/m, 'var WgLandBlend='));
  w.eval(source('src/19_settings.js').replace(/^const PrevSettings=/m, 'var PrevSettings='));
  w.App.R = { opts: {}, dirty: false };
  w.eval(listener);
  const sel = d.getElementById('p_landblend'), PS = w.PrevSettings;
  // `native` reads the whole page; its line for this setting is taken on its own.
  const written = new Function('o', 'return ' + /\['land_blend',(o\.landBlend[^\]]*)\]/.exec(src('19_settings.js'))[1]);
  const saved = () => written({ landBlend: sel.value });
  t.ok(sel.value === 'morrowind' && w.App.R.opts.landBlend === 'morrowind' && saved() === 'morrowind', 'Morrowind to start with');
  t.ok(written({}) === 'morrowind', 'a profile from before it had one: Morrowind');
  t.ok(PS.keys.some(k => k[0] === 'landBlend' && k[1] === '#p_landblend'), 'the settings gather it from the control');
  sel.value = 'openmw'; sel.dispatchEvent(new w.Event('change'));
  t.ok(w.App.R.opts.landBlend === 'openmw' && w.App.R.dirty === true && saved() === 'openmw', 'picked: the renderer draws again with it, and it is saved');
  t.ok(PS.setByKey('land_blend', 'morrowind') && w.App.R.opts.landBlend === 'morrowind', 'a profile puts it back');
};
