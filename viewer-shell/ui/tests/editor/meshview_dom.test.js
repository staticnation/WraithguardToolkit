/* The mesh viewer's drawings (src/41_wg_meshview.js): the selected block's fields (`select`), the maps' switches
   (`mapList`), the shapes list (`shapeList`) and the textures list `render` writes, kept as golden files made on the
   string-built code (DOM API slice 52, DOM-API-PLAN.md); every block type, field name, kind and value, pending edit,
   map, shape name, version label, texture and error shown as text whatever it holds; the wiring (a field edit queues,
   a map switch, a shape isolates). The panel (`panel`, with `treeHtml` and `drawOrderHtml`, DOM API slice 53): the versions, the view, light, maps and
   alpha controls, the block tree and the draw-order table, every label, path, block type, name, note and shape
   shown as text, and the wiring (the tree selects, the layout and view buttons, Optimize, Save). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/41_wg_meshview.js'], engine: () => ({}), answer: () => ({}),
    html: '<div id="vpwrap"></div><div id="mvTree"><div class="nb" data-bi="1"></div><div class="nb" data-bi="2"></div></div><div id="mvFields"></div><div id="mvMaps"></div><div id="mvShapes"></div><div id="mvStats"></div><div id="mvTex"></div><div id="mvColN"></div><div id="mvSaveSt"></div>' });
  const V = w.WgMeshView;
  const $ = (id) => d.getElementById(id);
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  w.schedulePreview = () => { };

  // ---- the selected block's fields
  const fld = (name, kind, value, editable) => ({ name, kind, value, editable });
  const blocks = (b) => { V.list = [Object.assign({ path: 'meshes/x.nif', label: 'X', edit: false, inspect: { blocks: { 1: b, 2: { type: 'NiNode', fields: [] } } } }, {})]; V.idx = 0; };
  const BLK = { type: 'NiTriShapeData', fields: [fld('Num Vertices', 'u16', 24, true), fld('Name', 'string', 'a "name"', true), fld('Has Normals', 'bool32', true, true), fld('Scale', 'f32', 1.5, true), fld('Empty', 'string', null, true),
    fld('Bound', 'vec3', '1, 2, 3', false), fld('Flags', 'u32', 7, false), fld('Nothing', 'u8', null, false)] };
  V.pending = {};
  blocks(BLK); V.list[0].edit = true; V.select(1);
  golden('mvf_edit', G.sigOf($('mvFields'), L));
  t.ok($('mvTree').querySelector('.nb[data-bi="1"]').classList.contains('sel') && V.sel === 1, 'the block is marked in the tree');
  V.list[0].edit = false; V.select(1); golden('mvf_readonly', G.sigOf($('mvFields'), L));
  V.list[0].edit = true; blocks({ type: 'NiNode', fields: [fld('A', 'u8', 1, false)] }); V.list[0].edit = true; V.select(1); golden('mvf_onlystructure', G.sigOf($('mvFields'), L));
  blocks({ type: 'NiNode', fields: [fld('A', 'u8', 1, true)] }); V.list[0].edit = true; V.select(1); golden('mvf_onlyeditable', G.sigOf($('mvFields'), L));
  blocks({ type: 'NiNode', fields: [] }); V.select(1); golden('mvf_nofields', G.sigOf($('mvFields'), L));
  V.select(9); golden('mvf_noblock', G.sigOf($('mvFields'), L));
  blocks(BLK); V.list[0].edit = true; V.pending = { '1:Num Vertices': { op: 'set_field', value: 99 }, '1:Name': { op: 'set_field', value: 'renamed' }, '1:Has Normals': { op: 'set_field', value: false } };
  V.select(1); golden('mvf_pending', G.sigOf($('mvFields'), L));
  t.ok($('mvFields').querySelectorAll('.orirow.dirty').length === 3, 'a pending edit marks its row');
  V.pending = {}; V.select(1);
  const inp = (n) => [...$('mvFields').querySelectorAll('[data-f]')].find((e) => e.dataset.f === n);
  inp('Num Vertices').value = '40'; inp('Num Vertices').onchange(); inp('Scale').value = 'x'; inp('Scale').onchange(); inp('Has Normals').checked = false; inp('Has Normals').onchange();
  t.ok(V.pending['1:Num Vertices'].value === 40 && !('1:Scale' in V.pending) && inp('Scale').classList.contains('bad') && V.pending['1:Has Normals'].value === false && inp('Num Vertices').closest('.orirow').classList.contains('dirty'), 'an edit queues, a bad number does not');
  V.pending = {};
  for (const h of H.HOSTILE) {
    blocks({ type: h.text, fields: [fld(h.text, h.text, h.text, true), fld(h.text + '2', h.text, h.text, false)] }); V.list[0].edit = true; V.pending = { ['1:' + h.text]: { value: h.text } };
    V.select(1); H.inert(t, 'block fields, ' + h.id, $('mvFields'), [h.text]);
    t.ok(inp(h.text) && inp(h.text).dataset.f === h.text && inp(h.text).dataset.kind === h.text && (h.text.includes('\n') || inp(h.text).value === h.text), 'the name, kind and value stay whole in ' + h.id);
  }
  V.pending = {};
  blocks({ type: X(0), fields: H.HOSTILE.map((h, i) => fld(h.text, X(i + 1), i % 2 ? h.text : null, i % 3 !== 0)) }); V.list[0].edit = true; V.select(1); golden('mvf_hostile', G.sigOf($('mvFields'), L));
  V.list[0].edit = false; V.select(1); golden('mvf_hostile_readonly', G.sigOf($('mvFields'), L));

  // ---- the maps
  const part = (o) => Object.assign({ name: 'shape', idx: new Uint16Array(6), pos: new Float32Array(12), uv: new Float32Array(8) }, o);
  V.shapes = [{ key: '0:0', version: 0, label: 'A', part: part({ glNrm: 1, glSpec: 1 }) }, { key: '0:1', version: 0, label: 'A', part: part({ glNrm: 1, glow: 1, env: 1 }) }];
  V.mapsOff = { specular: true };
  V.mapList(); golden('mvm_maps', G.sigOf($('mvMaps'), L));
  const cbs = $('mvMaps').querySelectorAll('[data-map]'); w.App.R.opts = {}; cbs[0].checked = false; cbs[0].onchange();
  t.ok([...cbs].map((c) => c.dataset.map + ':' + c.checked).join() === 'normal:false,specular:false,glow:true,env:true' && V.mapsOff.normal === true, 'a switch per map used, each counting its shapes; a click turns one off');
  V.shapes = [{ key: '0:0', version: 0, label: 'A', part: part({}) }]; V.mapList(); t.ok($('mvMaps').textContent === 'none beyond the base texture', 'no maps');

  // ---- the shapes
  V.shapes = [{ key: '0:0', version: 0, label: 'Vivec', part: part({ name: 'Tri 1', tex: 'a.dds', col: new Uint8Array(3), twoSided: true, alphaThreshold: 128 }) },
    { key: '0:1', version: 0, label: 'Vivec', part: part({ name: '', uvAnim: 1, unlit: true, uv: null, matAlpha: 0.5 }) },
    { key: '1:0', version: 1, label: 'Mod B', part: part({ name: 'Tri 1', glNrm: 1, glSpec: 1, gloss: 1, detail: 1, dark: 1, glow: 1, decal: 1, env: 1, bump: 1 }) }];
  V.solo = null; V.shapeList(); golden('mvs_multi', G.sigOf($('mvShapes'), L));
  t.ok($('mvStats').textContent === '3 shape(s), 6 triangles, 12 vertices', 'the stats line');
  V.shapes = V.shapes.slice(0, 2); V.solo = '0:1'; V.shapeList(); golden('mvs_one_solo', G.sigOf($('mvShapes'), L));
  const calls = []; w.App.R.setStatics = (x) => calls.push(x.length); V._all = [{ _wgShape: '0:0' }, { _wgShape: '0:1' }];
  $('mvShapes').querySelector('[data-shape="0:0"]').onclick();
  t.ok(V.solo === '0:0' && calls.join() === '1' && $('mvShapes').querySelector('[data-shape="0:0"]').classList.contains('on') && !$('mvShapes').querySelector('[data-shape="0:1"]').classList.contains('on'), 'a click isolates the shape');
  $('mvShapes').querySelector('[data-shape="0:0"]').onclick(); t.ok(V.solo === null && calls.join() === '1,2', 'again, all');
  V.shapes = []; V.shapeList(); t.ok($('mvShapes').textContent === 'none', 'none');
  V.solo = null;
  for (const h of H.HOSTILE) {
    V.shapes = [{ key: '0:0', version: 0, label: h.text, part: part({ name: h.text }) }, { key: '1:0', version: 1, label: h.text + '2', part: part({ name: h.text + '3' }) }];
    V.shapeList(); H.inert(t, 'shapes, ' + h.id, $('mvShapes'), [h.text]);
  }
  V.shapes = H.HOSTILE.map((h, i) => ({ key: i + ':0', version: i, label: h.text, part: part({ name: h.text }) })); V.shapeList(); golden('mvs_hostile', G.sigOf($('mvShapes'), L));
  V.shapes = [];

  // ---- the textures `render` lists
  const R = w.App.R;
  for (const m of ['disposeBatches', 'setBatches', 'disposeStatics', 'setStatics', 'setPickables', 'setMarkers', 'setMissing', 'setArrows', 'setCellTerrain', 'setWater', 'frameAt']) R[m] = () => { };
  R._dropVao = () => { }; R.buildStaticBatch = () => ({}); R.statics = [];
  w.refMatrix = () => new Array(16).fill(0); w.worldAabb = () => ({}); w.alphaBlend = null;
  V.alphaOverride = (p) => p;
  let infos = {};
  w.loadMesh = async (path) => infos[path] || null;
  V.on = true; V.showCol = false; V.layout = 'one'; V.solo = null; V.back = null;
  const meshes = (list, layout) => { V.list = list; V.layout = layout || 'one'; V.idx = 0; V.shown = list.map(() => true); w.App._framedKey = null; };
  const info = (tex) => ({ parts: tex.map((x) => ({ tex: x, name: 'p' })), aabb: { x0: 0, x1: 10, y0: 0, y1: 10, z0: 0, z1: 10 } });
  infos = { 'a.nif': info(['textures/a.dds', 'textures/b.dds', 'textures/a.dds', null]), 'b.nif': info([]), 'c.nif': { err: 'bad nif', parts: [] }, 'd.nif': null };
  meshes([{ path: 'a.nif', label: 'Mod A' }]); await V.render(); golden('mvt_one', G.sigOf($('mvTex'), L));
  meshes([{ path: 'b.nif', label: 'Mod B' }]); await V.render(); golden('mvt_none', G.sigOf($('mvTex'), L));
  meshes([{ path: 'c.nif', label: 'Mod C' }]); await V.render(); golden('mvt_err', G.sigOf($('mvTex'), L));
  meshes([{ path: 'd.nif', label: 'Mod D' }]); await V.render(); golden('mvt_nothing', G.sigOf($('mvTex'), L));
  meshes([{ path: 'a.nif', label: 'Mod A' }, { path: 'b.nif', label: 'Mod B' }, { path: 'c.nif', label: 'Mod C' }, { path: 'd.nif', label: 'Mod D' }], 'side'); await V.render(); golden('mvt_side', G.sigOf($('mvTex'), L));
  meshes([{ path: 'a.nif', label: 'Mod A' }, { path: 'b.nif', label: 'Mod B' }], 'overlay'); V.shown = [true, false]; await V.render(); golden('mvt_overlay_hidden', G.sigOf($('mvTex'), L));
  for (const h of H.HOSTILE) {
    infos = { 'a.nif': info([h.text, h.text + '2']), 'c.nif': { err: h.text, parts: [] } };
    meshes([{ path: 'a.nif', label: h.text }, { path: 'c.nif', label: h.text + '!' }], 'side'); await V.render(); H.inert(t, 'textures, ' + h.id, $('mvTex'), [h.text]);
  }
  infos = { 'a.nif': info(H.HOSTILE.map((h) => h.text)), 'c.nif': { err: X(3), parts: [] }, 'e.nif': info([X(4)]) };
  meshes([{ path: 'a.nif', label: X(0) }, { path: 'c.nif', label: X(1) }, { path: 'e.nif', label: X(2) }], 'side'); await V.render(); golden('mvt_hostile', G.sigOf($('mvTex'), L));
  V.on = false;

  // ---- the panel
  V.shapes = []; V.pending = {}; V.sel = null; V.solo = null; V.back = null; V.on = true;
  w.App.R.opts = {}; w.App.R.dirty = false;
  const TREE = [{ index: 0, type: 'NiNode', name: 'Scene Root', note: '', children: [{ index: 1, type: 'NiTriShape', name: 'Tri 1', note: '24 verts', children: [{ index: 2, type: 'NiTriShapeData', name: '', note: 'x', children: [] }] }, { index: 3, type: 'NiAlphaProperty', children: null }] }];
  const ORDER = [{ block: 1, shapes: ['Tri 1', 'Tri 2'], vertices: 100, triangles: 50, unused_vertices: 4, before: { acmr: 1.5, overfetch: 1.2, overdraw: 2 }, after: { acmr: 0.8, overfetch: 1.2, overdraw: 1.1 }, degenerate: 2, duplicate: 1 },
    { block: 4, shapes: [], vertices: 3, triangles: 1, skipped: 'too small', before: { acmr: 3, overfetch: null, overdraw: NaN } }, { block: 5, vertices: 9, triangles: 3, before: { acmr: 1, overfetch: 1, overdraw: 1 }, after: { acmr: 1.5, overfetch: 1, overdraw: 1 }, degenerate: 1 }];
  const mesh = (o) => Object.assign({ path: 'meshes/x.nif', label: 'Mod A', edit: false, inspect: { tree: TREE, blocks: {}, complete: true, draw_order: ORDER } }, o);
  const panel = (list, o) => { Object.assign(V, { list, idx: 0, layout: 'one', shown: list.map(() => true), viewMode: 0, alphaMode: 'file', showCol: false, light: { angle: 0.6, elevation: 0.5, key: 1.4, ambient: 0.25 }, sel: null, pending: {} }, o || {}); V.el = null; d.getElementById('meshViewPanel') && d.getElementById('meshViewPanel').remove(); V.panel(); return d.getElementById('mvBody'); };
  golden('mvp_one', G.sigOf(panel([mesh({})]), L));
  golden('mvp_one_edit', G.sigOf(panel([mesh({ edit: true })]), L));
  golden('mvp_one_edit_queued', G.sigOf(panel([mesh({ edit: true })], { pending: { optimize: { op: 'optimize' } } }), L));
  golden('mvp_readonly_incomplete', G.sigOf(panel([mesh({ inspect: { tree: TREE, blocks: {}, complete: false } })]), L));
  golden('mvp_notree', G.sigOf(panel([mesh({ inspect: { tree: [], blocks: {} } })], { viewMode: 1, alphaMode: 'cutout', showCol: true }), L));
  golden('mvp_nothing_to_gain', G.sigOf(panel([mesh({ inspect: { tree: TREE, blocks: {}, draw_order: [{ block: 1, shapes: ['A'], vertices: 1, triangles: 1, skipped: 's', before: { acmr: 1, overfetch: 1, overdraw: 1 } }] } })]), L));
  golden('mvp_no_draw_order', G.sigOf(panel([mesh({ inspect: { tree: TREE, blocks: {} } })], { viewMode: 2, alphaMode: 'opaque' }), L));
  const two = () => [mesh({ label: 'Mod A', path: 'C:/a/x.nif' }), mesh({ label: 'Mod B', path: 'C:/b/x.nif', edit: true })];
  golden('mvp_two_one', G.sigOf(panel(two(), { idx: 1 }), L));
  golden('mvp_two_side', G.sigOf(panel(two(), { layout: 'side', idx: 1 }), L));
  golden('mvp_two_overlay', G.sigOf(panel(two(), { layout: 'overlay', shown: [true, false] }), L));
  t.ok(d.getElementById('meshViewPanel').querySelector('.orihead b').textContent === 'Mesh viewer' && d.getElementById('mvBack').textContent === 'Cell map', 'the header');
  V.back = { label: 'Seyda Neen' }; panel([mesh({})]); t.ok(d.getElementById('mvBack').textContent === 'Back to cell' && d.querySelector('.orihead b').textContent === 'Seyda Neen', 'opened from a cell'); V.back = null;
  // wiring
  let b = panel(two(), { layout: 'overlay' });
  const sel = []; V.select = (i) => sel.push(i);
  b.querySelector('#mvTree').onclick({ target: b.querySelector('.nb[data-bi="2"] .ix') }); t.ok(sel.join() === '2', 'the tree selects its block');
  delete V.select;
  b.querySelector('[data-layout="side"]').onclick(); t.ok(V.layout === 'side' && d.getElementById('mvBody').querySelectorAll('input[data-shown]').length === 0, 'a layout button draws the panel again');
  b = d.getElementById('mvBody'); b.querySelector('a[data-k="1"]').onclick(); t.ok(V.idx === 1 && V.layout === 'one', 'a version is chosen');
  b = d.getElementById('mvBody'); b.querySelector('[data-view="2"]').onclick(); t.ok(V.viewMode === 2 && b.querySelector('[data-view="2"]').classList.contains('on') && !b.querySelector('[data-view="0"]').classList.contains('on'), 'a view button');
  b.querySelector('[data-alpha="opaque"]').onclick(); t.ok(V.alphaMode === 'opaque', 'an alpha button');
  b.querySelector('[data-light="key"]').value = '2'; b.querySelector('[data-light="key"]').oninput(); t.ok(V.light.key === 2, 'a light slider');
  b.querySelector('#mvCol').checked = true; b.querySelector('#mvCol').onchange(); t.ok(V.showCol === true, 'the collision switch');
  b.querySelector('#mvOpt').onclick(); t.ok(!!V.pending.optimize && b.querySelector('#mvOpt').classList.contains('on'), 'Optimize queues');
  let saved = 0; V.save = () => { saved++; }; b.querySelector('#mvSave').onclick(); delete V.save; t.ok(saved === 1, 'Save');
  const HT = (h, i) => ({ index: i, type: h.text, name: i % 2 ? h.text : '', note: i % 3 ? h.text : '', children: [{ index: 100 + i, type: X(i + 1), name: h.text, note: h.text, children: [] }] });
  for (const h of H.HOSTILE) {
    const o = [{ block: 7, shapes: [h.text, h.text + '2'], vertices: 5, triangles: 1, skipped: h.text, before: { acmr: 1 }, degenerate: 1 }, { block: 2, shapes: [h.text], vertices: 1, triangles: 1, before: { acmr: 2 }, after: { acmr: 1 }, duplicate: 2 }];
    H.inert(t, 'panel, ' + h.id, panel([mesh({ label: h.text, path: h.text, edit: true, inspect: { tree: [HT(h, 1)], blocks: {}, draw_order: o } }), mesh({ label: h.text + '2', path: h.text + '3', inspect: { tree: [HT(h, 2)], blocks: {} } })], { layout: 'side' }), [h.text]);
    H.inert(t, 'panel, one version, ' + h.id, panel([mesh({ path: h.text, label: h.text, inspect: { tree: [], blocks: {} } })]), [h.text]);
  }
  // The engine's numbers (a block's index, vertex and triangle counts) were not escaped in the old row title; the nodes
  // hold them whole (not reachable from a mod, so the goldens above do not use them: DOM-API-PLAN.md slice 53).
  for (const h of H.HOSTILE) {
    const body = panel([mesh({ inspect: { tree: TREE, blocks: {}, draw_order: [{ block: h.text, shapes: [], vertices: h.text, triangles: h.text, unused_vertices: h.text, before: { acmr: 1 }, after: { acmr: 1 } }] } }), mesh({})]);
    H.inert(t, 'draw order numbers, ' + h.id, body, []);
  }
  golden('mvp_hostile', G.sigOf(panel(H.HOSTILE.slice(0, 3).map((h, i) => mesh({ label: h.text, path: X(i + 3), edit: i === 1, inspect: { tree: H.HOSTILE.map(HT), blocks: {}, draw_order: H.HOSTILE.map((x, j) => ({ block: j + 10, shapes: j % 2 ? [x.text] : [], vertices: j, triangles: j, skipped: j % 3 ? x.text : null, before: { acmr: 1 + j }, after: { acmr: 1 }, degenerate: j % 2, duplicate: 1 })) } })), { layout: 'overlay', idx: 1 }), L));
  golden('mvp_hostile_one', G.sigOf(panel([mesh({ label: X(0), path: X(1), inspect: { tree: H.HOSTILE.map(HT), blocks: {} } })]), L));
  V.on = false;
};
