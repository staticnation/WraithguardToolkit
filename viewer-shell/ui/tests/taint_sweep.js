#!/usr/bin/env node
/* The taint sweep: every Editor window test (editor/*.test.js), run once for each way text can
   carry markup, and a count of which innerHTML places the runs reached.

   A mod's record name, a plugin's file name, a cell's name and a language pack's text are not the
   page's own. WG_TAINT=1 (editor/harness.js) answers every engine and Wraithguard reply with such
   text, in the form WG_TAINT_MODE says:

     tag   `<b data-taint="1">!</b>` after each string      (a tag in text)
     dq    `" data-taint="1" x="`                            (a double-quoted attribute closed early)
     sq    `' data-taint='1' x='`                            (a single-quoted one)
     ent   `&lt;b data-taint=&quot;1&quot;&gt;!&lt;/b&gt;`   (an entity decoded twice)
     url   `javascript:void(0)//` before each string         (a script URL in href/src/action)
     pack  only T() answers with a tag: a language pack's text (the user drops packs in, so it is
           not the page's own either). REPORT ONLY: the page still treats some T() text as markup,
           on purpose, until DOM-API-PLAN.md decision D1 is made. The Editor windows' harness has a
           stand-in T() that few of them render, so here it mostly says nothing (it says so).

   If any of it comes out as an element (or a script URL in a link) the sweep says where and exits
   1. The tests' own checks are not the point and are ignored: text the flows do not expect breaks
   some of them, which is the payload working, not the page failing.

   It also counts which of the places html_sinks.baseline.json knows a run reached. A place no run
   reaches is a place the sweep says nothing about, whatever it prints: the ledger
   (html_sinks.coverage.json) is where DOM-API-PLAN.md looks for what to cover before changing one.

     node taint_sweep.js                        all tests, all modes
     node taint_sweep.js --modes tag,dq         some modes
     node taint_sweep.js --only loadorder       the tests whose file name has that in it
     node taint_sweep.js --list                 also list the places no run reached
     node taint_sweep.js --stray                also list the innerHTML runs of literals (not in the baseline)
     node taint_sweep.js --write-ledger         write html_sinks.coverage.json from this run
     node taint_sweep.js --strict               pack findings fail too */
'use strict';
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
const ALL = ['tag', 'dq', 'sq', 'ent', 'url', 'pack'];
const modes = (opt('--modes') || ALL.join(',')).split(',').filter(Boolean);
const only = opt('--only') || '';
const strict = argv.includes('--strict');
const GATE = new Set(strict ? ALL : ['tag', 'dq', 'sq', 'ent', 'url']);
const EDITOR = path.join(__dirname, 'editor');
const LEDGER = path.join(__dirname, 'html_sinks.coverage.json');

process.env.WG_TAINT = '1';
process.env.WG_SINKS = '1';
const H = require('./editor/harness');
for (const m of modes) if (!H.MODES[m]) { console.error('unknown mode ' + m + ' (one of ' + Object.keys(H.MODES).join(', ') + ')'); process.exit(2); }

// A flow the payload breaks may throw in a timer or reject: that is the payload working.
let escaped = 0;
process.on('unhandledRejection', () => { escaped++; });
process.on('uncaughtException', () => { escaped++; });

const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('stalled'), ms))]);

(async () => {
  const files = fs.readdirSync(EDITOR).filter((f) => f.endsWith('.test.js') && f.includes(only)).sort();
  if (!files.length) { console.error('no test matches "' + only + '"'); process.exit(2); }
  const found = [];                      // {mode, file, where}
  const broke = {};                      // mode -> {threw, stalled}
  const saw = {};                        // mode -> times the payload was on the page as plain text
  for (const mode of modes) {
    process.env.WG_TAINT_MODE = mode;
    broke[mode] = { threw: 0, stalled: 0 };
    H.shown.n = 0;
    for (const f of files) {
      const t = { fail() {}, ok() {} };
      try {
        const r = await within(Promise.resolve(require(path.join(EDITOR, f))(t)), 20000);
        if (r === 'stalled') broke[mode].stalled++;
      } catch (_) { broke[mode].threw++; }
      H.violations.splice(0);
      for (const where of new Set(H.tainted.splice(0))) found.push({ mode, file: f, where });
    }
    saw[mode] = H.shown.n;
  }
  delete process.env.WG_TAINT_MODE;

  console.log('taint sweep: ' + files.length + ' test file(s) x ' + modes.length + ' mode(s)');
  let fail = 0;
  for (const mode of modes) {
    const hits = found.filter((x) => x.mode === mode);
    const gate = GATE.has(mode);
    if (gate) fail += hits.length;
    const b = broke[mode];
    console.log('  ' + mode.padEnd(5) + String(hits.length).padStart(3) + ' injection(s)' + (gate ? '' : ' (report only)') +
      '   [payload shown as text ' + saw[mode] + 'x; flows it broke: ' + b.threw + ' threw, ' + b.stalled + ' stalled]');
  }
  // A run in which the payload was never on the page (as text) shows nothing about the page.
  const blind = only ? [] : modes.filter((m) => GATE.has(m) && saw[m] === 0);
  if (blind.length) console.log('  ' + blind.join(', ') + ': the payload never reached the page, so "0 injections" means nothing for it');
  if (!only && modes.includes('pack') && saw.pack === 0) console.log('  pack: nothing the Editor windows render comes from T() here (the harness has a stand-in T), so it says nothing yet: the real T() is booted by boot.js');
  for (const x of found) console.log('   - ' + x.mode + '  ' + x.file + '  ' + x.where.replace(/^\w+ (?=[#.?])/, ''));
  if (escaped) console.log('  (' + escaped + ' page error(s) escaped a flow under taint; not a finding)');

  // Which known places a run reached.
  const { sinks, BASELINE } = require('./html_sinks.js');
  const known = sinks();
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const runs = [...H.sinkHits].map(([loc, n]) => { const m = /^src\/(.+):(\d+)$/.exec(loc); return { file: m[1], line: +m[2], n }; });
  const ledger = {};
  const used = new Set();
  for (const [key, v] of Object.entries(known)) {
    let n = 0;
    for (const [file, a, b] of v.ranges) runs.forEach((r, i) => { if (r.file === file && r.line >= a && r.line <= b) { n += r.n; used.add(i); } });
    ledger[key] = n;
  }
  const keys = Object.keys(base).filter((k) => k in ledger);
  const reached = keys.filter((k) => ledger[k] > 0).length;
  const stray = runs.filter((_, i) => !used.has(i)).reduce((a, r) => a + r.n, 0);
  console.log('\nsinks reached: ' + reached + ' of ' + keys.length + ' known places (' + Math.round(100 * reached / keys.length) + '%)' +
    (stray ? '   [' + stray + ' other run(s) of innerHTML: a literal or a clear, which the lint allows, so the baseline does not hold it]' : ''));
  const perFile = {};
  for (const k of keys) { const f = k.split(' | ')[0]; (perFile[f] || (perFile[f] = [0, 0]))[ledger[k] > 0 ? 0 : 1]++; }
  const never = Object.entries(perFile).filter(([, c]) => c[1]).sort((a, b) => b[1][1] - a[1][1]);
  console.log('  not reached, by file: ' + never.map(([f, c]) => f.replace(/\.js$/, '') + ' ' + c[1] + '/' + (c[0] + c[1])).join(', '));
  if (argv.includes('--stray')) {
    runs.forEach((r, i) => {
      if (used.has(i)) return;
      const near = Object.values(known).flatMap((v) => v.ranges).filter(([f]) => f === r.file).map(([, a, b]) => [Math.min(Math.abs(r.line - a), Math.abs(r.line - b)), a, b]).sort((x, y) => x[0] - y[0])[0];
      console.log('   stray ' + r.file + ':' + r.line + ' x' + r.n + (near ? '   nearest sink ' + near[1] + '-' + near[2] + ' (' + near[0] + ' lines off)' : '   no sink in that file'));
    });
  }
  if (argv.includes('--list')) {
    for (const k of keys.filter((x) => ledger[x] === 0)) console.log('   ' + known[k].at.join(', ') + '  ' + k.split(' | ').slice(1).join(' | ').slice(0, 110));
  }
  if (argv.includes('--write-ledger')) {
    const out = {};
    for (const k of Object.keys(ledger).sort()) out[k] = ledger[k];
    fs.writeFileSync(LEDGER, JSON.stringify(out, null, 1) + '\n');
    console.log('ledger written: ' + path.basename(LEDGER));
  } else if (fs.existsSync(LEDGER)) {
    const was = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
    const lost = Object.keys(was).filter((k) => was[k] > 0 && (ledger[k] || 0) === 0 && k in ledger).length;
    if (lost) console.log('  note: ' + lost + ' place(s) the ledger says a run reached were not reached now');
  }
  if (fail) console.log('\n' + fail + ' injection(s): text from a mod, a plugin or a pack reached the page as markup.');
  process.exit(fail || blind.length ? 1 : 0);
})();
