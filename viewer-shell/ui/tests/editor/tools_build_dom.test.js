/* The Preview's four tool panes (src/48_wg_tools.js `buildPanes`, with `row` and `sw`): Review, Landscape, Overlays and
   Links, kept as golden files made on the string-built code (DOM API slice 48, DOM-API-PLAN.md). The panes are the
   page's own fixed text (nothing from a mod, a plugin or the engine goes into them); the golden is what says the
   calls build the same elements, and the wiring checks say every control the page finds is still found and set up. */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/48_wg_tools.js'], engine: () => ({}), answer: () => ({}),
    html: '<div id="wgReviewPane"></div><div id="wgLandPane"></div><div id="wgOverlayPane"></div><div id="wgLinksPane"></div>' });
  const T = w.WgTools;
  const $ = (id) => d.getElementById(id);
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const calls = [];
  for (const m of ['copySpot', 'saveReport', 'landMarks', 'overlay', 'setMeasure', 'drawNav', 'reload', 'runCheck', 'whereUsed']) T[m] = (...a) => { calls.push(m + ':' + a.join(',')); };
  T.buildPanes();
  for (const id of ['wgReviewPane', 'wgLandPane', 'wgOverlayPane', 'wgLinksPane']) golden('tpn_' + id, G.sigOf($(id), L));

  // the controls the page finds, and what they do
  const ids = ['wgRvMod', 'wgRvWith', 'wgRvWithout', 'wgRvStats', 'wgChkStats', 'wgChkList', 'wgLand', 'wgLandMarks', 'wgLandStats', 'wgOvPathgrid', 'wgOvNavmesh', 'wgNavRow', 'wgNavAgent', 'wgNavPick', 'wgNavNote', 'wgOvLights', 'wgOvCollision', 'wgOvDoors', 'wgOvMarkers', 'wgOvReach', 'wgOvMeasure', 'wgCopySpot', 'wgReport', 'wgViews', 'wgUseKind', 'wgUseName', 'wgUseGo', 'wgUseStats', 'wgUseList', 'wgPlugCells', 'wgPlugGo'];
  t.ok(ids.every((id) => $(id) && d.querySelectorAll('#' + id).length === 1), 'every control is there once');
  t.ok($('wgNavRow').hidden === true && $('wgChkList').hidden === true && $('wgUseList').hidden === true, 'the nav row and the two lists start hidden');
  t.ok($('wgRvMod').options.length === 1 && $('wgRvMod').value === '' && $('wgLand').options.length === 5 && $('wgUseKind').options.length === 3 && $('wgPlugCells').options.length === 0, 'the selects start as they were');
  t.ok([...d.querySelectorAll('[data-chk]')].map((b) => b.dataset.chk).join() === 'float,dupes,moved,missing,clear', 'the five check buttons');
  d.querySelector('[data-chk="moved"]').onclick(); t.ok(calls.pop() === 'runCheck:moved', 'a check button runs its check');
  $('wgLand').value = 'resolve'; $('wgLand').onchange({ target: $('wgLand') }); t.ok(T.land === 'resolve' && calls.pop() === 'reload:', 'the ground strategy is chosen');
  $('wgOvLights').checked = true; $('wgOvLights').onchange(); t.ok(T.ovl.lights === true && calls.pop() === 'overlay:lights', 'an overlay switch');
  t.ok($('wgOvPathgrid').closest('label.sw') && $('wgOvPathgrid').nextElementSibling.className === 'tr' && $('wgOvPathgrid').closest('label').title !== '', 'a switch is a label with its track and its title');
  $('wgOvMeasure').onclick(); t.ok(calls.pop() === 'setMeasure:true', 'Measure');
  $('wgCopySpot').onclick(); $('wgReport').onclick(); t.ok(calls.join() === 'copySpot:,saveReport:', 'the two link buttons'); calls.length = 0;
  $('wgUseKind').value = 'texture'; $('wgUseName').value = 'x'; $('wgUseGo').onclick(); t.ok(calls.pop() === 'whereUsed:texture,x', 'Find asks where it is used');
  t.ok(['wgLandPane', 'wgOverlayPane', 'wgLinksPane', 'wgReviewPane'].map((p) => d.querySelectorAll('#' + p + ' .row').length).join() === '2,7,3,1', 'the rows of each pane ' + ['wgLandPane', 'wgOverlayPane', 'wgLinksPane', 'wgReviewPane'].map((p) => d.querySelectorAll('#' + p + ' .row').length).join());
};
