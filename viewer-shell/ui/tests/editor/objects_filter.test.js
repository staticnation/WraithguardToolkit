/* The Object Window's filter and marks (src/50_wg_editor_objects.js `filterTest`, `rowMark`, `drawRows`;
   src/50_wg_editor.js the Aa, .* and Modified only controls): the case and regex switches, a pattern that
   does not parse, the type's own column values, clearing the filter on a tab change (a pref), and the
   modified / new / deleted marks with "Modified only". */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editColumns: 'cols', editRevision: 'rev' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 4], ['WEAP', 1]]
      : c === 'editor_records' ? { plugins: ['Morrowind.esm', 'Mod.esp'], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'rev' ? { rev: 1, undo: 0, redo: 0 } : url === 'cols' ? { columns: [], rows: {} } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  await E.enter();
  await p.wait(30);
  const ids = () => [...d.querySelectorAll('#edTable tr[data-id]')].map((tr) => tr.dataset.id).sort();
  const cls = (id) => d.querySelector('#edTable tr[data-id="' + id + '"]').className;
  const type = (v) => { E.filter = v; d.getElementById('edFilter').value = v; E.drawRows(); };
  const PL = ['Morrowind.esm', 'Tribunal.esm', 'Mod.esp', 'Other.esp'];
  const reset = () => {
    E.tag = 'NPC_'; E.tags = [['NPC_', 4], ['WEAP', 1]]; E.plugins = PL.slice();
    E.rows = [
      ['Fargoth', 'Fargoth', 'm\\f.nif', [0], 1],
      ['arrille', 'Arrille', '', [0, 1, 2], 0],
      ['gone_one', 'Removed', '', [1], 0],
      ['mod_new', 'Fresh', '', [2], 0],
      ['two_esp', 'Twice', '', [2, 3], 0],
    ];
    E.edited = new Set(); E.made = []; E._search = null; E._rowsProblem = null; E._limits = {};
    E._cols = { NPC_: { columns: [
      { label: 'Name', kind: 'text', path: 'name' }, { label: 'Script', kind: 'text', path: 'script' },
      { label: 'Level', kind: 'num', path: 'level' }, { label: 'Persists', kind: 'bool' }, { label: 'Blocked', kind: 'bool' }],
      rows: { fargoth: ['Fargoth', 'GuardScript', 7, 'yes', 'no'], arrille: ['Arrille', '', 1, 'no', 'no'] },
      deleted: ['gone_one'], own: [] } };
    E.filter = ''; E.filterAll = false; E.patchOnly = false; E.modOnly = false;
    E.filterCase = false; E.filterRegex = false; E.clearOnTab = true; E.sort = { col: 0, dir: 1 };
    d.getElementById('edFilter').value = '';
  };

  // Plain, case-insensitive by default; the Aa switch makes it case-sensitive.
  reset(); type('FARGOTH'); t.ok(ids().join() === 'Fargoth', 'plain filter ignores case: ' + ids());
  E.filterCase = true; type('FARGOTH'); t.ok(ids().length === 0, 'Aa: FARGOTH matches nothing');
  type('Fargoth'); t.ok(ids().join() === 'Fargoth', 'Aa: exact case matches');
  // Regex, valid; the case switch still counts.
  reset(); E.filterRegex = true; type('^arr.lle$'); t.ok(ids().join() === 'arrille', 'regex matches: ' + ids());
  type('^ARR'); t.ok(ids().join() === 'arrille', 'regex is case-insensitive while Aa is off');
  E.filterCase = true; type('^ARR'); t.ok(ids().length === 0, 'regex honors Aa');
  t.ok(!d.getElementById('edFilter').classList.contains('bad'), 'a valid pattern is not marked');
  // Regex, invalid: no crash, no match, the input marked with the error.
  E.filterCase = false; type('([');
  t.ok(ids().length === 0, 'an invalid pattern matches nothing');
  const fi = d.getElementById('edFilter');
  t.ok(fi.classList.contains('bad') && /regular expression/i.test(fi.title), 'invalid pattern marks the input: ' + fi.title);
  type('arr'); t.ok(!fi.classList.contains('bad') && ids().join() === 'arrille', 'the mark clears');
  // Without the regex switch the same text is plain text.
  E.filterRegex = false; type('(['); t.ok(!fi.classList.contains('bad'), 'plain text with brackets is no error');
  // The type's own column values: script matches; numbers and flags do not.
  reset(); type('guardscript'); t.ok(ids().join() === 'Fargoth', 'a column value (script) matches: ' + ids());
  type('yes'); t.ok(ids().length === 0, 'flag values are not searched');
  type('7'); t.ok(ids().length === 0, 'number values are not searched');
  E._cols = {}; type('guardscript'); t.ok(ids().length === 0, 'without the columns read, the script is not seen');
  t.ok(/All fields/.test(fi.title), 'the filter says what it cannot see');
  // The switches are saved.
  reset(); d.getElementById('edFilterCase').click(); d.getElementById('edFilterRegex').click(); d.getElementById('edModOnly').click();
  const saved = JSON.parse(w.localStorage.getItem('wgEditorPrefs'));
  t.ok(saved.filterCase === true && saved.filterRegex === true && saved.modOnly === true && saved.clearOnTab === true, 'prefs saved: ' + JSON.stringify(saved));
  d.getElementById('edFilterCase').click(); d.getElementById('edFilterRegex').click(); d.getElementById('edModOnly').click();
  t.ok(E.filterCase === false && E.filterRegex === false && E.modOnly === false, 'the switches toggle back off');

  // Clear on tab change: on clears, off keeps.
  reset(); E.fillTabs(); type('fargoth');
  d.querySelector('#edTabs [data-tag="WEAP"]').click(); await p.wait(30);
  t.ok(E.filter === '' && fi.value === '', 'tab change clears the filter (default on)');
  reset(); E.clearOnTab = false; E.fillTabs(); type('fargoth');
  d.querySelector('#edTabs [data-tag="WEAP"]').click(); await p.wait(30);
  t.ok(E.filter === 'fargoth' && fi.value === 'fargoth', 'tab change keeps the filter when the pref is off');

  // Marks: modified (master + later), new (no master, or the patch's), deleted, none (one master).
  reset(); E.made = [{ tag: 'NPC_', id: 'patch_made', made: { name: 'P' } }]; E.drawRows();
  t.ok(/edMod/.test(cls('arrille')), 'master + later plugin: edMod');
  t.ok(/edNew/.test(cls('mod_new')) && !/edMod/.test(cls('mod_new')), 'only in a plugin: edNew');
  t.ok(/edNew/.test(cls('two_esp')), 'two plugins, no master: new, not modified');
  t.ok(/edNew/.test(cls('patch_made')), 'a record the patch makes: edNew');
  t.ok(/gone/.test(cls('gone_one')) && !/edMod|edNew/.test(cls('gone_one')), 'deleted: gone');
  t.ok(cls('Fargoth') === '', 'one master only: unmarked');
  // Modified only.
  E.modOnly = true; E.drawRows();
  t.ok(ids().join() === ['arrille', 'gone_one', 'mod_new', 'patch_made', 'two_esp'].join(), 'Modified only: ' + ids());
  type('arr'); t.ok(ids().join() === 'arrille', 'Modified only with a filter');
  E.modOnly = false; E.filter = ''; E.drawRows();
  t.ok(ids().length === 6, 'Modified only off lists all');
};
