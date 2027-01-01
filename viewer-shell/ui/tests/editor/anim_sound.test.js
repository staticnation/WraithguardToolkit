/* The sounds an actor's animation plays (91_wg_animsound.js; the keys come from the engine's
   `anim_groups`, viewcore anim.rs `sound_keys`): keys fire in order once the play's clock
   passes their time, a loop fires them again each pass, a play that runs the same group as
   the slot before it fires nothing, an NPC's Left and Right are the Foot ids and its other
   SoundGen keys are dropped, a creature's are its SNDG sounds; heard at the actor, at
   any distance (r113 4), at the footsteps volume. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const heard = [], asked = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Array, String, Number, Object,
    WgSound: { place: { on: true } },
    WgWalk: { st: { footVol: 50 } },
    Engine: { async call(c, a) { asked.push(c); if (c === 'sound_gens') return JSON.stringify({ mudcrab: ['MC Left', 'MC Right', '', '', 'MC Moan', '', '', 'MC Land'] }); return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('91_wg_animsound.js'), ctx);
  const W = vm.runInContext('WgAnimSound', ctx);

  // Keys come as [time, "sound", id, volume, pitch] or [time, "gen", type].
  const keys = [[0.1, 'gen', 0], [0.6, 'gen', 1], [0.8, 'sound', 'Clank', 0.5, 1]];
  let st = W.fresh();
  const times = es => es.map(k => k[0]).join(',');
  t.ok(times(W.due(st, keys, 1, 0)) === '', 'nothing before the first key');
  t.ok(times(W.due(st, keys, 1, 0.1)) === '0.1', 'a key fires when the clock reaches its time');
  t.ok(times(W.due(st, keys, 1, 0.5)) === '', 'and once');
  t.ok(times(W.due(st, keys, 1, 0.9)) === '0.6,0.8', 'every key the clock passed, in order');
  t.ok(times(W.due(st, keys, 1, 1.05)) === '', 'the loop gone round: nothing before the first key again');
  t.ok(times(W.due(st, keys, 1, 1.15)) === '0.1', 'the next pass fires it again');
  st = W.fresh();
  t.ok(times(W.due(st, keys, 1, 0.7)) === '0.1,0.6', 'a first frame late: the keys it passed');
  t.ok(times(W.due(st, keys, 1, 1.2)) === '0.8,0.1', 'a loop gone round in one frame: the rest of the last pass, then the new one');
  st = W.fresh();
  W.due(st, keys, 1, 0.05);
  t.ok(times(W.due(st, keys, 1, 7.5)) === '0.1', 'a long hitch: only the pass it lands in, not every pass missed');
  st = W.fresh();
  t.ok(W.due(st, keys, 0, 0).length === 3 && W.due(st, keys, 0, 5).length === 0, 'a group with no length fires its keys once');
  t.ok(W.due(W.fresh(), [], 1, 5).length === 0 && W.due(W.fresh(), keys, 1, -1).length === 0, 'no keys, no clock: nothing');

  // Slots: a play that runs the group of the slot before it does not fire.
  const walk = { group: 'WalkForward' }, arms = { group: 'Idle3' }, again = { group: 'walkforward' };
  t.ok(W.firing([walk, walk, walk, walk]).length === 1, 'one body-wide group: one set of steps');
  t.ok(W.firing([walk, arms, arms, arms]).length === 2 && W.firing([walk, arms, arms, arms])[1] === arms, 'a different group on the arms fires too, once');
  t.ok(W.firing([walk, again, null, null]).length === 1, 'the same group by another play in the next slot: skipped, in any case');
  t.ok(W.firing([null, walk, null, null])[0] === walk && W.firing([null, null, null, null]).length === 0, 'the first slot empty: the next one fires');

  // What a key plays.
  t.ok(W.sound([0, 'gen', 3], true, ['', '', 'Swim L', 'Swim R']).id === 'Swim R', 'an NPC swimming: the default generator\'s');
  const gens = ['MC Left', 'MC Right', '', '', 'MC Moan', '', '', 'MC Land'];
  t.ok(JSON.stringify(W.sound([0, 'sound', 'Clank', 0.5, 1.2], true, null)) === '{"id":"Clank","vol":1,"pitch":1.2,"foot":false}', 'Sound: the record, the key\'s volume not used, its pitch used (r113 4)');
  t.ok(W.sound([0, 'gen', 0], true, null).id === 'FootBareLeft' && W.sound([0, 'gen', 1], true, null).id === 'FootBareRight', 'an NPC\'s Left and Right: the Foot ids');
  t.ok([2, 3, 4, 5, 6, 7].every(n => W.sound([0, 'gen', n], true, gens) === null), 'its SwimLeft, SwimRight, Moan, Roar, Scream and Land are dropped');
  t.ok(W.sound([0, 'gen', 0], false, gens).id === 'MC Left' && W.sound([0, 'gen', 0], false, gens).foot, 'a creature\'s Left: its SNDG sound, a step');
  t.ok(W.sound([0, 'gen', 4], false, gens).id === 'MC Moan' && !W.sound([0, 'gen', 4], false, gens).foot, 'its Moan: its own, not a step');
  t.ok(W.sound([0, 'gen', 2], false, gens) === null && W.sound([0, 'gen', 0], false, null) === null, 'a type it has no sound for: nothing');

  // Boots and water (r16): the Water pair when wading, else by the boots' class, bare with none.
  const pair = (boots, wading) => [0, 1].map(n => W.sound([0, 'gen', n], true, null, { boots, wading }).id).join(',');
  t.ok(pair(0, false) === 'FootBareLeft,FootBareRight' && pair(undefined, false) === pair(0, false), 'no boots: the bare pair');
  t.ok(pair(1, false) === 'footLightLeft,footLightRight' && pair(2, false) === 'FootMedLeft,FootMedRight' && pair(3, false) === 'footHeavyLeft,footHeavyRight', 'Light, Medium, Heavy boots: their pairs');
  t.ok([0, 1, 2, 3].every(b => pair(b, true) === 'FootWaterLeft,FootWaterRight'), 'in water: the Water pair whatever the boots');
  t.ok(W.sound([0, 'gen', 4], true, null, { boots: 3, wading: true }) === null, 'the dropped keys stay dropped');

  // frame(): the actors' plays on their clocks, heard at them.
  const at = key => ({ key, id: key === 'c1' ? 'mudcrab' : 'guard' });
  const played = [];
  const S = {
    anims: new Map(), actors: new Map(), inst: new Map([['n1', at('n1')], ['c1', at('c1')]]),
    async rec(id) { return { id, file: id + '.wav', gain: 0.8, min: 100, max: 1000 }; },
    posOf(x) { return x.player ? [0, 0, 0] : x.key === 'far' ? [5000, 0, 0] : [100, 0, 0]; },
    actorOf(x) { return { id: x.id, tag: x.id === 'mudcrab' ? 'CREA' : 'NPC_' }; },
    playAt(d, gain, to, k, pitch) { played.push({ id: d.id, gain: Math.round(gain * 1000) / 1000, at: to.key, k, pitch }); },
  };
  const play = (keysOf, group) => ({ group, keys: keysOf, len: 1, speed: 1, t0: 1000 });
  S.anims.set('n1', { slots: new Array(4).fill(play(keys, 'WalkForward')), queue: [] });
  S.anims.set('c1', { slots: [play([[0, 'gen', 1], [0.5, 'gen', 5]], 'WalkForward'), null, null, null], queue: [] });
  S.actors.set('c1', { id: 'mudcrab', tag: 'CREA' });
  const tick = () => new Promise(r => setTimeout(r, 5));
  W.frame(S, 1000); await tick();
  t.ok(played.length === 1 && played[0].id === 'MC Right', 'the creature\'s key at 0 plays its Right: ' + JSON.stringify(played));
  played.length = 0;
  W.frame(S, 1650); await tick();
  const ids = played.map(p => p.id).sort().join(',');
  t.ok(ids === 'FootBareLeft,FootBareRight' && played.every(p => p.at === 'n1'), 'the NPC\'s Left and Right, the creature\'s Roar with no sound dropped: ' + ids);
  t.ok(played.every(p => p.gain === 0.5), 'a step: the footsteps volume (50%) is what goes into the record\'s byte (r113 1): ' + JSON.stringify(played));
  played.length = 0;
  W.frame(S, 1900); await tick();
  t.ok(played.length === 1 && played[0].id === 'Clank' && played[0].gain === 1 && played[0].pitch === 1, 'Sound: not a step, the key\'s volume not used: ' + JSON.stringify(played));
  // r113 4: with the eye under water, the key's pitch x NearWaterUnderwaterFreq.
  played.length = 0; ctx.WgSound.place.under = true; ctx.WgSound.fbNum = (k, d) => (k === 'Water_NearWaterUnderwaterFreq' ? 0.4 : d);
  await W.play(S, 'n1', [0.8, 'sound', 'Clank', 0.5, 1.5]);
  t.ok(played.length === 1 && Math.abs(played[0].pitch - 0.6) < 1e-9, 'under water: 1.5 x 0.4: ' + JSON.stringify(played));
  ctx.WgSound.place.under = false; delete ctx.WgSound.fbNum; played.length = 0;
  t.ok(asked.filter(c => c === 'sound_gens').length === 1, 'the creature\'s sounds asked of the engine once');
  // r113 4: a werewolf running with no weapon drawn plays no step; walking, or with a weapon drawn, it does.
  {
    const wolf = { key: 'n9', _werewolf: true, _running: true, _cb: { drawn: false } };
    t.ok(W.wolfRun(wolf, true) && !W.wolfRun(wolf, false), 'a running werewolf, nothing drawn: no step; walking: a step');
    wolf._cb.drawn = true; t.ok(!W.wolfRun(wolf, true), 'its weapon drawn: a step');
    t.ok(!W.wolfRun({ key: 'n8', _running: true }, true), 'not a werewolf: a step');
    ctx.WgAI = { playerWerewolf: true }; ctx.WgPlayFight = { player: () => ({ key: 'player', _cb: { drawn: false } }) };
    t.ok(W.wolfRun({ key: 'player' }, true), 'the player in werewolf form, running: no step');
    delete ctx.WgAI; delete ctx.WgPlayFight;
  }
  // Far off (r113 4: no distance silences a key), and with Sounds off.
  played.length = 0; S.inst.set('far', at('far')); S.actors.set('far', { id: 'guard', tag: 'NPC_' });
  S.anims.set('far', { slots: [play([[0, 'gen', 0]], 'WalkForward'), null, null, null], queue: [] });
  W.frame(S, 1000); await tick();
  t.ok(played.some(p => p.at === 'far'), 'an actor 5000 units off still plays its key (the game cuts none by distance)');
  ctx.WgSound.place.on = false; played.length = 0;
  W.frame(S, 5000); await tick();
  t.ok(played.length === 0, 'Sounds off: silent');

  // The same step by an NPC in heavy boots, then wading in the Preview's water.
  const S2 = { ...S, played: null, actors: new Map([['n1', { id: 'guard', tag: 'NPC_', boots: 3 }]]), anims: new Map([['n1', { slots: new Array(4).fill(play([[0, 'gen', 0]], 'WalkForward')), queue: [] }]]) };
  S2.actorOf = x => S2.actors.get(x.key) || { id: x.id, tag: 'NPC_' };
  ctx.WgSound.place.on = true; played.length = 0;
  W.frame(S2, 1000); await tick();
  t.ok(played.length === 1 && played[0].id === 'footHeavyLeft', 'an NPC in heavy boots steps heavy: ' + JSON.stringify(played));
  ctx.App = { R: { water: { z: 50 } } };   // the NPC stands at z 0, the water above its feet
  played.length = 0; S2.anims.get('n1').slots.forEach(p => { p._snd = null; });
  W.frame(S2, 1000); await tick();
  t.ok(played.length === 1 && played[0].id === 'FootWaterLeft', 'wading: the Water pair: ' + JSON.stringify(played));
  ctx.App = { R: { water: { z: -50 } } };   // water below its feet
  played.length = 0; S2.anims.get('n1').slots.forEach(p => { p._snd = null; });
  W.frame(S2, 1000); await tick();
  t.ok(played.length === 1 && played[0].id === 'footHeavyLeft', 'water below its feet: the boots again: ' + JSON.stringify(played));
  // A first pass from part way in (PlayGroup's flag 2 at Loop Start, cs-ghidra/archive/r74_todo_guesses.md 2.3): the keys
  // before it skipped, the clock from there.
  played.length = 0;
  S2.anims.set('n1', { slots: new Array(4).fill(Object.assign(play([[0, 'gen', 0], [0.5, 'gen', 1]], 'Idle2'), { startPoint: 0.5 })), queue: [] });
  W.frame(S2, 1000); await tick();
  t.ok(played.length === 1 && played[0].id === 'footHeavyRight', 'from half way in: the key there heard, the one before it not: ' + JSON.stringify(played));
  played.length = 0;
  W.frame(S2, 1500); await tick();
  t.ok(played.length === 1 && played[0].id === 'footHeavyLeft', 'and the next pass from its start: ' + JSON.stringify(played));
};
