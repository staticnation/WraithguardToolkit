/* A record dragged from the Object Window onto an edit dialog's list (src/50_wg_editor_record.js `dropList`,
   `listTakes`, `dropOnList`; src/51_wg_editor_ui.js `fieldAt`, `dragMove`): the lists the Construction Set
   takes drops on (cs-ghidra/archive/r42_cs.md 1, drag) and its kind rules; a leveled list's level, self test and
   sort (cs-ghidra/archive/r52_cs.md 1); an inventory item dropped again adds to its count (a restocking
   count goes one further down, cs-ghidra/archive/r74_todo_guesses.md 9),
   and an NPC's or creature's spell list takes spells, an auto-calculated NPC's none (cs-ghidra/archive/r68_cs_editor.md). */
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
  for (const tag of ['NPC_', 'CREA']) t.ok(table(tag, F('spells', ['s1'])).dataset.ldrop === 'spells', tag + ' spells take drops (r68_cs_editor)');
  t.ok(!table('CONT', F('spells', [])).dataset.ldrop, 'a container has no spell list to drop on');
  t.ok(!table('FACT', F('reactions', [{ faction: 'H', reaction: 1 }])).dataset.ldrop, 'nor any other list');
  t.ok(!table('LEVC', F('creatures', [['rat', 1]], { editable: false })).dataset.ldrop, 'nor a read-only one');

  // The kind rules, and the entry a drop makes.
  const cases = [
    ['LEVC', 'creatures', [['rat', 1]], { tag: 'CREA', id: 'mudcrab' }, [['rat', 1], ['mudcrab', 1]]],
    ['LEVC', 'creatures', [], { tag: 'LEVC', id: 'l_rats' }, [['l_rats', 1]]],
    ['LEVC', 'creatures', [], { tag: 'NPC_', id: 'guard' }, [['guard', 1]]],
    ['LEVC', 'creatures', [], { tag: 'WEAP', id: 'sword' }, null],
    ['LEVC', 'creatures', [['rat', 1], ['ogrim', 12]], { tag: 'CREA', id: 'x' }, [['rat', 1], ['ogrim', 12], ['x', 12]]],
    ['LEVI', 'items', [['a', 2]], { tag: 'WEAP', id: 'sword' }, [['a', 2], ['sword', 2]]],
    ['LEVI', 'items', [], { tag: 'WEAP', id: 'sword' }, [['sword', 1]]],
    ['LEVI', 'items', [['b', 5], ['a', 2]], { tag: 'LIGH', id: 'torch' }, [['a', 2], ['torch', 2], ['b', 5]]],
    ['LEVI', 'items', [], { tag: 'LEVI', id: 'l_other' }, [['l_other', 1]]],
    ['LEVI', 'items', [], { tag: 'LEVI', id: 'X' }, null],
    ['LEVI', 'items', [], { tag: 'CREA', id: 'rat' }, null],
    ['LEVI', 'items', [], { tag: 'STAT', id: 'rock' }, null],
    ['LEVI', 'items', [], { tag: 'ENCH', id: 'e' }, null],
    ['CONT', 'inventory', [[3, 'gold_001']], { tag: 'MISC', id: 'cup' }, [[3, 'gold_001'], [1, 'cup']]],
    ['NPC_', 'inventory', [], { tag: 'LEVI', id: 'l_loot' }, [[1, 'l_loot']]],
    // An item already in the inventory: one more in its count, not a second row (r68_cs_editor), its id's case ignored.
    ['CONT', 'inventory', [[3, 'gold_001'], [1, 'cup']], { tag: 'MISC', id: 'Gold_001' }, [[4, 'gold_001'], [1, 'cup']]],
    ['NPC_', 'inventory', [[1, 'l_loot']], { tag: 'LEVI', id: 'l_loot' }, [[2, 'l_loot']]],
    ['CREA', 'inventory', [[2, 'sword']], { tag: 'WEAP', id: 'sword' }, [[3, 'sword']]],
    // A restocking (negative) count goes one further down: -3 to -4, a positive one up: 2 to 3 (r74_todo_guesses §9, 0x4b6f50).
    ['CONT', 'inventory', [[-3, 'cup'], [2, 'gold_001']], { tag: 'MISC', id: 'cup' }, [[-4, 'cup'], [2, 'gold_001']]],
    ['NPC_', 'inventory', [[-3, 'cup'], [2, 'gold_001']], { tag: 'MISC', id: 'gold_001' }, [[-3, 'cup'], [3, 'gold_001']]],
    // A leveled list may hold an id twice: a new entry.
    ['LEVI', 'items', [['sword', 2]], { tag: 'WEAP', id: 'sword' }, [['sword', 2], ['sword', 2]]],
    ['LEVC', 'creatures', [['rat', 1]], { tag: 'CREA', id: 'rat' }, [['rat', 1], ['rat', 1]]],
    ['CREA', 'inventory', [], { tag: 'SPEL', id: 'fire' }, null],
    ['BSGN', 'spells', ['a'], { tag: 'SPEL', id: 'b' }, ['a', 'b']],
    ['BSGN', 'spells', [], { tag: 'ENCH', id: 'e' }, null],
    // An NPC's and a creature's spells take spells, a new entry like the birthsign's (r68_cs_editor); a container refuses them.
    ['NPC_', 'spells', ['a'], { tag: 'SPEL', id: 'fire' }, ['a', 'fire']],
    ['CREA', 'spells', [], { tag: 'SPEL', id: 'fire' }, ['fire']],
    ['NPC_', 'spells', [], { tag: 'WEAP', id: 'sword' }, null],
    ['CONT', 'inventory', [[1, 'cup']], { tag: 'SPEL', id: 'fire' }, null],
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

  // An auto-calculated NPC takes no spells (r68_cs_editor), and says why: by its form's box as the dialog has it now,
  // else by its npc_flags as last drawn (an edit waiting in the patch first).
  {
    const auto = (on) => {
      const el = table('NPC_', F('spells', []));
      const lb = d.createElement('label');
      const cb = d.createElement('input');
      cb.type = 'checkbox'; cb.dataset.fflag = 'npc_flags'; cb.dataset.name = 'AUTO_CALCULATE'; cb.checked = on;
      lb.appendChild(cb); el.parentElement.appendChild(lb);
      return el;
    };
    const fire = { tag: 'SPEL', id: 'fire' };
    let el = auto(true);
    let n = sets().length, k = toasts.length;
    t.ok(!E.listTakes(el, fire), 'an auto-calc NPC refuses a spell');
    t.ok(E.dropOnField(el, fire) === true, 'the refused drop is the list\'s');
    await p.wait(0);
    t.ok(sets().length === n && toasts.length > k && /auto-calculated/.test(JSON.stringify(toasts[toasts.length - 1])), 'refused, and says it is the auto calc');
    el = auto(false);
    t.ok(E.listTakes(el, fire), 'its box cleared: the spell is taken');
    E._fields = [{ path: 'npc_flags', value: 'FEMALE', queued: 'FEMALE | AUTO_CALCULATE' }];
    t.ok(!E.listTakes(table('NPC_', F('spells', [])), fire), 'no form box: the queued npc_flags with AUTO_CALCULATE refuses');
    E._fields = [{ path: 'npc_flags', value: 'AUTO_CALCULATE', queued: 'FEMALE' }];
    t.ok(E.listTakes(table('NPC_', F('spells', [])), fire), 'the flag taken off in the patch: taken');
    E._fields = [{ path: 'npc_flags', value: 'AUTO_CALCULATE' }];
    t.ok(E.listTakes(table('CREA', F('spells', [])), fire), 'a creature has no auto calc rule for spells');
    E._fields = null;
  }

  // A leveled list's level edited: refused below 1, else the list sorted by level (equal levels keep their order).
  {
    const el = table('LEVI', F('items', [['a', 1], ['b', 3], ['c', 3]]));
    const box = el.parentElement;
    E.wireLists(box);
    const lv = el.querySelectorAll('input[data-c="1"]');
    let n = sets().length;
    lv[0].value = '0'; lv[0].onchange();
    await p.wait(0);
    t.ok(sets().length === n && lv[0].value === '1', 'a level of 0 is refused and the old one put back');
    lv[0].value = '4'; lv[0].onchange();
    await p.wait(0);
    const s = sets();
    t.ok(s.length === n + 1 && JSON.stringify(s[s.length - 1].value) === JSON.stringify([['b', 3], ['c', 3], ['a', 4]]), 'a level edited: sorted, stable: ' + JSON.stringify(s[s.length - 1].value));
    n = sets().length;
    lv[0].value = '1';
    box.querySelector('[data-ladd]').onclick();
    await p.wait(0);
    t.ok(sets().length === n + 1 && JSON.stringify(sets()[n].value.slice(-1)) === JSON.stringify([['c', 3]]), 'Add: the last entry again, at its level');
  }
  t.ok(E.csRange('LEVC', 'chance_none', 'int:u8') + '' === '0,100' && E.csHolds('LEVI', 'chance_none'), 'Chance None held to 0..100');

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
