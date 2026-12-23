/* Play's loads (18_cellpreview.js `streamsInPlay`, `cellStands`, `finishScene`; 16_gamedata_ui.js `Busy.show`): the next
   cell walked into and the same cell built again come in around the player - nothing held, no card - while another cell
   is a load waited for; the meshes a load screen left are loaded and the cell built again with them, once. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');

module.exports = async (t) => {
  const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8');
  const cut = (text, re, end) => { const i = text.search(re); if (i < 0) throw new Error('no ' + re); const j = text.slice(i + 1).search(end); return text.slice(i, i + 1 + j); };
  const cp = src('18_cellpreview.js'), top = /^(async function |function |const |\/\*\*|\/\* )/m;
  const fn = name => cut(cp, new RegExp('^(async )?function ' + name + '\\b', 'm'), top);
  const status = [], shares = [], asks = [], built = [];
  const el = { hidden: false };
  const ctx = {
    console, Math, Promise, String, Object, performance: { now: () => 0 }, clearInterval() {}, setInterval: () => 0,
    App: { R: { frozen: true, _setHold(on) { this.held = on; } }, _scene: null },
    WgPlay: { on: true, loadShare: f => shares.push(f) },
    CellKey: { doorKey: c => 'i:' + c.name }, Status: { work: (a, f) => status.push([a, f]), done() {} },
    $: s => (s === '#busy' ? el : null), clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    loadMeshes: async a => { asks.push(a); return a; }, rebuildCellPreview: () => built.push(ctx.App._scene && ctx.App._scene.key),
  };
  vm.createContext(ctx);
  vm.runInContext(['sceneKeyOf', 'inPlayMode', 'streamsInPlay', 'cellStands', 'finishScene'].map(fn).join('\n') + '\n' +
    cut(src('16_gamedata_ui.js'), /^const Busy=\{/m, /^\};$/m).replace(/^const /, 'var ') + '};', ctx);
  const A = ctx.App, ext = (x, y) => ({ kind: 'ext', x, y });

  t.ok(!ctx.streamsInPlay(ext(1, 2)), 'no scene yet: a load screen');
  A._scene = { key: 'k', centre: { kind: 'ext', gx: 1, gy: 2 } };
  t.ok(ctx.streamsInPlay(ext(1, 2)) && !ctx.streamsInPlay(ext(2, 2)), 'the same cell streams, another is a load');
  A._streamStep = { key: '2,2' };
  t.ok(ctx.streamsInPlay(ext(2, 2)) && !ctx.streamsInPlay(ext(5, 5)), 'the cell walked into streams');
  ctx.WgPlay.on = false;
  t.ok(!ctx.streamsInPlay(ext(1, 2)), 'not in the Preview');
  ctx.WgPlay.on = true;

  A._cellBusy = true; ctx.cellStands();
  t.ok(!A._cellBusy && !A.R.frozen && A.R.held === false && A.R.dirty, 'once it stands: not loading, the picture let go');

  ctx.Busy.show('Placing objects', '3 of 9 meshes\nengine 1 s', 0.5);
  t.ok(el.hidden && status.length === 1 && status[0][0] === 'Placing objects — 3 of 9 meshes' && shares[0] === 0.5, 'in Play the card is not shown: the status line, and Play\'s own bar: ' + JSON.stringify(status));

  const rec = A._scene;
  ctx.finishScene(rec, ['a', 'b'], Promise.resolve(), null);
  await new Promise(r => setTimeout(r, 0));
  t.ok(asks.length === 1 && built.length === 1 && built[0] === null, 'the meshes left are loaded, then the cell is built again');
  ctx.finishScene(rec, ['c'], Promise.resolve(), null); A._scene = { key: 'n', centre: rec.centre };
  await new Promise(r => setTimeout(r, 0));
  t.ok(built.length === 1 && A._scene.key === 'n', 'not when another scene has taken its place');
};
