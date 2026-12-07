/* The Lua panel (src/50_wg_editor_lua.js: `showLua`'s two hints, `drawLua`'s findings and script tables, the chart
   panel's error line and a script's source with its findings on their lines), kept as golden files made on the
   string-built code (DOM API slice 51, DOM-API-PLAN.md); every script path, flag, handler, finding code and message,
   Lua note, error and source line shown as text whatever it holds; the wiring (Source, Flowchart and Calls, a finding
   scrolls to its script). The Mermaid drawing (`body.innerHTML=svg`) is Mermaid's own markup and is not converted
   here (DOM-API-PLAN.md D11). */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;
const tick = () => new Promise((r) => setTimeout(r, 0));

module.exports = async (t) => {
  const P = page({ modules: EDITOR, engine: () => ({}), answer: () => ({}),
    html: '<div id="app"><div id="main"><div id="center"><div id="vpwrap"></div></div></div><div id="edDock"><div class="edHSplit"></div><div class="edStrip"></div></div></div>' });
  const { w, d } = P;
  const E = w.WgEditor;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const body = () => d.getElementById('edLuaBody');
  let probe = { openmw: true }, scan = null, kind = 'mo2', fail = null;
  w.wgSetupProbe = async () => probe;
  w.wgSetupKind = () => kind;
  w.wgSetupWords = (k) => k === 'mo2' ? 'an MO2 install' : k;
  w.unpackTables = (b) => b;
  w.Engine.bytes = async (c) => { if (fail) throw new Error(fail); return c === 'lua_scan' ? scan : new ArrayBuffer(0); };
  E.readLuaScan = (x) => x;

  // ---- showLua
  probe = { openmw: false };
  t.ok(await E.showLua() === null, 'not OpenMW: nothing');
  golden('lua_notopenmw', G.sigOf(body(), L));
  probe = { openmw: true }; fail = 'lua_scan failed: no engine';
  t.ok(await E.showLua() === null, 'a failed scan');
  golden('lua_scanfail', G.sigOf(body(), L));
  for (const h of H.HOSTILE) { fail = h.text; await E.showLua(); H.inert(t, 'scan error, ' + h.id, body(), [h.text]); }
  fail = null; kind = X(0);
  probe = { openmw: false }; await E.showLua(); H.inert(t, 'setup words', body(), []);
  probe = { openmw: true };

  // ---- drawLua
  const S = (o) => Object.assign({ path: 'scripts/a/b.lua', flags: ['GLOBAL'], file: 'C:/Data/scripts/a/b.lua', providers: 1, interface: null, handlers: ['onUpdate'] }, o);
  const F = (o) => Object.assign({ path: 'scripts/a/b.lua', severity: 'warn', code: 'W1', line: 3, message: 'odd' }, o);
  const draw = async (r, notes) => { scan = r; await E.showLua(); d.getElementById('edLuaInfo').checked = !!notes; E.drawLua(r); return body(); };
  golden('lua_plain', G.sigOf(await draw({ note: 'Read 2 scripts', scripts: [S({}), S({ path: 'scripts/c.lua', flags: ['PLAYER', 'CUSTOM'], interface: 'MyIface', handlers: ['onInit', 'onLoad'], providers: 3 }), S({ path: 'scripts/gone.lua', file: null, flags: [], handlers: [] })],
    findings: [F({}), F({ path: 'scripts/c.lua', severity: 'error', code: 'E2', line: 0, message: 'broken' }), F({ path: '', severity: 'info', code: 'N3', line: 0, message: 'a note' })], report: 'r' }), L));
  golden('lua_notes', G.sigOf(await draw({ openmw: '0.49', revision: 76, note: 'n', scripts: [S({})], findings: [F({}), F({ severity: 'info', code: 'N', message: 'note' })] }, true), L));
  golden('lua_openmw_norev', G.sigOf(await draw({ openmw: '0.49', revision: 0, note: '', scripts: [S({}), S({ path: 'x.lua' })], findings: [] }), L));
  golden('lua_nothing', G.sigOf(await draw({ note: 'n', scripts: [S({})], findings: [F({ severity: 'info' })] }), L));
  golden('lua_nothing_notes', G.sigOf(await draw({ note: 'n', scripts: [S({})], findings: [] }, true), L));
  golden('lua_empty', G.sigOf(await draw({ note: 'No scripts', scripts: [], findings: [] }), L));
  golden('lua_findings_only', G.sigOf(await draw({ note: 'n', scripts: [], findings: [F({ severity: 'error' })] }), L));
  const hostile = (h, i) => ({ s: S({ path: h.text, flags: [h.text, X(i + 1)], file: i % 2 ? h.text : null, interface: i % 3 ? h.text : null, handlers: [h.text] }), f: F({ path: h.text, code: h.text, message: h.text, line: i % 2 ? i : 0 }) });
  for (const h of H.HOSTILE) {
    const x = hostile(h, 1);
    H.inert(t, 'lua tables, ' + h.id, await draw({ openmw: h.text, revision: 1, note: h.text, scripts: [x.s], findings: [x.f] }, true), [h.text]);
  }
  golden('lua_hostile', G.sigOf(await draw({ openmw: X(0), revision: 7, note: X(1), scripts: H.HOSTILE.map((h, i) => hostile(h, i).s), findings: H.HOSTILE.map((h, i) => hostile(h, i).f) }, true), L));

  // wiring
  const clicked = [], real = { src: E.luaSource, chart: E.luaChart, menu: E.luaFlowMenu };
  E.luaSource = (p) => clicked.push('src:' + p); E.luaChart = (p, k) => clicked.push(k + ':' + p); E.luaFlowMenu = (b, p) => clicked.push('flow:' + p);
  await draw({ note: '', scripts: [S({}), S({ path: 'scripts/gone.lua', file: null })], findings: [F({ path: 'scripts/a/b.lua', severity: 'error' })] });
  const ev = { stopPropagation() { } };
  const b = body();
  b.querySelector('[data-lsrc]').onclick(ev); b.querySelector('[data-lflow]').onclick(ev); b.querySelector('[data-lcalls]').onclick(ev);
  t.ok(clicked.join() === 'src:scripts/a/b.lua,flow:scripts/a/b.lua,calls:scripts/a/b.lua' && b.querySelectorAll('[data-lsrc]').length === 1, 'Source, Flowchart and Calls, only for a script with a file');
  let scrolled = 0; b.querySelectorAll('tr[data-s]')[0].scrollIntoView = () => { scrolled++; };
  b.querySelector('tr[data-p]').onclick(); t.ok(scrolled === 1 && b.querySelectorAll('tr[data-s]')[0].classList.contains('sel'), 'a finding scrolls to its script');

  Object.assign(E, { luaSource: real.src, luaChart: real.chart, luaFlowMenu: real.menu });

  // ---- the chart panel's error line
  const chartPanel = () => d.getElementById('edLuaChartBody');
  let renderFail = 'mermaid said no';
  w.mermaid = { render: async () => { throw new Error(renderFail); } };
  await E.luaShowChart('Flow', 'flowchart TD\n a --> b');
  golden('lua_chart_error', G.sigOf(chartPanel(), L));
  for (const h of H.HOSTILE) { renderFail = h.text; await E.luaShowChart('H', h.text); H.inert(t, 'chart error, ' + h.id, chartPanel(), [h.text]); }
  renderFail = X(0); await E.luaShowChart('H', X(1)); golden('lua_chart_error_hostile', G.sigOf(chartPanel(), L));

  // ---- a script's source
  const src = () => d.getElementById('edLuaSrcBody');
  E.luaText = async () => 'local a = 1\nprint(a)\r\n-- three\n\nlocal b\nx\ny\nz\nw\nv\nlast';
  E._lua = { findings: [F({ path: 'p.lua', line: 2, code: 'W1', message: 'm1' }), F({ path: 'p.lua', line: 2, severity: 'error', code: 'E1', message: 'm2' }), F({ path: 'p.lua', line: 5, code: 'W9', message: 'm9' }), F({ path: 'q.lua', line: 1 })] };
  w.Element.prototype.scrollIntoView = function () { };
  await E.luaSource('p.lua');
  golden('lua_source', G.sigOf(src(), L));
  t.ok(src().children.length === 11 && d.getElementById('edLuaSrcH').textContent === 'p.lua - 3 finding(s)' && d.getElementById('edLuaL2').className === 'bad', 'a line each, the errors marked');
  E.luaText = async () => 'one'; E._lua = { findings: [] }; await E.luaSource('p.lua'); golden('lua_source_plain', G.sigOf(src(), L));
  for (const h of H.HOSTILE) {
    E.luaText = async () => 'x ' + h.text + '\n' + h.text; E._lua = { findings: [F({ path: 'p.lua', line: 1, code: h.text, message: h.text })] };
    await E.luaSource('p.lua'); H.inert(t, 'source, ' + h.id, src(), [h.text]);
  }
  E.luaText = async () => H.HOSTILE.map((h) => h.text).join('\n'); E._lua = { findings: H.HOSTILE.map((h, i) => F({ path: 'p.lua', line: i + 1, code: h.text, message: X(i + 2), severity: i % 2 ? 'error' : 'warn' })) };
  await E.luaSource('p.lua'); golden('lua_source_hostile', G.sigOf(src(), L));
};
