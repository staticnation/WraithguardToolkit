/* The cell picker's region bar (src/70_wg_regions.js `bar`): the tool buttons, the colour swatch, the region list and
   the Make cells box, kept as golden files made on the string-built code (DOM API slice 14, DOM-API-PLAN.md); a
   region's id and name shown as text whatever they hold; and the wiring (tool, region and Make cells). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/70_wg_regions.js'], html: '<div id="cellView"><div id="cellMap"></div></div>' });
  w.eval('if(typeof App==="undefined") var App={}; var WgEditor={ canEdit:()=>globalThis.__can };');
  const can = (v) => { w.__can = v; };
  const R = w.WgRegions;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const bar = () => d.getElementById('cellRegionBar');
  const LIST = [{ id: 'Bitter Coast Region', name: 'Bitter Coast', color: [200, 90, 40] }, { id: 'ascadian isles region', name: '', color: [0, 0, 0] }, { id: 'Grazelands Region', name: 'Grazelands' }];
  const show = (o) => { Object.assign(R, { on: true, tool: 'look', region: '', makeCells: true, list: LIST }, o); R.bar(); return bar(); };

  // Off: no bar made.
  R.on = false; R.bar();
  t.ok(bar() === null, 'no bar while Regions is off');

  can(true);
  golden('regions_look', G.sigOf(show({}), L));
  t.ok(bar().previousElementSibling === null && bar().nextElementSibling === d.getElementById('cellMap'), 'the bar made before the map');
  golden('regions_paint_region', G.sigOf(show({ tool: 'paint', region: 'bitter coast region' }), L));
  golden('regions_box_unmatched', G.sigOf(show({ tool: 'box', region: 'Nowhere', makeCells: false }), L));
  can(false);
  golden('regions_cannot_edit', G.sigOf(show({ tool: 'look', region: 'Grazelands Region' }), L));
  t.ok([...bar().querySelectorAll('[data-tool]')].map(b => b.disabled).join() === 'false,true,true', 'Paint and Make exteriors need the Editor');
  t.ok(bar().querySelector('#cellRegionPick').value === 'Grazelands Region' && bar().querySelector('#cellRegionMake').checked === true, 'region and Make cells as set');
  can(true);

  // The bar is rebuilt in place, and hidden when off.
  const b0 = show({}); const b1 = show({ tool: 'paint' });
  t.ok(b0 === b1 && d.querySelectorAll('#cellRegionBar').length === 1, 'one bar, rebuilt');
  R.on = false; R.bar(); t.ok(bar().hidden === true, 'hidden when off');

  // Wiring.
  show({});
  bar().querySelector('[data-tool="paint"]').onclick();
  t.ok(R.tool === 'paint' && bar().querySelector('[data-tool="paint"]').classList.contains('pri'), 'a tool button chooses the tool and the bar shows it');
  t.ok(/Drag over cells/.test(d.getElementById('cellRegionSt').textContent), 'the hint said');
  bar().querySelector('#cellRegionPick').value = 'Grazelands Region'; bar().querySelector('#cellRegionPick').onchange({ target: bar().querySelector('#cellRegionPick') });
  t.ok(R.region === 'Grazelands Region' && bar().querySelector('#cellRegionPick').value === 'Grazelands Region', 'a region chosen is kept through the rebuild');
  bar().querySelector('#cellRegionMake').checked = false; bar().querySelector('#cellRegionMake').onchange({ target: bar().querySelector('#cellRegionMake') });
  t.ok(R.makeCells === false, 'Make cells follows its box');

  // A region's id and name are text, whatever they hold (they come from a mod's REGN).
  for (const h of H.HOSTILE) {
    const b = show({ tool: 'paint', list: [{ id: h.text, name: h.text, color: [10, 20, 30] }, { id: h.text + '2', name: '' }], region: h.text });
    H.inert(t, 'regions, ' + h.id, b, [h.text]);
    t.ok(b.querySelectorAll('option').length === 3 && b.querySelector('#cellRegionPick').options[1].value === h.text, 'regions, ' + h.id + ': the id is the option\'s value whole');
  }
  golden('regions_hostile', G.sigOf(show({ tool: 'box', region: H.HOSTILE[0].text, list: H.HOSTILE.map((h, i) => ({ id: h.text, name: i % 2 ? h.text : '' })) }), L));
};
