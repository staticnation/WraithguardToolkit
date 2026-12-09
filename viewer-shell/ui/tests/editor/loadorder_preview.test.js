/* The Load order page (59_wg_loadorder.js): the map reads the load order from the openmw.cfg on
   disk, which only Export writes, so what was added on the page (a plugin dropped in, its
   folder) did not show on the map. Leaving the page with lists the map has not loaded connects
   the map to a preview of them (`loadorder_preview_cfg`, then `open_install` with `cfgOverride`);
   nothing changed, or already loaded, connects nothing. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const mk = () => {
    const calls = [];
    const p = page({
      modules: ['src/13_mo2.js', 'src/59_wg_loadorder.js'],
      engine: (c, a) => { calls.push([c, a]); if (c === 'loadorder_preview_cfg') return { path: 'C:/Docs/openmw.preview.cfg' }; return {}; },
    });
    const L = p.w.WgLoadOrder;
    L.build();
    p.d.querySelector('#lo_cfg').value = 'C:/Docs/openmw.cfg';
    p.w.toast = () => {};
    p.w.eval("window.VFS=window.VFS||{}; VFS.connected=true; window.__opened=[]; window.openInstall=async(...a)=>{ window.__opened.push(a); return {ok:1}; };");
    p.w.__WG_VIEW__ = { cfg: 'C:/Docs/openmw.cfg' };
    L.plan = { baseOrder: ['Morrowind.esm', 'A.esp'], finalOrder: ['Morrowind.esm', 'A.esp'], dataOrder: ['data="/g/a"'], dataResult: [['data="/g/a"', false, null]], subset: [] };
    L.content = [{ name: 'Morrowind.esm', on: true }, { name: 'A.esp', on: true }];
    L.data = [{ line: 'data="/g/a"', on: true }];
    L._baseSig = JSON.stringify([L.plan.baseOrder, L.plan.dataOrder]);
    return { p, L, calls };
  };

  // Nothing changed: the map already has this.
  {
    const { p, L } = mk();
    await L.previewConnect();
    t.ok(p.w.__opened.length === 0, 'a page that is what the cfg holds connects nothing');
  }
  // A plugin and its folder dropped in: the map is connected to the preview, as the same install.
  {
    const { p, L, calls } = mk();
    L.content.push({ name: 'Dropped.esp', on: true, isNew: true });
    L.data.push({ line: 'data="/g/dropped"', on: true, isNew: true });
    p.w.eval("window.App=window.App||{}; App.cellSel='was-cell'; window.__cellBack=null;"
      + "document.body.insertAdjacentHTML('beforeend','<select id=pvMode><option value=cell>cell</option></select>');"
      + "window.syncCellButton=()=>{}; window.openCellPicker=()=>{ window.__cellBack={picker:true}; };"
      + "window.schedulePreview=()=>{ window.__cellBack={sel:App.cellSel, mode:document.querySelector('#pvMode').value, shown:window.__shown}; };"
      + "document.querySelector('#pvMode').onchange=()=>{ window.__shown=true; };"
      + "window.openInstall=async(...a)=>{ window.__opened.push(a); App.cellSel=null; return {ok:1}; };");
    await L.previewConnect();
    const prev = calls.find(c => c[0] === 'loadorder_preview_cfg');
    t.ok(prev, 'the page asks for a preview of its lists');
    const sent = prev && JSON.parse(prev[1].args);
    t.ok(sent && sent.finalOrder.includes('Dropped.esp') && sent.dataOrder.includes('data="/g/dropped"'), 'with the dropped plugin and its folder in it: ' + JSON.stringify(sent));
    // the cell side is put back, on the cell that was open (a connect stands it down)
    t.ok(p.w.__cellBack && p.w.__cellBack.sel === 'was-cell' && p.w.__cellBack.mode === 'cell' && p.w.__cellBack.shown, 'the cell controls are shown again and the cell reopened: ' + JSON.stringify(p.w.__cellBack));
    const o = p.w.__opened[0];
    t.ok(o && o[0] === 'openmw' && o[1] === 'C:/Docs/openmw.cfg' && o[4] === 'C:/Docs/openmw.preview.cfg', 'the map connects to the preview, under the real cfg\'s name: ' + JSON.stringify(o));
    // and again with nothing new: it is not loaded twice
    await L.previewConnect();
    t.ok(p.w.__opened.length === 1, 'the same lists are not loaded again');
    // a row unticked is a change too
    L.content[2].on = false;
    await L.previewConnect();
    t.ok(p.w.__opened.length === 2, 'a changed list is loaded again');
  }
  // Not while the page is open, and not for another install.
  {
    const { p, L } = mk();
    L.content.push({ name: 'Dropped.esp', on: true, isNew: true });
    L.on = true;
    await L.previewConnect();
    t.ok(p.w.__opened.length === 0, 'the page being open does not reconnect the map');
    L.on = false;
    p.w.__WG_VIEW__ = { cfg: 'D:/Other/openmw.cfg' };
    await L.previewConnect();
    t.ok(p.w.__opened.length === 0, 'another install than the one the page sorted is left alone');
  }
};
