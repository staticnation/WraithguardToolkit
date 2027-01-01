/* Play's Spellmaking and Enchanting (src/95_wg_play_craft.js, PLAY_PLAN.md P5) and Soultrap's gem: the running cost as the
   exe sums it and an enchantment's points (cs-ghidra/items_services_and_lists.md 12), the price, a made spell known and in the fight's tables, the effects
   offered (those of the spells known, by their MGEF flags), the cast types, the item's capacity, one's own chance and roll,
   the gem used (Azura's Star kept), the made item and its enchantment, a soul filling the smallest gem that holds it, and a
   filled gem's copy. Seeded rolls. */
'use strict';
const { page } = require('./harness');

const DATA = () => ({
  items: {
    dagger: { t: 'WEAP', id: 'dagger', n: 'Dagger', st: 0, w: 3, v: 10, health: 100, charge: 30, dmg: [1, 2, 1, 2, 1, 2] },
    arrow: { t: 'WEAP', id: 'arrow', n: 'Arrow', st: 12, w: 0.1, v: 1, charge: 5 },
    ring: { t: 'CLOT', id: 'ring', n: 'Ring', st: 8, w: 0.1, v: 50, charge: 200 },
    paper: { t: 'BOOK', id: 'paper', n: 'Paper', w: 0.1, v: 5, scroll: true, charge: 50 },
    misc_soulgem_petty: { t: 'MISC', id: 'Misc_SoulGem_Petty', n: 'Petty Soul Gem', w: 0.1, v: 10 },
    misc_soulgem_common: { t: 'MISC', id: 'Misc_SoulGem_Common', n: 'Common Soul Gem', w: 0.1, v: 60 },
    misc_soulgem_azura: { t: 'MISC', id: 'Misc_SoulGem_Azura', n: 'Azura\'s Star', w: 0.1, v: 300 },
    gold_001: { t: 'MISC', id: 'Gold_001', n: 'Gold', w: 0, v: 1 },
  },
  ench: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  spells: {
    fireball: { id: 'fireball', n: 'Fireball', type: 0, cost: 10, fx: [[14, -1, -1, 2, 0, 1, 10, 10]] },
    heal: { id: 'heal', n: 'Heal', type: 0, cost: 5, fx: [[75, -1, -1, 0, 0, 1, 5, 5]] },
    ward: { id: 'ward', n: 'Ward', type: 1, cost: 0, fx: [[3, -1, -1, 0, 0, 0, 5, 5]] },
  },
  // 14 Fire Damage (harmful, all ranges, both crafts); 75 Restore Health (all ranges, both); 3 Shield (an ability's, not a spell's)
  effects: { 14: { school: 2, cost: 5, flags: 0x10 | 0x1c0 | 0x600 }, 75: { school: 5, cost: 1, flags: 0x1c0 | 0x600 }, 3: { school: 0, cost: 2, flags: 0x1c0 | 0x600 } },
  souls: { rat: 10, golden_saint: 400 },
  names: { rat: 'Rat' },
  gmst: { fencumbrancestrmult: 5, feffectcostmult: 0.5, fspellmakingvaluemult: 7, fenchantmentvaluemult: 25, fenchantmentchancemult: 3,
    fenchantmentconstantdurationmult: 100, fenchantmentconstantchancemult: 0.5, isoulamountforconstanteffect: 400, fenchantmentmult: 0.1, fsoulgemmult: 3 },
  effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_items.js', 'src/95_wg_play_craft.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}}; var App={R:{}};
    var WgScripts={actors:new Map(), potionDefs:new Map(), mgefInfo:new Map(), spellDefs:new Map(), spellFx:new Map(), itemEnch:new Map(), weapons:new Map([['dagger', {kind:0, attack:[1,2,1,2,1,2]}]]),
      actorOf(x){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:new Array(8).fill(50), items:new Map(), equipped:new Set(), spells:new Set(['fireball', 'heal', 'ward']), pcSkills:new Array(27).fill(50), sheet:{skill:new Array(27).fill(50), attr:new Array(8).fill(50)}}; this.actors.set('player', A); } return A; },
      statsOf(A){ return A.sheet; }, say(){}};
    var used=[], rolls=[], sounds=[], said=[], chanceOf=[];
    var WgCombat={ft(){ return 1; }, r100(){ return rolls.length? rolls.shift() : 50; }, castChance(A, k){ chanceOf.push(WgScripts.spellDefs.get(k)); return 64.5; }};
    var WgPlayFight={used(i, a){ used.push([i, a]); }};
    var WgPlay={sound(id){ sounds.push(id); }, say(x){ said.push(x); }};
    var WgPlayOptions={takeOff:false, enchantTakeOff(){ return this.takeOff; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus, C = w.WgPlayCraft, S = w.WgScripts;
  await M.load();
  const A = M.player();

  // ---- the effects offered: those of the spells (type 0) known, by the MGEF flag of each craft
  t.ok(J(C.knownEffects(A, 0x200)) === '[14,75]' && J(C.knownEffects(A, 0x400)) === '[14,75]', 'Fire Damage and Restore Health; not the ability\'s Shield');
  t.ok(J(C.ranges(14, null)) === '[0,1,2]' && J(C.ranges(14, 1)) === '[0,1,2]' && J(C.ranges(75, 3)) === '[0]', 'ranges: the effect\'s own, constant self only');

  // ---- the running cost (r52_services 9): Fire Damage 10 for 1 s on Target
  const fire = { e: 14, skill: -1, attr: -1, range: 2, area: 0, dur: 1, lo: 10, hi: 10 };
  // spell: (5 x 0.05 x 1 + 5 x 0.1 x 20 x 0.5 x (1 + 1)) x 0.5 = 5.125, x 1.5 for Target = 7.6875
  t.ok(C.cost([fire], null) === 7.6875, 'a spell: ' + C.cost([fire], null));
  // on strike, on Touch: (0.25 + 5 x 0.1 x 20 x 0.5 x 1) x 0.5 = 2.625
  const touch = Object.assign({}, fire, { range: 1 });
  t.ok(C.cost([touch], 1) === 2.625, 'an enchantment on strike: ' + C.cost([touch], 1));
  // constant, area 0 and magnitudes 1: D 100 -> (0.05 + 0.1 x 2 x 0.5 x 100) x 0.5 = 5.025
  const heal = { e: 75, skill: -1, attr: -1, range: 0, area: 0, dur: 0, lo: 1, hi: 1 };
  t.ok(Math.abs(C.cost([heal], 3) - 5.025) < 1e-9, 'a constant effect: ' + C.cost([heal], 3));
  t.ok(C.cost([], null) === 0 && C.cost([Object.assign({}, heal, { lo: 0, hi: 0 })], 2) >= 1, 'the total at least 1 after an effect');
  t.ok(J(C.clamp({ e: 14, skill: 3, attr: 3, range: 0, area: 99, dur: 0, lo: 50, hi: 20 }, 1)) === '{"e":14,"skill":-1,"attr":-1,"range":0,"area":0,"dur":1,"lo":50,"hi":20}', 'the values kept in range: ' + J(C.clamp({ e: 14, skill: 3, attr: 3, range: 0, area: 99, dur: 0, lo: 50, hi: 20 }, 1)));

  t.ok(J(C.newEffect(14, null)) === '{"e":14,"skill":-1,"attr":-1,"range":1,"area":0,"dur":1,"lo":0,"hi":0}', 'a new effect: on Touch, 0 to 0');
  // an enchantment's points: the running sums added up: 2.625, then 2.625 + 2.625 = 5.25 -> trunc(2 + 5.25) = 7
  t.ok(C.points([touch], 1) === 2 && C.points([touch, touch], 1) === 7 && C.useCost(A, 7) === 4 && C.useCost(A, 1) === 1, 'points count the earlier effects again; the cast cost at Enchant 50 is 0.6 of them');

  // ---- Spellmaking: the checks, the price paid, the spell known and in the fight's tables
  C.smStart();
  const st = C.sm;
  t.ok(C.makeSpell(A, st, null) === 'noeffect', 'no effect');
  st.fx.push(fire);
  t.ok(C.makeSpell(A, st, null) === 'noname', 'no name');
  st.name = 'Flame';
  t.ok(C.chance(A, st.fx, C.cost(st.fx, null)) === 108, 'the chance: 2 x 50 - 7 + 10 + 5');
  A.items.set('gold_001', 50);
  t.ok(C.makeSpell(A, st, null) === 'gold' && A.items.get('gold_001') === 50, 'trunc(7 x 7.6875) = 53 gold: not enough');
  A.items.set('gold_001', 60); w.sounds.length = 0;
  const who = { gold: 0 };
  const sid = C.makeSpell(A, st, who);
  t.ok(/^wg_spell_\d+$/.test(sid) && A.items.get('gold_001') === 7 && who.gold === 53, 'paid to the speaker: ' + sid);
  t.ok(A.spells.has(sid) && M.rec('spells', sid).cost === 7 && J(M.rec('spells', sid).fx) === '[[14,-1,-1,2,0,1,10,10]]', 'known, cost 7');
  t.ok(w.sounds[0] === 'spellmake success', 'its sound');
  C.sm.fx.push({ e: 57, skill: -1, attr: -1, range: 1, area: 0, dur: 1, lo: 0, hi: 0 }); C.sm.name = 'None'; M.D.effects[57] = { school: 4, cost: 100, flags: 0x1cc | 0x200 }; A.items.set('gold_001', 900);
  t.ok(J(M.rec('spells', C.makeSpell(A, C.sm, null)).fx) === '[[57,-1,-1,1,0,1,1,1]]', 'no magnitude and no duration are 1 in the record');
  A.items.set('gold_001', 7);
  t.ok(J(S.spellDefs.get(sid)) === '{"kind":0,"cost":7,"flags":0,"effects":[[14,-1,2,0,1,10,10,-1]]}', 'the fight can cast it: ' + J(S.spellDefs.get(sid)));
  t.ok(M.magicRows(A).spells.some(x => x.id === sid), 'in the magic window');

  // ---- cast types and capacity
  t.ok(J(C.castTypes(M.item('dagger'))) === '[1,2]' && J(C.castTypes(M.item('dagger'), 400)) === '[1,2,3]' && J(C.castTypes(M.item('arrow'), 400)) === '[1]' && J(C.castTypes(M.item('ring'))) === '[2]' && J(C.castTypes(M.item('ring'), 400)) === '[2,3]' && J(C.castTypes(M.item('paper'))) === '[0]', 'cast types by item, constant with a soul of 400');
  t.ok(C.capacity(M.item('dagger')) === 3, 'capacity: 30 x fEnchantmentMult 0.1');

  // ---- Soultrap's gem: the smallest that holds the soul
  A.items.set('misc_soulgem_petty', 1); A.items.set('misc_soulgem_common', 1);
  const rat = { id: 'rat', tag: 'CREA', key: 'r1' };
  t.ok(C.gemFor(A, 10) === 'misc_soulgem_petty' && C.gemFor(A, 100) === 'misc_soulgem_common' && C.gemFor(A, 400) === null, 'petty holds 30, common 180');
  t.ok(C.trap(S, rat, { by: A }) === true && J(C.gems(A).map(g => [g.id, g.soul, g.value])) === '[["misc_soulgem_petty","rat",10]]', 'a rat\'s soul in the petty gem');
  t.ok(C.trap(S, { id: 'golden_saint', tag: 'CREA' }, { by: A }) === false && w.sounds.includes('conjuration hit'), 'no gem holds a golden saint here');
  { const tip = M.itemTip('misc_soulgem_petty', 1, w.WgCopies.view(A, 'misc_soulgem_petty', { s: 'rat' })), gem = M.item('misc_soulgem_petty');
    // r89 8: the soul's name in brackets in the gem's name, its value times the soul's (when it has weight).
    t.ok(/\(Rat\)$/.test(tip[0]) && (!(gem.w > 0) || tip.some(l => l === 'Value: ' + (gem.v * 10))), 'the filled gem\'s tooltip names its soul and values it: ' + JSON.stringify(tip)); }

  // ---- one's own enchanting: the checks, the chance, the roll
  A.items.set('dagger', 1);
  C.enStart(true, C.gems(A)[0].key);
  const en = C.en;
  w.said.length = 0;
  t.ok(C.makeEnchantment(A, { self: true, fx: [] }, null) === 'nogem' && C.makeEnchantment(A, en, null) === 'noeffect', 'the gem first, then an effect');
  en.fx.push(touch);
  t.ok(C.makeEnchantment(A, en, null) === 'toomuch', 'no item holds nothing');
  C.enItem(en, C.enchantable(A).find(x => x.id === 'dagger')); en.type = 1;
  t.ok(en.name === 'Dagger', 'the name box takes the item\'s name');
  en.name = '';
  t.ok(C.makeEnchantment(A, en, null) === 'noname', 'no name');
  en.name = 'Fire Dagger';
  t.ok(J(C.selfChances(A, en.fx, 1)) === '[57]' && J(C.selfChances(A, [touch, touch], 1)) === '[57,49]' && J(C.selfChances(A, [heal], 3)) === '[24]', 'chances: trunc(50 - 3 x 2.625) + 10 + 5; each effect\'s own; half for a constant one: ' + J(C.selfChances(A, [heal], 3)));
  en.fx.push(touch);
  t.ok(C.makeEnchantment(A, en, null) === 'toomuch' && A.items.get('misc_soulgem_petty') === 1, 'over the capacity of 3: nothing used');
  en.fx.pop();
  A.sheet.skill[9] = 0; M.D.souls.rat = 1;
  t.ok(C.makeEnchantment(A, en, null) === 'soul', 'a use of 2 from a soul of 1');
  A.sheet.skill[9] = 50; M.D.souls.rat = 10;
  w.WgCopies.take(A, 'dagger', 1, ''); w.WgCopies.give(A, 'dagger', 1, [{ c: 5 }]); en.item = C.enchantable(A).find(x => x.id === 'dagger').key;
  const eid = C.makeEnchantment(A, en, null, [56]);
  t.ok(/^wg_item_\d+$/.test(eid) && !A.items.has('dagger') && A.items.get(eid) === 1 && !A.items.has('misc_soulgem_petty'), 'made; the dagger and the gem gone: ' + eid);
  const r = M.item(eid), ench = M.rec('ench', r.ench);
  t.ok(r.n === 'Fire Dagger' && r.t === 'WEAP' && r.v === 10 && r.base === 'dagger', 'the new item, from the dagger');
  t.ok(ench.type === 1 && ench.cost === 2 && ench.charge === 10 && J(ench.fx) === '[[14,-1,-1,1,0,1,10,10]]', 'its enchantment: on strike, the soul\'s charge: ' + J(ench));
  t.ok(S.itemEnch.get(eid) === 'ench:' + r.ench && S.spellDefs.get('ench:' + r.ench).kind === 10 && S.weapons.get(eid).enchant === true, 'the fight strikes with it');
  t.ok(J(w.used.slice(-1)) === '[[9,2]]' && w.sounds.includes('enchant success'), 'Enchant use 2');

  // ---- failed: the gem goes, the item stays; Azura's Star comes back empty
  A.items.set('ring', 1); A.items.set('misc_soulgem_azura', 1);
  w.WgCopies.take(A, 'misc_soulgem_azura', 1, '');
  w.WgCopies.give(A, 'misc_soulgem_azura', 1, [{ s: 'rat' }]);
  C.enStart(true, C.gems(A)[0].key);
  Object.assign(C.en, { name: 'Ring', item: 'ring', type: 3, fx: [heal, heal] });
  M.D.souls.rat = 400;
  t.ok(C.makeEnchantment(A, C.en, null, [23, 99]) === 'failed' && A.items.get('ring') === 1 && A.items.get('misc_soulgem_azura') === 1 && !C.gems(A).length, 'the second effect failed: the ring kept, the star empty');

  // ---- a service: always made, the price paid
  w.WgCopies.take(A, 'misc_soulgem_azura', 1, '');
  w.WgCopies.give(A, 'misc_soulgem_azura', 1, [{ s: 'rat' }]);
  C.enStart(false, C.gems(A)[0].key);
  Object.assign(C.en, { name: 'Ring of Health', item: 'ring', type: 3, fx: [heal] });
  A.items.set('gold_001', 200);
  // trunc(25 x 5.025) = 125 gold
  const shop = { gold: 0 };
  const rid = C.makeEnchantment(A, C.en, shop, [99]);
  t.ok(/^wg_item_/.test(rid) && A.items.get('gold_001') === 75 && shop.gold === 125 && M.rec('ench', M.item(rid).ench).charge === 400 && M.rec('ench', M.item(rid).ench).cost === 5 && A.items.get('misc_soulgem_azura') === 1, 'bought; the soul is its charge, a constant effect too');

  // ---- a worn piece is offered, with the worn mark, for one's own and a service alike; made from, the game leaves its worn
  // entry on the freed copy, and Play's switch takes it off (cs-ghidra/archive/r73_reading_list.md §2.5; r90_magic_and_player.md §1)
  A.items.set('dagger', 2); A.equipped.add('dagger'); w.WgCopies.setActive(A, 'dagger', { c: 40 });
  w.WgCopies.take(A, 'misc_soulgem_common', 1, ''); w.WgCopies.give(A, 'misc_soulgem_common', 1, [{ s: 'rat' }]);
  const daggers = C.enchantable(A).filter(x => x.id === 'dagger');
  t.ok(daggers.length === 2 && daggers[0].equipped && J(daggers[0].d) === '{"c":40}' && !daggers[1].equipped, 'the worn dagger is a row of its own: ' + J(daggers.map(x => [x.key, x.equipped])));
  for (const self of [true, false]) {
    C.enStart(self, null);
    const body = w.document.createElement('div');
    C.drawEnchanting(body, self ? null : { draw() {} });
    const on = [...body.querySelectorAll('[data-el=MenuEnchantment_Item] option.on')].map(o => o.value);
    t.ok(J(on) === J([daggers[0].key]), (self ? 'one\'s own' : 'a service') + ': the worn one has the worn mark: ' + J(on));
  }
  M.styles();
  t.ok(/option\.on\{background:#3a2f16/.test(w.document.getElementById('wgMenuCss').textContent), 'the mark is the inventory\'s worn colors');
  const wornAgain = () => { A.items.set('dagger', 2); A.equipped.add('dagger'); A._wornGone = null; if (A._spare) A._spare.delete('dagger'); w.WgCopies.setActive(A, 'dagger', { c: 40 }); };
  const enchantWorn = (n) => {
    w.WgCopies.give(A, 'misc_soulgem_common', 1, [{ s: 'rat' }]);
    C.enStart(true, C.gems(A).find(g => g.id === 'misc_soulgem_common').key);
    Object.assign(C.en, { name: 'Worn Fire Dagger ' + n, item: C.enchantable(A).find(x => x.id === 'dagger' && x.equipped).key, type: 1, fx: [touch] });
    A._gearSig = 'x';
    return C.makeEnchantment(A, C.en, null, [0]);
  };
  // The game's way (the switch off, as at first): the worn entry stays, with nothing carried behind it.
  t.ok(w.WgPlayOptions.enchantTakeOff() === false, 'the switch is off at first');
  w.WgCopies.take(A, 'misc_soulgem_common', 9, '');
  const gid1 = enchantWorn(1);
  t.ok(/^wg_item_/.test(gid1) && A.items.get('dagger') === 1 && A.equipped.has('dagger') && w.WgCopies.wornGone(A, 'dagger') && !A.equipped.has(gid1), 'the game\'s way: the worn copy went, its worn entry stays');
  t.ok(J(w.WgCopies.active(A, 'dagger')) === '{"c":40}' && M.weaponInHand(A) === 'dagger', 'the entry keeps the gone copy\'s last data, and the dagger stays in hand');
  const left = M.rows(A, 'all').filter(x => x.id === 'dagger');
  t.ok(J(left.map(x => [x.equipped, x.d, x.count])) === '[[false,null,1]]' && left[0].key !== 'dagger', 'the one carried is not the worn one, as new, and named as a copy: ' + J(left.map(x => x.key)));
  let threw = '';
  try {
    M.applyGear(A); M.armor(A); M.itemTip('dagger', 1, A); M.figurePath(A); M.dollPath(A); M.encumber(A); C.enchantable(A); w.WgCopies.list(A, 'dagger'); M.rows(A, 'all');
  } catch (e) { threw = String(e && e.stack || e); }
  t.ok(!threw && M.armor(A) && M.itemTip('dagger', 1, A)[0] === 'Dagger', 'the figure, inventory, armor, tooltip and gear take it: ' + threw);
  // Putting the copy carried on takes the entry's place, as new (the id alone names a carried copy).
  t.ok(M.equip('dagger') && A.equipped.has('dagger') && !w.WgCopies.wornGone(A, 'dagger') && w.WgCopies.active(A, 'dagger') === null
    && J(M.rows(A, 'all').filter(x => x.id === 'dagger').map(x => [x.key, x.equipped])) === '[["dagger",true]]', 'the copy carried put on: worn, as new');
  // The only one, worn: the entry stays with none carried; nothing breaks, and the figure takes it off.
  A.items.set('dagger', 1); A._wornGone = null; w.WgCopies.setActive(A, 'dagger', { c: 40 });
  const gid2 = enchantWorn(2);
  threw = '';
  try {
    M.applyGear(A); M.armor(A); M.itemTip('dagger', 1, A); M.encumber(A); C.enchantable(A); M.rows(A, 'all'); w.WgCopies.state(A, 'dagger');
  } catch (e) { threw = String(e && e.stack || e); }
  t.ok(/^wg_item_/.test(gid2) && !A.items.has('dagger') && A.equipped.has('dagger') && w.WgCopies.wornGone(A, 'dagger') && !threw
    && !M.rows(A, 'all').some(x => x.id === 'dagger') && J(w.WgCopies.active(A, 'dagger')) === '{"c":40}', 'none carried: the entry stays, no row, nothing throws: ' + threw);
  t.ok(M.unequip('dagger') && !A.equipped.has('dagger') && !w.WgCopies.wornGone(A, 'dagger') && w.WgCopies.active(A, 'dagger') === null && A._wornGone === null, 'taken off on the figure: its data goes with it');
  // A script's RemoveItem takes the entry off first; a copy carried is the one removed.
  wornAgain(); enchantWorn(3);
  w.WgCopies.give(A, 'dagger', 1, [{ c: 20 }]);
  t.ok(w.WgCopies.remove(A, 'dagger', 1) === 1 && !A.equipped.has('dagger') && A._wornGone === null && A.items.get('dagger') === 1 && w.WgCopies.active(A, 'dagger') === null,
    'RemoveItem: the entry off first, its data with it; a copy carried removed: ' + J([A.items.get('dagger'), w.WgCopies.active(A, 'dagger'), A._spare && A._spare.get('dagger')]));
  // The last copy carried going (a drop, a sale) takes the entry off with it (TODO.md "Enchanting a worn item").
  wornAgain(); enchantWorn(4);
  t.ok(w.WgCopies.take(A, 'dagger', 1, 'f').n === 1 && !A.items.has('dagger') && !A.equipped.has('dagger') && A._wornGone === null, 'the last copy carried gone: the entry with it');

  // Play's fix (Options > Wraithguard, "Enchanting takes a worn piece off"): the piece comes off as it is used up.
  w.WgPlayOptions.takeOff = true;
  wornAgain();
  const wid = enchantWorn(5);
  t.ok(/^wg_item_/.test(wid) && A.items.get('dagger') === 1 && !A.equipped.has('dagger') && !A.equipped.has(wid) && A._gearSig === null && !w.WgCopies.wornGone(A, 'dagger'), 'switched on: the worn copy went and is taken off; the gear told');
  t.ok(w.WgCopies.active(A, 'dagger') === null && J(C.enchantable(A).filter(x => x.id === 'dagger').map(x => [x.equipped, x.d])) === '[[false,null]]', 'the one left is the other, as new');
  // The other copy picked: the worn one stays on.
  A.items.set('dagger', 2); A.equipped.add('dagger'); w.WgCopies.setActive(A, 'dagger', { c: 40 });
  w.WgCopies.give(A, 'misc_soulgem_common', 1, [{ s: 'rat' }]);
  const fresh = C.enchantable(A).find(x => x.id === 'dagger' && !x.equipped);
  C.enStart(true, C.gems(A).find(g => g.id === 'misc_soulgem_common').key);
  Object.assign(C.en, { name: 'Spare Fire Dagger', item: fresh.key, type: 1, fx: [touch] });
  t.ok(/^wg_item_/.test(C.makeEnchantment(A, C.en, null, [0])) && A.items.get('dagger') === 1 && A.equipped.has('dagger') && J(w.WgCopies.active(A, 'dagger')) === '{"c":40}', 'the as-new one made from: the worn one stays on, its condition kept');

  // ---- kept with the session
  const kept = C.save();
  t.ok(kept.spells[sid] && kept.items[eid] && kept.ench[M.item(eid).ench], 'the spell, item and enchantment kept');
};
