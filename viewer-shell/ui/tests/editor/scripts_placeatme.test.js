/* PlaceAtMe and PlaceAtPC (73_wg_scripts.js `placeSpot`; cs-ghidra/archive/r72_guesses_and_rows.md 5): the copy takes the
   anchor's whole rotation, lands on the surface within its distance over and under the anchor's height (not a steep one),
   and goes in the next direction (0 -> 3 -> 1 -> 2) when a static is in the way or there is no ground; with all four
   gone, exactly at the anchor. A spot for every copy; a static's earlier copies block the later ones (r74 2.1). */
'use strict';
const { addTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const cell = {
    kind: 'ext', gx: 0, gy: 0, name: 'Balmora',
    refs: [{ id: 'post_a', key: 'a1', pos: [0, 0, 120], rot: [0.1, 0.2, 0], scale: 1 },
      { id: 'post_b', key: 'b1', pos: [1000, 1000, 0], rot: [0, 0, Math.PI / 2], scale: 1 }],
  };
  const wall = { front: false, all: false, id: 'wall_s', at: 60 }, land = { gone: false, deep: false, steep: false };
  const near = e => Math.abs(e[0]) < 1 && Math.abs(e[1]) < 1;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout,
    document: { activeElement: null }, $: () => null, escHtml: s => String(s), schedulePreview() {},
    App: {
      _scene: { origin: [0, 0], cells: [cell] },
      R: {
        cam: { tx: 2000, ty: 2000, tz: 116, dist: 0.0001, az: 0, el: 0 },
        cameraLook: () => [1, 0, 0],
        // Flat land at 0, a hill at 300 from x 150 to 400.
        groundZ: (x, y) => (land.gone ? null : land.deep && y > 50 ? -1000 : land.steep && y > 50 ? 100 + (y - 100) * 3 : x > 150 && x < 400 && Math.abs(y) < 100 ? 300 : 0),
        pickRay(eye, d) {
          // The anchor itself: every ray that starts in it meets it first (it must be passed through).
          if (near(eye)) return { obj: { refKey: 'a1' }, t: 2 };
          const level = Math.abs(d[2]) < 1e-9, fromA = Math.abs(eye[0]) < 60 && Math.abs(eye[1]) < 60;
          if (level && fromA && wall.all) return { obj: { refKey: 'w1', id: wall.id }, t: 30 };
          if (level && fromA && wall.front && d[1] > 0.5) { const t1 = wall.at - eye[1]; return t1 >= 0 ? { obj: { refKey: 'w1', id: wall.id }, t: t1 } : null; }
          // A table top at 140 over x -50..50, y 80..120.
          if (d[2] < 0 && Math.abs(eye[0]) <= 50 && eye[1] >= 80 && eye[1] <= 120 && eye[2] >= 140 && !land.steep) return { obj: { refKey: 't1' }, t: eye[2] - 140 };
          return null;
        },
      },
    },
    WgSound: { place: { on: true }, audio: () => ({}), placeGraph() {} },
    Engine: { async call() { return {}; }, async bytes() { throw new Error('none'); } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  const run = line => { const st = S.parse('begin x\n' + line + '\nend').body[0]; S.call(st, { run: { script: 'x' }, self: null }); return S.placed[S.placed.length - 1]; };
  const near3 = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

  // In front, on the table under the spot (higher than the land), with all three of the anchor's rotation axes.
  let p = run('post_a->PlaceAtMe "rock" 1 100 0');
  t.ok(near3(p.pos, [0, 100, 140]), 'onto the table in front: ' + JSON.stringify(p.pos));
  t.ok(near3(p.rot, [0.1, 0.2, 0]), 'the anchor\'s whole rotation: ' + JSON.stringify(p.rot));

  // The heading alone turns the direction: behind an anchor turned 90 degrees is -x; it drops to the land.
  p = run('post_b->PlaceAtMe "rock" 1 50 1');
  t.ok(near3(p.pos, [950, 1000, 0]), 'behind, by its heading: ' + JSON.stringify(p.pos));

  // A wall in front: the next direction is 3, to its right.
  wall.front = true;
  p = run('post_a->PlaceAtMe "rock" 1 100 0');
  t.ok(near3(p.pos, [100, 0, 120]), 'blocked in front: to its right, the land 120 under out of reach: ' + JSON.stringify(p.pos));
  // Asked for the right, not blocked: the hill, 180 over the anchor's 120, is within the 200 it looks up.
  p = run('post_a->PlaceAtMe "rock" 1 200 3');
  t.ok(near3(p.pos, [200, 0, 300]), 'onto the hill: ' + JSON.stringify(p.pos));
  // From 160 out it is over what the ray reaches (280): the anchor's height stays.
  p = run('post_a->PlaceAtMe "rock" 1 160 3');
  t.ok(near3(p.pos, [160, 0, 120]), 'a hill higher than the distance: the anchor\'s height: ' + JSON.stringify(p.pos));
  // Statics only: with the engine's list, an activator in front does not block; and without it, a door does not.
  S.staticIds.add('wall_s'); wall.id = 'lever';
  t.ok(near3(run('post_a->PlaceAtMe "rock" 1 100 0').pos, [0, 100, 140]), 'an activator is no obstacle');
  wall.id = 'wall_s';
  t.ok(run('post_a->PlaceAtMe "rock" 1 100 0').pos[0] === 100, 'a static in the list is');
  S.staticIds.clear();
  // The object's wider side lengthens the ray: a wall 130 off blocks one 80 wide at 100, not a small one.
  wall.at = 130;
  t.ok(near3(run('post_a->PlaceAtMe "rock" 1 100 0').pos, [0, 100, 140]), 'a wall past the spot: no obstacle to a small thing');
  ctx.App.R.pickables = [{ id: 'Rock', refKey: 'r9', visAabb: { x0: -40, y0: -10, z0: 0, x1: 40, y1: 10, z1: 5 } }];
  t.ok(Math.abs(run('post_a->PlaceAtMe "rock" 1 100 0').pos[1]) < 1e-6, 'but to one 80 wide');
  ctx.App.R.pickables = []; wall.front = false; wall.at = 60;

  // No ground (land 300 or more under the anchor): the next direction. Land not loaded passes.
  land.deep = true;
  p = run('post_b->PlaceAtMe "rock" 1 50 0');
  t.ok(near3(p.pos, [1000, 1000, 0]), 'no ground on any side: exactly the anchor: ' + JSON.stringify(p.pos));
  land.deep = false; land.gone = true;
  p = run('post_b->PlaceAtMe "rock" 1 50 0');
  t.ok(near3(p.pos, [1050, 1000, 0]), 'land not loaded passes, the height kept: ' + JSON.stringify(p.pos));
  land.gone = false;
  // A surface steeper than 60 degrees is not taken; a distance of 0 keeps the height.
  land.steep = true;
  p = run('post_a->PlaceAtMe "rock" 1 100 0');
  t.ok(near3(p.pos, [0, 100, 120]), 'too steep: the anchor\'s height: ' + JSON.stringify(p.pos));
  land.steep = false;
  t.ok(near3(run('post_a->PlaceAtMe "rock" 1 0 0').pos, [0, 0, 120]), 'a distance of 0 keeps the height');

  // All four blocked: exactly the anchor's own position, no surface looked for.
  wall.all = true;
  p = run('post_a->PlaceAtMe "rock" 2 100 2');
  t.ok(near3(p.pos, [0, 0, 120]) && near3(S.placed[S.placed.length - 2].pos, [0, 0, 120]), 'all blocked: its own spot: ' + JSON.stringify(p.pos));
  wall.all = false;

  // A spot for every copy, with the earlier ones in the world (r74 2.1): a static's first copy, 50 in front of post_b (+x),
  // stands in the way of the second, which goes to the right (-y). Copies of anything else do not block: both in one spot.
  ctx.App.R.pickables = [{ id: 'pillar_s', refKey: 'p9', visAabb: { x0: -10, y0: -10, z0: 0, x1: 10, y1: 10, z1: 200 } },
    { id: 'crate_a', refKey: 'c9', visAabb: { x0: -10, y0: -10, z0: 0, x1: 10, y1: 10, z1: 200 } }];
  S.staticIds.add('pillar_s');
  p = run('post_b->PlaceAtMe "pillar_s" 2 50 0');
  const p1 = S.placed[S.placed.length - 2];
  t.ok(near3(p1.pos.map(v => Math.round(v * 1e6) / 1e6), [1050, 1000, 0]), 'a static\'s first copy in front: ' + JSON.stringify(p1.pos));
  t.ok(near3(p.pos.map(v => Math.round(v * 1e6) / 1e6), [1000, 950, 0]), 'the second blocked by it: to the right: ' + JSON.stringify(p.pos));
  p = run('post_b->PlaceAtMe "crate_a" 2 50 0');
  t.ok(near3(p.pos.map(v => Math.round(v * 1e6) / 1e6), [1050, 1000, 0]) && near3(S.placed[S.placed.length - 2].pos, p.pos), 'a non-static\'s copies share the spot: ' + JSON.stringify(p.pos));
  // Three of a static: the third is blocked in front and on the right (by the first two), so behind.
  p = run('post_b->PlaceAtMe "pillar_s" 3 50 0');
  t.ok(near3(p.pos.map(v => Math.round(v * 1e6) / 1e6), [950, 1000, 0]), 'the third behind: ' + JSON.stringify(p.pos));
  S.staticIds.clear(); ctx.App.R.pickables = [];

  // r105 3: a later copy lands on an earlier one (the last ray meets it), and the indoor ground test looks down from the
  // camera's height over the anchor, fFallDamageDistanceMin long, at statics alone.
  {
    const box = { x0: -10, y0: -10, z0: 0, x1: 10, y1: 10, z1: 50 };
    t.ok(S.placeFloor([500, 500, 0], 100, [{ pos: [500, 500, 0], rot: [0, 0, 0], box }]) === 50 && S.placeFloor([500, 500, 0], 100, []) === 0, 'on an earlier copy\'s top: 50, else the land');
    const R = ctx.App.R, keepRay = R.pickRay, keepCentre = ctx.App._scene.centre, asked = [];
    R.pickRay = (eye, d, max) => { asked.push([eye[2], max]); return asked.length === 1 ? { obj: { refKey: 'c', id: 'crate_a' }, t: 10 } : { obj: { refKey: 's', id: 'floor_s' }, t: 200 }; };
    ctx.App._scene.centre = { kind: 'int' }; S.staticIds.add('floor_s');
    const ok = S.placeGround([0, 0, 1000], [100, 0, 1000]);
    t.ok(ok && asked[0][0] === 1116 && asked[0][1] === 300, 'indoors: from 116 over the anchor, 300 long, past what is no static: ' + JSON.stringify(asked));
    R.pickRay = keepRay; ctx.App._scene.centre = keepCentre; S.staticIds.clear();
  }

  // r103 4: a script's Drop: no test of carrying, one taken from the pack, one reference with the whole count; 0 places one.
  {
    const A = { items: new Map([['gold_001', 1]]) }, at = { key: 'a1', id: 'post_a' };
    const r1 = S.scriptDrop(at, A, 'gold_001', 100, 'Gold_001');
    t.ok(!A.items.has('gold_001') && r1.count === 100 && r1.id === 'Gold_001', 'Drop gold_001 100: one coin taken, a reference of 100 placed: ' + JSON.stringify([r1.count, [...A.items]]));
    const r2 = S.scriptDrop(at, A, 'rock', 0, 'rock');
    t.ok(r2 && r2.count === undefined && S.placed.includes(r2), 'not carried, a count of 0: one placed all the same');
    t.ok(near3(r2.pos, S.posOf(at)) && near3(r2.rot, S.rotOf(at)), 'with no screen ray here: where the actor stands, turned as it is');
  }

  // r104 1: an actor a script's PlayGroup holds does not walk; PlayGroup Idle lets it go.
  {
    S.anims.set('k1', { slots: [{ by: 'PlayGroup', group: 'Idle2' }, null, null, null], queue: [] });
    const H = { key: 'k1', t: { key: 'k1', id: 'x' }, _pace: 50 };
    t.ok(S.scriptHeld('k1') && S.go(H, [100, 0, 0], 100, 10, 0.1, false) === false && H._pace === 0, 'held by PlayGroup: it stands');
    S.anims.get('k1').slots[0] = { by: 'PlayGroup', group: 'Idle' }; t.ok(!S.scriptHeld('k1'), 'PlayGroup Idle lets go');
    S.anims.get('k1').slots[0] = { by: 'AI', group: 'WalkForward' }; t.ok(!S.scriptHeld('k1'), 'the AI\'s own walk holds nothing');
    S.anims.delete('k1');
  }

  // PlaceAtPC: from the player's feet by its heading (looking along +x), the copy turned that way.
  p = run('PlaceAtPC "rock" 1 100 0');
  t.ok(near3(p.pos.map(v => Math.round(v * 1000) / 1000), [2100, 2000, 0]), 'PlaceAtPC in front of the player: ' + JSON.stringify(p.pos));
  t.ok(Math.abs(p.rot[2] - Math.PI / 2) < 1e-6 && p.rot[0] === 0 && p.rot[1] === 0, 'and turned as the player: ' + JSON.stringify(p.rot));

  // r105 1: an NPC's race's own spells count as carried (`race_spells`), and RemoveSpell does not take them: AddSpell does nothing.
  {
    const got = S.readScene({ actors: [['npc_kh', 'NPC_', 0]], races: [['khajiit', 0.9, 0.8]], race_spells: [[0, 'Eye of Night']], actor_race: [[0, 0, 1]] });
    t.ok(got.actors.npc_kh.race === 'khajiit' && got.actors.npc_kh.raceSpells.has('eye of night') && got.actors.npc_kh.weight === 0.8, 'the race and its spells reach the actor: ' + JSON.stringify(got.actors.npc_kh));
    S.actorDefs.set('npc_kh', got.actors.npc_kh);
    const A = { key: 'kh1', id: 'npc_kh', spells: new Set() };
    t.ok(S.carriesSpell(A, 'eye of night') && !S.carriesSpell(A, 'fireball'), 'an NPC carries its race\'s spell, not another');
    S.actorDefs.delete('npc_kh');
  }

  // r105 3 (5 in its list): an earlier copy with its mesh loaded is met by its triangles (the renderer's own test), so a ray
  // its box would stop but its mesh lets through (an arch) passes; with no mesh, the box.
  {
    const R = ctx.App.R, keep = R._hitParts, calls = [];
    const box = { x0: -10, y0: -10, z0: 0, x1: 10, y1: 10, z1: 50 }, parts = [{ pos: [] }];
    R._hitParts = (o, eye, d) => { calls.push([o.m.slice(), eye.slice(), d.slice()]); return o.parts === parts ? null : 5; };
    const c = { pos: [100, 0, 0], rot: [0, 0, Math.PI / 2], box, parts };
    t.ok(S.placeCopyHit(c, [0, 0, 20], [1, 0, 0]) === null && calls.length === 1, 'by its triangles: through the arch');
    const m = calls[0][0];
    t.ok(Math.abs(m[3] - 100) < 1e-9 && m[7] === 0 && m[11] === 0 && Math.abs(m[0]) < 1e-9 && Math.abs(Math.abs(m[1]) - 1) < 1e-9 && m[10] === 1, 'its matrix: the turn and the spot: ' + JSON.stringify(m));
    t.ok(Math.abs(S.placeCopyHit({ pos: [100, 0, 0], rot: [0, 0, 0], box }, [0, 0, 20], [1, 0, 0]) - 90) < 1e-9, 'no mesh: its box, 90 away');
    R._hitParts = keep;
  }
};
