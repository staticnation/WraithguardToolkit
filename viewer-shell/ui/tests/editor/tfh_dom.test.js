/* The full help (src/46_wg_tfh.js `Tfh.show`, `render`, `renderList`, `tile`, `renderDialogue`): a reference's owner,
   lock and key, the base record, a door's way through, services, travel, a leveled list, a container's items as
   tiles, spells, and the dialogue read on request (topics, quests, the error), kept as golden files made on the
   string-built code (DOM API slice 40, DOM-API-PLAN.md); every string the engine sends shown as text whatever it
   holds; the wiring of the buttons and the record links. The icons are fetched after the panel is drawn and are
   left out here (`Tfh.icons`), so the golden files show what was drawn. */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const A = { dlg: null, fail: null };
  const { w, d } = page({ modules: [], engine: (c) => { if (c !== 'ori_dialogue') return {}; if (A.fail) throw new Error(A.fail); return A.dlg; }, answer: () => ({}) });
  w.eval('var doorTarget=(x)=>x? {label:x.label, name:x.name} : null; var goThroughDoor=()=>{ window.__door=(window.__door||0)+1; }; var GameData={grid:new Map([["0,-9",{name:"Seyda Neen"}]])};' +
    'var WgMeshView={ openFrom(l,title){ window.__mesh=[l.length,title]; } };');
  w.eval(source('src/24_ori.js').replace(/^const (OriAcc|Ori)=/mg, 'var $1='));
  w.eval(source('src/46_wg_tfh.js').replace(/^const Tfh=/mg, 'var Tfh='));
  const Tfh = w.Tfh, Ori = w.Ori, golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  Tfh.icons = function () { };
  w.localStorage.clear();
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
  const body = () => d.getElementById('tfhBody');
  const show = async (r, hit) => { Tfh.show(r, hit); await settle(); return body(); };
  const tile = (o) => Object.assign({ id: 'gold_001', name: 'Gold', tag: 'MISC', count: 100, icon: 'm\\gold.tga' }, o);
  const R = (o, b, rd) => Object.assign({ id: 'fargoth', name: 'Fargoth', refData: Object.assign({}, rd), base: Object.assign({ tag: 'NPC_', name: 'Fargoth Hlaalu' }, b) }, o);
  const full = () => R({}, {
    script: 'fargothScript', race: 'Dark Elf', female: false, class: 'Thief', faction: 'Thieves Guild', level: 4, ai: [30, 20, 10, 0], capacity: 30, flags: ['Essential', 'Respawn'],
    services: ['Barter', 'Training'], travel: ['0, -9', 'Somewhere'], spells: ['fireball', 'heal'],
    items: [tile(), tile({ id: 'ring', name: 'Ring', count: 1, tag: 'CLOT', icon: '', model: 'm\\ring.nif' }), tile({ id: 'potion', name: '', count: -3, tag: '', icon: 'p.tga' }),
      tile({ id: 'lvl', name: 'Random loot', icon: '', list: { chanceNone: 25, flags: ['Calculate for each item'], entries: [tile({ id: 'dagger', name: 'Dagger', level: 1, count: null, model: 'm\\d.nif', icon: '' }), tile({ id: 'axe', name: 'Axe', level: 5, count: 2 }), tile({ id: 'bow', name: 'Bow', level: 1 })] } })],
  }, { owner: 'fargoth', ownerName: 'Fargoth', faction: 'Fighters Guild', rank: 2, ownerGlobal: 'rented', lock: 25, key: 'key_a', trap: 'trap_x', soul: 'rat', charge: 100, uses: 5, count: 3, blocked: true });
  const dlg = () => ({ topics: [{ kind: 0, topic: 'latest rumors', lines: 2, plugins: ['Morrowind.esm', 'A.esp'] }, { kind: 0, topic: 'Balmora', lines: 1, plugins: [] }, { kind: 2, topic: 'Greeting 1', lines: 4, plugins: ['Tribunal.esm'] }, { kind: 4, topic: 'A1_1', lines: 1, plugins: ['Morrowind.esm'] }], quests: ['A1_1', 'B2'] });

  // Not linked: ids are plain. Linked (the Conflicts page is in the build): they are links.
  golden('tfh_plain', G.sigOf(await show(full()), L));
  t.ok(d.getElementById('tfhPanel').hidden === false && d.getElementById('tfhTitle').textContent === 'Fargoth Hlaalu', 'the panel is shown, titled by the base name');
  t.ok(body().querySelectorAll('details.oriacc').length >= 4, 'sections folded into accordions: ' + body().querySelectorAll('details.oriacc').length);
  t.ok(body().querySelectorAll('.tfhitem').length === 7 && body().querySelectorAll('.tfhgrid').length === 3, 'seven tiles in three grids (the items, and the list at two levels)');
  w.eval('var WgConflicts={ goto(tag,id){ window.__goto=[tag,id]; } };');
  golden('tfh_linked', G.sigOf(await show(full()), L));
  const recs = [...body().querySelectorAll('[data-rec]')];
  t.ok(recs.length >= 10 && body().querySelector('a.orimod[data-rec="key_a"]') && body().querySelector('.tfhitem[data-rec="ring"][data-tag="CLOT"]'), 'record links and tiles that open records: ' + recs.length);
  body().querySelector('a.orimod[data-rec="key_a"]').onclick({ preventDefault() {} }); await settle();
  t.ok(w.__goto && w.__goto[0] === 'MISC' && w.__goto[1] === 'key_a', 'a link opens the record on the Conflicts page');
  // View contents
  body().querySelector('#tfhView').onclick();
  t.ok(w.__mesh && w.__mesh[0] === 2 && w.__mesh[1] === 'Fargoth Hlaalu - contents', 'View contents sends the meshes: ' + JSON.stringify(w.__mesh));

  // A door; a container, owned and empty; an unowned one; a base with nothing to say.
  golden('tfh_door', G.sigOf(await show(R({}, { tag: 'DOOR', name: 'Door' }), { door: { label: 'Arrille\'s Tradehouse' } }), L));
  body().querySelector('#tfhDoorGo').onclick();
  t.ok(w.__door === 1, 'Go through goes through the door');
  golden('tfh_door_exterior', G.sigOf(await show(R({}, { tag: 'DOOR', name: '' }), { door: {} }), L));
  golden('tfh_container_empty', G.sigOf(await show(R({ id: 'chest' }, { tag: 'CONT', name: 'Chest', items: [] }, { owner: 'fargoth', ownerName: '' }), null), L));
  golden('tfh_container_faction', G.sigOf(await show(R({ id: 'chest' }, { tag: 'CONT', name: '', items: [tile()] }, { faction: 'Mages Guild' }), null), L));
  golden('tfh_ref_only', G.sigOf(await show(R({}, { tag: 'STAT', name: '' }, { lock: 0, count: 1, soul: '' }), null), L));
  golden('tfh_lock_level', G.sigOf(await show(R({}, { tag: 'DOOR', name: '' }, { lock: 40, charge: 0, uses: 0 }), null), L));
  const negativeLock = await show(R({}, { tag: 'DOOR', name: '' }, { lock: -12 }), null);
  t.ok(negativeLock.textContent.includes('unlocked (level 12)'), 'a negative FLTV keeps its level but clears the locked state');
  golden('tfh_lock_negative', G.sigOf(negativeLock, L));
  // A key that names a record locks the lock in the game whatever its level (r44 KNAM); one that names nothing does not.
  const lockRow = async (rd) => [...(await show(R({}, { tag: 'DOOR', name: '' }, rd), null)).querySelectorAll('.orirow')].find((x) => x.querySelector('.k').textContent === 'Lock').querySelector('.v').textContent;
  t.ok((await lockRow({ lock: -12, key: 'key_a', keyFound: true })).startsWith('locked (level 12)'), 'a found key locks a negative FLTV');
  t.ok((await lockRow({ lock: 0, key: 'key_a', keyFound: true })).startsWith('locked (level 0)'), 'a found key locks an FLTV of 0');
  t.ok((await lockRow({ lock: -12, key: 'gone', keyFound: false })) === 'unlocked (level 12)', 'a key that names nothing leaves it unlocked');
  t.ok((await lockRow({ lock: 30, key: 'key_a', keyFound: true })) === 'locked (level 30)', 'a positive FLTV with a key: locked, no note');
  t.ok((await lockRow({ lock: 0x7fffffff })) === 'unlocked (level 0)', '0x7fffffff reads as level 0');
  t.ok((await lockRow({ lock: -0x7fffffff })) === 'unlocked (level 2147483647)', 'only the positive one is special');
  const blockedRow = [...(await show(R({}, { tag: 'DOOR', name: '' }, { blocked: true }), null)).querySelectorAll('.orirow')].find((x) => x.querySelector('.k').textContent === 'Blocked');
  t.ok(blockedRow && blockedRow.querySelector('.v').textContent === 'yes (Construction Set only; the game does not read it)', 'Blocked says it is the Construction Set\'s alone');
  Tfh.show({ id: 'x', refData: {}, base: { tag: 'STAT' } }, null);
  t.ok(d.getElementById('tfhPanel').hidden === true, 'nothing to say hides the panel');

  // The dialogue on request.
  await show(full(), null);
  A.dlg = dlg(); A.fail = null; body().querySelector('#tfhDialogue').onclick(); await settle();
  golden('tfh_dialogue', G.sigOf(body().querySelector('#tfhDialogueBox'), L));
  t.ok(body().querySelector('#tfhDialogue').hidden === true, 'the button is gone once it has read');
  await show(full(), null); A.dlg = { topics: [], quests: [] }; body().querySelector('#tfhDialogue').onclick(); await settle();
  golden('tfh_dialogue_none', G.sigOf(body().querySelector('#tfhDialogueBox'), L));
  await show(full(), null); A.fail = 'Wraithguard answered 500: no dialogue'; body().querySelector('#tfhDialogue').onclick(); await settle();
  golden('tfh_dialogue_error', G.sigOf(body().querySelector('#tfhDialogueBox'), L));
  A.fail = null;
  // The loading line.
  Tfh.loading({ id: 'abc' });
  golden('tfh_loading', G.sigOf(d.getElementById('tfhPanel'), L));

  // Every string the engine sends is text.
  const hostileTile = (i, o) => tile(Object.assign({ id: HS(i), name: HS(i + 1), tag: HS(i + 2), icon: HS(i + 3), model: HS(i + 4), count: 2 }, o));
  const hostile = () => R({ id: HS(0), name: HS(1) }, {
    tag: 'NPC_', name: HS(2), script: HS(3), race: HS(4), class: HS(5), faction: HS(6), level: HS(7), ai: [1, 2, 3, 4], capacity: HS(2), flags: [HS(3), HS(4)],
    services: [HS(5), HS(6)], travel: [HS(7), HS(8)], spells: [HS(9), HS(0), HS(1)],
    items: [hostileTile(0), hostileTile(3, { icon: '' }), hostileTile(6, { icon: '', model: '' }), hostileTile(1, { icon: '', list: { chanceNone: 1, flags: [HS(2), HS(3)], entries: [hostileTile(4, { level: 1 }), hostileTile(5, { level: 2, icon: '' })] } })],
  }, { owner: HS(4), ownerName: HS(5), faction: HS(6), rank: 1, ownerGlobal: HS(7), lock: 3, key: HS(8), trap: HS(9), soul: HS(0), charge: HS(1), uses: HS(2), count: HS(3), blocked: true });
  golden('tfh_hostile_plain', G.sigOf(await show(hostile(), { door: { label: HS(4) } }), L));
  H.inert(t, 'full help (plain)', body(), [HS(0), HS(1), HS(2), HS(3), HS(5), HS(6), HS(7)]);
  w.eval('var WgConflicts={ goto(tag,id){ window.__goto=[tag,id]; } };');
  golden('tfh_hostile', G.sigOf(await show(hostile(), { door: { label: HS(4) } }), L));
  H.inert(t, 'full help', body(), [HS(0), HS(1), HS(2), HS(3), HS(5), HS(6), HS(7)]);
  A.dlg = { topics: H.HOSTILE.map((h, i) => ({ kind: i % 5, topic: h.text, lines: i + 1, plugins: [h.text, HS(i + 1)] })), quests: H.HOSTILE.map((h) => h.text) };
  body().querySelector('#tfhDialogue').onclick(); await settle();
  golden('tfh_dialogue_hostile', G.sigOf(body().querySelector('#tfhDialogueBox'), L));
  H.inert(t, 'full help dialogue', body().querySelector('#tfhDialogueBox'), H.HOSTILE.map((h) => h.text));
  await show(hostile(), null); A.dlg = null; A.fail = HS(0); body().querySelector('#tfhDialogue').onclick(); await settle();
  H.inert(t, 'full help dialogue error', body().querySelector('#tfhDialogueBox'), [HS(0)]);
  // The record links hold the id whole.
  const ids = [...body().querySelectorAll('a.orimod[data-rec]')].map((a) => a.dataset.rec);
  t.ok(ids.includes(HS(8)) && ids.includes(HS(4)), 'a record link holds its hostile id whole');
  // The numbers the engine sends are text too (the string code wrote them into the markup as they came).
  const numbers = R({}, { tag: 'NPC_', name: 'N', level: HS(0), ai: [HS(1), HS(2), HS(3), HS(4)], items: [hostileTile(0, { icon: '', model: '', list: { chanceNone: HS(5), entries: [tile({ level: HS(6) })] } })] }, { faction: 'Fighters Guild', rank: HS(7), lock: HS(8), count: HS(9) });
  golden('tfh_hostile_numbers', G.sigOf(await show(numbers, null), L));
  H.inert(t, 'full help numbers', body(), [HS(0), HS(1), HS(2), HS(3), HS(4), HS(5), HS(6), HS(9)]); // a rank and a lock that are not numbers are not drawn
  A.dlg = { topics: [{ kind: 0, topic: 't', lines: HS(0), plugins: [] }], quests: [] };
  body().querySelector('#tfhDialogue').onclick(); await settle();
  H.inert(t, 'full help line counts', body().querySelector('#tfhDialogueBox'), [HS(0)]);
};
