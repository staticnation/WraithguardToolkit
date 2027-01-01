/* The script editor's string places (src/50_wg_editor_script.js `openScript`'s error line, `checkResult`'s reading,
   error and message lines, `drawFindings`), kept as golden files made on the string-built code (DOM API slice 37,
   DOM-API-PLAN.md); a compiler message, a finding and an error shown as text whatever they hold; the findings'
   wiring (a click selects the line). */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { fail: null, script: { id: 'myScript', compiled: false, text: 'begin x\nend', listing: '', queued: false, findings: [], compile: { messages: [] } }, result: { messages: [], speaker_script: false } };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editScript: 'scr', editResult: 'res', editRevert: 'rev', editSet: 'set' },
    engine: (c) => c === 'editor_tags' ? [['SCPT', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => { if (url === 'pend') return []; if (url === 'scr' || url === 'res') { if (A.fail) throw new Error(A.fail); return url === 'scr' ? A.script : A.result; } return {}; },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  w.localStorage.clear();
  await E.enter();

  // ---- the script window: the findings, and the error in their place
  const open = async () => { A.fail = null; await E.openScript('SCPT', 'myScript'); return d.querySelector('#edScriptFind'); };
  const find = () => d.querySelector('#edScriptFind');
  A.script = { id: 'myScript', compiled: false, text: 'begin x\nend', listing: 'L', queued: false, findings: [{ line: 2, level: 'warn', message: 'Unused variable' }, { line: 1, level: 'error', message: 'Bad thing' }], compile: { messages: [{ line: 3, level: 'error', message: 'Missing end' }] } };
  await open();
  golden('scr_findings', G.sigOf(find(), L));
  t.ok(find().querySelectorAll('.it').length === 3 && ((find().querySelector('.it.bad .k') || {}).textContent === '1'), 'the findings in line order, errors marked');
  find().querySelector('[data-f="1"]').onclick();
  const ta = d.querySelector('#edScriptText');
  t.ok(ta.selectionStart === 8 && ta.selectionEnd === 11, 'a click selects the line');
  A.script = { id: 'myScript', compiled: false, text: '', listing: '', queued: false, findings: [], compile: { messages: [] } };
  await open();
  golden('scr_findings_none', G.sigOf(find(), L));
  A.fail = 'Wraithguard answered 500: no such script';
  await E.openScript('SCPT', 'gone');
  golden('scr_open_error', G.sigOf(find(), L));
  t.ok(/no such script/.test(find().textContent), 'the error said in the findings box');
  for (const h of H.HOSTILE) {
    const x = h.text;
    A.fail = null; A.script = { id: 'myScript', compiled: false, text: 'a', listing: '', queued: false, findings: [{ line: 1, level: 'error', message: x }, { line: 2, level: 'warn', message: x }], compile: { messages: [{ line: 3, level: 'error', message: x }] } };
    await E.openScript('SCPT', 'myScript');
    H.inert(t, 'findings, ' + h.id, find(), [x]);
    A.fail = x; await E.openScript('SCPT', 'myScript');
    H.inert(t, 'script error, ' + h.id, find(), [x]);
  }
  A.fail = null;
  A.script = { id: 'myScript', compiled: false, text: 'a', listing: '', queued: false, findings: H.HOSTILE.map((h, i) => ({ line: i + 1, level: i % 2 ? 'warn' : 'error', message: h.text })), compile: { messages: [] } };
  await E.openScript('SCPT', 'myScript');
  golden('scr_findings_hostile', G.sigOf(find(), L));

  // ---- a response's result script, compiled under its fields
  const host = d.createElement('div'); host.innerHTML = '<div id="edResult"></div>'; d.body.appendChild(host);
  E.dlg = host; E.req = () => ({ tag: 'INFO', id: 'r1' });
  const res = () => host.querySelector('#edResult');
  const v = (text) => ({ fields: [{ path: 'script_text', value: text }] });
  const check = async (text) => { A.fail = null; await E.checkResult(v(text)); return res(); };
  A.result = { messages: [{ line: 1, level: 'error', message: 'Unknown command' }, { line: 2, level: 'warn', message: 'Odd' }], speaker_script: true };
  golden('scr_result', G.sigOf(await check('say x'), L));
  A.result = { messages: [], speaker_script: false };
  golden('scr_result_ok', G.sigOf(await check('say x'), L));
  golden('scr_result_empty', G.sigOf(await check('  '), L));
  A.fail = 'Wraithguard answered 500: cannot compile';
  await E.checkResult(v('say x'));
  golden('scr_result_error', G.sigOf(res(), L));
  A.fail = null;
  { A.result = { messages: [], speaker_script: false }; const pend = E.checkResult(v('say x')); golden('scr_result_reading', G.sigOf(res(), L)); await pend; }
  for (const h of H.HOSTILE) {
    const x = h.text;
    A.result = { messages: [{ line: 1, level: 'error', message: x }, { line: 2, level: 'warn', message: x }], speaker_script: true };
    H.inert(t, 'result script, ' + h.id, await check('say x'), [x]);
    A.fail = x; await E.checkResult(v('say x')); H.inert(t, 'result error, ' + h.id, res(), [x]); A.fail = null;
  }
  A.result = { messages: H.HOSTILE.map((h, i) => ({ line: i, level: i % 2 ? 'warn' : 'error', message: h.text })), speaker_script: false };
  golden('scr_result_hostile', G.sigOf(await check('say x'), L));
  // What the game does with it for its first mistake (r112_dialogue_leftovers §6): said above the messages.
  const fateSaid = async (fate) => { A.result = { messages: [{ line: fate.line, level: 'error', message: 'm' }], speaker_script: false, fate }; return (await check('a\nb')).textContent; };
  t.ok((await fateSaid({ line: 2, kind: 'cut', runs: 'before', why: 'm' })).includes('In the game: its compile ends at line 2: the lines before it run, it and the rest do not'), 'a cut said');
  t.ok((await fateSaid({ line: 1, kind: 'cut', runs: 'nothing', why: 'm' })).includes('In the game: its compile ends at line 1, with no line before it: nothing runs'), 'a cut on the first line said');
  t.ok((await fateSaid({ line: 2, kind: 'refused', runs: 'nothing', why: 'm' })).includes('In the game: the whole result is refused for line 2, not one line of it runs'), 'a refusal said');
  A.result = { messages: [], speaker_script: false, fate: null };
  t.ok(!(await check('a')).textContent.includes('In the game'), 'no fate, nothing said');
};
