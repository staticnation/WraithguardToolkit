/* The Land panel's markup (src/67_wg_land.js `panel`, `drawTex`, `show`'s mask list, `drawPatch`),
   as the wrapped panel (87_wg_land_qol.js adds its sections to it): the panel in each mode and tool
   it branches on, with the mask on, the overlays set, the preview lit; the texture list (selected
   row, a filter, no match), the mask list and the patch's cell list (empty and filled), kept as
   golden files made on the string-built code (DOM API slice, DOM-API-PLAN.md); and the texture
   ids, the cells' names shown as text. The panel has no disabled control: none is covered. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L2 = { layout: true };

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend' },
    engine: (c) => c === 'editor_tags' ? [] : c === 'editor_records' ? { plugins: [], rows: [] }
      : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {},
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w, d } = p;
  const src = require('./harness').source;
  w.eval(`var BrushSize={pos:()=>50, radius:()=>1200}; var DEFAULT_LTEX='_land_default'; var DEFAULT_LAND_HEIGHT=-2048; var GameData={ltex:new Map()};`);
  w.eval(src('src/72_wg_landbrush.js'));
  w.eval(src('src/67_wg_land.js'));
  w.eval(src('src/87_wg_land_qol.js'));
  const L = w.WgLand;
  const asked = [];
  w.WgEditor.ask = async (name, body) => { asked.push([name, body]); return {}; };
  w.WgEditor.refreshPending = async () => {};
  w.WgEditor.canEdit = () => true;
  L.rebuild = () => {}; L.renormal = () => {}; L.applyOverlays = () => {};
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const base = JSON.stringify({ b: L.b, ov: L.ov });
  const reset = () => {
    const o = JSON.parse(base);
    for (const k of Object.keys(L.b)) delete L.b[k];
    Object.assign(L.b, o.b); Object.assign(L.ov, o.ov);
    L.mode = 'height'; L.tool = 'raise'; L.texture = ''; L.color = '#806040'; L.preview = false; L._picking = false;
    L.pmaskCells.clear(); L.strength = 40; L.feather = 60;
    w.GameData.ltex = new w.Map();
    w.App._scene = { origin: [0, 0], cells: [], chunks: [] };
    L._edited.clear(); L.dirty.clear();
  };
  const panel = () => d.getElementById('wgLandDock');
  const shape = (name) => { L.panel(); golden(name, G.sigOf(panel(), L2)); };
  const tex = (ids) => { w.GameData.ltex = new w.Map(ids.map((id) => [id, { id }])); };

  // The panel in each mode (the Height one with its Raise tool).
  for (const m of ['height', 'texture', 'color', 'mask']) { reset(); tex(['Rock', 'Grass', 'Sand']); L.texture = 'Grass'; L.mode = m; shape('land_mode_' + m); }

  // Each tool shows its own settings; the wrapped panel and all.
  for (const [k] of L.TOOLS) { reset(); L.tool = k; shape('land_tool_' + k); }
  reset(); L.tool = 'smooth'; L.b.smooth = 'wide'; shape('land_smooth_wide');
  reset(); L.tool = 'flatten'; L.b.flatTarget = 'fixed'; L.b.flatHeight = 120; L.b.flatOnly = 'up'; shape('land_flatten_fixed');
  reset(); L.tool = 'noise'; L.b.noiseSeed = 4242; shape('land_noise_seed');

  // The texture mask on, with ids named: "only", "not"; off in the Texture and Mask modes.
  reset(); tex(['Rock', 'Grass']); L.b.mask = 'only'; L.b.maskTex = ['Rock', 'Grass']; L.b.maskEdge = 'drawn'; shape('land_mask_only');
  reset(); L.b.mask = 'not'; L.b.maskTex = ['Rock']; L._picking = 'mask'; shape('land_mask_not_one');
  reset(); L.b.mask = 'only'; L.b.maskTex = []; shape('land_mask_empty');
  reset(); L.b.mask = 'only'; L.b.maskTex = ['Rock']; L.mode = 'texture'; shape('land_mask_texmode');

  // The painted mask, its lists, the preview lit, the pick lit, a feather and a strength.
  reset(); L.b.pmask = 'only'; L.b.pshow = true; L.pmaskCells.set('0,0', new w.Uint8Array(65 * 65)); shape('land_pmask_only');
  reset(); L.b.pmask = 'not'; shape('land_pmask_not');
  reset(); L.preview = true; L._picking = true; L.strength = 150; L.feather = 20; L.sizePos = 70; shape('land_preview_pick');

  // The overlays: set, and the relief map's.
  reset(); Object.assign(L.ov, L.OV_DEFAULT, { hillGrey: true, lights: 3, az: 90, alt: 30, interval: 16 }); shape('land_ov_relief');
  reset(); Object.assign(L.ov, { tint: 'rainbow', lights: 6, contours: true, interval: 8 }); shape('land_ov_rainbow');

  // The wrapped panel's own parts survive the swap: ids the QoL batch hooks onto.
  reset(); L.panel();
  for (const id of ['wgLandPatchS', 'wgLandModes', 'wgLandColor', 'wgLandMirror', 'wgLandRoad', 'wgLandRules', 'wgLandHmap', 'wgLandHist', 'wgLandColPick', 'wgLandCells', 'wgLandDone'])
    t.ok(d.getElementById(id), 'the panel has #' + id);
  t.ok(panel().querySelector('#wgLandColor .lrow').lastChild.id === 'wgLandColPick', 'the Pick button last in the color row');
  t.ok(panel().querySelector('#wgLandPatchS').previousElementSibling.id === 'wgLandHist', 'the QoL sections before the patch section');

  // The texture list: the selected one lit, a filter, nothing matching.
  reset(); tex(['Rock', 'Grass', 'Sand', 'Grass Dark']); L.texture = 'Grass'; L.mode = 'texture'; L.panel();
  const list = () => d.getElementById('wgLandTexList');
  golden('land_texlist', G.sigOf(list(), L2));
  t.ok(list().querySelector('.ltex.on').dataset.id === 'Grass' && list().querySelectorAll('.ltex').length === 4, 'the chosen row lit');
  const f = d.getElementById('wgLandTexF'); f.value = 'dark'; f.oninput();
  golden('land_texlist_filter', G.sigOf(list(), L2));
  f.value = 'zzz'; f.oninput();
  golden('land_texlist_none', G.sigOf(list(), L2));
  t.ok(list().querySelector('.hint') && !list().querySelector('.ltex'), 'the hint when none match');
  f.value = '';
  f.oninput();
  list().querySelector('[data-id="Sand"]').onclick();
  t.ok(L.texture === 'Sand' && list().querySelector('.ltex.on').dataset.id === 'Sand', 'a click chooses a texture');
  list().querySelector('[data-id="Rock"]').onmouseenter();
  t.ok(d.getElementById('wgLandTexTip') && !d.getElementById('wgLandTexTip').hidden, 'a hover shows the card');
  list().querySelector('[data-id="Rock"]').onmouseleave();

  // The mask list: its rows take a texture out.
  reset(); tex(['Rock', 'Grass']); L.b.mask = 'only'; L.b.maskTex = ['Rock', 'Grass']; L.panel();
  const ml = () => d.getElementById('wgLandMaskList');
  golden('land_masklist', G.sigOf(ml(), L2));
  t.ok(ml().querySelectorAll('.ltex.on[data-mid]').length === 2 && ml().style.display === '', 'two rows, the list shown');
  ml().querySelector('[data-mid="Rock"]').onclick();
  t.ok(L.b.maskTex.join() === 'Grass' && ml().querySelectorAll('[data-mid]').length === 1, 'a row takes its texture out');
  ml().querySelector('[data-mid="Grass"]').onclick();
  golden('land_masklist_empty', G.sigOf(ml(), L2));
  t.ok(ml().style.display === 'none', 'the empty list hidden');

  // The cell list: empty, filled; the buttons.
  reset(); L.panel(); await p.wait(20);   // the panel's own drawPatch(null) lands first
  const cl = () => d.getElementById('wgLandCells');
  await L.drawPatch([]);
  golden('land_cells_empty', G.sigOf(cl(), L2));
  t.ok(cl().querySelector('.hint') && !cl().querySelector('.lcell'), 'the empty line');
  await L.drawPatch([{ cell: '(0, 0)' }, { cell: '(-3, 4)' }, { cell: 'Balmora, Temple' }, { cell: '' }, {}]);
  golden('land_cells', G.sigOf(cl(), L2));
  t.ok(cl().querySelectorAll('.lcell').length === 3 && cl().querySelectorAll('[data-go]').length === 3 && cl().querySelectorAll('[data-out]').length === 3, 'three rows with two buttons each');
  w.App.cellSel = null; w.schedulePreview = () => {};
  cl().querySelector('[data-go="(-3, 4)"]').onclick();
  t.ok(w.App.cellSel && w.App.cellSel.x === -3 && w.App.cellSel.y === 4, 'Go selects the cell');
  asked.length = 0;
  L.sync = async () => {};
  await cl().querySelector('[data-out="(0, 0)"]').onclick();
  t.ok(asked.some(([n, b]) => n === 'editRevert' && b.tag === 'LAND' && b.id === '(0, 0)'), 'the cross reverts the cell');

  // Hostile strings: texture ids and cell names are text.
  const hs = H.HOSTILE.map((h) => h.text);
  reset(); tex(hs); L.b.mask = 'only'; L.b.maskTex = hs.slice(); L.mode = 'texture'; L.texture = hs[2]; L.panel();
  H.inert(t, 'texture list', list(), hs);
  golden('land_texlist_hostile', G.sigOf(list(), L2));
  L.mode = 'height'; L.panel();
  H.inert(t, 'mask list', ml(), hs);
  golden('land_masklist_hostile', G.sigOf(ml(), L2));
  H.inert(t, 'whole panel', panel(), []);
  L._drawTex(); L._show(); await p.wait(20);
  await L.drawPatch(hs.map((x) => ({ cell: x })));
  H.inert(t, 'cell list', cl(), hs);
  golden('land_cells_hostile', G.sigOf(cl(), L2));
  t.ok(cl().querySelectorAll('.lcell').length === hs.length, 'a row each');
  const rows = [...cl().querySelectorAll('.lcell')];
  t.ok(rows.every((r, i) => r.querySelector('[data-go]').dataset.go === hs[i] && r.querySelector('[data-out]').dataset.out === hs[i]), 'the data attributes hold the whole name');
  const mrows = [...ml().querySelectorAll('[data-mid]')];
  t.ok(mrows.every((r, i) => r.dataset.mid === hs[i]), 'the mask rows hold the whole id');
  reset();
};
