/* The MWScript runner against r43 section 5 and r10 sections 2 and 3 (cs-ghidra/archive/r43_script.md, cs-ghidra/archive/r10.md, cs-ghidra/archive/r40_combat.md):
   GetStartingPos / Angle after Position and SetPos; PlaySound3D in a global script; the 2048-unit start of a loop sound;
   the VP forms' pitch; GetLevel and SetLevel; the attribute, skill and effect-slot families (177 functions); GetEffect
   and GetSpellEffects on effects in force; the hit roll's effect slots, the Shield slot in the armor rating and the
   paralyzed target's damage; SetPos's axis named like a local. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
const tick = () => new Promise(r => setImmediate(r));

module.exports = async (t) => {
  const ref = (id, key, pos, rot) => ({ id, key, pos, rot: rot || [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('guard', 'g1', [0, 0, 0]), ref('guard', 'g2', [50, 0, 0]),
    ref('rat', 'r1', [100, 0, 0]), ref('auto', 'n1', [0, 100, 0]), ref('box', 'b1', [1, 2, 3], [0.1, 0.2, 0.5]), ref('far_lamp', 'l1', [3000, 0, 0])] }];
  // The audio graph the Preview's sounds go through, recorded.
  const made = [];
  const node = () => ({ connect(x) { return x; } });
  const ac = {
    createBufferSource() { const s = Object.assign(node(), { playbackRate: { value: 1 }, start() {}, stop() {} }); made.push(s); return s; },
    createGain() { return Object.assign(node(), { gain: { value: 1 } }); },
    createPanner() { return Object.assign(node(), { positionX: { value: 0 }, positionY: { value: 0 }, positionZ: { value: 0 } }); },
  };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: null },
    WgSound: { place: { on: true, fx: node() }, audio: () => ac, placeGraph() {}, playable: async () => ({ duration: 2 }) },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('92_wg_combat.js'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  S.rec = async id => ({ file: id + '.wav', gain: 1, min: 100, max: 2000 });
  const learn = (id, body) => S.learn(id, { id, text: 'begin ' + id + '\n' + body + '\nend' });
  const run = (id, self) => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); S.runOne(g, self || null); S.globalRun.delete(id); return g; };
  const L = (g, n) => g.locals.get(n).v;
  const said = (kind, re) => S.log.some(l => l.kind === kind && re.test(l.text));
  const near = (a, b) => Math.abs(a - b) < 1e-4;

  // The scene's tables as the program sends them (`readScene`).
  const attrs = [40, 41, 42, 43, 44, 45, 46, 47];
  const skills = Array.from({ length: 27 }, (_, i) => 10 + i);
  const got = S.readScene({
    actors: [['guard', 'NPC_', 1], ['rat', 'CREA', 1], ['auto', 'NPC_', 0], ['box', 'CONT', 0]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [0, 12], [0, 40], [0, 43], [0, 30], [0, 0], [0, 44], [0, 18],
      [1, 30], [1, 0], [1, 50], [1, 4], [1, 30], [1, 30], [1, 30], [1, 5], [1, 40], [1, -1]],
    actor_fight: [[0, 0, 0, 0, ...attrs, 0, 0, 0, 0, 0, 0], [1, 1, 0, 30, 30, 30, 30, 30, 30, 30, 30, 30, 1, 5, 2, 8, 3, 9]],
    actor_skills: [[0, ...skills]],
    actor_resists: [[0, 3, 75, 0], [1, 11, 10, 0]],
    actor_level: [[0, 12], [1, 4], [2, 7]],
    actor_cspells: [[0, 'Resist_Fire_75']],
    spell_fx: [['resist_fire_75', 1, 90, 0, 0], ['swamp_fever', 3, 40, 0, 0], ['shield_s', 0, 3, 0, 30], ['shield_s', 0, 14, 0, 0], ['a_power', 5, 42, 0, 60]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, x] of Object.entries(got.spellFx)) S.spellFx.set(id, x);
  t.ok(got.actors.auto.level === 7 && got.actors.guard.cspells[0] === 'resist_fire_75' && got.actors.rat.resist[11] === 10 && got.spellFx.shield_s.list.length === 2,
    'the level, the spells in force, every effect slot and every spell\'s effects ride to the page');
  const tk = k => ({ key: k, id: cells[0].refs.find(r => r.key === k).id, ref: cells[0].refs.find(r => r.key === k) });
  const guard = tk('g1'), guard2 = tk('g2'), rat = tk('r1'), auto = tk('n1'), box = tk('b1'), lamp = tk('l1');

  // ---- GetStartingPos / GetStartingAngle follow Position and SetPos (cs-ghidra/archive/r43_script.md 2: the stored placement).
  learn('sp', 'float x\nfloat y\nfloat z\nfloat az\nfloat ax\nSetPos x 100\nset x to GetStartingPos x\nset y to GetStartingPos y\n' +
    'Position 10 20 30 -90\nset z to GetStartingPos z\nset az to GetStartingAngle z\nset ax to GetStartingAngle x');
  const gsp = run('sp', box);
  t.ok(L(gsp, 'x') === 100 && L(gsp, 'y') === 2 && L(gsp, 'z') === 30, 'GetStartingPos: SetPos\'s and Position\'s place, not the record\'s: ' + [L(gsp, 'x'), L(gsp, 'y'), L(gsp, 'z')]);
  t.ok(near(L(gsp, 'az'), 270) && near(L(gsp, 'ax'), 0.1 * 180 / Math.PI), 'GetStartingAngle: Z -90 wrapped to 270, X as placed: ' + [L(gsp, 'az'), L(gsp, 'ax')]);
  learn('sp2', 'float x\nset x to GetStartingPos x');
  t.ok(L(run('sp2', guard), 'x') === 0, 'another reference keeps its own');
  // An actor's is where it is now (cs-ghidra/archive/r72_guesses_and_rows.md 11); an object moved about keeps its own.
  { const g0 = S.moved.get(guard.key), b0 = S.moved.get(box.key);
    S.moved.set(guard.key, Object.assign({}, g0, { pos: [77, 0, 0] })); S.moved.set(box.key, Object.assign({}, b0, { pos: [500, 0, 0] }));
    t.ok(L(run('sp2', guard), 'x') === 77 && L(run('sp2', box), 'x') === 10, 'an actor\'s follows it, a box\'s does not');
    if (g0) S.moved.set(guard.key, g0); else S.moved.delete(guard.key); if (b0) S.moved.set(box.key, b0); else S.moved.delete(box.key); }

  // ---- PlaySound3D in a global script: nothing (cs-ghidra/archive/r43_script.md 2); at a reference it plays.
  S.log = [];
  learn('p3', 'PlaySound3D "Fire"\nPlaySound3DVP "Fire" 0.5 1.0\nPlayLoopSound3D "Fire"');
  run('p3');
  t.ok(!said('do', /^PlaySound3D "Fire"$/) && said('do', /PlaySound3D in a global script: the game plays nothing/) && said('do', /PlayLoopSound3D in a global script/) && !S.loops.size,
    'a global script\'s 3D sounds: none, said once');
  run('p3', guard); await tick(); await tick(); await tick();
  t.ok(said('do', /^PlaySound3D "Fire"$/), 'at the guard: played');
  for (const k of [...S.loops.keys()]) S.loopStop(k);

  // ---- the VP forms' pitch (the volume operand ignored; the loop's honored).
  made.length = 0;
  learn('vp', 'PlaySoundVP "Fire" 0.2 1.5');
  run('vp'); await tick(); await tick();
  t.ok(made.length === 1 && made[0].playbackRate.value === 1.5, 'PlaySoundVP: pitch 1.5: ' + made.map(s => s.playbackRate.value));

  // ---- PlayLoopSound3D starts only within 2048 units of the player (the player at the origin here).
  made.length = 0;
  learn('lp', 'PlayLoopSound3DVP "Fire" 0.5 0.8');
  run('lp', lamp); await tick(); await tick();
  t.ok(!S.loops.size && said('do', /the player is 3000 units away; the game starts it within 2048/), 'a lamp 3000 away: no loop, said');
  run('lp', rat); await tick(); await tick(); await tick();
  t.ok(S.loops.has('r1|fire') && made.length === 1 && made[0].playbackRate.value === 0.8, 'a rat 100 away: the loop, pitch 0.8');
  for (const k of [...S.loops.keys()]) S.loopStop(k);

  // ---- GetLevel / SetLevel: the record's (an auto-calculated NPC's and a creature's too); SetLevel on the base.
  learn('lv', 'short n\nset n to GetLevel');
  t.ok(L(run('lv', guard), 'n') === 12 && L(run('lv', rat), 'n') === 4 && L(run('lv', auto), 'n') === 7 && L(run('lv', box), 'n') === 0, 'GetLevel: 12, 4, 7 (auto-calculated), 0 (a container)');
  t.ok(L(run('lv', { player: true }), 'n') === 1, 'the player without a save: 1');
  learn('slv', 'SetLevel 20');
  run('slv', guard);
  t.ok(L(run('lv', guard2), 'n') === 20, 'SetLevel 20 on one guard: every guard (the base record)');

  // ---- attributes (cs-ghidra/archive/r43_script.md 3): Get the current; Set base and current; Mod both, the base at least 0.
  const G = S.actorOf(guard, true);
  learn('at', 'float s\nfloat a\nfloat i\nset s to GetStrength\nset a to GetAgility\nset i to GetIntelligence');
  let g = run('at', guard);
  t.ok(L(g, 's') === 40 && L(g, 'a') === 43 && L(g, 'i') === 41, 'Get: the record\'s attributes');
  G.move.strengthMod = 10;
  t.ok(L(run('at', guard), 's') === 50, 'Strength with a Fortify of 10: the current 50');
  learn('at2', 'SetStrength 30\nModAgility -100\nModWillpower 3');
  run('at2', guard);
  g = run('at', guard);
  t.ok(L(g, 's') === 30 && L(g, 'a') === 0 && G.fight.sheet.attrs[0] === 20 && G.fight.sheet.attrs[2] === 45, 'SetStrength 30 (current 30 over the Fortify), ModAgility -100 floors at 0, ModWillpower +3: ' + G.fight.sheet.attrs);
  t.ok(got.actors.guard.fighter.attrs[0] === 40 && S.actorOf(guard2, true).fight.sheet.attrs[0] === 40, 'the record\'s numbers and the other guard untouched');
  t.ok(C.attr(G, 3) === 0 && G.fight.str === 20 && G.move.strength === 20, 'the fight and the walk read them: ' + [C.attr(G, 3), G.fight.str, G.move.strength]);

  // ---- skills: the NPC's 27; a creature has none here (0, said); Set and Mod.
  learn('sk', 'short lb\nshort bl\nshort hh\nset lb to GetLongBlade\nset bl to GetBlock\nset hh to GetHandToHand');
  g = run('sk', guard);
  t.ok(L(g, 'lb') === 15 && L(g, 'bl') === 10 && L(g, 'hh') === 36, 'Get: Long Blade 15, Block 10, Hand to Hand 36');
  learn('sk2', 'SetBlock 70\nModLongBlade 5\nModAthletics -50');
  run('sk2', guard);
  g = run('sk', guard);
  t.ok(L(g, 'bl') === 70 && L(g, 'lb') === 20 && G.fight.skills[0] === 70 && G.move.athletics === 0, 'SetBlock 70, ModLongBlade +5, Athletics floored at 0 (the walk\'s too)');
  S.log = [];
  t.ok(L(run('sk', rat), 'lb') === 0 && said('warn', /a creature: combat, magic and stealth only/), 'a creature\'s Long Blade: 0, said');

  // ---- effect slots: the constant effects' share plus the scripts'; an integer.
  learn('ef', 'short f\nshort c\nshort w\nset f to GetResistFire\nset c to GetChameleon\nset w to GetWaterWalking');
  g = run('ef', guard);
  t.ok(L(g, 'f') === 75 && L(g, 'c') === 0 && L(run('ef', rat), 'c') === 10, 'GetResistFire 75 (an ability), Chameleon 0; the rat\'s Chameleon 10');
  learn('ef2', 'SetResistFire 50\nModResistFire 10.4\nSetChameleon 30\nModWaterWalking 1');
  run('ef2', guard);
  g = run('ef', guard);
  t.ok(L(g, 'f') === 60 && L(g, 'c') === 30 && L(g, 'w') === 1 && C.resist(G, 3) === 60, 'SetResistFire 50, ModResistFire 10.4 (10): 60; Chameleon 30; Water Walking 1');
  G._rs = new Array(13).fill(0); G._rs[3] = 20;   // a Resist Fire 20 starting on it
  t.ok(L(run('ef', guard), 'f') === 80, 'an effect starting adds its own share on top: 80');
  G._rs[3] = 0;
  learn('ef3', 'short n\nSetStrength 99\nset n to GetResistFire');
  t.ok(L(run('ef3', box), 'n') === 0, 'a container: Set does nothing, Get answers 0');
  t.ok(S.FAMILY && Object.keys(S.FAMILY).length === 177 && S.EXPR.getinvisible === 0 && S.STMT.modhandtohand === 1 && S.STMT.setlevel === 1, '177 functions in the tables');

  // ---- GetEffect / GetSpellEffects: effects in force, any source (cs-ghidra/archive/r10.md 2, cs-ghidra/archive/r37.md 1).
  learn('ge', 'short f\nshort c\nshort sh\nshort sf\nshort sp\nset f to GetEffect sEffectResistFire\nset c to GetEffect sEffectChameleon\n' +
    'set sh to GetEffect sEffectShield\nset sf to GetSpellEffects "swamp_fever"\nset sp to GetSpellEffects "shield_s"');
  const R = () => { const x = run('ge', guard); return ['f', 'c', 'sh', 'sf', 'sp'].map(n => L(x, n)).join(''); };
  t.ok(R() === '10000', 'the race\'s ability in force from the start: Resist Fire 1, the rest 0: ' + R());
  learn('add', 'AddSpell "swamp_fever"\nAddSpell "shield_s"');
  run('add', guard);
  t.ok(R() === '11010' && S.actorOf(guard, true).spells.has('shield_s'), 'a disease added: in force (Chameleon, GetSpellEffects 1); a spell merely known: not in force: ' + R());
  learn('rm', 'RemoveSpell "swamp_fever"');
  run('rm', guard);
  t.ok(R() === '10000', 'RemoveSpell: its effects end');
  learn('ex', 'ExplodeSpell "shield_s"');
  run('ex', guard);
  t.ok(R() === '10101', 'ExplodeSpell: its Shield in force for 30 s, GetSpellEffects 1 (its instant Fire Damage never shows): ' + R());
  S.spellsFrame(29);
  t.ok(R() === '10101', 'still in force after 29 s');
  S.spellsFrame(1.5);
  t.ok(R() === '10000', 'over after 30 s: ' + R());
  learn('ge2', 'short a\nshort b\nset a to GetEffect sEffectChameleon\nset b to GetEffect 90');
  const x2 = run('ge2', rat);
  t.ok(L(x2, 'a') === 0 && L(x2, 'b') === 0, 'the rat: no spell in force (its Chameleon slot is not a spell here)');
  t.ok(S.effectId('sEffectCorpus') === 132 && S.effectId('seffectwaterbreathing') === 0 && S.EFFECTS.length === 143 && S.effectId('nonsense') === -1, 'the effect names by index');
  // A fight's effect running (a Poison on it) counts for GetEffect too.
  S.actorOf(rat, true).dots = [{ e: 27, left: 5 }];
  learn('ge3', 'short p\nset p to GetEffect sEffectPoison');
  t.ok(L(run('ge3', rat), 'p') === 1, 'a fight\'s Poison running: GetEffect 1');

  // ---- the hit roll's effect slots (cs-ghidra/archive/r10.md 3) and the Shield slot in the armor rating.
  const A = S.actorOf(guard2, true), D = S.actorOf(auto, true);
  const base = C.hitChance(A, D);
  const was = (sl, who, v) => { (who._ss = who._ss || new Array(24).fill(0))[sl] = v; };
  was(0, A, 20); t.ok(C.hitChance(A, D) === base + 20, 'Attack Bonus 20: +20');
  was(21, A, 15); t.ok(C.hitChance(A, D) === base + 5, 'Blind 15: -15');
  was(11, D, 50); t.ok(C.hitChance(A, D) === base - 5, 'Chameleon 50 x fCombatInvisoMult 0.2: -10');
  was(23, D, 1000); t.ok(C.hitChance(A, D) === base - 105, 'Invisibility 1000: at most 100');
  was(1, D, 30);
  const ev = C.hitChance(A, D);
  t.ok(ev === base - 135, 'Sanctuary 30: -30 (in the evasion): ' + ev);
  was(22, D, 1);
  const atk0 = C.ft(A) * (C.skill(A) + 0.2 * C.attr(A, 3) + 0.1 * C.attr(A, 7));
  t.ok(C.hitChance(A, D) === Math.round(atk0 + 20 - 15 - (10 + 100)), 'Paralysis 1: no evasion, Sanctuary\'s included; Chameleon and Invisibility still count: ' + [C.hitChance(A, D), atk0]);
  const ar0 = C.armorRating(D); was(18, D, 12);
  t.ok(C.armorRating(D) === ar0 + 12, 'Shield (ArmorBonus) 12 adds to the armor rating: ' + [ar0, C.armorRating(D)]);
  // The blow on a paralyzed target: no x fCombatKODamageMult, which is the knocked down's and out's alone (cs-ghidra/archive/r52_misc.md 1b).
  const Rt = S.actorOf(rat, true), sw = { lo: 10, hi: 10 };
  const h0 = C.damage(A, Rt, sw, 1).health; was(22, Rt, 1);
  t.ok(h0 > 0 && C.damage(A, Rt, sw, 1).health === h0, 'Paralysis on the target: the damage unchanged: ' + [h0, C.damage(A, Rt, sw, 1).health]);

  // GetEffect reads the magic effects running on the actor when the page has them (93_wg_magic.js `WgMagic.has`).
  ctx.WgMagic = { has: (who, e) => who === S.actorOf(guard2, true) && e === 45 };
  learn('ge4', 'short p\nset p to GetEffect sEffectParalyze');
  t.ok(L(run('ge4', guard2), 'p') === 1 && L(run('ge4', guard), 'p') === 0, 'WgMagic.has: a running Paralyze on the one actor');
  delete ctx.WgMagic;
};
