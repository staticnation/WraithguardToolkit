/* The MWScript runner against r22 (cs-ghidra/archive/r22.md, 73_wg_scripts.js): AddItem adds |n| and 0 adds 1,
   RemoveItem of 0 or less removes nothing; GetSquareRoot in an expression needs a local >= 0 or the script
   dies; Random is rand() % n (15-bit, zero is a divide fault); the frame's dt clamps at 0.2; a deleted
   reference runs no script while a disabled one does. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
  const scene = { origin: [0, 0], cells: [{ kind: 'ext', gx: 0, gy: 0, name: 'x', refs: [] }] };
  let step = null;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: f => { step = f; return 1; }, cancelAnimationFrame() {},
    document: { activeElement: null }, $: s => s === '#p_hour' ? hour : null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: scene, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  const realFrame = S.frame;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  const learn = (id, body) => S.learn(id, { id, text: 'begin ' + id + '\n' + body + '\nend' });
  const run = (id) => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); S.runOne(g, null); return g; };
  const L = (g, n) => g.locals.get(n).v;
  const A = { items: new Map(), hp: 1, mp: 1, fp: 1 };
  S.actorOf = () => A;
  const items = () => A.items.get('gold') || 0;
  const said = (kind, re) => S.log.some(l => l.kind === kind && re.test(l.text || l.msg || JSON.stringify(l)));

  // 1. AddItem adds |n|; 0 adds 1 and logs the game's line; RemoveItem of 0 or less removes nothing.
  learn('ai1', 'AddItem "gold" 5');
  run('ai1'); t.ok(items() === 5, 'AddItem 5: ' + items());
  learn('ai2', 'AddItem "gold" -2');
  run('ai2'); t.ok(items() === 7, 'AddItem -2 adds 2, never removes: ' + items());
  learn('ai3', 'AddItem "gold" 0');
  run('ai3'); t.ok(items() === 8, 'AddItem 0 adds 1: ' + items());
  t.ok(said('warn', /Count of 0 not allowed on items/), 'the log says "Count of 0 not allowed on items"');
  learn('ri0', 'RemoveItem "gold" 0');
  run('ri0'); t.ok(items() === 8, 'RemoveItem 0 removes nothing: ' + items());
  learn('ri1', 'RemoveItem "gold" -3');
  run('ri1'); t.ok(items() === 8, 'RemoveItem -3 removes nothing: ' + items());
  learn('ri2', 'RemoveItem "gold" 3');
  run('ri2'); t.ok(items() === 5, 'RemoveItem 3: ' + items());
  learn('ri3', 'RemoveItem "gold" 99');
  run('ri3'); t.ok(items() === 0, 'RemoveItem past the count empties the stack: ' + items());
  // The last one removed is no longer worn (code audit 2026-12-27: a lockpick left in `equipped` took the player's Use).
  A.items.set('pick', 1); A.equipped = new Set(['pick']);
  learn('ri4', 'RemoveItem "pick" 1');
  run('ri4'); t.ok(!A.items.has('pick') && !A.equipped.has('pick'), 'RemoveItem of the last one unequips it: ' + JSON.stringify([...A.equipped]));
  A.items.set('ring', 3); A.equipped.add('ring');
  learn('ri5', 'RemoveItem "ring" 0'); run('ri5'); t.ok(A.equipped.has('ring'), 'RemoveItem 0 leaves it on');
  learn('ri6', 'RemoveItem "ring" 1'); run('ri6');
  t.ok(A.items.get('ring') === 2 && !A.equipped.has('ring'), 'RemoveItem of one of three worn: taken off, two left');

  // 2. GetSquareRoot in an expression: a local >= 0 works; negative, literal, global kill the script.
  learn('sq1', 'float r\nfloat x\nset x to 16\nset r to GetSquareRoot x');
  let g = run('sq1'); t.ok(L(g, 'r') === 4 && !S.dead.has('sq1'), 'sqrt of a local 16 is 4');
  learn('sq2', 'float r\nfloat x\nset x to 0 - 4\nset r to GetSquareRoot x');
  run('sq2'); t.ok(S.dead.has('sq2'), 'a negative local kills the script');
  learn('sq3', 'float r\nset r to GetSquareRoot 16');
  run('sq3'); t.ok(S.dead.has('sq3'), 'a literal kills the script (not a local)');
  S.state.globals.set('gx', { v: 9, kind: 'f' });
  learn('sq4', 'float r\nset r to GetSquareRoot gx');
  run('sq4'); t.ok(S.dead.has('sq4'), 'a global kills the script (not a local)');
  // With a parenthesis (r108 §3, Tamriel Rebuilt's line): the root of the first value in it alone, the rest worked out on the root.
  learn('sq5', 'float r\nfloat luck\nset luck to 400\nset r to GetSquareRoot ( ( luck / 10 ) + 1 )');
  g = run('sq5'); t.ok(L(g, 'r') === 3 && !S.dead.has('sq5'), 'GetSquareRoot ( ( luck / 10 ) + 1 ) of 400 is sqrt(400) / 10 + 1 = 3, not sqrt(41): ' + L(g, 'r'));
  learn('sq6', 'float r\nfloat luck\nset luck to 9\nset r to 2 * GetSquareRoot ( luck + 1 )');
  g = run('sq6'); t.ok(L(g, 'r') === 8, 'the grouping stays: 2 * ( sqrt(9) + 1 ) = 8: ' + L(g, 'r'));
  learn('sq7', 'float r\nfloat luck\nset luck to 16\nset r to GetSquareRoot(luck)\nif ( GetSquareRoot ( luck ) > 3 )\nset r to r + 1\nendif');
  g = run('sq7'); t.ok(L(g, 'r') === 5 && !S.dead.has('sq7'), 'glued to the name, and in a condition: ' + L(g, 'r'));
  learn('sq8', 'float r\nset r to GetSquareRoot ( gx + 1 )');
  run('sq8'); t.ok(S.dead.has('sq8'), 'a parenthesis whose first value is a global kills the script');
  learn('sq9', 'float r\nfloat luck\nset luck to 0 - 4\nset r to GetSquareRoot ( luck + 20 )');
  run('sq9'); t.ok(S.dead.has('sq9'), 'a negative first value kills the script, whatever the rest adds');

  // 3. Random: n = 0 is a divide fault; n above 32767 never reaches the top; negative n gives 0..|n|-1.
  learn('rz', 'short r\nset r to Random 0');
  run('rz'); t.ok(S.dead.has('rz'), 'Random 0 kills the script: ' + S.dead.get('rz'));
  learn('rb', 'long r\nset r to Random 100000');
  const realRandom = Math.random;
  const top = (v) => { ctx.Math = Object.create(Math); ctx.Math.random = () => v; };
  top(0.9999999);
  g = run('rb'); t.ok(L(g, 'r') === 32767, 'Random 100000 at the top of the generator is 32767, not 99999: ' + L(g, 'r'));
  learn('rn', 'long r\nset r to Random 0 - 5');
  g = run('rn'); t.ok(L(g, 'r') >= 0 && L(g, 'r') < 5, 'Random -5 is 0..4: ' + L(g, 'r'));
  learn('rs', 'long r\nset r to Random 6');
  ctx.Math = Math;
  let max = -1, min = 99; for (let i = 0; i < 300; i++) { const v = L(run('rs'), 'r'); max = Math.max(max, v); min = Math.min(min, v); }
  t.ok(min === 0 && max === 5, 'Random 6 covers 0..5: ' + min + '..' + max);
  void realRandom;

  // 4. The frame's dt clamps at 0.2 (a long stall), not 0.1.
  const dts = [];
  S.frame = dt => dts.push(dt);
  S.on = true; S.paused = false; S._sceneSeen = scene; S._lastRebuild = 0;
  S.loopRun(); S._last = 1000; step(1000 + 150); step(1000 + 150 + 5000);
  t.ok(Math.abs(dts[0] - 0.15) < 1e-9, '150 ms passes as 0.15: ' + dts[0]);
  t.ok(dts[1] === 0.2, 'a 5 s stall clamps to 0.2: ' + dts[1]);
  S.on = false;

  // 5. A deleted reference's script does not run; a disabled one does (r22 row 26).
  learn('cnt', 'short n\nset n to n + 1');
  const mk = (key) => { const it = { key, id: key, script: 'cnt', locals: null, cell: '0,0' }; S.inst.set(key, it); return it; };
  const live = mk('kl'), off = mk('kd'), gone = mk('kx');
  S.disabled.add('kd'); S.deleted.add('kx');
  // Reading a global script's local through its id (no reference): the unpatched game reads the READING script's own
  // local of the same type and place (cs-ghidra/archive/r33.md), logged once; writing works (the Morrowind Code Patch's fix 164).
  learn('gkeep', 'long first\nlong kept\nset first to 1\nset kept to 7');
  const gk = run('gkeep');
  learn('greader', 'long mine1\nlong mine2\nlong got\nset mine2 to 42\nset got to gkeep.kept\nset gkeep.kept to 9');
  const gr = run('greader');
  t.ok(L(gr, 'got') === 42 && L(gk, 'kept') === 9, 'gkeep.kept (its 2nd long) reads greader\'s 2nd long, 42; the write lands: ' + [L(gr, 'got'), L(gk, 'kept')]);
  t.ok(said('warn', /gkeep\.kept reads this script's own mine2/), 'logged');
  learn('greader2', 'float only\nset only to gkeep.kept');
  t.ok(L(run('greader2'), 'only') === 0, 'no long in its place: 0');
  // PlaySoundVP: the volume is not used.
  let vol = null; const realSound = S.sound; S.sound = (id, v) => { vol = v; };
  learn('psv', 'PlaySoundVP "Heart" 0.25 1.0'); run('psv');
  t.ok(vol === 1, 'PlaySoundVP plays at full volume: ' + vol);
  S.sound = realSound;
  // GetAngle on an NPC: the reference's own rotation, not the way the AI has turned it; SetAngle sets that own rotation.
  // MoveWorld on Z: speed + frame time every frame (the unpatched game; the Code Patch's fixes 143 and 175; cs-ghidra/archive/r34.md).
  S.actorDefs.set('guard_r34', { tag: 'NPC_' });
  const gref = { id: 'guard_r34', key: 'g34', pos: [0, 0, 0], rot: [0, 0, 0.5], scale: 1 };
  const guard = { id: 'guard_r34', key: 'g34', ref: gref };
  const box = { id: 'crate_r34', key: 'c34', ref: { id: 'crate_r34', key: 'c34', pos: [0, 0, 100], rot: [0, 0, 0], scale: 1 } };
  const N = v => ({ k: 'num', v }), W = v => ({ k: 'word', v });
  const call = (self, fn, args) => S.call({ fn, args, ref: null }, { run: { script: 'r34', locals: new Map() }, self });
  const deg = v => Math.round(v * 1000) / 1000;
  S.place(guard, { rot: [0, 0, 1.2] });   // the AI has turned it
  t.ok(deg(S.fn({ name: 'getangle', args: [W('z')] }, { run: { script: 'r34', locals: new Map() }, self: guard })) === deg(0.5 * 180 / Math.PI), 'GetAngle Z on an NPC: as placed, not as turned');
  call(guard, 'setangle', [W('z'), N(90)]);
  t.ok(deg(S.fn({ name: 'getangle', args: [W('z')] }, { run: { script: 'r34', locals: new Map() }, self: guard })) === 90, 'after SetAngle: the angle set');
  S._dt = 0.1; call(box, 'moveworld', [W('z'), N(50)]); call(box, 'moveworld', [W('x'), N(50)]);
  const bp = S.posOf(box);
  t.ok(Math.abs(bp[2] - 150.1) < 1e-9 && Math.abs(bp[0] - 5) < 1e-9, 'MoveWorld Z 50 at dt 0.1: +50.1 in one frame; X: +5 ' + bp);
  // r37 (cs-ghidra/archive/r37.md 1): SayDone is false while the reference's voice plays (it read the wrong key: always
  // true); StopSound stops the named sound, and also every voice and one-shot playing on that reference.
  const f = (self, name, args) => S.fn({ name, args: args || [] }, { run: { script: 'r37', locals: new Map() }, self });
  const Q = v => ({ k: 'str', v });
  call(guard, 'say', [Q('vo\\d\\m\\hlo_dm001.mp3'), Q('Hello')]);
  t.ok(f(guard, 'saydone') === 0, 'SayDone while it speaks: 0');
  call(guard, 'playsound3d', [Q('Door Open')]);
  t.ok(f(guard, 'getsoundplaying', [Q('Door Open')]) === 1, 'a one-shot plays');
  call(box, 'playsound3d', [Q('Door Open')]);
  call(guard, 'stopsound', [Q('Some Other Sound')]);
  t.ok(f(guard, 'saydone') === 1 && f(guard, 'getsoundplaying', [Q('Door Open')]) === 0, 'StopSound of another sound: its voice and one-shots stop too (SayDone 1)');
  t.ok(f(box, 'getsoundplaying', [Q('Door Open')]) === 1, 'another reference\'s sound plays on');
  // With no reference: only what was played with none (cs-ghidra/archive/r58_open.md 25).
  call(null, 'playsound', [Q('Door Open')]); call(null, 'stopsound', [Q('Door Open')]);
  t.ok(S.soundOn({ player: true }, 'Door Open') === false && f(box, 'getsoundplaying', [Q('Door Open')]) === 1, 'a global script stops its own PlaySound, no reference\'s sound');
  // PlayGroup and LoopGroup: the unpatched game's first slot alone, the lower body (cs-ghidra/archive/r37.md 1): mask 1.
  const plays = []; const realPlay = S.playAnim;
  S.playAnim = (key, group, loops, speed, by, o) => { plays.push([key, group, by, o && o.mask, loops, !!(o && o.queued), !!(o && o.fromLoopStart)]); return null; };
  call(guard, 'playgroup', [W('idle3'), N(1)]); call(guard, 'loopgroup', [W('idle4'), N(2), N(1)]);
  t.ok(plays.length === 2 && plays.every(p => p[3] === 1), 'PlayGroup and LoopGroup on the lower body: ' + JSON.stringify(plays));
  // cs-ghidra/archive/r70_open_rows.md: PlayGroup loops a looping group until something else is asked for; LoopGroup keeps its
  // count with flag 2; flag 2 does nothing for a play-once group (played as flag 0, queued).
  plays.length = 0;
  call(guard, 'playgroup', [W('idle3')]); call(guard, 'loopgroup', [W('idle4'), N(3), N(2)]);
  call(guard, 'playgroup', [W('knockdown'), N(2)]); call(guard, 'playgroup', [W('knockdown')]); call(guard, 'playgroup', [W('knockdown'), N(1)]);
  call(guard, 'loopgroup', [W('hit1'), N(3), N(2)]); call(guard, 'playgroup', [W('torch'), N(2)]);
  S.playAnim = realPlay;
  const lq = plays.map(p => [p[1], p[4], p[5]]);
  t.ok(lq[0][1] === Infinity && lq[0][2] === true, 'PlayGroup on a looping group loops until something else, queued by default ' + JSON.stringify(lq[0]));
  t.ok(lq[1][1] === 3 && lq[1][2] === false, 'LoopGroup 3 with flag 2: its three loops, at once ' + JSON.stringify(lq[1]));
  t.ok(lq[2][1] === 0 && lq[2][2] === true && lq[3][1] === 0 && lq[3][2] === true && lq[4][2] === false, 'PlayGroup with flag 2 on a play-once group: as flag 0 (once, queued); flag 1 at once ' + JSON.stringify(lq.slice(2, 5)));
  t.ok(lq[5][1] === 0 && lq[5][2] === true, 'LoopGroup on a play-once group with flag 2: once, as flag 0 ' + JSON.stringify(lq[5]));
  t.ok(lq[6][1] === Infinity && lq[6][2] === false, 'PlayGroup Torch with flag 2: loops, at once ' + JSON.stringify(lq[6]));
  t.ok(plays[6][6] === true && plays[0][6] === false && plays[1][6] === true, 'flag 2 on a looping group starts at Loop Start, flag 0 does not (r74 2.3) ' + JSON.stringify(plays.map(p => p[6])));
  // cs-ghidra/archive/r74_todo_guesses.md 2.4: kinds 2 to 7 have no loop counter; 2, 3, 4 at once whatever the flag; 5 takes
  // flag 1 alone; 6 (SpellCast) and 7 (HandToHand, the melee weapon groups) take none of flags 0 to 2.
  plays.length = 0;
  const realLog = S.log.length;
  S.playAnim = (key, group, loops, speed, by, o) => { plays.push([group, loops, !!(o && o.queued)]); return null; };
  call(guard, 'playgroup', [W('attack1')]); call(guard, 'loopgroup', [W('crossbow'), N(3)]); call(guard, 'playgroup', [W('shield'), N(2)]);
  t.ok(plays.length === 3 && plays.every(p => p[1] === 0 && p[2] === false), 'kinds 2, 3, 4 with flag 0 or 2: once, at once ' + JSON.stringify(plays));
  plays.length = 0;
  call(guard, 'playgroup', [W('pickprobe')]); call(guard, 'playgroup', [W('pickprobe'), N(2)]);
  t.ok(plays.length === 0, 'PickProbe with flag 0 or 2: nothing');
  call(guard, 'playgroup', [W('pickprobe'), N(1)]);
  t.ok(plays.length === 1 && plays[0][1] === 0 && plays[0][2] === false, 'PickProbe with flag 1: once, at once ' + JSON.stringify(plays));
  plays.length = 0;
  for (const g of ['spellcast', 'handtohand', 'weapononehand', 'weapontwohand', 'weapontwowide']) for (const f of [0, 1, 2]) call(guard, 'playgroup', [W(g), N(f)]);
  call(guard, 'loopgroup', [W('SpellCast'), N(2), N(1)]);
  t.ok(plays.length === 0, 'PlayGroup / LoopGroup SpellCast and the melee weapon groups: nothing ' + JSON.stringify(plays));
  t.ok(S.log.length > realLog, 'and said');
  S.playAnim = realPlay;
  S.globalRun.clear(); S.frame = realFrame;
  S.frame(0.016);
  t.ok(live.locals && L(live, 'n') === 1, 'a live ref ran');
  t.ok(off.locals && L(off, 'n') === 1, 'a disabled ref still runs');
  t.ok(!gone.locals, 'a deleted ref does not run');

  // RemoveItem with Play's copies (r73_reading_list §2.2, 95_wg_play_menus.js `WgCopies.remove`): the worn one taken off,
  // then a copy with data of its own, the last such moving into its place; as-new copies last.
  vm.runInContext(src('95_wg_play_menus.js'), ctx);
  const R = { items: new Map([['sword', 4]]), equipped: new Set(['sword']), _cond: new Map([['sword', 10]]), _spare: new Map([['sword', [{ c: 20 }, { c: 30 }]]]), hp: 1, mp: 1, fp: 1 };
  S.actorOf = () => R;
  learn('rc1', 'RemoveItem "sword" 1'); run('rc1');
  t.ok(R.items.get('sword') === 3 && !R.equipped.has('sword') && R._cond.get('sword') === 30 && JSON.stringify(R._spare.get('sword')) === '[{"c":20}]', 'RemoveItem 1: the worn damaged one went, the last copy with data in its place: ' + JSON.stringify([R._cond.get('sword'), R._spare.get('sword')]));
  learn('rc2', 'RemoveItem "sword" 2'); run('rc2');
  t.ok(R.items.get('sword') === 1 && !R._cond.has('sword') && !R._spare.has('sword'), 'RemoveItem 2: both with data before the as-new one: ' + JSON.stringify([...R.items]));
  learn('rc3', 'RemoveItem "sword" 5'); run('rc3');
  t.ok(!R.items.has('sword'), 'RemoveItem past the count: none left');
};
