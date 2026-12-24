/* Play's journal (src/95_wg_play_books.js, duet plan 07; cs-ghidra/archive/r14.md 4, cs-ghidra/archive/r52_dialogue.md 3): a script's Journal writes the
   index's entry once, the first of a duplicated index in the engine's order, with the day it was written; SetJournalIndex
   writes none; an index the topic lacks writes nothing; quests raised before entries were kept show undated; the Journal key
   opens and closes it; the topic list (answers heard, with who said them) and the quest list (by QSTN name, Active or All). */
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const QUESTS = {
  ms_test: { quest: 'ms_test', name: 'The Test', entries: [
    { info: 'n', index: 0, text: 'The Test', name: true, finished: false, restart: false },
    { info: 'b', index: 10, text: 'Second of ten, first in the chain.', name: false, finished: false, restart: false },
    { info: 'a', index: 10, text: 'First of ten in the file.', name: false, finished: false, restart: false },
    { info: 'c', index: 20, text: 'Twenty, %PCName, at %Cell.', name: false, finished: true, restart: false }] },
  old_q: { quest: 'old_q', name: 'Old', entries: [{ info: 'o1', index: 30, text: 'From before.', name: false, finished: false, restart: false }] },
};

module.exports = async (t) => {
  const dom = new JSDOM('<!doctype html><body><div id="vpwrap"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
  const w = dom.window, d = w.document, J = JSON.stringify;
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  const asked = [];
  w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
  w.eval(require('./harness').source('src/04_dom.js'));
  w.__quests = QUESTS; w.__asked = asked;
  w.eval(`var App={_scene:null, R:null}; var VFS={read:async()=>null};
    var Engine={call:async(c, a)=>{ if(c==='play_journal'){ __asked.push(a.quest); return JSON.stringify(__quests[a.quest]||{quest:a.quest, name:'', entries:[]}); } if(c==='play_data') return JSON.stringify({items:{}, gmst:{smonthlastseed:'Last Seed', sday:'Day'}}); return {}; }};`);
  w.eval(src('73_wg_scripts.js'));
  for (const f of ['95_wg_play_look.js', '95_wg_play_menus.js', '95_wg_play_rest.js', '95_wg_play_books.js']) w.eval(src(f));
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const S = w.WgScripts, B = w.WgPlayBooks, M = w.WgMenus;
  S.drawState = () => {}; S.drawLog = () => {};
  w.WgPlay = { on: true, session: { started: true }, say() {}, syncLook() {}, actionsFor: code => (code === 'KeyJ' ? ['journal'] : []) };
  w.WgTalk = { open: false, CMDS: {}, fill: x => String(x).replace(/%PCName/gi, 'Ilen') };
  await M.load();
  const tick = () => new Promise(r => setTimeout(r, 30));
  const run = (line) => S.call(S.parse('begin x\n' + line + '\nend').body[0], { run: { script: 'x', locals: new Map() }, self: null });
  S.state.day = 16; S.state.month = 7; S.state.year = 427;
  S.state.globals.set('dayspassed', { kind: 's', v: 3 });

  // ---- Journal: the first of the index in the engine's order, once, dated
  run('Journal "MS_Test" 10');
  await tick();
  let E = S.state.entries;
  t.ok(S.state.journal.get('ms_test') === 10, 'the index is raised');
  t.ok(E.length === 1 && E[0].info === 'b' && E[0].topic === 'ms_test', 'the first entry of a duplicated index in the topic\'s order wins: ' + J(E));
  t.ok(E[0].day === 16 && E[0].month === 7 && E[0].year === 427 && E[0].passed === 3, 'with the day it was written: ' + J(E[0]));
  run('Journal "MS_Test" 10');
  await tick();
  t.ok(S.state.entries.length === 1, 'an entry already written is not written again');
  run('SetJournalIndex "MS_Test" 20');
  await tick();
  t.ok(S.state.journal.get('ms_test') === 20 && S.state.entries.length === 1, 'SetJournalIndex writes no entry');
  S.state.day = 17;
  run('Journal "MS_Test" 20');
  await tick();
  E = S.state.entries;
  t.ok(E.length === 2 && E[1].info === 'c' && E[1].text === 'Twenty, Ilen, at %Cell.', 'Journal writes it, its macros filled where Play can: ' + J(E[1]));
  run('Journal "MS_Test" 15');
  await tick();
  t.ok(S.state.entries.length === 2 && S.state.journal.get('ms_test') === 20, 'an index the topic lacks writes nothing, and Journal never lowers the index');
  t.ok(J(asked) === '["ms_test"]', 'the quest\'s entries are read once: ' + J(asked));

  // ---- the window: undated quests first, then the entries by day; the Journal key opens and closes it
  S.state.journal.set('old_q', 30);
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
  await tick();
  const dlg = d.querySelector('[data-dlg="MenuJournal"]');
  t.ok(dlg && B.cur && B.cur.journal && M.holds(), 'the Journal key opens the journal and the world holds');
  const rows = dlg ? [...dlg.querySelectorAll('.bk-entry')].map(e => [e.dataset.q, (e.querySelector('.bk-date') || {}).textContent || '', e.querySelector('.bk-etext').textContent]) : [];
  t.ok(J(rows) === J([['old_q', '', 'From before.'], ['ms_test', '16 Last Seed (Day 3)', 'Second of ten, first in the chain.'], ['ms_test', '17 Last Seed (Day 3)', 'Twenty, Ilen, at %Cell.']]),
    'an older quest without a date first, then each entry under its day: ' + J(rows));
  t.ok(dlg && !dlg.querySelector('[data-el="MenuBook_button_take"]') && dlg.querySelector('[data-el="MenuJournal_text"]'), 'no Take in the journal');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
  t.ok(!B.cur && !d.querySelector('[data-dlg="MenuJournal"]') && !M.holds(), 'the key again closes it');
  w.WgTalk.open = true;
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
  await tick();
  t.ok(!B.cur, 'not over a conversation');
  w.WgTalk.open = false;

  // ---- topics heard and quests
  B.heard('Morag Tong', 'Fargoth', 'They are assassins.');
  B.heard('morag tong', 'Fargoth', 'They are assassins.');
  B.heard('Balmora', 'Hrisskar', 'A town.');
  t.ok(S.state.heard.length === 2 && J(B.topics()) === '["Balmora","Morag Tong"]', 'an answer heard twice is kept once; topics by name: ' + J(B.topics()));
  await B.journal();
  let jd = d.querySelector('[data-dlg="MenuJournal"]');
  const mark = () => d.querySelector('[data-dlg="MenuJournal"] [data-el="MenuJournal_bookmark"]');
  t.ok(mark().hidden, 'the bookmark is away until Options');
  jd.querySelector('[data-el="MenuJournal_take"]').click();
  t.ok(!mark().hidden && mark().querySelector('[data-topic]'), 'Options opens it on the topics');
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  jd.querySelector('[data-el="MenuJournal_button_bookmark_topics"]').click();
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  const listed = [...jd.querySelectorAll('[data-el="MenuJournal_topics_list"] a')].map(a => a.textContent);
  t.ok(J(listed) === '["Balmora","Morag Tong"]', 'the topic list: ' + J(listed));
  t.ok(J([...jd.querySelectorAll('[data-el="MenuJournal_topics_index_1"] a')].map(a => a.textContent)) === '["B","M"]', 'the letters');
  jd.querySelector('[data-topic="Morag Tong"]').click();
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  t.ok(/Fargoth: They are assassins\./.test(jd.querySelector('[data-el="MenuJournal_text"]').textContent), 'a topic\'s page: who said what');
  jd.querySelector('[data-el="MenuJournal_button_bookmark_quests"]').click();
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  const active = [...jd.querySelectorAll('[data-quest]')].map(a => a.dataset.quest);
  t.ok(J(active) === '["Old"]', 'Active leaves out a finished quest (QSTF): ' + J(active));
  jd.querySelector('[data-el="MenuJournal_button_bookmark_quests_all"]').click();
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  const all = [...jd.querySelectorAll('[data-quest]')].map(a => a.dataset.quest);
  t.ok(J(all) === '["Old","The Test"]', 'All lists every quest by its QSTN name: ' + J(all));
  jd.querySelector('[data-quest="The Test"]').click();
  jd = d.querySelector('[data-dlg="MenuJournal"]');
  t.ok(J([...jd.querySelectorAll('.bk-entry')].map(e => e.dataset.q)) === '["ms_test","ms_test"]', 'a quest\'s pages hold its entries alone');
  t.ok(mark().hidden, 'a quest chosen puts the bookmark away');
  jd.querySelector('[data-el="MenuBook_button_close"]').click();
  t.ok(B.cur && !B.cur.view.quest, 'Close goes back to the journal');
  d.querySelector('[data-dlg="MenuJournal"] [data-el="MenuBook_button_close"]').click();
  t.ok(!B.cur, 'and then closes it');
  t.ok(B.passed({ state: { globals: new w.Map() } }) === 1 && B.passed({ state: { globals: new w.Map([['dayspassed', { v: 0 }]]) } }) === 0, 'the first day is 1 with no DaysPassed, else what the last plugin says');
  B.close();
};
