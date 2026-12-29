/* The Preview AI's rules from Morrowind.exe (viewer-shell/cs-ghidra/archive/r8.md, 77_wg_ai.js): the
   GMST table, the greeting's distance and re-arm, the flee and fight scores and their
   thresholds, and the wander idle pick with a seeded random. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const played = [], said = [];
  const player = [0, 0, 0];
  const turned = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    App: { _scene: { cells: [] }, R: null }, localStorage: { getItem: () => null },
    Engine: { call: async () => ({ ai: { iGreetDistanceMultiplier: 6, fFleeDistance: null }, move: {} }), bytes: async () => { throw new Error('none'); } },
    WgScripts: {
      posOf: t => t.player ? player.slice() : t.pos.slice(), rotOf: t => (t.rot || (t.rot = [0, 0, 0])).slice(),
      place(t, o) { if (o.rot) { t.rot = o.rot; turned.push(o.rot[2]); } },
      say: (id, k, txt) => said.push(txt),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src('77_wg_ai.js'), ctx);
  const W = ctx.WgAI;
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

  // The table: the exe's defaults (r8), the load order's where it sets one (null leaves the default).
  t.ok(W.gs.ai.iGreetDistanceMultiplier === 10 && W.gs.ai.iGreetDuration === 3 && W.gs.ai.fGreetDistanceReset === 512 && W.gs.ai.fFleeDistance === 3000 && W.gs.ai.iFightDistanceBase === 20 && W.gs.ai.fFightDistanceMultiplier === 0.005 && W.gs.ai.fAIFleeHealthMult === 10, 'the exe\'s defaults');
  W._for = 'x'; await W.load();
  t.ok(W.gs.ai.iGreetDistanceMultiplier === 6 && W.FLEE === 3000, 'the load order\'s GMST replaces the default; a null keeps it ' + W.gs.ai.iGreetDistanceMultiplier + ' ' + W.FLEE);
  W.gs.ai.iGreetDistanceMultiplier = 10;

  // Greeting: Hello 30 x 10 = 300, 3D, no disposition; armed once, again past 600.
  const A = { key: 'n1', id: 'guard', rates: [30, 0, 0, 0], t: { pos: [0, 0, 0] }, ai: null };
  const at = (x, y, z) => { player[0] = x; player[1] = y; player[2] = z; };
  at(300, 0, 0); t.ok(!W.greet(A, 0.1) && !said.length, 'exactly Hello x mult away: not yet (less than)');
  at(0, 0, 299); t.ok(W.greet(A, 0.1) && said.length === 1, 'within it in 3D (straight above): it greets');
  at(0, 0, 100); for (let i = 0; i < 40; i++) W.greet(A, 0.1);   // 4 s: past iGreetDuration
  t.ok(!W.greet(A, 0.1) && said.length === 1, 'done after 3 s, and not again with the player still there');
  at(500, 0, 0); W.greet(A, 0.1); at(100, 0, 0); W.greet(A, 0.1);
  t.ok(said.length === 1, 'out to 500 (inside twice the reach, 600): still not re-armed');
  at(601, 0, 0); W.greet(A, 0.1); t.ok(A._greet.armed, 'past 2 x 300: re-armed');
  at(100, 0, 0); t.ok(W.greet(A, 0.1) && said.length === 2, 'and it greets again');
  // Its turn is cancelled when the player goes past fGreetDistanceReset (512).
  A._greet.left = 3; at(513, 0, 0); t.ok(!W.greet(A, 0.1) && A._greet.left === 0, 'turn cancelled past fGreetDistanceReset');
  // Only the player; Hello 0; follow, escort and activate packages.
  const B = { key: 'player', rates: [30, 0, 0, 0], t: { pos: [0, 0, 0] } };
  at(10, 0, 0); t.ok(!W.greet(B, 0.1), 'the player is not greeted by itself');
  const C = { key: 'n2', id: 'x', rates: [0, 0, 0, 0], t: { pos: [0, 0, 0] }, ai: null };
  t.ok(!W.greet(C, 0.1), 'Hello 0 says nothing');
  for (const kind of ['follow', 'escort', 'activate']) { const D = { key: 'n3', id: 'x', rates: [30, 0, 0, 0], t: { pos: [0, 0, 0] }, ai: { kind, done: false } }; t.ok(!W.greet(D, 0.1) && !D._greet.left, kind + ' package: no greeting'); }
  // The Hello Voice hook is called once at the start, when set.
  const hooked = []; W.onHello = a => hooked.push(a.id);
  const E = { key: 'n4', id: 'e', rates: [30, 0, 0, 0], t: { pos: [0, 0, 0] }, ai: null };
  at(50, 0, 0); W.greet(E, 0.1); W.greet(E, 0.1);
  t.ok(hooked.join() === 'e', 'the Hello voice hook runs once'); W.onHello = null;
  // The turn: 15 degrees a step, snapping within 15.
  const F = { pos: [0, 0, 0], rot: [0, 0, 0] }; turned.length = 0;
  W.turnTo(F, [-100, 0, 0]);   // facing -x is yaw -90 degrees
  t.ok(near(turned[0], -Math.PI / 12), 'a step of 15 degrees');
  F.rot = [0, 0, -Math.PI / 2 + 0.1]; W.turnTo(F, [-100, 0, 0]);
  t.ok(near(F.rot[2], -Math.PI / 2), 'within 15: onto it');

  // Flee score: Flee < 100: 1 x Flee + (1 - health) x 10; score = 20 - 0.005 d + value; counts at 100.
  t.ok(near(W.fleeScore(60, 0.5, 200), 20 - 1 + 60 + 5), 'Flee 60, half health, 200 away: ' + W.fleeScore(60, 0.5, 200));
  t.ok(near(W.fleeScore(100, 1, 0), 120) && near(W.fleeScore(250, 0, 0), 270), 'Flee 100 and up is used itself');
  t.ok(W.fleeScore(0, 1, 100) === 0, 'no value, no score');
  const R = (flee, fight, hp) => ({ rates: [0, fight, flee, 0], hp, max: [100, 0, 0], tag: 'CREA' });
  t.ok(!W.flees(R(80, 0, 100), 100) && W.flees(R(80, 0, 50), 100), 'Flee 80: 99.5 unhurt does not count, 104.5 at half health does');
  t.ok(W.flees(R(80, 0, 50), 100) && !W.flees(R(80, 0, 50), 1300), 'and the score falls with distance (below 100 past 1000 away)');
  t.ok(!W.flees(R(80, 90, 50), 100), 'flee wins only when higher than the fight score (104.5 < 90 + 19.5)');
  t.ok(W.flees(R(100, 90, 50), 100) === (120 - 0.5 > 90 + 19.5), 'Flee 100 against Fight 90: ' + W.flees(R(100, 90, 50), 100));

  // Fight score: Fight + [20 - 0.005 d only when Fight > 0] + [1 x (50 - disposition), NPCs only].
  t.ok(near(W.fightScore(70, 1000, 30, true), 70 + 20 - 5 + 20), 'Fight 70, 1000 away, disposition 30: 105');
  t.ok(near(W.fightScore(70, 1000, 80, true), 70 + 20 - 5 - 30), 'a liked NPC counts less');
  t.ok(near(W.fightScore(0, 1000, 30, true), 20) && near(W.fightScore(0, 1000, 30, false), 0), 'Fight 0: no distance term; a creature has no disposition term');
  t.ok(near(W.fightScore(70, 0, null, true), 90), 'no known disposition: 50, no term');
  t.ok(W.fightStarts(80, 1000, 40, true) && !W.fightStarts(80, 1000, 60, true), 'at 100 it attacks (80 + 15 + 10 = 105; 80 + 15 - 10 = 85)');
  t.ok(!W.fightStarts(200, 7169, 50, false) && W.fightStarts(200, 7168, 50, false), 'only within 7168 units');

  // Wander idles: 8 slots each roll rand % 100 against int(fIdleChanceMultiplier x chance); highest roll wins.
  const seq = rolls => { const q = rolls.slice(); return () => (q.shift() + 0.5) / 100; };
  t.ok(W.pickIdle([50, 50, 50, 0, 0, 0, 0, 0], seq([10, 40, 30, 99, 99, 99, 99, 99])) === 'Idle3', 'slot 2 rolled highest below its threshold: Idle3');
  t.ok(W.pickIdle([50, 50, 50, 0, 0, 0, 0, 0], seq([60, 70, 80, 99, 99, 99, 99, 99])) === null, 'no roll below its chance: none, it walks on');
  t.ok(W.pickIdle([100, 0, 0, 0, 0, 0, 0, 100], seq([5, 0, 0, 0, 0, 0, 0, 90])) === 'Idle9', 'the highest roll, not the highest chance');
  t.ok(W.pickIdle([100, 0, 0, 0, 0, 0, 0, 0], seq([0, 0, 0, 0, 0, 0, 0, 0])) === null, 'a roll of 0 never wins');
  W.gs.ai.fIdleChanceMultiplier = 0.5;
  t.ok(W.pickIdle([40, 0, 0, 0, 0, 0, 0, 0], seq([25, 0, 0, 0, 0, 0, 0, 0])) === null && W.pickIdle([40, 0, 0, 0, 0, 0, 0, 0], seq([15, 0, 0, 0, 0, 0, 0, 0])) === 'Idle2', 'the threshold is int(multiplier x chance): 20');
  W.gs.ai.fIdleChanceMultiplier = 1;

  // The idle group the game plays (ChooseIdleGroup 0x53ded0, cs-ghidra/archive/r44_anim.md 1b): crossbow, sneak, swim, spell, then the
  // wander idle's own number or the drawn weapon's stance; a group the model lacks falls back to the plain number, then Idle.
  const CI = (i, w, st) => W.chooseIdle(i, w, st);
  t.ok(CI(2, true, {}) === 'Idle3' && CI(8, true, {}) === 'Idle9' && CI(-1, false, {}) === 'Idle' && CI(0, false, {}) === 'Idle', 'a wander idle by its number; -1 and 0 the plain Idle');
  t.ok(CI(0, false, { sfx: 'hh' }) === 'Idlehh' && CI(0, false, { sfx: '1h' }) === 'Idle1h' && CI(0, false, { sfx: '2c' }) === 'Idle2c' && CI(0, false, { sfx: '2w' }) === 'Idle2w' && CI(2, true, { sfx: '1h' }) === 'Idle3',
    'standing with a weapon drawn: its stance\'s idle; a wander idle keeps its own');
  t.ok(CI(2, true, { crossbow: true, sneak: true, swim: true, spell: true }) === 'IdleCrossbow' && CI(2, true, { sneak: true, swim: true, spell: true }) === 'IdleSneak'
    && CI(2, true, { swim: true, spell: true }) === 'IdleSwim' && CI(2, true, { spell: true, sfx: '1h' }) === 'IdleSpell' && CI(-1, false, { swim: true }) === 'IdleSwim',
    'in the game\'s order: a drawn crossbow, sneaking, in water, a readied spell');
  const has = l => g => l.includes(g);
  t.ok(CI(2, true, { sneak: true, has: has(['Idle', 'Idle3']) }) === 'Idle3' && CI(2, true, { swim: true, has: has(['Idle', 'Idle3', 'IdleSneak']) }) === 'Idle3',
    'sneaking or in water without IdleSneak / IdleSwim in the model: on to the next test');
  t.ok(CI(0, false, { sfx: '2w', has: has(['Idle']) }) === 'Idle' && CI(4, true, { has: has(['Idle']) }) === 'Idle' && CI(0, false, { crossbow: true, has: has(['Idle']) }) === 'Idle' && CI(3, true, { spell: true, has: has(['Idle', 'Idle4']) }) === 'Idle4',
    'a chosen group the model lacks: the plain number\'s, else Idle');

  // The wander tick (UpdateWanderTick / PickWanderIdle, cs-ghidra/archive/r44_anim.md 2): one roll a tick while no idle plays; a winner is
  // played, none walks on; no timer between them.
  {
    const plays = [], anims = new Map();
    Object.assign(ctx.WgScripts, {
      anims, modelOfKey: () => 'm', groupsKnown: () => null,
      playAnim(key, g, loops, speed, by) { plays.push(g); anims.set(key, { slots: [{ group: g, loops, speed, by }] }); },
      stopAnim(key) { anims.delete(key); },
    });
    const Wn = { key: 'w1', t: { pos: [0, 0, 0] } }, ai = { kind: 'wander', idle: [100, 0, 0, 0, 0, 0, 0, 0] };
    t.ok(W.wanderTick(Wn, ai, seq([50, 0, 0, 0, 0, 0, 0, 0])) === 'idle' && plays.join() === 'Idle2', 'a winner is played at once (no wait first)');
    t.ok(W.wanderTick(Wn, ai, () => { throw new Error('rolled while an idle plays'); }) === 'idle' && plays.length === 1, 'while the idle plays: no roll');
    anims.delete('w1');
    t.ok(W.wanderTick(Wn, ai, seq([0, 0, 0, 0, 0, 0, 0, 0])) === 'walk' && plays.length === 1, 'the idle over: the very next tick rolls; none wins, it walks on');
    t.ok(W.wanderTick(Wn, ai, seq([30, 0, 0, 0, 0, 0, 0, 0])) === 'idle' && plays.length === 2, 'and the tick after rolls again');
    anims.delete('w1');
    // In water the wander idle is IdleSwim (ChooseIdleGroup's swim test comes before the wander number).
    ctx.App.R = { water: { z: 1000 } };
    W.wanderTick(Wn, ai, seq([30, 0, 0, 0, 0, 0, 0, 0]));
    t.ok(plays[plays.length - 1] === 'IdleSwim', 'a wanderer in deep water plays IdleSwim: ' + plays[plays.length - 1]);
    // Standing still (no wander idle playing): the game's idle for its state; out of water the mesh's own (nothing played).
    anims.delete('w1'); plays.length = 0;
    W.still('w1', Wn);
    const swimLoop = anims.get('w1');
    ctx.App.R = null;
    anims.set('w1', { slots: [{ group: 'WalkForward', loops: Infinity, speed: 1, by: 'AI' }] });
    W.still('w1', Wn);
    t.ok(swimLoop && swimLoop.slots[0].group === 'IdleSwim' && swimLoop.slots[0].loops === Infinity && !anims.has('w1'), 'still in water loops IdleSwim; on land the walk comes off to the mesh\'s own Idle');

    // The storm idle (cs-ghidra/archive/r74_todo_guesses.md 5): the wind's speed over fStromWindSpeed, not the kind of weather;
    // exteriors and rooms that behave like them; nobody turned, only one already facing against the wind (dot under -0.5)
    // plays it; any actor whose model has the group, a creature too.
    t.ok(CI(0, false, { storm: true }) === 'IdleStorm' && CI(3, true, { storm: true }) === 'IdleStorm' && CI(0, false, { storm: true, swim: true }) === 'IdleSwim'
      && CI(0, false, { storm: true, spell: true }) === 'IdleSpell' && CI(0, false, { storm: true, has: has(['Idle']) }) === 'Idle',
      'in a storm: IdleStorm over the idle and a wander idle; after the swim and spell tests; a model without it keeps its idle');
    let weather = [['Ashstorm', 1]];
    const windSp = { Ashstorm: 0.8, Blight: 0.9, Blizzard: 0.9, Thunderstorm: 0.5, Clear: 0.1, Windy: 0.75 };
    ctx.Sky = { mix: () => weather, rec: (n, k, d) => k === 'windSpeed' && n in windSp ? windSp[n] : d, windNow: () => [0, 50] };
    // The wind blows toward +y: facing -y (heading pi) is against it; facing +y (heading 0) is with it.
    const Ns = { key: 's1', t: { pos: [0, 0, 0], rot: [0, 0, Math.PI] }, move: { creature: false } };
    const groupOf = k => { const a = anims.get(k); return a ? a.slots[0].group : 'Idle'; };
    anims.clear(); turned.length = 0;
    W.still('s1', Ns);
    t.ok(groupOf('s1') === 'IdleStorm' && turned.length === 0, 'an ash storm outdoors, facing against the wind: the NPC loops IdleStorm, not turned: ' + groupOf('s1'));
    for (let i = 0; i < 20; i++) W.still('s1', Ns);
    t.ok(turned.length === 0 && near(Ns.t.rot[2], Math.PI), 'it stays as it faced (the game turns nobody)');
    anims.clear();
    const Nw = { key: 's2', t: { pos: [0, 0, 0], rot: [0, 0, 0] }, move: { creature: false } };
    W.still('s2', Nw);
    t.ok(groupOf('s2') === 'Idle' && turned.length === 0 && !W.idleState(Nw).storm, 'the same wind, facing with it: its own idle, not turned');
    Nw.t.rot[2] = Math.PI / 2;
    t.ok(!W.idleState(Nw).storm, 'side on to the wind (dot 0): no storm idle');
    Nw.t.rot[2] = Math.PI * 0.7;
    t.ok(W.idleState(Nw).storm, 'facing within 60 degrees of against it (dot under -0.5): the storm idle');
    weather = [['Clear', 1]];
    W.still('s1', Ns);
    t.ok(groupOf('s1') === 'Idle', 'the weather calm again: back to its own Idle');
    weather = [['Ashstorm', 0.6], ['Clear', 0.4]];
    t.ok(!W.idleState(Ns).storm, 'wind 0.52, under fStromWindSpeed 0.7: no storm idle');
    weather = [['Ashstorm', 0.9], ['Clear', 0.1]];
    t.ok(W.idleState(Ns).storm, 'a blend to an ash storm at wind 0.73, over 0.7: the storm idle');
    weather = [['Windy', 1]];
    t.ok(W.idleState(Ns).storm, 'a weather that is no storm but has wind 0.75, over 0.7: the storm idle (only the speed counts)');
    weather = [['Thunderstorm', 1]];
    t.ok(!W.idleState(Ns).storm, 'a thunderstorm, wind 0.5: no storm idle');
    weather = [['Ashstorm', 1]];
    W.gs.ai.fStromWindSpeed = 0.85;
    t.ok(!W.idleState(Ns).storm, 'the load order\'s fStromWindSpeed 0.85 over the ash storm\'s 0.8: no storm idle');
    W.gs.ai.fStromWindSpeed = 0.7;
    weather = [['Blizzard', 1]];
    anims.clear(); ctx.App.R = { opts: { room: { name: 'Room' } } };
    W.still('s1', Ns);
    t.ok(groupOf('s1') === 'Idle' && !W.idleState(Ns).storm, 'the same wind in an interior: the normal idle');
    ctx.App.R = { opts: { room: { name: 'Room', quasi: true } } };
    t.ok(W.idleState(Ns).storm, 'a room that behaves as outdoors: the storm idle');
    // As the cell preview sets it: such a room has no `opts.room` (lit as an exterior), only an interior centre.
    const scene0 = ctx.App._scene;
    ctx.App.R = { opts: { room: null } }; ctx.App._scene = { centre: { kind: 'int', quasi: true } };
    t.ok(W.idleState(Ns).storm, 'a room that behaves as outdoors, as the scene has it: the storm idle');
    ctx.App._scene = { centre: { kind: 'int' } };
    t.ok(!W.idleState(Ns).storm, 'a plain interior, as the scene has it: no storm idle');
    ctx.App._scene = { centre: { kind: 'ext' } };
    t.ok(W.idleState(Ns).storm, 'an exterior scene: the storm idle');
    ctx.App._scene = scene0;
    ctx.App.R = null;
    const Cr = { key: 'c1', t: { pos: [0, 0, 0], rot: [0, 0, Math.PI] }, move: { creature: true } };
    t.ok(W.idleState(Ns).storm && W.idleState(Cr).storm && CI(0, false, Object.assign(W.idleState(Cr), { has: has(['Idle', 'IdleStorm']) })) === 'IdleStorm'
      && CI(0, false, Object.assign(W.idleState(Cr), { has: has(['Idle']) })) === 'Idle' && !W.idleState(Object.assign({ combat: true }, Ns)).storm,
      'a blizzard outdoors: an NPC and a creature with the group play it (no kind test), a creature without it keeps Idle; a fighter does not');
    delete ctx.Sky; anims.clear();
  }
};
