/* The Preview actors' pace (77_wg_ai.js `speeds`, 73_wg_scripts.js `actorsFrame`), Morrowind.exe's
   (cs-ghidra/archive/r9.md section 1): NPC and creature walk, run, swim, the encumbrance factor when the
   burden is known, the GMST table, and the swim pick of the frame. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const pos = [0, 0, 0];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    App: { _scene: { cells: [] }, R: null }, localStorage: { getItem: () => null },
    WgScripts: { posOf: () => pos.slice() },
  };
  vm.createContext(ctx);
  vm.runInContext(src('77_wg_ai.js'), ctx);
  const W = ctx.WgAI;
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  const d = W.gs.ai;
  t.ok(d.fMinWalkSpeed === 150 && d.fMaxWalkSpeed === 300 && d.fMinWalkSpeedCreature === 5 && d.fMaxWalkSpeedCreature === 300 && d.fEncumberedMoveEffect === 0.75 &&
    d.fBaseRunMultiplier === 1.5 && d.fAthleticsRunBonus === 1.5 && d.fSwimRunBase === 0.5 && d.fSwimRunAthleticsMult === 0.1, 'the exe\'s movement defaults');

  // The worked example of cs-ghidra/archive/r9.md: Speed 50, Athletics 50: walk 225, run 506.25, swim factor 0.55.
  const n = W.speeds({ move: { speed: 50, athletics: 50, creature: false } });
  t.ok(near(n.walk, 225) && near(n.run, 506.25) && near(n.swimWalk, 0.55 * 225) && near(n.swimRun, 0.55 * 506.25), 'NPC walk, run and swim ' + JSON.stringify(n));
  const a0 = W.speeds({ move: { speed: 0, athletics: 0, creature: false } });
  t.ok(near(a0.walk, 150) && near(a0.run, 225) && near(a0.swimWalk, 75), 'Speed 0, Athletics 0: 150, run x 1.5, swim x 0.5');
  const a100 = W.speeds({ move: { speed: 100, athletics: 100, creature: false } });
  t.ok(near(a100.walk, 300) && near(a100.run, 900), 'Speed 100, Athletics 100: 300 and 3 x 300');

  // Encumbrance: only with the burden and the capacity both known.
  const loaded = W.speeds({ move: { speed: 50, athletics: 50, burden: 50, capacity: 100 } });
  t.ok(near(loaded.walk, 225 * (1 - 0.75 * 0.5)) && near(loaded.run, 506.25 * (1 - 0.75 * 0.5)), 'half loaded: the walk less 0.75 x 0.5, the run with it');
  const unknown = W.speeds({ move: { speed: 50, athletics: 50, burden: 50 } });
  t.ok(near(unknown.walk, 225), 'a burden with no capacity: no factor');
  const over = W.speeds({ move: { speed: 50, athletics: 50, burden: 400, capacity: 100 } });
  t.ok(over.walk === 1, 'never below 1 (a divisor elsewhere)');

  // A creature: its own pair, no encumbrance, no Athletics (run x fBaseRunMultiplier, swim x fSwimRunBase).
  const c = W.speeds({ move: { speed: 40, athletics: 80, creature: true, burden: 90, capacity: 100 } });
  const cw = 5 + 0.4 * 295;
  t.ok(near(c.walk, cw) && near(c.run, 1.5 * cw) && near(c.swimWalk, 0.5 * cw) && near(c.swimRun, 0.5 * 1.5 * cw), 'a creature ' + JSON.stringify(c));
  const dflt = W.speeds({});
  t.ok(near(dflt.walk, 225) && near(dflt.run, 225 * (1.5 + 1.5 * 0.3)), 'a record with no stats: Speed 50, Athletics 30');

  // The load order's settings replace them (Morrowind.esm's 100 / 200, run 1.75 + 1).
  Object.assign(W.gs.ai, { fMinWalkSpeed: 100, fMaxWalkSpeed: 200, fBaseRunMultiplier: 1.75, fAthleticsRunBonus: 1 });
  const esm = W.speeds({ move: { speed: 50, athletics: 40 } });
  t.ok(near(esm.walk, 150) && near(esm.run, 150 * (1.75 + 0.4)), 'a setting of the load order\'s is used');

  // Swimming: the water more than 0.9 x 128 over the feet, and only with water.
  t.ok(!W.swimming({ t: {} }), 'no water: not swimming');
  ctx.App.R = { water: { z: 0 } };
  pos[2] = -115; t.ok(!W.swimming({ t: {} }), '115 under: wading');
  pos[2] = -116; t.ok(W.swimming({ t: {} }), '116 under: swimming');

  // The game's table sent by the engine carries the same names (commands.rs AI_GMSTS): the AI's and the crimes'.
  const rs = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'cellviewer', 'commands.rs'), 'utf8');
  const arr = /const AI_GMSTS: \[&str; (\d+)\] = \[([^\]]*)\]/.exec(rs);
  const names = arr[2].match(/"(\w+)"/g).map(x => x.slice(1, -1));
  const js = [...Object.keys(vm.runInContext('AI_GMSTS', ctx)), ...Object.keys(vm.runInContext('CRIME_GMSTS', ctx))];
  t.ok(+arr[1] === names.length && names.length === js.length && new Set(js).size === js.length && js.every(k => names.includes(k)),
    'the page\'s AI_GMSTS and CRIME_GMSTS together are the engine\'s names');
};
