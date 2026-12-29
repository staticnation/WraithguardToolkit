/* Play's map picture leaves out doors, items and lights as well as people (cs-ghidra/archive/r70_open_rows.md): 06_gl.js
   `mapPicture` writes the instances it is given in `hide` as nothing while it draws, and puts them back after; a static
   and the land are drawn as before. */
'use strict';
const fs = require('fs');
const path = require('path');

const gl = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8');
// One method of the renderer's class, as a function of `this` (`async` kept).
const method = name => {
  let i = gl.indexOf('\n  ' + name + '('), async = false;
  if (i < 0) { i = gl.indexOf('\n  async ' + name + '('); async = true; }
  if (i < 0) throw new Error('no ' + name);
  const open = gl.indexOf('{', i), args = gl.slice(gl.indexOf('(', i) + 1, gl.indexOf(')', i));
  let depth = 0, j = open;
  for (; j < gl.length; j++) { if (gl[j] === '{') depth++; else if (gl[j] === '}' && --depth === 0) break; }
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  return new (async ? AsyncFunction : Function)(args, gl.slice(open + 1, j));
};

module.exports = async (t) => {
  const mapPicture = method('mapPicture'), mapHide = method('_mapHide');
  const zero = m => m.every(x => x === 0);
  const M = n => { const a = new Float32Array(24); a.fill(n); return a; };
  // Batches as the scene builds them: a door, a sword on the floor and a lantern placed among a static's instances.
  const door = { id: 'door', mats: M(1) }, sword = { id: 'sword', mats: M(2) }, lantern = { id: 'lantern', mats: M(3) }, rock = { id: 'rock', mats: M(4) };
  const drawn = new Map([door, sword, lantern, rock].map(b => [b, b.mats.slice()]));   // what the card would draw
  const land = [{ id: 'chunk' }];
  const noop = () => {};
  const glStub = new Proxy({ fenceSync: () => ({}), clientWaitSync: () => 1, ALREADY_SIGNALED: 1, WAIT_FAILED: 0 }, { get: (o, k) => (k in o ? o[k] : noop) });
  let seen = null;
  const R = {
    gl: glStub, opts: { lights: 'on' }, cellChunks: land, _mapTarget: { n: 4, big: {}, small: {} },
    setInstance(b, k, m) { drawn.get(b).set(m, k * 12); return true; },
    _mapHide: mapHide,
    _drawFrame() {
      seen = { door: zero(drawn.get(door).subarray(12, 24)), sword: zero(drawn.get(sword).subarray(12, 24)), lantern: zero(drawn.get(lantern).subarray(12, 24)),
        rockOne: zero(drawn.get(rock).subarray(12, 24)), doorOther: zero(drawn.get(door).subarray(0, 12)), land: this.cellChunks === land && this.cellChunks.length === 1,
        lamps: this.opts.lights, skip: this._mapView.skip };
    },
  };
  const hide = [{ batches: [door], arr: door.mats, i: 1 }, { batches: [sword], arr: sword.mats, i: 1 }, { batches: [lantern], arr: lantern.mats, i: 1 }];
  const people = new Set([{ id: 'npc' }]);
  const px = await mapPicture.call(R, { x: 0, y: 0, z: 0, half: 4096, up: [0, 1], size: 4, dry: false, skip: people, hide });
  t.ok(px && px.w === 4, 'a picture comes back');
  t.ok(seen && seen.door && seen.sword && seen.lantern, 'the door, the sword and the lantern are not drawn on it: ' + JSON.stringify(seen));
  t.ok(seen && !seen.rockOne && !seen.doorOther, 'a static is, and so is another instance of the same batch');
  t.ok(seen && seen.land, 'the land is drawn as before');
  t.ok(seen && seen.lamps === 'off', 'no lamps on the picture, so a light left out takes no light away');
  t.ok(seen && seen.skip === people, 'people are still left out by their batches');
  t.ok([door, sword, lantern].every(b => drawn.get(b).every((x, i) => x === b.mats[i])), 'after it, every instance is back as the scene holds it');
  t.ok(R.opts.lights === 'on' && !R._mapView, 'and the view as it was');

  // One Play hides itself (its matrix zero in the scene's array) stays hidden after the picture.
  const ghost = { id: 'ghost', mats: M(5) }; ghost.mats.fill(0, 12, 24); drawn.set(ghost, M(9));
  const back = mapHide.call(R, [{ batches: [ghost], arr: ghost.mats, i: 1 }]);
  back();
  t.ok(zero(drawn.get(ghost).subarray(12, 24)), 'a reference Play hides stays hidden');
  t.ok(mapHide.call(R, []) === null && mapHide.call(R, undefined) === null, 'nothing to put back with none');
};
