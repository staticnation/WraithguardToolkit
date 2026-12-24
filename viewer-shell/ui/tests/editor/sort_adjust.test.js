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
  /* r28 2 (cs-ghidra/archive/r28.md): the game draws an off group (mode 1) at once in tree order with the
     solids, so its blended shapes are NoSorter ones (`alphaBlend`), not in the sorted list; a
     subsort group (mode 2) is drawn before the main sorted pass, its own list (`G.sub`), the group's
     shapes far to near among themselves. */
  const draws = (list, ids, sorts) => {
    const g = { visInst: ids.length, vis: ids.length, dbase: new Int32Array(ids.length), dinst: new Int32Array(ids.length).fill(1), dpart: Int32Array.from(ids) };
    const G = { clear: [], sub: [], itex, sorted: null, subSorted: null, partMid: sorts ? mid : ownMid, partOwn: ownMid, partCount: Int32Array.from({ length: P }, (_, i) => 100 + i),
                partOff: new Int32Array(P), sortMode: mode, sortGrp: grp, sortOrd: ord, sortLead: [1, 4], sorts };
    G[list] = [g];
    const slot = list === 'sub' ? 'subSorted' : 'sorted';
    ctx.Renderer.prototype._sortClear.call({}, G, VP, list, slot);
    return Array.from(G[slot].dcount.subarray(0, G[slot].draws), c => c - 100);
  };
  const sub = draws('sub', [4, 5, 6], true).join(',');
  if (sub !== '5,6,4') t.fail('subsort group far to near: ' + sub + ' (want 5,6,4)');
  // The main sorted pass, with the off group's shapes out of it: ordinary shapes far to near.
  const main = draws('clear', [0, 7, 8], false).join(',');
  if (main !== '7,0,8') t.fail('main sorted pass: ' + main + ' (want 7,0,8)');
  const bl = (m) => ctx.alphaBlend({ alphaFlags: 0x0ed3, sortMode: m, matAlpha: 0.5 });
  if (!bl(1) || !bl(1).nosort) t.fail('a blended shape under an off node is drawn like a NoSorter one');
  if (!bl(2) || !bl(2).subsort || bl(2).nosort) t.fail('a blended shape under a subsort node is a subsort one');
  if (bl(0).nosort || bl(0).subsort) t.fail('an ordinary blended shape is neither');
  /* r37 4 (Gardenfell 0040): NoSorter shapes drawn in tree order among themselves (`treeOrdered`), a group
     at its first shape's place; equal places keep the order they came in (texture order). */
  const parts = (...o) => o.map((x) => ({ sortOrder: x }));
  const groups = [{ k: 'tex1', tree: ctx.treeAt(parts(9, 4)) }, { k: 'tex2', tree: ctx.treeAt(parts(2)) }, { k: 'tex3', tree: ctx.treeAt(parts(4)) }, { k: 'tex4', tree: ctx.treeAt([]) }];
  const got = ctx.treeOrdered(groups, (g) => g.tree).map((g) => g.k).join();
  if (got !== 'tex4,tex2,tex1,tex3') t.fail('NoSorter groups in tree order: ' + got + ' (want tex4,tex2,tex1,tex3)');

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
  // Part b is no NoSorter shape: it keeps the default order (Gardenfell 0040 writes mode 0 for those only).
  if (b.sortOrder !== 0) t.fail('part b has no tree order of its own: ' + b.sortOrder);
  if (a.sortGroup && Math.abs(a.sortGroup.mid[0] - 11) > 1e-5) t.fail('group centre x ' + (a.sortGroup && a.sortGroup.mid[0]) + ' (want 11)');
  // A payload that ends before the section (an older engine) has no groups: cut its last 4+2*13 bytes.
  const old = { parts: [] };
  ctx.decodeMesh(ab(bytes.subarray(0, bytes.length - 4 - 26)), old);
  if (old.parts.length !== 3 || old.parts.some(p => p.sortMode !== 0)) t.fail('a payload without the sort section has no groups');
};
