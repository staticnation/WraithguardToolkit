/* The reference dialog (src/50_wg_editor_ref.js `drawRef`): an ordinary reference, a door with and without a
   destination, a new reference, a reference with every field shape, kept as golden files made on the
   string-built code (DOM API slice B, DOM-API-PLAN.md); every string from data (ids, names, cells, owner
   fields, plugin names, a warning) shown as text; and the wiring that follows the swap. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { v: null };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editRef: 'ref', editNew: 'new', editRefSet: 'set', editNewSet: 'nset', editRefRevert: 'rev', editPending: 'pend' },
    engine: (c) => c === 'editor_tags' ? [['STAT', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url, b) => {
      if (url === 'pend') return [];
      if (url === 'ref' || url === 'set' || url === 'rev' || url === 'new' || url === 'nset') return A.v;
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const hostile = H.HOSTILE.map((h) => h.text);
  const body = () => d.getElementById('edDlgBody');
  const sig = () => ({ title: d.getElementById('edDlgTitle').textContent, body: G.sigOf(body(), L) });
  const show = async (ref, v) => {
    A.v = v; w.localStorage.clear();
    if (E.state && E.state().sections) for (const k of Object.keys(E.state().sections)) delete E.state().sections[k];
    await E.openRef(ref);
    return sig();
  };
  const gold = (name, r) => { golden(name + '_title', r.title); golden(name + '_body', r.body); };
  const REF = { cell: 'Vault', origin: 'Morrowind.esm', refr: 7 };
  const F = (path, kind, value, o) => Object.assign({ path, kind, value, editable: true }, o);
  const V = (o) => Object.assign({ cell: 'Vault', origin: 'Morrowind.esm', refr: 7, id: 'door_wood', winner: 'Mod.esp', plugins: ['Morrowind.esm', 'Mod.esp'], fields: [] }, o);
  const ordinary = [
    F('translation', 'vec3', [100.25, -20, 3.14159]), F('rotation', 'vec3', [0, 0, Math.PI / 2]), F('scale', 'float', 1),
    F('owner', 'string', 'fargoth'), F('owner_faction', 'string', ''), F('owner_faction_rank', 'int', 2),
    F('lock_level', 'int', 25), F('key', 'string', 'key_a'), F('trap', 'string', null),
    F('object_count', 'int', 3), F('deleted', 'bool', false), F('blocked', 'bool', true, { editable: false }),
    F('moved_cell', 'grid', [1, -2]), F('mystery', 'string', 'x'),
  ];
  E.cells = [{ kind: 'int', name: 'Balmora, Temple' }, { kind: 'ext', name: 'Seyda Neen' }, { kind: 'int', name: 'Vault' }];

  // ---- an ordinary reference ---------------------------------------------------------------------------
  gold('ref_ordinary', await show(REF, V({ fields: ordinary })));
  t.ok(body().querySelectorAll('details.edSec').length === 6 && body().querySelector('#edFieldFilter') && body().querySelector('#edRefBase') && body().querySelector('#edRefRevertAll'), 'sections, bar, buttons');
  t.ok(body().querySelectorAll('[data-vec="translation"]').length === 3 && body().querySelectorAll('[data-nudge]').length === 12, 'vec inputs and nudges');
  t.ok(body().querySelector('[data-vec="rotation"][data-i="2"]').value === '90', 'rotation shown in degrees');
  // with a warning, and a field with a queued change
  gold('ref_warning_queued', await show(REF, V({ warning: 'Moved out of its cell', fields: [
    F('translation', 'vec3', [1, 2, 3], { queued: [4, 5, 6] }), F('scale', 'float', 1, { queued: 1.5 }), F('owner', 'string', 'a', { queued: 'b' }), F('deleted', 'bool', false, { queued: true })] })));
  t.ok(body().querySelectorAll('[data-rrevert]').length === 4 && body().querySelectorAll('tr.edited').length === 4 && body().querySelectorAll('details.edSec.edited').length === 3, 'queued rows are marked');
  t.ok(body().querySelector('.hint.warn'), 'the warning');

  // ---- a door ------------------------------------------------------------------------------------------
  const dest = { translation: [10.55, 20, 30], rotation: [0.1, 0.2, -Math.PI / 2], cell: 'Balmora, Temple' };
  gold('ref_door_dest', await show(REF, V({ fields: ordinary.concat([F('destination', 'door', dest)]) })));
  let on = body().querySelector('[data-door="on"]');
  t.ok(on.checked && !body().querySelector('[data-door-box]').hidden && body().querySelectorAll('#edRooms option').length === 2, 'door: on, box shown, interior cells listed');
  t.ok(body().querySelector('[data-door="face"]').value === '270', 'door face in degrees');
  gold('ref_door_none', await show(REF, V({ fields: ordinary.concat([F('destination', 'door', null)]) })));
  on = body().querySelector('[data-door="on"]');
  t.ok(!on.checked && body().querySelector('[data-door-box]').hidden, 'door: off, box hidden');
  gold('ref_door_ext', await show(REF, V({ fields: [F('destination', 'door', { translation: [0, 0, 0], rotation: [0, 0, 0], cell: '' }, { editable: false })] })));
  E.cells = null;
  gold('ref_door_nocells', await show(REF, V({ fields: [F('destination', 'door', dest)] })));
  E.cells = [{ kind: 'int', name: 'Balmora, Temple' }, { kind: 'ext', name: 'Seyda Neen' }, { kind: 'int', name: 'Vault' }];

  // ---- a new reference ---------------------------------------------------------------------------------
  const NEW = { cell: 'Vault', uid: '$placed' };
  gold('ref_new', await show(NEW, { cell: 'Vault', uid: '$placed', id: 'barrel_01', tag: 'CONT', new: true, plugins: [], fields: [F('translation', 'vec3', [1, 2, 3]), F('rotation', 'vec3', [0, 0, 0]), F('scale', 'float', 1)] }));
  t.ok(/New reference/.test(d.getElementById('edDlgTitle').textContent) && /the patch \(new\)/.test(body().textContent) && /Remove from the patch/.test(body().textContent), 'new reference head');
  gold('ref_new_empty', await show(NEW, { cell: 'Vault', uid: '$placed', id: 'x', tag: 'STAT', new: true, plugins: [], fields: [] }));

  // ---- every field shape -------------------------------------------------------------------------------
  const shapes = [
    F('translation', 'vec3', [0.04, 1e3, -5]), F('rotation', 'vec3', null), F('scale', 'float', 1.25),
    F('owner_global', 'string', null), F('soul', 'string', 'Golden Saint'), F('charge_left', 'float', 12.5), F('health_left', 'int', 0),
    F('temporary', 'bool', true), F('moved_cell', 'grid', null), F('moved_cell2', 'grid', [3, 4], { editable: false }),
    F('lock_level', 'int', 0, { queued: 5 }), F('odd', 'weird', 7), F('empty', 'string', ''), F('flt', 'float', null),
  ];
  gold('ref_shapes', await show(REF, V({ fields: shapes })));
  const sc = body().querySelector('[data-rpath="scale"]');
  t.ok(sc.type === 'number' && sc.min === '0.5' && sc.max === '2' && sc.placeholder === '1' && sc.step === 'any', 'scale input');
  t.ok(body().querySelector('[data-rpath="lock_level"]').step === '1' && body().querySelector('[data-rpath="odd"]').type === 'text', 'int and text inputs');
  t.ok(body().querySelector('[data-kind="grid"][data-rpath="moved_cell2"]').disabled && body().querySelector('[data-rpath="temporary"]').checked, 'grid disabled, bool checked');
  // sections remember their state
  const first = body().querySelector('details.edSec'); first.open = !first.open; first.dispatchEvent(new w.Event('toggle'));
  const st = first.open, key = first.dataset.sec;
  A.v = V({ fields: shapes }); await E.openRef(REF);
  t.ok(body().querySelector('details.edSec[data-sec="' + key + '"]').open === st, 'a folded group stays folded');

  // ---- hostile strings ---------------------------------------------------------------------------------
  // (A field's path is a name the engine fixes: the old code left it unescaped in `data-rpath`, so a hostile path
  // goes in a door field, which has none.)
  const hrows = hostile.map((x, i) => F(i % 2 ? 'owner' : 'owner_faction', 'string', x));
  const hv = V({ id: hostile[0], cell: hostile[1], origin: hostile[2], winner: hostile[3], plugins: [hostile[3], hostile[4], hostile[5]], warning: hostile[6],
    fields: [F(hostile[7], 'door', { translation: [1, 2, 3], rotation: [0, 0, 0], cell: hostile[8] }, { queued: { translation: [1, 2, 3], rotation: [0, 0, 0], cell: hostile[3] } }), F('key', 'string', hostile[0]), F('moved_cell', 'grid', [hostile[1], hostile[2]]),
      F('owner', 'string', hostile[4], { queued: hostile[5] })].concat(hrows) });
  E.cells = hostile.map((x) => ({ kind: 'int', name: x }));
  let hr = await show({ cell: hostile[1], origin: hostile[2], refr: 7 }, hv);
  gold('ref_hostile', hr);
  H.inert(t, 'reference', body(), [hostile[1], hostile[3], hostile[4], hostile[6], hostile[8]]);
  t.ok(d.getElementById('edDlgTitle').textContent.includes(hostile[0]), 'the title shows the id');
  t.ok(body().querySelector('[data-door="cell"]').value === hostile[3] && body().querySelectorAll('#edRooms option').length === 10, 'door cell held whole; every cell a datalist entry');
  t.ok([...body().querySelectorAll('[data-rpath]')].some((e) => e.value === hostile[4]), 'a field value held whole');
  t.ok(body().querySelector('td.k[title]') && [...body().querySelectorAll('td.k')].some((e) => e.getAttribute('title') === hostile[7]), 'the path held whole in a title');
  t.ok(body().querySelectorAll('[data-rrevert]').length === 2 && [...body().querySelectorAll('[data-rrevert]')].some((b) => b.dataset.rrevert === hostile[7]), 'revert button keyed by the path');
  E.cells = [{ kind: 'int', name: 'Balmora, Temple' }];
  hr = await show({ cell: 'Vault', uid: hostile[2] }, { cell: hostile[1], uid: hostile[2], id: hostile[0], tag: 'STAT', new: true, plugins: [], fields: hv.fields });
  gold('ref_hostile_new', hr);
  H.inert(t, 'new reference', body(), [hostile[1]]);

  // ---- the wiring after the swap -----------------------------------------------------------------------
  E.cells = [{ kind: 'int', name: 'Vault' }];
  await show(REF, V({ fields: ordinary.concat([F('destination', 'door', dest)]) }));
  p.posts.length = 0;
  const post = () => p.posts.filter((x) => x[0] === 'set').map((x) => x[1]);
  const nudge = body().querySelector('[data-nudge="translation"][data-i="1"][data-s="1"]');
  nudge.onclick({ shiftKey: false }); await p.wait(30);
  t.ok(post().length === 1 && post()[0].path === 'translation' && post()[0].value.length === 3 && post()[0].value[1] === -20 + E.NUDGE, 'nudge sends the whole vector: ' + JSON.stringify(post()));
  p.posts.length = 0;
  let rot = body().querySelector('[data-vec="rotation"][data-i="2"]'); rot.value = '180'; rot.onchange(); await p.wait(30);
  t.ok(Math.abs(post()[0].value[2] - Math.PI) < 1e-9, 'rotation is sent in radians');
  p.posts.length = 0;
  const flag = body().querySelector('[data-rpath="deleted"]'); flag.checked = true; flag.onchange(); await p.wait(30);
  t.ok(post()[0].path === 'deleted' && post()[0].value === true, 'a bool sends true');
  p.posts.length = 0;
  const g = body().querySelector('[data-rpath="moved_cell"]'); g.value = ' 4 , 5 '; g.onchange(); await p.wait(30);
  t.ok(JSON.stringify(post()[0].value) === '["4","5"]', 'a grid sends its parts');
  p.posts.length = 0;
  const n = body().querySelector('[data-rpath="scale"]'); n.value = '1.5'; n.onchange(); await p.wait(30);
  t.ok(post()[0].value === 1.5, 'a number sends a number');
  p.posts.length = 0;
  body().querySelector('[data-door="face"]').value = '90'; body().querySelector('[data-door="face"]').onchange(); await p.wait(30);
  t.ok(post()[0].path === 'destination' && Math.abs(post()[0].value.rotation[2] - Math.PI / 2) < 1e-9 && post()[0].value.cell === 'Balmora, Temple', 'a door change sends the whole destination: ' + JSON.stringify(post()));
  p.posts.length = 0;
  body().querySelector('[data-door="on"]').checked = false; body().querySelector('[data-door="on"]').onchange(); await p.wait(30);
  t.ok(post()[0].path === 'destination' && post()[0].value === null, 'turning the door off sends null');
  await show(REF, V({ fields: [F('scale', 'float', 1, { queued: 2 })] }));
  p.posts.length = 0;
  body().querySelector('[data-rrevert="scale"]').onclick(); await p.wait(30);
  t.ok(p.posts.some((x) => x[0] === 'rev' && x[1].path === 'scale'), 'a revert button reverts its path');
  p.posts.length = 0;
  body().querySelector('#edRefRevertAll').onclick(); await p.wait(30);
  t.ok(p.posts.some((x) => x[0] === 'rev' && !('path' in x[1])), 'revert reference');
  const bar = body().querySelector('#edFieldFilter'); bar.value = 'scale'; bar.dispatchEvent(new w.Event('input', { bubbles: true }));
  t.ok(body().querySelectorAll('details.edSec').length >= 1, 'the filter is wired');
  w.close();
};
