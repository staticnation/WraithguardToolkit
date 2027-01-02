/* The AI's walk rates (77_wg_ai.js `playRate`, `loop`, `standIn`, `upgrade`; 73_wg_scripts.js `warm`, `nextWarm`,
   `releaseStandIns`, `warmDone`): each rate of a walk is a mesh of its own, built, and every actor's pace is its own (its Speed,
   its race's weight), so a town asked for dozens and its people waited, or glided, for the last. The rate is in steps of
   0.05; an actor whose own rate is not built yet walks on the nearest that is, and takes its own over when it is in; the
   nearest to the player are built first; and the queue says what it took. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const warmed = [], clock = { t: 0 };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => clock.t }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells: [] }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
    previewWarmActor: async (key, spec) => { warmed.push([key, spec]); return true; },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('78_wg_animblend.js') + '\n' + src('92_wg_combat.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  S._groupsDone = new Map([['m', [['WalkForward', 0, 1, 120], ['Idle', 2, 4, 0]]]]);
  S.modelOfKey = () => 'm';

  // ---- the rate is in steps of 0.05.
  t.ok(W.playRate('m', 'walkforward', 150) === 1.25 && W.playRate('m', 'WalkForward', 140) === 1.15 && W.playRate('m', 'WalkForward', 141) === 1.2 && W.playRate('m', 'WalkForward', 100) === 0.85 && W.playRate('m', 'WalkForward', 1000) === 8.35 && W.playRate('m', 'WalkForward', 5000) === 10 && W.playRate('m', 'Idle', 150) === 1,
    'rates in steps of 0.05, clamped to 10 as the game (cs-ghidra/archive/r44_anim.md 1e), 1 for a group that does not travel: ' + [150, 140, 141, 100, 1000, 5000].map(p => W.playRate('m', 'WalkForward', p)));
  const rates = new Set(); for (let p = 195; p <= 285; p += 0.5) rates.add(W.playRate('m', 'WalkForward', p));
  t.ok(rates.size <= 20, 'a town\'s paces (195 to 285) are ' + rates.size + ' meshes, not the ~90 two decimals asked for');
  t.ok([...rates].every(r => Math.abs(r * 20 - Math.round(r * 20)) < 1e-9), 'each on the grid');

  // ---- the stride as drawn: a Nord (race weight 1.25) is stretched along its walk, and a scaled reference too, so
  // the same pace plays its legs slower by that much (r33 multiplied the pace by the weight against the clip alone).
  t.ok(W.playRate('m', 'WalkForward', 150, 1.25) === 1 && W.playRate('m', 'WalkForward', 150, 1) === 1.25 && W.playRate('m', 'WalkForward', 150) === 1.25,
    'the rate over the stretched stride: ' + [W.playRate('m', 'WalkForward', 150, 1.25), W.playRate('m', 'WalkForward', 150, 1)]);
  S.actors.set('nord', { key: 'nord', move: { weight: 1.25, creature: false } });
  S.inst.set('nord', { key: 'nord', scale: 1.2 });
  S.actors.set('mudcrab', { key: 'mudcrab', move: { weight: 0, creature: true } });
  t.ok(Math.abs(W.stretch('nord') - 1.5) < 1e-9 && W.stretch('mudcrab') === 1 && W.stretch('nobody') === 1,
    'stretch: race weight times the reference\'s scale; a creature and an unknown actor 1: ' + [W.stretch('nord'), W.stretch('mudcrab'), W.stretch('nobody')]);
  S.actors.delete('nord'); S.inst.delete('nord'); S.actors.delete('mudcrab');

  // ---- the game's rate (cs-ghidra/archive/r44_anim.md 1e, 0x540a90): which groups scale, the sidestep's 0.75, the clamp, the follower.
  t.ok(W.rateKind('WalkForward') === 'move' && W.rateKind('RunLeft1h') === 'move' && W.rateKind('SneakBack2w') === 'move' && W.rateKind('SwimRunForward') === 'move' && W.rateKind('Jumphh') === 'move'
    && W.rateKind('TurnLeft') === 'turn' && W.rateKind('SwimTurnRight') === 'turn' && W.rateKind('TurnRight2c') === 'turn' && W.rateKind('SpellTurnLeft') === ''
    && W.rateKind('WeaponOneHand') === 'weapon' && W.rateKind('Crossbow') === 'weapon' && W.rateKind('HandToHand') === '' && W.rateKind('Idle1h') === '' && W.rateKind('SpellCast') === '' && W.rateKind('Death1') === '',
    'the group kinds: locomotion 0x2b-0x7f, its turns, weapon groups 0x8a-0x8f, the rest 1');
  t.ok(W.gameRate({ group: 'WalkForward', speed: 150, ref: 100 }) === 1.5 && W.gameRate({ group: 'WalkLeft', speed: 150, ref: 100 }) === 1.125
    && W.gameRate({ group: 'WalkBack', speed: 150, ref: 100 }) === 1.5 && W.gameRate({ group: 'RunRight1h', speed: 400, ref: 100 }) === 3,
    'a sidestep (neither forward nor back) plays at 0.75 of its speed over the reference: ' + W.gameRate({ group: 'WalkLeft', speed: 150, ref: 100 }));
  t.ok(W.gameRate({ group: 'WalkForward', speed: 5000, ref: 100 }) === 10 && W.gameRate({ group: 'WalkForward', speed: 150, ref: 100, scale: 2 }) === 3
    && W.gameRate({ group: 'WalkForward', speed: 150, ref: 0 }) === 1 && W.gameRate({ group: 'WalkForward', speed: 150, ref: 100, airborne: true }) === 1,
    'clamped to 10, times the speed scale; no reference or airborne: 1');
  t.ok(W.gameRate({ group: 'TurnLeft', speed: 300, ref: 100, scale: 2 }) === 1 && W.gameRate({ group: 'TurnLeft', scale: 2, turnScaled: true }) === 2
    && W.gameRate({ group: 'WeaponOneHand', speed: 300, ref: 100 }) === 1 && W.gameRate({ group: 'Crossbow', weaponRate: 1.4 }) === 1.4 && W.gameRate({ group: 'Idle2', speed: 300, ref: 100 }) === 1,
    'a turn plays at the speed scale only (when the mode byte says so), a weapon group at its own rate, the rest at 1');
  t.ok(Math.abs(W.gameRate({ group: 'RunForward', speed: 150, ref: 100, werewolfRun: true }) - 2.25) < 1e-9, 'a werewolf\'s run x fWereWolfRunMult (1.5)');
  t.ok(W.followRate(2, 1, 100) === 1 && W.followRate(2, 1, 200) === 1 && Math.abs(W.followRate(2, 1, 400) - 1.5) < 1e-9 && W.followRate(2, 1, 600) === 2 && W.followRate(2, 1, 900) === 2 && W.followRate(1, 2, 100) === 1,
    'a follower: the leader\'s lower rate within 200, linear to its own by 600, its own past it or when the leader is faster: ' + [100, 200, 400, 600].map(d => W.followRate(2, 1, d)));
  // r52_anim 2-3: the weapon rate is the readied weapon's Speed (1 with none, 0 dead or paralyzed); the walk's speed scale
  // near where it is going; the arrival test.
  t.ok(W.gameRate({ group: 'WalkForward', speed: 150, ref: 100, stopped: true }) === 0 && W.gameRate({ group: 'BowAndArrow', weaponRate: 1.5, stopped: true }) === 0
    && W.gameRate({ group: 'Death1', stopped: true }) === 1 && W.gameRate({ group: 'HandToHand', weaponRate: 1.5 }) === 1 && W.gameRate({ group: 'SpellCast', weaponRate: 1.5 }) === 1,
    'dead or paralyzed: the move and weapon groups at 0, the rest at 1; hand to hand and casting at 1 whatever the weapon');
  {
    const wasC = ctx.WgCombat;
    ctx.WgCombat = { weapon: A => A.w || null };
    t.ok(W.weaponRate({ w: { speed: 1.35 } }) === 1.35 && W.weaponRate({}) === 1 && W.weaponRate({ w: { speed: 1.35 }, dead: true }) === 0 && W.weaponRate({ w: { speed: 1.35 }, paralyzed: 1 }) === 0,
      'weaponRate: the weapon\'s Speed, 1 with none, 0 dead or paralyzed');
    ctx.WgCombat = wasC;
  }
  {
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    const B = {};
    t.ok(W.walkScale(B, 1000, false) === 1 && near(W.walkScale(B, 448, false), 0.9) && W.walkScale(B, 300, false) === 0.7 && W.walkScale(B, 64, false) === 1,
      'walkScale: 1 far off, (d / 64 + 2) x 0.1 within 512, at least 0.7; at 64 or under the scale under 1 put back to 1 and left: ' + [448, 300].map(d => W.walkScale({}, d, false)));
    B._speedScale = 0.7;
    t.ok(W.walkScale(B, 900, true) === 0.7 && W.walkScale(B, 900, false) === 1 && near(W.walkScale(B, 500, false), (500 / 64 + 2) * 0.1),
      'running leaves it; walking again, a scale under 1 is put back to 1 first');
    t.ok(W.arrived(40, 20, 150, 0.1, 1) && !W.arrived(40, 30, 150, 0.1, 1) && W.arrived(60, 30, 1000, 0.1, 1),
      'arrived: |dx| + |dy| within max(64, speed x dt x rate)');
  }
  // The reference speed is stored truncated (r52_anim 1): a clip of 100.9 a second is 100.
  S._groupsDone.set('m3', [['WalkForward', 0, 1, 100.9]]);
  t.ok(W.playRate('m3', 'WalkForward', 150, 1, { exact: true }) === 1.5, 'the clip\'s speed truncated: ' + W.playRate('m3', 'WalkForward', 150, 1, { exact: true }));
  S._groupsDone.set('m2', [['WalkForward', 0, 1, 100], ['WalkLeft', 0, 1, 100]]);
  t.ok(W.playRate('m2', 'WalkLeft', 150) === 1.15 && W.playRate('m2', 'WalkForward', 150) === 1.5 && W.playRate('m2', 'WalkLeft', 150, 1, { exact: true }) === 1.125,
    'playRate: a sidestep x 0.75 on the steps of 0.05, or exact: ' + [W.playRate('m2', 'WalkLeft', 150), W.playRate('m2', 'WalkLeft', 150, 1, { exact: true })]);
  t.ok(W.playRate('m2', 'WalkForward', 200, 1, { lead: { rate: 1, dist: 400 } }) === 1.5 && W.playRate('m2', 'WalkForward', 200, 1, { lead: { rate: 1, dist: 100 } }) === 1,
    'playRate eases a follower toward its leader\'s rate');
  {
    const was = { own: W.own, dist: S.dist };
    W.own = k => k === 'lead' ? { group: 'WalkForward', speed: 1.2, by: 'AI', loops: Infinity } : k === 'still' ? { group: 'Idle2', speed: 1, by: 'AI', loops: 0 } : null;
    S.dist = () => 300;
    const f = to => ({ t: { key: 'f' }, ai: { kind: 'follow', done: false, who: to } });
    const L = W.leadOf(f({ key: 'lead' }));
    t.ok(L && L.rate === 1.2 && L.dist === 300 && W.leadOf(f({ player: true })) === null && W.leadOf(f({ key: 'still' })) === null
      && W.leadOf({ t: { key: 'e' }, ai: { kind: 'escort', done: false, who: { key: 'lead' } } }) === null,
      'leadOf: an AiFollow of an actor the AI walks; the player with no body shown, a standing leader and an escort lead none');
    // The player leads by its shown body's walk or run in Play (cs-ghidra/archive/r130_animation.md 2).
    ctx.WgPlayBody = { leadRate: () => 0.9 };
    const P = W.leadOf(f({ player: true }));
    t.ok(P && P.rate === 0.9 && P.dist === 300, 'the player leads by its body\'s rate: ' + JSON.stringify(P));
    ctx.WgPlayBody.leadRate = () => null; t.ok(W.leadOf(f({ player: true })) === null, 'and none while it stands');
    delete ctx.WgPlayBody;
    W.own = was.own; S.dist = was.dist;
  }

  {
    // A fighter's legs (92_wg_combat.js `anim`): a sidestep at the game's rate, 0.75 of its walk over the group's speed.
    const sets = [];
    ctx.WgAnimPool = { keys: (m, g) => /^(walkleft|walkright|walkforward|idle)$/i.test(g) ? new Map() : null, set: (L, sl, q, label) => { sets.push([sl[0], label]); L.spec = label; return true; } };
    ctx.App._liveRefs = new Map([['fx', { pool: {}, base: 'm2' }]]);
    const was = S.modelOfKey; S.modelOfKey = () => 'm2';
    const A = { key: 'fx', tag: 'NPC_', _moved: true, _running: false, _cb: { strafe: -1 }, move: { speed: 0, athletics: 30, creature: false }, fight: { gear: null } };
    ctx.WgCombat.anim(S, A, true);
    const side = sets.pop();
    A._cb.strafe = 0; ctx.WgCombat.anim(S, A, true);
    const fwd = sets.pop();
    A._moved = false; ctx.WgCombat.anim(S, A, true);
    const idle = sets.pop();
    t.ok(side && side[0].group === 'WalkLeft' && side[0].speed === 1.15 && /\*1\.15$/.test(side[1]) && fwd && fwd[0].group === 'WalkForward' && fwd[0].speed === 1.5 && idle && idle[0].speed === 1,
      'a fighter\'s sidestep plays at 0.75 of its walk (150) over WalkLeft\'s 100, its walk at 1.5, its idle at 1: ' + JSON.stringify([side, fwd, idle].map(x => x && [x[0].group, x[0].speed])));
    S.modelOfKey = was; delete ctx.WgAnimPool; ctx.App._liveRefs = undefined;
  }

  // ---- the record's disposition read: a ModDisposition made before it was in goes on top (95_wg_play_talk.js).
  {
    const was = ctx.Engine.call;
    ctx.Engine.call = async () => ({ baseDisposition: 40 });
    const B = { tag: 'NPC_', id: 'x', dispAdd: 10 };
    await W.askDisp(B);
    t.ok(B.baseDisp === 40 && B.disp === 50 && !('dispAdd' in B), 'read 40, ModDisposition 10 kept: ' + JSON.stringify([B.baseDisp, B.disp]));
    ctx.Engine.call = was;
  }

  // ---- the nearest built rate stands in; none built: its own.
  t.ok(W.standIn('m', 'WalkForward', 1.25) === 1.25 && !W.builtRates('m', 'WalkForward').size, 'nothing built: its own rate');
  W.markBuilt('m', 'WalkForward', 1); W.markBuilt('m', 'WalkForward', 1.5);
  t.ok(W.standIn('m', 'WalkForward', 1.15) === 1 && W.standIn('m', 'WalkForward', 1.4) === 1.5 && W.standIn('m', 'WalkForward', 1.5) === 1.5, 'the nearest built: ' + [1.15, 1.4, 1.5].map(r => W.standIn('m', 'WalkForward', r)));
  t.ok(W.standIn('other', 'WalkForward', 1.15) === 1.15, 'another model\'s builds do not count');

  // ---- loop: plays the stand-in, asks for its own once, and takes it over when it is in.
  const plays = [], slots = new Map();
  S.scripted = () => false;
  S.anims.clear();
  S.playAnim = (key, group, loops, speed, by) => { plays.push(['play', key, group, speed]); S.anims.set(key, { slots: [{ by, group, speed, loops }, null, null, null], queue: [] }); };
  S.stopAnim = (key) => { plays.push(['stop', key]); S.anims.delete(key); };
  const pace = 150;   // 1.25 against 120
  warmed.length = 0;
  W.loop('k1', 'WalkForward', pace);
  t.ok(plays[0].join() === 'play,k1,WalkForward,1' && warmed.length === 1 && warmed[0][1] === 'WalkForward@0*1.25', 'the walk starts on the nearest built rate (1) and asks for its own: ' + JSON.stringify([plays, warmed]));
  W.loop('k1', 'WalkForward', pace); W.loop('k1', 'WalkForward', pace);
  t.ok(plays.length === 1 && warmed.length === 1, 'not restarted, and asked for once, while its own is not in');
  await settle();
  t.ok(W.builtRates('m', 'WalkForward').has(1.25), 'its own is built');
  W.loop('k1', 'WalkForward', pace);
  t.ok(plays.slice(1).map(p => p.join()).join('|') === 'stop,k1|play,k1,WalkForward,1.25', 'its own takes over: ' + JSON.stringify(plays));
  W.loop('k1', 'WalkForward', pace);
  t.ok(plays.length === 3, 'and stays');
  // A model with nothing built: its own rate straight away, no stand-in to ask for.
  plays.length = 0; warmed.length = 0; S.modelOfKey = () => 'fresh'; S._groupsDone.set('fresh', [['WalkForward', 0, 1, 120]]);
  W.loop('k2', 'WalkForward', pace);
  t.ok(plays[0].join() === 'play,k2,WalkForward,1.25' && !warmed.length, 'nothing built: it plays its own, built on demand');
  S.modelOfKey = () => 'm';

  // ---- the nearest to the player are built first.
  const at = { a: [500, 0, 0], b: [100, 0, 0], c: [300, 0, 0] };
  S.actors.clear(); for (const k of Object.keys(at)) S.actors.set(k, { t: { p: at[k] } });
  S.posOf = tt => tt.player ? [0, 0, 0] : tt.p;
  S._warmList = ['a', 'b', 'c'];
  t.ok([S.nextWarm(), S.nextWarm(), S.nextWarm(), S.nextWarm()].join() === 'b,c,a,', 'nearest first');

  // ---- a model with one walk built lets its waiting actors go; another model's stay.
  S._warming = new Map([['w1', 1], ['w2', 1], ['w3', 1]]);
  S._warmStats = { n: 3, rates: new Set([1, 1.25]), standIns: 0, t0: 0 };
  S.modelOfKey = k => k === 'w3' ? 'nope' : 'm';
  S.releaseStandIns('m');
  t.ok(!S._warming.has('w1') && !S._warming.has('w2') && S._warming.has('w3') && S._warmStats.standIns === 2, 'the waiting actors of that model are let go, another\'s held: ' + [...S._warming.keys()]);
  S._warming = new Map([['w4', 1]]); S.releaseStandIns('m', 'w9');
  t.ok(S._warming.has('w4'), 'only the actor named is let go when one is');

  // ---- the queue says what it took.
  const said = []; S.say = (s, kind, text) => said.push(text);
  S.warmDone();
  t.ok(/AI: walk meshes ready for 3 actors: 2 distinct rates, 2 started on a neighbouring rate while their own was built, in 0 s/.test(said[0]), 'said once: ' + said[0]);
  S.warmDone(); t.ok(said.length === 1, 'and not again for an empty queue');

  // ---- the body's pace follows the blend (`go`): up from still by the rule's easing, down to rest as the blend to the idle
  // runs, so the legs do not turn over in a blend while the body has stopped (or has run on) - the slide.
  const B = ctx.WgAnimBlend;
  const walk = (blending) => {
    B.on = blending;
    S.modelOfKey = () => 'm';
    const A = { key: 'k', t: { p: [0, 0, 0] }, _running: false };
    S.posOf = tt => tt.p;
    S.stepTo = (tt, to, dist, near) => { const d = to[0] - tt.p[0]; if (Math.abs(d) <= near) return true; tt.p[0] += Math.sign(d) * Math.min(Math.abs(d), dist); return Math.abs(to[0] - tt.p[0]) <= near; };
    ctx.WgAI.route = (from, to) => [to.slice()];
    const speed = 225, near = 16, dt = 1 / 60, log = [];
    for (let i = 0; i < 600; i++) {
      const done = S.go(A, [600, 0, 0], speed, near, dt, false);
      log.push({ pace: A._pace, settle: A._settle, x: A.t.p[0], done });
      if (done) break;
    }
    // A walk to a point ends by the game's arrival, 64 units short (`WgAI.arrived`, cs-ghidra/animation_and_nif.md 9.4).
    return { A, log, speed, near, reach: Math.max(near, 64), dt };
  };
  {
    const r = walk(true), ease = B.EASE.sineOut;
    t.ok(Math.abs(r.log[7].pace / r.speed - ease(8 / 60 / 0.25)) < 0.02, 'blending: after 8 frames the pace is the blend\'s sineOut of the time gone (' + (r.log[7].pace / r.speed).toFixed(3) + ' against ' + ease(8 / 60 / 0.25).toFixed(3) + ', not the plain ramp\'s 0.667)');
    t.ok(r.log[20].pace === r.speed, 'and the full pace once the blend is over');
    const at = r.log.findIndex(l => l.settle);
    const left = 600 - r.reach - r.log[at].x;
    t.ok(at > 0 && left <= 0.5 * r.speed * 0.25 + 1 && left > 0.7 * 0.5 * r.speed * 0.25 - 2 * r.speed * r.dt - 1, 'it begins to come to rest ' + left.toFixed(1) + ' units (about half the pace times the blend) before the point, less its arrival distance');
    const after = r.log.slice(at);
    t.ok(after.every((l, i) => i === 0 || l.pace <= after[i - 1].pace + 1e-9), 'its pace only falls from there');
    const secs = (r.log.length - at) * r.dt;
    t.ok(r.log[r.log.length - 1].done && secs > 0.12 && secs < 0.4, 'and it arrives within about the blend\'s length: ' + secs.toFixed(2) + ' s');
    t.ok(600 - r.log[r.log.length - 1].x <= r.reach + 1e-6 && r.A._pace === 0 && !r.A._settle, 'at the point, at rest, and no longer settling');
  }
  {
    // The speed scale slows the step itself, not the pace the rate is made from: 0.7 of it from 320 units out.
    const r = walk(false), i = r.log.findIndex(l => l.x > 300);
    t.ok(r.log[i].pace === r.speed && Math.abs((r.log[i].x - r.log[i - 1].x) - 0.7 * r.speed * r.dt) < 1e-6 && r.A._speedScale > 0.69,
      'near where it is going a walk covers its pace x the speed scale: ' + (r.log[i].x - r.log[i - 1].x));
  }
  {
    const r = walk(false);
    t.ok(Math.abs(r.log[7].pace / r.speed - 8 * 5 / 60) < 1e-9 && r.log.every(l => !l.settle), 'blending off: the plain ramp up (0.2 s, linear) and no settling');
    const last = r.log[r.log.length - 1];
    t.ok(last.done && last.pace === 0, 'and the arrival is as it was');
  }
  // The frame plays the idle while it still comes in (a source check: `actorStep`'s decision between the walk and the idle).
  t.ok(/if\(A\._moved && !A\._settle && !A\.dead\) W\.loop\(/.test(src('73_wg_scripts.js')), 'an actor that has begun to settle is given its idle while it comes in');
  B.on = true;

  // ---- the wait for a walk mesh (`warm`, `warming`, `warmState`, `warmProgress`): counted from its place in the queue, only
  // for actors the camera can see, and said while it goes on.
  S.on = true; S.actors.clear(); S.placed.length = 0;
  S._warming = new Map(); S._warmList = []; S._warmWant = new Set(); S._warmBuilding = new Map(); S._warmStats = null; S._warmBusy = 0;
  S.posOf = tt => tt.player ? [0, 0, 0] : tt.p;
  S.actors.set('near', { id: 'near', t: { p: [500, 0, 0] } }); S.actors.set('far', { id: 'far', t: { p: [5000, 0, 0] } });
  S.modelOfKey = () => 'wait-model';
  clock.t = 1000;
  ctx.App._liveRefs = new Map();
  S.warm('near');   // not live yet: kept, and held from now
  t.ok(S._warmWant.has('near') && S._warming.get('near') === 1000 && S.warmState('near') === 'not drawn live yet', 'not live: wanted, held, and said so: ' + S.warmState('near'));
  clock.t = 50000;  // the scene takes its time becoming live
  ctx.App._liveRefs.set('near', {}); ctx.App._liveRefs.set('far', {});
  ctx.previewWarmActor = () => new Promise(() => {});   // a build that does not end: the queue's state can be read
  S.warm('near'); S.warm('far');
  t.ok(S._warming.get('near') === 50000, 'its minute is counted from its place in the queue (50 s), not from when the AI took it up');
  clock.t = 100000;  // 50 s after it joined the queue: still held
  t.ok(S.warming('near') === true, 'still held 50 s into the queue');
  t.ok(S.warming('far') === false, 'one 5000 units from the camera is not held');
  clock.t = 111000;  // over a minute from the queue
  t.ok(S.warming('near') === false, 'and released after a minute');
  await settle();
  t.ok(/^building for /.test(S.warmState('near')) || /^building for /.test(S.warmState('far')), 'a build in flight is said, with its time: ' + S.warmState('near') + ' / ' + S.warmState('far'));
  const sayings = []; S.say = (a, b, text) => sayings.push(text);
  const st = { n: 4, times: [['a', 2000, true], ['b', 6000, true]], said: 0 };
  S._warmList = ['x', 'y']; S._warmBuilding = new Map([['z', 0]]);
  clock.t = 200000; S.warmProgress(st);
  t.ok(sayings.length === 1 && /AI: walk meshes: 2 of 4 built, 2 waiting, 1 building \(each takes 4 s on average, the slowest 6 s: b\)/.test(sayings[0]), 'the progress is said: ' + sayings[0]);
  clock.t = 205000; S.warmProgress(st);
  t.ok(sayings.length === 1, 'not more than every 10 s');
  clock.t = 211000; S.warmProgress(st);
  t.ok(sayings.length === 2, 'and again after 10 s');
};
