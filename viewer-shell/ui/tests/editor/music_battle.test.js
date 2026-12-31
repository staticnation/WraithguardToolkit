/* Battle music (63_wg_sound.js `musicKind`, `musicNext`, the music tick): Music/Battle while an
   actor of the scene's scripts fights the player, Music/Explore otherwise, a track of the
   other kind faded out on the switch, and Explore playing on when the data folders have no
   Battle music. Also (cs-ghidra/archive/r69_open_rows.md) each track a fresh random pick, so one can come twice in a row, with
   Options' "Shuffled music" for a shuffle instead, and the region sounds' wait counted from the end of the last one (r74 §8.1: outdoors only, a new region resetting nothing). */
'use strict';
const { page, EDITOR, source } = require('./harness');

module.exports = async (t) => {
  const lists = { explore: ['music/explore/a.mp3', 'music/explore/b.mp3'], battle: ['music/battle/x.mp3'] };
  const asked = [];
  let regionList = [];
  const p = page({ modules: EDITOR, engine: (cmd, a) => { if (cmd === 'music_list') { asked.push(a.kind); return lists[a.kind] || []; } if (cmd === 'region_sounds') return regionList; return {}; }, answer: () => ({}) });
  const { w } = p;
  w.eval(source('src/63_wg_sound.js'));
  const S = w.WgSound;
  const tick = () => new Promise(r => setTimeout(r, 0));

  // A stand-in Web Audio: sources that remember being stopped, gains that remember a fade.
  const stopped = [], faded = [];
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(v, at) { faded.push(['lin', v]); }, exponentialRampToValueAtTime(v, at) { faded.push(['exp', v]); } });
  S.ctx = { currentTime: 0, createBufferSource: () => ({ connect() {}, start() {}, stop() { stopped.push(this.buffer); }, buffer: null }),
    createGain: () => ({ gain: param(), connect() {} }) };
  S.audio = () => S.ctx;
  S.buffer = async ({ path }) => path;
  const P = S.place;
  P.musicOn = true; P.mus = {}; P.scriptMusic = false;

  // No fight: Explore.
  const actors = new Map();
  w.WgScripts = { actors };
  t.ok(S.musicKind() === 'explore', 'no fight: Explore');
  await S.musicNext(); await tick();
  t.ok(P.music && P.music.kind === 'explore' && P.music.file.startsWith('music/explore/'), 'an Explore track plays (' + (P.music && P.music.file) + ')');

  // A rat fights the player (StartCombat player): Battle, the Explore track faded out.
  actors.set('rat', { key: 'rat', dead: false, combat: { player: true } });
  t.ok(S.fighting() && S.musicKind() === 'battle', 'the player fought: Battle');
  const was = P.music;
  S.musicFade(1);
  t.ok(P.music === null && stopped.includes(was.file), 'the Explore track fades out and stops');
  // r114 2: the fade is even in decibels, down the music volume's own line to -40 dB (v 0.5: the track's gain to 0.1).
  const last = faded[faded.length - 1];
  t.ok(last && last[0] === 'exp' && Math.abs(last[1] - Math.pow(10, -2 * P.musVol * P.vol)) < 1e-9, 'the fade is a decibel ramp: ' + JSON.stringify(last));
  // r114 2: the music volume is a decibel scale, -40 dB x (1 - v), silent under 0.001.
  t.ok(Math.abs(S.musicGain(0.5) - 0.1) < 1e-9 && Math.abs(S.musicGain(0.75) - Math.pow(10, -0.5)) < 1e-9 && S.musicGain(1) === 1, 'music gain: 0.5 is 0.10, 0.75 is 0.32, 1 is 1');
  t.ok(S.musicGain(0.0009) === 0 && S.musicGain(0) === 0 && Math.abs(S.musicGain(0.001) - Math.pow(10, -2 * 0.999)) < 1e-12, 'silent under 0.001');
  // r113 1: a volume byte's curve, and the sliders, shares and record multiplied into the byte before it.
  t.ok(Math.abs(S.loud(255) - 1) < 1e-3 && S.loud(0) === 0 && Math.abs(S.loud(200) - 0.44) < 0.01 && Math.abs(S.loud(163) - 0.25) < 0.01 && Math.abs(S.loud(127) - 0.15) < 0.01, 'loud: 255 full, 200 0.44, 163 0.25, 127 0.15');
  t.ok(Math.abs(S.byteOf({ gain: 1 }) - 255) < 0.01 && S.byteOf({ volume: 200, gain: 0.1 }) === 200 && Math.abs(S.byteOf({ gain: S.loud(120) }) - 120) < 1e-6, 'byteOf: the record\'s byte, else the byte the gain stands for');
  const keep = { vol: P.vol, fx: P.fxVol }; P.vol = 1; P.fxVol = 200 / 255;
  t.ok(Math.abs(S.level({ volume: 255 }, 1, 'fx') - S.loud(200)) < 1e-9 && S.level({ volume: 255 }, 1, 'flat') === S.loud(255) && Math.abs(S.level({ volume: 255 }, 0.5, 'own') - S.loud(127.5)) < 1e-9, 'level: the effects slider into the byte, past it flat, the master only for its own');
  P.vol = keep.vol; P.fxVol = keep.fx;
  // r113 5: with the eye below the water of a cell that has water, `Underwater` loops at the effects volume; up, it stops.
  {
    const asked = [], R = { water: { z: 0, half: 4096, centre: [0, 0] } }, keepCall = w.Engine.call, keepFx = P.fx;
    w.Engine.call = async (cmd, a) => { asked.push([cmd, a]); return cmd === 'sound_records' ? [{ id: 'Underwater', file: 'fx/envrn/undrwatr.wav', gain: 1, volume: 255 }] : []; };
    P.fx = P.fx || { connect() {} }; P.on = true;
    S.underwaterStep(R, [0, 0, -50]); await tick(); await tick();
    t.ok(P.under && asked.some(a => a[0] === 'sound_records' && a[1].ids[0] === 'Underwater') && P.underVoice && P.underVoice.src, 'under the water: the Underwater loop: ' + JSON.stringify(asked));
    const v = P.underVoice;
    S.underwaterStep(R, [0, 0, 50]);
    t.ok(!P.under && !P.underVoice && stopped.includes(v.src.buffer), 'up again: it stops');
    S.underwaterStep({ water: null }, [0, 0, -50]);
    t.ok(!P.under, 'no water in the cell: never under');
    w.Engine.call = keepCall; P.fx = keepFx;
  }
  P.mus = { gain: { value: 1 } }; P.vol = 1; S.placeMusicVolume(0.5); t.ok(Math.abs(P.mus.gain.value - 0.1) < 1e-9, 'the slider sets the music bus to the game\'s gain: ' + P.mus.gain.value);
  await S.musicNext(); await tick();
  t.ok(P.music.kind === 'battle' && P.music.file === 'music/battle/x.mp3', 'then a Battle track plays');

  // A rat fighting another actor is not the player's fight; a dead one fights no one.
  actors.set('rat', { key: 'rat', dead: false, combat: { key: 'guard' } });
  t.ok(!S.fighting(), 'two others fighting: not the player\'s fight');
  actors.set('rat', { key: 'rat', dead: true, combat: { player: true } });
  t.ok(S.musicKind() === 'explore', 'the foe dead: Explore again');

  // No Battle music in the data folders: Explore plays on through a fight.
  S.forget(); lists.battle = []; P.musicOn = true; P.mus = {};
  actors.set('rat', { key: 'rat', dead: false, combat: { player: true } });
  await S.musicNext(); await tick();
  t.ok(S._noBattle && P.music === null && S.musicKind() === 'explore', 'no Battle music: noted, and Explore is chosen');
  await S.musicNext(); await tick();
  t.ok(P.music && P.music.kind === 'explore', 'an Explore track plays through the fight');

  // The pick (r69): each track afresh at random, so the same one can play twice in a row (here the roll is always 0).
  S.forget(); lists.explore = ['music/explore/a.mp3', 'music/explore/b.mp3', 'music/explore/c.mp3']; P.musicOn = true; P.mus = {};
  actors.clear();
  const rnd = w.Math.random, picked = [];
  w.Math.random = () => 0;
  for (let i = 0; i < 3; i++) { await S.musicNext(); await tick(); picked.push(P.music.file); P.music = null; }
  t.ok(picked.every(f => f === picked[0]), 'the game\'s pick: a fresh roll each time, the same track again: ' + picked.join(', '));
  // Options' "Shuffled music" (not the game's): every track once before any repeats.
  w.localStorage.setItem('wgPlayMusicShuffle', '1'); w.Math.random = rnd; S.forget(); P.musicOn = true; P.mus = {};
  const round = [];
  for (let i = 0; i < 3; i++) { await S.musicNext(); await tick(); round.push(P.music.file); P.music = null; }
  t.ok(new Set(round).size === 3, 'Shuffled music on: each of the three once in a round: ' + round.join(', '));
  w.localStorage.removeItem('wgPlayMusicShuffle');

  // Region sounds (r69, r74 §8.1): the wait to the next one starts when the last one ends; the timer runs only outdoors
  // (or in a room like it) in a region; a roll that picks none starts a new wait; a new region resets nothing.
  S.forget(); P.musicOn = false;
  let T = 100; const perf = w.performance.now; w.performance.now = () => T * 1000;
  S.loadFallbacks = () => {}; S._fb = {}; S.fbNum = (k, d) => (/Minimum_Time/.test(k) ? 2 : /Maximum_Time/.test(k) ? 2 : d);
  let here = { kind: 'ext', region: 'ascadian isles region' };
  S.cellUnder = () => here; S.weatherStep = () => {};
  regionList = [{ file: 'fx/envrn/bird1.wav', chance: 100, gain: 1 }];
  const shots = []; let src = null; const srcStopped = [];
  const mk = () => { src = { onended: null, stop() { srcStopped.push(this); } }; return src; };
  S.oneShot = async d => { shots.push(d.file); return mk(); };
  const step = async (at, sc = null) => { T = at; S.worldSound(sc, [0, 0, 0]); await tick(); await tick(); };
  await step(100);
  t.ok(P.regionList && P.regionList.length === 1 && P.regionWait === 2 && P.regionT === 0, 'a region: the list asked for, the first wait drawn like the others: ' + P.regionWait);
  await step(101);
  t.ok(shots.length === 0 && P.regionT === 1, 'the timer counts up outdoors: ' + P.regionT);
  await step(102);
  t.ok(shots.length === 1 && P.regionPlay === true && typeof src.onended === 'function', 'one plays and the timer holds while it does');
  await step(110);
  t.ok(shots.length === 1 && P.regionT === 0, 'none more while it plays, however long it lasts, the timer at 0');
  src.onended();
  await step(111);
  t.ok(shots.length === 1 && P.regionT === 1, 'it ended at 110: the wait counts from its end');
  await step(112);
  t.ok(shots.length === 2, 'then the next, 2 seconds after its end');
  src.onended();
  // A sound that cannot play does not hold the timer for good.
  S.oneShot = async () => undefined;
  await step(114);
  t.ok(P.regionPlay === false && P.regionT === 0, 'a sound that did not play: the wait starts at once');
  S.oneShot = async d => { shots.push(d.file); return mk(); };
  // A roll that picks none starts a new wait from 0.
  regionList.length = 0; regionList.push({ file: 'fx/envrn/bird2.wav', chance: 0, gain: 1 });
  P.regionList = regionList.slice(); const before = shots.length;
  await step(116);
  t.ok(shots.length === before && P.regionT === 0 && P.regionPlay === false, 'a roll that picks none: nothing plays, a new wait from 0');
  await step(117);
  t.ok(P.regionT === 1, 'and it counts again: ' + P.regionT);
  // A new region mid-wait keeps the wait.
  regionList = [{ file: 'fx/envrn/wind.wav', chance: 100, gain: 1 }];
  here = { kind: 'ext', region: 'west gash region' };
  await step(117.5);
  t.ok(P.region === 'west gash region' && P.regionT === 1.5 && P.regionWait === 2, 'a new region mid-wait: the wait runs on: ' + P.regionT);
  await step(118);
  t.ok(shots[shots.length - 1] === 'fx/envrn/wind.wav', 'the sound comes when the old wait is up, from the new region\'s list');
  // A new region while one plays: it plays on and its end starts the wait.
  const playing = src; here = { kind: 'ext', region: 'ascadian isles region' };
  await step(119);
  t.ok(srcStopped.indexOf(playing) < 0 && P.regionPlay === true && P.regionT === 0, 'a new region while one plays: it plays on, the timer held');
  playing.onended();
  await step(120);
  t.ok(P.regionPlay === false && P.regionT === 1, 'its end starts the wait in the new region: ' + P.regionT);
  // Indoors (a plain room): the sound stops and the timer does not run.
  await step(121);
  t.ok(P.regionPlay === true, 'one plays');
  const inRoom = src; S.cellUnder = () => null;
  const room = { centre: { kind: 'int', quasi: false, region: '' } };
  await step(122, room);
  t.ok(srcStopped.indexOf(inRoom) >= 0 && P.regionPlay === false && P.regionT === 0, 'indoors the sound stops');
  await step(130, room);
  t.ok(P.regionT === 0 && shots.length === 4, 'and the timer does not run there: ' + P.regionT + ' ' + shots.length);
  // A room that behaves like outdoors, in a region: the timer runs.
  const quasi = { centre: { kind: 'int', quasi: true, region: 'west gash region' } };
  await step(131, quasi);
  t.ok(P.regionT === 1, 'a room like outdoors in a region: the timer runs: ' + P.regionT);
  // Outdoors with no region: the timer does not run.
  S.cellUnder = () => ({ kind: 'ext', region: '' });
  await step(140);
  t.ok(P.regionT === 1, 'outdoors outside any region: the timer does not run: ' + P.regionT);
  w.performance.now = perf;
};
