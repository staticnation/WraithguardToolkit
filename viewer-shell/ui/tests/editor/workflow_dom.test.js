/* The workflow panels' markup (src/56_wg_workflow.js): the conditions box, "who can say this", the
   leveled-list roll, Script Edit's completion popup, "scripts naming the word" and Search
   everything, kept as golden files made on the string-built code (DOM API slice, DOM-API-PLAN.md);
   and every string from data (ids, names, words, lines, error messages) shown as text. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { who: null, roll: null, sr: null, sa: null, fail: null, fc: null };   // what each link answers; `fail` a message to throw
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editFilterChoices: 'fc', editWhoCanSay: 'who', editLeveledRoll: 'roll', editScriptWords: 'sw',
      editScriptRefs: 'sr', editSearchAll: 'sa', editScript: 'scr', editSet: 'set', editPending: 'pend' },
    engine: (c, a) => c === 'editor_tags' ? [['MISC', 1], ['SCPT', 1]]
      : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url, b) => {
      if (A.fail && ['who', 'roll', 'sa'].includes(url)) throw new Error(A.fail);
      if (url === 'pend') return [];
      if (url === 'fc') return A.fc;
      if (url === 'who') return A.who;
      if (url === 'roll') return A.roll;
      if (url === 'sw') return { functions: [], keywords: [], globals: [] };
      if (url === 'sr') return A.sr;
      if (url === 'sa') return A.sa;
      if (url === 'scr') return { id: b.id, text: 'begin x\nend\n', findings: [], listing: '', compiled: false, compile: { ok: true, bytes: 0, messages: [] }, queued: false };
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor, F = w.WgFlow;
  w.localStorage.clear();
  await E.enter();
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const hostile = H.HOSTILE.map((h) => h.text);
  const holder = () => { const b = d.createElement('div'); d.body.appendChild(b); return b; };

  // ---- the conditions box ------------------------------------------------------------------------
  F._choices = { types: ['None', 'Function', 'NotRace', 'Item'], functions: ['PcLevel', 'Reputation'], comparisons: ['Equal', 'Greater'] };
  const condsOf = async (rows, who) => {
    const body = holder(); const has = F.has;
    F.has = (l) => l === 'editWhoCanSay' ? !!who : has.call(F, l);
    await F.conditions(E, body, { tag: 'INFO', id: 'resp_1', fields: [{ path: 'filters', value: rows }] });
    F.has = has;
    return body.querySelector('.edConds');
  };
  const row = (o) => Object.assign({ index: 0, filter_type: 'NotRace', function: 'PcLevel', comparison: 'Equal', id: 'Khajiit', value: { type: 'Integer', data: 0 } }, o);
  let box = await condsOf([], true);
  t.ok(box.open, 'the box starts open');
  golden('workflow_conds_empty', G.sigOf(box, L));
  box = await condsOf([row({}), row({ filter_type: 'Function', function: 'Reputation', comparison: 'Greater', value: { type: 'Float', data: 2.5 } }),
    row({ filter_type: 'Item', id: '', value: 7 }), row({ filter_type: undefined, comparison: undefined, id: null, value: null })], false);
  golden('workflow_conds_rows', G.sigOf(box, L));
  t.ok(box.open && box.querySelectorAll('.edCond').length === 4 && !box.querySelector('#edWho') && box.querySelector('#edCondAdd').disabled === false, 'four rows, no Who button, Add open');
  t.ok(box.querySelector('[data-i="1"] [data-k="function"]').value === 'Reputation' && box.querySelector('[data-i="0"] [data-k="id"]').value === 'Khajiit', 'selected and typed values');
  box = await condsOf([0, 1, 2, 3, 4, 5].map((i) => row({ index: i })), true);
  golden('workflow_conds_full', G.sigOf(box, L));
  t.ok(box.querySelector('#edCondAdd').disabled && box.querySelector('#edCondAdd').title === 'A response has six conditions at most' && box.querySelector('#edWho'), 'six: Add is disabled, Who is there');
  // Wiring after the swap: delete a row, add one, change a type (redraws).
  box.querySelector('[data-del="0"]').onclick();
  t.ok(box.querySelectorAll('.edCond').length === 5 && /Conditions \(5\)/.test(box.textContent), 'a condition taken out');
  box.querySelector('#edCondAdd').onclick();
  t.ok(box.querySelectorAll('.edCond').length === 6 && box.querySelector('#edCondAdd').disabled, 'one added');
  const ft = box.querySelector('[data-i="0"] [data-k="filter_type"]'); ft.value = 'Function'; ft.onchange();
  t.ok(box.querySelector('[data-i="0"] [data-k="function"]'), 'a type changed redraws the row');
  // Hostile: ids in the inputs, names in the options, as text.
  F._choices = { types: ['None', ...hostile], functions: hostile, comparisons: hostile };
  box = await condsOf(hostile.map((x, i) => row({ index: i, filter_type: i % 2 ? 'Function' : x, function: x, comparison: x, id: x, value: { type: 'Integer', data: i } })), true);
  H.inert(t, 'conditions', box, hostile);
  t.ok(box.querySelector('[data-k="id"]').value === hostile[0], 'an id held whole in its field');
  golden('workflow_conds_hostile', G.sigOf(box, L));
  F._choices = { types: ['None', 'Function', 'NotRace', 'Item'], functions: ['PcLevel', 'Reputation'], comparisons: ['Equal', 'Greater'] };

  // ---- who can say this --------------------------------------------------------------------------
  const out = holder();
  const who = async (r) => { A.who = r; A.fail = null; await F.whoCanSay(out, 'resp_1'); return G.sigOf(out, L); };
  golden('workflow_who_one', await who({ npcs: [{ id: 'fargoth', name: 'Fargoth' }], count: 1, capped: false, unchecked: ['Journal MS_Q'] }));
  golden('workflow_who_many', await who({ npcs: [{ id: 'a_1', name: '' }, { id: 'b_2', name: 'Bee' }, { id: 'c_3' }], count: 300, capped: true, unchecked: ['Dead x', 'Item y'] }));
  golden('workflow_who_none', await who({ npcs: [], count: 0, capped: false, unchecked: [] }));
  await who({ npcs: [{ id: 'fargoth', name: 'Fargoth' }], count: 1, capped: false, unchecked: [] });
  const shown = []; E.showEntry = (tag, id) => shown.push([tag, id]);
  out.querySelector('[data-npc]').onclick({ preventDefault() { } });
  t.ok(JSON.stringify(shown) === '[["NPC_","fargoth"]]', 'a name opens its record: ' + JSON.stringify(shown));
  await who({ npcs: hostile.map((x) => ({ id: x, name: x })), count: 10, capped: false, unchecked: hostile });
  H.inert(t, 'who', out, hostile);
  t.ok([...out.querySelectorAll('[data-npc]')].every((a, i) => a.dataset.npc === hostile[i] && a.title === 'Open ' + hostile[i]), 'ids held whole in the data and title');
  golden('workflow_who_hostile', G.sigOf(out, L));
  for (const h of H.HOSTILE) {
    A.fail = h.text; const r = await F.whoCanSay(out, 'resp_1');
    t.ok(r === null && out.querySelector('.hint.edBad'), 'who, ' + h.id + ': the error hint');
    H.inert(t, 'who error, ' + h.id, out, [h.text]);
  }
  golden('workflow_who_error', G.sigOf(out, L));
  A.fail = null;

  // ---- the leveled list rolled -------------------------------------------------------------------
  const rollBody = holder();
  F._rollLv = 0;
  F.rollBox(E, rollBody, { tag: 'LEVI', id: 'l_gold' });
  golden('workflow_roll_box', G.sigOf(rollBody.querySelector('.edRoll'), L));
  const rout = rollBody.querySelector('#edRollOut');
  const roll = async (r, lv) => { A.roll = r; A.fail = null; if (lv) rollBody.querySelector('#edRollLv').value = lv; await rollBody.querySelector('#edRollGo').onclick(); await p.wait(5); return G.sigOf(rout, L); };
  golden('workflow_roll_mixed', await roll({ level: 7, outcomes: [{ id: 'gold_001', chance: 0.75 }, { id: '', chance: 0.25 }, { id: 'tiny', chance: 0.004 }, { id: 'edge', chance: 0.01 }], nested: [] }, '7'));
  t.ok(rollBody.querySelector('#edRollLv').value === '7' && F._rollLv === 7, 'the level kept');
  golden('workflow_roll_nested', await roll({ level: 3, outcomes: [{ id: 'gold_001', chance: 1 }], nested: ['l_inner', 'l_other'] }, '3'));
  golden('workflow_roll_empty', await roll({ level: 1, outcomes: [], nested: [] }));
  t.ok(rout.querySelector('table.edRollT > tbody'), 'a table with its tbody');
  await roll({ level: 1, outcomes: hostile.map((x) => ({ id: x, chance: 0.5 })), nested: hostile });
  H.inert(t, 'roll', rout, hostile);
  golden('workflow_roll_hostile', G.sigOf(rout, L));
  for (const h of H.HOSTILE) {
    A.fail = h.text; await rollBody.querySelector('#edRollGo').onclick();
    H.inert(t, 'roll error, ' + h.id, rout, [h.text]);
    t.ok(rout.querySelector('.hint.edBad'), 'roll, ' + h.id + ': the error hint');
  }
  golden('workflow_roll_error', G.sigOf(rout, L));
  A.fail = null;
  rollBody.querySelector('#edRollLv').onkeydown({ key: 'Enter', stopPropagation() { } }); await p.wait(5);
  t.ok(rout.querySelector('table'), 'Enter rolls too');

  // ---- Script Edit: the completion popup, and the scripts naming a word --------------------------
  await E.openScript('SCPT', 'x', null);
  const ta = d.querySelector('#edScriptText'), pop = d.querySelector('.edComplete');
  const key = (k, o) => ta.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, o || {})));
  const complete = async (text) => { ta.value = text; ta.selectionStart = ta.selectionEnd = text.length; key(' ', { ctrlKey: true }); await p.wait(20); };
  F._words = ['AddItem', 'AddSpell', 'AddTopic', 'Day'];
  await complete('begin x\nAdd');
  t.ok(!pop.hidden && pop.querySelectorAll('.it').length === 3 && pop.querySelector('.it.on').dataset.i === '0', 'three items, the first on');
  golden('workflow_popup_three', G.sigOf(pop, L));
  key('ArrowDown');
  t.ok(pop.querySelector('.it.on').dataset.i === '1' && pop.querySelectorAll('.on').length === 1, 'the arrow moves the mark');
  pop.querySelectorAll('.it')[2].onmousedown({ preventDefault() { } });
  t.ok(ta.value.endsWith('AddTopic') && pop.hidden, 'a click takes the word');
  F._words = ['Day', 'Daylight'];
  await complete('Da');
  golden('workflow_popup_one', G.sigOf(pop, L));
  F._words = hostile.map((x) => 'Q' + x);
  await complete('Q');
  H.inert(t, 'popup', pop, hostile.map((x) => 'Q' + x));
  golden('workflow_popup_hostile', G.sigOf(pop, L));
  key('Escape');

  const find = d.querySelector('#edScriptFind');
  const refs = async (word, r) => { A.sr = r; await F.scriptRefs(E.scr, word); return G.sigOf(find, L); };
  golden('workflow_refs_one', await refs('myVar', { word: 'myVar', hits: [{ script: 'OtherScript', line: 3, text: 'set myVar to 1' }], scripts: 1, capped: false }));
  golden('workflow_refs_many', await refs('myVar', { word: 'myVar', hits: [{ script: 'A', line: 1, text: 'x' }, { script: 'A', line: 9, text: 'y  z' }, { script: 'B', line: 2, text: '' }], scripts: 2, capped: true }));
  golden('workflow_refs_none', await refs('zz', { word: 'zz', hits: [], scripts: 0, capped: false }));
  const opened = []; E.openScript = async (tag, id) => { opened.push([tag, id]); };
  await refs('myVar', { word: 'myVar', hits: [{ script: 'OtherScript', line: 3, text: 'x' }], scripts: 1, capped: false });
  find.querySelector('[data-s]').onclick();
  t.ok(JSON.stringify(opened) === '[["SCPT","OtherScript"]]', 'a line opens its script');
  for (const h of H.HOSTILE) {
    await refs(h.text, { word: h.text, hits: [{ script: h.text, line: 1, text: h.text }], scripts: 1, capped: false });
    H.inert(t, 'refs, ' + h.id, find, [h.text]);
    t.ok(find.querySelector('[data-s]').dataset.s === h.text && find.querySelector('[data-s]').title === 'Open ' + h.text, 'refs, ' + h.id + ': held whole');
  }
  // The engine's counts and a script's line number: numbers from the engine, text whatever they hold
  // (the string-built boxes wrote them as they came).
  for (const h of H.HOSTILE) {
    await who({ npcs: [], count: h.text, capped: false, unchecked: [] });
    H.inert(t, 'who count, ' + h.id, out, [h.text + ' NPCs']);
    await refs('w', { word: 'w', hits: [{ script: 'S', line: h.text, text: 'x' }], scripts: h.text, capped: false });
    H.inert(t, 'refs counts, ' + h.id, find, ['in ' + h.text + ' scripts', ':' + h.text + ' ']);
  }
  golden('workflow_refs_hostile', await refs(hostile[0], { word: hostile[0], hits: hostile.map((x) => ({ script: x, line: 2, text: x })), scripts: 3, capped: false }));

  // ---- Search everything -------------------------------------------------------------------------
  F.showSearch();
  const sout = d.querySelector('#edSaOut');
  const search = async (r) => { A.sa = r; A.fail = null; d.querySelector('#edSaText').value = 'Gold'; await F.runSearch(); return G.sigOf(sout, L); };
  golden('workflow_search_one', await search({ hits: [{ tag: 'MISC', id: 'gold_001', path: 'name', value: 'Gold' }], count: 1, capped: false }));
  for (const h of H.HOSTILE) {
    await search({ hits: [], count: h.text, capped: false });
    H.inert(t, 'search count, ' + h.id, sout, [h.text + ' fields']);
  }
  golden('workflow_search_many', await search({ hits: [{ tag: 'MISC', id: 'gold_001', path: 'name', value: 'Gold' }, { tag: 'ZZZZ', id: 'x', path: 'p', value: 'g'.repeat(130) }, { tag: 'MISC', id: 'e', path: 'q', value: '' }],
    count: 5000, capped: true, took: { ms: 12, plugins: 3, records: 40 } }));
  const hint = sout.querySelector('.hint');
  t.ok(hint.title === '12 ms over 3 plugin(s); the text is in 40 record(s)', 'the took title: ' + hint.title);
  golden('workflow_search_none', await search({ hits: [], count: 0, capped: false, took: { ms: '9', plugins: '2', records: '0' } }));
  golden('workflow_search_took_odd', await search({ hits: [], count: 0, capped: false, took: { ms: 'x"y', plugins: '<b>', records: null } }));
  t.ok(sout.querySelector('.hint').hasAttribute('title') && !sout.querySelector('b'), 'an odd took is a number or NaN in the title, not markup');
  await search({ hits: [], count: 0, capped: false });
  t.ok(!sout.querySelector('.hint').hasAttribute('title'), 'no took, no title');
  await search({ hits: [{ tag: 'MISC', id: 'gold_001', path: 'name', value: 'Gold' }, { tag: 'MISC', id: 'g2', path: 'name', value: 'Gold' }], count: 2, capped: false });
  sout.querySelector('#edSaAll').checked = false; sout.querySelector('#edSaAll').onchange({ target: sout.querySelector('#edSaAll') });
  t.ok([...sout.querySelectorAll('[data-c]')].every((c) => !c.checked), 'all unchecked');
  E.showEntry = (tag, id) => opened.push([tag, id]); opened.length = 0;
  sout.querySelector('tr[data-i="1"]').ondblclick();
  t.ok(JSON.stringify(opened) === '[["MISC","g2"]]', 'a double click opens the record');
  await search({ hits: hostile.map((x) => ({ tag: x, id: x, path: x, value: x })), count: 10, capped: false });
  H.inert(t, 'search', sout, hostile);
  golden('workflow_search_hostile', G.sigOf(sout, L));
  for (const h of H.HOSTILE) {
    A.fail = h.text; d.querySelector('#edSaText').value = 'Gold'; await F.runSearch();
    H.inert(t, 'search error, ' + h.id, sout, [h.text]);
    t.ok(sout.querySelector('.hint.edBad'), 'search, ' + h.id + ': the error hint');
  }
  golden('workflow_search_error', G.sigOf(sout, L));
  A.fail = null;
  E.leave();
};
