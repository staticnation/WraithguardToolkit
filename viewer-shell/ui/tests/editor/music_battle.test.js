/* Battle music (63_wg_sound.js `musicKind`, `musicNext`, the music tick): Music/Battle while an
   actor of the scene's scripts fights the player, Music/Explore otherwise, a track of the
   other kind faded out on the switch, and Explore playing on when the data folders have no
   Battle music. Also (cs-ghidra/archive/r69_open_rows.md) each track a fresh random pick, so one can come twice in a row, with
   Options' "Shuffled music" for a shuffle instead, and the region sounds' wait counted from the end of the last one. */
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

  // Region sounds (r69): the wait to the next one starts when the last one ends, not when it started.
  S.forget(); P.musicOn = false;
  let T = 100; const perf = w.performance.now; w.performance.now = () => T * 1000;
  S.loadFallbacks = () => {}; S._fb = {}; S.fbNum = (k, d) => (/Minimum_Time/.test(k) ? 2 : /Maximum_Time/.test(k) ? 2 : d);
  S.cellUnder = () => ({ kind: 'ext', region: 'ascadian isles region' }); S.weatherStep = () => {};
  regionList = [{ file: 'fx/envrn/bird1.wav', chance: 100, gain: 1 }];
  const shots = []; let src = null;
  S.oneShot = async d => { shots.push(d.file); src = { onended: null }; return src; };
  S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  t.ok(P.regionList && P.regionList.length === 1 && P.regionNext === 102, 'a new region: the list asked for, the first after Min Time: ' + P.regionNext);
  T = 102; S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  t.ok(shots.length === 1 && P.regionNext === Infinity && typeof src.onended === 'function', 'one plays and the timer holds while it does');
  T = 110; S.worldSound(null, [0, 0, 0]); await tick();
  t.ok(shots.length === 1, 'none more while it plays, however long it lasts');
  src.onended();
  t.ok(P.regionNext === 112, 'it ends at 110: the next 2 seconds after its end, not after its start: ' + P.regionNext);
  T = 111; S.worldSound(null, [0, 0, 0]); await tick();
  t.ok(shots.length === 1, 'not before');
  T = 112; S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  t.ok(shots.length === 2, 'then the next');
  // A sound that cannot play does not hold the timer for good.
  S.oneShot = async () => undefined; T = 120; src.onended = null;
  P.regionNext = 0; S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  t.ok(P.regionNext === 122, 'a sound that did not play: the wait starts at once: ' + P.regionNext);
  // A region left while one plays: its end does not set the new region's timer.
  S.oneShot = async d => { shots.push(d.file); src = { onended: null }; return src; };
  T = 122; S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  const playing = src; S.cellUnder = () => ({ kind: 'ext', region: 'west gash region' });
  T = 123; S.worldSound(null, [0, 0, 0]); await tick(); await tick();
  playing.onended();
  t.ok(P.regionNext === 125, 'the old region\'s sound ending leaves the new region\'s timer alone: ' + P.regionNext);
  w.performance.now = perf;
};
