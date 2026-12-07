/* The cell preview's markup written from the language's words (src/18_cellpreview.js, Robin's part): the door tip,
   the "no ground textures" hint, the cell picker's dialog, the mode hint, the statistics box (the "no cell chosen"
   card and `drawCellStats`'s rows, history arrows, star and tips), kept as golden files made on the string-built code
   (DOM API Phase 4, DOM-API-PLAN.md), with the real `T()` and the built-in English wording; every cell name, door
   target, plugin that sets a room's water and mod name shown as text whatever it holds. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}),
    html: '<div id="vpwrap"></div><div id="doorTip" hidden></div><div id="stats"></div><div id="cellTexList"></div><span id="cellTexCount"></span>' +
      '<select id="pvMode"><option value="simple">s</option><option value="cell">c</option></select><div id="pvModeHint"></div><div id="cellPane"></div><div id="cellRow"></div>' +
      '<button id="cellPick"></button><select id="pvTexDetail"></select><button id="cellReload"></button><div id="cellStatus"></div>' });
  const load = (rel) => w.eval(source(rel).replace(/^<\/(script|body|html)>[ \t]*$/mg, ''));
  load('src/05_text.js'); load('src/18_cellpreview.js');
  const core = require('fs').readFileSync(require('path').resolve(__dirname, '..', '..', 'src', '03_core.js'), 'utf8');
  w.eval(core.match(/^function midTrim[\s\S]*?\n}\n/m)[0] + '\n' + core.match(/^const nf = .*$/m)[0].replace('const nf', 'var nf'));
  w.eval('var activeSel=()=>({}); var GameData={scanned:true, sig:"w", grid:new Map()}; var Busy={hide(){}, show(){}};');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const $ = (id) => d.getElementById(id);
  const R = w.App.R;

  // ---- the door tip
  R._ptr = [100, 100]; w.App._shiftHeld = true; w.App.paintMode = false; w.App.inspect = false;
  const tip = (cell, pos) => { w.App._hoverHit = { door: { pos: pos || [0, 0, 0], cell } }; w.syncDoorTip(); return $('doorTip'); };
  golden('cpv_doortip', G.sigOf(tip('Balmora, Guild of Mages'), L));
  t.ok($('doorTip').hidden === false, 'the tip is shown');
  golden('cpv_doortip_exterior', G.sigOf(tip('', [8192 * 2 + 5, -8192 + 1, 0]), L));
  w.App._shiftHeld = false; tip('x'); t.ok($('doorTip').hidden === true, 'hidden without Shift'); w.App._shiftHeld = true;
  for (const h of H.HOSTILE) H.inert(t, 'door tip, ' + h.id, tip(h.text), [h.text.trim()]);
  golden('cpv_doortip_hostile', G.sigOf(tip(X(0)), L));

  // ---- the ground textures hint
  w.renderCellTextureList([]);
  golden('cpv_notextures', G.sigOf($('cellTexList'), L));

  // ---- the statistics box
  w.eval('var CellHistory=undefined; var Favourites=undefined; var Moths=undefined; delete window.CellHistory; delete window.Favourites; delete window.Moths;');
  w.App.mode = 'simple'; w.App.cellSel = null; w.App.mothLamps = 0;
  const D = (o) => Object.assign({ cellName: 'Seyda Neen', cells: 9, textures: 12, cell: { refs: new Array(300) }, prov: { replaced: 0, deleted: 0, keptDeleted: 0, movedOut: 0, movedIn: 0, unresolved: 0 },
    statics: { placed: 250, unresolved: 0, missing: 0, markerFiltered: 0, corpses: 0, npcMarkers: 0, aliveSkipped: 0, tris: 123456 }, grassTris: 2500, water: null }, o || {});
  w.drawCellStats(D()); golden('cpv_stats_plain', G.sigOf($('stats'), L));
  w.drawCellStats(D({ cellName: 'Vivec, St. Olms Canal Underworks and the long tail of it', water: { water: -12.4, waterLevelFrom: 'Mod.esp', waterFlagFrom: '' },
    prov: { replaced: 3, deleted: 2, keptDeleted: 1, movedOut: 4, movedIn: 5, unresolved: 6 }, statics: { placed: 250, unresolved: 7, missing: 8, markerFiltered: 9, corpses: 1, npcMarkers: 2, aliveSkipped: 3, tris: 5 } }));
  golden('cpv_stats_full', G.sigOf($('stats'), L));
  w.drawCellStats(D({ water: { water: null, waterLevelFrom: '', waterFlagFrom: 'Flag.esp' } })); golden('cpv_stats_water_none', G.sigOf($('stats'), L));
  w.App.mode = 'cell'; w.eval('var CellHistory={sync(){ window.__hist=(window.__hist||0)+1; }}; var Favourites={has:()=>false, toggle(){}};'); w.App.cellSel = { kind: 'ext', x: 0, y: 0 };
  w.eval('var Moths={installed:true, from:"tMoths.esp", lamps:new Map([["a",1],["b",2]])};'); w.App.mothLamps = 4;
  w.drawCellStats(D()); golden('cpv_stats_real', G.sigOf($('stats'), L));
  t.ok(w.__hist === 1 && !!$('stFav') && !!$('stHistBack'), 'the history arrows and the star in Real cell mode');
  w.App.cellSel = null; w.drawCellStats(D()); golden('cpv_stats_real_nostar', G.sigOf($('stats'), L));
  for (const h of H.HOSTILE) {
    w.eval('Moths.from=' + JSON.stringify('t' + h.text));
    w.drawCellStats(D({ cellName: h.text, water: { water: 1, waterLevelFrom: h.text, waterFlagFrom: h.text } }));
    H.inert(t, 'stats, ' + h.id, $('stats'), []);
  }
  w.eval('Moths.from="tMoths.esp"');
  w.drawCellStats(D({ cellName: X(0) + X(2), water: { water: 1, waterLevelFrom: X(1), waterFlagFrom: X(3) } })); golden('cpv_stats_hostile', G.sigOf($('stats'), L));
  w.eval('delete window.CellHistory; delete window.Favourites; delete window.Moths;'); w.App.mode = 'simple';
  // no cell chosen
  R.disposeStatics = R.setStatics = R.disposeBatches = R.setBatches = R.setMarkers = R.setMissing = R.setCellTerrain = R.setWater = R.setPickables = R.setArrows = () => { };
  w.App.cellSel = null; w.App.syncPaintButton = null;
  try { await w._rebuildCellPreview(); } catch (e) { t.ok(false, 'rebuild threw: ' + e.message); }
  golden('cpv_stats_nocell', G.sigOf($('stats'), L));

  // ---- the mode hint
  w.bindCellMode();
  const sel = $('pvMode');
  w.GameData.scanned = true;
  sel.value = 'cell'; try { sel.onchange(); } catch (e) { }
  golden('cpv_modehint_cell', G.sigOf($('pvModeHint'), L));
  sel.value = 'simple'; try { sel.onchange(); } catch (e) { }
  golden('cpv_modehint_simple', G.sigOf($('pvModeHint'), L));

  // ---- the cell picker
  w.GameData.scanned = true; w.GameData.cellList = () => [];
  w.eval('var Favourites={sort:(k,l)=>l, star:()=>document.createElement("span")}; var CellMap={setFilter:()=>0, cellsByKey:new Map()};');
  try { w.openCellPicker(); } catch (e) { /* what the picker does after it is built needs the whole page */ }
  t.ok(!!$('mCell') && !!$('cellFilter'), 'the picker is built');
  golden('cpv_picker', G.sigOf($('mCell'), L));
  t.ok([...$('mCell').querySelectorAll('[id]')].map((e) => e.id).join() === 'cellCount,cellX,cellFilter,cellView,cellIntOnly,cellHeat,cellHeatPlugin,cellRegions,cellShowInt,cellList,cellMap,cellNone,cellCancel', 'the ids the page finds');
};
