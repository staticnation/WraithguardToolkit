/* A swinging door is drawn turning (src/95_wg_play.js `useDoor`, `swingStep`; src/73_wg_scripts.js `place`), with the real
   Scripts' `place`: Static 2026-12-25, the Census Office door that chargen's script unlocks played its open and close sounds
   and never turned, because the door's handle carried a lock-only stand-in record that `place` took for the reference it
   moves (no key, so never asked to be drawn live; no position, so a live one went to 0,0,0). Runs in a bare vm, no jsdom. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const door = { id: 'chargen door hall', key: 'd1', pos: [1000, 2000, 50], rot: [0, 0, 0.5], scale: 1 };
  const cells = [{ kind: 'int', name: 'Seyda Neen, Census and Excise Office', refs: [door] }];
  const box = { x0: 0, x1: 64, y0: -4, y1: 4, z0: 0, z1: 128 };
  const pick = { refKey: 'd1', id: 'chargen door hall', door: null, lock: { level: 20, locked: true }, visAabb: box, scale: 1,
    doorDef: { name: 'Door', open: 'Door Open', close: 'Door Close' } };
  const moves = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {},
    localStorage: { getItem() { return null; }, setItem() {} }, document: { activeElement: null, querySelector: () => null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells, centre: cells[0] }, _liveRefs: new Map(),
      R: { cam: { tx: -5000, ty: -5000, tz: 116, dist: 0, el: 0, az: 0 }, thirdDist: 0, pickables: [pick], cameraLook: () => [0, 1, 0] } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
    previewMoveRef(key, pos, rot) { moves.push({ key, pos: pos.slice(), rot: rot.slice() }); return ctx.App._liveRefs.has(key); },
    refMatrix(pos, rot, scale) {
      const cx = Math.cos(-rot[0]), sx = Math.sin(-rot[0]), cy = Math.cos(-rot[1]), sy = Math.sin(-rot[1]), cz = Math.cos(-rot[2]), sz = Math.sin(-rot[2]), s = scale || 1;
      return [cy * cz * s, -cy * sz * s, sy * s, pos[0], (cx * sz + sx * sy * cz) * s, (cx * cz - sx * sy * sz) * s, -sx * cy * s, pos[1], (sx * sz - cx * sy * cz) * s, (sx * cz + cx * sy * sz) * s, cx * cy * s, pos[2]];
    },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '95_wg_play.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, P = ctx.WgPlay;
  const heard = [];
  S.say = () => {}; S.drawState = () => {}; S.sound = id => heard.push(id); S.oneShotsStop = () => {};
  P.on = true;

  // The door's lock record is locked; the chargen script's Unlock opened it.
  S.unlockRef({ key: 'd1', id: door.id, _ref: { lock: pick.lock } });
  t.ok(!P.isLocked(pick), 'the script-unlocked door reads unlocked');

  // ---- not yet drawn live: the first turn asks for it, and the next scene build draws it where it was turned.
  t.ok(P.useDoor(pick) === true && heard.pop() === 'Door Open', 'activated, it opens with its sound');
  const d = P._doors.get('d1');
  t.ok(d && !(d.t._ref), 'the door\'s handle carries no stand-in record for `place` to take: ' + J(d && d.t));
  P.swingStep(0.1);
  const m = S.moved.get('d1');
  t.ok(m && Math.abs(m.rot[2] - (0.5 + Math.PI / 20)) < 1e-6, 'the turn is kept on the door: ' + J(m));
  t.ok(S._liveWant.has('d1') && S._needLive, 'and the door is asked to be drawn live from the next build: ' + J([...S._liveWant]));

  // ---- drawn live: moved in place, where it stands.
  ctx.App._liveRefs.set('d1', {});
  moves.length = 0;
  P.swingStep(0.1);
  const last = moves[moves.length - 1];
  t.ok(last && last.key === 'd1' && J(last.pos) === J(door.pos), 'a live door is moved where it stands, not to 0,0,0: ' + J(last));
  t.ok(last && Math.abs(last.rot[2] - (0.5 + Math.PI / 10)) < 1e-6, 'turned on by the frame\'s step: ' + J(last && last.rot));
  for (let i = 0; i < 12; i++) P.swingStep(0.1);
  t.ok(d.dir === 0 && Math.abs(S.rotOf({ key: 'd1' })[2] - (0.5 + Math.PI / 2)) < 1e-6, 'it stops a quarter turn open: ' + J(S.rotOf({ key: 'd1' })));

  // ---- activated again, it closes with its sound and turns back.
  t.ok(P.useDoor(pick) === true && heard.pop() === 'Door Close', 'activated again, it closes with its sound');
  for (let i = 0; i < 12; i++) P.swingStep(0.1);
  t.ok(d.dir === 0 && Math.abs(S.rotOf({ key: 'd1' })[2] - 0.5) < 1e-6, 'and stands shut where it was placed: ' + J(S.rotOf({ key: 'd1' })));

  // ---- a lock-only stand-in (95_wg_play_fight.js `lockRef`) given to `place` moves the scene's own reference.
  moves.length = 0;
  S.place({ key: 'd1', id: door.id, _ref: { lock: pick.lock } }, { rot: [0, 0, 1] });
  t.ok(moves.length && J(moves[0].pos) === J(door.pos), 'place with a lock-only stand-in moves the scene\'s reference where it stands: ' + J(moves[0]));
};
