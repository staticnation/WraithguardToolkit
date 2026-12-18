/* Files dropped on the Object Window's list (src/50_wg_editor_objects.js `dropFiles`, `fileDropAt`,
   `fileDropArm`): a record of the tab's type for each, named after the file, on the tabs the
   Construction Set takes files on (cs-ghidra/r42_cs.md 1, WM_DROPFILES). */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const taken = new Set(['rock_old']);
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editInsert: 'ins', editSet: 'set' },
    engine: (c) => c === 'editor_tags' ? [['STAT', 1], ['LEVC', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url, body) => {
      if (url === 'pend') return [];
      if (url === 'ins') {
        if (taken.has(body.newId)) throw new Error('Wraithguard answered 400: ' + body.newId + ' is already a Static id');
        taken.add(body.newId);
        return { tag: body.tag, id: body.newId, type: 'Static', winner: 'patch', plugins: ['patch'], whole: false, new: true, fields: [] };
      }
      return {};
    },
  });
  const { w, d, posts, toasts } = p;
  const E = w.WgEditor;
  // The shell's file-drag events, as Tauri gives them.
  const heard = {};
  w.__TAURI__ = Object.assign(w.__TAURI__ || {}, { event: { listen: (name, fn) => { heard[name] = fn; return Promise.resolve(() => {}); } } });
  w.localStorage.clear();
  await E.enter();
  await p.wait(20);
  t.ok(['tauri://drag-enter', 'tauri://drag-over', 'tauri://drag-leave', 'tauri://drag-drop'].every((n) => typeof heard[n] === 'function'), 'the Editor listens for file drags');

  t.ok(E.fileDropId('C:\\Data Files\\Meshes\\x\\ex_wall_01.nif') === 'ex_wall_01' && E.fileDropId('/m/rock.NIF') === 'rock' && E.fileDropId('noext') === 'noext', 'the id is the base name');
  const ins = () => posts.filter(([u]) => u === 'ins').map(([, b]) => b.newId);

  // On the Static tab: one record per file; a taken id and a long one said, not made.
  E.tag = 'STAT';
  const long = 'x'.repeat(32);
  const made = await E.dropFiles(['C:\\m\\rock_new.nif', '/m/rock_old.nif', '/m/' + long + '.nif', '/m/tree_b.nif']);
  t.ok(made.map((v) => v.id).join() === 'rock_new,tree_b', 'made: ' + made.map((v) => v.id));
  t.ok(ins().join() === 'rock_new,rock_old,tree_b', 'asked for each but the long one: ' + ins());
  t.ok(toasts.some((x) => /Filename too long/.test(x) && /rock_old/.test(x)), 'the long one and the taken one said');
  t.ok(E.record && E.record.id === 'tree_b', 'the last one made is open');

  // Not on a leveled list's tab.
  E.tag = 'LEVC';
  const n = ins().length;
  t.ok((await E.dropFiles(['/m/l.nif'])).length === 0 && ins().length === n, 'a leveled creature tab takes no files');

  // Over the list, through the shell's events.
  E.tag = 'STAT';
  const box = E.part('edTable');
  t.ok(!!box, 'the Object Window list is there');
  const inside = box.firstElementChild || box;
  w.document.elementFromPoint = () => inside;
  heard['tauri://drag-over']({ payload: { position: { x: 4, y: 4 }, paths: [] } });
  t.ok(box.classList.contains('edFileDrop'), 'a file over the list marks it');
  heard['tauri://drag-drop']({ payload: { position: { x: 4, y: 4 }, paths: ['/m/bush.nif'] } });
  await p.wait(20);
  t.ok(!box.classList.contains('edFileDrop') && ins().includes('bush'), 'dropped: made');
  w.document.elementFromPoint = () => d.body;
  heard['tauri://drag-drop']({ payload: { position: { x: 4, y: 4 }, paths: ['/m/elsewhere.nif'] } });
  await p.wait(20);
  t.ok(!ins().includes('elsewhere'), 'dropped elsewhere: nothing');
};
