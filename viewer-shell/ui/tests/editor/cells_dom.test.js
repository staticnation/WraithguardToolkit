/* The Cell View's markup (src/50_wg_editor_cells.js `drawCells` and `loadRefs`): the list of cells
   (interior and exterior, a patch's own cell, an edited one, the selected one, a sorted column, the
   path mark, the "more" row) and the references of one cell (with and without an icon and an owner,
   the placeholder, the error line), kept as golden files made on the string-built code (DOM API
   slice 4, DOM-API-PLAN.md); and a cell's name, an object's id and an owner shown as text. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  let refRows = [], refCell = 'Balmora, Temple', refName = 'Balmora, Temple', failWith = null;
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editNewCell: 'nc', editDuplicateCell: 'dup', editNewLand: 'nl' },
    engine: (c, a) => {
      if (c === 'editor_tags') return [['STAT', 1]];
      if (c === 'cells') return { grid: [], interiors: [] };
      if (c === 'editor_cell_refs') {
        if (failWith) throw new Error(failWith);
        return { name: refName, refCell, plugins: ['Morrowind.esm'], rows: refRows };
      }
      return {};
    },
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.App = w.App || {};
  await E.enter();
  await p.wait(40);
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const list = () => d.getElementById('edCellList');
  const refs = () => d.getElementById('edRefList');
  const cell = (o) => Object.assign({ refs: 1, path: false }, o);
  const base = () => [
    cell({ kind: 'int', name: 'Balmora, Temple', label: 'Balmora, Temple', refs: 12, path: true }),
    cell({ kind: 'int', name: 'Ald-ruhn, Inn', label: 'Ald-ruhn, Inn', refs: 3, path: false }),
    cell({ kind: 'int', name: 'No Data Room', label: 'No Data Room', refs: null, path: null }),
    cell({ kind: 'ext', x: 0, y: 0, name: 'Seyda Neen', label: 'Seyda Neen (0, 0)', refs: 40, path: true }),
    cell({ kind: 'ext', x: -1, y: 2, name: '', label: 'Wilderness (-1, 2)', refs: 5, path: false }),
  ];
  const reset = () => { E.cells = base(); E.cellSel = null; E.cellSort = null; E.cellFilter = ''; E.cellsModOnly = false; E.made = []; E.editedCells = new Set(); E.liveNew = new Map(); E._limits = {}; };

  // As the engine listed them, nothing selected.
  reset(); E.drawCells();
  golden('cells_plain', G.sigOf(list(), L));
  t.ok(list().querySelector('tbody') && list().querySelectorAll('tr[data-cell]').length === 5, 'a table of five rows');

  // Selected, edited (the patch has references in the interior and the square), a patch's own cell
  // (interior and exterior), sorted down by a column.
  reset();
  E.made = [{ tag: 'CELL', id: 'Patch Room' }, { tag: 'CELL', id: '(7, 8)' }];
  E.editedCells = new Set(['ald-ruhn, inn', '(0, 0)']);
  E.liveNew = new Map([['patch room', [{ uid: 'u1', tag: 'DOOR', fields: { id: 'door1' } }]]]);
  E.cellSel = 'int:Balmora, Temple';
  E.drawCells();
  golden('cells_marks', G.sigOf(list(), L));
  t.ok(list().querySelector('tr.sel') && list().querySelector('tr.edited') && list().querySelector('tr[title^="A cell of the patch"]') && list().querySelector('tr[title^="The patch changes"]'), 'sel, edited and both titles');
  for (const col of [0, 1, 2, 3]) {
    E.cellSort = { col, dir: 1 }; E.drawCells();
    golden('cells_sort' + col + 'up', G.sigOf(list(), L));
    E.cellSort = { col, dir: -1 }; E.drawCells();
    golden('cells_sort' + col + 'down', G.sigOf(list(), L));
  }
  t.ok(/▼/.test(list().querySelector('th[data-ccol="3"]').textContent), 'the glyph on the sorted column');
  E.cellsModOnly = true; E.cellSort = null; E.drawCells();
  golden('cells_modified', G.sigOf(list(), L));

  // More rows than are drawn.
  reset();
  E.cells = base().concat([1, 2, 3, 4, 5].map((i) => cell({ kind: 'int', name: 'Room ' + i, label: 'Room ' + i, refs: i, path: i % 2 === 0 })));
  E._limits = { cells: 6 };
  E.drawCells();
  golden('cells_more', G.sigOf(list(), L));
  t.ok(list().querySelector('.edMore [data-more="cells"]') && list().querySelectorAll('tr[data-cell]').length === 6, 'the more row, six rows');

  // A cell's name is text, whatever it holds.
  reset();
  E.cells = H.HOSTILE.map((h, i) => cell({ kind: i % 2 ? 'ext' : 'int', x: i, y: i, name: h.text, label: h.text, refs: i, path: !!(i % 3) }));
  E.drawCells();
  H.inert(t, 'cells', list(), H.HOSTILE.map((h) => h.text));
  golden('cells_hostile', G.sigOf(list(), L));

  // The sorting and selecting still work, and a row's click lists its references.
  reset(); E.drawCells();
  list().querySelector('th[data-ccol="2"]').onclick();
  t.ok(E.cellSort && E.cellSort.col === 2 && E.cellSort.dir === 1, 'a header sorts');
  const row = list().querySelector('tr[data-cell="int:Ald-ruhn, Inn"]');
  refRows = []; refCell = 'Ald-ruhn, Inn'; refName = 'Ald-ruhn, Inn';
  row.onclick();
  await p.wait(30);
  t.ok(E.cellSel === 'int:Ald-ruhn, Inn' && row.classList.contains('sel'), 'a row selects');

  // The references: the placeholder, then the table.
  refRows = [
    ['Morrowind.esm:101', 'door_ex', 'DOOR', [1, 2, 3], 'Morrowind.esm', 'fargoth'],
    ['Morrowind.esm:102', 'plain_thing', 'STAT', [4, 5, 6], 'Morrowind.esm', ''],
    ['Morrowind.esm:103', 'odd_thing', 'ZZZZ', [7, 8, 9], 'Patch.esp', 'a faction (rank 2)'],
  ];
  refCell = 'Balmora, Temple'; refName = 'Balmora, Temple';
  const going = E.loadRefs('int:Balmora, Temple');
  golden('cells_refs_wait', G.sigOf(refs(), L));
  t.ok(/^…$/.test(refs().textContent) && refs().querySelector('.hint'), 'the placeholder');
  await going;
  golden('cells_refs', G.sigOf(refs(), L));
  t.ok(refs().querySelector('tbody') && refs().querySelectorAll('tr[data-i]').length === 3 && refs().querySelector('.edIco'), 'the table, an icon');
  t.ok(refs().querySelectorAll('.edIco').length === 2, 'an icon only for a type that has one');

  // A reference with ZNAM (a save's disabled flag): greyed, marked, and said in its hint.
  refRows = [
    ['Morrowind.esm:101', 'door_ex', 'DOOR', [1, 2, 3], 'Morrowind.esm', '', false],
    ['Morrowind.esm:104', 'ghost', 'STAT', [4, 5, 6], 'Morrowind.esm', '', true],
  ];
  await E.loadRefs('int:Balmora, Temple');
  {
    const rows = refs().querySelectorAll('tr[data-i]');
    t.ok(!rows[0].classList.contains('edRefOff') && rows[1].classList.contains('edRefOff'), 'the ZNAM one greyed');
    t.ok(/\(ZNAM\)/.test(rows[1].textContent) && !/ZNAM/.test(rows[0].textContent), 'and marked: ' + rows[1].textContent);
    t.ok(rows[1].title.startsWith('ZNAM (a save\'s disabled flag).') && rows[0].title.startsWith('Double-click'), 'its hint says so');
  }

  // Nothing in the cell.
  refRows = [];
  await E.loadRefs('int:Balmora, Temple');
  golden('cells_refs_none', G.sigOf(refs(), L));

  // The engine refusing: its words, as a hint.
  failWith = 'no such cell';
  await E.loadRefs('int:Balmora, Temple');
  golden('cells_refs_error', G.sigOf(refs(), L));
  t.ok(refs().querySelector('.hint') && /no such cell/.test(refs().textContent), 'the error shown');
  for (const h of H.HOSTILE) {
    failWith = h.text;
    await E.loadRefs('int:Balmora, Temple');
    H.inert(t, 'refs error, ' + h.id, refs(), [h.text]);
  }
  failWith = null;

  // A patch's own cell: the references are the patch's, (this patch) as the owner.
  reset();
  E.made = [{ tag: 'CELL', id: 'Patch Room' }];
  E.liveNew = new Map([['patch room', [
    { uid: 'u1', tag: 'DOOR', fields: { id: 'door1', translation: [1, 2, 3] } },
    { uid: 'u2', tag: 'STAT', fields: { id: 'gone', deleted: true } },
    { uid: 'u3', tag: 'LIGH', fields: { id: 'lamp' } }]]]);
  await E.loadRefs('int:Patch Room');
  golden('cells_refs_patch', G.sigOf(refs(), L));
  t.ok(refs().querySelectorAll('tr[data-i]').length === 2, 'the deleted one is left out');
  // The patch cannot give its own references ZNAM, so a stray `disabled` on one marks nothing.
  E.liveNew.get('patch room')[2].fields.disabled = true;
  await E.loadRefs('int:Patch Room');
  t.ok([...refs().querySelectorAll('tr[data-i]')].every((r) => !r.classList.contains('edRefOff')), 'the patch\'s own never marked');
  delete E.liveNew.get('patch room')[2].fields.disabled;

  // Object ids, types, owners and the plugin are text.
  const ids = H.HOSTILE.map((h) => h.text);
  refRows = H.HOSTILE.map((h, i) => ['Morrowind.esm:' + (200 + i), h.text, i % 2 ? 'DOOR' : h.text, [0, 0, 0], h.text, h.text]);
  refCell = 'Balmora, Temple'; refName = 'Balmora, Temple';
  await E.loadRefs('int:Balmora, Temple');
  H.inert(t, 'refs', refs(), ids);
  golden('cells_refs_hostile', G.sigOf(refs(), L));
  t.ok(refs().querySelector('td[title]') && refs().querySelector('tr[data-i]').title.startsWith('Double-click'), 'the owner cell has a title, the row its hint');
};
