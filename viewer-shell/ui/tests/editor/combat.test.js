/* A melee fight (92_wg_combat.js; cs-ghidra/r10.md, r38.md) and the enemies behind it (73_wg_scripts.js `enemyAdd`,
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

  // ---- reach (r38.md 1): weapon reach (at least 1) x fCombatDistance; bare hands 0.7 x 128.
  t.ok(C.reach(A) === 128 && Math.abs(C.reach(B) - 230.4) < 1e-9 && Math.abs(C.reach(M) - 89.6) < 1e-9, 'reach: sword 128, spear 1.8 x 128, a crab\'s 89.6: ' + [C.reach(A), C.reach(B), C.reach(M)]);
  t.ok(C.stance(A).group === 'WeaponOneHand' && C.stance(A).sfx === '1h' && C.stance(B).group === 'WeaponTwoWide' && C.stance(B).sfx === '2w', 'stances: a one-handed sword 1h, a spear 2w');
  t.ok(C.skill(A) === 60 && C.skill(B) === 55 && C.skill(M) === 30, 'skills: Long Blade, Spear, a creature\'s combat');

  // ---- the swing (r38.md 1): the best of the three 81%, the middle 10%, the worst 9%; strength 0.1 + rand%100 / 100.
  rolls = [0.5]; const best = C.pickSwing(A);
  rolls = [0.85]; const mid = C.pickSwing(A);
  rolls = [0.95]; const worst = C.pickSwing(A);
  t.ok(best.type === 'chop' && best.hi === 12 && mid.type === 'slash' && worst.type === 'thrust', 'chop (14) best, slash (13), thrust (9): ' + [best.type, mid.type, worst.type]);
  rolls = [0.2]; const crab = C.pickSwing(M);
  t.ok(crab.type === 'attack1' && crab.lo === 1 && crab.hi === 5, 'a creature\'s first attack on a low roll');
  rolls = [0.95]; t.ok(C.strength() === 1, 'strength capped at 1'); rolls = [0.3]; t.ok(Math.abs(C.strength() - 0.4) < 1e-9, '0.1 + 30 x 0.01');

  // ---- the hit roll (r10.md): ft x (skill + 0.2 Agi + 0.1 Luck) - ft x (0.2 Agi + 0.1 Luck); fresh: ft 1.
  t.ok(C.hitChance(A, B) === Math.round(60 + 10 + 4 - (12 + 4)), 'hit chance 58: ' + C.hitChance(A, B));
  A.fp = 100; t.ok(Math.abs(C.ft(A) - 0.5) < 1e-9, 'half fatigue: ft 0.5 with the exe\'s 1 and 1');
  A.fp = 200;
  // ---- block: clamped to 5..50.
  t.ok(C.blockChance(B, A, 1, true) === 5 || C.blockChance(B, A, 1, true) <= 50, 'block chance within its clamp: ' + C.blockChance(B, A, 1, true));

  // ---- damage (r38.md 3): least + (most - least) x s, x (0.5 + Str / 100), through the armor total (at least 0.25 and 1).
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

  // ---- the enemies (r38.md 1-3): StartCombat adds, a blow draws the victim in, a death leaves every list.
  S.enemyAdd(A, tb);
  t.ok(A.combat && A.combat.key === 'b1' && !B.combat, 'StartCombat: A fights B; B is not told');
  S.hurt(B, 1, A, null);
  t.ok(B.combat && B.combat.key === 'a1', 'struck, B fights back');
  S.enemyAdd(A, tc);
  t.ok(A.combat.key === 'b1' && A.enemies.length === 2, 'a second enemy: the target stays');
  S.hurt(M, 999, A, null);
  t.ok(M.dead && A.enemies.every(e => e.key !== 'c1'), 'the crab dies: out of A\'s list');
  // StopCombat (r39_settle.md 2): the actor's side and its target's.
  S.call({ fn: 'stopcombat', args: [], ref: null }, { run: { script: 'x', locals: new Map() }, self: ta });
  t.ok(!A.combat && !B.combat && !A.enemies.length && !B.enemies.length, 'StopCombat ends A and its target');
  // Ally groups (r40_combat.md Q4): the crab follows B; A strikes B and the crab joins; StopCombat from A ends all three.
  const crabHp = M.hp; M.dead = false; M.hp = 30; M.ai = { kind: 'follow', who: tb, done: false };
  S.hurt(B, 1, A, null);
  t.ok(B.combat && B.combat.key === 'a1' && M.combat && M.combat.key === 'a1' && A.enemies.some(e => e.key === 'c1'), 'a hit on B: its follower joins, and A takes both as enemies');
  t.ok(S.allies(tb).length === 2 && S.allies(ta).length === 1, 'B\'s group is B and its follower; A is alone');
  S.call({ fn: 'stopcombat', args: [], ref: null }, { run: { script: 'x', locals: new Map() }, self: ta });
  t.ok(!A.combat && !B.combat && !M.combat, 'StopCombat from A: A, its target B and B\'s follower stop');
  M.ai = null; M.hp = crabHp; M.dead = true;

  // ---- animation on an adopted actor (r38.md 2): the legs the stance's idle, the torso and arms the swing's stretch by its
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
  t.ok(up.group === 'WeaponOneHand' && up.from === 1 && up.to === 1.4 && up.hold && sets[sets.length - 1][0][0].group === 'Idle1h', 'winding up a chop: torso and arms from Chop Start to Max Attack, held; the legs stand: ' + JSON.stringify(up));
  t.ok(Math.abs(A._cb.swing.hold - Math.min(0.4 * 1.35, 0.4)) < 1e-9, 'held until s x the speed (0.54) or Max Attack (0.4): ' + A._cb.swing.hold);
  A._cb.swing = null; A._reactUntil = 0;
  t.ok(C.react(S, A, 'Hit3') && A._reactUntil > 5 && sets[sets.length - 1][1].startsWith('react:Hit3'), 'a hit plays on the whole body');
  const n0 = sets.length; C.anim(S, A); t.ok(sets.length === n0, 'and the stance waits for it to end');
  A._deathGroup = 'Death2';
  t.ok(C.die(S, A) && LA.hold && sets[sets.length - 1][1].startsWith('react:Death2'), 'a death: Death2, held');
  const n1 = sets.length; C.anim(S, A, true); t.ok(sets.length === n1, 'nothing plays over a body');
  delete ctx.WgAnimPool; ctx.App._liveRefs = new Map(); A._cb = null; A._reactUntil = 0;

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
};
