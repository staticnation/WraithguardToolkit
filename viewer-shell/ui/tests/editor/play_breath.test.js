/* Play's breath under water (src/71_wg_walk.js `breathe`, `breathBar`; 95_wg_play.js `drawBreath`; cs-ghidra/archive/r70_open_rows.md, H):
   with the head under water (the feet + 133 x the race's height, r74 6.1) the breath runs down from fHoldBreathTime, at 0
   every frame takes fSuffocationDamage x the frame's time (r74 6.2) with the Drowning Damage sound end to end, each as the last ends (r87 5; Drown when it kills), Water Breathing stops it (a spell's counter, an ability's slot), a knockdown,
   a knockout or fatigue under 0 empties it at once, surfacing fills it, and the bar shows only under water, in a window of its own (r74 6.5). */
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
  // r87 5: a sound plays end to end, 1.5 s here; Drowning Damage starts again only when it is not playing.
  let clock = 0; const until = new Map();
  { const real = W.breathe.bind(W); W.breathe = (S2, A2, dt) => { clock += dt > 0 ? dt : 0; return real(S2, A2, dt); }; }
  const S = {
    sound(id) { sounds.push(id); until.set(id, clock + 1.5); }, say() {}, soundOn(t, id) { return clock < (until.get(id) || 0); },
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
  t.ok(W.breathBar(A) === null && bar() && bar().hidden && bar().querySelector('span').dataset.el === 'MenuSwimFillBar', 'out of the water: no breath window');

  // Under water: the breath runs down at the GMST's rate.
  W.headUnder = true;
  run(5);
  let b = W.breathBar(A);
  t.ok(b && near(b.max, 10) && near(b.cur, 5, 0.01) && near(b.frac, 0.5, 0.01), 'five seconds under: half of fHoldBreathTime left: ' + JSON.stringify(b));
  M.D.gmst.sbreath = 'Atem';
  P.drawBreath(A);
  const fill = () => bar().querySelector('i');
  t.ok(!bar().hidden && near(parseFloat(fill().style.width), 50, 0.1), 'the bar shows under water, half full: ' + fill().style.width);
  // r74 6.5: a window of its own, centered at half the width and a twentieth down, sBreath over a 200 x 10 bar, border 5, padding 2.
  t.ok(bar().firstChild.textContent === 'Atem', 'the label is the load order\'s sBreath: ' + bar().firstChild.textContent);
  delete M.D.gmst.sbreath; P.drawBreath(A);
  t.ok(bar().firstChild.textContent === 'Breath', 'unread: Breath');
  const sheet = [...d.querySelectorAll('style')].map(x => x.textContent).join('\n');
  t.ok(/#wgPlayHud \.breath\{position:absolute;left:50%;top:5%;transform:translate\(-50%,-50%\);border:5px solid [^;]+;padding:2px;/.test(sheet),
    'the window\'s center at x = 0.5 width, y = height / 20, border 5, padding 2');
  t.ok(/#wgPlayHud \.breath span\{[^}]*width:200px;height:10px\}/.test(sheet), 'the bar 200 x 10');
  t.ok(/:root\[data-gm~="thick"\] #wgPlayHud \.breath\{border:4px solid [^;]+;border-image:var\(--gm-thick\) 4 repeat;padding:5px\}/.test(sheet),
    'with the game\'s art read, the fixed frame\'s (menu_thick_border, 4) and the layout\'s border 5 inside it (r87 5)');
  t.ok(P.BREATH.size[0] === 200 && P.BREATH.size[1] === 10 && P.BREATH.border === 5 && P.BREATH.pad === 2, 'the sizes as r74 6.5');
  t.ok(fill().style.background === 'rgba(0, 204, 204, 0.8)', 'the bar 0, 0.8, 0.8 at alpha 0.8: ' + fill().style.background);
  t.ok(!/\d/.test(bar().textContent), 'no numbers: ' + bar().textContent);
  t.ok(!hurts.length, 'no damage while there is breath');
  run(4.9);
  t.ok(near(W.breathBar(A).cur, 0.1, 0.01) && A.hp === 100, 'nearly out of breath, no damage yet: ' + W.breathBar(A).cur);
  W.breath = 0.05; sounds.length = 0;
  W.breathe(S, A, 0.05);
  t.ok(W.breathBar(A).cur === 0, 'out of breath after fHoldBreathTime');
  P.drawBreath(A, 1000);
  t.ok(fill().style.width === '100%' && /^rgba\(255, 0, 0, 0\.667\)$/.test(fill().style.background), 'out of breath: full and red, alpha 0.6666 at first: ' + fill().style.width + ' ' + fill().style.background);
  P.drawBreath(A, 1000 + 1000 * Math.PI / 48);
  t.ok(near(P.breathPulse(Math.PI / 16), 0.9999) && /^rgba\(255, 0, 0, 0\.833\)$/.test(fill().style.background), 'a sine advancing 8 a second: 0.6666 + 0.3333 x 0.5 at pi / 48 s, the top at pi / 16 s: ' + fill().style.background);
  t.ok(near(P.breathPulse(3 * Math.PI / 16), 0.3333), 'its bottom 0.3333');
  t.ok(near(A.hp, 99.8) && sounds.filter(x => x === 'Drowning Damage').length === 1, 'the first frame out of breath: fSuffocationDamage x the frame\'s time, with Drowning Damage: ' + A.hp + ' ' + sounds);
  W.breathe(S, A, 0.02);
  t.ok(near(A.hp, 99.72), 'every frame its share, a short frame less: ' + A.hp);
  run(0.9, 0.01);
  t.ok(near(A.hp, 96.12, 1e-6) && sounds.filter(x => x === 'Drowning Damage').length === 1, 'within the second: rate x time, one sound: ' + A.hp + ' ' + sounds);
  run(2);
  t.ok(near(A.hp, 88.12, 1e-6) && sounds.filter(x => x === 'Drowning Damage').length === 2 && !hurts.length, 'two seconds more: 8 more, the sound again only as the last one ends (end to end), no hit: ' + A.hp + ' ' + sounds);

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
  // The swim depth is fSwimHeightScale of the same height (player_and_progress 6.2, r74 3.4), so a swimmer's head stays out.
  M.rec = (k, id) => k === 'races' && id === 'tiny' ? { h: [0.8, 0.8] } : null; A.race = 'tiny';
  t.ok(near(W.swimDepth(), W.g('fSwimHeightScale') * 133 * 0.8) && W.swimDepth() < W.headHeight(),
    'a 0.8 race swims at 0.9 x its own 106.4, its head over the surface: ' + W.swimDepth() + ' < ' + W.headHeight());
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../src/06_gl.js'), 'utf8');
  t.ok(/B\.headUnder=water!=null && isFinite\(water\) && feet\+\(B\.headHeight\? B\.headHeight\(\) : WALK\.eye\)<water;/.test(src), 'the walk tests the feet + headHeight, not the eye');
  t.ok(!/sneak/.test(String(W.headHeight)), 'a sneak does not change it');

  // r115 5 (`canBreathe` 0x5299f0): knocked out with the feet under water drowns, however shallow; awake it does not.
  {
    const keep = { hp: A.hp, dead: A.dead, god: S.god }; S.god = false; A.dead = false; A.hp = 100; const hp0 = A.hp;
    W.headUnder = false; W.feetUnder = true; A.out = false; run(0.1);
    t.ok(W.breathBar(A) === null && A.hp === hp0, 'awake in shallow water: breathing');
    A.out = true; run(0.1);
    t.ok(W.breathBar(A) && W.breathBar(A).cur === 0 && A.hp < hp0, 'knocked out with the feet under water: no breath, drowning: ' + A.hp);
    W.feetUnder = false; run(0.1);
    t.ok(W.breathBar(A) === null, 'knocked out on dry ground: breathing');
    A.out = false; A.hp = keep.hp; A.dead = keep.dead; S.god = keep.god;
  }
  t.ok(/B\.feetUnder=water!=null && isFinite\(water\) && feet<water;/.test(src), 'the walk sets feetUnder from the feet');

  // Play's frame runs it (95_wg_play_fight.js `frame`), so a menu's pause stops it with the world.
  t.ok(/WgWalk\.breathe\(S, A, dt\)/.test(String(w.WgPlayFight.frame)), 'the player\'s frame takes the breath');
};
