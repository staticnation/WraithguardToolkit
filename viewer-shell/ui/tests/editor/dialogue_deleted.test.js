/* The topic view marks what `editTopic` says of each response: `deleted` (a plugin or the patch deletes it:
   listed where it stood, struck and red, no "+", not dragged) and `new` (only the patch has it: marked new). */
'use strict';
const { page, ev, EDITOR } = require('./harness');

module.exports = async (t) => {
  const row = (id, text, extra) => Object.assign({ id, text, speaker: '', plugins: ['M.esm'], winner: 'M.esm' }, extra || {});
  const topic = {
    id: 'Tales', type: 'Topic',
    responses: [
      row('t1', 'One.'),
      row('t2', 'Two, deleted by a plugin.', { deleted: true, plugins: ['M.esm', 'Mod.esp'], winner: 'Mod.esp' }),
      row('r1', 'Made here.', { new: true, plugins: ['(this patch)'], winner: '(this patch)' }),
      row('t3', 'Three, deleted by the patch.', { deleted: true, plugins: ['M.esm', '(this patch)'], winner: '(this patch)' }),
      row('t4', 'Four.'),
    ],
  };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editTopic: 'topic', editMoveResponse: 'move' },
    engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'topic' ? topic : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  await E.enter();
  E.dial = d.createElement('div'); E.dial.innerHTML = '<div id="edDialResp"></div>'; d.body.appendChild(E.dial);
  await E.openTopic('Tales');
  const rows = [...E.dial.querySelectorAll('tr[data-r]')];
  const cls = i => rows[i].className;

  t.ok(rows.length === 5, 'every response is listed, deleted ones too: ' + rows.length);
  t.ok(/\bgone\b/.test(cls(1)) && /\bgone\b/.test(cls(3)), 'deleted: gone (red) - ' + cls(1) + ' / ' + cls(3));
  t.ok(!/gone|edNew/.test(cls(0)) && !/gone|edNew/.test(cls(4)), 'live responses are not marked: ' + cls(0) + ' / ' + cls(4));
  t.ok(/\bedNew\b/.test(cls(2)) && !/\bgone\b/.test(cls(2)), 'the patch\'s response is marked new: ' + cls(2));
  t.ok(/deleted/i.test(rows[1].cells[2].textContent) && /new/.test(rows[2].cells[2].textContent), 'a word beside the text too');
  t.ok(/^Deleted by Mod\.esp/.test(rows[1].title) && /^Deleted by \(this patch\)/.test(rows[3].title), 'the tooltip says who: ' + rows[1].title);
  t.ok(!rows[1].querySelector('[data-after]') && !!rows[0].querySelector('[data-after]'), 'no "+" after a deleted response');
  t.ok(!/edMod/.test(cls(1)), 'a deleted response defined by two plugins is not "modified" too');

  // A deleted row is not dragged, and is no drop target.
  rows.forEach((r, i) => { r.getBoundingClientRect = () => ({ top: 100 + i * 20, height: 20, left: 0, right: 500, bottom: 120 + i * 20, width: 500 }); });
  d.elementFromPoint = (x, y) => rows[Math.floor((y - 100) / 20)] || null;
  rows[1].dispatchEvent(ev(w, 'pointerdown', 10, 130));
  w.dispatchEvent(ev(w, 'pointermove', 10, 190));
  w.dispatchEvent(ev(w, 'pointerup', 10, 190));
  await p.wait(30);
  t.ok(!p.posts.some(x => x[0] === 'move'), 'a deleted response is not moved');
  rows[4].dispatchEvent(ev(w, 'pointerdown', 10, 190));
  w.dispatchEvent(ev(w, 'pointermove', 10, 165));
  w.dispatchEvent(ev(w, 'pointerup', 10, 165));
  await p.wait(30);
  t.ok(!p.posts.some(x => x[0] === 'move'), 'a deleted response is no drop target');
  // Dropped before the new response (above it sits a deleted one): it follows the last live one, t1.
  rows[4].dispatchEvent(ev(w, 'pointerdown', 10, 190));
  w.dispatchEvent(ev(w, 'pointermove', 10, 143));
  w.dispatchEvent(ev(w, 'pointerup', 10, 143));
  await p.wait(30);
  const mv = p.posts.find(x => x[0] === 'move');
  t.ok(mv && mv[1].id === 't4' && mv[1].after === 't1', 'before r1: after the live one above - ' + JSON.stringify(mv));
  E.leave();
};
