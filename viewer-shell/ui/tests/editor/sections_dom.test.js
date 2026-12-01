/* The folding sections and the field bar (src/51_wg_editor_ui.js: `sectionsEl`, `sectionBar`): the open
   state (the first three, the edited ones, a kept state wins), the marks, kids as a node or none; hostile
   titles and keys shown as text; the wiring (fold state kept, open all, fold all, the filter). The string
   builders they once sat beside (and the oracle of Pattern 7) went with slice C2 of DOM-API-PLAN.md. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const p = page({ modules: EDITOR, links: {}, engine: () => ({}), answer: () => ({}) });
  const { w, d } = p;
  const U = w.WgUI;
  const hostile = H.HOSTILE.map((h) => h.text);
  const nodesOf = (n) => { const b = d.createElement('div'); w.wgSet(b, n); return b; };
  const clear = () => { const st = U.state().sections; for (const k of Object.keys(st)) delete st[k]; return st; };
  const bar = nodesOf(U.sectionBar());
  t.ok(bar.querySelectorAll('.edSecBar > input#edFieldFilter.fld').length === 1 && bar.querySelectorAll('button[data-secall]').length === 2, 'the bar');
  const groups = (f) => [
    { key: 'a', title: 'Alpha', n: 3, edited: false }, { key: 'b', title: 'Beta', n: 0, edited: true }, { key: 'c', title: 'Gamma' },
    { key: 'd', title: 'Delta', n: 1, edited: true }, { key: 'e', title: 'Eps', n: null }, { key: 'f', title: 'Zeta', n: 9 },
  ].map((g) => f(g));
  clear();
  const mk = (gs) => nodesOf(U.sectionsEl('REC', gs.map((g) => Object.assign({ kids: [w.wgEl('p', { class: 'x' }, g.key), w.wgEl('table', null, w.wgEl('tbody', null, w.wgEl('tr', null, w.wgEl('td', null, 'c'))))] }, g))));
  const box = mk(groups((g) => g));
  t.ok(box.querySelectorAll('details').length === 6 && box.querySelector('details > summary + p.x + table'), 'a group per entry, summary first, then its kids');
  t.ok(box.querySelectorAll('details[open]').length === 4 && box.querySelectorAll('details.edited').length === 2 && box.querySelectorAll('summary .edDot').length === 2, 'the first three open, the edited ones open and marked');
  // A kept state overrides the default, either way.
  const st = clear(); st['REC:a'] = false; st['REC:f'] = true;
  const kept = mk(groups((g) => g));
  t.ok(!kept.querySelector('[data-sec="REC:a"]').open && kept.querySelector('[data-sec="REC:f"]').open, 'the state kept wins');
  // A single node as kids, and none.
  const one = w.wgEl('div', { class: 'y' }, 'one');
  const [s1] = U.sectionsEl('Z', [{ key: 'k', title: 'T', kids: one }]);
  t.ok(s1.lastChild === one && s1.firstChild.localName === 'summary' && s1.childNodes.length === 2, 'a node as kids');
  t.ok(U.sectionsEl('Z', [{ key: 'k', title: 'T' }])[0].childNodes.length === 1, 'no kids');
  // Hostile titles, keys and counts: text and attribute values only.
  clear();
  const hg = hostile.map((x, i) => ({ key: x, title: x, n: i % 2 ? x : i, edited: i % 3 === 0 }));
  const hb = d.createElement('div'); w.wgSet(hb, U.sectionBar(), U.sectionsEl('H', hg.map((g) => Object.assign({ kids: w.wgEl('i', null, g.title) }, g))));
  H.inert(t, 'sections', hb, hostile.map((x) => x.trim()).filter((x) => !/\n/.test(x)));
  t.ok([...hb.querySelectorAll('details')].every((e, i) => e.dataset.sec === 'H:' + hostile[i]), 'keys held whole in data-sec');
  // The wiring.
  const st2 = clear();
  const body = d.createElement('div'); d.body.appendChild(body);
  w.wgSet(body, U.sectionBar(), U.sectionsEl('W', [
    { key: 'a', title: 'A', kids: w.wgEl('table', null, w.wgEl('tbody', null, w.wgEl('tr', null, w.wgEl('td', null, 'apple')), w.wgEl('tr', null, w.wgEl('td', null, 'pear')))) },
    { key: 'b', title: 'B', kids: w.wgEl('table', null, w.wgEl('tbody', null, w.wgEl('tr', null, w.wgEl('td', null, 'plum'), w.wgEl('input', { value: 'quince' })))) },
    { key: 'c', title: 'C', kids: w.wgEl('p', null, 'x') }, { key: 'd', title: 'D', kids: w.wgEl('p', null, 'y') }]));
  U.wireSections(body); U.wireSectionBar(body);
  const ds = [...body.querySelectorAll('details.edSec')];
  t.ok(ds.map((e) => e.open).join() === 'true,true,true,false', 'three open of four');
  body.querySelector('[data-secall="0"]').onclick(); t.ok(ds.every((e) => !e.open), 'fold all');
  body.querySelector('[data-secall="1"]').onclick(); t.ok(ds.every((e) => e.open), 'open all');
  ds[0].open = false; ds[0].dispatchEvent(new w.Event('toggle')); t.ok(st2['W:a'] === false, 'a fold is kept: ' + JSON.stringify(st2));
  const f = body.querySelector('#edFieldFilter');
  f.value = 'quince'; f.oninput();
  const hidden = [...body.querySelectorAll('tr.edFiltered')].map((r) => r.textContent);
  t.ok(hidden.join('|') === 'apple|pear' && ds[0].classList.contains('edFiltered') && !ds[1].classList.contains('edFiltered') && ds[1].open, 'the filter reads cells and fields: ' + hidden);
  f.value = ''; f.oninput(); t.ok(!body.querySelector('.edFiltered'), 'cleared');
  body.remove();
};
