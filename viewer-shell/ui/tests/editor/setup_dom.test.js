/* The Setup page's check lines (src/64_wg_setup.js `check`): what the engine says under each field (its level and
   its lines, with paths and names it found), kept as golden files made on the string-built code (DOM API slice 36,
   DOM-API-PLAN.md); every line shown as text whatever it holds; the box's class. The page's own template (the
   sections and rows, built from the constant SECTIONS) is converted with the other constant templates, last. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const answers = { check: {} };
  const { w, d } = page({ modules: [], engine: (c) => c === 'setup_check' ? answers.check : {}, answer: () => ({}) });
  w.eval(source('src/64_wg_setup.js'));
  const S = w.WgSetup;
  S.build();
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const keys = []; for (const [, rows] of S.SECTIONS) for (const [k] of rows) keys.push(k);
  const run = async (byKey) => {
    answers.check = {}; for (const k of keys) answers.check[k] = byKey[k] || { level: 'empty', lines: [] };
    await S.check();
    const root = d.createElement('div');
    for (const k of keys) { const c = d.getElementById('suc_' + k).cloneNode(true); c.id = 'suc_' + k; root.appendChild(c); }
    return { root, sig: G.sigOf(root, L) };
  };
  const k0 = keys[0], k1 = keys[1], k2 = keys[2], k3 = keys[3];
  const r1 = await run({ [k0]: { level: 'ok', lines: ['Found openmw.cfg', 'in C:\\Games\\OpenMW'] }, [k1]: { level: 'warn', lines: ['Two folders named alike'] }, [k2]: { level: 'error', lines: ['Not a folder: C:\\nope', 'Try the Find button'] }, [k3]: { level: 'ok', lines: [] } });
  golden('setup_checks', r1.sig);
  t.ok(d.getElementById('suc_' + k0).className === 'su-c ok' && d.getElementById('suc_' + k2).className === 'su-c error' && d.getElementById('suc_' + keys[4]).className === 'su-c', 'each box wears its level; empty wears none');
  t.ok(d.getElementById('suc_' + k0).children.length === 2 && d.getElementById('suc_' + k3).children.length === 0, 'a div for each line');
  golden('setup_checks_empty', (await run({})).sig);
  for (const h of H.HOSTILE) {
    const x = h.text;
    const r = await run({ [k0]: { level: 'warn', lines: [x, x] }, [k1]: { level: 'error', lines: [x] } });
    H.inert(t, 'setup check, ' + h.id, r.root, [x]);
  }
  golden('setup_checks_hostile', (await run({ [k0]: { level: 'error', lines: H.HOSTILE.map((h) => h.text) }, [k1]: { level: 'ok', lines: H.HOSTILE.map((h) => h.text) } })).sig);
  // A check that comes back with a box gone empty again clears it.
  await run({ [k0]: { level: 'error', lines: ['x'] } });
  await run({});
  t.ok(d.getElementById('suc_' + k0).innerHTML === '' && d.getElementById('suc_' + k0).className === 'su-c', 'a box that comes back empty is cleared');
};
