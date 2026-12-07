/* Gardenfell 0034, NiSortAdjustNode: the blended pass's order (`Renderer._sortClear`) with a
   mode-1 group (off: unsorted, tree order, kept together), a mode-2 group (subsort: one
   unit by its centre, its shapes far to near among themselves) and ordinary shapes; and the
   payload's sort section read by `decodeMesh`. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = {
    console, Math, JSON, Map, Set, Float32Array, Float64Array, Int32Array, Uint8Array, DataView, ArrayBuffer, TextDecoder, Promise, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {} },
    $: () => null, escHtml: s => String(s), toast() {}, T: k => k, App: { R: null }, GameData: { sig: 1 },
  };
  vm.createContext(ctx);
  vm.runInContext(src('06_mge.js') + '\n' + src('06_gl.js') + '\n' + src('10_preview.js'), ctx);

  /* One instance (identity), depth = z (w = z through VP). Parts, by id, with their own
     centre z: 0 ordinary 600; 1,2,3 the mode-1 group A (tree order 30, 10, 20; own z 300,
     900, 600; group centre 700); 4,5,6 the mode-2 group B (own z 200, 800, 400; centre 500);
     7 ordinary 1000; 8 ordinary 100. */
  const own = [600, 300, 900, 600, 200, 800, 400, 1000, 100];
  const P = own.length;
  const mid = new Float32Array(P * 3), ownMid = new Float32Array(P * 3);
  own.forEach((z, i) => { ownMid[i * 3 + 2] = z; mid[i * 3 + 2] = z; });
  const mode = new Uint8Array(P), grp = new Int32Array(P).fill(-1), ord = new Int32Array(P);
  [[1, 1, 0, 30], [2, 1, 0, 10], [3, 1, 0, 20], [4, 2, 1, 0], [5, 2, 1, 0], [6, 2, 1, 0]].forEach(([p, m, g, o]) => { mode[p] = m; grp[p] = g; ord[p] = o; });
  for (const p of [1, 2, 3]) mid[p * 3 + 2] = 700;
  for (const p of [4, 5, 6]) mid[p * 3 + 2] = 500;
  const itex = new Float32Array(16); itex[0] = itex[5] = itex[10] = 1;
  const VP = new Float32Array(16); VP[11] = 1;
  const draws = (sorts) => {
    const g = { visInst: P, vis: P, dbase: new Int32Array(P), dinst: new Int32Array(P).fill(1), dpart: Int32Array.from({ length: P }, (_, i) => i) };
    const G = { clear: [g], itex, sorted: null, partMid: sorts ? mid : ownMid, partOwn: ownMid, partCount: Int32Array.from({ length: P }, (_, i) => 100 + i),
                partOff: new Int32Array(P), sortMode: mode, sortGrp: grp, sortOrd: ord, sortLead: [1, 4], sorts };
    ctx.Renderer.prototype._sortClear.call({}, G, VP);
    return Array.from(G.sorted.dcount.subarray(0, G.sorted.draws), c => c - 100);
  };
  const got = draws(true).join(',');
  if (got !== '7,2,3,1,0,5,6,4,8') t.fail('draw order with groups: ' + got + ' (want 7,2,3,1,0,5,6,4,8)');
  // Without the groups every shape sorts by its own centre, far to near.
  const flat = draws(false).join(',');
  const want = own.map((z, i) => [z, i]).sort((a, b) => b[0] - a[0]).map(a => a[1]).join(',');
  const none = (() => { const m = mode.slice(); mode.fill(0); grp.fill(-1); const r = draws(false).join(','); mode.set(m); return r; })();
  if (none !== want) t.fail('ordinary shapes: ' + none + ' (want ' + want + ')');
  if (flat === got) t.fail('the groups changed nothing');

  /* The payload, as the engine writes it (`preview::mesh_bytes`; the Rust test keeps the
     fixture current): parts a and c in one mode-1 group, b ordinary. */
  const hex = fs.readFileSync(path.join(UI, 'tests', 'fixture', 'sort_groups.gdn2.hex'), 'utf8').trim();
  const bytes = Buffer.from(hex, 'hex');
  const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const rec = { parts: [] };
  try { ctx.decodeMesh(ab(bytes), rec); } catch (e) { t.fail('decode threw: ' + e.message); return; }
  if (rec.err || rec.parts.length !== 3) { t.fail('decode: ' + (rec.err || rec.parts.length + ' parts')); return; }
  const [a, b, c] = rec.parts;
  if (a.sortMode !== 1 || c.sortMode !== 1 || a.sortGroup !== c.sortGroup || !a.sortGroup) t.fail('parts a and c should share one mode-1 group');
  if (a.sortOrder !== 5 || c.sortOrder !== 8) t.fail('sort orders: ' + a.sortOrder + ',' + c.sortOrder);
  if (b.sortMode !== 0 || b.sortGroup !== null) t.fail('part b is ordinary');
  if (a.sortGroup && Math.abs(a.sortGroup.mid[0] - 11) > 1e-5) t.fail('group centre x ' + (a.sortGroup && a.sortGroup.mid[0]) + ' (want 11)');
  // A payload that ends before the section (an older engine) has no groups: cut its last 4+2*13 bytes.
  const old = { parts: [] };
  ctx.decodeMesh(ab(bytes.subarray(0, bytes.length - 4 - 26)), old);
  if (old.parts.length !== 3 || old.parts.some(p => p.sortMode !== 0)) t.fail('a payload without the sort section has no groups');
};
