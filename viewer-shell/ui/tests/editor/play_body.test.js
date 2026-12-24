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

  // The pitch the arms follow: all of it in a swing, back to three quarters over two seconds.
  B._swung = null; t.ok(B.follow({}) === 0.75 && B.follow({ _cb: { swing: sw } }) === 1 && B.follow({}) > 0.99, 'the share of the pitch');
};
