/* The crosshair's tooltips (src/95_wg_play_menus.js `tipFor`, src/95_wg_play.js `tipFor` and `lockLine`;
   cs-ghidra/archive/r70_open_rows.md): an item lying in the world shows its whole tooltip as in the inventory, read off its own
   copy; a door or container shows "Lock Level: N" when locked and "Lock Level: Unlocked" when unlocked. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w } = page({ modules: ['src/04_dom.js', 'src/38_wg_cellkey.js', 'src/73_wg_scripts.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js'],
    html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>' });
  const S = w.WgScripts, P = w.WgPlay, M = w.WgMenus;
  w.App._scene = { cells: [{ kind: 'int', name: 'Room', refs: [] }], origin: [0, 0] };
  M.D = { items: { sword: { t: 'WEAP', id: 'sword', n: 'Iron Longsword', st: 1, w: 20, v: 100, health: 500, dmg: [1, 10, 2, 12, 3, 8] },
    'iron arrow': { t: 'WEAP', id: 'iron arrow', n: 'Iron Arrow', st: 12, w: 0.1, v: 1, dmg: [1, 2, 0, 0, 0, 0] },
    gold_001: { t: 'MISC', id: 'gold_001', n: 'Gold', w: 0, v: 1 }, gold_005: { t: 'MISC', id: 'gold_005', n: 'Gold', w: 0, v: 1 } },
    ench: {}, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {}, gmst: {}, effectNames: [],
    names: { chest: 'Chest', sword: 'Iron Longsword' } };
  const A = M.player();
  t.ok(A, 'the player');

  // ---- an item in the world: the whole tooltip, not only its name.
  A._cond = new w.Map([['sword', 3]]);   // the player's own sword, worn down: not the one on the floor
  const lying = M.tipFor({ id: 'sword', refKey: 'i1' }) || [];
  t.ok(lying[0] === 'Iron Longsword' && lying.includes('Weight: 20') && lying.includes('Value: 100') && lying.includes('Condition: 500/500') && lying.includes('Chop: 1 - 10'),
    'an aimed weapon: name, attacks, condition, weight and value: ' + J(lying));
  S.placed.push({ id: 'sword', key: 'scr:900', data: { c: 120 }, pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, cell: 'Room' });
  t.ok((M.tipFor({ id: 'sword', refKey: 'scr:900' }) || []).includes('Condition: 120/500'), 'a dropped one shows its own wear: ' + J(M.tipFor({ id: 'sword', refKey: 'scr:900' })));
  t.ok(P.tipFor({ obj: { id: 'sword', refKey: 'i1' } }).length === lying.length, 'the same through the Play tooltip');

  // ---- a world stack's count and a gold pile's amount in the name (cs-ghidra/archive/r74_todo_guesses.md 8.3, 0x590d90).
  t.ok((M.tipFor({ id: 'iron arrow', refKey: 'a1', count: 5 }) || [])[0] === 'Iron Arrow (5)', 'a world stack of 5 arrows: ' + J(M.tipFor({ id: 'iron arrow', refKey: 'a1', count: 5 })));
  t.ok((M.tipFor({ id: 'iron arrow', refKey: 'a2' }) || [])[0] === 'Iron Arrow', 'a single arrow: no count: ' + J(M.tipFor({ id: 'iron arrow', refKey: 'a2' })));
  t.ok(lying[0] === 'Iron Longsword', 'a single weapon: no count');
  t.ok((M.tipFor({ id: 'gold_005', refKey: 'g1', count: 3 }) || [])[0] === 'Gold (15)', 'three piles of five gold: its amount: ' + J(M.tipFor({ id: 'gold_005', refKey: 'g1', count: 3 })));
  t.ok((M.tipFor({ id: 'gold_001', refKey: 'g2' }) || [])[0] === 'Gold (1)', 'one gold coin: its amount, 1 too: ' + J(M.tipFor({ id: 'gold_001', refKey: 'g2' })));
  // Taking the stack gives the whole of it.
  const before = A.items.get('iron arrow') | 0;
  w.App._scene.cells[0].refs.push({ id: 'iron arrow', key: 'a1', count: 5 });
  await M.take({ id: 'iron arrow', refKey: 'a1', key: 'a1', count: 5 });
  t.ok((A.items.get('iron arrow') | 0) - before === 5, 'taking the stack of 5 gives 5: ' + ((A.items.get('iron arrow') | 0) - before));

  // ---- doors and containers: the lock row.
  const door = { refKey: 'd1', key: 'd1', doorDef: { name: 'Wooden Door' }, lock: { level: 20, locked: true }, door: null };
  t.ok(J(P.tipFor({ obj: door })) === '["Wooden Door","Lock Level: 20"]', 'a locked door: ' + J(P.tipFor({ obj: door })));
  S.unlockRef({ key: 'd1', _ref: { lock: door.lock } });
  t.ok(J(P.tipFor({ obj: door })) === '["Wooden Door","Lock Level: Unlocked"]', 'an unlocked door: ' + J(P.tipFor({ obj: door })));
  const plain = { refKey: 'd2', key: 'd2', doorDef: { name: 'Door' }, door: null };
  t.ok(J(P.tipFor({ obj: plain })) === '["Door"]', 'a door with no lock: no lock row');

  S.actorDefs.set('chest', { tag: 'CONT' });
  const chest = { id: 'chest', refKey: 'c1', key: 'c1', lock: { level: 35, locked: true } };
  t.ok(J(P.tipFor({ obj: chest })) === '["Chest","Lock Level: 35"]', 'a locked chest shows its level: ' + J(P.tipFor({ obj: chest })));
  S.unlockRef({ key: 'c1', _ref: { lock: chest.lock } });
  t.ok(J(P.tipFor({ obj: chest })) === '["Chest","Lock Level: Unlocked"]', 'an unlocked chest: ' + J(P.tipFor({ obj: chest })));
  P._words = { sLockLevel: 'Schlossstufe', sUnlocked: 'Offen' };
  t.ok(J(P.tipFor({ obj: chest })) === '["Chest","Schlossstufe: Offen"]', 'both words from the load order\'s GMSTs');
};
