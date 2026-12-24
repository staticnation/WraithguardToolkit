/* The record forms as the Construction Set's dialogs lay them out (cs-ghidra/archive/r24.md 1): an NPC's eight attributes
   and health, magicka and fatigue, race, class and faction as pickers, "Corpses Persist"; a creature's three attacks
   and the "None" movement; the effect rows' column order; a potion's single magnitude; the armor's weight class beside
   the weight. Values go back the way the record has them (a whole list for a list field). */
'use strict';
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const F = (path, value, kind, o) => Object.assign({ path, value, kind: kind || (typeof value === 'number' ? 'int:0:255' : 'str'), editable: true, options: [] }, o);
  const eff = (o) => Object.assign({ magic_effect: 'RestoreHealth', skill: 'None', attribute: 'None', range: 'OnSelf', area: 0, duration: 30, min_magnitude: 5, max_magnitude: 10 }, o);
  const recs = {
    NPC_: [F('id', 'n'), F('name', 'N'), F('race', 'Dark Elf', 'str'), F('class', 'Thief', 'str'), F('faction', 'Fighters Guild', 'str'), F('data.level', 3, 'int:0:65535'),
      F('data.stats.attributes', [40, 41, 42, 43, 44, 45, 46, 47], 'list'), F('data.stats.health', 80, 'int:0:65535'), F('data.stats.magicka', 90, 'int:0:65535'),
      F('data.stats.fatigue', 200, 'int:0:65535'), F('data.gold', 12, 'int:0:4294967295'), F('data.disposition', 50, 'int:0:100'), F('data.reputation', 3, 'int:0:255'), F('flags', 'PERSISTENT', 'flags:ObjectFlags', { options: ['PERSISTENT', 'BLOCKED'] })],
    CREA: [F('id', 'c'), F('data.attack1', [1, 3], 'list'), F('data.attack2', [2, 4], 'list'), F('data.attack3', [3, 5], 'list'),
      F('creature_flags', 'WALKS | SWIMS', 'flags:CreatureFlags', { options: ['WALKS', 'SWIMS', 'FLIES', 'BIPED'] }), F('flags', 'PERSISTENT', 'flags:ObjectFlags', { options: ['PERSISTENT', 'BLOCKED'] })],
    SPEL: [F('id', 's'), F('effects', [eff(), eff({ magic_effect: 'FireDamage', range: 'OnTarget', area: 7, min_magnitude: 1, max_magnitude: 2 })], 'list')],
    ALCH: [F('id', 'p'), F('data.weight', 0.5, 'float'), F('data.value', 25, 'int:0:4294967295'), F('effects', [eff({ attribute: 'Luck' })], 'list')],
    ARMO: [F('id', 'a'), F('data.armor_type', 'Cuirass', 'str', { options: ['Cuirass'] }), F('data.weight', 12, 'float'), F('data.armor_rating', 40), F('data.health', 100), F('data.value', 9)],
  };
  let now = null;
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : (url === 'r' || url === 'set') ? { tag: now, id: 'x', type: 'x', winner: 'M.esm', plugins: ['M.esm'], whole: false, new: false, fields: recs[now] } : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const open = async (tag) => { now = tag; await E.openRecord(tag, 'x', ['M.esm']); await p.wait(20); p.posts.length = 0; };
  const main = () => d.querySelector('#edDlgBody .edFMain');
  const sets = () => p.posts.filter((x) => x[0] === 'set').map((x) => x[1].path + '=' + JSON.stringify(x[1].value));
  const change = async (el, v) => { el.value = v; el.dispatchEvent(new w.Event('change')); await p.wait(30); };
  const labels = (root) => [...root.querySelectorAll('label')].map((l) => l.textContent.trim());

  // ---- NPC
  await open('NPC_');
  const att = [...main().querySelectorAll('[data-fnum="data.stats.attributes"]')];
  t.ok(att.length === 8 && att.map((e) => e.value).join() === '40,41,42,43,44,45,46,47', 'eight attribute boxes with the record\'s values');
  t.ok(['Str', 'Int', 'Wil', 'Agi', 'Spd', 'End', 'Per', 'Luc'].every((n, i) => labels(main()).indexOf(n) >= 0 && (i === 0 || labels(main()).indexOf(n) > labels(main()).indexOf(['Str', 'Int', 'Wil', 'Agi', 'Spd', 'End', 'Per', 'Luc'][i - 1]))), 'labeled Str..Luc in the CS order');
  t.ok(att.every((e) => e.min === '0' && e.max === '255'), 'attributes are 0..255 (CS_RANGES)');
  const hp = ['health', 'magicka', 'fatigue'].map((k) => main().querySelector('[data-path="data.stats.' + k + '"]'));
  t.ok(hp.every((e) => e && e.max === '65535') && hp.map((e) => e.value).join() === '80,90,200', 'health, magicka, fatigue (0..65535)');
  const order = labels(main());
  t.ok(order.indexOf('Luc') < order.indexOf('Health') && order.indexOf('Health') < order.indexOf('Magicka') && order.indexOf('Magicka') < order.indexOf('Fatigue') && order.indexOf('Fatigue') < order.indexOf('Disp.'), 'attributes, then health, magicka, fatigue, then disposition');
  await change(att[3], '99');
  t.ok(sets().length === 1 && sets()[0] === 'data.stats.attributes=[40,41,42,99,44,45,46,47]', 'an attribute sends the whole list: ' + sets());
  p.posts.length = 0;
  await change(main().querySelector('[data-path="data.stats.fatigue"]'), '123');
  t.ok(sets().join() === 'data.stats.fatigue=123', 'fatigue round trip: ' + sets());
  // an attribute past 255 is marked, as the dialog's would be clamped
  const a0 = d.querySelector('#edDlgBody .edFMain [data-fnum]'); a0.value = '300'; a0.dispatchEvent(new w.Event('input'));
  t.ok(a0.classList.contains('bad'), 'an attribute over 255 is marked');
  // pickers
  for (const k of ['race', 'class', 'faction']) {
    const el = main().querySelector('[data-path="' + k + '"]');
    t.ok(el && el.dataset.ids, k + ' offers the load order\'s ids as it is typed (a picker)');
  }
  // gold is not among the main fields (the CS has it in the AI/barter dialog): it is in the AI section
  const gold = main().querySelector('[data-path="data.gold"]');
  t.ok(gold && gold.closest('.edFAi') && gold.closest('fieldset').querySelector('legend').textContent === 'AI data', 'gold sits with the AI data in the AI section, not the main page');
  // label and tip
  const pl = [...main().querySelectorAll('label.edFCheck')].find((l) => /persist/i.test(l.textContent));
  t.ok(pl && pl.textContent.trim() === 'Corpses persist' && /Persistent flag/.test(pl.title) && /corpse|body/i.test(pl.title), 'NPC: "Corpses persist" with a tooltip saying what the flag is');
  t.ok(pl.querySelector('input').checked, 'and it is the PERSISTENT flag');
  p.posts.length = 0;
  pl.querySelector('input').checked = false; pl.querySelector('input').dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().join() === 'flags=""', 'unticking writes the flags without PERSISTENT: ' + sets());

  // ---- Creature
  await open('CREA');
  const at = (k, i) => main().querySelector('[data-fnum="data.attack' + k + '"][data-fi="' + i + '"]');
  t.ok(['1', '2', '3'].every((k) => at(k, 0) && at(k, 1)) && at(2, 1).value === '4' && at(3, 0).value === '3', 'Attack 1-3 minimum and maximum boxes');
  t.ok(labels(main()).includes('Corpses persist'), 'Creature: Corpses persist');
  await change(at(2, 0), '6');
  t.ok(sets().join() === 'data.attack2=[6,4]', 'an attack sends [min, max]: ' + sets());
  const none = main().querySelector('[data-fnone="creature_flags"]');
  t.ok(none && !none.checked, 'None is not ticked while a movement is');
  none.checked = true; none.dispatchEvent(new w.Event('change')); await p.wait(30);
  t.ok(sets().includes('creature_flags=""'), 'ticking None clears Flies, Walks, Swims and Biped: ' + sets());

  // ---- Spell: Range, Attribute/Skill, Effect, Area, Duration, Min, Max
  await open('SPEL');
  const heads = (root) => [...root.querySelectorAll('.edFEff th')].map((h) => h.textContent).filter(Boolean);
  t.ok(heads(main()).join() === 'Range,Attribute/Skill,Effect,Area,Duration,Min,Max', 'spell columns: ' + heads(main()));
  const row0 = [...main().querySelectorAll('.edFEff tbody tr')][0];
  t.ok([...row0.querySelectorAll('[data-k]')].map((e) => e.dataset.k).join() === 'range,attribute,skill,magic_effect,area,duration,min_magnitude,max_magnitude', 'cells in the CS order');
  await change(row0.querySelector('[data-k="area"]'), '12');
  t.ok(sets().length === 1 && JSON.parse(sets()[0].slice('effects='.length))[0].area === 12 && JSON.parse(sets()[0].slice('effects='.length))[1].area === 7, 'an effect field sends the whole list: ' + sets());
  p.posts.length = 0;
  await change(row0.querySelector('[data-k="range"]'), 'OnTouch');
  t.ok(/"range":"OnTouch"/.test(sets()[0]), 'range is a choice');

  // ---- Alchemy: effect, attribute/skill, duration, one magnitude; the value after the effects
  await open('ALCH');
  t.ok(heads(main()).join() === 'Effect,Attribute/Skill,Duration,Magnitude', 'potion columns: ' + heads(main()));
  const arow = main().querySelector('.edFEff tbody tr');
  t.ok(!arow.querySelector('[data-k="range"],[data-k="area"],[data-k="max_magnitude"]'), 'no range, area or maximum on a potion row');
  await change(arow.querySelector('[data-k="min_magnitude"]'), '8');
  const sent = JSON.parse(sets()[0].slice('effects='.length))[0];
  t.ok(sent.min_magnitude === 8 && sent.max_magnitude === 8, 'one magnitude is both ends: ' + sets());
  const kids = [...main().children].map((c) => c.textContent);
  const iFx = [...main().children].findIndex((c) => c.querySelector && c.querySelector('.edFEff'));
  const iVal = [...main().children].findIndex((c) => c.querySelector && c.querySelector('[data-path="data.value"]'));
  t.ok(iFx >= 0 && iVal > iFx && labels(main()).includes('Potion value'), 'Potion value comes after the effects');
  t.ok(kids.length > 0, 'form drawn');

  // ---- Armor: the weight class beside the weight
  await open('ARMO');
  const g = main().querySelector('[data-path="data.weight"]').closest('.edFCols');
  const cells = [...g.children];
  t.ok(cells[0].querySelector('[data-path="data.weight"]') && cells[1].querySelector('#edFArmorClass'), 'Weight class is the cell after Weight');
};
