/* The Use Report (src/50_wg_editor_uses.js `showUses`, `drawUses`) and the reference dialog's error line
   (src/50_wg_editor_ref.js `openRef`): the reading hint, the error, the summary, the index and twins hints, the
   records and cells tables and the Replace row, kept as golden files made on the string-built code (DOM API slice 15,
   DOM-API-PLAN.md); every string from data (ids, keys, plugins, paths, names, an error) shown as text; and the
   wiring that follows the swap. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { u: null, fail: null, cell: null };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editUses: 'u', editRef: 'ref', editNew: 'new', editReplace: 'rep' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1], ['STAT', 1]] : c === 'editor_records' ? { plugins: [], rows: [] }
      : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {},
    answer: (url) => {
      if (url === 'pend') return [];
      if (url === 'u' || url === 'ref') { if (A.fail) throw new Error(A.fail); return url === 'u' ? A.u : {}; }
      if (url === 'rep') return { changed: 3, refs: 1, scripts: 0 };
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  E.currentCell = () => A.cell;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const body = () => d.getElementById('edUsesBody');
  const rec = (o) => Object.assign({ type: 'Record', tag: 'NPC_', key: 'fargoth', paths: ['name'], plugin: 'Morrowind.esm', wins: true }, o);
  const cellu = (o) => Object.assign({ type: 'Cell', paths: [], key: '(-2, -9)', count: 2, plugin: 'Morrowind.esm' }, o);
  const U = (o) => Object.assign({ tag: 'NPC_', id: 'fargoth', uses: [], live: 0, cells: 0 }, o);
  const show = async (r, cell) => {
    A.u = r; A.fail = null; A.cell = cell || null;
    await E.showUses('NPC_', r.id);
    return { title: d.getElementById('edUsesTitle').textContent, body: G.sigOf(body(), L) };
  };
  const gold = (name, r) => { golden(name + '_title', r.title); golden(name + '_body', r.body); };

  // The reading hint (set before the answer comes), and an error in its place.
  A.u = U({}); A.fail = null; A.cell = null;
  const pending = E.showUses('NPC_', 'fargoth');
  golden('uses_reading', G.sigOf(body(), L));
  await pending;
  A.fail = 'Wraithguard answered 500: no such plugin';
  const got = await E.showUses('NPC_', 'fargoth');
  golden('uses_error', G.sigOf(body(), L));
  t.ok(got === null && /no such plugin/.test(body().textContent), 'the error said in the body');
  A.fail = null;

  // Nothing names it; a few uses; the index still filling; twins; cells with the cell on screen.
  gold('uses_none', await show(U({})));
  gold('uses_records', await show(U({ live: 3, cells: 0, uses: [rec(), rec({ key: 'Fargoth Greeting', plugin: 'Mod.esp', wins: false, paths: ['a', 'b', 'c'] }), rec({ tag: 'SCPT', type: 'Script', key: 'scr' })] })));
  gold('uses_one_live', await show(U({ live: 1, uses: [rec({ tag: null, type: 'Odd', key: 'k' })] })));
  gold('uses_index', await show(U({ live: 1, uses: [rec()], index: { indexed: 2, total: 9 } })));
  gold('uses_index_done', await show(U({ live: 1, uses: [rec()], index: { indexed: 9, total: 9 } })));
  gold('uses_twins', await show(U({ twins: [{ tag: 'STAT', plugin: 'Morrowind.esm' }, { tag: 'XXXX', plugin: 'B.esp' }] })));
  const cu = [rec(), cellu(), cellu({ key: 'Balmora, Temple', count: 1, plugin: 'Mod.esp' })];
  gold('uses_cells', await show(U({ live: 2, cells: 3, uses: cu }), { key: '(0, 0)', label: 'Seyda Neen (0, 0)' }));
  gold('uses_cells_no_view', await show(U({ live: 2, cells: 3, uses: cu }), null));
  gold('uses_cells_only_losers', await show(U({ live: 0, cells: 0, uses: [rec({ wins: false })] })));
  t.ok(d.getElementById('edReplId') === null && d.getElementById('edRepl') === null, 'no Replace row when nothing live');

  // Wiring: the Replace row, a row's click, the cell button.
  await show(U({ live: 2, cells: 3, uses: cu }), { key: '(0, 0)', label: 'Seyda Neen (0, 0)' });
  t.ok(d.getElementById('edRepl') && d.getElementById('edReplCell') && d.getElementById('edReplId').placeholder === 'Another ' + (E.NAMES.NPC_ || 'NPC_') + ' id', 'the Replace row, with its cell button');
  const opened = []; E.openRecord = (tag, key) => { opened.push(tag + ':' + key); };
  body().querySelector('tr[data-u="0"]').onclick();
  t.ok(opened.join() === 'NPC_:fargoth', 'a record row opens the record');
  d.getElementById('edReplId').value = '';
  d.getElementById('edRepl').onclick();
  t.ok(d.getElementById('edReplId').classList.contains('bad'), 'an empty id is marked');

  // Every string from data is text, whatever it holds.
  for (const h of H.HOSTILE) {
    const x = h.text;
    await show(U({ id: x, tag: 'NPC_', live: 2, cells: 1, twins: [{ tag: x, plugin: x }],
      index: { indexed: 1, total: 2 }, uses: [rec({ key: x, plugin: x, paths: [x, x, x], wins: false, tag: x }), rec({ key: x, plugin: x, paths: [x] }), cellu({ key: x, plugin: x })] }), { key: 'k', label: x });
    H.inert(t, 'uses, ' + h.id, body(), [x]);
    t.ok(d.getElementById('edUsesTitle').textContent === 'Use Report - ' + x, 'uses, ' + h.id + ': the title is text');
    A.u = U({ id: x }); A.fail = x;
    await E.showUses('NPC_', x);
    H.inert(t, 'uses error, ' + h.id, body(), [x]);
    A.fail = null;
  }
  await show(U({ id: H.HOSTILE[0].text, live: 2, cells: 1, twins: H.HOSTILE.map((h) => ({ tag: h.text, plugin: h.text })), index: { indexed: 1, total: 2 },
    uses: H.HOSTILE.map((h) => rec({ key: h.text, plugin: h.text, paths: [h.text, h.text, h.text], wins: false })).concat(H.HOSTILE.map((h) => cellu({ key: h.text, plugin: h.text }))) }), { key: 'k', label: H.HOSTILE[2].text });
  golden('uses_hostile', G.sigOf(body(), L));

  // The reference dialog: the engine's error in the body, and the editing note.
  E.openRecord = undefined;
  A.fail = 'Wraithguard answered 500: cell not found';
  await E.openRef({ cell: 'Vault', origin: 'Morrowind.esm', refr: 7 });
  const dlg = () => d.getElementById('edDlgBody');
  golden('ref_open_error', G.sigOf(dlg(), L));
  t.ok(/cell not found/.test(dlg().textContent), 'the engine\'s error shown');
  for (const h of H.HOSTILE) {
    A.fail = h.text;
    await E.openRef({ cell: 'Vault', origin: 'Morrowind.esm', refr: 7 });
    H.inert(t, 'ref error, ' + h.id, dlg(), [h.text]);
  }
  A.fail = null;
};
