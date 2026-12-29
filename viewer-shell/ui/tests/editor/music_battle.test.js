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
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(v, at) { faded.push(v); } });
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
  t.ok(P.music === null && faded.includes(0) && stopped.includes(was.file), 'the Explore track fades out and stops');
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
