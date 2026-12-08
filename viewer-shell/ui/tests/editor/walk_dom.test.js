/* The first-person body's panel (src/71_wg_walk.js `draw`): the preset list, a row of range and number boxes for each
   stat, the feet list, the footsteps volume, the Levitate and Collision shapes buttons and the speeds line, kept as
   golden files made on the string-built code (DOM API slice 16, DOM-API-PLAN.md); and the wiring that follows the
   swap (a slider and its number box, a preset, the buttons). The text here is the page's own and numbers. */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/71_wg_walk.js'], html: '<div id="wgWalkPanel"><div id="wgWalkBody"></div></div>' });
  const W = w.WgWalk;
  W._el = d.getElementById('wgWalkPanel');
  // The movement settings the snapshots were made with (the fallbacks before r32), standing in for a load order's.
  W.gm = Object.assign({}, W.GM, { fMinWalkSpeed: 100, fMaxWalkSpeed: 200, fBaseRunMultiplier: 1.75, fAthleticsRunBonus: 1, fEncumberedMoveEffect: 0.3, fSneakSpeedMultiplier: 0.75, fMaxFlySpeed: 50 });
  W.keep = () => { W._kept = (W._kept || 0) + 1; };
  const box = () => d.getElementById('wgWalkBody');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const show = (st, world) => { W.st = Object.assign({ speed: 50, athletics: 30, acrobatics: 30, encumbrance: 0, fatigue: 100, levitate: 0, jump: 0, swiftSwim: 0, levOn: false, feet: 'bare', footVol: 20, collide: true }, st); W._world = world || null; W.draw(); return box(); };

  golden('walk_default', G.sigOf(show({}), L));
  t.ok(box().querySelectorAll('input[data-k]').length === 8 && box().querySelectorAll('input[data-n]').length === 8, 'a slider and a number box for each of the eight stats');
  t.ok(box().querySelector('#wgWalkFeet').value === 'bare' && box().querySelector('#wgWalkPre').value === '', 'feet as kept, no preset chosen');
  golden('walk_levitating', G.sigOf(show({ levOn: true, levitate: 40, collide: false, feet: 'heavy', footVol: 75, speed: 255, encumbrance: 90, fatigue: 12 }, { count: 1234567 }), L));
  t.ok(box().querySelector('#wgWalkFeet').value === 'heavy' && box().querySelector('input[data-k="speed"]').value === '255', 'feet and a full slider kept');
  t.ok(box().querySelector('#wgWalkLev').classList.contains('pri') && !box().querySelector('#wgWalkCol').classList.contains('pri'), 'the buttons say what is on');
  golden('walk_out_of_range', G.sigOf(show({ speed: 999, athletics: -5, acrobatics: '12.6', encumbrance: 400, fatigue: 'x', footVol: undefined }), L));
  t.ok(box().querySelector('input[data-k="encumbrance"]').max === '110' && box().querySelector('input[data-k="fatigue"]').max === '100', 'the percent stats\' limits');

  // The wiring.
  show({});
  const r = box().querySelector('input[data-k="athletics"]'); r.value = '77'; r.oninput();
  t.ok(W.st.athletics === 77 && box().querySelector('[data-n="athletics"]').value === '77' && W._kept > 0, 'a slider sets the stat and its box');
  const n = box().querySelector('[data-n="speed"]'); n.value = '300'; n.onchange();
  t.ok(W.st.speed === 255 && box().querySelector('input[data-k="speed"]').value === '255', 'a number box is held to 255 and the panel drawn again');
  const pre = box().querySelector('#wgWalkPre'); pre.value = 'master'; pre.onchange({ target: pre });
  t.ok(W.st.speed === 100 && W.st.athletics === 100, 'a preset sets the three');
  box().querySelector('#wgWalkCol').onclick();
  t.ok(W.st.collide === false && !box().querySelector('#wgWalkCol').classList.contains('pri'), 'Collision shapes toggled');
  const vol = box().querySelector('#wgWalkVol'); vol.value = '40'; vol.oninput({ target: vol });
  t.ok(W.st.footVol === 40 && vol.nextElementSibling.textContent === '40', 'the volume and its number');
  const feet = box().querySelector('#wgWalkFeet'); feet.value = 'light'; feet.onchange();
  t.ok(W.st.feet === 'light', 'feet chosen');
};
