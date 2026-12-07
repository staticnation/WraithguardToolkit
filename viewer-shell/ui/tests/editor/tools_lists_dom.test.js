/* The Preview's last drawings in src/48_wg_tools.js (DOM API slice 50, DOM-API-PLAN.md), kept as golden files made on
   the string-built code: the Landscape info line (`landInfo`), the navmesh agent select (`overlay('navmesh')`), the
   where-used list (`whereUsed`) and the providers list under an inspector's asset (`decorateOri`); every cell name,
   plugin name, record label and path shown as text whatever it holds; the wiring (a row goes to its place, the
   Compare button opens the loose versions). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;
const tick = () => new Promise((r) => setTimeout(r, 0));

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/47_wg_overlay.js', 'src/48_wg_tools.js'], engine: () => ({}), answer: () => ({}),
    html: '<div id="wgLandStats"></div><select id="wgNavAgent"></select><div id="wgNavRow"></div><div id="wgNavNote"></div><div id="wgUseStats"></div><div id="wgUseList" hidden></div><div id="acc_links" class="closed"></div><div id="ori"></div>' });
  const T = w.WgTools;
  const $ = (id) => d.getElementById(id);
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };

  // ---- the Landscape info line
  const scene = (cells) => { w.App._scene = { cells }; };
  const st = () => $('wgLandStats');
  scene(null); w.App._scene = null; T.land = ''; T.landInfo(); t.ok(st().textContent === '', 'no scene: empty');
  scene([{ kind: 'int', name: 'Room' }]); T.landInfo(); t.ok(st().textContent === 'A room has no landscape.', 'a room has none');
  scene([{ kind: 'ext', name: 'Seyda Neen', gx: -2, gy: -9, landEditors: ['Morrowind.esm'] }]); T.landInfo();
  golden('tli_one', G.sigOf(st(), L));
  scene([{ kind: 'ext', name: '', gx: 1, gy: 2, landEditors: [] }]); T.landInfo(); golden('tli_none', G.sigOf(st(), L));
  scene([{ kind: 'ext', name: 'Vivec', gx: 3, gy: -11, landEditors: ['Morrowind.esm', 'Mod A.esp', 'Mod B.esp'] }]); T.landInfo();
  golden('tli_many', G.sigOf(st(), L));
  T.land = 'resolve';
  scene([{ kind: 'ext', name: 'Vivec', gx: 3, gy: -11, landEditors: ['Morrowind.esm', 'Mod A.esp'], landMerged: { contested: [1, 2, 3], major: [1] } }, { kind: 'ext', landMerged: { contested: [1], major: [] } }, { kind: 'ext' }]);
  T.landInfo(); golden('tli_merged', G.sigOf(st(), L));
  scene([{ kind: 'ext', name: 'Vivec', gx: 3, gy: -11, landEditors: ['Morrowind.esm', 'Mod A.esp'], landMerged: { contested: [], major: [] } }, { kind: 'ext' }]);
  T.landInfo(); golden('tli_merged_none', G.sigOf(st(), L));
  scene([{ kind: 'ext', name: 'Vivec', gx: 3, gy: -11, landEditors: ['Morrowind.esm'] }]); T.landInfo(); golden('tli_merged_zero', G.sigOf(st(), L));
  for (const h of H.HOSTILE) {
    for (const land of ['', 'resolve']) {
      T.land = land; scene([{ kind: 'ext', name: h.text, gx: 1, gy: 1, landEditors: [h.text, h.text + '2'] }]); T.landInfo();
      H.inert(t, 'land info, ' + h.id + ' ' + land, st(), [h.text]);
    }
  }
  T.land = ''; scene([{ kind: 'ext', name: X(0), gx: 1, gy: 1, landEditors: [X(1), X(2), X(3)] }]); T.landInfo(); golden('tli_hostile', G.sigOf(st(), L));
  T.land = ''; w.App._scene = null;

  // ---- the navmesh agent select
  w.Engine.bytes = async () => new ArrayBuffer(8);
  T.specs = () => []; T.navDb = () => ''; T.drawNav = () => {};
  T.ovl.navmesh = true;
  const agents = (list, agent) => { T.readNav = () => ({ agents: list, polys: [{}], built: [], tiles: 0 }); T.nav.agent = agent; return T.overlay('navmesh'); };
  await agents([{ shape: 0, h: [30.4, 100] }, { shape: 1, h: [30, 100, 8] }, { shape: 2, h: [20, 90] }, { shape: 7, h: [1, 2] }], 2);
  golden('tli_agents', G.sigOf($('wgNavAgent'), L));
  t.ok($('wgNavAgent').value === '2' && $('wgNavAgent').selectedIndex === 2 && $('wgNavAgent').options[0].text === 'Box 61×200' && $('wgNavAgent').options[3].text === 'Shape 7 2×4', 'the agent in use is selected; the shapes named');
  await agents([{ shape: 0, h: [1, 2] }], 5);
  t.ok(T.nav.agent === 0 && $('wgNavAgent').options.length === 1, 'an agent out of range goes to the first');
  golden('tli_agents_one', G.sigOf($('wgNavAgent'), L));
  await agents([{ shape: 0, h: [1, 2] }, { shape: 1, h: [3, 4] }], 0);
  golden('tli_agents_first', G.sigOf($('wgNavAgent'), L));
  for (const h of H.HOSTILE) { await agents([{ shape: h.text, h: [1, 2] }, { shape: 0, h: [3, 4] }], 1); H.inert(t, 'agent select, ' + h.id, $('wgNavAgent'), [h.text]); }
  await agents(H.HOSTILE.map((h) => ({ shape: h.text, h: [5, 6] })), 3);
  golden('tli_agents_hostile', G.sigOf($('wgNavAgent'), L));
  T.ovl.navmesh = false;

  // ---- the where-used list
  let tb = {};
  w.unpackTables = () => tb;
  w.Engine.bytes = async () => new ArrayBuffer(8);
  w.CellKey = { doorKey: (s) => 'k:' + s };
  const went = [];
  w.WgNav = { go: (spec) => { went.push(spec); return Promise.resolve(); } };
  const used = async (kind, places, extra) => { tb = Object.assign({ places: places.map(([spec, label, count, ground]) => [spec, label, count, 1, 2, 3, 0.5, ground ? 1 : 0]), ids: [['a'], ['b']], meshes: [['m']] }, extra); await T.whereUsed(kind, 'x'); };
  const list = () => $('wgUseList');
  await used('mesh', [['(0, 0)', 'Seyda Neen', 3, false], ['Room', 'Census Office', 1, true], ['(1, 1)', '', 12, true]]);
  golden('tlu_mesh', G.sigOf(list(), L));
  t.ok(list().hidden === false && /^16 uses in 3 places \(2 records draw with it\)$/.test($('wgUseStats').textContent) && !$('acc_links').classList.contains('closed'), 'the count and the open group');
  list().querySelectorAll('.it')[1].onclick(); await tick();
  t.ok(went.join() === 'Room' && w.App._doorAim.key === 'k:Room' && w.App._doorAim.pos.join() === '1,2,3', 'a row goes to its place');
  await used('texture', [['s', 'One', 1, false]]); golden('tlu_texture', G.sigOf(list(), L));
  t.ok($('wgUseStats').textContent === '1 use in 1 place (1 meshes name it)', 'texture: the meshes that name it');
  await used('id', []); t.ok(list().hidden === true && list().innerHTML === '' && $('wgUseStats').textContent === 'Not used in any cell.', 'none: hidden, empty');
  await used('mesh', Array.from({ length: 410 }, (_, i) => ['s' + i, 'P' + i, 1, i % 2 === 0]));
  t.ok(list().children.length === 400, 'four hundred at most');
  golden('tlu_cut_tail', G.sigOf(list().children[399], L));
  for (const h of H.HOSTILE) { await used('mesh', [[h.text, h.text, 2, true]]); H.inert(t, 'where used, ' + h.id, list(), [h.text]); }
  await used('mesh', H.HOSTILE.map((h, i) => [h.text, h.text, i + 1, i % 2 === 0])); golden('tlu_hostile', G.sigOf(list(), L));

  // ---- the providers under an inspector's asset
  const rows = (kind, path) => '<div class="orirow"><span class="k">' + kind + '</span><span class="v"><code>' + path + '</code></span></div>';
  const body = d.getElementById('ori');
  let provs = [];
  w.Engine.call = async () => provs;
  const opened = [];
  w.WgMeshView = { openFrom: (items, title) => opened.push(items.map((x) => x.path + '/' + x.label).join(',') + ' ' + title) };
  const ori = async (kind, path, list2) => { provs = list2; body.innerHTML = rows(kind, path); T.decorateOri(body, {}); body.querySelector('[data-a=prov]').onclick(); await tick(); return body.querySelector('.from'); };
  golden('tlp_buttons', G.sigOf((body.innerHTML = rows('Mesh', 'meshes/x.nif'), T.decorateOri(body, {}), body), L));
  let out = await ori('Mesh', 'meshes/x.nif', [{ label: 'Mod B.esp', winner: true, disk: 'C:/b/x.nif' }, { label: 'Mod A.esp', disk: 'C:/a/x.nif' }, { label: 'Morrowind.bsa' }]);
  golden('tlp_mesh', G.sigOf(out, L));
  out.querySelector('button').onclick(); t.ok(opened.join() === 'C:/b/x.nif/Mod B.esp (wins),C:/a/x.nif/Mod A.esp meshes/x.nif - versions', 'Compare opens the loose versions, the winner marked');
  out = await ori('Texture', 'textures/y.dds', [{ label: 'Only.bsa', winner: true }]); golden('tlp_texture', G.sigOf(out, L));
  out = await ori('Mesh', 'meshes/x.nif', [{ label: 'One', disk: 'C:/one' }]); golden('tlp_single', G.sigOf(out, L));
  out = await ori('Mesh', 'meshes/x.nif', []); t.ok(out.innerHTML === 'not supplied by anything', 'none');
  for (const h of H.HOSTILE) { out = await ori('Mesh', 'meshes/x.nif', [{ label: h.text, winner: true, disk: h.text }, { label: h.text + '2', disk: h.text }]); H.inert(t, 'providers, ' + h.id, out, [h.text]); }
  out = await ori('Mesh', 'meshes/x.nif', H.HOSTILE.map((h, i) => ({ label: h.text, winner: i % 3 === 0, disk: i % 2 ? h.text : '' }))); golden('tlp_hostile', G.sigOf(out, L));
};
