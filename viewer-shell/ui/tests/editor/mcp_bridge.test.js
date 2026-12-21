/* The MCP bridge's Lua scan and Test in OpenMW (src/94_wg_mcp.js `luaScan`, `test`; PLAN merge-back
   step 6): the scan read as the Lua panel reads it, the launch setups, the plan from the Editor's
   `editTestPlan` for the cell on screen (nothing started), and a run answered once OpenMW has
   started and never asking where it is. Each request is answered through `mcp_gui_answer`. */
'use strict';
const { page, EDITOR, source } = require('./harness');

module.exports = async (t) => {
  const answers = [];
  let polls = 0, needExe = false;
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editTestRun: 'run', editTestSetups: 'setups', editTestPlan: 'plan', editBuildStatus: 'st', editVerify: 'ver' },
    engine: (c, a) => {
      if (c === 'mcp_gui_answer') { answers.push(a); return {}; }
      return c === 'editor_tags' ? [['WEAP', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {};
    },
    answer: (url, b) => {
      if (url === 'pend') return [];
      if (url === 'ver') return { checked: 2, findings: [
        { level: 'error', check: 'Missing ID', tag: 'LEVI', id: 'a', path: 'items', message: 'gone' },
        { level: 'error', check: 'Sound', tag: 'SOUN', id: 'bad', path: 'sound_path', message: 'bad.wav will not play: no data' },
        { level: 'info', check: 'Archive', tag: '', id: 'M.bsa', path: '', message: '1 loose file shadows an entry' }] };
      if (url === 'setups') return { setups: { Mine: { content: ['A.esp'], script: 'tgm' } }, use: 'Mine' };
      if (url === 'plan') return { exe: '/g/openmw', cell: b.cell || null, setup: 'Mine', content: ['A.esp'], setup_script: 'tgm', script: null, command: '$ openmw', plugin: '/t/x.esp', summary: { records: 1 } };
      if (url === 'run') {
        if (needExe) throw new Error('Wraithguard answered 400: needExe: Where is OpenMW? Choose openmw.exe (or the folder it is in)');
        return { job: 5 };
      }
      if (url === 'st') {
        polls++;
        const result = { output: 'x.esp', records: 1, pid: 77, note: '' };
        return polls === 1 ? { job: 5, state: 'running', lines: [], total: 0, result: null, error: null }
          : polls === 2 ? { job: 5, state: 'running', lines: [], total: 0, result, error: null }
            : { job: 5, state: 'done', lines: [], total: 0, result: { ...result, exit: 0 }, error: null };
      }
      return {};
    },
  });
  const { w } = p;
  w.eval(source('src/94_wg_mcp.js').replace(/^const WgMcp=/m, 'var WgMcp='));
  const M = w.WgMcp, E = w.WgEditor;
  const ask = async (op, args) => {
    answers.length = 0;
    await M.request({ id: 1, op, args });
    t.ok(answers.length === 1 && answers[0].id === 1, op + ': answered once through mcp_gui_answer');
    return answers[0];
  };

  // The Lua scan, read as the panel reads it.
  const unpack0 = w.unpackTables;
  w.unpackTables = (b) => b && b.head ? b : unpack0(b);
  const bytes0 = w.Engine.bytes.bind(w.Engine);
  w.Engine.bytes = async (c, a) => c === 'lua_scan'
    ? { head: [[1, '0.49.0', 76, 0, '', 'note', 'report']], scripts: [['scripts/a.lua', 'f', 1, 1, '', 0]], script_flags: [[0, 'GLOBAL']], script_handlers: [[0, 'onUpdate']], findings: [['scripts/a.lua', 'error', 'e1', 3, 'broken']] }
    : bytes0(c, a);
  let r = await ask('lua', {});
  const scan = JSON.parse(r.text);
  t.ok(r.ok && scan.openmw === '0.49.0' && scan.scripts[0].flags[0] === 'GLOBAL' && scan.findings[0].message === 'broken', 'the scan: ' + r.text);

  // Verify: only the findings the server cannot make (sounds, the archives' dates), in the server's shape.
  await E.enter();
  r = await ask('verify', {});
  const ver = JSON.parse(r.text);
  t.ok(r.ok && ver.checked === 2 && ver.sound.length === 1 && ver.sound[0].field === 'sound_path' && ver.sound[0].id === 'bad' && ver.archive.length === 1 && ver.archive[0].id === 'M.bsa', 'verify: ' + r.text);
  E.leave();

  // No Editor links (the Editor not open on an install): the test refuses and says what to do.
  const own = E._ownLinks; E._ownLinks = {};
  r = await ask('test', { step: 'setups' });
  t.ok(!r.ok && /Editor open/.test(r.text), 'no Editor: ' + r.text);
  r = await ask('verify', {});
  t.ok(!r.ok && /Editor open/.test(r.text), 'verify, no Editor: ' + r.text);
  E._ownLinks = own;

  await E.enter();
  w.App._scene = { cells: [{ kind: 'int', name: 'Vault' }], origin: [0, 0] };
  r = await ask('test', { step: 'setups' });
  t.ok(r.ok && JSON.parse(r.text).use === 'Mine', 'the setups: ' + r.text);
  p.posts.length = 0;
  r = await ask('test', { step: 'plan' });
  const plan = JSON.parse(r.text);
  t.ok(r.ok && plan.cell === 'Vault' && plan.cell_label === 'Vault' && plan.exe === '/g/openmw', 'the plan, in the cell on screen: ' + r.text);
  t.ok(p.posts.every(x => x[0] === 'plan'), 'a plan starts nothing: ' + JSON.stringify(p.posts));

  // A run answers once OpenMW has started, not when it closes, and the game closing later is the page's own toast.
  p.posts.length = 0;
  r = await ask('test', { step: 'run' });
  const run = JSON.parse(r.text);
  t.ok(r.ok && run.started === true && run.pid === 77 && run.records === 1, 'started: ' + r.text);
  t.ok(p.posts.some(x => x[0] === 'run' && x[1].cell === 'Vault'), 'the Editor\'s own link, in the cell on screen');
  await p.wait(1500);
  t.ok(!E._testing, 'the page followed the game to its end');

  // OpenMW not found: an error, and the page does not ask the person where it is.
  needExe = true; polls = 0;
  r = await ask('test', { step: 'run' });
  t.ok(!r.ok && /needExe: Where is OpenMW/.test(r.text), 'refused: ' + r.text);
  t.ok(!p.d.querySelector('.edAskBg'), 'no question put to the person');
  r = await ask('test', { step: 'nope' });
  t.ok(!r.ok, 'an unknown step');
  E.leave();
};
