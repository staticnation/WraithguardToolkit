/* The Land view's painted mask (the Mask mode) held against the texture brush and the vertex
   color brush: inside mode limits a stroke to the mask, outside mode keeps it out, Invert
   turns the mask round, Clear removes it. (The height brush's use of it is in land_mask.) */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend' },
    engine: (c) => c === 'editor_tags' ? [] : c === 'editor_records' ? { plugins: [], rows: [] }
      : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {},
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w } = p;
  w.eval(`var BrushSize={pos:()=>50, radius:()=>1200}; var DEFAULT_LTEX='_land_default'; var DEFAULT_LAND_HEIGHT=-2048; var GameData={};`);
  w.eval(require('./harness').source('src/72_wg_landbrush.js'));
  w.eval(require('./harness').source('src/67_wg_land.js'));
  const L = w.WgLand;
  w.WgEditor.ask = async () => ({});
  w.WgEditor.refreshPending = async () => {};
  w.WgEditor.canEdit = () => true;
  L.rebuild = () => {};
  L.renormal = () => {};

  const N = 65, TS = 16;
  const ids = []; for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) ids.push('road');
  const cell = () => ({ kind: 'ext', gx: 0, gy: 0, heights: new w.Float32Array(N * N), normals: new w.Float32Array(N * N * 3), colours: null, layers: [], _landIds: ids.slice() });
  const fresh = () => { w.App._scene = { origin: [0, 0], cells: [cell()], chunks: [] }; L._edited.clear(); L.dirty.clear(); L._before = null; L._stroke = null; };
  const c0 = () => w.App._scene.cells[0];
  const tex = (tx, ty) => c0()._landIds[ty * TS + tx];
  const red = (vx, vy) => c0().colours ? c0().colours[(vy * N + vx) * 3 + 1] : 255;   // green channel: 255 untouched, 0 painted red
  L.preview = true; L.strength = 100; L.feather = 0; L.b.falloff = 'flat';
  L.b.mask = 'off'; L.b.maskTex = []; L.b.pmask = 'off';
  L.texture = 'rock'; L.color = '#ff0000'; L.b.blend = 'mix';
  fresh(); L.panel();
  const m = () => L.pmaskCells.get('0,0');
  const paintMask = () => { L.mode = 'mask'; L._stroke = null; L.paint([2048, 4096, 0]); };   // round vertex (16, 32)
  const strokeAt = (mode) => { L.mode = mode; L._stroke = null; L.paint([3072, 4096, 0]); };   // round vertex (24, 32), half in the mask

  // The mask is painted, and moves no ground.
  paintMask();
  t.ok(m() && m()[32 * N + 16] === 255 && m()[32 * N + 60] === 0, 'the Mask mode paints the mask under the brush');
  t.ok(tex(4, 8) === 'road' && !c0().colours, 'painting the mask changes no texture or color');
  const painted = m().slice();

  // Texture stroke. The stroke reaches texture cells 4-7; their center vertices (18, 22) are
  // inside the mask, (26, 30) outside.
  L.b.pmask = 'only';
  strokeAt('texture');
  t.ok(['4', '5'].every(x => tex(+x, 8) === 'rock'), 'inside mode: texture cells in the mask take the texture');
  t.ok(['6', '7'].every(x => tex(+x, 8) === 'road'), 'inside mode: those outside it keep theirs');
  fresh(); L.pmaskCells.set('0,0', painted.slice()); L.b.pmask = 'not';
  strokeAt('texture');
  t.ok(['4', '5'].every(x => tex(+x, 8) === 'road'), 'outside mode: texture cells in the mask are left alone');
  t.ok(['6', '7'].every(x => tex(+x, 8) === 'rock'), 'outside mode: those outside it take the texture');

  // Vertex color stroke.
  fresh(); L.pmaskCells.set('0,0', painted.slice()); L.b.pmask = 'only';
  strokeAt('color');
  t.ok(red(20, 32) === 0 && red(30, 32) === 255, 'inside mode: color goes on inside the mask only (' + red(20, 32) + ', ' + red(30, 32) + ')');
  fresh(); L.pmaskCells.set('0,0', painted.slice()); L.b.pmask = 'not';
  strokeAt('color');
  t.ok(red(20, 32) === 255 && red(30, 32) === 0, 'outside mode: color stays out of the mask (' + red(20, 32) + ', ' + red(30, 32) + ')');

  // Off: everywhere.
  fresh(); L.pmaskCells.set('0,0', painted.slice()); L.b.pmask = 'off';
  strokeAt('color');
  t.ok(red(20, 32) === 0 && red(30, 32) === 0, 'mask switch off: color goes on both sides');

  // Invert turns the mask round: what was inside is now outside.
  fresh(); L.pmaskCells.set('0,0', painted.slice()); L.b.pmask = 'only';
  L.pmaskInvert();
  t.ok(m()[32 * N + 16] === 0 && m()[32 * N + 60] === 255, 'Invert: masked becomes clear and clear becomes masked');
  strokeAt('texture');
  t.ok(['4', '5'].every(x => tex(+x, 8) === 'road') && ['6', '7'].every(x => tex(+x, 8) === 'rock'), 'after Invert, inside mode paints where the mask was not');

  // Clear removes it: with nothing painted the switch is no mask.
  w.document.getElementById('wgLandPMaskClear').click();
  t.ok(L.pmaskCells.size === 0, 'Clear empties the mask');
  fresh(); L.b.pmask = 'only';
  strokeAt('texture');
  t.ok(['4', '5', '6', '7'].every(x => tex(+x, 8) === 'rock'), 'with nothing painted, inside mode is no mask for the texture brush');
  fresh(); strokeAt('color');
  t.ok(red(20, 32) === 0 && red(30, 32) === 0, 'and none for the color brush');
  L.b.pmask = 'off';
};
