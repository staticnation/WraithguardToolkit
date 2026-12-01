/* Phase 2c: the viewer's scene keys (`i:Name` / `x,y`) all come from `CellKey.doorKey`, so an interior has one
   key whatever the case of its name (the game's and the Construction Set's `_stricmp`); the name's own spelling
   stays for display. Exterior keys are unchanged. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { page, EDITOR } = require('./harness');

const SRC = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');
const fn = (src, name) => { const at = src.indexOf('function ' + name + '('); return src.slice(at, src.indexOf('\n}\n', at) + 3); };

module.exports = async (t) => {
  const ctx = vm.createContext({ console });
  vm.runInContext(SRC('38_wg_cellkey.js') + ';this.CellKey=CellKey;', ctx);
  const K = ctx.CellKey;
  const cp = SRC('18_cellpreview.js');
  vm.runInContext(fn(cp, 'doorTarget') + fn(cp, 'sceneKeyOf') + fn(cp, 'cellFavKey') + 'var CELL=8192, GameData={grid:new Map()};', ctx);

  // Two spellings, one key; the spelling is kept for display.
  t.ok(K.doorKey('int:Balmora, Temple') === K.doorKey('int:BALMORA, temple') && K.doorKey('Vault') === 'i:vault', 'two spellings of an interior give one key');
  t.ok(K.target('int:Balmora, Temple').name === 'Balmora, Temple', 'the name keeps its own spelling');
  // Exterior keys are unchanged.
  t.ok(K.doorKey({ kind: 'ext', x: -2, y: 9 }) === '-2,9' && K.doorKey('(3, 4)') === '3,4', 'exterior keys are x,y');
  t.ok(vm.runInContext("sceneKeyOf({kind:'ext', x:1, y:-2})", ctx) === 'ext:1,-2' && vm.runInContext("cellFavKey({kind:'ext', x:1, y:-2})", ctx) === '1,-2', 'exterior scene and favourite keys unchanged');

  // A door whose destination differs in case from the cell's own name: one cell, one key everywhere.
  const doorT = vm.runInContext("doorTarget({pos:[0,0,0], cell:'BALMORA, TEMPLE'})", ctx);
  const own = { kind: 'int', name: 'Balmora, Temple', label: 'Balmora, Temple' };
  t.ok(doorT.name === 'BALMORA, TEMPLE', 'the door keeps its own spelling');
  t.ok(K.doorKey(doorT) === K.doorKey(own), 'the door destination and the cell have one key (the highlight and the framing match)');
  ctx.a = doorT; ctx.b = own;
  t.ok(vm.runInContext('sceneKeyOf(a)===sceneKeyOf(b) && cellFavKey(a)===cellFavKey(b)', ctx), 'scene and favourite keys agree');

  // The history keeps one entry for the same interior in another case; a different cell adds one.
  const hc = vm.createContext({ console, $: () => null, T: (k) => k, App: { _scene: null, R: null } });
  vm.runInContext(SRC('38_wg_cellkey.js') + ';' + SRC('32_cellhistory.js') + ';this.H=CellHistory;', hc);
  const H = hc.H;
  H.record({ kind: 'int', name: 'Balmora, Temple' });
  H.record({ kind: 'int', name: 'BALMORA, TEMPLE' });
  t.ok(H.entries.length === 1, 'the cell history keeps one entry, got ' + H.entries.length);
  t.ok(H.sceneKey({ centre: { kind: 'int', name: 'balmora, temple' } }) === H.entries[0].key, 'a scene centred on the other spelling is on that entry');
  t.ok(H.entries[0].cell.name === 'Balmora, Temple', 'the entry keeps the first spelling');
  H.record({ kind: 'ext', x: 1, y: 2 });
  t.ok(H.entries.length === 2 && H.entries[1].key === '1,2' && H.sceneKey({ centre: { kind: 'ext', gx: 1, gy: 2 } }) === '1,2', 'an exterior adds an entry keyed x,y');

  // The Editor's reference dialog: the door's "go" aims with the same key the cell has.
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editRef: 'ref', editRefSet: 'set', editPending: 'pend' },
    engine: (c) => c === 'editor_tags' ? [['STAT', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'ref' || url === 'set' ? {
      cell: 'Vault', origin: 'Morrowind.esm', refr: 7, id: 'door_wood', winner: 'Mod.esp', plugins: ['Morrowind.esm'],
      fields: [{ path: 'destination', kind: 'door', editable: true, value: { translation: [1, 2, 3], rotation: [0, 0, 0], cell: 'BALMORA, TEMPLE' } }],
    } : {},
  });
  const { w, d } = p;
  w.localStorage.clear();
  await w.WgEditor.enter();
  w.eval(fn(cp, 'doorTarget') + 'var CELL=8192, GameData={grid:new Map()}, schedulePreview=function(){};');
  w.App = w.App || {};
  await w.WgEditor.openRef({ cell: 'Vault', origin: 'Morrowind.esm', refr: 7 });
  const go = d.querySelector('[data-door="go"]');
  t.ok(!!go, 'the dialog has the door button');
  if (go) {
    go.onclick();
    const aim = w.eval('App._doorAim'), sel = w.eval('App.cellSel');
    t.ok(aim && aim.key === K.doorKey('int:Balmora, Temple'), 'the dialog aims with the cell\'s own key: ' + (aim && aim.key));
    t.ok(sel && sel.name === 'BALMORA, TEMPLE', 'and opens the cell under the name the door wrote');
  }
};
