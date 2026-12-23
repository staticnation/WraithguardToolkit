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
  const item = (m, label) => [...m.querySelectorAll('.it')].find(i => i.querySelector('.lb').textContent === label);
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
};
