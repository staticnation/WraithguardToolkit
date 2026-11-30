/* CSSE-aligned layer keys (Ctrl+N shows/hides, Shift+N tints, two digits for 10+), selection
   sets on Ctrl+Alt+N, the protected Hidden layer, and "Scale together" (group scaling). */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editRefsSet: 'refs' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url, b) => url === 'pend' ? [] : url === 'refs' ? { changed: b.changes.length } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const key = (code, o) => E.keys(new w.KeyboardEvent('keydown', Object.assign({ code, key: code.slice(5) }, o || {})));
  let now = 1000; E.digitNow = () => now;
  const names = []; for (let i = 1; i <= 12; i++) names.push('L' + i);
  E._layers = null;
  const L = E.layers();
  t.ok(L[0].name === 'Hidden', 'Hidden is always there');
  for (const n of names) L.push({ name: n, visible: true, keys: [] });
  const by = n => E.layers().find(l => l.name === n);

  // Ctrl+N shows / hides; Ctrl+Shift+N still does.
  t.ok(key('Digit2', { ctrlKey: true }) && !by('L2').visible, 'Ctrl+2 hides layer 2');
  now += 1000;
  key('Digit2', { ctrlKey: true });
  t.ok(by('L2').visible, 'Ctrl+2 shows it again');
  now += 1000;
  key('Digit3', { ctrlKey: true, shiftKey: true });
  t.ok(!by('L3').visible, 'Ctrl+Shift+3 (old binding) hides layer 3');
  by('L3').visible = true; now += 1000;

  // Shift+N tints from the palette; again, off.
  key('Digit1', { shiftKey: true });
  t.ok(by('L1').tint === '#' + E.LAYER_TINTS[0], 'Shift+1 tints layer 1: ' + by('L1').tint);
  now += 1000;
  key('Digit1', { shiftKey: true });
  t.ok(!by('L1').tint, 'Shift+1 again: off');
  now += 1000;

  // Two digits within 400 ms: layer 12 (and layer 1 is left as it was).
  key('Digit1', { ctrlKey: true }); now += 200;
  key('Digit2', { ctrlKey: true });
  t.ok(!by('L12').visible && by('L1').visible && by('L2').visible, 'Ctrl+1,2 quickly: layer 12 only');
  now += 1000;
  key('Digit1', { ctrlKey: true }); now += 600;
  key('Digit2', { ctrlKey: true });
  t.ok(!by('L1').visible && !by('L2').visible, 'slow digits are two layers');
  by('L1').visible = by('L2').visible = true; now += 1000;
  key('Digit1', { shiftKey: true }); now += 100; key('Digit1', { shiftKey: true });
  t.ok(by('L11').tint && !by('L1').tint, 'Shift+1,1 quickly tints layer 11');
  now += 1000;

  // Typing in a field does not trigger them.
  const inp = d.createElement('input'); d.body.appendChild(inp); inp.focus();
  key('Digit4', { ctrlKey: true });
  t.ok(by('L4').visible, 'not while typing');
  inp.blur(); inp.remove();

  // Selection sets: Ctrl+Alt+N keeps, N recalls.
  const hit = (k, pos) => ({ refKey: k, wpos: pos, rot: [0, 0, 0], scale: 1, m: [1, 0, 0, pos[0], 0, 1, 0, pos[1], 0, 0, 1, pos[2]] });
  const r1 = { cell: 'V', origin: 'M.esm', refr: 1 }, r2 = { cell: 'V', origin: 'M.esm', refr: 2 }, r3 = { cell: 'V', origin: 'M.esm', refr: 3 };
  const g = [[r1, [0, 0, 0], 1], [r2, [100, 0, 0], 1], [r3, [0, 100, 0], 2]].map(([r, pos, sc]) => ({ hit: Object.assign(hit(E.refKeyOf(r), pos), { scale: sc }), ref: r }));
  w.App.R.pickables = g.map(x => x.hit); w.App.R.cam = { tx: 0, ty: 0, tz: 0 };
  E._group = g.slice(0, 2); E._sel = g[1];
  key('Digit5', { ctrlKey: true, altKey: true });
  t.ok(E._sets && E._sets[5] && E._sets[5].length === 2, 'Ctrl+Alt+5 keeps set 5');
  t.ok(by('L5').visible, 'and did not touch layer 5');
  E._group = []; E._sel = null;
  key('Digit5');
  t.ok(E._group.length === 2, 'plain 5 recalls it');

  // Hidden cannot be removed.
  E.showLayers();
  t.ok(!d.querySelector('[data-ldrop="0"]') && d.querySelector('[data-ldrop="1"]'), 'no remove button on Hidden, one on the others');
  t.ok(E.removeLayer(E.layers()[0]) === false && E.layers()[0].name === 'Hidden', 'removeLayer refuses Hidden');
  E.toLayer('x', 'Hidden').visible = false;
  d.getElementById('edLayerAll').onclick();
  t.ok(E.layers()[0].name === 'Hidden', 'Hidden survives Show all');
  E._layers = null; w.localStorage.setItem('wgEditorLayers', '[]');
  t.ok(E.layers()[0].name === 'Hidden', 'and a saved list without it gets it');

  // Group scaling: off, each scales in place; on, about the middle.
  const mid = E.middleOf(g);
  t.ok(E.scaleTogether === false, 'default off');
  let plan = E.transformPlan(g, [0, 0, 0], [0, 0, 0], 1.5);
  t.ok(plan.every(([, c]) => !c.some(x => x[0] === 'translation')) && JSON.stringify(plan.map(([, c]) => c[0][1])) === '[1.5,1.5,2]', 'off: scales only, in place: ' + JSON.stringify(plan));
  E.scaleTogether = true;
  plan = E.transformPlan(g, [0, 0, 0], [0, 0, 0], 1.5);
  const tr = plan.map(([, c]) => c.find(x => x[0] === 'translation')[1].map(v => +v.toFixed(4)));
  const want = g.map(x => [0, 1, 2].map(k => +(mid[k] + (x.hit.wpos[k] - mid[k]) * 1.5).toFixed(4)));
  t.ok(JSON.stringify(tr) === JSON.stringify(want), 'on: positions about the middle: ' + JSON.stringify(tr) + ' vs ' + JSON.stringify(want));
  t.ok(JSON.stringify(plan.map(([, c]) => c.find(x => x[0] === 'scale')[1])) === '[1.5,1.5,2]', 'on: scales multiplied (clamped to 2): ' + JSON.stringify(plan.map(([, c]) => c.find(x => x[0] === 'scale')[1])));
  const two = E.transformPlan(g.slice(0, 2), [0, 0, 0], [0, 0, 0], 2);
  t.ok(JSON.stringify(two.map(([, c]) => c[0][1].map(v => Math.round(v)))) === '[[-50,0,0],[150,0,0]]', 'two objects about their middle');
  E.scaleTogether = false;
  E._group = g.slice(0, 2); E._sel = g[1];
  await E.quickAction('scaletog', E._sel, {});
  t.ok(E.scaleTogether === true && JSON.parse(w.localStorage.getItem('wgEditorPrefs')).scaleTogether === true, 'the toggle is a persisted pref');
  const n0 = p.posts.filter(x => x[0] === 'refs').length;
  await E.transformBy([0, 0, 0], [0, 0, 0], 2);
  t.ok(p.posts.filter(x => x[0] === 'refs').length === n0 + 1, 'sent as one step');
  E.leave();
};
