/* 25_sky.js timings against Morrowind.exe (cs-ghidra/archive/r20.md): the star fade-out, the sunrise and sunset colour
   windows (peak at the window midpoint), the sun's constants, land fog depth, underwater fog anchors, sun glare. */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '25_sky.js'), 'utf8');
  const Sky = new Function(src + '\nreturn Sky;')();
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const T = Sky.timing();   // no engine data: the vanilla numbers
  t.ok(T.sunrise === 6 && T.sunset === 18 && T.fogDepthChangeSpeed === 1 && T.sunGlareFaderMax === 0.8, 'defaults');

  // 1. Stars: in 19-21, full 21-04, out 04-06.
  const st = (h, g) => Sky.stars(h, T, g);
  t.ok(st(12) === 0 && st(19) === 0 && near(st(20), 0.5) && st(21) === 1, 'stars fade in 19-21');
  t.ok(st(0) === 1 && st(3) === 1 && st(3.99) > 0.99, 'stars full until 04:00');
  t.ok(near(st(5), 0.5) && st(6) === 0 && st(7) === 0, 'stars fade out 04-06');
  t.ok(near(st(5, 0.5), 0.25) && st(2, 0) === 0, 'stars times Glare View');
  t.ok(st(5.999, 0.1) === 0 && st(2, 0.0005) === 0, 'hidden below 0.001');

  // 2. Colors: peak at the window midpoint. Vanilla sky pre 0.5, post 1, duration 2: window 5.5..9, mid 7.25.
  const A = [1, 0, 0], D = [0, 1, 0], S = [0, 0, 1], N = [0, 0, 0];
  const stops = [A, D, S, N];
  const I = (h) => Sky.interp(stops, T.sky, h, T);
  const eq = (c, d) => c.every((v, i) => near(v, d[i], 1e-9));
  t.ok(eq(I(5.4), N) && eq(I(5.5), N), 'night before the window');
  t.ok(eq(I(6), [(6 - 5.5) / 1.75, 0, 0]), 'sunrise time is only 29 percent of the way to the sunrise color');
  t.ok(eq(I(7.25), A), 'sunrise color at the window midpoint (sunrise + 1.25 h)');
  t.ok(eq(I(9), D) && eq(I(12), D), 'day after the window');
  t.ok(near(I(8.125)[0], 0.5) && near(I(8.125)[1], 0.5), 'halfway from sunrise color to day');
  // Sunset window: 18 - 1.5 = 16.5 .. 18 + 2 + 0.5 = 20.5, midpoint 18.5.
  t.ok(eq(I(16.4), D) && eq(I(18.5), S) && eq(I(20.5), N) && eq(I(23), N), 'sunset window peaks at its midpoint');
  t.ok(eq(I(17.5), [0, 0.5, 0.5]), 'half the first half: day to sunset');

  // 3. Sun path: light = (-x, -75, 400 - |x|), x = (1 - 2f) * -400.
  const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
  const dEnd = T.sunset + T.sunsetDuration;                       // 20
  const f = (h) => (h - T.sunrise) / (dEnd - T.sunrise);
  const light = (h) => { const lx = 400 * (1 - 2 * f(h)); return norm([lx, -75, 400 - Math.abs(lx)]); };
  const same = (a, b) => a.every((v, i) => near(v, b[i], 1e-9));
  t.ok(same(Sky.sunDir(13, T), norm([0, -75, 400])), 'noon-ish (midday of the day window): (0, -75, 400), tilt 0.1875');
  t.ok(near(Sky.sunDir(13, T)[1] / Sky.sunDir(13, T)[2], -0.1875), 'y over height is 0.1875, not 0.268');
  t.ok(same(Sky.sunDir(9, T), light(9)) && same(Sky.sunDir(17, T), light(17)), 'straight-line path');
  t.ok(near(Sky.sunDir(6, T)[2], 0) && Sky.sunDir(6, T)[0] > 0.9 && near(Sky.sunDir(20, T)[2], 0) && Sky.sunDir(20, T)[0] < -0.9, 'ends on the horizon, east to west');
  // The light (r52_misc 13): from (-x, -75, 100), the same x as the disc, by day and at night.
  const SL = (h) => Sky.at(h).sunLight;
  const g = (1 + 24 - 20) / (24 - 20 + 6);
  const lx = 400 * (2 * g - 1);
  t.ok(same(SL(1.0), norm([lx, -75, 100])), 'night light: the game\'s formula');
  t.ok(same(SL(13), norm([0, -75, 100])) && near(Math.asin(SL(13)[2]) * 180 / Math.PI, 53.13, 0.01), 'midday light: (0, -75, 100), about 53 degrees high');
  t.ok(same(SL(6), norm([400, -75, 100])) && same(SL(20), norm([-400, -75, 100])), 'sunrise from the east, the end of sunset from the west');
  t.ok(near(SL(6)[1], SL(20)[1], 1e-9) && near(SL(6)[2], SL(20)[2], 1e-9), 'the same lean south and up at both ends');
  t.ok([5.9999, 6.0001, 19.9999, 20.0001, 23.9999, 0.0001].every((h) => SL(h)[2] > 0.2), 'never flat: always 100 up');
  const jump = (a, b) => Math.hypot(...SL(a).map((c, i) => c - SL(b)[i]));
  t.ok(jump(5.9999, 6.0001) < 1e-3 && jump(19.9999, 20.0001) < 1e-3 && jump(23.9999, 0.0001) < 1e-3, 'no jump at sunrise, sunset or midnight');
  t.ok(same(SL(9), norm([400 * (1 - 2 * f(9)), -75, 100])) && !same(SL(9), Sky.sunDir(9, T)), 'the light is not the disc');
  t.ok(Sky.at(1.0).sunDir[2] < 0 && Sky.at(13).sunDir[2] > 0, 'the disc stays below the horizon at night (frame unchanged)');
  t.ok(same(Sky.sunDir(20.0001, T).map((c) => +c.toFixed(3)), Sky.sunDir(19.9999, T).map((c) => +c.toFixed(3))), 'continuous at the end of sunset');
  t.ok(Math.abs(Sky.sunDir(5.9999, T)[0] - Sky.sunDir(6.0001, T)[0]) < 1e-3, 'continuous at sunrise');

  // 4. Land fog depth over Fog Depth Change Speed.
  const L = (h) => Sky.landFogDepth(h, T, 0.8, 0.2);
  t.ok(near(L(3), 0.2) && near(L(6), 0.2) && near(L(6.5), 0.5) && near(L(7), 0.8) && near(L(12), 0.8) && near(L(18), 0.8), 'dawn ramp and day');
  t.ok(near(L(18.5), 0.5) && near(L(19), 0.2) && near(L(23), 0.2), 'dusk ramp and night');
  t.ok(near(Sky.landFogDepth(6.5, Object.assign({}, T, { fogDepthChangeSpeed: 2 }), 0.8, 0.2), 0.35), 'ramp length is the key, not Sunrise Duration');
  t.ok(near(Sky.landFogDepth(6.5, T, 0.8, null), 0.8), 'missing night depth falls back to day');

  // 5. Underwater fog anchors.
  const v = { sunrise: 3, day: 2.5, sunset: 3, night: 4 }, U = (h) => Sky.underwaterAmount(h, T, v);
  t.ok(near(U(0), 4) && near(U(3), 3.5) && near(U(6), 3) && near(U(12), 2.5) && near(U(9), 2.75), 'night to sunrise to day');
  t.ok(near(U(15), 2.75) && near(U(18), 3) && near(U(21), 3.5) && near(U(24), 4), 'day to sunset to night');
  t.ok(near(Sky.underwaterAmount(12, T, { sunrise: -5, day: -1, sunset: -5, night: -5 }), 0), 'clamped at zero');

  // 6. Sun glare: triangle sunrise..sunset, x 0.8 x Glare View.
  const G = (h, gv) => Sky.sunGlare(h, T, gv);
  t.ok(G(5.9) === 0 && G(6) === 0 && G(18) === 0 && G(19) === 0, 'zero outside Sunrise..Sunset (not the duration)');
  t.ok(near(G(12), 0.8) && near(G(9), 0.4) && near(G(15), 0.4), 'peak at midday x 0.8');
  t.ok(near(G(12, 0.25), 0.2), 'x Glare View');
  t.ok(near(Sky.sunGlare(12, Object.assign({}, T, { sunGlareFaderMax: 2 })), 1), 'fader max clamped to 1');

  // 7. Sun disc alpha (r23 section 2): Sunrise Duration ramp up, 1, Sunset Duration ramp down, then min with Glare View.
  const V = (h) => Sky.sunVis(h, T);
  t.ok(V(5.9) === 0 && V(6) === 0 && near(V(7), 0.5) && V(8) === 1 && V(12) === 1 && V(18) === 1, 'disc alpha: 0, ramp over Sunrise Duration, 1');
  t.ok(near(V(19), 0.5) && V(20) === 0 && V(23) === 0 && V(2) === 0, 'disc alpha: ramp down over Sunset Duration, 0 at night');
  t.ok(near(Sky.sunVis(6.5, Object.assign({}, T, { sunriseDuration: 1 })), 0.5), 'the ramp is the Sunrise Duration key');
  t.ok(Sky.at(5.8).sunVis === 0 && Sky.at(12).sunVis === 1 && near(Sky.at(7).sunVis, 0.5), 'at(): the same alpha with a Glare View of 1');
  // The disc color: white to Sunset Time - Sun Pre-Sunset Time (1 h), the sunset color at Sunset Time, no sunrise tint.
  const sc = [1, 0.5, 0.25], C = (h) => Sky.sunDiscColor(h, T, sc);
  t.ok(eq(C(6), [1, 1, 1]) && eq(C(7), [1, 1, 1]) && eq(C(12), [1, 1, 1]) && eq(C(17), [1, 1, 1]), 'disc white until Sunset Time - Sun Pre-Sunset Time; no sunrise tint');
  t.ok(eq(C(17.5), [1, 0.75, 0.625]) && eq(C(18), sc) && eq(C(19), sc), 'linear to the sunset color, reached at Sunset Time and kept');
  t.ok(eq(Sky.sunDiscColor(17.9, Object.assign({}, T, { sun: [0, 0, 0, 1.25] }), sc), [1, 1, 1]) && eq(Sky.sunDiscColor(18, Object.assign({}, T, { sun: [0, 0, 0, 1.25] }), sc), sc), 'a pre-sunset time of 0 steps at Sunset Time');

  // 8. Fog (r23 section 1): start = far - depth x (far - near), end = far; depth 0 gives start = end = far.
  const far = 8192, near16 = 16;
  const saved = { data: Sky.data };
  const fogAt = (depthDay) => {
    Sky.data = { ini: { weathers: { Clear: { fogDepthDay: depthDay } } }, renderer: { fog: { viewingDistance: far } } };
    return Sky.openmwFog(12);
  };
  let fg = fogAt(0.5);
  t.ok(near(fg.start * 8192, far - 0.5 * (far - near16), 1e-6) && near(fg.end * 8192, far, 1e-6), 'fog start has the near term: far - depth x (far - near)');
  fg = fogAt(0);
  t.ok(near(fg.start, fg.end) && near(fg.end * 8192, far, 1e-6), 'depth 0: start = end = far, not pushed out');
  fg = fogAt(2.5);
  t.ok(fg.start < 0 && near(fg.start * 8192, far - 2.5 * (far - near16), 1e-6), 'a depth above 1 starts behind the eye');
  // Play's own View Distance, once moved, ends the fog instead; never outside Play, and distant fog keeps its own.
  { const c = Sky.farView.constructor('return this')(), was = [c.WgPlay, c.WgPlayOptions];
    c.WgPlay = { on: true }; c.WgPlayOptions = { viewDist: () => 3000 };
    t.ok(near(fogAt(0.5).end * 8192, 3000, 1e-6), 'Play\'s View Distance ends the fog');
    const dist = v => { c.WgPlayOptions.viewDist = () => v; Sky.data.renderer.fog.useDistantFog = true; return Sky.openmwFog(12).end; };
    t.ok(dist(3000) === dist(7000), 'distant fog is not moved by it');
    c.WgPlay.on = false; c.WgPlayOptions.viewDist = () => 3000; t.ok(near(fogAt(0.5).end * 8192, far, 1e-6), 'nor the Preview\'s fog');
    [c.WgPlay, c.WgPlayOptions] = was; }
  Sky.data = saved.data;
};
