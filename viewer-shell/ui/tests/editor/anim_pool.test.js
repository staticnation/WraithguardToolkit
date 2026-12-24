/* The animation pool (18_cellpreview.js `WgAnimPool`, `previewSwapActor`, `previewWarmActor`; cs-ghidra/archive/r37.md 5): a
   live actor takes links of its own once (its base mesh's parts copied, one set of batches), and a group is then set on
   those links in place - the group's keys from the engine's `anim_pool`, shared by every actor of the model, its window
   and its clock - with no mesh built. A four-slot spec sets each bone group's links; a node the group does not key
   stands in its rest pose; a group the pool lacks is built as before; another actor's links are not touched. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');

module.exports = async (t) => {
  const cp = fs.readFileSync(path.join(UI, 'src', '18_cellpreview.js'), 'utf8');
  const pick = name => { const i = cp.search(new RegExp('^(async )?function ' + name + '\\b', 'm')); if (i < 0) throw new Error('no ' + name); const j = cp.slice(i + 1).search(/^(async function |function |const |\/\*\*|\/\* )/m); return cp.slice(i, i + 1 + j); };
  const pickConst = name => { const i = cp.search(new RegExp('^const ' + name + '\\b', 'm')); if (i < 0) throw new Error('no ' + name); const j = cp.slice(i + 1).search(/^\};$/m); return cp.slice(i, i + 1 + j + 3).replace(/^const /, 'var '); };

  const keys = (t0, t1, v) => [[t0, v, 0, 0, 0], [t1, v, 0, 0, 0]];
  const LIB = {
    idle: [2, { 'bip01 pelvis': { rot: keys(0, 2, 1), xyz: null, xyzOrder: 0, trans: [], scale: [] }, 'bip01 l upperarm': { rot: keys(0, 2, 0.9), xyz: null, xyzOrder: 0, trans: [], scale: [] } }],
    walkforward: [1, { 'bip01 pelvis': { rot: keys(0, 1, 0.5), xyz: null, xyzOrder: 0, trans: [[0, 0, 0, 3]], scale: [] } }],
  };
  const asked = [], loads = [], swaps = [], blends = [];
  const link = name => ({ name, pre: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], local: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], flags: 8, freq: 1, phase: 0, start: 0, stop: 2, rot: keys(0, 2, 1), xyz: null, xyzOrder: 0, trans: [], scale: [] });
  // The base mesh: one rigid part under the pelvis, one skinned part with a pelvis bone and an upper-arm bone.
  const shared = [
    { idx: [0, 1, 2], glTex: null, anim: { nodes: [link('Bip01 Pelvis')] } },
    { idx: [0, 1, 2], glTex: null, skin: { bones: [{ chain: [link('Bip01 Pelvis')] }, { chain: [link('Bip01 Pelvis'), link('Bip01 L UpperArm')] }] } },
  ];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Float32Array,
    performance: { now: () => 0 },
    App: { R: { _uvSecs: 10, swapLive: (old, add) => swaps.push([old, add]), buildStaticBatch: (part, inst) => ({ part, n: inst.n }) } },
    Engine: { async call(c, a) { asked.push([c, a]); if (c !== 'anim_pool') return {}; return JSON.stringify({ [a.models[0]]: a.models[0] === '__npc/nopool' ? {} : LIB }); } },
    loadMeshes: async (asks) => { loads.push(asks[0]); return [{ parts: asks[0] === '__npc/guard' || asks[0] === '__npc/nopool' ? shared : [{ idx: [0], glTex: null, n: asks[0] }], visAabb: null }]; },
    WgAnimBlend: { begin: (o, n, from, to) => { blends.push([o === n, from, to, o[0].part.anim && o[0].part.anim.nodes[0].rot]); return true; }, load() {} },
  };
  vm.createContext(ctx);
  vm.runInContext(['animModel', 'previewSwapActor', 'liveBatches', 'liveReplace', 'previewWarmActor'].map(pick).join('\n') + '\n' + pickConst('WgBlink') + '\n' + pickConst('WgAnimPool') +
    "\nvar NPC_MESH_PREFIX='__npc/', CORPSE_SLAB='__corpse_slab';", ctx);
  const P = ctx.WgAnimPool;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const live = (key, base) => { const L = { arr: new Float32Array(12), i: 0, batches: shared.map(part => ({ part })), runs: [], vis: null, full: null, k: 0, pick: { model: base }, model: base, base, still: false, ask: 0, spec: null }; L.full = L.arr; ctx.App._liveRefs.set(key, L); return L; };
  ctx.App._liveRefs = new Map();
  const L = live('n1', '__npc/guard'), L2 = live('n2', '__npc/guard');

  // ---- the bone groups, as viewcore's anim::bone_group.
  t.ok([['Bip01 Pelvis', 0], ['Bip01 Spine1', 1], ['Bip01 Head', 1], ['Bip01 L UpperArm', 2], ['Shield Bone', 2], ['Bip01 R Hand', 3], ['Weapon Bone', 3], ['Bip01 L Thigh', 0]].every(([n, g]) => P.boneGroup(n) === g),
    'bone groups by name: ' + ['Bip01 Pelvis', 'Bip01 Spine1', 'Bip01 L UpperArm', 'Weapon Bone'].map(n => P.boneGroup(n)));

  // ---- adopted: links of its own, one set of batches; the model's pool asked for once.
  t.ok((await P.adopt('n1')) === true && L.pool && swaps.length === 1 && L.batches.every(b => !shared.includes(b.part)), 'adopted: its own parts, swapped in once');
  const own = P.links(L);
  t.ok(own.length === 4 && own.every(x => !P.links({ batches: shared.map(part => ({ part })) }).includes(x)), 'its links are copies: ' + own.length);
  await P.adopt('n2');
  t.ok(asked.filter(a => a[0] === 'anim_pool').length === 1, 'the pool of a model is asked for once, for every actor of it');

  // ---- a whole-body walk: no mesh, the links on the walk's keys and clock, blended from the pose before.
  loads.length = 0; swaps.length = 0;
  const before = L.batches[0].part.anim.nodes[0].rot;
  t.ok((await ctx.previewSwapActor('n1', 'WalkForward@10*1.5')) === true && !loads.length && !swaps.length, 'walking: no mesh loaded, no batches swapped');
  const pel = L.batches[0].part.anim.nodes[0];
  t.ok(same(pel.rot, LIB.walkforward[1]['bip01 pelvis'].rot) && same(pel.trans, [[0, 0, 0, 3]]) && pel.start === 0 && pel.stop === 1 && pel.freq === 1.5 && pel.phase === -15 && (pel.flags & 6) === 0 && (pel.flags & 8),
    'the pelvis on the walk: window 0-1, rate 1.5, its first frame at the clock\'s 10: ' + JSON.stringify([pel.start, pel.stop, pel.freq, pel.phase]));
  const arm = L.batches[1].part.skin.bones[1].chain[1];
  t.ok(arm.rot.length === 0 && arm.stop === 1, 'a node the walk does not key (the upper arm): its rest pose');
  t.ok(blends.length === 1 && blends[0][0] && blends[0][1] === null && blends[0][2] === 'WalkForward@10*1.5' && blends[0][3] === before, 'blended from the pose it was in (asked before the links changed)');
  t.ok(L.batches[1].part.skin._tree === null && L.batches[0].part.anim._sigs === null, 'its posing caches dropped');
  t.ok(L2.batches[0].part.anim.nodes[0].rot !== pel.rot && shared[0].anim.nodes[0].rot.length === 2 && shared[0].anim.nodes[0].stop === 2, 'another actor and the shared mesh are not touched');

  // ---- four slots: each bone group's own; an empty slot the idle.
  await ctx.previewSwapActor('n1', 'WalkForward@0,,Idle@0,');
  t.ok(same(L.batches[1].part.skin.bones[1].chain[0].rot, LIB.walkforward[1]['bip01 pelvis'].rot) && same(L.batches[1].part.skin.bones[1].chain[1].rot, LIB.idle[1]['bip01 l upperarm'].rot) && L.batches[1].part.skin.bones[1].chain[1].stop === 2,
    'the legs walk, the left arm plays the idle');

  // ---- back to the idle (no spec), the same spec again: nothing to do.
  await ctx.previewSwapActor('n1', null);
  t.ok(L.spec === null && same(L.batches[0].part.anim.nodes[0].rot, LIB.idle[1]['bip01 pelvis'].rot) && L.batches[0].part.anim.nodes[0].start === 0 && L.batches[0].part.anim.nodes[0].stop === 2, 'its idle: the pool\'s idle');
  const nb = blends.length; await ctx.previewSwapActor('n1', null);
  t.ok(blends.length === nb, 'the same again: nothing');

  // ---- a group the pool does not have: built as before; the actor takes its links again at its next change.
  loads.length = 0;
  t.ok((await ctx.previewSwapActor('n1', 'Hit2@3')) === true && loads[0] === '__npc/guard?group=Hit2@3' && L.pool === null, 'Hit2 (not in the pool): its mesh built, as before');
  await Promise.resolve(); await new Promise(r => setTimeout(r, 0));
  t.ok(L.pool === null, 'not adopted while it plays a group the pool lacks');
  loads.length = 0;
  t.ok((await ctx.previewSwapActor('n1', 'WalkForward@20')) === true && L.pool && !loads.some(x => String(x).includes('group=')), 'the walk again: adopted, and no mesh built for it: ' + JSON.stringify(loads));

  // ---- warming: covered by the pool, nothing is built; a model with no pool builds as before.
  loads.length = 0;
  t.ok((await ctx.previewWarmActor('n2', 'WalkForward@0*1.3')) === true && !loads.some(x => String(x).includes('group=')), 'a warm the pool covers builds nothing');
  live('n3', '__npc/nopool');
  t.ok((await ctx.previewWarmActor('n3', 'WalkForward@0*1.3')) === true && loads.includes('__npc/nopool?group=WalkForward@0*1.3'), 'a model the pool has nothing for: built as before');
  t.ok(!ctx.App._liveRefs.get('n3').pool, 'and not adopted');

  // ---- one pool a set of animation files: two NPCs the engine says stand on the same files share it, and a group asked
  // for before the pool is in waits for it - no mesh is built meanwhile (Static 2026-12-22: 160 s of engine time).
  {
    const call = ctx.Engine.call;
    let open; const gate = new Promise(r => { open = r; });
    ctx.Engine.call = async (c, a) => {
      if (c === 'anim_pool_keys') { asked.push([c, a]); return JSON.stringify(Object.fromEntries(a.models.map(m => [m, 'xbase_anim.kf|1|2']))); }
      if (c === 'anim_pool') { asked.push([c, a]); await gate; return JSON.stringify({ [a.models[0]]: LIB }); }
      return call(c, a);
    };
    const wasLoad = ctx.loadMeshes; ctx.loadMeshes = async (asks) => { loads.push(asks[0]); return [{ parts: shared, visAabb: null }]; };
    asked.length = 0; loads.length = 0;
    const A = live('s1', '__npc/watchman_a'), B = live('s2', '__npc/watchman_b');
    const one = ctx.previewSwapActor('s1', 'Idle@744.045'), late = ctx.previewSwapActor('s1', 'WalkForward@749.296'), two = ctx.previewSwapActor('s2', 'WalkForward@749.296');
    await new Promise(r => setTimeout(r, 0));
    t.ok(!loads.length, 'nothing is built while the pool is on its way: ' + JSON.stringify(loads));
    open(); await Promise.all([one, late, two]);
    t.ok(asked.filter(a => a[0] === 'anim_pool').length === 1 && A.pool && B.pool && A.pool.lib === B.pool.lib, 'one pool read for the two');
    t.ok(!loads.some(x => String(x).includes('group=')) && A.spec === 'WalkForward@749.296' && B.spec === 'WalkForward@749.296', 'both walk, the newest group asked for wins, no mesh built: ' + JSON.stringify([A.spec, B.spec, loads]));
    ctx.Engine.call = call; ctx.loadMeshes = wasLoad;
  }

  // ---- the eye blink (cs-ghidra/archive/r44_anim.md 1g): the open eye held rand % 300 x 0.01 + 2.0 s, the blink played
  // through at the controller's own speed, then the open eye again for a new pause.
  {
    const B = ctx.WgBlink;
    t.ok(B.pause(() => 0) === 2 && Math.abs(B.pause(() => 299 / 32768) - 4.99) < 1e-9 && B.pause(() => 300 / 32768) === 2 && Math.abs(B.pause(() => 0.999999) - 2.67) < 1e-9,
      'the pause is rand % 300 x 0.01 + 2.0 (2.0 to 4.99 s): ' + [B.pause(() => 0), B.pause(() => 299 / 32768), B.pause(() => 0.999999)]);
    const rolls = [0, 100 / 32768];
    const c = B.attach({ flags: 8, freq: 2, phase: 0, start: 1, stop: 1.5, targets: [] }, () => rolls.shift());
    const at = [0, 1, 1.99, 2, 2.1, 2.24, 2.26, 3, 5.25, 5.3].map(x => Math.round(B.time(c, x) * 1000) / 1000);
    t.ok(JSON.stringify(at) === JSON.stringify([1, 1, 1, 1, 1.2, 1.48, 1, 1, 1, 1.08]),
      'held open (the start) for the pause (2 s), the blink from the start to the stop at the controller\'s frequency, then open for the next 3 s from the frame it ended (2.26): ' + JSON.stringify(at));
    const head = { idx: [0], glTex: null, morph: { flags: 8, freq: 1, phase: 0, start: 0, stop: 0.3, targets: [] } };
    const mine = ctx.WgAnimPool.ownPart(head, true), other = ctx.WgAnimPool.ownPart(head, true), crea = ctx.WgAnimPool.ownPart(head, false);
    t.ok(mine.morph.blink && other.morph.blink && mine.morph.blink !== other.morph.blink && !head.morph.blink && !crea.morph.blink && crea.morph === head.morph,
      'an NPC\'s own face morph gets a blink clock of its own; the shared part and a creature\'s keep the file\'s loop');
    // The renderer's controller clock asks it (10_preview.js `ctrlTime`).
    const pv = fs.readFileSync(path.join(UI, 'src', '10_preview.js'), 'utf8');
    const i = pv.search(/^function ctrlTime\b/m), j = pv.slice(i + 1).search(/^\}/m);
    const ct = new vm.Script(pv.slice(i, i + 2 + j) + '; ctrlTime;').runInContext(ctx);
    const c2 = B.attach({ flags: 8, freq: 1, phase: 0, start: 0, stop: 0.3, targets: [] }, () => 0);
    t.ok(ct(c2, 1) === 0 && ct(c2, 2.9) === 0 && Math.abs(ct(c2, 3.1) - 0.1) < 1e-9 && ct({ flags: 8, freq: 1, phase: 0, start: 0, stop: 0.3 }, 1.1) > 0.09,
      'ctrlTime takes the blink clock for a controller with one, the file\'s loop otherwise');
  }
};
