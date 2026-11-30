/* The Messages panel's markup (src/55_wg_messages.js): the DOM it builds, kept as golden files made
   on the string-built code (DOM API slice 2, DOM-API-PLAN.md), so building it with calls shows the
   same panel; and what the log holds (the engine's lines, a mod's names) shown as text. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');

const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({});
  // WgLog as 03_core.js has it.
  const core = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '03_core.js'), 'utf8');
  w.eval(core.match(/^const WgLog=\{[\s\S]*?^\};/m)[0].replace(/^const /, 'var '));
  w.eval(source('src/55_wg_messages.js'));
  const M = w.WgMessages;
  const Log = w.WgLog;
  const fill = (msgs) => {
    Log.clear();
    msgs.forEach(([m, k], i) => { Log.add(m, k); Log.items[i].t = new Date(2026, 0, 2, 3, 4, 5 + i); });
  };
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };

  // The panel: head, buttons, the three controls' attributes, the checkboxes by kind.
  const panel = M.panel();
  golden('messages_panel', G.sig(panel, L));
  t.ok(panel.querySelectorAll('#edMsgKinds input').length === 4 && [...panel.querySelectorAll('#edMsgKinds input')].every((c) => c.checked), 'four kinds, all on');
  t.ok(panel.querySelector('#edMsgBody') && panel.querySelector('#edMsgFind') && panel.querySelector('#edMsgCopy') && panel.querySelector('#edMsgClear') && panel.querySelector('#edMsgX'), 'every control is there by id');
  const body = () => d.getElementById('edMsgBody');

  // Rows of every kind, and a kind the panel has no box for.
  fill([['Saved iron sword', 'ok'], ['Wraithguard answered 400: no such record', 'err'], ['Nothing to undo', 'warn'],
    ['Loaded 3 plugins', 'info'], ['a kind with no box', 'mystery']]);
  M.draw();
  golden('messages_rows', G.sigOf(body(), L));
  t.ok(body().querySelectorAll('.edMsg').length === 5, 'five rows');

  // The two hints: no messages, and none that pass the filter.
  Log.clear(); M.draw();
  golden('messages_empty', G.sigOf(body(), L));
  fill([['Saved iron sword', 'ok']]);
  panel.querySelector('#edMsgFind').value = 'zzz'; M.draw();
  golden('messages_filtered', G.sigOf(body(), L));
  panel.querySelector('#edMsgFind').value = '';

  // The filters still work through the rebuilt controls.
  fill([['Saved iron sword', 'ok'], ['Nothing to undo', 'warn']]);
  panel.querySelector('[data-k="ok"]').checked = false; panel.querySelector('[data-k="ok"]').onchange();
  t.ok(body().querySelectorAll('.edMsg').length === 1 && /undo/.test(body().textContent), 'a kind unticked is hidden');
  panel.querySelector('[data-k="ok"]').checked = true; panel.querySelector('[data-k="ok"]').onchange();
  t.ok(body().querySelectorAll('.edMsg').length === 2, 'and back');

  // What the log holds is text: each hostile string as a message, and as a kind.
  for (const h of H.HOSTILE) {
    fill([[h.text, 'err'], ['after ' + h.text, 'x" data-hostile="1']]);
    M.draw();
    H.inert(t, 'messages, ' + h.id, body(), [h.text]);
  }
  fill(H.HOSTILE.flatMap((h, i) => [[h.text, 'err'], [h.text, i % 2 ? 'warn' : 'info']]));
  M.draw();
  golden('messages_hostile', G.sigOf(body(), L));
};