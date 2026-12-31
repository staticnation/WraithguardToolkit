/* Random as the unpatched game reads a compiled expression back, and the Code Patch's fix 141 switch for today's reading
   (73_wg_scripts.js `gameRead`, `asRead`; cs-ghidra/code_patch.md 3.1, cs-ghidra/script_runtime.md 3.4, archive/r69_open_rows.md §1,
   archive/r74_todo_guesses.md §2): under 256 the rest of the expression is lost (in an if or while the comparison too), Random
   last keeps its comparison, a letter low byte rolls 0 to 1023 + that byte, a multiple of 256 is a divide fault, a maximum of
   256 or more with no letter low byte reads as written. Dialogue results go through the same reader. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
  // rand() as the game's: Random N rolls floor(r * 32768) % N; `rolls` gives each draw's raw 0..32767 in turn.
  let rolls = [0];
  const M = Object.create(Math);
  M.random = () => { const v = rolls.length > 1 ? rolls.shift() : rolls[0]; return v / 32768; };
  const ctx = {
    console, Math: M, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    document: { activeElement: null, getElementById: () => null }, $: s => s === '#p_hour' ? hour : null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: { origin: [0, 0], cells: [] }, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('19_wg_codepatch.js'), ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts, CP = ctx.WgCodePatch;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  t.ok(CP.FIXES.some(([n, key, label]) => n === 141 && key === 'mcp_expr_parser' && label === 'Script expression parser fix'), 'fix 141 has its switch');

  let seq = 0;
  // One run of a global script with this body, unpatched or with fix 141 on: {x: the local x (null when the script died), dead, log}.
  const go = (body, on, draws) => {
    CP.forced[141] = !!on;
    rolls = (draws || [0]).slice();
    const id = 'rnd' + (++seq);
    S.learn(id, { id, text: 'begin ' + id + '\nshort x\nshort n\n' + body + '\nend' });
    const g = { script: id, locals: null, key: 'global:' + id };
    S.globalRun.set(id, g);
    const from = S.log.length;
    S.runOne(g, null);
    S.globalRun.delete(id);
    const dead = S.dead.get(id) || null;
    return { x: dead ? null : g.locals.get('x').v, n: g.locals && g.locals.get('n').v, dead, log: S.log.slice(from).map(l => l.kind + ': ' + l.text) };
  };
  const both = (body, draws) => [go(body, false, draws), go(body, true, draws)];

  // 1. if with a Random under 256 and something after it: the comparison is lost, true whenever the roll is not 0.
  let [u, p] = both('if ( Random 10 > 5 )\nset x to 1\nendif', [3]);
  t.ok(u.x === 1 && p.x === 0, 'if ( Random 10 > 5 ) with a roll of 3: unpatched true (3 is not 0), fix 141 false: ' + u.x + ' ' + p.x);
  t.ok(u.log.some(l => /^warn: Random 10: under 256 in an if or while.*comparison included.*fix 141/.test(l)) && !p.log.length, 'the Log says it once, unpatched only: ' + JSON.stringify(u.log));
  [u, p] = both('if ( Random 10 > 5 )\nset x to 1\nendif', [0]);
  t.ok(u.x === 0 && p.x === 0, 'a roll of 0: false either way');
  [u, p] = both('if ( ( Random 10 ) == 7 )\nset x to 1\nelseif ( Random 10 * 2 + 1 == 99 )\nset x to 2\nendif', [0, 4]);
  t.ok(u.x === 2 && p.x === 0, 'parentheses change nothing, an elseif reads the same way: ' + u.x + ' ' + p.x);
  // A while: the test is the roll alone (3, 3, then 0) unpatched; never true with fix 141.
  [u, p] = both('while ( Random 10 < 0 )\nset n to n + 1\nendwhile', [3, 3, 0]);
  t.ok(u.n === 2 && p.n === 0, 'while ( Random 10 < 0 ): runs while the roll is not 0 unpatched (' + u.n + '), never with fix 141 (' + p.n + ')');

  // 2. Random last: the comparison is kept (each side is read apart).
  [u, p] = both('if ( 5 > Random 10 )\nset x to 1\nendif', [3]);
  t.ok(u.x === 1 && p.x === 1 && !u.log.length, 'if ( 5 > Random 10 ), roll 3: true either way, nothing said');
  [u, p] = both('if ( 5 > Random 10 )\nset x to 1\nendif', [7]);
  t.ok(u.x === 0 && p.x === 0, 'roll 7: false either way');
  [u, p] = both('if ( 12 > Random 10 + 10 )\nset x to 1\nendif', [3]);
  t.ok(u.x === 1 && p.x === 0 && u.log.some(l => /on the right of an if or while/.test(l)), 'on the right with something after it: that side is the roll alone unpatched (12 > 3), 12 > 13 with fix 141');

  // 3. set with an operator after a Random under 256: lost, the variable gets the roll alone.
  [u, p] = both('set x to Random 10 + 100', [3]);
  t.ok(u.x === 3 && p.x === 103, 'set x to Random 10 + 100: 3 unpatched, 103 with fix 141: ' + u.x + ' ' + p.x);
  t.ok(u.log.some(l => /^warn: Random 10: under 256 in a set.*roll alone/.test(l)), 'the Log says why');
  [u, p] = both('set x to Random 10 * 2 + 1', [3]);
  t.ok(u.x === 3 && p.x === 7, 'every operator after it is lost: ' + u.x + ' ' + p.x);
  [u, p] = both('set x to 100 + Random 10', [3]);
  t.ok(u.dead && /two values|2 values/.test(u.dead) && p.x === 103, 'set x to 100 + Random 10: two values left, the script stops unpatched (' + u.dead + '); 103 with fix 141');
  [u, p] = both('set x to Random 10', [3]);
  t.ok(u.x === 3 && p.x === 3 && !u.log.length, 'nothing after it: the same either way, nothing said');

  // 4. A letter low byte in set: 0 to 1023 + the low byte, the rest kept.
  [u, p] = both('set x to Random 70', [1000]);
  t.ok(u.x === 1000 && p.x === 1000 % 70, 'Random 70 (F): 1000 of 0..1093 unpatched, 20 with fix 141: ' + u.x + ' ' + p.x);
  t.ok(u.log.some(l => /Random 70: the game rolls 0 to 1093 for this maximum, not 0 to 69/.test(l)), 'the Log names the range');
  [u, p] = both('set x to Random 70 + 1', [1093]);
  t.ok(u.x === 1094 && p.x === 1093 % 70 + 1, 'and what follows it is kept: ' + u.x + ' ' + p.x);
  [u, p] = both('set x to Random 321', [1088]);
  t.ok(u.x === 1088 && p.x === 1088 % 321, 'Random 321 (0x141, A): 0..1088 unpatched: ' + u.x + ' ' + p.x);
  [u, p] = both('set x to Random 67', [1000]);
  t.ok(u.x === 1000 % 67 && p.x === 1000 % 67, 'Random 67 (C) is safe in a set');
  [u, p] = both('if ( Random 67 > 100 )\nset x to 1\nendif', [1000]);
  t.ok(u.x === 1 && p.x === 0, 'in a condition 67 rolls wide too (1000 > 100), and the comparison is kept; 62 > 100 with fix 141');
  [u, p] = both('set x to Random 1089', [1088]);
  t.ok(u.x === 1088 && !u.log.length, 'a high byte of 4 already rolls right');

  // 5. A maximum of 256 or more with no letter low byte: read as written.
  [u, p] = both('set x to Random 300 + 5', [1000]);
  t.ok(u.x === 105 && p.x === 105 && !u.log.length, 'set x to Random 300 + 5: 105 either way');
  [u, p] = both('if ( Random 300 > 200 )\nset x to 1\nendif', [1000]);
  t.ok(u.x === 0 && p.x === 0, 'if ( Random 300 > 200 ), roll 100: false either way (the comparison is kept)');
  // A multiple of 256: the game reads a maximum of 0, a divide fault.
  [u, p] = both('set x to Random 512', [1000]);
  t.ok(u.dead && /multiple of 256.*DIVIDEBYZERO/.test(u.dead) && p.x === 1000 % 512, 'Random 512: the script stops unpatched (' + u.dead + '), rolls with fix 141');
  // A Random that is not a literal is not touched.
  [u, p] = both('set n to 10\nset x to Random n + 100', [3]);
  t.ok(u.x === 103 && p.x === 103, 'a variable maximum: as written');

  // 6. A dialogue result runs through the same reader (95_wg_play_talk.js `runResult` hands its parse to `block`).
  for (const on of [false, true]) {
    CP.forced[141] = on; rolls = [3];
    const sc = S.parse('set x to Random 10 + 100');
    const run = { script: '(dialogue r141)', locals: new Map([['x', { kind: 'short', v: 0 }]]) };
    S.block(sc.body, { run, self: null, sc, steps: 0, line: 0, dialogue: true });
    t.ok(run.locals.get('x').v === (on ? 103 : 3), 'a dialogue result, fix 141 ' + (on ? 'on' : 'off') + ': ' + run.locals.get('x').v);
  }
  CP.forced = {};
};
