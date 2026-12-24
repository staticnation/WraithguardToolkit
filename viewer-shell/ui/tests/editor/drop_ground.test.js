/* The Construction Set's F, "drop to ground" (cs-ghidra/archive/r26.md 5): rays straight down from the
   object's lowest world-space vertices (within 1 unit of the lowest), the object itself left out,
   a hit counting from 0.1 below; in an exterior the land under each vertex too, from either side;
   the smallest absolute distance wins; with none an exterior takes the land under the first foot
   vertex and an interior stays. z only, the whole selection. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({ modules: EDITOR, engine: (c) => c === 'editor_tags' ? [] : c === 'editor_records' ? { plugins: [], rows: [] }
    : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {} });
  const { w } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  E.on = true;
  w.eval('var App={R:null,_scene:{centre:{kind:"ext"}}}');
  const near = (a, b) => Math.abs(a - b) < 1e-4;

  // A flat floor object (a 2000-wide square at z) as a pickable that answers a straight-down ray.
  const floor = (key, z, x0 = -1000, x1 = 1000) => ({ refKey: key, m: [1,0,0,0, 0,1,0,0, 0,0,1,0], wpos: [0,0,0],
    top: z, x0, x1, parts: [{ pos: new Float32Array([x0,x0,z, x1,x0,z, x0,x1,z]) }] });
  // An object whose feet are the listed local points (a stand on a slope: one foot lower).
  const obj = (key, pts, z = 0, rotZ90 = false) => ({ refKey: key, wpos: [10, 20, z], rot: [0,0,0], scale: 1,
    m: rotZ90 ? [0,-1,0,10, 1,0,0,20, 0,0,1,z] : [1,0,0,10, 0,1,0,20, 0,0,1,z], parts: [{ pos: new Float32Array(pts.flat()) }] });
  let R, sent, land = null;
  const setup = (objs, ground, kind) => {
    sent = [];
    land = ground;
    R = { pickables: objs, groundZ: ground ? (x, y) => ground(x, y) : undefined,
      pickRay: (eye, d) => {
        let best = null;
        for (const o of R.pickables) {
          if (o.top == null || eye[0] < o.x0 || eye[0] > o.x1 || eye[1] < (o.y0 ?? o.x0) || eye[1] > (o.y1 ?? o.x1)) continue;
          const tt = eye[2] - o.top;
          if (tt > 0 && (best == null || tt < best.t)) best = { obj: o, t: tt, p: [eye[0], eye[1], o.top] };
        }
        return best;
      } };
    w.App.R = R; w.App._scene = { centre: { kind } };
    E.sendRef = (ref, ch) => sent.push([ref, ch]);
  };
  const z = () => sent.map(s => s[1][0][1][2]);

  // Feet: the vertices within 1 unit of the lowest, in world space (rotation counts).
  let a = obj('a', [[0,0,0], [5,0,0.5], [0,5,3], [0,0,20]], 50);
  setup([a], null, 'ext');
  let f = E.feet(a);
  t.ok(f.length === 2 && f.every(v => v[2] >= 50 && v[2] <= 50.5), 'feet: only the vertices within 1 of the lowest: ' + JSON.stringify(f));
  const rot = obj('r', [[5,0,0], [0,7,9]], 0, true);
  t.ok(JSON.stringify(E.feet(rot)) === '[[10,25,0]]', 'feet: through the matrix, a quarter turn sends local +x to world +y: ' + JSON.stringify(E.feet(rot)));

  // Interior: a floor 30 below; the object's own box is left out; z only.
  a = obj('a', [[0,0,0], [4,0,0]], 100);
  setup([a, floor('fl', 70)], null, 'int');
  E.drop([{ hit: a, ref: { cell: 'c', origin: 'x', refr: 1 } }]);
  t.ok(sent.length === 1 && JSON.stringify(sent[0][1]) === '[["translation",[10,20,70]]]', 'interior: onto the floor, x and y kept: ' + JSON.stringify(sent));

  // A hit within 0.1 below does not count: the object stays (interior, nothing else).
  a = obj('a', [[0,0,0]], 100);
  setup([a, floor('fl', 99.95)], null, 'int');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(sent.length === 0, 'a surface 0.05 under the foot is passed over: nothing sent');

  // The reference itself is ignored, even when it is the only thing there.
  a = Object.assign(obj('a', [[0,0,0]], 100), { top: 90, x0: -1000, x1: 1000 });
  setup([a], null, 'int');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(sent.length === 0, 'itself left out');

  // Exterior: land above lifts a sunk object (|land - foot| smaller than the floor's distance).
  a = obj('a', [[0,0,0]], 100);
  setup([a, floor('fl', 20)], () => 104, 'ext');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(z().length === 1 && near(z()[0], 104), 'exterior: the land 4 above beats the floor 80 below, the sunk object is lifted: ' + z());

  // Exterior: the nearest of land (-30) and an object (-12) wins.
  setup([a, floor('fl', 88)], () => 70, 'ext');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(near(z()[0], 88), 'exterior: the nearer surface of the two sources: ' + z());

  // The smallest absolute distance over all feet: the high foot touches a ledge 2 below, the low one has 10.
  const s = obj('s', [[0,0,0], [50,0,0.8]], 100);
  const ledge = floor('ledge', 98.2, 40, 60);   // under x = 50 + 10 = 60 world: the second foot
  ledge.x0 = 55; ledge.x1 = 65; ledge.y0 = -1000; ledge.y1 = 1000;
  setup([s, ledge, floor('fl', 90)], null, 'int');
  E.drop([{ hit: s, ref: {} }]);
  t.ok(near(z()[0], 100 + (98.2 - 100.8)), 'the nearest over the feet (the ledge 2.6 below the high foot at 100.8): ' + z());

  // No hit: an exterior falls to the land under the first foot vertex; an interior stays.
  a = obj('a', [[0,0,0]], 100);
  setup([a], (x, y) => 60 + x * 0.1, 'ext');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(near(z()[0], 61), 'exterior, nothing else: the land under the foot (x = 10 gives 61): ' + z());
  setup([a], null, 'int');
  E.drop([{ hit: a, ref: {} }]);
  t.ok(sent.length === 0, 'interior, no hit: unchanged');

  // The whole selection, each by its own distance.
  const b = obj('b', [[0,0,0]], 200);
  setup([a, b, floor('fl', 10)], null, 'int');
  E.drop([{ hit: a, ref: { id: 1 } }, { hit: b, ref: { id: 2 } }]);
  t.ok(sent.length === 2 && near(z()[0], 10) && near(z()[1], 10), 'both selected objects dropped: ' + z());
};
