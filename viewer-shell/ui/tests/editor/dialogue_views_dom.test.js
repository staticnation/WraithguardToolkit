/* The Dialogue window's other views (src/52_wg_dialogue_views.js): the view switch, the Flow's cards, chips, choices
   and edges, the Map's drawing and header, the Flags blackboard and the In game rehearsal, and their reading and
   error lines, kept as golden files made on the string-built code (DOM API slices 26 and 27: tests only); and every string
   the engine sends (topic ids, speakers, conditions, the line's words and links, quests, variables, items, plugins,
   map labels, an error) shown as text whatever it holds. */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = H.HOSTILE.map((h) => h.text);

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/52_wg_dialogue_views.js'], html: '<div id="dial"><div class="orihead"><span style="flex:1"></span></div><div class="oribody"></div></div>' });
  w.eval('if (typeof WgDial === "undefined") var WgDial = window.WgDial;');
  const D = w.WgDial;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const state = { flow: null, map: { centre: 't:rumors', capped: false, nodes: [{ id: 't:rumors', label: 'Rumors', depth: 0, kind: 'topic' }], edges: [] }, fail: null, edited: new Set(), modified: new Set() };
  const asked = [];
  const E = { dial: d.getElementById('dial'), ask: async (k, b) => { asked.push([k, b]); if (state.fail) throw new Error(state.fail); return k === 'editDialogueFlow' ? state.flow : state.map; },
    isEditedInfo: (id) => state.edited.has(id), infoModified: (r) => state.modified.has(r.id), openRecord: (...a) => { E.opened = a; } };
  D.attach(E);
  const box = () => d.getElementById('edDialView');
  const flow = async (f, topic) => { state.fail = null; state.flow = f; await D.show('flow', topic || 'Rumors'); return box(); };
  const map = async (m, topic, depth) => { state.fail = null; state.map = m; D.depth = depth || 1; await D.show('map', topic || 'Rumors'); return box(); };

  golden('dvw_switch', G.sigOf(d.getElementById('edDialViews'), L));

  // ---- Flow
  const resp = (o) => Object.assign({ id: 'r1', n: 1, speaker: 'Fargoth', gate: null, orphan: false, plugins: ['Morrowind.esm', 'Mod.esp'], conditions: ['Dead = 0', 'Journal A >= 5'],
    segments: [{ t: 'Hello, ' }, { t: '%PCName', macro: true }, { t: ', ask me about ' }, { t: 'Rumors', topic: 'Rumors' }, { t: '.' }],
    choices: [], addtopics: [], journal: [], sets: [], items: [], goodbye: false, other: [] }, o);
  const ordinary = {
    id: 'Rumors', type: 'Topic',
    responses: [
      resp({ id: 'r1', n: 1, choices: [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }, { n: 3, label: 'Maybe' }], addtopics: ['Fargoth', 'Seyda Neen'], journal: [{ quest: 'A1_1_FindSpymaster', index: 10 }],
        sets: [{ name: 'myVar', target: 'fargoth' }, { name: 'plain', target: '' }], items: [{ verb: 'add', item: 'gold_001' }, { verb: 'remove', item: 'ring_a' }], goodbye: true, other: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] }),
      resp({ id: 'r2', n: 2, gate: 1, speaker: '', conditions: [], segments: [{ t: 'Good.' }], plugins: [] }),
      resp({ id: 'r3', n: 3, gate: 1, conditions: ['x'], segments: [] }),
      resp({ id: 'r4', n: 4, gate: 2, orphan: true, conditions: ['y'] }),
      resp({ id: 'r5', n: 5, conditions: [] }),
    ],
    into: [{ from: 'Greeting 1', to: 'Rumors', kind: 'addtopic', via: 'r9' }, { from: 'Seyda', to: 'Rumors', kind: 'link', via: 'r8' }],
    outof: [{ from: 'Rumors', to: 'Fargoth', kind: 'addtopic', via: 'r1' }],
  };
  state.edited.add('r2'); state.modified.add('r3');
  golden('dvw_flow', G.sigOf(await flow(ordinary), L));
  t.ok(box().querySelectorAll('.edDCard').length === 5 && box().querySelectorAll('details.edDChoice').length === 3, 'a card for each response, a branch for each choice');
  t.ok(D._last === 'Rumors', 'the topic is remembered');
  box().querySelector('[data-dedit="r2"]').onclick({ stopPropagation() {} });
  t.ok(E.opened && E.opened[0] === 'INFO' && E.opened[1] === 'r2', 'the edit button opens the response');
  const n0 = asked.length;
  box().querySelector('#edDMapIt').onclick();
  t.ok(asked[asked.length - 1][0] === 'editDialogueMap' && asked.length === n0 + 1, 'Map it asks for the map');
  await new Promise((r) => setTimeout(r, 10));
  await flow(ordinary);
  golden('dvw_flow_empty', G.sigOf(await flow({ id: 'Lonely', type: '', responses: [], into: [], outof: [] }, 'Lonely'), L));
  golden('dvw_flow_one', G.sigOf(await flow({ id: 'Solo', type: 'Greeting', responses: [resp({})], into: [], outof: [] }, 'Solo'), L));
  golden('dvw_flow_notopic', G.sigOf(await (async () => { E._dialSel = ''; D._last = ''; D.view = 'flow'; await D.flow(''); return box(); })(), L));
  D._last = 'Rumors';
  // The reading line is there until the answer comes.
  state.fail = null; state.flow = ordinary;
  const pend = D.flow('Rumors & <b>more</b>');
  golden('dvw_flow_reading', G.sigOf(box(), L));
  await pend;
  golden('dvw_flow_error', G.sigOf((state.fail = 'Wraithguard answered 400: no such topic', await D.flow('Gone'), box()), L));
  t.ok(/no such topic/.test(box().textContent) && !/answered 400/.test(box().textContent), 'the error said, without the status');
  state.fail = null;
  // Every string from the engine is text.
  for (const h of H.HOSTILE) {
    const x = h.text;
    const f = { id: x, type: x, into: [{ from: x, to: x, kind: 'link', via: x }], outof: [{ from: x, to: x, kind: 'addtopic', via: x }],
      responses: [resp({ id: x, speaker: x, plugins: [x, x], conditions: [x], segments: [{ t: x }, { t: x, topic: x }, { t: x, macro: true }],
        choices: [{ n: 1, label: x }], addtopics: [x], journal: [{ quest: x, index: 1 }], sets: [{ name: x, target: x }], items: [{ verb: 'add', item: x }], other: [x] }),
        resp({ id: x + '2', gate: 1, speaker: x, conditions: [x], segments: [{ t: x }] })] };
    H.inert(t, 'flow, ' + h.id, await flow(f, x), [x]);
    state.fail = x; await D.flow(x); H.inert(t, 'flow error, ' + h.id, box(), [x]); state.fail = null;
    state.fail = null; const p2 = D.flow(x); H.inert(t, 'flow reading, ' + h.id, box(), [x]); await p2;
  }
  golden('dvw_flow_hostile', G.sigOf(await flow({ id: HS[0], type: HS[1], into: HS.map((x) => ({ from: x, to: HS[0], kind: 'link', via: x })), outof: HS.map((x) => ({ from: HS[0], to: x, kind: 'addtopic', via: x })),
    responses: HS.map((x, i) => resp({ id: x, n: i + 1, speaker: x, plugins: [x], conditions: [x], segments: [{ t: x }, { t: x, topic: x }, { t: x, macro: true }], choices: i === 0 ? [{ n: 1, label: x }] : [], gate: i === 1 ? 1 : null,
      addtopics: [x], journal: [{ quest: x, index: i }], sets: [{ name: x, target: x }], items: [{ verb: i % 2 ? 'add' : 'remove', item: x }], other: [x] })) }, HS[0]), L));

  // ---- Map
  const nodes = [{ id: 't:rumors', label: 'Rumors', depth: 0, kind: 'topic', responses: 4 }, { id: 't:fargoth', label: 'Fargoth', depth: 1, kind: 'topic', responses: 1 }, { id: 'q:A1', label: 'A1_1_FindSpymaster_with_a_very_long_name', depth: 1, kind: 'quest' },
    { id: 'v:myvar', label: 'myVar', depth: 1, kind: 'var' }, { id: 't:far', label: 'Far away', depth: 2, kind: 'topic', responses: 0 }, { id: 't:other', label: 'Another', depth: 2, kind: 'topic' }];
  const edges = [{ from: 't:rumors', to: 't:fargoth', kind: 'addtopic' }, { from: 't:fargoth', to: 't:rumors', kind: 'link' }, { from: 't:rumors', to: 'q:A1', kind: 'quest' }, { from: 't:rumors', to: 'v:myvar', kind: 'sets' }, { from: 't:far', to: 'v:myvar', kind: 'reads' }, { from: 't:fargoth', to: 't:far', kind: 'link' }, { from: 't:fargoth', to: 't:gone', kind: 'link' }];
  golden('dvw_map', G.sigOf(await map({ centre: 't:rumors', capped: false, nodes, edges }), L));
  golden('dvw_map_depth2_capped', G.sigOf(await map({ centre: 't:rumors', capped: true, nodes, edges }, 'Rumors', 2), L));
  t.ok(d.getElementById('edDDepth').checked === true, 'two steps ticked');
  golden('dvw_map_alone', G.sigOf(await map({ centre: 't:rumors', capped: false, nodes: [nodes[0]], edges: [] }, 'Rumors'), L));
  golden('dvw_map_notopic', G.sigOf(await (async () => { D._last = ''; D.view = 'map'; await D.map(''); return box(); })(), L));
  D._last = 'Rumors';
  state.fail = null; state.map = { centre: 't:rumors', capped: false, nodes, edges };
  const pm = D.map('Rumors & <i>x</i>');
  golden('dvw_map_reading', G.sigOf(box(), L));
  await pm;
  golden('dvw_map_error', G.sigOf((state.fail = 'Wraithguard answered 400: topic not found', await D.map('Gone'), box()), L));
  state.fail = null;
  const g0 = (await map({ centre: 't:rumors', capped: false, nodes, edges })).querySelector('g[data-nid="t:fargoth"]');
  const before = asked.length; g0.ondblclick();
  t.ok(asked[asked.length - 1][0] === 'editDialogueFlow' && asked.length === before + 1, 'a double click opens its flow');
  state.flow = ordinary; await new Promise((r) => setTimeout(r, 10));
  for (const h of H.HOSTILE) {
    const x = h.text;
    const m = { centre: 't:' + x, capped: true, nodes: [{ id: 't:' + x, label: x, depth: 0, kind: 'topic', responses: 2 }, { id: 'q:' + x, label: x, depth: 1, kind: 'quest' }, { id: 'v:' + x, label: x, depth: 1, kind: 'var' }, { id: 't:b' + x, label: x + x, depth: 2, kind: 'topic' }],
      edges: [{ from: 't:' + x, to: 'q:' + x, kind: 'quest' }, { from: 'v:' + x, to: 't:' + x, kind: 'reads' }, { from: 't:b' + x, to: 'v:' + x, kind: 'sets' }] };
    H.inert(t, 'map, ' + h.id, await map(m, x), [x]);
    state.fail = x; await D.map(x); H.inert(t, 'map error, ' + h.id, box(), [x]); state.fail = null;
    state.map = m; const p3 = D.map(x); H.inert(t, 'map reading, ' + h.id, box(), [x]); await p3;
  }
  golden('dvw_map_hostile', G.sigOf(await map({ centre: 't:' + HS[0], capped: true, nodes: HS.map((x, i) => ({ id: (i % 3 === 0 ? 't:' : i % 3 === 1 ? 'q:' : 'v:') + x, label: x, depth: i === 0 ? 0 : 1 + (i % 2), kind: i % 3 === 0 ? 'topic' : i % 3 === 1 ? 'quest' : 'var', responses: i })),
    edges: HS.slice(1).map((x, i) => ({ from: 't:' + HS[0], to: (( i + 1) % 3 === 0 ? 't:' : (i + 1) % 3 === 1 ? 'q:' : 'v:') + x, kind: ['addtopic', 'link', 'quest', 'sets', 'reads'][i % 5] })) }, HS[0]), L));

  // ---- Flags
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
  const fstate = { all: null, detail: { name: 'myVar', kind: 'variable', writers: [], readers: [] } };
  E.ask = async (k, b) => { asked.push([k, b]); if (state.fail) throw new Error(state.fail); if (k === 'editDialogueFlags') return b && b.name ? fstate.detail : fstate.all; return k === 'editDialogueFlow' ? state.flow : k === 'editDialogueMap' ? state.map : {}; };
  const flags = async (name) => { state.fail = null; await D.flags(name); await settle(); return box(); };
  const fl = (o) => Object.assign({ kind: 'variable', name: 'myVar', writers: 2, readers: 3 }, o);
  fstate.all = { flags: [fl(), fl({ kind: 'journal', name: 'A1_1_Spy', writers: 4, readers: 0 }), fl({ kind: 'item', name: 'gold_001', writers: 0, readers: 7 }), fl({ kind: 'dead', name: 'fargoth', writers: 0, readers: 0 })] };
  golden('dvw_flags', G.sigOf(await flags(), L));
  const fi = () => d.getElementById('edDFlagFilter');
  fi().value = 'jour'; fi().oninput(); golden('dvw_flags_filtered', G.sigOf(d.getElementById('edDFlagList'), L));
  fi().value = 'zzz'; fi().oninput(); golden('dvw_flags_nomatch', G.sigOf(d.getElementById('edDFlagList'), L));
  fi().value = ''; fi().oninput();
  const many = { flags: Array.from({ length: 805 }, (_, i) => fl({ name: 'v' + i })) };
  fstate.all = many; golden('dvw_flags_cap', G.sigOf(await flags(), L));
  fstate.all = { flags: [] }; golden('dvw_flags_none', G.sigOf(await flags(), L));
  fstate.all = { flags: [fl(), fl({ name: 'other', writers: 0 })] };
  await flags();
  const nb = asked.length; d.querySelector('tr[data-dflag="myVar"]').onclick(); await settle();
  t.ok(asked[asked.length - 1][0] === 'editDialogueFlags' && asked[asked.length - 1][1].name === 'myVar' && asked.length === nb + 1, 'a row opens that name');
  const wr = (o) => Object.assign({ topic: 'Rumors', how: 'AddTopic', text: 'Hello there', id: 'r1' }, o);
  fstate.detail = { name: 'myVar', kind: 'variable', writers: [wr(), wr({ id: 'r2', topic: 'Greeting 1', how: 'sets 1' })], readers: [wr({ how: 'if', id: 'r3' })] };
  golden('dvw_flag_detail', G.sigOf(await flags('myVar'), L));
  fstate.detail = { name: 'lonely', kind: 'item', writers: [], readers: [] };
  golden('dvw_flag_detail_none', G.sigOf(await flags('lonely'), L));
  fstate.detail = { name: 'w', kind: 'item', writers: [wr()], readers: [] };
  golden('dvw_flag_detail_one_side', G.sigOf(await flags('w'), L));
  d.getElementById('edDFlagsBack').onclick(); await settle();
  t.ok(!!d.getElementById('edDFlagFilter'), 'back to all flags');
  state.fail = 'Wraithguard answered 400: no such flag'; D.view = 'flags';
  await D.flags('x'); await settle(); golden('dvw_flag_error', G.sigOf(box(), L));
  await D.flags(); await settle(); golden('dvw_flags_error', G.sigOf(box(), L));
  state.fail = null;
  { state.fail = null; fstate.all = { flags: [] }; const pf = D.flags(); golden('dvw_flags_reading', G.sigOf(box(), L)); await pf; await settle(); }
  for (const h of H.HOSTILE) {
    const x = h.text;
    fstate.all = { flags: [{ kind: x, name: x, writers: 1, readers: 0 }, { kind: 'variable', name: x, writers: 1, readers: 1 }] };
    H.inert(t, 'flags, ' + h.id, await flags(), [x]);
    fstate.detail = { name: x, kind: x, writers: [wr({ topic: x, how: x, text: x, id: x })], readers: [wr({ topic: x, how: x, text: x, id: x })] };
    H.inert(t, 'flag detail, ' + h.id, await flags(x), [x]);
    state.fail = x; await D.flags(x); await settle(); H.inert(t, 'flag error, ' + h.id, box(), [x]); state.fail = null;
  }
  fstate.all = { flags: HS.map((x, i) => ({ kind: x, name: x, writers: i % 2, readers: (i + 1) % 2 })) };
  golden('dvw_flags_hostile', G.sigOf(await flags(), L));
  fstate.detail = { name: HS[0], kind: HS[1], writers: HS.map((x) => wr({ topic: x, how: x, text: x, id: x })), readers: HS.map((x) => wr({ topic: x, how: x, text: x, id: x })) };
  golden('dvw_flag_detail_hostile', G.sigOf(await flags(HS[0]), L));

  // ---- In game
  const RECORDS = { NPC_: { rows: [['fargoth', 'Fargoth'], ['arrille', '']] }, CREA: { rows: [['rat', 'Rat']] }, RACE: { rows: [['Nord'], ['Dunmer']] }, FACT: { rows: [['Mages Guild'], ['Fighters Guild']] } };
  w.eval('var WgEditor={ recordRows: async(t)=>globalThis.__records[t] };');
  w.__records = RECORDS;
  E.cells = [{ name: 'Balmora', kind: 'ext' }, { name: 'Arrille\'s Tradehouse', kind: 'int' }, { name: '' }, { name: 'Balmora' }];
  const base = () => ({ speaker: '', log: [], cell: '', cellFrom: 'set', disposition: 50, strict: false, topics: [], name: '', pcSex: 'Any', pcRace: '', pcFaction: '', pcRank: '', pcLevel: '', npcRank: '', newGame: true });
  const play = async (over) => { D._npcs = null; D._lists = null; D._play = Object.assign(base(), over || {}); state.fail = null; D.view = 'play'; await D.play(); await settle(); return box(); };
  golden('dvw_play', G.sigOf(await play(), L));
  golden('dvw_play_set', G.sigOf(await play({ speaker: 'fargoth', disposition: 70, strict: true, cellFrom: 'current', cell: 'Balmora', stateOpen: true, pcSex: 'Male', pcRace: 'Nord', pcFaction: 'Mages Guild', pcRank: '3', pcLevel: '12', npcRank: '1', newGame: false, name: 'Fargoth' }), L));
  t.ok(box().querySelector('.edPState').open === true && box().querySelector('#edPSpeaker').value === 'fargoth' && box().querySelector('#edPCellFrom').value === 'current', 'the form shows the state');
  golden('dvw_play_npc_cell', G.sigOf(await play({ cellFrom: 'npc' }), L));
  // The lists for the boxes.
  w.__records = { NPC_: { rows: [] }, CREA: { rows: [] }, RACE: { rows: [] }, FACT: { rows: [] } };
  golden('dvw_play_nolists', G.sigOf(await play(), L));
  w.__records = RECORDS;
  // The topics, and the log.
  await play({ name: 'Fargoth', topics: ['Rumors', 'Latest rumors', 'work'] });
  golden('dvw_play_topics', G.sigOf(d.getElementById('edPTopics'), L));
  const bar = d.getElementById('edPBye'); bar.onclick();
  t.ok(D._play.log.length === 1 && D._play.log[0].bye, 'Goodbye ends the conversation');
  const line = (o) => Object.assign({ id: 'r1', n: 2, topic: 'Rumors', segments: [{ t: 'Hello, ' }, { t: '%PCName', macro: true }, { t: ' - ' }, { t: 'work', topic: 'work' }], conditions: ['Dead = 0'], unchecked: [], journal: [], goodbye: false, choices: [] }, o);
  const log = [{ error: 'No such speaker' }, { bye: true }, { topic: '', choice: 0, line: line({ topic: 'Greeting 1', unchecked: ['Sex = Male', 'Race = Nord'], journal: [{ quest: 'A', index: 1 }] }) }, { topic: 'Rumors', choice: 2, line: line({ goodbye: true, conditions: [] }) },
    { topic: 'work', choice: 0, line: null }, { topic: '', choice: 0, line: null }, { topic: 'last', choice: 0, line: line({ topic: 'last', choices: [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }] }) }];
  await play({ speaker: 'fargoth', log, topics: [] });
  golden('dvw_play_log', G.sigOf(d.getElementById('edPLog'), L));
  golden('dvw_play_topics_none', G.sigOf(d.getElementById('edPTopics'), L));
  await play({ speaker: 'fargoth', log: log.slice(0, 3) });
  golden('dvw_play_log_nochoices', G.sigOf(d.getElementById('edPLog'), L));
  const ans = [];
  E.ask = async (k, b) => { ans.push([k, b]); if (k === 'editDialoguePlay') return { speaker: { id: 'fargoth', name: 'Fargoth' }, topics: ['Rumors'], line: line({ choices: [{ n: 1, label: 'One' }] }) }; return {}; };
  await play({ speaker: 'fargoth', log: [{ topic: 'last', choice: 0, line: line({ topic: 'last', choices: [{ n: 1, label: 'Yes' }] }) }] });
  d.querySelector('[data-pchoice="1"]').onclick(); await settle();
  t.ok(ans.length === 1 && ans[0][1].topic === 'last' && ans[0][1].choice === 1 && D._play.log.length === 2, 'a choice answers its topic');
  d.querySelector('#edPTopics [data-ptopic]').onclick(); await settle();
  t.ok(ans.length === 2 && ans[1][1].topic === 'Rumors', 'a topic is asked');
  golden('dvw_play_after', G.sigOf(box(), L));
  // Every string the engine or the page's own state holds is text.
  for (const h of H.HOSTILE) {
    const x = h.text;
    w.__records = { NPC_: { rows: [[x, x]] }, CREA: { rows: [[x + '2', '']] }, RACE: { rows: [[x]] }, FACT: { rows: [[x]] } };
    E.cells = [{ name: x, kind: 'ext' }];
    const b = await play({ speaker: x, cell: x, pcRace: x, pcFaction: x, pcRank: x, pcLevel: x, npcRank: x, name: x, topics: [x],
      log: [{ error: x }, { topic: x, choice: 1, line: line({ id: x, topic: x, segments: [{ t: x }, { t: x, topic: x }, { t: x, macro: true }], conditions: [x], unchecked: [x], journal: [{ quest: x, index: 1 }], choices: [{ n: 1, label: x }] }) }] });
    H.inert(t, 'in game, ' + h.id, b, [x]);
    const one = x.replace(/[\r\n]/g, '');
    t.ok(b.querySelector('#edPSpeaker').value === one && b.querySelector('#edPCell').value === one, 'in game, ' + h.id + ': the boxes hold the text whole (a text box takes no line breaks)');
  }
  w.__records = { NPC_: { rows: HS.map((x) => [x, x]) }, CREA: { rows: [] }, RACE: { rows: HS.map((x) => [x]) }, FACT: { rows: HS.map((x) => [x]) } };
  E.cells = HS.map((x) => ({ name: x, kind: 'ext' }));
  golden('dvw_play_hostile', G.sigOf(await play({ speaker: HS[0], cell: HS[1], pcRace: HS[2], pcFaction: HS[3], name: HS[4], topics: HS,
    log: HS.map((x, i) => ({ topic: x, choice: i % 3, line: line({ id: x, topic: x, segments: [{ t: x }, { t: x, topic: x }, { t: x, macro: true }], conditions: [x], unchecked: i % 2 ? [x] : [], journal: i % 3 ? [{ quest: x, index: 1 }] : [], choices: i === HS.length - 1 ? HS.map((y, j) => ({ n: j, label: y })) : [] }) })) }), L));
};
