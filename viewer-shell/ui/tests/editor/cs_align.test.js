/* Where the Editor does what the Construction Set does (checked against the Construction Set
   itself, 2026-11-30): it will not delete one of its default objects, warns before the player,
   will not delete a blocked reference or a door's or a travel service's marker, keeps 512
   characters of a response, and snaps to 64 units and 45 degrees until told otherwise. */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  let id = 'Gold_001', blocked = 0;
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set', editRef: 'ref' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => {
      if (url === 'pend') return [];
      if (url === 'r' || url === 'set') return { tag: id === 'player' ? 'NPC_' : 'MISC', id, type: 'Misc', winner: 'Morrowind.esm', plugins: ['Morrowind.esm'],
        fields: [{ path: 'flags', kind: 'flags:record', value: '', options: [] }], whole: false, new: false };
      if (url === 'ref') return { cell: 'balmora', origin: 'Morrowind.esm', refr: 5, id: 'chair', winner: 'Morrowind.esm', plugins: ['Morrowind.esm'], fields: [{ path: 'blocked', value: blocked }] };
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  let hints = 0; w.App.syncVpHint = () => { hints++; };
  await E.enter();
  t.ok(hints === 1, 'entering the Editor sets the render window\'s hint (its own: Ctrl+wheel steps the snap)');

  // The snap defaults (no saved preferences here).
  t.ok(E.grid === 64 && E.angle === 45, 'snap defaults are the Construction Set\'s: ' + E.grid + ' units, ' + E.angle + ' degrees');

  // Default objects: any case, and not other records.
  t.ok(E.isDefaultObject('DoorMarker') && E.isDefaultObject('gold_001') && E.isDefaultObject('Misc_SoulGem_Azura') &&
    E.isDefaultObject('VFX_DefaultBolt') && E.isDefaultObject('LootBag'), 'the default objects are known');
  t.ok(!E.isDefaultObject('Gold_002') && !E.isDefaultObject('fargoth') && !E.isDefaultObject(''), 'others are not');

  const sets = () => p.posts.filter((x) => x[0] === 'set');
  const del = async () => { d.querySelector('#edDelete').onclick(); await p.wait(20); };
  await E.openRecord('MISC', id, null);
  await del();
  t.ok(sets().length === 0 && p.toasts.some((m) => /default objects/.test(m)), 'a default object is not marked deleted: ' + JSON.stringify(p.toasts.slice(-1)));

  id = 'player';
  await E.openRecord('NPC_', id, null);
  let asked = 0; w.confirm = () => { asked++; return false; };
  await del();
  t.ok(asked === 1 && sets().length === 0, 'the player: asked, and left when the answer is no');
  w.confirm = () => { asked++; return true; };
  await del();
  t.ok(asked === 2 && sets().length === 1 && /DELETED/.test(sets()[0][1].value), 'and deleted when it is yes');

  id = 'misc_com_bucket_01';
  await E.openRecord('MISC', id, null);
  await del();
  t.ok(sets().length === 2, 'any other record is deleted without a question');

  // References: a blocked one and the two markers are kept; another goes.
  const sent = []; E.sendRef = async (ref, ch) => { sent.push(ch); return true; };
  const sel = { ref: { cell: 'balmora', origin: 'Morrowind.esm', refr: 5 } };
  blocked = 1;
  await E.quickAction('del', sel, { id: 'chair' });
  t.ok(!sent.length && p.toasts.some((m) => /blocked/.test(m)), 'a blocked reference is not deleted');
  blocked = 0;
  for (const m of ['DoorMarker', 'travelmarker']) await E.quickAction('del', sel, { id: m });
  t.ok(!sent.length, 'nor a door or travel marker');
  await E.quickAction('del', sel, { id: 'chair' });
  t.ok(sent.length === 1 && JSON.stringify(sent[0]) === '[["deleted",true]]', 'an unblocked reference is: ' + JSON.stringify(sent));

  // Ctrl+X: copies, then deletes - but not a marker or a blocked reference (it stays, and is still copied).
  let cid = 'chair'; const cutSel = { hit: { id: 'chair', wpos: [1, 2, 3], rot: [0, 0, 0], scale: 1 }, ref: { cell: 'balmora', origin: 'Morrowind.esm', refr: 5 } };
  E.selected = () => cutSel; E.selectedRecord = () => ({ tag: 'STAT', id: cid, model: 'm.nif' }); E._group = [];
  sent.length = 0; E._clip = null; p.toasts.length = 0;
  const ctrlX = () => E.keys(new w.KeyboardEvent('keydown', { code: 'KeyX', key: 'x', ctrlKey: true }));
  t.ok(ctrlX() === true, 'Ctrl+X is taken');
  await p.wait(20);
  t.ok(E._clip && E._clip.id === 'chair' && sent.length === 1 && JSON.stringify(sent[0]) === '[["deleted",true]]', 'Ctrl+X: copied, then deleted: ' + JSON.stringify(sent));
  sent.length = 0; E._clip = null; cid = 'DoorMarker';
  ctrlX(); await p.wait(20);
  t.ok(!sent.length && E._clip && E._clip.id === 'DoorMarker' && p.toasts.some((m) => /door marker/.test(m)), 'Ctrl+X: a door marker is copied but not deleted');
  cid = 'TravelMarker'; ctrlX(); await p.wait(20);
  t.ok(!sent.length && p.toasts.some((m) => /travel marker/.test(m)), 'nor a travel marker');
  cid = 'chair'; blocked = 1; p.toasts.length = 0; ctrlX(); await p.wait(20);
  t.ok(!sent.length && p.toasts.some((m) => /blocked/.test(m)), 'nor a blocked reference');
  blocked = 0;
  E.selected = () => null;

  // A response's text past 512 characters: a warning, and the change still goes.
  E.record = { tag: 'INFO', id: '123' };
  const before = p.toasts.length;
  await E.change('editSet', { path: 'text', value: 'x'.repeat(512) });
  t.ok(p.toasts.length === before, '512 characters: no warning');
  await E.change('editSet', { path: 'text', value: 'x'.repeat(513) });
  t.ok(p.toasts.slice(before).some((m) => /513 characters/.test(m) && /warns past 512/.test(m) && /game reads all of it/.test(m)), 'past it: a warning: ' + JSON.stringify(p.toasts.slice(before)));
  t.ok(sets().length === 4, 'and both went to the patch');
  const warned = () => p.toasts.filter((m) => /characters: the game reads all of it/.test(m)).length;
  const n = warned();
  E.record = { tag: 'BOOK', id: 'bk' };
  await E.change('editSet', { path: 'text', value: 'x'.repeat(2000) });
  t.ok(warned() === n, 'a book\'s text is not a response');
  E.leave();
  t.ok(hints === 2, 'and leaving it sets it back');
};
