/* CSSE's render-window extras: the Quick Menu's hide water, align, randomize turns and scale; Ctrl+F2 to a
   door's marker; the Ctrl+wheel hint per mode; placing and pasting snapping z too; Ctrl+Alt+N and AltGr. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editRefsSet: 'refs', editRefSet: 'ref1' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w, d, toasts } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();

  const mk = (n, rot, scale, wpos) => ({ id: 'chair' + n, refKey: 'm.esm:' + n, m: [1,0,0,wpos[0], 0,1,0,wpos[1], 0,0,1,wpos[2]], wpos, rot, scale });
  const a = mk(1, [0.1, 0.2, 0.3], 1, [0, 0, 0]), b = mk(2, [0, 0, 0], 1, [100, 0, 0]), c = mk(3, [0, 0, 1], 1.5, [200, 0, 0]);
  const ref = n => ({ cell: 'Vault', origin: 'm.esm', refr: n });
  const dummy = { id: 'DoorMarker' };
  let waterSet = [];
  const R = { cv: d.createElement('canvas'), setStaticHighlight() {}, setSelection() {}, pickables: [a, b, c], cam: { az: 0, el: 0.3, dist: 900, tx: 1, ty: 2, tz: 3, vs: 1 },
    water: { z: 5, half: 100 }, setWater(z, half) { waterSet.push([z, half]); this.water = z == null ? null : { z, half }; } };
  w.App.R = R; w.App._scene = { origin: [0, 0] };
  const sent = [];
  E.sendRef = async (r, ch) => { sent.push([r, ch]); return true; };
  E.links = () => ({ editRefsSet: 'refs' });   // the batch is asked of `ask`
  const asked = [];
  E.ask = async (name, body) => { asked.push([name, body]); return {}; };
  E.refreshPending = async () => {};
  E._group = [{ hit: a, ref: ref(1) }, { hit: b, ref: ref(2) }, { hit: c, ref: ref(3) }];
  const changes = () => asked.filter(x => x[0] === 'editRefsSet').pop()[1].changes;

  // 1. Align: everyone takes the FIRST picked's rotation (the first itself is not sent).
  await E.alignToFirst();
  let ch = changes();
  t.ok(ch.length === 2 && ch.every(x => x.path === 'rotation' && JSON.stringify(x.value) === '[0.1,0.2,0.3]'), 'Align: the others take the first picked\'s rotation: ' + JSON.stringify(ch));
  t.ok(!ch.some(x => x.refr === 1), 'Align: the first is left alone');
  await E.groupAction('rotFirst', E.group());
  t.ok(changes().length === 2, 'the Q menu action does the same');
  E._group = [E._group[0]];
  asked.length = 0; await E.alignToFirst();
  t.ok(!asked.length, 'Align with one selected sends nothing');
  E._group = [{ hit: a, ref: ref(1) }, { hit: b, ref: ref(2) }, { hit: c, ref: ref(3) }];

  // Randomize turns: a rotation about Z for each, x and y kept.
  const rnd = w.Math.random; w.Math.random = () => 0.25;
  await E.randomizeTurns();
  ch = changes();
  t.ok(ch.length === 3 && ch.every(x => x.path === 'rotation' && Math.abs(x.value[2] - Math.PI / 2) < 1e-9), 'Randomize turns: Z set for each: ' + JSON.stringify(ch.map(x => x.value)));
  t.ok(JSON.stringify(ch[0].value.slice(0, 2)) === '[0.1,0.2]' && ch[2].value[0] === 0, 'x and y turns kept');
  w.Math.random = () => 0.7;
  await E.randomizeTurns();
  t.ok(Math.abs(changes()[0].value[2] - 1.4 * Math.PI) < 1e-9, 'and it is random');

  // Randomize scale: asks for the range, 0.9-1.1 to start with.
  w.Math.random = () => 0.5;
  const sc = E.randomizeScale();
  await p.wait(5);
  const inp = d.querySelector('.edAsk input');
  t.ok(inp && inp.value === '0.9-1.1', 'Randomize scale asks for the range, 0.9-1.1 by default');
  d.querySelector('.edAsk [data-a="ok"]').onclick();
  await sc;
  ch = changes();
  t.ok(ch.length === 3 && ch.every(x => x.path === 'scale' && Math.abs(x.value - 1) < 1e-9), 'the default range: ' + JSON.stringify(ch.map(x => x.value)));
  w.Math.random = () => 1;
  const sc2 = E.randomizeScale(); await p.wait(5);
  d.querySelector('.edAsk input').value = '1.5 to 1.2'; d.querySelector('.edAsk [data-a="ok"]').onclick(); await sc2;
  t.ok(changes().every(x => Math.abs(x.value - 1.5) < 1e-9), 'a typed range (either order): the top is 1.5');
  const sc3 = E.randomizeScale(); await p.wait(5);
  const n0 = asked.length;
  d.querySelector('.edAsk input').value = 'lots'; d.querySelector('.edAsk [data-a="ok"]').onclick(); await sc3;
  t.ok(asked.length === n0 && toasts.some(x => /two numbers/.test(x)), 'nonsense sends nothing and says so');
  const sc4 = E.randomizeScale(); await p.wait(5);
  d.querySelector('.edAsk [data-a="no"]').onclick(); t.ok(await sc4 === false && asked.length === n0, 'Cancel sends nothing');
  t.ok(JSON.stringify(E.parseScaleRange('0.1-9')) === '[0.5,2]', 'a range is kept within 0.5 - 2');
  w.Math.random = rnd;

  // The menu offers them, with one object selected too.
  E.selected = () => ({ hit: a, ref: ref(1) });
  E._group = [];
  E.quickMenu(10, 10);
  const q = [...d.querySelectorAll('#edQ [data-q]')].map(x => x.dataset.q);
  t.ok(['rrot', 'rscl', 'water'].every(k => q.includes(k)), 'the Q menu (one object): randomize and water: ' + q);
  E._group = [{ hit: a, ref: ref(1) }, { hit: b, ref: ref(2) }];
  E.quickMenu(10, 10);
  const g = [...d.querySelectorAll('#edQ [data-q]')].map(x => x.dataset.q);
  t.ok(['rotFirst', 'rrot', 'rscl', 'water'].every(k => g.includes(k)), 'the Q menu (several): align to the first, randomize, water: ' + g);
  E._group = [];

  // Hide water: the sheet goes and comes back; a redrawn cell keeps the choice; leaving restores it.
  E.toggleWater();
  t.ok(E.waterHidden && R.water === null, 'Hide water: the plane is gone');
  R.setWater(7, 200);
  t.ok(R.water === null, 'a cell drawn again with water keeps it hidden');
  E.toggleWater();
  t.ok(!E.waterHidden && R.water && R.water.z === 7 && R.water.half === 200, 'shown again, as the last drawn');
  E.toggleWater(); E.leave();
  t.ok(!E.waterHidden && R.water && R.water.z === 7, 'leaving the Editor shows the water again');
  E.on = true;

  // Ctrl+F2: a door to its marker (same cell: the pivot; another cell: through the door); a marker to its door.
  w.eval("var doorTarget=function(dr){ return dr && dr.pos? (dr.cell? {kind:'int', name:dr.cell} : {kind:'ext', x:0, y:0}) : null; };");
  const went = []; w.goThroughDoor = h => went.push(h); w.eval('var goThroughDoor=function(h){ window.__went.push(h); };'); w.__went = went;
  const door = mk(10, [0, 0, 0], 1, [500, 600, 700]); door.door = { pos: [4000, 5000, 60], rot: [0, 0, 0], cell: '' };
  const marker = Object.assign(mk(11, [0, 0, 0], 1, [4000, 5000, 60]), { id: 'DoorMarker' });
  const far = mk(12, [0, 0, 0], 1, [1, 1, 1]); far.door = { pos: [9, 9, 9], rot: [0, 0, 0], cell: 'Balmora, Temple' };
  R.pickables = [a, door, marker, far];
  w.App.cellSel = { kind: 'ext', x: 0, y: 0 };
  const ctrlF2 = o => E.keys(new w.KeyboardEvent('keydown', Object.assign({ code: 'F2', key: 'F2', ctrlKey: true }, o || {})));
  E.selected = () => ({ hit: door, ref: ref(10) });
  t.ok(ctrlF2() && R.cam.tx === 4000 && R.cam.ty === 5000 && R.cam.tz === 60, 'Ctrl+F2 on a door: the camera is at its marker');
  w.App._scene = { origin: [3000, 4000] };
  ctrlF2(); t.ok(R.cam.tx === 1000 && R.cam.ty === 1000, 'in scene coordinates (the origin taken off)');
  w.App._scene = { origin: [0, 0] };
  E.selected = () => ({ hit: far, ref: ref(12) });
  ctrlF2(); t.ok(went.length === 1 && went[0] === far, 'a door to another cell: through it, so that cell opens at the marker');
  E.selected = () => ({ hit: marker, ref: ref(11) });
  ctrlF2(); t.ok(R.cam.tx === 500 && R.cam.ty === 600 && R.cam.tz === 700, 'Ctrl+F2 on a marker: the camera is at its door');
  R.pickables = [a, marker]; R.cam.tx = 1;
  ctrlF2(); t.ok(R.cam.tx === 1 && toasts.some(x => /not known/.test(x)), 'a marker whose door is not known: stays, says so');
  E.selected = () => ({ hit: a, ref: ref(1) }); R.cam.tx = 1;
  ctrlF2(); t.ok(R.cam.tx === 1, 'something else: nothing moves');

  // Placing and pasting snap every axis (Snap to Grid on), as the move code does.
  const posts = [];
  E.ask = async (name, body) => { posts.push([name, body]); return { cell: 'Vault', uid: 'u1', fields: [] }; };
  E.canEdit = () => true; E.pendingCell = () => ({ label: 'Vault' }); E.pendingKey = () => '(0, 0)';
  E.actorsFor = async () => false; E.dialog = () => ({ hidden: true }); E.drawRef = () => {};
  w.App.cellSel = { kind: 'ext', x: 0, y: 0 };
  E.placePoint = () => ({ local: [70, 100, 33], world: [70, 100, 33] });
  E.gridOn = true; E.grid = 64; E.snapAll = false;
  await E.placeAt({ tag: 'MISC', id: 'chair', model: 'c.nif' }, 5, 5);
  t.ok(JSON.stringify(posts.pop()[1].translation) === '[64,128,64]', 'placing: x, y and z on the grid');
  E.gridOn = false;
  await E.placeAt({ tag: 'MISC', id: 'chair', model: 'c.nif' }, 5, 5);
  t.ok(JSON.stringify(posts.pop()[1].translation) === '[70,100,33]', 'Snap to Grid off: free');
  E.gridOn = true;
  await E.placeAt({ tag: 'MISC', id: 'chair', model: 'c.nif' }, null, null, [70, 100, 33]);
  t.ok(JSON.stringify(posts.pop()[1].translation) === '[70,100,33]', 'a given world position (paste in place, duplicate) is not snapped');
  E._clip = { tag: 'MISC', id: 'chair', model: 'c.nif', rotation: [0, 0, 0], scale: 1, world: [1, 2, 3] };
  E._pointer = [5, 5]; R.cv.getBoundingClientRect = () => ({ left: 0, right: 100, top: 0, bottom: 100 });
  await E.paste();
  t.ok(JSON.stringify(posts.pop()[1].translation) === '[64,128,64]', 'pasting under the pointer: every axis on the grid');

  // Ctrl+Alt+N: keeps a set - but not as AltGr (which reports Ctrl+Alt and types a character).
  E.selected = () => ({ hit: a, ref: ref(1) }); E._group = []; E._sets = {};
  const dig = o => E.keys(new w.KeyboardEvent('keydown', Object.assign({ code: 'Digit1', key: '1', ctrlKey: true, altKey: true }, o || {})));
  t.ok(dig() === true && E._sets[1], 'Ctrl+Alt+1 keeps set 1');
  E._sets = {};
  dig({ modifierAltGraph: true });
  t.ok(!E._sets[1], 'AltGr (getModifierState AltGraph) does not');
  const verify = new w.KeyboardEvent('keydown', { code: 'KeyV', key: 'v', ctrlKey: true, altKey: true, modifierAltGraph: true });
  t.ok(verify.getModifierState('AltGraph') && E.keys(verify) === false, 'nor does any other Ctrl+Alt chord');

  // The Ctrl+wheel hint, per mode.
  const body = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '02_body.html'), 'utf8');
  const hint = id => (new RegExp('id="' + id + '"[^>]*>([^<]*)<').exec(body) || [])[1] || '';
  for (const id of ['vphintPick', 'vphintPaint', 'vphintPlain'])
    t.ok(/CTRL\+Wheel to move pivot/.test(hint(id)), id + ' (Editor off): the wheel moves the pivot');
  for (const id of ['vphintEditor', 'vphintEditorWasd']) {
    const h = hint(id);
    t.ok(/Ctrl\+wheel steps the grid, Ctrl\+Shift\+wheel the angle/.test(h) && !/pivot/i.test(h), id + ' (Editor on): Ctrl+wheel steps the grid, with Shift the angle');
  }
  t.ok(/wheel sets speed/.test(hint('vphintEditorWasd')) && !/right-drag to orbit/.test(hint('vphintEditorWasd')), 'Editor on, WASD: flies, not orbits');
  t.ok(!/Ctrl\+wheel/i.test(hint('vphintWasd')), 'WASD, Editor off: nothing about Ctrl+wheel');
  const ev = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '11_events.js'), 'utf8');
  t.ok(/WgEditor\.on && !walk\) \? \(wasd\? \$\('#vphintEditorWasd'\) : \$\('#vphintEditor'\)\)/.test(ev), 'syncVpHint picks the Editor\'s wording by the navigation scheme');
};
