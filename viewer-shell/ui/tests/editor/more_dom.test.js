/* The Editor's "N more" row (`moreEl`), in each case: all shown (none), fewer than a page left, more
   than a page left, and a key that is a hostile string. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const p = page({ modules: EDITOR });
  const { w, d } = p;
  const E = w.WgEditor;
  const built = (n) => { const e = d.createElement('div'); if (n) e.appendChild(n); return e; };
  const cases = [[10, 'cells'], [E.ROW_CAP + 5, 'cells'], [E.ROW_CAP * 3, 'objects'], [E.ROW_CAP + 1, 'topics']];
  for (const [total, key] of cases) {
    if (total <= E.ROW_CAP) { t.ok(E.moreEl(total, key) === null, 'nothing when ' + total + ' fit'); continue; }
    const c = built(E.moreEl(total, key));
    const rest = total - E.ROW_CAP, step = Math.min(rest, E.ROW_CAP);
    t.ok(c.querySelector('.edMore .from').textContent === rest + ' more', 'the count: ' + total);
    t.ok(c.querySelector('[data-more="' + key + '"]').textContent === 'Show ' + step + ' more', 'the step: ' + total);
    t.ok(c.querySelector('[data-moreall="' + key + '"]').textContent === 'Show all ' + total, 'show all: ' + total);
  }
  t.ok(E.moreEl(1, 'cells') === null, 'nothing when all are shown');
  // The keys are the page's own; a string key is still only a value.
  for (const h of H.HOSTILE) {
    const c = built(E.moreEl(E.ROW_CAP + 2, h.text));
    t.ok(H.problems(c).length === 0 && c.querySelector('[data-more]').dataset.more === h.text, 'a key is a value: ' + h.id);
  }
};
