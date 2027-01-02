/* The game's snow in the Preview (cs-ghidra/archive/r52_sky.md 8; 25_sky.js snowParams and snowNow, 44_wg_precip.js's flake
   pool): the flakes wanted by the weight over Snow Threshold, the node's alpha, the code defaults beside the record's keys,
   the fall at Snow Gravity Scale x Precip Gravity with the blended wind, the wrap round the eye in the Snow Diameter square
   and between the kill heights, the gradual entrance and the fill at once after an immediate switch, the flakes under the
   water left out, and snow.nif's systems kept off while the pool runs. r73_reading_list 6.3: the entrance's chance and its
   at-least-one, the start over the player (Low Kill to High Kill at a snap), the wrap past Low Kill always and the
   flake's life, the flake's shape and the wind's tilt. The blizzard's node (r52_sky 9) is
   sky_weather_r43.test.js's. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const scene = { origin: [0, 0], centre: { kind: 'ext', gx: 0, gy: 0, region: 'Hirstaang Forest Region' }, cells: [] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Float32Array, Infinity, isFinite,
    Event: function (n) { this.type = n; },
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: { activeElement: null, getElementById: () => null }, $: () => null, escHtml: s => String(s), T: k => k,
    schedulePreview() {}, App: { _scene: scene, R: { opts: {}, dirty: false } },
    Engine: { has: () => false, async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('25_sky.js'), ctx);
  const Sky = ctx.Sky;
  Sky.rand = () => 0.5;   // the wind's walk stays put, the spawn chance is a half

  // 1. The code defaults with nothing in the ini: Snow Gravity Scale 0.25 and both kills 700 (r43_sky 4), Precip Gravity 300.
  Sky.data = { ini: { timing: {}, weathers: { Snow: {} } }, records: { weathers: {} } };
  const d = Sky.snowParams();
  t.ok(near(d.gravityScale, 0.25) && d.highKill === 700 && d.lowKill === 700 && d.gravity === 300, 'the code defaults for the fall and kills');
  t.ok(d.max === 200 && near(d.threshold, 0.6) && d.diameter === 300 && d.hMin === 150 && d.hMax === 200 && d.entrance === 5 && d.ripplesPerFlake === 3, 'and for the rest (0x44f710, 0x439f60)');
  t.ok(d.ripples === false && d.rippleRadius === 1000, 'Snow Ripples off, radius 1000 (r43_sky 4)');
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
  t.ok(near(Sky.snowNow().fall, 75), '-75 a second at the defaults (r52_sky 8)');

  // 2. The record's keys (viewcore weather.rs SNOW_KEYS) win, and the [Weather] Precip Gravity with them.
  Sky.data.ini.timing.precipGravity = 575;
  Sky.data.records.weathers.Snow = { maxSnowflakes: 600, snowThreshold: 0.6, snowGravityScale: 0.1, snowLowKill: 150, snowHighKill: 700,
                                     snowDiameter: 1000, snowHeightMin: 400, snowHeightMax: 500, snowEntranceSpeed: 5, snowRipples: 1 };
  const p = Sky.snowParams();
  t.ok(p.max === 600 && near(p.threshold, 0.6) && p.lowKill === 150 && p.diameter === 1000 && p.ripples === true, 'the record\'s numbers');
  t.ok(near(Sky.snowNow().fall, 57.5), 'Snow Gravity Scale x Precip Gravity: 0.1 x 575');

  // 3. The flakes wanted, floor((w - T) x Max / (1 - T)), and the node's alpha (w - T) / (1 - T); none at or under T.
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
  t.ok(Sky.snowNow().wanted === 600 && near(Sky.snowNow().alpha, 1), 'full weight: Max Snowflakes, alpha 1');
  Sky.weather = 'Clear'; Sky.next = 'Snow'; Sky.blend = 0.8;
  t.ok(Sky.snowNow().wanted === Math.floor(0.2 * 600 / 0.4) && near(Sky.snowNow().alpha, 0.5), 'coming in at 0.8: 300 flakes, alpha 0.5');
  Sky.blend = 0.6; t.ok(Sky.snowNow() === null, 'at the threshold: hidden');
  Sky.weather = 'Snow'; Sky.next = 'Clear'; Sky.blend = 0.2;
  t.ok(Sky.snowNow().wanted === 300, 'fading out: the weight is 1 - blend');

  // 4. An immediate switch or the picker's fixed weather counts as a snap; a transition does not.
  const s0 = Sky.precipSnap;
  Sky.setImmediate(8); t.ok(Sky.precipSnap === s0 + 1 && Sky.weather === 'Snow', 'setImmediate: one snap');
  Sky.simulate = false; Sky.pick('Snow'); t.ok(Sky.precipSnap === s0 + 2, 'the picker: one snap');
  Sky.blend = 0; Sky.startTransition(0); t.ok(Sky.precipSnap === s0 + 2, 'a transition: none');
  Sky.next = null; Sky.blend = 0;

  // 5. The renderer's side (44_wg_precip.js): the pool runs and snow.nif stays off; snow.nif only with no flake mesh.
  ctx.Renderer = function () {}; ctx.Renderer.prototype.drawParticles = function () {};
  vm.runInContext(src('44_wg_precip.js'), ctx);
  const rr = new ctx.Renderer(); rr.opts = {};
  Sky.weather = 'Snow';
  t.ok(rr.precipNow() === null && rr.snowNow() && rr.snowNow().wanted === 600 && rr.wantsPrecip(), 'the flake pool, not snow.nif');
  rr._snowFlake = { failed: true };
  t.ok(rr.precipNow() && rr.precipNow().mesh === 'snow.nif' && rr.snowNow() === null && rr.wantsPrecip(), 'no flake mesh: snow.nif stands in');
  rr._snowFlake = null;
  Sky.next = 'Blizzard'; Sky.blend = 0.75;
  t.ok(rr.precipNow() && rr.precipNow().blizzard === true && rr.snowNow() === null, 'into a blizzard: its node, and the snow under its threshold');
  Sky.next = null; Sky.blend = 0;
  rr.underNow = { col: [0, 0, 0] }; t.ok(rr.snowNow() === null, 'not from under the water'); rr.underNow = null;
  rr.opts.particles = false; t.ok(rr.snowNow() === null, 'not with the Particles switch off'); rr.opts.particles = true;

  // 6. The fill at once (0x452300, r73_reading_list 6.3): all wanted, in the square, from Low Kill below to High Kill above the player.
  const eye = [1000, 2000, 50];
  let want = rr.snowNow(), S = {};
  rr._snowStep(S, want, eye, 0, true);
  let inside = true, lowest = Infinity, highest = -Infinity;
  for (let i = 0; i < S.n; i++) {
    const k = i * 4; if (!S.p[k + 3]) continue;
    const dz = S.p[k + 2] - eye[2]; lowest = Math.min(lowest, dz); highest = Math.max(highest, dz);
    if (Math.abs(S.p[k] - eye[0]) > 500 || Math.abs(S.p[k + 1] - eye[1]) > 500 || dz < -150 || dz > 700) inside = false;
    if (!(S.t[i] >= 7.5 && S.t[i] <= 30)) inside = false;
  }
  t.ok(S.alive === 600 && inside, 'a snap: all 600 at once, in the square, Low Kill below to High Kill above, each living 7.5 to 30 s');
  t.ok(lowest < 0 && highest > 500, 'the snap fills below the eye and past Snow Height Max too: ' + lowest + '..' + highest);
  const feet = [1300, 1700, -70];
  S = {}; rr._snowStep(S, want, eye, 0, true, null, feet);
  inside = true;
  for (let i = 0; i < S.n; i++) {
    const k = i * 4; if (!S.p[k + 3]) continue;
    const dz = S.p[k + 2] - feet[2];
    if (Math.abs(S.p[k] - feet[0]) > 500 || Math.abs(S.p[k + 1] - feet[1]) > 500 || dz < -150 || dz > 700) inside = false;
  }
  t.ok(S.alive === 600 && inside, 'round the player\'s position, not the eye');

  // 7. The entrance (0x4502a0): with a chance of (wanted - falling) / wanted, (wanted - falling) x dt / Snow Entrance Speed rounded up.
  S = {};
  rr._snowStep(S, want, eye, 1, false);
  t.ok(S.alive === 120, 'one second from none: chance 1, 600 x 1 / 5 = 120 at once: ' + S.alive);
  // r115 1 (H): the roll passes at or under the chance, and the count is rounded up.
  t.ok(rr._snowSpawnCount(300, 600, 1, 5) === 60, 'half there: a chance of a half, and a roll of a half passes (at or under): 300 / 5 = 60');
  t.ok(rr._snowSpawnCount(301, 600, 1, 5) === 61, 'just over half short: 301 / 5 rounded up = 61');
  t.ok(rr._snowSpawnCount(600, 600, 0.001, 5) === 1, 'a short frame: 0.12 rounded up, one');
  t.ok(rr._snowSpawnCount(3, 600, 0.001, 5) === 0 && rr._snowSpawnCount(0, 600, 1, 5) === 0 && rr._snowSpawnCount(5, 0, 1, 5) === 0,
       'none with a small chance under the roll, none with no room, none with none wanted');
  // r120 4 (H): more falling than wanted, the difference without its sign: one more a frame until the pool is used up.
  t.ok(rr._snowSpawnCount(-20, 600, 1, 5, 7) === 1 && rr._snowSpawnCount(-20, 600, 1, 5, 0) === 0, 'more falling than wanted: one more, none with the pool full');
  t.ok(rr._snowSpawnCount(4, 4, 10, 1) === 4, 'never more than the room');
  let started = true;
  for (let i = 0; i < S.n; i++) { const k = i * 4; if (S.p[k + 3] && (S.p[k + 2] - eye[2] < 400 - 75 || S.p[k + 2] - eye[2] > 500)) started = false; }
  t.ok(started, 'the new ones start Snow Height Min to Max over the player (then fall a second)');
  S = {}; rr._snowStep(S, want, eye, 1, false, null, feet);
  started = true;
  for (let i = 0; i < S.n; i++) { const k = i * 4; if (S.p[k + 3] && (S.p[k + 2] - feet[2] < 400 - 75 || S.p[k + 2] - feet[2] > 500 || Math.abs(S.p[k] - feet[0]) > 500)) started = false; }
  t.ok(S.alive === 120 && started, 'over the player\'s position when it is not the eye');
  let g = 0; Sky.rand = () => (g = (g + 0.6180339887) % 1);   // spread over 0..1
  for (let i = 0; i < 400; i++) rr._snowStep(S, want, eye, 0.5, false);
  t.ok(S.alive <= 600 && S.alive > 580, 'then close to 600, never past it: ' + S.alive);
  Sky.rand = () => 0.5;

  // 8. The motion: the blended wind and the fall; the wraps sideways and from Low Kill to High Kill, always (0x4525d0).
  const one = { wanted: 1, max: 1, diameter: 1000, hMin: 400, hMax: 500, lowKill: 150, highKill: 700, entrance: 5, wind: [10, -20], fall: 75 };
  S = { p: new Float32Array([eye[0], eye[1], eye[2] + 100, 1]), t: new Float32Array([20]), n: 1 };
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[0], eye[0] + 10) && near(S.p[1], eye[1] - 20) && near(S.p[2], eye[2] + 25) && near(S.t[0], 19), 'one second: the wind and 75 down, a second off its time');
  S.p.set([eye[0] + 495, eye[1] - 495, eye[2] + 100, 1]);
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[0], eye[0] + 505 - 1000) && near(S.p[1], eye[1] - 515 + 1000), 'out of the square: back in on the far side');
  S.p.set([eye[0], eye[1], eye[2] - 140, 1]);
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[2], eye[2] - 215 + 850) && S.alive === 1, 'past Low Kill: from the top again, Low + High Kill higher');
  S.p.set([eye[0], eye[1], eye[2] - 140, 1]);
  rr._snowStep(S, Object.assign({}, one, { wanted: 0 }), eye, 1, false);
  t.ok(S.alive === 1 && S.p[3] === 1 && near(S.p[2], eye[2] - 215 + 850), 'with fewer wanted it still wraps: none leaves at Low Kill');
  S.p.set([feet[0], feet[1], feet[2] - 140, 1]);
  rr._snowStep(S, one, eye, 1, false, null, feet);
  t.ok(near(S.p[2], feet[2] - 215 + 850), 'the wrap goes round the player\'s position');
  // Its life: at the end it leaves only while the snow is the current weather and a change is under way; else topped up.
  S = { p: new Float32Array([eye[0], eye[1], eye[2] + 100, 1]), t: new Float32Array([0.5]), n: 1 };
  rr._snowStep(S, Object.assign({}, one, { wanted: 0 }), eye, 1, false);
  t.ok(S.alive === 1 && near(S.t[0], 14.5), 'its time out with no change under way: 15 s more (r115 1): ' + S.t[0]);
  S.t[0] = 0.5;
  rr._snowStep(S, Object.assign({}, one, { wanted: 0, ending: true }), eye, 1, false);
  t.ok(S.alive === 0 && S.p[3] === 0, 'its time out while the snow gives way: it leaves');
  S = { p: new Float32Array([eye[0], eye[1], eye[2] + 100, 1]), t: new Float32Array([5]), n: 1 };
  rr._snowStep(S, Object.assign({}, one, { wanted: 0, ending: true }), eye, 1, false);
  t.ok(S.alive === 1 && near(S.t[0], 4), 'with time left it stays, even while the snow gives way');
  // `ending` (25_sky.js snowNow): snow current and a change under way; not when snow is the one coming in.
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
  t.ok(Sky.snowNow().ending === false, 'snow alone: not ending');
  Sky.next = 'Clear'; Sky.blend = 0.1;
  t.ok(Sky.snowNow().ending === true, 'snow giving way to clear: ending');
  Sky.weather = 'Clear'; Sky.next = 'Snow'; Sky.blend = 0.9;
  t.ok(Sky.snowNow().ending === false, 'snow coming in: not ending');
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;

  // 8b. Snow Ripples: a flake under the water within the radius rings it (43_wg_rain.js `rainHit`), Per Flake times, every
  // frame it is under, not once as it goes in (cs-ghidra/archive/r69_open_rows.md).
  {
    const hits = []; rr.rainHit = (x, y, n, sc) => hits.push([Math.round(x), Math.round(y), n, sc]);
    const rip = Object.assign({}, one, { ripples: true, rippleRadius: 1000, ripplesPerFlake: 3, rippleScale: 1.5 });
    S = { p: new Float32Array([eye[0], eye[1], eye[2] + 20, 1]), n: 1 };
    rr._snowStep(S, rip, eye, 1, false, eye[2]);
    t.ok(JSON.stringify(hits) === JSON.stringify([[eye[0] + 10, eye[1] - 20, 3, 1.5]]), 'through the water: one hit, three ripples, its scale: ' + JSON.stringify(hits));
    rr._snowStep(S, rip, eye, 1, false, eye[2]);
    t.ok(hits.length === 2 && JSON.stringify(hits[1]) === JSON.stringify([eye[0] + 20, eye[1] - 40, 3, 1.5]), 'still under the next frame: it rings again where it is now: ' + JSON.stringify(hits));
    S.p.set([eye[0], eye[1], eye[2] + 100, 1]); rr._snowStep(S, rip, eye, 1, false, eye[2]);
    S.p.set([eye[0], eye[1], eye[2] + 20, 1]); rr._snowStep(S, Object.assign({}, rip, { ripples: false }), eye, 1, false, eye[2]);
    S.p.set([eye[0], eye[1], eye[2] + 20, 1]); rr._snowStep(S, Object.assign({}, rip, { rippleRadius: 5 }), eye, 1, false, eye[2]);
    S.p.set([eye[0], eye[1], eye[2] + 20, 1]); rr._snowStep(S, rip, eye, 1, false, null);
    t.ok(hits.length === 2, 'none still over the water, with Snow Ripples off, past the radius, or with no water: ' + hits.length);
    delete rr.rainHit;
    // The ripple field keeps them for its next step, and only with the dynamic ripples on.
    const R = ctx.Renderer.prototype, keepW = R.wavesOn;
    if (!R.rainHit) vm.runInContext(src('43_wg_rain.js'), ctx);
    const rq = new ctx.Renderer(); rq.wavesOn = () => false; rq.rainHit(1, 2, 3, 1);
    t.ok(!rq._rainHits, 'no dynamic ripples: no hit kept');
    rq.wavesOn = () => true; rq.rainHit(1, 2, 3, 9);
    t.ok(JSON.stringify(rq._rainHits) === '[[1,2,3,4]]', 'kept for the next step, the scale held to 4: ' + JSON.stringify(rq._rainHits));
    if (keepW) R.wavesOn = keepW;
  }

  // 9. The pack: under the water line hidden, the node's alpha on each flake.
  S = { p: new Float32Array([0, 0, 10, 1, 0, 0, -10, 1, 0, 0, 5, 0]), n: 3 };
  const F = { half: 3 };
  const n = rr._snowPack(S, F, 0.5, 0);
  t.ok(n === 1 && near(S.buf[2], 10) && near(S.buf[3], 3) && near(S.buf[7], 0.5), 'one over the water: half-size 3, the node\'s alpha 0.5');

  // 9b. The flake's shape (0x43c030): its own vertices about the flake, a billboard node's put back at its origin and scale but not
  // turned; a square of its size where the shape has no triangles. The wind's tilt about X by atan(speed x 0.02).
  {
    const quad = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) };
    const g1 = rr._snowFlakeGeo(quad);
    t.ok(g1.idx === quad.idx && g1.uv === quad.uv && near(g1.half, 1) && near(g1.pos[3], 1) && near(g1.pos[2], 0), 'the shape as it is: half-size 1');
    const g2 = rr._snowFlakeGeo(Object.assign({}, quad, { billboard: { mode: 1, origin: [0, 0, 5], scale: 2 } }));
    t.ok(near(g2.pos[0], -2) && near(g2.pos[2], 5) && near(g2.half, 2), 'under a billboard node: at its origin and scale, not turned');
    const g3 = rr._snowFlakeGeo({ pos: new Float32Array([0, 0, 0, 6, 0, 0, 0, 0, 2]) });
    t.ok(g3.idx.length === 6 && g3.pos.length === 12 && near(g3.half, 3) && near(g3.pos[2], -3), 'no triangles: an upright square of its size');
    const T0 = rr._snowTilt({ wind: [0, 0] });
    t.ok(near(T0[0], 1) && near(T0[4], 1) && near(T0[8], 1) && near(T0[5], 0), 'no wind: no tilt');
    const T1 = rr._snowTilt({ wind: [0, 50] }), a = Math.atan(1);
    // r120 4 (H): a positive angle leans the top toward +Y, downwind: the up axis (column 3) goes to (0, sin, cos).
    t.ok(near(T1[4], Math.cos(a)) && near(T1[5], -Math.sin(a)) && near(T1[7], Math.sin(a)) && near(T1[8], Math.cos(a)) && near(T1[0], 1), 'wind 50: tilted 45 degrees about X, the top downwind');
    const TB = rr._snowTilt({ wind: [0, 50] }, true);
    t.ok(near(TB[4], 1) && near(TB[7], 0) && near(TB[8], 1), 'a billboard flake (the retail one): the tilt does nothing');
  }
  t.ok(rr._snowPack(S, F, 1, null) === 2, 'with no water both are drawn');

  // 10. The frame's step: the first, an immediate switch and a cell crossed fill the pool at once; with no GL nothing is drawn.
  rr._snow = null; rr._snowFlake = null;
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
  rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600 && !rr.snowFlakesDrawn, 'the first frame: all at once');
  rr._snow.p.fill(0); rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 0, 'no snap, a frame of no time: 600 x 0 / the speed, rounded up, is 0, so none comes in (r115 1; Play let one in): ' + rr._snow.alive);
  Sky.setImmediate(8); rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600, 'an immediate switch: all at once again');
  rr._snow.p.fill(0); rr._drawSnow(null, [eye[0] + 8192, eye[1], eye[2]], () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600, 'a cell crossed: all at once');
  // In Play the snow goes round the player (73_wg_scripts.js posOf, world units; the scene's origin taken off).
  scene.origin = [100, 200];
  ctx.WgPlay = { on: true }; ctx.WgScripts = { posOf: tt => tt && tt.player ? [5100, 6200, -40] : [0, 0, 0] };
  t.ok(JSON.stringify(rr._snowAt(eye)) === '[5000,6000,-40]', 'Play: the player\'s position in the scene: ' + JSON.stringify(rr._snowAt(eye)));
  rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  inside = rr._snow.alive === 600;
  for (let i = 0; i < rr._snow.n; i++) { const k = i * 4; if (rr._snow.p[k + 3] && (Math.abs(rr._snow.p[k] - 5000) > 500 || rr._snow.p[k + 2] + 40 < -150)) inside = false; }
  t.ok(inside, 'Play: a new cell under the player fills the pool round the player');
  ctx.WgPlay.on = false;
  t.ok(rr._snowAt(eye) === eye, 'the Preview has no player: the eye stands in');
  delete ctx.WgPlay; delete ctx.WgScripts; scene.origin = [0, 0];
  Sky.weather = 'Clear'; rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.p === null, 'no snow: the pool is let go');

  // 11. The draw (0x43c030): the flake's own shape, instanced, through FS_PART's unlit route (uLit 2) with a white emissive and
  // the node's alpha, the wind's tilt as uTilt, no billboard axes. A recording stand-in for GL.
  {
    const calls = [], uni = {};
    const gl = new Proxy({}, { get: (o, k) => {
      if (typeof k !== 'string') return undefined;
      if (/^[A-Z_0-9]+$/.test(k)) return k;
      return (...a) => { calls.push([k, a]); if (k.startsWith('uniform')) uni[a[0]] = a.slice(1); return {}; };
    } });
    const u = new Proxy({}, { get: (o, k) => k });
    ctx.FS_PART = 'fs';
    const rg = new ctx.Renderer(); rg.opts = { particles: true }; rg.gl = gl; rg.white = 'white';
    rg._prog = (vs, fs) => { rg._progArgs = [vs, fs]; return { p: 'prog', u }; };
    rg._buf = () => ({}); rg.backdrop = () => [0, 0, 0];
    rg._snowFlake = { asked: true, ready: true, failed: false, tex: 'flaketex', half: 2, gl: null,
                      geo: rr._snowFlakeGeo({ pos: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1]), uv: new Float32Array(6), idx: new Uint16Array([0, 1, 2]) }),
                      blend: ['SRC_ALPHA', 'ONE'] };
    Sky.weather = 'Clear'; Sky.next = 'Snow'; Sky.blend = 0.8;   // alpha 0.5
    rg._drawSnow(new Float32Array(16), eye, () => {}, [0, 0, 1], null, 0);
    const drew = calls.find(c => c[0] === 'drawElementsInstanced');
    t.ok(rg._progArgs && rg._progArgs[1] === 'fs' && /uTilt/.test(rg._progArgs[0]) && !/uRight|uUp/.test(rg._progArgs[0]), 'its own vertex stage with the tilt and no eye-facing axes');
    t.ok(drew && drew[1][1] === 3 && drew[1][2] === 'UNSIGNED_SHORT' && drew[1][4] === rg.snowFlakesDrawn && rg.snowFlakesDrawn === 300, 'the shape\'s triangles, once a flake: ' + JSON.stringify(drew && drew[1]));
    t.ok(uni.uLit && uni.uLit[0] === 2 && JSON.stringify(uni.uEmissive[0]) === '[1,1,1]' && near(uni.uMatAlpha[0], 0.5), 'unlit: uLit 2, white emissive, the node\'s alpha');
    t.ok(uni.uTilt && uni.uTilt[0] === false && uni.uTilt[1].length === 9 && uni.uPartLight === undefined && uni.uRight === undefined, 'the tilt given, no light kind or billboard axes');
    t.ok(calls.some(c => c[0] === 'blendFunc' && c[1][0] === 'SRC_ALPHA' && c[1][1] === 'ONE'), 'the flake\'s own blend');
    // r77 7: no depth test while it draws (the game's "always pass"), no write; the test back on after. The switch tests depth.
    const at = calls.findIndex(c => c[0] === 'drawElementsInstanced'), before = calls.slice(0, at).filter(c => c[1][0] === 'DEPTH_TEST').pop();
    t.ok(before && before[0] === 'disable' && calls.slice(at).some(c => c[0] === 'enable' && c[1][0] === 'DEPTH_TEST'), 'drawn over what is nearer, as the game: ' + JSON.stringify(before));
    ctx.WgPlayOptions = { precipDepth: () => true }; calls.length = 0;
    rg._drawSnow(new Float32Array(16), eye, () => {}, [0, 0, 1], null, 0);
    const at2 = calls.findIndex(c => c[0] === 'drawElementsInstanced'), before2 = calls.slice(0, at2).filter(c => c[1][0] === 'DEPTH_TEST').pop();
    t.ok(before2 && before2[0] === 'enable', 'the switch on: behind walls');
    delete ctx.WgPlayOptions;
    Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
    delete ctx.FS_PART;
  }
};
