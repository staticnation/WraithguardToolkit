/* A lock MWScript changes reaches the Lua (src/74_wg_lua.js `delta`): between scene builds the frame sent only what scripts
   moved, placed or switched, so a door a script unlocked stayed locked to types.Lockable. Static 2026-12-27: the Census
   Office door showed Unlocked but would not open, and a lockpicking mod refused it as a locked door. Runs in a bare vm. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout, clearTimeout,
    localStorage: { getItem() { return null; }, setItem() {} }, document: { activeElement: null, querySelector: () => null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: null, R: null }, unpackTables: b => b,
    Engine: { async bytes() { return new Uint8Array(0); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '74_wg_lua.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, L = ctx.WgLua;
  S.say = () => {}; S.drawState = () => {};
  const door = { id: 'chargen door hall', key: 'd1', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, lock: { level: 50, locked: true } };
  ctx.App._scene = { cells: [{ kind: 'int', name: 'Seyda Neen, Census and Excise Office', refs: [door] }], origin: [0, 0] };
  L._all = true;
  const first = L.delta(0.05);
  t.ok(first.objects && first.objects.d1 && first.objects.d1.lock === 50, 'the scene sends the door locked at 50: ' + JSON.stringify(first.objects && first.objects.d1));
  t.ok(!(L.delta(0.05).objects || {}).d1, 'nothing again while nothing changes');
  S.unlockRef({ key: 'd1' });
  const after = L.delta(0.05);
  t.ok(after.objects && after.objects.d1 && after.objects.d1.lock === 0 && after.objects.d1.lockWas === 50, 'a script\'s Unlock reaches the Lua at once: ' + JSON.stringify(after.objects && after.objects.d1));
  t.ok(!(L.delta(0.05).objects || {}).d1, 'and once');
  S.locks.set('d1', 70);
  const relock = L.delta(0.05);
  t.ok(relock.objects && relock.objects.d1 && relock.objects.d1.lock === 70, 'a Lock 70 too: ' + JSON.stringify(relock.objects && relock.objects.d1));
};
