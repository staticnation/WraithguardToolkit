/* The game's weather in the Preview (cs-ghidra/r43_sky.md, 25_sky.js): region rolls from the REGN chances, the timer
   by Hours Between Weather Changes, following the player's region with the Transition Delta crossfade, ChangeWeather and
   ModRegion acting on one region, the moons' shared clock, the star dome's turn, rain from the weather record, thunder,
   the storms' alpha ramp and the glare occlusion; 44_wg_precip.js's rain pool; ChangeWeather/ModRegion in 73_wg_scripts.js. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const scene = { origin: [0, 0], centre: { kind: 'ext', gx: 0, gy: 0, region: 'Ascadian Isles Region' },
    cells: [{ kind: 'ext', gx: 0, gy: 0, region: 'Ascadian Isles Region' }, { kind: 'ext', gx: 1, gy: 0, region: 'West Gash Region' }] };
  const flashes = [];
  const R = { opts: {}, dirty: false, _flash: 0, _flashNow() { return this._flash; }, lightning(a, d) { this._flash += a; flashes.push([a, d]); } };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: { activeElement: null, getElementById: () => null }, $: () => null, escHtml: s => String(s), T: k => k,
    schedulePreview() {}, App: { _scene: scene, R },
    Engine: { has: () => false, async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('25_sky.js'), ctx);
  const Sky = ctx.Sky;
  // The region list as 70_wg_regions.js holds it (`regions_list`: the chances as signed bytes).
  ctx.WgRegions = { list: [{ id: 'Ascadian Isles Region', weather: [60, 10, 5, 5, 10, 10, 0, 0, 0, 0] },
                            { id: 'West Gash Region', weather: [0, 0, 0, 0, 0, 0, 100, 0, 0, 0] }],
                    byId: null, load() {} };
  ctx.WgRegions.byId = new Map(ctx.WgRegions.list.map(r => [r.id.toLowerCase(), r]));
  const seq = (...v) => { let i = 0; Sky.rand = () => v[Math.min(i++, v.length - 1)]; };

  // 1. The roll: rand() % 100 against the running sum; past a total under 100 the region keeps its weather.
  seq(59 / 32768); t.ok(Sky.roll([60, 10, 5, 5, 10, 10, 0, 0, 0, 0], 3) === 0, 'roll 59: Clear (60)');
  seq(60 / 32768); t.ok(Sky.roll([60, 10, 5, 5, 10, 10, 0, 0, 0, 0], 3) === 1, 'roll 60: Cloudy');
  seq(95 / 32768); t.ok(Sky.roll([50, 20, 0, 0, 0, 0, 0, 0, 0, 0], 4) === 4, 'roll past a total of 70: the weather is kept');
  seq(10 / 32768); t.ok(Sky.roll([-10, 30, 0, 0, 0, 0, 0, 0, 0, 0], 0) === 1, 'signed bytes: -10 then 30 (sum 20 passes 10 at Cloudy)');
  ctx.WgRegions.byId.set('neg', { id: 'neg', weather: [246, 30] });
  t.ok(JSON.stringify(Sky.regnChances('neg')) === '[-10,30]', 'a byte above 127 is negative, as the game reads it');

  // 2. The clock: days passed count across midnight by the shortest way; the timer by Hours Between Weather Changes.
  const wx = v => ({ sky: [[v, v, v], [v, v, v], [v, v, v], [v, v, v]], fog: [[v, 0, 0], [v, 0, 0], [v, 0, 0], [v, 0, 0]],
    ambient: [[0, v, 0], [0, v, 0], [0, v, 0], [0, v, 0]], sun: [[0, 0, v], [0, 0, v], [0, 0, v], [0, 0, v]], sunDisc: [1, 1, 1], cloud: '', glareView: v });
  const weathers = {};
  Sky.WEATHERS.forEach((n, i) => { weathers[n] = wx(i / 10); });
  Sky.data = { ini: { weathers, timing: { hoursBetweenWeatherChanges: 20 } },
               records: { weathers: { Rain: { transitionDelta: 0.5, maxRaindrops: 450, rainThreshold: 0.6, windSpeed: 12 },
                                      Thunderstorm: { thunderFrequency: 0.4, thunderThreshold: 0.6, flashDecrement: 4 },
                                      Ashstorm: { stormThreshold: 0.7, transitionDelta: 0.05 } },
                          moons: { masser: { size: 94 } } } };
  Sky.days = 0; Sky._hourSeen = null; Sky._nextChange = null;
  Sky.clockTo(22); Sky.clockTo(23.5); Sky.clockTo(1);
  t.ok(Sky.days === 1 && near(Sky.absHour(), 25), '23:30 to 01:00 is one day on');
  Sky.clockTo(23); t.ok(Sky.days === 0, 'and back over midnight, one day back');
  Sky.clockTo(1); Sky._nextChange = null;
  t.ok(Sky.timerFires() === false && Sky._nextChange === 25 + 20, 'the first change is 20 hours on (the ini\'s 20, not 12)');
  Sky.clockTo(12); Sky.clockTo(20); t.ok(!Sky.timerFires(), 'not yet at 44 hours');
  Sky.clockTo(22); t.ok(Sky.timerFires() && Sky._nextChange === 65, 'past it: fires, and the next is 20 hours later');
  Sky.data.ini.timing = {}; t.ok(Sky.hoursBetween() === 12, 'code default 12');
  Sky.data.ini.timing = { hoursBetweenWeatherChanges: 20 };

  // 3. Following the player's region: set at once with no current weather, then a transition by Transition Delta.
  Sky.regions = new Map(); Sky.weather = 'Clear'; Sky.next = null; Sky.blend = 0; Sky._snap = true;
  Sky.setSimulate(true); Sky._snap = true; Sky._nextChange = 1e9;
  seq(0.5);   // 16384 % 100 = 84: Ascadian Isles' 84 is Rain (60+10+5+5 = 80, +10 = 90)
  Sky.step(0.1, 22, [100, 100, 0], true);
  t.ok(Sky.playerRegion === 'Ascadian Isles Region' && Sky.weather === 'Rain' && Sky.blend === 0, 'first sight: Rain at once, no fade');
  Sky.step(0.1, 22, [8192 + 100, 100, 0], true);   // into the West Gash: 100 percent Ashstorm
  t.ok(Sky.weather === 'Rain' && Sky.next === 'Ashstorm' && near(Sky.blend, 0.01 + 0.1 * 0.05), 'a new region: the transition starts at 0.01 and grows by dt x its Transition Delta');
  const mixed = Sky.at(12);
  const a = Sky._at1(12, 'Rain'), b = Sky._at1(12, 'Ashstorm');
  t.ok(mixed.next === 'Ashstorm' && near(mixed.sky[0], a.sky[0] + (b.sky[0] - a.sky[0]) * Sky.blend), 'the colours blend by the weights');
  t.ok(JSON.stringify(Sky.mix().map(x => x[0])) === '["Rain","Ashstorm"]' && near(Sky.mix()[0][1], 1 - Sky.blend), 'mix: current x (1 - blend), next x blend');
  for (let i = 0; i < 400 && Sky.blend < 1; i++) Sky.step(0.5, 22, [8192 + 100, 100, 0], true);
  t.ok(Sky.blend === 1 && Sky.weather === 'Rain', 'at 1 the swap waits for the next frame');
  Sky.step(0.1, 22, [8192 + 100, 100, 0], true);
  t.ok(Sky.weather === 'Ashstorm' && Sky.next === null && Sky.blend === 0, 'then the incoming weather is current');
  Sky.step(0.1, 22, [100, 100, 0], false);
  t.ok(Sky.playerRegion === '' && Sky._snap, 'an interior: no weather, the next exterior sets it at once');

  // 4. ChangeWeather and ModRegion: one region's weather; the view only in the player's region.
  Sky.step(0.1, 22, [8192 + 100, 100, 0], true);   // the West Gash again
  const other = Sky.changeWeather('Ascadian Isles Region', 2);
  t.ok(!other.here && Sky.regions.get('ascadian isles region').idx === 2, 'ChangeWeather elsewhere: that region\'s weather, not here');
  const here = Sky.changeWeather('west gash region', 5);
  Sky.step(0.1, 22, [8192 + 100, 100, 0], true);
  t.ok(here.here && Sky.next === 'Thunderstorm' && Sky.weather === 'Ashstorm', 'ChangeWeather here: a transition to it, not a snap');
  seq(30 / 32768);
  const mr = Sky.modRegion('Ascadian Isles Region', [0, 0, 0, 0, 20, 300, 0, 0, 0, 0]);
  t.ok(mr.idx === 5 && JSON.stringify(Sky.regions.get('ascadian isles region').chances.slice(4, 6)) === '[20,44]',
    'ModRegion: the chances as bytes (300 is 44), rolled again at once (30: Thunderstorm)');

  // 5. Thunder: rand01 <= w x Frequency x dt x 0.2 while w >= the threshold; the flash level set to 1.
  Sky.weather = 'Thunderstorm'; Sky.next = null; Sky.blend = 0; flashes.length = 0; R._flash = 0.3;
  seq(0.4 * 0.5 * 0.2 - 1e-6); Sky.thunder(0.5);
  t.ok(flashes.length === 1 && near(R._flash, 1) && flashes[0][1] === 4, 'a strike: flash to 1 (not added past it), Flash Decrement 4');
  seq(0.4 * 0.5 * 0.2 + 1e-6); Sky.thunder(0.5); t.ok(flashes.length === 1, 'just over the chance: none');
  Sky.weather = 'Rain'; Sky.next = 'Thunderstorm'; Sky.blend = 0.5; seq(0);
  Sky.thunder(0.5); t.ok(flashes.length === 1, 'below the Thunder Threshold (0.5 < 0.6): no strike');

  // 6. Rain from the record: floor((w - T) x Max / (1 - T)); the wind x 8 capped at 70.
  const rp = Sky.rainParams('Rain');
  t.ok(rp.max === 450 && rp.wind === 70 && near(rp.tilt, Math.atan(1.4)) && rp.diameter === 300 && rp.entrance === 5 && rp.gravity === 300,
    'the record\'s Max Raindrops and wind (12 x 8 capped at 70); the code defaults for the rest');
  t.ok(Sky.rainWanted(1, rp) === 450 && Sky.rainWanted(0.8, rp) === 225 && Sky.rainWanted(0.6, rp) === 0, 'drops by the weight over the threshold');
  Sky.weather = 'Rain'; Sky.next = 'Clear'; Sky.blend = 0.2;
  t.ok(Sky.rainNow().wanted === Math.floor((0.8 - 0.6) * 450 / 0.4), 'fading out: the weight is 1 - blend');

  // 7. Storms: alpha (w - T) / (1 - T) from the Storm Threshold.
  Sky.weather = 'Clear'; Sky.next = 'Ashstorm'; Sky.blend = 0.85;
  t.ok(near(Sky.stormAlpha('Ashstorm'), 0.5), 'Ashstorm at 0.85 with threshold 0.7: alpha 0.5');
  Sky.blend = 0.6; t.ok(Sky.stormAlpha('Ashstorm') === 0, 'under the threshold: not shown');

  // 8. The moons: one clock, (days + 16) % 24, three days a phase.
  t.ok(Sky.moonPhase(0).stage === 16 && Sky.moonPhase(0).phase === 5, 'day 0: stage 16, phase 5');
  t.ok(Sky.moonPhase(8).phase === 0 && Sky.moonPhase(8 + 24).phase === 0 && Sky.moonPhase(11).phase === 1, 'a 24-day cycle, 3 days a phase');
  t.ok(Sky.moonParams('masser').size === 94 && Sky.moonParams('secunda').size === 50, 'the ini\'s size, else the code default');
  Sky.next = null; Sky.blend = 0; Sky.weather = 'Clear';
  const m0 = Sky.moon('masser', 23, 1, 8), m1 = Sky.moon('masser', 12, 1, 8);   // stage 0: rises at 0, over 11.76 h
  t.ok(m1.alpha === 0 && m0.texture === 'tx_masser_full.dds', 'by day nothing; phase 0 is the full moon\'s texture');
  t.ok(Sky.moon('masser', 2, 1, 8 + 12).texture === 'tx_masser_new.dds', 'phase 4, twelve days on, the new moon\'s');
  const m2 = Sky.moon('masser', 2, 1, 8);
  t.ok(m2.alpha > 0 && m2.dir[2] > 0 && near(m2.progress, 2 / (12 / 1.02)), 'stage 0, 02:00: up, in the night window');
  t.ok(Sky.moon('masser', 2, 0.25, 8).alpha <= 0.25, 'at most the Glare View');
  t.ok(Sky.moon('secunda', 2, 1, 8).texture === 'tx_secunda_full.dds', 'Secunda shares the clock');

  // 9. The star dome: hour / 24 x pi/2 + fmod(days, 4) x pi/2, continuous at midnight.
  Sky.days = 1; const before = Sky.starRot(23.999); Sky.days = 2; const after = Sky.starRot(0);
  t.ok(near(before, after, 1e-3) && near(Sky.starRot(12), 2 * Math.PI / 2 + Math.PI / 4), 'a quarter turn a day, no snap at midnight');
  Sky.days = 4; t.ok(near(Sky.starRot(0), 0), 'and round again after four days');

  // 10. The glare occlusion: a ray every third frame, the fader at about 4 a second.
  Sky._occl = { k: 1, want: 1, frame: 0 };
  let casts = 0; const blocked = () => { casts++; return true; };
  const k1 = Sky.glareOcclusion([0, 0, 0], [0, 0, 1], 0.1, false, blocked);
  Sky.glareOcclusion([0, 0, 0], [0, 0, 1], 0.1, false, blocked); Sky.glareOcclusion([0, 0, 0], [0, 0, 1], 0.1, false, blocked);
  t.ok(near(k1, 0.6) && casts === 1 && near(Sky._occl.k, 0), 'blocked: one ray in three frames, 0.4 a tenth of a second');
  t.ok(Sky.glareOcclusion([0, 0, 0], [0, 0, 1], 0.1, true, () => false) === 0, 'under the water: left as it is');

  // 11. The fixed choice still stands with the simulation off.
  Sky.setSimulate(false); Sky.pick('Foggy');
  t.ok(Sky.weather === 'Foggy' && Sky.next === null, 'off: the picker\'s weather, at once');
  Sky.step(1, 12, [100, 100, 0], true);
  t.ok(Sky.weather === 'Foggy', 'and nothing rolls');

  // 12. The rain pool (44_wg_precip.js): drops come in by the Entrance Speed and stop at the wanted count.
  ctx.Renderer = function () {}; ctx.Renderer.prototype.drawParticles = function () {};
  vm.runInContext(src('44_wg_precip.js'), ctx);
  const rr = new ctx.Renderer(); rr.opts = {};
  Sky.weather = 'Rain'; Sky.next = null; Sky.blend = 0;
  const want = rr.precipNow();
  t.ok(want && want.kind === 'rain' && want.wanted === 450 && want.max === 450, 'precipNow: the record\'s drops');
  const pool = {};
  rr._rainStep(pool, want, [0, 0, 0], 1);
  t.ok(pool.alive === 90, 'one second: (450 - 0) x 1 / 5 come in');
  for (let i = 0; i < 200; i++) rr._rainStep(pool, want, [0, 0, 0], 0.5);
  t.ok(pool.alive <= 450 && pool.alive > 400, 'then close to 450, never past it: ' + pool.alive);
  Sky.next = 'Clear'; Sky.blend = 0.5;
  const less = rr.precipNow();
  for (let i = 0; i < 400; i++) rr._rainStep(pool, less, [0, 0, 0], 0.1);
  t.ok(less.wanted === 0 && pool.alive === 0, 'fading out under the threshold: the drops fall out and are not sent back');
  Sky.weather = 'Ashstorm'; Sky.next = null; Sky.blend = 0;
  t.ok(rr.precipNow().kind === 'mesh' && rr.precipNow().alpha === 1, 'a storm at full weight: its mesh, alpha 1');

  // 13. The scripts: ChangeWeather sets that region's; ModRegion writes and rolls.
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  const learn = (id, body) => S.learn(id, { id, text: 'begin ' + id + '\n' + body + '\nend' });
  const run = (id) => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); S.runOne(g, null); return g; };
  Sky.simulate = true; Sky.playerRegion = 'West Gash Region';
  learn('cw', 'ChangeWeather "Ascadian Isles Region" 8');
  run('cw');
  t.ok(Sky.regions.get('ascadian isles region').idx === 8 && S.log.some(l => /not the player's region/.test(l.text || l.msg || JSON.stringify(l))),
    'ChangeWeather on another region: set there, logged as not seen');
  seq(0.5);
  learn('mr', 'ModRegion "West Gash Region" 0 0 0 0 0 0 0 0 0 100');
  run('mr');
  t.ok(Sky.regions.get('west gash region').idx === 9 && Sky.regions.get('west gash region').chances[9] === 100, 'ModRegion: 100 Blizzard, rolled at once');
  // GetMasserPhase and GetSecundaPhase: the one clock.
  Sky.days = 12;   // stage (12 + 16) % 24 = 4: phase 1
  learn('mp', 'short m\nshort s\nset m to GetMasserPhase\nset s to GetSecundaPhase');
  const gm = run('mp');
  const loc = (g, n) => g.locals.get(n).v;
  t.ok(loc(gm, 'm') === 1 && loc(gm, 's') === 1, 'GetMasserPhase and GetSecundaPhase: both phase 1 on day 12');
};
