/* Play's cells (src/73_wg_scripts.js `scriptCells`, `cellNow`, `runsNow`, `overlay`, `cellsChanged`; src/95_wg_play_spawn.js
   `WgCellCache`, `arrived`; cs-ghidra/world_and_cells.md 2 and 4, script_runtime.md 10.4): the scripts of a cell left stop
   and keep their locals; an NPC that walked over the border, and what a script's Position or PositionCell sent to another
   cell, is drawn in the cell it is in now; the looping sounds stop at a jump; the cell cache's sizes from Morrowind.ini, the
   oldest cell the ring does not want let go with the page's record of it; a room's dead looked at on each entry, an exterior
   cell's only when it comes into the cache. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const SRC = path.join(__dirname, '..', '..', 'src');
  const setImmediate = globalThis.setImmediate;
  const load = (ctx, f) => vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8').replace(/^const (\w+)=/mg, 'var $1='), ctx);
  const ctx = { console, Math, JSON, Map, Set, Object, Array, String, Number, Infinity, isFinite, Error, parseInt, Promise,
    performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {} }, $: () => null, setTimeout: () => 0,
    inPlayMode: () => true,
    CellData: { actors: new Map(), cache: new Map() },
    App: { _scene: null, R: { cam: { tx: 0, ty: 0, tz: 0, dist: 1, az: 0, el: 0 } } } };
  vm.createContext(ctx);
  load(ctx, '73_wg_scripts.js');
  load(ctx, '95_wg_play_spawn.js');
  const S = ctx.WgScripts, C = ctx.WgCellCache;
  S.say = () => {}; S.on = true;
  const ext = (gx, gy, refs) => ({ kind: 'ext', gx, gy, refs: refs || [] });

  // ---- which scripts run: the cells of the scene, none before there is one
  const a = { key: 'a', id: 'lamp', cell: '0,0' }, b = { key: 'b', id: 'lamp', cell: '5,5' }, c = { key: 'c', id: 'lamp', cell: 'cave' };
  t.ok(S.scriptCells() === null && S.runsNow(b, S.scriptCells()), 'no scene: every script runs, as before');
  ctx.App._scene = { cells: [ext(0, 0), ext(1, 0)] };
  let on = S.scriptCells();
  t.ok(on.has('0,0') && on.has('1,0') && on.size === 2, "the scene's cells: " + [...on].join(';'));
  t.ok(S.runsNow(a, on) && !S.runsNow(b, on) && !S.runsNow(c, on), "a cell left (and a room not entered) runs no script");
  S.deleted.add('a'); t.ok(!S.runsNow(a, on), 'a deleted reference never runs'); S.deleted.delete('a');
  ctx.App._scene = { cells: [{ kind: 'int', name: 'Cave', refs: [] }] };
  on = S.scriptCells();
  t.ok(S.runsNow(c, on) && !S.runsNow(a, on), 'indoors: the room alone');

  // ---- which cell a reference is in now
  S.actorDefs.set('guard', { tag: 'NPC_' });
  S.moved.set('g', { pos: [5 * 8192 + 10, 100, 0] });
  t.ok(S.cellNow('g', '0,0', 'guard') === '5,0', 'an NPC outdoors is in the square it stands in');
  S.moved.set('l', { pos: [5 * 8192 + 10, 100, 0] });
  t.ok(S.cellNow('l', '0,0', 'lamp') === '0,0', 'SetPos does not move a thing between cells');
  S.moved.set('gi', { pos: [5 * 8192 + 10, 100, 0] });
  t.ok(S.cellNow('gi', 'cave', 'guard') === 'cave', 'one indoors stays in its room');
  S.placed.push({ key: 'scr:1', id: 'rat', pos: [8192 * 2 + 1, -1, 0], cell: '' }, { key: 'scr:2', id: 'rat', pos: [0, 0, 0], cell: 'cave' });
  t.ok(S.cellNow('scr:1', '', 'rat') === '2,-1' && S.cellNow('scr:2', '', 'rat') === 'cave', 'a placed thing: its square, or its room');

  // ---- moved to another cell: drawn there, gone from the one that lists it, its script with it
  ctx.App._scene = { cells: [ext(0, 0, [{ key: 'd', id: 'chest', pos: [1, 1, 0] }]), ext(1, 0)] };
  S.moveToCell({ key: 'd', id: 'chest' }, 'vivec, arena');
  t.ok(S._cellNow.get('d') === 'vivec, arena' && S._homeRef.get('d').home === '0,0', 'PositionCell: the room it is in now, and the cell that lists it');
  t.ok(S.elsewhere('d') && !S.runsNow({ key: 'd', id: 'chest', cell: '0,0' }, S.scriptCells()), 'not loaded: out of the picture, its script stopped');
  const room = S.overlay({ kind: 'int', name: 'Vivec, Arena', refs: [] });
  t.ok(room.refs.some(r => r.key === 'd'), 'the room draws it when the player goes in');
  t.ok(!S.overlay(ext(0, 0, [{ key: 'd', id: 'chest', pos: [1, 1, 0] }])).refs.some(r => r.key === 'd'), 'its own cell no longer does');
  ctx.App._scene = { cells: [{ kind: 'int', name: 'Vivec, Arena', refs: room.refs }] };
  t.ok(!S.elsewhere('d') && S.runsNow({ key: 'd', id: 'chest', cell: '0,0' }, S.scriptCells()), 'there, its script runs');

  const home = ext(0, 0, [{ key: 'g', id: 'guard', pos: [10, 10, 0] }]);
  S.moved.set('g', { pos: [8192 + 50, 20, 0], rot: [0, 0, 1] });
  t.ok(!S.overlay(home).refs.some(r => r.key === 'g'), 'an NPC that walked over the border leaves the cell that lists it');
  const next = S.overlay(ext(1, 0)).refs.find(r => r.key === 'g');
  t.ok(next && next.pos.join() === '8242,20,0' && next.home && next.home.pos.join() === '10,10,0', 'and is in the next, where it stands, its state the same key');
  ctx.inPlayMode = () => false;
  t.ok(S.overlay(home).refs.some(r => r.key === 'g'), 'outside Play the Preview draws it where the load order lists it');
  ctx.inPlayMode = () => true;

  // ---- the looping sounds at a change of cell
  const stopped = [];
  const loop = k => S.loops.set(k, { src: { stop() { stopped.push(k); } }, t: { key: k.split('|')[0] } });
  S._onSeen = null;
  S.cellsChanged(new Set(['0,0', '1,0']));
  loop('x|fire'); S.cellsChanged(new Set(['1,0', '2,0']));
  t.ok(!stopped.length && S.loops.has('x|fire'), 'a walk into the next square keeps them');
  S.cellsChanged(new Set(['cave']));
  t.ok(stopped.join() === 'x|fire' && !S.loops.size, 'a door or a teleport stops them');
  // A short jump that keeps a cell stops them too, but not the player's own; a jump inside the same room does not.
  stopped.length = 0; S.cellsChanged(new Set(['0,0', '1,0'])); loop('x|fire'); loop('player|hum'); S.jumped = true;
  S.cellsChanged(new Set(['1,0', '2,0']));
  t.ok(stopped.join() === 'x|fire' && S.loops.has('player|hum') && !S.jumped, 'a teleport into the next square stops all but the player\'s: ' + stopped);
  S.cellsChanged(new Set(['cave'])); loop('x|fire'); stopped.length = 0; S.jumped = true; S.cellsChanged(new Set(['cave']));
  t.ok(!stopped.length && S.loops.has('x|fire'), 'a jump inside the same room keeps them');
  // What someone of a cell left was playing or saying stops.
  S.actors.set('gone', { key: 'gone' }); S.playing.set('gone|#say', 1e12); S.playing.set('player|step', 1e12);
  S.cellsChanged(new Set(['5,5']));
  t.ok(!S.playing.has('gone|#say') && S.playing.has('player|step'), 'the voices of a cell left stop: ' + [...S.playing.keys()]);
  S.actors.delete('gone'); S.playing.clear(); S.loops.clear();

  // ---- the cache's sizes, as Morrowind.ini gives them
  const ini = s => JSON.stringify(C.sizes(s));
  t.ok(ini('') === '{"ext":25,"int":5}', 'none given: 25 and 5');
  t.ok(ini('[General]\nExterior Cell Buffer=32\r\nInterior Cell Buffer=10\n') === '{"ext":32,"int":10}', "the retail INI's 32 and 10");
  t.ok(ini('[General]\nexterior cell buffer = 4\nInterior Cell Buffer=0') === '{"ext":16,"int":1}', 'under the minimum: 16 and 1');
  t.ok(ini('[Weather]\nExterior Cell Buffer=40') === '{"ext":25,"int":5}', 'only [General] counts');

  // ---- the cells kept, the oldest unwanted let go with the page's record
  C.clear(); C.size = { ext: 16, int: 2 }; C._ini = true;
  const grid = (cx, cy) => { const cells = []; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) cells.push(ext(cx + x, cy + y)); return { cells, centre: ext(cx, cy) }; };
  ctx.CellData.cache.set('-1,-1', {}); ctx.CellData.cache.set('-1,-1|rv', {}); ctx.CellData.cache.set('9,9', {});
  C.enter(grid(0, 0));
  t.ok(C.ext.length === 9 && C.fresh.size === 9, 'the 3x3 is loaded');
  C.enter(grid(1, 0)); C.enter(grid(2, 0));
  t.ok(C.ext.length === 15 && !C.dropped, 'cells left stay while there is room');
  const sc = grid(3, 0); C.enter(sc);
  // Newest first (r106 4): each cell of the 3x3 goes in at the front, so the cells touched longest ago fall off the end.
  t.ok(C.ext.length === 16 && C.dropped === 2 && C.ext[0] === '4,1' && !C.has('-1,-1') && !C.has('-1,0') && C.has('-1,1') && C.has('0,-1'), 'full: the end falls off: ' + C.ext.join(';'));
  t.ok(!ctx.CellData.cache.has('-1,-1') && !ctx.CellData.cache.has('-1,-1|rv') && ctx.CellData.cache.has('9,9'), "the page's record goes with it, its variants too");
  t.ok(sc.cells.every(x => C.has(C.keyOf(x))), 'the 3x3 is never let go');
  ctx.GameStream = { last: { key: '3,0|8', cells: [{ x: 5, y: -1 }, { x: 5, y: 0 }, { x: 5, y: 1 }] } };
  C.ring(sc);
  // A ring cell goes in at place 9; for it the loader unloads, from place 9 up, the newest cell of the 5x5 no longer wanted.
  t.ok(C.has('5,0') && C.fresh.has('5,0') && C.ext.length === 16 && C.ext[9] === '5,1' && !C.has('1,1') && !C.has('1,0') && !C.has('1,-1') && C.has('0,0') && C.has('-1,1'), 'the ring loaded ahead is cached at place 9, the 5x5\'s newest unwanted let go for it: ' + C.ext.join(';'));
  t.ok(C.put('5,0', sc, true) === false && C.ext[10] === '5,0', 'a ring cell still wanted keeps its place');
  C.enter({ cells: [{ kind: 'int', name: 'A' }] }); C.enter({ cells: [{ kind: 'int', name: 'B' }] }); C.enter({ cells: [{ kind: 'int', name: 'C' }] });
  t.ok(C.int.join() === 'i:c,i:b', 'rooms: their own list, newest first, ' + C.int.join());
  C.enter({ cells: [{ kind: 'int', name: 'B' }] });
  t.ok(C.int.join() === 'i:b,i:c', 'a room entered again moves to the front: ' + C.int.join());
  t.ok(C.ext.length === 16, 'and the exterior grid is kept while in a room');

  // ---- r106 5: the overflow loot bag as a cell unloads (2 here for 2048)
  {
    const L = ctx.WgLootBag, keepMax = L.MAX, items = new Set(['iron_dagger', 'gold_001']);
    ctx.WgMenus = { rec: (t, id) => (t === 'items' && items.has(id) ? {} : null), stack: id => (/^gold_/.test(id) ? ['gold_001', 1] : [id, 1]) };
    L.MAX = 2; C.clear(); S.placed = []; S.moved.clear();
    const refs = [1, 2, 3, 4].map(i => ({ id: i === 4 ? 'gold_001' : 'iron_dagger', key: 'd' + i, pos: [i * 10, 0, 5], count: i === 4 ? 7 : 1 }));
    refs.push({ id: 'chest_small', key: 'box', pos: [0, 0, 0] });
    for (const r of refs) S.moved.set(r.key, { pos: r.pos.map((v, k) => v + (k === 2 ? 1 : 0)) });
    S.placed.push({ id: 'iron_dagger', key: 'scr:900', cell: '', pos: [7 * 8192 + 5, 7 * 8192 + 5, 0] });   // dropped: counted, never put in
    S.placed.push({ id: 'iron_dagger', key: 'scr:901', cell: '', pos: [5, 5, 0] });                          // dropped in another square: not counted
    S.moved.delete('d2');                                                              // not changed: read again from the file
    t.ok(L.unload('7,7', { refs }) === 2, 'past the count: two go in');
    const bag = S.placed.find(p => p.id === 'LootBag');
    t.ok(bag && bag.cell === '' && bag.pos.join() === '30,0,6', 'the bag on the overflowing one\'s spot: ' + JSON.stringify(bag && bag.pos));
    await new Promise(r => setImmediate(r));
    const B = S.actorOf({ key: bag.key, id: 'LootBag' }, true);
    t.ok(B.items.get('iron_dagger') === 1 && B.items.get('gold_001') === 7 && S.disabled.has('d3') && S.disabled.has('d4') && !S.disabled.has('d1') && !S.disabled.has('box'), 'in it with their counts, gone from the world: ' + JSON.stringify([...B.items]));
    S.moved.set('d1', { pos: [10, 0, 5] }); S.disabled.delete('d1');
    t.ok(L.unload('7,7', { refs }) === 1 && S.placed.filter(p => p.id === 'LootBag').length === 1, 'once there is a bag, every changed loose item goes in at each unload, into the same bag');
    // r116 5: changed is any setter of the reference, not only a move: d2, never moved, disabled and enabled again by a script.
    const self = { key: 'd2', id: 'iron_dagger' }, run = fn => S.call({ fn, args: [], ref: null, raw: fn }, { run: { script: 'x', locals: new Map() }, self });
    run('disable'); run('enable');
    t.ok(S._changed.has('d2') && !S.moved.has('d2') && !S.disabled.has('d2'), 'Disable and Enable mark it changed');
    t.ok(L.unload('7,7', { refs }) === 1 && S.disabled.has('d2'), 'an item a script disabled and enabled again, never moved, goes in too');
    S._changed.clear(); S.disabled.delete('d2');
    L.MAX = keepMax; S.placed = []; S.moved.clear(); for (const k of ['d1', 'd3', 'd4']) { S.disabled.delete(k); S.deleted.delete(k); } C.clear(); delete ctx.WgMenus;
  }

  // ---- whose dead are looked at as a scene stands
  const P = ctx.WgPlaySpawn, scanned = [];
  P.S = () => ({ seedDisabled() {} }); P.scan = c => scanned.push(P.cellKey(c)); P.lists = () => 0;
  C.clear(); C.size = { ext: 16, int: 5 }; P._in = new Set();
  P.arrived(grid(0, 0)); t.ok(scanned.length === 9, 'the first scene: all nine');
  scanned.length = 0; P.arrived(grid(1, 0));
  t.ok(scanned.sort().join() === '2,-1,2,0,2,1', 'a walk east: the three new cells, fresh in the cache: ' + scanned.join(';'));
  scanned.length = 0; P.arrived(grid(0, 0));
  t.ok(scanned.sort().join() === '-1,-1,-1,0,-1,1', 'walking back into cells still cached: their dead are looked at again: ' + scanned.join(';'));
  scanned.length = 0; P.arrived({ cells: [{ kind: 'int', name: 'Cave' }], centre: { kind: 'int', name: 'Cave' } });
  P.arrived(grid(0, 0)); P.arrived({ cells: [{ kind: 'int', name: 'Cave' }], centre: { kind: 'int', name: 'Cave' } });
  t.ok(scanned.filter(k => k === 'i:cave').length === 2 && scanned.filter(k => k !== 'i:cave').length === 9,
    'a room each time it is entered, and the grid after a door: ' + scanned.join(';'));
};
