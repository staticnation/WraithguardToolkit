/* The Help page's document (src/62_wg_help.js `open`): the path line and the body the page builds from the block tree
   `toolscore::docs` answers (DOM API slices 43 and 44, DOM-API-PLAN.md D10). Slice 43 held `hb_doc` to the page the
   old HTML made; slice 44 reads the documents with comrak and the sample has grown (task lists, aligned columns, a
   list that starts at seven, a hard break, a bare address), so the golden files were made again, on the new
   builder. The fixture (`help_sample.json`) is made by the Rust reader and pinned by a Rust test, so it cannot drift
   from it. Every string a document can carry shown as text whatever it holds; links and images vetted; the links'
   wiring; the words the page takes for a column's alignment, a list's start and a task's box. Slice 45 added the
   extensions (alerts, footnotes, definition lists, marks, math, wiki links, multi-line quotes): the sample grew
   at its end, so `hb_doc` begins as it did, and `hb_ext2` holds the new kinds with hostile and malformed values. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'help_sample.json'), 'utf8'));

module.exports = async (t) => {
  const A = { doc: null, asked: [] };
  const { w, d } = page({
    modules: [...EDITOR, 'src/59_wg_loadorder.js', 'src/62_wg_help.js'],
    engine: (c, a) => { A.asked.push([c, a]); if (c === 'help_docs') return [{ name: 'QUICKSTART.md', title: 'Quick start', found: true }, { name: 'README.md', title: 'Read me', found: true }]; if (c === 'help_doc') return A.doc(a.name); return {}; },
  });
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
  const Hp = w.WgHelp, $ = (s) => d.querySelector(s);
  const ans = (name, blocks) => ({ name, title: name, path: 'C:\\Program Files\\Wraith\\' + name, blocks, headings: FX.headings });
  // under the sweep's taint every string the engine sends is changed, the tree's kind names too, so a link may not be made: nothing to click then
  const link = (text) => [...$('#hpMain').querySelectorAll('a')].find((a) => a.textContent.startsWith(text)) || { click() { } };
  Hp.build(); Hp.on = true; $('#wgHP').hidden = false;
  const open = async (blocks, name) => { A.doc = (n) => ans(n, blocks); await Hp.open(name || 'QUICKSTART.md'); await settle(); return $('#hpMain'); };

  golden('hb_doc', G.sigOf(await open(FX.blocks), L));
  t.ok($('#hpMain .src').textContent === 'C:\\Program Files\\Wraith\\QUICKSTART.md' && $('#quick-start').tagName === 'H1' && $('#section-two').tagName === 'H2', 'the path line, the headings with their ids');
  t.ok($('#hpMain ul ul ul li') && $('#hpMain ol li ul') && $('#hpMain blockquote ul') && $('#hpMain table thead th') && $('#hpMain pre code'), 'nested lists, a list in a quote, the table, the code');
  t.ok(!$('#hpMain a[href^="javascript"]') && !$('#hpMain img[src^="data"]'), 'the bad link and image of the document are text');
  // the extensions: task boxes, a list that starts at seven, aligned columns, a hard break, a bare address that is a link
  const boxes = [...$('#hpMain').querySelectorAll('li.task input[type=checkbox]')];
  t.ok(boxes.length === 2 && boxes[0].checked === true && boxes[1].checked === false && boxes.every((b) => b.disabled), 'task boxes: ticked, not ticked, and not to be changed');
  t.ok($('#hpMain ol[start="7"]'), 'a list that starts at seven');
  t.ok([...$('#hpMain').querySelectorAll('th')].map((c) => c.style.textAlign).join() === ',center,right' && [...$('#hpMain').querySelectorAll('td')].map((c) => c.style.textAlign).join() === ',center,right,,center,right', 'the columns\' alignment');
  t.ok($('#hpMain p br') && [...$('#hpMain').querySelectorAll('a')].some((a) => a.textContent.startsWith('https://example.org/bare')), 'a hard break; a bare address is a link');

  // the extensions of slice 45
  const text = (sel) => ($(sel) || { textContent: '' }).textContent;
  t.ok($('#hpMain .alert-note .alert-title') && text('#hpMain .alert-note .alert-title') === 'Note' && text('#hpMain .alert-warning .alert-title') === 'Mind the gap', 'alerts: a title of their own, or the kind\'s');
  t.ok($('#hpMain mark') && $('#hpMain sub') && $('#hpMain sup:not(.fnref)') && $('#hpMain p span.math') && !$('#hpMain ins'), 'marks, sub and superscript, math as its source');
  t.ok($('#hpMain dl') && $('#hpMain dl').querySelectorAll('dt').length === 2 && $('#hpMain dl').querySelectorAll('dd').length === 3, 'a definition list: two terms, three definitions');
  t.ok($('#hpMain a[href="#fn-1"]#fnref-1') && $('#hpMain a[href="#fn-2"]#fnref-2') && $('#hpMain a[href="#fn-1"]#fnref-1-2') && $('#hpMain section.footnotes li#fn-1 a.fnback[href="#fnref-1"]') && $('#hpMain section.footnotes li#fn-2'), 'footnotes: each reference, the one repeated, and the notes with their way back');
  t.ok($('#hpMain a[href="QUICKSTART.md"]') && $('#hpMain a[href="README.md#top"]') && $('#hpMain blockquote'), 'wiki links to documents; a quote over several lines');

  // wiring: the links of the body
  A.asked.length = 0; link('here').click(); await settle();
  t.ok(!A.asked.some((a) => a[0] === 'help_doc' || a[0] === 'help_open_link'), 'an anchor link only scrolls');
  A.asked.length = 0; link('QUICKSTART').click(); await settle();
  t.ok(A.asked.some((a) => a[0] === 'help_doc' && a[1].name === 'QUICKSTART.md'), 'a wiki link opens the document');
  await open(FX.blocks);
  A.asked.length = 0; link('other doc').click(); await settle();
  t.ok(A.asked.some((a) => a[0] === 'help_doc' && a[1].name === 'README.md'), 'a link to another document opens it');
  await open(FX.blocks);
  A.asked.length = 0; link('a link').click(); await settle();
  t.ok(A.asked.some((a) => a[0] === 'help_open_link' && a[1].url === 'https://example.org/a?b=1&c=2'), 'a web link goes to the browser, whole');

  // hostile: every string of every kind of block and inline
  const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;
  for (const h of H.HOSTILE) {
    const x = h.text;
    const inl = [x, { t: 'code', s: x }, { t: 'strong', c: [x] }, { t: 'em', c: [x] }, { t: 'del', c: [x] }, { t: 'a', href: '#' + x, c: [x] }, { t: 'img', src: 'img/a.png', alt: x }];
    const blocks = [{ t: 'h', level: 2, id: x, c: inl }, { t: 'p', c: inl }, { t: 'pre', s: x }, { t: 'quote', c: [{ t: 'p', c: [x] }] },
      { t: 'ul', c: [{ t: 'li', c: [x], n: [{ t: 'ol', c: [{ t: 'li', c: [x], n: [] }] }] }, { t: 'ul', c: [{ t: 'li', c: [x], n: [] }] }] },
      { t: 'table', head: [[x]], rows: [[[x]], [[{ t: 'strong', c: [x] }]]] }];
    const main = await open(blocks);
    H.inert(t, 'help document, ' + h.id, main, [x]);
    t.ok(main.querySelectorAll('[data-hostile]').length === 0 && main.querySelectorAll('script').length === 0, 'help document, ' + h.id + ': no element made');
  }
  golden('hb_doc_hostile', G.sigOf(await open([{ t: 'h', level: 2, id: X(0), c: [X(1), { t: 'a', href: '#x', c: [X(2)] }] }, { t: 'p', c: H.HOSTILE.map((h) => h.text) }, { t: 'ul', c: H.HOSTILE.map((h) => ({ t: 'li', c: [h.text], n: [] })) },
    { t: 'table', head: H.HOSTILE.map((h) => [h.text]), rows: [H.HOSTILE.map((h) => [h.text])] }, { t: 'pre', s: X(3) }]), L));

  // vetted again here: a link or image the tree should never carry
  const m = await open([{ t: 'p', c: [{ t: 'a', href: 'javascript:alert(1)', c: ['js'] }, ' ', { t: 'a', href: ' JaVaScRiPt:alert(1)', c: ['js2'] }, ' ', { t: 'a', href: 'data:text/html,<b>', c: ['data'] }, ' ', { t: 'a', href: 'vbscript:x', c: ['vb'] }, ' ',
    { t: 'a', href: 'https://ok.org/', c: ['ok'] }, ' ', { t: 'a', href: 'mailto:a@b.c', c: ['mail'] }, ' ', { t: 'a', href: 'OTHER.md#a', c: ['rel'] }, ' ',
    { t: 'img', src: 'javascript:alert(1)', alt: 'bad image' }, { t: 'img', src: 'img/a.png', alt: 'good image' }] }]);
  golden('hb_links_vetted', G.sigOf(m, L));
  t.ok(m.querySelectorAll('a').length === 3 && m.textContent.includes('js') && m.textContent.includes('bad image'), 'three links kept; the others and the bad image are their words');
  // and what the page makes of a tree that is not one
  const odd = await open([{ t: 'script', c: ['x'] }, { t: 'h', level: 0, id: 'a', c: ['zero'] }, { t: 'h', level: 9, id: 'b', c: ['nine'] }, { t: 'h', level: 'x', id: 'c', c: ['nan'] }, { t: 'p', c: [{ t: 'iframe', src: 'x' }, 42, null, ['nested']] }, 'loose', null, { t: 'ul', c: [{ t: 'script' }, { t: 'li', c: ['ok'] }] }, { t: 'table', head: [], rows: [] }]);
  golden('hb_odd', G.sigOf(odd, L));
  t.ok(!odd.querySelector('script, iframe') && odd.querySelector('h1,h2,h3,h4,h5,h6'), 'a tree with kinds the page does not know: skipped, never made into elements');

  // the new fields, hostile: only left, center and right align a column; a start is a number; a box is true or false
  const ext = await open([
    { t: 'table', align: ['left', 'center', 'right', 'justify', 'left;color:red', '__proto__', 7, null, { x: 1 }], head: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((x) => [x]), rows: [['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((x) => [x])] },
    { t: 'table', align: 'center', head: [['x']], rows: [] },
    { t: 'ol', start: 7, c: [{ t: 'li', c: ['seven'], n: [] }] }, { t: 'ol', start: '9', c: [{ t: 'li', c: ['nine'], n: [] }] }, { t: 'ol', start: '" onclick="1', c: [{ t: 'li', c: ['bad'], n: [] }] },
    { t: 'ol', start: -3, c: [{ t: 'li', c: ['negative'], n: [] }] }, { t: 'ol', start: 1, c: [{ t: 'li', c: ['one'], n: [] }] }, { t: 'ul', start: 4, c: [{ t: 'li', c: ['bullets have no start'], n: [] }] },
    { t: 'ul', c: [{ t: 'li', c: ['t'], n: [], check: true }, { t: 'li', c: ['f'], n: [], check: false }, { t: 'li', c: ['s'], n: [], check: 'true' }, { t: 'li', c: ['n'], n: [], check: null }] },
    { t: 'p', c: ['a', { t: 'br' }, 'b', { t: 'br', c: ['ignored'] }, 'c'] }]);
  golden('hb_ext', G.sigOf(ext, L));
  const tb = ext.querySelector('table'); // (under the sweep's taint the tree's kind names are changed, so there may be no table)
  const th = tb ? [...tb.querySelectorAll('th')].map((c) => c.style.textAlign) : [];
  t.ok(tb ? JSON.stringify(th) === JSON.stringify(['left', 'center', 'right', '', '', '', '', '', '']) && String(tb.querySelector('th').getAttribute('style')).indexOf('color') < 0 : false, 'a column\'s alignment is one of three words: ' + JSON.stringify(th));
  const starts = [...ext.querySelectorAll('ol')].map((o) => o.getAttribute('start'));
  t.ok(JSON.stringify(starts) === JSON.stringify(['7', '9', null, '0', null]) || JSON.stringify(starts) === JSON.stringify(['7', '9', null, null, null]), 'a start is a number, not below nothing: ' + JSON.stringify(starts));
  t.ok(!ext.querySelector('[onclick]') && !ext.querySelector('ul[start]'), 'nothing hostile became an attribute');
  t.ok([...ext.querySelectorAll('li.task input')].map((b) => b.checked).join() === 'true,false', 'only a true or a false makes a box');

  // the kinds of slice 45, hostile and malformed: an alert kind is one of five words, a footnote a number, math only its source
  const Y = (i) => H.HOSTILE[i % H.HOSTILE.length].text;
  const ext2 = await open([
    ...['note', 'tip', 'important', 'warning', 'caution', 'nonsense', '__proto__', 'constructor', 7, null].map((k, i) => ({ t: 'alert', kind: k, title: i % 2 ? Y(i) : null, c: [{ t: 'p', c: [Y(i + 1)] }] })),
    { t: 'alert', kind: 'tip', title: '', c: null }, { t: 'alert', kind: 'tip', title: 7, c: [] },
    { t: 'dl', c: [{ term: [Y(0), { t: 'mark', c: [Y(1)] }], details: [[{ t: 'p', c: [Y(2)] }], [{ t: 'p', c: [Y(3)] }]] }, { term: [], details: [[{ t: 'p', c: ['no term'] }]] }, null, 'loose', { term: 'not a list', details: 'nor this' }, { term: [Y(4)] }] },
    { t: 'dl', c: 'not a list' }, { t: 'dl' },
    { t: 'math', s: Y(5) }, { t: 'ins', c: [Y(7)] },
    { t: 'p', c: [{ t: 'mark', c: [Y(6)] }, { t: 'ins', c: [Y(7)] }, { t: 'sup', c: [Y(8)] }, { t: 'sub', c: [Y(9)] }, { t: 'math', s: Y(0) }, { t: 'math', s: Y(1), display: true }, { t: 'math' }, { t: 'math', s: 42 },
      { t: 'fnref', n: 1 }, { t: 'fnref', n: 1 }, { t: 'fnref', n: '2' }, { t: 'fnref', n: 0 }, { t: 'fnref', n: -3 }, { t: 'fnref', n: 1.4 }, { t: 'fnref', n: 'x' }, { t: 'fnref', n: Y(3) }, { t: 'fnref' }, { t: 'fnref', n: 99999 }, { t: 'fnref', n: Infinity }] },
    { t: 'footnotes', c: [{ n: 1, c: [{ t: 'p', c: [Y(4)] }] }, { n: '2', c: [{ t: 'p', c: [Y(5)] }] }, { n: 0, c: [] }, { n: -1, c: [] }, { n: 'x', c: [] }, { n: Y(6), c: [] }, { n: 99999, c: [] }, null, 'loose', { c: [] }, { n: 3 }] },
    { t: 'footnotes' }, { t: 'footnotes', c: 'not a list' }]);
  golden('hb_ext2', G.sigOf(ext2, L));
  H.inert(t, 'help extensions', ext2, [Y(1), Y(2), Y(3), Y(4), Y(5), Y(6), Y(8), Y(9)]);
  t.ok(ext2.querySelectorAll('[data-hostile]').length === 0 && ext2.querySelectorAll('script, iframe, img[onerror]').length === 0, 'help extensions: no element made');
  const kindsMade = [...ext2.querySelectorAll('.alert')].map((a) => a.className);
  t.ok(kindsMade.length === 12 && kindsMade.every((c) => /^alert alert-(note|tip|important|warning|caution)$/.test(c)), 'an alert kind is one of five words: ' + kindsMade.join(' | '));
  const fnIds = [...ext2.querySelectorAll('section.footnotes li')].map((l) => l.id);
  t.ok(JSON.stringify(fnIds) === JSON.stringify(['fn-1', 'fn-2', 'fn-99999']) || fnIds.length <= 3 && fnIds.every((i) => /^fn-[0-9]+$/.test(i)), 'a note is a number: ' + fnIds.join());
  const refIds = [...ext2.querySelectorAll('sup.fnref a')].map((a) => a.id);
  t.ok(refIds.every((i) => /^fnref-[0-9]+(-[0-9]+)?$/.test(i)) && new Set(refIds).size === refIds.length, 'a reference is a number and its id is its own: ' + refIds.join());
  t.ok(ext2.querySelectorAll('span.math').length === 4 && !ext2.querySelector('ins, div.math, .display'), 'math is a span of its source and nothing more; a block of it or an insert is not a kind');
};
