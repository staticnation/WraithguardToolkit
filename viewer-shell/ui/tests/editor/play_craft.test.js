/* Play's Alchemy window (src/95_wg_play_craft.js, PLAY_PLAN.md P4): an apparatus clicked in the pack opens it with the best of
   each kind, the shared effects, the strength, magnitudes and durations with the retort, alembic and calcinator, the value,
   the checks in order, the roll, one of each ingredient used, the made potion a record of Play's own that stacks, is drunk
   from the pack and is kept with the session. The numbers are Play's guess after OpenMW (the game's routine is unread).
   Seeded rolls. */
'use strict';
const { page } = require('./harness');

const DATA = () => ({
  items: {
    mortar: { t: 'APPA', id: 'mortar', n: 'Mortar', st: 0, quality: 1, w: 2, v: 10 },
    mortar_bad: { t: 'APPA', id: 'mortar_bad', n: 'Bad Mortar', st: 0, quality: 0.5, w: 2, v: 5 },
    alembic: { t: 'APPA', id: 'alembic', n: 'Alembic', st: 1, quality: 1, w: 2, v: 10 },
    calcinator: { t: 'APPA', id: 'calcinator', n: 'Calcinator', st: 2, quality: 1, w: 2, v: 10 },
    retort: { t: 'APPA', id: 'retort', n: 'Retort', st: 3, quality: 0.5, w: 2, v: 10 },
    root: { t: 'INGR', id: 'root', n: 'Root', w: 1, v: 2, ingr: [[75, 23, 4, 79], [-1, -1, -1, -1], [-1, -1, -1, 0]] },
    leaf: { t: 'INGR', id: 'leaf', n: 'Leaf', w: 0.5, v: 2, ingr: [[75, 23, 79, -1], [-1, -1, -1, -1], [-1, -1, 3, -1]] },
    ash: { t: 'INGR', id: 'ash', n: 'Ash', w: 0.2, v: 2, ingr: [[4, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] },
    gold_001: { t: 'MISC', id: 'Gold_001', n: 'Gold', w: 0, v: 1 },
  },
  ench: {}, spells: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  // 75 Restore Health, 23 Damage Health (harmful), 4 Fire Shield (no cost here: left out), 79 Fortify Attribute (by attribute)
  effects: { 75: { school: 5, cost: 1, flags: 0 }, 23: { school: 1, cost: 8, flags: 0x10 }, 4: { school: 1, cost: 0, flags: 0 }, 79: { school: 5, cost: 1, flags: 0x2 } },
  gmst: { fencumbrancestrmult: 5, fpotionstrengthmult: 0.5, fpotiont1magmult: 1.5, fpotiont1durmult: 0.5, ialchemymod: 2, fwortchancevalue: 15 },
  effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_items.js', 'src/95_wg_play_craft.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}}; var App={R:{}};
    var WgScripts={actors:new Map(), potionDefs:new Map(), mgefInfo:new Map(),
      actorOf(x){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:new Array(8).fill(50), items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(50), sheet:{skill:new Array(27).fill(50), attr:new Array(8).fill(50)}}; this.actors.set('player', A); } return A; },
      statsOf(A){ return A.sheet; }};
    var drunk=[], used=[], rolls=[], sounds=[], said=[];
    var WgCombat={ft(){ return 1; }, r100(){ return rolls.length? rolls.shift() : 50; },
      drink(S, A, k){ drunk.push([k, S.potionDefs.get(k).effects]); const n=(A.items.get(k)||0)-1; if(n>0) A.items.set(k, n); else A.items.delete(k); },
      effects(){}};
    var WgPlayFight={gmst(n, d){ const v=WgMenus.D.gmst[n.toLowerCase()]; return v==null? d : v; }, used(i, a){ used.push([i, a]); }};
    var WgPlay={sound(id){ sounds.push(id); }, say(x){ said.push(x); }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus, C = w.WgPlayCraft;
  await M.load();
  const A = M.player();

  // ---- the apparatus: the best of each kind carried
  A.items.set('mortar', 1); A.items.set('mortar_bad', 1);
  t.ok(J(C.tools(A)) === '[{"id":"mortar","q":1},null,null,null]', 'the better mortar, no other apparatus: ' + J(C.tools(A)));
  t.ok(C.known(A) === 3, 'Alchemy 50 / fWortChanceValue 15: three effects known');

  // ---- the shared effects: 75 and 23 in both; Fortify Strength (79 on attribute 0) and Fortify Agility (79 on 3) differ
  t.ok(J(C.common(['root', 'leaf']).map(x => x.key)) === '["75:","23:"]', 'two shared effects; the two Fortify Attributes are not the same: ' + J(C.common(['root', 'leaf']).map(x => x.key)));
  t.ok(J(C.common(['root', 'ash']).map(x => x.key)) === '["4:"]', 'Fire Shield shared by Root and Ash');

  // ---- the numbers: x = (50 + 5 + 5) x mortar 1 x 0.5 = 30
  const T0 = C.tools(A);
  let p = C.brew(A, ['root', 'leaf'], T0);
  // 75: magnitude 30 / 1.5 / 1 = 20, duration 30 / 0.5 / 1 = 60; 23: 30 / 1.5 / 8 = 2.5 -> 3 (rounded), 7.5 -> 8
  t.ok(J(p.effects) === '[[75,-1,-1,0,0,60,20,20],[23,-1,-1,0,0,8,3,3]]' && p.value === 60 && p.weight === 0.75, 'mortar only: ' + J(p));
  t.ok(C.brew(A, ['root', 'ash'], T0).effects.length === 0, 'an effect with no base cost is left out');
  A.items.set('retort', 1); A.items.set('alembic', 1);
  p = C.brew(A, ['root', 'leaf']);
  // the retort adds 0.5 to the good effect (20.5 -> 21, 60.5 -> 61); the alembic alone halves the harmful one (1.25 -> 1, 3.75 -> 4)
  t.ok(J(p.effects) === '[[75,-1,-1,0,0,61,21,21],[23,-1,-1,0,0,4,1,1]]', 'with a retort and an alembic: ' + J(p.effects));
  A.items.set('calcinator', 1);
  p = C.brew(A, ['root', 'leaf']);
  // with the calcinator both add: good 20 + 1.5 = 21.5 -> 22, 60 + 1.5 = 61.5 -> 62; harmful 2.5 + 2 = 4.5 -> 5, 7.5 + 2 = 9.5 -> 10
  t.ok(J(p.effects) === '[[75,-1,-1,0,0,62,22,22],[23,-1,-1,0,0,10,5,5]]', 'with the calcinator too: ' + J(p.effects));
  A.items.delete('retort'); A.items.delete('alembic'); A.items.delete('calcinator');

  // ---- the window: an apparatus clicked in the pack
  A.items.set('root', 3); A.items.set('leaf', 2);
  await M.show();
  const tile = d.querySelector('[data-el="MenuInventory_Thing"][data-id="mortar"]');
  t.ok(!!tile, 'the mortar is in the pack');
  if (tile) tile.click();
  await new Promise(r => setTimeout(r, 0));
  t.ok(C.shownAlchemy() && d.querySelector('[data-el="MenuAlchemy"]'), 'the Alchemy window');
  t.ok(d.querySelector('[data-el="MenuAlchemy_mortar_slot"]').title.includes('Mortar'), 'the mortar in its slot');
  d.querySelector('[data-el="MenuAlchemy_thing"][data-id="root"]').click();
  t.ok(C.addIngredient('root') === false && J(C.alch.slots) === '["root",null,null,null]', 'an ingredient goes in once');

  // ---- the checks, in order
  w.said.length = 0;
  t.ok(C.create('') === 'noname' && /name/.test(w.said[0]), 'no name');
  t.ok(C.create('Draught') === 'few' && A.items.get('root') === 3, 'one ingredient: nothing used');
  d.querySelector('[data-el="MenuAlchemy_thing"][data-id="leaf"]').click();
  t.ok(d.querySelectorAll('[data-el="MenuAlchemy_effectarea"] > div').length === 2, 'the created effects listed');

  // ---- the roll: fails over the factor 60, one of each used either way
  w.rolls.push(61);
  t.ok(C.create('Draught') === 'failed' && A.items.get('root') === 2 && A.items.get('leaf') === 1 && w.sounds.includes('potion fail') && !w.used.length, 'failed: used up, no Alchemy practice');
  w.rolls.push(60);
  const id = C.create('Draught');
  t.ok(/^wg_potion_\d+$/.test(id) && A.items.get(id) === 1 && A.items.get('root') === 1 && !A.items.has('leaf'), 'made: ' + id);
  t.ok(J(w.used) === '[[16,0]]' && w.sounds.includes('potion success'), 'Alchemy use 0, the success sound');
  t.ok(J(C.alch.slots) === '["root",null,null,null]', 'the slot of an ingredient used up is cleared');
  const r = M.item(id);
  t.ok(r.t === 'ALCH' && r.n === 'Draught' && r.v === 60 && J(r.fx) === '[[75,-1,-1,0,0,60,20,20],[23,-1,-1,0,0,8,3,3]]' && /tx_potion_standard/.test(r.icon), 'its record: ' + J(r));

  // ---- the same potion again stacks on the same record
  A.items.set('leaf', 1); C.alch.slots = ['root', 'leaf', null, null];
  w.rolls.push(0);
  t.ok(C.create('Draught') === id && A.items.get(id) === 2, 'the same name and numbers: the same record');

  // ---- drunk from the pack as any potion
  t.ok(w.WgPlayItems.use(id) === true && w.drunk.length === 1 && J(w.drunk[0][1]) === '[[75,-1,0,0,60,20,20,-1],[23,-1,0,0,8,3,3,-1]]', 'drunk: ' + J(w.drunk));

  // ---- kept with the session, and put back when the records are read again
  const kept = J(C.save());
  M.D = null; C.made = { items: {}, spells: {}, ench: {} };
  C.load(JSON.parse(kept));
  await M.load();
  t.ok(M.item(id).n === 'Draught', 'the made record back after the records are read again');

  // ---- closed with Cancel, and with Esc
  C.closeAlchemy();
  t.ok(!C.shownAlchemy() && !C.alch, 'Cancel closes it');
  await C.alchemy();
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape' }));
  t.ok(!C.shownAlchemy(), 'Esc closes it');
};
