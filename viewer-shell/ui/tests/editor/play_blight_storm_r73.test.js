/* A blight storm's disease in Play (src/95_wg_play_fight.js `blightStep`; cs-ghidra/archive/r73_reading_list.md 6.1,
   corrected by r75_play_plan_and_open_rows.md 6.1): each frame outdoors a roll of 0 to 1 at or under Blight's weight x
   Disease Chance x the frame's seconds adds a random blight with no Corprus to the player's own spells, unstarted: it is
   in the list (GetSpell, GetBlightDisease, a cure) with no effect on the numbers, also after Play's save and load; the
   same spell given by AddSpell does nothing (carried, r105 1), RemoveSpell then AddSpell starts it; a cure takes it and its mark; the Code Patch's fix 72 jumps over the roll;
   a plain interior has none. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const scene = { origin: [0, 0], centre: { kind: 'ext', gx: 0, gy: 0 }, cells: [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [] }] };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, NaN, isFinite, Date, ArrayBuffer,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { _v: {}, getItem(k) { return this._v[k] || null; }, setItem(k, v) { this._v[k] = String(v); } },
    document: { activeElement: null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: scene, R: { opts: {}, _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [], cameraLook: () => [0, 1, 0] } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
    WgPlay: { on: true, session: { form: {} }, say() {}, FIDELITY: [] },
  };
  vm.createContext(ctx);
  vm.runInContext(['19_wg_codepatch.js', '38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js', '95_wg_play_fight.js', '95_wg_play_save.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, C = ctx.WgCombat, F = ctx.WgPlayFight, G = ctx.WgMagic, CP = ctx.WgCodePatch;
  S.say = () => {}; S.drawState = () => {};
  let rolls = []; C.rng = () => (rolls.length ? rolls.shift() : 0.5);

  // The load order's spells as the menus read them: two blights, a Corprus blight, a disease and a spell.
  const spells = {
    'ash woe blight': { type: 2, n: 'Ash Woe Blight', fx: [[17, -1, 3, 0, 0, 0, 5, 5]] },
    corprus: { type: 2, n: 'Corprus', fx: [[132, -1, -1, 0, 0, 0, 1, 1], [79, -1, 0, 0, 0, 0, 20, 20]] },
    'black-heart blight': { type: 2, n: 'Black-Heart Blight', fx: [[17, -1, 0, 0, 0, 0, 10, 10], [21, 8, -1, 0, 0, 0, 10, 10]] },
    'rust chancre': { type: 3, n: 'Rust Chancre', fx: [[17, -1, 1, 0, 0, 0, 3, 3]] },
    fireball: { type: 0, n: 'Fireball', fx: [[14, -1, -1, 2, 0, 1, 5, 10]] },
  };
  ctx.WgMenus = { D: { spells }, rec: (tb, id) => (tb === 'spells' && spells[String(id).toLowerCase()]) || null };
  t.ok(J(F.blightList()) === '["ash woe blight","black-heart blight"]', 'the storm\'s list: every blight without Corprus, in order: ' + J(F.blightList()));

  // The weather: 0.4 Clear going to 0.6 Blight, Disease Chance 0.1 from the ini.
  let mix = [['Clear', 0.4], ['Blight', 0.6]], chance = 0.1;
  ctx.Sky = { mix: () => mix.map(x => x.slice()), rec: (w, k, d) => (w === 'Blight' && k === 'diseaseChance' && chance != null ? chance : d) };

  // The player, with its numbers.
  const P = S.actorOf({ player: true }, true);
  P.attr = [40, 40, 40, 40, 40, 40, 40, 40]; P.max = [100, 50, 200]; P.hp = 100; P.fp = 200;
  F.spawned(P, {});
  P.items = new Map(); P.equipped = new Set(); P.spells = new Set();
  F.sheet(S, P); F.gear(S, P);
  const str0 = P.attr[0], ath0 = P.pcSkills[8];

  // A roll just over 0.6 x 0.1 x 0.1 = 0.006: nothing.
  rolls = [0.0061]; F.blightStep(S, P, 0.1);
  t.ok(!P.spells.size && !rolls.length, 'a roll over weight x chance x seconds gives nothing');
  // At it: the second roll picks the list's second (floor(0.6 x 2) = 1).
  rolls = [0.006, 0.6]; F.blightStep(S, P, 0.1);
  t.ok(P.spells.has('black-heart blight') && P._blightIdle && P._blightIdle.has('black-heart blight') && P.spells.size === 1, 'at it: Black-Heart Blight joins the player\'s own spells, marked as not started: ' + J([...P.spells]));
  F.gear(S, P);
  t.ok(P.attr[0] === str0 && P.pcSkills[8] === ath0 && !(P._illDid || []).length, 'no effect on the numbers: ' + J([P.attr[0], P.pcSkills[8]]));
  t.ok(!C.wards(S, P).length, 'and no source for the wards');

  // The ini's chance missing: the code default 0.05 (0.6 x 0.05 x 0.1 = 0.003).
  chance = null; rolls = [0.0031]; F.blightStep(S, P, 0.1); t.ok(!rolls.length && P.spells.size === 1, 'no Disease Chance line: the code default 0.05');
  chance = 0.1;
  // Already carried: the add changes nothing (the same pick again).
  rolls = [0, 0.6]; F.blightStep(S, P, 0.1); t.ok(P.spells.size === 1 && P._blightIdle.size === 1, 'the same blight again: nothing new');

  // The scripts see it in the list.
  const ask = name => S.fn({ name, args: [{ k: 'str', v: 'black-heart blight' }], ref: 'player' }, { run: { script: 'blight', locals: new Map() }, self: null });
  t.ok(ask('getspell') === 1 && ask('getblightdisease') === 1 && ask('getcommondisease') === 0, 'GetSpell and GetBlightDisease see it, GetCommonDisease does not: ' + J([ask('getspell'), ask('getblightdisease'), ask('getcommondisease')]));
  t.ok(!S.effectOn(P, 17) && !S.spellOn(P, 'black-heart blight'), 'not in force: GetEffect and GetSpellEffects say no');

  // Play's save and load: the mark comes back with the actor, and the numbers stay as they were.
  const SV = ctx.WgPlaySave, back = SV.decode(JSON.parse(J(SV.encode({ actors: new Map([['player', P]]) })))).actors.get('player');
  t.ok(back.spells.has('black-heart blight') && back._blightIdle instanceof Set && back._blightIdle.has('black-heart blight'), 'a save keeps the spell and its mark');
  back._constSig = null; back._gearSig = null; back._illDid = null; back._illSig = null;
  S.actors.set('player', back); F.gear(S, back);
  t.ok(back.attr[0] === str0 && back.pcSkills[8] === ath0, 'loaded: still no effect on the numbers: ' + J([back.attr[0], back.pcSkills[8]]));
  S.actors.set('player', P);

  // AddSpell of the same blight does nothing: it is carried (0x50ba40, r105 1). RemoveSpell, then AddSpell, starts it.
  const add = fn => S.call({ fn, args: [{ k: 'str', v: 'black-heart blight' }], ref: 'player', raw: fn }, { run: { script: 'blight', locals: new Map() }, self: null });
  add('addspell'); F.gear(S, P);
  t.ok(F.idle(P) && F.idle(P).has('black-heart blight') && P.attr[0] === str0 && P.pcSkills[8] === ath0, 'AddSpell of a carried blight: nothing started: ' + J([P.attr[0], P.pcSkills[8]]));
  add('removespell'); add('addspell'); F.gear(S, P);
  t.ok(!F.idle(P) && P.attr[0] === str0 - 10 && P.pcSkills[8] === Math.max(0, ath0 - 10), 'RemoveSpell then AddSpell: started, its drains on: ' + J([P.attr[0], P.pcSkills[8]]));
  P.spells.delete('black-heart blight'); F.gear(S, P);
  t.ok(P.attr[0] === str0 && P.pcSkills[8] === ath0, 'taken off: given back');

  // A cure takes an unstarted one out of the list, and its mark with it; a Corprus blight stays.
  rolls = [0, 0]; F.blightStep(S, P, 0.1); P.spells.add('corprus'); P._blightIdle.add('corprus'); F.gear(S, P);
  t.ok(P.spells.has('ash woe blight') && F.idle(P).size === 2 && P.attr[3] === 40, 'Ash Woe Blight from the storm, unstarted: ' + J([...P.spells]));
  rolls = []; G.removeType(S, P, 2, 100, 70);
  t.ok(!P.spells.has('ash woe blight') && P.spells.has('corprus') && J([...F.idle(P)]) === '["corprus"]', 'Cure Blight Disease: Ash Woe off with its mark, Corprus spared: ' + J([...P.spells]));
  t.ok(ask('getblightdisease') === 1, 'Corprus is still a blight in the list');
  P.spells.clear(); t.ok(ask('getblightdisease') === 0 && !F.idle(P), 'none left: GetBlightDisease 0 and no marks');

  // The Code Patch's fix 72 jumps over the roll.
  CP.forced[72] = true; rolls = [0, 0]; F.blightStep(S, P, 0.1);
  t.ok(!P.spells.size && rolls.length === 2, 'fix 72 on: no roll, nothing given');
  delete CP.forced[72];
  // No Blight in the weathers, or a plain interior: nothing.
  mix = [['Ashstorm', 1]]; rolls = [0, 0]; F.blightStep(S, P, 0.1); t.ok(!P.spells.size && rolls.length === 2, 'no Blight weather: no roll');
  mix = [['Blight', 1]]; scene.centre = { kind: 'int', name: 'Hut' }; rolls = [0, 0]; F.blightStep(S, P, 0.1);
  t.ok(!P.spells.size && rolls.length === 2, 'a plain interior: no roll');
  scene.centre = { kind: 'int', name: 'Mournhold', quasi: true }; rolls = [0, 0]; F.blightStep(S, P, 0.1);
  t.ok(P.spells.has('ash woe blight'), 'a room that behaves like outdoors: the storm gives it');
  t.ok(CP.FIXES.some(([n, key]) => n === 72 && key === 'mcp_blight_disease'), 'fix 72 has its switch');
};
