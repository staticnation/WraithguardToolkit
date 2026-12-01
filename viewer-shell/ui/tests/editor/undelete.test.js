/* A record a plugin of the load order deletes (the patch written earlier, holding the Construction
   Set's stub): the record dialog shows it marked deleted, offers Undelete where Delete would be,
   calls `editUndelete` and draws the answer; a live record has Delete and no Undelete. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  let undeleted = false;
  const view = (b, extra) => Object.assign({ tag: b.tag, id: b.id, type: 'Npc', winner: 'Base.esm', plugins: ['Base.esm'], whole: false, new: false,
    fields: [{ path: 'flags', value: '', editable: true, kind: 'str', options: [] }] }, extra);
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editUndelete: 'u' },
    engine: (c, a) => c === 'editor_tags' ? [['NPC_', 1]] : {},
    answer: (url, b) => {
      if (url === 'pend') return [];
      if (url === 'r') return view(b, b.id === 'fargoth' ? { deleted: true, whole: undeleted ? 'Base.esm' : false } : {});
      if (url === 'u') { undeleted = true; return view(b, { deleted: true, whole: 'Base.esm' }); }
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const open = async (id) => { E.record = { tag: 'NPC_', id, plugins: null }; E.dialog().hidden = false; E.drawRecord(await E.ask('editRecord', E.req())); await p.wait(5); };

  // A live record: Delete, no Undelete.
  await open('caius');
  t.ok(d.querySelector('#edDelete') && !d.querySelector('#edUndelete'), 'a live record offers Delete only');

  // One a plugin deletes: Undelete in Delete's place, with a hint; it calls the link and redraws.
  await open('fargoth');
  const u = d.querySelector('#edUndelete');
  t.ok(u && !d.querySelector('#edDelete'), 'a deleted record offers Undelete in place of Delete');
  t.ok(/deletes this record/.test(d.querySelector('#edDlgBody').textContent), 'it says a plugin deletes it');
  u.click();
  await p.wait(10);
  const sent = p.posts.find(x => x[0] === 'u');
  t.ok(sent && sent[1].tag === 'NPC_' && sent[1].id === 'fargoth', 'editUndelete is called with the record: ' + JSON.stringify(sent));
  t.ok(!d.querySelector('#edUndelete'), 'redrawn: Undelete is gone once the patch takes the record back');
  t.ok(/takes this whole record from Base\.esm/.test(d.querySelector('#edDlgBody').textContent), 'redrawn: the patch takes it whole from the master');
};
