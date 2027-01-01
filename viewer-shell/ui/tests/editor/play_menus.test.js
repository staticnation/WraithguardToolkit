/* Play's menus (src/95_wg_play_menus.js, PLAY_PLAN.md P4): the inventory's filters and sort, the equip slots,
   the weight against Strength (cs-ghidra/archive/r16.md 4) and the windows' element names (cs-ghidra/archive/r46_tables.md Table A). */
'use strict';
const { page } = require('./harness');

/** A small load order's records, as `play_data` answers. */
const DATA = () => ({
  items: {
    sword: { t: 'WEAP', id: 'sword', n: 'Sword', st: 1, w: 20, v: 100, health: 500, dmg: [1, 10, 2, 12, 3, 8] },
    claymore: { t: 'WEAP', id: 'claymore', n: 'Claymore', st: 2, w: 27, v: 200, health: 900, dmg: [1, 20, 1, 21, 1, 16] },
    arrow: { t: 'WEAP', id: 'arrow', n: 'Arrow', st: 12, w: 0.1, v: 1, dmg: [1, 2, 1, 2, 1, 2] },
    shield: { t: 'ARMO', id: 'shield', n: 'Shield', st: 8, w: 15, v: 50, ar: 20, health: 400 },
    boots: { t: 'ARMO', id: 'boots', n: 'Iron Boots', st: 5, w: 20, v: 30, ar: 18, health: 200 },
    shoes: { t: 'CLOT', id: 'shoes', n: 'Shoes', st: 1, w: 3, v: 2 },
    lbracer: { t: 'ARMO', id: 'lbracer', n: 'Bracer', st: 9, w: 3, v: 5, ar: 10, health: 100 },
    lgaunt: { t: 'ARMO', id: 'lgaunt', n: 'Gauntlet', st: 6, w: 5, v: 9, ar: 10, health: 100 },
    ring_a: { t: 'CLOT', id: 'ring_a', n: 'Ring A', st: 8, w: 0.1, v: 10 },
    ring_b: { t: 'CLOT', id: 'ring_b', n: 'Ring B', st: 8, w: 0.1, v: 30, ench: 'e1' },
    ring_c: { t: 'CLOT', id: 'ring_c', n: 'Ring C', st: 8, w: 0.1, v: 20 },
    potion: { t: 'ALCH', id: 'potion', n: 'Potion', w: 1, v: 5, fx: [[75, -1, -1, 0, 0, 5, 1, 1]] },
    torch: { t: 'LIGH', id: 'torch', n: 'Torch', w: 2, v: 1, carry: true },
    gold_001: { t: 'MISC', id: 'Gold_001', n: 'Gold', w: 0, v: 1 },
    gold_005: { t: 'MISC', id: 'Gold_005', n: 'Gold', w: 0, v: 5 },
  },
  ench: { e1: { type: 3, fx: [] } }, spells: {}, effects: {}, races: { khajiit: { id: 'Khajiit', n: 'Khajiit', beast: true } }, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  gmst: { fencumbrancestrmult: 5, sinventory: 'Inventory' }, effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify, said = [];
  const { w, d, toasts } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_map.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var WgScripts={actors:new Map(), placed:[], _placeN:0, weapons:new Map(), actorOf(){ let A=this.actors.get('player'); if(!A){ A={attr:[40,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(30)}; this.actors.set('player', A); } return A; },
      posOf(){ return [10,20,30]; }, cellOf(){ return ''; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus;
  await M.load();
  t.ok(M.D && M.D.items.sword, 'play_data read');
  const A = M.player();
  for (const [id, n] of [['sword', 1], ['claymore', 1], ['arrow', 20], ['shield', 1], ['boots', 1], ['shoes', 1], ['lbracer', 1], ['lgaunt', 1], ['ring_a', 1], ['ring_b', 1], ['ring_c', 1], ['potion', 3], ['torch', 1], ['gold_001', 100]]) A.items.set(id, n);

  // ---- filters and sort
  const ids = (f, s) => M.rows(A, f, s).map(r => r.id);
  t.ok(J(ids('weapon')) === '["claymore","sword","arrow"]', 'weapons, then ammunition, each by name: ' + J(ids('weapon')));
  t.ok(J(ids('magic')) === '["ring_b","potion"]', 'magic: potions and anything enchanted: ' + J(ids('magic')));
  t.ok(ids('apparel').length === 8 && J(ids('misc')) === '["torch","gold_001"]', 'apparel and misc: ' + J([ids('apparel'), ids('misc')]));
  t.ok(ids('all').length === 14, 'all of them');
  // The game's order (r75 1.1): worn first, then the kinds, then the name with capitals before small letters; by name still there.
  t.ok(J(ids('all')) === '["claymore","sword","arrow","lbracer","lgaunt","boots","shield","ring_a","ring_b","ring_c","shoes","potion","torch","gold_001"]', 'the game\'s order: ' + J(ids('all')));
  A.equipped.add('shield');
  t.ok(ids('all')[0] === 'shield' && ids('all')[1] === 'claymore', 'what is worn comes first');
  A.equipped.delete('shield');
  const by = (...l) => l.map(([t2, name, st]) => ({ r: { t: t2, st }, name, id: name })).sort((a, b) => M.byGame(a, b)).map(x => x.name).join();
  t.ok(by(['REPA', 'a'], ['PROB', 'b'], ['MISC', 'c'], ['LIGH', 'd'], ['LOCK', 'e'], ['BOOK', 'f'], ['APPA', 'g'], ['INGR', 'h'], ['ALCH', 'i']) === 'i,h,g,f,e,d,c,b,a', 'potions, ingredients, apparatus, then the rest by record tag, the larger first');
  t.ok(by(['MISC', 'apple'], ['MISC', 'Zebra']) === 'Zebra,apple', 'a capital before a small letter');
  t.ok(ids('all', { by: 'name' })[0] === 'arrow', 'by name when asked');
  t.ok(J(ids('weapon', { by: 'weight', desc: true })) === '["claymore","sword","arrow"]', 'heaviest first');
  t.ok(J(ids('weapon', { by: 'value' })) === '["arrow","sword","claymore"]', 'cheapest first');

  // ---- equip slots
  const worn = () => [...A.equipped].sort().join();
  M.equip('sword'); M.equip('shield');
  t.ok(worn() === 'shield,sword', 'a one-handed sword and a shield: ' + worn());
  M.equip('claymore');
  t.ok(worn() === 'claymore', 'a two-handed weapon takes the sword and the shield off: ' + worn());
  M.equip('shield');
  t.ok(worn() === 'shield', 'a shield takes the two-handed weapon off: ' + worn());
  M.equip('torch');
  t.ok(worn() === 'torch', 'a torch is held in the shield\'s hand: ' + worn());
  A.equipped.clear();
  M.equip('boots'); M.equip('shoes');
  t.ok(worn() === 'shoes', 'shoes and boots share the feet: ' + worn());
  A.equipped.clear();
  M.equip('lbracer'); M.equip('lgaunt');
  t.ok(worn() === 'lgaunt', 'a bracer and a gauntlet share the hand: ' + worn());
  A.equipped.clear();
  M.equip('ring_a'); M.equip('ring_b'); M.equip('ring_c');
  t.ok(worn() === 'ring_b,ring_c', 'two rings, the first worn comes off: ' + worn());
  t.ok(M.equip('potion') === false && M.equip('gold_001') === false, 'a potion and gold are not worn');
  A.equipped.clear();
  M.equip('sword'); M.equip('arrow'); M.equip('shield'); M.equip('boots');
  const g = A.fight.gear;
  t.ok(g.weapon === 'sword' && g.ammo === 'arrow' && g.ammoCount === 20 && g.shield && w.WgScripts.weapons.get('sword').attack[3] === 12, 'the fight told: ' + J(g));
  t.ok(A.fight.armor.length === 2 && A.fight.armor.some(p => p.slot === 8 && p.rating === 20) && g.ar > 0, 'armor pieces against skill 30 (the base): ' + J(A.fight.armor) + ' ' + g.ar);
  A.race = 'Khajiit'; A.equipped.clear();
  t.ok(M.equip('boots') === false && M.equip('shoes') === false && !A.equipped.size, 'a beast race wears no boots or shoes');
  A.race = '';

  // ---- weight: the sum of weight x count against 5 x Strength
  const sum = 20 + 27 + 2 + 15 + 20 + 3 + 3 + 5 + 0.1 * 3 + 3 + 2;
  t.ok(Math.abs(M.burden(A) - sum) < 1e-9 && M.capacity(A) === 200, 'burden ' + M.burden(A) + ' of ' + M.capacity(A));
  M.encumber(A);
  t.ok(Math.abs(w.WgWalk.st.encumbrance - 100 * sum / 200) < 1e-9, 'the walk is told: ' + w.WgWalk.st.encumbrance);
  A.attr[0] = 10; M.encumber(A);
  t.ok(w.WgWalk.st.encumbrance > 100, 'over the capacity: over 100 percent, the body stops');
  A.attr[0] = 40;

  // ---- dropping
  A.equipped.clear(); M.equip('sword');
  t.ok(M.drop('sword', 1) && !A.items.has('sword') && !A.equipped.has('sword') && w.WgScripts.placed.length === 1, 'dropped: gone, unequipped and on the ground');
  M.drop('potion', 1);
  t.ok(A.items.get('potion') === 2, 'one of a stack');

  // ---- the window
  await M.show();
  t.ok(M.holds(), 'Menu Mode holds the world');
  for (const n of ['MenuInventory', 'MenuInventory_Weightbar', 'MenuInventory_ArmorRating', 'MenuInventory_FilterOnOff', 'MenuInventory_weapon_filter',
    'MenuInventory_apparel_filter', 'MenuInventory_magic_filter', 'MenuInventory_misc_filter', 'MenuInventory_button_layout', 'MenuInventory_scrollpane', 'MenuInventory_Thing', 'MenuInventory_count']) {
    t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);
  }
  d.querySelector('[data-el="MenuInventory_weapon_filter"]').click();
  t.ok([...d.querySelectorAll('[data-el="MenuInventory_Thing"]')].map(e => e.dataset.id).join() === 'claymore,arrow', 'the filter\'s click');
  d.querySelector('[data-id="claymore"]').click();
  t.ok(A.equipped.has('claymore') && d.querySelector('[data-id="claymore"]').classList.contains('on'), 'a click equips');
  const tip = M.itemTip('ring_b', 1, A);
  t.ok(tip[0] === 'Ring B' && tip.includes('Constant Effect') && tip.some(l => /Value: 30/.test(l)), 'the tooltip: ' + J(tip));
  // r89 8: a melee weapon's type with its skill and hands first, then chop, slash and thrust, then condition; ammunition
  // has no condition row; armor's weight row carries its class.
  { const ct = M.itemTip('claymore', 1, A), at = M.itemTip('arrow', 1, A);
    const iType = ct.findIndex(l => /^Type: Long Blade, Two Handed$/.test(l)), iChop = ct.findIndex(l => /^Chop: /.test(l)), iCond = ct.findIndex(l => /^Condition: /.test(l));
    t.ok(iType === 1 && iChop > iType && (iCond === -1 || iCond > iChop), 'a claymore\'s rows in the game\'s order: ' + J(ct));
    t.ok(!at.some(l => /^Condition: /.test(l)) && /^Type: Marksman$/.test(at[1]), 'an arrow: its skill, no hands, no condition: ' + J(at)); }
  { const keep = M.D.items.cuirass_x; M.D.items.cuirass_x = { t: 'ARMO', id: 'cuirass_x', n: 'Cuirass', w: 30, v: 100, health: 200, ar: 20, slot: 1, st: 1 };
    const tp = M.itemTip('cuirass_x', 1, A); M.D.items.cuirass_x = keep;
    t.ok(tp.some(l => /^Weight: 30 \((Light|Medium|Heavy)\)$/.test(l)) && tp.findIndex(l => /^Armor Rating/.test(l)) < tp.findIndex(l => /^Weight/.test(l)), 'armor: rating, condition, then the weight with its class: ' + J(tp)); }
  // r89 8: the weight only over 0, but a potion's always (and its value, with no weight, not).
  { const keep = M.D.items.pot0; M.D.items.pot0 = { t: 'ALCH', id: 'pot0', n: 'Weightless', w: 0, v: 5, fx: [] };
    const tp = M.itemTip('pot0', 1, A); if (keep === undefined) delete M.D.items.pot0; else M.D.items.pot0 = keep;
    t.ok(tp.includes('Weight: 0') && !tp.some(l => /^Value/.test(l)), 'a potion of weight 0 shows its weight and no value: ' + J(tp)); }
  // ---- stats: the class's majors and minors first
  Object.assign(A, { name: 'Ilen', cls: 'mine', level: 3, hp: 40, mp: 30, fp: 100, max: [50, 60, 200], factions: new Map([['guild', 1]]), reputation: 4 });
  M.D.classes.mine = { id: 'Mine', n: 'My Class', major: [0, 1, 2, 3, 4], minor: [5, 6, 7, 8, 9] };
  M.D.factions.guild = { n: 'The Guild', ranks: ['Recruit', 'Member'] };
  const groups = M.skillGroups(A);
  t.ok(J(groups[0][1]) === '[0,1,2,3,4]' && groups[2][1].length === 17 && groups[2][1][0] === 10, 'skill groups');
  M.draw();
  for (const n of ['MenuStat', 'MenuStat_left_main', 'MenuStat_health_layout', 'MenuStat_magica_layout', 'MenuStat_fatigue_layout', 'MenuStat_level_layout', 'MenuStat_race_layout',
    'MenuStat_class_layout', 'MenuStat_attribute_layout', 'MenuStat_attribute_layout_intellegence', 'MenuStat_attribute_layout_luck', 'MenuStat_major_layout', 'MenuStat_minor_layout',
    'MenuStat_misc_layout', 'MenuStat_faction_layout', 'MenuStat_Bounty_layout', 'MenuStat_scroll_pane', 'MenuMagic']) t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);
  t.ok(/My Class/.test(d.querySelector('[data-el="MenuStat_class_layout"]').textContent) && /The Guild.*Member/.test(d.querySelector('[data-el="MenuStat_faction_layout"]').textContent), 'class and faction rank');

  // ---- magic: powers, spells with cost and chance, used enchantments; a click readies one
  M.D.effects = { 14: { school: 2, cost: 5 }, 75: { school: 5, cost: 5 } };
  M.D.spells = { fire: { id: 'fire', n: 'Fire', type: 0, cost: 5, fx: [[14, -1, -1, 2, 0, 1, 10, 10]] }, power: { id: 'power', n: 'Power', type: 5, cost: 0, fx: [] }, gift: { id: 'gift', n: 'Gift', type: 1, cost: 0, fx: [] } };
  M.D.ench.use = { type: 2, cost: 5, charge: 50, fx: [] };
  M.D.items.amulet = { t: 'CLOT', id: 'amulet', n: 'Amulet', st: 9, w: 1, v: 1, ench: 'use' };
  A.items.set('amulet', 1); A.spells = new Set(['fire', 'power', 'gift']);
  const m = M.magicRows(A);
  t.ok(m.powers.length === 1 && m.spells.length === 1 && J(m.items.map(x => x.id)) === '["amulet"]', 'powers, spells and used items (a constant ring is not listed)');
  // The window's chance is the fight's own: (2 x 30 - 5 + 50/5 + 50/10) x (1.25 - 0.5 x 0.5), and 0 under Silence.
  w.eval(`WgScripts.spellDefs=new Map([['fire',{kind:0,cost:5,flags:0,effects:[[14,-1,2,0,1,10,10,-1]]}],['power',{kind:5,cost:0,flags:0,effects:[]}]]);
    WgScripts.mgefInfo=new Map([[14,{school:2,base:5}]]); var WgAI={gs:{ai:{fFatigueBase:1.25,fFatigueMult:0.5}}}; var WgMagic={quiet:false, silenced(){ return this.quiet; }};`);
  A.fight = { sheet: { attrs: A.attr }, skills: A.pcSkills };
  // (strict mode would keep the eval's names to itself: loaded here as one of the page's scripts)
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '../../src/92_wg_combat.js'), 'utf8').replace("'use strict';", '').replace(/^const WgCombat=/m, 'var WgCombat='));
  const C = w.WgCombat;
  t.ok(M.castChance(A, 'fire') === 70 && M.castChance(A, 'power') === 100 && M.castChance(A, 'fire') === C.castChance(A, 'fire'), 'chance: ' + M.castChance(A, 'fire'));
  M.draw();
  t.ok(/5\/70/.test(d.querySelector('[data-el="MenuMagic_spell"][data-id="fire"]').textContent), 'cost and chance as shown');
  w.eval('WgMagic.quiet=true');
  t.ok(M.castChance(A, 'fire') === 0, 'silenced: 0');
  w.eval('WgMagic.quiet=false');
  M.draw();
  d.querySelector('[data-el="MenuMagic_spell"][data-id="fire"]').click();
  t.ok(A.readySpell === 'fire' && d.querySelector('[data-el="MenuMagic_spell"][data-id="fire"]').classList.contains('on'), 'the spell is readied');
  d.querySelector('[data-el="MenuMagic_item"]').click();
  t.ok(A.readyMagic.kind === 'item' && A.readySpell === null, 'an enchanted item readied instead');

  // ---- the map's window (its drawing: play_map.test.js)
  M.draw();
  for (const n of ['MenuMap', 'MenuMap_panel', 'MenuMap_local', 'MenuMap_map_pane', 'MenuMap_switch', 'MenuMap_local_player']) t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);
  d.querySelector('[data-el="MenuMap_switch"]').click();
  for (const n of ['MenuMap_world', 'MenuMap_world_pane', 'MenuMap_world_player']) t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);

  M.close();
  t.ok(!M.holds() && d.getElementById('wgMenus').hidden, 'closed');
  // ---- a pinned window stays up outside Menu Mode and takes no clicks; Menu Mode back, all of them again.
  { const wasPlay = w.WgPlay; w.WgPlay = { on: true, session: { started: true } };
    await M.show();
    const pinB = d.querySelector('[data-pin="stats"]');
    t.ok(pinB && pinB.textContent === 'Pin', 'each window has its pin');
    pinB.click();
    t.ok(M.pinned().has('stats') && d.querySelector('[data-pin="stats"]').classList.contains('on'), 'pinned, and it says so');
    M.close();
    const root = d.getElementById('wgMenus');
    t.ok(!M.holds() && !root.hidden && root.classList.contains('pin-only') && root.querySelector('[data-win="stats"]') && !root.querySelector('[data-win="inventory"]'), 'closed: only the pinned window stays, the world not held');
    await M.show();
    t.ok(!root.classList.contains('pin-only') && root.querySelector('[data-win="inventory"]'), 'Menu Mode again: every window');
    M.pin('stats', false); M.close();
    t.ok(root.hidden && !M.pinned().size, 'let go: nothing stays');
    w.WgPlay = wasPlay; }
  // ---- MessageBox with buttons, and without: its time by its length, three at once
  w.WgPlay = { on: true, say: (x) => said.push(x), isLocked: () => false };
  const picked = [], msg = { text: 'Sure?', buttons: ['Yes', 'No'] };
  M.message(msg, i => { picked.push(i); M.message(null); });
  t.ok(M.holds(), 'the box holds the world');
  for (const n of ['MenuMessage', 'MenuMessage_message', 'MenuMessage_button_layout', 'MenuMessage_button']) t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);
  d.querySelectorAll('[data-el="MenuMessage_button"]')[1].click();
  t.ok(J(picked) === '[1]' && !M.holds() && !d.querySelector('[data-el="MenuMessage"]'), 'the button answers and the box goes');
  t.ok(M.noteTime('x'.repeat(30)) === 3000, 'length x 0.1 s');
  for (const x of ['one', 'two', 'three', 'four']) M.notify(x.repeat(20));
  t.ok(d.querySelectorAll('[data-el="MenuNotify"]').length === 3 && !/^one/.test(d.querySelector('[data-el="MenuNotify"]').textContent), 'three slots, the oldest gone');

  // ---- a container: take, put, and the theft of an owned one
  const crimes = [];
  w.WgScripts.commitCrime = (type, o) => crimes.push([type, o.value]);
  w.WgScripts.actorDefs = new w.Map([['chest', { tag: 'CONT' }]]);
  w.WgScripts.inst = new w.Map(); w.WgScripts.disabled = new w.Set(); w.WgScripts.deleted = new w.Set();
  const chest = { items: new w.Map([['sword', 1], ['gold_005', 3]]) };
  const actorOf = w.WgScripts.actorOf.bind(w.WgScripts);
  w.WgScripts.actorOf = (x, q) => (x && x.key === 'c1' ? chest : actorOf(x, q));
  w.listCellRefs = async () => ({ rows: [['c1', 'chest', 'CONT', [0, 0, 0], '', 'fargoth', false]] });
  w.App._scene = { cells: [{ kind: 'int', name: 'Room', refs: [{ key: 'c1', id: 'chest', pos: [0, 0, 0] }, { key: 'i1', id: 'sword', pos: [1, 0, 0] }] }] };
  A.items.clear(); A.equipped.clear();
  t.ok(M.kindAt({ id: 'chest', refKey: 'c1' }) === 'container' && M.kindAt({ id: 'sword', refKey: 'i1' }) === 'item', 'what is under the crosshair');
  // The player's body as the engine is asked for it.
  M.D.races = Object.assign({}, M.D.races, { elf: { id: 'Elf', n: 'Elf' } });
  t.ok(M.figurePath({ race: 'elf', sex: 'f', head: 'h1', hair: 'r1', equipped: new Set(['sword', 'shield', 'a|b']) }) === '__npc/player?look&race=Elf&f&head=h1&hair=r1&worn=shield|sword&drawn'
    && !M.figurePath({ race: 'elf', equipped: new Set(['sword']) }, false).includes('drawn') && M.figurePath({ race: 'none' }) === '', 'the player\'s mesh name');
  // The paper doll (r77 3): the weapon in its hand; a two-handed weapon takes the shield (and a carried light) off the figure.
  {
    const elf = eq => ({ race: 'elf', equipped: new Set(eq) });
    const one = M.dollPath(elf(['sword', 'shield']));
    M.D.items.claymore2 = { t: 'WEAP', id: 'claymore2', n: 'Claymore', st: 2 };
    const two = M.dollPath(elf(['claymore2', 'shield']));
    t.ok(/&drawn/.test(one) && /shield/.test(one) && /&drawn/.test(two) && !/shield/.test(two), 'the doll: a one-handed sword keeps the shield, a claymore clears it: ' + J([one, two]));
    delete M.D.items.claymore2;
    // r117 3: a lockpick's or probe's "type" is the 25th character of its name: up to 24 keeps the shield, longer clears it.
    M.D.items.pick24 = { t: 'LOCK', id: 'pick24', n: "Secret Master's Lockpick" };
    M.D.items.probe25 = { t: 'PROB', id: 'probe25', n: "Secret Master's Probe Kit" };
    const p24 = M.dollPath(elf(['pick24', 'shield'])), p25 = M.dollPath(elf(['probe25', 'shield']));
    t.ok(M.slotOf(M.item('pick24')) === 'weapon' && /shield/.test(p24) && !/shield/.test(p25), 'the doll: a tool named in 24 characters keeps the shield, a longer name clears it: ' + J([p24, p25]));
    delete M.D.items.pick24; delete M.D.items.probe25;
  }
  // The crosshair's tooltip: names, never ids once the records are read.
  M.D.names = { chest: 'Barrel', lever: 'Lever', rock: '' };
  t.ok(JSON.stringify([M.tipFor({ id: 'chest', refKey: 'c1' }), M.tipFor({ id: 'Lever', refKey: 'l' }), M.tipFor({ id: 'rock', refKey: 'r' }), M.tipFor({ id: 'wall', refKey: 'w' })]) === '[["Barrel"],["Lever"],null,null]', 'the tooltip says names');
  const pane0 = (n) => d.querySelector('[data-el="' + n + '"]');
  await M.container({ id: 'chest', refKey: 'c1' });
  for (const n of ['MenuContents', 'MenuContents_scrollpane', 'MenuContents_Thing', 'MenuContents_takeallbutton', 'MenuContents_closebutton', 'MenuContents_EncumbranceBar']) t.ok(d.querySelector('[data-el="' + n + '"]'), 'element ' + n);
  d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="1"]').click();
  t.ok(A.items.get('sword') === 1 && !chest.items.has('sword') && !crimes.length, 'taken; the theft waits for the menu to close: ' + J(crimes));
  d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="0"]').click();
  t.ok(!A.items.has('sword') && chest.items.get('sword') === 1 && !crimes.length, 'put back');
  // ---- Companion Share (cs-ghidra/archive/r73_reading_list.md 2.3): a companion's things as a container, no theft, its weight bar and the
  // profit, which starts from the script's minimumProfit, goes up by what is given and down by what is taken, is written
  // back as the share ends, and below 0 brings the game's warning first.
  { const kept = M._cont, v = +M.item('sword').v || 0, mp = { kind: 'float', v: 30 }, inst = { locals: new Map([['minimumprofit', mp]]) }, warn = () => d.querySelector('[data-dlg="MenuCompanionWarning"]');
    let backs = 0; const back = () => backs++;
    t.ok(v === 100 && await M.share({ key: 'c1', id: 'chest' }, 'Mia', inst, back) === true && M._cont.share && !M._cont.owner && pane0('MenuContents_CompanionEncumbrance') && /Profit: 30/.test(pane0('MenuContents_Profit').textContent), 'opens with the companion\'s weight and the profit from minimumProfit');
    d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="1"]').click();
    t.ok(A.items.get('sword') === 1 && M._cont.profit === 30 - v && !M._cont.worth && new RegExp('Profit: ' + (30 - v)).test(pane0('MenuContents_Profit').textContent), 'taking is no theft, and takes its value from the profit: ' + M._cont.profit);
    pane0('MenuContents_closebutton').click();
    t.ok(warn() && M._cont && M._cont.share && backs === 0 && mp.v === 30, 'below 0, leaving brings the warning first and the share stays');
    t.ok(/below 0|mercenary/i.test(warn().textContent) && warn().querySelectorAll('[data-el="MenuMessage_button"]').length === 2, 'the warning and its two buttons: ' + warn().textContent);
    warn().querySelectorAll('[data-el="MenuMessage_button"]')[1].click();
    t.ok(!warn() && M._cont && M._cont.share, 'the second button goes back to the share');
    d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="0"]').click();
    t.ok(M._cont.profit === 30 && chest.items.get('sword') === 1, 'giving adds its value: ' + M._cont.profit);
    d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="1"]').click();
    // The first answer writes the profit back, closes the share and ends the talk (r73_reading_list 2.3): the dialogue does not come back.
    let ends = 0; const talk0 = w.WgTalk; w.WgTalk = { open: true, close() { ends++; this.open = false; } };
    pane0('MenuContents_closebutton').click(); warn().querySelectorAll('[data-el="MenuMessage_button"]')[0].click();
    t.ok(!warn() && !M._cont && backs === 0 && ends === 1 && mp.v === 30 - v, 'the first button leaves all the same: the profit written back to minimumProfit, the talk ended: ' + mp.v);
    if (talk0 === undefined) delete w.WgTalk; else w.WgTalk = talk0;
    await M.share({ key: 'c1', id: 'chest' }, 'Mia', inst, back);
    d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="0"]').click();
    t.ok(M._cont.profit === 30 && /Profit: 30/.test(pane0('MenuContents_Profit').textContent), 'the next share starts from what was written back: ' + M._cont.profit);
    pane0('MenuContents_closebutton').click();
    t.ok(!warn() && !M._cont && backs === 1 && mp.v === 30 && chest.items.get('sword') === 1 && !A.items.has('sword'), 'at 0 or above it closes at once, writes back and the dialogue comes back');
    // A companion script with no minimumProfit: no profit shown, and (a guess, TODO.md "Companion Share") no warning below 0.
    await M.share({ key: 'c1', id: 'chest' }, 'Mia', { locals: new Map() }, back);
    t.ok(!pane0('MenuContents_Profit') && pane0('MenuContents_CompanionEncumbrance'), 'no minimumProfit: the weight bar but no profit');
    d.querySelector('[data-el="MenuContents_Thing"][data-id="sword"][data-take="1"]').click();
    pane0('MenuContents_closebutton').click();
    t.ok(!warn() && !M._cont && backs === 2, 'below 0 with no minimumProfit: it closes with no warning');
    A.items.delete('sword'); chest.items.set('sword', 1);
    M._cont = kept; M.drawContainer(); }
  // ---- the prison's chest (cs-ghidra/archive/r73_reading_list.md 2.6): only the stolen_goods the goods were confiscated into gives them back.
  { const kept = M._cont, boxes = { sg2: { items: new w.Map() }, 'Morrowind.esm:7': { items: new w.Map() } }, ao = w.WgScripts.actorOf;
    w.WgScripts.actorOf = (x, q) => (x && boxes[x.key] ? boxes[x.key] : ao(x, q));
    A._confiscated = new w.Map([['morrowind.esm:7', new w.Map([['cup', 2]])]]); A._confData = new w.Map([['morrowind.esm:7', new w.Map([['cup', ['d']]])]]);
    await M.container({ id: 'stolen_goods', refKey: 'sg2' });
    t.ok(!boxes.sg2.items.size && A._confiscated.has('morrowind.esm:7'), 'another stolen_goods is a plain container');
    await M.container({ id: 'stolen_goods', refKey: 'Morrowind.esm:7' });
    t.ok(boxes['Morrowind.esm:7'].items.get('cup') === 2 && !A._confiscated.size && !A._confData.size, 'the chest they went into gives them back');
    await M.container({ id: 'stolen_goods', refKey: 'Morrowind.esm:7' });
    t.ok(boxes['Morrowind.esm:7'].items.get('cup') === 2, 'once');
    w.WgScripts.actorOf = ao; A._confiscated = null; A._confData = null;
    M._cont = kept; M.drawContainer(); }
  // ---- drag and drop: where a let-go lands, and a stack asking how many.
  const pane = (n) => d.querySelector('[data-el="' + n + '"]');
  t.ok(M.targetOf(pane('MenuContents_scrollpane')) === 'cont' && M.targetOf(pane('MenuInventory_scrollpane')) === 'pack' && M.targetOf(pane('MenuContents_closebutton')) === null
    && M.targetOf(d.getElementById('vpwrap')) === 'world' && M.targetOf(null) === 'world', 'the panes, another window\'s part and the world told apart');
  const row = (id, of) => M.rows(of ? { items: of.items, of } : A, 'all', { by: 'name' }).find(x => x.id === id);
  M.pickUp(row('sword', chest), 'cont', null);
  t.ok(d.querySelector('body > img.mi') && await M.letGo('pack', false) === true && A.items.get('sword') === 1 && !chest.items.has('sword') && !d.querySelector('body > img.mi') && M.justDragged(),
    'one sword dragged from the chest to the pack: taken, no count asked, the picture gone, the click after it ignored');
  M.pickUp(row('sword'), 'pack', null); await M.letGo(null, false);
  t.ok(A.items.get('sword') === 1, 'let go over another window: nothing happens');
  A.items.set('potion', 5);
  M.pickUp(row('potion'), 'pack', null);
  let asked = M.letGo('cont', false);
  await new Promise(r => setTimeout(r, 0));
  const q = pane('MenuQuantity');
  t.ok(q && pane('MenuQuantity_amount').textContent === '5' && pane('MenuQuantity_scrollbar').max === '5' && pane('MenuQuantity_scrollbar').value === '5', 'a stack of five asks how many, starting at all five');
  pane('MenuQuantity_scrollbar').value = '2'; pane('MenuQuantity_scrollbar').dispatchEvent(new w.Event('input'));
  t.ok(pane('MenuQuantity_amount').textContent === '2', 'the slider moves the number');
  pane('MenuQuantity_scrollbar').dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  t.ok(await asked === true && A.items.get('potion') === 3 && chest.items.get('potion') === 2 && !pane('MenuQuantity'), 'two put in the chest: ' + J([A.items.get('potion'), chest.items.get('potion')]));
  M.pickUp(row('potion'), 'pack', null); asked = M.letGo('world', false); await new Promise(r => setTimeout(r, 0));
  pane('MenuQuantity_buttoncancel').click();
  t.ok(await asked === false && A.items.get('potion') === 3, 'Cancel: nothing dropped');
  // A click on a container's stack asks as well; Ctrl moves one, Shift all (0x5b4bd0).
  const pile = take => d.querySelector('[data-el="MenuContents_Thing"][data-id="potion"][data-take="' + take + '"]');
  const press = (el, more) => el.dispatchEvent(new w.MouseEvent('click', Object.assign({ bubbles: true }, more || {})));
  M._dragEnd = -Infinity;
  press(pile(0)); t.ok(pane('MenuQuantity') && A.items.get('potion') === 3, 'a click on a stack asks how many'); pane('MenuQuantity_buttoncancel').click();
  press(pile(0), { ctrlKey: true }); t.ok(!pane('MenuQuantity') && A.items.get('potion') === 2 && chest.items.get('potion') === 3, 'Ctrl moves one');
  press(pile(1), { shiftKey: true }); t.ok(!pane('MenuQuantity') && A.items.get('potion') === 5 && !chest.items.has('potion'), 'Shift moves the whole stack');
  A.items.set('potion', 3);
  const placed = w.WgScripts.placed.length;
  M.pickUp(row('potion'), 'pack', null);
  t.ok(await M.letGo('world', true) === true && !A.items.has('potion') && w.WgScripts.placed.length === placed + 1 && w.WgScripts.placed[placed].count === 3 && !pane('MenuQuantity'), 'Shift held: all three dropped in the world as one reference of 3, no count asked');
  chest.items.set('potion', 2); const placed2 = w.WgScripts.placed.length;
  M.pickUp(row('potion', chest), 'cont', null);
  t.ok(await M.letGo('world', true) === true && !chest.items.has('potion') && !A.items.has('potion') && w.WgScripts.placed.length === placed2 + 1 && w.WgScripts.placed[placed2].count === 2, 'from the chest straight to the ground: taken and dropped');
  d.querySelector('[data-el="MenuContents_takeallbutton"]').click();
  t.ok(A.items.get('gold_001') === 15 && A.items.get('sword') === 1 && !M.holds(), 'take all, the gold as gold_001: ' + J([...A.items]));
  t.ok(crimes.length === 1 && crimes[0][0] === 'Theft' && crimes[0][1] >= 200, 'one theft of all that was taken: ' + J(crimes));
  await M.take({ id: 'sword', refKey: 'i1' });
  t.ok(A.items.get('sword') === 2 && w.WgScripts.disabled.has('i1'), 'picked up: off the ground');

  t.ok(toasts.length === 2 && toasts.every(m => /beast/i.test(m)), 'only the beast race\'s refusals: ' + J(toasts));

  // ---- leveled lists in a container: rolled at its first opening, once, and kept
  M.D.levi = { one: { flags: 0, chanceNone: 0, list: [['sword', 1], ['claymore', 3], ['arrow', 40]] }, each: { flags: 3, chanceNone: 0, list: [['sword', 1], ['claymore', 3]] },
    none: { flags: 0, chanceNone: 100, list: [['sword', 1]] }, nest: { flags: 0, chanceNone: 0, list: [['one', 1]] } };
  A.level = 5;
  let turn = 0;
  M.rand = () => [0.5, 0.1, 0.5, 0.9][turn++ % 4];
  const looted = { items: new Map([['one', 2], ['none', 1], ['nest', -1], ['gold_001', 4]]) };
  M.rollLists(looted);
  t.ok(J([...looted.items].sort()) === J([['claymore', 3], ['gold_001', 4]]), 'one roll for the count, the highest up to the level, through a nested list: ' + J([...looted.items]));
  turn = 0;
  const stacked = { items: new Map([['each', 6]]) };
  M.rollLists(stacked);
  const got = [...stacked.items].sort();
  M.rollLists(stacked);
  t.ok(J(got.map(x => x[0])) === '["claymore","sword"]' && got[0][1] + got[1][1] === 6 && J([...stacked.items].sort()) === J(got), 'one each, from all levels, and not rolled again: ' + J(got));

  // ---- the four windows move by their titles and size by their corners, kept on the screen and remembered
  M.open = true; M._rects = null; M.draw();
  const win = () => d.querySelector('[data-el="MenuInventory"]');
  const drag = (target, x0, y0, x1, y1) => {
    target.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: x0, clientY: y0 }));
    w.dispatchEvent(new w.MouseEvent('pointermove', { clientX: x1, clientY: y1 }));
    w.dispatchEvent(new w.MouseEvent('pointerup', {}));
  };
  const W = w.innerWidth, H = w.innerHeight;
  t.ok(win().style.left === '1%' && win().style.top === '55%', 'the first place');
  drag(win().querySelector('.mt'), 0, 0, W * 0.1, -H * 0.2);
  t.ok(win().style.left === '11%' && win().style.top === '35%', 'moved by the title: ' + [win().style.left, win().style.top]);
  drag(win().querySelector('.wg-grip'), 0, 0, -W, H);
  t.ok(win().style.width === '16%' && win().style.height === '65%', 'sized by the corner, no smaller than the least and no further than the edge: ' + [win().style.width, win().style.height]);
  M.draw(); M._rects = null; M.draw();
  t.ok(win().style.left === '11%' && win().style.width === '16%', 'kept over a redraw and remembered');
  w.localStorage.removeItem('wgPlayWindows2'); M._rects = null;
};
