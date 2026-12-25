/* Leaving Play puts the Preview back (95_wg_play.js `snapshot`, `restore`): the walking body's numbers, and Scripts
   that Play turned on come off with their world kept. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/95_wg_play.js'], html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>' });
  const P = w.WgPlay;
  let suspended = 0;
  w.WgWalk = { st: { speed: 100, athletics: 1, acrobatics: 2, encumbrance: 0, fatigue: 100, feet: 'bare' }, keep() {} };
  w.WgScripts = { on: false, paused: true, suspend() { this.on = false; suspended++; } };
  P.snapshot();
  Object.assign(w.WgWalk.st, { speed: 40, encumbrance: 150 });
  w.WgScripts.on = true; w.WgScripts.paused = false;
  P.restore();
  t.ok(w.WgWalk.st.speed === 100 && w.WgWalk.st.encumbrance === 0, 'the walk is the Preview\'s again');
  t.ok(P._playWalk.speed === 40 && P._playWalk.encumbrance === 150, 'and Play keeps its own');
  t.ok(suspended === 1 && w.WgScripts.paused === true, 'Scripts off again, their pause as it was');
  w.WgScripts.on = true; P.snapshot(); P.restore();
  t.ok(suspended === 1, 'Scripts that were on stay on');

  // Two worlds (Static 2026-12-25): Scripts on before Play keep the Preview's world; Play's is put aside on leaving.
  const swaps = [];
  w.WgScripts.swapWorld = x => { swaps.push(x); return { name: swaps.length === 1 ? 'preview' : 'play' }; };
  P.session = { started: true }; P._playWorld = { name: 'play-before' };
  P.snapshot();
  t.ok(swaps[0].name === 'play-before' && P._previewWorld.name === 'preview' && !P._playWorld, 'entering: Play\'s world in, the Preview\'s aside');
  P.restore();
  t.ok(swaps[1].name === 'preview' && P._playWorld.name === 'play' && !P._previewWorld && suspended === 1, 'leaving: the Preview\'s back, Play\'s aside, nothing suspended');
  w.WgScripts.on = false; swaps.length = 0; P.snapshot();
  t.ok(swaps.length === 1 && swaps[0].name === 'play' && !P._playWorld, 'Scripts turned off since: Play\'s world comes back all the same');
  P.restore(); delete w.WgScripts.swapWorld;
};
