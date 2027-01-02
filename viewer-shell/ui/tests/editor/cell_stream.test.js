/* The game's exterior streaming (cs-ghidra/archive/r44_cells.md 1 and 5; src/18_cellpreview.js `GameStream`, `adjacentRings`,
   `adjacentSetting`): a fixed 3x3 drawn, recentred once the player is 1024 units into a neighbour (|local| >= 5120);
   within 2048 of the centre cell's border (|local| > 2048) the 5x5's outer cells on that side loaded, not drawn; the
   cells pill's 'game' is the default and is saved as such; the ring counts 0..3 keep their fixed squares. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const SRC = path.join(__dirname, '..', '..', 'src');
  const text = fs.readFileSync(path.join(SRC, '18_cellpreview.js'), 'utf8');
  const a = text.indexOf('/** The rings of neighbours to load'), b = text.indexOf('function cellLabel(t)');
  t.ok(a > 0 && b > a && text.slice(a, b).includes('const GameStream='), 'the functions are where the test looks');
  const loads = [];
  let scheduled = 0;
  const ctx = { Math, isFinite, App: { showAdjacent: 'game', mode: 'cell', R: null, _scene: null, cellSel: null },
    GameData: { grid: new Map([['1,0', { name: 'Seyda Neen' }]]) },
    CellData: { loadCell(t) { loads.push(t.x + ',' + t.y); return Promise.resolve({}); } },
    schedulePreview() { scheduled++; }, syncCellButton() {} };
  vm.createContext(ctx);
  vm.runInContext(text.slice(a, b).replace(/^const (\w+)=/mg, 'var $1='), ctx);
  const G = ctx.GameStream;
  const at = (cx, cy, lx, ly) => [cx * 8192 + 4096 + lx, cy * 8192 + 4096 + ly];   // a point by its offset from the middle

  // The setting: 'game' draws the 3x3 (one ring); the counts as before; saved as written.
  t.ok(ctx.adjacentRings() === 1, "'game' draws the 3x3: one ring");
  ctx.App.showAdjacent = 2; t.ok(ctx.adjacentRings() === 2, 'a ring count is itself');
  ctx.App.showAdjacent = true; t.ok(ctx.adjacentRings() === 1, 'an old true is one ring');
  // Play always builds the game's own cells (Static 2027-01-02): a pill at 3 rings is the 3x3 and its streaming in Play.
  ctx.App.showAdjacent = 3; ctx.WgPlay = { on: true };
  t.ok(ctx.adjacentRings() === 1 && ctx.adjacentNow() === 'game', "in Play the game's 3x3, whatever the pill says");
  // Options' Wider view (Static 2027-01-02): the pill's rings drawn about the 3x3, which still streams as the game's.
  ctx.WgPlayOptions = { wideView: () => true };
  t.ok(ctx.adjacentRings() === 3 && ctx.adjacentNow() === 'game', 'Wider view in Play: the pill\'s three rings drawn, streamed as the game');
  ctx.App.showAdjacent = 'game'; t.ok(ctx.adjacentRings() === 1, 'a pill at the game\'s own: the 3x3');
  ctx.App.showAdjacent = 1; t.ok(ctx.adjacentRings() === 1, 'a pill at one ring: the 3x3');
  ctx.App.showAdjacent = 3; ctx.WgPlayOptions = { wideView: () => false };
  t.ok(ctx.adjacentRings() === 1, 'off: the 3x3'); delete ctx.WgPlayOptions;
  ctx.WgPlay.on = false; t.ok(ctx.adjacentRings() === 3 && ctx.App.showAdjacent === 3, 'and the pill\'s own once Play is left');
  delete ctx.WgPlay; ctx.App.showAdjacent = true;
  t.ok(ctx.adjacentSetting('game') === 'game' && ctx.adjacentSetting('3') === 3 && ctx.adjacentSetting(9) === 3
       && ctx.adjacentSetting(false) === 0 && ctx.adjacentSetting(true) === 1 && ctx.adjacentSetting('x') === 0,
       "the saved value: 'game', or a count clamped to 0..3");
  const ui = fs.readFileSync(path.join(SRC, '09_ui.js'), 'utf8');
  t.ok(/showAdjacent:'game'/.test(ui), "the default is the game's streaming");
  const body = fs.readFileSync(path.join(SRC, '02_body.html'), 'utf8');
  t.ok((body.match(/<option value="game" selected/g) || []).length === 2, 'both cells selects offer it, selected');

  // Recentring: nothing inside the band, the cell under the player past it.
  t.ok(G.recentre(0, 0, ...at(0, 0, 5119, -5119)) === null, '1023 units into the neighbour: the centre stays');
  const r1 = G.recentre(0, 0, ...at(0, 0, 5120, 0));
  t.ok(r1 && r1.x === 1 && r1.y === 0, '1024 into the east neighbour: it is the centre');
  const r2 = G.recentre(3, -2, ...at(3, -2, -6000, -5200));
  t.ok(r2 && r2.x === 2 && r2.y === -3, 'past the band on both axes: the diagonal cell (floor of the position)');
  const r3 = G.recentre(0, 0, ...at(0, 0, 12000, 0));
  t.ok(r3 && r3.x === 1 && r3.y === 0 && G.recentre(0, 0, ...at(0, 0, 20000, 0)).x === 2, 'a jump: straight to the cell under the player');

  // The ring mask: strictly past 2048 from the middle.
  t.ok(G.mask(0, 0, ...at(0, 0, 2048, -2048)) === 0, 'exactly 2048 from the middle: no ring');
  t.ok(G.mask(0, 0, ...at(0, 0, 0, -2049)) === 1 && G.mask(0, 0, ...at(0, 0, 0, 2049)) === 2
       && G.mask(0, 0, ...at(0, 0, -2049, 0)) === 4 && G.mask(0, 0, ...at(0, 0, 2049, 0)) === 8, 'south 1, north 2, west 4, east 8');
  const sw = G.mask(0, 0, ...at(0, 0, -3000, -3000));
  t.ok(sw === (1 | 4 | 0x10), 'near the south-west corner: south, west and the corner between');
  const cells = new Set(G.ring(5, 5, sw).map(c => (c.x - 5) + ',' + (c.y - 5)));
  t.ok(cells.size === 7 && ['-1,-2', '0,-2', '1,-2', '-2,-1', '-2,0', '-2,1', '-2,-2'].every(k => cells.has(k)),
       "the outer ring's south and west middles and the corner: 7 of the 5x5's 16");
  const all = G.ring(0, 0, 0xff);
  t.ok(all.length === 16 && new Set(all.map(c => c.x + ',' + c.y)).size === 16
       && all.every(c => Math.max(Math.abs(c.x), Math.abs(c.y)) === 2), 'every bit: the 16 outer cells, once each');

  // The player: the eye walking or flying, the pivot orbiting; both about the scene's origin.
  const R = { nav: 'orbit', cam: { tx: 100, ty: -200 }, fly: { pos: [5000, 0, 0] } };
  t.ok(G.player(R, [4096, 4096]).join() === '4196,3896', 'orbiting: the pivot');
  R.nav = 'wasd'; t.ok(G.player(R, [4096, 4096]).join() === '9096,4096', 'walking or flying: the eye');

  // A tick: the ring is loaded into the cell cache; a recentre picks the cell and keeps the camera.
  ctx.App.showAdjacent = 'game';
  ctx.App._scene = { centre: { kind: 'ext', gx: 0, gy: 0 }, origin: [4096, 4096] };
  ctx.App.cellSel = { kind: 'ext', x: 0, y: 0 };
  ctx.App.R = { nav: 'orbit', cam: { tx: 3000, ty: 0 }, fly: { pos: [0, 0, 0] } };
  const t1 = G.tick();
  t.ok(t1 && t1.mask === 8 && loads.join(' ') === '2,-1 2,0 2,1', 'near the east border: the three east cells of the outer ring loaded');
  t.ok(G.tick() === null && loads.length === 3, 'the same mask again: nothing asked twice');
  ctx.App.R.cam.tx = 5200;
  const t2 = G.tick();
  t.ok(t2 && t2.recentre && ctx.App.cellSel.x === 1 && ctx.App.cellSel.name === 'Seyda Neen' && scheduled === 1
       && ctx.App._streamStep.key === '1,0', 'past the band: the next cell chosen, named, loaded as a stream step');
  t.ok(G.tick() === null && scheduled === 1, 'while the new 3x3 loads, no second step');
  ctx.App.showAdjacent = 1; ctx.App._scene.centre.gx = 1; ctx.App.R.cam.tx = 20000;
  t.ok(G.tick() === null, 'a ring count: no streaming');
  ctx.App.showAdjacent = 'game'; ctx.App.inspect = {};
  t.ok(G.tick() === null, 'the mesh editor: no streaming');

  // The rebuild keeps the camera on a stream step (before the arrows' carry).
  const s = text.indexOf('async function _rebuildCellPreview'), e = text.indexOf('// ---- terrain ----', s);
  const fn = text.slice(s, e);
  t.ok(fn.indexOf('else if(streamed)') > 0 && fn.indexOf('else if(streamed)') < fn.indexOf("arrivedVia==='arrow'){"),
       'a stream step keeps the camera, ahead of the arrows carrying it');
};
