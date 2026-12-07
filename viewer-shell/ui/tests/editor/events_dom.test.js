/* The page's startup and report markup written from the language's words (src/11_events.js, Robin's part): the
   "no WebGL" note (`boot`'s catch), the "no engine" note (`start`), and the load-order report (`openLog`: the line
   that says where the order was read from, the none-found warning, the missing plugins), kept as golden files made on the
   string-built code (DOM API Phase 4, DOM-API-PLAN.md), with the real `T()` and the built-in English wording; every
   plugin name, order source and error shown as text whatever it holds. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}),
    html: '<div id="noctx" hidden></div><div id="logBody"></div><div id="mLogTitle"></div><div id="mLog" hidden></div><div id="vpwrap"></div><canvas id="gl"></canvas>' });
  const load = (rel) => w.eval(source(rel).replace(/^<\/(script|body|html)>[ \t]*$/mg, '').replace(/^else start\(\);$/m, '// start() is called by the test'));
  load('src/05_text.js'); load('src/11_events.js');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const $ = (id) => d.getElementById(id);

  // ---- the load-order report
  w.eval(`var GameData={scanned:true, plugins:[], missing:[], orderSource:'', masterNames:()=>[], masterIx:{}}; var CellData={loadWarnings:[]};
    var App={connectLog:[], loadLog:[], loadTimes:[]};`);
  const GD = w.GameData;
  const log = () => { w.openLog(); return $('logBody'); };
  const plugins = (n) => Array.from({ length: n }, (_, i) => ({ name: 'Plugin' + i + '.esp', ltex: 0, regn: 0, cells: 0 }));
  GD.plugins = plugins(3); GD.orderSource = 'MO2 profile Default';
  golden('evt_report_read', G.sigOf(log(), L));
  GD.plugins = plugins(1); GD.orderSource = 'loadorder.txt';
  golden('evt_report_read_one', G.sigOf(log(), L));
  GD.plugins = []; GD.orderSource = '';
  golden('evt_report_none', G.sigOf(log(), L));
  GD.missing = ['A.esp', 'B.esp']; GD.plugins = plugins(2); GD.orderSource = 'Morrowind.ini';
  golden('evt_report_missing', G.sigOf(log(), L));
  GD.missing = Array.from({ length: 12 }, (_, i) => 'Missing' + i + '.esp');
  golden('evt_report_missing_many', G.sigOf(log(), L));
  GD.missing = ['One.esp'];
  golden('evt_report_missing_one', G.sigOf(log(), L));
  for (const h of H.HOSTILE) {
    GD.plugins = plugins(2); GD.orderSource = h.text; GD.missing = [h.text, h.text + '2'];
    H.inert(t, 'report, ' + h.id, log(), [h.text]);
  }
  GD.plugins = H.HOSTILE.map((h) => ({ name: h.text, ltex: 1, regn: 2, cells: 3 })); GD.orderSource = X(1); GD.missing = H.HOSTILE.map((h) => h.text);
  golden('evt_report_hostile', G.sigOf(log(), L));
  GD.plugins = []; GD.orderSource = ''; GD.missing = H.HOSTILE.map((h) => h.text);
  golden('evt_report_none_hostile', G.sigOf(log(), L));

  // ---- no engine
  w.boot = () => { }; w.Engine.has = () => false;
  await w.start();
  golden('evt_noengine', G.sigOf($('noctx'), L));
  t.ok($('noctx').hidden === false, 'the note is shown');
  $('noctx').innerHTML = ''; $('noctx').hidden = true;
  w.Engine.has = () => true;

  // ---- no WebGL (boot's catch)
  delete w.boot;
  load('src/11_events.js');
  w.eval('var MW_REGIONS=[]; var noAutofill=function(){}; var Panels={init(){}}; var Finder={init(){}};'); w.ResizeObserver = class { observe() { } };
  w.Renderer = function () { throw new Error(w.__glFail); };
  w.__glFail = 'WebGL is not available';
  try { w.boot(); } catch (e) { /* the rest of the startup needs the whole page: only the catch before it is under test */ }
  golden('evt_noctx', G.sigOf($('noctx'), L));
  for (const h of H.HOSTILE) { w.__glFail = h.text; try { w.boot(); } catch (e) { } H.inert(t, 'no WebGL, ' + h.id, $('noctx'), [h.text]); }
  w.__glFail = X(4); try { w.boot(); } catch (e) { } golden('evt_noctx_hostile', G.sigOf($('noctx'), L));
};
