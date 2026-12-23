/* The Object Window's File menu (50_wg_editor_tables.js): the Construction Set's text tables written to the file
   or the folder chosen (`editTableExport`), the engine and its dialogs stood in for. */
'use strict';
const { page } = require('./harness');

const LINKS = { editRecord: 1, editTableExport: 1, editTablePreview: 1, editTableImport: 1 };

async function setup(answers = {}) {
  const calls = [], picks = [], asks = [];
  const p = page({
    modules: ['src/50_wg_editor.js', 'src/50_wg_editor_tables.js', 'src/51_wg_editor_ui.js'],
    html: '<div id="at"></div>',
    engine: () => null, answer: () => ({}),
  });
  const { w } = p, E = w.WgEditor;
  E.links = () => LINKS;
  E.refreshPending = async () => { calls.push(['refresh']); return []; };
  E.ask = async (link, body) => { calls.push([link, body]); const a = answers[link]; if (a instanceof Error) throw a; return typeof a === 'function' ? a(body) : a; };
  w.Engine.pick = async (kind, opts) => { picks.push([kind, opts]); return answers.pick; };
  w.wgConfirm = async m => { asks.push(m); return answers.yes !== false; };
  const menu = () => { E.fileMenu(w.document.getElementById('at')); return w.document.querySelector('.edFlyRoot'); };
  const item = (m, label) => [...m.querySelectorAll('.it')].filter(i => i.querySelector('.lb').textContent === label).pop();   // Export's, below Import's
  return Object.assign(p, { E, calls, picks, asks, menu, item });
}

module.exports = async t => {
  { // one table goes to the file chosen, under the Construction Set's name
    const r = await setup({ pick: 'C:/t/creature.txt', editTableExport: { files: [{ table: 'creatures', label: 'Creatures', path: 'C:/t/creature.txt', rows: 3 }], notes: [] } });
    const m = r.menu();
    t.ok(r.item(m, 'Export Data') && r.item(m, 'Weapons…') && r.item(m, 'BirthSign & Region Text…'), 'the menu lists the tables');
    r.item(m, 'Creatures…').click();
    await new Promise(f => setTimeout(f, 0));
    t.ok(r.picks[0][0] === 'save' && r.picks[0][1].defaultPath === 'creature.txt', 'asks where: ' + JSON.stringify(r.picks));
    t.ok(JSON.stringify(r.calls) === JSON.stringify([['editTableExport', { table: 'creatures', path: 'C:/t/creature.txt', new: false }]]), JSON.stringify(r.calls));
    t.ok(r.toasts.some(x => /3 rows written to C:\/t\/creature.txt/.test(x)), JSON.stringify(r.toasts));
  }
  { // every table asks for a folder, then before writing over
    const r = await setup({ pick: 'C:/t', editTableExport: { files: [{ rows: 1 }, { rows: 2 }], notes: ['x'] } });
    r.item(r.menu(), 'Only new and changed records').click();
    r.item(r.menu(), 'Export All Data…').click();
    await new Promise(f => setTimeout(f, 0));
    t.ok(r.picks[0][1].directory === true && /28 text files into C:\/t.*new armor/.test(r.asks[0]), r.asks[0]);
    t.ok(JSON.stringify(r.calls) === JSON.stringify([['editTableExport', { folder: 'C:/t', new: true }]]), JSON.stringify(r.calls));
  }
  { // nothing is written when the dialog or the question is turned down
    let r = await setup({ pick: null });
    await r.E.exportTable('armor', 'Armor', 'armor.txt'); await r.E.exportTables();
    t.ok(!r.calls.length, 'no file chosen');
    r = await setup({ pick: 'C:/t', yes: false });
    await r.E.exportTables();
    t.ok(!r.calls.length, 'not over the files there');
  }
  { // without the Editor open the menu says why
    const r = await setup({});
    r.E.links = () => ({});
    const it = r.item(r.menu(), 'Export Data');
    t.ok(it.className.includes('off') && /Needs the Editor/.test(it.title), it.className);
  }

  const PLAN = { table: 'armor', label: 'Armor', rows: 4, records: 1, fields: 1, problemCount: 2, stamp: 'ab',
    changes: [['ARMO', 'helm <b>', 'Weight', '3.00', '<img src=x>']], problems: [[2, 'nothing', 'the load order has no Armor with this ID'], [3, 'helm', 'Value: "x" is not a whole number']] };
  const tick = () => new Promise(f => setTimeout(f, 0));
  { // what a file would change is shown first, as text, and nothing is asked to change
    const r = await setup({ pick: 'C:/t/armor.txt', editTablePreview: PLAN, editTableImport: Object.assign({}, PLAN, { applied: 1 }) });
    const m = r.menu(), lists = [...m.querySelectorAll('.it')].filter(i => i.querySelector('.lb').textContent === 'Armor…');
    t.ok(lists.length === 2, 'Armor under Import and Export');
    lists[0].click(); await tick();
    const d = r.E.tableEl;
    t.ok(!d.hidden && r.picks[0][0] === 'open' && JSON.stringify(r.calls) === JSON.stringify([['editTablePreview', { path: 'C:/t/armor.txt', table: 'armor' }]]), JSON.stringify(r.calls));
    t.ok(/4 rows read: 1 field of 1 record would change, 2 things in it cannot be used/.test(d.textContent), d.textContent);
    t.ok(!d.querySelector('img') && !d.querySelector('td b') && /<img src=x>/.test(d.querySelector('#edTableChanges').textContent), 'values are text');
    t.ok(/Row 2nothingthe load order has no Armor/.test(d.querySelector('#edTableProblems').textContent), d.querySelector('#edTableProblems').textContent);
    // Import: the file as it was shown, then the pending list read again.
    d.querySelector('#edTableGo').click(); await tick(); await tick();
    t.ok(JSON.stringify(r.calls.slice(1)) === JSON.stringify([['editTableImport', { stamp: 'ab', path: 'C:/t/armor.txt', table: 'armor' }], ['refresh']]), JSON.stringify(r.calls));
    t.ok(d.hidden && r.toasts.some(x => /1 record changed from the table/.test(x)), JSON.stringify(r.toasts));
  }
  { // nothing to change: no Import button; a file changed since: said, and the window stays
    let r = await setup({ pick: 'a.txt', editTablePreview: Object.assign({}, PLAN, { fields: 0, records: 0, changes: [], problemCount: 0, problems: [] }) });
    await r.E.importTable('', '');
    t.ok(!('table' in r.calls[0][1]) && /nothing would change/.test(r.E.tableEl.textContent) && !r.E.tableEl.querySelector('#edTableGo'), r.E.tableEl.textContent);
    r = await setup({ pick: 'a.txt', editTablePreview: PLAN, editTableImport: new Error('the file has changed since it was read: open it again') });
    await r.E.importTable('armor', 'Armor');
    r.E.tableEl.querySelector('#edTableGo').click(); await tick();
    t.ok(!r.E.tableEl.hidden && !r.E.tableEl.querySelector('#edTableGo').disabled && r.toasts.some(x => /has changed since/.test(x)), JSON.stringify(r.toasts));
  }
};
