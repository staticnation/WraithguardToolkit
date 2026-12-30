/* Play's maps (src/95_wg_play_map.js, cs-ghidra/archive/r64_maps.md): the squares of a cell, an interior turned by its north
   marker, what was explored, which pictures are drawn, doors under the pointer, the world map's marks and what is kept. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const J = JSON.stringify, near = (a, b) => Math.abs(a - b) < 0.01;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_map.js'], html: '<div id="vpwrap"></div>', engine: () => ({}) });
  // Canvases that take every call and hold nothing.
  const g = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getImageData' ? (x, y, a, b) => ({ data: new Uint8ClampedArray(a * b * 4).fill(255) }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function () { return this._g || (this._g = g()); };
  w.eval(`var ImageData=function(d,w,h){ this.data=d; this.width=w; this.height=h; }; var POS=[100, 200, 0];
    var WgScripts={posOf:()=>POS, disabled:new Set(), deleted:new Set(), actors:new Map(), placed:[], spellDefs:new Map([['find', {effects:[[66, -1, 0, 0, 30, 10, 10]]}]])};
    var GameData={grid:new Map([['0,0', {x:0, y:0, name:'Seyda Neen', region:'r'}], ['1,0', {x:1, y:0, name:'', region:'r'}], ['-1,0', {x:-1, y:0, name:'Seyda Neen, Shore'}]])};
    var CellData={actors:new Map()}; var ASKED=[];
    var App={R:{cam:{az:0}, statics:[], mapPicture:async v=>{ ASKED.push(v); return {w:v.size, h:v.size, data:new Uint8ClampedArray(v.size*v.size*4)}; }}, _scene:null};`);
  const P = w.WgPlayMap, out = { centre: { kind: 'ext', gx: 0, gy: 0 }, origin: [0, 0], cells: [{ gx: 0, gy: 0, refs: [{ id: 'door', key: 'd1', pos: [100, 260, 0], door: { cell: 'A Shack', pos: [0, 0, 0] } }] }, { gx: 1, gy: 0, refs: [] }] };
  w.App._scene = out;

  // ---- outdoors: the cells are the squares
  t.ok(P.square(100, 200).key === '0,0' && P.square(-1, 8192).key === '-1,1', 'a square is a cell');
  t.ok(P.explore(100, 200) && !P.explore(120, 210) && P.explore(700, 200) && J([...P.seen.get('0,0')].slice(0, 2)) === '[3,0]', 'sixteen squares a side, each marked once: ' + J([...P.seen.get('0,0')]));
  t.ok(J(P.wanted().map(q => q.key)) === '["0,0","1,0"]', 'the cells loaded round the player, his first: ' + J(P.wanted().map(q => q.key)));
  await P.draw(P.wanted()[0]);
  const a = w.eval('ASKED[0]');
  t.ok(a.x === 4096 && a.y === 4096 && a.half === 4096 && !a.dry && J([...a.up]) === '[0,1]', 'the picture is over the middle of the cell, north up: ' + J([a.x, a.y, a.half, a.up]));
  t.ok(P.marked.has('0,0') && J(P.wanted().map(q => q.key)) === '["1,0"]', 'a named cell is marked on the world map, and drawn once');
  w.App._scene = Object.assign({}, out);
  t.ok(P.wanted().some(q => q.key === '0,0'), 'once more when the scene was built again');
  t.ok(P.blobs({ key: '1,0', x: 1, y: 0, u: 8192, v: 0 }).length === 2, 'a neighbor counts the blobs that reach over');
  t.ok(P.shown(100, 260) && !P.shown(9000, 100), 'uncovered where a picture and a blob are');
  // r77 2: a blob sits on its sub-square's south-west corner; indoors a place shows over 32 of 255, outdoors over 2.
  t.ok(P.blobs({ key: '0,0', x: 0, y: 0, u: 0, v: 0 }).some(([x, y]) => x === 0 && y === 0), 'the blob of the first sub-square is on its corner: ' + J(P.blobs({ key: '0,0', x: 0, y: 0, u: 0, v: 0 }).slice(0, 2)));
  { const keepSq = P.square, tin = { key: 'in', u: 0, v: 0, inside: true, mask: new Uint8Array(4096).fill(20) }; P.tiles.set('in', tin); P.square = () => ({ key: 'in', u: 0, v: 0 });
    const at20 = P.shown(10, 10); tin.mask.fill(33); const at33 = P.shown(10, 10); tin.inside = false; tin.mask.fill(3); const out3 = P.shown(10, 10);
    t.ok(!at20 && at33 && out3, 'indoors over 32, outdoors over 2: ' + J([at20, at33, out3]));
    P.square = keepSq; P.tiles.delete('in'); }
  // The console's ToggleFogOfWar and FillMap: a square shows whole, explored or not.
  { const t0 = P.tiles.get('0,0'); t0.mask.fill(0);
    t.ok(!P.shown(7000, 7000) && P.toggleFog() === true && t0.mask.every(x => x === 255) && P.shown(7000, 7000), 'ToggleFogOfWar shows the whole square');
    t.ok(P.toggleFog() === false && !P.noFog, 'and back');
    t0.mask.fill(0); const named = [...w.GameData.grid.values()].filter(c => c.name).length, was = new Set(P.marked);
    t.ok(P.markAll() === named && [...w.GameData.grid].every(([k, c]) => !c.name || P.marked.has(k)) && t0.mask.every(x => x === 0), 'FillMap marks every named place on the world map and uncovers no ground: ' + named);
    P.marked = was;
    P.put({ all: true }); t.ok(P.allSeen, 'a map kept by the older FillMap still shows whole'); P.put({ all: false }); t0.mask.fill(255); }

  // ---- the window: a door under the pointer, the world's names
  P.mode = 'local';
  const u = P.under(200, 148, 400, 300);
  t.ok(u.door && J(u.lines) === '["A Shack"]', 'a door within 15 pixels says where it leads: ' + J(u.lines));
  t.ok(P.under(300, 150, 400, 300).lines.length === 0, 'nothing further off');
  t.ok(P.show('seyda') === 2 && P.marked.has('-1,0'), 'ShowMap marks every cell whose name begins so');
  P.mode = 'world';
  t.ok(J(P.under(200, 150, 400, 300).lines) === '["Seyda Neen"]', 'the name of a marked cell on the world map');
  P.mode = 'local';

  // ---- Detect Key: 10 x 22.1 units
  w.WgMenus.D = { items: { k: { id: 'k', key: true }, s: { id: 's' } }, effects: {}, gmst: {} };
  const me = { key: 'player', on: [{ k: 'find', e: 66, left: 5 }] };
  w.WgScripts.actors.set('player', me);
  out.cells[0].refs.push({ id: 'k', key: 'k1', pos: [300, 200, 0] }, { id: 'k', key: 'k2', pos: [400, 200, 0] }, { id: 's', key: 's1', pos: [100, 200, 0] });
  t.ok(P.detect().length === 1, 'the near key alone: ' + P.detect().length);
  me.on = [];
  t.ok(P.detect().length === 0, 'none without the effect');

  // ---- the picture leaves out doors, items and lights as well as people (cs-ghidra/archive/r70_open_rows.md)
  { w.WgMenus.D.items.sword = { id: 'sword', t: 'WEAP' }; w.WgMenus.D.items.lantern = { id: 'lantern', t: 'LIGH' };
    const slots = {};
    w.WgPlaySpawn = { slot: key => slots[key] || (slots[key] = { batches: [{ id: key }], arr: new Float32Array(24).fill(1), i: 1 }) };
    const was = w.App._scene, at = { kind: 'ext', gx: 0, gy: 0 };
    w.App._scene = { centre: at, origin: [0, 0], cells: [{ gx: 0, gy: 0, refs: [
      { id: 'ex_door', key: 'dd', pos: [10, 10, 0], doorDef: { name: 'Door' } }, { id: 'Sword', key: 'sw', pos: [20, 10, 0] },
      { id: 'lantern', key: 'la', pos: [30, 10, 0] }, { id: 'rock', key: 'ro', pos: [40, 10, 0] }, { id: 'lamp2', key: 'l2', pos: [50, 10, 0] }] }] };
    const keys = () => w.eval('ASKED[ASKED.length-1]').hide.map(h => h.batches[0].id).sort().join();
    await P.draw({ key: '0,0', x: 0, y: 0, u: 0, v: 0 });
    t.ok(keys() === 'dd,la,sw', 'the door, the sword on the floor and the lantern are not drawn; the rock (a static) is: ' + keys());
    t.ok(w.eval('ASKED[ASKED.length-1]').hide.every(h => h.i === 1 && h.arr), 'each by its slot in the scene\'s batches');
    w.CellData.lights = new Map([['lamp2', {}]]);
    await P.draw({ key: '0,0', x: 0, y: 0, u: 0, v: 0 });
    t.ok(keys() === 'dd,l2,la,sw', 'a light the item table lacks is known by its LIGH record: ' + keys());
    delete w.CellData.lights; delete w.WgPlaySpawn;
    await P.draw({ key: '0,0', x: 0, y: 0, u: 0, v: 0 });
    t.ok(w.eval('ASKED[ASKED.length-1]').hide.length === 0, 'outside Play (no scene slots) nothing to leave out');
    w.App._scene = was; }

  // ---- indoors, the north marker a quarter turn
  w.App.R.statics = [{ groups: [{ b: [-500, -300, 0, 500, 300, 100] }] }];
  w.App._scene = { centre: { kind: 'int', name: 'A Shack' }, origin: [0, 0], cells: [{ refs: [{ id: 'NorthMarker', pos: [0, 0, 0], rot: [0, 0, Math.PI / 2] }, { id: 'door', key: 'd2', pos: [0, 0, 0], door: { cell: '', pos: [9000, 100, 0] } }] }] };
  t.ok(near(P.north(), Math.PI / 2) && near(P.uv([10, 0])[1], 10) && near(P.uv([0, 10])[0], -10), 'the marker\'s way is up: ' + J([...P.uv([10, 0]), ...P.uv([0, 10])]));
  const q = P.wanted();
  t.ok(q.length === 1 && q[0].key === 'int:a shack|0,0' && near(q[0].u, -4096), 'a small room is one square round its middle: ' + J(q));
  await P.draw(q[0]);
  const b = w.eval('ASKED[ASKED.length-1]');
  t.ok(b.dry && near(b.x, 0) && near(b.y, 0) && near(b.up[0], 1), 'without its water, turned: ' + J([b.x, b.y, b.up]));
  t.ok(near(P.outside()[0], 9000), 'on the world map the player is where the door leads');
  // The Mark spell's mark: on the map of its room, turned with it; not in another room or outside.
  w.WgPlay = { session: { mark: { cell: 'a shack', pos: [10, 0, 0], rot: [0, 0, 0] } } };
  const mk = P.markAt();
  t.ok(mk && near(mk.v, 10) && near(mk.u, 0), 'the mark in its room, at its place on the turned map: ' + J(mk));
  w.WgPlay.session.mark.cell = 'Elsewhere'; t.ok(P.markAt() === null, 'not in another room');
  w.WgPlay.session.mark.cell = ''; t.ok(P.markAt() === null, 'an outside mark is not on a room\'s map');
  t.ok(!P.worldMarkAt, 'the world map shows no mark, as the game\'s (0x5eb8c0)');
  delete w.WgPlay;
  P.explore(...P.uv([100, 200]));

  // ---- kept
  P.notes.set('0,0', [{ u: 1, v: 2, text: 'here' }]);
  P.keep();
  const seen = J([...P.seen].map(([k, s]) => [k, ...s]));
  for (const m of [P.seen, P.rooms, P.marked, P.notes, P.small]) m.clear();
  P._loaded = false; P.load();
  t.ok(J([...P.seen].map(([k, s]) => [k, ...s])) === seen && P.rooms.has('a shack') && P.marked.size === 2 && P.notes.get('0,0')[0].text === 'here' && P.small.has('0,0'), 'explored, notes and marks come back');
  P.forget();
  t.ok(!P.seen.size && !P.marked.size, 'another character starts with nothing');
};
