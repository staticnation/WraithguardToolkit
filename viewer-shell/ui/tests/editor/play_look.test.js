/* The look of Play's windows (src/95_wg_play_look.js): the game's bitmap font read and made into a font of the page, and
   Morrowind.ini's [MenuStates] places (95_wg_play_menus.js, cs-ghidra/archive/r58_menus.md 2). The font here is made up. */
'use strict';
const { page } = require('./harness');

/** A made-up `.fnt` and its page: every letter a 6 x 8 box with a hole, on a 64 x 64 page. */
function font({ ArrayBuffer, DataView }) {
  const b = new ArrayBuffer(14632), d = new DataView(b);
  d.setFloat32(0, 16, true); d.setInt32(4, 1, true);
  [...'box_0'].forEach((c, i) => d.setUint8(12 + i, c.charCodeAt(0)));
  for (let i = 0; i < 256; i++) {
    const o = 296 + i * 56, set = (j, v) => d.setFloat32(o + j * 4, v, true);
    if (i === 32) { set(12, 6); continue; }
    if (i < 33 || (i > 126 && i !== 130)) continue;
    set(1, 8 / 64); set(2, 8 / 64); set(9, 6); set(10, 8); set(12, -1); set(13, 10);
  }
  const t = new ArrayBuffer(8 + 64 * 64 * 4), v = new DataView(t); v.setInt32(0, 64, true); v.setInt32(4, 64, true);
  for (let y = 8; y < 16; y++) for (let x = 8; x < 14; x++) if (x < 10 || x > 11 || y < 11 || y > 12) v.setUint8(8 + (y * 64 + x) * 4 + 3, 255);
  return { fnt: b, tex: t };
}

module.exports = async (t) => {
  const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js'], html: '' });
  const L = w.WgLook, M = w.WgMenus, F = font(w);
  t.ok(L.parseFnt(new w.ArrayBuffer(100)) === null && L.parseTex(new w.ArrayBuffer(4)) === null, 'a file too short is none');
  const f = L.parseFnt(F.fnt), x = L.parseTex(F.tex);
  t.ok(f.size === 16 && f.page === 'box_0' && f.glyphs[65].width === 6 && f.glyphs[65].kerning === -1 && x.w === 64, 'the .fnt and .tex read');
  const loops = L.trace(x, 8, 8, 6, 8, 128);
  const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  t.ok(loops.length === 2 && loops.map(area).sort((a, b) => a - b)[0] < 0 && loops.map(area).sort((a, b) => b - a)[0] > 40, 'an outline and its hole, turned the other way: ' + loops.map(area));
  t.ok(L.glyphOf('A') === 65 && L.glyphOf('\u00e9') === 130 && L.glyphOf('\u00c0') === 65 && L.glyphOf('\u2019') === 39 && L.glyphOf('\u0416') === -1, 'Windows letters to the DOS page, or the plain letter');
  const ttf = new w.DataView(L.build(f, x, 'Test Font'));
  let ok = ttf.getUint32(0) === 0x10000; const n = ttf.getUint16(4), at = {};
  for (let i = 0; i < n; i++) at[String.fromCharCode(...[0, 1, 2, 3].map(j => ttf.getUint8(12 + 16 * i + j)))] = [ttf.getUint32(20 + 16 * i), ttf.getUint32(24 + 16 * i)];
  for (const [o, len] of Object.values(at)) ok = ok && o % 4 === 0 && o + len <= ttf.byteLength;
  let sum = 0; for (let i = 0; i < ttf.byteLength; i += 4) sum = (sum + ttf.getUint32(i)) >>> 0;
  t.ok(ok && n === 10 && sum === 0xb1b0afba, 'a well-formed font: ten tables, the whole sum right: ' + n + ' ' + sum.toString(16));
  t.ok(ttf.getUint16(at.head[0] + 18) === 1024 && ttf.getUint16(at.hmtx[0] + 4 * 34) === 5 * 64, 'the em is the line height, an advance its pixels');
  t.ok(L.fontName('[Fonts]\r\nFont 0=other_font\r\n') === 'other_font' && L.fontName('[General]\nFont 0=x') === 'magic_cards_regular', 'the INI names the font');

  // [MenuStates]: the size, then the share of the room it leaves; `home` picks the place
  const S = M.parseStates('[MenuStates]\nMenuStat=1.7   0.5 0.4 0.5 1.0   0.25 0.5 0.0 0.5  0 1 0\nMenuMap=1.7 0.5 0.4 0.5 1.0 0.25 0.5 0.0 0.5 1 1 1\nMenuMagic=1.6 1 1 1 1 1 1 1 1 0 0 0\nLastMenuUpWas=-1');
  const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  t.ok(near(S.menustat.place, [0, 0.25, 0.25, 0.5]) && near(S.menumap.place, [0.25, 0.6, 0.5, 0.4]) && S.menumap.hidden && !S.menumagic, 'the game\'s saved places: ' + JSON.stringify(S));
  t.ok(S.menustat.docked && S.menumap.docked, 'docked 1: shown with Menu Mode only');
  const U = M.parseStates('[MenuStates]\nMenuMap=1.7 0.5 0.4 0.5 1.0 0.25 0.5 0.0 0.5 0 0 1');
  t.ok(!U.menumap.docked && !U.menumap.hidden, 'docked 0: pinned, and never hidden (0x5972c0)');
  { const was = M._pins; M._pins = null; M._states = U; const kept = w.localStorage.getItem('wgPlayPinned'); w.localStorage.removeItem('wgPlayPinned');
    t.ok([...M.pinned()].join() === 'map', 'the ini\'s undocked window is pinned');
    M.pin('map', false); t.ok(!M.pinned().size, 'let go in Play: Play\'s own list from then on');
    w.localStorage.removeItem('wgPlayPinned'); if (kept) w.localStorage.setItem('wgPlayPinned', kept); M._pins = was; }
  M._states = S;
  t.ok(near(M.firstAt('stats', [0, 0, 1, 1]), [0, 0.25, 0.25, 0.5]) && near(M.firstAt('inventory', [0, 0, 1, 1]), [0, 0, 1, 1]), 'used first, ours for the rest');
  // Places that lie over each other (the game's own first ones) are not taken for Menu Mode's windows; the talk's still is.
  M._states = M.parseStates('[MenuStates]\nMenuInventory=1.7 0 0 0 0 0.58 0.92 1 1 0 1 0\nMenuMap=1.7 0 0 0 0 0.37 0.37 1 0.44 0 1 0\nMenuDialog=1.7 0 0 0 0 0.5 0.5 0 0 0 0 0');
  t.ok(!M.statesApart() && near(M.firstAt('map', [0.1, 0.1, 0.3, 0.3]), [0.1, 0.1, 0.3, 0.3]) && near(M.firstAt('talk', [0, 0, 1, 1]), [0, 0, 0.5, 0.5]), 'windows that would hide each other stand side by side');
};
