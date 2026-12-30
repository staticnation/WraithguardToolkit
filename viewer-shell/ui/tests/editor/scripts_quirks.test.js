/* The MWScript runner as Morrowind.exe's interpreter behaves (73_wg_scripts.js, cs-ghidra/archive/r12.md):
   a script that errors is dead for the session, int/float values, 32-bit floats, wrapped shorts
   and longs, MenuMode, OnActivate read and cleared, StopScript/StartScript keeping locals,
   GetDistance's FLT_MAX, PlaceAt with no count, one comparator, `ref->` that is not there. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [
    { kind: 'ext', gx: 0, gy: 0, name: 'Seyda Neen', refs: [ref('a_obj', 'ka', [0, 0, 0]), ref('b_obj', 'kb', [3, 4, 0])] },
    { kind: 'int', name: 'Room', refs: [ref('c_obj', 'kc', [0, 0, 0])] },
  ];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    document: { activeElement: null }, $: s => s === '#p_hour' ? hour : null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: { origin: [0, 0], cells }, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  S._dt = 3;
  const learn = (id, body) => S.learn(id, { id, text: 'begin ' + id + '\n' + body + '\nend' });
  const glob = id => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); return g; };
  const run = (id, n = 1) => { const g = glob(id); for (let i = 0; i < n; i++) S.runOne(g, null); return g; };
  const L = (g, n) => g.locals.get(n).v;
  const obj = (id, key, script) => { const it = { key, id, script, locals: null, cell: '0,0' }; S.inst.set(key, it); S._instV++; return it; };

  // 1. An errored script is dead for the session, for every ref using it; the log says so once.
  learn('boom', 'short n\nset n to n + 1\nset n to 5 / ( n - n )');
  const o1 = obj('a_obj', 'ka', 'boom'), o2 = obj('b_obj', 'kb', 'boom');
  for (let i = 0; i < 3; i++) { S.runOne(o1, o1); S.runOne(o2, o2); }
  t.ok(S.dead.has('boom'), 'dead after its error');
  t.ok(L(o1, 'n') === 1 && !o2.locals, 'it ran once on the first ref and never on the second: ' + (o1.locals && L(o1, 'n')));
  t.ok(S.log.filter(l => l.script === 'boom' && l.kind === 'error').length === 1 && S.mwErr.get('boom') === 1, 'one error line, one count');
  S.dead.clear();

  // 2. Division by zero kills the script: int, float and a zero float variable.
  for (const [k, body] of [['dz1', 'short a\nset a to 4 / 0'], ['dz2', 'float f\nset f to 4.5 / 0.0'], ['dz3', 'float z\nfloat f\nset f to 1 / z']]) {
    learn(k, body); run(k); t.ok(S.dead.has(k) && /division by zero/.test(S.dead.get(k)), k + ' is dead: ' + S.dead.get(k));
  }

  // 3. int/int truncates, a function's result and a float local are floats, int + - * wrap to 32 bits.
  learn('ar', 'short a\nlong l\nfloat f\nfloat h\nfloat g\nlong w\nlong m\nset h to 2\nset a to 7 / 2\nset f to 7 / 2\nset g to 7 / 2.0\nset l to 0 - 7 / 2\nset f to f + 0\nset w to 2147483647 + 1\nset m to 65536 * 65536 + 3\nshort q\nset q to 7 / h');
  let g = run('ar');
  t.ok(L(g, 'a') === 3, '7 / 2 is 3 (int / int)');
  t.ok(L(g, 'g') === 3.5, '7 / 2.0 is 3.5');
  t.ok(L(g, 'l') === -3, '-7 / 2 truncates toward zero');
  t.ok(L(g, 'w') === -2147483648 && L(g, 'm') === 3, 'int overflow wraps: ' + L(g, 'w') + ' ' + L(g, 'm'));
  t.ok(L(g, 'q') === 3, '7 / a float local is float division, then the short keeps 3');
  learn('fr', 'float f\nfloat e\nfloat k\nset f to GetSecondsPassed / 2\nset e to 7 / 2\nset k to 3 * GetSecondsPassed / 2');
  g = run('fr');
  t.ok(L(g, 'f') === 1.5, 'a function result is a float: GetSecondsPassed (3) / 2 = 1.5');
  t.ok(L(g, 'e') === 3, 'but 7 / 2 stored in a float is still 3');
  t.ok(L(g, 'k') === 4.5, '3 * float / 2 is float');

  // 4. Math.fround on every float write; a literal stays a double, so == 0.1 fails.
  S.state.globals.set('gf', { v: 0, kind: 'f' });
  S.state.globals.set('gs', { v: 0, kind: 's' });
  learn('fl', 'float f\nshort r\nshort s\nlong l\nset f to 0.1\nset gf to 0.1\nif ( f == 0.1 )\nset r to 1\nendif\nset s to 40000\nset l to 3000000000\nset gs to 40000');
  g = run('fl');
  t.ok(L(g, 'f') === Math.fround(0.1) && L(g, 'f') !== 0.1, 'a float local is 32-bit');
  t.ok(S.state.globals.get('gf').v === Math.fround(0.1), 'a float global is 32-bit');
  t.ok(L(g, 'r') === 0, 'f == 0.1 is false after set f to 0.1, as in the game');
  // 5. shorts wrap to 16 bits, longs to 32.
  t.ok(L(g, 's') === -25536, 'short 40000 is -25536: ' + L(g, 's'));
  t.ok(L(g, 'l') === -1294967296, 'long 3000000000 wraps: ' + L(g, 'l'));
  t.ok(S.state.globals.get('gs').v === 40000, 'a short global is a float in the record: cut on the read, not wrapped');
  // r107 2: every global is a 32-bit float whatever its kind, uncut; an expression reads a short or long one cut toward zero.
  S.state.globals.set('gl', { v: 0, kind: 'l' });
  learn('gw', 'long a\nshort b\nfloat c\nset gl to 16777217\nset a to gl\nset gs to -2.75\nset b to gs\nset c to gs');
  g = run('gw');
  t.ok(S.state.globals.get('gl').v === 16777216 && L(g, 'a') === 16777216, 'a long global over 2^24 loses its last digit: ' + L(g, 'a'));
  t.ok(S.state.globals.get('gs').v === -2.75 && L(g, 'b') === -2 && L(g, 'c') === -2, 'a short global keeps -2.75, read as -2: ' + [L(g, 'b'), L(g, 'c')]);
  // r107 3: Fall on the player: its present height (the eye less the camera height) is where it falls from; the walk takes over.
  {
    const w = { ground: true, vz: 0, z0: null };
    ctx.App.R = { walkSt: w, noclip: false, _eye: () => [0, 0, 616] };
    learn('fa', 'player->Fall');
    run('fa');
    t.ok(w.ground === false && w.z0 === 500 && w.vz === 0, 'Fall: off the ground, falling from 500: ' + JSON.stringify(w));
    ctx.App.R = null;
  }
  // ref.var writes are 32-bit floats too, and wrapped.
  learn('tgt', 'float x\nshort y');
  const tg = run('tgt'); S.runOne(tg, null);
  learn('wr', 'set tgt.x to 0.1\nset tgt.y to 70000');
  run('wr');
  t.ok(L(tg, 'x') === Math.fround(0.1) && L(tg, 'y') === 4464, 'ref.var: fround and int16: ' + L(tg, 'x') + ' ' + L(tg, 'y'));

  // 6. MenuMode: 1 while a MessageBox with buttons or the game's dialogue (In game tab) is open.
  learn('mm', 'short m\nset m to MenuMode');
  g = run('mm'); t.ok(L(g, 'm') === 0, 'MenuMode 0 with nothing open');
  S.msg = { run: g, text: 'x', buttons: ['ok'] }; g = run('mm'); t.ok(L(g, 'm') === 1, 'MenuMode 1 with a MessageBox up'); S.msg = null;
  const dial = { hidden: false };
  ctx.WgDial = { E: { dial }, view: 'play' };
  g = run('mm'); t.ok(L(g, 'm') === 1, 'MenuMode 1 with the Dialogue window\'s In game tab open');
  dial.hidden = true; g = run('mm'); t.ok(L(g, 'm') === 0, 'and 0 once it is closed');
  delete ctx.WgDial;

  // 7. OnActivate reads and clears on the call; it is not consumed by a script that never asks.
  learn('oa', 'short n\nshort a\nshort b\nif ( n == 0 )\nset n to 1\nreturn\nendif\nset a to OnActivate\nset b to OnActivate');
  const oa = obj('a_obj', 'ka', 'oa'); oa._activate = true;
  S.runOne(oa, oa); t.ok(oa._activate === true, 'a run that returns before OnActivate leaves the flag');
  S.runOne(oa, oa);
  t.ok(L(oa, 'a') === 1 && L(oa, 'b') === 0 && oa._activate === false, 'the next run reads it once and clears it: ' + L(oa, 'a') + L(oa, 'b'));
  learn('oag', 'short a\nset a to OnActivate');
  oa._activate = true; g = run('oag'); t.ok(L(g, 'a') === 0 && oa._activate === true, 'a script with no ref reads 0 and leaves the flag');

  // 8. StopScript then StartScript keeps the locals.
  learn('cnt', 'short n\nset n to n + 1');
  g = run('cnt', 3); t.ok(L(g, 'n') === 3, 'counted three');
  learn('ctl', 'StopScript cnt\nStartScript cnt');
  run('ctl');
  t.ok(S.globalRun.has('cnt') && S.globalRun.get('cnt').locals && L(S.globalRun.get('cnt'), 'n') === 3, 'restarted with n = 3');
  S.runOne(S.globalRun.get('cnt'), null); t.ok(L(S.globalRun.get('cnt'), 'n') === 4, 'and counts on');

  // 9. GetDistance: FLT_MAX for an unresolved target or one in another cell; the real distance otherwise; 0 with no ref.
  learn('gd', 'float d\nfloat e\nfloat f\nset d to GetDistance nowhere_obj\nset e to GetDistance c_obj\nset f to GetDistance b_obj');
  const gd = obj('a_obj', 'ka', 'gd'); S.runOne(gd, gd);
  t.ok(L(gd, 'd') === Math.fround(3.4028235e38), 'unresolved target: FLT_MAX');
  t.ok(L(gd, 'e') === Math.fround(3.4028235e38), 'a target in an interior, from the exterior: FLT_MAX');
  t.ok(L(gd, 'f') === 5, 'a target in the same cell: the distance');
  learn('gd0', 'float d\nset d to GetDistance b_obj');
  g = run('gd0'); t.ok(L(g, 'd') === 0, 'no executing ref: 0');

  // 10. PlaceAtPC / PlaceAtMe with a count of 0 or less places nothing.
  S.placed = [];
  learn('pl', 'PlaceAtPC "rock" 0 10 0\nPlaceAtPC "rock" -2 10 0\nPlayer->PlaceAtMe "rock" 0 10 0');
  run('pl'); t.ok(S.placed.length === 0, 'nothing placed for 0 and -2');
  learn('pl2', 'PlaceAtPC "rock" 2 10 0');
  run('pl2'); t.ok(S.placed.length === 2, 'a count of 2 places 2');

  // 11. The while guard says the game would hang.
  learn('hang', 'short n\nwhile ( 1 )\nset n to n + 1\nendwhile');
  run('hang');
  t.ok(S.dead.has('hang') && /game would hang/.test(S.dead.get('hang')), 'the guard: ' + S.dead.get('hang'));

  // 12. One comparator a condition: `1 < 2 < 0` is `1 < 2`, true.
  learn('cmp', 'short r\nif ( 1 < 2 < 0 )\nset r to 1\nendif');
  g = run('cmp'); t.ok(L(g, 'r') === 1, 'the second comparator is dropped');

  // 13. `ref->` with nothing placed: said once per script and id.
  learn('gh', 'ghost_obj->Disable');
  g = glob('gh'); for (let i = 0; i < 3; i++) S.runOne(g, null);
  t.ok(S.log.filter(l => l.script === 'gh' && /not in the scene/.test(l.text)).length === 1, 'the missing ref is said once');

  // Reset forgets the dead and the kept locals.
  S.reset(false);
  t.ok(!S.dead.size && !S._kept.size, 'Reset clears the dead scripts');
};
