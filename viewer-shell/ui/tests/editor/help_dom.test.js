/* The Help page (src/62_wg_help.js): the documents and contents list beside the document (`drawSide`) and the error
   line in place of a document (`open`), kept as golden files made on the string-built code (DOM API slice 41,
   DOM-API-PLAN.md); every document name, title, heading and anchor the engine sends, and an error, shown as text
   whatever it holds; the wiring of the links. The document's own body is left out on purpose: it is the engine's
   rendering of a markdown file (`toolscore::docs`: everything escaped, raw HTML not passed through, links vetted),
   written as markup by design, which is decision D10 in the plan; no test here runs that line, so the sweep's taint
   does not reach it. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const A = { fail: 'the document could not be read', asked: [] };
  const { w, d } = page({
    modules: [...EDITOR, 'src/59_wg_loadorder.js', 'src/62_wg_help.js'],
    engine: (c, a) => { A.asked.push([c, a]); if (c === 'help_doc') throw new Error(A.fail); return {}; },
  });
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
  const Hp = w.WgHelp, $ = (s) => d.querySelector(s);
  const heads = (n) => Array.from({ length: n }, (_, i) => [i % 3 === 0 ? 3 : 2, 'Section ' + i, 'sec-' + i]);
  const DOCS = [{ name: 'QUICKSTART.md', title: 'Quick start', found: true }, { name: 'README.md', title: 'Read me', found: true }, { name: 'MLOX.md', title: 'Writing mlox rules', found: false }];
  Hp.build(); Hp.on = true; $('#wgHP').hidden = false;
  const side = (docs, current, headings) => { Hp.docs = docs; Hp.doc = current; Hp.drawSide(headings ? { headings } : null); return $('#hpSide'); };

  golden('hp_side', G.sigOf(side(DOCS, 'QUICKSTART.md', heads(5)), L));
  t.ok($('#hpSide a.on').dataset.doc === 'QUICKSTART.md' && $('#hpSide .missing') && $('#hpSide a[data-anchor]'), 'the open document, a missing one and the contents');
  t.ok($('#hpSide a.sub2'), 'level 3 headings are indented');
  // a document link opens it (the engine says no here, so the error line shows); a contents link only scrolls
  A.asked.length = 0; $('#hpSide a[data-doc="README.md"]').click(); await settle();
  t.ok(A.asked.some((a) => a[0] === 'help_doc' && a[1].name === 'README.md'), 'a document link asks for the document');
  A.asked.length = 0; $('#hpSide a[data-anchor]').click(); await settle();
  t.ok(!A.asked.some((a) => a[0] === 'help_doc'), 'a contents link only scrolls');
  golden('hp_side_short', G.sigOf(side(DOCS, 'README.md', heads(2)), L));
  golden('hp_side_no_doc', G.sigOf(side(DOCS, '', null), L));
  golden('hp_side_none', G.sigOf(side(DOCS.map((x) => Object.assign({}, x, { found: false })), '', null), L));
  // the error line
  A.fail = 'MLOX.md was not found next to the program.'; await Hp.open('MLOX.md'); await settle();
  golden('hp_error', G.sigOf($('#hpMain'), L));

  // hostile: names, titles, headings and anchors; the error
  const docs = H.HOSTILE.map((h, i) => ({ name: h.text, title: HS(i + 1), found: i % 4 !== 3 }));
  golden('hp_side_hostile', G.sigOf(side(docs, HS(0), H.HOSTILE.map((h, i) => [i % 2 ? 3 : 2, h.text, HS(i + 3)])), L));
  H.inert(t, 'help side', $('#hpSide'), H.HOSTILE.map((h) => h.text));
  const names = [...$('#hpSide').querySelectorAll('a[data-doc]')].map((a) => a.dataset.doc), ids = [...$('#hpSide').querySelectorAll('a[data-anchor]')].map((a) => a.dataset.anchor);
  t.ok(names.includes(HS(0)) && names.includes(HS(1)) && ids.includes(HS(3)) && ids.includes(HS(4)), 'a hostile name and anchor are kept whole: ' + JSON.stringify([names.length, ids.length]));
  A.fail = HS(5); await Hp.open(HS(0)); await settle();
  golden('hp_error_hostile', G.sigOf($('#hpMain'), L));
  H.inert(t, 'help error', $('#hpMain'), [HS(5)]);
};
