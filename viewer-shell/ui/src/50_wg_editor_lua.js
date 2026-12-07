/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Lua panel: the load order's OpenMW Lua scripts checked, each script's
   source with its findings on their lines, and its charts (flowchart, call graph) - luacore's, drawn here with
   Mermaid (ui/assets/mermaid.min.js). Wraithguard's Lua window (port step 4.4, slice 1) moved here.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- the Lua panel ------------------------------------------------------------------- */

  /** The load order's OpenMW Lua scripts, scanned by the engine (`lua_scan`: luacore over
      the overlay, so packed scripts count). Findings first, most serious first; a click on
      one shows its script's line in the list below. */
  /** `lua_scan`'s tables (`luascan::scan_tables`, viewcore) as the object its JSON was:
   *  {openmw, revision, resources, note, scripts:[{path, flags, file, providers, interface,
   *  handlers}], findings:[{path, severity, code, line, message}], report} - the first three
   *  only for an OpenMW setup. */
  readLuaScan(tb){
    const [setup,openmw,revision,hasRes,res,note,report]=(tb.head||[])[0]||[0,'',0,0,'','',''];
    const scripts=(tb.scripts||[]).map(([path,file,hasFile,providers,iface,hasIface])=>
      ({path, flags:[], file:hasFile? file : null, providers, interface:hasIface? iface : null, handlers:[]}));
    for(const [row,f] of tb.script_flags||[]) scripts[row].flags.push(f);
    for(const [row,h] of tb.script_handlers||[]) scripts[row].handlers.push(h);
    const findings=(tb.findings||[]).map(([path,severity,code,line,message])=>({path, severity, code, line, message}));
    return setup? {openmw, revision, resources:hasRes? res : null, note, scripts, findings, report} : {note, scripts, findings, report};
  },

  async showLua(){
    if(!this.lua){
      const d=document.createElement('div');
      d.id='edLuaPanel'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b>Lua scripts</b><span style="flex:1"></span>'+
        '<label class="from" title="Show notes as well as errors and warnings"><input type="checkbox" id="edLuaInfo"> Notes</label> '+
        '<button class="btn sm" id="edLuaRe" title="Scan again">Rescan</button> '+
        '<button class="btn sm" id="edLuaCopy" title="The report as text, for a bug report or a mod page">Copy report</button> '+
        '<button class="btn dim ic" id="edLuaX" title="Close">&#x2715;</button></div><div class="oribody" id="edLuaBody"></div>';
      WgUI.mount(d);
      d.querySelector('#edLuaX').onclick=()=>{ d.hidden=true; };
      d.querySelector('#edLuaRe').onclick=()=>this.showLua();
      d.querySelector('#edLuaInfo').onchange=()=>{ if(this._lua) this.drawLua(this._lua); };
      d.querySelector('#edLuaCopy').onclick=async()=>{
        if(!this._lua) return;
        try{ await navigator.clipboard.writeText(this._lua.report||''); toast('Lua report copied','ok',2500); }
        catch(e){ toast('Could not copy: '+String(e.message||e),'err',4000); }
      };
      this.lua=d;
    }
    const d=this.lua, body=d.querySelector('#edLuaBody');
    d.hidden=false;
    if(typeof wgSetupProbe==='function' && !(await wgSetupProbe()).openmw){
      wgHint(body, 'Lua scripts are OpenMW\'s: this is '+wgSetupWords(wgSetupKind())+', and the game\'s engine runs none. Open an openmw.cfg to check them.');
      return null;
    }
    body.innerHTML='<div class="hint">Reading the load order\'s Lua scripts…</div>';
    let r;
    try{ r=this.readLuaScan(unpackTables(await Engine.bytes('lua_scan',{}))); }
    catch(e){ wgHint(body, String(e.message||e)); return null; }
    this._lua=r;
    this.drawLua(r);
    return r;
  },

  drawLua(r){
    const body=this.lua.querySelector('#edLuaBody');
    const notes=this.lua.querySelector('#edLuaInfo').checked;
    const all=r.findings||[], scripts=r.scripts||[];
    const count=s=>all.filter(f=>f.severity===s).length;
    const h=[wgEl('div',{class:'hint'},r.note||'')];
    if(r.openmw) h.push(wgEl('div',{class:'hint'},'OpenMW '+r.openmw+(r.revision? ' (Lua API '+r.revision+')' : '')+': '+
      scripts.length+' script'+(scripts.length===1?'':'s')+', '+count('error')+' error(s), '+count('warn')+' warning(s), '+count('info')+' note(s)'));
    const shown=all.filter(f=>notes || f.severity!=='info');
    if(shown.length){
      h.push(wgEl('div',{class:'orisec'},'Findings'), wgEl('table',{class:'edT'}, wgEl('tbody',null, shown.map(f=>{
        const mark=f.severity==='error'? 'ERROR' : f.severity==='warn'? 'warn' : 'note';
        return wgEl('tr',{'data-p':f.path,title:f.message},wgEl('td',{class:f.severity==='error'? 'bad' : 'from'},mark),
          wgEl('td',null,f.code), wgEl('td',null,(f.path||'(load order)')+(f.line? ':'+f.line : '')),
          wgEl('td',{class:'from'},f.message));
      }))));
    }else if(scripts.length){
      h.push(wgEl('div',{class:'hint'},'Nothing to report'+(notes? '' : ' (notes hidden)')+'.'));
    }
    if(scripts.length){
      h.push(wgEl('div',{class:'orisec'},'Scripts, in load order'), wgEl('table',{class:'edT'}, wgEl('tbody',null, scripts.map(s=>
        wgEl('tr',{'data-s':s.path},wgEl('td',null,s.path), wgEl('td',{class:'from'},s.flags.join(', ')),
          wgEl('td',{class:'from'},s.interface? 'interface '+s.interface : ''),
          wgEl('td',{class:'from'},s.handlers.join(', ')),
          wgEl('td',{class:s.file? 'from' : 'bad',title:s.file||'in no data folder or archive'},s.file? (s.providers>1? s.providers+' providers' : '') : 'missing'),
          wgEl('td',null,s.file? [wgEl('button',{class:'btn dim sm','data-lsrc':s.path,title:'The script as the setup has it, its findings marked on their lines'},'Source'),
            wgEl('button',{class:'btn dim sm','data-lflow':s.path,title:'The script\'s control flow as a flowchart - the whole script, or one of its functions '},'Flowchart ▾'),
            wgEl('button',{class:'btn dim sm','data-lcalls':s.path,title:'Which of the script\'s functions call which'},'Calls')] : null))))));
    }
    wgSet(body, h);
    body.querySelectorAll('[data-lflow]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); this.luaFlowMenu(b, b.dataset.lflow); });
    body.querySelectorAll('[data-lsrc]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); this.luaSource(b.dataset.lsrc); });
    body.querySelectorAll('[data-lcalls]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); this.luaChart(b.dataset.lcalls, 'calls'); });
    body.querySelectorAll('tr[data-p]').forEach(tr=>{
      tr.onclick=()=>{
        const row=[...body.querySelectorAll('tr[data-s]')].find(x=>x.dataset.s===tr.dataset.p);
        if(row){ row.scrollIntoView({block:'center'}); row.classList.add('sel'); setTimeout(()=>row.classList.remove('sel'),1200); }
      };
    });
  },

  /** A script's text as the setup has it (the winning file, packed or loose). */
  async luaText(path){
    const buf=await Engine.bytes('read_asset', {path});
    return new TextDecoder('utf-8').decode(new Uint8Array(buf));
  },
  /** A Lua script's flowchart (whole, or the function at `line`), call graph, or its functions
   *  (`lua_chart`, luacore); a chart is drawn in the chart panel. */
  async luaChart(path, kind, line){
    try{
      const text=await this.luaText(path);
      let r=await Engine.call('lua_chart', Object.assign({path, text, kind}, line? {line} : {}));
      if(typeof r==='string') r=JSON.parse(r);
      if(kind!=='functions') this.luaShowChart(r.heading, r.chart);
      return r;
    }catch(e){ toast(String(e.message||e),'err',6000); return null; }
  },
  /** Mermaid, loaded once from the page's assets. */
  luaMermaid(){
    if(window.mermaid) return Promise.resolve(window.mermaid);
    if(!this._mermaid) this._mermaid=new Promise((ok, bad)=>{
      const sc=document.createElement('script'); sc.src='mermaid.min.js';
      sc.onload=()=>{ try{ window.mermaid.initialize({startOnLoad:false, theme:'dark', securityLevel:'strict', maxTextSize:500000}); ok(window.mermaid); }catch(e){ bad(e); } };
      sc.onerror=()=>bad(new Error('mermaid.min.js is missing from this build'));
      document.head.appendChild(sc);
    });
    return this._mermaid;
  },
  /** A chart in its own panel: drawn by Mermaid, its source a click away. */
  async luaShowChart(heading, chart){
    let d=$('#edLuaChart');
    if(!d){
      d=document.createElement('div');
      d.id='edLuaChart'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b id="edLuaChartH"></b><span style="flex:1"></span>'+
        '<button class="btn sm" id="edLuaChartSrc" title="The chart as Mermaid text, copied">Copy Mermaid</button> '+
        '<button class="btn dim ic" id="edLuaChartX" title="Close">&#x2715;</button></div><div class="oribody" id="edLuaChartBody" style="overflow:auto"></div>';
      WgUI.mount(d);
      d.querySelector('#edLuaChartX').onclick=()=>{ d.hidden=true; };
      d.querySelector('#edLuaChartSrc').onclick=async()=>{
        try{ await navigator.clipboard.writeText(this._luaChartSrc||''); toast('Copied','ok',2000); }catch(e){ toast(String(e.message||e),'err',4000); }
      };
    }
    this._luaChartSrc=chart;
    d.querySelector('#edLuaChartH').textContent=heading;
    const body=d.querySelector('#edLuaChartBody');
    body.innerHTML='<div class="hint">Drawing...</div>';
    d.hidden=false;
    try{
      const m=await this.luaMermaid();
      const {svg}=await m.render('edLuaSvg'+(++this._luaN||(this._luaN=1)), chart);
      // html-ok: Mermaid's own SVG, made at securityLevel 'strict' (DOM-API-PLAN.md D11)
      body.innerHTML=svg;
    }catch(e){
      wgSet(body, wgEl('div',{class:'hint'},String(e.message||e)), wgEl('pre',null,chart));
    }
  },
  /** A script's source with line numbers, each line with a finding marked and its findings
   *  beside it. */
  async luaSource(path){
    let text;
    try{ text=await this.luaText(path); }catch(e){ return toast(String(e.message||e),'err',5000); }
    const found=((this._lua||{}).findings||[]).filter(f=>f.path===path && f.line);
    const at={}; for(const f of found) (at[f.line]=at[f.line]||[]).push(f);
    let d=$('#edLuaSrc');
    if(!d){
      d=document.createElement('div');
      d.id='edLuaSrc'; d.className='ori'; d.hidden=true;
      d.innerHTML='<div class="orihead"><b id="edLuaSrcH"></b><span style="flex:1"></span><button class="btn dim ic" id="edLuaSrcX" title="Close">&#x2715;</button></div>'+
        '<div class="oribody" id="edLuaSrcBody" style="overflow:auto;font-family:var(--mono);white-space:pre"></div>';
      WgUI.mount(d);
      d.querySelector('#edLuaSrcX').onclick=()=>{ d.hidden=true; };
    }
    d.querySelector('#edLuaSrcH').textContent=path+(found.length? ' - '+found.length+' finding(s)' : '');
    const lines=text.split(/\r?\n/), w=String(lines.length).length;
    wgSet(d.querySelector('#edLuaSrcBody'), lines.map((l,i)=>{
      const fs=at[i+1]||[];
      const mark=fs.length? (fs.some(f=>f.severity==='error')? 'bad' : 'from') : '';
      return wgEl('div',{class:mark,id:'edLuaL'+(i+1),style:fs.length? 'background:var(--acd)' : null},wgEl('span',{class:'from'},String(i+1).padStart(w,' ')+'  '),l,
        fs.length? wgEl('span',{class:mark},'   -- '+fs.map(f=>f.code+': '+f.message).join(' | ')) : null);
    }));
    d.hidden=false;
    const first=found[0]; if(first){ const el=$('#edLuaL'+first.line); if(el) el.scrollIntoView({block:'center'}); }
  },
  /** "Flowchart ▾": the whole script, or one of its functions. */
  async luaFlowMenu(at, path){
    let fns=[];
    try{ const r=await this.luaChart(path, 'functions'); fns=(r && r.functions)||[]; }catch(_){ fns=[]; }
    WgUI.menu(at, [{head:path}, {label:'The whole script', act:()=>this.luaChart(path, 'flow')}].concat(
      fns.length? [{sep:true}].concat(fns.slice(0,60).map(f=>({label:f.name, key:'line '+f.line, act:()=>this.luaChart(path, 'flow', f.line)}))) : []));
  },
});
