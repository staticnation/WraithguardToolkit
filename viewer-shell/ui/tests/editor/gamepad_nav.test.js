/* The pad's menu navigation (49_wg_gamepad.js `nav`): with a menu, a dialog or a panel open
   (or the focus off the 3D view) the D-pad moves the focus to the nearest control, A clicks,
   B is Escape, left/right change a list or number; with nothing open it is the camera's. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({ modules: [...EDITOR, 'src/49_wg_gamepad.js'] });
  const { w, d } = p;
  const Pad = w.WgPad;
  t.ok(Pad, 'WgPad is there');
  const arrows = [];
  w.App = { R: { cam: {}, cv: d.createElement('canvas'), onArrowClick: dir => arrows.push(dir) } };

  // A stub pad: buttons by number, set per "frame".
  let held = new Set();
  const pad = () => ({ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), value: held.has(i) ? 1 : 0 })) });
  Object.defineProperty(w.navigator, 'getGamepads', { value: () => [pad()], configurable: true });
  const press = (b) => { held = new Set([b]); Pad.apply(Pad.pad(), 0.016); held = new Set(); Pad.apply(Pad.pad(), 0.016); };
  const UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, A = 0, B = 1;

  // A 3x3 grid of buttons, 100 px apart (jsdom has no layout, so the boxes are given).
  const root = d.createElement('div'); root.className = 'edPanel'; d.body.appendChild(root);
  const clicks = [];
  const box = (el, x, y, wd, ht) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + wd, bottom: y + ht, width: wd, height: ht }); };
  const btn = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const b = d.createElement('button'); b.id = 'b' + r + c; b.textContent = r + ',' + c;
    box(b, c * 100, r * 100, 80, 30); b.onclick = () => clicks.push(b.id);
    root.appendChild(b); btn.push(b);
  }
  const at = () => d.activeElement && d.activeElement.id;

  // Nothing open, the 3D view (or nothing) focused: the D-pad is the camera's.
  press(RIGHT);
  t.ok(arrows.join() === 'e', 'with nothing open the D-pad steps the cell: ' + arrows);
  t.ok(d.activeElement === d.body, 'and moves no focus');
  press(A);
  t.ok(!clicks.length, 'A clicks nothing');

  // A control has the focus: the D-pad is spatial.
  btn[4].focus();                       // b11, the middle
  press(RIGHT); t.ok(at() === 'b12', 'right -> b12, got ' + at());
  press(DOWN); t.ok(at() === 'b22', 'down -> b22, got ' + at());
  press(LEFT); t.ok(at() === 'b21', 'left -> b21, got ' + at());
  press(UP); t.ok(at() === 'b11', 'up -> b11, got ' + at());
  press(UP); press(UP); t.ok(at() === 'b01', 'up at the edge stays: ' + at());
  t.ok(arrows.length === 1, 'the camera did not move meanwhile');
  t.ok(d.activeElement.classList.contains('wgPadFocus') && d.body.classList.contains('wgPadNav'), 'the focus ring is on');

  // A confirms: a click, a toggle for a checkbox.
  press(A); t.ok(clicks.join() === 'b01', 'A clicks the focused button: ' + clicks);
  const cb = d.createElement('input'); cb.type = 'checkbox'; box(cb, 400, 0, 20, 20); root.appendChild(cb);
  cb.focus(); press(A); t.ok(cb.checked, 'A ticks a checkbox'); press(A); t.ok(!cb.checked, 'and unticks it');

  // Left/right change a list and a number.
  const sel = d.createElement('select'); for (const v of ['a', 'b', 'c']) { const o = d.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); }
  box(sel, 0, 300, 80, 20); root.appendChild(sel);
  let changes = 0; sel.onchange = () => changes++;
  sel.focus(); press(RIGHT); t.ok(sel.value === 'b' && changes === 1, 'right raises a list: ' + sel.value);
  press(LEFT); press(LEFT); t.ok(sel.value === 'a', 'left lowers it, stopping at the first');
  const num = d.createElement('input'); num.type = 'number'; num.value = '5'; num.step = '1'; box(num, 200, 300, 80, 20); root.appendChild(num);
  num.focus(); press(RIGHT); press(RIGHT); press(LEFT); t.ok(num.value === '6', 'a number: ' + num.value);
  t.ok(arrows.length === 1, 'still no camera step');

  // B is Escape: it reaches the page's own handlers, which close a dialog.
  const keys = []; d.addEventListener('keydown', e => keys.push(e.key));
  const modal = d.createElement('div'); modal.className = 'modal'; const mb = d.createElement('button'); mb.id = 'mb';
  box(mb, 10, 10, 50, 20); modal.appendChild(mb); d.body.appendChild(modal);
  d.addEventListener('keydown', e => { if (e.key === 'Escape') modal.hidden = true; });
  mb.focus(); press(B);
  t.ok(keys.includes('Escape') && modal.hidden, 'B closes the open dialog');
  // ...and A did not switch the pad's mode on the way.
  const mode = Pad.mode; press(B); t.ok(Pad.mode === mode, 'B does not switch modes');

  // A modal with nothing focused: the first press focuses its first control.
  modal.hidden = false; d.activeElement.blur();
  press(DOWN); t.ok(at() === 'mb', 'a dialog with no focus gets it on the first press: ' + at());

  // Remapped: confirm on X (2) instead of A.
  modal.hidden = true;
  w.WgKeys.pad()[24] = 2;
  btn[0].focus(); clicks.length = 0;
  press(A); t.ok(!clicks.length, 'A no longer confirms once moved');
  press(2); t.ok(clicks.join() === 'b00', 'the remapped button confirms');
  w.WgKeys.pad()[24] = 0;

  // The key binding page lists the new functions.
  w.WgKeys.page();
  t.ok(d.querySelectorAll('[data-pad="20"],[data-pad="24"],[data-pad="25"]').length === 3, 'the key page has the menu functions');
  t.ok(w.WgKeys.padButton(23) === 15 && w.WgKeys.padButton(24) === 0, 'with their D-pad / A / B defaults');
};
