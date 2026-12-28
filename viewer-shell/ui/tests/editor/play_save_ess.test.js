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
  // The records of the load order the export asks for, and the game's name of an outside square.
  const D = { items: { gold_001: { n: 'Gold', w: 0 }, 'iron dagger': { n: 'Iron Dagger', w: 3 } }, classes: { spellsword: { id: 'Spellsword' } } };
  ctx.WgMenus = { D, rec: (table, id) => (D[table] && D[table][String(id).toLowerCase()]) || null, word: (k, d) => d };
  ctx.WgPlayMap = { outName: k => (k === '-2,8' ? 'West Gash Region' : 'Wilderness') };
  ctx.Sky = { WEATHERS: ['Clear', 'Cloudy', 'Foggy', 'Overcast', 'Rain', 'Thunderstorm'] };

  const player = {
    name: 'Nerevar', race: 'Dark Elf', cls: 'Spellsword', classDef: { id: 'Spellsword', n: 'Spellsword' }, sign: 'the mage', sex: 'f', level: 3,
    attr: [40, 50, 45, 35, 40, 30, 40, 40], pcSkills: Array.from({ length: 27 }, (_, i) => 10 + i),
    hp: 40, mp: 80, fp: 150, max: [50, 100, 200], spells: new Set(['fireball', 'ancestor guardian']),
    items: new Map([['gold_001', 120], ['iron dagger', 1], ['used up', 0]]), equipped: new Set(['iron dagger']),
    factions: new Map([['mages guild', 1]]), facOut: new Set(['mages guild']), facRep: new Map([['mages guild', 12], ['temple', -5]]), reputation: 4,
    head: 'b_n_dark elf_f_head_01', hair: 'b_n_dark elf_f_hair_01', skillXp: [1.5, 0, 3], levelProgress: 6, attrCount: [2, 0, 0, 1, 0, 0, 0, 0], specCount: [1, 0, 2],
    fight: { resist: [0, 0, 0, 75] }, _enchDid: [['attr', 0, 10], ['skill', 3, 5]],
  };
  const state = {
    day: 18, month: 7, year: 427, pcLevel: 3, pcBounty: 40, pcBountySuspended: true,
    globals: new Map([['dayspassed', { name: 'DaysPassed', kind: 's', v: 3 }], ['gamehour', { name: 'GameHour', kind: 'f', v: 1 }], ['chargenstate', { name: 'CharGenState', kind: 's', v: -1 }]]),
    journal: new Map(),
  };
  player.items.set('wg_potion_1', 2); player.spells.add('wg_spell_1');
  const session = { plan: {}, form: {}, mark: { cell: null, pos: [-9000, 70000, 40], rot: [0, 0, 0.5] }, quick: [null, { type: 'item', id: 'iron dagger' }, { type: 'magic', kind: 'spell', id: 'fireball' }] };
  const gathered = { scripts: { state, actors: new Map([['player', player]]) }, play: { session }, chargen: { off: new Set(['jumping']) }, topics: new Set(['background']),
    made: { items: { wg_potion_1: {} }, spells: { wg_spell_1: {} } }, time: { hour: 14.25, sky: { weather: 'Rain', next: 'Thunderstorm', blend: 0.25 } } };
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
  t.ok(p.attributes[0] === 30 && p.skills[3] === 8 && p.magickaMult === 2, 'less what a worn enchantment put on them (it would stay for good in the game), with the magicka multiplier: ' + JSON.stringify([p.attributes, p.skills[3], p.magickaMult]));
  t.ok(JSON.stringify([p.progress, p.levelProgress, p.attrCount, p.specCount, p.reputation, p.resist]) === '[[1.5,0,3],6,[2,0,0,1,0,0,0,0],[1,0,2],4,[0,0,0,75]]', 'the progress in skills and toward the level, the reputation and the resistances');
  t.ok(p.head === 'b_n_dark elf_f_head_01' && p.hair === 'b_n_dark elf_f_hair_01' && p.classDef === null, 'the head and hair; a class of the load order brings no record');
  t.ok(JSON.stringify([p.topics, p.quick.slice(0, 3), p.off, p.mark]) === '[["background"],[null,[1,"iron dagger"],[2,"fireball"]],["jumping"],{"cell":"West Gash Region","grid":[-2,8],"pos":[-9000,70000,40],"rot":0.5}]', 'the topics, quick keys, what a script turned off and the Mark: ' + JSON.stringify([p.topics, p.quick, p.off, p.mark]));
  t.ok(JSON.stringify([p.health, p.magicka, p.fatigue]) === '[[40,50],[80,100],[150,200]]', 'health, magicka and fatigue, current and maximum');
  t.ok(JSON.stringify(p.items) === '[["gold_001",120,"Gold"],["iron dagger",1,"Iron Dagger"]]' && p.carried === 3 && JSON.stringify(p.equipped) === '["iron dagger"]', 'what it carries, by name (none of what is used up or made in Play), its weight, and what it wears');
  t.ok(JSON.stringify(p.spells) === '["fireball","ancestor guardian"]' && JSON.stringify(p.factions) === '[["mages guild",1,12,3],["temple",0,-5,0]]', 'spells (none made in Play) and factions with their reputation, joined and expelled: ' + JSON.stringify([p.spells, p.factions]));
  t.ok(p.bounty === 40 && p.suspended === true, 'the bounty and its suspension');
  t.ok(s.place.cell === 'Balmora, Caius Cosades\' House' && s.place.interior && JSON.stringify(s.place.pos) === '[10,20,30.5]' && JSON.stringify(s.place.rot) === '[0,0,1.25]', 'where it stands: the cell, the position and the heading');
  const glob = new Map(s.globals.map(g => [g[0], g]));
  t.ok(glob.get('GameHour')[2] === 14.25 && glob.get('GameHour')[1] === 'f', 'GameHour is Play\'s clock, not the stale global');
  t.ok(glob.get('Day')[2] === 18 && glob.get('Month')[2] === 7 && glob.get('Year')[2] === 427 && glob.get('Day')[1] === 's', 'Day, Month and Year from Play\'s date');
  t.ok(glob.get('CharGenState')[2] === -1 && glob.get('DaysPassed')[2] === 3, 'the other globals as they are');
  t.ok(JSON.stringify([s.hour, s.day, s.month, s.year, s.days]) === '[14.25,18,7,427,3]' && s.name === 'Mine: Balmora?', 'the header\'s hour, date, days passed and the save\'s name');
  t.ok(JSON.stringify(s.weather) === '{"now":4,"next":5,"blend":0.25}', 'the weather and the one coming: ' + JSON.stringify(s.weather));
  // Outside: the square, under the game's name for it, and whether the load order has it.
  ctx.GameData.grid = new Map([['-3,-2', { name: 'Balmora' }]]);
  const wild = V.essSnapshot(Object.assign({}, rec, { where: { cell: '-2,8', name: '', interior: false, pos: [-9000, 70000, 40], rot: 0 } }));
  t.ok(JSON.stringify([wild.place.cell, wild.place.grid, wild.place.known, wild.place.interior]) === '["West Gash Region",[-2,8],false,false]', 'an unnamed outside square: ' + JSON.stringify(wild.place));
  // A class made in Play goes with the save.
  const made = { scripts: { state: { globals: new Map() }, actors: new Map([['player', { items: new Map(), classDef: { id: 'Idler', n: 'Idler', spec: 2, fav: [0, 4], major: [1, 2, 3, 4, 5], minor: [6, 7, 8, 9, 10], desc: 'Rests' } }]]) }, play: { session: {} } };
  const cd = V.essSnapshot(Object.assign({}, rec, { state: V.encode(made) })).player.classDef;
  t.ok(cd && cd.name === 'Idler' && cd.spec === 2 && cd.attributes[1] === 4 && cd.major[0] === 1 && cd.minor[4] === 10, 'a class made in Play: ' + JSON.stringify(cd));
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
