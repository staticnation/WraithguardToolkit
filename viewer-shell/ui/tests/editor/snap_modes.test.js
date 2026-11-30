/* CSSE-aligned snapping: "Snap every axis" (its legacy mode), Ctrl forcing a snap in a drag,
   and Ctrl+wheel stepping the grid (Ctrl+Shift+wheel the angle) without zooming the camera. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({ modules: EDITOR, engine: (c) => c === 'editor_tags' ? [] : c === 'editor_records' ? { plugins: [], rows: [] }
    : c === 'cells' ? { grid: [], count: 0, interiors: [], interiorCount: 0 } : {} });
  const { w } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  E.on = true; E.grid = 64; E.angle = 45; E.snapAll = true; E.gridOn = false; E.angleOn = false; E.rotWorld = false;  // the harness has no refMatrix, which the world-axes turn needs
  const off = [0, 0, 0];

  // Snap every axis (CSSE legacy) on and off, for a sample drag result.
  const raw = [70, 100, 33];
  E.gridOn = true;
  t.ok(JSON.stringify(E.snapPos(raw, off, [true, true, false])) === '[64,128,64]', 'snap every axis: x, y and z land on the grid');
  t.ok(JSON.stringify(E.snapPos(raw, off, [false, false, true])) === '[64,128,64]', 'snap every axis: a lift snaps x and y too');
  E.snapAll = false;
  t.ok(JSON.stringify(E.snapPos(raw, off, [true, true, false])) === '[64,128,33]', 'off: only the axes moved (z kept)');
  t.ok(JSON.stringify(E.snapPos(raw, off, [false, false, true])) === '[70,100,64]', 'off: a lift snaps z only');
  E.snapAll = true;
  t.ok(JSON.stringify(E.snapPos(raw, [10, 0, 0], [true, true, true])) === '[54,128,64]', 'the world offset is respected');

  // Ctrl forces the snap with Grid off.
  E.gridOn = false;
  t.ok(JSON.stringify(E.snapPos(raw, off, [true, true, false])) === '[70,100,33]', 'Grid off, no Ctrl: free');
  t.ok(JSON.stringify(E.snapPos(raw, off, [true, true, false], true)) === '[64,128,64]', 'Grid off, Ctrl: snapped');

  // A real drag through grab(): Ctrl on the move event.
  const hit = { m: [1,0,0,70, 0,1,0,100, 0,0,1,33], wpos: [70, 100, 33], rot: [0,0,0], scale: 1, refKey: 'a' };
  const sel = { hit, ref: { cell: 'c', origin: 'x', refr: 1 } };
  const sent = [];
  w.eval('var App={R:null}');
  w.App.R = { cv: w.document.createElement('canvas'), pickAt: () => hit, rayAt: (x, y) => ({ eye: [x, y, 100], dir: [0, 0, -1] }),
    setStaticHighlight() {}, pickables: [hit] };
  E.selected = () => sel; E.sendRef = (r, s) => sent.push(s); E.onPlane = (ray, z) => [ray.eye[0], ray.eye[1], z];
  const drag = (ctrl, shift) => {
    const g = E.grab({ clientX: 0, clientY: 0, shiftKey: shift });
    g.move({ clientX: shift ? 100 : 10, clientY: 5, ctrlKey: ctrl, shiftKey: shift }); g.end();
    return sent.pop();
  };
  E.gridOn = false;
  t.ok(JSON.stringify(drag(false)) === '[["translation",[80,105,33]]]', 'free move: ' + JSON.stringify(sent));
  t.ok(JSON.stringify(drag(true)) === '[["translation",[64,128,64]]]', 'Ctrl-move snaps with Grid off (all axes)');
  E.angleOn = false; E.rotWorld = false;  // the harness has no refMatrix, which the world-axes turn needs
  const turn = drag(true, true), free = drag(false, true);
  const step = 45 * Math.PI / 180;
  t.ok(Math.abs(turn[0][1][2] / step - Math.round(turn[0][1][2] / step)) < 1e-9, 'Ctrl-turn snaps to the angle');
  t.ok(Math.abs(free[0][1][2] / step - Math.round(free[0][1][2] / step)) > 1e-3, 'turn without Ctrl is free');

  // Stepping.
  const S = [8, 16, 32, 64, 128, 256, 512];
  t.ok(E.stepFrom(S, 64, 1) === 128 && E.stepFrom(S, 64, -1) === 32, 'a step each way');
  t.ok(E.stepFrom(S, 512, 1) === 512 && E.stepFrom(S, 8, -1) === 8, 'clamped at the ends');
  t.ok(E.stepFrom(S, 20, 1) === 32 && E.stepFrom(S, 20, -1) === 16, 'between steps: the nearest that way');
  t.ok(E.stepFrom(S, 1, 1) === 8 && E.stepFrom(S, 1000, -1) === 512, 'outside the range');

  // Ctrl+wheel: steps the grid, saved, toast, no zoom.
  let zoomed = 0;
  w.App.R.cv.addEventListener('wheel', () => { zoomed++; });
  w.document.body.append(w.App.R.cv);
  const wheel = (o) => { const e = new w.WheelEvent('wheel', Object.assign({ bubbles: true, cancelable: true }, o)); w.App.R.cv.dispatchEvent(e); return e; };
  const n0 = p.toasts.length;
  let e = wheel({ deltaY: -100, ctrlKey: true });
  t.ok(E.grid === 128 && e.defaultPrevented && zoomed === 0, 'Ctrl+wheel up: grid 128, no zoom');
  t.ok(p.toasts.length > n0 && /Grid: 128/.test(JSON.stringify(p.toasts[p.toasts.length - 1])), 'toast "Grid: 128"');
  wheel({ deltaY: 100, ctrlKey: true }); wheel({ deltaY: 100, ctrlKey: true });
  t.ok(E.grid === 32, 'down twice: 32');
  for (let i = 0; i < 6; i++) wheel({ deltaY: 100, ctrlKey: true });
  t.ok(E.grid === 8, 'clamped at 8');
  wheel({ deltaY: -100, ctrlKey: true, shiftKey: true });
  t.ok(E.angle === 90 && zoomed === 0, 'Ctrl+Shift+wheel steps the angle (45 -> 90)');
  wheel({ deltaY: 100, ctrlKey: true, shiftKey: true });
  t.ok(E.angle === 45 && /Angle: 45/.test(JSON.stringify(p.toasts[p.toasts.length - 1])), 'and back, toast "Angle: 45"');
  const saved = JSON.parse(w.localStorage.getItem('wgEditorPrefs'));
  t.ok(saved.grid === 8 && saved.angle === 45 && saved.snapAll === true, 'saved to the prefs: ' + JSON.stringify(saved));

  // Plain wheel and an Editor that is off still reach the camera.
  wheel({ deltaY: 100 });
  t.ok(zoomed === 1 && E.grid === 8, 'a plain wheel is the camera\'s');
  E.on = false; wheel({ deltaY: 100, ctrlKey: true });
  t.ok(zoomed === 2 && E.grid === 8, 'Editor off: Ctrl+wheel is the camera\'s');
  E.on = true;
  // During a turn drag the wheel steps the angle.
  E.angle = 45; E._dragMode = 'turn2'; wheel({ deltaY: 100, ctrlKey: true });
  t.ok(E.angle === 30 && E.grid === 8, 'mid-turn, Ctrl+wheel steps the angle'); E._dragMode = null;

  // Prefs persistence.
  E.snapAll = false; E.savePrefs();
  E.snapAll = true; E._prefsRead = false; E.loadPrefs();
  t.ok(E.snapAll === false, 'snapAll persists');
  w.localStorage.clear(); E.snapAll = true; E._prefsRead = false; E.loadPrefs();
  t.ok(E.snapAll === true, 'default on');
};
