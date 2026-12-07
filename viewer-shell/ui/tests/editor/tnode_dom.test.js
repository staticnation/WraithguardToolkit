/* `Tnode()` (src/05_text.js, DOM API slice 56, decision D1): a sentence with an element in it. A variable that
   is a Node is put where its {name} stands, as itself; every other variable is text, so a variable's own words
   (a plugin's name, a cell's) and a language pack's words can never make an element, and a pack that still
   holds markup shows it as plain text. */
'use strict';
const { page, source } = require('./harness');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}), html: '' });
  w.eval(source('src/05_text.js').replace(/^const (TX_STRINGS|Text)\s*=/mg, 'var $1='));
  const host = () => d.createElement('div');
  const into = (f) => { const e = host(); e.appendChild(f); return e; };
  let e = into(w.Tnode('vp.door_tip', { cell: w.wgEl ? w.wgEl('b', null, 'Seyda Neen') : (() => { const b = d.createElement('b'); b.textContent = 'Seyda Neen'; return b; })() }));
  t.ok(e.textContent === 'Left click to go to Seyda Neen' && e.querySelectorAll('b').length === 1 && e.querySelector('b').textContent === 'Seyda Neen', 'the bold cell where {cell} stands: ' + e.innerHTML);
  for (const h of H.HOSTILE) {
    const b = d.createElement('b'); b.textContent = h.text;
    e = into(w.Tnode('vp.door_tip', { cell: b, other: h.text }));
    t.ok(e.querySelector('b').textContent === h.text && H.problems(e).length === 0, 'a Node variable holding ' + h.id + ': text inside its own element');
    e = into(w.Tnode('report.order_read', { source: b, n: 3 }));
    t.ok(H.problems(e).length === 0 && e.querySelectorAll('b').length === 1, 'order_read, ' + h.id + ': one element, the one given');
    e = into(w.Tnode('vp.door_tip', { cell: h.text }));
    t.ok(e.querySelector('b') === null && H.problems(e).length === 0 && e.textContent.includes(h.text.replace(/\u0000/g, '')), 'a string variable stays text: ' + h.id);
    // A pack that still has markup in its words: shown as text, no element made.
    w.Text.pack = {}; w.Text.apply({ code: 'xx', name: 'X', text: { 'vp.door_tip': '<b data-hostile="1">{cell}</b>', 'report.missing_plugins': '<b data-hostile="1">{n}</b>' } });
    e = into(w.Tnode('vp.door_tip', { cell: h.text }));
    t.ok(d.querySelector('[data-hostile]') === null && e.querySelector('[data-hostile]') === null && e.textContent.startsWith('<b'), 'a pack\'s <b> is text (' + h.id + ')');
    t.ok(w.T('report.missing_plugins', { n: 2 }) === '<b data-hostile="1">2</b>', 'T() hands a pack\'s markup back as text');
    w.Text.apply(null);
  }
  // A NUL in a string variable cannot stand in for a Node's mark.
  const b = d.createElement('b'); b.textContent = 'real';
  e = into(w.Tnode('vp.door_tip', { cell: b, other: '\u0000cell\u0000' }));
  t.ok(e.querySelectorAll('b').length === 1, 'a NUL in a string is dropped, not a mark');
  e = into(w.Tnode('vp.door_tip', { cell: 'a\u0000cell\u0000b' }));
  t.ok(e.textContent === 'Left click to go to acellb', 'a string with NULs: ' + JSON.stringify(e.textContent));
  // The built-in wording the converted places use.
  t.ok(!/<[a-z]/i.test(w.T('report.missing_plugins', { n: 1 }) + w.T('report.missing_plugins_tail', { list: 'x' }) + w.T('report.order_none') + w.T('report.order_none_rest') + w.T('report.order_read', { source: 's', n: 1 }) + w.T('vp.door_tip', { cell: 'c' })), 'the built-in wording holds no markup');
  t.ok(!/&[a-z]+;/.test(w.T('vp.noengine_body')) && w.T('vp.noengine_body').includes('Wraithguard’s'), 'vp.noengine_body: a real apostrophe, no entity');
};
