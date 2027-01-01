/* The Runner stops a script, as the game does, on the two forms Script Edit warns of (73_wg_scripts.js `gluedStop`, `bareStop`;
   cs-ghidra/archive/r108_compiler_leftovers.md §1, §2):
   1. a minus glued to the value after it, with a value before it (`a-1`, `a -1`, `(a)-1`, `1-a`), in an if, elseif or while
      condition or a set's value: the CS compiles two values with no operator, the game finds a value left over (error 5) and
      stops the script for good. The shapes Script Edit does not warn of (check.rs `r15_glued_words`) run as before.
   2. a bare name that only another script declares: a condition stops the script; a set to it stores nothing (and stops
      nothing); in a set's value it is taken to stop (a guess, TODO.md).
   Both at the line, when it is reached; a dialogue result's stop goes to the Log (95_wg_play_talk.js `runResult`). */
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
  vm.runInContext(src('95_wg_play_talk.js'), ctx);
  const S = ctx.WgScripts, CP = ctx.WgCodePatch, T = ctx.WgTalk;
  S.drawLog = S.drawState = S.drawMsg = () => {};

  let seq = 0;
  // A global script with locals a = 7, b = 3, y, n (short), this body after them, run `times` frames: {y, n, dead, log}.
  const go = (body, opts) => {
    opts = opts || {};
    CP.forced[141] = !!opts.on;
    rolls = (opts.draws || [0]).slice();
    const id = 'stp' + (++seq);
    S.learn(id, { id, text: 'begin ' + id + '\nshort a\nshort b\nshort y\nshort n\nset a to 7\nset b to 3\n' + body + '\nend' });
    const g = { script: id, locals: null, key: 'global:' + id };
    S.globalRun.set(id, g);
    const from = S.log.length;
    for (let i = 0; i < (opts.times || 1); i++) S.runOne(g, null);
    S.globalRun.delete(id);
    return { y: g.locals.get('y').v, n: g.locals.get('n').v, dead: S.dead.get(id) || null, log: S.log.slice(from).map(l => l.kind + ': ' + l.text) };
  };
  const glued = 'a minus glued to the value after it, with a value before it, is read as that value\'s sign';

  // 1. Each glued shape stops the script at its line (line 9 here, after `set n to 5` on line 8), in an if, an elseif,
  //    a while and a set's value; what ran before it stands.
  const shapes = [
    ['set n to 5\nif ( a-1 > 0 )\nset y to 1\nendif', "'a-1' in an if", 9],
    ['set n to 5\nif ( a -1 > 0 )\nset y to 1\nendif', "'a -1' in an if", 9],
    ['set n to 5\nif ( (a)-1 > 0 )\nset y to 1\nendif', "'(a)-1' in an if", 9],
    ['set n to 5\nif ( 1-a == 0 )\nset y to 1\nendif', "'1-a' in an if", 9],
    ['set n to 5\nif ( a == 0 )\nset y to 2\nelseif ( a -1 > 0 )\nset y to 1\nendif', "'a -1' in an elseif", 11],
    ['set n to 5\nwhile ( ( a )-1 > 0 )\nset y to 1\nendwhile', "'( a )-1' in a while", 9],
    ['set n to 5\nset y to a-1', "'a-1' in a set", 9],
    ['set n to 5\nset y to a -1', "'a -1' in a set", 9],
    ['set n to 5\nset y to (a)-1', "'(a)-1' in a set", 9],
    ['set n to 5\nset y to 1-a', "'1-a' in a set", 9],
    ['set n to 5\nset y to a-b', "'a-b' in a set", 9],
  ];
  for (const [body, says, line] of shapes) {
    const r = go(body, { times: 2 });
    t.ok(r.dead && r.dead.startsWith(says + ': ' + glued) && r.dead.includes('an expression error') && r.dead.endsWith('(line ' + line + ')'),
      body + ': stops at its line: ' + r.dead);
    t.ok(r.n === 5 && r.y === 0, body + ': what ran before it stands, nothing after: ' + JSON.stringify(r));
    const errs = r.log.filter(l => l.startsWith('error: '));
    t.ok(errs.length === 1 && errs[0].includes('stops this script for the rest of the session'), body + ': said once, for good: ' + JSON.stringify(r.log));
  }
  // An elseif that is not reached does not stop it.
  let r = go('if ( a == 7 )\nset y to 2\nelseif ( a -1 > 0 )\nset y to 1\nendif');
  t.ok(!r.dead && r.y === 2, 'an elseif not reached: no stop: ' + JSON.stringify(r));
  // A minus in a comment is not this.
  r = go('set y to 4 ; a-1');
  t.ok(!r.dead && r.y === 4, 'a minus in a comment: ' + JSON.stringify(r));

  // 2. The shapes Script Edit does not warn of run as before.
  for (const [body, y] of [['set y to a - 1', 6], ['set y to a- 1', 6], ['set y to -1', -1], ['set y to a * -1', -7], ['set y to ( -a )', -7],
    ['set y to-1', -1], ['if ( a > -1 )\nset y to 1\nendif', 1], ['if ( a- 1 > 0 )\nset y to 1\nendif', 1], ['if ( a == 7 )\nset y to 1\nendif', 1]]) {
    r = go(body);
    t.ok(!r.dead && r.y === y && !r.log.some(l => l.includes('glued')), body + ': as before, ' + y + ': ' + JSON.stringify(r));
  }
  // A minus after a Random is Random's own reading (under 256 in a set, the rest is dropped: the roll alone).
  r = go('set y to Random 10 -1');
  t.ok(!r.dead && r.log.some(l => l.includes('Random 10: under 256 in a set')) && !r.log.some(l => l.includes('glued')), 'Random 10 -1: Random\'s reading, no glued stop: ' + JSON.stringify(r));
  // Script Edit's forms, one for one (check.rs `glued_sign`).
  const forms = [['set a to a-1', 'a-1'], ['if ( saveState -30 )', 'saveState -30'], ['if ( KS_Julan->GetAlteration -14 > 0 )', 'GetAlteration -14'],
    ['set a to 1e-3', null], ['set a to player->GetItemCount "a-b"', null], ['a-1', null], ['if(a-1 > 0)', null]];
  for (const [line, form] of forms) t.ok(S.gluedSign(line) === form, line + ': ' + S.gluedSign(line));

  // 3. A bare name that only another script declares.
  S.learn('their_script', { id: 'Their_Script', text: 'begin Their_Script\nshort state\nend' });
  const theirs = 'state is not declared in this script, another script (Their_Script) declares it: the Construction Set compiled it as a variable of no script, and the game ';
  for (const [body, line] of [['set n to 5\nif ( state == 1 )\nset y to 1\nendif', 9], ['set n to 5\nif ( a == 0 )\nelseif ( 1 < state )\nset y to 1\nendif', 10],
    ['set n to 5\nwhile ( state )\nset y to 1\nendwhile', 9]]) {
    r = go(body);
    t.ok(r.dead && r.dead.startsWith(theirs + 'stops the script when it reads the condition, an expression error') && r.dead.includes('write Their_Script.state')
      && r.dead.endsWith('(line ' + line + ')') && r.n === 5 && r.y === 0, body.split('\n')[1] + ': stops: ' + JSON.stringify(r));
  }
  // As a set's target: stored nowhere, nothing stopped (the Runner's own log line).
  r = go('set state to 5\nset y to 1');
  t.ok(!r.dead && r.y === 1 && r.log.some(l => l === 'warn: sets state, which is neither a local nor a global'), 'a set to it stores nothing: ' + JSON.stringify(r));
  r = go('set state to state + 1\nset y to 1');
  t.ok(!r.dead && r.y === 1, 'set state to state + 1: the target, as Script Edit reads it: ' + JSON.stringify(r));
  // In a set's value: taken to stop (a guess).
  r = go('set y to state + 1');
  t.ok(r.dead && r.dead.startsWith(theirs + 'is taken to stop the script reading it in a set\'s value'), 'in a set\'s value: stops (a guess): ' + r.dead);
  // Not this: declared here, a global, written out, an id argument, a function.
  t.ok(!go('if ( a == 7 )\nset y to 1\nendif').dead, 'a local of its own');
  S.learn('my_own', { id: 'my_own', text: 'begin my_own\nshort state\nshort y\nif ( state == 0 )\nset y to 1\nendif\nend' });
  let g = { script: 'my_own', locals: null, key: 'global:my_own' };
  S.runOne(g, null);
  t.ok(!S.dead.get('my_own') && g.locals.get('y').v === 1, 'declared here too: its own local');
  r = go('if ( Their_Script.state == 0 )\nset y to 1\nendif');
  t.ok(!r.dead && r.y === 1, 'written out: their_script.state: ' + JSON.stringify(r));
  r = go('player->AddItem state 1\nset y to 1');
  t.ok(!r.dead && r.y === 1, 'an id argument: ' + JSON.stringify(r));
  S.state.globals.set('state', { v: 2, kind: 'short' });
  r = go('if ( state == 2 )\nset y to 1\nendif');
  t.ok(!r.dead && r.y === 1, 'a global of that name: ' + JSON.stringify(r));
  S.state.globals.delete('state');
  // A name no script loaded declares: as before (its text).
  r = go('if ( nobody == 0 )\nset y to 1\nendif');
  t.ok(!r.dead, 'no script declares it: as before: ' + JSON.stringify(r));

  // 4. Dialogue results: the stop goes to the Log with the result's line (`runResult`).
  const who = locals => ({ id: 'speaker', inst: { locals }, t: null });
  const result = (text, locals) => { const from = S.log.length; T.runResult(text, who(locals), 'info1'); return S.log.slice(from).map(l => l.kind + ': ' + l.text); };
  let L = result('set n to 5\r\nif ( a-1 > 0 )\r\nset n to 6\r\nendif', new Map([['a', { kind: 'short', v: 7 }], ['n', { kind: 'short', v: 0 }]]));
  t.ok(L.length === 1 && L[0].startsWith("error: 'a-1' in an if: " + glued) && L[0].endsWith('(line 2 of the result: if ( a-1 > 0 ))'), 'a result\'s glued minus: logged: ' + JSON.stringify(L));
  const mine = new Map([['n', { kind: 'short', v: 0 }]]);
  L = result('if ( state == 1 )\r\nset n to 6\r\nendif', mine);
  t.ok(L.length === 1 && L[0].startsWith('error: ' + theirs + 'stops the script') && mine.get('n').v === 0, 'a result\'s bare other-script local: logged: ' + JSON.stringify(L));
  // The speaker's own local of that name: no stop.
  const spk = new Map([['state', { kind: 'short', v: 1 }], ['n', { kind: 'short', v: 0 }]]);
  L = result('if ( state == 1 )\r\nset n to 6\r\nendif', spk);
  t.ok(!L.length && spk.get('n').v === 6, 'the speaker\'s own local: ' + JSON.stringify(L));
  CP.forced = {};
};
