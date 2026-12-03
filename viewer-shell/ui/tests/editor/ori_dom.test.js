/* The object inspector (src/24_ori.js `Ori.show`, `render`, the error line, and `OriAcc.apply`): the reference's rows,
   the plugin links, the Edit / Conflicts buttons, the assets and the placement, and the sections folded into
   accordions, kept as golden files made on the string-built code (DOM API slice 39, DOM-API-PLAN.md); every string
   the engine sends (ids, names, cells, plugins, meshes, textures, an error) shown as text whatever it holds; the
   wiring of the buttons, the links and the plugin names. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { r: null, fail: null };
  const { w, d } = page({ modules: [], engine: (c) => c === 'ori' ? (() => { if (A.fail) throw new Error(A.fail); return A.r; })() : {}, answer: () => ({}) });
  w.eval('var doorTarget=(x)=>!!x; var goThroughDoor=()=>{ window.__door=(window.__door||0)+1; }; var Tfh={loading(){}, show(){}, hide(){}};');
  w.eval(source('src/24_ori.js').replace(/^const (OriAcc|Ori)=/mg, 'var $1='));
  const Ori = w.Ori, golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  w.localStorage.clear();
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
  const show = async (r, hit) => { A.r = r; A.fail = null; await Ori.show(Object.assign({ refKey: 'k1', id: 'x', door: null }, hit || {})); await settle(); return d.getElementById('oriBody'); };
  const R = (o) => Object.assign({ key: '12345', id: 'fargoth', name: 'Fargoth', cell: 'Seyda Neen', cellKey: '0,-9', doorTo: '', createdBy: 'Morrowind.esm', touchedBy: ['Mod.esp', 'Other.esp'],
    definedIn: [{ tag: 'NPC_', plugin: 'Morrowind.esm' }, { tag: 'NPC_', plugin: 'Mod.esp' }], mesh: 'meshes\\f\\fargoth.nif', meshFrom: 'C:\\Mods\\Fargoth', textures: [{ texture: 'textures\\a.dds', from: 'C:\\Mods\\A' }, { texture: '__nifpx/3', from: '' }],
    pos: [1, 2, 3.5], rot: [0, 0, 1.57], scale: 1 }, o);
  const open = () => d.getElementById('oriBody');

  // Not linked (no Conflicts page, no Editor): ids are plain.
  golden('ori_plain', G.sigOf(await show(R()), L));
  t.ok(open().querySelectorAll('details.oriacc').length === 3, 'three sections folded into accordions');
  // Linked (the Conflicts page is in the build): buttons beside the ids.
  w.eval('var WgConflicts={ goto(tag,id){ window.__goto=[tag,id]; } };');
  golden('ori_linked', G.sigOf(await show(R()), L));
  const btns = [...open().querySelectorAll('[data-rec]')];
  t.ok(btns.length === 2 && btns[0].dataset.tag === 'NPC_' && btns[0].dataset.rec === 'fargoth' && btns[1].dataset.tag === 'CELL', 'a button for the base and for the cell');
  btns[0].onclick({ preventDefault() {} }); await settle();
  t.ok(w.__goto && w.__goto[0] === 'NPC_' && w.__goto[1] === 'fargoth', 'a button opens the record on the Conflicts page');
  // A door.
  golden('ori_door', G.sigOf(await show(R({ doorTo: 'Arrille\'s Tradehouse' }), { door: { to: 1 } }), L));
  open().querySelector('#oriDoorGo').onclick();
  t.ok(w.__door === 1, 'Go through goes through the door');
  golden('ori_door_nothing_to_go_through', G.sigOf(await show(R({ doorTo: 'Somewhere' })), L));
  // Sparse answers.
  golden('ori_sparse', G.sigOf(await show({ key: 'k', id: '', cell: '', cellKey: '', createdBy: '', touchedBy: [], definedIn: [], mesh: '', meshFrom: '', textures: [], pos: [], rot: [], scale: 0 }), L));
  // A plugin name highlights what it placed.
  w.eval('var WgModHl={ mod:"", choose(m){ window.__mod=m; } };');
  const mb = (await show(R())).querySelector('[data-mod]'); mb.onclick();
  t.ok(mb.dataset.mod !== '' && w.__mod === mb.dataset.mod, 'a plugin name chooses its highlight');
  // The error in place of the panel.
  A.r = R(); A.fail = 'Wraithguard answered 500: no such reference';
  await Ori.show({ refKey: 'k1', id: 'x' }); await settle();
  golden('ori_error', G.sigOf(open(), L));
  A.fail = null;
  // A section closed stays closed on the next object.
  await show(R());
  open().querySelector('details.oriacc').open = false; open().querySelector('details.oriacc').dispatchEvent(new w.Event('toggle'));
  await show(R());
  t.ok(open().querySelector('details.oriacc').open === false, 'a closed section stays closed');
  golden('ori_closed_section', G.sigOf(open(), L));
  w.localStorage.clear(); w.OriAcc._open = null;
  // Every string the engine sends is text.
  for (const h of H.HOSTILE) {
    const x = h.text;
    const r = R({ key: x, id: x, name: x, cell: x, cellKey: x, doorTo: x, createdBy: x, touchedBy: [x, x], definedIn: [{ tag: x, plugin: x }], mesh: x, meshFrom: x, textures: [{ texture: x, from: x }], pos: [x], rot: [x], scale: x });
    H.inert(t, 'inspector, ' + h.id, await show(r, { door: { to: 1 } }), [x]);
    A.fail = x; await Ori.show({ refKey: 'k1', id: 'x' }); await settle(); H.inert(t, 'inspector error, ' + h.id, open(), [x]); A.fail = null;
  }
  golden('ori_hostile', G.sigOf(await show(R({ key: HS(0), id: HS(1), name: HS(2), cell: HS(3), cellKey: HS(4), doorTo: HS(5), createdBy: HS(6), touchedBy: H.HOSTILE.map((h) => h.text), definedIn: H.HOSTILE.map((h) => ({ tag: h.text, plugin: h.text })),
    mesh: HS(7), meshFrom: HS(8), textures: H.HOSTILE.map((h) => ({ texture: h.text, from: h.text })), pos: [HS(9)], rot: [HS(0)], scale: HS(1) }), { door: { to: 1 } }), L));
  function HS(i) { return H.HOSTILE[i % H.HOSTILE.length].text; }
};
