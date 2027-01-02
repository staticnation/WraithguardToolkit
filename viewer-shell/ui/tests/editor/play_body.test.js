/* The player's own bodies in Play (src/95_wg_play_body.js; cs-ghidra/archive/r62_first_person.md): their names for the engine, the
   group the legs play, the fight's clip times in another clip, and one body shown at a time. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/73_wg_scripts.js', 'src/95_wg_play_body.js'], html: '' });
  const S = w.WgScripts, B = w.WgPlayBody;
  // The name an actor's animations go by keeps the race and sex of Play's character, nothing of what it wears.
  t.ok(S.animName('__npc/fargoth?night&drawn') === '__npc/fargoth' && S.animName('r/guar.nif') === 'r/guar.nif', 'a record\'s flags are cut');
  t.ok(S.animName('__npc/player?look&first&race=Argonian&f&head=h&hair=x&worn=a|b&drawn') === '__npc/player?look&first&race=Argonian&f', 'a look keeps race, sex and which body');

  // The legs.
  const all = () => true, plain = g => !/(hh|1h|2c|2w)$/.test(g);
  const legs = (o, has) => B.legs(Object.assign({ v: [0, 0], sfx: '' }, o), has || all);
  t.ok(legs({}) === '' && legs({ v: [100, 5], run: true, sfx: '1h' }) === 'RunForward1h' && legs({ v: [100, 5], run: true, sfx: '1h' }, plain) === 'RunForward', 'the stance\'s group, or the plain one');
  t.ok(legs({ v: [-50, 5], sneak: true }) === 'SneakBack' && legs({ v: [0, -50] }) === 'WalkLeft' && legs({ v: [0, 50], swim: true, run: true }) === 'SwimRunRight', 'its way: ' + legs({ v: [0, 50], swim: true, run: true }));
  t.ok(legs({ v: [50, 0], air: true }) === 'Jump' && legs({ v: [50, 0], air: true, swim: true }) === 'SwimWalkForward', 'a jump out of the water');
  t.ok(legs({ v: [-50, 0], sneak: true }, g => g === 'WalkForward') === 'WalkForward', 'no group for the way back: the way on');

  // Key times from one clip into another's.
  const a = new Map([['chop start', 1], ['chop max attack', 2], ['chop hit', 2.5]]), b = new Map([['chop start', 5], ['chop max attack', 7], ['chop hit', 7.25]]);
  t.ok(B.warp(a, b, 1) === 5 && B.warp(a, b, 1.5) === 6 && B.warp(a, b, 2.25) === 7.125 && B.warp(a, b, 3) === 7.75 && B.warp(a, new Map(), 1.5) === 1.5, 'as far between the same keys');

  // What the fight says: each attack's own stretch, the follow-through after the hit, a knockdown over all of it.
  const T = { group: 'WeaponOneHand', start: 1, max: 2, minHit: 2.2, hit: 2.5, fol: [4, 4.5], keyed: true }, A = {}, sw = { T, t: 0.3, phase: 'wind', rate: 2 };
  const act = () => B.act(A, { swing: sw }, 10);
  t.ok(act().from === 1 && act().to === 2 && act().speed === 2, 'the wind-up holds at Max Attack');
  sw.phase = 'swing'; sw.from = 2.1; sw.t = 0.1;
  t.ok(act().from === 2.1 && act().to === 2.5, 'let go, down to the Hit');
  sw.t = 0.3; t.ok(act().from === 4 && act().to === 4.5 && Math.abs(act().t - 0.1) < 1e-9, 'then the follow-through of its strength');
  A._bodyAct = { group: 'Hit1', at: 9, until: 11 }; t.ok(act().group === 'WeaponOneHand', 'a hit does not break a swing');
  A.down = 1; A._bodyAct = { group: 'KnockDown', hold: true, at: 9, until: 9.5 }; t.ok(act().group === 'KnockDown' && act().all, 'a knockdown does, as long as it lies');
  A.down = 0; t.ok(act().group === 'WeaponOneHand', 'up again');

  // Which slots an act plays on (cs-ghidra/archive/r69_open_rows.md): standing still, a swing, cast or draw the legs too; moving, the torso and arms.
  t.ok(B.parts({}, true).join() === '0,1,2,3' && B.parts({}, false).join() === '1,2,3' && B.parts({ all: true }, false).join() === '0,1,2,3' && B.parts({ all: true, left: true }, true).join() === '2', 'the slots of an act');
  {
    // The third person's pose: legs from `legs`, the act over them.
    const sets = [], lib = { idle: [1], walkforward: [1], weapononehand: [5, {}, []], spellcast: [2, {}, []] };
    const P = { _cb: { swing: { T: Object.assign({}, T, { fol: null, stop: 3 }), t: 0, phase: 'wind', rate: 1 } } };
    w.App = { R: { _uvSecs: 10 } }; w.WgPlay = { walking: () => true }; w.WgAnimPool = { set: (L, sl) => { sets.push(sl); return true; }, keys: () => null };
    const was = B.player; B.player = () => P;
    const pose = (v, cb) => { P._cb = cb; const b = { L: { pool: {} }, lib, v, name: 'm' }; B.pose(b); return sets[sets.length - 1].map(x => x.group); };
    const swing = { swing: P._cb.swing };
    t.ok(pose([0, 0], swing).join() === 'WeaponOneHand,WeaponOneHand,WeaponOneHand,WeaponOneHand', 'standing, a swing on the legs too: ' + sets[sets.length - 1].map(x => x.group));
    t.ok(pose([100, 0], swing).join() === 'WalkForward,WeaponOneHand,WeaponOneHand,WeaponOneHand', 'moving, the legs walk under it: ' + sets[sets.length - 1].map(x => x.group));
    const cast = { cast: { T: { keyed: true, start: 0, stop: 1 }, t: 0 } }, draw = { draw: { keyed: true, g: 'WeaponOneHand', start: 0, stop: 1, t: 0 } };
    t.ok(pose([0, 0], cast).join() === 'SpellCast,SpellCast,SpellCast,SpellCast' && pose([100, 0], cast)[0] === 'WalkForward', 'a cast likewise');
    t.ok(pose([0, 0], draw)[0] === 'WeaponOneHand' && pose([100, 0], draw).join() === 'WalkForward,WeaponOneHand,WeaponOneHand,WeaponOneHand', 'a draw likewise');
    t.ok(pose([0, 0], {}).join() === 'Idle,Idle,Idle,Idle', 'nothing playing: the idle');
    // The rate a follower eases toward, and a werewolf's run played faster (cs-ghidra/archive/r130_animation.md 2, 3).
    { const got = [];
      w.WgAI = { rateKind: g => /Walk|Run/.test(g) ? 'move' : 'idle', playRate: (n, g, p, st, o) => { got.push(o || {}); return 1.3; }, playerWerewolf: false };
      lib.runforward = [1]; w.WgPlay.walking = () => false; const shown = B._shown; B._shown = {};
      pose([300, 0], {}); t.ok(B.leadRate() === 1.3 && got.pop().werewolfRun === false, 'running: its rate led, not a werewolf');
      w.WgAI.playerWerewolf = true; pose([301, 0], {}); t.ok(got.pop().werewolfRun === true, 'a werewolf\'s run: werewolfRun asked');
      pose([302, 0], { drawn: true }); t.ok(got.pop().werewolfRun === false, 'not with a weapon drawn');
      pose([0, 0], {}); t.ok(B.leadRate() === null, 'standing: no rate to lead');
      w.WgPlay.walking = () => true; delete w.WgAI; B._shown = shown; }
    B.player = was; delete w.App; delete w.WgPlay; delete w.WgAnimPool;
  }

  // The pitch the arms follow: all of it in a swing, back to three quarters over two seconds.
  B._swung = null; t.ok(B.follow({}) === 0.75 && B.follow({ _cb: { swing: sw } }) === 1 && B.follow({}) > 0.99, 'the share of the pitch');
  B._swung = null; t.ok(B.follow({ _cb: { cast: {} } }) === 1 && B.follow({}) > 0.99, 'a cast has all of it too (r79 2)');

  // r117 3: held, a thing that leaves the off hand busy takes the shield off the world body (the drawn stance, 0x52d5b0);
  // sheathed, it stays.
  {
    const keepM = w.WgMenus;
    w.WgMenus = { D: {}, figurePath: (A, held, drop) => (held ? 'held' : 'away') + ':' + (drop ? [...drop].join(',') : ''), offHandDrop: () => new Set(['shield_x']) };
    const P = { equipped: new w.Set(['shield_x', 'pick_long']), _cb: { drawn: true } };
    t.ok(B.path(P) === 'held:shield_x', 'drawn: the shield off: ' + B.path(P));
    P._cb.drawn = false; t.ok(B.path(P) === 'away:', 'put away: the shield stays: ' + B.path(P));
    w.WgMenus = keepM;
  }
};
