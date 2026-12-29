/* The game's snow in the Preview (cs-ghidra/archive/r52_sky.md 8; 25_sky.js snowParams and snowNow, 44_wg_precip.js's flake
   pool): the flakes wanted by the weight over Snow Threshold, the node's alpha, the code defaults beside the record's keys,
   the fall at Snow Gravity Scale x Precip Gravity with the blended wind, the wrap round the eye in the Snow Diameter square
   and between the kill heights, the gradual entrance and the fill at once after an immediate switch, the flakes under the
   water left out, and snow.nif's systems kept off while the pool runs. The blizzard's node (r52_sky 9) is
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

  // 6. The fill at once, and inside the square and the kill heights.
  const eye = [1000, 2000, 50];
  let want = rr.snowNow(), S = {};
  rr._snowStep(S, want, eye, 0, true);
  let inside = true;
  for (let i = 0; i < S.n; i++) {
    const k = i * 4; if (!S.p[k + 3]) continue;
    if (Math.abs(S.p[k] - eye[0]) > 500 || Math.abs(S.p[k + 1] - eye[1]) > 500 || S.p[k + 2] - eye[2] < 400 || S.p[k + 2] - eye[2] > 500) inside = false;
  }
  t.ok(S.alive === 600 && inside, 'a snap: all 600 at once, in the square, Snow Height Min to Max above the eye');

  // 7. The entrance: up to (wanted - active) x dt / Snow Entrance Speed, by chance (a half here).
  S = {};
  rr._snowStep(S, want, eye, 1, false);
  t.ok(S.alive === 60, 'one second: 600 x 1 / 5 = 120, by a chance of a half 60: ' + S.alive);
  let g = 0; Sky.rand = () => (g = (g + 0.6180339887) % 1);   // spread over 0..1
  for (let i = 0; i < 400; i++) rr._snowStep(S, want, eye, 0.5, false);
  t.ok(S.alive <= 600 && S.alive > 580, 'then close to 600, never past it: ' + S.alive);
  Sky.rand = () => 0.5;

  // 8. The motion: the blended wind and the fall; the wraps sideways and from Low Kill to High Kill.
  const one = { wanted: 1, max: 1, diameter: 1000, hMin: 400, hMax: 500, lowKill: 150, highKill: 700, entrance: 5, wind: [10, -20], fall: 75 };
  S = { p: new Float32Array([eye[0], eye[1], eye[2] + 100, 1]), n: 1 };
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[0], eye[0] + 10) && near(S.p[1], eye[1] - 20) && near(S.p[2], eye[2] + 25), 'one second: the wind and 75 down');
  S.p.set([eye[0] + 495, eye[1] - 495, eye[2] + 100, 1]);
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[0], eye[0] + 505 - 1000) && near(S.p[1], eye[1] - 515 + 1000), 'out of the square: back in on the far side');
  S.p.set([eye[0], eye[1], eye[2] - 140, 1]);
  rr._snowStep(S, one, eye, 1, false);
  t.ok(near(S.p[2], eye[2] - 215 + 850) && S.alive === 1, 'past Low Kill: from the top again, Low + High Kill higher');
  S.p.set([eye[0], eye[1], eye[2] - 140, 1]);
  rr._snowStep(S, Object.assign({}, one, { wanted: 0 }), eye, 1, false);
  t.ok(S.alive === 0 && S.p[3] === 0, 'with fewer wanted: it falls out and is not sent back');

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
  const F = { half: 3, matAlpha: 0.8 };
  const n = rr._snowPack(S, F, 0.5, 0);
  t.ok(n === 1 && near(S.buf[2], 10) && near(S.buf[3], 3) && near(S.buf[7], 0.4), 'one over the water: half-size 3, alpha 0.5 x 0.8');
  t.ok(rr._snowPack(S, F, 1, null) === 2, 'with no water both are drawn');

  // 10. The frame's step: the first, an immediate switch and a cell crossed fill the pool at once; with no GL nothing is drawn.
  rr._snow = null; rr._snowFlake = null;
  Sky.weather = 'Snow'; Sky.next = null; Sky.blend = 0;
  rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600 && !rr.snowFlakesDrawn, 'the first frame: all at once');
  rr._snow.p.fill(0); rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 0, 'no snap at dt 0: none come in');
  Sky.setImmediate(8); rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600, 'an immediate switch: all at once again');
  rr._snow.p.fill(0); rr._drawSnow(null, [eye[0] + 8192, eye[1], eye[2]], () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.alive === 600, 'a cell crossed: all at once');
  Sky.weather = 'Clear'; rr._drawSnow(null, eye, () => {}, [0, 0, 1], null, 0);
  t.ok(rr._snow.p === null, 'no snow: the pool is let go');
};
