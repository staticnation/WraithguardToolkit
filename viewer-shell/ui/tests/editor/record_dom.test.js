/* The record dialog's inputs, forms and frame (src/50_wg_editor_record.js `inputEl`, `listTableEl`, `fieldRowsEl`,
   `drawRecord`; src/53_wg_record_forms.js `WgForms.el`), DOM API slices C1 and C2 (DOM-API-PLAN.md):

   1. the whole dialog, opened for each shape of field and each Construction Set form, kept as golden files
      made on the string-built code (`rec_*`, recorded in C1 and unchanged by C2, which builds the frame
      with nodes too; the string builders and their oracle are gone);
   2. the node builders (`inputEl`, `listTableEl`, `fieldRowsEl`, `WgForms.el`) on their own: every shape,
      every form, queued and read-only fields, list state, ranges, and the leading-newline rule;
   3. what the builders put on the page is text only (hostile ids, names, values, options, cells). */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { v: null };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editSet: 'set', editRevert: 'rev' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'r' ? A.v : {},
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const hostile = H.HOSTILE.map((h) => h.text);
  const body = () => d.getElementById('edDlgBody');
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, name + ': ' + bad); };
  const F = (path, kind, value, o) => Object.assign({ path, kind, value, editable: true, options: [] }, o);
  const REC = (tag, id, fields, o) => Object.assign({ tag, id, type: 'x', winner: 'M.esm', plugins: ['M.esm'], whole: false, new: false, fields }, o);

  // ---- the fields a layout asks for, with values of the shape each part wants ---------------------------
  const NUM = /(^|\.)(weight|value|uses|quality|health|armor_rating|speed|reach|level|rank|disposition|reputation|gold|strength|intelligence|willpower|agility|endurance|personality|luck|magicka|fatigue|soul|combat|magic|stealth|time|radius|cost|max_charge|scale|chance_none|fight|flee|alarm|hello|chop_min|chop_max|slash_min|slash_max|thrust_min|thrust_max|encumbrance)$/;
  const roles = (parts, out) => {
    for (const x of parts) {
      if (typeof x === 'string') out.push([x, 'plain']);
      else if (Array.isArray(x)) out.push([x[0], 'plain']);
      else if (x.flag) out.push([x.flag, x.enum ? 'enum' : 'flag']);
      else if (x.radio) out.push([x.radio, 'flag']);
      else if (x.group !== undefined) roles(x.parts, out);
      else if (x.grid) x.rows.forEach(([, ...ps]) => ps.forEach((q) => out.push([q, 'plain'])));
      else if (x.nums) out.push([x.nums, 'nums']);
      else if (x.pairs) x.rows.forEach(([, q]) => out.push([q, 'pair']));
      else if (x.effects) out.push([x.effects, 'effects']);
      else if (x.none) out.push([x.none, 'flag']);
      else if (x.list) out.push([x.list, 'list']);
      else if (x.text) out.push([x.text, 'text']);
      else if (x.color) out.push([x.color, 'color']);
      else if (x.ai) { x.data.forEach((q) => out.push([q, 'plain'])); out.push([x.services, 'flag'], [x.packages, 'pkgs'], [x.destinations, 'dests']); }
      else if (x.biped) out.push([x.biped, 'biped']);
    }
    return out;
  };
  const PKGS = (h) => [
    { type: 'Wander', distance: 512, duration: 3, game_hour: 8, idle2: 60, idle3: 20, idle4: 0, idle5: 0, idle6: 0, idle7: 0, idle8: 0, idle9: 0, reset: 1 },
    { type: 'Escort', location: [1, 2.5, 3], duration: 2, target: h || 'fargoth', reset: 1, cell: h || 'Balmora' },
    { type: 'Travel', location: [4, 5, 6], reset: 0 }, { type: 'Follow', location: [0, 0, 0], duration: 1, target: h || 'x', reset: 0, cell: '' },
    { type: h || 'Activate', target: h || 'door', reset: 0 }];
  const LISTS = [
    (h) => [h || 'a', 'b'],
    (h) => [[1, h || 'ra'], [2.5, 'rb']],
    (h) => [{ a: 1, b: h || 'x', c: [1] }, { a: 2.5, d: 'only here' }],
    () => [],
  ];
  /** Fields for a form: `mode` is plain, queued (a change waiting on every field), ro (not editable) or
   *  hostile (every string a hostile one). */
  const fieldsFor = (tag, mode, shape) => {
    const seen = new Set(), out = [];
    let n = 0;
    const lay = w.WgForms.layouts()[tag] || [];
    const all = roles(lay, []).concat([['script', 'plain'], ['mesh', 'plain'], ['icon', 'plain']]);
    for (const [path, role] of all) {
      if (seen.has(path)) continue;
      seen.add(path);
      const h = mode === 'hostile' ? hostile[n % hostile.length] : null;
      let value, kind = 'str', options = [];
      if (role === 'flag') { value = h || 'FEMALE | FIRE | PULSE | KEY | DYNAMIC | RESPAWN | ESSENTIAL | ORGANIC'; kind = 'flags:x'; options = h ? hostile : ['FEMALE', 'FIRE', 'PULSE']; }
      else if (role === 'enum') value = h || 'Scroll';
      else if (role === 'nums') value = [10, 20, 30, 40, 50, 60, 70, 80];
      else if (role === 'pair') value = [3, 9];
      else if (role === 'effects') value = [{ magic_effect: h || 'RestoreHealth', skill: 'None', attribute: 'None', range: 'OnSelf', area: 0, duration: 30, min_magnitude: 5, max_magnitude: 10 }];
      else if (role === 'pkgs') { value = PKGS(h); kind = 'list'; }
      else if (role === 'dests') { value = [{ translation: [1, 2.5, 3], rotation: [0, 0, 1], cell: h || 'Vivec' }]; kind = 'list'; }
      else if (role === 'biped') { value = [{ biped_object_type: h || 'Chest', male_bodypart: h || 'a_m', female_bodypart: h || 'a_f' }, { biped_object_type: 'LeftWrist', male_bodypart: '', female_bodypart: 'a_f2' }]; kind = 'list'; }
      else if (role === 'list') value = LISTS[(shape == null ? n : shape) % LISTS.length](h);
      else if (role === 'text') value = h ? h + '\nmore text' : 'A long book text\nover two lines';
      else if (role === 'color') value = h ? [h, 20, 300, 1] : [255, 128, 0, 5];
      else if (path === 'script' || path === 'mesh' || path === 'icon') value = h || (path === 'mesh' ? 'm\\x.nif' : path === 'icon' ? 'i.tga' : 'my_script');
      else if (NUM.test(path)) { value = n % 2 ? 2.5 : 7; kind = n % 2 ? 'float' : 'int:0:255'; }
      else { value = h || 'v_' + path; if (/_type$|^data\.part$/.test(path)) { options = h ? hostile : ['A', 'B', value]; } }
      const f = F(path, kind, value, { options });
      if (mode === 'ro') f.editable = false;
      if (mode === 'queued' || (mode === 'hostile' && n % 2)) {
        f.queued = role === 'pkgs' ? PKGS('q').slice(1) : role === 'dests' ? [] : role === 'biped' ? [{ biped_object_type: 'Head', male_bodypart: 'q', female_bodypart: '' }] : role === 'nums' ? [1, 2, 3, 4, 5, 6, 7, 8] : role === 'pair' ? [4, 8] : role === 'effects' ? [{ magic_effect: 'Q', skill: 'None', attribute: 'Luck', range: 'OnTouch', area: 1, duration: 2, min_magnitude: 3, max_magnitude: 4 }] : role === 'list' ? LISTS[(n + 1) % LISTS.length](h) : role === 'color' ? [1, 2, 3, 4] : typeof value === 'number' ? value + 1 : role === 'flag' ? 'FEMALE' : (h || 'q') + '!';
        f.source = n % 2 ? 'typed' : 'plugin ' + (h || 'X.esp');
      }
      out.push(f);
      n++;
    }
    return out;
  };

  // ---- the shapes of one field, in a record with no form of its own ---------------------------------------
  const shapes = (mode) => {
    const h = (i) => mode === 'hostile' ? hostile[i % hostile.length] : null;
    const o = (i) => mode === 'hostile' ? hostile : ['alpha', 'beta'];
    const ro = mode === 'ro';
    const f = (path, kind, value, extra) => F(mode === 'hostile' ? path : path, kind, value, Object.assign({ editable: !ro }, extra));
    return [
      f('flag_on', 'bool', true), f('flag_off', 'bool', false), f('flag_q', 'bool', false, { queued: true, source: 'typed' }),
      f('name', 'str', h(0) || 'Fargoth'), f('script', 'str', h(1) || ''), f('icon', 'str', null),
      f('data.level', 'int:0:255', 12), f('data.weight', 'float', h(2) ? 3 : 0.75), f('data.rank', 'int:0:255', 5, { queued: 300, source: 'plugin ' + (h(3) || 'X.esp') }),
      f('pick', 'str', h(4) || 'beta', { options: o() }), f('pick_new', 'str', h(5) || 'gamma', { options: o() }), f('pick_q', 'str', 'alpha', { options: o(), queued: h(6) || 'beta', source: 'typed' }),
      f('flags', 'flags:x', h(7) || 'A | B', { options: o() }), f('flags2', 'flags:x', 'A', { options: [] }),
      f('text', 'str', h(8) || 'A long text\nover two lines'), f('long', 'str', 'x'.repeat(60)), f('script_text', 'str', h(9) || 'begin x\nend', { queued: h(0) || 'begin y\nend', source: 'typed' }),
      f('group', 'obj', { a: 1 }), f('nested.group', 'obj', { b: [1] }),
      f('nullish', 'str', null), f('num_null', 'float', 1.5, { queued: null }),
      f('list_scalar', 'list', [h(0) || 'a', h(1) || 'b', 3]), f('list_rows', 'list', [[1, h(2) || 'item'], [2.5, 'other']]),
      f('list_group', 'list', [{ a: 1, b: h(3) || 'x', c: [1, 2] }, { a: 2.5, d: h(4) || 'only here' }], { count: 9 }),
      f('list_empty', 'list', []), f('list_q', 'list', [1], { queued: [1, 2], source: 'typed' }),
    ];
  };
  const open = async (tag, id, fields, o) => {
    A.v = REC(tag, id, fields, o); w.localStorage.clear();
    if (E.state && E.state().sections) for (const k of Object.keys(E.state().sections)) delete E.state().sections[k];
    await E.openRecord(tag, id, ['M.esm']); await p.wait(20);
    return { title: d.getElementById('edDlgTitle').textContent, body: G.sigOf(body(), L) };
  };
  const gold = (name, r) => { golden(name + '_title', r.title); golden(name + '_body', r.body); };

  // The shape tests, on the dialog.
  gold('rec_shapes', await open('GMST', 'x', shapes('plain')));
  t.ok(body().querySelectorAll('input[type=checkbox][data-path]').length === 3 && body().querySelector('textarea.fld.grow') && body().querySelector('datalist') && body().querySelector('select.fld'), 'the shapes are all there');
  gold('rec_shapes_ro', await open('GMST', 'x', shapes('ro')));
  t.ok(body().querySelectorAll('[data-path][disabled]').length > 8 && !body().querySelector('[data-ladd]') && !body().querySelector('[data-ldel]'), 'read-only: disabled, no Add or remove');
  gold('rec_shapes_hostile', await open('GMST', 'x', shapes('hostile')));
  H.inert(t, 'record shapes', body(), hostile.filter((x) => !/\n/.test(x)).map((x) => x.trim()));
  // A script record: its fields in the mono, wide box.
  gold('rec_scpt', await open('SCPT', 'x', [F('name', 'str', 'x'), F('script_text', 'str', 'begin x\nend')]));
  // Ranges: out of range marked, a list column too.
  gold('rec_ranges', await open('NPC_', 'x', [F('data.level', 'int:0:4294967295', 70000), F('data.rank', 'int:0:255', 5), F('data.gold', 'int:0:4294967295', 300), F('name', 'str', 'N'), F('script', 'str', 's'),
    F('data.weight', 'float', 1.5)]));
  gold('rec_ranges_fact', await open('FACT', 'x', [F('name', 'str', 'Fa'), F('reactions', 'list', [{ faction: 'Hlaalu', reaction: 200 }, { faction: 'Telvanni', reaction: -3 }, { faction: 'x', reaction: 'high' }])]));
  // A long list: only 300 shown.
  gold('rec_list_long', await open('GMST', 'x', [F('many', 'list', Array.from({ length: 305 }, (_, i) => i))]));
  t.ok(body().querySelectorAll('[data-lpath="many"]').length === 300 && /5 more entries/.test(body().textContent), 'a long list shows 300');
  gold('rec_list_nullrows', await open('GMST', 'x', [F('nothing', 'list', []), F('nothing_ro', 'list', [], { editable: false })]));

  // ---- each form, in each mode ----------------------------------------------------------------------------
  const FORMS = Object.keys(w.WgForms.layouts());
  t.ok(FORMS.length >= 18, 'the forms: ' + FORMS.length);
  for (const tag of FORMS) {
    gold('rec_form_' + tag, await open(tag, 'x', fieldsFor(tag, 'plain')));
    t.ok(body().querySelector('.edForm'), tag + ' has its form');
  }
  for (const tag of ['WEAP', 'LIGH', 'BOOK', 'NPC_', 'CREA', 'ARMO', 'INGR']) gold('rec_form_' + tag + '_queued', await open(tag, 'x', fieldsFor(tag, 'queued', 1)));
  for (const tag of ['LIGH', 'CONT', 'BOOK', 'MISC']) gold('rec_form_' + tag + '_ro', await open(tag, 'x', fieldsFor(tag, 'ro', 2)));
  // Few fields: a form shows only what the record has.
  gold('rec_form_MISC_few', await open('MISC', 'x', [F('name', 'str', 'Gold')]));
  gold('rec_form_NPC_scalars', await open('NPC_', 'x', fieldsFor('NPC_', 'plain', 0)));
  gold('rec_form_NPC_rows', await open('NPC_', 'x', fieldsFor('NPC_', 'plain', 1)));
  gold('rec_form_CREA_groups', await open('CREA', 'x', fieldsFor('CREA', 'plain', 2)));
  // Hostile values in a form: ids, names, values, options, cells.
  for (const tag of ['WEAP', 'LIGH', 'BOOK', 'NPC_', 'CREA', 'ARMO', 'CONT', 'INGR']) {
    gold('rec_form_' + tag + '_hostile', await open(tag, hostile[0], fieldsFor(tag, 'hostile', 1)));
    H.inert(t, tag + ' form', body(), []);
    t.ok([...body().querySelectorAll('[data-path]')].some((e) => e.value === hostile[0]), tag + ' form: a value held whole');
  }

  /* ===================================================================================================
     The node builders on their own (the string builders they were made beside are gone; the `rec_*` golden
     files above, made on the string code, are what they must keep matching).
     =================================================================================================== */
  const nodes = (n) => { const x = d.createElement('div'); w.wgSet(x, n); return x; };
  const tagOf = (tag) => { E.record = { tag, id: 'x', plugins: null }; };

  // inputEl(), one field at a time: every shape in every mode builds, and hostile text stays text
  const lone = [];
  for (const mode of ['plain', 'ro', 'hostile']) for (const f of shapes(mode)) lone.push([mode, f]);
  for (const tag of ['GMST', 'NPC_', 'SCPT', 'FACT', 'MISC', 'ACTI']) {
    tagOf(tag);
    for (const [mode, f] of lone) {
      E._lists = {};
      const b = nodes(E.inputEl(f));
      t.ok(b.firstChild !== null, tag + ' ' + mode + ' ' + f.path + ': builds');
      if (mode === 'hostile') H.inert(t, tag + ' input ' + f.path, b, []);
      if (Array.isArray(f.value)) t.ok(E._lists[f.path] && Array.isArray(E._lists[f.path].list), tag + ' ' + f.path + ': the list state is kept');
    }
  }
  // number inputs: step, range, the bad mark, a title; an integer and a float, queued and not
  tagOf('NPC_');
  {
    const num = (path, kind, v, q) => { const f = F(path, kind, v); if (q !== undefined) f.queued = q; return nodes(E.inputEl(f)).querySelector('input'); };
    t.ok(num('data.level', 'int:0:1', 70000).classList.contains('bad') && num('data.level', 'int:0:1', 70000).max === '65535' && num('data.level', 'int:0:1', 70000).step === '1', 'a number out of range is marked, with its range and step');
    t.ok(!num('data.level', 'int:0:1', 1).classList.contains('bad') && num('data.level', 'int:0:1', 1, 70001).classList.contains('bad') && num('data.level', 'int:0:1', 1, 70001).value === '70001', 'a queued number is the one checked');
    t.ok(num('data.weight', 'float', -1.5).step === 'any' && num('data.weight', 'float', -1.5).type === 'number', 'a float steps by any');
    t.ok(num('name', 'str', 'N').type === 'text' && !num('name', 'str', 'N').hasAttribute('step') && num('name', 'str', 'N').getAttribute('data-path') === 'name', 'a text input is a plain text input');
  }
  // text values with edge whitespace and newlines: a text box holds its value whole, a leading newline included
  // (the old string form lost one to the HTML parser; fixed, Static 2026-11-30). Line breaks read back as \n.
  for (const [s, shown] of [['', ''], ['\nlead', '\nlead'], ['\r\nlead', '\nlead'], ['\rlead', '\nlead'], ['\n\nlead', '\n\nlead'], ['trail\n', 'trail\n'], ['a\r\nb', 'a\nb'], [' pad ', ' pad '], ['<b>&amp;"\'', '<b>&amp;"\'']]) {
    const f = F('text', 'str', s); const ta = nodes(E.inputEl(f)).querySelector('textarea');
    t.ok(!ta || ta.value === shown, 'a text box shows ' + JSON.stringify(s) + ' as ' + JSON.stringify(ta && ta.value));
    const g = F('name', 'str', 'was', { queued: s }); const inp = nodes(E.inputEl(g)).querySelector('input');
    t.ok(/\n/.test(s) ? !inp : (inp && (/\r/.test(s) || inp.value === s)), 'a one-line input holds ' + JSON.stringify(s) + ' whole (a text with a newline is a box)');
  }
  // a select whose current value is among the options twice, or not at all
  {
    const sel = (cur, opts) => nodes(E.inputEl(F('pick', 'str', cur, { options: opts }))).querySelector('select');
    t.ok([...sel('z', ['a', 'b']).options].map((o) => o.text).join() === 'z,a,b' && sel('z', ['a', 'b']).selectedIndex === 0, 'a current value that is not an option is added first and chosen');
    t.ok(sel('b', ['a', 'b']).value === 'b', 'the current option is chosen');
  }
  // flags: with options a datalist follows the input, without none; a hostile path stays in the id
  for (const [kind, opts] of [['flags:x', ['A']], ['flags:x', []], ['flags:x', hostile], ['flags', ['A']], ['str', ['A']]]) {
    for (const path of ['flags', hostile[0], hostile[2], 'a b']) {
      const b = nodes(E.inputEl(F(path, kind, 'A | B', { options: opts })));
      const want = kind.startsWith('flags:') && opts.length;
      t.ok(!!b.querySelector('datalist') === !!want, 'flags ' + kind + ' ' + opts.length + ' ' + path + ': datalist ' + !!want);
      H.inert(t, 'flags ' + path, b, []);
    }
  }
  // a flags field with the options list missing: it throws, as the old code did
  {
    const f = F('flags', 'flags:x', 'A'); delete f.options;
    let thrown = false;
    try { E.inputEl(f); } catch (e) { thrown = true; }
    t.ok(thrown, 'a flags field without options throws, as it did');
  }
  // list tables
  const fl = (path, value, o) => F(path, 'list', value, o);
  const lists = [
    ['scalars', fl('xs', ['a', 1, 2.5, null, '', { o: 1 }, [1, 2]])], ['rows', fl('ys', [[1, 'a', 2.5, { k: 1 }], [2], [3, 'x', 4, null, 5]])], ['groups', fl('zs', [{ a: 1, b: 'x' }, { c: 2.5 }, 3, null])],
    ['empty', fl('es', [])], ['empty ro', fl('es', [], { editable: false })], ['ro', fl('rs', [1], { editable: false })], ['group ro', fl('gs', [{ a: 1 }], { editable: false })],
    ['queued', fl('qs', [1], { queued: [[1, 2], [3, 4]], source: 'typed' })], ['queued empty', fl('qs', [1, 2], { queued: [] })], ['queued not a list', fl('qs', [1], { queued: 5 })],
    ['tpl from value', fl('ts', [{ a: 1 }], { queued: [] })], ['long', fl('ls', Array.from({ length: 302 }, (_, i) => i))], ['long groups', fl('lg', Array.from({ length: 301 }, (_, i) => ({ a: i, b: 'x' })))],
    ['long ro', fl('lr', Array.from({ length: 301 }, (_, i) => i), { editable: false })],
    ['reactions', fl('reactions', [{ faction: 'Hlaalu', reaction: 200 }, { faction: 'T', reaction: -3 }, { faction: 'x' }])],
    ['hostile scalars', fl(hostile[0], hostile.slice())], ['hostile rows', fl(hostile[2], hostile.map((x, i) => [x, i, x]))], ['hostile groups', fl(hostile[3], hostile.map((x, i) => ({ a: x, b: i, c: [x] })))],
    ['hostile path', fl('<b data-hostile="1">', ['x'])], ['nested object cell', fl('no', [{ a: { b: hostile[0] } }])],
  ];
  for (const tag of ['GMST', 'FACT', 'NPC_', 'INGR']) {
    tagOf(tag);
    for (const [label, f] of lists) {
      E._lists = {};
      const b = nodes(E.inputEl(f));
      t.ok(E._lists[f.path] && Array.isArray(E._lists[f.path].list), tag + ' ' + label + ': the list state is kept');
      const rows = f.value.length || (Array.isArray(f.queued) && f.queued.length);
      const cur = Array.isArray(f.queued) ? f.queued : f.value;
      t.ok(b.querySelectorAll('[data-ldel]').length === (f.editable === false ? 0 : Math.min(cur.length, 300)), tag + ' ' + label + ': a remove button per row shown');
      t.ok(!!b.querySelector('[data-ladd]') === (f.editable !== false && (cur.length || f.value.length) > 0), tag + ' ' + label + ': Add');
      t.ok(!!b.querySelector('.from') === (cur.length > 300 || (!cur.length && !f.value.length)), tag + ' ' + label + ': the note');
      void rows;
      if (label.startsWith('hostile')) H.inert(t, 'list ' + label, b, []);
    }
  }
  // with a Construction Set range on the list column marked, and the cell wired
  tagOf('FACT');
  E._lists = {};
  const rlist = nodes(E.inputEl(fl('reactions', [{ faction: 'H', reaction: 200 }, { faction: 'T', reaction: -3 }])));
  const rc = [...rlist.querySelectorAll('[data-c="reaction"]')];
  t.ok(rc.length === 2 && rc[0].classList.contains('bad') && !rc[1].classList.contains('bad') && rc[0].min === '-128' && rc[0].max === '128' && /Out of range/.test(rc[0].title) && /between -128 and 128/.test(rc[1].title), 'list range marks');
  t.ok(rlist.querySelectorAll('th').length === 3 && rlist.querySelector('thead') && rlist.querySelector('[data-ladd="reactions"]') && rlist.querySelectorAll('[data-ldel="reactions"]').length === 2, 'thead, Add and remove');

  // fieldRowsEl and fieldGroups
  for (const tag of ['GMST', 'NPC_', 'SCPT']) {
    tagOf(tag);
    for (const mode of ['plain', 'ro', 'hostile']) {
      const fs = shapes(mode);
      E._lists = {};
      const b = nodes(E.fieldRowsEl(fs));
      t.ok(b.querySelectorAll(':scope > table > tbody > tr').length === fs.length, tag + ' rows ' + mode + ': a row per field');
      t.ok(b.querySelectorAll('[data-revert]').length === fs.filter((f) => 'queued' in f).length, tag + ' rows ' + mode + ': an undo per queued field');
      if (mode === 'hostile') H.inert(t, tag + ' rows', b, []);
      let n = 0; for (const g of E.fieldGroups(fs)) { E._lists = {}; n += nodes(E.fieldRowsEl(g.fields)).querySelectorAll(':scope > table > tbody > tr').length; }
      t.ok(n === fs.length, tag + ' groups ' + mode + ': every field in a group');
    }
  }
  t.ok(nodes(E.fieldRowsEl([])).querySelectorAll('tr').length === 0 && nodes(E.fieldRowsEl([])).querySelector('table.edFields'), 'no rows: an empty table');
  // a queued change that was typed: "was" is JSON; a source that is hostile; a path that is
  {
    const fs = [F('a', 'str', hostile[0], { queued: hostile[1], source: 'typed' }), F(hostile[2], 'str', 'x', { queued: 'y', source: hostile[3] }), F('b', 'list', [1, 2], { count: 5, queued: [1], source: hostile[4] }),
      F('c', 'list', [1], { count: 0 }), F('d', 'str', 'q' + '\n' + 'r', { queued: 'z', source: 'typed' }), F(hostile[5], 'str', 'x', { kind: hostile[6] }), F('e', null, 'x'), F('f', '', 'x')];
    E._lists = {};
    const b = nodes(E.fieldRowsEl(fs));
    t.ok([...b.querySelectorAll('.from')].some((x) => x.textContent === 'was ' + JSON.stringify(hostile[0])), 'a typed change shows what it was, as JSON');
    t.ok([...b.querySelectorAll('.from')].some((x) => x.textContent === 'from ' + hostile[3]), 'a hostile source is text');
    H.inert(t, 'rows with was lines', b, []);
  }

  // ---- WgForms.el ----------------------------------------------------------------------------------------
  const Fm = w.WgForms;
  for (const tag of FORMS.concat(['GMST', 'XXXX'])) {
    tagOf(tag);
    const modes = [['plain'], ['queued', 1], ['ro', 2], ['hostile', 1], ['hostile', 0], ['hostile', 2], ['plain', 3]];
    const has = FORMS.includes(tag);
    for (const [mode, shape] of modes) {
      const v = REC(tag, 'x', fieldsFor(tag, mode, shape));
      E._lists = {};
      const el = Fm.el(E, v);
      if (!has) { t.ok(el == null, tag + ': no form, no node'); continue; }
      t.ok(el && el.classList.contains('edForm') && Fm._E === E && Object.keys(Fm._F).length === v.fields.length, tag + ' ' + mode + ' ' + shape + ': the form keeps its fields and editor');
      if (mode === 'hostile') H.inert(t, tag + ' form', nodes(el), []);
    }
    if (has) {
      // a form for a record with only some of its fields, and one with none
      t.ok(Fm.el(E, REC(tag, 'x', fieldsFor(tag, 'plain').filter((f, i) => i % 3 === 0))).classList.contains('edForm'), tag + ' form with a third of its fields');
      t.ok(Fm.el(E, REC(tag, 'x', [])).classList.contains('edForm'), tag + ' form with no fields');
    }
  }
  // the form's own wiring still finds what it looks for
  tagOf('LIGH');
  {
    const v = REC('LIGH', 'x', fieldsFor('LIGH', 'plain'));
    const host = d.createElement('div'); d.body.appendChild(host);
    w.wgSet(host, Fm.el(E, v));
    t.ok(host.querySelectorAll('[data-fflag]').length >= 6 && host.querySelectorAll('[data-fradio]').length === 5 && host.querySelector('[data-fcolor]') && host.querySelector('[data-fscript]') && host.querySelector('#edFMesh') && host.querySelector('#edFIcon'), 'the form has what wire() looks for');
    host.remove();
    const v2 = REC('ARMO', 'x', fieldsFor('ARMO', 'plain'));
    const host2 = d.createElement('div'); d.body.appendChild(host2);
    w.wgSet(host2, Fm.el(E, v2));
    t.ok(host2.querySelectorAll('#edFArmorClass').length === 1 && host2.querySelectorAll('#edFArmorLim').length === 1, 'the armor class outputs');
    host2.remove();
  }

  // ---- the nodes are text only (hostile everywhere), and wired like the strings -------------------------
  {
    tagOf('GMST');
    const hf = hostile.map((x, i) => F('p' + i, i % 2 ? 'str' : 'flags:x', x, { options: hostile, queued: i % 3 ? x : undefined, source: x }));
    const host = d.createElement('div'); w.wgSet(host, E.fieldRowsEl(hf), E.fieldRowsEl(shapes('hostile')));
    H.inert(t, 'rows', host, []);
    // a hostile column name and path in a list's cell: held whole as data, never markup
    E._lists = {};
    const lf = fl(hostile[0], [{ [hostile[2]]: 1, [hostile[3]]: hostile[4] }, { [hostile[2]]: 2 }]);
    const lh = nodes(E.inputEl(lf));
    t.ok(lh.querySelector('th') && [...lh.querySelectorAll('th')].some((x) => x.textContent === hostile[2]) && [...lh.querySelectorAll('[data-c]')].some((x) => x.dataset.c === hostile[3]), 'a column name held whole');
    t.ok(H.problems(lh).length === 0, 'a hostile column name makes nothing: ' + H.problems(lh));
  }
};
