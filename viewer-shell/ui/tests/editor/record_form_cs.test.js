/* The record form where the Construction Set and the game decide (cs-ghidra/archive/r18.md 3, cs-ghidra/archive/r19.md 1):
   a weapon's damage boxes move together (a minimum typed above the maximum raises it, a maximum
   typed below the minimum lowers the minimum), and an icon the game would not find is drawn as
   `Icons\Default Icon.tga`. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const dmg = { 'data.chop_min': 2, 'data.chop_max': 5, 'data.slash_min': 1, 'data.slash_max': 8, 'data.thrust_min': 0, 'data.thrust_max': 3 };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set' },
    engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url, b) => url === 'pend' ? [] : (url === 'r' || url === 'set')
      ? { tag: 'WEAP', id: 'x', type: 'Weapon', winner: 'M.esm', plugins: ['M.esm'], whole: false, new: false,
          fields: [...Object.entries(dmg).map(([path, value]) => ({ path, value, kind: 'int:0:255', editable: true, options: [] })),
            { path: 'icon', value: 'w\\missing.tga', kind: 'str', editable: true, options: [] }] } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor, Fm = w.WgForms;
  w.localStorage.clear();
  await E.enter();

  // The rule on its own.
  const c = (a, b, e) => JSON.stringify(Fm.coupleDamage(a, b, e));
  t.ok(c(9, 5, 'min') === '{"min":9,"max":9}', 'a minimum above the maximum raises the maximum: ' + c(9, 5, 'min'));
  t.ok(c(7, 3, 'max') === '{"min":3,"max":3}', 'a maximum below the minimum lowers the minimum: ' + c(7, 3, 'max'));
  t.ok(c(2, 5, 'min') === '{"min":2,"max":5}' && c(5, 5, 'max') === '{"min":5,"max":5}', 'a pair in order is left alone');
  t.ok(c(0, 0, 'min') === '{"min":0,"max":1}', 'a maximum is at least 1: ' + c(0, 0, 'min'));

  // Typed into the form.
  await E.openRecord('WEAP', 'x', ['M.esm']); await p.wait(20);
  const inp = (path) => d.querySelector('#edDlgBody .edFMain [data-path="' + path + '"]');
  const sets = () => p.posts.filter((x) => x[0] === 'set').map((x) => x[1].path + '=' + x[1].value);
  p.posts.length = 0;
  inp('data.chop_min').value = '9'; inp('data.chop_min').dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().includes('data.chop_min=9') && sets().includes('data.chop_max=9'), 'min 9 over max 5 sends both: ' + sets());
  p.posts.length = 0;
  await E.openRecord('WEAP', 'x', ['M.esm']); await p.wait(20);
  inp('data.chop_max').value = '0'; inp('data.chop_max').dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().includes('data.chop_max=0') && sets().includes('data.chop_min=1'), 'max typed 0 over min 2: the minimum comes down to 1 (the maximum is only marked): ' + sets());
  p.posts.length = 0;
  await E.openRecord('WEAP', 'x', ['M.esm']); await p.wait(20);
  inp('data.slash_max').value = '0'; inp('data.slash_max').dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().length === 1 && sets()[0] === 'data.slash_max=0', 'max typed 0 with min 1: already in order once the maximum is 1: ' + sets());
  p.posts.length = 0;
  await E.openRecord('WEAP', 'x', ['M.esm']); await p.wait(20);
  inp('data.thrust_min').value = '2'; inp('data.thrust_min').dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().length === 1 && sets()[0] === 'data.thrust_min=2', 'a pair left in order sends only the box typed in: ' + sets());

  // The icon: the file, else the default.
  const asked = [];
  const img = d.createElement('img');
  w.eval(`var loadTexture=async f=>{ (window.__asked=window.__asked||[]).push(f); return f==='icons\\\\Default Icon.tga'? {thumb:'data:default'} : f==='icons\\\\have.tga'? {thumb:'data:have'} : null; };`);
  await Fm.showIcon(img, 'have.tga');
  t.ok(img.getAttribute('src') === 'data:have', 'a found icon is drawn');
  await Fm.showIcon(img, 'nothere.tga');
  t.ok(img.getAttribute('src') === 'data:default', 'a missing one is the Default Icon');
  img.removeAttribute('src');
  await Fm.showIcon(img, '');
  t.ok(img.getAttribute('src') === 'data:default', 'and so is an empty name');
  w.eval(`loadTexture=async f=>{ throw new Error('x'); };`);
  img.removeAttribute('src');
  await Fm.showIcon(img, 'a.tga');
  t.ok(!img.getAttribute('src'), 'nothing loads: the picture stays blank');
};
