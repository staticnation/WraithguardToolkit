/* A name is text. The Load order page shows plugin names, data= folders and the engine's lines about
   them, and a mod chooses its own file name: whatever one holds, the page shows it whole as text
   and makes nothing of it (golden/hostile.js has the strings). This is the test DOM-API-PLAN.md's
   slices copy for the next view; `taint_sweep.js` does the same for every window at once, but a
   sweep that finds nothing cannot say the strings were on the page: this test does, name by name. */
'use strict';
const { page } = require('./harness');
const H = require('../golden/hostile');

module.exports = async (t) => {
  // The checker itself: it sees an injection, and is quiet about text.
  {
    const { d } = page({});
    const bad = d.createElement('div'); bad.innerHTML = H.HOSTILE[0].text + '<i onclick="1">';
    t.ok(H.problems(bad).length === 2, 'the checker sees a made element and an on* attribute: ' + H.problems(bad));
    const ok = d.createElement('div'); ok.textContent = H.HOSTILE.map((h) => h.text).join(' ');
    t.ok(H.problems(ok).length === 0, 'and is quiet about the same strings as text');
    t.ok(H.shownAll(ok, 'line one\nline two'), 'and finds them there');
    const empty = d.createElement('div');
    t.ok(!H.shownAll(empty, 'x'), 'and does not find what is not');
  }

  for (const h of H.HOSTILE) {
    const plugin = 'Mod ' + h.text + '.esp';
    const folder = '/g/' + h.text;
    const sorted = {
      kind: 'openmw', was: ['Morrowind.esm', plugin], order: ['Morrowind.esm', plugin],
      moved: [{ name: plugin, from: 3, to: 2 }], conflicts: [[plugin, 'B ' + h.text + '.esp']], notes: ['a note: ' + h.text],
      data: [folder, '/g/base'], dataMoved: [{ name: folder, from: 2, to: 1 }],
    };
    const p = page({
      modules: ['src/13_mo2.js', 'src/59_wg_loadorder.js'],
      engine: (c) => {
        if (c === 'loadorder_plain_sort') return sorted;
        if (c === 'loadorder_rule_ages') return [];
        if (c === 'setup_runs') return { kind: 'openmw', openmw: true, cfg: null };
        return {};
      },
    });
    const { d } = p;
    const L = p.w.WgLoadOrder;
    L.build();
    const $ = (s) => d.querySelector(s);
    $('#lo_cfg').value = 'C:/Users/me/Documents/My Games/OpenMW/openmw.cfg';
    $('#wgLO').dispatchEvent(new p.w.Event('input'));
    $('#lo_plainMlox').checked = true; $('#wgLO').dispatchEvent(new p.w.Event('change'));
    $('#lo_sortDataPaths').checked = true;
    await L.sort();
    // The plugin's name and the folder are on the page, as text; nothing in the page is made of them.
    H.inert(t, 'Load order, ' + h.id, d.querySelector('#wgLO'), [plugin, folder]);
  }
};
