/* Play's "Export as Morrowind save" (src/95_wg_play_save.js `essSnapshot`, `exportEss`; PLAY_PLAN.md P5, the .ess plan's
   step 1, Static 2026-12-26 "Go on 77"): a save of ours becomes the snapshot toolscore::save_ess_write writes - the load
   order's .esm and .esp as masters, the player (name, race, class, sign, sex, level, attributes, skills, vitals, spells,
   what it carries and wears, factions, bounty), where it stands, the globals with Play's clock in GameHour, Day, Month and
   Year, the hour and the days passed - and the load list's button sends it to `play_write_ess` with the path picked.
   Runs in a bare vm. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const calls = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, NaN, isFinite, Date, ArrayBuffer,
    toast(m, k) { calls.push(['toast', k, m]); },
    GameData: { plugins: [{ name: 'Morrowind.esm' }, { name: 'Tribunal.esm' }, { name: 'Mine.esp' }, { name: 'mod.omwscripts' }] },
    window: { __WG_VIEW__: { cfg: '/games/openmw.cfg' } },
    Engine: {
      async pick(kind, o) { calls.push(['pick', kind, o]); return '/saves/Mine.ess'; },
      async call(cmd, a) { calls.push(['call', cmd, a]); return '{}'; },
    },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src('95_wg_play_save.js'), ctx);
  const V = ctx.WgPlaySave;

  const player = {
    name: 'Nerevar', race: 'Dark Elf', cls: 'Spellsword', classDef: { id: 'Spellsword', n: 'Spellsword' }, sign: 'the mage', sex: 'f', level: 3,
    attr: [40, 50, 45, 35, 40, 30, 40, 40], pcSkills: Array.from({ length: 27 }, (_, i) => 10 + i),
    hp: 40, mp: 80, fp: 150, max: [50, 100, 200], spells: new Set(['fireball', 'ancestor guardian']),
    items: new Map([['gold_001', 120], ['iron dagger', 1], ['used up', 0]]), equipped: new Set(['iron dagger']),
    factions: new Map([['mages guild', 1]]),
  };
  const state = {
    day: 18, month: 7, year: 427, pcLevel: 3, pcBounty: 40, pcBountySuspended: true,
    globals: new Map([['dayspassed', { name: 'DaysPassed', kind: 's', v: 3 }], ['gamehour', { name: 'GameHour', kind: 'f', v: 1 }], ['chargenstate', { name: 'CharGenState', kind: 's', v: -1 }]]),
    journal: new Map(),
  };
  const gathered = { scripts: { state, actors: new Map([['player', player]]) }, play: { session: { plan: {}, form: {} } }, time: { hour: 14.25 } };
  const rec = {
    format: V.FORMAT, version: 1, meta: { slot: 's1', name: 'Mine: Balmora?' }, lua: null,
    where: { cell: 'int:Balmora, Caius Cosades\' House', name: 'Balmora, Caius Cosades\' House', interior: true, pos: [10, 20, 30.5], rot: 1.25 },
    state: JSON.parse(JSON.stringify(V.encode(gathered))),
  };

  const s = V.essSnapshot(rec);
  t.ok(s && JSON.stringify(s.masters) === JSON.stringify([['Morrowind.esm', 0], ['Tribunal.esm', 0], ['Mine.esp', 0]]), 'the masters: the load order\'s .esm and .esp (sizes the program\'s): ' + JSON.stringify(s && s.masters));
  const p = s.player;
  t.ok(p.name === 'Nerevar' && p.race === 'Dark Elf' && p.class === 'Spellsword' && p.sign === 'the mage' && p.female === true && p.level === 3, 'the player\'s name, race, class, sign, sex and level');
  t.ok(p.attributes.length === 8 && p.attributes[1] === 50 && p.skills.length === 27 && p.skills[26] === 36, 'attributes and skills');
  t.ok(JSON.stringify([p.health, p.magicka, p.fatigue]) === '[[40,50],[80,100],[150,200]]', 'health, magicka and fatigue, current and maximum');
  t.ok(JSON.stringify(p.items) === '[["gold_001",120],["iron dagger",1]]' && JSON.stringify(p.equipped) === '["iron dagger"]', 'what it carries (none of what is used up) and wears');
  t.ok(JSON.stringify(p.spells) === '["fireball","ancestor guardian"]' && JSON.stringify(p.factions) === '[["mages guild",1]]', 'spells and factions');
  t.ok(p.bounty === 40 && p.suspended === true, 'the bounty and its suspension');
  t.ok(s.place.cell === 'Balmora, Caius Cosades\' House' && s.place.interior && JSON.stringify(s.place.pos) === '[10,20,30.5]' && JSON.stringify(s.place.rot) === '[0,0,1.25]', 'where it stands: the cell, the position and the heading');
  const glob = new Map(s.globals.map(g => [g[0], g]));
  t.ok(glob.get('GameHour')[2] === 14.25 && glob.get('GameHour')[1] === 'f', 'GameHour is Play\'s clock, not the stale global');
  t.ok(glob.get('Day')[2] === 18 && glob.get('Month')[2] === 7 && glob.get('Year')[2] === 427 && glob.get('Day')[1] === 's', 'Day, Month and Year from Play\'s date');
  t.ok(glob.get('CharGenState')[2] === -1 && glob.get('DaysPassed')[2] === 3, 'the other globals as they are');
  t.ok(s.hour === 14.25 && s.day === 3, 'the header\'s hour, and its day the days passed');
  t.ok(V.essSnapshot({ format: 'other' }) === null, 'a record that is not a save gives none');

  // A player the start form made (no chargen numbers on the actor): the plan's, and level 1.
  const bare = { scripts: { state: { globals: new Map() }, actors: new Map([['player', { items: new Map() }]]) }, play: { session: { plan: { attr: [1, 2, 3, 4, 5, 6, 7, 8] }, form: { name: 'Form', sex: 'm', race: 'Nord' } } } };
  const sb = V.essSnapshot(Object.assign({}, rec, { state: V.encode(bare) }));
  t.ok(sb.player.name === 'Form' && sb.player.race === 'Nord' && sb.player.female === false && sb.player.level === 1 && sb.player.attributes[7] === 8, 'from the start form and its plan: ' + JSON.stringify(sb.player));

  // The load list's export: a path picked, then the command with the setup and the snapshot.
  V.get = async slot => (slot === 's1' ? JSON.parse(JSON.stringify(rec)) : null);
  const at = await V.exportEss('s1');
  const pick = calls.find(c => c[0] === 'pick'), call = calls.find(c => c[0] === 'call');
  t.ok(at === '/saves/Mine.ess' && pick[1] === 'save' && pick[2].defaultPath === 'Mine_ Balmora_.ess' && pick[2].filters[0].extensions[0] === 'ess', 'a .ess path is asked for, named after the save: ' + JSON.stringify(pick));
  t.ok(call && call[1] === 'play_write_ess' && call[2].path === '/saves/Mine.ess' && call[2].cfg === '/games/openmw.cfg' && JSON.parse(call[2].snapshot).player.name === 'Nerevar', 'then play_write_ess with the path, the setup and the snapshot');
  t.ok(calls.some(c => c[0] === 'toast' && c[1] === 'ok'), 'and a word that it was written');
  calls.length = 0;
  ctx.Engine.pick = async () => null;
  t.ok(await V.exportEss('s1') === null && !calls.some(c => c[0] === 'call'), 'backing out of the dialog writes nothing');
  ctx.Engine.pick = async () => '/x.ess'; ctx.Engine.call = async () => { throw new Error('WG_NOT_GRANTED:/x.ess'); };
  t.ok(await V.exportEss('s1') === null && calls.some(c => c[0] === 'toast' && c[1] === 'err'), 'a refused write says so');
  t.ok(await V.exportEss('none') === null, 'no such slot: nothing');
};
