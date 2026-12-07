/* The Preview's review and check drawings (src/48_wg_tools.js `fillPluginLists`: the Review mod select and the map's
   plugin select; `reviewMarks`: the review's state line; `runCheck`: the check's list), kept as golden files made on
   the string-built code (DOM API slice 49, DOM-API-PLAN.md); every plugin name, review name, check label, note and
   title shown as text whatever it holds; the wiring (the select's value, a row opens its object or runs its action). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/47_wg_overlay.js', 'src/48_wg_tools.js'], engine: () => ({}), answer: () => ({}),
    html: '<select id="wgRvMod"></select><select id="wgPlugCells"></select><button id="wgRvWith"></button><button id="wgRvWithout"></button><div id="wgRvStats"></div><div id="wgChkStats"></div><div id="wgChkList" hidden></div>' });
  const T = w.WgTools;
  const $ = (id) => d.getElementById(id);
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const opts = (sel) => [...sel.options].map((o) => o.value + '=' + o.text).join('|');

  // ---- the two plugin selects
  let mods = [], plugins = [];
  w.WgCoverage = { mods: () => mods, get plugins() { return plugins; } };
  w.GameData = { plugins: [{ name: 'Morrowind.esm' }, { name: 'Tribunal.esm' }, { name: 'Mod.esp' }] };
  w.App._scene = { cells: [{ kind: 'int', name: 'Room' }, { kind: 'ext', gx: 0, gy: 0, landEditors: ['Land.esp'] }] };
  w.App.R.pickables = [{ plugin: 'Mod.esp' }, { plugin: 'Tribunal.esm' }, {}];
  mods = ['Morrowind.esm', 'zzz_last.esp'];
  T.review = ''; T.fillPluginLists();
  golden('trv_select_plain', G.sigOf($('wgRvMod'), L));
  t.ok(opts($('wgRvMod')) === '=None|Morrowind.esm=Morrowind.esm|Tribunal.esm=Tribunal.esm|Mod.esp=Mod.esp|zzz_last.esp=zzz_last.esp|Land.esp=Land.esp' && $('wgRvMod').value === '', 'the plugins touching the cells, in load order, after None');
  T.review = 'mod.esp'; T.fillPluginLists();
  t.ok($('wgRvMod').value === '' && opts($('wgRvMod')).split('|').length === 6, 'a review that matches a name only without case is not added, and not selected (as before)');
  T.review = 'Gone.esp'; T.fillPluginLists();
  golden('trv_select_review_added', G.sigOf($('wgRvMod'), L));
  t.ok($('wgRvMod').options[$('wgRvMod').options.length - 1].text === 'Gone.esp' && $('wgRvMod').value === 'Gone.esp', 'a review not in the list is added last');
  golden('trv_plugcells_order', G.sigOf($('wgPlugCells'), L));
  plugins = ['A.esm', 'B.esp', 'C.esp'];
  T.review = ''; $('wgPlugCells').innerHTML = ''; T.fillPluginLists();
  golden('trv_plugcells', G.sigOf($('wgPlugCells'), L));
  $('wgPlugCells').value = 'B.esp'; const first = $('wgPlugCells').options[0];
  T.fillPluginLists();
  t.ok($('wgPlugCells').options[0] === first && $('wgPlugCells').value === 'B.esp', 'the same length: left as it is');
  plugins = ['A.esm', 'B.esp', 'C.esp', 'D.esp']; T.fillPluginLists();
  t.ok(opts($('wgPlugCells')) === 'A.esm=A.esm|B.esp=B.esp|C.esp=C.esp|D.esp=D.esp' && $('wgPlugCells').value === 'B.esp', 'a new length: drawn again, the choice kept');
  plugins = [];
  for (const h of H.HOSTILE) {
    mods = [h.text]; plugins = [h.text, h.text + '2']; T.review = h.text; $('wgPlugCells').innerHTML = ''; T.fillPluginLists();
    H.inert(t, 'plugin selects, ' + h.id, d.body, [h.text]);
  }
  mods = H.HOSTILE.map((h) => h.text); plugins = H.HOSTILE.map((h) => h.text + '!'); T.review = ''; $('wgPlugCells').innerHTML = ''; T.fillPluginLists();
  golden('trv_select_hostile', G.sigOf($('wgRvMod'), L));
  golden('trv_plugcells_hostile', G.sigOf($('wgPlugCells'), L));
  mods = []; plugins = []; T.review = '';

  // ---- the review's state line
  const picksOf = (kinds) => kinds.map((k) => ({ mark: k }));
  w.App.R.pickables = picksOf(['added', 'added', 'changed', 'reverted', 'restored', 'restored', 'restored', 'bogus', null]);
  T.review = 'Mod.esp'; T.without = false; T.reviewMarks();
  golden('trv_stats_with', G.sigOf($('wgRvStats'), L));
  T.without = true; T.reviewMarks();
  golden('trv_stats_without', G.sigOf($('wgRvStats'), L));
  t.ok(/Mod\.esp left out: .*1 changed back.* · .*3 restored/.test($('wgRvStats').textContent), 'the counts of a review without it');
  T.review = ''; T.reviewMarks(); t.ok($('wgRvStats').innerHTML === '', 'no review: the line is empty');
  for (const h of H.HOSTILE) {
    T.review = h.text;
    T.without = false; T.reviewMarks(); H.inert(t, 'review line, ' + h.id, $('wgRvStats'), [h.text]);
    T.without = true; T.reviewMarks(); H.inert(t, 'review line (without), ' + h.id, $('wgRvStats'), [h.text]);
  }
  T.review = X(0) + X(2); T.without = false; T.reviewMarks(); golden('trv_stats_hostile', G.sigOf($('wgRvStats'), L));
  T.without = true; T.reviewMarks(); golden('trv_stats_hostile_without', G.sigOf($('wgRvStats'), L));
  T.review = ''; T.without = false; T.reviewMarks();

  // ---- the checks' list
  const acts = [], focused = [];
  T.focus = (p, inspect) => { focused.push(p.id + ':' + inspect); };
  const checks = (rows) => { T.floating = () => rows; T.runCheck('float', true); };
  checks([{ p: { id: 'a' }, label: 'Ashlander tent', note: '12 above', title: 'ex_ash_tent_01' }, { p: { id: 'b' }, label: 'Rock', note: '', title: '' }, { label: 'Only a label', act: () => acts.push('act') }, { label: 'No title', note: '4 below' }]);
  golden('trv_check', G.sigOf($('wgChkList'), L));
  t.ok($('wgChkList').hidden === false && $('wgChkStats').textContent === '4 objects floating or buried', 'the list is shown, with its count');
  $('wgChkList').querySelectorAll('.it')[0].onclick(); $('wgChkList').querySelectorAll('.it')[2].onclick(); $('wgChkList').querySelectorAll('.it')[3].onclick();
  t.ok(focused.join() === 'a:true' && acts.join() === 'act', 'a row opens its object or runs its action');
  checks([]); t.ok($('wgChkList').hidden === true && $('wgChkList').innerHTML === '' && $('wgChkStats').textContent === 'No objects floating or buried in the loaded cells.', 'none: hidden and empty');
  checks(Array.from({ length: 310 }, (_, i) => ({ p: { id: 'o' + i }, label: 'L' + i, note: 'n' + i })));
  t.ok($('wgChkList').children.length === 300 && /first 300 listed/.test($('wgChkStats').textContent), 'three hundred rows at most');
  golden('trv_check_cut_head', G.sigOf($('wgChkList').children[0], L));
  for (const h of H.HOSTILE) { checks([{ p: { id: 'x' }, label: h.text, note: h.text, title: h.text }]); H.inert(t, 'check list, ' + h.id, $('wgChkList'), [h.text]); }
  checks(H.HOSTILE.map((h, i) => ({ p: { id: 'h' + i }, label: h.text, note: i % 2 ? X(i + 1) : '', title: X(i + 2) })));
  golden('trv_check_hostile', G.sigOf($('wgChkList'), L));
  T.runCheck('clear'); t.ok($('wgChkList').hidden === true && $('wgChkList').innerHTML === '' && $('wgChkStats').textContent === '', 'clear');
};
