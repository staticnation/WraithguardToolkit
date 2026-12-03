/* The rule maker (src/66_wg_rulemaker.js): the window as it is built, and the problems list under the preview
   (each with its severity, message and source; "No problems."; the engine's error), kept as golden files made on
   the string-built code (DOM API slice 32: tests only, DOM-API-PLAN.md "Phase 3: cover first"); and every severity,
   message and source the engine sends shown as text whatever it holds. The window's own template holds only the
   page's own kinds and highlights, which are fixed text, so it has a golden file for the day it is converted but no
   hostile variant. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = H.HOSTILE.map((h) => h.text);

module.exports = async (t) => {
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };

  const h = {}, asked = [];
  const p = page({ modules: [...EDITOR, 'src/59_wg_loadorder.js', 'src/66_wg_rulemaker.js'], engine: (c, a) => { asked.push([c, a]); if (h[c]) return h[c](a); return {}; } });
  const { w, d } = p;
  const R = w.WgRuleMaker, $ = (s) => d.querySelector(s);
  const ask = async (answer) => { h.loadorder_author = answer; await R.refresh(); await settle(); };

  h.loadorder_author = () => ({ text: '[Order]\nA.esp\nB.esp', problems: [] });
  R.open(); await settle();
  golden('rm_dialog', G.sigOf($('#wgRM'), L));
  golden('rm_probs_none', G.sigOf($('#rmProbs'), L));
  t.ok($('#rmPreview').textContent === '[Order]\nA.esp\nB.esp' && $('#rmAppend').disabled === false, 'the preview, and Append open');

  await ask(() => ({ text: '[Order]\nA.esp', problems: [['error', 'A.esp is not in the load order', 'the guidelines, 2.1'], ['warning', 'No Ref: given', ''], ['warning', 'Discouraged', null]] }));
  golden('rm_probs', G.sigOf($('#rmProbs'), L));
  t.ok($('#rmProbs').querySelectorAll('div.error').length === 1 && $('#rmProbs').querySelectorAll('div.warning').length === 2, 'one error and two warnings');
  t.ok($('#rmAppend').disabled === true, 'Append is shut while there is an error');
  await ask(() => ({ text: '', problems: [['warning', 'only a warning', '']] }));
  t.ok($('#rmAppend').disabled === false, 'a warning does not shut Append');
  await ask(() => { throw new Error('ordercore is not there'); });
  golden('rm_probs_error', G.sigOf($('#rmProbs'), L));
  t.ok($('#rmAppend').disabled === true && $('#rmPreview').textContent === '', 'an error empties the preview and shuts Append');

  // hostile
  await ask(() => ({ text: HS[0], problems: HS.map((s, i) => [i % 2 ? 'error' : 'warning', s, i % 3 ? HS[(i + 1) % HS.length] : '']) }));
  golden('rm_probs_hostile', G.sigOf($('#rmProbs'), L));
  H.inert(t, 'rm problems', $('#rmProbs'), HS);
  await ask(() => ({ text: '', problems: HS.map((s) => [s, s, null]) }));
  golden('rm_probs_sev_hostile', G.sigOf($('#rmProbs'), L));
  H.inert(t, 'rm severities', $('#rmProbs'), HS);
  await ask(() => { throw new Error(HS[0]); });
  golden('rm_probs_error_hostile', G.sigOf($('#rmProbs'), L));
  H.inert(t, 'rm error', $('#rmProbs'), [HS[0]]);

  // the window's wiring: a typed row is asked about; Append writes
  await ask(() => ({ text: '[Order]\nA.esp\nB.esp', problems: [] }));
  $('#rmAdd').value = 'A.esp'; $('#rmAdd').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await settle();
  $('#rmAdd').value = 'B.esp'; $('#rmAddBtn').click(); await settle();
  t.ok(d.querySelectorAll('#rmList li').length === 2, 'two rows typed');
  const checks = asked.filter((a) => a[0] === 'loadorder_author' && a[1].op === 'check');
  t.ok(JSON.parse(checks[checks.length - 1][1].rule).plugins.join() === 'A.esp,B.esp', 'the rule asked about holds the rows');
  $('#rmFile').value = 'my_rules.txt'; h.loadorder_author = (a) => a.op === 'append' ? { written: '[Order]\nA.esp\nB.esp' } : { text: '', problems: [] };
  $('#rmAppend').click(); await settle();
  t.ok(asked.some((a) => a[1].op === 'append' && a[1].path === 'my_rules.txt') && $('#rmPreview').textContent === '[Order]\nA.esp\nB.esp', 'Append writes the rule');
};
