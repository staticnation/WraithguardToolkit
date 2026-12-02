/* The Q menu's body and the Transform panel (src/50_wg_editor_qmenu.js `showMenu`, `showTransform`), kept as golden
   files made on the string-built code (DOM API slice 17, DOM-API-PLAN.md): the menu with its rules, key hints,
   submenus and the hostile strings as labels, keys, action names and submenu items; the Transform panel's rows,
   buttons and Scale together box. And the wiring that follows the swap: an item's action, a submenu's toggle, the
   Transform panel's Apply, Reset, Snap buttons and the tick box. The Transform panel holds only the page's own
   text; the menu's labels are layer names and the like, which are the user's. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    links: { editPending: 'pend' },
    engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : {},
    answer: (url) => url === 'pend' ? [] : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };

  // ---- the menu
  const q = d.createElement('div'); q.id = 'edQ'; q.className = 'ori'; d.body.appendChild(q);
  const acts = [];
  const open = (items) => { acts.length = 0; q.className = 'ori'; E.showMenu(q, 20, 20, items, (a) => acts.push(a)); return q; };

  golden('qmenu_ordinary', G.sigOf(open([
    ['ref', 'Edit reference', 'F3'],
    ['transform', 'Transform\u2026 (move, turn, scale by numbers)', 'Ctrl+T'],
    ['-'],
    ['drop', 'Drop to ground', 'F'],
    ['phys', 'Physics\u2026'],
    ['>', 'Layers', [['unhide', 'Restore hidden references'], ['layer:Walls', 'Move to layer: Walls'], ['newlayer', 'Move to a new layer']]],
    ['>', 'Render window', [['snap', 'Alt-drag snap axis: keep the turn'], ['-'], ['land', 'Hide landscape']]],
    ['del', 'Delete reference'],
  ]), L));
  t.ok(q.querySelectorAll('.it.sub').length === 2 && q.querySelectorAll('hr.edQsep').length === 2, 'two submenus and two rules');
  t.ok(q.querySelectorAll('[data-q]').length === 10, 'ten items that can be done: ' + q.querySelectorAll('[data-q]').length);

  golden('qmenu_single', G.sigOf(open([['ref', 'Edit reference']]), L));
  golden('qmenu_empty_submenu', G.sigOf(open([['>', 'Layers', []], ['ref', 'Edit reference', '']]), L));

  // Hostile strings as every part of an item.
  const hostile = H.HOSTILE.map((h) => h.text);
  const hostileItems = H.HOSTILE.map((h, i) => [i % 2 ? 'layer:' + h.text : h.text, 'Move to layer: ' + h.text, i % 3 ? h.text : undefined]);
  golden('qmenu_hostile', G.sigOf(open(hostileItems.concat([['>', hostile[0], hostileItems.slice(0, 4)], ['>', hostile[2], [[hostile[3], hostile[4], hostile[5]]]]])), L));
  H.inert(t, 'qmenu hostile', q, hostile);
  t.ok(q.querySelectorAll('[data-q]').length === hostileItems.length + 5, 'every hostile item is an item: ' + q.querySelectorAll('[data-q]').length);
  // The action names come back whole.
  const names = [...q.querySelectorAll('[data-q]')].map((e) => e.getAttribute('data-q'));
  t.ok(hostileItems.every((it) => names.includes(it[0])), 'a hostile action name is kept whole');

  // ---- the menu's wiring
  open([['ref', 'Edit reference'], ['>', 'Layers', [['layer:A', 'Move to layer: A']]], ['layer:\" x=\"', 'Hostile']]);
  q.querySelector('.it.sub').click();
  t.ok(acts.length === 0, 'a submenu\'s own click does nothing');
  q.querySelector('[data-q=\"layer:A\"]').click();
  t.ok(acts.join() === 'layer:A' && q.hidden, 'a submenu item did its action and closed the menu: ' + acts.join());
  open([['ref', 'Edit reference'], ['layer:\" x=\"', 'Hostile']]);
  q.querySelectorAll('[data-q]')[1].click();
  t.ok(acts[0] === 'layer:\" x=\"', 'a hostile action name is what act is given');
  t.ok(q.classList.contains('edFly') && q.getAttribute('role') === 'menu', 'the menu is a flyout menu');

  // ---- the Transform panel (on a page of its own: the menu above leaves its key handling behind)
  const p2 = page({ modules: EDITOR, links: { editPending: 'pend' }, engine: (c) => c === 'editor_tags' ? [['WEAP', 1]] : {}, answer: (url) => url === 'pend' ? [] : {} });
  const w2 = p2.w, d2 = p2.d, E2 = w2.WgEditor;
  const tr = E2.showTransform();
  golden('qmenu_transform', G.sigOf(tr, L));
  t.ok(tr.id === 'edTransform' && tr.hidden === false, 'the panel is shown');
  t.ok(tr.querySelectorAll('.edTrN').length === 7 && tr.querySelectorAll('[data-snap]').length === 3, 'seven number boxes and three snap buttons');
  t.ok(tr.querySelector('#edTrTog').type === 'checkbox' && tr.querySelector('#edTrTog').checked === !!E2.scaleTogether, 'Scale together shows its state');
  t.ok(E2.showTransform() === tr && d2.querySelectorAll('#edTransform').length === 1, 'asked again, the same panel');

  // Its wiring.
  tr.querySelector('[data-mv=\"X\"]').value = '5';
  tr.querySelector('#edTrZero').click();
  t.ok([...tr.querySelectorAll('.edTrN')].every((i) => i.value === (i.id === 'edTrS' ? '1' : '0')), 'Reset puts the numbers back');
  const sent = [];
  E2.transformBy = async (mv, tn, s) => { sent.push([mv, tn, s]); };
  tr.querySelector('[data-mv=\"X\"]').value = '2'; tr.querySelector('[data-mv=\"Z\"]').value = '-3';
  tr.querySelector('[data-tn=\"Y\"]').value = '90'; tr.querySelector('#edTrS').value = '1.5';
  tr.querySelector('#edTrGo').click();
  t.ok(JSON.stringify(sent) === JSON.stringify([[[2, 0, -3], [0, 90, 0], 1.5]]), 'Apply sends the numbers: ' + JSON.stringify(sent));
  tr.querySelector('#edTrGo').click();
  t.ok(sent.length === 2, 'Apply again');
  const prefs = []; E2.savePrefs = () => { prefs.push(E2.scaleTogether); };
  const tog = tr.querySelector('#edTrTog'); tog.checked = !tog.checked; tog.dispatchEvent(new w2.Event('change', { bubbles: true }));
  t.ok(E2.scaleTogether === tog.checked && prefs.length === 1, 'the tick box sets Scale together and keeps it');
  const grouped = []; E2.group = () => [1, 2]; E2.groupAction = (k, g) => grouped.push(k);
  tr.querySelectorAll('[data-snap]').forEach((b) => b.click());
  t.ok(grouped.join() === 'pos,rot,scl', 'the snap buttons: ' + grouped.join());
  tr.querySelector('#edTrX').click();
  t.ok(tr.hidden === true, 'the close button hides the panel');
  const enter = new w2.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  tr.hidden = false; tr.querySelector('[data-mv=\"Y\"]').dispatchEvent(enter);
  t.ok(sent.length === 3, 'Enter in a box applies: ' + sent.length);
};
