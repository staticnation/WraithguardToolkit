/* A Cast's bolt (cs-ghidra/archive/r30.md 1; 73_wg_scripts.js `launchBolt`, `boltsFrame`, `endBolt`): a Cast with a Target-range
   effect launches a bolt that flies on the Preview's clock and lands the effect on whoever it meets - the target it was
   aimed at, an actor in the way, nobody when the target moved or the ground is in the way - while the Self and Touch
   effects land at the release, and the bolt is drawn as lines in the viewport. */
'use strict';
const { addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const store = new Map();
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('porter', 'n2', [0, 400, 0])] }];
  const cam = { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 };
  const overlays = [];
  // The program's answer to a bolt's wall question (`scene_bolt_ray`), and what it was asked.
  const asked = []; let ray = { hit: false };
  const moves = [];   // the renderer's live moves (`previewMoveRef`)
  const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  class OvlLines {
    constructor() { this.p = []; }
    get size() { return this.p.length / 3; }
    seg(a, b) { this.p.push(...a, ...b); }
    circle(c) { this.seg(c, c); }
    cross(c) { this.seg(c, c); }
  }
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, OvlLines,
    previewMoveRef: (key, pos, rot) => { moves.push([key, pos.slice(), rot.slice()]); return true; },
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam, pickables: [], setOverlay: (n, l) => overlays.push([n, l ? l.size : 0]) } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call(c, a) { if (c !== 'scene_bolt_ray') return {}; asked.push(JSON.parse(a.args)); const r = await ray; if (r instanceof Error) throw r; return r; } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;

  // ---- the table rides to the page: speed in units a second, the colour, the bolt's static.
  const got = S.readScene(ctx.unpackTables(sceneTables({ actors: {}, spellBolts: { sap: { effect: 7, speed: 1500, rgb: [255, 100, 40], model: 'VFX_FireBolt' } } })));
  t.ok(JSON.stringify(got.spellBolts.sap) === JSON.stringify({ effect: 7, speed: 1500, rgb: [255, 100, 40], model: 'VFX_FireBolt' }), 'a spell\'s bolt rides by id: ' + JSON.stringify(got.spellBolts));

  S.actorDefs.set('porter', { tag: 'NPC_', items: [], stats: [100, 100, 100, 5, 40, 40, 30, 0, 50, 30] });
  S.actorDefs.set('guar', { tag: 'CREA', items: [], stats: [50, 0, 50, 3, 40, 40, 30, 0, 50, -1] });
  // sap: Burden 40 on Target (the bolt's), Drain Strength 15 on Touch (the release's). 1000 units a second.
  S.spellEffects.set('sap', { others: 0, list: [[7, 40, 40, 60, 2, 0], [17, 15, 15, 30, 1, 0]] });
  S.spellBolts.set('sap', { effect: 7, speed: 1000, rgb: [255, 100, 40], model: 'VFX_DefaultBolt' });
  S.rng = () => 0;
  const logged = []; S.say = (s, kind, text) => logged.push(text);
  const cast = (spell, target, self) => {
    const e = S.parse('begin x\nCast "' + spell + '", "' + target + '"\nend');
    S.call(e.body ? e.body[0] : (e.stmts || e.list || [])[0], { run: { script: 'x' }, self });
  };
  const porter = { key: 'n2', id: 'porter' };
  const P = S.actorOf({ player: true }, true), N = S.actorOf(porter, true);
  const guar = (key, pos) => { S.placed.push({ id: 'Guar', key, pos, rot: [0, 0, 0] }); return S.actorOf({ key, id: 'guar', ref: S.placed[S.placed.length - 1] }, true); };

  // ---- 1. The release lands the Touch effect; the bolt flies; the Target effect lands where it ends.
  cast('sap', 'player', porter);
  t.ok(P.move.strengthMod === -15 && P.move.burdenMod === 0, 'at the release: Touch lands (Drain Strength 15), the Target effect not yet: ' + [P.move.strengthMod, P.move.burdenMod]);
  t.ok(S.bolts.length === 1 && /a bolt is launched at the player \(416 units away, 1000 units a second: about 0.4 s\)/.test(logged[logged.length - 1]), 'a bolt is launched, with its flight said: ' + logged[logged.length - 1]);
  S.boltsFrame(0); t.ok(S.bolts.length === 1 && S.bolts[0].travelled === 0, 'a frame of no time moves nothing (a pause)');
  S.boltsFrame(0.2); t.ok(S.bolts.length === 1 && Math.abs(S.bolts[0].travelled - 200) < 1e-6 && P.move.burdenMod === 0, 'after 0.2 s it has flown 200 units and has not landed');
  S.boltsFrame(0.2);
  t.ok(S.bolts.length === 0 && P.move.burdenMod === 40, 'it reaches the player (at 400 units, within 30 of its body): Burden 40 lands: ' + P.move.burdenMod);
  t.ok(/the bolt hit the player after 3\d\d units/.test(logged[logged.length - 1]) && !/not the player/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  const fx = P.fx.get('sap|n2');
  t.ok(P.fx.size === 1 && fx.b === 40 && fx.st === -15 && fx.left === 60, 'one spell in force with both parts, as the same cast: ' + JSON.stringify(fx));
  S.spellsFrame(61); S.spellsFrame(0.1);
  t.ok(P.move.burdenMod === 0 && P.move.strengthMod === 0 && !P.fx.size, 'both come off together');
  t.ok(S.bursts.length === 1, 'a ring was left where it landed');
  S.boltsFrame(0.5);
  t.ok(S.bursts.length === 0 && overlays[overlays.length - 1][0] === 'wg_bolts' && overlays[overlays.length - 1][1] === 0, 'the ring goes, and the overlay with it: ' + JSON.stringify(overlays[overlays.length - 1]));

  // ---- 2. An actor in the way takes it, not the one it was aimed at.
  const G = guar('scr:g1', [0, 200, 0]);
  cast('sap', 'player', porter);
  S.boltsFrame(0.2); S.boltsFrame(0.2);
  t.ok(G.move.burdenMod === 40 && P.move.burdenMod === 0, 'the guar 200 units from the caster is hit, the player is not: ' + [G.move.burdenMod, P.move.burdenMod]);
  t.ok(/the bolt hit guar, not the player it was aimed at/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  S.spellsFrame(61); S.spellsFrame(0.1);

  // ---- 3. A disabled actor is not in the way; the target moving away makes it miss, and it flies on (from the porter's
  // chest, 89.6 up, down at the player's body centre, 64) until it meets the ground: the game's bolt has no range.
  S.disabled.add('scr:g1');
  cast('sap', 'player', porter);
  cam.tx = 500;   // the player steps aside while the bolt flies
  S.boltsFrame(0.5);
  t.ok(S.bolts.length === 1 && P.move.burdenMod === 0, 'the player is not where the bolt goes: it flies on');
  S.boltsFrame(10);
  t.ok(S.bolts.length === 0 && P.move.burdenMod === 0 && G.move.burdenMod === 0, 'it ends on the ground with nothing landed (the disabled guar is not hit)');
  t.ok(/the bolt hit the ground without hitting the player or anyone; its Target effects landed on no one/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  cam.tx = 0; S.spellsFrame(61); S.spellsFrame(0.1); S.disabled.delete('scr:g1');

  // ---- 4. The ground stops a bolt aimed down into it: the player 300 units below the caster's floor.
  cam.tz = 116 - 300;
  cast('sap', 'player', porter);
  S.boltsFrame(0.4);
  t.ok(S.bolts.length === 0 && P.move.burdenMod === 0, 'aimed under the ground: it ends there and nothing lands: ' + P.move.burdenMod);
  t.ok(/the bolt hit the ground without hitting the player or anyone/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  cam.tz = 116;

  // ---- 4b. The water's surface stops it, and the spell goes off there (cs-ghidra/archive/r58_open.md 16).
  {
    const G0 = ctx.App.R.groundZ;
    ctx.App.R.groundZ = () => -1000; ctx.App.R.water = { z: 10 }; cam.tz = 116 - 300;
    cast('sap', 'player', porter);
    S.boltsFrame(0.6);
    t.ok(S.bolts.length === 0 && P.move.burdenMod === 0 && /the bolt hit the water/.test(logged[logged.length - 1]), 'it ends at the water: ' + logged[logged.length - 1]);
    t.ok(S.meetsWater(5, 20) && !S.meetsWater(20, 15) && !S.meetsWater(0, 5), 'through the surface, either way');
    ctx.App.R.groundZ = G0; delete ctx.App.R.water; cam.tz = 116;
  }

  // ---- 5. It is drawn: lines in the viewport while it flies, taken down when it and its ring are gone.
  S.spellsFrame(61); S.spellsFrame(0.1);
  overlays.length = 0;
  cast('sap', 'player', porter);
  S.boltsFrame(0.1);
  t.ok(overlays.length && overlays[overlays.length - 1][0] === 'wg_bolts' && overlays[overlays.length - 1][1] > 0, 'the bolt is drawn as lines: ' + JSON.stringify(overlays));
  S.boltsFrame(1); S.boltsFrame(0.5);
  t.ok(overlays[overlays.length - 1][1] === 0 || overlays[overlays.length - 1][1] === null, 'and taken down when it and its ring are gone');
  // Scripts off or a new scene: nothing left flying.
  cast('sap', 'player', porter); S.clearBolts();
  t.ok(S.bolts.length === 0 && S.bursts.length === 0, 'cleared');

  // ---- 6. A spell the data has no bolt for lands at once, as it always did (every other Cast test).
  S.spellBolts.delete('sap'); P.move.burdenMod = 0;
  cast('sap', 'player', porter);
  t.ok(P.move.burdenMod === 40 && S.bolts.length === 0, 'no bolt row: the Target effect lands on the named target at once');

  // ---- 7. Walls and objects stop it (`wallAhead`, the program's `scene_bolt_ray`).
  const box = (key, x0, x1, y0, y1) => ({ refKey: key, model: key + '.nif', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], aabb: { x0, x1, y0, y1, z0: 0, z1: 200 } });
  ctx.App.R.pickables.push(box('w1', -50, 50, 200, 210), box('aside', 400, 450, 200, 210), box('n2', -50, 50, 395, 405));
  S.spellBolts.set('sap', { effect: 7, speed: 1000, rgb: [255, 100, 40], model: 'VFX_DefaultBolt' });
  S.actors.delete('scr:g1'); S.placed.length = 0;
  const behind = guar('scr:g3', [0, 100, 0]);
  asked.length = 0; ray = { hit: true, dist: 190, key: 'w1' };
  cast('sap', 'player', porter);
  await settle();
  t.ok(asked.length === 1 && JSON.stringify(asked[0].objects.map(o => o.key)) === '["w1"]', 'only the object the path crosses is sent (not the one beside it, not the caster\'s own): ' + JSON.stringify(asked[0] && asked[0].objects.map(o => o.key)));
  t.ok(asked[0].a[1] === 415 && Math.abs(asked[0].a[2] - 89.6) < 1e-9 && asked[0].b[1] < -7000 && asked[0].origin.length === 2 && asked[0].exterior === true, 'the segment runs from the caster to the bolt\'s range, in world units: ' + JSON.stringify([asked[0].a, asked[0].b]));
  S.boltsFrame(0.15);
  t.ok(S.bolts.length === 1, 'it flies until the wall (150 of 190 units)');
  S.boltsFrame(0.3);
  t.ok(S.bolts.length === 0 && P.move.burdenMod === 0 && behind.move.burdenMod === 0, 'it stops at the wall: neither the player nor the guar behind it takes the effect');
  t.ok(/the bolt hit an object \(w1\) after 190 units without hitting the player or anyone; its Target effects landed on no one/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  S.spellsFrame(61); S.spellsFrame(0.1);

  // An actor in front of the wall still takes it.
  S.disabled.add('scr:g3');
  const front = guar('scr:g4', [0, 300, 0]);
  ray = { hit: true, dist: 190, key: 'w1' };
  cast('sap', 'player', porter); await settle();
  S.boltsFrame(0.3);
  t.ok(front.move.burdenMod === 40 && S.bolts.length === 0, 'a guar this side of the wall is hit before the wall: ' + front.move.burdenMod);
  S.spellsFrame(61); S.spellsFrame(0.1); S.disabled.add('scr:g4');

  // The answer after the bolt has flown past: it ends at the wall at once.
  let release; ray = new Promise(r => { release = r; });
  cast('sap', 'player', porter);
  S.boltsFrame(0.15);
  t.ok(S.bolts.length === 1 && S.bolts[0].travelled === 150, 'unanswered, it flies on (150 units)');
  S.boltsFrame(0.1);
  t.ok(S.bolts.length === 1 && S.bolts[0].travelled === 250, 'it keeps flying while the question is out');
  S.clearBolts(); S.spellsFrame(61); S.spellsFrame(0.1);
  ray = new Promise(r => { release = r; });
  cast('sap', 'player', porter);
  S.boltsFrame(0.3);
  release({ hit: true, dist: 120, key: null }); await settle();
  S.boltsFrame(0);
  t.ok(S.bolts.length === 0 && /the bolt hit the land after 120 units/.test(logged[logged.length - 1]), 'answered late, it ends where the wall was (the land, 120 units): ' + logged[logged.length - 1]);

  // A failed question is no wall: the bolt reaches the player.
  ray = new Error('no collision'); asked.length = 0;
  cast('sap', 'player', porter); await settle();
  S.boltsFrame(0.5);
  t.ok(S.bolts.length === 0 && P.move.burdenMod === 40, 'with no answer it flies on and hits the player');
  S.spellsFrame(61); S.spellsFrame(0.1);

  // Indoors with nothing the path crosses: nothing to ask.
  ctx.App._scene.centre = { kind: 'int' }; ctx.App.R.pickables.length = 0; asked.length = 0; ray = { hit: false };
  cast('sap', 'player', porter); await settle();
  t.ok(asked.length === 0, 'an interior with no object on the path asks nothing');
  S.clearBolts();

  // ---- 8. The effect's own mesh (`boltMesh`): a parked object per model, drawn live; lines until one is ready.
  const fwd = r => { const cx = Math.cos(-r[0]), sx = Math.sin(-r[0]), cy = Math.cos(-r[1]), sy = Math.sin(-r[1]), cz = Math.cos(-r[2]), sz = Math.sin(-r[2]); return [-cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz]; };
  for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0.6, 0.8, 0], [0.3, -0.5, Math.sqrt(1 - 0.09 - 0.25)], [-0.48, -0.6, -0.64]]) {
    const f = fwd(S.boltRot(d));
    t.ok(f.every((x, i) => Math.abs(x - d[i]) < 1e-9), 'the mesh\'s +Y points along ' + JSON.stringify(d) + ': ' + JSON.stringify(f));
  }
  ctx.App._scene.centre = { kind: 'ext' }; ctx.App.R.pickables.length = 0; ray = { hit: false };
  S.clearBolts(); S.boltPool.clear(); S.placed.length = 0; S._liveWant.clear(); S.moved.clear();
  S.spellBolts.set('sap', { effect: 7, speed: 1000, rgb: [255, 100, 40], model: 'VFX_FireBolt' });
  S.spellsFrame(61); S.spellsFrame(0.1); moves.length = 0; overlays.length = 0; ctx.App._liveRefs = new Map();
  cast('sap', 'player', porter);
  S.boltsFrame(0.05);
  const pool = S.boltPool.get('vfx_firebolt'), e0 = pool && pool[0];
  t.ok(e0 && pool.length === 1 && S.placed.some(p => p.key === e0.key && p.id === 'VFX_FireBolt' && p.pos[2] === -100000) && S._liveWant.has(e0.key), 'the first bolt of a model asks for an object of its static, parked below the world and wanted live');
  t.ok(!moves.length && overlays[overlays.length - 1][1] > 0, 'until it is live the bolt is drawn as lines');
  ctx.App._liveRefs.set(e0.key, {});
  S.boltsFrame(0.05);
  const mv = moves[moves.length - 1];
  const head = S.bolts[0].p;
  t.ok(mv && mv[0] === e0.key && mv[1].every((x, i) => Math.abs(x - head[i]) < 1e-6) && Math.abs(mv[1][1] - 315.19) < 0.01 && Math.abs(Math.abs(mv[2][0]) - Math.PI) < 0.1, 'once live, the mesh is moved to the head and turned along its flight: ' + JSON.stringify([mv, head]));
  t.ok(e0.busy && overlays[overlays.length - 1][1] === 0, 'no lines are drawn for a bolt that has its mesh');
  // A second bolt at once takes another object (one is busy); three at most.
  cast('sap', 'player', porter); S.boltsFrame(0.01);
  t.ok(S.boltPool.get('vfx_firebolt').length === 2, 'a bolt in flight with the first object busy asks for a second');
  S.clearBolts();
  t.ok(!e0.busy && moves[moves.length - 1][1][2] === -100000, 'ended, the object is parked again and free');
  // The next bolt reuses it, and one with no model named uses the game\'s default bolt.
  moves.length = 0; S.spellsFrame(61); S.spellsFrame(0.1);
  cast('sap', 'player', porter); S.boltsFrame(0.01);
  t.ok(moves.some(m => m[0] === e0.key && m[1][2] > 0 && m[1][2] < 100), 'the freed object is used again');
  S.clearBolts();
  S.spellBolts.set('sap', { effect: 7, speed: 1000, rgb: [255, 100, 40], model: '' });
  cast('sap', 'player', porter); S.boltsFrame(0.01);
  t.ok(S.boltPool.has('vfx_defaultbolt') && S.placed.some(p => p.id === 'VFX_DefaultBolt'), 'no bolt model named: VFX_DefaultBolt, as OpenMW has it');
  S.clearBolts();
  // The mesh objects are not walls for the next bolt.
  ctx.App.R.pickables.push({ refKey: e0.key, model: 'x.nif', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], aabb: { x0: -50, x1: 50, y0: 100, y1: 110, z0: 0, z1: 200 } });
  asked.length = 0; cast('sap', 'player', porter); await settle();
  t.ok(asked.length === 1 && asked[0].objects.length === 0, 'a bolt object is not sent as something to hit');
  S.clearBolts();

  // ---- Where it starts (cs-ghidra/archive/r37.md 1): an actor's chest (0.7 of its height) half a body ahead along its facing; a caster that
  // is no actor (an activator) its own origin, no offset.
  S.placed.push({ id: 'Altar', key: 'a1', pos: [1000, 0, 300], rot: [0, 0, 0] });
  S.placed.push({ id: 'porter', key: 'n9', pos: [0, 2000, 0], rot: [0, 0, Math.PI / 2] });
  const refOf = key => S.placed.find(r => r.key === key);
  S.launchBolt({ key: 'a1', id: 'altar', ref: refOf('a1') }, { player: true }, 'sap', S.spellBolts.get('sap'), 'x', 1);
  S.launchBolt({ key: 'n9', id: 'porter', ref: refOf('n9') }, { player: true }, 'sap', S.spellBolts.get('sap'), 'x', 2);
  const [fa, fn] = S.bolts.slice(-2).map(b => b.from);
  t.ok(JSON.stringify(fa) === JSON.stringify([1000, 0, 300]), 'an activator\'s bolt starts at its origin: ' + JSON.stringify(fa));
  t.ok(Math.abs(fn[0] - 15) < 1e-9 && Math.abs(fn[1] - 2000) < 1e-9 && Math.abs(fn[2] - 89.6) < 1e-9, 'an NPC facing +x: 15 ahead, 89.6 up: ' + JSON.stringify(fn));
  S.clearBolts();

  // ---- A contact with no actor is still the impact: an effect with an area reaches the actors around the point; one without lands nowhere.
  S.spellEffects.set('quake', { others: 0, list: [[7, 20, 20, 30, 2, 10]] });   // Burden 20 on Target, area 10 feet (221 units)
  const near = guar('g7', [2100, -1900, 0]), far = guar('g8', [2900, -2000, 0]);
  const end = (k, key) => S.endBolt({ k, key, p: [2000, -2000, 0], spec: { rgb: [1, 2, 3] }, named: { player: true }, caster: { key: 'a1', id: 'altar' }, cast: 77, script: 'x', travelled: 120 }, { ground: true });
  S.bolts.push({}); S.bolts.length = 0;
  end('quake');
  t.ok(near.move.burdenMod === 20 && far.move.burdenMod === 0, 'the land hit: the guar 100 away takes Burden 20, the one 900 away nothing: ' + [near.move.burdenMod, far.move.burdenMod]);
  t.ok(/the bolt hit the ground without hitting the player or anyone; its area: Burden 20 for 30 s/.test(logged[logged.length - 1]), 'logged: ' + logged[logged.length - 1]);
  end('sap');
  t.ok(/its Target effects landed on no one/.test(logged[logged.length - 1]), 'no area: nothing lands: ' + logged[logged.length - 1]);
};
