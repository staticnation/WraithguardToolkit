#!/usr/bin/env node
/* The places the page writes markup from a string (html_sinks.baseline.json), by what each does and by
   file, and which of them a test reaches (html_sinks.coverage.json, from taint_sweep.js
   --write-ledger). It is what DOM-API-PLAN.md picks its next slice from, so the numbers there are
   never typed by hand.

     node sink_inventory.js                 by kind, then by file
     node sink_inventory.js --list KIND     the places of one kind (message, options, rows, variable,
                                            t-markup, template) or one file (59_wg_loadorder.js)
     node sink_inventory.js --next          the slices to take next, easiest and best-covered first

   The kind is read from the statement's first 240 characters (the baseline keeps no more), so it is
   a guide to the pattern, not a proof: look at the code before converting it. */
'use strict';
const fs = require('fs');
const { sinks, BASELINE } = require('./html_sinks.js');
const LEDGER = require('path').join(__dirname, 'html_sinks.coverage.json');

/** message: one escaped message in a hint (an error line). options: <option>s from a list.
 *  rows: a list mapped to markup and joined. variable: assigned from a variable or a function's
 *  result (the markup is built elsewhere: convert the builder). t-markup: a T() string put in as
 *  markup (DOM-API-PLAN.md D1). template: any other string of markup with parts. */
function kind(s) {
  if (/\bT\(/.test(s) && !/escHtml\(String\(e/.test(s)) return 't-markup';
  if (/class=\\?"(hint|empty)[^"]*\\?">'\s*\+\s*(escHtml|loEsc)\((String\(e|msg|got\.refused)/.test(s) || /<div class=\\?"hint[^>]*>'\s*\+\s*escHtml\(msg/.test(s)) return 'message';
  if (/<option/.test(s)) return 'options';
  if (/\.map\(.*\.join\(/.test(s)) return 'rows';
  if (/innerHTML\s*=\s*(h|html|svg|rows|[a-zA-Z_.]+\()\s*[;)]/.test(s) || /innerHTML\s*=\s*[a-zA-Z_.]+\(/.test(s)) return 'variable';
  return 'template';
}

const known = sinks();
const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : {};
const rows = Object.entries(base).map(([key, n]) => {
  const [file, ...rest] = key.split(' | ');
  const src = rest.join(' | ');
  return { key, n, file, src, kind: kind(src), reached: (ledger[key] || 0) > 0, at: known[key] ? known[key].at[0] : file };
});
const sum = (xs) => xs.reduce((a, r) => a + r.n, 0);
const pad = (s, n) => String(s).padEnd(n);
const num = (s, n) => String(s).padStart(n);

const argv = process.argv.slice(2);
const li = argv.indexOf('--list');
if (li >= 0) {
  const want = argv[li + 1];
  for (const r of rows.filter((x) => x.kind === want || x.file === want)) console.log((r.reached ? 'reached ' : 'NOT     ') + pad(r.at, 28) + ' [' + r.kind + '] ' + r.src.slice(0, 110));
  process.exit(0);
}

if (argv.includes('--next')) {
  // A file is a good slice when its sinks are simple, and the tests already reach them.
  const files = {};
  for (const r of rows) (files[r.file] || (files[r.file] = [])).push(r);
  const hard = new Set(['variable', 't-markup']);
  const score = (rs) => rs.filter((r) => !r.reached).length * 3 + rs.filter((r) => hard.has(r.kind)).length * 2 + sum(rs) * 0.1;
  const best = Object.entries(files).sort((a, b) => score(a[1]) - score(b[1])).slice(0, 8);
  console.log('slices to take next (a file at a time; fewest places the tests do not reach, fewest built elsewhere):');
  for (const [f, rs] of best) {
    const k = {};
    for (const r of rs) k[r.kind] = (k[r.kind] || 0) + r.n;
    console.log('  ' + pad(f, 26) + num(sum(rs), 3) + ' place(s), ' + num(sum(rs.filter((r) => r.reached)), 3) + ' reached   ' + Object.entries(k).map(([a, b]) => a + ' ' + b).join(', '));
  }
  process.exit(0);
}

const total = sum(rows), reached = sum(rows.filter((r) => r.reached));
console.log('known places: ' + total + ', reached by a test: ' + reached + ' (' + Math.round(100 * reached / total) + '%)' + (Object.keys(ledger).length ? '' : '   [no ledger: node taint_sweep.js --write-ledger]'));
console.log('\nby kind:');
for (const k of ['message', 'options', 'rows', 'template', 'variable', 't-markup']) {
  const rs = rows.filter((r) => r.kind === k);
  console.log('  ' + pad(k, 9) + num(sum(rs), 4) + ' place(s), ' + num(sum(rs.filter((r) => r.reached)), 3) + ' reached');
}
console.log('\nby file (places, reached):');
const by = {};
for (const r of rows) (by[r.file] || (by[r.file] = [])).push(r);
for (const [f, rs] of Object.entries(by).sort((a, b) => sum(b[1]) - sum(a[1]))) {
  console.log('  ' + pad(f, 26) + num(sum(rs), 3) + num(sum(rs.filter((r) => r.reached)), 4));
}
