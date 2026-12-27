/* A scene's scripted references are bound even when Play's gathering ahead lands after the scene's own (src/73_wg_scripts.js
   `gather`, `bindScene`; 18_cellpreview.js `scriptsAhead` builds the scene after 6 s without it). Static 2026-12-25: in a new
   game the Census Office's scripts never ran, so Socucius Ergalla answered with plain dialogue instead of CharGenClassNPC's
   class menu, and the stats sheet stood on the table. Runs in a bare vm, no jsdom. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const refs = [{ id: 'socucius ergalla', key: 'k1', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }, { id: 'chargen statssheet', key: 'k2', pos: [50, 0, 0], rot: [0, 0, 0], scale: 1 }];
  const cells = [{ kind: 'int', name: 'Seyda Neen, Census and Excise Office', refs }];
  const asks = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout, clearTimeout,
    localStorage: { getItem() { return null; }, setItem() {} }, document: { activeElement: null, querySelector: () => null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: null, R: { cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [], cameraLook: () => [0, 1, 0] } },
    unpackTables: b => b,
    // Each `scene_scripts` ask waits until the test answers it.
    Engine: { bytes(cmd, args) { return new Promise(r => asks.push({ ids: args.ids, answer: r })); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts;
  S.say = () => {}; S.drawState = () => {};
  S.readScene = tb => tb;
  S.on = true; S._globalsRead = true;
  const answer = { objects: { 'socucius ergalla': 'CharGenClassNPC', 'chargen statssheet': 'CharGenStatsSheet' }, scripts: {} };

  // ---- the ahead gathering is out when the scene's own one runs.
  const ahead = S.gather([{ refs }]);
  t.ok(asks.length === 1 && J(asks[0].ids.slice().sort()) === '["chargen statssheet","socucius ergalla"]', 'the ahead gathering asks for the cell\'s ids: ' + J(asks.map(a => a.ids)));
  ctx.App._scene = { cells, centre: cells[0], origin: [0, 0] };
  const own = S.gather();
  await new Promise(r => setTimeout(r, 0));
  t.ok(asks.length === 1, 'the scene\'s own gathering asks for nothing already asked');
  t.ok(!S.inst.has('k1'), 'and binds nothing yet: the objects\' scripts are not known');
  asks[0].answer(answer);
  await Promise.all([ahead, own]);
  t.ok(S.inst.has('k1') && S.inst.get('k1').script === 'CharGenClassNPC' && S.inst.has('k2'), 'once it lands, every scripted reference of the scene is bound: ' + J([...S.inst.keys()]));
  t.ok((S.inst.get('k1') || {}).cell === 'seyda neen, census and excise office', 'in its room, so its script runs while the room is loaded: ' + (S.inst.get('k1') || {}).cell);

  // ---- an ahead gathering that lands after the scene's own one has finished binds the scene itself.
  S.inst.clear(); S._asked.clear(); S.objScript.clear(); asks.length = 0;
  ctx.App._scene = null;
  const late = S.gather([{ refs }]);
  ctx.App._scene = { cells, centre: cells[0], origin: [0, 0] };
  S._gathering.clear();   // the scene's own gathering gave up waiting for it (its 30 s)
  await S.gather();
  t.ok(!S.inst.has('k1'), 'the scene\'s own gathering bound nothing without it');
  asks[0].answer(answer);
  await late;
  t.ok(S.inst.has('k1') && S.inst.has('k2'), 'the late one binds the scene when it lands: ' + J([...S.inst.keys()]));

  // ---- one missed any other way is bound by the once-a-second check, and said (`bindMissed`, Static 2026-12-27).
  const said = []; S.say = (a, k, m) => said.push([k, m]);
  S.inst.delete('k1');
  t.ok(S.bindMissed() === 1 && S.inst.has('k1') && said.some(([k, m]) => k === 'warn' && /bound late: .*socucius ergalla \(CharGenClassNPC\)/.test(m)), 'a scripted reference left unbound is bound, and said: ' + J(said));
  t.ok(S.bindMissed() === 0, 'and nothing more when every one is bound');
};
