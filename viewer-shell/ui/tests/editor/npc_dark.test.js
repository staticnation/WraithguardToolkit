/* When the game's NPCs have a torch out (cs-ghidra/archive/r30.md 5; src/18_cellpreview.js `npcNightHour`, `roomAmbientSum`,
   `npcTorchOut`, `npcFlags`): in a room whenever its ambient colour sums to under 0.8, at any hour; out of doors before
   6:00 or after 20:00 with the weather's ambient under 0.6 (1.2 after 20:00); the 20:00-20:15 ramp is a threshold. */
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
  t.ok(at(20, [0.1, 0.1, 0.1]) === false, 'exactly 20:00 is still day (the ramp is a threshold just after)');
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
  // The flags the engine is asked with.
  ambient = [0.1, 0.1, 0.1]; ctx.App.hour = 22;
  t.ok(ctx.npcFlags(null) === '?night' && ctx.npcFlags(1.5) === '', 'night out of doors; a bright room: nothing');
  ctx.App.npcDrawn = true; t.ok(ctx.npcFlags(0.5) === '?night&drawn' && ctx.npcFlags(2) === '?drawn', 'with the weapon drawn');
  // Night falling or the weather changing draws the scene again, once.
  ctx.App.hour = 12; ctx.npcNightRefresh(); t.ok(scheduled === 0, 'the first look draws nothing');
  ctx.App.hour = 22; ctx.npcNightRefresh(); ctx.npcNightRefresh(); t.ok(scheduled === 1, 'night falls: drawn again, once');
  ambient = [0.35, 0.35, 0.35]; ctx.npcNightRefresh(); t.ok(scheduled === 1, 'still dark: not again');
  ambient = [0.9, 0.9, 0.9]; ctx.npcNightRefresh(); t.ok(scheduled === 2, 'a brighter weather puts them away: drawn again');
};
