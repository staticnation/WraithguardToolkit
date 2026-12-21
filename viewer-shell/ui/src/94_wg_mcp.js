/* =====================================================================================
   Wraithguard: Claude - the Tools page's card for the MCP server the program hosts
   (Static 2026-12-19: "Build it"; viewer-shell/mcp/PLAN.md, the merge-back, step 2;
   commands/tools.rs `mcp_start`, `mcp_stop`, `mcp_status`; mcp/src/host.rs).

   Start serves the setup the Setup page keeps (with the install open here in place of the
   saved one) to MCP clients on this computer: 127.0.0.1 only, to those that have the token
   shown here (new each start, never saved), with the scan cache and the Editor's journal the
   pages share. Read-only unless "Allow the tools that write" is on; each of those is a dry run
   first and writes only with that answer's token. Copy gives the line that adds it to Claude
   Code, or the .mcp.json entry other clients take. `--serve-mcp PORT [--mcp-allow-write]` on the
   program's command line starts it once the setup is open. Built with the DOM.
   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgMcp={
  st:{running:false},
  KEY:'wgMcp.settings',

  /** The card's pane (61_wg_tools.js puts it beside the others). */
  pane(){
    const col=wgEl('div',{class:'col pane',id:'tlMcp',hidden:true});
    const h=wgEl('h3',null,'Claude ', wgEl('span',{class:'sp'}), wgEl('span',{id:'tlMcpStats',class:'empty'},'off'),
      wgEl('button',{class:'btn dim',id:'tlMcpStop',disabled:true,title:'Stop the server: its token stops working and clients lose the connection'},'Stop'),
      wgEl('button',{class:'btn',id:'tlMcpStart',title:'Serve this setup to MCP clients on this computer'},'Start'));
    const opts=wgEl('div',{class:'acts',style:'display:flex;gap:10px;padding:6px 8px;border-bottom:1px solid var(--line);align-items:center;flex-wrap:wrap'},
      wgEl('label',{title:'0: any free port'},'Port ', wgEl('input',{type:'number',id:'tlMcpPort',min:'0',max:'65535',value:'0',style:'width:80px'})),
      wgEl('label',{title:'Let the tools that write run (apply a sort, restore a backup, the merges, build the Editor\'s patch ...): each still shows what it would change first and writes only with that answer\'s token'},
        wgEl('input',{type:'checkbox',id:'tlMcpWrite'}),' Allow the tools that write'));
    const body=wgEl('div',{class:'scroll'},
      wgEl('div',{class:'empty',id:'tlMcpIntro'},
        'Lets Claude (or another MCP client on this computer) read this setup as Wraithguard does: the load order, conflicts, the Editor\'s records and queue, the merges. ',
        'It serves the setup on the Setup page, at 127.0.0.1 only, to clients that have the token below. The token is new each time and is not saved. ',
        'Edits Claude queues show in the Editor, and the scans are shared.'),
      wgEl('div',{id:'tlMcpOn',hidden:true},
        wgEl('p',null,'Address: ', wgEl('code',{id:'tlMcpUrl'})),
        wgEl('p',null,'Serving: ', wgEl('code',{id:'tlMcpSetup'}), ' ', wgEl('span',{id:'tlMcpMode',class:'kind'})),
        wgEl('p',null,'Add it to Claude Code (in a terminal on this computer):'),
        wgEl('pre',{id:'tlMcpCmd',style:'white-space:pre-wrap;word-break:break-all;background:var(--bg3);padding:6px;border-radius:var(--r-fld)'}),
        wgEl('div',{style:'display:flex;gap:6px'},
          wgEl('button',{class:'btn',id:'tlMcpCopy',title:'Copy the claude mcp add line'},'Copy command'),
          wgEl('button',{class:'btn dim',id:'tlMcpCopyJson',title:'Copy the .mcp.json entry, for clients configured by a file'},'Copy .mcp.json'),
          wgEl('button',{class:'btn dim',id:'tlMcpCopyToken',title:'Copy the token alone'},'Copy token'))));
    col.append(h, opts, body);
    return col;
  },

  wire(){
    $('#tlMcpStart').onclick=()=>this.start();
    $('#tlMcpStop').onclick=()=>this.stop();
    $('#tlMcpCopy').onclick=()=>this.copy(this.st.claudeCode);
    $('#tlMcpCopyJson').onclick=()=>this.copy(this.st.mcpJson);
    $('#tlMcpCopyToken').onclick=()=>this.copy(this.st.token);
    const v=this.saved();
    if(v.port!=null) $('#tlMcpPort').value=String(v.port);
    $('#tlMcpWrite').checked=!!v.write;
    for(const id of ['tlMcpPort','tlMcpWrite']) $('#'+id).onchange=()=>this.save();
    this.refresh();
  },

  saved(){ try{ return JSON.parse(localStorage.getItem(this.KEY)||'{}')||{}; }catch(_){ return {}; } },
  save(){ try{ localStorage.setItem(this.KEY, JSON.stringify({port:this.port(), write:$('#tlMcpWrite').checked})); }catch(_){} },
  port(){ return Math.max(0, Math.min(65535, Math.trunc(Number($('#tlMcpPort').value)||0))); },

  /** The install open here (`__WG_VIEW__.cfg`): served in place of the Setup page's saved one. */
  cfg(){ return String((window.__WG_VIEW__||{}).cfg||''); },

  /** `--serve-mcp PORT` on the program's command line: started once the setup is open. */
  async boot(want){
    try{ this.show(await Engine.call('mcp_start',{cfg:this.cfg(), allowWrite:!!want.allowWrite, port:Number(want.port)||0})); }
    catch(e){ toast('Claude: the server did not start: '+String(e && e.message || e),'warn',8000); }
  },

  async start(){
    const b=$('#tlMcpStart'); b.disabled=true;
    try{
      this.show(await Engine.call('mcp_start',{cfg:this.cfg(), allowWrite:$('#tlMcpWrite').checked, port:this.port()}));
      toast('Serving to Claude at '+this.st.url,'ok',5000);
    }catch(e){ toast(String(e && e.message || e),'warn',7000); }
    finally{ b.disabled=!!this.st.running; }
  },

  async stop(){
    try{ this.show(await Engine.call('mcp_stop',{})); toast('Stopped serving to Claude','ok',3000); }
    catch(e){ toast(String(e && e.message || e),'err',6000); }
  },

  async refresh(){ try{ this.show(await Engine.call('mcp_status',{})); }catch(_){ } },

  show(st){
    this.st=(st && typeof st==='object')? st : {running:false};
    if(!$('#tlMcp')) return;   // the Tools page is not built yet: shown when it is
    const on=!!this.st.running;
    $('#tlMcpStart').disabled=on; $('#tlMcpStop').disabled=!on;
    $('#tlMcpPort').disabled=on; $('#tlMcpWrite').disabled=on;
    $('#tlMcpOn').hidden=!on;
    $('#tlMcpStats').textContent=on? (this.st.readOnly? 'serving, read-only' : 'serving, writes allowed') : 'off';
    if(!on) return;
    $('#tlMcpUrl').textContent=this.st.url||'';
    $('#tlMcpSetup').textContent=this.st.setup||'';
    $('#tlMcpMode').textContent=this.st.readOnly? '(read-only)' : '(the tools that write may run)';
    $('#tlMcpCmd').textContent=this.st.claudeCode||'';
  },

  copy(text){
    if(!text) return;
    try{ navigator.clipboard.writeText(String(text)); toast('Copied','ok',1500); }catch(_){ toast('Could not copy: select the text instead','warn',4000); }
  },

  /* The hosted server's bridge to this window (PLAN, merge-back step 3): `gui_state` and
     `gui_navigate` arrive as the `wg-mcp-gui` event, {id, op, args}, and each is answered
     through `mcp_gui_answer` with the window's state, or the reason it was refused. Navigation
     goes through the command palette's own page, tool, cell and record openers, so the window
     does exactly what a click there would. The server has checked every argument already;
     this checks them again against what the page offers. */
  GUI_PAGES:{preview:null, editor:'btnEditor', land:'btnLand', load_order:'btnLoadOrder', conflicts:'btnConflicts',
    tools:'btnTools', help:'btnHelp', report:'btnReport', setup:'btnSetup'},

  listen(){
    const E=window.__TAURI__ && window.__TAURI__.event;
    if(!E || this._listening) return;
    this._listening=true;
    E.listen('wg-mcp-gui', e=>this.request(e && e.payload || {}));
  },

  async request(p){
    const id=Number(p.id);
    if(!Number.isFinite(id)) return;
    let ok=true, out;
    try{
      if(p.op==='state') out=this.state();
      else if(p.op==='navigate') out=await this.navigate(p.args||{});
      else if(p.op==='render') out=await this.render(p.args||{});
      else if(p.op==='map') out=await this.mapShot(p.args||{});
      else if(p.op==='world') out=await this.world(p.args||{});
      else if(p.op==='lua') out=await this.luaScan();
      else if(p.op==='test') out=await this.test(p.args||{});
      else if(p.op==='settings') out=await this.settings(p.args||{});
      else throw new Error('the window does not know "'+String(p.op)+'"');
    }catch(e){ ok=false; out=String(e && e.message || e); }
    try{ await Engine.call('mcp_gui_answer', {id, ok, text: ok? JSON.stringify(out) : out}); }catch(_){ }
  },

  isOn(o){ return typeof o==='object' && o && !!o.on; },
  /** The page open, as the bridge names it. */
  page(){
    if(typeof WgSetup==='object' && this.isOn(WgSetup)) return 'setup';
    if(typeof WgHelp==='object' && this.isOn(WgHelp)) return 'help';
    if(typeof WgToolsPage==='object' && this.isOn(WgToolsPage)) return 'tools';
    if(typeof WgConflicts==='object' && this.isOn(WgConflicts)) return 'conflicts';
    if(typeof WgLoadOrder==='object' && this.isOn(WgLoadOrder)) return 'load_order';
    if(typeof WgLand==='object' && this.isOn(WgLand)) return 'land';
    if(document.body.classList.contains('wgEditMode')) return 'editor';
    return 'preview';
  },
  cellNow(){
    const c=(typeof App==='object' && App)? App.cellSel : null;
    if(!c) return null;
    if(c.kind==='int') return String(c.name||'');
    return (c.x+','+c.y)+(c.name? ' ('+c.name+')' : '');
  },
  state(){
    const page=this.page(), tools=(typeof WgToolsPage==='object' && WgToolsPage.TOOLS||[]).map(t=>t[0]);
    const bz=document.getElementById('busy');
    return {
      page,
      pages: Object.keys(this.GUI_PAGES).filter(k=>k==='preview' || document.getElementById(this.GUI_PAGES[k])),
      tool: page==='tools' && typeof WgToolsPage==='object'? String(WgToolsPage.tool||'') : null,
      tools,
      cell: this.cellNow(),
      setup: this.cfg() || null,
      title: String(document.title||''),
      loading: !!(bz && bz.offsetParent!==null),
    };
  },
  async navigate(a){
    if(typeof WgPalette!=='object') throw new Error('this window has no navigation');
    let page=a.page==null? null : String(a.page);
    if(page!==null && !(page in this.GUI_PAGES)) throw new Error('no page "'+page+'"');
    if(a.cell!=null){
      const spec=String(a.cell);
      if(!/^-?\d+,-?\d+$/.test(spec) && !spec.startsWith('int:')) throw new Error('not a cell: '+spec);
      if(page===null) page='preview';
    }
    if(page!==null){
      const id=this.GUI_PAGES[page];
      if(id && !document.getElementById(id)) throw new Error('the '+page+' page is not in this window');
      WgPalette.page(id);
    }
    if(a.tool!=null){
      const k=String(a.tool), keys=(typeof WgToolsPage==='object' && WgToolsPage.TOOLS||[]).map(t=>t[0]);
      if(!keys.includes(k)) throw new Error('no tool "'+k+'": gui_state lists them under tools');
      WgPalette.tool(k);
    }
    if(a.cell!=null) await WgNav.go(String(a.cell));
    if(a.record!=null) await WgPalette.record(String(a.record.tag||''), String(a.record.id||''));
    await new Promise(r=>setTimeout(r, 60));
    return this.state();
  },

  /* Pictures (PLAN, merge-back step 4): the Cell Preview through the saved views' own
     capture (84_wg_views.js, the frame drawn and read back at once), and the cell picker's
     map with its heat (31_cellmap.js, 39_wg_coverage.js), framed on the whole world. Both
     are scaled to `width` at most and sent as base64 PNG with their size; the server checks
     the header says the same. */
  /** PNG bytes, their longest side at most `side`: {w, h, b64}. */
  async scaled(bytes, side){
    const bmp=await createImageBitmap(new Blob([bytes], {type:'image/png'}));
    const s=Math.min(1, side/Math.max(bmp.width, bmp.height));
    const w=Math.max(1, Math.round(bmp.width*s)), h=Math.max(1, Math.round(bmp.height*s));
    let out=bytes;
    if(s<1){
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      const cx=cv.getContext('2d'); cx.imageSmoothingQuality='high'; cx.drawImage(bmp, 0, 0, w, h);
      const blob=await new Promise(res=>cv.toBlob(res, 'image/png'));
      if(!blob) throw new Error('the picture could not be scaled');
      out=new Uint8Array(await blob.arrayBuffer());
    }
    if(bmp.close) bmp.close();
    let bin=''; for(let i=0; i<out.length; i+=0x8000) bin+=String.fromCharCode.apply(null, out.subarray(i, i+0x8000));
    return {w, h, b64:btoa(bin)};
  },
  side(a){ const n=Number(a.width)||1024; return Math.max(64, Math.min(1920, n)); },
  frames(n){ return new Promise(res=>{ const step=k=>k<=0? res() : requestAnimationFrame(()=>step(k-1)); step(n||2); }); },

  /* The world's sounds, music and regions (PLAN, merge-back step 5): the commands the Preview
     plays from, asked for the server and answered as they are. Only these, read-only. */
  WORLD:new Set(['regions_list', 'region_sounds', 'music_list', 'sound_info', 'sound_records', 'sound_fallbacks', 'lua_chart']),
  async world(a){
    const cmd=String(a.cmd||'');
    if(!this.WORLD.has(cmd)) throw new Error('the window does not answer "'+cmd+'" for the server');
    return await Engine.call(cmd, a.args||{});
  },

  /* The Editor's Lua scan and Test in OpenMW (PLAN, merge-back step 6). The scan is the Lua
     panel's own (`lua_scan`, read as `readLuaScan` reads it), without opening the panel. Test in
     OpenMW goes through the Editor's own links: `setups` reads the launch setups, `plan` asks
     `editTestPlan` what would start in the cell on screen (nothing started), `run` is the
     toolbar button's `testRun`, answered once the game has started (not when it closes), and
     never asking where OpenMW is: the server's dry run has said so already. */
  async luaScan(){
    if(typeof WgEditor!=='object' || typeof WgEditor.readLuaScan!=='function' || typeof unpackTables!=='function') throw new Error('this window has no Lua scan');
    return WgEditor.readLuaScan(unpackTables(await Engine.bytes('lua_scan',{})));
  },
  async test(a){
    const E=typeof WgEditor==='object'? WgEditor : null;
    const L=E && E.links? E.links() : {};
    if(!L.editTestRun || !L.editTestSetups) throw new Error('Test in OpenMW needs the Editor open on the setup (gui_navigate page editor), started from the program');
    const step=String(a.step||'');
    if(step==='setups') return await E.testSetups();
    if(step==='plan'){
      if(!L.editTestPlan) throw new Error('this window has no test plan');
      const c=E.currentCell();
      const plan=await E.ask('editTestPlan', c? {cell:c.key} : {});
      return Object.assign({}, plan, {cell_label:c? c.label : null});
    }
    if(step==='run'){
      let run;
      const first=new Promise(res=>{ run=E.testRun(undefined, undefined, res); });
      const ev=await Promise.race([first, run.then(()=>({error:'OpenMW closed before it reported a start'}), e=>({error:String(e && e.message || e)}))]);
      if(ev && ev.error) throw new Error(String(ev.error));
      return ev;
    }
    throw new Error('the window does not know the test step "'+step+'"');
  },

  /* The program's profile and settings (PLAN, merge-back step 7). The cell viewer has one profile,
     Wraithguard's (23_viewer_profile.js), and its settings are `PrevSettings.native()`. `read` lists
     them, and the Setup page's fields (paths: read only here). `plan` checks a change against the
     controls and says what it would do, changing nothing. `apply` sets each through
     `PrevSettings.setByKey`, as a click or a profile opening does, so the page's own listeners run
     and the page saves the profile itself (`flush`); the settings file is never written from
     here. Only the settings `applyNative` puts back through a control can be changed. */
  settingRows(){
    if(typeof PrevSettings!=='object') throw new Error('this window has no preview settings');
    const nat=PrevSettings.native(), by=new Map(PrevSettings.applyKeys().map(a=>[a[0], a]));
    const rows=(nat.viewport||[]).map(({key, value})=>{
      const r={key, value:value==null? null : value, settable:false};
      const a=by.get(key), el=a && $(a[1]);
      if(el){
        r.settable=true; r.kind=a[2];
        if(a[2]==='num'){ if(el.min!=='' && isFinite(+el.min)) r.min=+el.min; if(el.max!=='' && isFinite(+el.max)) r.max=+el.max; }
        if(a[2]==='val' && el.tagName==='SELECT') r.options=[...el.options].map(o=>String(o.value));
      }
      return r;
    });
    return {nat, rows};
  },
  /** `v` as the control `key` takes it, or the reason it will not. */
  settingValue(row, v){
    const k=row.key;
    if(!row.settable) throw new Error(k+': not a setting the server can change (it is read only here)');
    if(row.kind==='bool'){ if(typeof v!=='boolean') throw new Error(k+': true or false'); return v; }
    if(row.kind==='num'){
      if(typeof v!=='number' || !isFinite(v)) throw new Error(k+': a number');
      if((row.min!=null && v<row.min) || (row.max!=null && v>row.max)) throw new Error(k+': from '+row.min+' to '+row.max);
      return v;
    }
    const t=typeof v==='string'? v : (typeof v==='number'? String(v) : null);
    if(t===null) throw new Error(k+': text');
    if(row.options && !row.options.includes(t)) throw new Error(k+': one of '+row.options.join(', '));
    return t;
  },
  async settings(a){
    const step=String(a.step||'');
    const {nat, rows}=this.settingRows();
    if(step==='read'){
      const f=((typeof WgSetup==='object' && WgSetup.state && WgSetup.state.fields) || {});
      const setup=[];
      if(typeof WgSetup==='object') for(const [section, fields] of WgSetup.SECTIONS) for(const [name, label] of fields) setup.push({name, label, section, value:String(f[name]==null? '' : f[name])});
      return {profile:Profiles.activeName(), profiles:[Profiles.activeName()], language:nat.language||'', theme:nat.theme||'', viewport:rows, setup};
    }
    if(step!=='plan' && step!=='apply') throw new Error('the window does not know the settings step "'+step+'"');
    const want=Array.isArray(a.changes)? a.changes : [];
    if(!want.length || want.length>50) throw new Error('name 1 to 50 changes');
    const byKey=new Map(rows.map(r=>[r.key, r])), bad=[], plan=[];
    for(const c of want){
      const row=byKey.get(String(c.key));
      if(!row){ bad.push(String(c.key)+': no such setting (program_settings lists them)'); continue; }
      try{ plan.push({key:row.key, from:row.value, to:this.settingValue(row, c.value), kind:row.kind, min:row.min, max:row.max, options:row.options}); }
      catch(e){ bad.push(String(e.message||e)); }
    }
    if(bad.length) throw new Error(bad.join('; '));
    if(step==='plan') return {changes:plan};
    for(const c of plan) if(!PrevSettings.setByKey(c.key, c.to)) throw new Error(c.key+': the window has no control for it');
    if(PrevSettings.flush) await PrevSettings.flush();
    const after=new Map(this.settingRows().rows.map(r=>[r.key, r.value]));
    return {applied:plan.map(c=>({key:c.key, value:after.has(c.key)? after.get(c.key) : c.to}))};
  },

  async render(a){
    if(typeof WgViews!=='object' || typeof App!=='object') throw new Error('this window has no Cell Preview');
    if(a.cell!=null){
      const spec=String(a.cell);
      if(!/^-?\d+,-?\d+$/.test(spec) && !spec.startsWith('int:')) throw new Error('not a cell: '+spec);
      await WgNav.go(spec);
      if(typeof previewNow==='function') await previewNow();
    }
    if(!App.R || !App._scene) throw new Error('no cell is open in the Cell Preview yet: name one with cell, or open one first');
    await this.frames(3);
    const png=await WgViews.capture(a.clean!==false);
    if(!png || png.length<30) throw new Error('the Cell Preview gave no picture');
    const pic=await this.scaled(png, this.side(a));
    return {width:pic.w, height:pic.h, png:pic.b64, cell:this.cellNow()};
  },

  async mapShot(a){
    if(typeof CellMap!=='object' || typeof WgCoverage!=='object' || typeof openCellPicker!=='function') throw new Error('this window has no world map');
    if(typeof GameData!=='object' || !GameData.scanned) throw new Error('no setup is open yet');
    const mode=String(a.mode||'mods');
    if(!['mods','conflicts','land','plugin'].includes(mode)) throw new Error('no heat "'+mode+'"');
    await WgCoverage.load();
    let plugin=null;
    if(mode==='plugin'){
      const want=String(a.plugin||'').toLowerCase();
      plugin=WgCoverage.plugins.find(p=>String(p).toLowerCase()===want)||null;
      if(!plugin) throw new Error('no plugin "'+String(a.plugin)+'" among the cells\' plugins');
    }
    // As it was, to put back: the heat, the picker's view (not saved), and whether it was open.
    const m0=document.getElementById('mCell'), was={on:WgCoverage.on, mode:WgCoverage.mode, focus:WgCoverage.focus,
      pick:App.cellPick, open:!!(m0 && !m0.hidden), view:CellMap.view && Object.assign({}, CellMap.view)};
    try{
      WgCoverage.on=true; WgCoverage.mode=mode; if(plugin) WgCoverage.focus=plugin;
      App.cellPick='map';
      openCellPicker();
      WgCoverage.bindPicker();
      await this.frames(2);
      CellMap.resize();
      await CellMap.load();
      const w=CellMap.world;
      if(!w || !w.min) throw new Error('the map has no exterior cells');
      // The whole world, a cell of sea around it.
      const U=w.max[0]-w.min[0]+1, V=w.max[1]-w.min[1]+1;
      const z=Math.max(1, Math.min(CellMap.ZMAX, CellMap.W/(U+2), CellMap.H/(V+2)));
      CellMap.view={sig:w.sig, z, cx0:U/2-CellMap.W/(2*z), cy0:V/2-CellMap.H/(2*z)};
      CellMap.hover=null;
      CellMap.draw();
      const blob=await new Promise(res=>CellMap.canvas.toBlob(res, 'image/png'));
      if(!blob) throw new Error('the map gave no picture');
      const pic=await this.scaled(new Uint8Array(await blob.arrayBuffer()), this.side(a));
      return {width:pic.w, height:pic.h, png:pic.b64, mode, plugin, cells:(w.cells||[]).length, most:WgCoverage.worst|0,
        note:z<CellMap.ZMIN? 'the world is drawn smaller than the map lets you zoom out, to fit it whole' : null};
    }finally{
      WgCoverage.on=was.on; WgCoverage.mode=was.mode; WgCoverage.focus=was.focus;
      App.cellPick=was.pick;
      if(was.view) CellMap.view=was.view;
      const m=document.getElementById('mCell');
      if(m && !was.open) m.hidden=true;
      else if(m) openCellPicker();
    }
  },
};
WgMcp.listen();
