/* The sneak roll and canReachPosition (cs-ghidra/archive/r50_stealth.md). (The setup is crime_r48.test.js's.) */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('duelist_a', 'a1', [0, 0, 0]), ref('duelist_b', 'b1', [0, 1000, 0]), ref('squire', 's1', [0, -500, 0]),
    ref('guard_g', 'g1', [3000, 0, 0]), ref('rat', 'r1', [3000, 400, 0]), ref('porter', 'p1', [300, 300, 0])] }];
  const R = { _uvSecs: 0, groundZ: () => 0, cam: { tx: 0, ty: -90000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] };
  const store = new Map();
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R }, WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, W = ctx.WgAI;
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  let rolls = []; C.rng = () => (rolls.length ? rolls.shift() : 0.5);
  const skills = new Array(27).fill(30);
  const ids = ['duelist_a', 'duelist_b', 'squire', 'guard_g', 'rat', 'porter'];
  const got = S.readScene({
    actors: ids.map(id => [id, id === 'rat' ? 'CREA' : 'NPC_', 1]),
    actor_stats: ids.flatMap((_, r) => [[r, 100], [r, 50], [r, 200]]),
    actor_fight: ids.map((_, r) => [r, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0, 0, 0]),
    actor_skills: ids.map((_, r) => [r, ...skills]),
    actor_guard: [[3]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  const tk = i => ({ key: cells[0].refs[i].key, id: cells[0].refs[i].id, ref: cells[0].refs[i] });
  const ta = tk(0), tb = tk(1), ts = tk(2), tg = tk(3), tr = tk(4), tp = tk(5);
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), Q = S.actorOf(ts, true), G = S.actorOf(tg, true), Rt = S.actorOf(tr, true), Po = S.actorOf(tp, true);
  const P = S.actorOf({ player: true }, true);
  const reset = () => { for (const X of S.actors.values()) { X.enemies = []; X.combat = null; X._fleeing = false; X._hunted = false; X._avoid = false; X._arrest = false; X._idleFlag = false; X._alert = null; X._cb = null; X._pulse = null; } logged.length = 0; };
  const P0 = { player: true };
  const status = W.playerStatus;
  // The guard at the origin facing +Y (rotation z 0), the player 500 units in front of it.
  reset(); cells[0].refs[3].pos = [0, 0, 0]; cells[0].refs[3].rot = [0, 0, 0]; R.cam.ty = 500; S.moved.clear();
  const g = W.gs.ai, ask = roll => W.sneakNoticed(S, G, P0, roll);
  g.fFatigueBase = 1.25; g.fFatigueMult = 0.5;
  t.ok(ask(0) && ask(99), 'not sneaking, no boots, no Chameleon: the roll never hides the player');
  t.ok(W.sneakNoticed(S, G, tp, 0), 'only the player is ever unnoticed');

  // Sneaking: the player's term 1.25 - 0.5 x 0 at full fatigue x (60 + 0.2x50 + 0.1x50 = 75) x (0.5 + 0.0005 x 500);
  // the guard's (30 + 0.2 Agi + 0.1 Luck) x its fatigue term x fSneakViewMult (in front).
  W.setPlayerStealth({ sneaking: true, sneak: 60, agility: 50, luck: 50, boots: 0, fatigue: 1 });
  const st = S.statsOf(G), obs = 30 + 0.2 * st.attr[3] + 0.1 * st.attr[7];
  const mine = 1.25 * 75 * 0.75;
  const front = mine - obs * 1.5 * 1.25, back = mine - obs * 0.5 * 1.25;
  t.ok(st.skill[19] === 30 && Math.abs(S.dist(tg, P0) - 500) < 1, 'the fixture: the guard\'s Sneak 30, the player 500 away');
  const edge = (x, say) => t.ok(!ask(Math.ceil(x) - 1) && ask(Math.ceil(x)), say + ' (' + x.toFixed(2) + ')');
  if (front > 0) edge(front, 'in front of the guard'); else t.ok(ask(0), 'in front of the guard the roll cannot win');
  G.t.ref.rot = [0, 0, Math.PI]; S.moved.clear();
  edge(back, 'behind the guard: fSneakNoViewMult');
  W.setPlayerStealth({ boots: 20 });
  edge(back + 1.25 * (20 * -0.5) * 0.75, 'the boots\' weight x fSneakBootMult');
  W.setPlayerStealth({ boots: 0 });
  W.playerStatus = () => ({ invisible: true, chameleon: 20 });
  edge(back + 20 + 100, 'Chameleon adds its magnitude, Invisibility 100');
  W.playerStatus = status;
  G.max = [100, 50, 200]; G.fp = 0;
  edge(mine - obs * 0.5 * 0.75, 'a guard with no fatigue left: fatigue term 1.25 - 0.5');
  G.fp = 200;
  // r73: a Sneak a Drain took below 0 is read as 0 (the guard's term loses its 30, not more).
  st.skill[19] = -40;
  edge(mine - (0.2 * st.attr[3] + 0.1 * st.attr[7]) * 0.5 * 1.25, 'a guard\'s Sneak drained to -40 counts as 0');
  st.skill[19] = 30;
  G.t.ref.rot = [0, 0, 0]; S.moved.clear();

  // The arrest walk's sneak test (isTargetAttackable with it): only an invisible or chameleon player takes the roll.
  W.playerStatus = () => ({ invisible: true, chameleon: 0 });
  const rnd = Math.random; Math.random = () => 0;
  t.ok(!S.targetAttackable(G, P0, true) && S.targetAttackable(G, P0, false), 'an invisible player that is not noticed cannot be attacked, asked with the sneak test');
  Math.random = rnd;
  W.playerStatus = status;

  // canReachPosition's standing test: a floor within fFallDamageDistanceMin under the point; the player's only in the walking body.
  R.walk = true; R.cam.tz = 116 + 299;
  t.ok(W.canReach(S, G, P0), 'just under 300 over the land: reachable');
  R.cam.tz = 116 + 301;
  t.ok(!W.canReach(S, G, P0) && !S.targetAttackable(G, P0), 'higher than that: not');
  R.walk = false;
  t.ok(W.canReach(S, G, P0), 'the free camera has no floor to miss');
  R.cam.tz = 116;

  // The look: a guard picks a wanted player (the bounty confront) only when its sneak roll notices it.
  G.rates = [0, 0, 0, 100]; S.state.pcBounty = 1000; S.state.pcBountySuspended = false;
  W.setPlayerStealth({ sneaking: false });
  const got1 = W.look(S, G);
  t.ok(got1 && got1.kind === 'confront', 'not sneaking: the guard comes for the bounty ' + JSON.stringify(got1));
  W.setPlayerStealth({ sneaking: true, sneak: 1000 });
  t.ok(W.look(S, G) === null, 'sneaking past all the guard can do: nothing picked');
  W.setPlayerStealth({ sneaking: false });

  // detectAttack's sight test takes the roll too: a Killing that no one notices is no crime.
  const kill = sneaking => { reset(); S.state.crimeStamp = 0; for (const X of [Po, G, A, Q, B, Rt]) { X._crimeStamp = 0; X._arrestBit = false; } W.setPlayerStealth({ sneaking, sneak: 1000 }); return S.commitCrime('Killing', { victim: tb }); };
  t.ok(kill(true).length === 0, 'a Killing while sneaking past everyone: no witness, no crime');
  t.ok(kill(false).includes('guard_g'), 'the same in the open: the guard is a witness');
  W.setPlayerStealth({ sneaking: false, sneak: 50 });

  // ---- a pickpocket's victim is its first witness (95_wg_play_items.js; r48_crimes.md 4.3: its Fight change x 4)
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, A, Q, B, Rt]) { X._crimeStamp = 0; X._arrestBit = false; }
  const picked = S.commitCrime('Pickpocket', { victim: tp, known: true });
  t.ok(picked[0] === 'porter', 'the victim reacts first: ' + JSON.stringify(picked));

  // ---- the combat's target choice with the player hidden (r52_misc.md 4): a sneak roll each step
  reset(); cells[0].refs[3].pos = [0, 0, 0]; R.cam.ty = 500; S.moved.clear();
  const sn = W.sneakNoticed; let asked = 0, notice = false;
  W.sneakNoticed = () => { asked++; return notice; };
  W.playerStatus = () => ({ invisible: false, chameleon: 0 });
  G.enemies = [P0];
  t.ok(S.hiddenPick(G) === undefined && asked === 0, 'not hidden: the plain choice, no roll');
  W.playerStatus = () => ({ invisible: true, chameleon: 0 });
  t.ok(S.hiddenPick(G) === null && asked === 1, 'invisible and unnoticed, no one else: no target this step');
  notice = true;
  t.ok(S.hiddenPick(G) === P0 && asked === 2, 'noticed: the player, with a fresh roll');
  W.playerStatus = () => ({ invisible: false, chameleon: 10 });
  G.enemies = [ta, P0]; asked = 0; notice = false;
  t.ok(S.hiddenPick(G) === ta && asked === 0, 'Chameleon: a nearer foe is the pick, and the farther player is not rolled for');
  G.enemies = [ta]; t.ok(S.hiddenPick(G) === undefined, 'the player not its enemy: the plain choice');

  // ---- no target found (0x54a7a0, cs-ghidra/combat.md 2.5): the player fighting it, it runs; else the fight is over
  W.playerStatus = () => ({ invisible: true, chameleon: 0 }); notice = false;
  reset(); G.enemies = [P0]; G.combat = P0; P.enemies = [tg]; G.rates = [1, 1, 50];
  // Its first step is a decision of its own, which comes after the forced mode (0x538f00); the next is not.
  S.actorStep(G, 1 / 60, 100, 200, W); S.actorStep(G, 1 / 60, 100, 200, W);
  t.ok(G._fleeing && G.combat && G.combat.player && logged.some(s => /loses sight/.test(s)), 'unnoticed, the player fighting it: the player its target, and it flees (' + logged.join(' | ') + ')');
  reset(); G.enemies = [P0]; G.combat = P0; P.enemies = [];
  S.actorStep(G, 1 / 60, 100, 200, W);
  t.ok(!G.combat && !(G.enemies || []).length, 'unnoticed, the player not fighting it: the fight is over');
  W.sneakNoticed = sn; W.playerStatus = status;
};
