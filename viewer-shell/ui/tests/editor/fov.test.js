/* The field of view (Renderer.fovY): Settings' "Construction Set field of view" off is the viewer's
   48 degrees vertical; on is the Construction Set's fixed 53.13 degrees horizontal (half-width 0.5 at
   distance 1), the vertical following the canvas: 2*atan(0.5*h/w). It does not depend on the Editor,
   and it is saved in the viewer profile. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const p = page({ modules: [...EDITOR, 'src/38_wg_viewport.js'], engine: () => ({}), answer: () => ({}) });
  const { w } = p;
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8');
  const m = /fovY\(\)\{([\s\S]*?)\n  \}/.exec(src);
  t.ok(m, 'Renderer.fovY exists');
  // Run the method as written, against a stand-in renderer.
  const FOV = 48 * Math.PI / 180;
  const fovY = new Function('FOV', 'return function(){' + m[1] + '\n};')(FOV);
  const R = { opts: {}, cv: { width: 1600, height: 900 }, fovY };
  const near = (a, b) => Math.abs(a - b) < 1e-12;
  t.ok(near(R.fovY(), 48 * Math.PI / 180), 'off: 48 degrees vertical');
  R.opts.csFov = true;
  t.ok(near(R.fovY(), 2 * Math.atan(0.5 * 900 / 1600)), 'on, 16:9: 2*atan(0.5*h/w)');
  R.cv.width = 1000; R.cv.height = 1000;
  t.ok(near(R.fovY(), 2 * Math.atan(0.5)) && near(R.fovY() * 180 / Math.PI, 53.13010235415598), 'on, square: 53.13 degrees both ways');
  R.cv.width = 800; R.cv.height = 1200;
  t.ok(near(R.fovY(), 2 * Math.atan(0.5 * 1200 / 800)), 'on, tall: follows the aspect');
  t.ok(near(2 * Math.atan(Math.tan(R.fovY() / 2) * 800 / 1200), 2 * Math.atan(0.5)), 'the horizontal stays 53.13 degrees');
  w.WgEditor.on = false;
  t.ok(near(R.fovY(), 2 * Math.atan(0.75)), 'whatever the Editor is doing');
  R.opts.csFov = false;
  t.ok(near(R.fovY(), FOV), 'off again: 48');
  // Nobody reads FOV directly but fovY and its fallbacks.
  const dir = path.join(__dirname, '..', '..', 'src');
  const bad = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, i) => { if (/\bMath\.tan\(\s*FOV|persp\(\s*FOV|persp\(\s*\(typeof FOV/.test(l)) bad.push(f + ':' + (i + 1)); });
  }
  t.ok(!bad.length, 'every projection, pick and pan reads the one function: ' + bad);

  // The setting: the checkbox, the profile.
  const V = w.WgViewport || (w.eval && w.eval('typeof WgViewport==="object"? WgViewport : null'));
  t.ok(V, 'the viewport settings module');
  if (V) {
    w.App.R = Object.assign(w.App.R || {}, { opts: (w.App.R && w.App.R.opts) || {} });
    t.ok(V.save().some(([k, v]) => k === 'cs_fov' && v === false), 'saved off by default');
    w.App.R.opts.csFov = true;
    t.ok(V.save().some(([k, v]) => k === 'cs_fov' && v === true), 'saved on');
    w.App.R.opts.csFov = false;
    V.load({ cs_fov: true });
    t.ok(w.App.R.opts.csFov === true, 'and read back from the profile');
    const body = fs.readFileSync(path.join(dir, '02_body.html'), 'utf8');
    t.ok(/<input type="checkbox" id="setCsFov">/.test(body) && /Construction Set field of view \(53\.13° horizontal\)/.test(body), 'the Settings checkbox is in the page, unchecked');
    const cb = w.document.getElementById('setCsFov');
    if (cb) t.ok(cb.checked === true, 'and follows the profile');
  }
};
