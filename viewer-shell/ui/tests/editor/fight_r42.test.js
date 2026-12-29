/* The rest of cs-ghidra/archive/r42_fight.md in the Preview (73_wg_scripts.js, 77_wg_ai.js, 92_wg_combat.js): the pulse's situational
   buffs (cs-ghidra/archive/r40_combat.md 2.4), the werewolf flee rules (2.1-2.2), a hunted actor with no foe running from the player
   (2.4 c), the guards' rule and the bounty confront (1.2-1.3) and a bystander stepping away from a fight (1.4).
   (The setup is fight_scan.test.js's.) */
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

  // ---- 1. The pulse's situational buffs (cs-ghidra/archive/r40_combat.md 2.4): by the mode it is in, on the 33% spell roll.
  const spell = (k, kind, cost, ...fx) => S.spellDefs.set(k, { kind, cost, flags: 0, effects: fx });
  spell('float', 0, 10, [10, -1, 0, 0, 30, 10, 10]);
  spell('sanct', 0, 12, [42, -1, 0, 0, 30, 10, 10]);
  spell('shield', 0, 14, [3, -1, 0, 0, 30, 20, 20]);
  spell('cham', 0, 8, [40, -1, 0, 0, 30, 50, 50]);
  spell('invis', 0, 9, [39, -1, 0, 0, 30, 1, 1]);
  A.fight.spells = ['float', 'sanct', 'shield', 'cham', 'invis']; A.mp = 50;
  const sc = k => S.spellDefs.get(k).cost * C.castChance(A, k);
  rolls = [0.32]; const melee = C.utilityPick(S, A, B, 1);
  t.ok(melee === ['sanct', 'shield'].sort((x, y) => sc(x) - sc(y)).pop(), 'melee: Sanctuary or Shield, the higher cost x chance: ' + melee);
  rolls = [0.33]; t.ok(C.utilityPick(S, A, B, 1) === null, 'the roll: 33 and up, nothing');
  rolls = [0]; t.ok(C.utilityPick(S, A, B, 2) === 'cham' && (rolls = [0], C.utilityPick(S, A, B, 5) === 'cham'), 'a bow or a Target spell: Chameleon');
  rolls = [0]; const fl = C.utilityPick(S, A, B, 7);
  t.ok(fl === (sc('invis') > sc('cham') ? 'invis' : 'cham'), 'fleeing: Invisibility or Chameleon: ' + fl);
  rolls = [0]; t.ok(C.utilityPick(S, A, B, 0) === null && (rolls = [0], C.utilityPick(S, A, B, 8) === null), 'mode 0 and a heal or buff: no situational buff (only the Silence branch)');
  // Levitate only when it cannot fly and the target is more than 128 above (or flies); the cost x chance still decides.
  A.fight.spells = ['float']; cells[0].refs[1].pos[2] = 129;
  rolls = [0]; t.ok(C.utilityPick(S, A, B, 3) === 'float', 'the target 129 above: Levitate');
  cells[0].refs[1].pos[2] = 128; rolls = [0]; t.ok(C.utilityPick(S, A, B, 3) === null, 'at 128: not');
  A.flies = true; cells[0].refs[1].pos[2] = 500; rolls = [0]; t.ok(C.utilityPick(S, A, B, 3) === null, 'a flier never'); A.flies = false; cells[0].refs[1].pos[2] = 0;
  A.mp = 5; rolls = [0]; A.fight.spells = ['sanct']; t.ok(C.utilityPick(S, A, B, 1) === null, 'one it cannot pay for: none');
  A.mp = 50;
  // One roll, one best over the heal, the cure and the buffs (0x538f00: the shared best, a tie to the later).
  spell('heal', 0, 30, [75, -1, 0, 0, 0, 20, 20]);
  spell('mute', 0, 6, [46, -1, 0, 0, 30, 1, 1]);
  A.fight.spells = ['sanct', 'heal']; A.hp = 10; A.max = [100, 50, 200]; A.mp = 50; B._cb = null;
  rolls = [0.1]; const both = C.utilityPick(S, A, B, 1);
  t.ok(rolls.length === 0 && both === (sc('heal') >= sc('sanct') ? 'heal' : 'sanct'), 'one roll draws the heal and the buff together: ' + both + ' (rolls left ' + rolls.length + ')');
  A.fight.spells = ['sanct', 'mute']; A.hp = 100; B._cb = { mode: 'spell', drawn: true };
  rolls = [0]; const ms = C.utilityPick(S, A, B, 1);
  t.ok(ms === (sc('mute') > sc('sanct') ? 'mute' : 'sanct'), 'Silence is asked after the mode\'s buffs, whatever the mode: ' + ms);
  rolls = [0]; t.ok(C.utilityPick(S, A, B, 0) === 'mute', 'mode 0: only Silence, Reflect and Resist Magicka');
  B._cb = null; A.fight.spells = ['float', 'sanct', 'shield', 'cham', 'invis'];
  t.ok(C.gameMode({ _fleeing: true }) === 7 && C.gameMode({ _cb: { mode: 'melee' }, fight: {} }) === 3 && C.gameMode({ _cb: { mode: 'ranged' } }) === 2 && C.gameMode({ _cb: { mode: 'util' } }) === 8, 'the game\'s modes');
  // Shield lands in slot 18, the armor rating's bonus.
  const ar0 = C.armorRating(A); rolls = [0, 0];
  C.effects(S, A, A, S.spellDefs.get('shield').effects, 'shield');
  t.ok(Math.abs(C.armorRating(A) - ar0 - 20) < 1e-9, 'Shield 20 adds 20 to the armor rating: ' + ar0 + ' -> ' + C.armorRating(A));
  // The pulse: a fleer re-decided with Invisibility to hand readies it and stops fleeing (mode 8 over 7).
  reset(); A._dots = null; A._rs = null; A.fight.spells = ['invis']; A.rates = [0, 0, 100, 0];
  S.enemyAdd(A, tb); R._uvSecs = 30; A._pulse = Math.floor(27 / 3); A._fleeing = true; rolls = [0];
  S.actorStep(A, 0.01, 100, 200, W);
  t.ok(A._cb && A._cb.mode === 'util' && A._cb.spell === 'invis' && !A._fleeing && logged.some(l => /readies invis \(stops fleeing\)/.test(l)), 'the pulse: Invisibility readied, the flee dropped: ' + logged.join(' | '));
  A.rates = [0, 0, 0, 0];

  // ---- 2. The werewolf flee rules (cs-ghidra/archive/r42_fight.md 2.1-2.2).
  reset();
  const g = W.gs.ai;
  t.ok(g.iWereWolfFleeMod === 100 && g.iWereWolfLevelToAttack === 20 && g.iCrimeThreshold === 100 && g.iCrimeThresholdMultiplier === 10, 'the exe\'s defaults');
  t.ok(W.fleeScore(30, 1, 0, true) === 20 + 100 && W.fleeScore(30, 1, 0) === 20 + 30 && W.fleeScore(150, 1, 0, true) === 170, 'the werewolf term stands in under 100; Flee 100 and up is itself');
  B.rates = [0, 0, 30, 0]; B.hp = 100; B.level = 5;
  t.ok(!W.wolfFlee(B, { player: true }), 'the player not in werewolf form: no');
  W.setPlayerWerewolf(true);
  t.ok(store.get('wg.aiPlayerWerewolf') === '1' && W.wolfFlee(B, { player: true }) && !W.wolfFlee(B, ta), 'in werewolf form: against the player only');
  B.level = 20; t.ok(!W.wolfFlee(B, { player: true }), 'level 20 is not below iWereWolfLevelToAttack'); B.level = 5;
  t.ok(!W.wolfFlee(Rt, { player: true }), 'a creature: no');
  t.ok(W.fleeWins(B, 0, C, { player: true }) && !(W.setPlayerWerewolf(false), W.fleeWins(B, 0, C, { player: true })), 'Flee 30 runs from a werewolf player, not from a man');
  // Above 100 it flees though it does not win, while the player is a known werewolf (not a creature) or in werewolf form.
  const wsB = C.weaponScore; C.weaponScore = () => 500;
  B.rates = [0, 0, 110, 0];
  t.ok(!W.fleeWins(B, 0, C, ta), 'a weapon score of 500 beats Flee 110');
  S.state.globals.set('pcknownwerewolf', { name: 'PCKnownWerewolf', kind: 's', v: 1 });
  t.ok(W.fleeWins(B, 0, C, ta), 'the player a known werewolf: an NPC flees above 100, whatever its foe');
  Rt.rates = [0, 0, 110, 0]; Rt.hp = 100; t.ok(!W.fleeWins(Rt, 0, C, ta), 'but not a creature');
  B.rates = [0, 0, 100, 0]; t.ok(W.fleeWins(B, 0, C, ta), 'Flee 100 at 0 units scores 120, above 100: it flees');
  t.ok(!W.fleeWins(B, 4000, C, ta), 'a score of 100 exactly (Flee 100 at 4000 units) does not');
  S.state.globals.delete('pcknownwerewolf'); W.setPlayerWerewolf(true);
  t.ok(W.fleeWins(Rt, 0, C, ta), 'in werewolf form: a creature too');
  W.setPlayerWerewolf(false); C.weaponScore = wsB; B.rates = [0, 0, 0, 0]; Rt.rates = [0, 0, 0, 0];

  // ---- 3. Hunted with no foe of its own (2.4 c): the player's list, and the forced flee.
  reset();
  S.hurt(B, 1, P, null);
  t.ok((P.enemies || []).some(e => e.key === 'b1') && B.combat && B.combat.player, 'the player strikes B: B fights the player and the player\'s list holds B');
  t.ok(S.pcFighting() && S.huntedBy(B), 'the player is in combat, hunting B');
  B.enemies = []; B.rates = [0, 0, 40, 0];
  t.ok(S.retarget(B) && B._hunted && B.combat.player && logged.some(l => /no foe left; the player hunts it/.test(l)), 'its own list empty: it takes the player and runs');
  // In sight of the player: past the view distance it would have got away and stop.
  R._uvSecs = 60; R.cam.ty = -3000; S.actorStep(B, 0.01, 100, 200, W); R.cam.ty = -90000;
  t.ok(B._fleeing === true, 'forced to flee');
  B.rates = [0, 0, 0, 0]; S.actorStep(B, 0.01, 100, 200, W);
  t.ok(!B._fleeing, 'with Flee 0 the flee drops (2.4 b)');
  P.enemies = []; S.actorStep(B, 0.01, 100, 200, W);
  t.ok(!B.combat && !B._hunted, 'the player no longer hunts it: its fight is over');
  // Nothing hunts an actor that the player does not list.
  reset(); S.enemyAdd(A, tb); A.enemies = []; S.retarget(A); t.ok(!A.combat && !A._hunted, 'not in the player\'s list: the fight ends');

  // ---- 4. The guards' rule and the bounty (1.2-1.3). The player (the camera) stands at (0, -2000).
  reset(); S.moved.clear(); R.cam.ty = -2000;
  const look = X => W.look(S, X);
  // Rule 5: an NPC never starts on another NPC by its Fight score; the player's side only.
  W._fightNear = true; A.rates = [0, 100, 0, 0]; A.disp = 50;
  cells[0].refs[0].pos = [0, 0, 0];
  const r0 = look(A);
  t.ok(r0 && r0.kind === 'fight' && r0.T.player, 'Fight 100: the player, not the NPCs beside it: ' + JSON.stringify(r0 && r0.T));
  A.rates = [0, 0, 0, 0]; W._fightNear = false;
  // A guard and a werewolf player: only while the player is in combat.
  S.state.globals.set('pcknownwerewolf', { name: 'PCKnownWerewolf', kind: 's', v: 1 });
  t.ok(!look(G), 'a known werewolf not in combat: the guard does nothing');
  S.pcFoeAdd(tp);
  const rg = look(G);
  t.ok(rg && rg.kind === 'fight' && rg.T.player && rg.score === 100, 'in combat: the guard attacks (100)');
  S.react(G, rg);
  t.ok(G.combat && G.combat.player && G._alert === 1 && P._alert === 0 && P.attacked, 'one-sided: the guard\'s side the aggressor, the player\'s assaulted and attacked');
  S.state.globals.delete('pcknownwerewolf'); reset(); P.enemies = []; P.attacked = false;
  // A lone creature that struck first, in combat: the guard joins against it, both groups hostile.
  Rt._alert = 1; S.enemyAdd(Rt, tp);
  const rc = look(G);
  t.ok(rc && rc.kind === 'fight' && rc.T.key === 'r1', 'a lone aggressor creature in combat: the guard attacks it');
  S.react(G, rc);
  t.ok(G.combat && G.combat.key === 'r1' && (Rt.enemies || []).some(e => e.key === 'g1'), 'off the player\'s side: both made hostile');
  reset(); Rt._alert = 0; S.enemyAdd(Rt, tp);
  { const r = look(G); t.ok(r && r.kind === 'avoid' && r.T.key === 'r1', 'one that was attacked (alert 0): no fight; the guard steps away from it (within 640)'); }
  reset();
  // The bounty: Alarm + 0.1 x bounty from iCrimeThreshold (100); at 1000 a fight, below it the arrest walk.
  G.rates = [0, 0, 0, 90];
  S.state.pcBounty = 99; t.ok(W.alarmScore(S, G) === 0, 'under iCrimeThreshold: no confront');
  S.state.pcBounty = 100; t.ok(Math.abs(W.alarmScore(S, G) - 100) < 1e-9, 'Alarm 90 + 10: 100');
  G.rates = [0, 0, 0, 89]; t.ok(W.alarmScore(S, G) === 0, 'Alarm 89 + 10: under 100'); G.rates = [0, 0, 0, 90];
  W.setPlayerInvisible(true); t.ok(W.alarmScore(S, G) === 0, 'the player invisible: none'); W.setPlayerInvisible(false);
  t.ok(W.alarmScore(S, Rt) === 0, 'a creature never confronts');
  const rb = look(G);
  t.ok(rb && rb.kind === 'confront', 'the guard\'s look: the confront');
  S.react(G, rb);
  t.ok(G._arrest && !G.combat && (P.enemies || []).some(e => e.key === 'g1'), 'under 1000: into the player\'s list, walking up (mode 9)');
  t.ok(!look(G), 'walking up: it does not look');
  const p0 = S.posOf(tg)[0]; for (let i = 0; i < 20; i++) S.actorStep(G, 0.1, 100, 200, W);
  t.ok(S.posOf(tg)[0] < p0, 'it walks toward the player: ' + p0 + ' -> ' + S.posOf(tg)[0]);
  cells[0].refs[3].pos = [0, -1900, 0]; S.moved.delete('g1');
  S.actorStep(G, 0.1, 100, 200, W);
  t.ok(logged.some(l => /arrest dialogue opens here in the game.*dismissed without a choice/.test(l)), 'beside the player: the dialogue (no window here) is dismissed');
  t.ok(G._arrestBit && S.state.pcBountySuspended && !G.combat, 'its byte set and the guard\'s flag bit 20, no attack in that frame');
  S.actorStep(G, 0.1, 100, 200, W);
  t.ok(!G._arrest && G.combat && G.combat.player && logged.some(l => /arrest was refused/.test(l)), 'the next frame the guard attacks, as the game does');
  // PayFine before the guard arrives: the walk ends without a fight.
  reset(); P.enemies = []; S.state.pcBountySuspended = false; cells[0].refs[3].pos = [0, 0, 0]; S.moved.delete('g1');
  S.react(G, look(G));
  t.ok(G._arrest, 'coming again');
  // The guard's pay line (cs-ghidra/archive/r52_dialogue.md 7.2): SetPCCrimeLevel 0 clears the bounty; PayFine takes no gold and keeps the
  // bounty, and ends the arrest and the fights with the player's side.
  const stmt = text => { const e = S.parse('begin x\n' + text + '\nend'); return e.body ? e.body[0] : (e.stmts || e.list || [])[0]; };
  const b0 = S.bounty();
  S.call(stmt('PayFine'), { run: { script: 'x' }, self: null });
  t.ok(b0 > 0 && S.bounty() === b0 && !G._arrest && !(P.enemies || []).some(e => e.key === 'g1'), 'PayFine alone: the arrest ends, the bounty stays: ' + S.bounty());
  S.react(G, look(G));
  t.ok(G._arrest, 'so the guard comes again');
  S.call(stmt('SetPCCrimeLevel 0'), { run: { script: 'x' }, self: null });
  t.ok(S.bounty() === 0 && S.fn({ name: 'getpccrimelevel', args: [] }, { run: { script: 'x' } }) === 0, 'SetPCCrimeLevel 0: bounty 0, and GetPCCrimeLevel says so');
  S.actorStep(G, 0.1, 100, 200, W);
  t.ok(!G._arrest && !(P.enemies || []).some(e => e.key === 'g1'), 'the bounty gone: it stops');
  t.ok(S.state.pcBountySuspended && !(P.enemies || []).length, 'a bounty of 0 sets the byte and lets the player\'s list go');
  S.state.pcBountySuspended = false;   // a new crime (0x530fb0) clears it; a script's SetPCCrimeLevel does not
  S.call(stmt('SetPCCrimeLevel 400'), { run: { script: 'x' }, self: null }); S.call(stmt('ModPCCrimeLevel 700'), { run: { script: 'x' }, self: null });
  t.ok(S.bounty() === 1100 && S.fn({ name: 'getpccrimelevel', args: [] }, { run: { script: 'x' } }) === 1100, 'SetPCCrimeLevel and ModPCCrimeLevel');
  reset(); P.enemies = [];
  const rf = look(G); S.react(G, rf);
  t.ok(rf.kind === 'confront' && G.combat && G.combat.player && (P.enemies || []).some(e => e.key === 'g1') && logged.some(l => /bounty of 1100/.test(l)), 'at 1000 and up: both sides hostile, a fight');
  // cs-ghidra/archive/r48_guards.md: the confront is a guard's alone; the byte, Resist arrest, the pursuit branch and the step-away's vetoes.
  S.state.pcBounty = 500; S.state.pcBountySuspended = false; G.rates = [0, 0, 0, 90];
  { const Q2 = Q; Q2.guard = false; Q2.rates = [0, 0, 0, 90]; t.ok(W.alarmScore(S, Q2) === 0, 'an NPC that is no guard never confronts'); Q2.rates = [0, 0, 0, 0]; }
  G.down = 1; t.ok(W.alarmScore(S, G) === 0, 'a guard knocked down: none'); G.down = 0;
  S.state.pcBountySuspended = true; t.ok(W.alarmScore(S, G) === 0, 'the bounty suspended: no confront'); S.state.pcBountySuspended = false;
  // Resist arrest (the dialogue's choice) makes a guard that is walking up attack on its next frame.
  reset(); P.enemies = []; cells[0].refs[3].pos = [0, 0, 0]; S.moved.delete('g1');
  t.ok(!S.resistArrest() && !S.state.pcBountySuspended, 'no guard coming: nothing to resist');
  S.react(G, look(G));
  t.ok(G._arrest && !G.combat && S.resistArrest() && S.state.pcBountySuspended, 'a guard walking up: Resist arrest sets the byte');
  S.actorStep(G, 0.1, 100, 200, W);
  t.ok(!G._arrest && G.combat && G.combat.player && logged.some(l => /arrest was refused/.test(l)), 'then the guard attacks (the byte is set and the bounty stays)');
  // The pursuit branch: a guard (not arresting) against a player in combat with the suspended byte and a bounty: 100.
  reset(); P.enemies = []; S.pcFoeAdd(tp); S.state.pcBountySuspended = true;
  { const r = look(G); t.ok(r && r.kind === 'fight' && r.T.player && r.score === 100, 'pursuit: a bounty, the byte set, the player in combat: the guard attacks'); }
  const fights = () => { const r = look(G); return !!(r && r.kind === 'fight'); };
  G._arrestBit = true; t.ok(!fights(), 'not while it arrests itself (flag bit 20)'); G._arrestBit = false;
  S.state.pcBountySuspended = false; t.ok(!fights(), 'the byte clear: no pursuit'); S.state.pcBountySuspended = true;
  S.state.pcBounty = 0; t.ok(!fights(), 'no bounty: no pursuit');
  S.state.pcBountySuspended = false;
  S.state.pcBounty = 0; G.rates = [0, 0, 0, 0]; reset(); P.enemies = [];
  cells[0].refs[3].pos = [3000, 0, 0];

  // ---- 5. A bystander steps away from a fight within 640 (1.4).
  S.moved.clear();
  cells[0].refs[5].pos = [300, 300, 0]; S.moved.delete('p1');
  S.enemyAdd(A, tb);
  const ra = look(Po);
  t.ok(ra && ra.kind === 'avoid' && ra.T.key === 'a1', 'the porter, 424 from a fighter: it steps away');
  Po._scanT = 0.99; const q0 = S.posOf(tp); for (let i = 0; i < 10; i++) S.actorStep(Po, 0.1, 100, 200, W);
  const q1 = S.posOf(tp);
  t.ok(Po._avoid && Math.hypot(q1[0], q1[1]) > Math.hypot(q0[0], q0[1]), 'and walks away from it: ' + q0 + ' -> ' + q1);
  t.ok(!look(A), 'one in a fight does not look');
  cells[0].refs[5].pos = [700, 0, 0]; S.moved.delete('p1');
  t.ok(!look(Po), 'past 640: nothing');
  Po._avoid = true; S.actorStep(Po, 0.1, 100, 200, W);
  t.ok(!Po._avoid && logged.some(l => /porter stops stepping away/.test(l)), 'no fighter within 640: it stops');
  cells[0].refs[5].pos = [300, 300, 0]; S.moved.delete('p1');
  Po._idleFlag = true; t.ok(!look(Po), 'its idle flag set (its own fight ended): it does not step away');
  Po._idleFlag = false; S.combatEnd(Po); t.ok(Po._idleFlag === true, 'set by the end of its fight');
  // cs-ghidra/archive/r48_guards.md 3: the idle flag is the scan's, and the active package vetoes the step away (0x531d70).
  Po._idleFlag = true; S.react(Po, { kind: 'avoid', T: ta, score: 100 }); t.ok(Po._idleFlag === false, 'the scan clears the idle flag when it found something');
  Po._avoid = true; cells[0].refs[5].pos = [700, 0, 0]; S.moved.delete('p1'); S.actorStep(Po, 0.1, 100, 200, W);
  t.ok(Po._idleFlag === true, 'the end of a step away sets it (aiActorAvoid)'); Po._idleFlag = false; cells[0].refs[5].pos = [300, 300, 0]; S.moved.delete('p1');
  Po.ai = { kind: 'travel', goal: [0, 0, 0], done: false }; t.ok(!look(Po), 'a Travel package not done: no step away');
  Po.ai = { kind: 'travel', goal: [0, 0, 0], done: true }; t.ok(look(Po) && look(Po).kind === 'avoid', 'a finished package: it steps away');
  Po.ai = { kind: 'wander', range: 0, home: [0, 0, 0], done: false }; t.ok(!look(Po), 'a Wander with no range as the only package: no step away');
  Po.ai = { kind: 'wander', range: 200, home: [0, 0, 0], done: false }; t.ok(look(Po) && look(Po).kind === 'avoid', 'a Wander with a range: it steps away');
  Po.ai = null;
  // The squire joins its leader's fight, as before.
  Po._idleFlag = false; Q.ai = { kind: 'follow', who: ta, done: false };
  const rj = look(Q); t.ok(rj && rj.kind === 'fight' && rj.T.key === 'b1' && rj.score === 100, 'an ally\'s foe: 100 (it joins)');

  // ---- 6. cs-ghidra/archive/r48_combat_stats.md: the blow reads current Strength, the hit roll the running counters.
  reset(); A.move = A.move || {}; const base = C.attr(A, 0);
  t.ok(C.strengthNow(A) === base, 'no Fortify: the sheet\'s Strength');
  A.move.strengthMod = 25; t.ok(C.strengthNow(A) === base + 25, 'Fortify Strength 25 counts in the blow: ' + C.strengthNow(A));
  A.move.strengthMod = -1000; t.ok(C.strengthNow(A) === 0, 'a Drain past the value: 0, not negative'); A.move.strengthMod = 0;
  const h0 = C.hitChance(A, B);
  ctx.WgMagic.add(B, 'chameleon', 50); t.ok(C.hitChance(A, B) === h0 - 10, 'Chameleon 50 running on the target: 0.2 x 50 off the chance: ' + (h0 - C.hitChance(A, B)));
  ctx.WgMagic.add(B, 'chameleon', 450); t.ok(C.hitChance(A, B) === h0 - 100, 'Chameleon 500: 100 off');
  ctx.WgMagic.add(B, 'chameleon', 100); t.ok(C.hitChance(A, B) === h0 - 100, 'its term is capped at 100');
  ctx.WgMagic.add(B, 'chameleon', -600);
  ctx.WgMagic.add(B, 'invisibility', 50); t.ok(C.hitChance(A, B) === h0 - 10, 'Invisibility 50 in its slot: 10 off'); ctx.WgMagic.add(B, 'invisibility', -50);
  ctx.WgMagic.add(B, 'sanctuary', 12); t.ok(C.hitChance(A, B) === h0 - 12, 'Sanctuary 12: 12 off');
  ctx.WgMagic.add(B, 'paralyze', 1); t.ok(C.hitChance(A, B) > h0, 'paralyzed: no evasion at all, the chance rises');
  ctx.WgMagic.add(B, 'sanctuary', -12); ctx.WgMagic.add(B, 'paralyze', -1);
  t.ok(C.hitChance(A, B) === h0 && C.resist(B, 11) === 0, 'all ended: back');
  { const fp = B.fp; B.fp = -1; const bare = C.hitChance(A, B); ctx.WgMagic.add(B, 'chameleon', 50);
    t.ok(C.hitChance(A, B) === bare, 'fatigue under 0: no Chameleon term (the game computes it inside the evasion block)');
    ctx.WgMagic.add(B, 'chameleon', -50); B.fp = fp; }
  // A counter the worn enchantments put on is not counted twice with their slot share (`resistEn`).
  B._enchOn = true; B.fight.resistEn = new Array(24).fill(0); B.fight.resistEn[11] = 40; B._enchDid = [['mg', 'chameleon', 40]]; ctx.WgMagic.add(B, 'chameleon', 40);
  t.ok(C.resist(B, 11) === 40, 'a worn Chameleon 40: the slot share and its counter once: ' + C.resist(B, 11));
  ctx.WgMagic.add(B, 'chameleon', 15); t.ok(C.resist(B, 11) === 55, 'plus a spell\'s 15 running: 55');
  ctx.WgMagic.add(B, 'chameleon', -55); B._enchOn = false; B._enchDid = null; B.fight.resistEn = null;
};
