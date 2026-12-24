/* r16 (cs-ghidra/archive/r16.md) in the Preview's AI (77_wg_ai.js): the race-weight divisor, the
   over-encumbered stop, the capacity and the burden sum, and the fight score's guard rule,
   werewolf mod and vertical subtraction. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const pos = [0, 0, 0], me = [0, 0, 0];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    App: { _scene: { cells: [] }, R: null }, localStorage: { getItem: () => null },
    WgScripts: { posOf: t => (t.player ? pos : me).slice() },
  };
  vm.createContext(ctx);
  vm.runInContext(src('77_wg_ai.js'), ctx);
  const W = ctx.WgAI, near = (a, b) => Math.abs(a - b) < 1e-9;
  t.ok(W.gs.ai.fEncumbranceStrMult === 5 && W.gs.ai.iWereWolfFightMod === 100, 'the exe\'s defaults for the new settings');

  // 1. Race weight: the NPC's walk times it, as the unpatched game's scaled body carries it (cs-ghidra/archive/r33.md); run and swim follow; creatures have none.
  const base = W.speeds({ move: { speed: 50, athletics: 50 } });
  const heavy = W.speeds({ move: { speed: 50, athletics: 50, weight: 1.25 } });
  t.ok(near(heavy.walk, 225 * 1.25) && near(heavy.run, base.run * 1.25) && near(heavy.swimWalk, base.swimWalk * 1.25), 'weight 1.25 scales walk, run and swim ' + JSON.stringify(heavy));
  t.ok(near(W.speeds({ move: { speed: 50, athletics: 50, weight: 0.8 } }).walk, 225 * 0.8), 'a light race walks slower');
  t.ok(near(W.speeds({ move: { speed: 50, athletics: 50, weight: 0 } }).walk, 225), 'no weight (unknown race): as weight 1');
  const cw = W.speeds({ move: { speed: 40, creature: true, weight: 2 } });
  t.ok(near(cw.walk, 5 + 0.4 * 295), 'a creature has no race term');
  const both = W.speeds({ move: { speed: 50, athletics: 50, weight: 1.5, burden: 50, capacity: 100 } });
  t.ok(near(both.walk, 225 * (1 - 0.75 * 0.5) * 1.5), 'encumbrance factor, then the weight');

  // 2. The stop: strictly above capacity, NPC and creature; equal still moves.
  const eq = W.speeds({ move: { speed: 50, athletics: 50, burden: 100, capacity: 100 } });
  t.ok(!eq.stopped && eq.walk > 1, 'burden equal to capacity still moves');
  const npcStop = W.speeds({ move: { speed: 50, athletics: 50, burden: 101, capacity: 100 } });
  t.ok(npcStop.stopped && npcStop.walk === 1 && npcStop.run === 1 && npcStop.swimRun === 1, 'an NPC over capacity stops');
  const crStop = W.speeds({ move: { speed: 90, creature: true, burden: 101, capacity: 100 } });
  t.ok(crStop.stopped && crStop.walk === 1, 'a creature over capacity stops');
  t.ok(!W.speeds({ move: { speed: 50, burden: 1000 } }).stopped, 'burden with no capacity: not known, no stop');
  // Capacity from Strength (5 x), burden from items (weight x |count|).
  t.ok(W.encumbrance({ strength: 40 }).capacity === 200, 'capacity is fEncumbranceStrMult x Strength');
  const w = { a: 2, b: 0.5 };
  const e = W.encumbrance({ strength: 10, items: new Map([['a', 20], ['b', -4]]), itemWeight: id => w[id] });
  t.ok(near(e.burden, 42) && e.capacity === 50 && e.known && !e.stopped, 'burden 20 x 2 + |-4| x 0.5 = 42 ' + JSON.stringify(e));
  t.ok(W.encumbrance({ strength: 10, items: [['a', 26]], itemWeight: id => w[id] }).stopped, '52 over 50 stops');
  t.ok(W.speeds({ move: { speed: 50, strength: 10, items: [['a', 26]], itemWeight: id => w[id] } }).stopped, 'speeds takes it from Strength and items');

  // 4. Fight score: werewolf mod, the guard rule, the vertical subtraction.
  const g = W.gs.ai;
  t.ok(near(W.fightScore(30, 100, null, true), 30 + 20 - 0.5), 'unchanged without extras');
  t.ok(near(W.fightScore(30, 100, null, true, { werewolf: true }), 130 + 20 - 0.5), 'an NPC against a werewolf: + iWereWolfFightMod');
  t.ok(near(W.fightScore(30, 100, null, false, { werewolf: true }), 30 + 20 - 0.5), 'a creature gets no mod');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, werewolf: true, fighting: true }) === 100, 'a guard against a werewolf in combat: 100');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, werewolf: true }) < 100, 'a werewolf not in combat: no rule (cs-ghidra/archive/r42_fight.md 1.3 rule 4)');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true, aggressor: true, fighting: true }) === 100, 'a guard against a lone aggressor creature in combat: 100');
  t.ok(W.fightScore(0, 5000, null, true, { aggressor: true, fighting: true }) < 100, 'not a guard: no rule');
  t.ok(W.fightScore(0, 5000, null, true, { guard: true }) < 100, 'a guard with neither: no rule');
  t.ok(near(W.fightScore(50, 4000, null, false, { vertical: -3000 }), 50 + 20 - 0.005 * 1000), 'the vertical separation comes off the distance');
  t.ok(near(W.fightScore(50, 100, null, false, { vertical: 500 }), 50 + 20), 'never below distance 0');
  t.ok(W.fightStarts(90, 100, null, true, { werewolf: true }), 'fightStarts passes the extras');
  // A swimming actor's vertical separation in startsFight.
  W._fightNear = true; ctx.App.R = { water: { z: 0 } };
  const A = { key: 'n', tag: 'CREA', rates: [0, 85, 0, 0], t: {}, hp: 10, max: [10] };
  me[2] = -200; pos[2] = 5000; pos[0] = 0;
  // Distance 5200: 85 + 20 - 26 = 79 without it; the 5200 vertical leaves 105.
  t.ok(W.startsFight(A, 5200) === true, 'swimming: the vertical separation counts off');
  ctx.App.R = null;
  t.ok(W.startsFight(A, 5200) === false, 'not swimming: the full distance');
};
