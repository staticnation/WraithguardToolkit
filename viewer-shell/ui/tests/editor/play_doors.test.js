/* Swinging doors and the bodies round them (src/95_wg_play.js `inDoorWay`, `stepAside`, `npcDoor`, `npcActivated`;
   cs-ghidra/archive/r67_teleports.md 3): a leaf waits, silent, for whoever stands on the side it turns to, and one an opening
   leaf touches runs out of its way; an NPC (or a creature with the Biped flag) with a package that is no wander opens the door it walks
   into, a locked one only with its key, a scripted one by asking its script first, an open one it shuts. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/95_wg_play.js'], html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>' });
  const P = w.WgPlay;
  const J = JSON.stringify;
  // The page's own transform (18_cellpreview.js), for the leaf's turn.
  w.eval(`refMatrix=function(pos,rot,scale){
    const cx=Math.cos(-rot[0]), sx=Math.sin(-rot[0]), cy=Math.cos(-rot[1]), sy=Math.sin(-rot[1]), cz=Math.cos(-rot[2]), sz=Math.sin(-rot[2]), s=scale||1;
    return [cy*cz*s, -cy*sz*s, sy*s, pos[0], (cx*sz+sx*sy*cz)*s, (cx*cz-sx*sy*sz)*s, -sx*cy*s, pos[1], (sx*sz-cx*sy*cz)*s, (sx*cz+cx*sy*sz)*s, cx*cy*s, pos[2]];
  };`);

  // A door hinged at the origin, its leaf 64 long along x and 8 thick: turned by a, the leaf sweeps toward -y.
  const pos = {}, rot = {}, heard = [], stopped = [];
  const S = w.WgScripts = {
    actors: new Map(), disabled: new Set(), inst: new Map(), locks: new Map(),
    posOf: x => (x.player ? [5000, 5000, 0] : (pos[x.key] || [0, 0, 0]).slice()),
    rotOf: x => (rot[x.key] || (rot[x.key] = [0, 0, 0])),
    place(x, c) { if (c.pos) pos[x.key] = c.pos.slice(); if (c.rot) rot[x.key] = c.rot.slice(); },
    here: () => true,
    lockState(x) { const l = x._ref && x._ref.lock; if (this.locks.has(x.key)) { const v = this.locks.get(x.key); return { locked: v > 0, level: Math.abs(v), data: true }; } return l ? { locked: !!l.locked, level: Math.abs(l.level | 0), data: true } : { locked: false, level: 0, data: false }; },
    unlockRef(x) { this.locks.set(x.key, -this.lockState(x).level); },
    sound: id => heard.push(id), oneShotsStop: (x, id) => stopped.push(id), say() {},
  };
  const box = { x0: 0, x1: 64, y0: -4, y1: 4, z0: 0, z1: 128 };
  const doorOf = (key, extra) => Object.assign({ refKey: key, id: 'in_door', visAabb: box, scale: 1, door: null, lock: null, doorDef: { name: 'Door', open: 'Door Open', close: 'Door Close' } }, extra || {});
  const door = doorOf('d1');
  w.App.R.pickables = [door];
  const actor = (key, at, extra) => { pos[key] = at; const A = Object.assign({ key, id: key, tag: 'NPC_', t: { key }, items: new Map(), ai: { kind: 'travel', done: false } }, extra || {}); S.actors.set(key, A); return A; };

  // ---- who is in the way: touched, and on the side the leaf turns to.
  const A = actor('a', [32, -20, 0]), B = actor('b', [32, 20, 0]);
  P._doors.clear();
  t.ok(P.useDoor(door) && heard.pop() === 'Door Open', 'the door opens with its sound');
  const d = P._doors.get('d1');
  t.ok(J(P.inDoorWay(d, 0.05).map(x => x.key)) === '["a"]', 'the one on the side it opens to is in its way, not the one behind it: ' + J(P.inDoorWay(d, 0.05).map(x => x.key)));
  pos.a = [32, -40, 0];
  t.ok(P.inDoorWay(d, 0.05).length === 0, 'out of reach of the leaf: no one');
  pos.a = [32, -20, 300];
  t.ok(P.inDoorWay(d, 0.05).length === 0, 'above the leaf: not in its way');
  pos.a = [32, -20, 0];

  // ---- the leaf waits for them, silent, and they run out of its way: square to the shut leaf, at their run.
  w.WgAI = { speeds: () => ({ walk: 100, run: 200 }) };
  const r0 = rot.d1[2], near1 = (a, b) => Math.abs(a - b) < 1e-6;
  t.ok(P.swingStep(0.05) && d.jam && rot.d1[2] === r0, 'a door with someone in its way goes no further');
  t.ok(stopped.includes('door open') && stopped.includes('door close'), 'its sounds stop: ' + J(stopped));
  t.ok(P.asideNow(A), 'the one it touched steps aside');
  const out = P.doorOut(d, pos.a, { b: box, s: 1 });
  t.ok(out[1] < -0.99 && near1(Math.hypot(...out), 1) && near1(rot.a[2], Math.atan2(out[0], out[1])), 'turned square to the shut leaf, to the side it opens to: ' + J([out, rot.a[2]]));
  P.swingStep(0.05);
  t.ok(near1(pos.a[1], -20 + 10 * out[1]) && near1(pos.a[0], 32 + 10 * out[0]) && d.jam, 'it runs that way, still in reach: ' + J(pos.a));
  P.swingStep(0.05);
  t.ok(!d.jam && rot.d1[2] > r0, 'out of reach: the door turns on: ' + J([rot.d1[2], pos.a]));
  // The way out turns with the door's own facing, and is the same whatever the leaf's hinge corner is.
  const o90 = P.doorOut({ t: { key: 'd1' }, base: Math.PI / 2, a: 0 }, pos.a, { b: box, s: 1 });
  t.ok(o90[0] < -0.99 && Math.abs(o90[1]) < 0.2, 'a door placed a quarter turn round: ' + J(o90));
  const oL = P.doorOut({ t: { key: 'd1' }, base: 0, a: 0 }, pos.a, { b: { x0: -64, x1: 0, y0: -4, y1: 4 }, s: 1 });
  t.ok(oL[1] > 0.99, 'a leaf hinged at its other end opens the other way: ' + J(oL));
  // A closing leaf only waits: nobody steps aside for it.
  P._asides.clear(); d.dir = -1; d.a = 1; rot.d1[2] = 1; pos.b = [20, -10, 0];
  t.ok(P.inDoorWay(d, 0.95).some(x => x.key === 'b') && P.swingStep(0.05) && d.jam && !P.asideNow(B), 'a closing door waits, and no one steps aside');
  pos.b = [32, 20, 0];
  t.ok(!P.asideNow(B), 'the one behind it was never made to');
  P._asides.clear(); S.actors.clear();

  // ---- an NPC opens the door it walks into.
  P._doors.clear(); rot.d1 = [0, 0, 0]; heard.length = 0;
  const C = actor('c', [32, 30, 0]);
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && heard[0] === 'Door Open' && P._doors.get('d1').dir === 1, 'an NPC with a travel package opens the door it walks into');
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && heard.length === 1, 'and waits while it swings, not opening it twice');
  P._doors.get('d1').dir = 0;
  t.ok(P._doors.get('d1') && (P.npcDoor(C, [500, 500, 0], 0, -1) === false) && !C._doorWait, 'and goes on once the leaf stands');
  P._doors.get('d1').dir = 1;
  t.ok(P.npcDoor(C, pos.c, 0, -1) === false, 'a door already opening is left to swing');
  // Who opens doors.
  P._doors.clear(); rot.d1 = [0, 0, 0]; heard.length = 0;
  const wander = actor('w', [32, 30, 0], { ai: { kind: 'wander', done: false } });
  t.ok(P.npcDoor(wander, pos.w, 0, -1) === false && !heard.length, 'a wanderer does not');
  const fighter = actor('f', [32, 30, 0], { ai: { kind: 'wander', done: false }, combat: { key: 'x' } });
  t.ok(P.opensDoors(fighter), 'one in a fight does');
  const rat = actor('r', [32, 30, 0], { tag: 'CREA' }), goblin = actor('g', [32, 30, 0], { tag: 'CREA', biped: true });
  t.ok(!P.opensDoors(rat) && P.opensDoors(goblin), 'a creature only with the Biped flag');
  t.ok(P.npcDoor(C, [500, 500, 0], 0, -1) === false && !heard.length, 'a door out of reach is not opened');
  t.ok(P.npcDoor(C, [32, 40, 0], 1, 0) === false && !heard.length, 'nor one it walks past');

  // A lock record: only locked, and with its key; then unlocked.
  const locked = doorOf('d2', { lock: { level: 30, locked: true, key: 'key_d2' } });
  w.App.R.pickables = [locked]; P._doors.clear(); rot.d2 = [0, 0, 0]; pos.d2 = [0, 0, 0]; C._doorWait = 0;
  t.ok(P.npcDoor(C, pos.c, 0, -1) === false && !heard.length, 'a locked door without its key is left');
  C.items.set('key_d2', 1);
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && S.locks.get('d2') === -30 && heard[0] === 'Door Open', 'with its key it is unlocked and opened');
  const open = doorOf('d3', { lock: { level: 0, locked: false, key: '', trap: 'trap_x' } });
  w.App.R.pickables = [open]; P._doors.clear(); rot.d3 = [0, 0, 0]; heard.length = 0; C._doorWait = 0;
  t.ok(P.npcDoor(C, pos.c, 0, -1) === false && !heard.length, 'an unlocked door with a lock record (a trap) is left');

  // A scripted door: its script is asked, and its own Activate swings it.
  const scripted = doorOf('d4');
  w.App.R.pickables = [scripted]; P._doors.clear(); rot.d4 = [0, 0, 0]; heard.length = 0; C._doorWait = 0;
  const inst = { key: 'd4', script: 'doorscript' }; S.inst.set('d4', inst);
  w.WgMenus = { scripted: i => i === inst };
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && inst._activate === true && !heard.length && !P._doors.has('d4'), 'its script is asked OnActivate, the door not moved');
  t.ok(P.npcActivated({ key: 'd4' }) && heard[0] === 'Door Open' && !P.npcActivated({ key: 'd4' }), 'its Activate swings it, once');
  t.ok(!P.npcActivated({ key: 'd1' }), 'a door no NPC asked is not swung');
  delete w.WgMenus; S.inst.clear();

  // The key takes the trap off with the lock; a creature's key opens nothing; one walking back to its post opens doors.
  const trapped = doorOf('d5', { lock: { level: 30, locked: true, key: 'key_d2', trap: 'trap_x' } }), noTrap = new Set(), snd = [];
  w.App.R.pickables = [trapped]; P._doors.clear(); rot.d5 = [0, 0, 0]; pos.d5 = [0, 0, 0]; heard.length = 0; C._doorWait = 0;
  w.WgPlayFight = { peek: () => null, _noTrap: noTrap, trapOf: o => (o.lock.trap && !noTrap.has(o.refKey) ? o.lock.trap : '') };
  const orc = actor('o', [32, 30, 0], { tag: 'CREA', biped: true, items: new Map([['key_d2', 1]]) });
  t.ok(P.npcDoor(orc, pos.o, 0, -1) === false && !heard.length && !S.locks.has('d5'), 'a creature with the key does not open it');
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && noTrap.has('d5') && S.locks.get('d5') === -30 && heard.join() === 'Disarm Trap,Door Open', 'an NPC with it does, the trap off: ' + J(heard));
  delete w.WgPlayFight;
  t.ok(P.opensDoors(actor('g2', [0, 0, 0], { ai: { kind: 'wander', done: false }, _back: true })), 'one going back to its post after a fight opens doors');

  // An open door it bumps into, it shuts (a normal activation).
  w.App.R.pickables = [door]; P._doors.clear(); rot.d1 = [0, 0, 0]; heard.length = 0; C._doorWait = 0;
  P.useDoor(door); P.swingStep(2); heard.length = 0;
  const at = [30, -32, 0];   // beside the open leaf, which stands along -y
  t.ok(P.npcDoor(C, at, -1, 0) === true && heard[0] === 'Door Close' && P._doors.get('d1').dir === -1, 'an open door it walks into it shuts: ' + J(heard));
  P._doors.clear(); P._asides.clear(); P._npcAsked.clear(); S.actors.clear();

  // ---- r77 5: an NPC's Activate package on a load door takes it through, with the door's open sound at the player.
  {
    const moved = [], keep = { on: P.on, svc: w.WgPlaySvc, target: w.doorTarget };
    P.on = true; w.WgPlaySvc = { moveFollowers: (list, cell, at, rz) => moved.push([list.map(x => x.id), cell, at, rz]) };
    w.doorTarget = dd => (dd ? 'int:' + dd.cell : null);
    const load = doorOf('ld1', { id: 'ex_door', door: { pos: [10, 20, 30], rot: [0, 0, 1.5], cell: 'Arrille\'s Tradehouse' } });
    w.App.R.pickables = [door, load]; heard.length = 0;
    const N = actor('n', [0, 0, 0]);
    t.ok(P.npcThroughDoor(N, { key: 'ld1', id: 'ex_door' }) && heard[0] === 'Door Open'
      && J(moved) === J([[['n'], 'Arrille\'s Tradehouse', [10, 20, 30], 1.5]]), 'through the load door to its marker, its open sound heard: ' + J([heard, moved]));
    moved.length = 0;
    t.ok(!P.npcThroughDoor(N, { key: 'd1', id: 'in_door' }) && !moved.length, 'a swinging door takes no one anywhere');
    // ---- r114 5: the lock and trap first, in the game's order (0x4e9610).
    const sprung = [], noTrap = new Set();
    w.WgPlayFight = { peek: () => null, _noTrap: noTrap, trapOf: o => (o.lock && o.lock.trap && !noTrap.has(o.refKey) ? o.lock.trap : ''), spring: (S2, A, k) => sprung.push([A.id, k]) };
    const ldoor = (key, lock) => doorOf(key, { id: 'ex_door', lock, door: { pos: [1, 2, 3], rot: [0, 0, 0], cell: 'Seyda Neen' } });
    const L1 = ldoor('ld2', { level: 40, locked: true, key: 'key_ld2' });
    w.App.R.pickables = [L1]; heard.length = 0; moved.length = 0;
    t.ok(!P.npcThroughDoor(N, { key: 'ld2', id: 'ex_door' }) && J(heard) === J(['LockedDoor']) && !moved.length, 'locked, no key: the LockedDoor sound, and it stays: ' + J(heard));
    N.items = new Map([['key_ld2', 1]]); heard.length = 0;
    t.ok(P.npcThroughDoor(N, { key: 'ld2', id: 'ex_door' }) && S.locks.get('ld2') === -40 && moved.length === 1 && heard.join() === 'Door Open', 'its own key unlocks it for good, and it goes through: ' + J(heard));
    const L2 = ldoor('ld3', { level: 0, locked: false, key: '', trap: 'trap_fire' });
    w.App.R.pickables = [L2]; heard.length = 0; moved.length = 0;
    t.ok(!P.npcThroughDoor(N, { key: 'ld3', id: 'ex_door' }) && J(sprung) === J([['n', 'trap_fire']]) && noTrap.has('ld3') && !moved.length, 'a trap goes off on the NPC, and the door does not open that time: ' + J([sprung, heard]));
    t.ok(P.npcThroughDoor(N, { key: 'ld3', id: 'ex_door' }) && moved.length === 1, 'the next time, with the trap gone, it goes');
    const L3 = ldoor('ld4', { level: 20, locked: true, key: 'key_ld2', trap: 'trap_frost' });
    w.App.R.pickables = [L3]; heard.length = 0; moved.length = 0; sprung.length = 0;
    t.ok(P.npcThroughDoor(N, { key: 'ld4', id: 'ex_door' }) && !sprung.length && noTrap.has('ld4') && heard.join() === 'Disarm Trap,Door Open' && moved.length === 1, 'the key just used disarms the trap: ' + J(heard));
    delete w.WgPlayFight; N.items = undefined;
    P.on = keep.on; w.WgPlaySvc = keep.svc; w.doorTarget = keep.target; w.App.R.pickables = [door]; S.actors.clear();
  }
};
