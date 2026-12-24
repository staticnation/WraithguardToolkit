/* The record forms' AI section (NPC and creature), biped grid (armor and clothing), Head and Hair pickers, Dialogue
   button and Animation field (src/53_wg_record_forms.js; cs-ghidra/archive/r24.md 1b). The records are the JSON the engine has
   (tes3conv's schema from the tes3 crate; editcore/tests/actor_shapes.rs holds the crate to these shapes): packages
   are `{type, ...}` entries, services one `A | B` flags string, a biped row `{biped_object_type, male_bodypart,
   female_bodypart}`. The stand-in engine applies each `editSet` to its record, so what a box sends is what the next
   drawing shows. */
'use strict';
const { page, EDITOR } = require('./harness');
const H = require('../golden/hostile');

module.exports = async (t) => {
  const F = (path, value, kind, o) => Object.assign({ path, value, kind: kind || (typeof value === 'number' ? 'int:0:255' : 'str'), editable: true, options: [] }, o);
  const SERVICES = ['BARTERS_WEAPONS', 'BARTERS_ARMOR', 'BARTERS_CLOTHING', 'BARTERS_BOOKS', 'BARTERS_INGREDIENTS', 'BARTERS_LOCKPICKS', 'BARTERS_PROBES', 'BARTERS_LIGHTS',
    'BARTERS_APPARATUS', 'BARTERS_REPAIR_ITEMS', 'BARTERS_MISC_ITEMS', 'OFFERS_SPELLS', 'BARTERS_ENCHANTED_ITEMS', 'BARTERS_ALCHEMY', 'OFFERS_TRAINING', 'OFFERS_SPELLMAKING',
    'OFFERS_ENCHANTING', 'OFFERS_REPAIRS'];
  const SHOWN = ['BARTERS_WEAPONS', 'BARTERS_ARMOR', 'BARTERS_CLOTHING', 'BARTERS_BOOKS', 'BARTERS_INGREDIENTS', 'BARTERS_LOCKPICKS', 'BARTERS_PROBES', 'BARTERS_LIGHTS',
    'BARTERS_APPARATUS', 'BARTERS_REPAIR_ITEMS', 'BARTERS_MISC_ITEMS', 'BARTERS_ENCHANTED_ITEMS', 'BARTERS_ALCHEMY', 'OFFERS_SPELLS', 'OFFERS_TRAINING', 'OFFERS_SPELLMAKING',
    'OFFERS_ENCHANTING', 'OFFERS_REPAIRS'];
  const wander = () => ({ type: 'Wander', distance: 512, duration: 5, game_hour: 8, idle2: 60, idle3: 20, idle4: 0, idle5: 0, idle6: 0, idle7: 0, idle8: 0, idle9: 0, reset: 0 });
  const escort = () => ({ type: 'Escort', location: [1, 2.5, 3], duration: 2, target: 'fargoth', reset: 1, cell: 'Balmora' });
  const travel = () => ({ type: 'Travel', location: [4, 5, 6], reset: 0 });
  const activate = () => ({ type: 'Activate', target: 'door_1', reset: 0 });
  const actor = (tag) => [F('id', 'who'), F('name', 'Who'), F('race', 'Dark Elf'), F('class', 'Thief'), F('faction', ''), F('data.level', 3, 'int:0:65535'), F('data.gold', 12, 'int:0:4294967295'),
    F('mesh', ''), F('head', 'head_dm_1'), F('hair', 'hair_dm_1'),
    F(tag === 'NPC_' ? 'npc_flags' : 'creature_flags', '', 'flags:' + (tag === 'NPC_' ? 'NpcFlags' : 'CreatureFlags'), { options: ['FEMALE', 'ESSENTIAL'] }),
    F('ai_data.hello', 30, 'int:-32768:32767'), F('ai_data.fight', 40, 'int:-128:127'), F('ai_data.flee', 50, 'int:-128:127'), F('ai_data.alarm', 60, 'int:-128:127'),
    F('ai_data.services', 'BARTERS_WEAPONS | OFFERS_TRAINING', 'flags:ServiceFlags', { options: SERVICES }),
    F('ai_packages', [wander(), escort(), travel(), activate()], 'list'),
    F('travel_destinations', [{ translation: [7, 8, 9], rotation: [0, 0, 1.5], cell: 'Seyda Neen' }, { translation: [1, 2, 3], rotation: [0, 0, 0], cell: '' }], 'list'),
    F('flags', '', 'flags:ObjectFlags', { options: ['PERSISTENT', 'BLOCKED'] })];
  const garment = (tag) => [F('id', 'g'), F('name', 'G'), F(tag === 'ARMO' ? 'data.armor_type' : 'data.clothing_type', 'Cuirass', 'str', { options: ['Cuirass'] }),
    F('biped_objects', [{ biped_object_type: 'Chest', male_bodypart: 'a_iron_cuirass', female_bodypart: 'a_iron_cuirass_f' }, { biped_object_type: 'LeftWrist', male_bodypart: 'a_iron_bracer_l', female_bodypart: '' }], 'list'),
    F('flags', '', 'flags:ObjectFlags', { options: ['PERSISTENT', 'BLOCKED'] })];
  let recs = {};
  const reset = () => { recs = { NPC_: actor('NPC_'), CREA: actor('CREA'), ARMO: garment('ARMO'), CLOT: garment('CLOT') }; };
  reset();
  // BODY: id, type, race, part, female
  let BODIES = [
    ['head_dm_1', 'Skin', 'Dark Elf', 'Head', false], ['head_dm_2', 'Skin', 'Dark Elf', 'Head', false], ['head_df_1', 'Skin', 'Dark Elf', 'Head', true], ['head_nm_1', 'Skin', 'Nord', 'Head', false],
    ['hair_dm_1', 'Skin', 'Dark Elf', 'Hair', false], ['hair_df_1', 'Skin', 'Dark Elf', 'Hair', true], ['hair_nf_1', 'Skin', 'Nord', 'Hair', true], ['skin_chest_dm', 'Skin', 'Dark Elf', 'Chest', false],
    ['a_iron_cuirass', 'Armor', '', 'Chest', false], ['a_iron_cuirass_f', 'Armor', '', 'Chest', true], ['a_iron_bracer_l', 'Armor', '', 'Wrist', false],
    ['c_robe_chest', 'Clothing', '', 'Chest', false], ['c_robe_chest_f', 'Clothing', '', 'Chest', true],
  ];
  const columns = () => ({
    columns: ['Type', 'Race', 'Part', 'Female', 'Playable', 'Persists', 'Blocked'].map((label) => ({ label, kind: 'text', title: '', path: null })),
    rows: Object.fromEntries(BODIES.map(([id, type, race, part, female]) => [id.toLowerCase(), [type, race, part, female ? 'yes' : 'no', 'yes', 'no', 'no']])),
  });
  let now = 'NPC_';
  const p = page({
    modules: [...EDITOR, 'src/52_wg_dialogue_views.js'],
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set', editColumns: 'cols', editDialoguePlay: 'play', editTopics: 'topics', editUses: 'uses' },
    engine: (c, a) => c === 'editor_tags' ? [['NPC_', 1]]
      : c === 'editor_records' ? { plugins: ['M.esm'], rows: a && a.tag === 'BODY' ? BODIES.map(([id]) => [id, '', '', [0], 0]) : a && a.tag === 'NPC_' ? [['who', 'Who', '', [0], 0]] : [] } : {},
    answer: (url, b) => {
      const rec = () => ({ tag: now, id: 'who', type: 'x', winner: 'M.esm', plugins: ['M.esm'], whole: false, new: false, fields: recs[now] });
      if (url === 'pend') return [];
      if (url === 'r') return rec();
      if (url === 'set') { const f = recs[now].find((x) => x.path === b.path); if (f) f.value = b.value; return rec(); }
      if (url === 'cols') return columns();
      if (url === 'topics') return [{ id: 'Greeting 0', type: 'Greeting', plugins: ['M.esm'] }];
      if (url === 'uses') return { tag: b.tag, id: b.id, uses: [], live: [], cells: [] };
      if (url === 'play') return { speaker: { id: b.speaker, name: 'Who' }, topics: ['latest rumors', 'Caius Cosades'], line: null };
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor, WF = w.WgForms;
  w.localStorage.clear();
  await E.enter();
  const open = async (tag) => { now = tag; await E.openRecord(tag, 'who', ['M.esm']); await p.wait(20); p.posts.length = 0; };
  const main = () => d.querySelector('#edDlgBody .edFMain');
  const sets = () => p.posts.filter((x) => x[0] === 'set').map((x) => x[1]);
  const lastSet = () => sets().pop();
  const change = async (el, v) => {
    if (el.type === 'checkbox') el.checked = v; else el.value = v;
    el.dispatchEvent(new w.Event('change')); await p.wait(40);
  };
  const click = async (el) => { el.dispatchEvent(new w.Event('click')); await p.wait(40); };
  const q = (s) => main().querySelector(s), qa = (s) => [...main().querySelectorAll(s)];
  const pkg = (r, k, i) => q('[data-fpkg="ai_packages"][data-r="' + r + '"][data-k="' + k + '"]' + (i != null ? '[data-i="' + i + '"]' : ''));
  const offered = async (el) => {
    el.dispatchEvent(new w.Event('focus')); await p.wait(60);
    return el._offer ? [...el._offer.querySelectorAll('option')].map((o) => o.value) : null;
  };

  // ---- the AI section: numbers, services, packages, destinations ------------------------------------------------------
  await open('NPC_');
  const ai = q('details.edFAi');
  t.ok(ai && ai.open && ai.querySelector('summary').textContent === 'AI', 'NPC: an AI section, open');
  t.ok(!qa('legend').some((l) => l.textContent === 'AI and barter'), 'the old "AI and barter" group is gone');
  for (const k of ['ai_data.fight', 'ai_data.flee', 'ai_data.alarm', 'ai_data.hello', 'data.gold']) t.ok(ai.querySelector('[data-path="' + k + '"]'), k + ' is in the AI section');
  t.ok(ai.querySelector('[data-path="ai_data.fight"]').max === '100' && ai.querySelector('[data-path="ai_data.hello"]').max === '65535', 'fight 0..100, hello 0..65535 (CS_RANGES)');
  const svc = [...ai.querySelectorAll('[data-fflag="ai_data.services"]')];
  t.ok(svc.length === 18 && svc.map((c) => c.dataset.name).join() === SHOWN.join(), 'eighteen service and barter boxes, the AI Data dialog\'s order');
  t.ok(svc.filter((c) => c.checked).map((c) => c.dataset.name).join() === 'BARTERS_WEAPONS,OFFERS_TRAINING', 'ticked as the record has them');
  t.ok([...ai.querySelectorAll('.edFSvc > .from')].map((x) => x.textContent).join() === 'Barter,Services', 'under Barter and Services');
  await change(svc[0], false);
  t.ok(lastSet() && lastSet().path === 'ai_data.services' && lastSet().value === 'OFFERS_TRAINING', 'unticking Weapons: ' + JSON.stringify(lastSet()));
  await change(q('[data-fflag="ai_data.services"][data-name="OFFERS_SPELLS"]'), true);
  t.ok(lastSet().value === 'OFFERS_TRAINING | OFFERS_SPELLS', 'ticking Spells: ' + lastSet().value);
  await change(q('[data-fflag="ai_data.services"][data-name="OFFERS_SPELLS"]'), false);
  await change(q('[data-fflag="ai_data.services"][data-name="OFFERS_TRAINING"]'), false);
  t.ok(lastSet().value === '', 'nothing ticked: an empty flags string');
  reset();

  await open('NPC_');
  // packages as rows, in the record's order
  const rows = qa('.edFPkg');
  t.ok(rows.map((r) => r.dataset.type).join() === 'Wander,Escort,Travel,Activate', 'a row per package, in order: ' + rows.map((r) => r.dataset.type));
  const keysOf = (r) => [...r.querySelectorAll('[data-k]')].map((e) => e.dataset.k + (e.dataset.i != null ? e.dataset.i : '')).join();
  t.ok(keysOf(rows[0]) === 'distance,duration,game_hour,idle2,idle3,idle4,idle5,idle6,idle7,idle8,idle9,reset', 'Wander: distance, duration, time of day, the eight idles, reset: ' + keysOf(rows[0]));
  t.ok(keysOf(rows[1]) === 'target,duration,location0,location1,location2,cell,reset', 'Escort: ' + keysOf(rows[1]));
  t.ok(keysOf(rows[2]) === 'location0,location1,location2,reset', 'Travel: ' + keysOf(rows[2]));
  t.ok(keysOf(rows[3]) === 'target,reset', 'Activate: ' + keysOf(rows[3]));
  t.ok(rows[0].textContent.includes('Time of day') && rows[0].textContent.includes('Idle 9') && rows[1].textContent.includes('Target') && rows[1].textContent.includes('Cell'), 'labeled');
  // the CS's limits, marked
  const lim = (r, k) => pkg(r, k);
  t.ok(lim(0, 'duration').max === '24' && lim(0, 'game_hour').max === '23' && lim(0, 'idle2').max === '100' && lim(0, 'idle9').max === '100' && lim(1, 'duration').max === '24', 'duration 0..24, time of day 0..23, idles 0..100');
  lim(0, 'duration').value = '25'; lim(0, 'duration').dispatchEvent(new w.Event('input'));
  t.ok(lim(0, 'duration').classList.contains('bad') && /Out of range/.test(lim(0, 'duration').title), 'duration 25 is marked');
  lim(0, 'game_hour').value = '24'; lim(0, 'game_hour').dispatchEvent(new w.Event('input'));
  t.ok(lim(0, 'game_hour').classList.contains('bad'), 'time of day 24 is marked');
  // edits send the whole list
  p.posts.length = 0;
  await change(lim(0, 'distance'), '700');
  let s = lastSet();
  t.ok(s.path === 'ai_packages' && s.value.length === 4 && s.value[0].distance === 700 && s.value[0].duration === 5 && JSON.stringify(s.value[1]) === JSON.stringify(escort()), 'a Wander distance sends the whole list: ' + JSON.stringify(s.value[0]));
  await change(pkg(1, 'location', 1), '-9.5');
  s = lastSet();
  t.ok(JSON.stringify(s.value[1].location) === '[1,-9.5,3]' && s.value[1].target === 'fargoth', 'a position box writes its place in [x, y, z]: ' + JSON.stringify(s.value[1].location));
  await change(pkg(1, 'target', null), 'ra_vivec');
  t.ok(lastSet().value[1].target === 'ra_vivec', 'a target');
  await change(pkg(1, 'cell', null), 'Vivec, Temple');
  t.ok(lastSet().value[1].cell === 'Vivec, Temple', 'a cell');
  await change(pkg(0, 'reset', null), true);
  t.ok(lastSet().value[0].reset === 1, 'Reset writes 1');
  await change(pkg(1, 'reset', null), false);
  t.ok(lastSet().value[1].reset === 0, 'and 0');
  await change(pkg(3, 'target', null), 'door_2');
  t.ok(lastSet().value[3].target === 'door_2' && lastSet().value[3].type === 'Activate', 'an Activate target');
  // reorder, remove
  t.ok(q('[data-fpkg-up][data-r="0"]').disabled && !q('[data-fpkg-up][data-r="1"]').disabled && q('[data-fpkg-down][data-r="3"]').disabled && !q('[data-fpkg-down][data-r="0"]').disabled, 'up is off on the first row, down on the last');
  await click(q('[data-fpkg-down][data-r="0"]'));
  t.ok(lastSet().value.map((x) => x.type).join() === 'Escort,Wander,Travel,Activate', 'down: ' + lastSet().value.map((x) => x.type));
  await click(q('[data-fpkg-up][data-r="2"]'));
  t.ok(lastSet().value.map((x) => x.type).join() === 'Escort,Travel,Wander,Activate', 'up: ' + lastSet().value.map((x) => x.type));
  await click(q('[data-fpkg-del][data-r="1"]'));
  t.ok(lastSet().value.map((x) => x.type).join() === 'Escort,Wander,Activate', 'remove: ' + lastSet().value.map((x) => x.type));
  // add, one of each kind: the record's own keys
  const KEYS = {
    Wander: 'distance,duration,game_hour,idle2,idle3,idle4,idle5,idle6,idle7,idle8,idle9,reset,type',
    Travel: 'location,reset,type', Escort: 'cell,duration,location,reset,target,type', Follow: 'cell,duration,location,reset,target,type', Activate: 'reset,target,type',
  };
  t.ok([...q('[data-fpkg-type]').options].map((o) => o.value).join() === 'Wander,Travel,Escort,Follow,Activate', 'the kinds to add');
  for (const kind of Object.keys(KEYS)) {
    reset(); await open('NPC_');
    q('[data-fpkg-type]').value = kind;
    await click(q('[data-fpkg-add]'));
    const added = lastSet().value[4];
    t.ok(lastSet().value.length === 5 && added.type === kind && Object.keys(added).sort().join() === KEYS[kind], 'Add ' + kind + ': ' + JSON.stringify(added));
  }
  // an NPC with no packages at all still adds one
  reset(); recs.NPC_.find((f) => f.path === 'ai_packages').value = []; await open('NPC_');
  t.ok(/none/.test(q('.edFPkgs').textContent) && !q('.edFPkg'), 'no packages: said so');
  await click(q('[data-fpkg-add]'));
  t.ok(lastSet().value.length === 1 && lastSet().value[0].type === 'Wander', 'and one is added');

  // travel destinations
  reset(); await open('NPC_');
  const dest = (r, k, i) => q('[data-fdest="travel_destinations"][data-r="' + r + '"][data-k="' + k + '"]' + (i != null ? '[data-i="' + i + '"]' : ''));
  t.ok(qa('.edFDest tbody tr').length === 2 && dest(0, 'translation', 2).value === '9' && dest(0, 'cell', null).value === 'Seyda Neen', 'a row a destination: position and cell');
  await change(dest(0, 'translation', 0), '70.5');
  t.ok(JSON.stringify(lastSet().value[0].translation) === '[70.5,8,9]' && JSON.stringify(lastSet().value[0].rotation) === '[0,0,1.5]', 'a position box; the rotation is kept: ' + JSON.stringify(lastSet().value[0]));
  await change(dest(1, 'cell', null), 'Balmora');
  t.ok(lastSet().path === 'travel_destinations' && lastSet().value[1].cell === 'Balmora', 'a cell');
  await click(q('[data-fdest-add]'));
  t.ok(lastSet().value.length === 3 && JSON.stringify(lastSet().value[2]) === '{"translation":[0,0,0],"rotation":[0,0,0],"cell":""}', 'Add');
  await click(q('[data-fdest-del][data-r="0"]'));
  t.ok(lastSet().value.length === 2 && lastSet().value[0].cell === 'Balmora' && lastSet().value[1].cell === '', 'remove');

  // a creature has the same section; hello 0..255 there (CS_RANGES CREA)
  reset(); await open('CREA');
  t.ok(q('details.edFAi') && qa('.edFPkg').length === 4 && qa('[data-fflag="ai_data.services"]').length === 18 && q('[data-path="ai_data.hello"]').max === '255', 'a creature has the AI section too');
  await change(pkg(0, 'distance', null), '9');
  t.ok(lastSet().path === 'ai_packages' && lastSet().value[0].distance === 9, 'and edits it');
  // the pickers of a target: actors, then any object; a cell: the Editor's cells
  E.cells = [{ kind: 'ext', x: 0, y: 0, name: 'Balmora' }, { kind: 'int', name: 'Vivec, Temple' }];
  t.ok((await offered(pkg(1, 'cell', null))).join() === 'Balmora,Vivec, Temple', 'a cell box offers the cells');
  t.ok(pkg(1, 'target', null).dataset.fkind === 'actor' && pkg(3, 'target', null).dataset.fkind === 'object', 'an Escort target is an actor, an Activate target any object');
  // read-only: no controls
  reset(); recs.NPC_.forEach((f) => { f.editable = false; }); await open('NPC_');
  t.ok(!q('[data-fpkg-add]') && !q('[data-fpkg-del]') && !q('[data-fdest-add]') && qa('[data-fpkg]').every((e) => e.disabled) && qa('[data-fflag="ai_data.services"]').every((e) => e.disabled), 'read-only: no Add or remove, every box off');
  reset();

  // ---- the biped grid --------------------------------------------------------------------------------------------------
  await open('ARMO');
  t.ok(q('.edFBiped') && !qa('legend').some((l) => /^Biped object, male and female armor/.test(l.textContent) && l.closest('.edFBiped') === null), 'armor: the biped grid');
  const heads = qa('.edFBip th').map((h) => h.textContent).filter(Boolean);
  t.ok(heads.join() === 'Biped object,Male armor,Female armor', 'columns: ' + heads);
  const brow = qa('.edFBip tbody tr');
  const bip = (r, k) => q('[data-fbip="biped_objects"][data-r="' + r + '"][data-k="' + k + '"]');
  t.ok(brow.length === 2 && bip(0, 'biped_object_type').value === 'Chest' && bip(1, 'biped_object_type').value === 'LeftWrist' && bip(0, 'male_bodypart').value === 'a_iron_cuirass' && bip(0, 'female_bodypart').value === 'a_iron_cuirass_f', 'a row a slot, with its male and female part');
  t.ok([...bip(0, 'biped_object_type').options].length === 27 && bip(0, 'biped_object_type').options[0].value === 'Head' && bip(0, 'biped_object_type').options[26].value === 'Tail' && /Left wrist/.test(bip(1, 'biped_object_type').selectedOptions[0].textContent), 'the 27 slots, in the game\'s order, by their CS names');
  await change(bip(0, 'biped_object_type'), 'Groin');
  t.ok(lastSet().path === 'biped_objects' && lastSet().value[0].biped_object_type === 'Groin' && lastSet().value[0].male_bodypart === 'a_iron_cuirass' && lastSet().value.length === 2, 'a slot: the whole list goes: ' + JSON.stringify(lastSet().value[0]));
  await change(bip(1, 'male_bodypart'), 'a_iron_bracer_r');
  t.ok(lastSet().value[1].male_bodypart === 'a_iron_bracer_r' && lastSet().value[1].female_bodypart === '', 'a male part');
  await change(bip(1, 'female_bodypart'), 'some_part_not_listed');
  t.ok(lastSet().value[1].female_bodypart === 'some_part_not_listed', 'a part not in the list can be typed');
  await click(q('[data-fbip-add]'));
  t.ok(lastSet().value.length === 3 && JSON.stringify(lastSet().value[2]) === '{"biped_object_type":"Head","male_bodypart":"","female_bodypart":""}', 'Add: the first slot not used: ' + JSON.stringify(lastSet().value[2]));
  await click(q('[data-fbip-del][data-r="0"]'));
  t.ok(lastSet().value.length === 2 && lastSet().value[0].biped_object_type === 'LeftWrist' && lastSet().value[1].biped_object_type === 'Head', 'remove');
  // the CS's seven rows
  reset(); recs.ARMO.find((f) => f.path === 'biped_objects').value = Array.from({ length: 7 }, (_, i) => ({ biped_object_type: WF.BIPED_SLOTS[i][0], male_bodypart: '', female_bodypart: '' }));
  await open('ARMO');
  t.ok(q('[data-fbip-add]').disabled && /7 rows/.test(q('[data-fbip-add]').title), 'seven rows: Add is off');
  recs.ARMO.find((f) => f.path === 'biped_objects').value.push({ biped_object_type: 'Tail', male_bodypart: '', female_bodypart: '' });
  await open('ARMO');
  t.ok(qa('.edFBip tbody tr').length === 8, 'a record with more is shown whole');
  reset(); await open('ARMO');
  // the pickers: BODY records of the garment's kind only
  const armorParts = await offered(bip(0, 'male_bodypart'));
  t.ok(armorParts.join() === 'a_iron_bracer_l,a_iron_cuirass,a_iron_cuirass_f', 'armor offers the Armor BODY records only: ' + armorParts);
  t.ok((await offered(bip(1, 'female_bodypart'))).join() === armorParts.join(), 'the female box too');
  await open('CLOT');
  t.ok(q('.edFBiped') && qa('.edFBip th').map((h) => h.textContent).filter(Boolean).join() === 'Biped object,Male clothing,Female clothing', 'clothing: the grid with its own heads');
  t.ok((await offered(bip(0, 'male_bodypart'))).join() === 'c_robe_chest,c_robe_chest_f', 'clothing offers the Clothing BODY records only');
  await click(q('[data-fbip-add]'));
  t.ok(lastSet().path === 'biped_objects' && lastSet().value.length === 3, 'Add on clothing');

  // ---- Head and Hair pickers ----------------------------------------------------------------------------------------------
  reset(); await open('NPC_');
  const head = () => q('[data-path="head"]'), hair = () => q('[data-path="hair"]');
  t.ok((await offered(head())).join() === 'head_dm_1,head_dm_2', 'Dark Elf, male: his heads only: ' + (head()._offer && [...head()._offer.options].map((o) => o.value)));
  t.ok((await offered(hair())).join() === 'hair_dm_1', 'and his hair');
  recs.NPC_.find((f) => f.path === 'npc_flags').value = 'FEMALE'; await open('NPC_');
  t.ok((await offered(head())).join() === 'head_df_1' && (await offered(hair())).join() === 'hair_df_1', 'the Female flag: the women\'s');
  // the boxes as they are now, before the change is sent
  const race = q('[data-path="race"]'); race.value = 'nord';
  t.ok((await offered(head())).join() === '' && (await offered(hair())).join() === 'hair_nf_1', 'race as typed (any case): Nord women: no head here, one hair');
  const fem = q('[data-fflag="npc_flags"][data-name="FEMALE"]'); fem.checked = false;
  t.ok((await offered(head())).join() === 'head_nm_1', 'the Female box as it is now: Nord men');
  race.value = '';
  t.ok((await offered(head())).join() === 'head_dm_1,head_dm_2,head_nm_1', 'no race: every race\'s');
  t.ok(!(await offered(head())).includes('skin_chest_dm') && !(await offered(hair())).includes('head_dm_1'), 'never another part');
  // free typing
  reset(); await open('NPC_');
  await change(head(), 'b_n_my_custom_head');
  t.ok(lastSet().path === 'head' && lastSet().value === 'b_n_my_custom_head', 'an id not in the list is sent as typed');
  await change(hair(), '');
  t.ok(lastSet().path === 'hair' && lastSet().value === '', 'and an empty one');
  // the rule on its own
  const parts = [{ id: 'a', known: true, type: 'Skin', race: 'Imperial', part: 'Head', female: false }, { id: 'b', known: true, type: 'Skin', race: 'imperial', part: 'head', female: true },
    { id: 'c', known: true, type: 'Armor', race: '', part: 'Chest', female: false }, { id: 'd', known: false, type: '', race: '', part: '', female: false }];
  t.ok(WF.bodyChoices(parts, { part: 'Head', race: 'Imperial', female: false }).join() === 'a', 'bodyChoices: part, race, sex');
  t.ok(WF.bodyChoices(parts, { part: 'Head', race: 'IMPERIAL', female: null }).join() === 'a,b', 'either sex, race without case');
  t.ok(WF.bodyChoices(parts, { kind: 'Armor' }).join() === 'c', 'a kind');
  t.ok(WF.bodyChoices(parts.map((x) => Object.assign({}, x, { known: false })), { kind: 'Armor' }).join() === 'a,b,c,d', 'with no BODY columns every id is offered');

  // ---- the Dialogue button -------------------------------------------------------------------------------------------------
  reset(); await open('NPC_');
  const btn = q('[data-fdialogue]');
  t.ok(btn && btn.textContent === 'Dialogue' && btn.dataset.fdialogue === 'who' && btn.dataset.ftag === 'NPC_', 'NPC: a Dialogue button');
  await click(btn); await p.wait(120);
  const play = p.posts.filter((x) => x[0] === 'play').pop(), uses = p.posts.filter((x) => x[0] === 'uses').pop();
  const dial = d.querySelector('#edDial');
  t.ok(dial && !dial.hidden, 'the Dialogue window opens');
  t.ok(w.WgDial.view === 'play' && dial.querySelector('#edPSpeaker').value === 'who', 'on the In game tab, talking to this actor');
  t.ok(uses && uses[1].tag === 'NPC_' && uses[1].id === 'who' && play && play[1].speaker === 'who', 'where they are placed, and their greeting asked for: ' + JSON.stringify([uses, play]));
  t.ok([...dial.querySelectorAll('#edPTopics [data-ptopic]')].map((a) => a.textContent).join() === 'latest rumors,Caius Cosades', 'the topics they answer are listed');
  t.ok(dial.querySelector('#edPCellFrom').value === 'npc', 'the cell is where they are placed');
  dial.hidden = true;
  reset(); await open('CREA');
  t.ok(q('[data-fdialogue]') && q('[data-fdialogue]').dataset.ftag === 'CREA', 'a creature has one too');
  p.posts.length = 0;
  await click(q('[data-fdialogue]')); await p.wait(120);
  t.ok(p.posts.some((x) => x[0] === 'uses' && x[1].tag === 'CREA') && p.posts.some((x) => x[0] === 'play' && x[1].speaker === 'who'), 'for a creature: its own tag');
  dial.hidden = true;
  t.ok(!(await (async () => { await open('ARMO'); return q('[data-fdialogue]'); })()), 'armor has none');

  // ---- the Animation field --------------------------------------------------------------------------------------------------
  for (const tag of ['NPC_', 'CREA']) {
    reset(); await open(tag);
    const m = d.querySelector('#edDlgBody .edFArt [data-path="mesh"]');
    t.ok(m && m.closest('.edFRow').querySelector('label').textContent === 'Animation file' && d.querySelector('#edFMesh').title === 'The animation file, turning', tag + ': the animation file field, beside its turning picture');
    await change(m, 'x\\base_anim_custom.nif');
    t.ok(lastSet().path === 'mesh' && lastSet().value === 'x\\base_anim_custom.nif', tag + ': it writes mesh');
  }
  reset(); recs.ARMO.push(F('mesh', 'a\\iron.nif'));
  await open('ARMO');
  t.ok(d.querySelector('#edDlgBody .edFArt .edFRow label').textContent === 'Art file', 'armor still has an art file');

  // ---- the ten hostile strings through every new text field ------------------------------------------------------------------
  const hostile = H.HOSTILE.map((x) => x.text);
  const textFields = {
    NPC_: [['[data-fpkg="ai_packages"][data-k="target"]', 0], ['[data-fpkg="ai_packages"][data-k="cell"]', 0], ['[data-fpkg="ai_packages"][data-k="target"]', 1],
      ['[data-fdest="travel_destinations"][data-k="cell"]', 0], ['[data-path="head"]', 0], ['[data-path="hair"]', 0], ['.edFArt [data-path="mesh"]', 0]],
    CREA: [['[data-fpkg="ai_packages"][data-k="target"]', 0], ['[data-fdest="travel_destinations"][data-k="cell"]', 1], ['.edFArt [data-path="mesh"]', 0]],
    ARMO: [['[data-fbip][data-k="male_bodypart"]', 0], ['[data-fbip][data-k="female_bodypart"]', 1]],
    CLOT: [['[data-fbip][data-k="male_bodypart"]', 1], ['[data-fbip][data-k="female_bodypart"]', 0]],
  };
  for (const tag of Object.keys(textFields)) {
    for (const [sel, nth] of textFields[tag]) {
      for (const h of hostile) {
        reset(); if (tag === 'ARMO') recs.ARMO.push(F('mesh', 'a.nif'));
        await open(tag);
        const el = [...d.querySelectorAll('#edDlgBody ' + sel)][nth];
        if (!el) { t.fail(tag + ' ' + sel + ' #' + nth + ': no such box'); continue; }
        await change(el, h);
        const sent = lastSet(), got = el.value; // a one-line box holds what it can (no newline)
        const want = /^\[data-f(pkg|dest|bip)/.test(sel) ? null : got;
        t.ok(sent && typeof sent.path === 'string', tag + ' ' + sel + ' ' + JSON.stringify(h) + ': a change was sent');
        const flat = JSON.stringify(sent && sent.value);
        t.ok(flat && flat.includes(JSON.stringify(got).slice(1, -1)), tag + ' ' + sel + ' ' + JSON.stringify(h) + ': sent whole: ' + flat);
        void want;
        // what the next drawing shows (the stand-in applied it): text only
        H.inert(t, tag + ' ' + sel + ' ' + JSON.stringify(h), d.querySelector('#edDlgBody'), []);
        const again = [...d.querySelectorAll('#edDlgBody ' + sel)][nth];
        t.ok(again && again.value === got, tag + ' ' + sel + ' ' + JSON.stringify(h) + ': read back whole');
      }
    }
  }
  // hostile strings in the records themselves: ids offered, package kinds, targets, cells, slots, parts
  BODIES = hostile.map((h, i) => [h, i % 2 ? 'Skin' : 'Armor', h, i % 3 ? 'Head' : 'Hair', false]).concat([['head_dm_1', 'Skin', 'Dark Elf', 'Head', false]]);
  delete E._ids.BODY; delete E._cols.BODY;
  reset();
  recs.NPC_.find((f) => f.path === 'ai_packages').value = hostile.flatMap((h) => [{ type: h, location: [h, 1, 2], target: h }, Object.assign(escort(), { type: 'Escort', target: h, cell: h }), Object.assign(activate(), { target: h })]);
  recs.NPC_.find((f) => f.path === 'travel_destinations').value = hostile.map((h) => ({ translation: [1, 2, 3], rotation: [0, 0, 0], cell: h }));
  recs.NPC_.find((f) => f.path === 'head').value = hostile[0]; recs.NPC_.find((f) => f.path === 'race').value = hostile[1]; recs.NPC_.find((f) => f.path === 'mesh').value = hostile[2];
  await open('NPC_');
  H.inert(t, 'NPC with hostile AI rows', d.querySelector('#edDlgBody'), []);
  t.ok(qa('.edFPkg').length === 30 && qa('.edFDest tbody tr').length === 10, 'hostile rows drawn: ' + qa('.edFPkg').length);
  const offers = await offered(head());
  t.ok(Array.isArray(offers), 'hostile BODY ids: the head box still offers');
  H.inert(t, 'NPC after the picker offered hostile ids', d.querySelector('#edDlgBody'), []);
  recs.ARMO.find((f) => f.path === 'biped_objects').value = hostile.map((h) => ({ biped_object_type: h, male_bodypart: h, female_bodypart: h }));
  await open('ARMO');
  H.inert(t, 'ARMO with hostile biped rows', d.querySelector('#edDlgBody'), []);
  const hp = await offered(bip(0, 'male_bodypart'));
  t.ok(Array.isArray(hp), 'and the part box offers');
  H.inert(t, 'ARMO after the picker offered hostile ids', d.querySelector('#edDlgBody'), []);
  t.ok(qa('.edFBip tbody tr').length === 10 && bip(0, 'male_bodypart').value === hostile[0], 'hostile biped rows drawn, a part held whole');
};
