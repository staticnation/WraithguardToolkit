/* The Editor's "N more" row (`moreEl`) is the DOM of the string `moreHtml` writes, in each case: all
   shown (none), fewer than a page left, more than a page left, and a key that is a hostile string. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const p = page({ modules: EDITOR });
  const { w, d } = p;
  const E = w.WgEditor;
  const html = (s) => { const e = d.createElement('div'); e.innerHTML = s; return e; };
  const built = (n) => { const e = d.createElement('div'); if (n) e.appendChild(n); return e; };
  const cases = [[10, 'cells'], [E.ROW_CAP + 5, 'cells'], [E.ROW_CAP * 3, 'objects'], [E.ROW_CAP + 1, 'topics']];
  for (const [total, key] of cases) {
    const x = G.diff(G.sigOf(html(E.moreHtml(total, key)), { layout: true }), G.sigOf(built(E.moreEl(total, key)), { layout: true }));
    t.ok(x === null, 'moreEl(' + total + ', ' + key + ') is moreHtml\'s DOM: ' + x);
  }
  t.ok(E.moreEl(1, 'cells') === null, 'nothing when all are shown');
  // The keys are the page's own; a string key is still only a value.
  for (const h of H.HOSTILE) {
    const c = built(E.moreEl(E.ROW_CAP + 2, h.text));
    t.ok(H.problems(c).length === 0 && c.querySelector('[data-more]').dataset.more === h.text, 'a key is a value: ' + h.id);
  }
};
