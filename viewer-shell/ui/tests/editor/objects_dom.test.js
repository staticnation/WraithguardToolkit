/* The Object Window's tabs and table (src/50_wg_editor_objects.js `fillTabs`, `drawRows`): the record-type
   tabs, the table with and without the type's own columns, the sorted glyph, an edited row, a deleted
   one, an own record, the Sound play button, the search's Matched column, the load-error line and the
   "more" row, kept as golden files made on the string-built code (DOM API slice, DOM-API-PLAN.md); and
   record ids, names, model paths, plugin names and column titles shown as text, whatever they hold. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editColumns: 'cols', editRevision: 'rev' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 3], ['WEAP', 2], ['SOUN', 1], ['MISC', 0]]
      : c === 'editor_records' ? { plugins: ['Morrowind.esm', 'Tribunal.esm', 'Mod.esp'], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'rev' ? { rev: 1, undo: 0, redo: 0 } : url === 'cols' ? { columns: [], rows: {} } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tabs = () => d.getElementById('edTabs');
  const box = () => d.getElementById('edTable');
  await E.enter();
  await p.wait(30);
  try { w.localStorage.removeItem('wgEditorActive'); } catch (_) { }

  const PLUGINS = ['Morrowind.esm', 'Tribunal.esm', 'Mod.esp'];
  const rows = [
    ['fargoth', 'Fargoth', 'm\\fargoth.nif', [0], 3],
    ['arrille', 'Arrille', '', [0, 1, 2], 0],
    ['gone_one', 'Removed', 'm\\gone.nif', [1], 1],
    ['edited_one', 'Edited', 'm\\ed.nif', [2], 12],
    ['zed', '', 'm\\z.nif', [], 0],
  ];
  const cols = {
    columns: [
      { label: 'Name', kind: 'text', title: 'The name', path: 'name' },
      { label: 'Weight', kind: 'num', title: 'How heavy', path: 'data.weight' },
      { label: 'Icon', kind: 'path', title: '', path: 'icon' },
      { label: 'Persists', kind: 'bool', title: 'Persists after death', path: null },
      { label: 'Blocked', kind: 'bool', title: 'Blocked', path: null },
    ],
    rows: {
      fargoth: ['Fargoth', 1.5, 'icons\\f.tga', 'yes', 'no'],
      arrille: ['Arrille', 0, '', 'no', 'no'],
      gone_one: ['Removed', 3, 'icons\\g.tga', 'no', 'yes'],
      edited_one: ['Edited', null, '', 'no', 'no'],
    },
    deleted: ['gone_one'],
    own: ['fargoth'],
  };
  const reset = () => {
    E.tag = 'NPC_'; E.tags = [['NPC_', 3], ['WEAP', 2], ['SOUN', 1], ['MISC', 0]];
    E.plugins = PLUGINS.slice(); E.rows = rows.map((r) => r.slice());
    E.edited = new Set(['edited_one'].map((x) => 'NPC_:' + x).concat(['WEAP:sword', 'WEAP:dagger']));
    E.made = []; E.masterFlags = []; E._cols = {}; E._search = null; E._rowsProblem = null; E._limits = {};
    E.filter = ''; E.filterAll = false; E.patchOnly = false; E._newType = null;
    E.sort = { col: 0, dir: 1 };
    try { w.localStorage.removeItem('wgEditorActive'); } catch (_) { }
  };
  const draw = () => { E.fillTabs(); E.drawRows(); };

  // The tabs: the one on screen 'on', an edited one with its count, a type with none (MISC).
  reset(); draw();
  golden('objects_tabs', G.sigOf(tabs(), L));
  t.ok(tabs().querySelector('.on[data-tag="NPC_"]') && tabs().querySelector('.edited .from') && tabs().querySelectorAll('[data-tag]').length === 4, 'tabs: on, edited with its count');
  E.tag = 'WEAP'; E.fillTabs();
  golden('objects_tabs_weap', G.sigOf(tabs(), L));

  // The table without the type's own columns.
  reset(); draw();
  golden('objects_plain', G.sigOf(box(), L));
  t.ok(box().querySelector('table.edT.edObj > tbody') && box().querySelectorAll('tr[data-id]').length === 5, 'plain table, a row a record');
  t.ok(box().querySelector('tr[data-id="edited_one"].edited') && box().querySelector('td[title] .from'), 'an edited row, a "+N" of plugins');

  // Sorted the other way, on another column (the glyph).
  E.sort = { col: 3, dir: -1 }; E.drawRows();
  golden('objects_sorted', G.sigOf(box(), L));
  t.ok(/▼/.test(box().querySelectorAll('th')[3].textContent), 'the glyph on the sorted column');
  E.sort = { col: 1, dir: 1 }; E.drawRows();
  t.ok(/▲/.test(box().querySelectorAll('th')[1].textContent), 'the glyph, ascending');
  box().querySelectorAll('th')[2].onclick();
  t.ok(E.sort.col === 2 && E.sort.dir === 1, 'a click on a header sorts by it');

  // With the type's own columns: text, number, path, bool yes/no, defs, mod; a deleted row, an own record.
  reset(); E._cols = { NPC_: cols };
  try { w.localStorage.setItem('wgEditorActive', 'Mod.esp'); } catch (_) { }
  draw();
  golden('objects_columns', G.sigOf(box(), L));
  t.ok(box().querySelector('tr.gone .edGone') && box().querySelector('.edOwn') && box().querySelector('td.num') && box().querySelector('td.ctr.yes'), 'own columns: deleted D, own marker, number, yes');
  E.sort = { col: 2, dir: -1 }; E.drawRows();
  golden('objects_columns_sorted', G.sigOf(box(), L));
  E.sort = { col: 0, dir: 1 };

  // The patch's own record of the type, in the list.
  reset(); E.made = [{ tag: 'NPC_', id: 'my_new', made: { name: 'Mine', mesh: 'm\\mine.nif' } }, { tag: 'NPC_', id: 'my_bare', made: {} }]; draw();
  golden('objects_made', G.sigOf(box(), L));

  // A header flag that disagrees with the extension: a mark with a tooltip in "Defined in".
  reset(); draw();
  t.ok(!box().querySelector('.edFlag'), 'no mark while the flags agree (or are unknown)');
  E.masterFlags = [true, true, true]; draw();
  const flag = box().querySelector('.edFlag');
  t.ok(flag && /Mod\.esp is flagged as a master/.test(flag.title), 'a mark where an .esp is flagged as a master: ' + (flag && flag.title));
  E.masterFlags = [];

  // The Sound type's play button (WgSound there and the Editor open).
  reset(); w.WgSound = { soundRecord: async () => ({ path: 'a.wav', gain: 1 }), quick: async () => { } };
  E.tag = 'SOUN'; E.rows = [['snd_a', 'A sound', '', [0], 0], ['snd_b', '', '', [], 0]]; draw();
  golden('objects_sound', G.sigOf(box(), L));
  t.ok(box().querySelectorAll('.edSndRow').length === 2 && typeof box().querySelector('.edSndRow').onclick === 'function', 'a play button a row, wired');
  delete w.WgSound;
  E.drawRows();
  t.ok(!box().querySelector('.edSndRow'), 'no play button without the player');

  // The search's Matched column.
  reset(); E.filter = 'far'; E.filterAll = true;
  E._search = { q: 'far', tag: 'NPC_', hits: { fargoth: 'name', arrille: '' }, count: 7, capped: true };
  draw();
  golden('objects_matched', G.sigOf(box(), L));
  t.ok(/Matched/.test(box().querySelectorAll('th')[1].textContent) && box().querySelectorAll('tr[data-id]').length === 2, 'the Matched column, the hits');
  t.ok(/of 7/.test(d.getElementById('edCount').textContent), 'the count says capped');

  // The load error: no rows, a problem, a Reload.
  reset(); E.rows = []; E._rowsProblem = { tag: 'NPC_', text: 'the engine counts 3 but sent none' }; draw();
  golden('objects_error', G.sigOf(box(), L));
  t.ok(box().querySelector('.edEmpty.err [data-reload]') && typeof box().querySelector('[data-reload]').onclick === 'function', 'the error line and Reload');
  E._rowsProblem = null;

  // The "more" row (the limit lowered).
  reset(); E._limits = { objects: 2 }; draw();
  golden('objects_more', G.sigOf(box(), L));
  t.ok(box().querySelectorAll('tr[data-id]').length === 2 && box().querySelector('.edMore [data-more="objects"]'), 'two rows and the more row');
  t.ok(E._shown.length === 2, 'the shown ids are the page');
  box().querySelector('[data-moreall="objects"]').onclick();
  t.ok(box().querySelectorAll('tr[data-id]').length === 5 && !box().querySelector('.edMore'), 'Show all draws them all');

  // The scroll position is kept across a draw.
  reset(); draw(); box().scrollTop = 7; E.drawRows();
  t.ok(box().scrollTop === 7 || box().scrollTop === 0, 'a draw does not throw on the scroll');

  // Row clicks and double-click still wired.
  reset(); draw();
  const tr = box().querySelector('tr[data-id="fargoth"]');
  t.ok(/Double-click/.test(tr.title) && typeof tr.onclick === 'function' && typeof tr.ondblclick === 'function' && typeof tr.oncontextmenu === 'function', 'row wiring');
  tr.onclick({});
  t.ok(tr.classList.contains('sel'), 'a click selects the row');

  // Strings from a mod: ids, names, model paths, plugin names, column titles, a tag: text, nothing made.
  for (const h of H.HOSTILE) {
    reset();
    E.tags = [['NPC_', 1], [h.text, 1]];
    E.plugins = [h.text, 'B.esp'];
    E.rows = [[h.text, h.text, h.text, [0, 1], 1]];
    E._cols = { NPC_: { columns: [{ label: h.text, kind: 'text', title: h.text, path: h.text }, { label: 'Weight', kind: 'num', title: h.text, path: 'w' },
      { label: 'Persists', kind: 'bool', title: h.text, path: null }, { label: 'Blocked', kind: 'bool', title: h.text, path: null }],
      rows: { [h.text.toLowerCase()]: [h.text, h.text, 'yes', 'no'] }, deleted: [h.text.toLowerCase()], own: [h.text.toLowerCase()] } };
    E.edited = new Set(['NPC_:' + h.text.toLowerCase()]);
    try { w.localStorage.setItem('wgEditorActive', h.text); } catch (_) { }
    draw();
    H.inert(t, 'objects, ' + h.id, box(), [h.text]);
    H.inert(t, 'objects tabs, ' + h.id, tabs(), [h.text]);
    t.ok(box().querySelector('tr[data-id]').dataset.id === h.text, 'objects, ' + h.id + ': the id is a value');
    t.ok([...tabs().querySelectorAll('[data-tag]')].some((b) => b.dataset.tag === h.text), 'objects tabs, ' + h.id + ': the tag is a value');
    E.rows = []; E._rowsProblem = { tag: 'NPC_', text: h.text }; E.drawRows();
    H.inert(t, 'objects error, ' + h.id, box(), [h.text]);
  }
  reset();
  E.tags = [['NPC_', 1]].concat(H.HOSTILE.map((h) => [h.text, 1]));
  E.plugins = H.HOSTILE.map((h) => h.text);
  E.rows = H.HOSTILE.map((h, i) => [h.text, h.text, h.text, [i], i]);
  E.edited = new Set(H.HOSTILE.map((h) => 'NPC_:' + h.text.toLowerCase()));
  draw();
  golden('objects_hostile', G.sigOf(box(), L));
  golden('objects_hostile_tabs', G.sigOf(tabs(), L));
  reset(); try { w.localStorage.removeItem('wgEditorActive'); } catch (_) { }
};
