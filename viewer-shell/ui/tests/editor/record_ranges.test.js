/* The Construction Set's limits in the record dialog: a number outside what its dialogs
   keep (an NPC's level 0..65535 and attributes 0..255, a faction reaction -128..128,
   an object's 0..2^31-1, a weapon's damage maximum from 1) is marked out of range with the range in its title, never
   changed; a name, script and icon box hold 31 characters. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const recs = {
    NPC_: [['data.level', 70000, 'int:-32768:32767'], ['data.disposition', 300, 'int:-128:127'], ['data.rank', 5, 'int:-128:127'], ['ai_data.hello', 256, 'int:-32768:32767'],
      ['ai_data.fight', 90, 'int:-128:127'], ['data.gold', 300, 'int:0:4294967295'], ['name', 'Fargoth', 'str'], ['script', '', 'str']],
    WEAP: [['data.chop_min', 0, 'int:0:255'], ['data.chop_max', 0, 'int:0:255'], ['data.slash_min', 3, 'int:0:255'], ['data.slash_max', 5, 'int:0:255'], ['data.thrust_min', 1, 'int:0:255'], ['data.thrust_max', 4, 'int:0:255']],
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
  // The other NPC numbers are not confirmed clamps (r18): no range, no mark.
  for (const p of ['data.rank', 'data.disposition', 'ai_data.hello', 'ai_data.fight', 'data.gold']) {
    el = inp(p);
    t.ok(el.max === '' && el.min === '' && !el.classList.contains('bad') && !/Out of range/.test(el.title), p + ' has no range: ' + el.max);
  }
  t.ok(inp('name').maxLength === 31 && inp('script').maxLength === 31, 'NPC name and script hold 31');
  // Typing marks it as it goes, and clears it again.
  el = inp('data.level'); el.value = '65536'; el.dispatchEvent(new w.Event('input'));
  t.ok(el.classList.contains('bad'), 'typing 65536 marks it');
  el.value = '12'; el.dispatchEvent(new w.Event('input'));
  t.ok(!el.classList.contains('bad') && !/Out of range/.test(el.title), 'back in range clears it');
  t.ok(E.csRange('NPC_', 'data.strength', 'int:0:255')[1] === 255 && E.csRange('NPC_', 'data.luck', '')[0] === 0, 'the eight attributes are 0..255');
  t.ok(E.csRange('NPC_', 'data.rank', 'int:-128:127') === null, 'rank is not claimed');

  await open('WEAP');
  t.ok(inp('data.chop_min').min === '0' && inp('data.chop_max').min === '1' && inp('data.chop_max').classList.contains('bad') && !inp('data.chop_min').classList.contains('bad'), 'a damage minimum from 0, a maximum from 1 (0 is marked)');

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
