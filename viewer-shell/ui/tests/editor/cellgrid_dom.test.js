/* The render window's cell labels (src/68_wg_cellgrid.js `build`): a name (or none), the grid and the region of each
   exterior cell, kept as golden files made on the string-built code (DOM API slice 14, DOM-API-PLAN.md); a cell's name
   and region shown as text whatever they hold. */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/68_wg_cellgrid.js'], html: '<div id="host"><canvas id="cv"></canvas></div>' });
  w.eval('var OvlLines=class{ seg(){} };');
  const calls = [];
  w.eval('if(typeof App==="undefined") var App={};');
  w.App.R = { cv: d.getElementById('cv'), setOverlay: (k, v) => calls.push([k, v && 'lines']), groundZ: () => 0 };
  const CG = w.WgCellGrid, host = d.getElementById('host');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const labels = () => d.querySelector('.wgCellNames');
  const draw = (cells) => { CG.clear(); CG.build({ origin: [0, 0], cells }); return labels(); };

  // Named, unnamed, blank-named, with and without a region; an interior is skipped.
  let box = draw([
    { kind: 'ext', gx: 0, gy: 0, name: 'Seyda Neen', region: 'Bitter Coast Region' },
    { kind: 'ext', gx: 1, gy: -1, name: '', region: '' },
    { kind: 'ext', gx: -3, gy: 2, name: '   ', region: 'Ascadian Isles Region' },
    { kind: 'ext', gx: 5, gy: 5, name: ' Vivec ' },
    { kind: 'int', name: 'Arrille\'s Tradehouse', gx: 9, gy: 9 },
  ]);
  golden('cellgrid_ordinary', G.sigOf(box, L));
  t.ok(box.children.length === 4 && CG._labels.length === 4, 'a label for each exterior cell, none for the interior');
  t.ok(box.children[0].className === 'wgCellName' && box.children[0].querySelector('b').textContent === 'Seyda Neen', 'the name in a <b>');
  t.ok(box.children[1].querySelector('b') === null && box.children[1].textContent === '(1, -1)', 'no name: the grid alone');
  t.ok(CG._labels[0].el === box.children[0], 'the labels the camera places are these elements');

  // No cells, or an interior scene: no labels box.
  box = draw([]);
  golden('cellgrid_empty', G.sigOf(box, L));

  // A name and a region are text, whatever they hold.
  for (const h of H.HOSTILE) {
    box = draw([{ kind: 'ext', gx: 2, gy: 3, name: h.text, region: h.text }]);
    H.inert(t, 'cellgrid, ' + h.id, box, [h.text]);
    t.ok(box.children[0].querySelector('.r').textContent === h.text, 'cellgrid, ' + h.id + ': the region whole');
  }
  box = draw(H.HOSTILE.map((h, i) => ({ kind: 'ext', gx: i, gy: 0, name: h.text, region: h.text })));
  golden('cellgrid_hostile', G.sigOf(box, L));
  CG.clear();
};
