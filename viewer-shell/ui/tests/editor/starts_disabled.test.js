/* References with ZNAM (a save's disabled flag, cs-ghidra/archive/r41_cs.md 2, corrected): the engine's flag 8 reaches the
   page as `startsDisabled`; with no scripts running the cell leaves them out unless Preview > Scene > "Hide ZNAM
   references" is off; with scripts running they start in the disabled set once (GetDisabled 1), Enable shows them, and switching
   the setting off shows them again but keeps a script's own Disable. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const box = { checked: true };
  const document = { activeElement: null, getElementById: id => (id === 'p_startdis' ? box : null) };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document, $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    CELL: 8192, App: { _scene: { origin: [0, 0], cells: [] }, R: null }, WgSound: { place: { on: false } },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(['17_cell.js', '73_wg_scripts.js'].map(src).join('\n'), ctx);
  const CD = ctx.CellData, CW = ctx.CellWire, S = ctx.WgScripts;
  // The wire: flag 8 on the second row.
  const d = {};
  const row = (id, key, f) => [id, 0, 0, 0, 0, 0, 0, 1, 0, key, '', 0, f, 0, 0, 0, 0, 0, 0, ''];
  CW.refs(d, { refs: [row('lamp', '0:1', 0), row('ghost', '0:2', 8)] });
  t.ok(!d.refs[0].startsDisabled && d.refs[1].startsDisabled === true, 'flag 8: startsDisabled');
  // The cell as the page keeps it (`loadCell`): the flag was lost there once, and the switch did nothing.
  ctx.CellWire.read = () => ({ origin: [0, 0, 0], refs: d.refs, models: {}, lights: {}, actors: {} });
  ctx.CellKey = { doorKey: () => 'i:' };
  S.on = false;
  const cell = () => CD.loadCell({ kind: 'ext', x: 3, y: 4 }).then(c => c.refs.map(r => r.id).join());
  t.ok(await cell() === 'lamp', 'a loaded cell: left out');
  box.checked = false; t.ok(await cell() === 'lamp,ghost', 'a loaded cell with the setting off: drawn'); box.checked = true;
  const rec = { kind: 'ext', gx: 0, gy: 0, refs: d.refs };
  S.on = false;
  t.ok(CD.live(rec).refs.map(r => r.id).join() === 'lamp', 'no scripts: the ZNAM one is left out');
  box.checked = false;
  t.ok(CD.live(rec).refs.length === 2, 'the setting off: drawn');
  box.checked = true; S.on = true;
  t.ok(CD.live(rec).refs.map(r => r.id).join() === 'lamp' && S.disabled.has('0:2'), 'scripts on: seeded into the disabled set');
  t.ok(S.fn({ name: 'getdisabled', args: [] }, { run: { script: 'x', locals: new Map() }, self: { key: '0:2', id: 'ghost', ref: d.refs[1] } }) === 1, 'GetDisabled says 1');
  S.disabled.delete('0:2');   // as Enable does
  t.ok(CD.live(rec).refs.length === 2, 'enabled: drawn, and not seeded again');
  S.disabled.add('0:1'); S._seeded.add('0:2'); S.disabled.add('0:2');
  S.unseedDisabled();
  t.ok(!S.disabled.has('0:2') && S.disabled.has('0:1'), 'switched off: what only started disabled is shown; a script\'s Disable stays');
};
