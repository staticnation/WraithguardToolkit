/* The Construction Set's reports in the Editor (src/50_wg_editor_reports.js): the menu, a report's rows as text, sorting by a
   column, and where a double click goes. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const asked = [], went = [];
  const ROWS = {
    exterior_doors: [{ cell: '2,3', name: 'Balmora', id: 'ex_door', key: 'a.esp:12', pos: [1, 2, 3] }, { cell: '-1,0', name: 'Ald', id: '<b>door</b>', key: 'a.esp:3', pos: [4, 5, 6] }],
    north_marker: [{ cell: 'int:A Shack', name: 'A Shack' }],
    dialogue_names: [{ id: 'rat', what: 'CREA MISC' }],
    bad_land: [],
  };
  const { w, d } = page({ modules: EDITOR.concat('src/50_wg_editor_reports.js'), links: { editPending: 'pend' }, answer: () => [],
    engine: (c, a) => { if (c === 'editor_report') { asked.push(a.kind); return ROWS[a.kind] || {}; } return c === 'editor_tags' ? [] : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : c === 'editor_records' ? { plugins: [], rows: [] } : {}; } });
  const E = w.WgEditor;
  E.goToRef = (cell, x) => went.push(['ref', cell, x[0], ...x[3]].join(' '));
  E.openRecord = (tag, id) => went.push(['record', tag, id].join(' '));
  w.WgNav = { go: (s) => went.push(s) };
  E.reportMenu({ x: 10, y: 10 });
  const items = [...d.querySelectorAll('.edFlyRoot .it')];
  t.ok(items.length === 5, 'five reports in the menu: ' + items.length);

  await E.showReport('exterior_doors');
  const body = d.getElementById('edRepBody'), trs = () => [...body.querySelectorAll('tbody tr')];
  t.ok(asked[0] === 'exterior_doors' && trs().length === 2 && trs()[0].cells.length === 4, 'the doors, four columns');
  t.ok(!body.querySelector('td b') && trs()[1].textContent.includes('<b>door</b>'), 'a name is text, never markup');
  body.querySelector('th').click();
  t.ok(trs()[0].cells[0].textContent === 'Ald', 'sorted by cell');
  body.querySelector('th').click();
  t.ok(trs()[0].cells[0].textContent === 'Balmora', 'and the other way');
  trs()[0].ondblclick();
  await E.showReport('north_marker'); trs()[0].ondblclick();
  await E.showReport('dialogue_names'); trs()[0].ondblclick();
  t.ok(JSON.stringify(went) === '["ref 2,3 a.esp:12 1 2 3","int:A Shack","record CREA rat"]', 'a double click goes there: ' + JSON.stringify(went));
  await E.showReport('bad_land');
  t.ok(!body.querySelector('table') && body.textContent.includes('0 rows'), 'none: said so');
  await E.showReport('interior_doors');
  t.ok(body.textContent.includes('did not read') || body.textContent.includes('not editor_report'), 'an answer that is no report is said: ' + body.textContent);
};
