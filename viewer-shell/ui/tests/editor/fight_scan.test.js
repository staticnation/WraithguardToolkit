/* cs-ghidra/archive/r42_fight.md in the Preview: an actor looks for targets once a second and joins an ally's fight within 7168; the 3 s
   pulse re-decides a fighter's mode; flee wins only above the weapon's and the best spell's score; a fleer stands once
   out of its foe's melee reach. (The setup is combat.test.js's.) */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('duelist_a', 'a1', [0, 0, 0]), ref('duelist_b', 'b1', [0, 1000, 0]), ref('squire', 's1', [0, -500, 0])] }];
  const R = { _uvSecs: 0, groundZ: () => 0, cam: { tx: 0, ty: -90000, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R }, WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, W = ctx.WgAI;
  const logged = []; S.say = (s, kind, text) => logged.push(text); S.drawState = () => {};
  const skills = new Array(27).fill(30);
  const got = S.readScene({
    actors: [['duelist_a', 'NPC_', 1], ['duelist_b', 'NPC_', 1], ['squire', 'NPC_', 1]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [1, 100], [1, 50], [1, 200], [2, 100], [2, 50], [2, 200]],
    actor_fight: [0, 1, 2].map(r => [r, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0, 0, 0]),
    actor_skills: [0, 1, 2].map(r => [r, ...skills]),
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  const ta = { key: 'a1', id: 'duelist_a', ref: cells[0].refs[0] }, tb = { key: 'b1', id: 'duelist_b', ref: cells[0].refs[1] }, ts = { key: 's1', id: 'squire', ref: cells[0].refs[2] };
  const A = S.actorOf(ta, true), B = S.actorOf(tb, true), Q = S.actorOf(ts, true);

  // ---- joining: the squire follows A; A fights B; on its next look the squire joins.
  Q.ai = { kind: 'follow', who: ta, done: false };
  S.enemyAdd(A, tb);
  Q._scanT = 0.5; S.actorStep(Q, 0.1, 100, 200, W);
  t.ok(!Q.combat, 'between its looks: not yet');
  Q._scanT = 0.95; S.actorStep(Q, 0.1, 100, 200, W);
  t.ok(Q.combat && Q.combat.key === 'b1' && logged.some(l => /squire joins duelist_a/.test(l)), 'its look: it joins its leader\'s fight');
  S.combatEnd(Q); Q.ai = null; S.combatEnd(A);

  // ---- the pulse: the first step and then once each 3 s.
  R._uvSecs = 10; const P = {};
  const p1 = C.newPulse(P);
  t.ok(p1 && p1.first === true, 'first step: a decision');
  t.ok(!C.newPulse(P), 'the same 3 s: none');
  R._uvSecs = 12.1; t.ok(C.newPulse(P) && !C.newPulse(P).first, 'a new 3 s period: a decision again');

  // ---- flee against the weapon and spell scores: an unarmed fighter's weapon score is its armor share only.
  B.rates = [0, 0, 100, 0]; B.hp = 100;
  t.ok(W.fleeWins(B, 1000, C), 'Flee 100: the score 100 beats a weapon score of ' + C.weaponScore(B));
  B.rates = [0, 0, 0, 0]; t.ok(!W.fleeWins(B, 1000, C), 'Flee 0: never');
  // Standing out of reach: a fist's reach; a bow or a spell: never stands.
  t.ok(Math.abs(C.fleeClear(A) - C.reach(A)) < 1e-9 && C.fleeClear({ _cb: { mode: 'spell' } }) === Infinity, 'clear of a fist at its reach; of a spell, never');
};
