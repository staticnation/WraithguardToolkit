/* The record dialog's two remaining string places (src/50_wg_editor_record.js `decorateOri`, `openRecord`'s error
   line), kept as golden files made on the string-built code (DOM API slice 34, DOM-API-PLAN.md): the Edit record /
   Edit reference row the preview's object panel gets, and the engine's error shown in place of a record; the
   error text shown as text whatever it holds; the row's wiring. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { fail: null };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set', editRevert: 'rev' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url) => { if (url === 'pend') return []; if (url === 'r' && A.fail) throw new Error(A.fail); return {}; },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  w.localStorage.clear();
  await E.enter();
  w.eval('if (typeof Ori === "undefined") var Ori = { _hit: 7 };');
  E.on = true;

  // ---- the row in the object panel
  const realOpen = E.openRecord;
  const calls = [];
  E.openRecord = (...a) => { calls.push(['record', ...a]); };
  E.openRef = (r) => { calls.push(['ref', r]); };
  const host = () => { const b = d.createElement('div'); b.innerHTML = '<div class="first">existing</div>'; d.body.appendChild(b); return b; };
  const defs = [{ tag: 'STAT', plugin: 'Morrowind.esm' }, { tag: 'NPC_', plugin: 'Mod.esp' }];
  const placed = { id: 'fargoth', definedIn: defs, refCell: 'Seyda Neen', createdBy: 'Morrowind.esm', refIndex: 5, cellPlugins: ['Morrowind.esm'] };
  let b = host(); E.decorateOri(b, placed);
  golden('rec_ori_placed', G.sigOf(b, L));
  t.ok(b.firstChild.className === 'orirow' && b.children[1].className === 'first', 'the row goes in front');
  b.querySelector('#edOriEdit').onclick();
  t.ok(calls[0].join('|') === 'record|NPC_|fargoth|Morrowind.esm,Mod.esp', 'Edit record opens the last definer\'s type with the plugins');
  b.querySelector('#edOriRef').onclick();
  t.ok(calls[1][0] === 'ref' && calls[1][1].cell === 'Seyda Neen' && calls[1][1].refr === 5, 'Edit reference opens the placed object');
  t.ok(E._oriRecord.tag === 'NPC_' && E._oriRef && E._oriRef.origin === 'Morrowind.esm', 'what the panel is on is kept');
  b = host(); E.decorateOri(b, { id: 'rock', definedIn: [{ tag: 'STAT', plugin: 'M.esm' }] });
  golden('rec_ori_base', G.sigOf(b, L));
  t.ok(!b.querySelector('#edOriRef') && E._oriRef === null, 'no reference: no button');
  b = host(); E.decorateOri(b, { id: 'x', definedIn: [] }); t.ok(b.children.length === 1, 'no definer: nothing added');
  b = host(); E.decorateOri(b, { definedIn: defs }); t.ok(b.children.length === 1, 'no id: nothing added');
  // Nothing from the object is drawn in the row (its ids go to the buttons' handlers), so a hostile one adds nothing.
  for (const h of H.HOSTILE) {
    b = host(); E.decorateOri(b, { id: h.text, definedIn: [{ tag: h.text, plugin: h.text }], refCell: h.text, createdBy: h.text, refIndex: 1, cellPlugins: [h.text] });
    t.ok(b.querySelector('[data-hostile]') === null && b.firstChild.textContent === 'Edit record Edit reference', 'object panel row, ' + h.id + ': only the buttons');
  }

  // ---- the error in place of a record
  const body = () => d.getElementById('edDlgBody');
  E.openRecord = realOpen;
  const fail = async (msg) => { A.fail = msg; await E.openRecord('NPC_', 'fargoth', ['M.esm']); await p.wait(20); A.fail = null; return body(); };
  golden('rec_open_error', G.sigOf(await fail('Wraithguard answered 500: no such record'), L));
  t.ok(/no such record/.test(body().textContent) && body().querySelector('.hint'), 'the error shown in a hint');
  for (const h of H.HOSTILE) H.inert(t, 'record error, ' + h.id, await fail(h.text), [h.text]);
};
