/* Path grid mode's "Test all path grids..." and "Fix all path grids..." (the Construction Set's Test/Fix all
   path grids), the links stubbed: the test shows the counts and changes nothing; the fix shows the counts,
   asks (how many grids, from which plugins), then calls the fix link and reads the loaded grids again; a
   cancel calls nothing. */
'use strict';
const { page } = require('./harness');

const DRY = {
  grids: 40, changed: 3, points: 9, removed: 7, raised: 2, empty: 1, over2000: 1,
  plugins: [{ plugin: 'Morrowind.esm', grids: 2 }, { plugin: '(this patch)', grids: 1 }],
  cells: [], warnings: [], message: '3 path grids have invalid points', done: false,
};
const DONE = Object.assign({}, DRY, { message: 'Fixed 3 path grids with invalid points', done: true });

async function setup(dry) {
  const p = page({ modules: ['src/38_wg_cellkey.js', 'src/47_wg_overlay.js', 'src/48_wg_tools.js', 'src/54_wg_pathgrid_edit.js'], html: '<div id="vpwrap"></div>', engine: () => [], answer: () => ({}) });
  const { w } = p;
  const asked = [], questions = [];
  let reads = 0, pending = 0, canEdit = true;
  w.WgEditor = {
    gridOn: false, held: new Set(), canEdit: () => canEdit, refreshPending() { pending++; }, links: () => ({}),
    projector: () => (pt => [pt[0], pt[1]]), snapPos: v => v, currentCell: () => null,
    async ask(link, body) {
      asked.push([link, body]);
      if (link === 'editPathgridsTest') return dry;
      if (link === 'editPathgridsFix') return DONE;
      if (link === 'editPathgrid') { reads++; return { grid: null, points: [], edges: [], queued: false, plugins: [] }; }
      return {};
    },
  };
  w.WgTools.specs = () => ['int:Room'];
  return { P: w.WgPath, w, asked, questions, toasts: w.__toasts, reads: () => reads, pending: () => pending, wait: p.wait, setAnswer: (yes) => { w.wgConfirm = async (m, title) => { questions.push([m, title]); return yes; }; } };
}

module.exports = async (t) => {
  // Test: the counts shown, nothing else asked, nothing changed.
  {
    const r = await setup(DRY);
    await r.P.testAll();
    t.ok(r.asked.length === 1 && r.asked[0][0] === 'editPathgridsTest', 'test asks only the dry run: ' + JSON.stringify(r.asked));
    const said = r.toasts.join(' | ');
    t.ok(/3 path grids have invalid points \(9 points: 7 removed, 2 raised\)/.test(said), 'counts shown: ' + said);
    t.ok(/1 empty, 1 over 2000 points/.test(said), 'warnings shown: ' + said);
    t.ok(r.reads() === 0, 'the loaded grids are not read again');
  }

  // Test with nothing wrong: the Construction Set's all-valid words.
  {
    const r = await setup({ grids: 5, changed: 0, points: 0, removed: 0, raised: 0, empty: 0, over2000: 0, plugins: [], cells: [], warnings: [], message: 'PathGrid test complete. All PathGrid points valid.', done: false });
    await r.P.testAll();
    t.ok(r.toasts.includes('PathGrid test complete. All PathGrid points valid.'), JSON.stringify(r.toasts));
  }

  // Fix, confirmed: the dry run, the question with the grids and plugins, then the fix, then the grids read again.
  {
    const r = await setup(DRY);
    r.setAnswer(true);
    r.P.on = true;
    await r.P.fixAll();
    t.ok(JSON.stringify(r.asked.map(a => a[0]).slice(0, 2)) === '["editPathgridsTest","editPathgridsFix"]', 'dry run, then fix: ' + JSON.stringify(r.asked.map(a => a[0])));
    t.ok(r.questions.length === 1, 'asked once');
    const q = r.questions[0] ? r.questions[0][0] : '';
    t.ok(/3 path grids will go into the patch/.test(q) && /Morrowind\.esm \(2\)/.test(q) && /\(this patch\) \(1\)/.test(q), 'the question names the grids and plugins: ' + q);
    t.ok(r.toasts.some(m => m === 'Fixed 3 path grids with invalid points (9 points)'), 'the CS words and the point count: ' + JSON.stringify(r.toasts));
    t.ok(r.reads() >= 1 && r.pending() === 1, 'the loaded grids are read again, the pending list refreshed');
  }

  // Fix, cancelled: the question is asked, the fix link is not called.
  {
    const r = await setup(DRY);
    r.setAnswer(false);
    await r.P.fixAll();
    t.ok(r.questions.length === 1, 'asked');
    t.ok(!r.asked.some(a => a[0] === 'editPathgridsFix'), 'cancel calls no fix: ' + JSON.stringify(r.asked.map(a => a[0])));
    t.ok(r.reads() === 0 && r.pending() === 0, 'nothing reloaded');
  }

  // Nothing to fix: no question, no fix.
  {
    const r = await setup({ grids: 5, changed: 0, points: 0, removed: 0, raised: 0, empty: 0, over2000: 0, plugins: [], cells: [], warnings: [], message: 'PathGrid test complete. All PathGrid points valid.', done: false });
    r.setAnswer(true);
    await r.P.fixAll();
    t.ok(r.questions.length === 0 && !r.asked.some(a => a[0] === 'editPathgridsFix'), 'no question, no fix when all are valid');
  }
};
