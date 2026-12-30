/* The first-person body (71_wg_walk.js, and 06_gl.js's `_walkStep`): OpenMW's speeds from
   the stats, the collision shapes (a mesh with none is walked through), swimming in deep
   water (the head stays at the surface), levitating, and the steps it hears. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=');

// The movement settings these checks were written with (the fallbacks before r32), standing in for a load order's.
const MW_ESM = { fMinWalkSpeed: 100, fMaxWalkSpeed: 200, fBaseRunMultiplier: 1.75, fAthleticsRunBonus: 1, fEncumberedMoveEffect: 0.3, fSneakSpeedMultiplier: 0.75, fMaxFlySpeed: 50, fFatigueBase: 1.25, fFatigueMult: 0.5 };

module.exports = async (t) => {
  const played = [];
  const ctx = {
    console, Math, JSON, Map, Set, Float32Array, DataView, ArrayBuffer, Uint8Array, TextDecoder, Promise, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {} },
    $: () => null, escHtml: s => String(s), toast() {},
    App: { R: null },
    GameData: { sig: 1 },
    WgSound: { place: { on: true }, oneShot: d => played.push(d) },
    Engine: {
      async call(c, a) {
        if (c === 'game_settings') return { move: MW_ESM };
        if (c === 'sound_records') return [{ id: a.ids[0], file: a.ids[0] + '.wav', gain: 1 }];
        return {};
      },
      async bytes(c, a) {
        // floor.nif: a 2000-unit square at z 100 (a collision shape); grass.nif: no collision.
        const parts = a.meshes.map(m => {
          const tris = /floor/.test(m) ? [[-1000, -1000, 100, 1000, -1000, 100, 1000, 1000, 100], [-1000, -1000, 100, 1000, 1000, 100, -1000, 1000, 100]] : [];
          const shape = /floor/.test(m) ? 0 : 2;
          const b = Buffer.alloc(9 + tris.length * 36);
          b.write('GDCL', 0); b.writeUInt8(shape, 4); b.writeUInt32LE(tris.length, 5);
          tris.flat().forEach((v, i) => b.writeFloatLE(v, 9 + i * 4));
          const p = Buffer.from(m);
          const head = Buffer.alloc(2); head.writeUInt16LE(p.length);
          const len = Buffer.alloc(4); len.writeUInt32LE(b.length);
          return Buffer.concat([head, p, len, b]);
        });
        const n = Buffer.alloc(4); n.writeUInt32LE(parts.length);
        const all = Buffer.concat([Buffer.from('GDCB'), n, ...parts]);
        return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
      },
      async pick() { return null; },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src('06_mge.js') + '\n' + src('06_gl.js') + '\n' + src('71_wg_walk.js'), ctx);
  const W = ctx.WgWalk, R = ctx.Renderer;
  t.ok(W && R, 'the body and the renderer are there');

  // Speed 50, Athletics 30, Acrobatics 30, rested, unburdened: Morrowind's settings.
  Object.assign(W.st, { speed: 50, athletics: 30, acrobatics: 30, encumbrance: 0, fatigue: 100, levitate: 10, jump: 0, swiftSwim: 0, footVol: 100 });
  // With no plugin setting them, the exe's own values (cs-ghidra/archive/r9.md 1, cs-ghidra/archive/r32.md).
  t.ok(W.GM.fMinWalkSpeed === 150 && W.GM.fMaxWalkSpeed === 300 && W.GM.fBaseRunMultiplier === 1.5 && W.GM.fEncumberedMoveEffect === 0.75 && W.GM.fSneakSpeedMultiplier === 0.5 && W.GM.fMaxFlySpeed === 300, 'the fallbacks are the exe\'s');
  W.gm = Object.assign({}, W.GM, MW_ESM);
  const sp = W.speeds();
  const near = (a, b) => Math.abs(a - b) < 0.01;
  t.ok(near(sp.walk, 150) && near(sp.run, 307.5) && near(sp.sneak, 112.5), 'walk, run, sneak: ' + [sp.walk, sp.run, sp.sneak]);
  t.ok(near(sp.swimRun, 307.5 * 0.53) && near(sp.fly, 32), 'swim and levitate: ' + [sp.swimRun, sp.fly]);
  t.ok(near(sp.jump, (128 + 16) * 1.5 * 1.25 * 1.2 / 3 + W.GRAVITY / 3), 'the jump, with the exe\'s fJumpRunMultiplier fallback 1.2: ' + sp.jump);
  // r16 5a: a standing jump goes straight up; a moving one 0.707 up and 0.707 forward.
  const ls = W.launch(300, false), lm = W.launch(300, true);
  t.ok(ls.up === 300 && ls.fwd === 0, 'a standing jump: all up');
  t.ok(Math.abs(lm.up - 212.132) < 1e-3 && Math.abs(lm.fwd - 212.132) < 1e-3, 'a moving jump: 0.707 up, 0.707 forward ' + JSON.stringify(lm));
  W.st.encumbrance = 110;
  t.ok(W.speeds().run === 0, 'over-encumbered, the body cannot move');
  W.st.encumbrance = 0;

  // An actor drawn from its animation pool is picked where its body is, not in its mesh's own pose.
  {
    const tri = (x) => Float32Array.from([x, -10, 0, x, 10, 0, x, 0, 20]), part = { pos: tri(0), idx: [0, 1, 2], drawMode: 3 };
    ctx.posedVerts = () => tri(50);
    const o = { m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], parts: [part], live: { pool: {}, batches: [{ part }] } }, r = Object.create(R.prototype);
    const at = () => r._hitParts(o, [-100, 0, 5], [1, 0, 0], Infinity);
    const posed = at(); o.live.pool = null;
    t.ok(near(posed, 150) && near(at(), 100), 'the pose picked: ' + [posed, at()]);
  }

  // The collision world: the floor's shape stops a ray, the grass (no collision) does not.
  const id = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const picks = [{ model: 'floor.nif', m: id(0, 0, 0) }, { model: 'grass.nif', m: id(0, 0, 300) }];
  ctx.App.R = { pickables: picks };
  await W.build(picks, [0, 0]);
  const h = W.ray([0, 0, 500], [0, 0, -1]);
  t.ok(h && near(h.t, 400), 'down onto the floor shape: ' + (h && h.t));
  t.ok(W.ray([5000, 0, 500], [0, 0, -1]) === null, 'nothing where nothing collides');

  // A body on that floor, in deep water, then levitating.
  const body = Object.create(R.prototype);
  Object.assign(body, {
    cam: { tx: 0, ty: 0, tz: 100 + 116, dist: 0.0001, az: Math.PI, el: 0 },
    fly: { keys: {}, vel: [0, 0, 0], last: 0, pad: null }, walkSt: { vz: 0, ground: true },
    groundZ: () => -5000, pickRay: () => null, water: null, walkBody: W, walk: true,
  });
  ctx.App.R = Object.assign(body, { pickables: picks });
  W._picksRef = picks; W._builtAt = [0, 0];
  let now = 1000;
  const run = (n, keys) => { body.fly.keys = keys; for (let i = 0; i < n; i++) { now += 16; body._walkStep(now); } };
  run(1, {});
  run(62, { W: true });   // az = pi: forward is +x
  const e1 = body._eye();
  t.ok(e1[0] > 200 && e1[0] < 320 && near(e1[2], 216), 'about a second of running along the floor: ' + e1.map(Math.round));
  await new Promise(r => setTimeout(r, 5));
  t.ok(played.some(d => /FootBare/.test(d.id || d.file)), 'bare steps heard');

  // Landing (r75 6.3): DefaultLand however low the fall, at the footsteps volume alone; none for a body that was not in the air.
  { const lands = () => played.filter(d => /DefaultLand/.test(d.id || d.file)).map(d => [d.id || d.file, d.gain]);
    const settle = () => new Promise(r => setTimeout(r, 5));
    run(60, {}); played.length = 0;
    body._moveEye([0, 0, 3]); body.walkSt.ground = false; run(30, {}); await settle();
    const low = lands();
    played.length = 0; body._moveEye([0, 0, 900]); body.walkSt.ground = false; run(200, {}); await settle();
    const high = lands();
    t.ok(low.length === 1 && /DefaultLand$/.test(low[0][0]) && high.length === 1 && low[0][1] === high[0][1], 'a low and a high fall sound alike: ' + JSON.stringify([low, high]));
    played.length = 0; body.walkSt.ground = false; body.walkSt.z0 = null; run(1, {}); await settle();
    t.ok(body.walkSt.ground && !lands().length, 'one that never left the floor makes no sound');
    // Falling into deep water: DefaultLandWater, once, and then it swims.
    played.length = 0; body._moveEye([0, 0, 900]); body.water = { z: 400 }; body.walkSt.ground = false; run(120, {}); await settle();
    t.ok(lands().length === 1 && /DefaultLandWater/.test(lands()[0][0]), 'into deep water: ' + JSON.stringify(lands()));
    body.water = null; run(400, {}); await settle(); }

  // Deep water over the floor: swimming; E rises, but the head stays at the surface.
  body.water = { z: 400 };
  played.length = 0;
  run(1, {});
  t.ok(W.headUnder === true, 'on the floor under deep water: the head is under (the breath runs, r70)');
  run(120, { E: true });
  const e2 = body._eye();
  t.ok(W.headUnder === false, 'swimming at the surface: the head is out: eye ' + Math.round(e2[2]) + ' over water 400');
  t.ok(near(e2[2] - 116, 400 - W.swimDepth() + 0.5) || e2[2] - 116 <= 400 - W.swimDepth() + 0.6, 'swimming up stops at the surface: feet ' + Math.round(e2[2] - 116));
  run(100, { W: true });
  await new Promise(r => setTimeout(r, 5));
  t.ok(!played.some(d => /Swim/.test(d.id || d.file)), 'no invented swim ids: swimming is silent, as the game is for the player');

  // Levitating out of the water: up past the surface.
  body.water = null;
  W.st.levOn = true;
  run(120, { E: true });
  t.ok(body._eye()[2] > e2[2] + 10, 'levitating rises: ' + Math.round(body._eye()[2]));
  W.st.levOn = false;
  run(400, {});
  t.ok(near(body._eye()[2], 216) && body.walkSt.ground, 'down again onto the floor: ' + Math.round(body._eye()[2]));

  // r16 5a in `_walkStep`: a standing jump goes straight up; one while moving 0.707 up and 0.707
  // forward along the move direction (the forward part added to the horizontal velocity).
  const top = W.speeds().jump, dt = 0.016, up1 = top - W.GRAVITY * dt;
  run(1, { J: true });
  t.ok(near(body.walkSt.vz, up1) && body.fly.vel[0] === 0 && body.fly.vel[1] === 0, 'standing jump: all up, nothing forward ' + body.walkSt.vz);
  run(400, {});
  t.ok(body.walkSt.ground, 'landed again');
  run(40, { W: true });
  const vx0 = body.fly.vel[0];
  t.ok(vx0 > 200 && body.walkSt.ground, 'running before the jump: ' + vx0);
  run(1, { W: true, J: true });
  t.ok(near(body.walkSt.vz, top * Math.SQRT1_2 - W.GRAVITY * dt), 'moving jump: 0.707 up ' + body.walkSt.vz);
  t.ok(near(body.walkSt.mom[0], top * Math.SQRT1_2) && Math.abs(body.walkSt.mom[1]) < 1e-6, 'and 0.707 forward, along +x, kept as the momentum: ' + body.walkSt.mom[0]);

  // In the air (cs-ghidra/archive/r53_review.md): the jump's forward part is kept; the keys add their own move at the air's share, at once.
  const air = W.speeds(), mom = body.walkSt.mom[0];
  run(1, { W: true });
  t.ok(near(body.fly.vel[0], mom + air.run * air.air), 'in the air, W held: momentum plus the air move: ' + body.fly.vel[0]);
  run(1, {});
  t.ok(near(body.fly.vel[0], mom), 'keys up: the momentum alone, not braked: ' + body.fly.vel[0]);
  run(1, { S: true });
  t.ok(near(body.fly.vel[0], mom - air.run * 0.75 * air.air), 'S takes its own move off (back: 0.75), and no more: ' + body.fly.vel[0]);
  run(400, {});
  t.ok(body.walkSt.ground && body.walkSt.mom === null, 'landing drops the momentum');
  body.walkSt.ground = false;
  run(1, {});
  t.ok(body.fly.vel[0] === 0 && body.fly.vel[1] === 0, 'off an edge with no key: straight down');

  // r28 3: the game clamps the fall speed at -4005.5 (settings +0x18). High above the floor, falling fast.
  body.cam.tz = 100000; body.walkSt.ground = false; body.walkSt.vz = -4000;
  run(3, {});
  t.ok(W.TERMINAL_FALL === 4005.5 && near(body.walkSt.vz, -4005.5), 'terminal fall speed: ' + body.walkSt.vz);

  /* A wall slanted 45 degrees across the way (the plane x + y = 400), on the floor at 100: walking +x into it the body
     slides along it, as the game's actors do (cs-ghidra/archive/r71_theft_and_stairs.md); each axis on its own it stood still. */
  {
    const T = [-1000, -1000, 100, 1000, -1000, 100, 1000, 1000, 100, -1000, -1000, 100, 1000, 1000, 100, -1000, 1000, 100,
      1400, -1000, 100, -600, 1000, 100, -600, 1000, 400, 1400, -1000, 100, -600, 1000, 400, 1400, -1000, 400];
    const tris = new Float32Array(T), grid = new Map();
    for (let gx = -4; gx <= 6; gx++) for (let gy = -4; gy <= 4; gy++) grid.set(gx + ',' + gy, [0, 1, 2, 3]);
    Object.assign(W, { _world: { tris, grid, actors: [], count: 4 }, _picksRef: picks, _builtAt: [0, 0], _building: false });
    Object.assign(body.cam, { tx: 0, ty: 0, tz: 216, az: Math.PI, el: 0 });
    Object.assign(body.walkSt, { vz: 0, ground: true, mom: null }); body.fly.vel = [0, 0, 0];
    run(1, {});
    run(150, { W: true });
    const e = body._eye();
    t.ok(e[0] + e[1] < 400 && e[1] < -150 && e[0] > 300, 'the body slides along a slanted wall it walks into: ' + e.map(Math.round));
  }
  /* The floor from the body's middle and, when that is over 2 from the feet, its box's four corners, turned with the way it
     faces (cs-ghidra/archive/r71_theft_and_stairs.md, cs-ghidra/archive/r74_todo_guesses.md 4.1, `_bodyFloorAt`): a ledge at 100
     for x < 300 over a floor at 0, and a 30-unit step up at x = -300. The box 29.28 across, 28.48 along (r74 3.4). */
  {
    const quad = (x0, x1, z) => [x0, -1000, z, x1, -1000, z, x1, 1000, z, x0, -1000, z, x1, 1000, z, x0, 1000, z];
    const T = [...quad(-300, 300, 100), ...quad(300, 2000, 0), ...quad(-2000, -300, 70)];
    const tris = new Float32Array(T), grid = new Map();
    for (let gx = -12; gx <= 12; gx++) for (let gy = -6; gy <= 6; gy++) grid.set(gx + ',' + gy, [0, 1, 2, 3, 4, 5]);
    Object.assign(W, { _world: { tris, grid, actors: [], count: 6 }, _picksRef: picks, _builtAt: [0, 0], _building: false });
    Object.assign(body.cam, { az: Math.PI });   // facing +x
    t.ok(near(body._bodyFloorAt(-310, 0, 70), 70), 'middle 10 short of a 30-unit step, on the floor at its feet: the corners are not asked, on that floor, ' + body._bodyFloorAt(-310, 0, 70));
    t.ok(near(body._bodyFloorAt(-290, 0, 70), 100), 'its middle over the step: on it, ' + body._bodyFloorAt(-290, 0, 70));
    t.ok(near(body._bodyFloorAt(320, 0, 100), 100) && near(body._floorAt(320, 0, 100), 0), 'at a ledge\'s edge, middle 20 past it: stays up, ' + body._bodyFloorAt(320, 0, 100));
    t.ok(near(body._bodyFloorAt(340, 0, 100), 0), 'wholly past it: the floor below, ' + body._bodyFloorAt(340, 0, 100));
    t.ok(near(body._bodyFloorAt(335, 0, 100), 0), 'facing the edge square, 35 past it: the floor below, ' + body._bodyFloorAt(335, 0, 100));
    Object.assign(body.cam, { az: -3 * Math.PI / 4 });   // facing 45 degrees off it: a corner reaches 41 back
    t.ok(near(body._bodyFloorAt(335, 0, 100), 100), 'turned 45 degrees, the same spot: a corner still over the ledge, up, ' + body._bodyFloorAt(335, 0, 100));
    body.walkAz = Math.PI;   // Play's camera swing: the body faces where it did
    t.ok(near(body._bodyFloorAt(335, 0, 100), 0), 'its box turns with the way the body faces (walkAz), not the swung camera');
    body.walkAz = null;
    // Standing at the edge it stays on the ledge; a step on, wholly past, it walks off and falls.
    Object.assign(body.cam, { tx: 320, ty: 0, tz: 216, az: Math.PI, el: 0 });
    Object.assign(body.walkSt, { vz: 0, ground: true, mom: null }); body.fly.vel = [0, 0, 0];
    run(5, {});
    t.ok(near(body._eye()[2], 216) && body.walkSt.ground, 'standing with a corner over the ledge: up, ' + Math.round(body._eye()[2]));
    Object.assign(body.cam, { tx: 340 });
    run(1, {});
    t.ok(!body.walkSt.ground, 'wholly past it: off the edge');
    run(200, {});
    t.ok(near(body._eye()[2], 116) && body.walkSt.ground, 'and down on the floor below: ' + Math.round(body._eye()[2]));
  }
  /* Storm wind on the walk (06_gl.js `_walkStep`, 77_wg_ai.js `stormWalk`; 0x53e270, cs-ghidra/archive/r74_todo_guesses.md 4.4):
     outdoors in an ash storm (Wind Speed 0.8 over fStromWindSpeed 0.7) blowing +x, walking +x goes 1.2 x as far, against it 0.8 x;
     under the setting, or swimming, unchanged. A flat floor at 100. */
  {
    const T = [-9000, -9000, 100, 9000, -9000, 100, 9000, 9000, 100, -9000, -9000, 100, 9000, 9000, 100, -9000, 9000, 100];
    const tris = new Float32Array(T), grid = new Map();
    for (let gx = -40; gx <= 40; gx++) for (let gy = -4; gy <= 4; gy++) grid.set(gx + ',' + gy, [0, 1]);
    Object.assign(W, { _world: { tris, grid, actors: [], count: 2 }, _picksRef: picks, _builtAt: [0, 0], _building: false });
    if (!ctx.WgScripts) ctx.WgScripts = { posOf: () => [0, 0, 0] };
    vm.runInContext(src('77_wg_ai.js'), ctx);
    let wsp = 0.8;
    ctx.Sky = { mix: () => [['ash', 1]], rec: (n, k, d) => k === 'windSpeed' ? wsp : d, windNow: () => [50, 0] };
    const go = (az, water) => {
      body.water = water || null;
      Object.assign(body.cam, { tx: 0, ty: 0, tz: water ? 100 + 116 - 300 : 216, az, el: 0 });
      Object.assign(body.walkSt, { vz: 0, ground: true, mom: null }); body.fly.vel = [0, 0, 0];
      run(1, {}); run(40, { W: true });
      return Math.hypot(body._eye()[0], body._eye()[1]);
    };
    wsp = 0.1; const calm = go(Math.PI);
    wsp = 0.8; const down = go(Math.PI), up = go(0);
    t.ok(calm > 100 && Math.abs(down / calm - 1.2) < 1e-6 && Math.abs(up / calm - 0.8) < 1e-6, 'the player walks with the storm 1.2 x as far, into it 0.8 x: ' + [calm, down, up].map(v => v.toFixed(2)));
    const swimCalm = (wsp = 0.1, go(Math.PI, { z: 400 })), swimStorm = (wsp = 0.8, go(Math.PI, { z: 400 }));
    t.ok(swimCalm > 10 && Math.abs(swimStorm - swimCalm) < 1e-6, 'swimming: unchanged by the storm, ' + [swimCalm, swimStorm].map(v => v.toFixed(2)));
    body.water = null;
  }

  /* The console's ToggleCollision (0x118, 0x543a40; cs-ghidra/archive/r73_reading_list.md 5.2): along the look's pitch at the usual pace (the
     run's here, as on the ground), through the floor, and Jump lifts nothing. */
  {
    const sp = W.speeds();
    Object.assign(body.cam, { tx: 0, ty: 0, tz: 216, az: Math.PI, el: 0.5 });
    Object.assign(body.walkSt, { vz: 0, ground: true, mom: null }); body.fly.vel = [0, 0, 0];
    body.noclip = true;
    run(1, {}); run(150, { W: true });
    const a0 = body._eye(); run(50, { W: true }); const a1 = body._eye();
    const d = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], pace = Math.hypot(...d) / (50 * 0.016);
    t.ok(Math.abs(pace - sp.run) < 1 && near(Math.atan2(-d[2], Math.hypot(d[0], d[1])), 0.5) && a1[2] - 116 < 100,
      'tcl: along the look\'s pitch at the run\'s pace, down through the floor: ' + JSON.stringify([pace.toFixed(1), sp.run, a1.map(Math.round)]));
    body.cam.el = 0; body.fly.vel = [0, 0, 0]; run(1, {});
    const z0 = body._eye()[2]; run(60, { J: true });
    t.ok(near(body._eye()[2], z0), 'tcl: Jump does not lift it: ' + [z0, body._eye()[2]].map(Math.round));
    body.noclip = false;
  }
};
