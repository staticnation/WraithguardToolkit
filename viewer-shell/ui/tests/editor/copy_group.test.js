/* The Construction Set's clipboard keys (cs-ghidra/archive/r3.md q4). Ctrl+C copies every selected reference (a Ctrl+click
   group or a box); Ctrl+V pastes all of them in front of the camera, Ctrl+Shift+V the first only, Ctrl+D
   copies and pastes the first; the Quick Menu keeps paste in place. A group keeps its places from each
   other; it goes in as one change
   (`editPlaceMany`, one undo step); an exterior reference lands in the cell its position
   falls in; and the new references are the selection. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editPlaceMany: 'pm', editUndo: 'undo' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url, b) => {
      if (url === 'pend') return [];
      if (url === 'pm') return { placed: b.items.map((it, i) => ({ cell: '(' + Math.floor(it.translation[0] / 8192) + ', ' + Math.floor(it.translation[1] / 8192) + ')', uid: 'n' + (++uidN) })) };
      if (url === 'undo') return { done: true, undo: 0, redo: 1, what: ['3 placed'] };
      return {};
    },
  });
  let uidN = 0;
  const { w } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  E.gridOn = false;
  E.cellFor = async (a) => ({ refCell: a.startsWith('int:') ? a.slice(4) : '(' + a.split(',').map(Number).join(', ') + ')', plugins: null, rows: [] });
  const spots = [];
  E.placePoint = (x, y) => { spots.push([x, y]); return { local: [0, 0, 0], world: [20000, 30000, 100] }; };
  w.App.cellSel = { kind: 'ext' };

  const mk = (id, n, pos, rot, scale) => ({ id, refKey: 'm.esm:' + n, wpos: pos, rot, scale, m: [1, 0, 0, pos[0], 0, 1, 0, pos[1], 0, 0, 1, pos[2]] });
  const hits = [mk('a', 1, [10000, 10000, 0], [0, 0, 0.5], 1), mk('b', 2, [10100, 10050, 20], [0.1, 0, 0], 2), mk('c', 3, [10300, 9900, 5], [0, 0, 0], 1)];
  const refs = hits.map((h, i) => ({ cell: '(1, 1)', origin: 'm.esm', refr: i + 1 }));
  const R = w.App.R = { cv: w.document.createElement('canvas'), pickAt: () => null, setStaticHighlight() {}, setSelection() {}, pickables: hits.slice(), cam: { az: 0, el: 0.3, dist: 2600, tx: 0, ty: 0, tz: 0, vs: 1 } };
  E._group = hits.map((h, i) => ({ hit: h, ref: refs[i] }));
  E._sel = E._group[2];
  E.selectedRecord = (g) => ({ tag: 'MISC', id: g.hit.id, model: g.hit.id + '.nif' });
  const key = (code, o) => E.keys(new w.KeyboardEvent('keydown', Object.assign({ code, key: o && o.key || code.replace(/^Key/, '') }, o || {})));
  const many = () => p.posts.filter(x => x[0] === 'pm').map(x => x[1]);
  const off = (a, b) => [0, 1, 2].map(k => +(a[k] - b[k]).toFixed(6));
  // What a redraw does: the new references now have objects the render window can pick.
  const draw = () => { for (const [i, n] of (E._lastPlaced || []).entries()) R.pickables.push(mk('x', 100 + i, [0, 0, 0], [0, 0, 0], 1)), R.pickables[R.pickables.length - 1].refKey = E.refKeyOf(n); };
  const placedOf = () => many().slice(-1)[0];

  // Ctrl+C takes all three; Ctrl+V keeps their places from each other, the first in front of the camera.
  t.ok(key('KeyC', { ctrlKey: true, key: 'c' }), 'Ctrl+C copies');
  t.ok(E._clip && E._clip.items && E._clip.items.length === 3 && E._clip.id === 'a', 'the clipboard holds three, the first copied first: ' + JSON.stringify(E._clip && E._clip.items && E._clip.items.map(i => i.id)));
  E._pointer = [5, 5]; R.cv.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600 });
  const origCall = E.ask.bind(E);
  E.ask = async (l, b) => { const r = await origCall(l, b); if (l === 'editPlaceMany') E._lastPlaced = r.placed; return r; };
  // The scene draws the new references as soon as the page asks for the pending list.
  const rp = E.refreshPending.bind(E);
  E.refreshPending = async () => { await rp(); draw(); };
  key('KeyV', { ctrlKey: true, key: 'v' });
  await p.wait(20);
  let m = placedOf();
  t.ok(many().length === 1 && m && m.items.length === 3, 'one change for the three: ' + JSON.stringify(m));
  t.ok(JSON.stringify(spots.pop()) === '[400,300]', 'the point is the view\'s centre, not the pointer (5, 5)');
  const tr = m.items.map(i => i.translation);
  t.ok(JSON.stringify(tr[0]) === '[20000,30000,100]', 'the first lands where a single paste would put it: ' + JSON.stringify(tr[0]));
  t.ok(JSON.stringify(off(tr[1], tr[0])) === JSON.stringify(off(hits[1].wpos, hits[0].wpos)) && JSON.stringify(off(tr[2], tr[0])) === JSON.stringify(off(hits[2].wpos, hits[0].wpos)), 'offsets from each other kept');
  t.ok(JSON.stringify(m.items.map(i => i.rotation)) === JSON.stringify(hits.map(h => h.rot)) && JSON.stringify(m.items.map(i => i.scale)) === '[1,2,1]' && m.items.every(i => i.tag === 'MISC'), 'rotation, scale and record as copied');
  t.ok(m.cell === '(2, 3)', 'the call is made against the first one\'s cell: ' + m.cell);
  let sel = E.group();
  t.ok(sel.length === 3 && sel.every(g => g.ref.uid && g.hit.refKey === 'new:' + g.ref.uid), 'the new references are the selection: ' + sel.length);
  t.ok(!sel.some(g => hits.includes(g.hit)), 'and not the originals');

  // Quick Menu, Paste in place: each where it stood.
  E._group = hits.map((h, i) => ({ hit: h, ref: refs[i] })); E._sel = E._group[2];
  hits[0].wpos = [1, 1, 1];   // the originals move after the copy: paste goes where they WERE copied from
  await E.groupAction('pasteHere', E._group);
  await p.wait(20);
  m = placedOf();
  t.ok(many().length === 2 && JSON.stringify(m.items.map(i => i.translation)) === '[[10000,10000,0],[10100,10050,20],[10300,9900,5]]', 'paste in place: positions equal: ' + JSON.stringify(m.items.map(i => i.translation)));
  t.ok(E.group().length === 3 && E.group().every(g => g.ref.uid), 'and they are selected');
  hits[0].wpos = [10000, 10000, 0];

  // Ctrl+Shift+V: only the first copied, in front of the camera.
  key('KeyV', { ctrlKey: true, shiftKey: true, key: 'V' });
  await p.wait(20);
  m = placedOf();
  t.ok(many().length === 3 && m.items.length === 1 && m.items[0].tag === 'MISC' && JSON.stringify(m.items[0].translation) === '[20000,30000,100]', 'Ctrl+Shift+V: the first only, at the front point: ' + JSON.stringify(m.items));
  t.ok(E.group().length === 0 && E._sel && E._sel.ref.uid, 'and it is the selection');

  // Ctrl+D on a group: the first selected, copied and pasted in front of the camera.
  E._group = hits.map((h, i) => ({ hit: h, ref: refs[i] })); E._sel = E._group[2];
  R.pickables = hits.slice();
  key('KeyD', { ctrlKey: true, key: 'd' });
  await p.wait(20);
  m = placedOf();
  t.ok(many().length === 4 && m.items.length === 1 && JSON.stringify(m.items[0].translation) === '[20000,30000,100]' && m.items[0].scale === 1, 'Ctrl+D: one copy of the first, in front of the camera: ' + JSON.stringify(m.items));
  t.ok(E._clip.items && E._clip.items.length === 3, 'it copied the selection first (the clipboard holds all three)');

  // The Quick Menu's Duplicate on a group: on top of each.
  E._group = hits.map((h, i) => ({ hit: h, ref: refs[i] })); E._sel = E._group[2];
  R.pickables = hits.slice();
  await E.duplicateGroup();
  await p.wait(20);
  m = placedOf();
  t.ok(many().length === 5 && JSON.stringify(m.items.map(i => i.translation)) === '[[10000,10000,0],[10100,10050,20],[10300,9900,5]]' && JSON.stringify(m.items.map(i => i.scale)) === '[1,2,1]', 'Quick Menu duplicate: a copy on top of each, one change');
  t.ok(E.group().length === 3 && E.group().every(g => g.ref.uid), 'the copies are selected');

  // A group across an exterior cell border: each goes to its own cell (8192 units).
  const cross = [mk('a', 11, [8000, 4000, 0], [0, 0, 0], 1), mk('b', 12, [8300, 4000, 0], [0, 0, 0], 1), mk('c', 13, [8100, 8300, 0], [0, 0, 0], 1)];
  R.pickables = cross.slice();
  E._group = cross.map((h, i) => ({ hit: h, ref: { cell: '(0, 0)', origin: 'm.esm', refr: 11 + i } })); E._sel = E._group[2];
  const asked = []; E.cellFor = async (a) => { asked.push(a); return { refCell: '(' + a + ')', plugins: null, rows: [] }; };
  key('KeyC', { ctrlKey: true, key: 'c' });
  await E.paste('here');
  await p.wait(20);
  m = placedOf();
  t.ok(asked.length === 3 && ['0,0', '1,0', '0,1'].every(c => asked.includes(c)), 'each cell it lands in is made ready: ' + asked);
  const answered = E._lastPlaced;
  t.ok(answered[0].cell === '(0, 0)' && answered[1].cell === '(1, 0)' && answered[2].cell === '(0, 1)', 'each reference in the cell its position falls in: ' + JSON.stringify(answered.map(n => n.cell)));
  t.ok(many().length === 6, 'still one change');

  // Undo: the group is one step of the pool.
  const before = p.posts.filter(x => x[0] === 'undo').length;
  key('KeyZ', { ctrlKey: true, key: 'z' });
  await p.wait(20);
  t.ok(p.posts.filter(x => x[0] === 'undo').length === before + 1, 'Ctrl+Z is one pool step for the whole group');

  // One object: as before.
  const one = mk('solo', 30, [500, 600, 7], [0, 0, 1], 1);
  R.pickables = [one]; E._group = []; E._sel = { hit: one, ref: { cell: '(0, 0)', origin: 'm.esm', refr: 30 } };
  E.selected = () => E._sel;
  E.placeAt = async (...a) => { E._single = a; return null; };
  key('KeyC', { ctrlKey: true, key: 'c' });
  t.ok(E._clip && !E._clip.items, 'a single object is copied as before');
  key('KeyV', { ctrlKey: true, key: 'v' });
  await p.wait(10);
  t.ok(E._single && E._single[1] === 400 && E._single[2] === 300 && E._single[3] == null, 'Ctrl+V: in front of the camera (the view\'s centre)');
  await E.paste('here');
  await p.wait(10);
  t.ok(E._single && JSON.stringify(E._single[3]) === '[500,600,7]', 'paste in place: pasted as one where it stood');
};
