/* A dialogue result with a mistake, in Play, as the game runs it (cs-ghidra/archive/r112_dialogue_leftovers.md §6;
   95_wg_play_talk.js `runResult`, with the `fate` the engine's check answers on the line, editcore `mwscript::Fate`):
   1. a line that starts with no function ends the compile: the lines before it run, it and the rest do not, said in the
      Log first (on the first line nothing runs);
   2. any other mistake refuses the whole result: not one line of it runs;
   3. no fate: the result runs whole, as before;
   4. the line said passes its fate on (`say`). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    document: { activeElement: null, getElementById: () => null }, $: s => s === '#p_hour' ? hour : null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: { origin: [0, 0], cells: [] }, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('19_wg_codepatch.js'), ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  vm.runInContext(src('95_wg_play_talk.js'), ctx);
  const S = ctx.WgScripts, T = ctx.WgTalk;
  S.drawLog = S.drawState = S.drawMsg = () => {};

  const locals = () => new Map([['n', { kind: 'short', v: 0 }], ['m', { kind: 'short', v: 0 }], ['a', { kind: 'short', v: 7 }]]);
  const run = (text, fate) => {
    const l = locals(), from = S.log.length;
    T.runResult(text, { id: 'speaker', inst: { locals: l }, t: null }, 'info1', fate);
    return { n: l.get('n').v, m: l.get('m').v, log: S.log.slice(from).map(x => x.kind + ': ' + x.text) };
  };
  const cutBefore = 'error: the game stops compiling this result at a line that starts with no function: the lines before it run, it and the rest do not';

  // 1. The cut: what comes before the line runs, the line and the rest do not.
  let r = run('set n to 1\nCLEAN?\nset m to 2', { line: 2, kind: 'cut', runs: 'before', why: "Unknown object ID 'CLEAN' found!" });
  t.ok(r.n === 1 && r.m === 0, 'a cut runs the lines before it only: ' + JSON.stringify(r));
  t.ok(r.log.length === 1 && r.log[0] === cutBefore + " (line 2 of the result: CLEAN?; Unknown object ID 'CLEAN' found!)", 'the cut said in the Log: ' + JSON.stringify(r.log));
  // CR LF lines are numbered as the check numbers them.
  r = run('set n to 1\r\nset m to 3\r\nCLEAN?\r\nset n to 2', { line: 3, kind: 'cut', runs: 'before', why: 'x' });
  t.ok(r.n === 1 && r.m === 3, 'CR LF: cut at its third line: ' + JSON.stringify(r));
  // Inside an if: the lines before the cut still run.
  r = run('if ( n == 0 )\nset n to 3\nCLEAN?\nset m to 4\nendif', { line: 3, kind: 'cut', runs: 'before', why: 'x' });
  t.ok(r.n === 3 && r.m === 0, 'a cut inside an if: ' + JSON.stringify(r));
  // The Log line comes before what the kept lines say.
  r = run('set n to 5\nif ( a-1 > 0 )\nset m to 1\nendif\nCLEAN?', { line: 5, kind: 'cut', runs: 'before', why: 'x' });
  t.ok(r.log.length === 2 && r.log[0].startsWith(cutBefore) && /'a-1' in an if/.test(r.log[1]) && r.n === 5, 'the game\'s compile error first, then what runs: ' + JSON.stringify(r.log));
  // On the first line, nothing runs.
  r = run('CLEAN?\nset n to 1', { line: 1, kind: 'cut', runs: 'nothing', why: 'x' });
  t.ok(r.n === 0 && r.log.length === 1 && r.log[0].includes('no line comes before it, so nothing runs'), 'a cut on the first line runs nothing: ' + JSON.stringify(r));

  // 2. Refused: not even the lines before the mistake run.
  r = run('set n to 1\nAddItem nothing_item 1\nset m to 2', { line: 2, kind: 'refused', runs: 'nothing', why: "The object ID 'nothing_item' is not valid!" });
  t.ok(r.n === 0 && r.m === 0, 'a refused result runs nothing: ' + JSON.stringify(r));
  t.ok(r.log.length === 1 && r.log[0] === "error: the game refuses this result: not one line of it runs (line 2 of the result: AddItem nothing_item 1; The object ID 'nothing_item' is not valid!)", 'the refusal said in the Log: ' + JSON.stringify(r.log));

  // 3. No fate (it compiles, or no engine check): the whole result runs.
  r = run('set n to 1\nset m to 2');
  t.ok(r.n === 1 && r.m === 2 && !r.log.length, 'no fate: all of it runs: ' + JSON.stringify(r));

  // 4. `say` hands the line's fate to `runResult`.
  let got = null;
  const keep = T.runResult;
  T.runResult = (s, w, id, fate) => { got = { s, id, fate }; return true; };
  T.draw = () => {}; T.dropLinks = () => {}; T.who = { id: 'speaker', name: 'Speaker' }; T.log = [];
  const fate = { line: 2, kind: 'refused', runs: 'nothing', why: 'x' };
  T.say({ id: 'info9', text: '', script: 'a\nb', fate }, 'Topic');
  t.ok(got && got.id === 'info9' && got.fate === fate, 'say passes the line\'s fate: ' + JSON.stringify(got));
  T.runResult = keep;
};
