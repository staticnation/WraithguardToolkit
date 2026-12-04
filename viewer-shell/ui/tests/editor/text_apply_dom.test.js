/* A language pack's words (src/05_text.js `Text.apply`, DOM API slice 42, decision D1: plain text everywhere):
   a `data-tx` element shows its pack text as text, whatever the pack holds; one a script has rewritten is left
   alone; English comes back (with the ampersand the markup wrote as `&amp;`); `T()` hands the pack's words back
   as they are. */
'use strict';
const { page, source } = require('./harness');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}),
    html: '<b id="a" data-tx="report.title">Load order &amp; asset report</b><span id="b" data-tx="report.close">Close</span><span id="c" data-tx="report.close">Closed by a script</span>' });
  w.eval(source('src/04_tx_markup.js').replace(/^const TX_MARKUP\s*=/m, 'var TX_MARKUP='));
  w.eval(source('src/05_text.js').replace(/^const (TX_STRINGS|Text)\s*=/mg, 'var $1='));
  const Text = w.Text, el = (id) => d.getElementById(id);
  t.ok(w.TX_MARKUP['report.title'] === 'Load order & asset report', 'the table holds the wording as text: ' + w.TX_MARKUP['report.title']);
  for (const h of H.HOSTILE) {
    el('a').textContent = 'Load order & asset report'; el('b').textContent = 'Close'; el('c').textContent = 'Closed by a script';
    Text.pack = {}; Text.apply({ code: 'xx', name: 'X', text: { 'report.title': h.text, 'report.close': h.text } });
    t.ok(el('a').textContent === h.text && el('a').children.length === 0, 'pack text, ' + h.id + ': shown as text on a data-tx element');
    t.ok(el('b').textContent === h.text && el('b').children.length === 0, 'pack text, ' + h.id + ': shown as text on a second one');
    t.ok(el('c').textContent === h.text || el('c').textContent === 'Closed by a script', 'a rewritten element is left alone or takes text, never markup (' + h.id + ')');
    t.ok(d.querySelector('[data-hostile]') === null && d.querySelector('script') === null, 'pack text, ' + h.id + ': no element made');
    t.ok(w.T('report.close') === h.text, 'T() hands the pack\'s words back whole (' + h.id + ')');
  }
  el('c').textContent = 'Closed by a script';
  Text.apply({ code: 'xx', name: 'X', text: { 'report.title': 'Titre', 'report.close': 'Fermer' } });
  t.ok(el('a').textContent === 'Titre' && el('b').textContent === 'Fermer' && el('c').textContent === 'Closed by a script', 'a pack\'s words in, a rewritten element left alone');
  Text.apply(null);
  t.ok(el('a').textContent === 'Load order & asset report' && el('b').textContent === 'Close', 'English back, ampersand and all');
};
