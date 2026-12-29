/* Play's breath under water (src/71_wg_walk.js `breathe`, `breathBar`; 95_wg_play.js `drawBreath`; cs-ghidra/archive/r70_open_rows.md, H):
   with the head under water (the feet + 133 x the race's height, r74 6.1) the breath runs down from fHoldBreathTime, at 0
   every frame takes fSuffocationDamage x the frame's time (r74 6.2) with the Drowning Damage sound once a second (Drown when it kills), Water Breathing stops it (a spell's counter, an ability's slot), a knockdown,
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
  run(4.9);
  t.ok(near(W.breathBar(A).cur, 0.1, 0.01) && A.hp === 100, 'nearly out of breath, no damage yet: ' + W.breathBar(A).cur);
  W.breath = 0.05; sounds.length = 0;
  W.breathe(S, A, 0.05);
  t.ok(W.breathBar(A).cur === 0, 'out of breath after fHoldBreathTime');
  t.ok(near(A.hp, 99.8) && sounds.filter(x => x === 'Drowning Damage').length === 1, 'the first frame out of breath: fSuffocationDamage x the frame\'s time, with Drowning Damage: ' + A.hp + ' ' + sounds);
  W.breathe(S, A, 0.02);
  t.ok(near(A.hp, 99.72), 'every frame its share, a short frame less: ' + A.hp);
  run(0.9, 0.01);
  t.ok(near(A.hp, 96.12, 1e-6) && sounds.filter(x => x === 'Drowning Damage').length === 1, 'within the second: rate x time, one sound: ' + A.hp + ' ' + sounds);
  run(2);
  t.ok(near(A.hp, 88.12, 1e-6) && sounds.filter(x => x === 'Drowning Damage').length === 3 && !hurts.length, 'two seconds more: 8 more, a sound a second, no hit: ' + A.hp + ' ' + sounds);

  // Surfacing: the breath is full again, the bar gone.
  W.headUnder = false;
  run(0.1);
  P.drawBreath(A);
  t.ok(W.breathBar(A) === null && bar().hidden && W.breath === null, 'surfaced: full again, no bar');
  W.headUnder = true;
  run(0.5);
  t.ok(near(W.breathBar(A).cur, 9.5, 0.01), 'under again: from fHoldBreathTime once more: ' + W.breathBar(A).cur);

  // Water Breathing: a spell's counter (effect 0, slot 13) stops the timer, and the bar does not show.
  let hp = A.hp;
  w.WgMagic.add(A, 'waterBreathing', 1);
  t.ok(w.WgCombat.resist(A, 13) === 1 && W.waterBreathing(A), 'a Water Breathing spell is in slot 13: ' + w.WgCombat.resist(A, 13));
  run(30);
  P.drawBreath(A);
  t.ok(A.hp === hp && W.breathBar(A) === null && bar().hidden, 'thirty seconds under with Water Breathing: no damage, no bar');
  w.WgMagic.add(A, 'waterBreathing', -1);
  t.ok(!W.waterBreathing(A), 'its end: no Water Breathing');
  // An ability (an Argonian's) puts it in the slot from the constant effects.
  A.fight.resist[13] = 1;
  run(30);
  t.ok(A.hp === hp && W.waterBreathing(A), 'an ability\'s Water Breathing stops it too');
  A.fight.resist[13] = 0;
  t.ok(w.WgMagic.COUNTER[0] === 'waterBreathing' && w.WgMagic.NOMAG.has(0) && w.WgMagic.handles(0), 'Water Breathing is a counter of 1 whatever its magnitude');

  // A knockdown empties the breath at once.
  W.headUnder = false; run(0.1); W.headUnder = true;
  run(0.5);
  t.ok(W.breathBar(A).cur > 9, 'a fresh breath');
  A.down = 3;
  run(0.05);
  t.ok(W.breathBar(A).cur === 0 && W.breathBar(A).frac === 0, 'knocked down: the breath is gone at once');
  hp = A.hp; run(1);
  t.ok(near(A.hp, hp - 4, 1e-6), 'and the damage starts: ' + (hp - A.hp));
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

  // God mode: nothing lost.
  S.god = true; hp = A.hp; run(1);
  t.ok(A.hp === hp, 'god mode: the player loses nothing');
  S.god = false;
  // The frame that takes it under 1 kills: Drown.
  sounds.length = 0; A.hp = 3;
  run(0.45);
  t.ok(!A.dead && near(A.hp, 1.2, 1e-6), 'still alive over 1: ' + A.hp);
  run(0.1);
  t.ok(A.dead && hurts.length === 1 && hurts[0] === 0 && sounds.includes('Drown'), 'drowned under 1: Drown: ' + sounds + ' ' + JSON.stringify(hurts));
  t.ok(W.breathBar(A) === null, 'no bar for the dead');

  // The head's height (r74 3.4, 6.1): the feet + the 133 box x the race's height for its sex; the eye and a sneak do not count.
  t.ok(W.BODY_TALL === 133 && near(W.headHeight(), 133), 'records unread: race height 1, the head 133 over the feet: ' + W.headHeight());
  M.rec = (k, id) => k === 'races' && id === 'tall' ? { h: [1.1, 1.05] } : k === 'races' && id === 'short' ? { h: [0.9, 0.95] } : null;
  A.race = 'tall'; A.sex = 'm';
  t.ok(near(W.headHeight(), 146.3), 'a tall race\'s man: 133 x 1.1: ' + W.headHeight());
  A.sex = 'f';
  t.ok(near(W.headHeight(), 139.65), 'its woman: 133 x 1.05: ' + W.headHeight());
  A.race = 'short'; A.sex = 'm';
  t.ok(near(W.headHeight(), 119.7), 'a short race\'s man: 133 x 0.9: ' + W.headHeight());
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../src/06_gl.js'), 'utf8');
  t.ok(/B\.headUnder=water!=null && isFinite\(water\) && feet\+\(B\.headHeight\? B\.headHeight\(\) : WALK\.eye\)<water;/.test(src), 'the walk tests the feet + headHeight, not the eye');
  t.ok(!/sneak/.test(String(W.headHeight)), 'a sneak does not change it');

  // Play's frame runs it (95_wg_play_fight.js `frame`), so a menu's pause stops it with the world.
  t.ok(/WgWalk\.breathe\(S, A, dt\)/.test(String(w.WgPlayFight.frame)), 'the player\'s frame takes the breath');
};
