/* Fight on sight (77_wg_ai.js `fightNear` / `startsFight`, 73_wg_scripts.js `actorStep`): off
   by default and kept in localStorage; with it on, an actor whose fight score reaches 100
   against the player (the camera) within 7168 units starts combat as StartCombat does - and
   not before, not beyond the range, not a dead one, not one already fighting. */
'use strict';
const { addTables } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const store = new Map();
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('guard_b', 'n1', [100, 100, 0]), ref('rat', 'c1', [9000, 0, 0])] }];
  // The camera: with its distance 0 the player stands where it looks from (z 116 above the feet).
  const cam = { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  addTables(ctx);
  vm.runInContext(src('38_wg_cellkey.js') + '\n' + src('73_wg_scripts.js') + '\n' + src('77_wg_ai.js'), ctx);
  const S = ctx.WgScripts, W = ctx.WgAI;
  const guard = { key: 'n1', id: 'guard_b' };
  const A = S.actorOf(guard, true);
  A.tag = 'NPC_'; A.rates = [0, 85, 0, 0];   // Fight 85 at 141 units: 85 + 20 - 0.7 = 104
  t.ok(W.fightNear === false, 'off by default');
  S.actorsFrame(0.1);
  t.ok(!A.combat, 'off: it does not start a fight');

  W.setFightNear(true);
  t.ok(store.get('wg.aiFightNear') === '1' && W.fightNear, 'the setting is kept');
  A.rates = [0, 70, 0, 0];   // 70 + 20 - 0.7 = 89: below 100
  S.actorsFrame(0.1);
  t.ok(!A.combat, 'a score under 100 does not start one');
  A.rates = [0, 85, 0, 0]; A.disp = 90;   // a liked NPC: 85 + 19 - 40 = 64
  S.actorsFrame(0.1);
  t.ok(!A.combat, 'disposition counts, as in the exe');
  A.disp = 50;
  A.dead = true; S.actorsFrame(0.1);
  t.ok(!A.combat, 'a dead one does not');
  A.dead = false;
  cam.tz = 116 + 8000; S.actorsFrame(0.1);
  t.ok(!A.combat, 'not beyond 7168 units');
  cam.tz = 116;
  A._scanT = 1;   // its once-a-second look (cs-ghidra/archive/r42_fight.md 1)
  S.actorsFrame(0.1);
  t.ok(A.combat && A.combat.player === true, 'at 100 within range it starts combat against the player');
  t.ok(S.log.some(l => /starts a fight with the player/.test(l.text)), 'and says so');

  // Reset: a fresh read of the stored setting.
  W._fightNear = null; store.set('wg.aiFightNear', '0');
  t.ok(W.fightNear === false, 'read back from storage');

  // A flyer (its record's Flies flag, `A.flies`): the height between it and the player comes off
  // the distance in the fight score (cs-ghidra/archive/r16.md 1c). Far above the player, 3000 units away, a Fight
  // that falls short on the plain distance reaches 100.
  W.setFightNear(true); A.combat = null; A.dead = false; A.disp = 50; A.rates = [0, 85, 0, 0];
  cam.tz = 116 + 3000;
  t.ok(!W.startsFight(A, 3000), 'not a flyer, 3000 units off: 85 + 20 - 15 is under 100');
  A.flies = true;
  t.ok(W.startsFight(A, 3000), 'a flyer 3000 units below: the height is taken off the distance');
  cam.tz = 116;
  A.flies = false;
};
