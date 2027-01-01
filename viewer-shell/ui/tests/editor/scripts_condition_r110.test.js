/* A condition's arithmetic as the game works it out (73_wg_scripts.js `condRead`, `reconvert`; cs-ghidra/archive/r110_condition_reconversion.md §1):
   the condition reader converts each side of an if, elseif or while a second time, so the operators are ordered again with no
   parentheses, a minus after a variable or a function is a sign, and a local after another value is lost. The note's table:
   the right shapes are unchanged and say nothing, the silently wrong ones give the game's value and say it once a line, the
   ones that stop the script stop it. Fix 141 does not cure it; Random's own reading comes first; set is as written, and a line
   Script Edit does not judge is not converted again; a dialogue result reads the speaker's locals. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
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
  // f and g: float globals (values on the evaluator's stack as floats).
  S.state.globals.set('f', { v: 10, kind: 'float' });
  S.state.globals.set('g', { v: 4, kind: 'float' });

  let seq = 0;
  // A global script with locals a = 7, b = 3 (short) and x (float), this body after them, run `times` frames: {y, dead, log}.
  const go = (body, opts) => {
    opts = opts || {};
    CP.forced[141] = !!opts.on;
    rolls = (opts.draws || [0]).slice();
    const id = 'cnd' + (++seq);
    S.learn(id, { id, text: 'begin ' + id + '\nshort a\nshort b\nfloat x\nshort y\nshort n\nset a to 7\nset b to 3\n' + body + '\nend' });
    const g = { script: id, locals: null, key: 'global:' + id };
    S.globalRun.set(id, g);
    const from = S.log.length;
    for (let i = 0; i < (opts.times || 1); i++) S.runOne(g, null);
    S.globalRun.delete(id);
    const dead = S.dead.get(id) || null;
    return { y: g.locals.get('y').v, n: g.locals.get('n').v, dead, log: S.log.slice(from).map(l => l.kind + ': ' + l.text) };
  };
  const cond = (c, opts) => go('if ( ' + c + ' )\nset y to 1\nendif', opts);

  // 1. The right shapes: the answer as written, nothing said.
  const right = ['a + 1 == 8', 'a - 1 == 6', 'a * 2 == 14', 'a / 2 == 3', 'f + 1 == 11', 'f - 1 == 9', 'f * 2 == 20', 'f / 2 == 5',
    '1 + f == 11', '5 - f == -5', '-f == -10', '-5 < a', 'a + f == 17', 'f + g == 14', 'f * g == 40', 'a * 2 / 2 == 7', 'a == 7', 'x * 2 / 2 == 0'];
  for (const c of right) {
    const r = cond(c);
    t.ok(r.y === 1 && !r.dead && !r.log.length, c + ': as written, nothing said: ' + JSON.stringify(r));
  }

  // 2. Silently wrong: the game's value, said once.
  const wrong = [
    ['a - b == -7', 'works out -a instead'],                       // 4 as written
    ['f - a == -10', 'works out -f instead'],                      // 3
    ['a * 2 + 1 == 9', 'works out a + ( 2 * 1 ) instead'],          // 15
    ['( a + 1 ) * 2 == 9', 'works out a + ( 1 * 2 ) instead'],      // 16
    ['a - 1 - 1 == 7', 'works out a - ( 1 - 1 ) instead'],          // 5
    ['a / 2 / 2 == 7', 'works out a / ( 2 / 2 ) instead'],          // 1
    ['a * 3 / 2 == 7', 'works out a * ( 3 / 2 ) instead'],          // 10 (3 / 2 is 1, whole numbers)
    ['f / 2 + g == 10.5', 'works out f + ( 2 / g ) instead'],       // 9
  ];
  for (const [c, reading] of wrong) {
    const r = cond(c);
    t.ok(r.y === 1 && !r.dead, c + ': the game\'s value: ' + JSON.stringify(r));
    t.ok(r.log.length === 1 && r.log[0].startsWith('warn: line 9: ') && r.log[0].includes(reading) && r.log[0].includes('a wrong answer with no error')
      && r.log[0].includes('does not change this') && r.log[0].includes('a set on the line before'), c + ': said: ' + JSON.stringify(r.log));
  }
  // The answer as written is not what the game gives.
  t.ok(cond('a - b == 4').y === 0 && cond('a * 2 + 1 == 15').y === 0, 'a - b is not 4 and a * 2 + 1 not 15 in a condition');
  // Once a line, however often it runs.
  let r = go('if ( a - b == -7 )\nset n to n + 1\nendif', { times: 3 });
  t.ok(r.n === 3 && r.log.length === 1, 'three frames, said once: ' + JSON.stringify(r));

  // 3. The shapes that stop the script for good.
  for (const c of ['a + b > 2', 'a * b > 2', 'f + a > 2', '1 + a > 2', '5 - a > 2', '-a > 2', 'a - f > 2', 'f - g > 2', 'a - 2 * 3 > 2']) {
    r = cond(c);
    t.ok(r.dead && /converts a condition's arithmetic a second time.*do not fit, an expression error.*\(line 9\)/.test(r.dead) && r.y === 0
      && r.log.some(l => /^error: .*stops this script/.test(l)), c + ': the script stops: ' + JSON.stringify(r));
  }
  // Either side.
  r = cond('5 < a + b');
  t.ok(r.dead, 'the right side stops it too');
  r = cond('a - 17 == f - a');
  t.ok(r.y === 1 && r.log.length === 1 && r.log[0].includes('f - a in an if') && r.log[0].includes('works out -f'), 'a right left side and a wrong right one: -10 == -f: ' + JSON.stringify(r));

  // 4. elseif and while; set is as written.
  r = go('if ( a == 1 )\nset y to 5\nelseif ( a - b == -7 )\nset y to 1\nendif');
  t.ok(r.y === 1 && r.log.length === 1 && /^warn: line 11: a - b in an elseif:/.test(r.log[0]), 'an elseif, its own line: ' + JSON.stringify(r.log));
  r = go('while ( a - n > 0 )\nset n to n + 1\nendwhile');
  // Stored `a n -`: n, a local after a value, is lost, and the minus after a variable is a sign: -a > 0, never true.
  t.ok(r.n === 0 && r.log.length === 1 && /^warn: line 9: a - n in a while: .*works out -a instead/.test(r.log[0]), 'a while: -a > 0 never runs: ' + JSON.stringify(r));
  r = go('set y to a - b');
  t.ok(r.y === 4 && !r.log.length, 'set a - b: 4, as written');
  r = go('while ( a + n > 0 )\nset n to n + 1\nendwhile');
  t.ok(r.dead && /in a while/.test(r.dead), 'a while that stops: ' + r.dead);

  // 5. Fix 141 does not cure it.
  for (const on of [false, true]) {
    r = cond('a - b == -7', { on });
    t.ok(r.y === 1 && r.log.length === 1, 'fix 141 ' + (on ? 'on' : 'off') + ': still the game\'s value');
    r = cond('a + b > 2', { on });
    t.ok(!!r.dead, 'fix 141 ' + (on ? 'on' : 'off') + ': still stops');
  }

  // 6. Random's reading first, then the second conversion. Fix 141 on: Random 10 read whole, the side converted again (R + 2 * 1).
  r = cond('Random 10 * 2 + 1 == 6', { on: true, draws: [4] });
  t.ok(r.y === 1 && r.log.length === 1 && r.log[0].includes('works out Random 10 + ( 2 * 1 ) instead'), 'fix 141 on, roll 4: 4 + 2 == 6: ' + JSON.stringify(r));
  // Unpatched, under 256: the side ends at the Random (the roll alone, the comparison gone); nothing left to convert.
  r = cond('Random 10 * 2 + 1 == 6', { draws: [7] });
  t.ok(r.y === 1 && r.log.length === 1 && /under 256 in an if or while/.test(r.log[0]), 'unpatched: Random\'s own reading only: ' + JSON.stringify(r.log));
  // A letter low byte: rolls wide, and the rest is converted again: 1000 + 2 * 1.
  r = cond('Random 70 * 2 + 1 == 1002', { draws: [1000] });
  t.ok(r.y === 1 && r.log.length === 2 && r.log.some(l => /Random 70: the game rolls 0 to 1093/.test(l)) && r.log.some(l => /Random 70 \* 2 \+ 1 in an if: .*works out Random 70 \+ \( 2 \* 1 \)/.test(l)),
    'Random 70, roll 1000: 1002 (Random first, then the conversion): ' + JSON.stringify(r));

  // 7. A line Script Edit does not judge is not converted again: a minus glued to a word (the game stops on it, error 5:
  //    `gluedStop`, r108_compiler_leftovers §2, scripts_runner_stops_r108.test.js), a second arrow.
  r = cond('a-b == 4');
  t.ok(r.y === 0 && r.dead && r.dead.startsWith("'a-b' in an if: a minus glued") && !r.log.some(l => l.includes('a second time')), 'a-b (glued): stops, not converted again: ' + JSON.stringify(r));
  t.ok(S.rcJudged('if ( a - b > 2 )') && !S.rcJudged('if ( a-b > 2 )') && !S.rcJudged('if ( a -b > 2 )') && S.rcJudged('if ( -a > 2 )')
    && !S.rcJudged('if ( player->GetHealth - a > player->GetFatigue )') && S.rcJudged('if ( player->GetHealth - 1 > 0 ) ; a-b'), 'rcJudged');

  // 8. A dialogue result: the speaker's locals (95_wg_play_talk.js `runResult` hands its parse to `block`).
  const result = (text, locals) => {
    const sc = S.parse(text);
    const run = { script: '(dialogue r110)', locals };
    const from = S.log.length;
    let err = null;
    try { S.block(sc.body, { run, self: null, sc, steps: 0, line: 0, dialogue: true }); } catch (e) { err = String(e.message || e); }
    return { run, err, log: S.log.slice(from).map(l => l.text) };
  };
  const mine = () => new Map([['a', { kind: 'short', v: 7 }], ['b', { kind: 'short', v: 3 }], ['y', { kind: 'short', v: 0 }]]);
  let d = result('if ( a - b == -7 )\r\nset y to 1\r\nendif', mine());
  t.ok(d.run.locals.get('y').v === 1 && !d.err && d.log.length === 1 && d.log[0].includes('works out -a'), 'a result: the speaker\'s locals, the game\'s value: ' + JSON.stringify(d));
  d = result('if ( a + b > 1 )\r\nset y to 1\r\nendif', mine());
  t.ok(d.err && /expression error/.test(d.err) && d.run.locals.get('y').v === 0, 'a result that stops: ' + d.err);
  // No speaker's locals: a and b are globals, which add up right.
  S.state.globals.set('a', { v: 7, kind: 'float' }); S.state.globals.set('b', { v: 3, kind: 'float' });
  d = result('if ( a + b == 10 )\r\nset g to 99\r\nendif', new Map());
  t.ok(!d.err && S.state.globals.get('g').v === 99 && !d.log.length, 'no speaker\'s locals: globals a + b work: ' + JSON.stringify(d));
  CP.forced = {};
};
