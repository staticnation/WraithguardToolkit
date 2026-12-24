/* Head tracking's choice (77_wg_ai.js `headTarget`, `headEase`, `headFrame`; Morrowind.exe
   FUN_0046f910, cs-ghidra/archive/r9.md section 3): the nearest other actor or the player within 400 units
   (halved in a room not flagged to behave like an exterior; times the target's scale over the
   actor's), in front only, taken when |sin yaw| <= 0.7 or |sin pitch| <= 0.9, the sines clamped
   to 0.6 and 0.8 and used as radians (r52_followups 7); eased 3 a second of the way (r52_anim 5); the setting is
   kept and on by default. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');

module.exports = async (t) => {
  const store = new Map();
  const ctx = { console, Math, JSON, Map, Set, WeakSet, Promise, Object, Array, String, Number, Infinity, isFinite,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(SRC, '77_wg_ai.js'), 'utf8').replace(/^const (\w+)=/mg, 'var $1='), ctx);
  const W = ctx.WgAI;
  const self = (o = {}) => Object.assign({ pos: [0, 0, 0], yaw: 0, scale: 1 }, o);   // facing +y
  const pick = (s, others, indoors) => W.headTarget(s, others, indoors);
  const at = (x, y, z = 0, scale = 1) => ({ pos: [x, y, z], scale });
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  t.ok(W.headTrack === true, 'on by default');
  W.setHeadTrack(false);
  t.ok(store.get('wg.aiHeadTrack') === '0' && W.headTrack === false, 'the setting is kept');
  W._headTrack = null; store.set('wg.aiHeadTrack', '1');
  t.ok(W.headTrack === true, 'read back from storage');

  // Range: 400 units, 3D.
  t.ok(pick(self(), [at(0, 399)]) && !pick(self(), [at(0, 401)]), 'within 400 units, not beyond');
  t.ok(!pick(self(), [at(0, 300, 300)]), 'the range is the 3D distance (424 here)');
  // Interior: halved.
  t.ok(pick(self(), [at(0, 250)], false) && !pick(self(), [at(0, 250)], true) && pick(self(), [at(0, 199)], true), 'in a room (not behaving like an exterior) the range is 200');
  // The target/self scale ratio.
  t.ok(pick(self(), [at(0, 700, 0, 2)]) && !pick(self(), [at(0, 500, 0, 1)]) && !pick(self({ scale: 2 }), [at(0, 250, 0, 1)]) && pick(self({ scale: 2 }), [at(0, 150, 0, 1)]), 'times the target\'s scale over its own (a double-size target: 800; a double-size looker: 200)');
  // Front half only.
  t.ok(!pick(self(), [at(0, -100)]) && !pick(self(), [at(100, -1)]), 'not behind');
  t.ok(pick(self(), [at(100, 0)]) && pick(self(), [at(-100, 0)]), 'level with the heading is the front half\'s edge');
  t.ok(pick(self({ yaw: Math.PI }), [at(0, -100)]) && !pick(self({ yaw: Math.PI }), [at(0, 100)]), 'by the heading: turned half round, the front is -y');
  // The nearest valid one wins; a nearer one behind does not count.
  const n = pick(self(), [at(0, 300), at(0, 100), at(0, -50), at(50, 60)]);
  t.ok(n && n.target.pos[1] === 60, 'the nearest valid target: ' + (n && JSON.stringify(n.target.pos)));
  t.ok(!pick(self(), []) && !pick(self(), [at(0, 500)]), 'none in range: null');
  // Angles: yaw positive to the left; sines clamped to 0.6 / 0.8, used as radians (r52_followups 7).
  const left = pick(self(), [at(-100, 100)]);   // 45 degrees to the left, level
  t.ok(near(left.sinYaw, Math.SQRT1_2) && left.yaw > 0 && near(left.yaw, 0.6), 'to the left: positive yaw, sin 0.707 over the 0.7 cap\'s test still taken by pitch, clamped to 0.6');
  const right = pick(self(), [at(30, 100)]);
  t.ok(right.yaw < 0 && near(right.yaw, -30 / Math.hypot(30, 100)), 'to the right: negative yaw, inside the cap as is');
  const up = pick(self(), [at(0, 100, 100)]);   // pitch sin 0.707, up
  t.ok(up.pitch > 0 && near(up.pitch, Math.SQRT1_2) && near(up.yaw, 0), 'above: positive pitch');
  const steep = pick(self(), [at(0, 1, 120)]);   // nearly straight up: sin pitch 0.99999
  t.ok(near(steep.pitch, 0.8), 'pitch clamped to 0.8 (about 53 degrees)');
  const down = pick(self(), [at(0, 60, -60)]);
  t.ok(down.pitch < 0, 'below: negative pitch');
  // Acceptance: |sin yaw| <= 0.7 or |sin pitch| <= 0.9.
  const wide = pick(self(), [at(-100, 1, 0)]);   // 90 degrees off, level: sin yaw ~1 but sin pitch 0
  t.ok(wide && near(wide.yaw, 0.6), 'past 0.7 in yaw but level (|sin pitch| <= 0.9): still taken, at the cap');
  const wideUp = pick(self(), [at(-10, 1, 150)]);   // sin yaw ~1 and sin pitch ~0.998
  t.ok(!wideUp, 'past 0.7 in yaw and past 0.9 in pitch: refused');
  const steepNear = pick(self(), [at(10, 20, 150)]);   // sin yaw ~0.45: accepted though steep
  t.ok(steepNear, 'inside 0.7 in yaw is taken whatever the pitch');
  // The player is a target like any other.
  t.ok(pick(self(), [{ pos: [0, 100, 0], scale: 1, key: 'player' }]).target.key === 'player', 'the player (the camera) is a target');

  // Easing, the game's (r52_anim 5): 0.2 x (15 x dt) of the way a frame, 3 a second; snapped within 0.01.
  const c = { yaw: 0, pitch: 0 };
  W.headEase(c, { yaw: 0.5, pitch: 0.2 }, 0.1);
  t.ok(near(c.yaw, 0.15) && near(c.pitch, 0.06), '0.3 of the way after 0.1 s');
  const c60 = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 6; i++) W.headEase(c60, { yaw: 0.5, pitch: 0 }, 1 / 60);
  t.ok(Math.abs(c60.yaw - 0.5 * (1 - 0.95 ** 6)) < 1e-9 && Math.abs(c60.yaw - 0.15) < 0.02, 'at 60 frames a second, about the same in 0.1 s: ' + c60.yaw);
  W.headEase(c, { yaw: 0.5, pitch: 0.2 }, 0.2);
  t.ok(near(c.yaw, 0.15 + 0.35 * 0.6), 'then 0.6 of what is left over 0.2 s');
  const s1 = { yaw: 0.495, pitch: 0.2 };
  W.headEase(s1, { yaw: 0.5, pitch: 0.2 }, 0.01);
  t.ok(s1.yaw === 0.5, 'within 0.01 of the target: there');
  W.headEase(c, null, 0.1);
  t.ok(near(c.yaw, 0.36 * 0.7), 'no target: back toward 0');
  for (let i = 0; i < 30; i++) W.headEase(c, null, 0.1);
  t.ok(c.yaw === 0 && c.pitch === 0, 'and to rest');

  // The range and the indoor factor are the load order's GMSTs (cs-ghidra/archive/r36.md); the exe's 400 and 0.5 when none sets them.
  const ahead = d => at(0, d);
  const me = self();
  t.ok(W.gs.ai.fMaxHeadTrackDistance === 400 && W.gs.ai.fInteriorHeadTrackMult === 0.5, 'the exe defaults');
  t.ok(!!pick(me, [ahead(390)], false) && !pick(me, [ahead(410)], false), '400 outdoors');
  t.ok(!!pick(me, [ahead(190)], true) && !pick(me, [ahead(210)], true), '200 indoors');
  const keep = Object.assign({}, W.gs.ai);
  W.gs.ai.fMaxHeadTrackDistance = 1000; W.gs.ai.fInteriorHeadTrackMult = 0.25;
  t.ok(!!pick(me, [ahead(990)], false) && !!pick(me, [ahead(240)], true) && !pick(me, [ahead(260)], true), 'a plugin\'s 1000 and 0.25');
  W.gs.ai = keep;
};
