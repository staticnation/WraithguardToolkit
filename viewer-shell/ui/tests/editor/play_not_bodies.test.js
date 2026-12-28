/* A container's or an activator's state in `WgScripts.actors` is no body (src/73_wg_scripts.js `isBody`). Static 2026-12-26: in
   character creation the trigger boxes stood as invisible walls, animated containers (OpenMW Graphic Herbalism) sank into the
   floor and played sounds, and activators moved like actors. They had an entry made for them (a PlayGroup, an item count
   asked) and were then walked, settled onto the floor and stood as an actor's cylinder. Also: a Disable of a reference whose
   cell is not loaded (CharGenClassNPC hides the ship and dock from inside the Census Office) is kept by id and put on that
   reference once its cell is (`call`, `bindScene`). Runs in a bare vm, no jsdom. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout, clearTimeout,
    localStorage: { getItem() { return null; }, setItem() {} }, document: { activeElement: null, querySelector: () => null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: null, R: null }, unpackTables: b => b,
    Engine: { async bytes() { return new Uint8Array(0); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts;
  S.say = () => {}; S.drawState = () => {}; S.redraw = () => {}; S.modelOfKey = () => null;
  S.actorDefs.set('guard', { tag: 'NPC_', stats: [100, 100, 100] });

  const trig = { key: 'k_trig', id: 'chargen_trigger' }, herb = { key: 'k_herb', id: 'flora_kreshweed_01' }, guard = { key: 'k_guard', id: 'guard' };
  // 1. The state of an activator and a container is kept (an item count, a group played), but it is no body; an NPC is.
  S.actorOf(trig, true); S.actorOf(herb, true); S.actorOf(guard, true);
  t.ok(!S.isBody(S.actors.get('k_trig')) && !S.isBody(S.actors.get('k_herb')), 'an activator and a container are no bodies');
  t.ok(S.isBody(S.actors.get('k_guard')) && S.isBody(S.actorOf({ player: true }, true)), 'an NPC and the player are bodies');

  // 2. A group played on an animated activator makes it no actor.
  S.actors.delete('k_herb');
  S.inst.set('k_herb', { key: 'k_herb', id: 'flora_kreshweed_01', script: 'x' });
  S.startPlay('k_herb', { slots: [null, null, null, null], queue: [] }, { group: 'Idle', loops: 0, mask: 1 });
  t.ok(!S.actors.has('k_herb'), 'PlayGroup on an animated container makes no actor of it: ' + J([...S.actors.keys()]));

  // 3. The frame walks and settles bodies only.
  const settled = [];
  S.settleActor = A => settled.push(A.key);
  S.actorStep = () => {};
  S.actorsFrame(0.016);
  t.ok(!settled.includes('k_trig') && settled.includes('k_guard'), 'only bodies are settled onto the floor: ' + J(settled));

  // 4. Disable of a reference not loaded is kept, and put on it once its cell is.
  S.learn('cgclass', { id: 'cgclass', text: 'begin cgclass\n"chargen boat"->Disable\nend' });
  const g = { script: 'cgclass', locals: null, key: 'global:cgclass' }; S.globalRun.set('cgclass', g);
  S.on = true;
  ctx.App._scene = { cells: [{ kind: 'int', name: 'Census Office', refs: [] }], origin: [0, 0] };
  S.runOne(g, null);
  t.ok(S._idOff.get('chargen boat') === true, 'the Disable is kept by id: ' + J([...S._idOff]));
  t.ok(S.fn({ name: 'getdisabled', ref: 'chargen boat', args: [] }, { self: null, run: g }) === 1, 'GetDisabled answers for it');
  const boat = { id: 'chargen boat', key: 'k_boat', pos: [0, 0, 0], rot: [0, 0, 0] };
  ctx.App._scene = { cells: [{ kind: 'ext', gx: -2, gy: -9, refs: [boat] }], origin: [0, 0] };
  S.bindScene();
  t.ok(S.disabled.has('k_boat') && !S._idOff.size, 'the boat is disabled once its cell is loaded');
};
