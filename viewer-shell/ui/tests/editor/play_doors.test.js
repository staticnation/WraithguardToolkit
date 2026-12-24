/* Swinging doors and the bodies round them (src/95_wg_play.js `inDoorWay`, `stepAside`, `npcDoor`, `npcActivated`;
   cs-ghidra/archive/r67_teleports.md 3): a leaf waits, silent, for whoever stands on the side it turns to, and one it touches
   steps out of its way; an NPC (or a creature with the Biped flag) with a package that is no wander opens the door it walks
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

  // ---- the leaf waits for them, silent, and they step aside (away from the middle of the leaf).
  const r0 = rot.d1[2];
  t.ok(P.swingStep(0.1) && d.jam && rot.d1[2] === r0, 'a door with someone in its way goes no further');
  t.ok(stopped.includes('door open') && stopped.includes('door close'), 'its sounds stop: ' + J(stopped));
  t.ok(P.asideNow(A) && Math.abs(rot.a[2] - Math.PI) < 1e-6, 'the one it touched turns away from the leaf: ' + rot.a[2]);
  P.swingStep(0.1);
  t.ok(Math.abs(pos.a[1] + 30) < 1e-6 && Math.abs(pos.a[0] - 32) < 1e-6 && d.jam, 'and steps that way, still in reach: ' + J(pos.a));
  t.ok(P.swingStep(0.1) && !d.jam && rot.d1[2] > r0 && Math.abs(pos.a[1] + 40) < 1e-6, 'out of reach: the door turns on: ' + J([rot.d1[2], pos.a]));
  t.ok(!P.asideNow(B), 'the one behind it was never touched');
  P._asides.clear(); S.actors.clear();

  // ---- an NPC opens the door it walks into.
  P._doors.clear(); rot.d1 = [0, 0, 0]; heard.length = 0;
  const C = actor('c', [32, 30, 0]);
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && heard[0] === 'Door Open' && P._doors.get('d1').dir === 1, 'an NPC with a travel package opens the door it walks into');
  t.ok(P.npcDoor(C, pos.c, 0, -1) === true && heard.length === 1, 'and waits while it swings, not opening it twice');
  C._doorWait = 0;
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
  t.ok(P.npcDoor(C, [32, 30, 0], 1, 0) === false && !heard.length, 'nor one it walks past');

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

  // An open door it bumps into, it shuts (a normal activation).
  w.App.R.pickables = [door]; P._doors.clear(); rot.d1 = [0, 0, 0]; heard.length = 0; C._doorWait = 0;
  P.useDoor(door); P.swingStep(2); heard.length = 0;
  const at = [30, -32, 0];   // beside the open leaf, which stands along -y
  t.ok(P.npcDoor(C, at, -1, 0) === true && heard[0] === 'Door Close' && P._doors.get('d1').dir === -1, 'an open door it walks into it shuts: ' + J(heard));
  P._doors.clear(); P._asides.clear(); P._npcAsked.clear(); S.actors.clear();
};
