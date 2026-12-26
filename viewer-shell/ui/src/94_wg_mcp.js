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
        wgEl('input',{type:'checkbox',id:'tlMcpWrite'}),' Allow the tools that write'),
      wgEl('label',{title:'Off by default: each start makes a new token and saves nothing. On: the token is made once and kept in a file in the program\'s own folder, so a client\'s saved config keeps working after a restart'},
        wgEl('input',{type:'checkbox',id:'tlMcpKeep'}),' Keep the same token between starts'),
      wgEl('button',{class:'btn dim',id:'tlMcpNewToken',disabled:true,title:'Replace the kept token with a new one (the server restarts on the same port if it is running): clients need the new one'},'New token'));
    const body=wgEl('div',{class:'scroll'},
      wgEl('div',{class:'empty',id:'tlMcpIntro'},
        'Lets Claude (or another MCP client on this computer) read this setup as Wraithguard does: the load order, conflicts, the Editor\'s records and queue, the merges. ',
        'It serves the setup on the Setup page, at 127.0.0.1 only, to clients that have the token below. The token is new each time and is not saved, unless you tick "Keep the same token between starts": then it is saved on disk, in a file in this program\'s own folder that only you can read (on Windows, the folder\'s own rights), and used at every start until you press New token. ',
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
    $('#tlMcpNewToken').onclick=()=>this.newToken();
    const v=this.saved();
    if(v.port!=null) $('#tlMcpPort').value=String(v.port);
    $('#tlMcpWrite').checked=!!v.write;
    $('#tlMcpKeep').checked=!!v.keep;
    for(const id of ['tlMcpPort','tlMcpWrite','tlMcpKeep']) $('#'+id).onchange=()=>this.save();
    this.refresh();
  },

  saved(){ try{ return JSON.parse(localStorage.getItem(this.KEY)||'{}')||{}; }catch(_){ return {}; } },
  save(){ try{ localStorage.setItem(this.KEY, JSON.stringify({port:this.port(), write:$('#tlMcpWrite').checked, keep:$('#tlMcpKeep').checked})); }catch(_){} },
  port(){ return Math.max(0, Math.min(65535, Math.trunc(Number($('#tlMcpPort').value)||0))); },

  /** The install open here (`__WG_VIEW__.cfg`): served in place of the Setup page's saved one. */
  cfg(){ return String((window.__WG_VIEW__||{}).cfg||''); },

  /** `--serve-mcp PORT` on the program's command line: started once the setup is open. */
  async boot(want){
    try{ this.show(await Engine.call('mcp_start',{cfg:this.cfg(), allowWrite:!!want.allowWrite, port:Number(want.port)||0, keepToken:!!want.keepToken})); }
    catch(e){ toast('Claude: the server did not start: '+String(e && e.message || e),'warn',8000); }
  },

  async start(){
    const b=$('#tlMcpStart'); b.disabled=true;
    try{
      this.show(await Engine.call('mcp_start',{cfg:this.cfg(), allowWrite:$('#tlMcpWrite').checked, port:this.port(), keepToken:$('#tlMcpKeep').checked}));
      toast('Serving to Claude at '+this.st.url,'ok',5000);
    }catch(e){ toast(String(e && e.message || e),'warn',7000); }
    finally{ b.disabled=!!this.st.running; }
  },

  async stop(){
    try{ this.show(await Engine.call('mcp_stop',{})); toast('Stopped serving to Claude','ok',3000); }
    catch(e){ toast(String(e && e.message || e),'err',6000); }
  },

  /** New token: the kept one replaced; a running server starts again on the same port with it. */
  async newToken(){
    if(!this.st.running || !this.st.tokenKept) return;
    const b=$('#tlMcpNewToken'); b.disabled=true;
    try{ this.show(await Engine.call('mcp_new_token',{})); toast('New token: clients need it (Copy command)','ok',5000); }
    catch(e){ toast(String(e && e.message || e),'warn',7000); }
    finally{ b.disabled=!(this.st.running && this.st.tokenKept); }
  },

  async refresh(){ try{ this.show(await Engine.call('mcp_status',{})); }catch(_){ } },

  show(st){
    this.st=(st && typeof st==='object')? st : {running:false};
    if(!$('#tlMcp')) return;   // the Tools page is not built yet: shown when it is
    const on=!!this.st.running;
    $('#tlMcpStart').disabled=on; $('#tlMcpStop').disabled=!on;
    $('#tlMcpPort').disabled=on; $('#tlMcpWrite').disabled=on; $('#tlMcpKeep').disabled=on;
    $('#tlMcpNewToken').disabled=!(on && this.st.tokenKept);
    $('#tlMcpOn').hidden=!on;
    $('#tlMcpStats').textContent=on? (this.st.readOnly? 'serving, read-only' : 'serving, writes allowed') : 'off';
    if(!on) return;
    $('#tlMcpUrl').textContent=this.st.url||'';
    $('#tlMcpSetup').textContent=this.st.setup||'';
    $('#tlMcpMode').textContent=(this.st.readOnly? '(read-only)' : '(the tools that write may run)')+(this.st.tokenKept? ' (token saved on disk)' : '');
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
  GUI_PAGES:{preview:null, editor:'btnEditor', play:'btnPlay', land:'btnLand', load_order:'btnLoadOrder', conflicts:'btnConflicts',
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
      else if(p.op==='verify') out=await this.verify();
      else if(p.op==='settings') out=await this.settings(p.args||{});
      else if(p.op==='controls') out=this.controls(p.args||{});
      else if(p.op==='press') out=await this.press(p.args||{});
      else if(p.op==='set') out=await this.setControl(p.args||{});
      else if(p.op==='highlight') out=this.highlight(p.args||{});
      else if(p.op==='capture') out=await this.capture(p.args||{});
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
    if(document.body.classList.contains('wgPlayMode')) return 'play';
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
      loading: !!(bz && bz.offsetParent!==null) || !!(typeof App==='object' && App && App._cellBusy),
      play: page==='play'? this.playState() : null,
    };
  },
  /** Play's own state for `gui_state` (PLAY_PLAN 5): the player (name, race, class, level, where, health, magicka, fatigue),
   *  the menus up (the inventory menus, the modal windows by the game's names, character creation's), the one spoken to
   *  and whether a game is under way. Names come from the load order: data. */
  playState(){
    const P=typeof WgPlay==='object'? WgPlay : null, S=typeof WgScripts==='object'? WgScripts : null;
    const M=typeof WgMenus==='object'? WgMenus : null, T=typeof WgTalk==='object'? WgTalk : null, C=typeof WgChargen==='object'? WgChargen : null;
    const A=S && S.actors? S.actors.get('player') : null;
    const n=v=>Number.isFinite(+v)? Math.round(+v*10)/10 : null;
    let pos=null;
    try{ if(S && S.posOf){ const q=S.posOf({player:true}); if(q) pos=[n(q[0]), n(q[1]), n(q[2])]; } }catch(_){ }
    const player=A? {name:String(A.name||''), race:String(A.race||''), class:String(A.cls||''), level:A.level|0,
      position:pos, health:[n(A.hp), n(A.max && A.max[0])], magicka:[n(A.mp), n(A.max && A.max[1])], fatigue:[n(A.fp), n(A.max && A.max[2])]} : null;
    const menus=[];
    if(M && M.open) menus.push('MenuInventory');
    if(M && M._dlg) for(const d of M._dlg) if(d && d.name && !menus.includes(d.name)) menus.push(String(d.name));
    if(C && C.menu) menus.push('chargen:'+C.menu);
    if(T && T.open) menus.push('MenuDialog');
    const who=T && T.open && T.who? {id:String(T.who.id||''), name:String(T.who.name||T.who.id||'')} : null;
    return {started:!!(P && P.session && P.session.started), cell:this.cellNow(), player, menus, speaker:who};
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
  /* Verify's sound decoding and archive-date notes (PLAN, G-28): the Editor's own `editVerify`
     answered through the program's `editor_link`, which opens the sound files a record names with
     `viewcore::audio` and adds the original engine's older-loose-file notes. The server keeps the
     findings that come only from here: the sound ones (a finding on `sound_path`) and the
     Archive notes; the rest it has worked out itself. `install` says whether the program has an
     install open (without one, no sound is opened and no date is read). */
  async verify(){
    const E=typeof WgEditor==='object'? WgEditor : null;
    const L=E && E.links? E.links() : {};
    if(!L.editVerify) throw new Error('Verify needs the Editor open on the setup (gui_navigate page editor), started from the program');
    const v=await E.ask('editVerify', {});
    const all=Array.isArray(v && v.findings)? v.findings : [];
    const pick=f=>({level:String(f.level||''), check:String(f.check||''), tag:String(f.tag||''), id:String(f.id||''), field:String(f.path||''), message:String(f.message||'')});
    return {
      checked:Number(v && v.checked)||0,
      sound:all.filter(f=>f.path==='sound_path').map(pick),
      archive:all.filter(f=>f.check==='Archive').map(pick),
    };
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
     them, the language and the theme, and the Setup page's fields. `plan` checks a change against the
     controls and says what it would do, changing nothing. `apply` sets each as the page does:
     `PrevSettings.setByKey` for a Preview setting (as a click or a profile opening does), `Lang.choose`
     and `Themes.choose` for the language and the theme (the Settings window's own pickers), and the
     Setup page's own field and `WgSetup.save` for a Setup field; the page saves the profile itself
     (`flush`), and the settings file is written by the Setup page only. Settable: the settings
     `applyNative` puts back through a control, `language`, `theme`, and the Setup fields that are
     plain text (`setup_listname`, `setup_exclude`) and the grass plugins (`setup_groundcover`, plugin
     names one a line); the Setup page's paths never are. */
  SETUP_TEXT:/^(plain)$/,
  /** The Setup list of names (not of paths) that can be set, by field name. */
  SETUP_LINES:new Set(['groundcover']),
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
    // The profile's language pack and color theme: the Settings window's pickers (`Lang`, `Themes`).
    const packs=(typeof Lang==='object' && Lang.known && Lang.known.packs || []).filter(p=>!p.error).map(p=>String(p.code));
    rows.push({key:'language', value:String(nat.language||''), settable:typeof Lang==='object', kind:'val', options:['', ...packs]});
    rows.push({key:'theme', value:String(nat.theme||''), settable:typeof Themes==='object', kind:'val',
      options:typeof Themes==='object'? Themes.all.map(x=>String(x.code)) : ['']});
    return {nat, rows};
  },
  /** The Setup page's fields as `{name: text}`: read again from the settings file where the page can
      (its own `fill`), unless it holds edits that are not saved, which are never overwritten here. */
  async setupFields(){
    if(typeof WgSetup!=='object') return {};
    if(typeof WgSetup.build==='function' && typeof WgSetup.fill==='function' && !WgSetup._dirty){
      try{ WgSetup.build(); await WgSetup.fill(); }catch(_){ /* the state it had stands */ }
    }
    return (WgSetup.state && WgSetup.state.fields) || {};
  },
  /** The Setup rows, a plain-text field and the grass plugins settable and a path not. */
  async setupRows(){
    if(typeof WgSetup!=='object') return [];
    const f=await this.setupFields(), out=[];
    for(const [section, fields] of WgSetup.SECTIONS) for(const [name, label, kind] of fields){
      const lines=this.SETUP_LINES.has(name);
      out.push({name, label, section, value:String(f[name]==null? '' : f[name]), key:'setup_'+name.toLowerCase(), settable:lines || this.SETUP_TEXT.test(kind||''), kind:lines? 'lines' : 'text'});
    }
    return out;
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
    // A Setup field that is text, not a path: a list's name, patterns. Nothing that names a place.
    const place=/[\\/:\0\r\n]|\.\./;
    if(row.kind==='text' && (place.test(t) || t.length>100)) throw new Error(k+': a name or patterns, not a path');
    /* A list of names, one a line, as the page saves it: each line trimmed, the empty ones
       dropped; a line is refused as a text field is. No commas: the settings file keeps the
       list comma separated, so one would make two names of it. */
    if(row.kind==='lines'){
      const lines=t.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      for(const l of lines) if(place.test(l) || l.includes(',') || l.length>100) throw new Error(k+': plugin names, one a line, without commas, not paths');
      return lines.join('\n');
    }
    if(row.options && !row.options.includes(t)) throw new Error(k+': one of '+row.options.map(o=>o===''? '"" (the default)' : o).join(', '));
    return t;
  },
  async settings(a){
    const step=String(a.step||'');
    if(typeof Lang==='object' && typeof Lang.list==='function'){ try{ await Lang.list(); }catch(_){ /* English only */ } }
    const {nat, rows}=this.settingRows();
    if(step==='read'){
      const setup=await this.setupRows();
      return {profile:Profiles.activeName(), profiles:[Profiles.activeName()], language:nat.language||'', theme:nat.theme||'', viewport:rows, setup};
    }
    if(step!=='plan' && step!=='apply') throw new Error('the window does not know the settings step "'+step+'"');
    const want=Array.isArray(a.changes)? a.changes : [];
    if(!want.length || want.length>50) throw new Error('name 1 to 50 changes');
    const setup=await this.setupRows();
    const byKey=new Map([...rows, ...setup].map(r=>[r.key, r])), bad=[], plan=[];
    if(want.some(c=>String(c.key).startsWith('setup_')) && typeof WgSetup==='object' && WgSetup._dirty)
      throw new Error('the Setup page has changes that are not saved: ask the person to save or drop them first');
    for(const c of want){
      const row=byKey.get(String(c.key));
      if(!row){ bad.push(String(c.key)+': no such setting (program_settings lists them)'); continue; }
      try{ plan.push({key:row.key, from:row.value, to:this.settingValue(row, c.value), kind:row.kind, min:row.min, max:row.max, options:row.options, name:row.name}); }
      catch(e){ bad.push(String(e.message||e)); }
    }
    if(bad.length) throw new Error(bad.join('; '));
    if(step==='plan') return {changes:plan.map(({name, ...c})=>c)};
    const fresh=plan.filter(c=>c.name===undefined);
    for(const c of fresh){
      if(c.key==='language'){ await Lang.choose(c.to); }
      else if(c.key==='theme'){ Themes.choose(c.to); }
      else if(!PrevSettings.setByKey(c.key, c.to)) throw new Error(c.key+': the window has no control for it');
    }
    const forSetup=plan.filter(c=>c.name!==undefined);
    if(forSetup.length){
      WgSetup.build();
      for(const c of forSetup){
        const el=$('#su_'+c.name);
        if(!el) throw new Error(c.key+': the Setup page has no such field');
        el.value=c.to;
        el.dispatchEvent(new Event('input',{bubbles:true}));   // the page marks itself changed and checks the field
      }
      if(!await WgSetup.save()) throw new Error('the Setup page could not save its fields');
    }
    if(PrevSettings.flush) await PrevSettings.flush();
    const after=new Map([...this.settingRows().rows.map(r=>[r.key, r.value]), ...(await this.setupRows()).map(r=>[r.key, r.value])]);
    return {applied:plan.map(c=>({key:c.key, value:after.has(c.key)? after.get(c.key) : c.to}))};
  },

  /* Driving the page for a recorded demo or tutorial (PLAN, merge-back step 8). `controls` lists the
     visible controls with an id the other ops take back; `press` and `set` act on one as a click or
     typing would (the element is clicked, or takes the value and hears input and change, so the
     page's own handlers run); `highlight` outlines one on screen; `capture` is a picture of the
     window. What changes only what the window shows is allowed. A control that writes files, starts
     a merge, sort or patch, launches a process or deletes is refused and the tool that does it with a
     dry run and a token is named; so are the preview settings that `program_settings` owns, and the
     Setup page's paths (no path comes from a model). A page marks such a control itself with
     `data-mcp-writes="tool"` on it or an ancestor; the rest are caught by the lists below, and a
     button whose words say it writes is refused as a precaution (none of them: the person presses it). */
  CONTROLS:'button, input, select, textarea, summary, [role=tab], [role=button], [role=switch], [role=menuitem]',
  /** Controls that write, by id: the tool that does the same (empty: none does). */
  GUARD_IDS:[
    [/^lo(Sort|Export)$/, 'apply_sort'], [/^loRestore$/, 'restore_backup'], [/^edBuild(Go|Here|InPlace|Del|All)$/, 'build_patch'],
    [/^(edTestBtn|testRun)$/, 'test_in_openmw'], [/^edDelete$/, 'delete_record'], [/^tlOb/, 'merge_objects'],
    [/^cfTerMerge$|^wgLandPatch|^tlLand/, 'merge_lands'], [/^tlMcp(Start|Stop|NewToken)$/, ''],
  ],
  /** A button's words that say it writes, starts or deletes: refused when no id above says better. */
  GUARD_WORDS:/\b(apply|build|merge|save|write|delete|remove|restore|sort|export|optimi[sz]e|repair|run|install|download|fetch|update|undo|revert|test in|sync|generate|patch|rename|overwrite|clear|reset|discard|launch|commit|import|start|stop|restart|exit|quit|close program)\b/i,

  pathOf(el){
    if(el.id) return '#'+el.id;
    const seg=[]; let n=el;
    while(n && n!==document.body){
      if(n.id){ seg.unshift('#'+n.id); break; }
      const par=n.parentElement; if(!par) break;
      seg.unshift(n.tagName.toLowerCase()+':'+[...par.children].filter(c=>c.tagName===n.tagName).indexOf(n));
      n=par;
    }
    if(!seg.length || !seg[0].startsWith('#')) seg.unshift('body');
    return seg.join('|');
  },
  find(id){
    const parts=String(id||'').split('|');
    let n=parts[0]==='body'? document.body : (parts[0].startsWith('#')? document.getElementById(parts[0].slice(1)) : null);
    for(const part of parts.slice(1)){
      if(!n) break;
      const [tag, i]=part.split(':');
      n=[...n.children].filter(c=>c.tagName.toLowerCase()===tag)[Number(i)]||null;
    }
    if(!n) throw new Error('no control "'+String(id).slice(0, 120)+'": gui_controls lists them');
    return n;
  },
  visible(el){
    if(!el.getClientRects || !el.getClientRects().length) return false;
    const st=getComputedStyle(el);
    return st.visibility!=='hidden' && st.display!=='none';
  },
  kindOf(el){
    const t=el.tagName.toLowerCase();
    if(t==='select') return 'select';
    if(t==='textarea') return 'textarea';
    if(t==='input') return String(el.type||'text').toLowerCase();
    if(el.getAttribute && el.getAttribute('role')==='tab') return 'tab';
    return 'button';
  },
  labelOf(el){
    let t='';
    if(el.labels && el.labels.length) t=[...el.labels].map(l=>l.textContent).join(' ');
    t=t||el.getAttribute('aria-label')||'';
    if(!t && el.tagName!=='INPUT' && el.tagName!=='SELECT' && el.tagName!=='TEXTAREA') t=el.textContent||'';
    if(!t && el.tagName==='INPUT' && /^(button|submit|reset)$/.test(el.type)) t=el.value||'';
    t=t||el.title||el.placeholder||el.id||'';
    return String(t).replace(/\s+/g,' ').trim().slice(0, 80);
  },
  /** Why a control is not this server's to press or set: "use tool X" or a plain reason; '' when it is free. */
  blocked(el, forSet){
    const mark=el.closest && el.closest('[data-mcp-writes]');
    if(mark) return mark.getAttribute('data-mcp-writes')? 'use tool '+mark.getAttribute('data-mcp-writes') : 'press it by hand: it writes or starts something no tool does';
    const id=el.id||'';
    for(const [re, tool] of this.GUARD_IDS) if(re.test(id)) return tool? 'use tool '+tool : 'press it by hand: it starts or stops what serves this server';
    if(/^su_(listName|exclude)$/.test(id)) return 'use tool change_program_settings (key setup_'+id.slice(3).toLowerCase()+')';
    if(/^su_/.test(id) || (el.closest && el.closest('#wgSetup') && /^(input|textarea)$/i.test(el.tagName))) return 'the Setup page\'s paths are the person\'s: no path comes from a model';
    if(id==='setLang') return 'use tool change_program_settings (key language)';
    if(typeof PrevSettings==='object' && PrevSettings.applyKeys){
      const hit=PrevSettings.applyKeys().find(a=>a[1]==='#'+id);
      if(hit && id) return 'use tool change_program_settings (key '+hit[0]+')';
    }
    if(el.type==='file') return 'a file is chosen by the person';
    const k=this.kindOf(el);
    if(k==='button' && this.GUARD_WORDS.test(this.labelOf(el)+' '+id)) return 'it looks like an action that writes or starts something: use the matching tool (apply_sort, merge_lands, merge_objects, merge_to_master, build_patch, tes3cmd, test_in_openmw ...) or ask the person to press it';
    return '';
  },
  controls(a){
    const out=[], want=String(a.filter||'').toLowerCase();
    for(const el of document.querySelectorAll(this.CONTROLS)){
      if(el.type==='hidden' || !this.visible(el)) continue;
      const k=this.kindOf(el), r={id:this.pathOf(el), label:this.labelOf(el), kind:k, enabled:!el.disabled && el.getAttribute('aria-disabled')!=='true'};
      if(k==='checkbox' || k==='radio') r.value=!!el.checked;
      else if(k==='select'){ r.value=String(el.value); r.options=[...el.options].map(o=>String(o.value)).slice(0, 200); }
      else if(k!=='button' && k!=='tab' && k!=='submit' && k!=='reset') r.value=String(el.value==null? '' : el.value).slice(0, 200);
      if(k==='range' || k==='number'){ if(el.min!=='') r.min=Number(el.min); if(el.max!=='') r.max=Number(el.max); }
      const b=this.blocked(el); if(b) r.blocked=b;
      if(want && !(r.id+' '+r.label).toLowerCase().includes(want)) continue;
      out.push(r);
      if(out.length>=600) break;
    }
    return {page:this.page(), controls:out};
  },
  async press(a){
    const el=this.find(a.id);
    if(!this.visible(el)) throw new Error('that control is not on screen');
    if(el.disabled) throw new Error('that control is disabled');
    const b=this.blocked(el); if(b) throw new Error(this.labelOf(el)+': '+b);
    const k=this.kindOf(el);
    if(!(k==='button' || k==='tab' || k==='checkbox' || k==='radio' || k==='submit')) throw new Error('that is a '+k+' field: gui_set gives it a value');
    el.click();
    await new Promise(r=>setTimeout(r, 80));
    return Object.assign({pressed:true, label:this.labelOf(el)}, this.state());
  },
  async setControl(a){
    const el=this.find(a.id);
    if(!this.visible(el)) throw new Error('that control is not on screen');
    if(el.disabled) throw new Error('that control is disabled');
    const b=this.blocked(el); if(b) throw new Error(this.labelOf(el)+': '+b);
    const k=this.kindOf(el), v=a.value;
    if(k==='checkbox' || k==='radio'){
      if(typeof v!=='boolean') throw new Error('a checkbox takes true or false');
      if(k==='radio' && !v) throw new Error('a radio button is switched on, not off: set another in its group');
      if(!!el.checked!==v) el.click();
    }else if(k==='select'){
      const s=String(v);
      if(![...el.options].some(o=>String(o.value)===s)) throw new Error('one of '+[...el.options].map(o=>String(o.value)).slice(0, 30).join(', '));
      el.value=s; el.dispatchEvent(new Event('change', {bubbles:true}));
    }else if(k==='range' || k==='number'){
      if(typeof v!=='number' || !isFinite(v)) throw new Error('a number');
      if((el.min!=='' && v<Number(el.min)) || (el.max!=='' && v>Number(el.max))) throw new Error('from '+el.min+' to '+el.max);
      el.value=String(v); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true}));
    }else if(k==='text' || k==='search' || k==='textarea' || k==='email' || k==='url'){
      const s=typeof v==='string'? v : (typeof v==='number'? String(v) : null);
      if(s===null || s.length>500 || s.includes('\0')) throw new Error('text of at most 500 characters');
      el.value=s; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true}));
    }else throw new Error('a '+k+' is pressed, not set: gui_press');
    await new Promise(r=>setTimeout(r, 60));
    const now=(k==='checkbox' || k==='radio')? !!el.checked : String(el.value);
    return Object.assign({set:true, label:this.labelOf(el), value:now}, this.state());
  },
  highlight(a){
    const el=this.find(a.id);
    if(!this.visible(el)) throw new Error('that control is not on screen');
    const ms=Math.max(300, Math.min(10000, Number(a.ms)||2500));
    if(el.scrollIntoView) el.scrollIntoView({block:'nearest', inline:'nearest'});
    const r=el.getBoundingClientRect();
    const box=document.createElement('div');
    box.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;border:3px solid #ffb000;border-radius:6px;box-shadow:0 0 0 3px rgba(0,0,0,.5),0 0 14px 4px rgba(255,176,0,.7);'+
      'left:'+(r.left-4)+'px;top:'+(r.top-4)+'px;width:'+(r.width+8)+'px;height:'+(r.height+8)+'px';
    box.setAttribute('data-mcp-highlight','1');
    document.body.appendChild(box);
    setTimeout(()=>box.remove(), ms);
    return {highlighted:true, label:this.labelOf(el), ms};
  },
  /* The window as a picture, from the page (the one way that works on every system the program runs
     on without a native screenshot call): the document drawn through an SVG foreignObject, then
     every live canvas over it at its place (the Preview's own capture for the 3D view). `method`
     says what was possible: `page` (both) or `canvases` (the DOM could not be drawn here). */
  async snapshot(){
    const W=Math.max(1, window.innerWidth|0), H=Math.max(1, window.innerHeight|0);
    const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const cx=cv.getContext('2d');
    cx.fillStyle=getComputedStyle(document.body).backgroundColor||'#000'; cx.fillRect(0, 0, W, H);
    let method='canvases';
    try{
      const clone=document.documentElement.cloneNode(true);
      for(const n of clone.querySelectorAll('script,canvas,video,iframe')) n.remove();
      const xml=new XMLSerializer().serializeToString(clone);
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><foreignObject width="100%" height="100%">'+xml+'</foreignObject></svg>';
      const img=new Image();
      await new Promise((res, rej)=>{ img.onload=res; img.onerror=()=>rej(new Error('the page could not be drawn')); img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg); });
      cx.drawImage(img, 0, 0, W, H);
      method='page';
    }catch(_){ /* canvases only */ }
    for(const c of document.querySelectorAll('canvas')){
      if(!this.visible(c) || c.width<2 || c.height<2) continue;
      const r=c.getBoundingClientRect();
      try{ cx.drawImage(c, r.left, r.top, r.width, r.height); }catch(_){ }
    }
    return {canvas:cv, method};
  },
  async capture(a){
    if(typeof WgViews==='object' && typeof App==='object' && App.R) await this.frames(2);
    const {canvas, method}=await this.snapshot();
    const blob=await new Promise(res=>canvas.toBlob(res, 'image/png'));
    if(!blob) throw new Error('the window could not be turned into a picture');
    const pic=await this.scaled(new Uint8Array(await blob.arrayBuffer()), this.side(a));
    return {width:pic.w, height:pic.h, png:pic.b64, cell:this.cellNow(), mode:this.page(), plugin:null, method};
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
