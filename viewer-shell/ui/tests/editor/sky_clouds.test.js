/* The clouds at the game's speed (cs-ghidra/archive/r52_sky.md 7; 25_sky.js cloudOpacity and cloudStep, 06_gl.js's two timers):
   each layer's V by its own weather's Cloud Speed, by real time or with Timescale Clouds by the game hours, the wrap at 4,
   the incoming layer's opacity by its Clouds Maximum Percent, and the hand-over when a change ends, and the incoming layer keeping its V between changes (r73 6.4). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: { activeElement: null, getElementById: () => null }, $: () => null, escHtml: s => String(s), T: k => k,
    schedulePreview() {}, App: { R: { opts: {}, dirty: false } },
    Engine: { has: () => false, async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('25_sky.js'), ctx);
  const Sky = ctx.Sky;
  const ramp = (speed, cmp) => ({ sky: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], fog: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    ambient: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sun: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sunDisc: [1, 1, 1],
    cloud: 'tx_' + speed + '.dds', cloudSpeed: speed, cloudsMaxPercent: cmp, glareView: 1 });
  const timing = {};
  Sky.data = { ini: { timing, weathers: { Clear: ramp(1.25, 1), Thunderstorm: ramp(3, 0.66), Blizzard: ramp(7.5, 1) } } };

  // 1. The opacity: min(t / the incoming weather's Clouds Maximum Percent, 1); the current layer's is 1 minus that.
  t.ok(near(Sky.cloudOpacity(0.33, 0.66), 0.5), 'half of 0.66 in: half opacity');
  t.ok(Sky.cloudOpacity(0.7, 0.66) === 1 && Sky.cloudOpacity(1, 1) === 1, 'past its Clouds Maximum Percent: fully in');
  t.ok(near(Sky.cloudOpacity(0.25, 1), 0.25) && Sky.cloudOpacity(0, 0.66) === 0, 'at 1 the plain t');
  t.ok(Sky.cloudOpacity(0.1, 0) === 1, 'a percent of 0: in at once, no divide by zero');
  Sky.weather = 'Clear'; Sky.next = 'Thunderstorm'; Sky.blend = 0.33;
  let now = Sky.at(12);
  t.ok(near(now.cloudBlend, 0.5) && now.cloudNext === 'tx_3.dds', 'at(): the blend is the incoming layer\'s opacity, not t');
  t.ok(now.cloudSpeed === 1.25 && now.cloudSpeedNext === 3, 'at(): each layer keeps its own speed, nothing blended');

  // 2. Two layers, two speeds: 0.005 x Cloud Speed x 0.5 a real second, times the Time slider's pace.
  const st = { v0: 0, v1: 0, w0: null, w1: null, hour: null };
  Sky.weather = 'Clear'; Sky.next = null; Sky.blend = 0;
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(near(st.v0, 0.5 * 0.0025 * 1.25), 'a real half second at the game\'s pace: 0.5 x 0.005 x 1.25 x 0.5');
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 3);
  t.ok(near(st.v0, 0.5 * 0.0025 * 1.25 * 4), 'the Time slider at three times the pace triples the step (Timescale Clouds off)');
  t.ok(st.v1 === 0, 'no change: the incoming layer does not scroll');
  st.v0 = 0.25;
  Sky.next = 'Thunderstorm'; Sky.blend = 0.2;
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v1 === 0 && st.w1 === 'Thunderstorm', 'the first change: the incoming layer starts at the mesh\'s own scroll (0), not the current one\'s (r73 6.4)');
  st.v1 = 0.25;
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(near(st.v0 - 0.25, 0.5 * 0.0025 * 1.25) && near(st.v1 - 0.25, 0.5 * 0.0025 * 3), 'each layer at its own weather\'s speed');
  const held = [st.v0, st.v1];
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v0 === held[0] && st.v1 === held[1], 'a held clock (dt 0, no hours): nothing moves, nothing jumps');

  // 3. The wrap: when any V reaches 4, 4 is taken from all.
  st.v0 = 3.9999; st.v1 = 1.5;
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(st.v0 < 0.01 && st.v0 >= 0 && near(st.v1, 1.5 + 0.5 * 0.0025 * 3 - 4), 'the current layer reaches 4: 4 off both');
  st.v0 = 2; st.v1 = 3.99999;
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(st.v1 < 0.01 && near(st.v0, 2 + 0.5 * 0.0025 * 1.25 - 4), 'the incoming layer reaches 4: 4 off both');

  // 4. The hand-over: when the change ends, the incoming layer's V is the current one's.
  st.v0 = 0.1; st.v1 = 0.7;
  Sky.weather = 'Thunderstorm'; Sky.next = null; Sky.blend = 0;
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v0 === 0.7 && st.w0 === 'Thunderstorm' && st.w1 === null, 'the change ended: the incoming layer goes on as the current');
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(near(st.v0, 0.7 + 0.5 * 0.0025 * 3), 'and at its own speed');
  // The incoming layer keeps its V between changes: the next change starts it where the last one left it (r73 6.4).
  const left = st.v1;
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(st.v1 === left && st.v0 > left, 'between changes: the incoming layer stands still while the current one scrolls on');
  Sky.next = 'Clear'; Sky.blend = 0.05;
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v1 === left && st.v1 !== st.v0 && st.w1 === 'Clear', 'the next change starts the incoming layer where the last change left it, not at the current layer');
  Sky.cloudStep(st, Sky.at(12), 0.5, 12, 1);
  t.ok(near(st.v1, left + 0.5 * 0.0025 * 1.25), 'and it scrolls from there during the change');
  Sky.next = null; Sky.blend = 0; Sky.weather = 'Clear';
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v0 === st.v1 && st.w0 === 'Clear', 'that change ends: the current layer takes the incoming one\'s V (0x440c80)');
  Sky.weather = 'Thunderstorm';
  Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  st.v0 = 0.3;
  Sky.next = 'Blizzard'; Sky.blend = 0.1; Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  st.v1 = 0.9;
  Sky.next = null; Sky.blend = 0; Sky.cloudStep(st, Sky.at(12), 0, 12, 1);
  t.ok(st.v0 === 0.3, 'a change called off (the weather stays): the current layer keeps its own V');

  // 5. Timescale Clouds: game hours passed x 0.005 x Cloud Speed x 30, the Time slider's pace not counted twice.
  timing.timescaleClouds = true;
  t.ok(Sky.timing().timescaleClouds === true, 'the ini key reaches the timings');
  Sky.weather = 'Clear';
  const s2 = { v0: 0, v1: 0, w0: null, w1: null, hour: null };
  Sky.cloudStep(s2, Sky.at(12), 0, 12, 1);
  Sky.cloudStep(s2, Sky.at(12.1), 0.5, 12.1, 50);
  t.ok(near(s2.v0, 0.1 * 0.005 * 1.25 * 30, 1e-9), 'a tenth of a game hour: 0.1 x 0.005 x 1.25 x 30, whatever the real time');
  const before = s2.v0;
  Sky.cloudStep(s2, Sky.at(20), 0.5, 20, 1);
  t.ok(s2.v0 === before, 'the hour slider jumped ahead: no spin');
  Sky.cloudStep(s2, Sky.at(19.5), 0.5, 19.5, 1);
  t.ok(s2.v0 === before, 'the hour went back: no scroll backwards');
  Sky.cloudStep(s2, Sky.at(19.5), 0.5, 19.5, 1);
  t.ok(s2.v0 === before, 'game time stopped: the clouds stop');
  Sky.cloudStep(s2, Sky.at(23.95), 0, 23.95, 1); Sky.cloudStep(s2, Sky.at(0.05), 0, 0.05, 1);
  t.ok(near(s2.v0 - before, 0.1 * 0.005 * 1.25 * 30, 1e-9), 'across midnight the hours count on');
  timing.timescaleClouds = false;
};
