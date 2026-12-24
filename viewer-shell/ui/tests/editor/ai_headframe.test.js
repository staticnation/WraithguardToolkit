/* Head tracking wired into the actors' frame (73_wg_scripts.js `actorsFrame` -> 77_wg_ai.js
   `headFrame`): a live actor's batches are turned toward the player (the camera) in range and in
   front, eased, and brought back when it is off, dead, or nothing is near. */
'use strict';
const { addTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const store = new Map();
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('guard_b', 'n1', [0, 0, 0])] }];
  const cam = { tx: 100, ty: 200, tz: 116, dist: 0, el: 0, az: 0 };   // the player at (100, 200): front, left of nothing - to the right of +y
  const calls = [];
  const batch = { live: true };
  const R = { _uvSecs: 5, groundZ: () => 0, cam, pickables: [], setBoneTurn: (b, n, yaw, pitch) => { calls.push([b, n, yaw, pitch]); return true; } };
  const ctx = {
    console, Math, JSON, Map, Set, WeakSet, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R, _liveRefs: new Map([['n1', { batches: [batch] }]]) },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const A = S.actorOf({ key: 'n1', id: 'guard_b' }, true);
  A.tag = 'NPC_';
  // The player is at (100, 200), the actor at the origin facing +y: 224 away, in front, to the right (sin yaw 0.447).
  S.actorsFrame(0.1);
  const last = () => calls[calls.length - 1];
  t.ok(calls.length === 1 && last()[0] === batch && last()[1] === 'bip01 head', 'the actor\'s batch is turned: ' + JSON.stringify(last()));
  // The game's ease (r52_anim 5): 3 x dt of the way a frame; the sine used as the angle (r52_followups 7).
  const aim = -100 / Math.hypot(100, 200);
  t.ok(last()[2] < 0 && Math.abs(last()[2] - 0.3 * aim) < 1e-6, 'toward the player (right: negative yaw), 0.3 of the way after 0.1 s');
  for (let i = 0; i < 5; i++) S.actorsFrame(0.2);
  t.ok(last()[2] === aim, 'and there a moment later (snapped within 0.01): ' + last()[2]);
  W.setHeadTrack(false);
  S.actorsFrame(0.1);
  t.ok(last()[2] > aim && last()[2] < 0 && Math.abs(last()[2] - 0.7 * aim) < 1e-6, 'off: it eases back');
  for (let i = 0; i < 40; i++) S.actorsFrame(0.1);
  t.ok(last()[2] === 0 && last()[3] === 0, 'to rest');
  const n = calls.length; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'and nothing more is asked of the renderer');
  W.setHeadTrack(true);
  cam.ty = -300; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'the player behind: it looks ahead');
  cam.ty = 200; A.dead = true; S.actorsFrame(0.1);
  t.ok(calls.length === n, 'a dead actor does not look');
  A.dead = false;

  // The game's candidates (0x56f4d0, cs-ghidra/archive/r9.md 3, cs-ghidra/archive/r44_anim.md): one that cannot act (fatigue below 0, knocked down or out) or
  // is paralysed does not look; a target hidden (the player unseen: Invisibility or Chameleon at 75) is not looked at.
  const settle = () => { for (let i = 0; i < 40; i++) S.actorsFrame(0.1); };
  settle();
  const turnedNow = () => last()[2];
  t.ok(turnedNow() < -0.4, 'it looks at the player again: ' + turnedNow());
  for (const [k, v, name] of [['out', true, 'knocked out'], ['down', 2, 'knocked down'], ['fp', -1, 'fatigue below 0'], ['paralyzed', 1, 'paralysed'], ['dying', true, 'dying']]) {
    const was = A[k]; A[k] = v; settle();
    const r = turnedNow(); A[k] = was; settle();
    t.ok(r === 0, name + ': it looks ahead (' + r + ')');
  }
  W.setPlayerChameleon(75); settle();
  const cham = turnedNow();
  W.setPlayerChameleon(74); settle();
  const cham74 = turnedNow();
  W.setPlayerChameleon(0); W.setPlayerInvisible(true); settle();
  const inv = turnedNow();
  W.setPlayerInvisible(false); settle();
  t.ok(cham === 0 && cham74 < -0.4 && inv === 0, 'the player at Chameleon 75 or invisible is not looked at; at 74 it is: ' + [cham, cham74, inv]);
  // Another actor as the target: left out when it cannot act, is paralysed, or is hidden by its own effects.
  t.ok(W.headCan({ key: 'x' }) && !W.headCan({ key: 'x', out: true }) && !W.headCan({ key: 'x', paralyzed: 1 }) && !W.headCan({ key: 'x', dead: true }) && W.headCan({ key: 'x', paralyzed: 0, fp: 0 }),
    'headCan: able to act, not paralysed, not dead');
  t.ok(!W.hiddenFrom({ key: 'x' }) && W.hiddenFrom({ key: 'x', invisible: 1 }) && W.hiddenFrom({ key: 'x', chameleon: 75 }) && !W.hiddenFrom({ key: 'x', chameleon: 74 }),
    'hiddenFrom: an actor\'s own Invisibility or Chameleon at 75');
  S.disabled.add('n1'); settle();
  t.ok(turnedNow() === 0, 'a disabled actor does not look');
  S.disabled.delete('n1');
};
