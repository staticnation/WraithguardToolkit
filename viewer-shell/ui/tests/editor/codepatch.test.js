/* The Preview's Code Patch switches (19_wg_codepatch.js): every one off by default (the unpatched game), and each,
   switched on, changes only its own behavior - fix 20 (magnitude), 40 (a fist's Strength), 73 (race weight in the
   walk), 95 (StopSound), 132 (PlayGroup's slots), 143 (GetAngle), 164 (a global script's local), 175 (MoveWorld Z),
   96 (reach), 134 (the flee's stand), 24 (potions), 18 (Damage Fatigue's floor; Drain has none, r73), 74 (a cast's fatigue) - the record-following switch, and a Script Edit note names which
   game the Preview is showing. Fix 21 (Dispel) is listed here; what it changes is tested in magic.test.js. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const boxes = new Map();
  const document = { activeElement: null, getElementById: id => boxes.get(id) || null };
  const scene = { origin: [0, 0], cells: [{ kind: 'ext', gx: 0, gy: 0, name: 'x', refs: [] }] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: f => f(), clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} },
    document, $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: scene, R: null }, WgSound: { place: { on: false } },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(['19_wg_codepatch.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js'].map(src).join('\n'), ctx);
  const P = ctx.WgCodePatch, S = ctx.WgScripts, W = ctx.WgAI, C = ctx.WgCombat;
  S.drawLog = S.drawState = S.drawMsg = () => {};

  // ---- the switches: off with no page; a checkbox on turns one on; the settings carry one key each.
  t.ok(P.FIXES.every(([n]) => !P.on(n)), 'every switch is off by default (the unpatched game)');
  boxes.set('p_mcp175', { checked: true });
  t.ok(P.on(175) && !P.on(73), 'a ticked box switches its own fix on, and no other');
  boxes.clear();
  t.ok(P.settingKeys().length === P.FIXES.length + 1 && P.nativeKeys().every(([k, sel, kind]) => /^mcp_/.test(k) && /^#p_mcp(\d+|_follow)$/.test(sel) && kind === 'bool'), 'one setting and one viewport key per switch, and the follow switch');
  t.ok(new Set(P.nativeKeys().map(r => r[0])).size === P.FIXES.length + 1, 'the viewport keys are distinct');
  const f21 = P.FIXES.find(([n]) => n === 21);
  t.ok(f21 && f21[1] === 'mcp_dispel' && /not the game's/.test(f21[3]) && /unpatched: one chance shared by every Dispel/.test(f21[3]) && !P.on(21),
    'fix 21 (Dispel): its own switch, off by default, its label saying it is not the game\'s rule');

  // ---- "Follow the Code Patch's record": off, nothing changes; on, each switch is what the record applied.
  const ev = []; const mk = id => { const b = { checked: false, dispatchEvent: e => ev.push(id) }; boxes.set(id, b); return b; };
  for (const [n] of P.FIXES) mk(P.id(n));
  boxes.get('p_mcp175').checked = true;
  const follow = mk('p_mcp_follow');
  t.ok(P.fromRecord([20, 132]) === null && P.on(175) && !P.on(20), 'follow off: the record changes nothing');
  follow.checked = true;
  const changed = P.fromRecord([20, 132, 999]);
  t.ok(changed === 3 && P.on(20) && P.on(132) && !P.on(175) && ev.length === 3, 'follow on: 20 and 132 on, 175 off, a change event each (' + changed + ')');
  t.ok(P.fromRecord(undefined) === null, 'no record: nothing');
  boxes.clear();

  // ---- Script Edit's note: which game the Preview shows; a fix with no switch is left as it is.
  const note = 'MoveWorld Z: ... unless the player has the Morrowind Code Patch (fix 175)';
  t.ok(/shows the unpatched game; switch fix 175 on/.test(P.annotate(note)), 'off: the note says the Preview is unpatched');
  P.forced[175] = true;
  t.ok(/shows the patched game \(fix 175 switched on\)/.test(P.annotate(note)), 'on: the note says the Preview is patched');
  t.ok(P.annotate('Local 70: ... Code Patch (fix 103)') === 'Local 70: ... Code Patch (fix 103)', 'fix 103 has no switch: unchanged');
  t.ok(/shows the unpatched game; switch fix 141 on/.test(P.annotate('Random 512: ... Code Patch (fix 141)')), 'fix 141 (Random) has its switch now');
  P.forced = {};

  // ---- scripts: MoveWorld Z, GetAngle, StopSound, PlayGroup, a global script's local.
  S.actorDefs.set('guard_mcp', { tag: 'NPC_' });
  const guard = { id: 'guard_mcp', key: 'g1', ref: { id: 'guard_mcp', key: 'g1', pos: [0, 0, 0], rot: [0, 0, 0.5], scale: 1 } };
  const box = { id: 'crate_mcp', key: 'c1', ref: { id: 'crate_mcp', key: 'c1', pos: [0, 0, 100], rot: [0, 0, 0], scale: 1 } };
  const N = v => ({ k: 'num', v }), Wd = v => ({ k: 'word', v }), Q = v => ({ k: 'str', v });
  const call = (self, fn, args) => S.call({ fn, args, ref: null }, { run: { script: 'mcp', locals: new Map() }, self });
  const f = (self, name, args) => S.fn({ name, args: args || [] }, { run: { script: 'mcp', locals: new Map() }, self });
  S._dt = 0.1;
  call(box, 'moveworld', [Wd('z'), N(50)]);
  t.ok(Math.abs(S.posOf(box)[2] - 150.1) < 1e-9, 'MoveWorld Z unpatched: speed + dt in one frame');
  P.forced[175] = true; call(box, 'moveworld', [Wd('z'), N(50)]); P.forced = {};
  t.ok(Math.abs(S.posOf(box)[2] - 155.1) < 1e-9, 'fix 175 on: speed x dt');

  S.place(guard, { rot: [0, 0, 1.2] });
  const deg = v => Math.round(v * 1000) / 1000;
  t.ok(deg(f(guard, 'getangle', [Wd('z')])) === deg(0.5 * 180 / Math.PI), 'GetAngle unpatched: as placed');
  P.forced[143] = true;
  t.ok(deg(f(guard, 'getangle', [Wd('z')])) === deg(1.2 * 180 / Math.PI), 'fix 143 on: as it faces now');
  P.forced = {};

  call(guard, 'say', [Q('vo\\x.mp3'), Q('Hi')]); call(guard, 'playsound3d', [Q('Door Open')]);
  P.forced[95] = true; call(guard, 'stopsound', [Q('Some Other Sound')]);
  t.ok(f(guard, 'saydone') === 0 && f(guard, 'getsoundplaying', [Q('Door Open')]) === 1, 'fix 95 on: StopSound of another sound leaves the voice and the door');
  call(guard, 'stopsound', [Q('Door Open')]); P.forced = {};
  t.ok(f(guard, 'getsoundplaying', [Q('Door Open')]) === 0 && f(guard, 'saydone') === 0, 'fix 95 on: the sound named stops, the voice plays on');
  call(guard, 'stopsound', [Q('Some Other Sound')]);
  t.ok(f(guard, 'saydone') === 1, 'unpatched: StopSound stops the voice too');

  const masks = []; S.playAnim = (key, group, loops, speed, by, o) => { masks.push(o && o.mask); return null; };
  call(guard, 'playgroup', [Wd('idle3'), N(1)]);
  P.forced[132] = true; call(guard, 'playgroup', [Wd('idle4'), N(1)]); P.forced = {};
  t.ok(masks.join() === '1,15', 'PlayGroup: the lower body unpatched, the whole body with fix 132: ' + masks.join());

  S.learn('mcpglob', { id: 'mcpglob', text: 'begin mcpglob\nshort g\nset g to 7\nend' });
  S.learn('mcpread', { id: 'mcpread', text: 'begin mcpread\nshort mine\nshort got\nset got to mcpglob.g\nend' });
  const run = id => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); S.runOne(g, null); return g; };
  run('mcpglob');
  const r1 = run('mcpread');
  t.ok(r1.locals.get('got').v === 0, 'unpatched: mcpglob.g reads the reader\'s own short in its place (mine, 0)');
  P.forced[164] = true; const r2 = run('mcpread'); P.forced = {};
  t.ok(r2.locals.get('got').v === 7, 'fix 164 on: the global script\'s own local, 7');

  // ---- the magnitude roll: the top draw alone reaches the top unpatched; with fix 20 every value is as likely.
  const top = (on) => { P.forced[20] = on; const seen = new Set(); for (let i = 0; i < 32768; i += 1) { C.rng = () => i / 32768; seen.add(C.roll(5, 10)); } P.forced = {}; return seen; };
  const off = []; for (let i = 0; i < 32768; i += 1) { C.rng = () => i / 32768; if (C.roll(5, 10) === 10) off.push(i); }
  t.ok(off.length === 1 && off[0] === 32767, 'unpatched: 10 only on the top draw');
  P.forced[20] = true; const counts = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 32768; i += 1) { C.rng = () => i / 32768; counts[C.roll(5, 10) - 5] += 1; } P.forced = {};
  t.ok(Math.max(...counts) - Math.min(...counts) <= 1 && top(true).size === 6, 'fix 20 on: 5 to 10 equally likely ' + counts.join());

  // ---- the walk: a Nord's race weight in it unpatched, none with fix 73.
  const nord = { move: { speed: 50, athletics: 50, weight: 1.25 } }, plain = { move: { speed: 50, athletics: 50 } };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  t.ok(near(W.speeds(nord).walk, W.speeds(plain).walk * 1.25), 'unpatched: the race weight in the walk');
  P.forced[73] = true;
  t.ok(near(W.speeds(nord).walk, W.speeds(plain).walk), 'fix 73 on: no race term');
  P.forced = {};

  // ---- a fist: x Strength / 40 with fix 40 (the unpatched damage at 40 Strength).
  const fighter = str => ({ fight: { sheet: { attrs: [str, 40, 40, 40, 40, 40, 40, 40] }, gear: {} } });
  const attrWas = C.attr; C.attr = (A, i) => A.fight.sheet.attrs[i];
  const D = { fight: { sheet: { attrs: [40, 40, 40, 40, 40, 40, 40, 40] }, gear: {} } };
  const sw = { lo: 10, hi: 10, fist: true };
  const plainHit = C.damage(fighter(100), D, sw, 1).fatigue;
  P.forced[40] = true;
  const strong = C.damage(fighter(100), D, sw, 1).fatigue, even = C.damage(fighter(40), D, sw, 1).fatigue;
  P.forced = {};
  t.ok(plainHit === 10 && near(strong, 25) && near(even, 10), 'a fist: 10 unpatched; with fix 40, 25 at Strength 100 and 10 at 40 (' + [plainHit, strong, even] + ')');

  // ---- fix 96: a weapon's reach under 1 counts as 1 unpatched, as it is patched.
  const C2 = C.weapon; C.weapon = () => ({ reach: 0.5 });
  const d0 = C.g('fCombatDistance');
  const rOff = C.reach({}); P.forced[96] = true; const rOn = C.reach({}); P.forced = {};
  C.weapon = C2;
  t.ok(near(rOff, d0) && near(rOn, 0.5 * d0), 'fix 96: reach 0.5 counts as 1 unpatched, as 0.5 patched (' + [rOff, rOn] + ')');

  // Bare hands: their own reach, but 1 while Play's player has a spell chosen (0x5584f5); patched, their own always.
  const gs = C.g; C.weapon = () => null; C.g = k => k === 'fHandToHandReach' ? 0.7 : gs.call(C, k);
  const hands = [C.reach({ key: 'n' }), C.reach({ key: 'player' }), C.reach({ key: 'player', readySpell: 'spark' })];
  P.forced[96] = true; hands.push(C.reach({ key: 'player', readySpell: 'spark' })); P.forced = {};
  C.g = gs; C.weapon = C2;
  t.ok([0.7, 0.7, 1, 0.7].every((v, i) => near(hands[i], v * d0)), 'bare hands with a spell chosen reach 1 unpatched (' + hands + ')');

  // ---- fix 25: Blind makes the player hit better unpatched, anyone else worse; a script's own number counts as it is.
  const R0 = C.resist; C.resist = (A, n) => n === 21 ? 20 : 0;
  const blind = [C.blindTerm({ key: 'n' }), C.blindTerm({ key: 'player' }), C.blindTerm({ key: 'player', _ss: { 21: 20 } })];
  P.forced[25] = true; blind.push(C.blindTerm({ key: 'player' })); P.forced = {}; C.resist = R0;
  t.ok(blind.join() === '20,-20,20,20', 'fix 25: Blind 20 off an NPC, on to the player, off again patched (' + blind + ')');

  // ---- fix 134: a flee stands at fFleeDistance whatever the foe fights with (unpatched: never from a bow or a spell).
  const archer = { _cb: { mode: 'ranged' } };
  t.ok(C.fleeClear(archer) === Infinity, 'unpatched: a flee from an archer never stands');
  P.forced[134] = true; const fd = C.fleeClear(archer); P.forced = {};
  t.ok(fd === (C.g('fFleeDistance') || 3000), 'fix 134 on: it stands at fFleeDistance (' + fd + ')');

  // ---- fix 24: a gap between potions and the magicka kinds.
  const pot = (id, e) => { S.potionDefs.set(id, { value: 10, effects: [[e, -1, 0, 0, 10, 20, 20, -1]] }); };
  pot('p_mag', 76);
  const drinker = { id: 'd', key: 'd1', hp: 100, mp: 10, fp: 100, max: [100, 100, 100], items: new Map([['p_mag', 2]]), fight: {} };
  C.potions = (S2, A) => [...A.items.keys()].filter(k => S.potionDefs.has(k));
  t.ok(C.potionPick(S, drinker, null) === null, 'unpatched: no magicka potions');
  P.forced[24] = true;
  t.ok(C.potionPick(S, drinker, null) === 'p_mag', 'fix 24 on: Restore Magicka under half magicka');
  drinker._drankAt = C.clock();
  t.ok(C.potionPick(S, drinker, null) === null, 'fix 24 on: none again within the gap');
  P.forced = {};

  // ---- fix 192: a spell's area reaches an actor knocked down only with the fix.
  S.actorDefs.set('mud_mcp', { tag: 'CREA' });
  const downRef = { id: 'mud_mcp', key: 'm1', pos: [100, 0, 0], rot: [0, 0, 0], scale: 1 };
  scene.cells[0].refs.push(downRef);
  const downA = { id: 'mud_mcp', key: 'm1', move: {}, dead: false, down: 1.2, hp: 10 };
  const aO = S.actorOf; S.actorOf = (x) => (x && x.key === 'm1' ? downA : null);
  const hit = { point: [0, 0, 0] };
  const offList = S.areaActors(hit, 10, null);
  P.forced[192] = true; const onList = S.areaActors(hit, 10, null); P.forced = {};
  S.actorOf = aO; scene.cells[0].refs.pop();
  t.ok(offList.length === 0 && onList.length === 1, 'fix 192: the area leaves out a knocked-down actor unpatched, takes it patched (' + [offList.length, onList.length] + ')');
  // ---- The area's edge (cs-ghidra/archive/r69_open_rows.md): measured to the mid-body (feet + half of BOLT_BODY.h, 64), strictly inside.
  {
    S.actorDefs.set('mud_edge', { tag: 'CREA' });
    const rad = 10 * 22.1, mid = S.BOLT_BODY.h / 2;
    const mk = (key, pos) => ({ ref: { id: 'mud_edge', key, pos, rot: [0, 0, 0], scale: 1 }, A: { id: 'mud_edge', key, move: {}, dead: false, hp: 10, fp: 10 } });
    const feetIn = mk('e1', [215, 0, 0]);          // feet 215 < 221, mid-body sqrt(215^2 + 64^2) = 224.3: outside
    const midIn = mk('e2', [0, 0, -280]);           // feet 280 away, mid-body 216: inside
    const onEdge = mk('e3', [rad, 0, -mid]);        // mid-body exactly 221 away: not reached
    const all = [feetIn, midIn, onEdge];
    for (const x of all) scene.cells[0].refs.push(x.ref);
    const aO2 = S.actorOf, pO2 = S.posOf;
    // A knocked-down, fatigue-less player 100 units from the point.
    const Pl = { id: 'player', key: 'player', move: {}, dead: false, hp: 50, fp: -5, down: 1.5, out: true };
    S.actorOf = (x) => (x && x.player ? Pl : (all.find(y => x && y.A.key === x.key) || {}).A || null);
    S.posOf = (x) => (x && x.player ? [100, 0, 0] : pO2.call(S, x));
    const got = S.areaActors({ point: [0, 0, 0] }, 10, null);
    // Each actor's own height (cs-ghidra/archive/r72_guesses_and_rows.md 2): an NPC 133, a creature its drawn box, no scale (r105 2).
    S.actorDefs.set('man_h', { tag: 'NPC_' });
    const live = ctx.App._liveRefs; ctx.App._liveRefs = new Map([['e1', { vis: { z0: -10, z1: 290 } }]]);
    t.ok(S.bodyHeight({ player: true }) === 133 && S.bodyHeight({ id: 'man_h', key: 'zz' }) === 133, 'a person: 133');
    t.ok(S.bodyHeight({ id: 'mud_edge', key: 'e1' }) === 300 && S.bodyHeight({ id: 'mud_edge', key: 'e2' }) === 128, 'a creature: its box, 128 with none');
    // r105 2: no scale goes in (setupCollision 0x52b9d0).
    S.moved.set('zz', { scale: 2 }); S.moved.set('e1', { scale: 0.5 });
    t.ok(S.bodyHeight({ id: 'man_h', key: 'zz' }) === 133 && S.bodyHeight({ id: 'mud_edge', key: 'e1' }) === 300, 'scaled: the same heights');
    S.moved.delete('zz'); S.moved.delete('e1');
    ctx.App._liveRefs = live; S.actorDefs.delete('man_h');
    S.actorOf = aO2; S.posOf = pO2;
    for (const x of all) scene.cells[0].refs.splice(scene.cells[0].refs.indexOf(x.ref), 1);
    t.ok(!got.includes(feetIn.A), 'feet inside the radius, mid-body outside: not reached');
    t.ok(got.includes(midIn.A), 'feet outside the radius, mid-body inside: reached');
    t.ok(!got.includes(onEdge.A), 'mid-body exactly on the radius: not reached (strictly inside)');
    t.ok(got.includes(Pl), 'unpatched, the knocked-down player is still reached (' + got.map(a => a.key) + ')');
  }
  // ---- fix 18: Damage Fatigue stops at 0 unpatched, goes on below it patched. A Drain has no floor either way
  // (cs-ghidra/archive/r73_reading_list.md, which corrects stack 84's Drain Fatigue).
  const tired = () => ({ key: 'n1', id: 'n1', tag: 'NPC_', t: { key: 'n1' }, hp: 50, mp: 50, fp: 10, max: [50, 50, 100], items: new Map(), _cb: { mode: null },
    fight: { sheet: { attrs: [50, 50, 50, 50, 50, 50, 50, 50], creature: false }, skills: new Array(27).fill(30), gear: { weapon: '', ar: 0 }, armor: [] } });
  const rngWas = C.rng; C.rng = () => 0.5;
  let Nf = tired(); C.effects(S, null, Nf, [[25, -1, 0, 0, 0, 30, 30, -1]], null);
  t.ok(Nf.fp === 0, 'unpatched: Damage Fatigue stops at 0 (' + Nf.fp + ')');
  Nf = tired(); C.effects(S, null, Nf, [[20, -1, 0, 0, 10, 30, 30, -1]], null);
  const drained = Nf.fp; C.dotsFrame(S, Nf, 11);
  t.ok(drained === -20 && Nf.fp === 10, 'unpatched: Drain Fatigue has no floor (-20, a knockout) and gives back exactly what it took (' + [drained, Nf.fp] + ')');
  // Drain Strength 50 on 40 Strength: -10 on the sheet, read as 0 by the fight and the scripts; back to 40 at its end.
  Nf = tired(); Nf.fight.sheet.attrs[0] = 40; S.actors.set(Nf.key, Nf); S.actorOnly = (x) => x && x.key === Nf.key ? Nf : null;
  C.effects(S, null, Nf, [[17, 0, 0, 0, 10, 50, 50, -1]], null);
  const str = S.statsOf(Nf).attr[0];
  t.ok(str === -10 && attrWas.call(C, Nf, 0) === 0 && C.strengthNow(Nf) === 0 && S.famGet({ kind: 'attr', i: 0, op: 'get' }, Nf.t, { run: { script: 'x' } }) === 0,
    'Drain Strength 50 on 40: -10 underneath, read as 0 (' + [str, attrWas.call(C, Nf, 0), C.strengthNow(Nf)] + ')');
  C.dotsFrame(S, Nf, 11);
  t.ok(S.statsOf(Nf).attr[0] === 40, 'its end gives back exactly the 50 (' + S.statsOf(Nf).attr[0] + ')');
  Nf = tired(); S.actorOnly = (x) => x && x.key === Nf.key ? Nf : null; S.actors.set(Nf.key, Nf);
  S.famSet({ kind: 'attr', i: 0, op: 'mod' }, Nf.t, -60);
  t.ok(S.statsOf(Nf).attr[0] === 0, 'a script\'s Mod (not a Drain) still stops at 0 (' + S.statsOf(Nf).attr[0] + ')');
  P.forced[18] = true;
  Nf = tired(); C.effects(S, null, Nf, [[25, -1, 0, 0, 0, 30, 30, -1]], null);
  t.ok(Nf.fp === -20, 'fix 18: Damage Fatigue goes below 0 (' + Nf.fp + ')');
  Nf = tired(); C.effects(S, null, Nf, [[20, -1, 0, 0, 10, 30, 30, -1]], null);
  t.ok(Nf.fp === -20, 'fix 18 on: Drain Fatigue is as unpatched, below 0 (' + Nf.fp + ')');
  P.forced = {}; C.rng = rngWas;

  // ---- fix 74: a cast's fatigue, base x mult x ratio unpatched, (base + mult x ratio) patched, x the cost.
  const cst = tired(); cst.fp = 100; cst._cb = { mode: 'spell', spell: 'zap' };
  S.spellDefs.set('zap', { kind: 0, cost: 10, flags: 0, effects: [[23, -1, 2, 0, 0, 1, 1, -1]] });
  const bW = C.burden, cW = C.capacity; C.burden = () => 50; C.capacity = () => 100;
  C.castStart(S, cst, null, null); const fOff = 100 - cst.fp;
  P.forced[74] = true; cst.fp = 100; cst.mp = 50; cst._cb = { mode: 'spell', spell: 'zap' };
  C.castStart(S, cst, null, null); const fOn = 100 - cst.fp; P.forced = {};
  C.burden = bW; C.capacity = cW;
  const fB = C.g('fFatigueSpellBase'), fM = C.g('fFatigueSpellMult');
  t.ok(Math.abs(fOff - 10 * fB * fM * 0.5) < 1e-9 && Math.abs(fOn - 10 * (fB + fM * 0.5)) < 1e-9, 'fix 74: the base multiplies unpatched, adds patched (' + [fOff, fOn] + ')');
};
