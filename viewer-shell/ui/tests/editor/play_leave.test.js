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
};
