/* The Conflicts page's markup (src/60_wg_conflicts.js): the record list and its "more" line, the file list, a
   record's fields across its plugins (and the value panel, the error line), the patch row, the Landscape terrain
   view with its chips and selects, the plugin tree, the plugins a plugin shares records with, the bulk merge
   panel (empty, error, table), one file's providers and meshes, the texture comparison and the map's plugin list,
   kept as golden files made on the string-built code (DOM API slice 18: tests only, DOM-API-PLAN.md "Phase 3: cover
   first"); and every plugin, record, field and path the engine sends shown as text whatever it holds. */
'use strict';
const { page, EDITOR, wgtb } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = H.HOSTILE.map((h) => h.text);

module.exports = async (t) => {
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };

  // ---- the engine's tables, as the page reads them
  const scanTables = (names, recs, cells) => wgtb([
    ['plugins', 's', names.map((n) => [n])],
    ['stats', 'uuu', [[names.length, recs.length * 3, recs.length]]],
    ['list', 'ssuu', recs.map((r) => [r.type, r.id, r.winner, r.sub ? 1 : 0])],
    ['list_plugins', 'uu', recs.flatMap((r, i) => r.plugins.map((p) => [i, p]))],
    ['list_deleted', 'uu', recs.flatMap((r, i) => (r.deleted || []).map((p) => [i, p]))],
    ['unreadable', 's', []], ['excluded', 's', []],
    ['cells', 'iiuu', (cells || []).map((c) => [c.x, c.y, c.total, c.mine ? 1 : 0])],
    ['cell_types', 'usu', (cells || []).flatMap((c, i) => Object.entries(c.types).map(([k, n]) => [i, k, n]))],
    ['cell_plugins', 'uu', (cells || []).flatMap((c, i) => c.plugins.map((p) => [i, p]))],
    ['cell_by', 'uusu', []], ['cell_winners', 'uuu', []],
  ]);
  const branchTables = (bs) => wgtb([
    ['branches', 'suu', bs.map((b) => [b.plugin, b.records, b.mine ? 1 : 0])],
    ['groups', 'usu', bs.flatMap((b, i) => b.groups.map((g) => [i, g[0], g[1]]))],
  ]);
  const groupTables = (names, recs, tally, worst) => wgtb([
    ['plugins', 's', names.map((n) => [n])],
    ['records', 'ssuus', recs.map((r) => [r.type, r.id, r.winner, r.all, r.this])],
    ['record_plugins', 'uu', recs.flatMap((r, i) => r.plugins.map((p) => [i, p]))],
    ['tally', 'su', Object.entries(tally)],
    ['head', 's', [[worst]]],
  ]);
  const fileTables = (dirs, files) => wgtb([
    ['dirs', 's', dirs.map((n) => [n])],
    ['stats', 'uuuuu', [[dirs.length, files.length * 2, files.length, 0, files.length]]],
    ['mesh_stats', 'uuu', [[1, 1, 0]]],
    ['list', 'suuu', files.map((f) => [f.path, f.winner, f.sub ? 1 : 0, f.same == null ? 2 : f.same ? 1 : 0])],
    ['list_providers', 'uu', files.flatMap((f, i) => f.providers.map((p) => [i, p]))],
    ['mesh', 'usuuuu', files.flatMap((f, i) => f.mesh ? [[i, f.mesh, 1, 2, 3, f.tris || 0]] : [])],
  ]);

  // ---- a page with the engine's answers in `h`
  const mk = () => {
    const h = {};
    const p = page({
      modules: [...EDITOR, 'src/59_wg_loadorder.js', 'src/60_wg_conflicts.js'],
      engine: (c, a) => { if (h[c]) return h[c](a); return {}; },
    });
    const { w, d } = p;
    w.__WG_VIEW__ = { cfg: 'c.cfg', extra: { editor: { journal: 'j.json' } } };
    // jsdom draws no canvas: the terrain view needs a context that takes pixels.
    w.ImageData = class { constructor(data, wd, ht) { this.data = data; this.width = wd; this.height = ht; } };
    w.HTMLCanvasElement.prototype.getContext = function () {
      return { createImageData: (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }), putImageData() { }, clearRect() { }, fillRect() { }, strokeRect() { } };
    };
    p.C = w.WgConflicts; p.C.build(); p.h = h;
    p.$ = (s) => d.querySelector(s);
    p.sig = (s) => G.sigOf(p.$(s), L);
    return p;
  };

  // ======== the scan: the list, the cell plugins' select, the stats
  {
    const p = mk(), { C, h, $ } = p;
    const NAMES = ['Morrowind.esm', 'Tribunal.esm', 'A.esp', 'B.esp'];
    const recs = [
      { type: 'NPC_', id: 'fargoth', plugins: [0, 2], winner: 2, sub: true },
      { type: 'CELL', id: 'Balmora', plugins: [0, 2, 3], winner: 3, deleted: [2] },
      { type: 'Landscape', id: '(1, 2)', plugins: [0, 3], winner: 3 },
    ];
    const cells = [{ x: 1, y: 2, total: 3, mine: true, types: { LAND: 2, CELL: 1 }, plugins: [0, 3, 2] }, { x: 0, y: 0, total: 1, mine: false, types: { LAND: 1 }, plugins: [0] }];
    golden('cf_list_empty', p.sig('#cfList'));
    h.conflicts_scan = () => scanTables(NAMES, recs, cells);
    h.conflicts_verdicts = () => Uint8Array.of(4, 3, 2).buffer;
    h.conflicts_by_plugin = () => branchTables([]);
    $('#cfScan').click(); await settle();
    golden('cf_list', p.sig('#cfList'));
    golden('cf_focus', p.sig('#cfFocus'));
    t.ok(/3 plugin|4 plugin/.test($('#cfStats').textContent), 'the stats line: ' + $('#cfStats').textContent);
    t.ok($('#cfList').querySelectorAll('div.r').length === 3 && $('#cfList').querySelector('.note').textContent === 'deleted', 'three rows, the deleted one marked');
    $('#cfFind').value = 'nomatch'; C.draw();
    golden('cf_list_nomatch', p.sig('#cfList'));
    $('#cfFind').value = '';

    // more than it draws
    const many = []; for (let i = 0; i < 5003; i++) many.push({ type: 'NPC_', id: 'n' + i, plugins: ['A.esp', 'B.esp'], winner: 'B.esp', involvesSubset: false, deletedBy: [] });
    C.list = many; C.draw();
    const last = $('#cfList').lastElementChild;
    golden('cf_list_more', G.sigOf(last, L));
    t.ok($('#cfList').querySelectorAll('div.r').length === 5000, 'five thousand rows drawn');

    // hostile: every column
    C.list = HS.map((s, i) => ({ type: s, id: s + i, plugins: [s, 'B' + s], winner: s, involvesSubset: i % 2 === 0, deletedBy: i % 3 ? [] : [s], verdict: i % 5 })); C.draw();
    golden('cf_list_hostile', p.sig('#cfList'));
    H.inert(t, 'cf list', $('#cfList'), HS);
    t.ok($('#cfList').querySelectorAll('div.r').length === HS.length, 'a row for each hostile record');

    // the cell plugins' select with hostile names
    h.conflicts_scan = () => scanTables(HS, [{ type: 'NPC_', id: 'x', plugins: [0, 1], winner: 1 }], HS.map((s, i) => ({ x: i, y: 0, total: 1, mine: false, types: { LAND: 1 }, plugins: [i] })));
    $('#cfScan').click(); await settle();
    golden('cf_focus_hostile', p.sig('#cfFocus'));
    H.inert(t, 'cf focus', $('#cfFocus'), HS);
  }

  // ======== the files tab
  {
    const p = mk(), { C, h, $ } = p;
    golden('cf_flist_empty', p.sig('#cfFList'));
    const DIRS = ['/g/base', '/g/mods/A', '/g/mods/B/'];
    const files = [
      { path: 'meshes/a.nif', winner: 1, sub: true, same: false, providers: [0, 1], mesh: 'loses the collision', tris: 120 },
      { path: 'textures/b.dds', winner: 2, same: true, providers: [0, 1, 2] },
      { path: 'sound/c.wav', winner: 0, providers: [0, 2] },
    ];
    h.conflicts_resources = () => fileTables(DIRS, files);
    $('#cfScanFiles').click(); await settle();
    golden('cf_flist', p.sig('#cfFList'));
    t.ok($('#cfFList').querySelectorAll('div.r').length === 3 && $('#cfFList .same') && $('#cfFList .note'), 'the file rows, with the identical and mesh marks');
    $('#cfFList div.r').click();
    golden('cf_file_mesh', G.sigOf(p.$('#cfFDetail'), L));
    t.ok($('#cfFTitle').textContent === 'meshes/a.nif', 'the file\'s title');
    $('#cfFList div.r:nth-child(2)').click();
    golden('cf_file_texture', G.sigOf(p.$('#cfFDetail'), L));
    $('#cfFList div.r:nth-child(3)').click();
    golden('cf_file_plain', G.sigOf(p.$('#cfFDetail'), L));
    C.fsel = null;
    // the texture, compared
    $('#cfFList div.r:nth-child(2)').click();
    h.conflicts_texture = () => ({ verdict: 'Differs', detail: 'by a shade', left: { label: 'base', w: 1, h: 1, rgba: 'AAAA/w==' }, right: { label: 'B', w: 1, h: 1, error: 'cut short' }, diff: null });
    $('#cfCompareTex').click(); await settle();
    golden('cf_texture', G.sigOf(p.$('#cfTex'), L));
    h.conflicts_texture = () => { throw new Error('no such file'); };
    $('#cfCompareTex').click(); await settle();
    golden('cf_texture_error', G.sigOf(p.$('#cfTex'), L));

    // hostile: path, providers, mesh note, verdict, labels
    C.files = HS.map((s, i) => ({ path: s + (i % 2 ? '.dds' : '.nif'), providers: [s, 'B' + s], winner: s, involvesSubset: false, identical: i % 3 === 0, mesh: i % 2 ? s : null, meshColumns: i % 2 ? [0, 0, 0, 5] : null }));
    C.draw();
    golden('cf_flist_hostile', p.sig('#cfFList'));
    H.inert(t, 'cf files', $('#cfFList'), HS);
    for (const f of C.files.slice(0, 4)) { C.file(f); H.inert(t, 'cf file ' + f.path.slice(0, 12), $('#cfFDetail'), [f.providers[0], f.providers[1]]); }
    C.file(C.files[1]); golden('cf_file_hostile', G.sigOf(p.$('#cfFDetail'), L));
    h.conflicts_texture = () => ({ verdict: HS[0], detail: HS[2], left: { label: HS[3] }, right: { label: HS[4], error: HS[5] } });
    $('#cfCompareTex').click(); await settle();
    golden('cf_texture_hostile', G.sigOf(p.$('#cfTex'), L));
    H.inert(t, 'cf texture', $('#cfTex'), [HS[0], HS[2], HS[3], HS[4], HS[5]]);
    h.conflicts_texture = () => { throw new Error(HS[0]); };
    $('#cfCompareTex').click(); await settle();
    golden('cf_texture_error_hostile', G.sigOf(p.$('#cfTex'), L));
    H.inert(t, 'cf texture error', $('#cfTex'), [HS[0]]);
  }

  // ======== one record: the patch row, the fields, the value panel, the error line
  {
    const p = mk(), { C, h, $, w } = p;
    const rec = { type: 'NPC_', id: 'fargoth', plugins: ['Morrowind.esm', 'A.esp', 'B.esp'], winner: 'B.esp', involvesSubset: true, deletedBy: [] };
    C.list = [rec]; C.draw();
    const diff = (names, o) => Object.assign({
      plugins: names, this: ['master', 'override, wins', 'conflict, wins'].slice(0, names.length), read: names.map((_, i) => i !== 1), all: 4,
      fields: [
        { name: 'name', values: ['Fargoth', 'Fargoth', 'Fargo'], this: ['master', 'identical to master', 'conflict, wins'], present: [true, true, true], all: 4, differs: true },
        { name: 'items', values: [[1, 2], [{ id: 'a', n: 1 }], null], this: ['master', 'conflict, loses', 'conflict, wins'], present: [true, true, false], all: 3, differs: true },
        { name: 'level', values: [1, 1, 1], this: ['master', 'master', 'master'], present: [true, true, true], all: 2, differs: false },
        { name: 'ai', values: [{ a: 1 }, { a: 2, b: 'x' }, { z: [1] }], this: ['master', 'override, wins', 'conflict, wins'], present: [true, true, true], all: 3, differs: true },
      ],
    }, o || {});
    h.conflicts_fields = () => diff(rec.plugins);
    $('#cfList div.r').click(); await settle();
    golden('cf_fields_acts', p.sig('#cfActs'));
    golden('cf_fields', p.sig('#cfFields'));
    t.ok($('#cfTitle').textContent === '[NPC_] fargoth', 'the title');
    // a row click fills the field box; a list opens in the value panel
    $('#cfFields tr[data-f]').click();
    t.ok($('#cfField').value === 'name', 'a row click names the field');
    $('#cfFields a.open').click();
    golden('cf_value_list', p.sig('#cfValueB'));
    t.ok(/items/.test($('#cfValueT').textContent), 'the value panel is titled by field and plugin: ' + $('#cfValueT').textContent);
    [...p.d.querySelectorAll('#cfFields tr[data-f]')][3].querySelector('a.open').click();
    golden('cf_value_fields', p.sig('#cfValueB'));
    // patch buttons
    const sent = [];
    h.conflicts_patch = (a) => { sent.push(a); return 1; };
    $('#cfTakeRec').click(); await settle();
    $('#cfTakeField').click(); await settle();
    t.ok(sent.length === 2 && sent[0].op === 'record' && sent[1].op === 'field' && sent[1].field === 'name' && sent[1].plugin === 'B.esp', 'Add record and Take field send what is chosen: ' + JSON.stringify(sent));
    w.prompt = () => '"typed"'; $('#cfDefine').click(); await settle();
    t.ok(sent[2] && sent[2].op === 'value' && sent[2].value === '"typed"', 'Define value sends the typed one');

    // a single plugin: nothing to patch
    const solo = { type: 'NPC_', id: 'solo', plugins: ['A.esp'], winner: 'A.esp', involvesSubset: false, deletedBy: [] };
    C.drawActs(solo, null);
    golden('cf_acts_solo', p.sig('#cfActs'));

    // the fields' error line
    h.conflicts_fields = () => { throw new Error('cannot read A.esp'); };
    await C.fields(rec);
    golden('cf_fields_error', p.sig('#cfFields'));

    // hostile: plugins in the select, the head, names, values
    const hrec = { type: HS[0], id: HS[1], plugins: HS.slice(0, 3), winner: HS[2], involvesSubset: false, deletedBy: [] };
    h.conflicts_fields = () => diff(HS.slice(0, 3), {
      this: HS.slice(0, 3),
      fields: HS.map((s, i) => ({ name: s, values: [s, { [s]: s }, [s, { k: s }]], this: [s, s, s], present: [true, true, true], all: 3, differs: i % 2 === 0 })),
    });
    C.list = [hrec]; C.draw();
    await C.fields(hrec);
    golden('cf_acts_hostile', p.sig('#cfActs'));
    golden('cf_fields_hostile', p.sig('#cfFields'));
    H.inert(t, 'cf fields', $('#cfFields'), HS);
    H.inert(t, 'cf acts', $('#cfActs'), HS.slice(0, 3));
    C.showValue('title ' + HS[0], [{ [HS[1]]: HS[2], b: HS[3] }, HS[4], [HS[5]]]);
    golden('cf_value_hostile', p.sig('#cfValueB'));
    H.inert(t, 'cf value', $('#cfValueB'), HS.slice(1, 5));
    C.showValue('one', 'scalar'); golden('cf_value_scalar', p.sig('#cfValueB'));
    h.conflicts_fields = () => { throw new Error(HS[0]); };
    await C.fields(hrec);
    golden('cf_fields_error_hostile', p.sig('#cfFields'));
    H.inert(t, 'cf fields error', $('#cfFields'), [HS[0]]);
  }

  // ======== a Landscape record's terrain
  {
    const p = mk(), { C, h, $, w } = p;
    const heights = (f) => Array.from({ length: 65 * 65 }, (_, i) => f(i));
    const rec = { type: 'Landscape', id: '(1, 2)', plugins: ['Morrowind.esm', 'A.esp'], winner: 'A.esp', involvesSubset: false, deletedBy: [] };
    h.conflicts_land_surfaces = () => ({
      plugins: [{ name: 'Morrowind.esm', heights: heights((i) => i % 7) }, { name: 'A.esp', heights: heights((i) => (i % 7) + (i % 5 ? 0 : 3)) }],
      strategies: [{ name: 'Overwrite', heights: heights((i) => i % 7) }, { name: 'Resolve', heights: heights(() => -2) }],
    });
    h.conflicts_fields = () => ({ plugins: rec.plugins, this: ['master', 'conflict, wins'], read: [true, true], all: 3, fields: [] });
    C.list = [rec]; C.draw();
    await C.fields(rec); await settle();
    t.ok($('#cfTerrain'), 'a Landscape record has the terrain button');
    golden('cf_acts_land', p.sig('#cfActs'));
    $('#cfTerrain').click(); await settle();
    golden('cf_terrain', p.sig('#cfFields'));
    t.ok($('#cfTerChips').querySelectorAll('[data-i]').length === 4 && /Merged: Overwrite: 0 to 6 units/.test($('#cfTerStats').textContent), 'four chips, the first strategy shown first: ' + $('#cfTerStats').textContent);
    $('#cfTerChips [data-i="2"]').click();
    t.ok(/Merged: Overwrite/.test($('#cfTerStats').textContent), 'a chip shows a strategy');
    golden('cf_terrain_chips', p.sig('#cfTerChips'));
    $('#cfTerAgainst').value = '0'; $('#cfTerAgainst').dispatchEvent(new w.Event('change'));
    t.ok(/differ from Morrowind\.esm/.test($('#cfTerStats').textContent), 'a difference against a plugin: ' + $('#cfTerStats').textContent);
    // the Merge settings select hands a plugin to the Tools page
    w.WgToolsPage = { calls: [], enter() { this.calls.push('enter'); }, show(x) { this.calls.push('show ' + x); }, mergeOpen(x) { this.calls.push('open ' + x); } };
    h.tools_locate = () => [['A.esp', '/g/A.esp']];
    $('#cfTerMerge').value = 'A.esp'; $('#cfTerMerge').dispatchEvent(new w.Event('change')); await settle();
    t.ok(w.WgToolsPage.calls.join() === 'enter,show mergesettings,open /g/A.esp' && $('#cfTerMerge').value === '', 'a plugin\'s merge settings opened: ' + w.WgToolsPage.calls.join());
    // the error line
    h.conflicts_land_surfaces = () => { throw new Error('no landscape'); };
    await C.terrain(rec);
    golden('cf_terrain_error', p.sig('#cfFields'));
    // hostile labels
    h.conflicts_land_surfaces = () => ({
      plugins: HS.slice(0, 3).map((s) => ({ name: s, heights: heights(() => 1) })),
      strategies: HS.slice(3, 5).map((s) => ({ name: s, heights: heights(() => 2) })),
    });
    await C.terrain(rec); await settle();
    golden('cf_terrain_hostile', p.sig('#cfFields'));
    H.inert(t, 'cf terrain', $('#cfFields'), HS.slice(0, 5));
    h.conflicts_land_surfaces = () => { throw new Error(HS[0]); };
    await C.terrain(rec);
    golden('cf_terrain_error_hostile', p.sig('#cfFields'));
    H.inert(t, 'cf terrain error', $('#cfFields'), [HS[0]]);
  }

  // ======== the plugin tree, the plugins it shares records with, the bulk merge
  {
    const p = mk(), { C, h, $, w } = p;
    golden('cf_tree_scan', p.sig('#cfPTree'));
    C.show('plugins');
    golden('cf_tree_scan', p.sig('#cfPTree'));
    C.list = [
      { type: 'NPC_', id: 'a', plugins: ['Morrowind.esm', 'A.esp', 'B.esp'], winner: 'B.esp', involvesSubset: true, deletedBy: [] },
      { type: 'CELL', id: 'b', plugins: ['A.esp', 'B.esp'], winner: 'A.esp', involvesSubset: false, deletedBy: [] },
      { type: 'NPC_', id: 'c', plugins: ['A.esp', 'C.esp'], winner: 'A.esp', involvesSubset: false, deletedBy: [] },
    ];
    C.branches = []; C.drawTree();
    golden('cf_tree_reading', p.sig('#cfPTree'));
    h.conflicts_by_plugin = () => branchTables([
      { plugin: 'Morrowind.esm', records: 1, mine: false, groups: [['NPC_', 1]] },
      { plugin: 'A.esp', records: 3, mine: true, groups: [['NPC_', 2], ['CELL', 1]] },
      { plugin: 'B.esp', records: 2, mine: false, groups: [['NPC_', 1], ['CELL', 1]] },
    ]);
    await C.loadBranches();
    golden('cf_tree', p.sig('#cfPTree'));
    h.conflicts_plugin_group = () => groupTables(['Morrowind.esm', 'A.esp', 'B.esp'], [
      { type: 'NPC_', id: 'a', winner: 2, all: 4, this: 'conflict, loses', plugins: [0, 1, 2] },
      { type: 'NPC_', id: 'c', winner: 1, all: 3, this: 'override, wins', plugins: [1, 2] },
      { type: 'CELL', id: 'b', winner: 1, all: 2, this: 'identical to master', plugins: [1, 2] },
    ], { 'conflict, loses': 1, 'identical to master': 1, 'override, wins': 1 }, 'conflict, loses');
    h.conflicts_fields = () => ({ plugins: ['A.esp', 'B.esp'], this: ['master', 'conflict, wins'], read: [true, true], all: 3, fields: [] });
    // a plugin opened (judged), then a type, then a record
    $('#cfPTree div.r[data-p="A.esp"]').click(); await settle();
    golden('cf_tree_open', p.sig('#cfPTree'));
    golden('cf_peers', p.sig('#cfPeers'));
    $('#cfPTree div.r[data-t="NPC_"]').click(); await settle();
    golden('cf_tree_type', p.sig('#cfPTree'));
    $('#cfPTree div.r.i').click(); await settle();
    golden('cf_tree_record', p.sig('#cfPTree'));
    $('#cfMine').checked = true; C.drawTree();
    golden('cf_tree_mine', p.sig('#cfPTree'));
    $('#cfMine').checked = false;
    // the colour-all button judges every plugin
    C.on = true; $('#cfJudgeAll').click(); await settle();
    golden('cf_tree_all', p.sig('#cfPTree'));
    t.ok(Object.keys(C.judged).length === 3, 'every plugin judged');

    // the bulk merge panel
    C.psel = 'A.esp';
    h.conflicts_plugin_bulk = () => [];
    await C.bulk();
    golden('cf_bulk_none', p.sig('#cfFields'));
    h.conflicts_plugin_bulk = () => { throw new Error('cannot read A.esp'); };
    await C.bulk();
    golden('cf_bulk_error', p.sig('#cfFields'));
    h.conflicts_plugin_bulk = () => [{ path: 'name', count: 3, value: 'Fargoth' }, { path: 'data.items', count: 1, value: { a: 'x'.repeat(200) } }, { path: 'level', count: 2, value: 7 }];
    const applied = [];
    h.conflicts_plugin_bulk_apply = (a) => { applied.push(a); return a.dry ? 5 : 4; };
    await C.bulk(); await settle();
    golden('cf_bulk', p.sig('#cfFields'));
    $('#cfBulkAll').click(); await settle();
    t.ok(/3 field\(s\) selected, 5 record change/.test($('#cfBulkN').textContent), 'Select all counts: ' + $('#cfBulkN').textContent);
    $('#cfBulkGo').click(); await settle();
    t.ok(applied.some((a) => !a.dry && a.paths.length === 3) && applied.every((a) => a.plugin === 'A.esp'), 'Merge selected sends the picked fields: ' + JSON.stringify(applied.map((a) => [a.dry, a.paths.length])));
    p.d.querySelector('input[data-path]').checked = false; p.d.querySelector('input[data-path]').dispatchEvent(new w.Event('change')); await settle();
    t.ok(/2 field\(s\) selected/.test($('#cfBulkN').textContent), 'a tick counts again');
    C.psel = '';
    await C.bulk();
    t.ok(p.toasts && p.toasts.length > 0, 'no plugin chosen: said so');

    // hostile: plugin names and types in the tree and the peers, the bulk table
    C.list = HS.map((s, i) => ({ type: HS[(i + 1) % HS.length], id: s, plugins: [s, HS[(i + 2) % HS.length]], winner: i % 2 ? s : HS[(i + 2) % HS.length], involvesSubset: true, deletedBy: [] }));
    C.branches = HS.map((s) => ({ plugin: s, records: 2, mine: true, groups: [{ type: s, count: 1 }, { type: 'x', count: 1 }] }));
    C.judged = {}; C.openP = {}; C.openT = {};
    C.judged[HS[0]] = { worst: HS[1], tally: { 'conflict, loses': 2 }, byType: { [HS[0]]: HS[2] }, records: HS.map((s) => ({ type: HS[0], id: s, plugins: [s, HS[0]], winner: s, all: 3, this: s })) };
    C.openP[HS[0]] = true; C.openT[HS[0] + '\u0000' + HS[0]] = true;
    C.drawTree();
    golden('cf_tree_hostile', p.sig('#cfPTree'));
    H.inert(t, 'cf tree', $('#cfPTree'), HS);
    C.peers(HS[0]);
    golden('cf_peers_hostile', p.sig('#cfPeers'));
    H.inert(t, 'cf peers', $('#cfPeers'), [HS[0], HS[2], HS[8]]);
    C.peers('nobody'); t.ok($('#cfPeers').textContent === '', 'a plugin that shares nothing says nothing');
    C.psel = HS[0];
    h.conflicts_plugin_bulk = () => [];
    await C.bulk(); golden('cf_bulk_none_hostile', p.sig('#cfFields')); H.inert(t, 'cf bulk none', $('#cfFields'), [HS[0]]);
    h.conflicts_plugin_bulk = () => { throw new Error(HS[0]); };
    await C.bulk(); golden('cf_bulk_error_hostile', p.sig('#cfFields')); H.inert(t, 'cf bulk error', $('#cfFields'), [HS[0]]);
    h.conflicts_plugin_bulk = () => HS.map((s, i) => ({ path: s, count: i, value: s }));
    await C.bulk(); golden('cf_bulk_hostile', p.sig('#cfFields')); H.inert(t, 'cf bulk', $('#cfFields'), HS);
  }
};
