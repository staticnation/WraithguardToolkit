/* Connecting again to the open install (13_mo2.js `reopenInstall`): the connect stands the cell side down
   (`unloadForSwitch`: the cell controls hidden, the cell forgotten), so the reconnect puts it back as the start does,
   on the cell that was open - the Editor's "read the load order again" (after Build patch, and when the plugin being
   edited changes) and the Load order page's preview all went without, and the Cell section stayed empty. */
'use strict';
const { page } = require('./harness');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const mk = (connect) => {
    const p = page({ modules: ['src/13_mo2.js'] });
    p.d.body.insertAdjacentHTML('beforeend', '<select id="pvMode"><option value="cell">cell</option><option value="mesh">mesh</option></select>');
    p.w.eval("window.__log=[]; window.App=window.App||{}; App.cellSel='was-cell';"
      + "window.openInstall=async(...a)=>{ __log.push(['open', a]); App.cellSel=null; return " + connect + "; };"
      + "window.WgCoverage={load(){ __log.push(['coverage']); }};"
      + "window.syncCellButton=()=>{ __log.push(['button']); }; window.schedulePreview=()=>{ __log.push(['preview', App.cellSel]); };"
      + "window.openCellPicker=()=>{ __log.push(['picker']); };"
      + "document.querySelector('#pvMode').value='mesh'; document.querySelector('#pvMode').onchange=()=>{ __log.push(['mode', document.querySelector('#pvMode').value]); };");
    return p;
  };
  const names = p => p.w.__log.map(x => x[0]).join(',');

  // The cell that was open comes back, with the controls and the coverage.
  {
    const p = mk('{ok:1}');
    const r = await p.w.reopenInstall('openmw', 'C:/x/openmw.cfg', null, null);
    t.ok(r && r.ok === 1, 'answers what openInstall does');
    t.ok(names(p) === 'open,coverage,mode,button,preview', 'the cell side is put back: ' + names(p));
    t.ok(p.w.__log[2][1] === 'cell' && p.w.__log[4][1] === 'was-cell', 'the mode is the cell mode, and the cell that was open is the one drawn: ' + JSON.stringify(p.w.__log));
    t.ok(p.w.__log[0][1].length === 5 && p.w.__log[0][1][4] === undefined, 'the connect is the same call');
  }
  // No cell was open: the Editor's reconnect leaves its page alone, the map's opens the picker.
  {
    const p = mk('{ok:1}'); p.w.eval("App.cellSel=null;");
    p.w.eval("window.openInstall=async(...a)=>{ __log.push(['open']); return {ok:1}; };");
    await p.w.reopenInstall('openmw', 'C:/x/openmw.cfg', null, null);
    t.ok(!names(p).includes('picker') && !names(p).includes('preview') && names(p).includes('mode'), 'no cell was open, no picker asked for: ' + names(p));
    const q = mk('{ok:1}'); q.w.eval("App.cellSel=null; window.openInstall=async(...a)=>{ __log.push(['open']); return {ok:1}; };");
    await q.w.reopenInstall('openmw', 'C:/x/openmw.cfg', null, null, 'C:/x/openmw.preview.cfg', { picker: true });
    t.ok(names(q).endsWith('picker'), 'the map\'s reconnect opens the picker when there was no cell: ' + names(q));
  }
  // A connect that failed restores nothing.
  {
    const p = mk('null');
    const r = await p.w.reopenInstall('openmw', 'C:/x/openmw.cfg', null, null);
    t.ok(!r && names(p) === 'open', 'a failed connect puts nothing back: ' + names(p));
  }
  // The three places that reconnect go through it (a plain openInstall there leaves the Cell section empty).
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');
  for (const f of ['50_wg_editor_build.js', '50_wg_editor_record.js', '59_wg_loadorder.js']) {
    const s = src(f);
    t.ok(/await reopenInstall\(/.test(s) && !/await openInstall\(/.test(s), f + ' reconnects with reopenInstall');
  }
};
