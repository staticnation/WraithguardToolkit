/* Options' Wider view (src/73_wg_scripts.js `scriptCells`, `cellHere`, `inGameGrid`; Static 2027-01-02, "Add the wider
   view"): the cells drawn past the game's 3x3 run no scripts and move no actors, as the game does not load them. With the
   3x3 alone, or outside Play, every cell loaded counts, as before. */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('near_npc', 'n', [100, 100, 0])] },
    { kind: 'ext', gx: 1, gy: -1, name: '', refs: [] },
    { kind: 'ext', gx: 2, gy: 0, name: '', refs: [ref('far_npc', 'f', [2 * 8192 + 100, 100, 0])] }];
  const actors = { near_npc: { tag: 'NPC_', items: [], stats: [100, 50, 80] }, far_npc: { tag: 'NPC_', items: [], stats: [100, 50, 80] } };
  const ctx = {
    console, Math, JSON, Map, Set, WeakSet, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: (f) => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), toast() {}, schedulePreview() {}, previewMoveRef() { return true; },
    App: { _scene: { origin: [0, 0], cells, centre: { kind: 'ext', gx: 0, gy: 0 } }, _liveRefs: new Map(),
      R: { groundZ: () => 0, pickables: [], cam: { tx: 100, ty: 100, tz: 116, dist: 1, az: 0, el: 0 }, walk: false } },
    WgSound: { place: { on: false } }, WALK: { eye: 116, walk: 150, run: 300, step: 34, radius: 29 },
    Engine: {
      async bytes(c, a) { if (c === 'scene_scripts') return sceneTables(await this.call(c, a)); throw new Error('no ' + c); },
      async call(c) { if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [], actors }; return {}; },
    },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts; S.on = true; await S.gather();
  const N = S.actorOf({ key: 'n', id: 'near_npc' }, true), F = S.actorOf({ key: 'f', id: 'far_npc' }, true);
  const on = () => [...(S.scriptCells() || [])].sort().join(' ');
  t.ok(on() === '0,0 1,-1 2,0' && S.cellHere(F), 'the Preview: every cell loaded runs: ' + on());
  ctx.WgPlay = { on: true }; S._onScene = null;
  t.ok(on() === '0,0 1,-1 2,0' && S.cellHere(F), 'Play drawing the 3x3 alone: as before: ' + on());
  ctx.playWideRings = () => 2; S._onScene = null;
  t.ok(on() === '0,0 1,-1' && S.cellHere(N) && !S.cellHere(F), 'Play with a wider view: the 3x3 runs, the cell past it stands still: ' + on());
  ctx.App._scene.centre = { kind: 'ext', gx: 1, gy: 0 }; S._onScene = null;
  t.ok(on() === '0,0 1,-1 2,0' && S.cellHere(F), 'its centre moved on: that cell is in the 3x3 now: ' + on());
};
