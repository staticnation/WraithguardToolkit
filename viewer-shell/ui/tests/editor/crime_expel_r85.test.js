/* r85 (cs-ghidra/archive/r85_data_rows.md 1, 7) and r114 1 (the faction of a Pickpocket, Theft or Trespass): a crime reported by a witness with Alarm 100 expels the player from the
   victim's faction, when joined and not expelled, before the bounty and with or without one; fAlarmRadius's fallback is the
   masters' 2000. (The setup is crime_r48.test.js's.) */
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
    actor_faction: [[1, 'Mages Guild'], [5, 'Hlaalu']],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  const tk = i => ({ key: cells[0].refs[i].key, id: cells[0].refs[i].id, ref: cells[0].refs[i] });
  const ta = tk(0), tb = tk(1), ts = tk(2), tg = tk(3), tr = tk(4), tp = tk(5);
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), Q = S.actorOf(ts, true), G = S.actorOf(tg, true), Rt = S.actorOf(tr, true), Po = S.actorOf(tp, true);
  const P = S.actorOf({ player: true }, true);
  const reset = () => { for (const X of S.actors.values()) { X.enemies = []; X.combat = null; X._fleeing = false; X._hunted = false; X._avoid = false; X._arrest = false; X._idleFlag = false; X._alert = null; X._cb = null; X._pulse = null; } logged.length = 0; };
  const P0 = { player: true };
  cells[0].refs[5].pos = [300, -1800, 0]; cells[0].refs[3].pos = [0, -1700, 0]; cells[0].refs[1].pos = [3000, 3000, 0]; cells[0].refs[2].pos = [6000, 6000, 0]; cells[0].refs[0].pos = [6000, 0, 0]; S.moved.clear();
  R.cam.ty = -2000;
  const PF = S.playerFactions();
  const fresh = () => {
    reset(); S.state.pcBounty = 0; S.state.crimeStamp = 0;
    for (const X of [A, B, Q, G, Po, Rt]) { X.rates = [0, 0, 0, 0]; X.disp = 50; X._crimeStamp = 0; X._arrestBit = false; X._fightChange = 0; X._dispChange = 0; }
    G.rates = [0, 10, 0, 100]; Po.rates = [0, 10, 0, 40];
  };
  const join = (...fs) => { PF.factions.clear(); PF.facOut.clear(); for (const f of fs) PF.factions.set(f, 0); };
  let stamp = 100;
  const evOf = (type, victim, faction) => ({ type, stamp: ++stamp, victim, value: 0, faction });

  // ---- The engine's actor_faction reaches the actor, lower case; a script on it with no faction named means its own.
  t.ok(B.faction === 'mages guild' && Po.faction === 'hlaalu' && G.faction === '' && Rt.faction === '', 'actor_faction: an NPC\'s own faction, none for the rest');
  t.ok(S.factionOf('', tb) === 'mages guild', 'factionOf: a script on the NPC with no faction named means its own');

  // ---- 1. An Attack on a Mages Guild member, the player a member: the Alarm 100 witness expels before the bounty.
  fresh(); join('mages guild');
  S.commitCrime('Attack', { victim: tb });
  t.ok(PF.facOut.has('mages guild') && PF.factions.has('mages guild'), 'expelled from the victim\'s faction, the rank kept (PCExpell\'s own)');
  t.ok(S.bounty() === 40, 'and the bounty still reported: ' + S.bounty());
  const iExp = logged.findIndex(l => /pcexpell mages guild/.test(l)), iBounty = logged.findIndex(l => /bounty is 40/.test(l));
  t.ok(iExp >= 0 && iBounty > iExp, 'the expulsion comes before the bounty: ' + JSON.stringify(logged));

  // ---- 2. Already expelled: nothing more; not a member: nothing; Alarm under 100 only: nothing.
  fresh(); join('mages guild'); PF.facOut.add('mages guild');
  S.crimeSeen(G, evOf('Attack', B, 'mages guild'));
  t.ok(!logged.some(l => /pcexpell/.test(l)) && S.bounty() === 40, 'already expelled: not again, the bounty as before');
  fresh(); join('hlaalu');
  S.crimeSeen(G, evOf('Attack', B, 'mages guild'));
  t.ok(!PF.facOut.size && S.bounty() === 40, 'the player not of the victim\'s faction: no one is expelled');
  fresh(); join('mages guild');
  S.crimeSeen(Po, evOf('Attack', B, 'mages guild'));
  t.ok(!PF.facOut.size && S.bounty() === 0, 'a witness under Alarm 100 reports nothing and expels no one');

  // ---- 3. The first Alarm 100 witness only, once a crime; a Killing too.
  fresh(); join('mages guild');
  const ev = evOf('Killing', B, 'mages guild');
  S.crimeSeen(G, ev); PF.facOut.clear(); S.crimeSeen(Q, ev);
  t.ok(!PF.facOut.size && S.bounty() === 1000, 'one report a crime: a second witness neither expels nor adds');
  fresh(); join('mages guild');
  S.commitCrime('Killing', { victim: tb });
  t.ok(PF.facOut.has('mages guild') && S.bounty() === 1000, 'a Killing expels from the victim\'s faction too');

  // ---- 4. The event's faction (r114 1): an NPC victim's for an Attack, a Killing or a Pickpocket (0x5b7330); the owner's for a
  // Theft or Trespass (a faction's thing: the faction; an NPC's: that NPC's own faction); none for a creature.
  fresh(); join('hlaalu');
  S.commitCrime('Pickpocket', { victim: tp, known: true });
  t.ok(PF.facOut.has('hlaalu'), 'a Pickpocket of a Hlaalu member expels from Hlaalu');
  fresh(); join('mages guild');
  S.commitCrime('Theft', { value: 50, owner: 'duelist_b', known: true });
  t.ok(PF.facOut.has('mages guild'), 'a Theft of a Mages Guild member\'s thing expels from the Mages Guild (the owner NPC\'s own faction)');
  fresh(); join('hlaalu');
  S.commitCrime('Theft', { value: 50, faction: 'Hlaalu', known: true });
  t.ok(PF.facOut.has('hlaalu'), 'a Theft of a faction\'s thing expels from that faction');
  fresh(); join('hlaalu');
  S.commitCrime('Theft', { value: 50, owner: 'guard_g', known: true });
  t.ok(!PF.facOut.size, 'an owner NPC of no faction gives none');
  fresh(); join('hlaalu');
  S.commitCrime('Theft', { value: 50, owner: '', victim: tp, known: true });
  t.ok(PF.facOut.has('hlaalu'), 'from a person\'s pockets with no owner: the person\'s own faction');
  fresh(); join('mages guild');
  S.commitCrime('Trespass', { owner: 'duelist_b', known: true });
  t.ok(PF.facOut.has('mages guild'), 'a Trespass on a Mages Guild member\'s lock or bed expels from the Mages Guild');
  fresh(); join('hlaalu');
  S.commitCrime('Trespass', { faction: 'hlaalu', known: true });
  t.ok(PF.facOut.has('hlaalu') && S.bounty() === 5, 'a Trespass on a faction\'s lock: expelled, the bounty still filed: ' + S.bounty());
  t.ok(S.ownerFaction('player') === '' && S.ownerFaction('porter') === 'hlaalu' && S.ownerFaction('') === '', 'ownerFaction: the player and none give none, an NPC its own');
  // An owner NPC the scene has not read (its cell not loaded): its record is read first, then the crime goes with its faction.
  fresh(); join('mages guild');
  const keepE = ctx.Engine.bytes, keepU = ctx.unpackTables, asked = [];
  ctx.Engine.bytes = async (cmd, a) => { asked.push(cmd + ':' + a.ids.join()); return 'tb'; };
  ctx.unpackTables = () => ({ actors: [['away_mage', 'NPC_', 0]], actor_faction: [[0, 'Mages Guild']] });
  t.ok(S.ownerUnread('away_mage') && !S.ownerUnread('duelist_b') && !S.ownerUnread('player'), 'ownerUnread: an NPC not among the scene\'s actors only');
  await new Promise(r => S.withOwner('away_mage', () => { S.commitCrime('Theft', { value: 50, owner: 'away_mage', known: true }); r(); }));
  t.ok(asked.join() === 'scene_scripts:away_mage' && PF.facOut.has('mages guild'), 'a Theft of an unloaded NPC\'s thing reads its record and expels from its faction: ' + asked.join());
  ctx.Engine.bytes = keepE; if (keepU === undefined) delete ctx.unpackTables; else ctx.unpackTables = keepU; S.actorDefs.delete('away_mage');
  fresh(); join('mages guild'); Rt.faction = 'mages guild';
  S.crimeSeen(G, evOf('Attack', Rt, ''));
  t.ok(!PF.facOut.size, 'a creature victim gives no faction');
  Rt.faction = '';

  // ---- 5. A hidden werewolf: the bounty is held back, the expulsion is not (crimeWitnessed 0x5315be). Play's processCrimes
  // gate keeps a hidden werewolf's Attack and Killing from witnesses (r48), so the event is given here by hand (TODO.md).
  fresh(); join('mages guild');
  const keepW = { pw: W.playerWerewolf, known: W.playerKnownWerewolf };
  W.setPlayerWerewolf(true); W.playerKnownWerewolf = () => false;
  S.crimeSeen(G, evOf('Trespass', B, 'mages guild'));
  t.ok(PF.facOut.has('mages guild') && S.bounty() === 0, 'a hidden werewolf\'s crime: expelled, no bounty');
  W.setPlayerWerewolf(keepW.pw); W.playerKnownWerewolf = keepW.known;

  // ---- r86 4: GetDetected: no distance limit, 0 for a creature or dead subject, the player's sneak roll.
  {
    const gd = (who) => S.fn({ name: 'getdetected', args: [{ k: 'str', v: who }], ref: null }, { run: { script: 'x', locals: new Map() }, self: null });
    const keepLos = S.los, keepSn = W.sneakNoticed; S.los = () => true;
    W.sneakNoticed = () => false;
    t.ok(gd('player') === 0, 'the player unnoticed by every sneak roll: not detected');
    W.sneakNoticed = () => true;
    t.ok(gd('player') === 1, 'noticed: detected');
    t.ok(gd('rat') === 0, 'a creature subject: 0');
    const far = cells[0].refs[2].pos.slice(); cells[0].refs[2].pos = [60000, 0, 0]; S.moved.clear();
    t.ok(gd('squire') === 1, 'a subject far from everyone, in sight: detected (no 2000-unit limit)');
    cells[0].refs[2].pos = far; S.moved.clear();
    Q.dead = true; t.ok(gd('squire') === 0, 'a dead subject: 0'); Q.dead = false;
    S.los = keepLos; W.sneakNoticed = keepSn;
  }

  // ---- 6. fAlarmRadius with no setting in the load order is the masters' 2000.
  t.ok(W.gs.crime.fAlarmRadius === 2000, 'fAlarmRadius falls back to 2000: ' + W.gs.crime.fAlarmRadius);
  join();
};
