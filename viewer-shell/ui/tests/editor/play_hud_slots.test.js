/* Play's HUD weapon and magic slots (src/95_wg_play.js `slots`, `drawSlots`; cs-ghidra/archive/r50_ui.md 2, cs-ghidra/archive/r52_misc.md 11): the weapon in
   hand at its condition, the readied spell without a bar, an enchanted item at its charge, the picked one's name once per change
   for 4 seconds, and nothing thrown with no records loaded. Condition and charge are the inventory's reads (95_wg_play_menus.js). */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js'], html: '<div id="vpwrap"></div>' });
  const P = w.WgPlay, M = w.WgMenus, J = JSON.stringify;

  // No records loaded, no player: empty slots, no error.
  M.D = null;
  let s = P.slots(null);
  t.ok(s.weapon.id === '' && s.weapon.frac === null && s.magic.id === '' && s.magic.frac === null, 'no player: empty slots');
  s = P.slots({ equipped: new Set(['iron dagger']), readyMagic: { kind: 'spell', id: 'fireball' } });
  t.ok(s.weapon.frac === null && s.magic.kind === 'spell' && s.magic.frac === null, 'no records: no bars, no error: ' + J(s));
  P._hud = null; P.styles(); P.hud();
  const h = d.getElementById('wgPlayHud');
  t.ok(h.querySelectorAll('.nf').length === 4 && h.querySelector('.wslot img') && h.querySelector('.mslot img'), 'two 36 x 36 frames beside the bars');
  t.ok(h.querySelector('.wslot-bar').hidden && h.querySelector('.mslot-bar').hidden && h.querySelector('.slotname').hidden, 'no bars, no name at first');

  // Records: a worn dagger, a spell, an enchanted ring.
  M.D = {
    items: { 'iron dagger': { id: 'iron dagger', n: 'Iron Dagger', t: 'WEAP', st: 0, health: 400, icon: 'w\\tx_iron_dagger.tga' },
      ring: { id: 'ring', n: 'Ring of Sparks', t: 'CLOT', st: 8, ench: 'sparks_en', icon: 'c\\ring.tga' } },
    ench: { sparks_en: { type: 2, charge: 100, cost: 5 } },
    spells: { fireball: { id: 'fireball', n: 'Fireball', type: 0, fx: [[14, -1, -1, 2, 0, 3, 2, 8]] } },
    effects: { 14: { icon: 's\\tx_s_fire_damage.dds' } },
    gmst: {},
  };
  const A = { key: 'player', equipped: new Set(['iron dagger']), items: new Map([['iron dagger', 1], ['ring', 1]]), fight: { gear: { weapon: 'iron dagger', cond: 100 } }, readyMagic: null };
  s = P.slots(A);
  t.ok(s.weapon.id === 'iron dagger' && s.weapon.icon === 'icons/w\\tx_iron_dagger.tga' && s.weapon.frac === 0.25, 'the weapon in hand at the condition the inventory reads: ' + J(s.weapon));
  t.ok(s.weapon.frac === M.condition(A, 'iron dagger', 400) / 400, 'one read of the condition');
  A.readyMagic = { kind: 'spell', id: 'fireball' };
  s = P.slots(A);
  t.ok(s.magic.name === 'Fireball' && s.magic.icon === 'icons/s\\tx_s_fire_damage.dds' && s.magic.frac === null, 'a spell: its first effect\'s icon, no bar');
  w.WgCombat = { chargeOf: (a, id, en) => (a._charge && a._charge.has(id) ? a._charge.get(id) : +en.charge || 0) };   // the fight's charge, as the inventory reads it
  A.readyMagic = { kind: 'item', id: 'ring' }; A._charge = new Map([['ring', 40]]);
  s = P.slots(A);
  t.ok(s.magic.name === 'Ring of Sparks' && s.magic.icon === 'icons/c\\ring.tga' && s.magic.frac === M.chargeLeft(A, 'ring', M.D.ench.sparks_en) / 100, 'an item: its icon and its charge: ' + J(s.magic));
  A.equipped = new Set();
  s = P.slots(A);
  t.ok(s.weapon.id === '' && s.weapon.name === 'Hand to Hand' && s.weapon.frac === null && s.weapon.icon === 'icons/k/stealth_handtohand.dds', 'bare hands: the Hand-to-hand icon, no bar');

  // Drawn: the bars' colors and the name once per change, gone after 4 seconds.
  const timers = [], st = w.setTimeout, ct = w.clearTimeout;
  w.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length; }; w.clearTimeout = () => { };
  A.equipped = new Set(['iron dagger']); A.readyMagic = null; P._slotKey = null;
  P.drawSlots(A);
  t.ok(h.querySelector('.slotname').hidden && !h.querySelector('.wslot-bar').hidden && h.querySelector('.wslot-bar i').style.width === '25%', 'the first look names nothing; the condition bar shows');
  t.ok(h.querySelector('.wslot-bar i').style.background === 'rgb(200, 60, 30)', 'color_weapon_fill: ' + h.querySelector('.wslot-bar i').style.background);
  A.readyMagic = { kind: 'spell', id: 'fireball' };
  P.drawSlots(A);
  const nm = h.querySelector('.slotname');
  t.ok(!nm.hidden && nm.textContent === 'Fireball' && timers.length === 1 && timers[0].ms === 4000 && h.querySelector('.mslot-bar').hidden, 'a new spell: its name for 4 seconds, no bar');
  P.drawSlots(A);
  t.ok(timers.length === 1, 'shown once per change, not every tick');
  timers[0].f();
  t.ok(nm.hidden, 'gone after 4 seconds');
  // An enchanted item readied: its icon on the magic glow; a spell and a plain dagger on none.
  t.ok(!h.querySelector('.mslot').classList.contains('ench') && !h.querySelector('.wslot').classList.contains('ench'), 'a spell, a plain weapon: no glow');
  A.readyMagic = { kind: 'item', id: 'ring' }; P.drawSlots(A);
  t.ok(h.querySelector('.mslot').classList.contains('ench') && P.slots(A).magic.ench === true && P.slots(A).weapon.ench === false, 'the enchanted ring: the magic slot glows');
  A.readyMagic = { kind: 'spell', id: 'fireball' }; P.drawSlots(A);
  t.ok(!h.querySelector('.mslot').classList.contains('ench'), 'back to a spell: no glow');
  A.readyMagic = { kind: 'item', id: 'ring' };
  P.drawSlots(A);
  t.ok(nm.textContent === 'Ring of Sparks' && !h.querySelector('.mslot-bar').hidden && h.querySelector('.mslot-bar i').style.width === '40%', 'an item: its name and its charge bar');
  A.equipped = new Set();
  P.drawSlots(A);
  t.ok(nm.hidden && h.querySelector('.wslot-bar').hidden && h.querySelector('.wslot').title === 'Hand to Hand', 'bare hands: no name over the slots and no bar');
  w.setTimeout = st; w.clearTimeout = ct; delete w.WgCombat;
};
