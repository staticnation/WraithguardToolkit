/* The MWScript runner against r43 (cs-ghidra/archive/r43_script.md): Activate leaves OnActivate at 0 (no loop); GetPCCell reads
   the player's own cell only; GetDeadCount is a tally; OnMurder stays 0; Get/Set/Mod Hello, Fight, Flee, Alarm;
   Lock and GetLocked; Position keeps X and Y rotation; MessageBox %d warns; GetLineOfSight is a name. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const scene = { origin: [0, 0], centre: { kind: 'int', name: 'Balmora, Guild of Mages' },
    cells: [{ kind: 'int', name: 'Balmora, Guild of Mages', refs: [] }, { kind: 'int', name: 'Caldera', refs: [] }] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: { activeElement: null }, $: () => null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: scene, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  const learn = (id, body) => S.learn(id, { id, text: 'begin ' + id + '\n' + body + '\nend' });
  const run = (id, self) => { const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g); S.runOne(g, self || null); return g; };
  const L = (g, n) => g.locals.get(n).v;
  const said = (kind, re) => S.log.some(l => l.kind === kind && re.test(l.text || l.msg || JSON.stringify(l)));
  const box = { id: 'chest_01', key: 'c1', ref: { id: 'chest_01', key: 'c1', pos: [0, 0, 0], rot: [0.1, 0.2, 0.3], scale: 1 } };
  const A = { id: 'guard', items: new Map(), hp: 10, mp: 1, fp: 1, rates: [30, 40, 50, 60], dead: false };
  S.actorOf = (x) => (x && x.key === 'g1' ? A : null);
  const guard = { id: 'guard', key: 'g1', ref: { id: 'guard', key: 'g1', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 } };

  // Activate: OnActivate stays 0 (the game runs the activation itself).
  learn('act', 'short n\nActivate\nif ( OnActivate == 1 )\nset n to 1\nendif');
  const g1 = run('act', box);
  t.ok(L(g1, 'n') === 0 && !box._activate && said('do', /the game activates chest_01/), 'Activate: no OnActivate, a log line');

  // GetPCCell: the player's own cell, by its name's start.
  learn('cell', 'short a\nshort b\nset a to GetPCCell "Balmora"\nset b to GetPCCell "Caldera"');
  const g2 = run('cell');
  t.ok(L(g2, 'a') === 1 && L(g2, 'b') === 0, 'GetPCCell: Balmora (its own) yes, Caldera (loaded too) no');

  // GetDeadCount: a tally.
  S.deadCount.set('mudcrab', 3);
  learn('dc', 'short n\nset n to GetDeadCount "mudcrab"');
  t.ok(L(run('dc'), 'n') === 3, 'GetDeadCount: the tally');

  // AI settings.
  learn('ai', 'short f\nset f to GetFight\nSetFight 90\nModFlee 5\nset f to f + GetFight * 0');
  const g3 = run('ai', guard);
  t.ok(L(g3, 'f') === 40 && A.rates[1] === 90 && A.rates[2] === 55, 'GetFight 40, SetFight 90, ModFlee +5: ' + A.rates);

  // OnMurder stays 0 even for a dead actor.
  A.dead = true;
  learn('om', 'short m\nshort d\nset m to OnMurder\nset d to OnDeath');
  const g4 = run('om', guard);
  t.ok(L(g4, 'm') === 0 && L(g4, 'd') === 1, 'OnMurder 0 (no murder by the player), OnDeath 1');
  A.dead = false;

  // Lock and GetLocked.
  learn('lk', 'short a\nshort b\nLock 50\nset a to GetLocked\nUnlock\nset b to GetLocked');
  const g5 = run('lk', box);
  t.ok(L(g5, 'a') === 1 && L(g5, 'b') === 0, 'Lock 50 then GetLocked 1; Unlock then 0');
  learn('lk0', 'short a\nLock 0\nset a to GetLocked');
  t.ok(L(run('lk0', box), 'a') === 1 && S.lockState(box).locked && S.lockState(box).level === 0, 'Lock 0: locked, at level 0: ' + JSON.stringify(S.lockState(box)));
  learn('ulk', 'Unlock'); run('ulk', box);
  t.ok(!S.lockState(box).locked, 'and Unlock opens it');

  // Position keeps X and Y rotation.
  S.place(box, { rot: [0.1, 0.2, 0.3] });
  learn('pos', 'Position 10 20 30 90');
  run('pos', box);
  const r = S.rotOf(box);
  t.ok(Math.abs(r[0] - 0.1) < 1e-9 && Math.abs(r[1] - 0.2) < 1e-9 && Math.abs(r[2] - Math.PI / 2) < 1e-9, 'Position: X and Y kept, Z 90: ' + r);

  // MessageBox %d warns.
  learn('mb', 'short n\nset n to 3\nMessageBox "You have %d" n');
  run('mb');
  t.ok(said('warn', /%d prints garbage/), 'MessageBox %d: a warning');

  // GetLineOfSight parses and needs actors at both ends.
  learn('los', 'short s\nset s to GetLineOfSight "chest_01"');
  const g6 = run('los', box);
  t.ok(L(g6, 's') === 0, 'GetLineOfSight from a chest: 0 (both ends must be actors)');

  // SetDelete 0 undeletes.
  learn('del', 'SetDelete 1');
  run('del', box);
  t.ok(S.deleted.has('c1'), 'SetDelete 1: deleted');
  learn('undel', 'SetDelete 0');
  run('undel', box);
  t.ok(!S.deleted.has('c1') && !S.disabled.has('c1'), 'SetDelete 0: back');
  // ChangeWeather out of 0-9 warns and does nothing.
  learn('cw', 'ChangeWeather "Bitter Coast Region" 12');
  run('cw');
  t.ok(said('warn', /takes 0-9/), 'ChangeWeather 12: a warning');

  // SayDone on a reference with no animation: the game kills the script.
  learn('sd', 'short n\nif ( SayDone )\nset n to 1\nendif');
  run('sd', box);
  t.ok(S.dead.has('sd') && /SayDone needs to have animation/.test(S.dead.get('sd')), 'SayDone on a chest: the script is dead');

  // F-04: Rotate wraps into 0..2 pi; RotateWorld turns the drawn orientation and leaves GetAngle's stored angles.
  const lamp = { id: 'lamp_01', key: 'l1', ref: { id: 'lamp_01', key: 'l1', pos: [0, 0, 0], rot: [0, 0, 6.2], scale: 1 } };
  S._dt = 1;
  S.call({ fn: 'rotate', args: [{ k: 'word', v: 'z' }, { k: 'num', v: 10 }], ref: null }, { run: { script: 'rot', locals: new Map() }, self: lamp });
  const rz = S.rotOf(lamp)[2];
  t.ok(Math.abs(rz - (6.2 + 10 * Math.PI / 180 - 2 * Math.PI)) < 1e-9, 'Rotate Z: wrapped into 0..2 pi (' + rz + ')');
  const angZ = () => S.fn({ name: 'getangle', args: [{ k: 'word', v: 'z' }] }, { run: { script: 'rot', locals: new Map() }, self: lamp });
  const before = angZ();
  S.call({ fn: 'rotateworld', args: [{ k: 'word', v: 'x' }, { k: 'num', v: 30 }], ref: null }, { run: { script: 'rot', locals: new Map() }, self: lamp });
  const drawn = S.rotOf(lamp);
  t.ok(Math.abs(angZ() - before) < 1e-9 && Math.abs(drawn[0]) > 0.1, 'RotateWorld X: drawn turned, GetAngle Z unchanged (' + drawn.map(x => x.toFixed(3)) + ')');
  S.call({ fn: 'rotate', args: [{ k: 'word', v: 'z' }, { k: 'num', v: 0 }], ref: null }, { run: { script: 'rot', locals: new Map() }, self: lamp });
  t.ok(Math.abs(S.rotOf(lamp)[0]) < 1e-9, 'Rotate after RotateWorld: drawn again from the stored angles');
  S._dt = 0;

  // F-03: PositionCell to an unknown cell does nothing; to another interior the object leaves the scene.
  ctx.GameData = { interiors: [{ name: 'Caldera, Guild of Mages' }] };
  const vase = { id: 'vase_01', key: 'v1', ref: { id: 'vase_01', key: 'v1', pos: [5, 5, 5], rot: [0, 0, 0], scale: 1 } };
  learn('pcx', 'PositionCell 100 200 300 0 "Nowhere At All"');
  run('pcx', vase);
  t.ok(S.posOf(vase)[0] === 5 && said('warn', /does nothing/), 'PositionCell to no such cell: nothing, a warning');
  learn('pci', 'PositionCell 100 200 300 0 "Caldera, Guild of Mages"');
  run('pci', vase);
  learn('pcd', 'short d\nset d to GetDisabled');
  const gd = run('pcd', vase);
  t.ok(S.disabled.has('v1') && S._away.get('v1') === 'Caldera, Guild of Mages' && L(gd, 'd') === 0, 'PositionCell to another interior: out of this scene, not disabled');

  // F-05: SkipAnim holds a pooled actor's animation one frame.
  const link = { name: 'Bip01', freq: 1, phase: 0 };
  ctx.App._liveRefs = new Map([['g1', { pool: { lib: {} } }]]);
  ctx.WgAnimPool = { links: () => [link] };
  S._dt = 0.25;
  S.call({ fn: 'skipanim', args: [], ref: null }, { run: { script: 'sk', locals: new Map() }, self: guard });
  t.ok(Math.abs(link.phase + 0.25) < 1e-9, 'SkipAnim: the link\'s clock put back by the frame (' + link.phase + ')');
  // It holds one frame (r52_anim 6): asked again in the same frame, nothing more; the next frame, held again.
  S.call({ fn: 'skipanim', args: [], ref: null }, { run: { script: 'sk', locals: new Map() }, self: guard });
  t.ok(Math.abs(link.phase + 0.25) < 1e-9, 'SkipAnim twice in a frame: held once (' + link.phase + ')');
  S._frameN++;
  S.call({ fn: 'skipanim', args: [], ref: null }, { run: { script: 'sk', locals: new Map() }, self: guard });
  t.ok(Math.abs(link.phase + 0.5) < 1e-9, 'SkipAnim the next frame: held again (' + link.phase + ')');
  S._dt = 0;

  // A save's bounty (`dialogue_state_from_save`'s `bounty` table): read when there, null from an engine that sends none.
  t.ok(S.readSave({ save: [['N', 'Male', 'r', 'c', 3]], bounty: [[1250]] }).bounty === 1250 && S.readSave({ save: [] }).bounty === null, 'readSave: the bounty, or null with no table');

  // The player's factions: raising an outsider only joins; the rank stops at 0; an expulsion leaves the rank.
  learn('fac', ['short a', 'short b', 'short c', 'short d', 'short e', 'short f', 'short g', 'set a to ( GetPCRank "Mages Guild" )', 'PCRaiseRank "Mages Guild"',
    'set b to ( GetPCRank "Mages Guild" )', 'PCRaiseRank "Mages Guild"', 'set c to ( GetPCRank "Mages Guild" )', 'PCExpell "Mages Guild"', 'ModPCFacRep 5 "Mages Guild"',
    'ModPCFacRep -7 "Mages Guild"', 'set d to ( PCExpelled "Mages Guild" )', 'set e to ( GetPCRank "Mages Guild" )', 'set f to ( GetPCFacRep "Mages Guild" )',
    'PCLowerRank "Mages Guild"', 'PCLowerRank "Mages Guild"', 'PCLowerRank "Mages Guild"', 'PCClearExpelled "Mages Guild"', 'set g to ( GetPCRank "Mages Guild" + PCExpelled "Mages Guild" )'].join('\n'));
  const gf = run('fac'), got = 'abcdefg'.split('').map(n => L(gf, n)).join();
  t.ok(got === '-1,0,1,1,1,-2,0', 'the faction commands: ' + got);
};
