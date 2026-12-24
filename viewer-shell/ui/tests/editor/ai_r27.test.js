/* r27 (cs-ghidra/archive/r27.md) in the Preview's AI: the guard class and the known-werewolf Global feeding the fight
   score (4), Invisibility and Chameleon in the fight score and the greeting through the two player-status test
   switches (6), and Feather, Burden and current Strength in the burden (5). */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const store = new Map();
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('guard_b', 'n1', [100, 100, 0]), ref('rat', 'c1', [300, 0, 0]), ref('porter', 'n2', [0, 400, 0])] }];
  const cam = { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  // ---- 1. The fight score: Invisibility and Chameleon (cs-ghidra/archive/r27.md 6), before the guard rule.
  t.ok(near(W.fightScore(30, 100, null, true), 49.5), 'no status: unchanged');
  t.ok(W.fightScore(90, 100, null, true, { invisible: 1 }) === 0, 'an invisible target: 0');
  t.ok(near(W.fightScore(90, 100, null, true, { invisible: 0, chameleon: 74 }), 90 + 20 - 0.5), 'Chameleon 74 is not above 74');
  t.ok(W.fightScore(90, 100, null, true, { chameleon: 75 }) === 0, 'Chameleon 75: 0');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, werewolf: true, invisible: 1 }) === 0, 'before the guard rule: an invisible werewolf is not fought');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, werewolf: true, chameleon: 80 }) === 0, 'nor one in Chameleon');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, werewolf: true, fighting: true, chameleon: 50 }) === 100, 'a low Chameleon does not hide it (a werewolf in combat)');

  // ---- 2. The player-status switches: kept, clamped.
  t.ok(W.playerInvisible === false && W.playerChameleon === 0 && !W.playerUnseen(), 'off by default');
  W.setPlayerInvisible(true);
  t.ok(store.get('wg.aiPlayerInvisible') === '1' && W.playerInvisible && W.playerUnseen(), 'Invisibility is kept');
  W.setPlayerInvisible(false);
  W.setPlayerChameleon(74); t.ok(!W.playerUnseen() && store.get('wg.aiPlayerChameleon') === '74', 'Chameleon 74: seen');
  W.setPlayerChameleon(75); t.ok(W.playerUnseen(), 'Chameleon 75: unseen');
  W.setPlayerChameleon(900); t.ok(W.playerChameleon === 100, 'a percent: clamped to 100');
  W.setPlayerChameleon(-5); t.ok(W.playerChameleon === 0, 'and to 0');
  W.setPlayerChameleon('x'); t.ok(W.playerChameleon === 0, 'a non-number is 0');
  W._pInvis = W._pCham = null; store.set('wg.aiPlayerInvisible', '1'); store.set('wg.aiPlayerChameleon', '80');
  t.ok(W.playerInvisible && W.playerChameleon === 80, 'read back from storage');
  W.setPlayerInvisible(false); W.setPlayerChameleon(0);

  // ---- 3. What the engine feeds: the guard class, the abilities' constant effects (the scene's tables).
  const got = S.readScene(ctx.unpackTables(sceneTables({ actors: {
    guard_b: { tag: 'NPC_', items: [], stats: [100, 100, 100, 5, 40, 40, 30, 0, 50, 30], guard: true, consts: [12, 40, 20] },
    porter: { tag: 'NPC_', items: [['sack', 10]], stats: [100, 100, 100, 5, 40, 40, 30, 0, 50, 30] },
    rat: { tag: 'CREA', items: [], stats: [10, 0, 10, 1, 10, 10, 5, 5, 40, -1] },
  }, itemWeights: { sack: 10 } })));
  t.ok(got.actors.guard_b.guard === true && got.actors.porter.guard === undefined, 'guard rides by row');
  t.ok(JSON.stringify(got.actors.guard_b.consts) === '[12,40,20,0]' && got.actors.porter.consts === undefined, 'constant effects ride by row');
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, x] of Object.entries(got.itemWeights)) S.itemWeights.set(id, x);
  const G = S.actorOf({ key: 'n1', id: 'guard_b' }, true);
  t.ok(G.guard === true && G.move.burdenMod === -28 && G.move.strengthMod === 20, 'the actor has the guard flag, Burden less Feather and the change to Strength');
  t.ok(S.actorOf({ key: 'n2', id: 'porter' }, true).guard === false && S.actorOf({ key: 'n2', id: 'porter' }, true).move.burdenMod === 0, 'others have none');

  // ---- 3b. AddSpell / RemoveSpell on an ability at run time: its Burden, Feather and Strength join or leave the sums.
  const got2 = S.readScene(ctx.unpackTables(sceneTables({ actors: {
    ox: { tag: 'CREA', items: [], stats: [10, 0, 10, 1, 40, 10, 5, 5, 40, -1], consts: [12, 0, 0], abils: ['weight_a'] },
  }, abilityConsts: { weight_a: [12, 0, 0], feather_a: [0, 30, 0], str_a: [0, 0, 25] } })));
  t.ok(got2.abilityConsts.feather_a.join() === '0,30,0,0' && got2.actors.ox.abils.join() === 'weight_a', 'abilities ride by row and by id');
  S.actorDefs.set('ox', got2.actors.ox); for (const [k, c] of Object.entries(got2.abilityConsts)) S.abilityConsts.set(k, c);
  const O = S.actorOf({ key: 'o1', id: 'ox' }, true);
  t.ok(O.move.burdenMod === 12 && O.move.strengthMod === 0, 'a creature starts with its own ability');
  S.abilityChange(O, 'feather_a', true); t.ok(O.move.burdenMod === -18, 'AddSpell of a Feather ability: -30');
  S.abilityChange(O, 'feather_a', true); t.ok(O.move.burdenMod === -18, 'added again: counted once');
  S.abilityChange(O, 'str_a', true); t.ok(O.move.strengthMod === 25, 'a Strength ability');
  S.abilityChange(O, 'weight_a', true); t.ok(O.move.burdenMod === -18, 'one its record has: not counted twice');
  S.abilityChange(O, 'weight_a', false); t.ok(O.move.burdenMod === -30, 'RemoveSpell of the record ability takes it away');
  S.abilityChange(O, 'feather_a', false); S.abilityChange(O, 'str_a', false); S.abilityChange(O, 'feather_a', false);
  t.ok(O.move.burdenMod === 0 && O.move.strengthMod === 0, 'removed: back to none, and removing twice takes nothing more');
  S.abilityChange(O, 'fire_bolt', true); t.ok(O.move.burdenMod === 0 && !O.abil.has('fire_bolt'), 'a spell that is not an ability (not in the table) changes nothing');
  t.ok(W.encumbrance({ strength: 40, strengthMod: 25, burden: 10, burdenMod: -30 }).burden === 0, 'burden floors at 0');

  // ---- 3c. Cast and ExplodeSpell: Burden, Feather and Strength Fortify / Drain for the spell's duration (cs-ghidra/archive/r27.md 5).
  const got3 = S.readScene(ctx.unpackTables(sceneTables({ actors: {
    porter: { tag: 'NPC_', items: [['sack', 10]], stats: [100, 100, 100, 5, 40, 40, 30, 0, 50, 30] },
  }, itemWeights: { sack: 1 }, spellEffects: {
    sap: { others: 1, list: [[7, 40, 50, 60, 2], [17, 15, 20, 30, 1]] },
    lift: { others: 0, list: [[8, 25, 30, 10, 0]] },
    might: { others: 0, list: [[79, 30, 30, 20, 0]] },
  } })));
  t.ok(got3.spellEffects.sap.others === 1 && got3.spellEffects.sap.list.length === 2 && got3.spellEffects.sap.list[1].join() === '17,15,20,30,1,0', 'a spell\'s effects ride by id, with duration, range and area');
  S.actorDefs.set('porter', got3.actors.porter); for (const [k, v] of Object.entries(got3.spellEffects)) S.spellEffects.set(k, v);
  S.rng = () => 0;   // the low end of every roll, until a test below fixes another
  const logged = []; S.say = (s, kind, text) => logged.push(text);
  const cast = (fn, spell, target, self) => {
    const e = S.parse('begin x\n' + (target ? fn + ' "' + spell + '", "' + target + '"' : fn + ' "' + spell + '"') + '\nend');
    const st = e.body ? e.body[0] : (e.stmts || e.list || [])[0];
    S.call(st, { run: { script: 'x' }, self });
  };
  const porter = { key: 'n2', id: 'porter' };
  const N3 = S.actorOf(porter, true), P3 = S.actorOf({ player: true }, true);
  // Apply: Cast on a Target-range effect lands on the target (the named one), not the caster.
  cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 40 && N3.move.strengthMod === -15 && P3.move.burdenMod === 0, 'Cast: Burden 40 and Drain Strength 15 (low end) on the target only: ' + N3.move.burdenMod + '/' + N3.move.strengthMod);
  t.ok(logged.some(l => /Burden 40, Drain Strength 15 for 60 s; its other effects are not worked out/.test(l)), 'logged what was applied, and that the rest is not worked out: ' + logged.join(' | '));
  t.ok((N3.enemies || []).some(e => e.player), 'the player\'s harmful spell is a hit: the porter, no ally of the player, turns on it (cs-ghidra/archive/r40_combat.md 4.3)');
  // Recast restarts the duration, not added twice.
  S.spellsFrame(50); cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 40 && N3.fx.get('sap|player').left === 60, 'recast: the duration restarts, the sums are not doubled');
  t.ok(logged[logged.length - 1].includes('restarted'), 'and the log says so');
  // Expire: a frame past the end takes it off (the shorter effect does not end the spell early: the spell lasts its longest).
  S.spellsFrame(59); t.ok(N3.move.burdenMod === 40, 'still in force at 59 s');
  S.spellsFrame(2); t.ok(N3.move.burdenMod === 0 && N3.move.strengthMod === 0 && N3.fx.size === 0, 'off after 60 s');
  t.ok(W.encumbrance(N3.move).capacity === 200, 'capacity back to 5 x 40');
  // Strength change moves capacity while it lasts.
  cast('Cast', 'might', 'player', porter); t.ok(W.encumbrance(N3.move).capacity === 350, 'Fortify Strength 30: capacity 5 x 70');
  S.spellsFrame(21); t.ok(W.encumbrance(N3.move).capacity === 200, 'and 200 once it ends');
  // Self range lands on the caster, not the named target: `lift` (Feather 25, Self) cast by the porter on the player.
  cast('Cast', 'lift', 'player', porter);
  t.ok(P3.move.burdenMod === 0 && N3.move.burdenMod === -25, 'Cast: a Self effect is on the caster (the script\'s object), not the target');
  S.spellsFrame(11); t.ok(N3.move.burdenMod === 0, 'and comes off');
  // Touch and Target on the named target, the porter's own `sap` cast on the player; ExplodeSpell: all on the caster.
  cast('Cast', 'sap', 'player', porter);
  t.ok(P3.move.burdenMod === 40 && P3.move.strengthMod === -15 && N3.move.burdenMod === 0, 'Cast: Touch and Target on the named target');
  S.spellsFrame(61); S.spellsFrame(0.1);
  cast('ExplodeSpell', 'sap', null, porter);
  t.ok(N3.move.burdenMod === 40 && N3.move.strengthMod === -15 && P3.move.burdenMod === 0, 'ExplodeSpell: on the caster');
  S.spellsFrame(61); S.spellsFrame(0.1);
  t.ok(N3.move.burdenMod === 0 && P3.move.burdenMod === 0 && N3.move.strengthMod === 0, 'everything off when the durations end');
  // A global script (no reference) casts nothing, and says so.
  logged.length = 0; cast('Cast', 'sap', 'porter', null); cast('ExplodeSpell', 'sap', null, null);
  t.ok(N3.move.burdenMod === 0 && logged.length === 2 && /global script has no reference/.test(logged[0]), 'a global script: nothing cast, logged: ' + logged.join(' | '));
  // Magnitude: the unpatched game's roll, min + trunc(rand / 32767 x (max - min)) with rand in 0..32767 (cs-ghidra/archive/r33.md): the top
  // value only on the top draw; a fixed RNG picks it, and it is undone as rolled.
  S.rng = () => 0.999; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 49 && N3.move.strengthMod === -19, 'just under the top draw: Burden 49, Drain Strength 19, not the top');
  S.spellsFrame(61); S.spellsFrame(0.1);
  S.rng = () => 0.999999; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 50 && N3.move.strengthMod === -20, 'the top draw: Burden 50, Drain Strength 20');
  S.rng = () => 0.5; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 45 && N3.fx.size === 1, 'recast from the same caster: replaced, magnitude rolled again (40 + trunc(16384 / 32767 x 10) = 45), not added');
  S.spellsFrame(61); S.spellsFrame(0.1);
  t.ok(N3.move.burdenMod === 0 && N3.move.strengthMod === 0, 'undone with the rolled value');
  // Another caster's same spell adds a second instance; each expires on its own.
  S.rng = () => 0; cast('Cast', 'sap', 'porter', P3.t); S.spellsFrame(10); cast('Cast', 'sap', 'porter', porter);
  t.ok(N3.move.burdenMod === 80 && N3.fx.size === 2, 'a different caster: both run and add');
  S.spellsFrame(51); t.ok(N3.move.burdenMod === 40 && N3.fx.size === 1, 'the older one ends first');
  S.spellsFrame(10); t.ok(N3.move.burdenMod === 0 && N3.fx.size === 0, 'then the other');
  t.ok(S.rng === S.rng && typeof S.rng === 'function', 'the RNG is a property a test can set');
  // Another spell (not in the table): still not worked out; no sums change.
  logged.length = 0; cast('Cast', 'fire_bolt', 'porter', P3.t);
  t.ok(logged[0].includes('its effects are not worked out') && N3.move.burdenMod === 0, 'a spell with none of these effects: not worked out');
  // Area (cs-ghidra/archive/r30.md 3): a Target effect with area 10 reaches every other living actor within 10 x 22.1 = 221 units of the one
  // it hit, never the caster; a Self effect has none. Two guars a script placed, 200 and 300 units from the porter (at 0, 400, 0).
  S.actorDefs.set('guar', { tag: 'CREA', items: [], stats: [50, 0, 50, 3, 40, 40, 30, 0, 50, -1] });
  S.spellEffects.set('gust', { others: 0, list: [[7, 10, 10, 30, 2, 10], [8, 5, 5, 30, 0, 10]] });
  S.placed.push({ id: 'Guar', key: 'scr:g1', pos: [0, 600, 0], rot: [0, 0, 0] }, { id: 'Guar', key: 'scr:g2', pos: [0, 700, 0], rot: [0, 0, 0] });
  const G1 = S.actorOf({ key: 'scr:g1', id: 'guar', ref: S.placed[S.placed.length - 2] }, true), G2 = S.actorOf({ key: 'scr:g2', id: 'guar', ref: S.placed[S.placed.length - 1] }, true);
  logged.length = 0;   cast('Cast', 'gust', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 10 && G1.move.burdenMod === 10 && G2.move.burdenMod === 0, 'Burden 10 on the porter and the guar 200 away, not the one 300 away: ' + [N3.move.burdenMod, G1.move.burdenMod, G2.move.burdenMod]);
  t.ok(P3.move.burdenMod === -5, 'the Self Feather on the caster only (no area for Self), the caster outside the Burden area: ' + P3.move.burdenMod);
  t.ok(/guar: Burden 10/.test(logged[0]), 'the log names each actor the area reached: ' + logged[0]);
  S.spellsFrame(31); S.spellsFrame(0.1);
  t.ok(N3.move.burdenMod === 0 && G1.move.burdenMod === 0 && P3.move.burdenMod === 0 && !G1.fx.size, 'all of it comes off at the end');
  // The caster is never in its own area, even standing in it: the near guar casts on the porter.
  cast('Cast', 'gust', 'porter', G1.t);
  t.ok(N3.move.burdenMod === 10 && G1.move.burdenMod === -5 && G2.move.burdenMod === 0 && P3.move.burdenMod === 0, 'the caster (the near guar) gets only its Self Feather, not the Burden its area covers: ' + [N3.move.burdenMod, G1.move.burdenMod]);
  S.spellsFrame(31); S.spellsFrame(0.1);
  // A disabled actor and a dead one are not reached.
  S.disabled.add('scr:g1'); cast('Cast', 'gust', 'porter', P3.t);
  t.ok(G1.move.burdenMod === 0, 'a disabled actor: not reached');
  S.spellsFrame(31); S.spellsFrame(0.1); S.disabled.delete('scr:g1');
  G1.dead = true; cast('Cast', 'gust', 'porter', P3.t);
  t.ok(G1.move.burdenMod === 0, 'a dead one: not reached');
  S.spellsFrame(31); S.spellsFrame(0.1); G1.dead = false;
  S.placed.splice(S.placed.length - 2, 2); S.actors.delete('scr:g1'); S.actors.delete('scr:g2');
  // Resistance (cs-ghidra/archive/r31.md): Burden and Drain Strength are resisted by the target's Resist Magicka less Weakness to Magicka;
  // Feather and Fortify Strength never. A weakness makes them stronger; 100 or more: resisted, nothing lands.
  S.rng = () => 0;
  N3.move.resistMagicka = 50; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 20 && N3.move.strengthMod === -7.5, 'Resist Magicka 50: Burden 40 -> 20, Drain Strength 15 -> 7.5: ' + [N3.move.burdenMod, N3.move.strengthMod]);
  t.ok(/Burden 20 \(40, 50% resisted\)/.test(logged[logged.length - 1]), 'the log gives the rolled value and the share resisted: ' + logged[logged.length - 1]);
  S.spellsFrame(61); S.spellsFrame(0.1);
  t.ok(N3.move.burdenMod === 0 && N3.move.strengthMod === 0, 'undone with what landed');
  cast('Cast', 'lift', 'player', porter); cast('Cast', 'might', 'player', porter);
  t.ok(N3.move.burdenMod === -25 && N3.move.strengthMod === 30, 'Feather and Fortify Strength: not resisted');
  S.spellsFrame(21); S.spellsFrame(0.1);
  N3.move.resistMagicka = -50; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 60, 'Weakness to Magicka 50 (resist -50): Burden 40 -> 60');
  S.spellsFrame(61); S.spellsFrame(0.1);
  N3.move.resistMagicka = 120; logged.length = 0; cast('Cast', 'sap', 'porter', P3.t);
  t.ok(N3.move.burdenMod === 0 && N3.move.strengthMod === 0 && !(N3.fx && N3.fx.size), 'Resist Magicka 120 (capped at 100): nothing lands, nothing in force');
  t.ok(/Burden resisted, Drain Strength resisted/.test(logged[0]) && !/ for /.test(logged[0]), 'logged as resisted: ' + logged[0]);
  N3.move.resistMagicka = 0;
  // From the record: an ability's and a worn enchantment's Resist Magicka (`consts`' fourth) and AddSpell / RemoveSpell.
  const got4 = S.readScene(ctx.unpackTables(sceneTables({ actors: { breton: { tag: 'NPC_', items: [], stats: [100, 100, 100], consts: [0, 0, 0, 50] } },
    abilityConsts: { magic_skin: [0, 0, 0, 25] } })));
  t.ok(got4.actors.breton.consts[3] === 50 && got4.abilityConsts.magic_skin[3] === 25, 'Resist Magicka rides in both tables');
  S.actorDefs.set('breton', got4.actors.breton); S.abilityConsts.set('magic_skin', got4.abilityConsts.magic_skin);
  const B4 = S.actorOf({ key: 'n9', id: 'breton' }, true);
  t.ok(B4.move.resistMagicka === 50, 'an actor starts with its record\'s Resist Magicka');
  S.abilityChange(B4, 'magic_skin', true); t.ok(B4.move.resistMagicka === 75, 'AddSpell adds an ability\'s');
  S.abilityChange(B4, 'magic_skin', false); t.ok(B4.move.resistMagicka === 50, 'RemoveSpell takes it off');

  // The fights the casts above started (the player's `sap` on the porter, the porter's on the player) are over.
  for (const X of S.actors.values()) S.combatEnd(X);
  { const PP = S.actorOf({ player: true }, true); if (PP) PP.enemies = []; }
  // ---- 4. fightExtras and a fight start by proximity: the guard against a known werewolf.
  G.tag = 'NPC_'; G.rates = [0, 0, 0, 0];     // Fight 0: only the guard rule can make it fight
  W.setFightNear(true);
  const P = () => S.state.globals;
  t.ok(!W.startsFight(G, 141), 'a guard with Fight 0 and no werewolf: no fight');
  P().set('pcknownwerewolf', { name: 'PCKnownWerewolf', kind: 's', v: 1 });
  const x = W.fightExtras(G);
  t.ok(x.guard === true && x.werewolf === true && !x.invisible && !x.chameleon, 'extras: guard and the known-werewolf Global ' + JSON.stringify(x));
  t.ok(W.startsFight(G, 141), 'a guard fights a known werewolf at once (100)');
  const N = S.actorOf({ key: 'n2', id: 'porter' }, true);
  N.tag = 'NPC_'; N.rates = [0, 60, 0, 0];     // 60 + 20 - 0.7: not a guard, but the werewolf mod adds 100
  t.ok(W.startsFight(N, 141) && !W.fightExtras(N).guard, 'any NPC takes iWereWolfFightMod against a known werewolf');
  P().get('pcknownwerewolf').v = 0;
  t.ok(!W.fightExtras(G).werewolf && !W.startsFight(G, 141) && !W.startsFight(N, 141), 'the Global back at 0: no werewolf, no fight');
  P().get('pcknownwerewolf').v = 1;
  // Invisibility and Chameleon: no fight on sight; 74 does not hide.
  W.setPlayerInvisible(true);
  t.ok(!W.startsFight(G, 141) && !W.startsFight(N, 141), 'an invisible player is not fought');
  W.setPlayerInvisible(false); W.setPlayerChameleon(75);
  t.ok(!W.startsFight(G, 141), 'Chameleon 75: not fought');
  W.setPlayerChameleon(74);
  t.ok(W.startsFight(G, 141), 'Chameleon 74: fought');
  W.setPlayerChameleon(0);
  P().get('pcknownwerewolf').v = 0;

  // ---- 5. The guard rule against a creature (cs-ghidra/archive/r42_fight.md 1.3 rule 4, which replaced r27/r16's "its enemy an NPC"): the
  // creature in combat, its group's alert state 1 (it struck first) and a group of one.
  const R = S.actorOf({ key: 'c1', id: 'rat' }, true);
  R.tag = 'CREA';
  t.ok(!W.fightExtras(G, R).aggressor && !W.fightExtras(G, R).fighting, 'a creature with no enemy and no alert state: neither');
  R.combat = { key: 'n2', id: 'porter' }; R.enemies = [R.combat];
  t.ok(W.fightExtras(G, R).fighting === true && !W.fightExtras(G, R).aggressor, 'fighting, but it did not strike first: not an aggressor');
  t.ok(W.fightScore(0, 5000, null, true, W.fightExtras(G, R)) < 100, 'so no 100');
  S.alertSet(R.t, 1);
  t.ok(W.fightExtras(G, R).aggressor === true, 'alert state 1 and alone: an aggressor');
  t.ok(W.fightScore(0, 5000, null, true, W.fightExtras(G, R)) === 100, 'so the guard scores 100 against it');
  R.combat = null; R.enemies = [];
  t.ok(W.fightScore(0, 5000, null, true, W.fightExtras(G, R)) < 100, 'no longer in combat: the rule does not fire');
  t.ok(W.fightScore(0, 5000, null, true, W.fightExtras(N, R)) < 100, 'a plain NPC does not');
  R.combat = null;

  // ---- 6. The greeting stops for an unseen player.
  const said = []; S.say = (...a) => said.push(a.join('|'));
  W.onHello = () => {};
  N.rates = [50, 0, 0, 0]; N.ai = null; N._greet = null;      // reach 500; the player is 400 away
  t.ok(W.greet(N, 0.1) && said.length === 1, 'seen: it greets');
  for (let i = 0; i < 40; i++) W.greet(N, 0.1);
  N._greet = null; said.length = 0;
  W.setPlayerInvisible(true);
  t.ok(!W.greet(N, 0.1) && !said.length, 'an invisible player is not greeted');
  W.setPlayerInvisible(false); W.setPlayerChameleon(75);
  t.ok(!W.greet(N, 0.1) && !said.length, 'Chameleon 75: not greeted');
  W.setPlayerChameleon(74);
  t.ok(W.greet(N, 0.1) && said.length === 1, 'Chameleon 74: greeted');
  W.setPlayerChameleon(75);
  t.ok(!W.greet(N, 0.1) && N._greet.left === 0, 'a greeting under way ends when the player turns unseen');
  W.setPlayerChameleon(0);

  // ---- 7. Burden, Feather and current Strength in the capacity (cs-ghidra/archive/r27.md 5).
  const mv = o => Object.assign({ speed: 50, athletics: 50, strength: 40, items: new Map([['a', 10]]), itemWeight: () => 10 }, o);   // burden 100, capacity 200
  let e = W.encumbrance(mv({}));
  t.ok(e.burden === 100 && e.capacity === 200 && !e.stopped, 'baseline');
  e = W.encumbrance(mv({ burdenMod: 80 }));
  t.ok(e.burden === 180 && !e.stopped, 'Burden adds its magnitude');
  e = W.encumbrance(mv({ burdenMod: 101 }));
  t.ok(e.burden === 201 && e.stopped, 'past the capacity it stops');
  e = W.encumbrance(mv({ burdenMod: -30 }));
  t.ok(e.burden === 70, 'Feather takes its magnitude off');
  e = W.encumbrance(mv({ burdenMod: -500 }));
  t.ok(e.burden === 0 && e.known && !e.stopped, 'never below 0');
  e = W.encumbrance(mv({ strengthMod: -20 }));
  t.ok(e.capacity === 100 && !e.stopped, 'drained Strength: capacity by the current one (20 x 5)... 100 is not over 100');
  e = W.encumbrance(mv({ strengthMod: -21 }));
  t.ok(e.capacity === 95 && e.stopped, 'and one point more and it is over');
  e = W.encumbrance(mv({ strengthMod: 20, items: new Map([['a', 14]]) }));
  t.ok(e.capacity === 300 && e.burden === 140 && !e.stopped, 'Fortify Strength raises it');
  e = W.encumbrance(mv({ strengthMod: -100 }));
  t.ok(e.capacity === 0 && e.known && e.stopped, 'Strength drained to 0: it carries nothing');
  e = W.encumbrance(mv({ strengthMod: -100, items: new Map() }));
  t.ok(e.known && !e.stopped && W.speeds({ move: mv({ strengthMod: -100, items: new Map() }) }).walk > 1, 'with nothing carried it still moves, with no divide by 0');
  e = W.encumbrance({ strengthMod: 30, burdenMod: 5 });
  t.ok(!e.known && e.capacity === 0, 'no Strength or items known: the modifiers do not make it known');
  t.ok(W.speeds({ move: mv({ burdenMod: 100 }) }).walk < W.speeds({ move: mv({}) }).walk, 'a heavier burden slows the walk');
  t.ok(W.speeds({ move: mv({ strengthMod: -30 }) }).walk < W.speeds({ move: mv({}) }).walk, 'so does a drained Strength (the burden is the larger share of the capacity)');
  // The actor from the scene: its Strength 40 + 20 = 60 (capacity 300), burden 0 + (12 - 40) floored at 0.
  const e2 = W.encumbrance(G.move);
  t.ok(e2.capacity === 300 && e2.burden === 0, 'the guard: Strength 60 and Feather over its pack ' + JSON.stringify(e2));
};
