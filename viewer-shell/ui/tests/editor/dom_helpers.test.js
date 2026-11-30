/* The DOM helpers (src/04_dom.js, DOM API slice 1, DOM-API-PLAN.md): nothing in them reads a
   string as HTML. The ten hostile strings (golden/hostile.js) as text and as attribute values make
   no element and are shown whole; the ways a string could become code throw; the properties,
   booleans and SVG behave; wgSet swaps once; and each shape the page writes most as a string
   (rows with data-* and a title, a hint, a <select>'s options, text with newlines, an SVG) is the
   same DOM as the string it replaces (golden/golden.js, layout). */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const { w, d } = page({});
  const { wgEl, wgSet, wgLines, wgHint, wgOptions } = w;
  t.ok(typeof wgEl === 'function' && typeof wgSet === 'function' && typeof wgLines === 'function' && typeof wgHint === 'function' && typeof wgOptions === 'function', 'the harness loads the helpers for every page');
  const box = () => { const e = d.createElement('div'); d.body.appendChild(e); return e; };
  // The page's escHtml (03_core.js), for the strings the helpers replace.
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const html = (s) => { const e = box(); e.innerHTML = s; return e; };
  const same = (label, oldString, built) => { const x = G.diff(G.sigOf(html(oldString), { layout: true }), G.sigOf(built, { layout: true })); t.ok(x === null, label + ': ' + x); };

  // Hostile strings: as a child, as an attribute value, as a title and a data-* value.
  for (const h of H.HOSTILE) {
    const b = box();
    wgSet(b, wgEl('div', { class: 'row', title: h.text, 'data-id': h.text, 'aria-label': h.text }, wgEl('span', null, h.text), ' ', h.text));
    H.inert(t, 'hostile ' + h.id, b, [h.text]);
    const r = b.firstChild;
    t.ok(r.getAttribute('title') === h.text && r.dataset.id === h.text && r.firstChild.textContent === h.text, 'hostile ' + h.id + ': kept whole as a value and as text');
    t.ok(r.attributes.length === 4, 'hostile ' + h.id + ': no attribute made from it');
  }
  // A string child is text, never parsed: the same through wgLines and wgHint.
  for (const h of H.HOSTILE) {
    const b = box(); wgHint(b, h.text, 'edBad');
    H.inert(t, 'hint ' + h.id, b, [h.text]);
    const c = box(); wgSet(c, wgLines(h.text));
    H.inert(t, 'lines ' + h.id, c, [h.text]);
    const s = d.createElement('select'); d.body.appendChild(s); wgOptions(s, [h.text], [{ value: h.text, label: h.text }]);
    H.inert(t, 'options ' + h.id, s, [h.text]);
    // A value given is the string; an option without one reads its text, whitespace collapsed (as <option>name</option> did).
    t.ok(s.options.length === 2 && s.options[0].value === h.text && s.options[1].value === h.text.replace(/\s+/g, ' ').trim(), 'options ' + h.id + ': the value is the string');
  }

  // What would make code throws, whatever the case or the spaces in front.
  const throws = (label, f) => { let e = null; try { f(); } catch (x) { e = x; } t.ok(e && /wgEl/.test(e.message), label + ' should throw'); };
  throws('onclick', () => wgEl('div', { onclick: 'x()' }));
  throws('onerror', () => wgEl('img', { onerror: '1' }));
  throws('ONLOAD', () => wgEl('img', { ONLOAD: '1' }));
  throws('innerHTML', () => wgEl('div', { innerHTML: '<b>x</b>' }));
  throws('outerHTML', () => wgEl('div', { outerHTML: '<b>x</b>' }));
  throws('srcdoc', () => wgEl('iframe', { srcdoc: '<b>x</b>' }));
  throws('a javascript: href', () => wgEl('a', { href: 'javascript:alert(1)' }));
  throws('a javascript: href behind spaces and a tab', () => wgEl('a', { href: ' \tJaVaScRiPt:alert(1)' }));
  throws('a data:text/html src', () => wgEl('img', { src: 'data:text/html,<b>x</b>' }));
  throws('a script URL in action', () => wgEl('form', { action: 'javascript:x' }));
  throws('a script URL in formaction', () => wgEl('button', { formaction: 'javascript:x' }));
  t.ok(wgEl('a', { href: 'https://www.nexusmods.com/morrowind/mods/52111' }).getAttribute('href') === 'https://www.nexusmods.com/morrowind/mods/52111', 'an ordinary link is kept');
  t.ok(wgEl('img', { src: 'data:image/png;base64,AAAA' }).getAttribute('src') === 'data:image/png;base64,AAAA', 'a data: picture is kept');

  // Attributes, booleans, properties.
  const e = wgEl('input', { type: 'checkbox', checked: true, disabled: true, hidden: false, title: '', 'data-k': 0, id: null });
  t.ok(e.checked === true && e.hasAttribute('disabled') && e.getAttribute('disabled') === '' && !e.hasAttribute('hidden'), 'checked a property, disabled an empty attribute, false left off');
  t.ok(e.getAttribute('title') === '' && e.getAttribute('data-k') === '0' && !e.hasAttribute('id'), "'' kept as a value, 0 as text, null left off");
  t.ok(wgEl('b', { 'data-x': true }).getAttribute('data-x') === '', 'true is an empty attribute');
  const inp = wgEl('input', { value: 'a"b' });
  t.ok(inp.value === 'a"b', 'value is the property');
  const s2 = d.createElement('select'); d.body.appendChild(s2);
  wgSet(s2, wgEl('option', { value: 'a' }, 'A'), wgEl('option', { value: 'b', selected: true }, 'B'));
  t.ok(s2.value === 'b', 'selected');
  t.ok(wgEl('div', { style: 'color: red; margin: 0' }).style.color === 'red', 'style is the CSS text');
  // Children: arrays flattened, null/undefined/booleans nothing, numbers text, a props-less call.
  const kids = wgEl('p', [['a', null, false, 1], undefined, true, wgEl('i', null, 'x')], 'z');
  t.ok(kids.textContent === 'a1xz' && kids.childNodes.length === 4, 'arrays flattened, nothing for null and booleans: ' + kids.innerHTML);
  t.ok(wgEl('b', 'only text').textContent === 'only text' && wgEl('b', wgEl('i')).firstChild.tagName === 'I', 'a string or a node in place of props is a child');

  // SVG: its namespace, an attribute's case kept.
  const svg = wgEl('svg:svg', { viewBox: '0 0 2 2' }, wgEl('svg:path', { d: 'M0 0L2 2' }));
  t.ok(svg.namespaceURI === 'http://www.w3.org/2000/svg' && svg.firstChild.namespaceURI === 'http://www.w3.org/2000/svg' && svg.getAttribute('viewBox') === '0 0 2 2', 'SVG in its namespace, viewBox as written');

  // wgSet: what was there goes, in one swap.
  const sw = box(); sw.append('old', wgEl('b', null, 'old'));
  const seen = [];
  const mo = new w.MutationObserver((recs) => seen.push(...recs));
  mo.observe(sw, { childList: true });
  wgSet(sw, ['a', 'b', 'c'].map((x) => wgEl('i', null, x)));
  await new Promise((r) => setTimeout(r, 0));
  mo.disconnect();
  t.ok(sw.textContent === 'abc' && seen.length === 1, 'replaced in one change of the list: ' + seen.length);

  // Each shape is the DOM of the string it replaces.
  const rows = [{ label: 'Iron <sword>', title: 'a "title"' }, { label: "O'Brien's & co", title: '' }];
  same('rows with data-* and a title',
    rows.map((r, i) => '<div class="it" data-i="' + i + '" title="' + esc(r.title || '') + '"><span class="k">' + esc(r.label) + '</span></div>').join(''),
    wgSet(box(), rows.map((r, i) => wgEl('div', { class: 'it', 'data-i': i, title: r.title || '' }, wgEl('span', { class: 'k' }, r.label)))));
  same('a hint', '<div class="hint">' + esc('No <records> & none') + '</div>', wgHint(box(), 'No <records> & none'));
  same('a hint with a class', '<div class="hint edBad">' + esc('bad') + '</div>', wgHint(box(), 'bad', 'edBad'));
  const names = ['Morrowind.esm', 'a<b>.esp', "it's.omwaddon"];
  const sa = d.createElement('select'), sb = d.createElement('select'); d.body.append(sa, sb);
  sa.innerHTML = '<option value="">None</option>' + names.map((n) => '<option>' + esc(n) + '</option>').join('');
  wgOptions(sb, names, [{ value: '', label: 'None' }]);
  t.ok(G.diff(G.sigOf(sa), G.sigOf(sb)) === null, 'options: ' + G.diff(G.sigOf(sa), G.sigOf(sb)));
  same('text with newlines', esc('one <b>\ntwo & three\n').replace(/\n/g, '<br>'), wgSet(box(), wgLines('one <b>\ntwo & three\n')));
  same('an SVG', '<svg viewBox="0 0 2 2"><path d="M0 0L2 2"></path></svg>', wgSet(box(), wgEl('svg:svg', { viewBox: '0 0 2 2' }, wgEl('svg:path', { d: 'M0 0L2 2' }))));
};
