/* Particles under lighting mode 0 (28_particles.js `partLitRoute`, FS_PART; Gardenfell 0032, cs-ghidra r26):
   source 1 (also stored for sources above 2): lighting off, texture x particle colour (uLit 0);
   source 0 or 2: lighting on with every light off and a black ambient, texture x the material's emissive,
   the particle colour unused (uLit 2); not unlit: lit as before (uLit 1). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const Renderer = function () {};
  const ctx = { console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, Float32Array,
    performance: { now: () => 0 }, SKY_GLSL: '', LIGHT_GLSL: '', Renderer };
  vm.createContext(ctx);
  vm.runInContext(src('28_particles.js'), ctx);
  const route = (u, v) => ctx.partLitRoute(u, v);
  t.ok(route(false, 2) === 1 && route(false, 0) === 1 && route(false, 1) === 1, 'a lit system stays lit');
  t.ok(route(true, 1) === 0, 'unlit, source 1: lighting off, texture x colour');
  t.ok(route(true, 0) === 2 && route(true, 2) === 2, 'unlit, source 0 or 2: emissive only');

  const tpl = s => Renderer.prototype._partTemplate.call({}, s);
  t.ok(tpl({ unlit: true, vcolMode: 1 }).litRoute === 0, 'template: unlit with source 1');
  t.ok(tpl({ unlit: true, vcolMode: 2, emissive: [1, 0.5, 0] }).litRoute === 2, 'template: unlit with source 2');
  t.ok(tpl({ unlit: true }).litRoute === 2, 'template: an old payload with no vcolMode reads as 2');
  t.ok(tpl({ vcolMode: 1 }).litRoute === 1, 'template: not unlit is lit');

  const s = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '28_particles.js'), 'utf8');
  t.ok(/uLit==2\)\{[^}]*t\.rgb\*uEmissive[^}]*alpha \*= uMatAlpha/.test(s), 'the shader draws uLit 2 as texture x emissive, material alpha');
  t.ok(/uniform1i\(pr\.u\.uLit, t\.litRoute\)/.test(s), 'the route is what is uploaded');
};
