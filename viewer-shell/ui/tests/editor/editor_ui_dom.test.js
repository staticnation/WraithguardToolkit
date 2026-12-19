/* The Editor's shared UI (src/51_wg_editor_ui.js): a menu item (checked, radio, plain, off, info, with
   a key and a submenu), the keys sheet, the answers offered under a field (datalist), a popped-out
   pane's window, the toolbar, the record preview card (hover and selected, with and without its
   parts), the drag thumbnail and the placing banner - kept as golden files made on the string-built
   code (DOM API slice, DOM-API-PLAN.md); and menu labels, keys, record ids, names, models, defining
   plugins and offered answers shown as text, whatever they hold. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const p = page({
    modules: EDITOR,
    html: '<div id="app"><div id="main"><div id="center"><div id="vpwrap"></div></div></div>' +
      '<div id="edDock"><div class="edHSplit"></div><div class="edStrip"></div></div></div><div id="edPrev" hidden></div>',
    links: { editRecord: 'r' },
    engine: (c) => c === 'editor_tags' ? [['STAT', 1]] : {},
    answer: () => ({}),
  });
  const { w, d } = p;
  const U = w.WgUI;
  const golden = (name, shape) => { const bad = G.check(name, shape, { dir: undefined }); t.ok(bad === null, bad); };
  const HT = H.HOSTILE.map((h) => h.text);

  // ---- a menu: every kind of item ----
  const act = () => { };
  const menu = U.menuEl([
    { head: 'Heading' },
    { label: 'Plain', act },
    { label: 'Plain with a key', key: 'Ctrl+K', act },
    { label: 'Checked box', checked: true, act },
    { label: 'Unchecked box', checked: false, act },
    { label: 'Radio on', radio: true, checked: true, act },
    { label: 'Radio off', radio: true, checked: false, act },
    { sep: true },
    { label: 'Off', disabled: true, title: 'Why it is off', act },
    { label: 'Info line', info: true, key: 'F1' },
    null,
    { label: 'Sub', sub: [{ label: 'Inner', key: 'X', act }, { label: 'Inner checked', checked: true, act }] },
    { label: HT[0], key: HT[1], title: HT[2], act },
    { label: HT[3], key: HT[4], act },
    { label: HT[5], radio: true, checked: true, act },
    { label: HT[6], key: HT[7], act },
    { label: HT[8], key: HT[9], act },
  ]);
  golden('editor_ui_menu', G.sigOf(menu, L));
  const its = menu.querySelectorAll(':scope > .it');
  t.ok(its[2].getAttribute('role') === 'menuitemcheckbox' && its[2].getAttribute('aria-checked') === 'true' && /✓/.test(its[2].textContent) && its[3].getAttribute('aria-checked') === 'false', 'menu: a checked box');
  t.ok(its[4].getAttribute('role') === 'menuitemradio' && /●/.test(its[4].textContent) && !its[5].textContent.includes('●'), 'menu: a radio');
  t.ok(menu.querySelector('.it.off') && menu.querySelector('.it.info') && menu.querySelector('.it.sub > .edFlySub'), 'menu: off, info, sub');
  let ran = 0;
  const m2 = U.menuEl([{ label: 'Go', act: () => ran++ }]);
  d.body.appendChild(m2); m2.querySelector('.it').click();
  t.ok(ran === 1, 'a click on an item runs it');
  m2.remove();
  H.inert(t, 'menu', menu, HT.slice(0, 9).filter((x, i) => i !== 2));

  // ---- the keys sheet (the help's items) ----
  U.helpItems = () => [{ head: 'First section' }, { label: 'Move', key: 'WASD' }, { label: 'Look', key: '' }, { label: 'Nokey' },
    { head: HT[0] }, { label: HT[1], key: HT[2] }, { label: HT[3], key: HT[4] }, { head: HT[5] }, { label: HT[6], key: HT[7] }, { label: HT[8], key: HT[9] }];
  const sheet = U.keysSheet(null);
  golden('editor_ui_keys', G.sigOf(sheet, L));
  t.ok(sheet.querySelectorAll('.edKeysSec').length === 3 && sheet.querySelector('.edKeysTop input.fld[type="search"][placeholder="Filter the keys"][spellcheck="false"]'), 'keys sheet: sections and its filter');
  const fl = sheet.querySelector('input'); fl.value = 'move'; fl.oninput();
  t.ok(sheet.querySelectorAll('.edKeysSec:not([hidden])').length === 1, 'keys sheet: the filter still works');
  H.inert(t, 'keys sheet', sheet, HT.slice(0, 9));
  U.closeMenus(); sheet.remove();

  // ---- answers offered under a field ----
  const holder = d.createElement('div'); d.body.appendChild(holder);
  const inp = d.createElement('input'); holder.appendChild(inp);
  const dl = U.offer(inp, ['alpha', 'beta', 'alpha', ...HT]);
  golden('editor_ui_offer', G.sigOf(dl, L));
  t.ok(dl.querySelectorAll('option').length === 2 + HT.length && dl.querySelector('option').getAttribute('value') === 'alpha', 'offer: options by value, duplicates once');
  t.ok([...dl.querySelectorAll('option')].every((o, i) => o.getAttribute('value') === ['alpha', 'beta', ...HT][i]), 'offer: each value whole, as an attribute');
  H.inert(t, 'offer', dl);
  U.offer(inp, ['gamma']);
  t.ok(dl.querySelectorAll('option').length === 1 && dl.querySelector('option').value === 'gamma', 'offer again replaces the list');
  holder.remove();

  // ---- a pane popped out into a window ----
  const dk = d.getElementById('edDock');
  const pane = d.createElement('div'); pane.id = 'edObjects'; pane.className = 'edPane';
  pane.innerHTML = '<div class="edHead"><b></b></div>';
  pane.querySelector('b').textContent = HT[0];
  dk.insertBefore(pane, dk.firstChild);
  U.popPane(pane, true);
  const win = d.getElementById('edPop_edObjects');
  t.ok(win && win.querySelector('.oribody > #edObjects'), 'popped: the window holds the pane');
  const clone = win.cloneNode(true); clone.querySelector('.oribody').replaceChildren();
  golden('editor_ui_popout', G.sigOf(clone, L));
  H.inert(t, 'popped', clone, [HT[0]]);
  win.querySelector('[data-popback]').onclick();
  t.ok(!win.querySelector('#edObjects') && dk.contains(pane), 'popped: the button puts it back');
  pane.remove(); win.remove();

  // ---- the toolbar ----
  const tb = U.toolbar();
  golden('editor_ui_toolbar', G.sigOf(tb, L));
  t.ok(tb.querySelectorAll('button.btn.sm.edTb[data-tb]').length === 17, 'toolbar: its 17 buttons');
  t.ok(tb.querySelector('.edTbGrip') && tb.querySelectorAll('.grp').length === 4 && tb.querySelectorAll('.sepv').length === 3, 'toolbar: grip, groups, separators');
  const seen = [];
  U.tbAction = (a) => seen.push(a);
  tb.querySelector('[data-tb="record"]').click();
  t.ok(seen[0] === 'record', 'toolbar: a button reports its action');
  U.state().tb = { pos: 'bottom', vert: true, words: false }; U.applyToolbar();
  golden('editor_ui_toolbar_state', G.sigOf(tb, L));

  // ---- the preview card (hover and selected) ----
  const full = { tag: 'WEAP', id: HT[0], name: HT[1], model: HT[2], placed: 3, defined: [HT[3], 'Mod.esp'], edited: true };
  const bare = { tag: 'XXXX', id: 'bare_one' };
  const zero = { tag: 'NPC_', id: 'npc_one', name: '', placed: 0, defined: [] };
  const box = d.getElementById('edPrev');
  U.selectedPreview(full);
  golden('editor_ui_prev_full', G.sigOf(box, L));
  t.ok(box.querySelector('.edPrevCard canvas.edPrevCv[width="96"][height="96"]') && box.querySelector('.edPrevBtns [data-pv="open"]') && !box.hidden, 'selected preview: card and buttons');
  H.inert(t, 'selected preview', box, [HT[0], HT[1], HT[2], HT[3]]);
  t.ok(box.querySelector('canvas').getAttribute('title') === HT[2], 'preview: the model as the canvas title, whole');
  t.ok(box.querySelector('.edWrap[title]').getAttribute('title') === HT[3] + ' > Mod.esp', 'preview: the defining plugins as a title, whole');
  U.selectedPreview(bare);
  golden('editor_ui_prev_bare', G.sigOf(box, L));
  U.selectedPreview(zero);
  golden('editor_ui_prev_zero', G.sigOf(box, L));
  t.ok(/placed 0×/.test(box.textContent), 'preview: placed 0 is shown');
  // The placed count is the object table's number; whatever it holds is text.
  for (const h of H.HOSTILE) {
    U.selectedPreview({ tag: 'NPC_', id: 'npc_odd', placed: h.text, defined: [] });
    H.inert(t, 'preview placed count, ' + h.id, box, ['placed ' + h.text + '×']);
  }
  const texture = { tag: 'LTEX', id: 'tx', model: 'textures\\a.dds', edited: false };
  U.selectedPreview(texture);
  golden('editor_ui_prev_texture', G.sigOf(box, L));
  const opened = []; w.WgEditor.placeAt = (r) => opened.push(r.id);
  box.querySelector('[data-pv="place"]').click();
  t.ok(opened[0] === 'tx', 'selected preview: Place is wired');
  box.querySelector('[data-pv="x"]').click();
  t.ok(box.hidden && box.children.length === 0, 'selected preview: closed, emptied');

  // The hover card: the same card, and the hint under it.
  const tr = d.createElement('tr'); tr.matches = () => true; d.body.appendChild(tr);
  U.hoverPreview(tr, full);
  await p.wait(520);
  let hv = d.getElementById('edHover');
  t.ok(!!hv, 'hover: the card came up');
  if (hv) {
    golden('editor_ui_hover_full', G.sigOf(hv, L));
    t.ok(hv.querySelector('canvas[width="140"][height="140"]') && hv.querySelector('.hint'), 'hover: card 140 and a hint');
    H.inert(t, 'hover card', hv, [HT[0], HT[1], HT[2]]);
    U.hideHover();
    U.hoverPreview(tr, bare);
    await p.wait(520);
    hv = d.getElementById('edHover');
    if (hv) golden('editor_ui_hover_bare', G.sigOf(hv, L)); else t.fail('hover: bare card did not come up');
    U.hideHover();
  }
  tr.remove();

  // ---- the drag thumbnail ----
  U._thumbs.set('meshes\\with.nif', 'data:image/png;base64,AAAA');
  U.dragStart({ tag: 'STAT', id: HT[0], model: 'with.nif' });
  const img = d.getElementById('edDragImg');
  golden('editor_ui_drag_url', G.sigOf(img, L));
  t.ok(img.querySelector('img[src="data:image/png;base64,AAAA"][alt=""]') && img.classList.contains('live'), 'drag: a thumbnail when there is one');
  H.inert(t, 'drag thumbnail', img, [HT[0]]);
  U.dragStart({ tag: 'STAT', id: HT[1], model: 'without.nif' });
  golden('editor_ui_drag_none', G.sigOf(img, L));
  t.ok(img.querySelector('.ph') && !img.querySelector('img'), 'drag: a placeholder when there is none');
  H.inert(t, 'drag placeholder', img, [HT[1]]);
  U._thumbs.set('meshes\\blob.nif', 'blob:null/1234-abcd');
  U.dragStart({ tag: 'STAT', id: 'b', model: 'blob.nif' });
  t.ok(img.querySelector('img[src="blob:null/1234-abcd"]'), 'drag: a blob URL is shown');
  U.dragStart({ tag: 'STAT', id: 'dd', model: 'd.nif' });
  U._thumbs.set('meshes\\d.nif', 'data:image/jpeg;base64,/9j/AA==');
  U.dragStart({ tag: 'STAT', id: 'dd', model: 'd.nif' });
  t.ok(img.querySelector('img[src="data:image/jpeg;base64,/9j/AA=="]'), 'drag: a data:image URL is shown');
  // A url is a value whatever it holds; one that is a script URL is no picture (the placeholder).
  for (const h of H.HOSTILE) {
    U._thumbs.set('meshes\\odd.nif', h.text);
    U.dragStart({ tag: 'STAT', id: 'odd', model: 'odd.nif' });
    H.inert(t, 'drag thumbnail url, ' + h.id, img);
    const pic = img.querySelector('img');
    t.ok(h.id === 'url' ? !pic && !!img.querySelector('.ph') : !!pic && pic.getAttribute('src') === h.text, 'drag: the url as a value, ' + h.id);
  }

  // ---- the placing banner ----
  w.CELL = 8192;
  const mk = () => d.getElementById('edDropAt');
  U._dragRec = { id: HT[0] };
  U.dropMarker({ clientX: 10, clientY: 20 }, null);
  golden('editor_ui_drop_nowhere', G.sigOf(mk(), L));
  U.dropMarker({ clientX: 10, clientY: 20 }, { world: [8300.4, -100.6, 5] });
  golden('editor_ui_drop_at', G.sigOf(mk(), L));
  t.ok(mk().querySelector('.t b') && /at 8300, -101/.test(mk().textContent) && /cell 1, -1/.test(mk().textContent), 'banner: where, and the cell');
  H.inert(t, 'banner', mk(), [HT[0]]);
  U._dragRec = null;
  U.dropMarker({ clientX: 1, clientY: 2 }, { world: [0, 0, 0] });
  golden('editor_ui_drop_norec', G.sigOf(mk(), L));
  U.dropMarker(null);
  t.ok(mk().hidden, 'banner: hidden when the drag ends');

  // ---- the column's panes popped out are never lost ----
  // Both panes out leaves the column showing nothing (`allOut`); a window docked into it, hidden, or
  // saved there by an older layout was gone with no way to click it back.
  const lost = d.getElementById('edDock');
  for (const id of ['edObjects', 'edCells']) {
    const pn = d.createElement('div'); pn.id = id; pn.className = 'edPane';
    pn.innerHTML = '<div class="edHead"><b>' + id + '</b></div>';
    lost.insertBefore(pn, lost.querySelector('.edHSplit'));
  }
  const inCol = () => lost.querySelectorAll(':scope > .edPane').length;
  const out = () => [...d.querySelectorAll('.edPopout')];
  U.state().panels = {};
  U.popPane(d.getElementById('edObjects'), true);
  U.popPane(d.getElementById('edCells'), true);
  t.ok(inCol() === 0 && lost.classList.contains('allOut') && out().length === 2, 'lost: both panes out, the column shows nothing');
  const wObj = d.getElementById('edPop_edObjects');
  // Docking a popped-out pane "under the Object Window" is refused: the window floats, in view.
  U.place(wObj, 'left');
  t.ok(!lost.contains(wObj) && U.state().panels.edPop_edObjects.dock === 'float' && !wObj.hidden, 'lost: a popped pane\'s window does not dock into its own column');
  U.dockMenu(wObj, wObj);
  const dockItem = [...d.querySelectorAll('.edFly .edFlyItem, .edFly [role="menuitemradio"], .edFly > *')].find((n) => /Docked under the Object Window/.test(n.textContent));
  t.ok(dockItem && (dockItem.disabled || dockItem.getAttribute('aria-disabled') === 'true' || /off|disabled/.test(dockItem.className)), 'lost: the dock menu does not offer it for a popped pane');
  U.closeMenus();
  // A layout saved with one in the column is healed when the window is made again.
  const wCells = d.getElementById('edPop_edCells');
  U.popPane(d.getElementById('edCells'), false); wCells.remove();
  U.state().panels.edPop_edCells = { dock: 'left' };
  U.popPane(d.getElementById('edCells'), true);
  t.ok(!lost.contains(d.getElementById('edPop_edCells')), 'lost: a saved "left" for a popped pane floats');
  // A window that is hidden or inside the column is found and its pane put back.
  d.getElementById('edPop_edCells').hidden = true;
  lost.appendChild(wObj);
  U.healPanes();
  t.ok(inCol() === 2 && !lost.classList.contains('allOut'), 'lost: healPanes puts the panes back in the column');
  // Close every panel: the popped panes go home, not away. Put the panels back: the same, and forgotten.
  U.popPane(d.getElementById('edObjects'), true);
  U.viewItems().find((i) => i.label === 'Close every panel').act();
  t.ok(inCol() === 2 && !lost.classList.contains('allOut'), 'lost: "Close every panel" puts the popped panes back in the column');
  U.popPane(d.getElementById('edCells'), true); U.popPane(d.getElementById('edObjects'), true);
  U.resetLayout();
  t.ok(inCol() === 2 && U.state().popped === undefined && !lost.classList.contains('allOut'), 'lost: "Put the panels back" brings the panes home and forgets they were out');
};
