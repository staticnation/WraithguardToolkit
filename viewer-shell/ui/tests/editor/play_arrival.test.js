/* Arriving in another cell in Play: the body lands on what is there, not on the land under it, although the collision of
   the cell just left still stands when it arrives (71_wg_walk.js `near`, `worldOf`; 95_wg_play.js `standing`). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=');

/** A `collision_bundle` answer: a 2000-unit square at z 0 for each mesh. */
const bundle = meshes => {
  const parts = meshes.map(m => {
    const v = [-1000, -1000, 0, 1000, -1000, 0, 1000, 1000, 0, -1000, -1000, 0, 1000, 1000, 0, -1000, 1000, 0];
    const b = Buffer.alloc(9 + 72); b.write('GDCL', 0); b.writeUInt32LE(2, 5); v.forEach((x, i) => b.writeFloatLE(x, 9 + i * 4));
    const p = Buffer.from(m), head = Buffer.alloc(2), len = Buffer.alloc(4); head.writeUInt16LE(p.length); len.writeUInt32LE(b.length);
    return Buffer.concat([head, p, len, b]);
  });
  const n = Buffer.alloc(4); n.writeUInt32LE(parts.length);
  const all = Buffer.concat([Buffer.from('GDCB'), n, ...parts]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
};

module.exports = async (t) => {
  let fail = false;
  const ctx = {
    console, Math, JSON, Map, Set, Float32Array, DataView, ArrayBuffer, Uint8Array, TextDecoder, Promise, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {} },
    $: () => null, toast() {}, App: { R: null }, GameData: { sig: 1 },
    Engine: { async call() { return {}; }, async bytes(c, a) { await new Promise(r => setTimeout(r, 5)); if (fail) throw new Error('busy'); return bundle(a.meshes); } },
  };
  vm.createContext(ctx);
  vm.runInContext(['06_mge.js', '06_gl.js', '71_wg_walk.js', '95_wg_play.js'].map(src).join('\n'), ctx);
  const W = ctx.WgWalk, P = ctx.WgPlay;
  const id = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const body = Object.create(ctx.Renderer.prototype);
  Object.assign(body, { cam: { tx: 0, ty: 0, tz: 116, dist: 1, az: 0, el: 0 }, fly: { keys: {}, vel: [0, 0, 0], last: 0, pad: null }, walkSt: { vz: 0, ground: true },
    pickRay: () => null, water: null, walkBody: W, walk: true, playRules: P });

  // In the hold: its floor at 0.
  const hold = [{ model: 'hold.nif', m: id(0, 0, 0) }];
  ctx.App.R = Object.assign(body, { pickables: hold, groundZ: () => null });
  ctx.App._scene = { origin: [0, 0], centre: { kind: 'int', name: 'Imperial Prison Ship' } };
  await W.build(hold, [0, 0]);
  t.ok(W.ray([0, 0, 50], [0, 0, -1]).t === 50, 'the hold has its floor');

  // Out on deck: the deck at 300, the sea bed at -763. The old scene's collision is not this one's.
  const deck = [{ model: 'deck.nif', m: id(100, 100, 300) }];
  Object.assign(body, { pickables: deck, groundZ: () => -763 });
  ctx.App._scene = { origin: [-12288, -77824], centre: { kind: 'ext', name: '' } };
  t.ok(W.worldOf(W) === null && W.floorUnknown(100, 100), 'the hold\'s floor is no floor out here, and none is known yet');
  const pos = [-12188, -77724, 320];
  t.ok(await P.standing(pos) === true && !P.arriving, 'the deck was waited for');
  body.cam.tx = 100; body.cam.ty = 100; body.cam.tz = 320 + 116;
  body._walkLand(320);
  t.ok(Math.abs(body._eye()[2] - 116 - 300) < 0.01, 'on the deck, not on the sea bed: ' + (body._eye()[2] - 116));
  t.ok(!W.floorUnknown(100, 100) && W.aiFloor(100, 100, 310, -763) === 300, 'an actor there stands on it too');
  t.ok(W.floorUnknown(5000, 100) || W._ai._picksRef === deck, 'and one beyond what has come in keeps its height');

  // A follower set down on the same spot does not hold the body: it may step away from it, not into another one.
  W._world.actors = [{ key: 'pal', x: 100, y: 100, z0: 300, z1: 428, r: 30 }];
  t.ok(!W.actorAt(110, 100, 300, 29, [100, 100]) && W.actorAt(110, 100, 300, 29, [180, 100]) && W.actorAt(110, 100, 300, 29, [120, 100]), 'out of an overlap, never into one');
  W._world.actors = [];

  // Under a roof above the marker the body stands below it.
  body.cam.tz = 290 + 116 - 100;
  body._walkLand(200);
  t.ok(body._eye()[2] - 116 < 0, 'nothing above a step over the marker is the floor');

  // The third person: the camera is out as far as there is room at once, not a frame inside the head; with a wall right
  // behind, the body is not drawn.
  body.cameraEye = body._eye; body.groundZ = () => null; body.thirdDist = 0; body.cam.dist = 1;
  vm.runInContext('var WgPlayBody={start(){}}', ctx);
  let wall = 1e9; body._walkRay = (o, d, max) => wall < max ? { t: wall } : null;
  P.third(true);
  t.ok(body.cam.dist === 180, 'all the way: ' + body.cam.dist);
  P.third(false); wall = 5; P.third(true);
  t.ok(Math.abs(body.cam.dist - 15) < 1e-6, 'a wall behind: at once ' + body.cam.dist);
  vm.runInContext(src('95_wg_play_body.js') + ';var refMatrix=()=>[1,0,0,7,0,1,0,8,0,0,1,9];var WgScripts={posOf:()=>[0,0,0], rotOf:()=>[0,0,0]};', ctx);
  t.ok(JSON.stringify(ctx.WgPlayBody.matrix({first:false})) === '[0,0,0,7,0,0,0,8,0,0,0,9]', 'no body round the eye');
  wall = 1e9; P.camStep();
  t.ok(ctx.WgPlayBody.matrix({first:false})[0] === 1, 'and there again once the camera is out');

  // Mark, Recall and the Interventions (cs-ghidra/archive/r67_teleports.md).
  vm.runInContext('var WgChargen={off:new Set()};WgScripts.say=()=>{};WgScripts.rotOf=()=>[0,0,2];WgScripts.posOf=()=>[11,12,13];', ctx);
  const went = [], said = [], asked = [], call = ctx.Engine.call;
  P.goDoor = async (d, def, party) => { went.push([d, party]); return true; }; P.say = m => said.push(m);
  ctx.Engine.call = async (c, a) => { asked.push([c, a]); return a.id === 'TempleMarker' ? 'null' : JSON.stringify({ cell: '', pos: [1, 2, 3], rot: [0, 0, 9], door: null }); };
  P.on = true; P.session = { started: true };
  ctx.App._scene = { origin: [0, 0], centre: { kind: 'int', name: 'Shrine' } };
  await P.teleport('recall');
  t.ok(!went.length && !said.length, 'no mark: nothing, and nothing said');
  await P.teleport('mark'); ctx.App._scene = { origin: [0, 0], centre: { kind: 'ext', name: '' } };
  await P.teleport('recall');
  t.ok(JSON.stringify(went.pop()) === '[{"cell":"Shrine","pos":[11,12,13],"rot":[0,0,2]},null]', 'back to the mark, alone');
  await P.teleport('divine');
  t.ok(asked[0][0] === 'nearest_marker' && asked[0][1].room === '' && JSON.stringify(went.pop()[0]) === '{"cell":"","pos":[1,2,3],"rot":[0,0,2]}', 'to the marker, facing as before');
  await P.teleport('almsivi');
  t.ok(!went.length && !said.length, 'no marker: nothing');
  ctx.WgChargen.off.add('teleport'); await P.teleport('recall');
  t.ok(!went.length && said.length === 1, 'teleporting disabled: said, not done');
  ctx.Engine.call = call; P.on = false;

  // An engine that did not answer leaves no mesh without collision for good.
  fail = true;
  const w = await W.make([{ model: 'late.nif', m: id(0, 0, 0) }], [0, 0], 0, false);
  t.ok(w.partial && !W._shapes.has('late.nif'), 'a failed ask is asked again');

  // A town past a door: its asks go out together, a few at a time, and are kept as asked (Static 2027-01-02).
  fail = false;
  let out = 0, most = 0; const order = [], bytes = ctx.Engine.bytes;
  ctx.Engine.bytes = async (c, a) => { out++; most = Math.max(most, out); await new Promise(r => setTimeout(r, a.meshes[0].includes('m0_') ? 20 : 5)); out--; order.push(a.meshes[0]); return bundle(a.meshes); };
  const town = []; for (let i = 0; i < 500; i++) town.push({ model: 'm' + i + '_.nif', m: id(i * 10, 0, 0) });
  const tw = await W.make(town, [0, 0], 0, false);
  t.ok(most > 1 && most <= W.ASKS_AT_ONCE, 'the four asks out together, at most ' + W.ASKS_AT_ONCE + ': ' + most);
  t.ok(!tw.partial && town.every(p => W._shapes.get(p.model)) && tw.count === 1000, 'every mesh\'s shape kept, though the first came back last: ' + tw.count + ' ' + order.join(' ').slice(0, 60));
  ctx.Engine.bytes = bytes;
};
