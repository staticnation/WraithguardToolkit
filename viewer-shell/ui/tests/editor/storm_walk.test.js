/* Storm wind on the walk (77_wg_ai.js `stormWalk`, 73_wg_scripts.js `go` and `byControls`; `movementPhysics` 0x53e270,
   cs-ghidra/archive/r74_todo_guesses.md 4.4): outdoors in wind over fStromWindSpeed, moving and not submerged, the speed x
   (1 + fStromWalkMult x the dot of the way and the wind's). Under the setting, indoors or swimming: unchanged.
   The player's walk (06_gl.js `_walkStep`) is checked in walk_body.test.js. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells: [] }, R: { groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // An ash storm (Wind Speed 0.8 over the exe's fStromWindSpeed 0.7), blowing +x; Clear's 0.1 under it.
  let weather = [['ash', 1]], wind = [50, 0];
  ctx.Sky = { mix: () => weather, rec: (n, k, d) => k === 'windSpeed' ? ({ ash: 0.8, clear: 0.1 })[n] : d, windNow: () => wind };

  t.ok(W.gs.ai.fStromWalkMult === 0.2 && W.gs.ai.fStromWindSpeed === 0.7, 'the exe\'s fStromWalkMult 0.2 and fStromWindSpeed 0.7');
  t.ok(near(W.stormWalk(null, [10, 0], [0, 0], false), 1.2), 'with the wind: x 1.2');
  t.ok(near(W.stormWalk(null, [-3, 0], [0, 0], false), 0.8), 'into it: x 0.8');
  t.ok(near(W.stormWalk(null, [0, 7], [0, 0], false), 1), 'across it: unchanged');
  t.ok(near(W.stormWalk(null, [1, 1], [0, 0], false), 1 + 0.2 * Math.SQRT1_2), 'at 45 degrees: x (1 + 0.2 cos 45)');
  t.ok(W.stormWalk(null, [0, 0], [0, 0], false) === 1, 'not moving: 1');
  t.ok(W.stormWalk(null, [10, 0], [0, 0], true) === 1, 'submerged: unchanged');
  W.gs.ai.fStromWalkMult = 0.5;
  t.ok(near(W.stormWalk(null, [10, 0], [0, 0], false), 1.5), 'the load order\'s fStromWalkMult 0.5: x 1.5');
  W.gs.ai.fStromWalkMult = 0.2;
  weather = [['clear', 1]];
  t.ok(W.stormWalk(null, [10, 0], [0, 0], false) === 1, 'wind 0.1, under fStromWindSpeed: unchanged');
  weather = [['ash', 1]];
  ctx.App.R.opts = { room: { quasi: false } };
  t.ok(W.stormWalk(null, [10, 0], [0, 0], false) === 1, 'indoors: unchanged');
  ctx.App.R.opts = { room: { quasi: true } };
  t.ok(near(W.stormWalk(null, [10, 0], [0, 0], false), 1.2), 'a room that behaves like outdoors: as outdoors');
  ctx.App.R.opts = null;

  // An NPC walking to a point along +x (`go`): how far it gets in 30 frames at full pace.
  S.posOf = tt => tt.p.slice();
  S.stepTo = (tt, to, dist, nr) => { const d = to[0] - tt.p[0]; if (Math.abs(d) <= nr) return true; tt.p[0] += Math.sign(d) * Math.min(Math.abs(d), dist); return Math.abs(to[0] - tt.p[0]) <= nr; };
  W.route = (from, to) => [to.slice()];
  W.walkScale = () => 1;
  const walkTo = (x) => {
    const A = { key: 'k', t: { p: [0, 0, 0] }, _running: false, _pace: 225 };
    for (let i = 0; i < 30; i++) S.go(A, [x, 0, 0], 225, 16, 1 / 60, false);
    return Math.abs(A.t.p[0]);
  };
  weather = [['clear', 1]];
  const calm = walkTo(5000);
  weather = [['ash', 1]];
  const down = walkTo(5000), up = walkTo(-5000);
  t.ok(calm > 100 && near(down / calm, 1.2) && near(up / calm, 0.8), 'an NPC walks with the storm 1.2 x as far, into it 0.8 x: ' + [calm, down, up].map(v => v.toFixed(2)));
  ctx.App.R.water = { z: 1000 };
  t.ok(near(walkTo(5000), calm), 'one swimming: unchanged');
  ctx.App.R.water = null;
  ctx.App.R.opts = { room: { quasi: false } };
  t.ok(near(walkTo(5000), calm), 'indoors: unchanged');
  ctx.App.R.opts = null;

  // An actor its Lua script moves (`byControls`): forward along +x at its walk.
  S.rotOf = tt => [0, 0, tt.z || 0];
  S.floorAt = p => p[2];
  S.place = (tt, o) => { if (o.pos) tt.p = o.pos.slice(); };
  const ctl = (yaw) => { const A = { key: null, t: { p: [0, 0, 0], z: yaw }, ctl: { m: 1, s: 0, y: 0, run: false } }; S.byControls(A, 0.1, { walk: 200, run: 300 }); return Math.hypot(A.t.p[0], A.t.p[1]); };
  t.ok(near(ctl(Math.PI / 2), 24) && near(ctl(-Math.PI / 2), 16) && near(ctl(0), 20), 'Lua controls: with the wind 24, into it 16, across 20 (of 20)');
  // The player's walk asks the wind's way where it stands in world units (the eye plus the scene's origin), as the sky does
  // (25_sky.js `_windEye`): the ash and blight storms blow away from Red Mountain, a place in world units.
  const gl = require('fs').readFileSync(require('path').join(__dirname, '../../src/06_gl.js'), 'utf8');
  t.ok(/WgAI\.stormWalk\(null, \[wx, wy\], \[e\[0\]\+o\[0\], e\[1\]\+o\[1\]\], false\)/.test(gl), 'the player\'s walk passes its world position');
};
