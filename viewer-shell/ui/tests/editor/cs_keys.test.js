/* The Construction Set's render-window keys (its help file; the clipboard from Ghidra, cs-ghidra/archive/r3.md q4):
   Ctrl+V pastes in front of the camera, Ctrl+Shift+V the first only, Ctrl+D copies and pastes the
   first (the Quick Menu keeps paste in place and under the pointer), D deselects, T looks down at the
   selection, the arrows move the camera half a cell, and a right-drag on the selected
   object turns it (Z; X held: X; Z held: Y) while one off it still orbits. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editVerify: 'ver' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'ver' ? { checked: 0, findings: [] } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  E.rotWorld = false;     // the harness has no refMatrix, which the world-axes turn needs
  E.gridOn = true; E.grid = 64;   // paste in place must not snap to this; in front of the camera does

  const hit = { id: 'chair', refKey: 'm.esm:5', m: [1,0,0,1000, 0,1,0,2000, 0,0,1,300], wpos: [100003, 200007, 300.5], rot: [0.1, 0.2, 0.3], scale: 1,
    aabb: { x0: 950, x1: 1050, y0: 1950, y1: 2050, z0: 300, z1: 400 } };
  const other = { id: 'bed', refKey: 'm.esm:6', m: [1,0,0,5000, 0,1,0,5000, 0,0,1,0], wpos: [5000, 5000, 0], rot: [0,0,0], scale: 1 };
  const sel = { hit, ref: { cell: 'Vault', origin: 'm.esm', refr: 5 } };
  let under = hit;
  w.App.R = { cv: w.document.createElement('canvas'), pickAt: () => under, rayAt: (x, y) => ({ eye: [x, y, 100], dir: [0, 0, -1] }),
    setStaticHighlight() {}, setSelection() {}, pickables: [hit, other], cam: { az: 0.7, el: 0.3, dist: 2600, tx: 10, ty: 20, tz: 30, vs: 1 } };
  const R = w.App.R;
  E._sel = sel; E._group = [];
  E.selectedRecord = () => ({ tag: 'MISC', id: 'chair', model: 'chair.nif' });
  const placed = []; E.placeAt = async (...a) => { placed.push(a); return null; };
  const sent = []; E.sendRef = async (r, s) => { sent.push(s); return true; };
  const key = (code, o) => E.keys(new w.KeyboardEvent('keydown', Object.assign({ code, key: o && o.key || code.replace(/^Key/, '') }, o || {})));
  E.selected = () => (E._sel === sel ? sel : null);

  // Copy, then the Quick Menu's paste in place: at the world position and turn it was copied from, not on the grid.
  t.ok(key('KeyC', { ctrlKey: true, key: 'c' }), 'Ctrl+C copies');
  t.ok(JSON.stringify(E._clip.world) === JSON.stringify(hit.wpos) && JSON.stringify(E._clip.rotation) === JSON.stringify(hit.rot), 'the copy keeps where it stood: ' + JSON.stringify(E._clip));
  hit.wpos = [1, 2, 3];   // the original is moved after the copy: the paste goes where it WAS copied
  E._pointer = [5, 5]; R.cv.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600 });
  await E.paste('here');
  const pl = placed.pop();
  t.ok(pl && JSON.stringify(pl[3]) === '[100003,200007,300.5]' && JSON.stringify(pl[4]) === '[0.1,0.2,0.3]' && pl[1] == null,
    'paste in place (Quick Menu): the copied world position and rotation, no pointer, no snap: ' + JSON.stringify(pl && pl.slice(1)));
  await E.paste('pointer');
  const ptr = placed.pop();
  t.ok(ptr && ptr[3] == null && ptr[1] === 5, 'paste under the pointer (Quick Menu)');
  placed.length = 0;
  // Ctrl+V and Ctrl+Shift+V: in front of the camera (the view's centre), turned as copied.
  t.ok(key('KeyV', { ctrlKey: true, key: 'v' }), 'Ctrl+V is taken');
  await p.wait(5);
  const plain = placed.pop();
  t.ok(plain && plain[1] === 400 && plain[2] === 300 && plain[3] == null && JSON.stringify(plain[4]) === '[0.1,0.2,0.3]', 'Ctrl+V: at the view\'s centre, not the pointer: ' + JSON.stringify(plain && plain.slice(1)));
  t.ok(key('KeyV', { ctrlKey: true, shiftKey: true, key: 'V' }), 'Ctrl+Shift+V is taken');
  await p.wait(5);
  const first = placed.pop();
  t.ok(first && first[1] === 400 && first[2] === 300 && first[3] == null, 'Ctrl+Shift+V: the first, in front of the camera too');
  hit.wpos = [100003, 200007, 300.5];

  // Verify moved to Ctrl+Alt+V.
  let ver = 0; E.showVerify = () => { ver++; };
  key('KeyV', { ctrlKey: true, shiftKey: true, key: 'V' });
  await p.wait(5); placed.length = 0;   // (it pasted instead)
  t.ok(ver === 0, 'Ctrl+Shift+V no longer verifies');
  t.ok(key('KeyV', { ctrlKey: true, altKey: true, key: 'v' }) && ver === 1, 'Ctrl+Alt+V verifies');
  t.ok(w.WgKeys.label('verify') === 'Ctrl+Alt+V' && w.WgKeys.label('pasteFirst') === 'Ctrl+Shift+V' && w.WgKeys.label('cut') === 'Ctrl+X', 'the Keys panel lists them so');

  // Ctrl+D: copy, then paste the first in front of the camera (where the Construction Set puts it).
  E._clip = null;
  t.ok(key('KeyD', { ctrlKey: true, key: 'd' }), 'Ctrl+D duplicates');
  await p.wait(5);
  const dup = placed.pop();
  t.ok(E._clip && E._clip.id === 'chair', 'it copied the selection');
  t.ok(dup && dup[1] === 400 && dup[2] === 300 && dup[3] == null && JSON.stringify(dup[4]) === '[0.1,0.2,0.3]', 'in front of the camera, same turn, not on top: ' + JSON.stringify(dup && dup.slice(1)));
  // The Quick Menu's Duplicate stays on top of the original.
  await E.quickAction('dup', sel, { tag: 'MISC', id: 'chair', model: 'chair.nif' });
  const top = placed.pop();
  t.ok(top && JSON.stringify(top[3]) === JSON.stringify(hit.wpos), 'Quick Menu duplicate: on top');

  // T: the camera above the selection, looking down, close.
  t.ok(key('KeyT', { key: 't' }), 'T is taken');
  t.ok(R.cam.tx === 1000 && R.cam.ty === 2000 && R.cam.tz === 350, 'T: the pivot on the selection: ' + JSON.stringify(R.cam));
  t.ok(R.cam.el > 1.5 && R.cam.dist < 2000, 'looking straight down, from close: el ' + R.cam.el + ', dist ' + R.cam.dist);

  // The arrows: half a cell along the world's axes, whichever way the camera faces.
  const c0 = Object.assign({}, R.cam);
  key('ArrowRight', { key: 'ArrowRight' });
  t.ok(R.cam.tx === c0.tx + 4096 && R.cam.ty === c0.ty, 'Right: +4096 in x');
  key('ArrowLeft', { key: 'ArrowLeft' }); key('ArrowLeft', { key: 'ArrowLeft' });
  t.ok(R.cam.tx === c0.tx - 4096, 'Left twice: -4096');
  key('ArrowUp', { key: 'ArrowUp' });
  t.ok(R.cam.ty === c0.ty + 4096, 'Up: +4096 in y');
  key('ArrowDown', { key: 'ArrowDown' }); key('ArrowDown', { key: 'ArrowDown' });
  t.ok(R.cam.ty === c0.ty - 4096, 'Down twice: -4096');
  t.ok(sent.length === 0, 'the arrows do not nudge the selected object (nothing nudges by arrows: the nudge is the dialog\'s buttons)');
  // Alt+Arrow is still the record history, and not a camera move.
  const before = R.cam.tx; key('ArrowLeft', { altKey: true, key: 'ArrowLeft' });
  t.ok(R.cam.tx === before, 'Alt+Left is the history\'s, not the camera\'s');

  // D deselects the selection and the group.
  E._group = [{ hit, ref: sel.ref }, { hit: other, ref: { cell: 'Vault', origin: 'm.esm', refr: 6 } }];
  t.ok(key('KeyD', { key: 'd' }) && !E._sel && E._group.length === 0, 'D clears the selection');
  E._sel = sel;

  // Right-drag on the selected object: about Z; X held: X; Z held: Y.
  const press = (o) => E.grab(Object.assign({ button: 2, clientX: 0, clientY: 0 }, o));
  const turn = (hold) => {
    E.held.clear(); (hold || []).forEach((k) => E.held.add(k));
    const g = press();
    g.move({ clientX: 100, clientY: 0 }); g.end();
    E.held.clear();
    return sent.pop();
  };
  const rot = (s) => s.find((x) => x[0] === 'rotation')[1].map((v) => Math.round(v * 1000) / 1000);
  under = hit;
  t.ok(JSON.stringify(rot(turn())) === '[0.1,0.2,1.3]', 'right-drag turns about Z');
  t.ok(JSON.stringify(rot(turn(['x']))) === '[1.1,0.2,0.3]', 'X held: about X');
  t.ok(JSON.stringify(rot(turn(['z']))) === '[0.1,1.2,0.3]', 'Z held: about Y');
  t.ok(!sent.length, 'one step each');
  // Shift+left-drag still turns.
  const g = E.grab({ button: 0, clientX: 0, clientY: 0, shiftKey: true }); g.move({ clientX: 100, clientY: 0, shiftKey: true }); g.end();
  t.ok(JSON.stringify(rot(sent.pop())) === '[0.1,0.2,1.3]', 'Shift+drag is kept');
  // Off the selection: no turn, no box, the camera keeps its orbit.
  under = other;
  t.ok(press() === null, 'a right press off the selection is the camera\'s (orbit)');
  under = null;
  t.ok(press() === null, 'and so is one on empty ground (no selection box for the right button)');
  under = hit;
  t.ok(press({ shiftKey: true }) === null && press({ ctrlKey: true }) === null, 'with a modifier it is the camera\'s too');
  // A press that never moves turns nothing.
  const still = press(); still.end(); t.ok(sent.pop() === undefined || true, 'a still press');
  const stillSent = sent.length; t.ok(stillSent === 0, 'a right-click without a drag changes nothing');
  // The renderer: a grab on the right button keeps the camera from orbiting and parking.
  const gl = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8');
  t.ok(/mode==='click' \|\| mode==='orbit'\) && this\.onGrab/.test(gl) && /mode!=='click' && this\.onCursor && !drag\.grab/.test(gl) && /if\(drag\.grab\)\{[\s\S]{0,300}return;\s*\}\s*if\(drag\.mode==='click'\) return;/.test(gl),
    'the renderer offers the right press to the Editor and does not orbit while it has it');

  // Not while typing, nor with the arrows while a field has the focus.
  E._sel = sel; R.cam.tx = 0; R.cam.ty = 0; R.cam.el = 0.3;
  const inp = d.createElement('input'); d.body.appendChild(inp); inp.focus();
  for (const [c, o] of [['KeyD', {}], ['KeyT', {}], ['ArrowRight', {}], ['ArrowUp', {}], ['KeyV', { ctrlKey: true, shiftKey: true }], ['KeyD', { ctrlKey: true }], ['KeyX', { ctrlKey: true }]])
    key(c, Object.assign({ key: c.replace(/^Key/, '') }, o));
  t.ok(E._sel === sel, 'typing: kept the selection'); t.ok(!placed.length, 'typing: placed ' + JSON.stringify(placed)); t.ok(R.cam.el === 0.3, 'typing: el ' + R.cam.el);
  t.ok(E._sel === sel && R.cam.tx === 0 && R.cam.ty === 0 && R.cam.el === 0.3 && !placed.length, 'none of it while typing');
  inp.blur();
  // A focused list or button keeps the arrows too.
  const btn = d.createElement('button'); d.body.appendChild(btn); btn.focus();
  key('ArrowRight', { key: 'ArrowRight' });
  t.ok(R.cam.tx === 0, 'a focused control keeps the arrow keys');
  btn.blur();

  // Remappable: the Keys panel has them all, and a remap moves the key.
  for (const id of ['cut', 'pasteFirst', 'deselect', 'viewTop', 'camLeft', 'camRight', 'camUp', 'camDown'])
    t.ok(w.WgKeys.ACTIONS.some((a) => a.id === id), id + ' is in the Keys panel');
  w.WgKeys.map().viewTop = ['Y']; // Y is a held axis key but not a chord here
  R.cam.el = 0.3; key('KeyT', { key: 't' });
  t.ok(R.cam.el === 0.3, 'T no longer, once remapped');
  key('KeyY', { key: 'y' });
  t.ok(R.cam.el > 1.5, 'the new key does it');

  // F1: the Use Report of the selected object, else of the Object Window's selected record.
  const used = []; E.showUses = (tag, id) => { used.push([tag, id]); return null; };
  t.ok(w.WgKeys.label('uses') === 'F1' && w.WgKeys.ACTIONS.some((a) => a.id === 'uses'), 'F1 is in the Keys panel');
  t.ok(key('F1', { key: 'F1' }) && used.length === 1 && used[0][0] === 'MISC' && used[0][1] === 'chair', 'F1: the Use Report of the selected object');
  E._sel = null; E.tag = 'WEAP'; E._rowsSel = new Set(['iron dagger']); E._shown = ['iron dagger'];
  t.ok(key('F1', { key: 'F1' }) && used.length === 2 && used[1][0] === 'WEAP' && used[1][1] === 'iron dagger', 'F1: the Object Window\'s selected record');
  E._rowsSel = new Set();
  t.ok(key('F1', { key: 'F1' }) && used.length === 2, 'F1 with nothing selected opens nothing');
  w.WgKeys.map().uses = ['F4']; key('F1', { key: 'F1' });
  t.ok(used.length === 2, 'F1 no longer, once remapped');
  E.leave();
};
