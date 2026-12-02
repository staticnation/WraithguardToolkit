/* The Tools page's markup (src/61_wg_tools.js): the Mesh optimizer's and Check meshes' tables, the Merge settings
   form, and the other panes below, kept as golden files made on the string-built code (DOM API slice 23: tests only,
   DOM-API-PLAN.md "Phase 3: cover first"); and every mesh path, plugin name, quest id, message and error the engine
   sends shown as text whatever it holds. */
'use strict';
const { page, EDITOR, source, wgtb } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = H.HOSTILE.map((h) => h.text);

module.exports = async (t) => {
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };
  const ENG = { call: {}, bytes: {} };
  // The JSON answers go through the harness's engine, so the sweep (taint_sweep.js) can taint them; the tables are bytes.
  const p = page({ modules: EDITOR, answer: () => ({}), engine: async (c, a) => { const f = ENG.call[c]; if (f === undefined) return {}; if (f instanceof Error) throw f; return typeof f === 'function' ? f(a) : f; } });
  const { w } = p;
  const d = w.document, $ = (id) => d.getElementById(id);
  w.eval("var loEsc=s=>String(s).replace(/[&<>\\\"']/g,c=>'&#'+c.charCodeAt(0)+';');");
  w.eval(source('src/61_wg_tools.js'));
  w.eval(source('src/80_wg_luacheck.js').replace(/^const WgLuaCheck=/m, 'var WgLuaCheck='));
  w.eval(source('src/81_wg_luasettings.js').replace(/^const WgLuaSettings=/m, 'var WgLuaSettings='));
  w.eval(source('src/82_wg_htn.js').replace(/^const WgHtn=/m, 'var WgHtn='));
  const T = w.WgToolsPage;
  w.toast = () => {}; w.wgConfirm = async () => true;
  w.Engine.bytes = async (c, a) => { const f = ENG.bytes[c]; if (f instanceof Error) throw f; if (f === undefined) return wgtb([]); return typeof f === 'function' ? f(a) : f; };
  T.cfg = () => ({});
  T.build();
  w.localStorage.clear();

  // ---- Mesh optimizer
  T.show('meshopt'); await settle();
  const mrow = (o) => Object.assign({ path: 'meshes\\f\\rock.nif', dir: 'C:\\Mods\\Rocks', qualifies: true, triangles: 1234, improvable: true, gain: 0.123, acmr: [1.2, 0.9], overdraw: [1.5, 1.1], overfetch: [2, 1.4], note: '', repaired: [] }, o);
  const mstats = (o) => Object.assign({ meshes: 3, qualifying: 2, qualifyingTriangles: 12345, qualifyingBytes: 5242880, improvable: 2, unreadable: 0 }, o);
  const mrun = async (r) => { ENG.call.meshopt_analyse = r; $('tlMoOut').value = 'D:\\Opt'; await T.moRun(); await settle(); return $('tlMoBody'); };
  golden('tools_mo_rows', G.sigOf(await mrun({ rows: [mrow(), mrow({ path: 'meshes\\b.nif', qualifies: false, improvable: false, note: 'too small', dir: 'D:/Other/' }), mrow({ path: 'meshes\\c.nif', repaired: ['a', 'b'], note: 'x' })], stats: mstats(), shown: 3 }), L));
  golden('tools_mo_more', G.sigOf(await mrun({ rows: [mrow()], stats: mstats({ meshes: 9000 }), shown: 1 }), L));
  golden('tools_mo_none', G.sigOf(await mrun({ rows: [], stats: mstats({ meshes: 0, qualifying: 0 }), shown: 0 }), L));
  golden('tools_mo_error', G.sigOf(await mrun(new Error('Wraithguard answered 500: no data folders')), L));
  ENG.call.meshopt_analyse = { rows: [mrow(), mrow({ path: 'meshes\\b.nif' })], stats: mstats(), shown: 2 };
  await T.moRun(); await settle();
  t.ok(d.querySelectorAll('#tlMoBody input[data-p]').length === 2 && $('tlMoWrite').disabled === false, 'the checkboxes and Write copies');
  ENG.call.meshopt_write = { written: 1, failed: 1, failures: [{ path: 'meshes\\b.nif', why: 'would not read' }], bytesBefore: 100, bytesAfter: 50 };
  await T.moWrite(); await settle();
  golden('tools_mo_failures', G.sigOf($('tlMoBody'), L));
  for (const h of H.HOSTILE) {
    const b = await mrun({ rows: [mrow({ path: h.text, dir: h.text, note: h.text, repaired: [h.text] })], stats: mstats(), shown: 1 });
    H.inert(t, 'mesh optimizer, ' + h.id, b, [h.text]);
    await mrun(new Error(h.text)); H.inert(t, 'mesh optimizer error, ' + h.id, $('tlMoBody'), [h.text]);
    await mrun({ rows: [mrow()], stats: mstats(), shown: 1 });
    ENG.call.meshopt_write = { written: 0, failed: 1, failures: [{ path: h.text, why: h.text }], bytesBefore: 1, bytesAfter: 1 };
    await T.moWrite(); await settle(); H.inert(t, 'mesh optimizer failures, ' + h.id, $('tlMoBody'), [h.text]);
  }
  golden('tools_mo_hostile', G.sigOf(await mrun({ rows: H.HOSTILE.map((h) => mrow({ path: h.text, dir: h.text, note: h.text, repaired: [h.text] })), stats: mstats(), shown: 10 }), L));

  // ---- Check meshes
  T.show('meshcheck'); await settle();
  const mcTables = (rows, head, faults) => wgtb([
    ['head', 'uuuuu', [head || [rows.length, 1, 1, 1, 0]]],
    ['dirs', 's', [['C:\\Mods\\Rocks'], ['D:/Other/']]],
    ['rows', 'suuus', rows],
    ['faults', 'ussuus', faults || []],
  ]);
  const mcrun = async (tb) => { ENG.bytes.meshcheck_scan = tb; $('tlMcOut').value = 'D:\\Fixed'; await T.mcRun(); await settle(); return $('tlMcBody'); };
  const f1 = [[0, 'bad block count', 'NiNode', 7, 1, 'the count is wrong'], [0, 'odd link', 'NiTriShape', 2, 0, 'a guess']];
  golden('tools_mc_rows', G.sigOf(await mcrun(mcTables([['meshes\\a.nif', 0, 1, 100, ''], ['meshes\\b.nif', 1, 2, 200, 'guessed'], ['meshes\\c.nif', 0, 0, 300, ''], ['meshes\\d.nif', 1, 3, 50, 'cannot read']], [4, 1, 1, 1, 1], f1)), L));
  t.ok(d.querySelectorAll('#tlMcBody input[data-c]').length === 2, 'a box for the mendable meshes');
  $('tlMcGuess').checked = true; T.mcDraw();
  golden('tools_mc_guesses', G.sigOf($('tlMcBody'), L));
  $('tlMcGuess').checked = false;
  golden('tools_mc_sound', G.sigOf(await mcrun(mcTables([], [5, 5, 0, 0, 0])), L));
  golden('tools_mc_none', G.sigOf(await mcrun(mcTables([], [0, 0, 0, 0, 0])), L));
  golden('tools_mc_error', G.sigOf(await mcrun(new Error('Wraithguard answered 500: scan failed')), L));
  await mcrun(mcTables([['meshes\\a.nif', 0, 1, 100, '']], [1, 0, 1, 0, 0]));
  ENG.bytes.meshcheck_write = wgtb([['head', 'uu', [[1, 2]]], ['failures', 'ss', [['meshes\\x.nif', 'read-only'], ['meshes\\y.nif', 'missing']]]]);
  await T.mcWrite(); await settle();
  golden('tools_mc_failures', G.sigOf($('tlMcBody'), L));
  for (const h of H.HOSTILE) {
    const b = await mcrun(mcTables([[h.text, 0, 1, 1, h.text]], [1, 0, 1, 0, 0], [[0, h.text, h.text, 1, 0, h.text]]));
    H.inert(t, 'check meshes, ' + h.id, b, [h.text]);
    await mcrun(new Error(h.text)); H.inert(t, 'check meshes error, ' + h.id, $('tlMcBody'), [h.text]);
    await mcrun(mcTables([['meshes\\a.nif', 0, 1, 1, '']], [1, 0, 1, 0, 0]));
    ENG.bytes.meshcheck_write = wgtb([['head', 'uu', [[0, 1]]], ['failures', 'ss', [[h.text, h.text]]]]);
    await T.mcWrite(); await settle(); H.inert(t, 'check meshes failures, ' + h.id, $('tlMcBody'), [h.text]);
  }
  golden('tools_mc_hostile', G.sigOf(await mcrun(mcTables(H.HOSTILE.map((h) => [h.text, 0, 1, 1, h.text]), [10, 0, 10, 0, 0], H.HOSTILE.map((h, i) => [i, h.text, h.text, 1, 0, h.text]))), L));

  // ---- Merge settings
  T.show('mergesettings'); await settle();
  const meta = (o) => Object.assign({ exists: true, path: 'C:\\Mods\\Land\\Land.mergedlands.toml', metaTypes: ['Patch', 'Auto', 'MergedLands'], metaType: 'Auto', strategies: ['Overwrite', 'Resolve', 'Ignore'],
    layers: [{ name: 'height_map', included: true, strategy: 'Resolve' }, { name: 'vertex_colors', included: false, strategy: 'Overwrite' }, { name: 'custom', included: true, strategy: 'Ignore' }] }, o);
  const mopen = async (m, plugin) => { ENG.call.land_meta_read = m; await T.mergeOpen(plugin || 'C:\\Mods\\Land\\Land.esp'); await settle(); return $('tlMgForm'); };
  golden('tools_mg_form', G.sigOf(await mopen(meta()), L));
  golden('tools_mg_nofile', G.sigOf(await mopen(meta({ exists: false, metaType: 'Patch' })), L));
  t.ok($('tlMgType').value === 'Auto' || $('tlMgType').value === 'Patch', 'the type chosen');
  T.mods = async () => ['Land.esp', 'Other.esp', 'Odd.esp'];
  ENG.call.tools_locate = [['Land.esp', 'C:\\Mods\\Land\\Land.esp'], ['Other.esp', 'D:/Mods/Other.esp'], ['Odd.esp', '']];
  const sel = $('tlMgMine'); delete sel.dataset.filled; sel.hidden = false;
  await T.mergeMine(); await settle();
  golden('tools_mg_mine', G.sigOf(sel, L));
  for (const h of H.HOSTILE) {
    const f = await mopen(meta({ path: h.text, metaTypes: [h.text, 'Patch'], metaType: h.text, strategies: [h.text, 'Resolve'], layers: [{ name: h.text, included: true, strategy: h.text }] }), 'C:\\Mods\\' + h.text);
    H.inert(t, 'merge settings, ' + h.id, f, [h.text]);
    delete sel.dataset.filled; ENG.call.tools_locate = [[h.text, h.text], ['Ok.esp', 'C:\\ok']];
    await T.mergeMine(); await settle(); H.inert(t, 'merge settings, your mods, ' + h.id, sel, [h.text]);
  }
  golden('tools_mg_hostile', G.sigOf(await mopen(meta({ path: HS[0], metaTypes: HS, metaType: HS[1], strategies: HS, layers: H.HOSTILE.map((h) => ({ name: h.text, included: true, strategy: h.text })) }), 'C:\\Mods\\' + HS[2]), L));

  // ---- Merge to master: the plugin list, in order
  T.show('m2m'); await settle();
  $('tlM2Mode').value = 'order';
  T.m2.files = [];
  T.m2Draw();
  golden('tools_m2_none', G.sigOf($('tlM2Files'), L));
  T.m2Add(['C:\\Mods\\A.esm', 'C:\\Mods\\B.esp', 'D:/C.esp']);
  golden('tools_m2_files', G.sigOf($('tlM2Files'), L));
  $('tlM2Files').querySelector('a[data-dn="0"]').onclick({ preventDefault() {} });
  t.ok(T.m2.files[0] === 'C:\\Mods\\B.esp', 'down moves a file');
  $('tlM2Files').querySelector('a[data-rm="2"]').onclick({ preventDefault() {} });
  t.ok(T.m2.files.length === 2, 'remove takes one off');
  for (const h of H.HOSTILE) { T.m2.files = []; T.m2Add([h.text, 'Ok.esp']); H.inert(t, 'merge to master, ' + h.id, $('tlM2Files'), [h.text]); }
  T.m2.files = []; T.m2Add(HS);
  golden('tools_m2_hostile', G.sigOf($('tlM2Files'), L));

  // ---- tes3cmd: the plugin list and the record changes
  T.show('tes3cmd'); await settle();
  T.t3.files = [];
  T.t3Draw();
  golden('tools_t3_none', G.sigOf($('tlT3Files'), L));
  T.t3Add(['C:\\Mods\\A.esp', 'D:/B.esp']);
  golden('tools_t3_files', G.sigOf($('tlT3Files'), L));
  $('tlT3Files').querySelector('a[data-i="1"]').onclick({ preventDefault() {} });
  t.ok(T.t3.files.length === 1, 'remove takes one off');
  for (const h of H.HOSTILE) { T.t3.files = []; T.t3Add([h.text]); H.inert(t, 'tes3cmd files, ' + h.id, $('tlT3Files'), [h.text]); }
  T.t3.files = []; T.t3Add(HS);
  golden('tools_t3_hostile', G.sigOf($('tlT3Files'), L));
  // The changes. (A change's kind is the engine's own word: removed, changed or added.)
  const chg = (o) => Object.assign({ file: 0, row: 0, kind: 'changed', tag: 'NPC_', id: 'fargoth', nth: 0, detail: 'AIDT', key: '0:NPC_:fargoth:0' }, o);
  const t3res = (files, changes, o) => { T.t3.res = Object.assign({ run: 'r1', files, changes, sel: new Set(), kind: '' }, o); T.t3ResDraw(); return $('tlT3Res'); };
  const rbox = () => G.sigOf($('tlT3Res'), L);
  t3res([{ path: 'C:\\Mods\\A.esp', count: 3 }, { path: 'D:/B.esp', count: 1 }], [chg(), chg({ file: 0, row: 1, kind: 'removed', tag: 'STAT', id: 'rock', nth: 1, key: '0:STAT:rock:1', detail: 'whole record' }), chg({ file: 1, row: 0, kind: 'added', tag: 'CELL', id: 'Vault', key: '1:CELL:Vault:0', detail: 'FRMR' }), chg({ file: 0, row: 2, tag: 'TES3', id: 'header', key: '0:TES3:header:0' })], { sel: new Set(['0:NPC_:fargoth:0']) });
  golden('tools_t3_res', rbox());
  golden('tools_t3_res_one_kind', (T.t3.res.kind = 'removed', T.t3ResDraw(), rbox()));
  T.t3.res.kind = ''; $('tlT3ResFind').value = 'nomatch'; T.t3ResDraw();
  golden('tools_t3_res_nomatch', rbox());
  $('tlT3ResFind').value = '';
  t3res([{ path: 'C:\\Mods\\A.esp', count: 0 }], []);
  golden('tools_t3_res_undone', rbox());
  const many = []; for (let i = 0; i < 2003; i++) many.push(chg({ row: i, id: 'r' + i, key: '0:NPC_:r' + i + ':0' }));
  t3res([{ path: 'A.esp', count: 2003 }], many);
  golden('tools_t3_res_cap', rbox());
  for (const h of H.HOSTILE) {
    const b = t3res([{ path: h.text, count: 1 }, { path: 'Ok.esp', count: 1 }], [chg({ tag: h.text, id: h.text, detail: h.text, key: h.text })]);
    H.inert(t, 'tes3cmd changes, ' + h.id, b, [h.text]);
  }
  golden('tools_t3_res_hostile', (t3res(HS.map((x) => ({ path: x, count: 1 })), HS.map((x, i) => chg({ file: i, tag: x, id: x, detail: x, key: x + i, nth: i % 2 })), { sel: new Set([HS[0] + '0']) }), rbox()));

  // ---- Journal
  T.show('journal'); await settle();
  const stage = (o) => Object.assign({ index: 10, state: 'Started', plugins: ['Morrowind.esm', 'Mod.esp'], text: 'Find the thing.', conditions: ['Journal A >= 5', 'Dead = 0'], infoId: 'info1', finished: false,
    effects: [{ raw: 'Journal, \"A\", 20', conditions: ['x > 1'] }, { raw: 'Set b to 1', conditions: [] }], alsoSets: [{ target: { quest: 'B', infoId: 'infoB' }, quest: 'B', index: 10 }, { target: null, quest: 'Gone', index: 5 }],
    setBy: [{ ownerType: 'Script', ownerId: 'scr1', plugin: 'Morrowind.esm', fromBytecode: true, conditions: ['c1', 'c2'], speaker: ['Fargoth', 'Seyda'], effects: [{ raw: 'StartScript x', conditions: [] }] }, { ownerType: 'Dial', ownerId: 'topic', plugin: 'Mod.esp', fromBytecode: false, conditions: [], speaker: [], effects: [] }] }, o);
  const quests = (list) => { T.jr.data = { quests: list, counts: {} }; T.jr.quest = null; $('tlJrFind').value = ''; $('tlJrView') && ($('tlJrView').value = ''); T.drawQuests(); };
  quests([{ id: 'A', stages: [stage(), stage({ index: 20, state: '', text: '', finished: true, conditions: [], effects: [], alsoSets: [], setBy: [], infoId: 'info2' })] }, { id: 'B', stages: [] }]);
  golden('tools_jr_quests', G.sigOf($('tlJrQuests'), L));
  T.showQuest('A');
  golden('tools_jr_stages', G.sigOf($('tlJrStages'), L));
  t.ok($('tlJrQuests').querySelector('[data-q="A"]').classList.contains('on'), 'the quest shown is marked');
  $('tlJrStages').querySelector('a[data-jq]').onclick({ preventDefault() {} });
  t.ok(T.jr.quest === 'B', 'an Also sets link shows that quest');
  $('tlJrFind').value = 'zzz'; T.drawQuests();
  golden('tools_jr_none', G.sigOf($('tlJrQuests'), L));
  $('tlJrFind').value = '';
  for (const h of H.HOSTILE) {
    const x = h.text;
    quests([{ id: x, stages: [stage({ state: x, plugins: [x], text: x, conditions: [x], infoId: x, effects: [{ raw: x, conditions: [x] }],
      alsoSets: [{ target: { quest: x, infoId: x }, quest: x, index: 1 }, { target: null, quest: x, index: 2 }],
      setBy: [{ ownerType: 'Script', ownerId: x, plugin: x, fromBytecode: false, conditions: [x], speaker: [x], effects: [{ raw: x, conditions: [x] }] }] })] }]);
    H.inert(t, 'journal quests, ' + h.id, $('tlJrQuests'), [x]);
    T.showQuest(x);
    H.inert(t, 'journal stages, ' + h.id, $('tlJrStages'), [x]);
  }
  quests(HS.map((x, i) => ({ id: x, stages: [stage({ state: x, plugins: [x], text: x, conditions: [x], infoId: 'i' + i, effects: [{ raw: x, conditions: [x] }],
    alsoSets: [{ target: { quest: x, infoId: x }, quest: x, index: 1 }], setBy: [{ ownerType: 'Script', ownerId: x, plugin: x, fromBytecode: true, conditions: [x], speaker: [x], effects: [{ raw: x, conditions: [x] }] }] })] })));
  golden('tools_jr_hostile_quests', G.sigOf($('tlJrQuests'), L));
  T.showQuest(HS[0]);
  golden('tools_jr_hostile_stages', G.sigOf($('tlJrStages'), L));

  // ---- Save Check: the dependency lines
  T.show('save'); await settle();
  w.Engine.pick = async () => 'C:\\Saves\\one.omwsave';
  const svrun = async (r) => { ENG.call.tools_save_check = r; await T.saveCheck(1); await settle(); return $('tlSvDeps'); };
  golden('tools_sv_deps', G.sigOf(await svrun({ report: 'ok', saves: [{ name: 'one.omwsave', error: '', missing: [], files: ['a.esm', 'b.esp'] }, { name: 'two.omwsave', error: '', missing: ['Gone.esp', 'Other.esp'], files: [] }, { name: 'three.omwsave', error: 'not a save', missing: [], files: [] }] }), L));
  for (const h of H.HOSTILE) {
    const b = await svrun({ report: h.text, saves: [{ name: h.text, error: h.text, missing: [], files: [] }, { name: h.text, error: '', missing: [h.text], files: [] }, { name: h.text, error: '', missing: [], files: [h.text] }] });
    H.inert(t, 'save check, ' + h.id, b, [h.text]);
  }
  golden('tools_sv_hostile', G.sigOf(await svrun({ report: '', saves: HS.flatMap((x) => [{ name: x, error: x, missing: [], files: [] }, { name: x, error: '', missing: [x, x], files: [] }]) }), L));

  // ---- Remove / rename master: the masters
  T.show('masters'); await settle();
  const msrun = async (list) => { ENG.call.tools_masters = list; T.ms.path = 'C:\\Mods\\Mod.esp'; await T.loadMasters(); await settle(); return $('tlMsList'); };
  golden('tools_ms_list', G.sigOf(await msrun([['Morrowind.esm', 123456], ['Tribunal.esm', 5]]), L));
  golden('tools_ms_none', G.sigOf(await msrun([]), L));
  const acts = []; T.masterAct = (a, m) => acts.push(a + ':' + m);
  (await msrun([['Morrowind.esm', 1]])).querySelector('button[data-a="remove"]').onclick();
  t.ok(acts.join() === 'remove:Morrowind.esm', 'a master\'s button acts on its name');
  for (const h of H.HOSTILE) {
    const b = await msrun([[h.text, 1], ['Ok.esm', 2]]);
    H.inert(t, 'masters, ' + h.id, b, [h.text]);
    acts.length = 0; b.querySelector('button[data-a="preview"]').onclick();
    t.ok(acts[0] === 'preview:' + h.text, 'masters, ' + h.id + ': the name kept whole in data-m');
  }
  golden('tools_ms_hostile', G.sigOf(await msrun(HS.map((x, i) => [x, i])), L));

  // ---- Backups
  T.show('backups'); await settle();
  T.bk.rows = [];
  T.drawBackups();
  golden('tools_bk_none', G.sigOf($('tlBkBody'), L));
  T.bk.rows = [{ kind: 'sort', path: 'C:\\B\\a.esp.bak', original: 'C:\\M\\a.esp', originalExists: true }, { kind: 'clean', path: 'C:\\B\\b.esp.bak', original: 'C:\\M\\b.esp', originalExists: false }];
  T.drawBackups();
  golden('tools_bk_rows', G.sigOf($('tlBkBody'), L));
  for (const h of H.HOSTILE) { T.bk.rows = [{ kind: h.text, path: h.text, original: h.text, originalExists: false }]; T.drawBackups(); H.inert(t, 'backups, ' + h.id, $('tlBkBody'), [h.text]); }
  T.bk.rows = HS.map((x, i) => ({ kind: x, path: x, original: x, originalExists: !!(i % 2) })); T.drawBackups();
  golden('tools_bk_hostile', G.sigOf($('tlBkBody'), L));

  // ---- Lint
  T.show('lint'); await settle();
  const lint = (ws, stats, filter) => { T.lint.warnings = ws; T.lint.stats = stats; T.lint.filter = filter || 'all'; T.drawLint(); return { chips: G.sigOf($('tlLintChips'), L), body: G.sigOf($('tlLintBody'), L) }; };
  const lg = (name, r) => { golden(name + '_chips', r.chips); golden(name + '_body', r.body); };
  const ST = { scanned: 3, unreadable: 0, warnings: 3, interiorCells: 1, pathgrids: 0 };
  lg('tools_lint', lint(['[FOGBUG] Mod.esp: a cell with fog', '[EVLGMST] Mod.esp: a GMST', '[HEADER] wrong size', '[ODD KIND] something', 'no kind at all'], ST));
  lg('tools_lint_filter', lint(['[FOGBUG] a', '[HEADER] b', '[FOGBUG] c'], ST, 'FOGBUG'));
  lg('tools_lint_clean', lint([], ST));
  lg('tools_lint_unrun', lint([], null));
  lg('tools_lint_nomatch', lint(['[HEADER] b'], ST, 'TWIN'));
  for (const h of H.HOSTILE) {
    const x = h.text.replace(/\]/g, ')');
    const r = lint(['[' + x + '] ' + h.text, '[FOGBUG] ' + h.text], ST);
    H.inert(t, 'lint, ' + h.id, d.getElementById('tlLint'), [h.text]);
    void r;
  }
  lg('tools_lint_hostile', lint(HS.map((x) => '[' + x.replace(/\]/g, ')') + '] ' + x).concat(HS.map((x) => '[HEADER] ' + x)), ST));
};
