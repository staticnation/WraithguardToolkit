/* r27 items 1 and 3 (cs-ghidra/archive/r27.md): NoSorter needs blend + bit 13 only (alphaBlend), and the
   sun glare fader's alpha (Sky.glareFaderAlpha) at key angles and hours. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = {
    console, Math, JSON, Map, Set, Float32Array, Float64Array, Int32Array, Uint8Array, DataView, ArrayBuffer, TextDecoder, Promise, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {} },
    $: () => null, escHtml: s => String(s), toast() {}, T: k => k, App: { R: null }, GameData: { sig: 1 },
  };
  vm.createContext(ctx);
  vm.runInContext(src('06_mge.js') + '\n' + src('06_gl.js') + '\nthis.__ab=alphaBlend;', ctx);
  const ab = ctx.__ab;
  const SRC = 6, DST = 7;                         // SRC_ALPHA, INV_SRC_ALPHA
  const flags = (bits) => 1 | (SRC << 1) | (DST << 5) | bits;
  const B13 = 0x2000, TEST = 0x200;
  // 1. NoSorter: blend + bit 13, with or without the alpha test (bit 9).
  t.ok(ab({ alphaFlags: flags(B13) }).nosort === true, 'blend + bit 13, no test: NoSorter');
  t.ok(ab({ alphaFlags: flags(B13 | TEST) }).nosort === true, 'blend + bit 13 + test: NoSorter');
  t.ok(!ab({ alphaFlags: flags(TEST), matAlpha: 0.5 }).nosort, 'blend + test, no bit 13: sorted');
  t.ok(ab({ alphaFlags: B13 | TEST | (SRC << 1) | (DST << 5) }) === null, 'bit 13 without blend (bit 0 clear): not a blended shape at all');
  t.ok(ab({ alphaFlags: B13 }) === null, 'bit 13 alone: nothing');
  const ns = ab({ alphaFlags: flags(B13), matAlpha: 0.5 });
  t.ok(ns.nosort && ns.src === 'SRC_ALPHA' && ns.dst === 'ONE_MINUS_SRC_ALPHA' && ns.alpha === 0.5, 'keeps its factors and material alpha');

  // 2. The glare fader alpha: sunGlare x max(0, 1 - angle / angleMax).
  const Sky = new Function(fs.readFileSync(path.join(UI, 'src', '25_sky.js'), 'utf8') + '\nreturn Sky;')();
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const T = Sky.timing();
  t.ok(T.sunGlareFaderAngleMax === 15 && T.sunGlareFaderColor.length === 3 && T.sunGlareFaderColor.every(v => v === 1), 'defaults: the game\'s 15 degrees and white');
  const A = (h, deg, glareView) => Sky.glareFaderAlpha(Sky.sunGlare(h, T, glareView), deg, T.sunGlareFaderAngleMax);
  t.ok(near(A(12, 0), 0.8), 'noon, looking at the sun: the Fader Max');
  t.ok(near(A(12, 7.5), 0.4) && near(A(12, 15), 0) && A(12, 30) === 0 && A(12, 180) === 0, 'noon: linear to 0 at the angle max, 0 past it');
  t.ok(near(A(9, 0), 0.4) && near(A(9, 7.5), 0.2), 'three hours after sunrise: half the triangle');
  t.ok(A(5, 0) === 0 && A(19, 0) === 0 && A(6, 0) === 0 && A(18, 0) === 0, 'night, dawn and dusk edges: zero');
  t.ok(near(A(12, 0, 0.25), 0.2) && A(12, 0, 0) === 0, 'x Glare View (fog a quarter, overcast none)');
  t.ok(near(Sky.glareFaderAlpha(0.8, 10, 30), 0.8 * (1 - 10 / 30)), 'a wider angle max (30)');
  t.ok(Sky.glareFaderAlpha(0.8, 0, 0) > 0 && Sky.glareFaderAlpha(0.8, NaN, 15) === 0, 'a bad angle max falls back to 15; a bad angle is 0');
  // The angle between the view direction and the sun.
  t.ok(near(Sky.angleDeg([1, 0, 0], [2, 0, 0]), 0) && near(Sky.angleDeg([1, 0, 0], [0, 3, 0]), 90) && near(Sky.angleDeg([1, 0, 0], [-1, 0, 0]), 180), 'angleDeg');
  t.ok(near(Sky.angleDeg([1, 0, 0], [Math.cos(Math.PI / 12), Math.sin(Math.PI / 12), 0]), 15, 1e-9), 'angleDeg: 15 degrees');
  // Color: [r,g,b] 0-255 from the reader, else the labeled default.
  const sv = Sky.data;
  Sky.data = { ini: { timing: { sunGlareFaderColor: [255, 0, 51], sunGlareFaderAngleMax: 30 }, weathers: {} } };
  const T2 = Sky.timing();
  t.ok(near(T2.sunGlareFaderColor[0], 1) && near(T2.sunGlareFaderColor[2], 0.2) && T2.sunGlareFaderAngleMax === 30, 'the ini values reach the timing');
  Sky.data = sv;
};
