/* The cell picker's Heat plugin list (src/39_wg_coverage.js `bindPicker`): its options, kept as golden files made
   on the string-built code (DOM API slice 13, DOM-API-PLAN.md); a plugin's name shown as text whatever it holds;
   and the wiring (which options are kept, which one is chosen). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const { w, d } = page({
    modules: ['src/39_wg_coverage.js'],
    html: '<select id="cellHeat"><option value="off">Off</option><option value="mods">Mods</option><option value="plugin">Plugin</option></select><select id="cellHeatPlugin" hidden></select>',
  });
  const C = w.WgCoverage, heat = d.getElementById('cellHeat'), ps = d.getElementById('cellHeatPlugin');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const reset = (plugins, mode) => {
    ps.replaceChildren(); ps.hidden = true;
    C.plugins = plugins; C.focus = ''; C.on = true; C.mode = mode;
  };

  // Ordinary names, the list shown (Heat is Plugin).
  reset(['Morrowind.esm', 'Tribunal.esm', 'Bloodmoon.esm'], 'plugin');
  C.bindPicker();
  golden('cov_plugins', G.sigOf(ps, { layout: true }));
  t.ok(ps.hidden === false && heat.value === 'plugin', 'the plugin list shown when Heat is Plugin');
  t.ok(ps.options.length === 3 && ps.value === 'Morrowind.esm' && C.focus === 'Morrowind.esm', 'the first plugin chosen when none was');

  // Heat is not Plugin: the list is filled and hidden.
  reset(['A.esp', 'B.esp'], 'mods');
  C.bindPicker();
  golden('cov_plugins_hidden', G.sigOf(ps, { layout: true }));
  t.ok(ps.hidden === true && ps.options.length === 2, 'filled, hidden');

  // A focus the list holds is selected.
  reset(['A.esp', 'B.esp', 'C.esp'], 'plugin');
  C.focus = 'C.esp'; C.bindPicker();
  t.ok(ps.value === 'C.esp', 'the focused plugin selected');

  // No plugins: no options, no focus.
  reset([], 'plugin');
  C.bindPicker();
  golden('cov_plugins_none', G.sigOf(ps, { layout: true }));
  t.ok(ps.options.length === 0 && C.focus === '', 'nothing to choose');

  // A list the same length as the plugins is not rebuilt.
  reset(['A.esp', 'B.esp'], 'plugin');
  C.bindPicker();
  const first = ps.options[0];
  C.bindPicker();
  t.ok(ps.options[0] === first, 'the same options kept while the count matches');
  // ... and a different length is.
  C.plugins = ['A.esp', 'B.esp', 'C.esp']; C.bindPicker();
  t.ok(ps.options.length === 3 && ps.options[0] !== first, 'rebuilt when the count changes');

  // Changing Heat fills and shows the list; changing the list sets the focus.
  reset(['A.esp', 'B.esp'], 'mods');
  C.bindPicker();
  heat.value = 'plugin'; heat.onchange();
  t.ok(ps.hidden === false && C.mode === 'plugin' && C.on === true, 'Heat changed to Plugin shows the list');
  ps.value = 'B.esp'; ps.onchange();
  t.ok(C.focus === 'B.esp', 'a plugin chosen is the focus');
  heat.value = 'off'; heat.onchange();
  t.ok(C.on === false && ps.hidden === true, 'Heat off');

  // A plugin's name is text, whatever it holds (a mod's file name).
  for (const h of H.HOSTILE) {
    reset([h.text, 'Plain.esp'], 'plugin');
    C.bindPicker();
    H.inert(t, 'coverage, ' + h.id, ps, [h.text]);
    t.ok(ps.options.length === 2 && ps.options[0].textContent === h.text, 'coverage, ' + h.id + ': the option is the name whole');
  }
  reset(H.HOSTILE.map(h => h.text), 'plugin');
  C.bindPicker();
  golden('cov_plugins_hostile', G.sigOf(ps, { layout: true }));
};
