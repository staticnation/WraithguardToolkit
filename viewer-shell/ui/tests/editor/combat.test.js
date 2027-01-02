/* A melee fight (92_wg_combat.js; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md) and the enemies behind it (73_wg_scripts.js `enemyAdd`,
   `retarget`, `combatEnd`, `hurt`): the reach, the stance, the swing's type and strength, the hit and block chances, the
   damage through armor, a fist on fatigue, the knockdown, the death group; StartCombat, a blow drawing the victim in,
   StopCombat by ally groups, a death taking the body out of every list; and two NPCs fighting until one falls. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('duelist_a', 'a1', [0, 0, 0]), ref('duelist_b', 'b1', [0, 1000, 0]), ref('mudcrab', 'c1', [5000, 0, 0])] }];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: -9000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js') + '\n' + src('92_wg_combat.js'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat;
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  let rolls = []; const rng = () => (rolls.length ? rolls.shift() : 0.5);
  C.rng = rng;

  // The scene's tables as the program sends them (`readScene`): two NPCs with skills, a longsword, a spear, a shield.
  const skills = (o) => { const s = new Array(27).fill(20); for (const [k, v] of Object.entries(o)) s[+k] = v; return s; };
  const attrs = (str, agi, end, luck) => [str, 40, 40, agi, 50, end, 40, luck];
  const got = S.readScene({
    actors: [['duelist_a', 'NPC_', 1], ['duelist_b', 'NPC_', 1], ['mudcrab', 'CREA', 1]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [1, 100], [1, 50], [1, 200], [2, 30], [2, 0], [2, 50]],
    actor_fight: [[0, 0, 0, 0, ...attrs(60, 50, 50, 40), 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, ...attrs(40, 60, 50, 40), 0, 0, 0, 0, 0, 0], [2, 1, 0, 30, ...attrs(30, 30, 30, 30), 1, 5, 2, 8, 3, 9]],
    actor_skills: [[0, ...skills({ 5: 60, 0: 30 })], [1, ...skills({ 7: 55, 0: 40 })]],
    actor_gear: [[0, 'iron longsword', 12.5, 1], [1, 'iron spear', 8, 0]],
    weapons: [['iron longsword', 1, 2, 12, 3, 10, 1, 8, 1.35, 1, 20, 400], ['iron spear', 6, 2, 4, 2, 4, 4, 15, 1, 1.8, 13, 300]],
    actor_armor: [[0, 1, 10, 100], [1, 1, 10, 100]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, w] of Object.entries(got.weapons)) S.weapons.set(id, w);
  t.ok(got.actors.duelist_a.fighter.attrs[0] === 60 && got.actors.duelist_a.skills[5] === 60 && got.actors.duelist_a.gear.weapon === 'iron longsword' && got.actors.mudcrab.fighter.creature && got.actors.mudcrab.fighter.attacks[2][1] === 9 && got.weapons['iron spear'].reach === 1.8,
    'the fight tables ride to the page: ' + JSON.stringify([got.actors.duelist_a.gear, got.actors.mudcrab.fighter.attacks]));
  const ta = { key: 'a1', id: 'duelist_a', ref: cells[0].refs[0] }, tb = { key: 'b1', id: 'duelist_b', ref: cells[0].refs[1] }, tc = { key: 'c1', id: 'mudcrab', ref: cells[0].refs[2] };
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), M = S.actorOf(tc, true);

  // ---- reach (cs-ghidra/archive/r38.md 1): weapon reach (at least 1) x fCombatDistance; bare hands 0.7 x 128.
  t.ok(C.reach(A) === 128 && Math.abs(C.reach(B) - 230.4) < 1e-9 && Math.abs(C.reach(M) - 89.6) < 1e-9, 'reach: sword 128, spear 1.8 x 128, a crab\'s 89.6: ' + [C.reach(A), C.reach(B), C.reach(M)]);
  // Touch (r77 1): as far as the weapon (the spear's 230.4), the bare hands' 1 x 128 with magic readied, not 0.7.
  t.ok(C.touchReach(A) === 128 && Math.abs(C.touchReach(B) - 230.4) < 1e-9 && C.touchReach(M) === 128, 'Touch reach: sword 128, spear 230.4, no weapon 128: ' + [C.touchReach(A), C.touchReach(B), C.touchReach(M)]);
  B._cb = { mode: 'spell', spell: 'x' }; const keepRange = C.spellRange; C.spellRange = () => 1;
  t.ok(Math.abs(C.reachFor(B) - 230.4) < 1e-9, 'an NPC readying a Touch spell closes to its weapon\'s reach: ' + C.reachFor(B));
  C.spellRange = keepRange; B._cb = null;
  t.ok(C.stance(A).group === 'WeaponOneHand' && C.stance(A).sfx === '1h' && C.stance(B).group === 'WeaponTwoWide' && C.stance(B).sfx === '2w', 'stances: a one-handed sword 1h, a spear 2w');
  t.ok(C.skill(A) === 60 && C.skill(B) === 55 && C.skill(M) === 30, 'skills: Long Blade, Spear, a creature\'s combat');

  // ---- the swing (cs-ghidra/archive/r38.md 1): the best of the three 81%, the middle 10%, the worst 9%; strength 0.1 + rand%100 / 100.
  rolls = [0.5]; const best = C.pickSwing(A);
  rolls = [0.85]; const mid = C.pickSwing(A);
  rolls = [0.95]; const worst = C.pickSwing(A);
  t.ok(best.type === 'chop' && best.hi === 12 && mid.type === 'slash' && worst.type === 'thrust', 'chop (14) best, slash (13), thrust (9): ' + [best.type, mid.type, worst.type]);
  rolls = [0.2]; const crab = C.pickSwing(M);
  t.ok(crab.type === 'attack1' && crab.lo === 1 && crab.hi === 5, 'a creature\'s first attack on a low roll');
  rolls = [0.95]; t.ok(C.strength() === 1, 'strength capped at 1'); rolls = [0.3]; t.ok(Math.abs(C.strength() - 0.4) < 1e-9, '0.1 + 30 x 0.01');

  // ---- the hit roll (cs-ghidra/archive/r10.md): ft x (skill + 0.2 Agi + 0.1 Luck) - ft x (0.2 Agi + 0.1 Luck); fresh: ft 1.
  t.ok(C.hitChance(A, B) === Math.round(60 + 10 + 4 - (12 + 4)), 'hit chance 58: ' + C.hitChance(A, B));
  A.fp = 100; t.ok(Math.abs(C.ft(A) - 0.5) < 1e-9, 'half fatigue: ft 0.5 with the exe\'s 1 and 1');
  A.fp = 200;
  // ---- block: clamped to 5..50.
  t.ok(C.blockChance(B, A, 1, true) === 5 || C.blockChance(B, A, 1, true) <= 50, 'block chance within its clamp: ' + C.blockChance(B, A, 1, true));

  // ---- damage (cs-ghidra/archive/r38.md 3): least + (most - least) x s, x (0.5 + Str / 100), through the armor total (at least 0.25 and 1).
  const sw = { lo: 2, hi: 12, type: 'chop' };
  const d1 = C.damage(A, B, sw, 1);
  t.ok(Math.abs(d1.raw - 13.2) < 1e-9 && Math.abs(d1.health - 13.2 * 13.2 / (13.2 + 8)) < 1e-9, 'a full chop: 12 x 1.1 = 13.2 raw, through AR 8: ' + JSON.stringify(d1));
  const d2 = C.damage(A, B, { lo: 1, hi: 1, type: 'chop' }, 0);
  t.ok(d2.health === 1, 'a weak blow against armor: at least 1');
  B.down = 1; const d3 = C.damage(A, B, sw, 1); B.down = 0;
  t.ok(Math.abs(d3.raw - 13.2) < 1e-9 && d3.health > d1.health, 'a target that is down takes double (before armor)');
  const fist = C.damage(M, A, { lo: 5, hi: 10, fist: true }, 0.5);
  t.ok(fist.health === 0 && fist.fatigue === 7.5, 'a fist: fatigue, not health');
  t.ok(Math.abs(C.damage(M, B, { lo: 1, hi: 9 }, 1).health - 81 / 17) < 1e-9, 'a creature\'s blow: no strength factor, through B\'s armor 8: 9 x 9 / 17');
  // ---- knockdown: 0.5 x Agi <= raw, and rand%100 >= 25 + Agi x 0.25.
  rolls = [0.99]; t.ok(C.knocks(B, 31) === true, 'Agility 60: 30 <= 31, roll 99 >= 40: down');
  rolls = [0.3]; t.ok(C.knocks(B, 31) === false, 'roll 30 < 40: not down');
  t.ok(C.knocks(B, 29) === false, 'too weak a blow (29 < 30)');
  rolls = [0.05]; t.ok(C.deathGroup(B) === 'Death5', 'rand 5: Death5'); rolls = [0.85]; t.ok(C.deathGroup(B) === 'Death1', 'rand 85: Death1');
  B.down = 1; t.ok(C.deathGroup(B) === 'DeathKnockDown', 'down: DeathKnockDown'); B.down = 0;

  // ---- r39.md 1: fatigue comes back at fFatigueReturnBase + fFatigueReturnMult x Endurance a second (1.5 + 50 = 51.5),
  // capped; under 0 knocks out until it is above 0; a knockdown lies for its group's length; death at 1 or below.
  A.fp = 10; C.tick(S, A, 0.1);
  t.ok(Math.abs(A.fp - 15.15) < 1e-9, 'regained 5.15 in 0.1 s: ' + A.fp);
  A.fp = 199; C.tick(S, A, 1); t.ok(A.fp === 200, 'capped at its most');
  B.fp = -3; C.tick(S, B, 0);
  t.ok(B.out && B.down === Infinity, 'fatigue under 0: knocked out');
  t.ok(C.hitChance(A, B) === Math.round(60 + 10 + 4), 'knocked out: no dodge');
  C.tick(S, B, 0.05); t.ok(B.out, 'still out at ' + B.fp.toFixed(2));
  C.tick(S, B, 0.1); t.ok(!B.out && B.down === 0 && B.fp > 0, 'up once fatigue is above 0');
  t.ok(C.downFor(B) === C.KNOCKED, 'a knockdown without its group in the pool: ' + C.KNOCKED + ' s');
  const hp0 = B.hp; B.hp = 2; S.hurt(B, 1, A, null);
  t.ok(B.dead && B.hp === 0, 'a blow leaving 1: dead (the hit path\'s <= 1.0)');
  B.dead = false; B.hp = hp0; B.fp = 200; B.max[0] = hp0;
  S.combatEnd(A); S.combatEnd(B);

  // ---- the enemies (cs-ghidra/archive/r38.md 1-3): StartCombat adds, a blow draws the victim in, a death leaves every list.
  S.enemyAdd(A, tb);
  t.ok(A.combat && A.combat.key === 'b1' && !B.combat, 'StartCombat: A fights B; B is not told');
  S.hurt(B, 1, A, null);
  t.ok(B.combat && B.combat.key === 'a1', 'struck, B fights back');
  S.enemyAdd(A, tc);
  t.ok(A.combat.key === 'b1' && A.enemies.length === 2, 'a second enemy: the target stays');
  S.hurt(M, 999, A, null);
  t.ok(M.dead && A.enemies.every(e => e.key !== 'c1'), 'the crab dies: out of A\'s list');
  // StopCombat (cs-ghidra/archive/r39_settle.md 2): the actor's side and its target's.
  S.call({ fn: 'stopcombat', args: [], ref: null }, { run: { script: 'x', locals: new Map() }, self: ta });
  t.ok(!A.combat && !B.combat && !A.enemies.length && !B.enemies.length, 'StopCombat ends A and its target');
  // Ally groups (cs-ghidra/archive/r40_combat.md Q4): the crab follows B; A strikes B and the crab joins; StopCombat from A ends all three.
  const crabHp = M.hp; M.dead = false; M.hp = 30; M.ai = { kind: 'follow', who: tb, done: false };
  // A blow is hostile only on one already among the striker's enemies (cs-ghidra/archive/r40_combat.md 4.3, the gate 0x556ed0).
  S.hurt(B, 1, A, null);
  t.ok(!B.combat && !M.combat && !(A.enemies || []).length, 'a blow from A with B not its enemy: no fight');
  S.enemyAdd(A, tb); S.hurt(B, 1, A, null);
  t.ok(B.combat && B.combat.key === 'a1' && M.combat && M.combat.key === 'a1' && A.enemies.some(e => e.key === 'c1'), 'StartCombat then a hit on B: its follower joins, and A takes both as enemies');
  t.ok(S.allies(tb).length === 2 && S.allies(ta).length === 1, 'B\'s group is B and its follower; A is alone');
  S.call({ fn: 'stopcombat', args: [], ref: null }, { run: { script: 'x', locals: new Map() }, self: ta });
  t.ok(!A.combat && !B.combat && !M.combat, 'StopCombat from A: A, its target B and B\'s follower stop');
  // NPC against NPC (cs-ghidra/archive/r40_combat.md 4.3): both already fighting, a blow joins no one; A striking its own follower (made
  // its enemy by a StartCombat) leaves the group first, so the follower fights it alone.
  const D2 = { key: 'x1', id: 'duelist_a', ref: { pos: [0, 3000, 0], rot: [0, 0, 0] } }, X = S.actorOf(D2, true);
  S.enemyAdd(A, tb); S.enemyAdd(B, D2);
  t.ok(S.inCombat(A) && S.inCombat(B) && B.combat.key === 'x1', 'A fights B, B fights X');
  S.hurt(B, 1, A, null);
  t.ok(B.combat.key === 'x1' && !B.enemies.some(e => e.key === 'a1'), 'both in a fight: B keeps to X and does not take A on');
  S.combatEnd(A); S.combatEnd(B); S.combatEnd(M); S.combatEnd(X); X.dead = true;
  // The player's blows (cs-ghidra/archive/r39_settle.md, cs-ghidra/archive/r40_combat.md 4.3): a follower lets the first three pass (+0x36e), the
  // fourth turns it hostile; an NPC whose script has a local short OnPCHitMe has it set instead of fighting.
  const P = S.actorOf({ player: true }, true), mAi = M.ai;
  M.ai = { kind: 'follow', who: { player: true }, done: false };
  for (let i = 0; i < 3; i++) S.hurt(M, 0, P, null);
  t.ok(!M.combat && M._ff === 3, 'a follower struck three times by the player: no fight (' + M._ff + ')');
  S.hurt(M, 0, P, null);
  t.ok(M.enemies.some(e => e.player), 'the fourth blow: the follower turns on the player');
  S.combatEnd(M);
  t.ok(M._ff === 0, 'its fight over: the count cleared');
  M.ai = mAi;
  S.learn('pchit', { id: 'pchit', text: 'begin pchit\nshort OnPCHitMe\nend' });
  S.inst.set('b1', { id: 'duelist_b', key: 'b1', script: 'pchit', locals: null });
  S.hurt(B, 0, P, null);
  const lv = S.inst.get('b1').locals.get('onpchitme');
  t.ok(lv && lv.v === 1 && !(B.enemies || []).some(e => e.player), 'OnPCHitMe: set to 1, and B does not fight the player');
  t.ok((M.enemies || []).some(e => e.player), 'B\'s follower, with no OnPCHitMe, turns on the player all the same');
  S.inst.delete('b1'); S.combatEnd(B); S.combatEnd(M);
  for (const X2 of [M, B, P]) { X2._alone = false; X2._alert = null; X2.attacked = false; X2._idleFlag = false; } P.enemies = [];
  S.enemyAdd(B, tc); S.hurt(M, 1, B, null);
  t.ok(B._alone && S.allies(tb).length === 1 && S.allies(tc).length === 1 && M.combat && M.combat.key === 'b1' && B.combat.key === 'c1', 'B strikes its follower: it leaves the group, the crab fights it');
  S.combatEnd(B); S.combatEnd(M);
  S.ai(tc, 'follow', ['duelist_b', 0], { run: { script: 'x', locals: new Map() }, self: tc }, true);
  t.ok(!B._alone && S.allies(tb).length === 2, 'a new follow package joins them again');
  // GetAttacked (cs-ghidra/archive/r39_settle.md 7): only a blow from the player's side sets it.
  t.ok(!B.attacked && !M.attacked, 'NPC blows set no GetAttacked');
  // A harmful spell is a hit too (0x516d90): a Paralyze from A on B, its enemy, draws B in; a harmless one does not.
  ctx.WgScripts.mgefInfo.set(45, { school: 1, flags: 0x10, base: 1, speed: 1 });
  S.combatEnd(B); S.combatEnd(M); C.effects(S, M, B, [[75, 0, 1, 0, 0, 5, 5]], null);
  t.ok(!B.combat, 'a heal from the crab: nothing');
  S.enemyAdd(A, tb); C.effects(S, A, B, [[45, 0, 1, 0, 5, 1, 1]], null);
  t.ok(B.combat && B.combat.key === 'a1', 'a Paralyze from A, B its enemy: B fights A');
  S.combatEnd(A); S.combatEnd(B);
  // ---- OnKnockout and OnMurder (cs-ghidra/archive/r39_settle.md 7): bits the event sets and the reader clears (one shot).
  const ctxB = { run: { script: 'x', locals: new Map() }, self: tb }, ask = (name, c) => S.fn({ name, args: [], ref: null }, c || ctxB);
  t.ok(ask('onknockout') === 1 && ask('onknockout') === 0, 'B\'s knockout above, never read until now: 1, then 0');
  C.knockOut(S, B); B.out = false; B.down = 0;
  t.ok(ask('onknockout') === 1 && ask('onknockout') === 0, 'knocked out: 1 once, though it is up again before the script asks');
  const hpB = B.hp;
  S.hurt(B, 999, null, null);
  t.ok(B.dead && ask('onmurder') === 1 && ask('onmurder') === 0, 'a peaceful NPC (no enemies) dying of damage: a murder, read once');
  S.call({ fn: 'resurrect', args: [], ref: null }, ctxB); B.hp = hpB;
  // StartCombat from A (cs-ghidra/archive/r39_settle.md 7: B the assaulted side, GetAttacked; A the aggressor's); A's first blow puts A
  // in B's list, so B's death is no murder.
  S.call({ fn: 'startcombat', args: [{ k: 'str', v: 'duelist_b' }], ref: null }, { run: { script: 'x', locals: new Map() }, self: ta });
  t.ok(A.combat && A.combat.key === 'b1' && B.attacked && B._alert === 0 && A._alert === 1, 'StartCombat: GetAttacked on B, the alert bytes 0 and 1');
  S.hurt(B, 999, A, null);
  t.ok(B.dead && ask('onmurder') === 0, 'killed by A after it struck: no murder');
  S.call({ fn: 'resurrect', args: [], ref: null }, ctxB); B.hp = hpB; S.combatEnd(A); B.attacked = false;
  // An NPC whose only enemy is the player: a murder; a creature never.
  B.enemies = [{ player: true }]; S.hurt(B, 999, null, null);
  t.ok(ask('onmurder') === 1, 'its list holds the player: a murder');
  S.call({ fn: 'resurrect', args: [], ref: null }, ctxB); B.hp = hpB; S.combatEnd(B);
  const crabCtx = { run: { script: 'x', locals: new Map() }, self: tc };
  M.dead = false; M.hp = 5; S.hurt(M, 99, null, null);
  t.ok(M.dead && ask('onmurder', crabCtx) === 0, 'a creature: no murder');
  M.ai = null; M.hp = crabHp; M.dead = true;

  // ---- animation on an adopted actor (cs-ghidra/archive/r38.md 2): the legs the stance's idle, the torso and arms the swing's stretch by its
  // keys, held at Max Attack while it winds up; a hit plays through; a death is held and nothing plays over it.
  const sets = [];
  const KEYS = new Map([['chop start', 1], ['chop max attack', 1.4], ['chop min hit', 1.5], ['chop hit', 1.6], ['chop small follow stop', 1.9], ['chop large follow stop', 2.2]]);
  ctx.WgAnimPool = { keys: (m, g) => (g === 'WeaponOneHand' ? KEYS : ['Idle1h', 'WalkForward1h', 'Hit3', 'Death2', 'Idle'].includes(g) ? new Map() : null),
    ready: new Map([['__npc/duelist_a', { hit3: [0.8], death2: [2] }]]), set: (L, sl, q, label) => { sets.push([sl, label]); L.spec = label; return true; } };
  const LA = { base: '__npc/duelist_a', pool: { lib: {} }, spec: null };
  ctx.App._liveRefs = new Map([['a1', LA]]);
  A._moved = false; A._cb = { timer: 0, th: 0, swing: null, drawn: true };
  C.anim(S, A);
  t.ok(sets.length === 1 && sets[0][0][0].group === 'Idle1h' && sets[0][0][1].group === 'Idle1h', 'standing with a sword: Idle1h on all slots');
  rolls = [0.5, 0.3]; C.swingStart(S, A, B);
  C.anim(S, A);
  const up = sets[sets.length - 1][0][1];
  t.ok(up.group === 'WeaponOneHand' && up.from === 1 && up.to === 1.4 && up.hold, 'winding up a chop: torso and arms from Chop Start to Max Attack, held: ' + JSON.stringify(up));
  // Standing still, the legs play the swing too (cs-ghidra/archive/r69_open_rows.md); moving, they keep walking under it.
  t.ok(sets[sets.length - 1][0][0] === up, 'standing, the legs play the same stretch: ' + JSON.stringify(sets[sets.length - 1][0][0]));
  A._moved = true; C.anim(S, A, true);
  const mv = sets[sets.length - 1][0];
  t.ok(mv[0].group === 'WalkForward1h' && mv[1].group === 'WeaponOneHand' && mv[3].group === 'WeaponOneHand', 'moving, the legs walk and the torso and arms swing: ' + JSON.stringify(mv.map(x => x.group)));
  A._moved = false;
  // The weapon group plays at the weapon's Speed (cs-ghidra/archive/r52_anim.md 3), so Max Attack's 0.4 of clip comes after 0.4 / 1.35 s.
  t.ok(Math.abs(A._cb.swing.hold - Math.min(0.4 * 1.35, 0.4 / 1.35)) < 1e-9, 'held until s x the speed (0.54) or Max Attack (0.4 of clip at 1.35): ' + A._cb.swing.hold);
  t.ok(up.speed === 1.35 && A._cb.swing.rate === 1.35, 'the chop plays at the sword\'s Speed: ' + up.speed);
  A._cb.swing = null;
  // A cast and a draw likewise: standing, all four slots; moving, the legs walk.
  const legsOf = (cb, moved) => { A._moved = moved; Object.assign(A._cb, cb); C.anim(S, A, true); const sl = sets[sets.length - 1][0]; A._cb.cast = null; A._cb.draw = null; return sl; };
  const cast = { T: { keyed: true, start: 0.2, stop: 0.9 } }, draw = { keyed: true, g: 'WeaponOneHand', start: 3, stop: 3.5 };
  let sl = legsOf({ cast }, false);
  t.ok(sl.every(x => x.group === 'SpellCast' && x.from === 0.2 && x.to === 0.9), 'standing, a cast on the legs too: ' + JSON.stringify(sl.map(x => x.group)));
  sl = legsOf({ cast: { T: cast.T } }, true);
  t.ok(sl[0].group === 'WalkForward1h' && sl[1].group === 'SpellCast', 'moving, a cast over walking legs: ' + JSON.stringify(sl.map(x => x.group)));
  sl = legsOf({ draw }, false);
  t.ok(sl.every(x => x.group === 'WeaponOneHand' && x.from === 3 && x.to === 3.5), 'standing, a draw on the legs too: ' + JSON.stringify(sl.map(x => x.group)));
  sl = legsOf({ draw }, true);
  t.ok(sl[0].group === 'WalkForward1h' && sl[2].group === 'WeaponOneHand' && sl[2].from === 3, 'moving, a draw over walking legs: ' + JSON.stringify(sl.map(x => x.group)));
  // Stopping in mid-swing (cs-ghidra/archive/r72_guesses_and_rows.md 7): the legs take the swing from its Start, and fall in
  // step at the top.
  {
    A._reactUntil = 0; A._moved = true; rolls = [0.5, 0.3]; C.swingStart(S, A, B); C.anim(S, A, true);
    const clock = ctx.App.R._uvSecs; ctx.App.R._uvSecs += 0.1; A._moved = false; C.anim(S, A, true);
    let q = sets[sets.length - 1][0];
    t.ok(q[0] !== q[1] && q[0].group === 'WeaponOneHand' && q[0].from === 1 && Math.abs(q[0].at - q[1].at - 0.1) < 1e-9, 'stopped in mid-swing the legs trail the arms: ' + JSON.stringify([q[0], q[1]]));
    ctx.App.R._uvSecs += 1; C.anim(S, A);
    q = sets[sets.length - 1][0]; t.ok(q[0] === q[1], 'and are in step once the arms are at the top');
    A.sneak = true; C.anim(S, A, true); q = sets[sets.length - 1][0]; A.sneak = false;
    t.ok(q[0].group !== 'WeaponOneHand' && q[1].group === 'WeaponOneHand', 'sneaking, never');
    A._cb.swing = null; ctx.App.R._uvSecs = clock;
    const o = x => Object.assign({ moved: false, sneak: false, swim: false, swimAttack: false }, x);
    t.ok(!C.legsCopy('WeaponOneHand', 'IdleSpell', o()) && C.legsCopy('SpellCast', 'IdleSpell', o()), 'a readied spell\'s idle gives way only to SpellCast');
    t.ok(!C.legsCopy('WeaponOneHand', 'IdleSwim', o({ swim: true })) && C.legsCopy('WeaponOneHand', 'Idle1h', o({ swim: true })), 'in water IdleSwim stays');
    t.ok(!C.legsCopy('WeaponOneHand', 'IdleSwim', o({ swim: true, swimAttack: true })) && C.legsCopy('SwimAttack2', 'IdleSwim', o({ swim: true, swimAttack: true })), 'with SwimAttack1 only the swims\' own');
    // The aim's weight over a shot, and the tilt it gives the spine.
    const T = { keyed: true, start: 1, aimMin: 2, max: 3, minHit: 3, hit: 4, aimEnd: 5, stop: 6 }, at = (phase, tm) => C.aimWeight({ shot: true, T, phase, t: tm });
    t.ok([at('wind', 0), at('wind', 0.5), at('wind', 9), at('swing', 1), at('swing', 1.5), at('swing', 2.5)].join() === '0,0.5,1,1,0.5,0', 'the aim rises to Min Attack, holds to Release, falls to Follow Start');
    t.ok(C.aimWeight({ T, phase: 'wind', t: 9 }) === 0 && C.aimWeight(null) === 0, 'no tilt but for a shot');
    const tilts = []; ctx.App.R.setBoneTilt = (b, n, y, z) => tilts.push([n, y, z]); LA.batches = [{}];
    A._aimSin = 0.4; A._cb.swing = { shot: true, T, phase: 'wind', t: 1.5 }; C.torsoFrame(A);
    t.ok(JSON.stringify(tilts) === '[["bip01 spine1",-0.1,0.30000000000000004],["bip01 spine2",-0.2,0.2]]', 'the spine tilted by the sine: ' + JSON.stringify(tilts));
    tilts.length = 0; A._cb.swing = null; C.torsoFrame(A); C.torsoFrame(A);
    t.ok(tilts.length === 2 && tilts.every(x => !x[1] && !x[2]), 'and put back once'); delete ctx.App.R.setBoneTilt; A._aimSin = 0;
  }
  A._moved = false; C.anim(S, A, true);
  t.ok(sets[sets.length - 1][0].every(x => x.group === 'Idle1h'), 'nothing playing: the idle again');
  A._reactUntil = 0;
  t.ok(C.react(S, A, 'Hit3') && A._reactUntil > 5 && sets[sets.length - 1][1].startsWith('react:Hit3'), 'a hit plays on the whole body');
  const n0 = sets.length; C.anim(S, A); t.ok(sets.length === n0, 'and the stance waits for it to end');
  A._deathGroup = 'Death2';
  t.ok(C.die(S, A) && LA.hold && sets[sets.length - 1][1].startsWith('react:Death2'), 'a death: Death2, held');
  t.ok(A._faceAt === (ctx.App.R._uvSecs || 0) + A._reactLen && A._reactLen >= 0, 'its face is set once Death2 has played through (r130 1): at ' + A._faceAt);
  const n1 = sets.length; C.anim(S, A, true); t.ok(sets.length === n1, 'nothing plays over a body');
  delete ctx.WgAnimPool; ctx.App._liveRefs = new Map(); A._cb = null; A._reactUntil = 0;

  // ---- the arrow lead (cs-ghidra/archive/r40_combat.md 3, 0x572970): A at the origin facing +y shoots at B.
  {
    const bp = cells[0].refs[1].pos.slice(), arrow = { speed: 1 }, H = C.HEIGHT, s = [0, 0, 0.9 * H];
    const close = (u, w) => u.every((x, i) => Math.abs(x - w[i]) < 1e-9);
    const level = (yaw, el) => [Math.sin(yaw) * Math.cos(el), Math.cos(yaw) * Math.cos(el), Math.sin(el)];
    // Within 512 units: the plain aim even on a moving target (the shooter's facing, pitched at 0.7 of B's height).
    cells[0].refs[1].pos = [0, 400, 0]; B._spd = 200; B._route = { to: [400, 400, 0] };
    t.ok(close(C.aim(S, A, B, tb, false, arrow), level(0, Math.atan2(0.7 * H - s[2], 400))), 'within 512: the plain aim');
    // A still target 2000 away: plain too.
    cells[0].refs[1].pos = [0, 2000, 0]; B._spd = 0;
    const still = C.aim(S, A, B, tb, false, arrow);
    t.ok(close(still, level(0, Math.atan2(0.7 * H - s[2], 2000))), 'a still target: the plain aim: ' + still);
    // Moving at 200 a second toward its route's goal (+x): v 250, R = 1 x fProjectileMaxSpeed 1000; two guesses.
    B._spd = 200; B._route = { to: [1000, 2000, 0] };
    const lead = (R) => {
      const v = 250, T = [0, 2000, 0], d3 = Math.hypot(T[0] - s[0], T[1] - s[1], T[2] - s[2]);
      const L1 = d3 / R * v, d1 = Math.hypot(T[0] + L1 - s[0], T[1] - s[1], T[2] - s[2]), hf = d1 < R ? 0.7 : 1;
      const L2 = d1 / R * v, P2 = [T[0] + L2, T[1]];
      return level(Math.atan2(P2[0] - s[0], P2[1] - s[1]), Math.atan2(T[2] + hf * H - s[2], Math.hypot(P2[0] - s[0], P2[1] - s[1], T[2] - s[2])));
    };
    const led = C.aim(S, A, B, tb, false, arrow);
    t.ok(close(led, lead(1000)) && led[0] > 0.2, 'moving toward its goal: led along +x (' + led.map(x => x.toFixed(3)) + ')');
    // A thrown weapon: R = 1 x fThrownWeaponMaxSpeed 500, the longer flight leads further.
    const thrown = C.aim(S, A, B, tb, true, arrow);
    t.ok(close(thrown, lead(500)) && thrown[0] > led[0], 'thrown: R 500, a longer lead');
    // At its goal (the movement under 1 unit): plain; a dead target: the facing, level.
    B._route = { to: [0, 2000.5, 0] }; t.ok(close(C.aim(S, A, B, tb, false, arrow), still), 'at its goal: plain');
    B.dead = true; t.ok(close(C.aim(S, A, B, tb, false, arrow), [0, 1, 0]), 'a dead target: the facing, level');
    B.dead = false; B._spd = 0; B._route = null; cells[0].refs[1].pos = bp;
    // `track`: the speed over the last frame, units a second.
    const tA = { key: 'trk', id: 'x', ref: { pos: [0, 0, 0] } }, T0 = { t: tA };
    C.track(S, T0, 0.1); tA.ref.pos = [30, 40, 0]; C.track(S, T0, 0.1);
    t.ok(Math.abs(T0._spd - 500) < 1e-9, 'track: 50 units in 0.1 s is 500 a second: ' + T0._spd);
  }

  // ---- a fight: from 1000 apart they close, swing and one falls; the AI moves them, no pool (no animation).
  rolls = []; let n = 0; C.rng = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
  S.enemyAdd(A, tb); S.enemyAdd(B, ta);
  const W = ctx.WgAI, sp = 200;
  let steps = 0, closed = false;
  while (!A.dead && !B.dead && steps < 3000) {
    S.actorStep(A, 0.05, sp, sp * 1.5, W); S.actorStep(B, 0.05, sp, sp * 1.5, W); steps++;
    if (S.dist(ta, tb) < 300) closed = true;
  }
  t.ok(closed && (A.dead || B.dead), 'they closed and one fell after ' + (steps * 0.05).toFixed(1) + ' s: ' + logged.filter(x => /hits|dies/.test(x)).slice(-3).join(' | '));
  t.ok(logged.some(x => /misses/.test(x)) && logged.some(x => /hits/.test(x)), 'hits and misses were rolled');
  const dead = A.dead ? A : B, alive = A.dead ? B : A;
  S.actorStep(alive, 0.05, sp, sp * 1.5, W);   // its next step finds no one left
  t.ok(!alive.combat && !(alive.enemies || []).length, 'the winner\'s fight is over: no one left');
  t.ok(dead.hp === 0, 'the loser at 0');

  // ---- a battlemage with a cheap Target and a cheap Touch attack spell casts, and does not fight with the dagger he
  // carries (5 x cost x chance is far over it); with no magicka left, in the water's case or with none harmful, he does.
  {
    const S = ctx.WgScripts, C = ctx.WgCombat, fire = [14, -1, 2, 0, 8, 3, 3, -1], cold = [16, -1, 1, 0, 8, 3, 3, -1];
    const sk = new Array(27).fill(5); sk[10] = 45; sk[22] = 15;
    const keep = [14, 16].map(e => [e, S.mgefInfo.get(e)]);
    for (const e of [14, 16]) S.mgefInfo.set(e, { school: 2, flags: 0x1f0, base: 5, speed: 1 });
    S.spellDefs.set('far', { kind: 0, cost: 6, flags: 0, effects: [fire] }); S.spellDefs.set('near', { kind: 0, cost: 6, flags: 0, effects: [cold] });
    S.weapons.set('dag', { kind: 0, attack: [4, 5, 3, 5, 5, 11], speed: 2, reach: 1, weight: 1, health: 400 });
    const M = { key: 'melar', id: 'melar', tag: 'NPC_', t: { key: 'melar' }, hp: 45, mp: 100, fp: 160, max: [45, 100, 160], items: new Map(), _cb: { mode: null }, attr: null,
      fight: { sheet: { attrs: [50, 50, 30, 40, 50, 40, 30, 40], creature: false }, skills: sk, gear: { weapon: 'dag', ar: 0 }, armor: [], spells: ['far', 'near'] } };
    const p = C.spellPick(M);
    t.ok(p && p.k === 'far' && p.score > 10 * C.weaponScore(M), 'the Target spell, far over the dagger: ' + JSON.stringify([p, C.weaponScore(M)]));
    M.mp = 5; t.ok(C.spellPick(M) === null, 'not what he cannot pay'); M.mp = 100;
    S.mgefInfo.set(14, { school: 2, flags: 0x600, base: 5, speed: 1 }); t.ok(C.spellPick(M).k === 'near', 'a spell is an attack only by the Harmful flag');
    for (const [e, v] of keep) if (v) S.mgefInfo.set(e, v); else S.mgefInfo.delete(e);
  }
};
