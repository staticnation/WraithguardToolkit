/* Play's breath under water (src/71_wg_walk.js `breathe`, `breathBar`; 95_wg_play.js `drawBreath`; cs-ghidra/archive/r70_open_rows.md, H):
   with the head under water the breath runs down from fHoldBreathTime, at 0 each second does fSuffocationDamage with the
   Drowning Damage sound (Drown when it kills), Water Breathing stops it (a spell's counter, an ability's slot), a knockdown,
   a knockout or fatigue under 0 empties it at once, surfacing fills it, and the bar shows only under water. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/71_wg_walk.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js', 'src/95_wg_play_fight.js'], html: '<div id="vpwrap"></div>' });
  // The fight's and the magic's modules are strict: as globals of the window, as the page has them (play_menus does the same).
  for (const f of ['92_wg_combat.js', '93_wg_magic.js']) w.eval(require('fs').readFileSync(require('path').join(__dirname, '../../src', f), 'utf8').replace("'use strict';", '').replace(/^const (\w+)=/m, 'var $1='));
  const W = w.WgWalk, P = w.WgPlay, M = w.WgMenus, near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
  t.ok(W && typeof W.breathe === 'function' && typeof W.breathBar === 'function', 'the breath is the walking body\'s');

  // The exe's own defaults when no load order is read.
  M.D = null;
  t.ok(W.holdMax() === 20 && W.breathGm('fSuffocationDamage') === 3, 'unread: fHoldBreathTime 20, fSuffocationDamage 3');
  // The load order's GMSTs (Play reads them as the menus do, lower case).
  M.D = { gmst: { fholdbreathtime: 10, fsuffocationdamage: 4 }, items: {}, spells: {}, effects: {} };
  t.ok(W.holdMax() === 10 && W.breathGm('fSuffocationDamage') === 4, 'the load order\'s fHoldBreathTime and fSuffocationDamage');

  const sounds = [], hurts = [];
  const S = {
    sound(id) { sounds.push(id); }, say() {},
    hurt(A, n) { hurts.push(n); A.hp -= n; if (A.hp <= 1) { A.hp = 0; A.dead = true; } },
  };
  const A = { key: 'player', id: 'player', hp: 100, mp: 50, fp: 100, max: [100, 50, 100], down: 0, out: false, fight: { resist: new Array(24).fill(0) } };
  const run = (secs, dt) => { dt = dt || 0.05; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) W.breathe(S, A, dt); };

  // The HUD's bar: hidden out of the water.
  w.WgScripts = { actors: new Map([['player', A]]) };
  P._hud = null; P.styles(); P.hud();
  const h = d.getElementById('wgPlayHud'), bar = () => h.querySelector('.breath');
  W.headUnder = false;
  run(1);
  P.drawBreath(A);
  t.ok(W.breathBar(A) === null && bar() && bar().hidden && bar().dataset.el === 'MenuSwimFillBar', 'out of the water: no breath bar');

  // Under water: the breath runs down at the GMST's rate.
  W.headUnder = true;
  run(5);
  let b = W.breathBar(A);
  t.ok(b && near(b.max, 10) && near(b.cur, 5, 0.01) && near(b.frac, 0.5, 0.01), 'five seconds under: half of fHoldBreathTime left: ' + JSON.stringify(b));
  P.drawBreath(A);
  t.ok(!bar().hidden && near(parseFloat(bar().firstChild.style.width), 50, 0.1), 'the bar shows under water, half full: ' + bar().firstChild.style.width);
  t.ok(bar().firstChild.style.background === 'rgb(0, 205, 205)', 'in color_misc: ' + bar().firstChild.style.background);
  t.ok(!hurts.length, 'no damage while there is breath');
  run(5);
  t.ok(W.breathBar(A).cur === 0 && !hurts.length, 'out of breath after fHoldBreathTime, no damage yet');
  run(1);
  t.ok(hurts.length === 1 && hurts[0] === 4 && A.hp === 96 && sounds.includes('Drowning Damage'), 'a second out of breath: fSuffocationDamage, with Drowning Damage: ' + JSON.stringify(hurts) + ' ' + sounds);
  run(2);
  t.ok(hurts.length === 3 && A.hp === 88, 'each second another: ' + JSON.stringify(hurts));

  // Surfacing: the breath is full again, the bar gone.
  W.headUnder = false;
  run(0.1);
  P.drawBreath(A);
  t.ok(W.breathBar(A) === null && bar().hidden && W.breath === null, 'surfaced: full again, no bar');
  W.headUnder = true;
  run(0.5);
  t.ok(near(W.breathBar(A).cur, 9.5, 0.01), 'under again: from fHoldBreathTime once more: ' + W.breathBar(A).cur);

  // Water Breathing: a spell's counter (effect 0, slot 13) stops the timer, and the bar does not show.
  hurts.length = 0;
  w.WgMagic.add(A, 'waterBreathing', 1);
  t.ok(w.WgCombat.resist(A, 13) === 1 && W.waterBreathing(A), 'a Water Breathing spell is in slot 13: ' + w.WgCombat.resist(A, 13));
  run(30);
  P.drawBreath(A);
  t.ok(!hurts.length && W.breathBar(A) === null && bar().hidden, 'thirty seconds under with Water Breathing: no damage, no bar');
  w.WgMagic.add(A, 'waterBreathing', -1);
  t.ok(!W.waterBreathing(A), 'its end: no Water Breathing');
  // An ability (an Argonian's) puts it in the slot from the constant effects.
  A.fight.resist[13] = 1;
  run(30);
  t.ok(!hurts.length && W.waterBreathing(A), 'an ability\'s Water Breathing stops it too');
  A.fight.resist[13] = 0;
  t.ok(w.WgMagic.COUNTER[0] === 'waterBreathing' && w.WgMagic.NOMAG.has(0) && w.WgMagic.handles(0), 'Water Breathing is a counter of 1 whatever its magnitude');

  // A knockdown empties the breath at once.
  W.headUnder = false; run(0.1); W.headUnder = true;
  run(0.5);
  t.ok(W.breathBar(A).cur > 9, 'a fresh breath');
  A.down = 3;
  run(0.05);
  t.ok(W.breathBar(A).cur === 0 && W.breathBar(A).frac === 0, 'knocked down: the breath is gone at once');
  run(1);
  t.ok(hurts.length === 1, 'and the damage starts: ' + JSON.stringify(hurts));
  A.down = 0;
  // A knockout and fatigue under 0 too.
  W.headUnder = false; run(0.1); W.headUnder = true; run(0.1);
  A.out = true; run(0.05);
  t.ok(W.breathBar(A).cur === 0, 'knocked out: the breath is gone');
  A.out = false;
  W.headUnder = false; run(0.1); W.headUnder = true; run(0.1);
  A.fp = -1; run(0.05);
  t.ok(W.breathBar(A).cur === 0, 'fatigue under 0: the breath is gone');
  A.fp = 100;

  // The hit that kills: Drown.
  sounds.length = 0; A.hp = 3;
  run(1.05);
  t.ok(A.dead && sounds.includes('Drowning Damage') && sounds.includes('Drown'), 'drowned: Drown as the hit kills: ' + sounds);
  t.ok(W.breathBar(A) === null, 'no bar for the dead');

  // Play's frame runs it (95_wg_play_fight.js `frame`), so a menu's pause stops it with the world.
  t.ok(/WgWalk\.breathe\(S, A, dt\)/.test(String(w.WgPlayFight.frame)), 'the player\'s frame takes the breath');
};
