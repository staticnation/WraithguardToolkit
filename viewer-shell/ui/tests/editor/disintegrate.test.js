/* Disintegrate Weapon (37) and Armor (38) (92_wg_combat.js `disintegrate`, `disintegrateStep`; cs-ghidra/magic.md 8.11):
   unpatched, each frame's part cut to a whole number, a weapon as new never touched, the shield before other armor and
   then r69's order, a piece under 1 taken off; the Code Patch's fix 112, magnitude x duration at once; creatures untouched. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells: [] }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 0, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['19_wg_codepatch.js', '38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, P = ctx.WgCodePatch;
  const said = []; S.say = (s, kind, text) => said.push(text); S.drawState = () => {};
  C.rng = () => 0.5;
  S.weapons.set('dag', { kind: 0, attack: [4, 5, 3, 5, 5, 11], speed: 2, reach: 1, weight: 1, health: 400 });
  const sk = new Array(27).fill(30);
  const npc = (cond, armor, creature) => ({
    key: 'melar', id: 'melar', tag: 'NPC_', t: { key: 'melar' }, hp: 45, mp: 100, fp: 160, max: [45, 100, 160], items: new Map(), _cb: { mode: null },
    fight: { sheet: { attrs: [50, 50, 30, 40, 50, 40, 30, 40], creature: !!creature }, skills: sk, gear: { weapon: 'dag', ar: 0, cond }, armor: armor || [] },
  });
  // [effect, attribute, range, area, duration, min, max, skill]
  const dis = (e, dur, mag) => [[e, -1, 0, 0, dur, mag, mag, -1]];

  // A weapon as new is never touched unpatched, and the effect ends at once.
  let M = npc(400);
  C.effects(S, null, M, dis(37, 10, 100), null);
  t.ok(M.fight.gear.cond === 400 && !(M.dots || []).length, 'unpatched: a weapon as new is not touched (' + M.fight.gear.cond + ')');

  // A worn-down weapon: magnitude 30 at 60 frames a second is 0.5 a frame, cut to 0: nothing comes off.
  M = npc(300);
  C.effects(S, null, M, dis(37, 10, 30), null);
  for (let i = 0; i < 60; i++) C.dotsFrame(S, M, 1 / 60);
  t.ok(M.fight.gear.cond === 300 && M.dots.length === 1, 'unpatched: under 1 a frame takes nothing (' + M.fight.gear.cond + ')');
  // Magnitude 120 at 60 frames is 2 a frame.
  M = npc(300);
  C.effects(S, null, M, dis(37, 10, 120), null);
  for (let i = 0; i < 60; i++) C.dotsFrame(S, M, 1 / 60);
  t.ok(M.fight.gear.cond === 180, 'unpatched: 2 a frame for a second takes 120 (' + M.fight.gear.cond + ')');
  // The weapon broken: taken off and the effect ended.
  M = npc(3);
  C.effects(S, null, M, dis(37, 10, 120), null);
  C.dotsFrame(S, M, 1 / 60); C.dotsFrame(S, M, 1 / 60);
  t.ok(!M.fight.gear.weapon && !M.dots.length && said.some(s => /breaks/.test(s)), 'the weapon under 1 is taken off and the effect ends');

  // Armor: the shield first, whatever the list's order.
  const piece = (slot, cond) => ({ id: 'p' + slot, slot, rating: 10, health: 100, cond });
  M = npc(400, [piece(1, 100), piece(8, 100)]);
  C.effects(S, null, M, dis(38, 10, 120), null);
  for (let i = 0; i < 30; i++) C.dotsFrame(S, M, 1 / 60);
  t.ok(M.fight.armor.find(p => p.slot === 8).cond === 40 && M.fight.armor.find(p => p.slot === 1).cond === 100, 'armor: the shield first');
  for (let i = 0; i < 30; i++) C.dotsFrame(S, M, 1 / 60);
  t.ok(!M.fight.armor.some(p => p.slot === 8) && !M.dots.length && M.fight.armor[0].cond === 100, 'the shield at 0 is taken off and the effect ends');

  // After the shield (cs-ghidra/archive/r69_open_rows.md): cuirass, left and right pauldron, the gauntlets (a bracer in its
  // gauntlet's slot), helmet, greaves, boots, whatever the worn list's order. Each cast breaks one piece and ends.
  M = npc(400, [5, 0, 7, 4, 3, 6, 1, 2].map(s => piece(s, 100)));
  const gone = [];
  for (let i = 0; i < 8; i++) {
    const before = M.fight.armor.map(p => p.slot);
    C.effects(S, null, M, dis(38, 10, 6000), null);
    C.dotsFrame(S, M, 1 / 60);
    gone.push(...before.filter(s => !M.fight.armor.some(p => p.slot === s)));
  }
  t.ok(gone.join() === '1,2,3,6,7,0,4,5' && !M.dots.length, 'armor after the shield: cuirass, pauldrons, gauntlets, helmet, greaves, boots (' + gone.join() + ')');

  // A bracer goes before either gauntlet (cs-ghidra/archive/r72_guesses_and_rows.md 8), known by its record.
  {
    const was = ctx.WgMenus;
    ctx.WgMenus = { item: id => (id === 'p7' ? { t: 'ARMO', st: 10 } : { t: 'ARMO', st: 6 }) };
    M = npc(400, [piece(6, 100), piece(7, 100)]);
    C.effects(S, null, M, dis(38, 10, 6000), null); C.dotsFrame(S, M, 1 / 60);
    t.ok(M.fight.armor.length === 1 && M.fight.armor[0].slot === 6, 'a right bracer before a left gauntlet');
    ctx.WgMenus = was;
  }

  // A creature is not touched.
  M = npc(300, [piece(1, 100)], true);
  C.effects(S, null, M, dis(38, 10, 120), null);
  t.ok(!(M.dots || []).length && M.fight.armor[0].cond === 100, 'a creature is not touched');

  // Fix 112: magnitude x duration at once, a weapon as new too.
  P.forced[112] = true;
  M = npc(400);
  C.effects(S, null, M, dis(37, 2, 30), null);
  t.ok(M.fight.gear.cond === 340 && !(M.dots || []).length, 'fix 112: 30 x 2 off at once, as new or not (' + M.fight.gear.cond + ')');
  M = npc(400, [piece(1, 100)]);
  C.effects(S, null, M, dis(38, 0, 30), null);
  t.ok(M.fight.armor[0].cond === 70, 'fix 112: with no duration, x 1 (' + M.fight.armor[0].cond + ')');
  P.forced = {};
};
