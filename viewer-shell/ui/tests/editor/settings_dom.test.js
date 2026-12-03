/* The old settings' two string places (src/19_settings.js `Lang.note`, `Themes.fill`): the language line under the
   picker (where packs go, and what is known about the chosen one, with a pack's own words), and the theme list's
   rows (a theme's name, its tag), kept as golden files made on the string-built code (DOM API slice 35,
   DOM-API-PLAN.md); a pack's names, file, error and problem lines and a theme's label shown as text whatever they
   hold; the rows' wiring. */
'use strict';
const { page, EDITOR, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: EDITOR, engine: () => ({}), answer: () => ({}), html: '<div id="setLangNote"></div><button id="setThemeBtn"><span class="thn"></span></button><div id="setThemeList"></div>' });
  w.eval(source('src/19_settings.js'));
  w.eval('var T=(k,o)=>k+(o? " ["+Object.keys(o).map(x=>x+"="+o[x]).join("; ")+"]" : "");');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const Lg = w.Lang, Th = w.Themes;
  const note = (known, code) => { Lg.known = known; w.App.language = code; Lg.note(); return d.getElementById('setLangNote'); };
  const pack = (o) => Object.assign({ code: 'sp', file: 'gardenfell.sp.toml', name: 'Spanish', author: 'Ana', madeFor: '5.0', translated: 120, total: 140, orphans: 0, problems: [], error: '' }, o);

  // ---- the language line
  golden('set_note_none', G.sigOf(note({ dir: 'C:\\Packs', packs: [] }, ''), L));
  golden('set_note_missing', G.sigOf(note({ dir: 'C:\\Packs', packs: [] }, 'sp'), L));
  golden('set_note_broken', G.sigOf(note({ dir: 'C:\\Packs', packs: [pack({ error: 'line 3: bad key' })] }, 'sp'), L));
  golden('set_note_pack', G.sigOf(note({ dir: 'C:\\Packs', packs: [pack()] }, 'sp'), L));
  golden('set_note_problems', G.sigOf(note({ dir: 'C:\\Packs', packs: [pack({ orphans: 3, problems: [1, 2, 3, 4, 5, 6].map((i) => ({ line: i, key: 'k' + i, what: 'unknown ' + i })) })] }, 'sp'), L));
  t.ok(d.getElementById('setLangNote').querySelectorAll('br').length === 7, 'a line break between the lines, none after the last');
  golden('set_note_noknown', G.sigOf((Lg.known = null, w.App.language = '', Lg.note(), d.getElementById('setLangNote')), L));
  for (const h of H.HOSTILE) {
    const x = h.text;
    H.inert(t, 'language line, ' + h.id, note({ dir: x, packs: [pack({ name: x, author: x, madeFor: x, file: x, problems: [{ line: x, key: x, what: x }], orphans: 1 })] }, 'sp'), [x]);
    H.inert(t, 'language line (broken), ' + h.id, note({ dir: x, packs: [pack({ file: x, error: x })] }, 'sp'), [x]);
    H.inert(t, 'language line (code), ' + h.id, note({ dir: 'd', packs: [] }, x), [x]);
  }
  golden('set_note_hostile', G.sigOf(note({ dir: H.HOSTILE[0].text, packs: [pack({ name: H.HOSTILE[1].text, author: H.HOSTILE[2].text, madeFor: H.HOSTILE[3].text, file: H.HOSTILE[4].text, orphans: 2,
    problems: H.HOSTILE.map((h) => ({ line: h.text, key: h.text, what: h.text })) })] }, 'sp'), L));

  // ---- the theme rows
  const rows = () => d.getElementById('setThemeList');
  const fill = (all, code) => { Th.all = all; w.App.theme = code; Th.fill(); return rows(); };
  const ALL = [{ code: 'telvanni', wear: 'dark', label: 'Telvanni' }, { code: 'redoran', wear: 'light', name: 'settings.theme_redoran' }, { code: 'plain', wear: '', label: 'Plain' }];
  golden('set_themes', G.sigOf(fill(ALL, 'telvanni'), L));
  t.ok(d.querySelector('#setThemeBtn .thn').textContent === 'Telvanni' && rows().querySelector('.on').dataset.code === 'telvanni', 'the button wears the chosen theme and its row is marked');
  golden('set_themes_unknown', G.sigOf(fill(ALL, 'my-own-theme'), L));
  t.ok(d.querySelector('#setThemeBtn .thn').textContent === 'my-own-theme' && rows().lastChild.dataset.code === 'my-own-theme' && !rows().lastChild.dataset.theme, 'a code the build lacks: a row of its own, wearing nothing');
  golden('set_themes_none', G.sigOf(fill([], ''), L));
  fill(ALL, 'redoran');
  const picked = [];
  Th.close = () => picked.push('close'); Th.choose = (c) => picked.push(c);
  rows().children[2].onclick();
  t.ok(picked.join() === 'close,plain', 'a row closes the list and chooses its theme');
  t.ok(rows().children[1].getAttribute('aria-selected') === 'true' && rows().children[0].getAttribute('aria-selected') === 'false' && rows().children[0].getAttribute('role') === 'option', 'the rows say which is chosen');
  for (const h of H.HOSTILE) {
    const x = h.text;
    H.inert(t, 'theme rows, ' + h.id, fill([{ code: 'a', wear: 'dark', label: x }, { code: 'b', wear: '', label: x }], x), [x]);
  }
  golden('set_themes_hostile', G.sigOf(fill(H.HOSTILE.map((h, i) => ({ code: 'c' + i, wear: i % 2 ? 'dark' : '', label: h.text })), H.HOSTILE[0].text), L));
};
