/* A drop onto the world (src/95_wg_play_menus.js `drop`, `landing`; Morrowind.exe 0x58f810, 0x590560, 0x49b090;
   cs-ghidra/archive/r73_reading_list.md 2.4): a ray from the camera through the cursor, iMaxActivateDist long, against the
   objects (skinned shapes left out) and the land; the nearest hit takes the item when its normal's z is 0.5 or more,
   else the player's own position set down from half height. Turned as the player is, raised by its box's depth under its
   origin when under 128; a bound item refused with sBarterDialog12; nothing while bartering; OnPCDrop set
   (73_wg_scripts.js `pcDrop`). And the renderer's `pickRay` answering a normal and leaving skinned shapes out. */
'use strict';
const { page, addTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8');

const DATA = () => ({
  items: {
    potion: { t: 'ALCH', id: 'potion', n: 'Potion', w: 1, v: 5, model: 'm\\potion.nif', fx: [[75, -1, -1, 0, 0, 5, 1, 1]] },
    rock: { t: 'MISC', id: 'rock', n: 'Rock', w: 1, v: 1, model: 'm\\rock.nif' },
    tall: { t: 'MISC', id: 'tall', n: 'Tall', w: 1, v: 1, model: 'm\\tall.nif' },
    bound_dagger: { t: 'WEAP', id: 'bound_dagger', n: 'Bound Dagger', st: 0, w: 0, v: 0, health: 100, dmg: [1, 2, 1, 2, 1, 2] },
  },
  ench: {}, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  gmst: { fencumbrancestrmult: 5, sbarterdialog12: 'You cannot sell or drop bound items.' }, effectNames: [],
});

module.exports = async (t) => {
  const near = (a, b) => Math.abs(a - b) < 1e-6, near3 = (a, b) => !!a && !!b && a.every((v, i) => near(v, b[i]));
  const J = JSON.stringify;

  // ---- the renderer's pickRay: the triangle's normal, turned to face the ray, and skinned shapes left out on asking.
  {
    const rctx = { console, Math, window: { addEventListener() {} }, document: {}, performance: { now: () => 0 } };
    vm.createContext(rctx);
    vm.runInContext(src('06_mge.js').replace(/^class (\w+)/mg, 'var $1=class $1') + '\n' + src('06_gl.js').replace(/^class (\w+)/mg, 'var $1=class $1'), rctx);
    const RP = rctx.Renderer.prototype;
    // A floor square at z 0 (two triangles, two-sided) and, nearer, a wall at x 50 that is skinned.
    const floor = { m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], aabb: { x0: -100, y0: -100, z0: -1, x1: 100, y1: 100, z1: 1 },
      parts: [{ pos: new Float32Array([-100, -100, 0, 100, -100, 0, 100, 100, 0, -100, 100, 0]), idx: [0, 1, 2, 0, 2, 3], drawMode: 3 }] };
    // Tilted 60 degrees about x by its matrix: the normal goes through the instance's rotation.
    const c = Math.cos(Math.PI / 3), s = Math.sin(Math.PI / 3);
    const tilted = { m: [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 300], aabb: { x0: -100, y0: -100, z0: 200, x1: 100, y1: 100, z1: 400 },
      parts: [{ pos: new Float32Array([-100, -100, 0, 100, -100, 0, 100, 100, 0, -100, 100, 0]), idx: [0, 1, 2, 0, 2, 3], drawMode: 3 }] };
    const wall = { m: [1, 0, 0, 50, 0, 1, 0, 0, 0, 0, 1, 0], aabb: { x0: 49, y0: -100, z0: -100, x1: 51, y1: 100, z1: 200 },
      parts: [{ pos: new Float32Array([0, -100, -100, 0, 100, -100, 0, 100, 200, 0, -100, 200]), idx: [0, 1, 2, 0, 2, 3], drawMode: 3, skin: {} }] };
    const R = Object.create(RP); R.pickables = [floor, wall];
    // From (0, 0, 100) down and along +x: meets the wall (at x 50) before the floor (at x 100).
    const d = [Math.SQRT1_2, 0, -Math.SQRT1_2];
    let h = R.pickRay([0, 0, 100], d, 1000);
    t.ok(h && h.obj === wall && h.n === undefined, 'no options: the wall, nearest, and no normal: ' + J(h && { t: h.t, n: h.n }));
    h = R.pickRay([0, 0, 100], d, 1000, { noSkin: true });
    t.ok(h && h.obj === floor && near(h.t, 100 * Math.SQRT2) && near3(h.n, [0, 0, 1]), 'skinned shapes left out: the floor, its normal up: ' + J(h && { t: h.t, n: h.n }));
    h = R.pickRay([0, 0, -100], [0, 0, 1], 1000, { noSkin: true });
    t.ok(h && h.obj === floor && near3(h.n, [0, 0, -1]), 'from under: the normal turned to face the ray: ' + J(h && h.n));
    R.pickables = [tilted];
    h = R.pickRay([10, 5, 1000], [0, 0, -1], 2000, {});
    t.ok(h && near3(h.n, [0, -s, c]), 'the instance\'s rotation turns the normal (z ' + c + '): ' + J(h && h.n));
  }

  // ---- OnPCDrop: set on the dropped reference when its script declares it (73_wg_scripts.js `pcDrop`).
  {
    const ctx = {
      console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
      performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout,
      document: { activeElement: null }, $: () => null, escHtml: s => String(s), schedulePreview() {},
      App: { _scene: { origin: [0, 0], cells: [] }, R: null },
      WgSound: { place: { on: true }, audio: () => ({}), placeGraph() {} },
      Engine: { async call() { return {}; }, async bytes() { throw new Error('none'); } },
    };
    vm.createContext(ctx);
    addTables(ctx);
    vm.runInContext(src('73_wg_scripts.js').replace(/^const (\w+)=/mg, 'var $1='), ctx);
    const S = ctx.WgScripts;
    S.parsed.set('dropped_s', S.parse('begin dropped_s\nshort OnPCDrop\nend'));
    S.parsed.set('plain_s', S.parse('begin plain_s\nshort other\nend'));
    S.objScript.set('rock', 'dropped_s'); S.objScript.set('stone', 'plain_s');
    const ref = { id: 'Rock', key: 'scr:7', pos: [9000, -10, 5], rot: [0, 0, 1], cell: '' };
    t.ok(S.pcDrop(ref) === true, 'a script with the local: set');
    const it = S.inst.get('scr:7');
    t.ok(it && it.script === 'dropped_s' && it.cell === '1,-1' && it.locals.get('onpcdrop').v === 1 && it._ref === ref, 'its instance made with OnPCDrop 1: ' + J(it && { cell: it.cell, v: it.locals.get('onpcdrop').v }));
    t.ok(S.pcDrop({ id: 'stone', key: 'scr:8', pos: [0, 0, 0], rot: [0, 0, 0], cell: 'vivec' }) === false && S.inst.get('scr:8').cell === 'vivec', 'without the local: nothing set');
    t.ok(S.pcDrop({ id: 'nothing', key: 'scr:9', pos: [0, 0, 0] }) === false && !S.inst.has('scr:9'), 'no script: no instance');
  }

  // ---- Play's drop: where it lands.
  const said = [];
  const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}, headHeight(){ return 128; }};
    var WgPlay={reach:200, say(t){ window.__said.push(t); }};
    var WgMagic={ids:new Map([[120, ['bound_dagger']]])};
    var WgPlaySvc={open:false, kind:''};
    var WgScripts={actors:new Map(), placed:[], _placeN:0, weapons:new Map(), dropped:[], actorOf(){ let A=this.actors.get('player'); if(!A){ A={attr:[40,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(30)}; this.actors.set('player', A); } return A; },
      posOf(){ return [1010, 2020, 30]; }, rotOf(){ return [0, 0, 0.75]; }, cellOf(){ return ''; }, pcDrop(r){ this.dropped.push(r.key); return true; }};
    var meshKey=p=>p.toLowerCase();
    var App={_scene:{origin:[1000, 2000]}, meshCache:new Map([['meshes\\\\m\\\\rock.nif', {visAabb:{x0:-5, y0:-5, z0:-12, x1:5, y1:5, z1:3}}], ['meshes\\\\m\\\\tall.nif', {visAabb:{x0:-5, y0:-5, z0:-200, x1:5, y1:5, z1:3}}]]), R:null};`);
  w.__said = said;
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus;
  await M.load();
  const A = M.player();
  A.items.set('potion', 7); A.items.set('rock', 3); A.items.set('tall', 1); A.items.set('bound_dagger', 1);
  const S = w.WgScripts, last = () => S.placed[S.placed.length - 1];
  // The scene: the player (renderer units) at (10, 20), feet at 30. The cursor's ray and what it meets are the test's own.
  const scene = { hit: null, land: null, rays: [] };
  w.App.R = {
    rayAt: (x, y) => ({ eye: [x, y, 146], dir: (scene.dir || [0, 0.6, -0.8]).slice() }),
    pickRay(eye, d, max, opt) {
      scene.rays.push({ eye: eye.slice(), d: d.slice(), max, opt });
      // Straight down from the player: a table top at 50 (its normal up) when asked for.
      if (d[2] === -1 && scene.table && Math.abs(eye[0] - 10) < 1 && eye[2] - 50 <= max) return { obj: {}, t: eye[2] - 50, p: [eye[0], eye[1], 50], n: [0, 0, 1] };
      if (d[2] === -1) return null;
      return scene.hit;
    },
    groundZ: (x, y) => scene.land,
  };

  // A floor under the cursor within reach, its normal up: there, in the world, turned as the player.
  scene.hit = { obj: {}, t: 150, p: [100, 200, 26], n: [0, 0.1, 0.99] };
  t.ok(M.drop('potion', 1, { x: 100, y: 110 }) && near3(last().pos, [1100, 2200, 26]) && near3(last().rot, [0, 0, 0.75]), 'under the cursor, turned as the player: ' + J(last()));
  const cast = scene.rays[0];
  t.ok(cast && cast.max === 200 && cast.opt && cast.opt.noSkin && near3(cast.eye, [100, 110, 146]), 'the ray: from the camera through the cursor, iMaxActivateDist long, skinned shapes left out: ' + J(cast));
  t.ok(S.dropped[S.dropped.length - 1] === last().key, 'OnPCDrop set on it');
  // A steep face (normal z under 0.5): the player's own position, its feet's height (no floor found within half height).
  scene.hit = { obj: {}, t: 100, p: [80, 150, 60], n: [0, -0.9, 0.43] };
  M.drop('potion', 1, { x: 1, y: 1 });
  t.ok(near3(last().pos, [1010, 2020, 30]), 'a steep hit: at the player\'s feet: ' + J(last().pos));
  // ... and with a table top 20 over the feet, inside half the body's height (64): set down on it.
  scene.table = true;
  M.drop('potion', 1, { x: 1, y: 1 });
  t.ok(near3(last().pos, [1010, 2020, 50]), 'set down from half height onto the table: ' + J(last().pos));
  const down = scene.rays[scene.rays.length - 1];
  t.ok(near3(down.eye, [10, 20, 94]) && down.max >= 1e6 && near3(down.d, [0, 0, -1]), 'the ray straight down: from half height (64), as far as it goes (r103 2): ' + J(down));
  // Standing on something (the walk's ground, mobile bit 21): the feet's own, the table not asked (r103 2).
  w.App.R.walkSt = { ground: true }; M.drop('potion', 1, { x: 1, y: 1 });
  t.ok(near3(last().pos, [1010, 2020, 30]), 'standing: the feet\'s own spot: ' + J(last().pos));
  delete w.App.R.walkSt;
  scene.table = false;
  // Nothing under the cursor (it looks up at the sky), the land 10 under the feet: the fall-back finds the land.
  scene.hit = null; scene.land = 20; scene.dir = [0, 0.6, 0.8];
  M.drop('potion', 1, { x: 1, y: 1 });
  t.ok(near3(last().pos, [1010, 2020, 20]), 'nothing within reach: the player\'s position, on the land under it: ' + J(last().pos));
  scene.dir = null;
  // The land under the cursor nearer than any object: there. (The ray from (100, 110, 146) along (0, 0.6, -0.8) meets z 20 at t 157.5.)
  scene.hit = { obj: {}, t: 190, p: [0, 0, 0], n: [0, 0, 1] };
  M.drop('potion', 1, { x: 100, y: 110 });
  t.ok(Math.abs(last().pos[2] - 20) < 0.01 && Math.abs(last().pos[1] - (2000 + 110 + 0.6 * 157.5)) < 0.05 && near(last().pos[0], 1100), 'the land under the cursor, nearer than the object: ' + J(last().pos));
  // An object hit past reach is not taken.
  scene.land = null; scene.hit = { obj: {}, t: 250, p: [100, 200, 26], n: [0, 0, 1] };
  M.drop('potion', 1, { x: 1, y: 1 });
  t.ok(near3(last().pos, [1010, 2020, 30]), 'past iMaxActivateDist: the player\'s feet: ' + J(last().pos));
  t.ok(!A.items.has('potion'), 'all seven dropped');

  // Raised by the box's depth under its origin when under 128 (a mesh already read); 200 deep is not raised.
  scene.hit = { obj: {}, t: 150, p: [100, 200, 26], n: [0, 0, 1] };
  M.drop('rock', 2, { x: 1, y: 1 });
  const two = last();
  t.ok(near(two.pos[2], 38) && two.count === 2, 'two rocks: one reference with its count (r103 3), raised by 12: ' + J([two.pos, two.count]));
  M.drop('tall', 1, { x: 1, y: 1 });
  t.ok(near(last().pos[2], 26), 'a box 200 deep: not raised: ' + J(last().pos));

  // Gold becomes one pile by its amount, which it keeps (r103 3): 37 gold is gold_025 holding 37; taken, 37 come back.
  A.items.set('gold_001', 37);
  t.ok(M.drop('gold_001', 37, { x: 1, y: 1 }) && last().id === 'gold_025' && last().gold === 37 && !A.items.has('gold_001'), 'gold: a pile by its amount: ' + J([last().id, last().gold]));
  t.ok(M.goldPile(4) === 'gold_001' && M.goldPile(5) === 'gold_005' && M.goldPile(10) === 'gold_010' && M.goldPile(99) === 'gold_025' && M.goldPile(100) === 'gold_100', 'the pile table');

  // A bound item: refused with sBarterDialog12, kept.
  const n0 = S.placed.length;
  t.ok(M.drop('bound_dagger', 1, { x: 1, y: 1 }) === false && A.items.get('bound_dagger') === 1 && S.placed.length === n0, 'a bound item is not dropped');
  t.ok(said[said.length - 1] === 'You cannot sell or drop bound items.', 'and says sBarterDialog12: ' + J(said));
  // While bartering nothing is dropped, and nothing is said.
  w.WgPlaySvc.open = true; w.WgPlaySvc.kind = 'barter';
  const s0 = said.length;
  t.ok(M.drop('rock', 1, { x: 1, y: 1 }) === false && A.items.get('rock') === 1 && S.placed.length === n0 && said.length === s0, 'nothing dropped while bartering');
  w.WgPlaySvc.kind = 'training';
  t.ok(M.drop('rock', 1, { x: 1, y: 1 }) === true, 'another service window does not stop it');
  w.WgPlaySvc.open = false;

  // Let go over the world: under the pointer.
  A.items.set('potion', 1);
  scene.hit = { obj: {}, t: 150, p: [300, 400, 26], n: [0, 0, 1] };
  M.pickUp({ key: 'potion', id: 'potion', count: 1, r: M.item('potion') }, 'pack', null);
  t.ok(await M.letGo('world', false, false, { x: 5, y: 6 }) === true && near3(last().pos, [1300, 2400, 26]) && near3(scene.rays[scene.rays.length - 1].eye, [5, 6, 146]), 'let go over the world: under the pointer: ' + J(last().pos));
};
