/* The player's Open on another's door or container and Invisibility's end at a lock (src/95_wg_play_fight.js `openAt`,
   `useTool`; src/93_wg_magic.js `lockOpen`, `lockable`, `cancelInvis`; cs-ghidra/archive/r52_followups.md 3 and 4,
   cs-ghidra/archive/r54_play_skills.md 4): Open on a thing the player may not use is a Trespass whether or not it unlocks,
   the very crime a pick files; a Lock files none; Lock and Open take only a door or a container; a pick's or probe's
   attempt ends Invisibility before its Trespass, and only an NPC's thing makes a pick a Trespass. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const cells = [{ kind: 'int', gx: 0, gy: 0, name: 'Shop', refs: [] }];
  let aim = null;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [], cameraLook: () => [0, 1, 0] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
    WgPlay: { on: true, session: { form: {} }, say() {}, FIDELITY: [], target: () => (aim ? { obj: aim } : null) },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js', '95_wg_play_fight.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, M = ctx.WgMagic, F = ctx.WgPlayFight, J = JSON.stringify;
  // The copies' rules alone (a tool's use comes off its copy, 95_wg_play_menus.js `WgCopies`), without the menus themselves;
  // taken away again so that the rest runs as before.
  const copies = () => { const m = src('95_wg_play_menus.js'), a = m.indexOf('var WgCopies=') + 'var WgCopies='.length, b = m.lastIndexOf('};', m.indexOf('var WgMenus='));
    ctx.WgCopies = vm.runInContext('(' + m.slice(a, b + 1) + ')', ctx); };
  S.say = () => {}; S.drawState = () => {}; S.sound = () => {};
  let rolls = []; C.rng = () => (rolls.length ? rolls.shift() : 0.5);

  const P = S.actorOf({ player: true }, true);
  P.attr = [40, 40, 40, 50, 50, 40, 40, 40]; P.max = [100, 50, 200]; P.hp = 100; P.fp = 200;
  F.spawned(P, null); F.sheet(S, P);
  P.items = new Map(); P.equipped = new Set();

  // Every crime filed, with whether the player was still invisible as it was.
  const crimes = []; S.commitCrime = type => { crimes.push(type + (M.invisible(P) ? ' unseen' : '')); return []; };
  const invisible = () => { P._enchDid = [['mg', 'invisibility', 1]]; M.add(P, 'invisibility', 1); };
  const lk = (lock) => Object.assign({ level: 0, locked: false, key: '', trap: '' }, lock);
  const lockOf = o => S.lockState(F.lockRef(o));
  S.actorDefs.set('chest_c', { tag: 'CONT' });

  // ---- Lock and Open take only a door or a container (0x45f9a0, 0x45fb40).
  const rock = { key: 'x1', id: 'rock', _ref: { lock: lk({ level: 10, locked: true }) } };
  t.ok(/no door or container/.test(M.lockOpen(S, rock, 13, 50)) && S.lockState(rock).locked && !S.locks.has('x1'), 'Open on a thing that is no door or container: nothing');
  t.ok(/no door or container/.test(M.lockOpen(S, rock, 12, 50)) && !S.locks.has('x1'), 'nor Lock');
  t.ok(M.lockable(S, { key: 'c0', id: 'Chest_C' }) && M.lockable(S, { key: 'd0', id: 'door', doorDef: {} }) && !M.lockable(S, { player: true }), 'a container by its base, a door by its record');

  // ---- the player's Open (0x45fb40, the alarm 0x45fdd1): another's thing is a Trespass whether or not it unlocks.
  S.spellFx.set('open50', { kind: 0, list: [[13, 1, 0]] });
  S.spellDefs.set('open50', { kind: 0, cost: 5, flags: 0, effects: [[13, -1, 1, 0, 0, 50, 50, -1]] });
  S.spellFx.set('lock50', { kind: 0, list: [[12, 1, 0]] });
  S.spellDefs.set('lock50', { kind: 0, cost: 5, flags: 0, effects: [[12, -1, 1, 0, 0, 50, 50, -1]] });
  const door = { id: 'a door', refKey: 'd1', doorDef: {}, lock: lk({ level: 80, locked: true }) };
  F._ref.set('d1', { owner: 'fargoth' });
  aim = door;
  t.ok(await F.openAt(S, P, 'open50') === true && lockOf(door).locked && J(crimes) === '["Trespass"]', 'too weak for the lock: still a Trespass');
  door.lock = lk({ level: 30, locked: true });
  await F.openAt(S, P, 'open50');
  t.ok(!lockOf(door).locked && J(crimes) === '["Trespass","Trespass"]', 'unlocked: a Trespass');
  await F.openAt(S, P, 'lock50');
  t.ok(lockOf(door).locked && lockOf(door).level === 50 && crimes.length === 2, 'a Lock on another\'s: locked, no crime');
  S.locks.delete('d1');
  // Allowed: no owner, the player's, an NPC's with its global set, a faction's at the player's rank.
  const chest = { id: 'chest_c', refKey: 'c1', lock: lk({ level: 20, locked: true }) };
  aim = chest;
  S.state.globals.set('rented', { v: 1, kind: 's' });
  P.factions = new Map([['guild', 2]]);
  for (const d of [{}, { owner: 'player' }, { owner: 'fargoth', ownerGlobal: 'rented' }, { faction: 'guild', rank: 2 }]) {
    F._ref.set('c1', d); S.locks.delete('c1');
    await F.openAt(S, P, 'open50');
  }
  t.ok(!lockOf(chest).locked && crimes.length === 2, 'no owner, the player\'s, a global set, a faction\'s at its rank: no crime');
  F._ref.set('c1', { faction: 'guild', rank: 3 }); S.locks.delete('c1');
  await F.openAt(S, P, 'open50');
  t.ok(crimes.length === 3 && crimes[2] === 'Trespass', 'a faction\'s under its rank: a Trespass');
  // Open lands only on lock or trap data; on a thing that is no door or container nothing lands, and no crime.
  const bare = { id: 'chest_c', refKey: 'c2', lock: null };
  F._ref.set('c2', { owner: 'fargoth' }); aim = bare;
  await F.openAt(S, P, 'open50');
  t.ok(crimes.length === 3, 'a container with no lock or trap: Open does not land, no crime');
  const urn = { id: 'urn', refKey: 'u1', lock: lk({ level: 5, locked: true }) };
  F._ref.set('u1', { owner: 'fargoth' }); aim = urn;
  await F.openAt(S, P, 'open50');
  t.ok(lockOf(urn).locked && crimes.length === 3, 'no door or container: nothing, no crime');

  // ---- a pick's attempt ends Invisibility first (0x52d200), then its Trespass, an NPC's thing only (r54_play_skills 4).
  ctx.WgMenus = { holds: () => false, D: { gmst: {} }, rec: (tb, id) => ({ pick: { t: 'LOCK', quality: 1, health: 5 }, probe: { t: 'PROB', quality: 1, health: 5 } })[id], item(id) { return this.rec('items', id) || {}; } };
  copies();
  P.pcSkills[18] = 80; P.items.set('pick', 1); P.equipped.add('pick');
  const box = { id: 'chest_c', refKey: 'c3', lock: lk({ level: 90, locked: true }) };
  F._ref.set('c3', { owner: 'fargoth' });
  invisible(); rolls = [0.99];
  await F.useTool(box);
  t.ok(!M.invisible(P) && crimes[3] === 'Trespass', 'the Invisibility is gone before the Trespass: ' + J(crimes));
  F._ref.set('c3', { faction: 'guild', rank: 9 }); rolls = [0.99];
  await F.useTool(box);
  t.ok(crimes.length === 4, 'a faction\'s lock: the pick files no Trespass');
  invisible(); box.lock = lk({ level: 0, locked: false });
  t.ok(await F.useTool(box) === false && M.invisible(P), 'past no gate (nothing to pick): the Invisibility stays');
  P.items.delete('pick'); P.equipped.delete('pick'); P._tools = null;
  P.items.set('probe', 1); P.equipped.add('probe');
  const trapped = { id: 'chest_c', refKey: 'c4', lock: lk({ trap: 'spark' }) };
  rolls = [0.0];
  await F.useTool(trapped);
  t.ok(!M.invisible(P) && crimes.length === 4, 'a probe\'s attempt ends it too; no one\'s: no crime');
  delete ctx.WgMenus; delete ctx.WgCopies;
};
