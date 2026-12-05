/* The Help page's document (src/62_wg_help.js `open`): the path line and the body, kept as a golden file made on the
   string-built code (DOM API slice 43, DOM-API-PLAN.md D10): the same document, as the HTML the Python renderer
   wrote then, and as the block tree `toolscore::docs` answers now, builds the same page. The fixture
   (`help_sample.json`) is made by the Rust renderer and pinned by a Rust test, so it cannot drift from it. Every
   string a document can carry shown as text whatever it holds; links and images vetted; the links' wiring. */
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
  const ans = (name, blocks) => ({ name, title: name, path: 'C:\\Program Files\\Wraith\\' + name, body: FX.body, blocks, headings: FX.headings });
  // under the sweep's taint every string the engine sends is changed, the tree's kind names too, so a link may not be made: nothing to click then
  const link = (text) => [...$('#hpMain').querySelectorAll('a')].find((a) => a.textContent.startsWith(text)) || { click() { } };
  Hp.build(); Hp.on = true; $('#wgHP').hidden = false;
  const open = async (blocks, name) => { A.doc = (n) => ans(n, blocks); await Hp.open(name || 'QUICKSTART.md'); await settle(); return $('#hpMain'); };

  golden('hb_doc', G.sigOf(await open(FX.blocks), L));
  t.ok($('#hpMain .src').textContent === 'C:\\Program Files\\Wraith\\QUICKSTART.md' && $('#quick-start').tagName === 'H1' && $('#section-two').tagName === 'H2', 'the path line, the headings with their ids');
  t.ok($('#hpMain ul ul ul li') && $('#hpMain ol li ul') && $('#hpMain blockquote ul') && $('#hpMain table thead th') && $('#hpMain pre code'), 'nested lists, a list in a quote, the table, the code');
  t.ok(!$('#hpMain a[href^="javascript"]') && !$('#hpMain img[src^="data"]'), 'the bad link and image of the document are text');

  // wiring: the links of the body
  A.asked.length = 0; link('here').click(); await settle();
  t.ok(!A.asked.some((a) => a[0] === 'help_doc' || a[0] === 'help_open_link'), 'an anchor link only scrolls');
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
};
