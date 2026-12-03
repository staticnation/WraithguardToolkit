/* The name dialog and the hint line of the page's helpers (src/09_ui.js `askName`, `hint`): the dialog's built
   window, with the page's own words (T) in it, and the body line a caller gives it, kept as golden files made on the
   string-built code (DOM API slice 38, DOM-API-PLAN.md); a caller's words, and a language pack's T() strings, shown
   as text whatever they hold; the buttons' and keys' wiring. The T() hostile cases are the hole slice 38 closed: the
   old code wrote the page's own words, a language pack's, into the window's markup unescaped. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}) });
  const src = source('src/09_ui.js');
  const take = (from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error('cannot find ' + from); return src.slice(a, b); };
  w.eval('var TXT={}; var T=(k)=>(k in TXT? TXT[k] : ({"dlg.cancel":"Cancel","name.default_title":"Name","name.create":"Create","name.taken":"Taken"})[k]||k);');
  w.eval(take('function askName(', '/** Stops the webview'));
  w.eval(take('function hint(', '\n\n'));
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const modal = () => d.getElementById('mAskName');
  const fresh = () => { if (modal()) modal().remove(); };
  // The callers hand over the words themselves for the body (before slice 38 they escaped them first: the goldens do not differ).
  const body = (x) => x;

  // ---- the built window, and what it shows
  const p1 = w.askName({ title: 'New language', body: body('Pick a code'), go: 'Next', value: 'sp', taken: ['sp'], takenText: 'That code is taken' });
  golden('ask_modal', G.sigOf(modal(), L));
  t.ok(modal().hidden === false && d.activeElement === d.getElementById('anField') && d.getElementById('anWarn').textContent === 'That code is taken' && d.getElementById('anGo').disabled === false, 'shown, focused, the warning said');
  d.getElementById('anField').value = '  es '; d.getElementById('anField').oninput();
  t.ok(d.getElementById('anWarn').textContent === '', 'a free name: no warning');
  d.getElementById('anGo').onclick();
  t.ok((await p1) === 'es' && modal().hidden === true, 'Go gives the trimmed name and hides it');
  const p2 = w.askName({}); // the defaults, the same window again
  golden('ask_modal_defaults', G.sigOf(modal(), L));
  t.ok(d.getElementById('anGo').disabled === true && d.getElementById('anBody').innerHTML === '', 'empty: Go off, no body');
  d.getElementById('anCancel').onclick(); t.ok((await p2) === null, 'Cancel gives null');
  const p3 = w.askName({ value: 'x' }); d.getElementById('anX').onclick(); t.ok((await p3) === null, 'the cross gives null');
  const p4 = w.askName({ value: 'x' }); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); t.ok((await p4) === null, 'Esc gives null');
  const p5 = w.askName({ value: 'kept' }); d.getElementById('anField').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); t.ok((await p5) === 'kept', 'Enter in the box goes');

  // ---- the page's own words (T) come from a language pack, whatever it holds
  for (const h of H.HOSTILE) {
    fresh();
    w.TXT['dlg.cancel'] = h.text; w.TXT['name.default_title'] = h.text; w.TXT['name.create'] = h.text; w.TXT['name.taken'] = h.text;
    const p = w.askName({ taken: [''], value: ' ' }); const m = modal();
    H.inert(t, 'name dialog (T), ' + h.id, m, [h.text]);
    d.getElementById('anCancel').onclick(); await p;
    // a caller's words
    fresh(); w.TXT = {}; w.eval('TXT={}');
    const q = w.askName({ title: h.text, body: body(h.text), go: h.text, value: h.text, taken: [h.text], takenText: h.text });
    H.inert(t, 'name dialog (caller), ' + h.id, modal(), [h.text]);
    d.getElementById('anCancel').onclick(); await q;
  }
  fresh(); w.eval('TXT={"dlg.cancel":' + JSON.stringify(H.HOSTILE[1].text) + ',"name.default_title":' + JSON.stringify(H.HOSTILE[2].text) + '}');
  { const pp = w.askName({ body: body(H.HOSTILE[0].text), go: H.HOSTILE[3].text, value: H.HOSTILE[4].text, taken: [H.HOSTILE[4].text], takenText: H.HOSTILE[5].text }); golden('ask_modal_hostile', G.sigOf(modal(), L)); d.getElementById('anCancel').onclick(); await pp; }
  w.eval('TXT={}'); fresh();

  // ---- the hint line
  const h1 = w.hint('A short hint', 'The longer words');
  golden('ask_hint', G.sigOf(h1, L));
  t.ok(h1.className === 'hint' && h1.title === 'The longer words' && w.hint('x').title === '', 'a hint line with its tooltip');
  for (const h of H.HOSTILE) { const hh = w.hint(h.text, h.text); H.inert(t, 'hint line, ' + h.id, hh, [h.text]); t.ok(hh.title === h.text, 'hint line, ' + h.id + ': the tooltip whole'); }
};
