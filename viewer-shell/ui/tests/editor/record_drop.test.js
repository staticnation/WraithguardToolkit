/* A record dragged from the Object Window onto an edit dialog's list (src/50_wg_editor_record.js `dropList`,
   `listTakes`, `dropOnList`; src/51_wg_editor_ui.js `fieldAt`, `dragMove`): the lists the Construction Set
   takes drops on (cs-ghidra/r42_cs.md 1, drag) and its kind rules. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set', editRevert: 'rev' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w, d, posts, toasts } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const F = (path, value, o) => Object.assign({ path, kind: 'list', value, editable: true, options: [] }, o);
  const table = (tag, f) => {
    E.record = { tag, id: 'x', plugins: null };
    E._lists = {};
    const box = d.createElement('div');
    box.className = 'edDlg';
    w.wgSet(box, E.inputEl(f));
    d.body.appendChild(box);
    return box.querySelector('table.edList');
  };
  const sets = () => posts.filter(([u]) => u === 'set').map(([, b]) => b);

  // Which lists take a drop.
  t.ok(table('LEVC', F('creatures', [['rat', 1]])).dataset.ldrop === 'creatures', 'a leveled creature list takes drops');
  t.ok(table('LEVI', F('items', [])).dataset.ldrop === 'items', 'an empty leveled item list too');
  for (const tag of ['CONT', 'NPC_', 'CREA']) t.ok(table(tag, F('inventory', [[2, 'gold_001']])).dataset.ldrop === 'inventory', tag + ' inventory takes drops');
  t.ok(table('BSGN', F('spells', ['s1'])).dataset.ldrop === 'spells', 'a birthsign\'s spells take drops');
  t.ok(!table('NPC_', F('spells', ['s1'])).dataset.ldrop, 'an NPC\'s spells do not (the CS drops only on its inventory)');
  t.ok(!table('FACT', F('reactions', [{ faction: 'H', reaction: 1 }])).dataset.ldrop, 'nor any other list');
  t.ok(!table('LEVC', F('creatures', [['rat', 1]], { editable: false })).dataset.ldrop, 'nor a read-only one');

  // The kind rules, and the entry a drop makes.
  const cases = [
    ['LEVC', 'creatures', [['rat', 1]], { tag: 'CREA', id: 'mudcrab' }, [['rat', 1], ['mudcrab', 1]]],
    ['LEVC', 'creatures', [], { tag: 'LEVC', id: 'l_rats' }, [['l_rats', 1]]],
    ['LEVC', 'creatures', [], { tag: 'NPC_', id: 'guard' }, [['guard', 1]]],
    ['LEVC', 'creatures', [], { tag: 'WEAP', id: 'sword' }, null],
    ['LEVI', 'items', [['a', 2]], { tag: 'WEAP', id: 'sword' }, [['a', 2], ['sword', 1]]],
    ['LEVI', 'items', [], { tag: 'CREA', id: 'rat' }, null],
    ['CONT', 'inventory', [[3, 'gold_001']], { tag: 'MISC', id: 'cup' }, [[3, 'gold_001'], [1, 'cup']]],
    ['NPC_', 'inventory', [], { tag: 'LEVI', id: 'l_loot' }, [[1, 'l_loot']]],
    ['CREA', 'inventory', [], { tag: 'SPEL', id: 'fire' }, null],
    ['BSGN', 'spells', ['a'], { tag: 'SPEL', id: 'b' }, ['a', 'b']],
    ['BSGN', 'spells', [], { tag: 'ENCH', id: 'e' }, null],
  ];
  for (const [tag, path, list, rec, want] of cases) {
    const el = table(tag, F(path, list));
    const n = sets().length, k = toasts.length;
    t.ok(E.listTakes(el, rec) === (want !== null), `${tag} ${path} ${want ? 'takes' : 'refuses'} ${rec.tag}`);
    t.ok(E.dropOnField(el, rec) === true, `${tag} ${path} ${rec.tag}: the drop is the list's`);
    await p.wait(0);
    if (want) {
      const s = sets();
      t.ok(s.length === n + 1 && s[s.length - 1].path === path && JSON.stringify(s[s.length - 1].value) === JSON.stringify(want), `${tag} ${path} ${rec.tag}: sent ${JSON.stringify(s[s.length - 1] && s[s.length - 1].value)}`);
    } else {
      t.ok(sets().length === n && toasts.length > k, `${tag} ${path} ${rec.tag}: refused, and said`);
    }
  }

  // The pointer over a list finds it; the drag sign follows the rules.
  const el = table('LEVC', F('creatures', [['rat', 1]]));
  const cell = el.querySelector('input');
  w.document.elementFromPoint = () => cell;
  t.ok(w.WgUI.fieldAt(5, 5) === el, 'a list under the pointer is a drop target');
  w.WgUI.dragStart({ tag: 'CREA', id: 'mudcrab' });
  w.WgUI.dragMove({ clientX: 5, clientY: 5 });
  t.ok(el.classList.contains('edDropField') && !d.getElementById('edDragImg').classList.contains('no'), 'a creature over a leveled creature list: marked');
  w.WgUI._dragRec = { tag: 'WEAP', id: 'sword' };
  w.WgUI.dragMove({ clientX: 5, clientY: 5 });
  t.ok(!el.classList.contains('edDropField') && d.getElementById('edDragImg').classList.contains('no'), 'a weapon over it: the not-allowed sign');
  w.WgUI.dragEnd();
  const outside = d.createElement('table');
  outside.dataset.ldrop = 'creatures';
  d.body.appendChild(outside);
  w.document.elementFromPoint = () => outside;
  t.ok(w.WgUI.fieldAt(5, 5) === null, 'a list outside a dialog is not');
};
