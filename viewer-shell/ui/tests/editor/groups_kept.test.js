/* The material groups kept when the still objects are the same (src/06_gl.js `setStatics`; Static 2027-01-02, "hard to test
   at 5 fps"): the distant objects joining a scene (their batches outside the groups) built the groups again, every part's
   vertices copied and baked a second time. The same grouped batches in the same order keep the groups and only take the
   ones drawn on their own anew; anything else builds them again, as before. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = { console, Math, JSON, Map, Set, WeakMap, Float32Array, Uint8Array, Int32Array, DataView, ArrayBuffer, Promise, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {} }, $: () => null };
  vm.createContext(ctx);
  vm.runInContext(['06_mge.js', '06_gl.js'].map(src).join('\n'), ctx);
  const R = Object.create(ctx.Renderer.prototype);
  let built = 0;
  R._buildGroups = function (list) { built++; this._groups = { src: list }; this._legacyStatics = list.filter(b => !this._groupable(b)); };
  const still = () => ({ n: 2, part: {}, mats: new Float32Array(24), groups: [{ at: 0, n: 2, b: [0, 0, 0, 1, 1, 1] }], texKey: null });
  const a = still(), b = still(), far = Object.assign(still(), { noGroup: true }), anim = { n: 1, part: {}, anim: {} };
  R.setStatics([a, b, anim]);
  t.ok(built === 1 && R._groups.src === R.statics && R._legacyStatics.length === 1, 'a scene: its groups built');
  const G = R._groups, occ = R._occEdits | 0;
  R.setStatics([a, b, anim, far]);
  t.ok(built === 1 && R._groups === G && G.src === R.statics, 'the distant objects join: the groups kept, drawn for this list');
  t.ok(R._legacyStatics.length === 2 && R._legacyStatics[1] === far && (R._occEdits | 0) === occ + 1, 'the ones on their own taken anew, the occlusion asked again');
  R.setStatics([a, b, anim]);
  t.ok(built === 1 && R._legacyStatics.length === 1, 'and leave: still kept');
  R.setStatics([b, a, anim]);
  t.ok(built === 2, 'another order: built again');
  R.setStatics([b, a, still()]);
  t.ok(built === 3, 'another batch: built again');
  R.setStatics([b, a, anim]); const n = built;
  R.noBake = true; R.setStatics([b, a, anim]); R.setStatics([b, a, anim]);
  t.ok(built === n + 1, 'the bake switched: built again, then kept: ' + (built - n));
  R._groups = null; R.setStatics([b, a, anim]);
  t.ok(built === n + 2, 'groups dropped (the statics disposed): built again');
};
