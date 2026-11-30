/* The Construction Set's limits in the record dialog: a number outside what its dialogs
   keep (an NPC's level 0..65535, its other numbers 0..255, a faction reaction -128..128,
   an object's 0..2^31-1) is marked out of range with the range in its title, never
   changed; a name, script and icon box hold 31 characters. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const recs = {
    NPC_: [['data.level', 70000, 'int:-32768:32767'], ['data.disposition', 300, 'int:-128:127'], ['data.rank', 5, 'int:-128:127'], ['ai_data.hello', 256, 'int:-32768:32767'],
      ['ai_data.fight', 90, 'int:-128:127'], ['data.gold', 300, 'int:0:4294967295'], ['name', 'Fargoth', 'str'], ['script', '', 'str']],
    CREA: [['data.strength', 256, 'int:0:4294967295'], ['data.level', 1000, 'int:0:4294967295']],
    MISC: [['data.value', 5000, 'int:0:4294967295'], ['data.weight', 3, 'float'], ['name', 'Gold', 'str'], ['icon', 'a.tga', 'str']],
    FACT: [['reactions', [{ faction: 'Hlaalu', reaction: 200 }, { faction: 'Telvanni', reaction: -3 }], 'list']],
  };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set' },
    engine: (c, a) => c === 'editor_tags' ? [['NPC_', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url, b) => url === 'pend' ? [] : url === 'r'
      ? { tag: b.tag, id: b.id, type: 'x', winner: 'M.esm', plugins: ['M.esm'], whole: false, new: false,
          fields: recs[b.tag].map(([path, value, kind]) => ({ path, value, kind, editable: true, options: [] })) } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const inp = path => d.querySelector('#edDlgBody [data-path="' + path + '"]');
  const open = async (tag) => { await E.openRecord(tag, 'x', ['M.esm']); await p.wait(20); };

  await open('NPC_');
  let el = inp('data.level');
  t.ok(el && el.min === '0' && el.max === '65535', 'NPC level 0..65535: ' + (el && el.min + '..' + el.max));
  t.ok(el.classList.contains('bad') && /Out of range/.test(el.title) && /0 and 65535/.test(el.title), 'level 70000 is out of range: ' + el.title);
  t.ok(el.value === '70000', 'the value is not changed');
  el = inp('data.rank');
  t.ok(el.max === '255' && !el.classList.contains('bad') && !/Out of range/.test(el.title), 'rank 5 in range');
  el = inp('data.disposition');
  t.ok(el.max === '255' && el.classList.contains('bad'), 'disposition 300 is over 255');
  t.ok(inp('ai_data.hello').classList.contains('bad') && inp('ai_data.hello').max === '255', 'hello 256 is over 255');
  t.ok(!inp('ai_data.fight').classList.contains('bad'), 'fight 90 is fine (0..255, not 0..100)');
  t.ok(inp('name').maxLength === 31 && inp('script').maxLength === 31, 'NPC name and script hold 31');
  // Typing marks it as it goes, and clears it again.
  el = inp('data.rank'); el.value = '256'; el.dispatchEvent(new w.Event('input'));
  t.ok(el.classList.contains('bad'), 'typing 256 marks it');
  el.value = '12'; el.dispatchEvent(new w.Event('input'));
  t.ok(!el.classList.contains('bad') && !/Out of range/.test(el.title), 'back in range clears it');

  await open('CREA');
  t.ok(inp('data.strength').classList.contains('bad') && inp('data.strength').max === '255', 'creature stat 256 is over 255');
  t.ok(!inp('data.level').classList.contains('bad'), 'creature level is not held to 255');

  await open('MISC');
  el = inp('data.value');
  t.ok(el.max === '2147483647' && !el.classList.contains('bad'), 'an object value 5000 is fine and not limited to 255: ' + el.max);
  t.ok(inp('data.weight').max === '' && !inp('data.weight').classList.contains('bad'), 'a float has no limit');
  t.ok(inp('name').maxLength === 31 && inp('icon').maxLength === 31, 'name and icon hold 31');

  await open('FACT');
  const cells = [...d.querySelectorAll('#edDlgBody [data-lpath="reactions"][data-c="reaction"]')];
  t.ok(cells.length === 2 && cells[0].min === '-128' && cells[0].max === '128', 'reaction -128..128');
  t.ok(cells[0].classList.contains('bad') && !cells[1].classList.contains('bad'), 'reaction 200 is out, -3 is in');
};
