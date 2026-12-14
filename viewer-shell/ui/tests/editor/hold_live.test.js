/* "Don't render when still" holds the viewport's clock while the camera stands (06_gl.js `holdReason`), but not while the
   scene runs: the scripts move the actors on their own clock and the bodies are posed from the renderer's, so a held
   clock had walkers sliding in a frozen pose until the camera moved (Static, 2026-12-14). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');

module.exports = async (t) => {
  const gl = fs.readFileSync(path.join(UI, 'src', '06_gl.js'), 'utf8');
  const i = gl.indexOf('  holdReason(){'), j = gl.indexOf('\n  }\n', i);
  t.ok(i > 0 && j > i, 'holdReason is in 06_gl.js');
  const body = gl.slice(i + '  holdReason(){'.length, j);
  const ctx = { WgScripts: { on: false, paused: false } };
  vm.createContext(ctx);
  const holdReason = vm.runInContext('(function(){' + body + '\n})', ctx);
  let moving = false;
  const R = { pauseStill: true, frozen: false, hiddenNow: () => false, coveredNow: () => false, _camMoving: () => moving };
  const why = () => holdReason.call(R);
  t.ok(why() === 'still', 'the option on, the camera still, no scene: held');
  moving = true; t.ok(why() === '', 'the camera moving: not held'); moving = false;
  ctx.WgScripts.on = true;
  t.ok(why() === '', 'the scene running: not held, camera or not');
  ctx.WgScripts.paused = true;
  t.ok(why() === 'still', 'the scene paused: held again');
  ctx.WgScripts.paused = false; R.frozen = true;
  t.ok(why() === 'loading', 'a cell loading still holds it');
  R.frozen = false; R.pauseStill = false; ctx.WgScripts.on = false;
  t.ok(why() === '', 'the option off: never still');
};
