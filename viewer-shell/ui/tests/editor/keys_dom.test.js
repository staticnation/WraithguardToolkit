/* The Keys page's markup (src/69_wg_keys.js `draw`): the table of actions and their keys, and the
   controller's, kept as golden files made on the string-built code (DOM API slice 3,
   DOM-API-PLAN.md); and a key's name shown as text whatever it holds. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({
    modules: EDITOR,
    engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : c === 'editor_records' ? { plugins: [], rows: [] }
      : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {},
    answer: () => ({}),
  });
  const K = w.WgKeys;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const body = () => d.getElementById('wgKeysBody');
  const fresh = () => { K._map = null; K._pad = null; try { w.localStorage.removeItem('wgKeys'); w.localStorage.removeItem('wgPadMap'); } catch (_) { } };

  // As it came.
  fresh(); K.page();
  golden('keys_default', G.sigOf(body(), L));
  t.ok(body().querySelector('tbody') && body().querySelectorAll('[data-a]').length > 10, 'the table, a button a key');

  // A key two actions share, an action changed (Reset shown), a key taken away, a pad button moved.
  const m = K.map(), a0 = K.ACTIONS[0].id, a1 = K.ACTIONS[1].id;
  m[a1] = m[a0].slice(); m[K.ACTIONS[2].id] = [];
  K.save(); K.pad()[0] = 3; K.savePad(); K.draw();
  golden('keys_changed', G.sigOf(body(), L));
  t.ok(body().querySelectorAll('.warn').length >= 2 && body().querySelector('[data-def="' + a1 + '"]'), 'shared keys marked, Reset for the changed one');
  t.ok(body().querySelector('[data-pad="0"]').value === '3', 'the pad\'s choice selected');

  // A key's name is text, whatever it holds (it is kept in the page's storage).
  for (const h of H.HOSTILE) {
    m[a0] = [h.text]; K.save(); K.draw();
    H.inert(t, 'keys, ' + h.id, body(), [h.text]);
  }
  m[a0] = H.HOSTILE.map((h) => h.text); K.save(); K.draw();
  golden('keys_hostile', G.sigOf(body(), L));

  // The buttons still do their work: + adds a key, a key's ✕ takes it away.
  fresh(); K.draw();
  const before = K.map()[a0].length;
  body().querySelector('[data-x="' + a0 + '"]').onclick();
  t.ok(K.map()[a0].length === before - 1, 'the key taken away');
  fresh();
};
