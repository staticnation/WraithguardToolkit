/* NPC head tracking in the renderer (10_preview.js `skinTreePose` / `animChainCached` with a turn,
   06_gl.js `setBoneTurn`): a turn on one batch rotates only the named node (and what hangs under it)
   in that batch's pose; another batch sharing the skeleton - same nodes, so the same entries in the
   shared pose cache - is posed as before, whichever is posed first. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'src');
const cp = fs.readFileSync(path.join(SRC, '10_preview.js'), 'utf8');
const gl = fs.readFileSync(path.join(SRC, '06_gl.js'), 'utf8');
const pick = name => { const i = cp.search(new RegExp('^(async )?function ' + name + '\\b', 'm')); if (i < 0) throw new Error('no ' + name); const j = cp.slice(i + 1).search(/^(async function |function |const |\/\*\*|\/\* )/m); return cp.slice(i, i + 1 + j); };

const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const at = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const node = (name, pre) => ({ name, pre, preS: 1, local: I, localS: 1, start: 0, stop: 0, freq: 1, phase: 0 });
// A skeleton read twice (two actors): Bip01 -> Bip01 Spine -> Bip01 Head (5 up) -> a tip (10 forward).
const chains = () => {
  const root = node('Bip01', I), spine = node('Bip01 Spine', at(0, 0, 3)), head = node('Bip01 Head', at(0, 0, 5)), tip = node('Head Tip', at(0, 10, 0));
  return { spine: [root, spine], head: [root, spine, head], tip: [root, spine, head, tip] };
};
const skinOf = () => { const c = chains(); return { bones: ['spine', 'head', 'tip'].map(k => ({ chain: c[k], post: [...I, 1].slice(0, 12), postS: 1, trafo: I, trafoS: 1 })) }; };

module.exports = async (t) => {
  const ctx = { console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Float32Array };
  vm.createContext(ctx);
  vm.runInContext(['ctrlTime', 'keyAt', 'quatAt', 'quatMat3', 'mat3Quat', 'slerpQ', 'blendTS', 'animLinksAt', 'mul3x3', 'mulTS', 'animNodeAt', 'animChainTS', 'boneFullTS', 'sameChain', 'eulerMat3'].map(n => { try { return pick(n); } catch (_) { return ''; } }).join('\n')
    + '\n' + (() => { const i = cp.indexOf('function skinBoneMats('), j = cp.indexOf('/** Wraithguard: a bone\'s chain and still tail', i); return cp.slice(i, j); })()
    + '\n' + pick('skinLinkSig') + '\n' + pick('skinTree') + '\nthis.partHasNode=partHasNode;this.turnRot=turnRot;', ctx);
  const turnOf = (yaw, pitch) => ({ name: 'bip01 head', yaw, pitch, rot: ctx.turnRot(yaw, pitch) });
  const same = (a, b) => a.s === b.s && a.m.every((v, i) => Math.abs(v - b.m[i]) < 1e-6);
  const near = (v, w) => Math.abs(v - w) < 1e-5;

  const A = skinOf(), B = skinOf();
  const base = ctx.skinBoneMats(B, 1, null, 1);          // B first: its nodes are in the shared cache
  t.ok(near(base[1].m[11], 8) && near(base[2].m[10], 10), 'the untouched pose: head 8 up, the tip 10 forward');
  const turned = ctx.skinBoneMats(A, 1, null, 1, turnOf(Math.PI / 2, 0));
  t.ok(same(turned[0], base[0]), 'a turn leaves the bones above the head alone');
  t.ok(near(turned[1].m[0], 0) && near(turned[1].m[1], -1) && near(turned[1].m[3], 1) && near(turned[1].m[4], 0) && near(turned[1].m[11], 8) && near(turned[1].m[9], 0), 'the head turns 90 degrees about up, staying where it is: ' + JSON.stringify(turned[1].m));
  t.ok(near(turned[2].m[9], -10) && near(turned[2].m[10], 0) && near(turned[2].m[11], 8), 'what hangs under the head goes round with it: the tip is 10 to the left now ' + JSON.stringify(turned[2].m));
  const again = ctx.skinBoneMats(B, 1, null, 1);
  t.ok(base.every((m, i) => same(m, again[i])), 'the other batch sharing the skeleton is posed as before, after the turn was posed');
  const fresh = ctx.skinBoneMats(skinOf(), 2, null, 1, turnOf(0.5, 0.2));      // a turn first, at a new moment...
  const other = ctx.skinBoneMats(skinOf(), 2, null, 1);                         // ...then an actor with none
  t.ok(near(other[1].m[0], 1) && near(other[1].m[4], 1) && near(other[2].m[10], 10) && !same(fresh[1], other[1]), 'a turn posed first does not leak into the cache the others read');
  const pitched = ctx.skinBoneMats(skinOf(), 3, null, 1, turnOf(0, Math.PI / 2));
  t.ok(near(pitched[2].m[10], 0) && near(pitched[2].m[11], 18), 'a pitch of 90 tips the head up about its X axis (the tip, 10 forward, is 10 higher): ' + JSON.stringify(pitched[2].m));
  const none = ctx.skinBoneMats(skinOf(), 4, null, 1, { name: 'bip01 tail', yaw: 1, pitch: 0, rot: ctx.turnRot(1, 0) });
  t.ok(none.every((m, i) => same(m, ctx.skinBoneMats(skinOf(), 4, null, 1)[i])), 'a turn that names a node the skeleton lacks changes nothing');

  // A rigid part under the same nodes (a head piece): its chain, through animChainCached.
  const rigid = () => ({ nodes: chains().tip });
  const r0 = ctx.animChainCached(rigid(), 5);
  const rT = ctx.animChainCached(rigid(), 5, turnOf(Math.PI / 2, 0));
  const r1 = ctx.animChainCached(rigid(), 5);
  t.ok(near(r0.m[10], 10) && near(rT.m[9], -10) && near(rT.m[11], 8) && same(r0, r1), 'a rigid part: turned for the turned batch only, the cache unchanged for the next');

  // The renderer's `setBoneTurn`: only a live batch, its own pose, the part shared with others untouched.
  const m0 = gl.indexOf('  setBoneTurn(b, name'), m1 = gl.indexOf('  moveInstance(b, k, m){', m0);
  t.ok(m0 > 0 && m1 > m0, 'setBoneTurn is in the renderer');
  const R = vm.runInContext('({' + gl.slice(m0, m1).replace(/,\s*$/, '') + '})', ctx);
  R.dirty = false;
  const part = { skin: skinOf(), anim: null, _skinAt: 7 };
  const b1 = { live: true, skin: part, anim: null }, b2 = { live: true, skin: part, anim: null }, still = { live: false, skin: part };
  t.ok(R.setBoneTurn(still, 'bip01 head', 0.3, 0) === false && !still._turn, 'a batch that is not live does not turn');
  t.ok(R.setBoneTurn(b1, 'Bip01 Tail', 0.3, 0) === false && !b1._turn, 'nor to a node it lacks');
  t.ok(R.setBoneTurn(b1, 'Bip01 Head', 0.3, 0.1) === true && b1._turn && b1._turn.name === 'bip01 head', 'a live one takes it, the name in any case');
  t.ok(b1.skin !== part && Object.getPrototypeOf(b1.skin) === part && b1.skin._turn === b1._turn && b1.skin._skinAt === undefined, 'with a part of its own for the pose, its pose time cleared');
  t.ok(part._turn === undefined && b2.skin === part && !b2._turn, 'the part the other actor draws is untouched');
  b1.skin._skinAt = 9;
  R.setBoneTurn(b1, 'bip01 head', 0.3, 0.1);
  t.ok(b1.skin._skinAt === 9, 'the same turn again keeps the pose');
  R.setBoneTurn(b1, 'bip01 head', 0.4, 0.1);
  t.ok(b1.skin._skinAt === undefined && Math.abs(b1._turn.yaw - 0.4) < 1e-9, 'a changed turn clears the batch\'s pose cache');
  R.setBoneTurn(b1, 'bip01 head', 0, 0);
  t.ok(!b1._turn && !b1.skin._turn, 'zero turns it back');
};
