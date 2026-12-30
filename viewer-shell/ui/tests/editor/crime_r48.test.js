/* Crimes (cs-ghidra/archive/r48_crimes.md): the player's Attack and Killing seen by witnesses, the witness's Fight and disposition
   changes, the bounty a witness with Alarm 100 reports, the guard's arrest or attack, and what an arrest's end takes back.
   (The setup is fight_r42.test.js's.) */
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
  cells[0].refs[0].pos = [0, 0, 0]; R.cam.ty = -2000; S.moved.clear();
  for (const X of [A, B, Q, G, Po, Rt]) { X.rates = [0, 0, 0, 0]; X.disp = 50; }
  // The witnesses: the porter (Alarm 40, Fight 10), the guard (Alarm 100), 300 and 400 units from the player.
  cells[0].refs[5].pos = [300, -1800, 0]; cells[0].refs[3].pos = [0, -1700, 0]; cells[0].refs[1].pos = [3000, 3000, 0]; cells[0].refs[2].pos = [6000, 6000, 0]; cells[0].refs[0].pos = [6000, 0, 0]; S.moved.clear();
  Po.rates = [0, 10, 0, 40]; G.rates = [0, 10, 0, 100];
  const dPo = S.dist(tp, P0);
  S.state.pcBounty = 0; S.state.pcBountySuspended = true;

  // ---- 1. Witness arithmetic (crimeWitnessed): Attack on someone else, Alarm 40%, the porter no guard.
  const ev = { type: 'Attack', stamp: 1, victim: B, value: 0 };
  W.gs.ai.fFightDistanceMultiplier = 0.005;
  const seen = S.crimeSeen(Po, ev);
  // a = iDispAttackMod -20 x 0.4 = -8; b = ((20 - 0.005 d + 50 + 1 x (50 + 8)) x 0.4
  const bExp = Math.trunc(((20 - 0.005 * dPo + 50 + (50 + 8)) * 0.4));
  t.ok(seen && !S.state.pcBountySuspended, 'a new crime clears the bounty-suspended byte');
  t.ok(Po._arrestBit && S.alertOf(tp) === 2, 'the witness takes flag bit 20 and its group the alert state 2');
  // Fight 10 + b is under 100: both changes are taken back at once.
  t.ok(Po.rates[1] === 10 && Po.disp === 50 && (Po._fightChange | 0) === 0, 'Fight under 100: the changes are undone (b was ' + bExp + ')');
  t.ok(S.bounty() === 0, 'Alarm 40: no bounty reported');
  t.ok(!S.crimeSeen(Po, ev), 'one reaction a crime');

  // ---- 2. A witness with Fight enough attacks: Fight 60, victim of nothing, Alarm 80.
  reset(); Po.rates = [0, 60, 0, 80]; Po._crimeStamp = 0; Po._arrestBit = false; S.state.crimeStamp = 0;
  S.crimeSeen(Po, { type: 'Attack', stamp: 2, victim: B, value: 0 });
  // a = -20 x 0.8 = -16; b = (20 - 0.005 d + 50 + 66) x 0.8 = about 108, capped to 100 - 60 = 40
  t.ok(Po.rates[1] === 100 && Po.combat && Po.combat.player && (P.enemies || []).some(e => e.key === 'p1'), 'Fight 60 + the capped 40 is 100: the porter attacks the player');

  // ---- 3. The bounty: the first witness with Alarm 100 reports it; a guard walks up under iCrimeThreshold... (Attack 40 is under 100) and fights at 100 and over.
  reset(); S.state.pcBounty = 0; Po.rates = [0, 0, 0, 40]; Po._crimeStamp = 0; Po._arrestBit = false; G.rates = [0, 10, 0, 100]; G._crimeStamp = 0; G._arrestBit = false; S.state.crimeStamp = 0;
  S.commitCrime('Attack', { victim: tb });
  t.ok(S.bounty() === 40, 'Attack: iCrimeAttack 40 reported by the guard (Alarm 100): ' + S.bounty());
  t.ok(G._arrest && !G.combat && (P.enemies || []).some(e => e.key === 'g1'), 'a bounty of 40 (under iCrimeThreshold): the guard comes to arrest');
  t.ok(Po.rates[1] <= 10 && G.rates[1] > 10, 'the porter\'s changes were undone, the arresting guard keeps its own');
  // The arrest ends: the guard's Fight comes back.
  S.arrestEnd(G, true); t.ok(G.rates[1] === 10, 'aiCancelArrest takes the Fight change back: ' + G.rates[1]);
  // At 100 and more the guard attacks outright.
  reset(); S.state.pcBounty = 70; G._crimeStamp = 0; G._arrestBit = false; Po._crimeStamp = 0;
  S.commitCrime('Killing', { victim: tb });
  t.ok(S.bounty() === 1070 && G.combat && G.combat.player && !G._arrest, 'Killing: +1000, a bounty over 100: the guard fights');

  // ---- 4. Theft by value; Pickpocket as the victim; creatures' victims ignored.
  reset(); S.state.pcBounty = 0; S.state.pcBountySuspended = true; S.state.crimeStamp = 0; for (const X of [Po, G]) { X._crimeStamp = 0; X._arrestBit = false; X._fightChange = 0; X._dispChange = 0; }
  G.rates = [0, 0, 0, 100]; S.commitCrime('Theft', { value: 250 });
  t.ok(S.bounty() === 250, 'Theft of 250: fCrimeStealing 1 x 250: ' + S.bounty());
  reset(); S.state.pcBounty = 0; S.state.crimeStamp = 0; for (const X of [Po, G]) { X._crimeStamp = 0; X._arrestBit = false; }
  t.ok(S.commitCrime('Theft', { value: 0 }).length === 0 && S.bounty() === 0, 'a theft of nothing is no crime');
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G]) { X._crimeStamp = 0; X._arrestBit = false; }
  const ratSeen = S.crimeSeen(Po, { type: 'Attack', stamp: 99, victim: Rt, value: 0 });
  t.ok(!ratSeen, 'a creature attacked, not of the witness\'s group: no business of the witness');
  // The witnesses are limited to fAlarmRadius.
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G]) { X._crimeStamp = 0; X._arrestBit = false; }
  cells[0].refs[5].pos = [300, 4000, 0]; cells[0].refs[3].pos = [0, 4500, 0]; S.moved.clear();
  const far = S.commitCrime('Attack', { victim: tb });
  t.ok(!far.includes('porter') && !far.includes('guard_g'), 'the porter and the guard are past fAlarmRadius (2000): not witnesses (the rat sees it, the victim reacts): ' + far);

  // Nobody sees the player (the rat too is far): an Attack is still the victim's to react to (0x556f40 lists its planner), a
  // Killing needs a witness the radius found, and the dying victim is not one.
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, B]) { X._crimeStamp = 0; X._arrestBit = false; X.rates = [0, 0, 0, 0]; }
  cells[0].refs[4].pos = [9000, 9000, 0]; S.moved.clear();
  t.ok(S.commitCrime('Attack', { victim: tb }).join() === 'duelist_b', 'unseen Attack: the victim alone reacts');
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, B]) { X._crimeStamp = 0; X._arrestBit = false; }
  t.ok(S.commitCrime('Killing', { victim: tb }).length === 0, 'unseen Killing: no witness, no crime');

  // A harmful spell (r75 3.1): who sees it and who hears of it are asked round the victim, not the player. The porter and the
  // guard stand by the victim, past the alarm's reach of the player; a blow there is the victim's alone.
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, B]) { X._crimeStamp = 0; X._arrestBit = false; X.rates = [0, 0, 0, 0]; }
  cells[0].refs[1].pos = [3000, 6000, 0]; cells[0].refs[5].pos = [3300, 6000, 0]; cells[0].refs[3].pos = [3000, 6400, 0]; S.moved.clear();
  t.ok(S.commitCrime('Attack', { victim: tb }).join() === 'duelist_b', 'a blow: judged round the player, no one near');
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, B]) { X._crimeStamp = 0; X._arrestBit = false; }
  // The squire, 3000 from the victim, is past fAlarmRadius's 2000 (r85 7).
  t.ok(S.commitCrime('Attack', { victim: tb, atVictim: true }).sort().join() === 'duelist_b,guard_g,porter', 'a spell: judged round its victim');
  // And the other way: those by the player do not count when the victim is far from them.
  reset(); S.state.crimeStamp = 0; for (const X of [Po, G, B]) { X._crimeStamp = 0; X._arrestBit = false; }
  cells[0].refs[5].pos = [300, -1800, 0]; cells[0].refs[3].pos = [0, -1700, 0]; cells[0].refs[2].pos = [9000, -9000, 0]; S.moved.clear();
  t.ok(S.commitCrime('Attack', { victim: tb, atVictim: true }).join() === 'duelist_b', 'a spell on someone far off: those by the player do not hear of it');
  // `struck` passes it on: a spell's hit with `spell`, a blow's without.
  { const real = S.commitCrime, got = []; S.commitCrime = (k, o) => { got.push([k, o.atVictim]); return []; };
    for (const sp of [true, undefined]) { reset(); S.struck(B, P, sp); }
    S.commitCrime = real; t.ok(JSON.stringify(got) === '[["Attack",true],["Attack",false]]', 'struck: ' + JSON.stringify(got)); }

  // The kill branch's gate (0x557840): the victim group's first living member at 0, 2 or none; 1 and 3 do not pass.
  reset(); S.state.pcBounty = 0; B.hp = 5; B.max = [100, 50, 200]; B.enemies = [{ player: true }];
  S.alertSet(tb, 1); S.hurt(B, 10, P, null);
  t.ok(B.dead && !((B._ev | 0) & 0x40), 'killed while its group is the aggressor\'s (1): no murder');
  B.dead = false; B.hp = 5; B._ev = 0; B._alert = null; B.enemies = [{ player: true }]; S.alertSet(tb, 3); S.hurt(B, 10, P, null);
  t.ok(B.dead && !((B._ev | 0) & 0x40), 'killed while marked (3): no murder');
  B.dead = false; B.hp = 5; B._ev = 0; B._alert = null; B.enemies = [{ player: true }]; S.alertSet(tb, 2); S.hurt(B, 10, P, null);
  t.ok(B.dead && ((B._ev | 0) & 0x40), 'killed in the crime state (2): a murder');

  // ---- isTargetAttackable (0x5588f0) for the arrest walk, and the save's flag word.
  reset(); cells[0].refs[3].pos = [0, -1700, 0]; S.moved.clear();
  t.ok(S.targetAttackable(G, P0), 'a guard can attack a player on dry land');
  R.water = { z: 400 };
  t.ok(W.swimming({ t: P0 }) && !S.targetAttackable(G, P0), 'a walker cannot attack a swimming target from afar');
  cells[0].refs[3].pos = [0, -1990, 0]; S.moved.clear();
  t.ok(S.targetAttackable(G, P0), 'within reach and in sight it can (the exe asks that first)');
  R.water = null; cells[0].refs[3].pos = [0, -1700, 0]; S.moved.clear();
  t.ok(S.targetAttackable(G, tp) && !S.targetAttackable(G, tg) && !S.targetAttackable(G, tb), 'a target is never itself, nor a dead one');
  t.ok(S.suspendedOf(0x400) && S.suspendedOf(0x1400) && !S.suspendedOf(0x800) && !S.suspendedOf(0), 'bit 0x400 of the player flag word is the bounty-suspended byte');
  t.ok(S.readSave({ save: [], pcflags: [[0x400]] }).pcFlags === 0x400 && S.readSave({ save: [] }).pcFlags === null, 'readSave carries the flag word when the engine sends it');
  // A Morrowind save's equipped items and place; nothing of them from a save that has none.
  const ess = S.readSave({ save: [], equipped: [['iron dagger'], ['common_shirt_01']], place: [['Balmora', 1, 2, 3, 0, 0, 1.5, -1]] });
  t.ok(JSON.stringify(ess.equipped) === '["iron dagger","common_shirt_01"]' && ess.place.cell === 'Balmora' && JSON.stringify(ess.place.pos) === '[1,2,3]' && ess.place.rot[2] === 1.5 && ess.place.interior === null, 'readSave: equipped and place');
  t.ok(S.readSave({ save: [], place: [['In', 0, 0, 0, 0, 0, 0, 1]] }).place.interior === true && S.readSave({ save: [] }).place === null && S.readSave({ save: [] }).equipped.length === 0, 'readSave: interior, or no place');
  // Worn: the weapon in hand, the arrows in the quiver with their count, an unknown id kept in the list only.
  const keepW = S.weapons; S.weapons = new Map([['iron dagger', { kind: 1 }], ['iron arrow', { kind: 12 }]]);
  const worn = S.wear({ items: new Map([['iron arrow', 40]]), fight: {} }, ['Iron Arrow', 'iron dagger', 'common_shirt_01']);
  t.ok(worn.fight.gear.weapon === 'iron dagger' && worn.fight.gear.ammo === 'iron arrow' && worn.fight.gear.ammoCount === 40 && worn.equipped.has('common_shirt_01'), 'wear: hand, quiver, the rest listed');
  S.weapons = keepW;

  // ---- the crime GMSTs from the load order (`game_settings`' `ai`): a setting it has replaces the exe's default, one it
  // lacks (null) keeps it; the AI's settings come the same way.
  const was = { crime: Object.assign({}, W.gs.crime), ai: Object.assign({}, W.gs.ai) };
  W.takeSettings({ ai: { fAlarmRadius: 2048, iCrimeAttack: 75, iDispKilling: -10, fFightStealing: 0, iCrimeThreshold: 500, iCrimeKilling: null } });
  t.ok(W.gs.crime.fAlarmRadius === 2048 && W.gs.crime.iCrimeAttack === 75 && W.gs.crime.iDispKilling === -10 && W.gs.crime.fFightStealing === 0, 'the load order\'s crime settings');
  t.ok(W.gs.crime.iCrimeKilling === 1000 && W.gs.crime.iFightAttack === 100, 'one it lacks keeps the exe\'s default');
  t.ok(W.gs.ai.iCrimeThreshold === 500, 'and the AI\'s');
  Object.assign(W.gs.crime, was.crime); Object.assign(W.gs.ai, was.ai);
};
