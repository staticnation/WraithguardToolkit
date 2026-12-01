/* What a live reference carries and where a script puts it, across rebuilds
   (18_cellpreview.js `previewMoveRef`, 28_particles.js `movePlacedSystems`, 73_wg_scripts.js
   `liveWanted`, `overlay`): a carried torch's light and flame follow the actor every frame and are
   attached again by the next build; a static or activator a script moves is drawn live (its own
   batches, a matrix write, no rebuild) and a rebuild leaves it where it was moved. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const Renderer = function () {};
  const R = { moveInstance: (b, k, m) => !!b.live, dirty: false };
  const ctx = { console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {} },
    SKY_GLSL: '', LIGHT_GLSL: '', Renderer, App: { _scene: { key: 'k', origin: [0, 0], cells: [] }, R },
    $: () => null, escHtml: s => String(s), toast() {}, schedulePreview() { ctx.rebuilds++; }, rebuilds: 0 };
  vm.createContext(ctx);
  vm.runInContext(src('28_particles.js'), ctx);
  Object.assign(R, Renderer.prototype);
  R._parts = null;
  R._partInit = () => { R._parts = R._parts || { groups: new Map(), runs: 0 }; };
  R._partTemplate = () => ({});
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const cp = fs.readFileSync(path.join(UI, 'src', '18_cellpreview.js'), 'utf8');
  const pick = name => { const i = cp.search(new RegExp('^(async )?function ' + name + '\\b', 'm')); if (i < 0) throw new Error('no ' + name); const j = cp.slice(i + 1).search(/^(async function |function |const |\/\*\*|\/\* )/m); return cp.slice(i, i + 1 + j); };
  vm.runInContext(['refMatrix', 'worldAabb', 'previewMoveRef', 'previewMoveRefNow'].map(pick).join('\n'), ctx);
  const S = ctx.WgScripts;

  // A carried torch: a light hung at the mesh's AttachLight (10, 0, 50), a flame on the same node.
  const place = (m) => { const made = R.addParticleSystems([{ numParticles: 8, emitter: [1, 0, 0, 0, 1, 0, 0, 0, 1, 10, 0, 50] }], m, null, '__npc/guard'); return made; };
  const m0 = new Float32Array([1, 0, 0, 100, 0, 1, 0, 200, 0, 0, 1, 0]);
  const made = place(m0);
  const entry = { p: [110, 200, 50], always: true };
  const arr = new Float32Array(12);
  const mk = () => ({ arr, i: 0, batches: [{ id: 'a', live: true }], runs: [], vis: null, full: arr, k: 0, pick: null, light: { entry, a: [10, 0, 50] }, systems: made });
  ctx.App._liveRefs = new Map([['n1', mk()]]);
  t.ok(ctx.previewMoveRef('n1', [1000, 2000, 30], [0, 0, 0], 1) === true, 'the actor moved in place');
  t.ok(Math.abs(entry.p[0] - 1010) < 1e-3 && Math.abs(entry.p[1] - 2000) < 1e-3 && Math.abs(entry.p[2] - 80) < 1e-3, 'its torch light follows: ' + JSON.stringify(entry.p));
  const run = made[0].run;
  t.ok(Math.abs(run.pos[0] - 1010) < 1e-3 && Math.abs(run.pos[1] - 2000) < 1e-3 && Math.abs(run.pos[2] - 80) < 1e-3, 'and its flame: ' + JSON.stringify(run.pos));
  // Turned a quarter: the attach point swings round the actor.
  ctx.previewMoveRef('n1', [0, 0, 0], [0, 0, Math.PI / 2], 1);
  t.ok(Math.abs(entry.p[0]) < 1e-3 && Math.abs(Math.abs(entry.p[1]) - 10) < 1e-3, 'turned, the light swings with it: ' + JSON.stringify(entry.p));

  // A rebuild makes new live entries (new light, new runs): moving the actor once more attaches both there.
  const entry2 = { p: [0, 0, 0] }, made2 = place(m0);
  ctx.App._liveRefs = new Map([['n1', Object.assign(mk(), { light: { entry: entry2, a: [10, 0, 50] }, systems: made2 })]]);
  S.on = true; S.moved.set('n1', { pos: [500, 600, 0] });
  S._liveSeen = null; S.refByKey = () => null;
  S.keepLive();
  t.ok(Math.abs(entry2.p[0] - 510) < 1e-3 && Math.abs(entry2.p[1] - 600) < 1e-3 && Math.abs(made2[0].run.pos[0] - 510) < 1e-3, 'after a rebuild the light and flame are put where the actor stands: ' + JSON.stringify(entry2.p));
  t.ok(entry.p[0] !== 510, 'and the old scene\'s are left alone');

  // A moved activator: not live at first, so the move asks for one rebuild; after it, drawn live, and kept where it was put.
  const act = { id: 'door_a', key: 'a1', pos: [10, 20, 0], rot: [0, 0, 0], scale: 1 };
  S.moved.clear(); ctx.App._liveRefs = new Map(); S._needLive = false; S.refByKey = k => k === 'a1' ? act : null;
  t.ok(!S.liveWanted(act), 'a static no script has touched is drawn in the shared groups');
  S.place({ key: 'a1', ref: act }, { pos: [300, 400, 5] });
  t.ok(S._dirtyScene && S._needLive && S.liveWanted(act), 'moved once, it is wanted live');
  S._lastRebuild = -1000; S.flushScene();
  t.ok(ctx.rebuilds === 1 && ctx.App._scene && ctx.App._scene.key === null && !S._needLive, 'and the scene is built again once for it (its cached key cleared, the scene kept)');
  const rec = { kind: 'ext', gx: 0, gy: 0, refs: [act, { id: 'rock', key: 'r1', pos: [1, 2, 3], rot: [0, 0, 0], scale: 1 }] };
  const out = S.overlay(rec);
  t.ok(JSON.stringify(out.refs[0].pos) === '[300,400,5]' && JSON.stringify(out.refs[1].pos) === '[1,2,3]' && act.pos[0] === 10, 'the rebuilt cell has it where it was moved, the load order\'s record untouched, others unmoved');
  // Live now: the next move is a matrix write and asks for nothing.
  const arr3 = new Float32Array(12);
  ctx.App._liveRefs = new Map([['a1', { arr: arr3, i: 0, batches: [{ id: 'x', live: true }], runs: [], vis: null, full: arr3, k: 0, pick: null, light: null, systems: null }]]);
  S._dirtyScene = false; S._needLive = false;
  S.place({ key: 'a1', ref: act }, { pos: [350, 400, 5] });
  t.ok(!S._dirtyScene && !S._needLive && Math.abs(arr3[3] - 350) < 1e-3, 'live, a move is a matrix write: no rebuild asked ' + arr3[3]);
  t.ok(ctx.rebuilds === 1, 'no second rebuild');
  S.reset(false);
  t.ok(!S._liveWant.size && !S._needLive, 'reset forgets what was wanted live');
};
