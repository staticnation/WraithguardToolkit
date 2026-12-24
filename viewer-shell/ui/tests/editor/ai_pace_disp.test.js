/* The Preview AI's pace by the exe's dispatcher (viewer-shell/cs-ghidra/archive/r9.md 1): an NPC's sneak, Swift Swim and the
   fly pace (a Flies creature, Levitate); the player's Invisibility and Chameleon read from 93_wg_magic.js's `WgMagic`
   when the page has it (joined with the Preview's switches); an NPC's disposition from its record (`lua_record`'s
   baseDisposition, cs-ghidra/archive/r16.md 1a) in the fight score and the Hello filter. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const asked = [];
  const player = { key: 'player', id: 'player', player: true };
  const actors = new Map([['player', player]]);
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, WeakSet,
    App: { _scene: { cells: [] }, R: null }, localStorage: { getItem: () => null, setItem: () => {} },
    Engine: { call: async (cmd, a) => { asked.push([cmd, a]); return cmd === 'lua_record' ? { id: a.id, baseDisposition: a.id === 'grump' ? 10 : -56 } : null; } },
    WgScripts: { actors, posOf: t => t.player ? [0, 0, 0] : t.pos.slice(), state: { globals: new Map() } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('77_wg_ai.js'), ctx);
  const W = ctx.WgAI, g = W.gs.ai;
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

  t.ok(g.fSneakSpeedMultiplier === 0.5 && g.fMinFlySpeed === 5 && g.fMaxFlySpeed === 300, 'the exe\'s sneak and fly defaults (cs-ghidra/archive/r9.md 1)');

  // Sneak: an NPC's walk x 0.5, and its run and swim with it; a creature's walk has no sneak factor.
  const npc = { tag: 'NPC_', move: { speed: 50, athletics: 0, creature: false } };
  const base = W.speeds(npc), sn = W.speeds(Object.assign({ sneak: true }, npc));
  t.ok(near(base.walk, 225) && near(sn.walk, 112.5) && near(sn.run, base.run / 2) && near(sn.swimWalk, base.swimWalk / 2), 'sneaking halves an NPC\'s walk, run and swim ' + sn.walk);
  const crea = { tag: 'CREA', move: { speed: 50, athletics: -1, creature: true } };
  t.ok(near(W.speeds(Object.assign({ sneak: true }, crea)).walk, W.speeds(crea).walk), 'a creature does not sneak slower');

  // Swift Swim: the swim x (1 + magnitude/100), from the actor's field or WgMagic.
  const ss = W.speeds(Object.assign({ swiftSwim: 50 }, npc));
  t.ok(near(ss.swimWalk, base.swimWalk * 1.5) && near(ss.walk, base.walk), 'Swift Swim 50: the swim x 1.5, the walk as it was');

  // Fly: (300 - 5) x (Speed/100 + Levitate/100) + 5; a Flies creature or a levitating actor flies.
  t.ok(near(base.fly, 295 * 0.5 + 5), 'fly pace at Speed 50 ' + base.fly);
  const lv = Object.assign({ levitate: 20 }, npc);
  t.ok(near(W.speeds(lv).fly, 295 * 0.7 + 5) && W.flying(lv) && !W.flying(npc) && W.flying(Object.assign({ flies: true }, crea)), 'Levitate 20 adds 0.2; flying: Flies or Levitate');
  // Encumbrance scales the fly pace too, a creature's included.
  const heavy = Object.assign({}, crea, { move: Object.assign({}, crea.move, { capacity: 100, burden: 50 }) });
  t.ok(near(W.speeds(heavy).fly, (295 * 0.5 + 5) * (1 - 0.75 * 0.5)), 'the fly pace takes the encumbrance factor');

  // The player's Invisibility and Chameleon: the switches alone, then WgMagic's on the 'player' actor.
  W._pInvis = false; W._pCham = 0;
  t.ok(!W.playerUnseen(), 'no switch, no magic layer: seen');
  const mag = { inv: false, cham: 0 };
  ctx.WgMagic = { invisible: A => A === player && mag.inv, chameleon: A => A === player ? mag.cham : 0, unseen: A => !!A.hidden, mag: (A, k) => (k === 'swiftSwim' && A.ssMag) || 0 };
  vm.runInContext('var WgMagic=this.WgMagic;', ctx);
  mag.cham = 75; t.ok(W.playerUnseen() && W.fightExtras({}, null).chameleon === 75, 'WgMagic\'s Chameleon 75 on the player: unseen, and the fight score is told');
  t.ok(W.fightScore(100, 0, 50, false, W.fightExtras({}, null)) === 0, 'the fight score is 0 against an unseen player');
  mag.cham = 74; t.ok(!W.playerUnseen(), 'Chameleon 74: seen');
  mag.inv = true; t.ok(W.playerUnseen() && W.fightExtras({}, null).invisible === 1, 'WgMagic\'s Invisibility on the player');
  mag.inv = false; W._pCham = 80; t.ok(W.playerUnseen(), 'the switch still counts beside the magic layer');
  W._pCham = 0;
  t.ok(W.hiddenFrom({ key: 'n', hidden: true }) && !W.hiddenFrom({ key: 'n' }), 'an actor hidden by WgMagic.unseen is not looked at');
  t.ok(near(W.speeds(Object.assign({ ssMag: 100 }, npc)).swimWalk, base.swimWalk * 2), 'WgMagic.mag gives Swift Swim');

  // Disposition: the record's byte through lua_record, asked once; null until it is in; a creature has none.
  const A = { tag: 'NPC_', id: 'grump', key: 'r1' };
  t.ok(W.dispOf(A) === null && W.dispOf(A) === null, 'unknown until the record is read');
  await new Promise(r => setTimeout(r, 0));
  t.ok(asked.filter(x => x[0] === 'lua_record').length === 1 && W.dispOf(A) === 10, 'the record\'s baseDisposition, asked once: ' + W.dispOf(A));
  const B = { tag: 'NPC_', id: 'odd', key: 'r2' }; W.dispOf(B); await new Promise(r => setTimeout(r, 0));
  t.ok(W.dispOf(B) === 100, 'a byte read as -56 (200) is clamped to 100 as the loader does: ' + W.dispOf(B));
  A.disp = 70; t.ok(W.dispOf(A) === 70, 'a live disposition set on the actor wins');
  delete A.disp;
  t.ok(W.dispOf({ tag: 'CREA', id: 'rat' }) === null, 'a creature has no disposition');
  // In the fight score: Fight 60 at 0 units, disposition 10 adds 40 -> 120 + 20 = 100+, it starts.
  W._fightNear = true;
  t.ok(W.startsFight(Object.assign({ rates: [0, 60, 0, 0], t: { pos: [0, 0, 0] } }, A), 0), 'the record\'s low disposition starts a fight a neutral 50 would not');
  t.ok(!W.startsFight({ tag: 'NPC_', id: 'new', key: 'r3', rates: [0, 60, 0, 0], t: { pos: [0, 0, 0] } }, 0), 'unknown yet: no term, no fight');
};
