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

  // Each copy's own data (0x4998e0): the worn one first, then the others; as new, ammunition and Play's own make none.
  D.items['iron dagger'].health = 300; D.items['iron dagger'].ench = 'dagger_en';
  D.items['iron cuirass'] = { n: 'Iron Cuirass', t: 'ARMO', health: 400 };
  D.items['misc_soulgem_petty'] = { n: 'Petty Soul Gem', t: 'MISC' };
  D.items['pick_apprentice_01'] = { n: 'Apprentice\'s Lockpick', t: 'LOCK', health: 25 };
  D.items['iron arrow'] = { n: 'Iron Arrow', t: 'WEAP', st: 12, health: 1 };
  D.ench = { dagger_en: { type: 1, charge: 40 } };
  const kit = { items: new Map([['iron dagger', 3], ['iron cuirass', 1], ['misc_soulgem_petty', 2], ['pick_apprentice_01', 2], ['iron arrow', 20], ['gold_001', 5]]),
    equipped: new Set(['iron dagger', 'iron cuirass', 'iron arrow']), _charge: new Map([['iron dagger', 12.5]]), _cond: new Map([['iron dagger', 300]]),
    _tools: new Map([['pick_apprentice_01', 7]]), _soul: new Map(), _spare: new Map([['iron dagger', [{ c: 120 }, { c: 300, q: 40 }]], ['misc_soulgem_petty', [{ s: 'Mudcrab' }]]]),
    fight: { armor: [{ id: 'iron cuirass', cond: 250, health: 400 }], gear: { weapon: 'iron dagger', cond: 290 } } };
  const ks = V.essSnapshot(Object.assign({}, rec, { state: V.encode({ scripts: { state: { globals: new Map() }, actors: new Map([['player', kit]]) }, play: { session: {} } }) }));
  const by = new Map(ks.player.items.map(x => [x[0], x[3]]));
  t.ok(JSON.stringify(by.get('iron dagger')) === '[{"health":290,"charge":12.5,"worn":true},{"health":120,"charge":40}]', 'the worn dagger (the fight\'s condition, its charge) then a worn-down one with the whole charge; one as new makes none: ' + JSON.stringify(by.get('iron dagger')));
  t.ok(JSON.stringify(by.get('iron cuirass')) === '[{"health":250,"worn":true}]' && JSON.stringify(by.get('pick_apprentice_01')) === '[{"health":7}]', 'the worn armor\'s condition and a lockpick\'s uses: ' + JSON.stringify([by.get('iron cuirass'), by.get('pick_apprentice_01')]));
  t.ok(JSON.stringify(by.get('misc_soulgem_petty')) === '[{"health":0,"soul":"mudcrab"}]', 'a gem\'s soul, with XHLT 0 where the thing has no condition: ' + JSON.stringify(by.get('misc_soulgem_petty')));
  t.ok(by.get('iron arrow') === undefined && by.get('gold_001') === undefined, 'ammunition and things all as new bring no copies');
  // r116 1: a worn enchanted thing as new gets data of its own (its spell in force names it); a light's XHLT is its time left.
  D.items['ring_x'] = { n: 'Ring', t: 'CLOT', ench: 'dagger_en' };
  D.items['torch'] = { n: 'Torch', t: 'LIGH', time: 600, carry: true };
  const nk = { items: new Map([['ring_x', 1], ['torch', 2]]), equipped: new Set(['ring_x']), _cond: new Map([['torch', 150.5]]), fight: {} };
  const ns = V.essSnapshot(Object.assign({}, rec, { state: V.encode({ scripts: { state: { globals: new Map() }, actors: new Map([['player', nk]]) }, play: { session: {} } }) }));
  const nby = new Map(ns.player.items.map(x => [x[0], x[3]]));
  t.ok(JSON.stringify(nby.get('ring_x')) === '[{"health":0,"charge":40,"worn":true}]', 'a worn enchanted ring as new: data of its own, the whole charge: ' + JSON.stringify(nby.get('ring_x')));
  t.ok(JSON.stringify(nby.get('torch')) === '[{"time":150.5}]', 'a used torch: its time left as XHLT\'s float: ' + JSON.stringify(nby.get('torch')));
  // A worn entry left on a gone copy (the worn dagger enchanted from, the game's way: r90_magic_and_player §1): not written
  // as worn, nor its data on a copy carried (TODO.md "Enchanting a worn item"); a gone one with none carried is left out too.
  const gone = Object.assign({}, kit, { items: new Map([['iron dagger', 2], ['iron cuirass', 1]]), equipped: new Set(['iron dagger', 'iron cuirass']), _wornGone: new Set(['iron dagger', 'iron cuirass']),
    _spare: new Map([['iron dagger', [{ c: 120 }]]]), _cond: new Map([['iron dagger', 300], ['iron cuirass', 250]]) });
  gone.items.delete('iron cuirass');
  const gs = V.essSnapshot(Object.assign({}, rec, { state: V.encode({ scripts: { state: { globals: new Map() }, actors: new Map([['player', gone]]) }, play: { session: {} } }) }));
  const gby = new Map(gs.player.items.map(x => [x[0], x[3]]));
  t.ok(JSON.stringify(gby.get('iron dagger')) === '[{"health":120,"charge":40}]' && JSON.stringify(gs.player.equipped) === '[]' && !gby.has('iron cuirass'),
    'a worn entry left on a gone copy: no copy carried is written worn or with its data, and WIDX leaves it out: ' + JSON.stringify([gby.get('iron dagger'), gs.player.equipped]));

  // The spells in force (SPLM, r73_reading_list 5.3): its abilities and diseases (not a storm's blight nothing started), what it
  // wears with a constant enchantment, and what it cast on itself or drank that still runs; another's spell is left out.
  vm.runInContext(src('92_wg_combat.js') + '\n' + src('93_wg_magic.js'), ctx);
  D.spells = {
    'argonian breathing': { type: 1, fx: [[0, -1, -1, 0, 0, 0, 1, 1]] }, 'rust chancre': { type: 3, fx: [[17, -1, 3, 0, 0, 0, 5, 9]] },
    'ash woe blight': { type: 2, fx: [[17, -1, 2, 0, 0, 0, 10, 10]] }, 'fire shield': { type: 0, fx: [[4, -1, -1, 0, 0, 30, 10, 10], [90, -1, -1, 0, 0, 30, 30, 30], [10, -1, -1, 0, 0, 30, 1, 1]] },
    drain: { type: 0, fx: [[17, -1, 1, 2, 0, 20, 4, 4]] } };
  D.items.ring_w = { n: 'Ring of Walking', t: 'CLOT', ench: 'ring_en' };
  D.items.p_fortify_strength_s = { n: 'Potion of Strength', t: 'ALCH', fx: [[79, -1, 0, 0, 0, 60, 5, 5]] };
  D.ench.ring_en = { type: 3, fx: [[79, -1, 0, 0, 0, 0, 10, 15], [90, -1, -1, 0, 0, 0, 20, 20], [2, -1, -1, 0, 0, 0, 1, 1], [80, -1, -1, 0, 0, 0, 10, 10]] };
  const npc = { key: 'fargoth', items: new Map() };
  const me = { key: 'player', items: new Map([['ring_w', 1], ['p_fortify_strength_s', 1]]), equipped: new Set(['ring_w']), attr: [60, 50, 40, 40, 40, 40, 40, 40],
    spells: new Set(['argonian breathing', 'rust chancre', 'ash woe blight', 'fire shield']), _blightIdle: new Set(['ash woe blight']),
    _held1: new Map([['en:ring_w#0', 12], ['rust chancre#0', 7]]), _enchDid: [['attr', 0, 12], ['mg', 'waterWalking', 1], ['hp', 0, 10]], _illDid: [['attr', 3, -7]],
    hp: 60, max: [70, 50, 80], fight: { resist: [0, 0, 0, 75] } };
  me.dots = [
    { once: { kind: 'attr', i: 0 }, v: 5, mag: 5, left: 30, dur: 60, by: me, e: 79, spell: false, src: 'potion:p_fortify_strength_s', cast: -3 },
    { slot: 3, v: 30, mag: 30, left: 10, dur: 30, by: me, e: 90, spell: true, k: 'fire shield', src: 'fire shield', cast: -4 },
    { once: { kind: 'attr', i: 1 }, v: -4, mag: 4, left: 15, dur: 20, by: npc, e: 17, spell: true, k: 'drain', src: 'drain', cast: -5 },
    { once: { kind: 'stat', k: 'hp' }, v: -5, mag: 5, left: 15, dur: 20, by: npc, e: 18, spell: true, k: 'drain', src: 'drain', cast: -5 }];
  me._mg = [{ e: 10, k: 'fire shield', by: me, left: 10, dur: 30, v: 1, name: 'levitate', src: 'fire shield', cast: -4 }];
  const ms = V.essSnapshot(Object.assign({}, rec, { state: V.encode({ scripts: { state: { day: 18, month: 7, year: 427, globals: new Map([['dayspassed', { name: 'DaysPassed', kind: 's', v: 2 }]]) }, actors: new Map([['player', me], ['fargoth', npc]]) }, play: { session: {} }, time: { hour: 6 } }) }));
  const act = ms.player.active;
  t.ok(JSON.stringify(act.map(a => [a.kind, a.id, a.item || null])) === '[[1,"argonian breathing",null],[1,"rust chancre",null],[2,"ring_en","ring_w"],[3,"p_fortify_strength_s",null],[1,"fire shield",null]]', 'abilities and diseases, the worn ring, the potion and its own Fire Shield, nothing of the drain or the idle blight: ' + JSON.stringify(act.map(a => [a.kind, a.id, a.item])));
  t.ok(JSON.stringify(act[1].effects) === '[{"index":0,"effect":17,"magnitude":7,"time":0,"resisted":0,"sum":0,"state":5}]' && act[0].cast === 3746046, 'a disease\'s effect at the magnitude it holds, cast at the game\'s clock ((427 x 365 + 212 + 18) x 24 + 6, r116 1): ' + JSON.stringify([act[1].effects, act[0].cast]));
  t.ok(JSON.stringify(act[2].effects.map(e => [e.index, e.effect, e.magnitude, e.state])) === '[[0,79,12,5],[1,90,20,5],[2,2,1,5],[3,80,10,5]]', 'the worn ring\'s effects, its Fortify in state 5 as every working effect (r97 1): ' + JSON.stringify(act[2].effects));
  t.ok(JSON.stringify(act[3].effects) === '[{"index":0,"effect":79,"magnitude":5,"time":30,"resisted":0,"sum":5,"state":5}]' && act[3].cast === 3746046 - 30 * 30 / 3600, 'the potion: half run, cast that long ago at timescale 30: ' + JSON.stringify(act[3]));
  t.ok(JSON.stringify(act[4].effects.map(e => [e.index, e.effect, e.magnitude, e.time, e.sum])) === '[[1,90,30,20,30],[2,10,1,20,1]]', 'Fire Shield\'s Resist Fire and Levitate at their places in the spell: ' + JSON.stringify(act[4].effects));
  // The numbers: the base without any of them; the current keeps the ring's and the potion's (the game takes those back), not the drain's.
  t.ok(JSON.stringify([ms.player.attributes.slice(0, 4), ms.player.now.attributes.slice(0, 4)]) === '[[43,54,40,47],[60,54,40,40]]', 'base and current Strength, Intelligence and Agility (the disease\'s drain): ' + JSON.stringify([ms.player.attributes, ms.player.now.attributes]));
  t.ok(JSON.stringify(ms.player.health) === '[65,70]', 'health keeps the ring\'s Fortify Health, not the drain of another: ' + JSON.stringify(ms.player.health));
  const rs = ms.player.resist;
  t.ok(rs.length === 24 && rs[3] === 125 && rs[14] === 1 && rs[17] === 1, 'the slots: the ring\'s and the shield\'s Resist Fire, Water Walking and Levitate join the abilities\': ' + JSON.stringify(rs));
  t.ok(JSON.stringify(V.essSnapshot(rec).player.active) === '[]', 'nothing in force, nothing written');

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
