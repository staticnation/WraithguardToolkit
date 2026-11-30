/* The Physics panel's markup (src/76_wg_physics.js `draw`): each mode's sliders, the switches, the
   blacklist and the run's buttons in each state, kept as golden files made on the string-built code
   (DOM API slice 3, DOM-API-PLAN.md); and the blacklist and the line under it shown as text. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const { w, d } = page({ modules: [...EDITOR, 'src/76_wg_physics.js'], engine: (c) => c === 'editor_tags' ? [] : {}, answer: () => ({}) });
  const P = w.WgPhysics;
  try { w.localStorage.removeItem('wgPhysics'); } catch (_) { }
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const body = () => d.getElementById('wgPhysBody');
  P.panel();
  for (const m of P.MODES.map((x) => x[0])) {
    P.st.mode = m; P.draw();
    golden('physics_' + m, G.sigOf(body(), L));
  }
  t.ok(body().querySelectorAll('input[data-k]').length >= 4 && body().querySelector('#wgPhysRun'), 'sliders and the run button');
  // Switches on, the blacklist open with its own lines, a run going and one done.
  Object.assign(P.st, { mode: P.MODES[0][0], all: true, dropOnly: true, hollow: false, blacklist: { patterns: ['x/ex_*', 'f/furn_?.nif'], tags: ['STAT', 'DOOR'], size: 256 } });
  P._blOpen = true; P.run = { busy: true }; P.say = 'Falling…'; P.draw();
  golden('physics_busy', G.sigOf(body(), L));
  P.run = { frames: [[]] }; P.say = ''; P._blOpen = false; P.draw();
  golden('physics_done', G.sigOf(body(), L));
  t.ok(!body().querySelector('#wgPhysKeep').disabled && body().querySelector('#wgPhysRun').disabled === false, 'Keep once a run has frames');
  P.run = null;
  // The blacklist's lines and the message are text.
  for (const h of H.HOSTILE) {
    P.st.blacklist = { patterns: [h.text], tags: [h.text], size: 0 }; P.say = h.text; P.draw();
    H.inert(t, 'physics, ' + h.id, body(), [h.text]);
    t.ok(body().querySelector('#wgPhysBlPat').value === h.text && body().querySelector('#wgPhysBlTag').value === h.text.replace(/[\r\n]/g, ''),   // a one-line field drops newlines
       'physics, ' + h.id + ': the fields hold it');
  }
  P.st.blacklist = { patterns: H.HOSTILE.map((h) => h.text), tags: ['STAT'], size: 0 }; P.say = H.HOSTILE[0].text; P.draw();
  golden('physics_hostile', G.sigOf(body(), L));
  P.say = ''; P.st.blacklist = null;
  try { w.localStorage.removeItem('wgPhysics'); } catch (_) { }
};
