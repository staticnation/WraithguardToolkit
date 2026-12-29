/* When the game's NPCs have a torch out (cs-ghidra/archive/r30.md 5, cs-ghidra/archive/r69_open_rows.md; src/18_cellpreview.js
   `npcNightHour`, `npcNightTenths`, `npcRoll`, `roomAmbientSum`, `roomNoSleep`, `npcTorchOut`, `npcFlags`): in a room
   whenever its ambient color sums to under 0.8, at any hour, but never where sleeping is illegal; out of doors before
   6:00 or after 20:00 with the weather's ambient under 0.6 (1.2 after 20:00), for the NPCs whose roll passes: 10% from
   20:00 in steps, everyone after 20.24 (cs-ghidra/archive/r72_guesses_and_rows.md 3), the roll the NPC's own. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', 'src', '18_cellpreview.js'), 'utf8');
  const a = text.indexOf('function npcNightHour'), b = text.indexOf('}   // forward slash');
  t.ok(a > 0 && b > a, 'the functions are where the test looks');
  let ambient = [0.5, 0.5, 0.5], scheduled = 0;
  const ctx = { App: { hour: 12, npcDrawn: false, showActors: true }, isFinite, inPlayMode: () => false, schedulePreview() { scheduled++; },
    Sky: { has: () => true, at: () => ({ ambient }) } };
  vm.createContext(ctx);
  vm.runInContext(text.slice(a, b + 1), ctx);
  const at = (h, amb) => { ctx.App.hour = h; if (amb) ambient = amb; return ctx.npcNightHour(); };
  // Out of doors: the hours, then the ambient.
  t.ok(at(12, [0.1, 0.1, 0.1]) === false && at(6, [0.1, 0.1, 0.1]) === false, 'daylight hours (6:00 to 20:00): never, however dark');
  t.ok(at(20, [0.1, 0.1, 0.1]) === false, 'exactly 20:00 is still day');
  t.ok(at(20.01, [0.35, 0.35, 0.35]) === true && at(23, [0.3, 0.3, 0.3]) === true, 'after 20:00 and dark: out');
  t.ok(at(2, [0.19, 0.2, 0.2]) === true && at(2, [0.2, 0.2, 0.2]) === false, 'before 6:00 the limit is 0.6 (sum 0.59 yes, 0.6 no)');
  t.ok(at(21, [0.39, 0.4, 0.4]) === true && at(21, [0.4, 0.4, 0.4]) === false, 'after 20:00 the limit is 1.2');
  t.ok(at(23, [0.35, 0.35, 0.35]) === true && at(5, [0.35, 0.35, 0.35]) === false, 'the same light (1.05): out at 23:00, not at 5:00 - 1.2 applies only after 20:00');
  t.ok(at(-1, [0.1, 0.1, 0.1]) === true && at(25, [0.1, 0.1, 0.1]) === true, 'the hour wraps');
  ctx.App.hour = NaN; t.ok(ctx.npcNightHour() === false, 'no hour: none');
  ctx.Sky.has = () => false; t.ok(at(22) === true && at(12) === false, 'no weather data: the hours alone decide');
  ctx.Sky.has = () => true;
  // A room: its AMBI ambient (bytes), at any hour; the flat grey with none; an exterior-like room is not a room.
  const room = (ambi, quasi) => [{ kind: 'ext' }, { kind: 'int', quasi: !!quasi, ambi }];
  t.ok(Math.abs(ctx.roomAmbientSum(room({ ambient: [51, 51, 51] })) - 0.6) < 1e-9, 'bytes over 255, summed');
  t.ok(ctx.roomAmbientSum(room(null)) === 1.05 && ctx.roomAmbientSum([{ kind: 'ext' }]) === null && ctx.roomAmbientSum(room({ ambient: [0, 0, 0] }, true)) === null, 'no AMBI: grey; an exterior or a quasi-exterior: null');
  ctx.App.hour = 13;
  t.ok(ctx.npcTorchOut(0.79) === true && ctx.npcTorchOut(0.8) === false, 'in a room: under 0.8, at noon too');
  ctx.App.hour = 23; ambient = [0.9, 0.9, 0.9];
  t.ok(ctx.npcTorchOut(1.5) === false && ctx.npcTorchOut(0.5) === true, 'in a room the hour does not matter (a bright room at midnight: none)');
  t.ok(ctx.npcTorchOut(null) === false, 'out of doors it is the weather\'s rule (2.7 is over 1.2)');
  // The roll's share by the hour: 1 in 10 from 20:00, rising to all of them after 20.24 and before 6:00.
  const tenths = [5.99, 6, 12, 20, 20.03, 20.07, 20.13, 20.19, 20.25, 23].map(h => ctx.npcNightTenths(h)).join(',');
  t.ok(tenths === '10,0,0,0,1,3,5,7,10,10', 'the share by the hour: ' + tenths);
  // Each NPC's own roll: always the same, 0-9, and spread over the NPCs.
  t.ok(ctx.npcRoll('ref1') === ctx.npcRoll('ref1'), 'the same NPC rolls the same');
  const who = Array.from({ length: 1000 }, (_, i) => 'r' + i);
  const rolls = who.map(k => ctx.npcRoll(k));
  t.ok(rolls.every(r => r >= 0 && r <= 9 && r === Math.floor(r)), 'a roll is 0-9');
  const share = (h, amb) => { ctx.App.hour = h; ambient = amb || [0.1, 0.1, 0.1]; return who.filter(k => ctx.npcTorchOut(null, k)).length; };
  const s20 = share(20.03), s2012 = share(20.15), s23 = share(23), s3 = share(3), s12 = share(12);
  t.ok(s20 > 60 && s20 < 140, 'just after 20:00 about one in ten: ' + s20);
  t.ok(s2012 > 420 && s2012 < 580, 'after 20.12 about half: ' + s2012);
  t.ok(s23 === 1000 && s3 === 1000, 'deep in the night all of them: ' + s23 + ', ' + s3);
  t.ok(s12 === 0 && share(23, [0.9, 0.9, 0.9]) === 0, 'by day, or in a bright weather: none');
  ctx.App.hour = 20.03; const early = who.filter(k => ctx.npcTorchOut(null, k));
  for (const h of [20.1, 20.2, 21, 23.9, 3]){ ctx.App.hour = h; t.ok(early.every(k => ctx.npcTorchOut(null, k)), 'an NPC with its torch out at dusk keeps it at ' + h); }
  // A room where sleeping is illegal (CELL flag 0x04): never, however dark, at any hour; a room behaving like an exterior too.
  ctx.App.hour = 23; ambient = [0.1, 0.1, 0.1];
  t.ok(ctx.npcTorchOut(0.1, 'r1', true) === false && ctx.npcTorchOut(0.1, 'r1', false) === true, 'a dark room where sleeping is illegal: none');
  t.ok(who.every(k => ctx.npcTorchOut(null, k, true) === false), 'a room behaving like an exterior where sleeping is illegal: none');
  t.ok(ctx.roomNoSleep([{ kind: 'ext' }, { kind: 'int', noSleep: true }]) === true && ctx.roomNoSleep([{ kind: 'int', quasi: true, noSleep: true }]) === true
    && ctx.roomNoSleep([{ kind: 'int' }]) === false && ctx.roomNoSleep([{ kind: 'ext', noSleep: true }]) === false && ctx.roomNoSleep(null) === false,
    'the flag is read from the room on screen (an exterior\'s is not read)');
  // The flags the engine is asked with: the scene's cells, and the NPC for its roll.
  const dark = [{ kind: 'int', ambi: { ambient: [20, 20, 20] } }], bright = [{ kind: 'int', ambi: { ambient: [200, 200, 200] } }];
  const shrine = [{ kind: 'int', noSleep: true, ambi: { ambient: [20, 20, 20] } }];
  const lucky = who.find(k => ctx.npcRoll(k) < 1), unlucky = who.find(k => ctx.npcRoll(k) === 9);
  ambient = [0.1, 0.1, 0.1]; ctx.App.hour = 20.03;
  t.ok(ctx.npcFlags(null, lucky) === '?night' && ctx.npcFlags(null, unlucky) === '' && ctx.npcFlags(bright, lucky) === '', 'night out of doors for an NPC whose roll passes; one whose roll fails, or a bright room: nothing');
  t.ok(ctx.npcFlags(dark, unlucky) === '?night' && ctx.npcFlags(shrine, lucky) === '', 'a dark room has no roll; a room where sleeping is illegal: none');
  ctx.App.npcDrawn = true; t.ok(ctx.npcFlags(dark, 'x') === '?night&drawn' && ctx.npcFlags(bright, 'x') === '?drawn', 'with the weapon drawn');
  ctx.App.npcDrawn = false;
  // Night falling, the ramp climbing or the weather changing draws the scene again, once.
  ctx.App.hour = 12; ctx.npcNightRefresh(); t.ok(scheduled === 0, 'the first look draws nothing');
  ctx.App.hour = 22; ctx.npcNightRefresh(); ctx.npcNightRefresh(); t.ok(scheduled === 1, 'night falls: drawn again, once');
  ambient = [0.35, 0.35, 0.35]; ctx.npcNightRefresh(); t.ok(scheduled === 1, 'still dark: not again');
  ctx.App.hour = 22.5; ctx.npcNightRefresh(); t.ok(scheduled === 1, 'later the same night: not again');
  ctx.App.hour = 23.1; ctx.npcNightRefresh(); t.ok(scheduled === 1, 'nor as the hour turns');
  ambient = [0.9, 0.9, 0.9]; ctx.npcNightRefresh(); t.ok(scheduled === 2, 'a brighter weather puts them away: drawn again');
  ambient = [0.1, 0.1, 0.1]; ctx.App.hour = 20.03; ctx.npcNightRefresh(); ctx.App.hour = 20.1; ctx.npcNightRefresh();
  t.ok(scheduled === 4, 'the dusk ramp climbing: drawn again at each step');
};
