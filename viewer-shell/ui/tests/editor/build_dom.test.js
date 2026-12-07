/* The Editor's Verify, Launch setups, Pending changes and Build patch panels (src/50_wg_editor_build.js):
   the check selector, the findings table with its mend-all control, the setup form, the pool list and
   the build's error and done lines, kept as golden files made on the string-built code (DOM API slice,
   DOM-API-PLAN.md); and every string from data (check names, ids, problem text, setup and plugin names,
   notes, error messages) shown as text. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };

module.exports = async (t) => {
  const A = { ver: null, setups: { setups: {}, use: '' }, pend: [], fail: null, st: null, check: { path: '', exists: false, inOrder: false }, info: null };
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editVerify: 'ver', editLandMend: 'mend', editTestSetups: 'setups',
      editBuild: 'b', editBuildInfo: 'info', editBuildCheck: 'check', editBuildStatus: 'st' },
    engine: (c) => c === 'editor_tags' ? [['NPC_', 1], ['LAND', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url, b) => {
      if (A.fail && ['ver', 'info', 'st'].includes(url)) throw new Error(A.fail);
      if (url === 'pend') return A.pend;
      if (url === 'ver') return A.ver;
      if (url === 'mend') return { mended: 2, left: 0, clamped: 0 };
      if (url === 'setups') {
        if (b.setups) A.setups.setups = b.setups;
        if ('use' in b) A.setups.use = b.use;
        return A.setups;
      }
      if (url === 'info') return A.info;
      if (url === 'check') return A.check;
      if (url === 'b') return { job: 7 };
      if (url === 'st') return A.st;
      return {};
    },
  });
  const { w, d } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const hostile = H.HOSTILE.map((h) => h.text);
  const all = hostile.join(' | ');

  // ---- Verify: the check selector and the findings table ----------------------------------------------
  const F = (o) => Object.assign({ level: 'error', check: 'Missing ID', tag: 'NPC_', id: 'fargoth', path: 'script', message: 'names NoSuch' }, o);
  const verify = async (v) => {
    A.ver = v; A.fail = null; await E.showVerify();
    return { body: G.sigOf(d.getElementById('edVerBody'), L), sel: G.sigOf(d.getElementById('edVerCheck'), L) };
  };
  const vgold = (name, r) => { golden(name + '_body', r.body); golden(name + '_sel', r.sel); };
  vgold('build_ver_two', await verify({ checked: 3, findings: [F({}), F({ level: 'warning', check: 'Leveled list', tag: 'ZZZZ', id: 'l_gold', path: 'items', message: 'empty' })] }));
  let body = d.getElementById('edVerBody'), sel = d.getElementById('edVerCheck');
  t.ok(body.querySelectorAll('table.edVerTable > tbody > tr').length === 2 && sel.options.length === 3 && !body.querySelector('#edVerMendAll'), 'two rows, three options, no mend-all');
  t.ok(/3 records checked: 1 error, 1 warning/.test(body.textContent), 'counted: ' + body.textContent.slice(0, 60));
  vgold('build_ver_one', await verify({ checked: 1, findings: [F({ level: 'warning' })] }));
  // A note (level info) is not counted as a warning, and has its own mark.
  await verify({ checked: 2, findings: [F({ level: 'warning' }), F({ level: 'info', check: 'Required ID' })] });
  body = d.getElementById('edVerBody');
  t.ok(/2 records checked: 0 errors, 1 warning, 1 note/.test(body.textContent) && body.querySelector('tr.info td').textContent === '\u2139', 'a note: counted apart, its own mark: ' + body.textContent.slice(0, 70));
  vgold('build_ver_none', await verify({ checked: 0, findings: [] }));
  t.ok(!body.querySelector('table') && /No edited records to check/.test(body.textContent) && /nothing found/.test(body.textContent), 'empty: no table');
  vgold('build_ver_checked_none_found', await verify({ checked: 5, findings: [] }));
  // A filter: the chosen check is kept over a re-read (its option is the selected one).
  await verify({ checked: 3, findings: [F({}), F({ check: 'Leveled list', level: 'warning' }), F({ check: 'Leveled list', level: 'warning', id: 'b' })] });
  sel.value = 'Leveled list'; sel.onchange();
  t.ok(body.querySelectorAll('tbody tr').length === 2, 'filtered by check');
  golden('build_ver_filtered', G.sigOf(body, L));
  await E.showVerify();
  t.ok(sel.value === 'Leveled list' && sel.querySelector('option[selected]'), 'the chosen check stays chosen');
  golden('build_ver_filtered_sel', G.sigOf(sel, L));
  sel.value = ''; sel.onchange();
  // Torn borders: one cell has a Mend button per row; two or more have the mend-all control too.
  const torn = (id, m) => F({ level: 'warning', check: 'Land', tag: 'LAND', id, path: 'heights', message: 'the border with ' + (m || 'the east') });
  vgold('build_ver_torn_one', await verify({ checked: 1, findings: [torn('(1, 2)'), torn('(1, 2)', 'the north')] }));
  t.ok(!d.getElementById('edVerMendAll') && body.querySelectorAll('button[data-mend]').length === 2, 'one cell: Mend buttons, no mend-all');
  vgold('build_ver_torn_many', await verify({ checked: 4, findings: [torn('(1, 2)'), torn('(2, 2)'), F({}), torn('(3, 2)')] }));
  const ma = d.getElementById('edVerMendAll');
  t.ok(ma && /Mend all borders \(3\)/.test(ma.textContent) && ma.parentNode.classList.contains('hint') && ma.parentNode.lastElementChild === ma, 'the mend-all control is last in the head');
  p.posts.length = 0;
  ma.onclick(); await p.wait(30);
  t.ok(p.posts.filter((x) => x[0] === 'mend').map((x) => x[1].cell).join('|') === '(1, 2)|(2, 2)|(3, 2)', 'mend-all sends every cell: ' + JSON.stringify(p.posts.filter((x) => x[0] === 'mend')));
  p.posts.length = 0;
  d.querySelector('#edVerBody button[data-mend="1"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await p.wait(30);
  t.ok(JSON.stringify(p.posts.filter((x) => x[0] === 'mend').map((x) => x[1])) === '[{"cell":"(2, 2)"}]', 'a Mend button sends its row\'s cell');
  // Findings that lack fields: what is missing is nothing in a cell (a missing level is an empty class).
  vgold('build_ver_missing', await verify({ checked: 2, findings: [{ tag: 'NPC_', id: 'x' }, { level: 'error', check: 'C', id: 'y', path: null, message: null }, { level: 'warning' }] }));
  // Hostile: check names, ids, paths, messages, tags and levels as text.
  const hf = hostile.map((x, i) => F({ level: i % 2 ? x : 'error', check: x, tag: x, id: x, path: x, message: x }));
  const hr = await verify({ checked: 10, findings: hf.concat([torn(hostile[0], hostile[1]), torn(hostile[1], hostile[2])]) });
  H.inert(t, 'verify', d.getElementById('edVerifyPanel'), hostile);
  vgold('build_ver_hostile', hr);
  t.ok([...d.querySelectorAll('#edVerCheck option')].some((o) => o.value === hostile[0].trim()) && d.querySelectorAll('#edVerBody tbody tr[title^="Double-click: open "]').length === 12, 'options and titles from the data');
  // Choose a hostile check, then read again.
  sel = d.getElementById('edVerCheck'); sel.value = hostile[0]; sel.onchange(); await E.showVerify();
  H.inert(t, 'verify, filtered', d.getElementById('edVerifyPanel'), [hostile[0]]);
  golden('build_ver_hostile_filtered', G.sigOf(d.getElementById('edVerBody'), L));
  // The read fails: the message, with Wraithguard's prefix taken off, as text.
  for (const h of H.HOSTILE) {
    A.fail = 'Wraithguard answered 400: ' + h.text; const r = await E.showVerify();
    t.ok(r === null && d.querySelector('#edVerBody .hint.edBad'), 'verify, ' + h.id + ': the error hint');
    H.inert(t, 'verify error, ' + h.id, d.getElementById('edVerBody'), [h.text]);
  }
  golden('build_ver_error', G.sigOf(d.getElementById('edVerBody'), L));
  A.fail = 'plain failure'; await E.showVerify();
  golden('build_ver_error_plain', G.sigOf(d.getElementById('edVerBody'), L));
  A.fail = null;

  // ---- Launch setups -------------------------------------------------------------------------------
  const setups = async (s, pick) => { A.setups.setups = s.setups; A.setups.use = s.use; await E.showSetups(pick); return G.sigOf(d.getElementById('edSetBody'), L); };
  golden('build_set_none', await setups({ setups: {}, use: '' }));
  let sb = d.getElementById('edSetBody');
  t.ok(sb.querySelector('#edSetPick').value === '' && !sb.querySelector('#edSetDel') && !sb.querySelector('#edSetUse').checked, 'none yet: a new one, no Delete');
  const two = { setups: { Zed: { content: ['A.esp', 'B.esp'], script: 'tgm\nplayer->additem gold_001 1000' }, Alpha: { content: [], script: '' } }, use: 'Zed' };
  golden('build_set_use', await setups(two));
  t.ok(sb.querySelector('#edSetUse').checked === (sb.querySelector('#edSetPick').value === 'Zed') && sb.querySelector('#edSetDel'), 'the used setup: checked, with Delete');
  golden('build_set_pick', await setups(two, 'Alpha'));
  t.ok(sb.querySelector('#edSetPick').value === 'Alpha' && !sb.querySelector('#edSetUse').checked && sb.querySelector('#edSetName').value === 'Alpha', 'a picked one, not used');
  golden('build_set_unknown', await setups(two, 'Ghost'));
  t.ok(sb.querySelector('#edSetName').value === 'Ghost' && sb.querySelector('#edSetDel'), 'an unknown pick: its name, no option chosen');
  golden('build_set_newpick', await setups(two, ''));
  t.ok(sb.querySelector('#edSetPick').value === '' && !sb.querySelector('#edSetDel'), 'the empty pick is the new setup');
  // A script that starts with a newline: markup drops the first one in a textarea.
  golden('build_set_newline', await setups({ setups: { N: { content: ['\nfirst', 'second'], script: '\nstart' } }, use: '' }));
  t.ok(sb.querySelector('#edSetScript').value === 'start' && sb.querySelector('#edSetContent').value === 'first\nsecond', 'a leading newline of a textarea is dropped');
  golden('build_set_newline_crlf', await setups({ setups: { N: { content: [], script: '\r\nstart' } }, use: '' }));
  t.ok(sb.querySelector('#edSetScript').value === 'start', 'CRLF too');
  // The wiring after the swap: the picker redraws, Save keeps, Delete drops.
  await setups(two);
  const pk = sb.querySelector('#edSetPick'); pk.value = 'Alpha'; pk.onchange({ target: pk });
  t.ok(sb.querySelector('#edSetName').value === 'Alpha', 'the picker redraws');
  sb.querySelector('#edSetName').value = 'Beta'; sb.querySelector('#edSetContent').value = ' C.esp\n\nD.esp '; sb.querySelector('#edSetUse').checked = true;
  await sb.querySelector('#edSetSave').onclick();
  t.ok(JSON.stringify(A.setups.setups.Beta) === '{"content":["C.esp","D.esp"],"script":""}' && A.setups.use === 'Beta' && !A.setups.setups.Alpha, 'Save keeps it: ' + JSON.stringify(A.setups));
  t.ok(sb.querySelector('#edSetPick').value === 'Beta' && sb.querySelector('#edSetUse').checked, 'shown as saved');
  await sb.querySelector('#edSetDel').onclick();
  t.ok(!A.setups.setups.Beta, 'Delete drops it');
  // Hostile: names, files, script.
  const hs = {}; hostile.forEach((x, i) => { hs[x] = { content: [x, hostile[(i + 1) % hostile.length]], script: x }; });
  golden('build_set_hostile', await setups({ setups: hs, use: hostile[2] }));
  H.inert(t, 'setups', d.getElementById('edSetupsPanel'), hostile.map((x) => x.trim()).filter((x) => !/\n/.test(x)));
  t.ok(sb.querySelector('#edSetName').value === hostile[2].replace(/[\r\n]/g, '') && sb.querySelector('#edSetUse').checked, 'a hostile name held whole in the field');
  t.ok([...sb.querySelectorAll('#edSetPick option')].map((o) => o.textContent).filter(Boolean).length === 10 + 1, 'every name an option');
  golden('build_set_hostile_pick', await setups({ setups: hs, use: '' }, hostile[9]));
  H.inert(t, 'setups, picked', d.getElementById('edSetupsPanel'), [hostile[9].split('\n')[0]]);
  t.ok(sb.querySelector('#edSetScript').value === hostile[9] && sb.querySelector('#edSetContent').value === hostile[9] + '\n' + hostile[0], 'multiline held whole in the textareas');

  // ---- Pending changes -----------------------------------------------------------------------------
  const pend = async (list) => { A.pend = list; await E.showPending(); return G.sigOf(d.getElementById('edPendBody'), L); };
  golden('build_pend_empty', await pend([]));
  const pb = d.getElementById('edPendBody');
  const mixed = [
    { tag: 'WEAP', type: 'Weapon', id: 'iron sword', whole: 'A.esp', changes: [] },
    { tag: 'NPC_', type: 'Npc', id: 'fargoth', changes: [{ path: 'name', value: 'Fargoth' }, { path: 'script', plugin: 'B.esp' }, { path: 'gone', value: null }, { path: 'n', value: 3 }, { path: 'o', value: { a: [1, '2'] } }] },
    { type: 'Reference', id: 'lamp', ref: { cell: '(1, 2)', origin: 'M.esm', refr: 7 }, changes: [{ path: 'pos', value: [1, 2, 3] }] },
    { type: 'Reference', id: 'crate', new: { cell: '(1, 2)', uid: 'u1', id: 'crate' }, changes: [{ path: 'x', value: null }, { path: 'y', value: 1 }] },
    { type: 'Odd', id: 'nothing', changes: [] },
    { tag: 'ZZZZ', type: 'Zed', id: 'a "quoted" <id>', changes: [{ path: 'p', value: undefined }, { path: 'q' }] },
  ];
  golden('build_pend_mixed', await pend(mixed));
  t.ok(pb.querySelectorAll('[data-open]').length === 3 && pb.querySelectorAll('[data-ref]').length === 2 && pb.querySelector('#edBuildHere'), 'open buttons for tag, ref, new; the build button');
  const opened = []; E.openRecord = (a, b2) => opened.push(['rec', a, b2]); E.openRef = (r) => opened.push(['ref', r]);
  pb.querySelector('[data-open="NPC_"]').onclick(); pb.querySelector('[data-ref]').onclick(); pb.querySelectorAll('[data-ref]')[1].onclick();
  t.ok(JSON.stringify(opened) === '[["rec","NPC_","fargoth"],["ref",{"cell":"(1, 2)","origin":"M.esm","refr":7}],["ref",{"cell":"(1, 2)","uid":"u1"}]]', 'the buttons open: ' + JSON.stringify(opened));
  let built = 0; const sb0 = E.showBuild; E.showBuild = () => { built++; }; pb.querySelector('#edBuildHere').onclick(); E.showBuild = sb0;
  t.ok(built === 1, 'Build patch... opens the build panel');
  const hp = hostile.map((x, i) => ({ tag: i % 2 ? x : 'NPC_', type: x, id: x, whole: i % 3 ? x : null,
    changes: [{ path: x, value: x }, { path: x, plugin: x }], ref: i % 4 === 1 ? { cell: x, origin: x, refr: i } : null, new: i === 2 ? { cell: x, uid: x, id: x } : null }));
  golden('build_pend_hostile', await pend(hp));
  H.inert(t, 'pending', d.getElementById('edPend'), hostile);
  t.ok([...pb.querySelectorAll('[data-open]')].every((b, i) => b.dataset.id === hp[i].id && b.dataset.open === hp[i].tag), 'tags and ids held whole in the data');
  golden('build_pend_missing', await pend([{ type: 'Bare', changes: [{}] }, { tag: 'T', changes: [{ path: 'a' }], whole: 'W.esp' }, { id: 'only', changes: [] }]));
  golden('build_pend_hostile_ref', await pend(hostile.map((x, i) => ({ type: x, id: x, ref: { cell: x, origin: x, refr: i }, changes: [] }))));
  t.ok([...pb.querySelectorAll('[data-ref]')].every((b, i) => JSON.parse(b.dataset.ref).origin === hostile[i]), 'a ref held whole in its data');
  A.pend = [];

  // ---- Build patch: the error and done lines -------------------------------------------------------
  A.info = { summary: { records: 1, whole: 1 }, folders: [], defaultName: 'p.esp', suggested: 'C:/p.esp', last: null, order: [] };
  A.check = { path: '', exists: false, inOrder: false };
  A.fail = 'Wraithguard answered 400: ' + all; await E.showBuild();
  t.ok(d.querySelector('#edBuildBody .hint') && d.querySelector('#edBuildBody .hint').textContent === all.replace(/^Wraithguard answered 400:\s*/, ''), 'the info read fails: the message');
  H.inert(t, 'build info error', d.getElementById('edBuild'), hostile);
  golden('build_info_error', G.sigOf(d.getElementById('edBuildBody'), L));
  A.fail = null; await E.showBuild();
  const doneOf = () => d.getElementById('edBuildDone');
  const run = async (st) => { A.st = Object.assign({ job: 7, state: 'done', lines: [], total: 0, result: null, error: null }, st); await E.build(); return G.sigOf(doneOf(), L); };
  const res = (o) => Object.assign({ output: 'C:/out/p.esp', records: 2, note: '', backup: null }, o);
  golden('build_done_plain', await run({ result: res({}) }));
  t.ok(doneOf().querySelector('.hint.edGood') && doneOf().querySelector('#edBuildPreview') && doneOf().querySelector('#edBuildCopy') && !doneOf().querySelector('#edBuildReload'), 'done, no backup: preview and copy');
  golden('build_done_note', await run({ result: res({ note: 'Appended to the file.\nTwo records were new.\n\nBackup kept.', backup: 'p.bak' }) }));
  t.ok(doneOf().querySelectorAll('.hint.edGood br').length === 3 && doneOf().querySelector('#edBuildReload'), 'a note\'s newlines are line breaks; the reload button with a backup');
  golden('build_done_note_hostile', await run({ result: res({ note: all, backup: 'p.bak' }) }));
  H.inert(t, 'build note', doneOf(), hostile);
  golden('build_done_note_missing', await run({ result: res({ note: null }) }));
  const prev = doneOf().querySelector('#edBuildPreview'), cp = doneOf().querySelector('#edBuildCopy');
  t.ok(typeof prev.onclick === 'function' && typeof cp.onclick === 'function', 'preview and copy are wired');
  golden('build_failed_msg', await run({ state: 'failed', error: all }));
  H.inert(t, 'build error', doneOf(), hostile);
  t.ok(doneOf().querySelector('.hint.edBad'), 'the build error line');
  golden('build_failed_default', await run({ state: 'failed', error: null }));
  t.ok(/The build did not finish/.test(doneOf().textContent), 'no message: the default');

  // ---- Build patch: the summary, what it carries, where it goes ------------------------------------
  // (drawBuild: the hint, the folding sections, the carries table, the plugin picker, the path, the chips,
  // the state line, the Append/Replace radios, the write and refresh buttons.)
  const drawn = async (info, list, o = {}) => {
    A.info = info; A.pend = list; A.fail = null; A.check = o.check || { path: '', exists: false, inOrder: false };
    E._edPlugins = o.plugins || []; E._buildPath = o.path || ''; E._bSel = o.sel || new Set(); E._buildOwn = undefined;
    w.localStorage.setItem('wgEditorActive', o.active || '');
    const was = w.WgUI.state().sections; for (const k of Object.keys(was)) delete was[k];
    await E.showBuild(); await p.wait(30);
    return G.sigOf(d.getElementById('edBuildBody'), L);
  };
  const bb = () => d.getElementById('edBuildBody');
  const INFO = (o) => Object.assign({ summary: { records: 1, whole: 1 }, folders: [], defaultName: 'p.esp', suggested: 'C:/p.esp', last: null, order: [] }, o);
  golden('build_draw_none', await drawn(INFO({ summary: {} }), []));
  t.ok(/Nothing is waiting in the pool/.test(bb().querySelector('.hint').textContent) && bb().querySelector('#edBuildGo').disabled && /Nothing yet\./.test(bb().textContent) && !bb().querySelector('#edBuildActive') && !bb().querySelector('.edChips'), 'an empty pool: no table, no picker, no chips, Write disabled');
  golden('build_draw_one', await drawn(INFO({}), [mixed[0]]));
  t.ok(/^1 record to write: 1 whole record\.$/.test(bb().querySelector('.hint').textContent) && !bb().querySelector('#edBuildGo').disabled && bb().querySelector('#edBuildMode').hidden === true, 'one record, singular; Write enabled');
  const folders = ['C:\\Mods\\Data Files\\', '/home/x/data', 'D:\\a\\very\\long\\folder\\name\\that\\goes\\on\\and\\on\\and\\on\\it', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9'];
  const many = INFO({ summary: { records: 5, whole: 1, merged: 2, new_records: 1, refs: 1, new_refs: 1 }, folders, last: 'C:/last.esp' });
  const plugs = [['Morrowind.esm', 'C:/M.esm'], ['B.esp', 'C:/B.esp'], ['Other.esp', '']];
  golden('build_draw_many', await drawn(many, mixed, { plugins: plugs, active: 'b.esp', sel: new Set([E.pendKey(mixed[1])]) }));
  t.ok(bb().querySelectorAll('.edChips button').length === 8 && bb().querySelector('#edBuildActive').value === 'B.esp' && bb().querySelectorAll('tr.sel').length === 1 && /\(1\)/.test(bb().querySelector('#edBuildDel').textContent), 'eight chips, the active plugin chosen, one row selected');
  t.ok(bb().querySelector('#edBuildPath').value === 'C:/B.esp' && bb().querySelectorAll("[data-bdrop]").length === 5 && bb().querySelectorAll('[data-bopen]').length === 6, 'the active plugin\'s path, a drop button for the five that can');
  golden('build_draw_active_none', await drawn(many, mixed, { plugins: plugs, active: 'ghost.esp' }));
  golden('build_draw_path', await drawn(many, mixed, { plugins: plugs, path: 'C:/mine.esp', check: { path: 'C:/mine.esp', exists: true, inOrder: false } }));
  t.ok(/already/.test(bb().querySelector('#edBuildState').textContent) && bb().querySelector('#edBuildMode').hidden === false && bb().querySelector('#edBuildInPlace').hidden === true, 'a file there: append or replace');
  golden('build_draw_inplace', await drawn(many, mixed, { plugins: plugs, path: 'C:/B.esp', check: { path: 'C:/B.esp', exists: true, inOrder: true } }));
  t.ok(bb().querySelector('#edBuildInPlace').hidden === false && bb().querySelector('input[name="edBuildMode"][value="inplace"]').checked, 'in the load order: edit in place, chosen');
  golden('build_draw_new', await drawn(many, mixed, { path: 'C:/new.esp', check: { path: 'C:/new.esp', exists: false, inOrder: true } }));
  const missing = [{ type: 'Gone', tag: 'NPC_', id: 'x', missing: true, changes: [{}] }, { type: 'Bare', changes: [] }, { tag: 'T', id: 'y', changes: [{}, {}], missing: true }];
  golden('build_draw_missing', await drawn(INFO({ summary: { records: 1, merged: 1 }, last: 'L' }), missing, { sel: new Set([E.pendKey(missing[2])]) }));
  t.ok(bb().querySelectorAll('td.from[style]').length === 2 && bb().querySelectorAll('td.from[title]').length === 2, 'a changed record the plugin no longer has: warned');
  const hinfo = INFO({ summary: { records: 3, whole: 3 }, folders: hostile.concat([all]), last: all, defaultName: all, suggested: all });
  const hplugs = hostile.map((x, i) => [x, i % 2 ? x : 'C:/' + i]);
  golden('build_draw_hostile', await drawn(hinfo, hp, { plugins: hplugs, active: hostile[3], check: { path: '', exists: true, inOrder: true } }));
  H.inert(t, 'build summary', d.getElementById('edBuild'), hostile.map((x) => x.trim()).filter((x) => !/\n/.test(x)));
  t.ok([...bb().querySelectorAll('#edBuildActive option')].map((o) => o.value).slice(1).join('|') === hplugs.map((x) => x[0]).join('|') && bb().querySelector('#edBuildActive').value === hostile[3], 'plugin names held whole as option values; the active one chosen');
  t.ok([...bb().querySelectorAll('.edChips button')].map((b) => b.dataset.bpath).join('\u0001') === [all].concat(hostile.concat([all]).slice(0, 7).map((f) => f.replace(/[\\/]+$/, '') + (f.includes('\\') ? '\\' : '/') + all)).join('\u0001'), 'chips hold their paths whole');
  golden('build_draw_hostile_path', await drawn(hinfo, hp, { path: hostile[2] + hostile[3], check: { path: '', exists: false, inOrder: false } }));
  t.ok(bb().querySelector('#edBuildPath').value === (hostile[2] + hostile[3]), 'a hostile path held whole in its field');
  A.info = INFO({}); A.pend = []; A.check = { path: '', exists: false, inOrder: false }; E._edPlugins = []; E._buildPath = ''; E._bSel = new Set();
  E.leave();
};
