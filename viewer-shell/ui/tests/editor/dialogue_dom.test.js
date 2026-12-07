/* The Dialogue window's own lists (src/50_wg_editor_dialogue.js): the error line when the topics cannot be read, the
   kind tabs, the topics list with its "N more" row, a topic's responses (the Topic and the Journal shapes, the
   quest header, orphan, deleted and new marks, the long-text cut, the add buttons) and the error line of a topic that
   cannot be read, kept as golden files made on the string-built code (DOM API slice 54, DOM-API-PLAN.md); every topic
   id, speaker, text, plugin, quest and error shown as text whatever it holds; the wiring (a tab, a topic, a double
   click, Add, Copy, the drag). */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;
const tick = () => new Promise((r) => setTimeout(r, 0));

module.exports = async (t) => {
  let topics = [], topic = {}, fail = null;
  const p = page({ modules: EDITOR, links: { editRecord: 'r', editPending: 'pend', editTopics: 'topics', editTopic: 'topic' },
    html: '<div id="app"><div id="main"><div id="center"><div id="vpwrap"></div></div></div><div id="edDock"><div class="edHSplit"></div><div class="edStrip"></div></div></div>',
    engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => { if (fail && url === fail) throw new Error(fail === 'topics' ? E_TOPICS : E_TOPIC); return url === 'pend' ? [] : url === 'topics' ? topics : url === 'topic' ? topic : {}; } });
  const { w, d } = p;
  let E_TOPICS = 'no topics', E_TOPIC = 'no topic';
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  await E.enter();
  const tabs = () => d.getElementById('edDialTabs'), tl = () => d.getElementById('edDialTopics'), resp = () => d.getElementById('edDialResp');
  const reopen = async () => { if (E.dial) { E.dial.remove(); E.dial = null; } E.topicList = null; await E.showDialogue(); };

  // ---- the topics cannot be read
  fail = 'topics'; await reopen();
  golden('dlg_topics_error', G.sigOf(tl(), L));
  for (const h of H.HOSTILE) { E_TOPICS = h.text; await reopen(); H.inert(t, 'topics error, ' + h.id, tl(), [h.text]); }
  fail = null; E_TOPICS = 'no topics';

  // ---- the tabs and the list
  const tp = (id, type, plugins) => ({ id, type, plugins: plugins || ['Morrowind.esm'] });
  topics = [tp('Rumors', 'Topic', ['Morrowind.esm', 'Mod.esp']), tp('Latest', 'Topic'), tp('Greeting 0', 'Greeting'), tp('A1_Quest', 'Journal'), tp('Voice', 'Voice', [])];
  await reopen();
  golden('dlg_tabs', G.sigOf(tabs(), L));
  golden('dlg_topics', G.sigOf(tl(), L));
  t.ok([...tabs().querySelectorAll('button')].map((b) => b.dataset.kind + (b.classList.contains('on') ? '*' : '')).join() === 'Topic*,Greeting,Journal,Voice', 'a tab per kind, Topic first');
  const tab = tabs().querySelector('[data-kind="Greeting"]'); if (tab) tab.onclick();
  t.ok(E.dialKind === 'Greeting' && tabs().querySelector('.on').dataset.kind === 'Greeting' && tl().querySelectorAll('tr').length === 1, 'a tab chooses its kind');
  topics = [tp('X', '')]; await reopen(); golden('dlg_tabs_unnamed', G.sigOf(tabs(), L));
  topics = Array.from({ length: 700 }, (_, i) => tp('T' + i, 'Topic')); await reopen();
  golden('dlg_topics_more', G.sigOf(tl().lastElementChild || tl(), L));
  t.ok(tl().querySelectorAll('tr[data-topic]').length === E.limit('topics') && !!tl().querySelector('[data-more]'), 'a capped list has its more row');
  d.getElementById('edDialFilter').value = 'T69'; E.drawTopics(); t.ok(tl().querySelectorAll('tr').length === 11 && !tl().querySelector('.edMore'), 'the filter narrows it');
  d.getElementById('edDialFilter').value = ''; E.drawTopics(); E.resetLimit && E.resetLimit('topics');
  for (const h of H.HOSTILE) { topics = [tp(h.text, h.text, [h.text, h.text + '2'])]; await reopen(); H.inert(t, 'topics, ' + h.id, tl(), [h.text]); H.inert(t, 'tabs, ' + h.id, tabs(), [h.text]); }
  topics = H.HOSTILE.map((h, i) => tp(h.text, i % 2 ? 'Topic' : h.text, [h.text, X(i + 1)])); await reopen();
  golden('dlg_topics_hostile', G.sigOf(tl(), L)); golden('dlg_tabs_hostile', G.sigOf(tabs(), L));
  topics = [tp('Rumors', 'Topic')]; await reopen();

  // ---- a topic's responses
  const R = (o) => Object.assign({ id: 'r1', text: 'Hello there.', speaker: 'Fargoth', plugins: ['Morrowind.esm'], winner: 'Morrowind.esm' }, o);
  const open = async (tt, kind) => { topic = tt; const r = await E.openTopic(tt.id); return resp(); };
  golden('dlg_topic', G.sigOf(await open({ id: 'Rumors', type: 'Topic', responses: [R({}), R({ id: 'r2', text: 'x'.repeat(120), speaker: '', orphan: true, plugins: ['M.esm', 'Mod.esp'], winner: 'Mod.esp' }),
    R({ id: 'r3', deleted: true, text: 'Gone.' }), R({ id: 'r4', new: true, plugins: ['(this patch)'], winner: '(this patch)', text: 'Made here.' })] }), L));
  golden('dlg_topic_empty', G.sigOf(await open({ id: 'Empty', type: 'Topic', responses: [] }), L));
  golden('dlg_journal', G.sigOf(await open({ id: 'A1', type: 'Journal', responses: [R({ id: 'j2', disposition: 20, text: 'Stage 20', quest: 'Finished' }), R({ id: 'j0', disposition: 0, text: 'The quest', quest: 'Name' }), R({ id: 'j1', disposition: 10, text: 'Stage 10', quest: 'Restart' }), R({ id: 'j3', text: 'No index', speaker: 'Z' })] }), L));
  golden('dlg_journal_noname', G.sigOf(await open({ id: 'A2', type: 'Journal', responses: [R({ id: 'j1', disposition: 10, text: 'Stage 10' })] }), L));
  const calls = [];
  E.addResponse = (...a) => calls.push('add:' + a.join('/')); E.copyTopic = (id) => calls.push('copy:' + id); E.openRecord = (...a) => calls.push('open:' + a.join('/'));
  await open({ id: 'Rumors', type: 'Topic', responses: [R({}), R({ id: 'r2', plugins: ['M.esm', 'Mod.esp'], winner: 'Mod.esp' }), R({ id: 'r3', plugins: ['(this patch)'], winner: '(this patch)' })] });
  const go = (el, ...a) => { if (el && (el.onclick || el.ondblclick)) (el.onclick || el.ondblclick)(...a); };
  go(resp().querySelector('#edRespTop')); go(resp().querySelector('[data-after="r2"]'), { stopPropagation() { } }); go(resp().querySelector('#edTopicCopy'));
  const trs = resp().querySelectorAll('tr[data-r]'); if (trs[1]) trs[1].ondblclick(); if (trs[2]) trs[2].ondblclick();
  t.ok(calls.join() === 'add:Rumors/,add:Rumors/r2,copy:Rumors,open:INFO/r2/M.esm,Mod.esp,open:INFO/r3/' && /Drag to move it/.test((resp().querySelector('tr[data-r]') || {}).title || ''), 'Add, Copy, a double click, the drag hint');
  topic = {}; E_TOPIC = 'no topic'; fail = 'topic'; await E.openTopic('Rumors'); golden('dlg_topic_error', G.sigOf(resp(), L));
  for (const h of H.HOSTILE) { E_TOPIC = h.text; await E.openTopic('Rumors'); H.inert(t, 'topic error, ' + h.id, resp(), [h.text]); }
  fail = null;
  for (const h of H.HOSTILE) {
    const tt = { id: h.text, type: 'Topic', responses: [R({ id: h.text, text: h.text, speaker: h.text, plugins: [h.text, h.text + '2'], winner: h.text, orphan: true })] };
    H.inert(t, 'responses, ' + h.id, await open(tt), [h.text]);
    H.inert(t, 'journal, ' + h.id, await open({ id: h.text, type: 'Journal', responses: [R({ id: h.text, text: h.text, quest: 'Name', disposition: 1, plugins: [h.text], winner: h.text }), R({ id: h.text + 'b', text: h.text, quest: 'Finished', disposition: 2 })] }), [h.text]);
  }
  golden('dlg_topic_hostile', G.sigOf(await open({ id: X(0), type: 'Topic', responses: H.HOSTILE.map((h, i) => R({ id: h.text, text: h.text, speaker: X(i + 1), plugins: [h.text, X(i + 2)], winner: X(i + 3), orphan: i % 3 === 0, deleted: i % 4 === 1, new: i % 5 === 2 })) }), L));
  golden('dlg_journal_hostile', G.sigOf(await open({ id: X(0), type: 'Journal', responses: H.HOSTILE.map((h, i) => R({ id: h.text, text: h.text, speaker: X(i + 1), disposition: i, quest: ['Name', 'Finished', 'Restart', null, 'Other'][i % 5], plugins: [h.text], winner: X(i + 2) })) }), L));
  await tick();
};
