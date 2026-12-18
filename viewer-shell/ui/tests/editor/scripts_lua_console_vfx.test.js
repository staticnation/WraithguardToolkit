/* OpenMW Lua's console, HUD, camera pitch, effects and animation options, the page's side
   (74_wg_lua.js, 75_wg_luaui.js, 73_wg_scripts.js, 78_wg_animblend.js; the engine's Lua is
   tested in Rust, viewcore luarun): a line typed into the Scripts panel's console goes with the
   next frame and what the scripts print comes back into it with its color and mode; the HUD
   layer is hidden and shown; the view's pitch is sent; addVfx draws the model as an object the
   page places and draws live, moved with the object, not sent back to the Lua as a scene
   object, and taken off by removeVfx, by its time for a one-shot one, and by world.vfx.remove;
   playBlended's startPoint starts the group that far in, its startKey / stopKey play the
   stretch between those text keys on an actor drawn from its pool, crossfaded by the rule for
   the group and start key. */
'use strict';
const { wgtb, addTables, sceneTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cell = { kind: 'ext', gx: 0, gy: 0, name: 'Balmora', refs: [ref('guard_b', 'n1', [100, 0, 0]), ref('banner', 'a1', [200, 0, 0])] };
  const frames = [], sets = [], swaps = [];
  let answer = null, now = 1000;
  const L1 = { base: '__npc/guard_b', pool: { lib: {} }, batches: [], spec: null };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => now }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    document: { activeElement: null, body: { getBoundingClientRect: () => ({ width: 800, height: 600 }) } },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells: [cell] }, _liveRefs: new Map([['n1', L1]]),
      R: { _uvSecs: 40, cam: { az: 0, el: 0.3 }, pickables: [{ refKey: 'n1', model: '__npc/guard_b?night' }, { refKey: 'a1', model: 'f/furn_banner.nif' }] } },
    WgSound: { place: { on: false } },
    CellData: { models: new Map(), actors: new Map() },
    previewSwapActor: async (key, spec) => { swaps.push([key, spec]); return true; },
    // The actor's animation pool (18_cellpreview.js): its group's text keys, its slots set.
    WgAnimPool: {
      keys: (model, group) => model === '__npc/guard_b' && /^weapononehand$/i.test(group) ? new Map([['chop start', 0.5], ['chop min hit', 1.25]]) : null,
      slots: spec => { const one = x => { const m = /^([^@*]*)(?:@([^*]*))?(?:\*(.*))?$/.exec(x || ''); return { group: m[1], at: +m[2] || 0, speed: m[3] ? +m[3] : 1 }; };
        const p = String(spec).split(','); if (p.length === 1) { const s = one(p[0]); return [s, s, s, s]; } return p.map(one); },
      set: (L, sl, quiet, label) => { sets.push({ sl, label }); L.spec = label; return true; },
    },
    Engine: {
      async bytes(c, a) {
        if (c === 'scene_scripts') return sceneTables(await this.call(c, a));
        if (c === 'lua_scene') { const T = { guard_b: 'NPC_', banner: 'ACTI' }; return wgtb([['head', 's', [['']]], ['scripts', 's', []], ['script_flags', 'us', []], ['types', 'ss', (a.ids || []).filter(id => T[id]).map(id => [id, T[id]])]]); }
        throw new Error('no ' + c);
      },
      async call(c, a) {
        if (c === 'scene_scripts') return { objects: {}, scripts: {}, start: [], globals: [], actors: { guard_b: { tag: 'NPC_', items: [], stats: [100, 50, 80] } } };
        if (c === 'anim_groups') return JSON.stringify(Object.fromEntries(a.models.map(m => [m, [['Idle', 0, 2], ['WeaponOneHand', 10, 14], ['Idle2', 20, 24]]])));
        if (c === 'lua_run_start') return { backend: 'Lua 5.4', resources: '', note: '', answer: { effects: [], log: [], status: null } };
        if (c === 'lua_run_step') { frames.push(JSON.parse(a.frame)); const r = answer || { effects: [], log: [], status: null }; answer = null; return r; }
        return {};
      },
    },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('73_wg_scripts.js') + '\n' + src('74_wg_lua.js') + '\n' + src('75_wg_luaui.js') + '\n' + src('78_wg_animblend.js'), ctx);
  const S = ctx.WgScripts, L = ctx.WgLua, U = ctx.WgLuaUI;
  S.on = true;
  await S.gather();
  await L.start();
  t.ok(L.running, 'running');
  const step = async (effects) => { answer = { effects: effects || [], log: [], status: null }; await L.frame(0.05); await new Promise(r => setImmediate(r)); };

  // The console: what is typed goes with the next frame; what is printed comes back with its color and the mode.
  L.consoleSend('luap');
  await step([{ k: 'consoleMode', mode: 'Lua[Player]' }, { k: 'console', text: 'You are in Player context', color: 'ff00ff' }]);
  const f1 = frames[frames.length - 1];
  t.ok(f1.console && f1.console.length === 1 && f1.console[0] === 'luap', 'the typed line goes to the engine: ' + JSON.stringify(f1.console));
  t.ok(f1.player && f1.player.pitch === 0.3, 'the view\'s pitch is sent for openmw.camera: ' + JSON.stringify(f1.player));
  t.ok(L.conMode === 'Lua[Player]' && L.conLines.some(l => l.text === 'You are in Player context' && l.color === 'ff00ff'), 'the reply and the mode: ' + JSON.stringify(L.conLines));
  t.ok(L.conLines.some(l => l.text === '> luap'), 'the typed line is echoed');
  await step();
  t.ok(!frames[frames.length - 1].console, 'sent once');

  // The HUD layer hidden and shown again.
  const hudEl = { dataset: { layer: 'HUD' }, style: { display: '' } }, winEl = { dataset: { layer: 'Windows' }, style: { display: '' } };
  U.els.set('e1', hudEl); U.els.set('e2', winEl);
  await step([{ k: 'hud', on: false }]);
  t.ok(L.hud === false && hudEl.style.display === 'none' && winEl.style.display === '', 'the HUD layer is hidden, the windows are not');
  await step([{ k: 'hud', on: true }]);
  t.ok(hudEl.style.display === '', 'and shown again');
  U.els.clear();

  // addVfx: a model placed on the object, drawn live, moved with it, not a scene object for the Lua.
  await step([{ k: 'vfx', key: 'n1', model: 'meshes/e/magic_hit.nif', id: 'glow', loop: true }, { k: 'vfx', key: 'n1', model: 'meshes/e/magic_cast.nif', id: '', loop: false },
    { k: 'vfx', model: 'meshes/e/magic_area.nif', pos: [5, 6, 7], scale: 2, id: 'a', loop: true }]);
  const v1 = S.placed.find(p => p.key === 'lua:vfx:1'), v3 = S.placed.find(p => p.key === 'lua:vfx:3');
  t.ok(v1 && v1.id === '__vfx:e\\magic_hit.nif' && ctx.CellData.models.get(v1.id) === 'e\\magic_hit.nif' && v1.pos[0] === 100, 'the model is placed where the object is: ' + JSON.stringify(v1));
  t.ok(S._liveWant.has('lua:vfx:1') && S._dirtyScene, 'drawn live, by the next scene build');
  t.ok(v3 && v3.pos.join() === '5,6,7' && v3.scale === 2, 'world.vfx.spawn: at its place, at its scale');
  S.place(L.thing('n1'), { pos: [300, 40, 0] });
  await step();
  const sentKeys = frames.flatMap(f => Object.keys(f.objects || {}));
  t.ok(!sentKeys.some(k => k.startsWith('lua:vfx:')), 'the effects are not sent to the Lua as objects: ' + sentKeys.join());
  t.ok((S.moved.get('lua:vfx:1') || {}).pos.join() === '300,40,0', 'moved with the object');
  now += 2500;
  await step();
  t.ok(!S.placed.some(p => p.key === 'lua:vfx:2') && S.placed.some(p => p.key === 'lua:vfx:1'), 'the one-shot one is taken down after its time; the looping one stays');
  await step([{ k: 'vfxStop', key: 'n1', id: 'glow' }, { k: 'vfxStop', id: 'a', world: true }]);
  t.ok(!S.placed.some(p => String(p.key).startsWith('lua:vfx:')) && !S._liveWant.has('lua:vfx:1'), 'removeVfx and world.vfx.remove take them off');

  // playBlended's options: startPoint starts that far in; startKey / stopKey play the stretch, on the pool's links.
  await step([{ k: 'anim', key: 'a1', group: 'Idle2', loops: 0, speed: 1, mask: 15, startPoint: 0.25 }]);
  await new Promise(r => setImmediate(r));
  const pa = S.anims.get('a1').slots[0];
  t.ok(pa.len === 4 && pa.at === 39 && pa.ends === pa.t0 + 3000, 'startPoint 0.25 of a 4-second group: begun a second earlier, ending three seconds on: ' + JSON.stringify({ at: pa.at, len: pa.len, ends: pa.ends - pa.t0 }));
  await step([{ k: 'anim', key: 'n1', group: 'weapononehand', loops: 0, speed: 1, mask: 15, startKey: 'chop start', stopKey: 'chop min hit' }]);
  await new Promise(r => setImmediate(r));
  const pn = S.anims.get('n1').slots[0];
  t.ok(pn.from === 0.5 && pn.to === 1.25 && pn.len === 0.75, 'the stretch between the two text keys: ' + JSON.stringify({ from: pn.from, to: pn.to, len: pn.len }));
  const last = sets[sets.length - 1];
  t.ok(last && last.sl[0].from === 0.5 && last.sl[0].to === 1.25 && /^WeaponOneHand:chop start@/.test(last.label), 'set on the pool\'s links, labeled with the start key: ' + JSON.stringify(last));
  t.ok(ctx.WgAnimBlend.groupOf(last.label) === 'WeaponOneHand:chop start' && ctx.WgAnimBlend.groupOf('Idle2@3') === 'Idle2:start',
    'the crossfade\'s rule is found by the group and its start key: ' + ctx.WgAnimBlend.groupOf(last.label));

  await L.stop();
  t.ok(L.conMode === '' && !L.vfx.length, 'stopped: the console\'s mode and the effects gone');
};
