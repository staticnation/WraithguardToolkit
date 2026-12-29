/* The Hello voice (77_wg_ai.js `helloMatch`, `helloPick`, `helloLine`, `hello`; Morrowind.exe,
   cs-ghidra/archive/r9.md section 2): the first INFO of the Voice topic in its order whose filters pass,
   read through the Editor's links, its sound played at the actor. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const asked = [], said = [], voiced = [];
  // The Voice topic "Hello": its responses in order, each its record's fields.
  const infos = {
    d1: { sound_path: 'Vo\\d\\m\\Hlo_DM001.wav', speaker_race: 'Dark Elf', 'data.speaker_sex': 'Male' },
    d2: { sound_path: 'Vo\\d\\f\\Hlo_DF001.wav', speaker_race: 'Dark Elf', 'data.speaker_sex': 'Female' },
    gone: { sound_path: 'Vo\\x\\gone.wav', flags: 'DELETED' },
    atk_mud: { sound_path: 'Cr\\mud_atk.wav', speaker_id: 'mudcrab' },
    atk_dm: { sound_path: 'Vo\\d\\m\\Atk_DM001.wav', speaker_race: 'Dark Elf' },
    atk_any: { sound_path: 'Vo\\atk.wav' },
    fg: { sound_path: 'Vo\\fg.wav', speaker_id: 'fargoth' },
    cls: { sound_path: 'Vo\\cls.wav', speaker_class: 'Guard', 'data.disposition': 30 },
    rank: { sound_path: 'Vo\\rank.wav', speaker_faction: 'Fighters Guild', 'data.speaker_rank': 3 },
    cell: { sound_path: 'Vo\\cell.wav', speaker_cell: 'Balmora' },
    any: { sound_path: 'Vo\\any.wav' },
  };
  const order = ['d1', 'd2', 'gone', 'fg', 'cls', 'rank', 'cell', 'any'];
  const npcs = {
    fargoth: { race: 'Wood Elf', class: 'Commoner', faction: '', npc_flags: '', 'data.rank': 0, 'data.disposition': 40 },
    ranna: { race: 'Dark Elf', class: 'Guard', faction: '', npc_flags: 'FEMALE', 'data.rank': 0, 'data.disposition': 20 },
    caius: { race: 'Imperial', class: 'Guard', faction: 'Fighters Guild', npc_flags: '', 'data.rank': 5, 'data.disposition': 60 },
  };
  const fields = o => ({ fields: Object.entries(o).map(([path, value]) => ({ path, value })) });
  let can = true, sig = 'a';
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite, RegExp,
    App: { _scene: { cells: [{ name: '' }] }, R: null }, localStorage: { getItem: () => null },
    GameData: { get sig() { return sig; } },
    WgScripts: { say: (id, k, txt) => said.push(txt), voice: (f, at) => voiced.push([f, at.id]), soundOn: () => false, actorOf: x => (x && x.tag ? x : null) },
    WgEditor: {
      canEdit: () => can,
      async ask(link, b) {
        asked.push(link + (b.id ? ':' + b.tag + ':' + b.id : ''));
        if (link === 'editTopics') return [{ id: 'Hello', type: 'Voice', plugins: ['m.esm'] }, { id: 'Idle', type: 'Voice', plugins: ['m.esm'] }, { id: 'Attack', type: 'Voice', plugins: ['m.esm'] }, { id: 'Hello', type: 'Topic', plugins: [] }];
        if (link === 'editTopic' && b.topic === 'Attack') return { id: 'Attack', type: 'Voice', responses: ['atk_mud', 'atk_dm', 'atk_any'].map(id => ({ id, speaker: '', deleted: false })) };
        if (link === 'editTopic') return { id: 'Hello', type: 'Voice', responses: order.map(id => ({ id, speaker: id === 'fg' ? 'who: fargoth' : id === 'd1' ? 'race: Dark Elf' : '', deleted: false })) };
        if (b.tag === 'NPC_') return fields(npcs[b.id]);
        return fields(infos[b.id]);
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src('77_wg_ai.js'), ctx);
  const W = ctx.WgAI;
  const act = id => ({ id, t: { id } });

  // The pure pick: first match, in order, and each filter.
  const I = o => Object.assign({ deleted: false }, o);
  const list = [I({ id: 'a', speaker_race: 'Dark Elf', speaker_sex: 'Male' }), I({ id: 'b', speaker_race: 'Dark Elf' }), I({ id: 'c' })];
  const dm = { id: 'x', race: 'dark elf', class: 'Guard', faction: '', rank: 0, sex: 'Male', disp: 50 };
  t.ok(W.helloPick(list, dm, {}).id === 'a', 'the first that passes (race compared without case)');
  t.ok(W.helloPick(list, Object.assign({}, dm, { sex: 'Female' }), {}).id === 'b', 'a female skips the male line');
  t.ok(W.helloPick(list, Object.assign({}, dm, { race: 'Orc' }), {}).id === 'c', 'another race falls to the unfiltered one');
  t.ok(W.helloPick(list.slice().reverse(), dm, {}).id === 'c', 'the order decides, not the narrowest filter');
  t.ok(W.helloPick([I({ id: 'a', deleted: true })], dm, {}) === null, 'a deleted one never');
  const one = (o, n, c) => W.helloMatch(I(o), Object.assign({}, dm, n), c || {});
  t.ok(!one({ speaker_id: 'fargoth' }) && one({ speaker_id: 'X' }), 'speaker id');
  t.ok(!one({ speaker_class: 'Mage' }) && one({ speaker_class: 'guard' }), 'class');
  t.ok(!one({ speaker_faction: 'Hlaalu' }) && one({ speaker_faction: 'Hlaalu' }, { faction: 'hlaalu' }), 'faction');
  t.ok(!one({ speaker_rank: 3 }, { rank: 2 }) && one({ speaker_rank: 3 }, { rank: 3 }) && one({ speaker_rank: -1 }, { rank: 0 }), 'speaker rank: at least; -1 any');
  t.ok(!one({ disposition: 60 }) && one({ disposition: 50 }) && one({ disposition: 60 }, { disp: null }), 'disposition: the line\'s at most the actor\'s; unknown passes');
  t.ok(!one({ speaker_cell: 'Balmora' }, {}, { cells: ['Seyda Neen'] }) && one({ speaker_cell: 'balmora' }, {}, { cells: ['Balmora, Council Club'] }) && one({ speaker_cell: 'Balmora' }, {}, {}), 'cell: a prefix of the player\'s cell; unknown passes');
  const pf = new Map([['fighters guild', 2]]);
  t.ok(one({ player_faction: 'Fighters Guild', player_rank: 2 }, {}, { pcFactions: pf }) && !one({ player_faction: 'Fighters Guild', player_rank: 3 }, {}, { pcFactions: pf }) && !one({ player_faction: 'Thieves Guild' }, {}, { pcFactions: pf }) && !one({ player_faction: 'Thieves Guild', player_rank: 0 }, {}, { pcFactions: pf }) && one({ player_faction: 'Fighters Guild', player_rank: 0 }, {}, { pcFactions: pf }) && one({ player_faction: 'Fighters Guild', player_rank: -1 }, {}, { pcFactions: pf }), 'the player\'s faction and rank: a member at or above the byte, no "rank 0 = not a member" rule');
  // r73: no PC faction and a PC rank byte not -1: the player's rank in the speaker's faction (a non-member: -1).
  const mg = { faction: 'Mages Guild' }, pr = r => ({ player_rank: r });
  t.ok(one(pr(2), mg, { pcFactions: new Map([['mages guild', 2]]) }) && one(pr(2), mg, { pcFactions: new Map([['mages guild', 3]]) }), 'no PC faction, rank 2: rank 2 (or 3) in the speaker\'s faction passes');
  t.ok(!one(pr(2), mg, { pcFactions: new Map([['mages guild', 1]]) }) && !one(pr(2), mg, { pcFactions: pf }) && !one(pr(0), mg, { pcFactions: pf }), 'rank 1, and a non-member (-1, also against byte 0), fail');
  t.ok(one(pr(2), { faction: '' }, { pcFactions: pf }), 'a speaker with no faction: not tested (TODO r73)');
  t.ok(one(pr(-1), mg, { pcFactions: pf }) && one({}, mg, { pcFactions: pf }), 'byte -1 (or none) asks nothing');
  t.ok(one(pr(2), mg, {}), 'the player\'s factions unknown: passes');
  t.ok(one({ player_faction: 'Thieves Guild' }, {}, {}), 'the player\'s factions unknown: passes');

  // Through the Editor's links: the topic is the Voice "Hello", the records read in order up to the match.
  let r = await W.helloLine(act('ranna'));
  t.ok(r && r.info.id === 'd2' && r.file === 'Vo\\d\\f\\Hlo_DF001.wav', 'Ranna (Dark Elf, female): the second line ' + JSON.stringify(r && r.info));
  t.ok(asked.filter(a => a === 'editTopics').length === 1 && !asked.includes('editRecord:INFO:fg') && !asked.includes('editRecord:INFO:any'), 'the lines past the match are not read, a "who:" mismatch is skipped unread ' + asked);
  r = await W.helloLine(act('fargoth'));
  t.ok(r.info.id === 'fg', 'Fargoth: his own line, the deleted one passed over');
  r = await W.helloLine(act('caius'));
  t.ok(r.info.id === 'cls', 'a guard at 60: the class line (disposition 30 met)');
  asked.length = 0; r = await W.helloLine(act('ranna'));
  t.ok(!asked.some(a => a.startsWith('editRecord')) && r.info.id === 'd2', 'a second time: all from what was read');
  sig = 'b'; asked.length = 0; await W.helloLine(act('ranna'));
  t.ok(asked.includes('editTopics'), 'another install: read again');

  // Played: said and voiced at the actor; once at a time; nothing when the Editor is not there.
  await W.hello(act('ranna'));
  t.ok(voiced.length === 1 && voiced[0][0] === 'Vo\\d\\f\\Hlo_DF001.wav' && voiced[0][1] === 'ranna' && said.length === 1, 'its file played at the actor');
  can = false; voiced.length = 0;
  const res = await W.hello(act('ranna'));
  t.ok(res.missing && !voiced.length && /Editor/.test(W.helloNote), 'no Editor: nothing plays, and the note says what is missing ' + W.helloNote);
  can = true;
  const busy = act('ranna'); busy._helloBusy = true;
  t.ok(await W.hello(busy) === null && !voiced.length, 'not while one is being fetched');
  // The greeting's hook is this by default.
  t.ok(typeof W.onHello === 'function', 'the greeting\'s hook plays it');

  // The Attack voice (fix 119): an NPC's first line that passes; a creature only with the fix, and only a line made for it
  // by id; never at the swing on a creature; never the player.
  voiced.length = 0;
  const npcA = Object.assign(act('fargoth'), { tag: 'NPC_' }), crab = Object.assign(act('mudcrab'), { tag: 'CREA' });
  await W.attackVoice(npcA, null, 'enemy');
  t.ok(voiced.length === 1 && voiced[0][0] === 'Vo\\atk.wav', 'an NPC entering a fight says its Attack line (' + (voiced[0] || []).join() + ')');
  voiced.length = 0;
  t.ok(await W.attackVoice(crab, null, 'enemy') === null && !voiced.length, 'unpatched: a creature says nothing');
  ctx.WgCodePatch = { on: n => n === 119 };
  await W.attackVoice(crab, null, 'enemy');
  t.ok(voiced.length === 1 && voiced[0][0] === 'Cr\\mud_atk.wav', 'fix 119: the creature says the line made for it by id');
  voiced.length = 0;
  t.ok(await W.attackVoice(npcA, { tag: 'CREA', id: 'rat' }, 'swing') === null && !voiced.length, 'no line at a swing on a creature');
  t.ok(await W.attackVoice(Object.assign(act('player'), { key: 'player', tag: 'NPC_' }), null, 'enemy') === null, 'never the player');
  delete ctx.WgCodePatch;
};
