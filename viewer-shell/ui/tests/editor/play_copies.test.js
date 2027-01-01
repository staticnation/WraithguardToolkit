/* An item's copies in Play (`WgCopies`, src/95_wg_play_menus.js): condition, uses and charge on the copy, a row for each
   different one, and the data going with it to the ground, a container, a merchant and back. */
'use strict';
const { page } = require('./harness');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/04_dom.js'], html: '<div id="vpwrap"></div>', globals: { toast() {} } });
  w.eval('var $=(s,r)=>(r||document).querySelector(s); var App={R:null}; var Engine={call:async()=>null, bytes:async()=>{ throw new Error("none"); }};');
  for (const f of ['95_wg_play_look.js', '95_wg_play_menus.js', '95_wg_play_services.js']) w.eval(src(f));
  const K = w.WgCopies, M = w.WgMenus, V = w.WgPlaySvc, J = JSON.stringify;
  M.D = { items: { sword: { id: 'sword', n: 'Sword', t: 'WEAP', st: 1, w: 10, v: 100, health: 100 }, arrow: { id: 'arrow', n: 'Arrow', t: 'WEAP', st: 12, w: 0.1, v: 1 },
    ring: { id: 'ring', n: 'Ring', t: 'CLOT', st: 8, w: 0.1, v: 50, ench: 'en' } }, ench: { en: { type: 2, charge: 40, cost: 5, fx: [] } } };
  const map = o => new w.Map(Object.entries(o));
  const A = { key: 'player', id: 'player', items: map({ sword: 3, arrow: 20 }), equipped: new w.Set(['sword', 'arrow']), _cond: map({ sword: 40 }), _tools: new w.Map(), _charge: new w.Map(),
    fight: {}, attr: new Array(8).fill(50), pcSkills: new Array(27).fill(30) };
  const placed = [], gone = new w.Set();
  w.WgScripts = { actors: new w.Map([['player', A]]), placed, _placeN: 0, disabled: gone, deleted: new w.Set(), inst: new w.Map(), posOf: () => [0, 0, 0], cellOf: () => '', actorOf: () => null };
  M.ownerOf = async () => '';
  const rows = (id, H, bare) => J(K.list(H || A, id, bare).map(x => [x.at, x.n, x.d && x.d.c != null ? x.d.c : null, x.worn]));

  t.ok(rows('sword') === '[["w",1,40,true],["f",2,null,false]]', 'the worn one and the two as new: ' + rows('sword'));
  t.ok(rows('arrow') === '[["",20,null,true]]', 'ammunition is worn whole: ' + rows('arrow'));
  t.ok(M.rows(A, 'all').filter(x => x.id === 'sword').length === 2, 'a tile each');

  // Another copy to hand: the one before keeps its condition.
  t.ok(M.equip(K.key('sword', 'f')) && !A._cond.has('sword') && rows('sword') === '[["w",1,null,true],[0,1,40,false],["f",1,null,false]]', 'a new one in hand: ' + rows('sword'));
  A._cond.set('sword', 0); A.equipped.delete('sword');
  t.ok(M.equip(K.key('sword', 'w')) === false && M.equip(K.key('sword', 0)) && A._cond.get('sword') === 40, 'the broken one is refused, the worn-down one is not');
  t.ok(rows('sword') === '[["w",1,40,true],[0,1,0,false],["f",1,null,false]]', 'the broken one is kept: ' + rows('sword'));

  // Dropped and picked up.
  t.ok(M.drop(K.key('sword', 0), 1) && placed.length === 1 && placed[0].data.c === 0 && A.items.get('sword') === 2, 'the broken one on the ground');
  await M.take({ key: placed[0].key, id: 'sword' });
  t.ok(rows('sword') === '[["w",1,40,true],[0,1,0,false],["f",1,null,false]]', 'and back as it was: ' + rows('sword'));

  // A placed item of the cell keeps its own condition (INTV), charge (XCHG) and soul (XSOL) when taken (r104 3).
  { const hadF = w.WgPlayFight; w.WgPlayFight = { refData: async () => ({ uses: 25, charge: 7 }) };
    const before = A.items.get('sword');
    await M.take({ key: 'cell:9', id: 'sword' });
    t.ok(A.items.get('sword') === before + 1 && K.list(A, 'sword').some(x => x.d && x.d.c === 25), 'a placed sword at 25 comes in at 25: ' + rows('sword'));
    w.WgPlayFight = { refData: async () => ({}) }; const b2 = A.items.get('sword');
    await M.take({ key: 'cell:10', id: 'sword' });
    t.ok(A.items.get('sword') === b2 + 1 && K.list(A, 'sword').filter(x => x.d && x.d.c === 25).length === 1, 'one with none comes in as new');
    // Put the count back where the rest of the test expects it.
    K.take(A, 'sword', 1, ''); K.take(A, 'sword', 1, K.list(A, 'sword').find(x => x.d && x.d.c === 25).at);
    if (hadF === undefined) delete w.WgPlayFight; else w.WgPlayFight = hadF; }

  // Into a container and out.
  const C = { key: 'c', id: 'chest', items: map({ sword: 1 }) };
  M.applyGear = () => {}; M._cont = { C, name: 'Chest', owner: '', o: {}, worth: 0 };
  t.ok(M.move(K.key('sword', 'w'), 1, false) && !A.equipped.has('sword') && !A._cond.has('sword') && rows('sword', C, true) === '[[0,1,40,false],["f",1,null,false]]', 'the worn one put away: ' + rows('sword', C, true));
  t.ok(M.move('sword', 2, true) && !C.items.has('sword') && A.items.get('sword') === 4, 'both taken');
  t.ok(rows('sword') === '[[0,1,0,false],[1,1,40,false],["f",2,null,false]]', 'each as it was: ' + rows('sword'));
  M._cont = null;

  // Repair: one copy.
  w.WgTalk = { open: false, player: () => A, draw() {} }; V.draw = () => {}; V.data = { items: { sword: { tag: 'WEAP', name: 'Sword', value: 100, health: 100 } }, gmst: {}, speaker: {} };
  t.ok(J(V.damaged()) === J([K.key('sword', 0), K.key('sword', 1)]), 'two to repair: ' + J(V.damaged()));
  V.setCondition(K.key('sword', 1), 70);
  t.ok(V.condOf(K.key('sword', 1)).now === 70 && V.condOf(K.key('sword', 0)).now === 0, 'only that one');

  // Barter: the price of the copy, and its data across and back.
  const m = { id: 'm', gold: 1000, base: 1000, stamp: 0, stock: new w.Map() }; m.items = m.stock;
  V.merchant = () => m; V.sources = []; V.price = v => v; V.canTrade = () => true; V.isCreature = () => true; V.addGold = () => {}; V.hours = () => 0; V.offeredStolen = () => false; V.gold = () => 1000;
  t.ok(V.worth('sell', K.key('sword', 1)) === 70 && V.worth('sell', K.key('sword', 'f')) === 100 && V.stackWorth('sell', 'sword', 4) === 270, 'by its condition');
  V.deal = { buy: new w.Map(), sell: new w.Map() };
  V.pick('sell', K.key('sword', 0), 1); V.pick('sell', K.key('sword', 1), 5);
  t.ok(J([...V.deal.sell.values()]) === '[1,1]', 'no more than the row has');
  t.ok(V.makeOffer(V.total()) === true && A.items.get('sword') === 2 && !V.damaged().length && m.stock.get('sword') === 2 && V.usedOn('sword').length === 2, 'both sold, as they were');
  const bad = V.rowsOf('buy', 'sword', 2).find(x => x.d.c === 70);
  t.ok(V.worth('buy', bad.key) === 70, 'the merchant asks by the condition too');
  V.pick('buy', bad.key, 1);
  t.ok(V.makeOffer(V.total()) === true && A.items.get('sword') === 3 && rows('sword') === '[[0,1,70,false],["f",2,null,false]]' && m.stock.get('sword') === 1, 'bought back: ' + rows('sword'));

  // A script takes: as new first. The last one gone, nothing is remembered.
  A.items.set('sword', 1);
  t.ok(rows('sword') === '[["",1,70,false]]' && A._cond.get('sword') === 70, 'the last one left is the one in use: ' + rows('sword'));
  A.items.delete('sword'); K.list(A, 'sword'); A.items.set('sword', 1);
  t.ok(rows('sword') === '[["",1,null,false]]', 'a later one is new: ' + rows('sword'));

  // The game's RemoveItem (`WgCopies.remove`, r73_reading_list §2.2): the worn one taken off, then copies with data of their
  // own first, the last such moving into the gap; as-new ones last.
  const H = { key: 'h', id: 'h', items: map({ sword: 5 }), equipped: new w.Set(['sword']), _cond: map({ sword: 10 }), _spare: map({ sword: [{ c: 20 }, { c: 30 }, { c: 40 }] }) };
  t.ok(rows('sword', H) === '[["w",1,10,true],[0,1,20,false],[1,1,30,false],[2,1,40,false],["f",1,null,false]]', 'five copies: ' + rows('sword', H));
  t.ok(K.remove(H, 'sword', 1) === 1 && !H.equipped.has('sword') && H.items.get('sword') === 4, 'taken off, one gone');
  t.ok(rows('sword', H) === '[["w",1,40,false],[0,1,20,false],[1,1,30,false],["f",1,null,false]]', 'the active one went, the last moved into its place: ' + rows('sword', H));
  t.ok(K.remove(H, 'sword', 2) === 2 && rows('sword', H) === '[["w",1,20,false],["f",1,null,false]]', 'two more with data: ' + rows('sword', H));
  t.ok(K.remove(H, 'sword', 1) === 1 && rows('sword', H) === '[["",1,null,false]]', 'the as-new one last: ' + rows('sword', H));
  t.ok(K.remove(H, 'sword', 9) === 1 && !H.items.has('sword') && !H._cond.has('sword') && !(H._spare.get('sword')), 'more than carried just stops');
  // No active copy with data: the first spare goes, the last takes its place; the worn as-new one stays, taken off.
  const G = { key: 'g', id: 'g', items: map({ sword: 4 }), equipped: new w.Set(['sword']), _spare: map({ sword: [{ c: 20 }, { c: 30 }, { c: 40 }] }) };
  t.ok(K.remove(G, 'sword', 1) === 1 && !G.equipped.has('sword') && J(G._spare.get('sword').map(x => x.c)) === '[40,30]' && G.items.get('sword') === 3, 'the first with data, the last into its place: ' + J(G._spare.get('sword')));
  // A sale or a move still takes as new first (`take`).
  const B = { key: 'b', id: 'b', items: map({ sword: 3 }), equipped: new w.Set(), _spare: map({ sword: [{ c: 20 }] }) };
  t.ok(K.take(B, 'sword', 1, '').ds.length === 0 && B._spare.get('sword').length === 1, 'take keeps as new first');

  // Charge.
  w.WgCombat = { chargeOf: (H, id, en) => (H._charge.has(id) ? H._charge.get(id) : en.charge) };
  A.items.set('ring', 2); A._charge.set('ring', 12);
  t.ok(J(K.list(A, 'ring').map(x => [x.n, x.d && x.d.q])) === '[[1,12],[1,null]]', 'the used ring beside the full one');
  t.ok(M.itemTip('ring', 1, K.view(A, 'ring', { q: 12 })).some(l => /12\/40/.test(l)) && M.itemTip('ring', 1, K.view(A, 'ring', null)).some(l => /40\/40/.test(l)), 'each tooltip its own');

  // ---- r104 3: a light's time left (INTV, XHLT) is its copy's data, as new at the record's light time, and prices it.
  M.D.items.torch = { id: 'torch', n: 'Torch', t: 'LIGH', w: 4, v: 20, time: 600, carry: true };
  t.ok(J(K.norm('torch', { c: 150 })) === '{"c":150}' && K.norm('torch', { c: 600 }) === null, 'time left under the light time is kept; at it, as new');
  V.data.items.torch = { tag: 'LIGH', name: 'Torch', value: 20, time: 600 };
  t.ok(V.worthWith('torch', { c: 150 }) === 5 && V.worthWith('torch', null) === 20, 'trunc(150 / 600 x 20) = 5, a new one 20 (0x5a46e0)');
};
