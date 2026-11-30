// Cell viewer regression check: the page in jsdom, driven by the real engine.
//
// Boots the assembled page (../../ui-dist/index.html) against `wg-view-serve` (the
// command bodies, headless), connects the fixture install in ./fixture as the
// Wraithguard setup, loads a cell, and fails on any page error or if the cell never
// loads. jsdom has no GPU: WebGL is a no-op stub, so this checks scripts, DOM wiring
// and the engine round trips, not pixels.
//
//   cargo build --profile serve --manifest-path ../../check-commands/Cargo.toml --bin wg-view-serve
//   npm install && node boot.js
//
// Env: WG_AI_CHECK=1 (the Scripts on for a few seconds, and what the AI did: with a WG_VIEW_CFG
// whose cell has an actor with its own AI package),
// Env: WG_VIEW_SERVE (engine path), WG_VIEW_CFG / WG_VIEW_CELL (override the fixture),
// WG_DEBUG (an expression to evaluate in the page and print), WG_MESH_VIEW=1 (the mesh
// viewer on the fixture's anim.nif (its tr.dds has tr_n.dds and tr_spec.dds beside it), from the
// load order and from disk, instead of a cell).
const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const path=require('path');
const CFG=process.env.WG_VIEW_CFG||path.join(__dirname,'fixture','openmw.cfg');
const MESH=!!process.env.WG_MESH_VIEW;
// WG_SETUP=1: the program on its own with no openmw.cfg yet (port 4.5): the Setup page opens
// on its own and loads nothing; its checks, Save (into a settings file of this run's) and
// "Save and load" are driven.
const SETUP=!!process.env.WG_SETUP;
const SETTINGS=path.join(require('os').tmpdir(), 'wg_boot_settings_'+process.pid+'.json');
const CELL=process.env.WG_VIEW_CELL?JSON.parse(process.env.WG_VIEW_CELL):{kind:'ext',x:9,y:9,name:'Lamptown',label:'Lamptown'};
/** The page as build.rs assembles it: ui/ORDER's parts, ui/LICENSE as a comment after
 *  <head>, and viewer_only.html before </head>. */
function assemble(){
  const ui=path.join(__dirname,'..');
  const order=fs.readFileSync(path.join(ui,'ORDER'),'utf8').split(/\r?\n/).map(l=>l.trim()).filter(l=>l && !l.startsWith('#'));
  let page=order.map(n=>{ const t=fs.readFileSync(path.join(ui,'src',n),'utf8'); return t.endsWith('\n')? t : t+'\n'; }).join('');
  const head=page.indexOf('<head>')+'<head>'.length;
  const licence=fs.readFileSync(path.join(ui,'LICENSE'),'utf8').split('-->').join('- ->');
  page=page.slice(0,head)+'\n<!--\n'+licence+'\n-->\n'+page.slice(head);
  const at=page.indexOf('</head>');
  const icon='data:image/png;base64,'+fs.readFileSync(path.join(ui,'wraithguard_icon.png')).toString('base64');
  return (page.slice(0,at)+fs.readFileSync(path.join(ui,'viewer_only.html'),'utf8')+page.slice(at))
    .split('__WG_ICON__').join(icon);
}
const html=process.argv[2]? fs.readFileSync(process.argv[2],'utf8') : assemble();

/* A stand-in for the Editor's links (once Wraithguard's endpoints, gui/editorlink.py): one
   record, its changes kept, so the Editor mode's dialog and pool can be driven here. Asked
   the way the real ones are, `editor_link`: the test's engine bridge answers the links of
   FAKE_LINKS from here while `fakeOn` (the Editor's part of the run), the rest from the
   engine (2026-11-10: the loopback POST, `wg_post`, went with the Python app). */
const FAKE_LINKS=new Set(['editRecord','editSet','editRevert','editRef','editRefSet','editRefRevert','editDuplicate','editInsert','editUses','editReplace','editScript','editTopics','editTopic','editNewResponse','editCopyTopic','editPlace','editNew','editNewSet','editNewRemove','editPending']);
let fakeOn=false;
/* Keyed by what the requests name (a field path, a record id, a new reference's uid): Maps, not
   plain objects, so no request can write `__proto__` (CodeQL js/remote-property-injection). */
const fakeWg={posts:[], queued:new Map(), reviewed:false, ref:null, refQueued:new Map(), refBase:{id:'', pos:[0,0,0]}, news:new Map()};
const fakeNewView=n=>({cell:n.cell, uid:n.uid, id:n.fields.get('id'), tag:n.tag, new:true, plugins:n.plugins||[],
  fields:['translation','rotation','scale','deleted'].map(path=>({path, value:n.fields.get(path)==null? null : n.fields.get(path),
    kind:path==='scale'?'float':path==='deleted'?'bool':'vec3', editable:true}))});
const fakeRefView=()=>({cell:fakeWg.ref.cell, origin:fakeWg.ref.origin, refr:fakeWg.ref.refr, id:fakeWg.refBase.id,
  winner:'Lamp.esm', plugins:fakeWg.ref.plugins||['Lamp.esm'],
  fields:[
    {path:'translation', value:fakeWg.refBase.pos, kind:'vec3', editable:true},
    {path:'rotation', value:[0,0,0], kind:'vec3', editable:true},
    {path:'scale', value:null, kind:'float', editable:true},
    {path:'deleted', value:null, kind:'bool', editable:true},
    {path:'lock_level', value:null, kind:'int', editable:true},
    {path:'destination', value:null, kind:'door', editable:true},
  ].map(f=> fakeWg.refQueued.has(f.path)? Object.assign(f,{queued:fakeWg.refQueued.get(f.path)}) : f)});
const fakeView=()=>({tag:'LIGH', type:'Light', id:'lamp_lit', winner:'Lamp.esm', plugins:['Lamp.esm'], whole:null,
  fields:[
    {path:'id', value:'lamp_lit', editable:false, kind:'str', options:[]},
    {path:'mesh', value:'x\\lamp.nif', editable:true, kind:'str', options:[]},
    {path:'data.radius', value:256, editable:true, kind:'int:0:4294967295', options:[]},
    {path:'flags', value:'', editable:true, kind:'flags:ObjectFlags', options:['DELETED','PERSISTENT']},
    {path:'inventory', value:[[5,'gold_001'],[1,'torch']], editable:true, kind:'list', options:[], count:2},
    {path:'filters', value:[{slot:'Slot0', function:'PcLevel', comparison:'Greater', value:{Integer:5}}], editable:true, kind:'list', options:[], count:1},
  ].map(f=> fakeWg.queued.has(f.path)? Object.assign(f,{queued:fakeWg.queued.get(f.path), source:'typed'}) : f)});
fakeWg.made=new Map();
/** One link answered: `{code, text}`, as the endpoint answered (200 and its JSON, or a
 *  refusal's code and words). */
function fakeLink(name, body){
  const res={code:200, text:'', writeHead(c){ this.code=c; }, end(t){ this.text=t||''; }};
  {
    const b=body? JSON.parse(body) : {};
    fakeWg.posts.push([name,b]);
    let out;
    // The record asked for, as the real one answers (the page drops an answer for another record).
    if(name==='editRecord') out=Object.assign(fakeView(), b.tag && b.id? {tag:b.tag, id:b.id} : {});
    else if(name==='editUses') out={tag:b.tag, id:b.id, live:3, cells:2, uses:[
      {plugin:'Lamp.esm', type:'LeveledItem', tag:'LEVI', key:'l_lamps', paths:['items.0.0'], count:1, wins:true},
      {plugin:'Lamp.esm', type:'Container', tag:'CONT', key:'old_chest', paths:['inventory.0.1'], count:1, wins:false},
      {plugin:'Lamp.esm', type:'Cell', tag:'CELL', key:'(9, 9)', paths:['references'], count:2, wins:true}]};
    else if(name==='editTopics') out=[{id:'Greeting 0', type:'Greeting', plugins:['Lamp.esm']}, {id:'Rumors', type:'Topic', plugins:['Lamp.esm','Mod.esp']},
                                      {id:'MS_Lamp', type:'Journal', plugins:['Lamp.esm']}];
    else if(name==='editTopic' && b.topic==='MS_Lamp') out={id:b.topic, type:'Journal', responses:[
      {id:'j100', text:'Done.', speaker:'', disposition:100, plugins:['Lamp.esm'], winner:'Lamp.esm', orphan:false, quest:'Finished'},
      {id:'j0', text:'The Lamp', speaker:'', disposition:0, plugins:['Lamp.esm'], winner:'Lamp.esm', orphan:false, quest:'Name'}]};
    else if(name==='editTopic') out={id:b.topic, type:'Topic', responses:[
      {id:'101', text:'First.', speaker:'race: Dark Elf', disposition:0, plugins:['Lamp.esm'], winner:'Lamp.esm', orphan:false},
      {id:'102', text:'Orphaned.', speaker:'', disposition:0, plugins:['Mod.esp'], winner:'Mod.esp', orphan:true}]};
    else if(name==='editCopyTopic'){
      if(b.newId.toLowerCase()==='greeting 0'){ res.writeHead(400); res.end('Greeting 0 is already a topic in this load order'); return res; }
      fakeWg.copied=b;
      out={id:b.newId, type:'Topic', responses:[{id:'901', text:'First.', speaker:'', disposition:0, plugins:['(this patch)'], winner:'(this patch)', orphan:false, quest:''}]};
    }
    else if(name==='editNewResponse'){
      fakeWg.newResp=b;
      out=Object.assign(fakeView(), {tag:'INFO', type:'DialogueInfo', id:'777', new:true, winner:'(this patch)', plugins:['(this patch)']});
    }
    else if(name==='editScript'){
      const text=b.text!=null? b.text : 'begin payme\nend';
      out={id:'payme', text, compiled:true, queued:false, listing:'0000  Return',
           findings:/oops/.test(text)? [{line:2, level:'error', message:"'if' is never closed"}] : []};
    }
    else if(name==='editReplace'){
      if(b.newId==='nothing'){ res.writeHead(400); res.end('nothing is not a Light of this load order'); return res; }
      out={changed:3, refs:2, scripts:0};
    }
    else if(name==='editInsert'){
      if(fakeWg.made.has(b.newId.toLowerCase()) || b.newId.toLowerCase()==='lamp_lit'){ res.writeHead(400); res.end(b.newId+' is already a Light id in this load order'); return res; }
      fakeWg.made.set(b.newId.toLowerCase(), {tag:b.tag, id:b.newId});
      out=Object.assign(fakeView(), {tag:b.tag, id:b.newId, new:true, winner:'(this patch)', plugins:['(this patch)']});
    }
    else if(name==='editDuplicate'){
      if(fakeWg.made.has(b.newId.toLowerCase()) || b.newId.toLowerCase()==='lamp_lit'){ res.writeHead(400); res.end(b.newId+' is already a Light id in this load order'); return res; }
      fakeWg.made.set(b.newId.toLowerCase(), {tag:'LIGH', id:b.newId});
      out=Object.assign(fakeView(), {id:b.newId, new:true, winner:'(this patch)', plugins:['(this patch)']});
    }
    else if(name==='editRevert' && fakeWg.made.has(String(b.id).toLowerCase()) && !b.path){ fakeWg.made.delete(String(b.id).toLowerCase()); out=fakeView(); }
    else if(name==='editSet'){
      if(b.path==='id'){ res.writeHead(400); res.end('id cannot be changed here'); return res; }
      fakeWg.queued.set(b.path, b.value); out=fakeView();
    } else if(name==='editRevert'){ if(b.path) fakeWg.queued.delete(b.path); else fakeWg.queued.clear(); out=fakeView(); }
    else if(name==='editRef'){ fakeWg.ref=b; out=fakeRefView(); }
    else if(name==='editPlace'){
      const uid='new-'+(fakeWg.news.size+1).toString(16).padStart(8,'0');
      const n={cell:b.cell, uid, tag:b.tag, plugins:b.plugins, fields:new Map([['id',b.id], ['translation',b.translation], ['rotation',b.rotation||[0,0,0]]])};
      fakeWg.news.set(uid, n); out=fakeNewView(n);
    }
    else if(name==='editNew'){ const n=fakeWg.news.get(b.uid); if(!n){ res.writeHead(400); res.end('That new reference is no longer in the patch'); return res; } out=fakeNewView(n); }
    else if(name==='editNewSet'){ const n=fakeWg.news.get(b.uid); n.fields.set(b.path, b.value); out=fakeNewView(n); }
    else if(name==='editNewRemove'){ fakeWg.news.delete(b.uid); res.writeHead(200); res.end('ok'); return res; }
    else if(name==='editRefSet'){
      if(b.path==='scale' && b.value>2){ res.writeHead(400); res.end('scale is 0.5 to 2.0'); return res; }
      fakeWg.ref=Object.assign({}, b); fakeWg.refQueued.set(b.path, b.value); out=fakeRefView();
    } else if(name==='editRefRevert'){ if(b.path) fakeWg.refQueued.delete(b.path); else fakeWg.refQueued.clear(); out=fakeRefView(); }
    else if(name==='editPending'){
      out=fakeWg.queued.size?
        [{tag:'LIGH', type:'Light', id:'lamp_lit', whole:null, changes:[...fakeWg.queued].map(([path,value])=>({path,value}))}] : [];
      for(const m of fakeWg.made.values())
        out.push({tag:m.tag, type:'Light', id:m.id, whole:null, made:{source:'Lamp.esm', name:'Lamp', mesh:'x\\lamp.nif'}, changes:[]});
      if(fakeWg.ref && fakeWg.refQueued.size)
        out.push({tag:'', type:'Reference', id:fakeWg.ref.origin+':'+fakeWg.ref.refr+' in '+fakeWg.ref.cell, whole:null,
                  ref:{cell:fakeWg.ref.cell, origin:fakeWg.ref.origin, refr:fakeWg.ref.refr, plugins:fakeWg.ref.plugins||[]},
                  changes:[...fakeWg.refQueued].map(([path,value])=>({path,value}))});
      for(const n of fakeWg.news.values())
        out.push({tag:'', type:'NewReference', id:n.fields.get('id')+' (new) in '+n.cell, whole:null,
                  new:{cell:n.cell, uid:n.uid, id:n.fields.get('id'), tag:n.tag, plugins:n.plugins||[]},
                  changes:[...n.fields].map(([path,value])=>({path,value}))});
    }
    else { res.writeHead(404); res.end('no link '+name); return res; }
    res.writeHead(200); res.end(JSON.stringify(out));
  }
  return res;
}
const {spawn}=require('child_process');
/* The engine: WG_VIEW_SERVE, or the first of the builds that is there - the `serve`
   profile, then release, then debug. CI builds release since 2026-11-23; this looked only
   at target/serve, the spawn failed, the failure went to the catch-all below, and every
   engine call waited for ever (the run hung until GitHub cancelled it, an hour on). A
   missing engine, or one that cannot start, now ends the run at once and says so. */
const exe=process.platform==='win32'? '.exe' : '';
const ENGINE=process.env.WG_VIEW_SERVE || ['serve','release','debug']
  .map(p=>path.join(__dirname,'../../target',p,'wg-view-serve'+exe)).find(f=>fs.existsSync(f));
if(!ENGINE){
  console.error('boot: no wg-view-serve built (looked in viewer-shell/target/serve, release and debug). Build it:\n'+
    '  cargo build --profile serve --manifest-path viewer-shell/check-commands/Cargo.toml --bin wg-view-serve');
  process.exit(1);
}
const eng=spawn(ENGINE,[],{stdio:['pipe','pipe','inherit']});
eng.on('error',e=>{ console.error('boot: the engine ('+ENGINE+') did not start: '+e.message); process.exit(1); });
eng.on('exit',(code,sig)=>{ if(!booted){ console.error('boot: the engine ('+ENGINE+') ended early: '+(sig||('exit code '+code))); process.exit(1); } });
let booted=false;   // set once the checks are over, so the engine's own shutdown is not a failure
/* And a ceiling on the whole run: a normal one is under two minutes. Whatever else waits for
   ever, the run fails with what it was waiting on rather than holding the runner. */
const LIMIT=+process.env.WG_BOOT_LIMIT||10*60*1000;
setTimeout(()=>{ console.error('boot: still running after '+Math.round(LIMIT/1000)+' s - the engine calls asked for: '+
  [...new Set(calls)].join(' ')+'; unanswered: '+waiting.size); process.exit(1); }, LIMIT).unref();
let nextId=1; const waiting=new Map(); let buf='';
eng.stdout.on('data',d=>{buf+=d; let nl; while((nl=buf.indexOf('\n'))>=0){const line=buf.slice(0,nl); buf=buf.slice(nl+1); let m; try{m=JSON.parse(line);}catch(e){continue;} if(m.ready) continue; const w=waiting.get(m.id); if(w){waiting.delete(m.id); w(m);}}});
function engineCall(cmd,args){ return new Promise((res,rej)=>{ const id=nextId++; waiting.set(id,m=>{ if('err' in m) rej(m.err); else if('b64' in m){ const b=Buffer.from(m.b64,'base64'); res(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)); } else res(m.ok); }); eng.stdin.write(JSON.stringify({id,cmd,args:args||{}})+'\n'); }); }
const errors=[], calls=[], replies={}, tainted=new Set();
// A throw inside a page event handler surfaces here in jsdom: record it, keep going.
const short=e=>String(e&&e.stack||e).split('\n').filter(l=>!l.includes('node_modules')).slice(0,4).join(' | ');
process.on('uncaughtException',e=>errors.push('uncaught: '+short(e)));
process.on('unhandledRejection',e=>errors.push('unhandled: '+short(e)));
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push('jsdomError: '+(e.detail&&e.detail.stack||e.message).split('\n').slice(0,3).join(' | ')));
vc.on('error',(...a)=>errors.push('console.error: '+a.map(String).join(' ').slice(0,300)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,url:'http://tauri.localhost/index.html',
  beforeParse(w){
    /* WG_TAINT=1: every string in the engine's JSON answers ends in markup, as a mod's record
       or file name could; any that reaches the page as markup is listed at the end. Text a
       command returns as it is (TEXT in 03_core.js) is left alone. */
    const TAINT='<b data-taint="1">!</b>';
    const taint=v=>typeof v==='string'? v+TAINT : Array.isArray(v)? v.map(taint)
      : v && typeof v==='object'? Object.fromEntries(Object.entries(v).map(([k,x])=>[k,taint(x)])) : v;
    const taintOf=(cmd,r)=>{
      if(!process.env.WG_TAINT || r instanceof ArrayBuffer || /^(viewer_profile_read)$/.test(cmd) && !(process.env.WG_TAINT==='2' && cmd==='open_install')) return r;
      if(cmd==='open_install' && process.env.WG_TAINT!=='2') return r;
      try{ return JSON.stringify(taint(typeof r==='string'? JSON.parse(r) : r)); }catch(_){ return r; }
    };
    if(process.env.WG_TAINT) new w.MutationObserver(ms=>{ for(const m of ms) for(const n of m.addedNodes){
      const hits=n.nodeType===1? (n.matches('[data-taint]')? [n] : [...n.querySelectorAll('[data-taint]')]) : [];
      for(const h of hits){ let p=h.parentElement; while(p && !p.id && !p.className) p=p.parentElement;
        tainted.add((p? (p.id? '#'+p.id : '.'+String(p.className).split(/\s+/)[0]) : '?')+': '+String((h.parentElement||h).textContent||'').replace(/\s+/g,' ').slice(0,80)); } } })
      .observe(w.document,{childList:true, subtree:true});
    w.__TAURI__={core:{invoke:(cmd,args,opts)=>{calls.push(cmd);
      // A raw request (Engine.send): its bytes go down the pipe as base64, with its headers.
      if(args && ArrayBuffer.isView(args)) args={body:Buffer.from(args.buffer, args.byteOffset, args.byteLength).toString('base64'), headers:(opts && opts.headers)||{}};
      // The Editor's part of the run: the stand-in's links named beside the engine's, and answered.
      if(fakeOn && cmd==='editor_link' && FAKE_LINKS.has(args.name)){
        const r=fakeLink(args.name, args.body);
        return r.code===200? Promise.resolve(r.text) : Promise.reject(r.text||('the link answered '+r.code));
      }
      if(fakeOn && cmd==='editor_open') return engineCall(cmd,args).then(r=>JSON.stringify([...new Set([...(typeof r==='string'? JSON.parse(r) : r||[]), ...FAKE_LINKS])]));
      return engineCall(cmd,args).then(r=>{ if(!(r instanceof ArrayBuffer)) replies[cmd]=typeof r==='string'? r : JSON.stringify(r); return taintOf(cmd,r); });}},
                 dialog:{open:async()=>null,save:async()=>null}};
    w.__WG_VIEW__= SETUP ? {cfg:null, app:true, setup:false, extra:{settingsFile:SETTINGS}} : MESH ? {cfg:CFG, meshView:true, extra:{meshes:[
        {path:'meshes/x/anim.nif', label:'Load order'},
        {path:path.join(__dirname,'fixture','Data Files','meshes','x','anim.nif'), label:'On disk'}]}}
      : {cfg:CFG, cell:CELL, extra:{}};
    // No WebGL in jsdom (the viewport reports no context); 2D canvases get a no-op
    // context so map and swatch drawing run.
    const noop2d=()=>new Proxy({canvas:null},{get(t,k){ if(k in t) return t[k]; if(k==='getImageData'||k==='createImageData') return (x,y,wd,ht)=>({data:new Uint8ClampedArray(4*(wd||1)*(ht||1)),width:wd||1,height:ht||1}); if(k==='measureText') return ()=>({width:0}); if(/^create/.test(k)) return ()=>({addColorStop(){}}); return ()=>{}; }, set(t,k,v){ t[k]=v; return true; }});
    // A stub WebGL2: every call succeeds and draws nothing. Enough for the renderer to
    // initialise, so the cell-load path (engine calls, geometry decode, scene build) runs.
    const K={}; let kn=0x9000; const glConst=k=>K[k]||(K[k]=++kn);
    const handle=()=>({});
    const PARAMS={MAX_TEXTURE_SIZE:8192,MAX_SAMPLES:4,MAX_TEXTURE_IMAGE_UNITS:16,MAX_COMBINED_TEXTURE_IMAGE_UNITS:32,MAX_VERTEX_ATTRIBS:16,MAX_DRAW_BUFFERS:8,MAX_COLOR_ATTACHMENTS:8,MAX_UNIFORM_BLOCK_SIZE:65536,MAX_VERTEX_UNIFORM_VECTORS:1024,MAX_FRAGMENT_UNIFORM_VECTORS:1024,MAX_RENDERBUFFER_SIZE:8192,MAX_VIEWPORT_DIMS:[8192,8192],MAX_ARRAY_TEXTURE_LAYERS:256,MAX_3D_TEXTURE_SIZE:2048,VERSION:'WebGL 2.0 (stub)',SHADING_LANGUAGE_VERSION:'WebGL GLSL ES 3.00',VENDOR:'stub',RENDERER:'stub'};
    function stubGL(canvas){
      const gl=new Proxy({canvas, drawingBufferWidth:1400, drawingBufferHeight:900},{get(t,k){
        if(k in t) return t[k];
        if(typeof k!=='string') return undefined;
        if(/^[A-Z0-9_]+$/.test(k)) return glConst(k);
        switch(k){
          case 'getExtension': return n=>new Proxy({},{get(_,c){ return typeof c==='string'&&/^[A-Z0-9_]+$/.test(c)? glConst(c) : ()=>handle(); }});
          case 'getSupportedExtensions': return ()=>['EXT_color_buffer_float','EXT_texture_filter_anisotropic','OES_texture_float_linear','WEBGL_compressed_texture_s3tc','EXT_texture_compression_bptc','EXT_texture_compression_rgtc'];
          case 'getParameter': return p=>{ for(const n in PARAMS) if(glConst(n)===p) return PARAMS[n]; return 0; };
          case 'getShaderParameter': return ()=>true;
          case 'getProgramParameter': return (_,p)=> (p===glConst('ACTIVE_UNIFORMS')||p===glConst('ACTIVE_ATTRIBUTES')||p===glConst('ACTIVE_UNIFORM_BLOCKS'))? 0 : true;
          case 'getShaderInfoLog': case 'getProgramInfoLog': return ()=>'';
          case 'checkFramebufferStatus': return ()=>glConst('FRAMEBUFFER_COMPLETE');
          case 'getUniformLocation': return ()=>handle();
          case 'getAttribLocation': return ()=>0;
          case 'getUniformBlockIndex': return ()=>0;
          case 'getError': return ()=>0;
          case 'isContextLost': return ()=>false;
          case 'getContextAttributes': return ()=>({antialias:true,alpha:false,depth:true,stencil:false});
          case 'getShaderPrecisionFormat': return ()=>({rangeMin:127,rangeMax:127,precision:23});
          case 'fenceSync': return ()=>handle();
          case 'clientWaitSync': return ()=>glConst('ALREADY_SIGNALED');
          case 'getSyncParameter': return ()=>glConst('SIGNALED');
          case 'getQueryParameter': return ()=>0;
          case 'readPixels': return ()=>{};
        }
        if(/^(create|get)/.test(k)) return ()=>handle();
        return ()=>{};
      }, set(t,k,v){ t[k]=v; return true; }});
      return gl;
    }
    w.WebGL2RenderingContext=w.WebGL2RenderingContext||function(){};
    w.HTMLCanvasElement.prototype.getContext=function(kind){ if(kind==='2d') return noop2d(); if(/webgl/.test(kind)) return this.__gl||(this.__gl=stubGL(this)); return null; };
    w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:,';
    w.TextDecoder=w.TextDecoder||require('util').TextDecoder; w.TextEncoder=w.TextEncoder||require('util').TextEncoder;
    w.ImageData=w.ImageData||class{constructor(a,b,c){ if(typeof a==='number'){this.width=a;this.height=b;this.data=new Uint8ClampedArray(4*a*b);} else {this.data=a;this.width=b;this.height=c||(a.length/4/b);} }};
    w.createImageBitmap=w.createImageBitmap||(async()=>({width:1,height:1,close(){}}));
    /* The page's own assets (ui/assets), served beside it as build.rs copies them - the
       bundled water_NRM.dds is fetched this way. Anything else is not there. */
    w.fetch=async url=>{
      const f=path.join(__dirname,'..','assets',path.basename(String(url).split('?')[0]));
      if(!fs.existsSync(f)) return {ok:false, status:404, arrayBuffer:async()=>new ArrayBuffer(0)};
      const b=fs.readFileSync(f);
      return {ok:true, status:200, arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
    };
    w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){}}));
    w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
    w.requestAnimationFrame=f=>setTimeout(()=>f(Date.now()),16);
    w.addEventListener('error',e=>errors.push('error: '+(e.error&&e.error.stack||e.message).split('\n').slice(0,3).join(' | ')));
    w.addEventListener('unhandledrejection',e=>errors.push('rejection: '+String(e.reason&&e.reason.stack||e.reason).split('\n').slice(0,3).join(' | ')));
  }});
/* The Preview features since 4.2.0, each through the flag its code sets for the tests.
   The GL context is a stub, so these prove the paths run and set their state - not how
   the result looks (that is a check by eye, on a real setup). Each check draws a
   frame itself with the options it needs, and puts them back after. */
async function features(w){
  // The page's globals are `const`s of its scripts, not window properties.
  const R=w.eval('App.R'), Sky=w.eval('Sky'), done=[];
  const fail=m=>errors.push('feature: '+m);
  const frame=()=>{ try{ R.draw(); }catch(e){ fail('a frame threw: '+short(e)); } };
  const saved={...R.opts}, weather=Sky.weather;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  R.opts.mgeWater=true; R.opts.room=null;
  // Waves: drawn with Waves on; not with it off, nor at Wave height 0.
  R.opts.waves=true; R.opts.waveHeight=50; frame();
  if(R.wavesDrawn!==true) fail('waves were not drawn with Waves on');
  R.opts.waves=false; frame();
  if(R.wavesDrawn!==false) fail('waves were drawn with Waves off');
  R.opts.waves=true; R.opts.waveHeight=0; frame();
  if(R.wavesDrawn!==false) fail('waves were drawn at Wave height 0');
  R.opts.waveHeight=50;
  done.push('waves');
  // Rain ripples: in the four wet weathers with Waves on; not in Clear, nor in a true interior.
  const rainIn=(wx,room)=>{ R._rainT=undefined; R.rainDrawn=false; Sky.weather=wx; R.opts.weather=wx; R.opts.room=room||null; frame(); R.opts.room=null; return R.rainDrawn===true; };
  for(const wx of ['Rain','Thunderstorm','Snow','Blizzard']) if(!rainIn(wx)) fail('no rain ripples in '+wx);
  if(rainIn('Clear')) fail('rain ripples in Clear');
  // A true interior as 18_cellpreview.js sets it: its AMBI light (a quasi-exterior has none).
  const room={ambient:[0.35,0.35,0.35], sunlight:[0.45,0.45,0.45], fog:[0.12,0.12,0.14], fogDensity:0};
  if(rainIn('Rain',room)) fail('rain ripples in a true interior');
  done.push('rain ripples');
  // Bloom: the pass runs with Bloom on, and not with it off.
  R.opts.bloom=true; frame();
  if(R.bloomDrawn!==true) fail('bloom did not run with Bloom on');
  R.opts.bloom=false; frame();
  if(R.bloomDrawn===true) fail('bloom ran with Bloom off');
  done.push('bloom');
  // Every weather: a frame without a throw, and Wonders of Water's numbers for it.
  for(const wx of Sky.WEATHERS){
    Sky.weather=wx; R.opts.weather=wx; R.opts.waterDepth=true; frame();
    const m=Sky.wowNow(null), want=Sky.WOW_WEATHER[wx];
    if(!m || !want || m.waveHeight!==want.waveHeight || m.caustics!==want.caustics) fail('Wonders of Water numbers wrong in '+wx);
    if(Math.abs(R.wowScale('waveHeight')-want.waveHeight)>1e-6) fail('the waves do not take Wonders of Water\'s height in '+wx);
    const c=Sky.at && Sky.at(12);
    if(c && JSON.stringify(c).includes('NaN')) fail('the sky ramp has NaN in '+wx);
  }
  if(Sky.wowNow(room).waveHeight!==0) fail('Wonders of Water gives waves in a true interior');
  R.opts.waterDepth=false;
  done.push('ten weathers');
  // Shadows: each Shadow detail builds its map at that size.
  Sky.weather='Clear'; R.opts.weather='Clear'; R.opts.shadows=true;
  /* Since Gardenfell 18fa the cascades (up to SHADOW_MAX_CASCADES) sit side by side in one
     atlas, so a cascade is at most MAX_TEXTURE_SIZE / that many: 1638 on this stub's 8192,
     2048 on the 16384 that Windows (ANGLE) and the Steam Deck report. */
  const shCap=Math.floor(8192/w.eval('SHADOW_MAX_CASCADES'));
  for(const res of [512,1024,2048]){
    R.opts.shadowRes=res; R.shadowDrawn=false; frame();
    const want=Math.min(res, shCap);
    if(!(R._shT && R._shT.res===want && R._shT.ok)) fail('no '+want+' shadow map for detail '+res+' ('+JSON.stringify(R._shT&&{res:R._shT.res,ok:R._shT.ok})+')');
    if(R.shadowDrawn!==true) fail('the shadow pass did not run at '+res);
  }
  done.push('shadows');
  // The bundled water_NRM.dds: the fixture has no MGE folder, so the viewer's own is used.
  const mv=R.makeVolume; let vol=null;
  R.makeVolume=function(W,H,D,data){ vol=[W,H,D,data&&data.length]; return mv.apply(this,arguments); };
  R.dropWaterVolume(); R._wnrmBundled=undefined; frame();
  for(let i=0;i<100 && !R._wnrm;i++) await sleep(50);
  R.makeVolume=mv;
  if(!R._wnrm) fail('the bundled water_NRM.dds was not loaded');
  else if(!vol || vol[0]!==256 || vol[1]!==256 || vol[2]!==32 || vol[3]!==256*256*32*4) fail('the bundled water_NRM.dds decoded wrong: '+JSON.stringify(vol));
  else done.push('water_NRM.dds');
  Object.keys(R.opts).forEach(k=>{ if(!(k in saved)) delete R.opts[k]; });
  Object.assign(R.opts,saved); Sky.weather=weather; R.dirty=true;
  await tools(w, R, fail, done, sleep);
  console.log('features:', done.join(', '));
}

/* The review, landscape, overlay and link tools (48_wg_tools.js), against the fixture's
   Lamptown: Lamp.esm places its lamps and doors. */
async function tools(w, R, fail, done, sleep){
  const T=w.eval('WgTools'), App=w.eval('App'), d=w.document;
  const scene=async()=>{ for(let i=0;i<300 && !App._scene;i++) await sleep(50); return !!App._scene; };
  for(const id of ['acc_cell','acc_light','acc_scene','acc_water','acc_fx','acc_review','acc_land','acc_ovl','acc_links'])
    if(!d.getElementById(id)) fail('no Preview group '+id);
  const count=()=>R.pickables.length;
  const before=count();
  // Review: Lamp.esm's objects marked as placed; left out, they are gone.
  T.review='Lamp.esm'; T.without=false; T.reload();
  if(!await scene()) fail('the scene did not come back for the review');
  const added=R.pickables.filter(p=>p.mark==='added').length;
  if(!added) fail('Review a mod marked nothing Lamp.esm placed');
  if(!R.hasOverlay('review')) fail('the review drew no markers');
  T.without=true; T.reload(); await scene();
  if(count()>=before) fail('leaving Lamp.esm out did not take its objects away ('+count()+' of '+before+')');
  T.review=''; T.without=false; T.reload(); await scene();
  if(count()!==before) fail('the cell did not come back whole after the review ('+count()+' of '+before+')');
  done.push('review ('+added+' placed)');
  // Checks run and list.
  for(const k of ['float','dupes','moved','missing']){ try{ T.runCheck(k,true); }catch(e){ fail('check '+k+' threw: '+e); } }
  T.runCheck('clear',true);
  // Overlays.
  for(const k of ['lights','doors','collision','pathgrid','reach']){
    T.ovl[k]=true;
    try{ await T.overlay(k); }catch(e){ fail('overlay '+k+' threw: '+e); }
  }
  for(const k of ['lights','doors','collision']) if(!R.hasOverlay(k)) fail('the '+k+' overlay drew nothing');
  for(const k of Object.keys(T.ovl)){ T.ovl[k]=false; await T.overlay(k); }
  // The built-in Construction Set markers (R-Zero's) load, and draw as outlines.
  for(const f of ['marker_arrow','marker_travel','marker_creature','marker_character','marker_ruler']){
    const mk=await w.eval("loadMesh('__wg/"+f+".nif')");
    if(!mk || mk.err || !(mk.parts||[]).length) fail('the built-in '+f+'.nif did not load: '+(mk&&mk.err));
  }
  T.ovl.markers=true; await T.overlay('markers'); T.ovl.markers=false; await T.overlay('markers');
  // Measure.
  T.setMeasure(true); T.measure.a=[0,0,0]; T.measure.b=[300,400,0]; T.measureDraw();
  if(!/Distance 500 u/.test((d.getElementById('wgMeasure')||{}).textContent||'')) fail('the tape did not measure 500');
  T.setMeasure(false);
  done.push('overlays, measure');
  // Land: the merged-lands request goes through and the editors come back.
  T.land='overwrite'; T.reload(); await scene();
  const c0=App._scene.cells[0];
  if(!Array.isArray(c0.landEditors) || !c0.landEditors.length) fail('no land editors for the cell');
  T.land=''; T.reload(); await scene();
  // Links.
  const line=T.copySpot()||'';
  if(!/^coe 9 9\nplayer->position /.test(line)) fail('the console line is wrong: '+JSON.stringify(line));
  if(!/Lamptown/.test(T.reportText())) fail('the report does not name the cell');
  await T.whereUsed('mesh','x\\lamp.nif');
  if(!d.querySelectorAll('#wgUseList .it').length) fail('Where used found nothing for x\\lamp.nif');
  // The heat runs yellow to red with rank.
  const C=w.eval('WgCoverage');
  const lo=C.ramp(0), hi=C.ramp(1);
  if(!(lo[1]>0.8 && hi[1]<0.1 && hi[0]>0.4)) fail('the heat ramp does not run yellow to red');
  done.push('land, links, heat');
  // A teleporting door: "Go through" in the inspector and in the full help.
  const Ori=w.eval('Ori');
  const door=R.pickables.find(p=>p.door && p.door.cell);
  if(!door) fail('no teleporting door among the pickables');
  else{
    await Ori.show(door);
    if(!d.querySelector('#oriBody #oriDoorGo')) fail('the inspector has no Go through for '+door.id);
    const tfh=d.getElementById('tfhPanel');
    if(!tfh || tfh.hidden || !tfh.querySelector('#tfhDoorGo')) fail('the full help has no Go through for '+door.id);
    Ori.hide();
    done.push('door buttons');
  }
  /* Gardenfell's pieces brought in on 2026-10-12: the viewport pills, the post effects on
     unless the install says, the left panel's width, the find bar. */
  { const d=w.document, top=d.getElementById('vpTop');
    if(!top || !top.contains(d.getElementById('pvBright')) || !top.contains(d.getElementById('p_grassfar'))) fail('the viewport pills are missing');
    if(d.getElementById('vpCells').hidden) fail('an exterior cell does not show the rings pill');
    if(!d.getElementById('vpView').hidden) fail('an exterior cell shows the room view-distance pill');
    w.eval("App.syncViewPills('int')");
    const vf=d.getElementById('p_viewfar');
    vf.value='2'; vf.dispatchEvent(new w.Event('input',{bubbles:true}));
    if(R.opts.viewFar!==2*8192) fail('the view distance pill does not reach the renderer: '+R.opts.viewFar);
    vf.value=vf.max; vf.dispatchEvent(new w.Event('input',{bubbles:true}));
    if(R.opts.viewFar!==0) fail('the view distance at its top is not no limit: '+R.opts.viewFar);
    w.eval("App.syncViewPills('ext')");
    for(const [id,k] of [['p_shafts','sunshafts'],['p_fxaa','fxaa'],['p_dof','dof']])
      if(!!R.opts[k]!==d.getElementById(id).checked) fail(id+' and the renderer disagree');
    w.eval("Panels.set('left',420,false)");
    if(d.documentElement.style.getPropertyValue('--left-w')!=='420px') fail('the left panel width does not apply');
    if(!w.eval("JSON.stringify(PrevSettings.native())").includes('panel_left')) fail('the profile does not keep the left panel width');
    w.eval("Panels.reset(false)");
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true}));
    if(d.getElementById('findBar').hidden) fail('Ctrl+F did not open the find bar');
    d.getElementById('findText') && d.getElementById('findText').focus();
    w.eval('Finder.close()');
    if(!d.getElementById('findBar').hidden) fail('the find bar did not close');
    done.push('gardenfell ui');
  }
  /* Distant land (57_wg_distant.js): off, as this fixture's install draws none; switched
     on, the land past the rings arrives as one mesh, its nearest point exactly the rings'
     edge; saved once switched; switched off, gone. */
  { const d=w.document, e=d.getElementById('p_distant');
    if(!e) fail('there is no Distant land switch');
    else{
      if(w.eval('WgDistant.wanted()') || e.checked) fail('distant land is on though the install draws none');
      e.checked=true; e.dispatchEvent(new w.Event('change',{bubbles:true}));
      await w.eval('WgDistant.refresh(App.R, App._scene.centre, App._scene.origin, adjacentRings())');
      const st=JSON.parse(w.eval('JSON.stringify(WgDistant.stats)')||'null');
      const rings=w.eval('adjacentRings()');
      if(!R.distant || !st || !(st.cells>0) || !(st.triangles>0)) fail('distant land was not built: '+JSON.stringify(st)+' '+w.eval('WgDistant.err'));
      else if(Math.abs(st.nearest-(rings*8192+4096))>1) fail('distant land is not at the rings\' edge: '+st.nearest+' for '+rings+' rings');
      if(!w.eval("JSON.stringify(PrevSettings.native())").includes('distant_land')) fail('the Distant land switch is not saved');
      e.checked=false; e.dispatchEvent(new w.Event('change',{bubbles:true}));
      await w.eval('WgDistant.refresh(App.R, App._scene.centre, App._scene.origin, adjacentRings())');
      if(R.distant) fail('distant land stays after it is switched off');
      done.push('distant land ('+(st? st.cells+' cells, '+st.triangles+' triangles' : '-')+')');
    }
  }
  await editor(w, R, fail, done, sleep);
}

/* The Editor's drag in the render window, with the pointer's rays stood in for: a slide
   across the ground plane, a Shift-drag turn about Z, and F onto the ground. Each is
   checked by what reaches the stand-in Wraithguard. */
async function dragging(E, R, lamp, fail, sleep){
  if(!E.selected()){ fail('the clicked object is not selectable for dragging'); return; }
  const m=lamp.m, L=[m[3],m[7],m[11]], W=lamp.wpos.slice();
  let ex=L[0];
  const gz=R.groundZ;
  R.pickAt=()=>{ const sel=E.selected(); return sel? sel.hit : lamp; };
  R.rayAt=()=>({eye:[ex, L[1], L[2]+1000], dir:[0,0,-1]});
  const sent=async()=>{
    const n=fakeWg.posts.length;
    for(let i=0;i<100 && !fakeWg.posts.slice(n).some(p=>p[0]==='editRefSet');i++) await sleep(30);
    await sleep(60);
    return fakeWg.posts.slice(n).filter(p=>p[0]==='editRefSet').map(p=>p[1]);
  };
  const near=(a,b)=>Math.abs(a-b)<0.05;
  try{
    const g=E.grab({clientX:10, clientY:10, shiftKey:false});
    if(!g) fail('a press on the selected object does not grab it');
    else{
      ex=L[0]+100; g.move({clientX:60, clientY:10, shiftKey:false});
      const posts=sent(); g.end({});
      const t=(await posts).find(b=>b.path==='translation');
      if(!t || !near(t.value[0], W[0]+100) || !near(t.value[1], W[1]) || !near(t.value[2], W[2]))
        fail('the slide was not sent as the moved position: '+JSON.stringify(t)+' from '+JSON.stringify(W));
      if(!(E.live.get(lamp.refKey.toLowerCase())||{}).translation) fail('the moved lamp is not drawn moved');
      if(!E.editedCells.has('(9, 9)')) fail('the Cell View does not know the cell has a changed reference');
    }
    if(!E.selected()) await Ori.show(R.pickables.find(p=>p.refKey===lamp.refKey)||lamp);
    ex=L[0];
    const h=E.grab({clientX:10, clientY:10, shiftKey:true});
    if(h){
      h.move({clientX:110, clientY:10, shiftKey:true});
      const posts=sent(); h.end({});
      const r=(await posts).find(b=>b.path==='rotation');
      if(!r || !near(r.value[2], (h.state.sel.hit.rot||[0,0,0])[2]+100*E.TURN)) fail('the Shift-drag was not sent as a turn about Z: '+JSON.stringify(r));
    } else fail('a Shift-press on the selected object does not grab it');
    // F: onto the ground, its lowest point on it.
    const sel=E.selected();
    if(sel){
      const hit=sel.hit, hm=hit.m;
      R.groundZ=()=>hit.aabb.z0-500;
      R.pickRay=()=>null;
      const posts=sent();
      if(!E.drop()) fail('F did not drop the selected object');
      const t=(await posts).find(b=>b.path==='translation');
      if(!t || !near(t.value[2], hit.wpos[2]-500) || !near(t.value[0], hit.wpos[0])) fail('F did not drop it onto the ground: '+JSON.stringify(t)+' from '+JSON.stringify(hit.wpos)+' z0 '+hit.aabb.z0+' local '+hm[11]);
    } else fail('the object is not selected again after a move');
  } finally {
    delete R.pickAt; delete R.rayAt; delete R.pickRay; R.groundZ=gz;
    await E.ask('editRefRevert', {cell:fakeWg.ref.cell, origin:fakeWg.ref.origin, refr:fakeWg.ref.refr});
    await E.refreshPending();
  }
}

/* Q on the selected object: hide it (a layer, the render window's cell without it, Show
   all bringing it back) and Duplicate (a new reference beside it). */
async function quick(w, E, R, lamp, fail, sleep){
  const d=w.document, CD=w.eval('CellData'), Ori=w.eval('Ori');
  const key=lamp.refKey.toLowerCase();
  for(let i=0;i<100 && !E.selected();i++){ const p=(R.pickables||[]).find(x=>x.refKey===lamp.refKey); if(p) await Ori.show(p); await sleep(30); }
  if(!E.selected()){ fail('nothing selected for the Q menu'); return; }
  E.quickMenu(20, 20);
  const item=a=>d.querySelector('#edQ [data-q="'+a+'"]');
  if(!item('hide') || !item('drop') || !item('ref')){ fail('the Q menu lacks its items'); return; }
  item('hide').onclick();
  const has=async()=>(await CD.loadCell({kind:'ext', x:9, y:9})).refs.some(r=>String(r.key).toLowerCase()===key);
  if(await has()) fail('a hidden reference is still in the cell the render window draws');
  E.showLayers();
  const L=E.layers().find(l=>l.name==='Hidden');
  if(!L || L.visible || !L.keys.includes(key)) fail('hiding did not make a hidden layer with it: '+JSON.stringify(E.layers()));
  d.getElementById('edLayerAll').onclick();
  if(!(await has())) fail('Show all did not bring the reference back');
  if(d.querySelector('[data-ldrop="0"]')) fail('the Hidden layer has a remove button');
  E.removeLayer(E.layers().find(l=>l.name==='Hidden'));
  if(!E.layers().some(l=>l.name==='Hidden')) fail('the Hidden layer was removed');
  d.getElementById('edLayers').hidden=true;
  // Duplicate: a new reference of the same record, on top of it (the Construction Set's Ctrl+D).
  for(let i=0;i<200 && !E.selected();i++){ const p=(R.pickables||[]).find(x=>x.refKey===lamp.refKey); if(p) await Ori.show(p); await sleep(30); }
  const sel=E.selected();
  if(!sel){ fail('the lamp is not selected again'); return; }
  E.quickMenu(20, 20);
  if(!item('dup')){ fail('the Q menu has no Duplicate'); return; }
  const n0=fakeWg.posts.length;
  item('dup').onclick();
  for(let i=0;i<100 && !fakeWg.posts.slice(n0).some(p=>p[0]==='editPlace');i++) await sleep(30);
  const pl=fakeWg.posts.slice(n0).find(p=>p[0]==='editPlace');
  if(!pl || pl[1].id!==lamp.id || [0,1,2].some(k=>Math.abs(pl[1].translation[k]-sel.hit.wpos[k])>0.05)) fail('Duplicate did not place one on top of it: '+JSON.stringify(pl&&pl[1])+' at '+JSON.stringify(sel.hit.wpos));
  for(let i=0;i<100 && !E.refRec;i++) await sleep(30);
  await sleep(100);
  for(const uid of [...fakeWg.news.keys()]) await E.ask('editNewRemove', {cell:'(9, 9)', uid});
  await E.refreshPending();
}

/* Placing a record (the Object Window's right-click: at the view's pivot): what reaches
   Wraithguard, the new reference drawn and pickable, its dialog, and taking it out. */
async function placing(w, E, R, fail, sleep){
  const d=w.document, CD=w.eval('CellData');
  const row=E.rows.find(r=>r[0]==='lamp_lit');
  if(!row){ fail('no lamp_lit row to place'); return; }
  // What draws an object not yet placed: the engine's actors and models for the ids asked.
  const ea={}; w.eval('CellWire').refs(ea, w.eval('unpackTables')(await w.eval('Engine').bytes('editor_actors',{ids:['lamp_lit','no_such_thing']})));
  if(!ea || !ea.models || !ea.models.lamp_lit || ea.models.no_such_thing || typeof ea.actors!=='object') fail('editor_actors answered '+JSON.stringify(ea));
  const n0=fakeWg.posts.length;
  const v=await E.placeAt({tag:'LIGH', id:'lamp_lit', model:row[2], defined:['Lamp.esm']}, null, null);
  const sent=fakeWg.posts.slice(n0).find(p=>p[0]==='editPlace');
  if(!sent || !v){ fail('placing did not reach Wraithguard'); return; }
  const b=sent[1];
  if(b.cell!=='(9, 9)' || b.tag!=='LIGH' || b.id!=='lamp_lit' || !Array.isArray(b.translation) || b.translation.length!==3 || !Array.isArray(b.plugins))
    fail('the placement was sent wrongly: '+JSON.stringify(b));
  if(!d.querySelector('#edDlgBody [data-vec="translation"]') || !/New reference/.test(d.getElementById('edDlgTitle').textContent))
    fail('the new reference did not open in the dialog');
  const key='new:'+v.uid;
  const cell=await CD.loadCell({kind:'ext', x:9, y:9});
  const drawn=cell.refs.find(r=>r.key===key);
  if(!drawn || Math.abs(drawn.pos[0]-b.translation[0])>0.05) fail('the new reference is not in the cell the render window draws');
  let pick=null;
  for(let i=0;i<200 && !(pick=(R.pickables||[]).find(p=>p.refKey===key));i++) await sleep(30);
  if(!pick) fail('the new reference is not drawn (not pickable)');
  else{
    w.eval('Ori').show(pick);
    if(!E.selected() || E.selected().ref.uid!==v.uid) fail('picking the new reference does not select it');
    for(let i=0;i<100 && !d.getElementById('edRefRevertAll');i++) await sleep(30);
    d.getElementById('edRefRevertAll').onclick();
    for(let i=0;i<100 && fakeWg.news.size;i++) await sleep(30);
    for(let i=0;i<100 && E.liveNew.size;i++) await sleep(30);
    if(fakeWg.news.size) fail('Remove from the patch did not reach Wraithguard');
    if(E.liveNew.size) fail('the removed reference is still drawn');
  }
}

/* The Load order, Conflicts and Tools pages run on the fixture setup (5 plugins): what each
   answers is checked enough to know the command ran and the page drew it. Writes nothing:
   the Export is a dry run, and the rule file is a temporary one. */
async function pageWork(w){
  const d=w.document, sleep=ms=>new Promise(r=>setTimeout(r,ms)), fail=m=>errors.push('page work: '+m);
  const rules=path.join(require('os').tmpdir(), 'wg_boot_rules_'+process.pid+'.txt');
  fs.writeFileSync(rules, '[Order]\nWater.esm\nLamp.esm\n');
  try{
    const L=w.eval('WgLoadOrder');
    L.enter();
    for(let i=0;i<200 && d.getElementById('loSort').disabled;i++) await sleep(20);   // the first open's own sort
    d.getElementById('lo_cfg').value=CFG; d.getElementById('lo_rules').value=rules;
    for(const [k,v] of [['plainMlox',false],['dryRun',true],['writeCfg',false],['sortDataPaths',false]]) d.getElementById('lo_'+k).checked=v;
    L.plainShow();
    await L.sort();
    if(!L.plan && !(L.report||[]).length) fail('Sort gave no plan and no report');
    else console.log('load order: MOMW sort, '+L.content.length+' plugin(s), '+(L.report||[]).length+' report item(s)');
    d.getElementById('lo_plainMlox').checked=true; L.plainShow();
    if(L.mode()!=='plaincfg') fail('Plain mlox did not change the mode: '+L.mode());
    await L.sort();
    const order=L.content.map(r=>r.name);
    if(!L.plan || L.plan.plain!=='openmw' || order.length!==5) fail('the plain sort gave '+JSON.stringify(order));
    else if(order.indexOf('Water.esm')>order.indexOf('Lamp.esm')) fail('the plain sort did not follow the rule: '+order.join(', '));
    const before=fs.readFileSync(CFG,'utf8');
    await L.exportPlan();
    const said=(L.report||[]).map(i=>i.text).join('\n');
    if(fs.readFileSync(CFG,'utf8')!==before) fail('the dry-run Export changed the fixture cfg');
    else if(!/would be written|already as sorted/.test(said)) fail('the dry-run Export said nothing of the cfg: '+said.slice(-300));
    else console.log('load order: plain mlox, '+order.join(', ')+'; Export (dry run) answered');
    d.getElementById('lo_plainMlox').checked=false; L.save(true);
    L.leave();
    const C=w.eval('WgConflicts');
    C.enter(); await C.scan();
    if(!C.stats || C.stats.scanned!==5) fail('the conflict scan read '+JSON.stringify(C.stats));
    else console.log('conflicts: '+C.stats.scanned+' plugin(s), '+C.stats.records+' record(s), '+C.stats.found+' conflicting');
    C.leave();
    const T=w.eval('WgToolsPage');
    T.enter(); T.show('lint'); await T.runLint();
    if(!T.lint.stats || !(T.lint.stats.scanned>=1)) fail('Lint read '+JSON.stringify(T.lint.stats));
    else console.log('lint: '+T.lint.stats.scanned+' plugin(s), '+T.lint.warnings.length+' warning(s)');
    T.leave();
  }finally{ try{ fs.unlinkSync(rules); }catch(_){ } }
}

/* The Editor mode (50_wg_editor.js): the Object Window and Cell View from the engine, the
   record dialog and the pool from the stand-in Wraithguard above. */
async function editor(w, R, fail, done, sleep){
  const E=w.eval('WgEditor'), d=w.document;
  // The program on its own (4.6): the Editor's setup from the install the viewer has open.
  {
    let st=await w.eval("Engine.call('editor_setup',{})");
    if(typeof st==='string') st=JSON.parse(st);
    if(!st || !Array.isArray(st.plugins) || !st.plugins.length) fail('editor_setup gave no plugins: '+JSON.stringify(st));
    else if(!String(st.journal||'').endsWith('wraithguard_patch_journal.json')) fail('editor_setup journal: '+st.journal);
    else console.log('editor setup: '+st.plugins.length+' plugin(s), '+(st.folders||[]).length+' folder(s)');
  }
  // The stand-in's links from here on: the Editor opened again, naming them beside its own.
  fakeOn=true; E._native=null; E._ownLinks=null;
  await E.nativeLinks();
  if(!d.getElementById('btnEditor')) fail('no Editor switch in the topbar');
  await E.enter();
  if(!d.body.classList.contains('wgEditMode')) fail('the Editor mode did not take over the page');
  if(!E.tags.some(t=>t[0]==='LIGH')) fail('the Object Window has no Light tab: '+JSON.stringify(E.tags));
  d.querySelector('#edTabs [data-tag="LIGH"]').onclick();
  for(let i=0;i<100 && !E.rows.some(r=>r[0]==='lamp_lit');i++) await sleep(30);
  const rows=()=>d.querySelectorAll('#edTable tbody tr').length;
  if(rows()<8) fail('the Light tab lists '+rows()+' rows');
  E.filter='lamp_lit'; E.drawRows();
  if(rows()!==1) fail('the filter left '+rows()+' rows');
  // The Cell View: the cells, and a cell's references.
  if(!(E.cells||[]).length) fail('the Cell View has no cells');
  await E.loadRefs('9,9');
  if(!d.querySelectorAll('#edRefList tbody tr').length) fail('the Cell View lists no references in 9,9');
  // The record dialog: from Wraithguard, a change sent and marked, a refusal shown.
  d.querySelector('#edTable tbody tr').ondblclick();
  for(let i=0;i<100 && !d.querySelector('#edDlgBody [data-path="data.radius"]');i++) await sleep(30);
  const radius=d.querySelector('#edDlgBody [data-path="data.radius"]');
  if(!radius) fail('the record dialog did not fill in');
  else{
    if(!d.querySelector('#edDlgBody [data-path="id"]').disabled) fail('the id is editable');
    radius.value='512'; radius.onchange();
    for(let i=0;i<100 && !E.edited.size;i++) await sleep(30);
    const sent=fakeWg.posts.find(p=>p[0]==='editSet');
    if(!sent || sent[1].value!==512 || sent[1].path!=='data.radius' || sent[1].tag!=='LIGH') fail('the change was not sent: '+JSON.stringify(sent));
    if(!E.isEdited('lamp_lit')) fail('the Object Window does not mark the changed record');
    // Patch only: the Object Window narrowed to what the patch changes, the tab counting it.
    E.filter=''; d.getElementById('edPatchOnly').checked=true; d.getElementById('edPatchOnly').onchange({target:d.getElementById('edPatchOnly')});
    const shown=[...d.querySelectorAll('#edTable tbody tr')].map(tr=>tr.dataset.id);
    if(shown.length!==1 || shown[0]!=='lamp_lit') fail('Patch only shows '+JSON.stringify(shown));
    if(!d.querySelector('#edTabs [data-tag="LIGH"].edited')) fail('the Light tab does not count the changed record');
    d.getElementById('edPatchOnly').checked=false; d.getElementById('edPatchOnly').onchange({target:d.getElementById('edPatchOnly')});
    E.filter='lamp_lit'; E.drawRows();
    if(!d.querySelector('#edDlgBody tr.edited [data-revert="data.radius"]')) fail('the dialog does not show the waiting change');
    await E.showPending();
    if(!/data\.radius/.test(d.getElementById('edPendBody').textContent)) fail('the pending list does not have the change');
    // The patch is reviewed and written on the Editor's Build page now (port 4.1's flip): no
    // button sends it to Wraithguard's Patch Builder.
    if(d.getElementById('edReview')) fail('the Editor still offers Review in Wraithguard');
    await E.change('editRevert', {path:'data.radius'});
    if(E.edited.size) fail('the revert left the record marked');
    // A list field as a table: a count changed, an entry added and one removed, each
    // sent as the whole list.
    {
      const lastInv=()=>(fakeWg.posts.filter(p=>p[0]==='editSet' && p[1].path==='inventory').pop()||[0,{}])[1].value;
      const n0=fakeWg.posts.length;
      const c=d.querySelector('#edDlgBody [data-lpath="inventory"][data-r="0"][data-c="0"]');
      if(!c) fail('the inventory is not a table');
      else{
        c.value='7'; c.onchange();
        for(let i=0;i<100 && fakeWg.posts.length===n0;i++) await sleep(30);
        if(JSON.stringify(lastInv())!==JSON.stringify([[7,'gold_001'],[1,'torch']])) fail('the changed count was not sent as the list: '+JSON.stringify(lastInv()));
        await sleep(100);
        d.querySelector('#edDlgBody [data-ladd="inventory"]').onclick();
        for(let i=0;i<100 && (lastInv()||[]).length!==3;i++) await sleep(30);
        if((lastInv()||[]).length!==3) fail('Add did not send a longer list');
        await sleep(100);
        d.querySelector('#edDlgBody [data-ldel="inventory"][data-r="1"]').onclick();
        for(let i=0;i<100 && (lastInv()||[]).length!==2;i++) await sleep(30);
        const v=lastInv();
        if(!v || v.length!==2 || v[0][0]!==7 || v[1][1]!=='torch') fail('removing an entry sent '+JSON.stringify(v));
        await E.change('editRevert', {path:'inventory'});
      }
    }
    // A list of groups (dialogue conditions): a column per field, a nested value as JSON.
    {
      const lastF=()=>(fakeWg.posts.filter(p=>p[0]==='editSet' && p[1].path==='filters').pop()||[0,{}])[1].value;
      const fn=d.querySelector('#edDlgBody [data-lpath="filters"][data-r="0"][data-c="function"]');
      const val=d.querySelector('#edDlgBody [data-lpath="filters"][data-r="0"][data-c="value"]');
      if(!fn || !val) fail('dialogue conditions are not a table of fields');
      else{
        if(!/function/.test(d.querySelector('#edDlgBody .edList thead').textContent)) fail('the conditions table has no field names');
        val.value='{"Integer":9}'; val.onchange();
        for(let i=0;i<100 && !lastF();i++) await sleep(30);
        const v=lastF();
        if(!v || v[0].function!=='PcLevel' || v[0].value.Integer!==9) fail('the condition was not sent as a group: '+JSON.stringify(v));
        await E.change('editRevert', {path:'filters'});
      }
    }
    // The Use Report: records and cells, an overridden one greyed, a record opening.
    d.getElementById('edUses').onclick();
    for(let i=0;i<100 && !d.querySelector('#edUsesBody tr[data-u]');i++) await sleep(30);
    const urows=[...d.querySelectorAll('#edUsesBody tr[data-u]')];
    if(urows.length!==3) fail('the Use Report lists '+urows.length+' uses');
    else{
      if(!urows[1].classList.contains('from')) fail('an overridden use is not greyed');
      if(!/3 live uses, 2 placed/.test(d.getElementById('edUsesBody').textContent)) fail('the Use Report has no summary');
      // Replace with: a refused id marked, an accepted one sent.
      const ri=d.getElementById('edReplId');
      if(!ri) fail('the Use Report has no Replace with');
      else{
        ri.value='nothing'; await d.getElementById('edRepl').onclick();
        if(!ri.classList.contains('bad')) fail('a refused replacement is not marked');
        ri.value='lamp_dim'; await d.getElementById('edRepl').onclick();
        const rp=fakeWg.posts.filter(p=>p[0]==='editReplace').pop();
        if(!rp || rp[1].newId!=='lamp_dim' || rp[1].id!=='lamp_lit' || rp[1].tag!=='LIGH') fail('Replace with was not sent: '+JSON.stringify(rp));
      }
      urows[0].onclick();
      for(let i=0;i<100 && !fakeWg.posts.some(p=>p[0]==='editRecord' && p[1].id==='l_lamps');i++) await sleep(30);
      if(!fakeWg.posts.some(p=>p[0]==='editRecord' && p[1].id==='l_lamps' && p[1].tag==='LEVI')) fail('a use does not open its record');
      for(let i=0;i<100 && !d.getElementById('edDelete');i++) await sleep(30);
    }
    d.getElementById('edUsesPanel').hidden=true;
    // The use opened another record (l_lamps); the steps below are about lamp_lit's, so back to it.
    await E.openRecord('LIGH', 'lamp_lit', ['Lamp.esm']);
    for(let i=0;i<100 && !d.getElementById('edDelete');i++) await sleep(30);
    // Delete record: the DELETED flag, and Undelete takes it off.
    d.getElementById('edDelete').onclick();
    for(let i=0;i<100 && !/DELETED/.test(fakeWg.queued.get('flags')||'');i++) await sleep(30);
    if(!/DELETED/.test(fakeWg.queued.get('flags')||'')) fail('Delete record did not send the DELETED flag');
    for(let i=0;i<100 && !/Undelete/.test((d.getElementById('edDelete')||{}).textContent||'');i++) await sleep(30);
    d.getElementById('edDelete').onclick();
    for(let i=0;i<100 && /DELETED/.test(fakeWg.queued.get('flags')||'');i++) await sleep(30);
    if(/DELETED/.test(fakeWg.queued.get('flags')||'')) fail('Undelete did not take the flag off');
    await E.change('editRevert', {});
    // Make a copy as: a record of the patch's own, in the Object Window, then removed.
    d.getElementById('edCopyId').value='lamp_copy';
    await d.getElementById('edCopy').onclick();
    const dup=fakeWg.posts.filter(p=>p[0]==='editDuplicate').pop();
    if(!dup || dup[1].newId!=='lamp_copy' || dup[1].id!=='lamp_lit') fail('the copy was not asked for: '+JSON.stringify(dup));
    if(!/lamp_copy/.test(d.getElementById('edDlgTitle').textContent)) fail('the dialog does not show the copy');
    E.filter='lamp'; E.drawRows();
    if(![...d.querySelectorAll('#edTable tbody tr')].some(tr=>tr.dataset.id==='lamp_copy')) fail('the Object Window does not list the copy');
    d.getElementById('edCopyId').value='lamp_lit';
    await d.getElementById('edCopy').onclick();
    if(!d.getElementById('edCopyId').classList.contains('bad')) fail('a taken id is not refused');
    d.getElementById('edRevertAll').onclick();
    for(let i=0;i<100 && fakeWg.made.size;i++) await sleep(30);
    if(fakeWg.made.size) fail('Remove from the patch did not reach Wraithguard');
    for(let i=0;i<100 && E.made.length;i++) await sleep(30);
    if(E.made.length) fail('the removed copy is still listed');
    E.filter='lamp_lit'; E.drawRows();
    // Rename to: a copy, then the uses repointed from the original to it.
    {
      await E.openRecord('LIGH', 'lamp_lit', ['Lamp.esm']);
      d.getElementById('edCopyId').value='lamp_renamed';
      const n0=fakeWg.posts.length;
      await E.renameRecord(Object.assign(fakeView(), {tag:'LIGH'}));
      const sent=fakeWg.posts.slice(n0).map(p=>p[0]+':'+(p[1].newId||''));
      if(sent.indexOf('editDuplicate:lamp_renamed')<0 || sent.indexOf('editReplace:lamp_renamed')<sent.indexOf('editDuplicate:lamp_renamed')) fail('Rename did not copy then replace: '+JSON.stringify(sent));
      const rp=fakeWg.posts.slice(n0).find(p=>p[0]==='editReplace');
      if(!rp || rp[1].id!=='lamp_lit') fail('Rename replaced from the wrong record: '+JSON.stringify(rp));
      fakeWg.made.delete('lamp_renamed');
      await E.refreshPending();
      await E.openRecord('LIGH', 'lamp_lit', ['Lamp.esm']);
    }
    // New: a blank record of the tab's type, made by the patch, then taken out again.
    {
      d.getElementById('edNewId').value='lamp_new';
      const nv=await E.insertRecord();
      const ins=fakeWg.posts.filter(p=>p[0]==='editInsert').pop();
      if(!nv || !ins || ins[1].tag!=='LIGH' || ins[1].newId!=='lamp_new') fail('New did not ask for a record: '+JSON.stringify(ins));
      if(!/lamp_new/.test(d.getElementById('edDlgTitle').textContent)) fail('the new record is not in the dialog');
      d.getElementById('edNewId').value='lamp_lit';
      await E.insertRecord();
      if(!d.getElementById('edNewId').classList.contains('bad')) fail('a taken id for New is not marked');
      d.getElementById('edRevertAll').onclick();
      for(let i=0;i<100 && fakeWg.made.has('lamp_new');i++) await sleep(30);
      if(fakeWg.made.has('lamp_new')) fail('the new record was not removed');
      await E.refreshPending();
    }
  }
  // The reference dialog, from the Cell View's right-click: what it asks Wraithguard
  // with, a nudge sent as the whole position, and the render window's copy of the cell.
  {
    const x=E.refs[0], at=x[0].lastIndexOf(':');
    fakeWg.refBase={id:x[1], pos:x[3].slice()};
    d.querySelector('#edRefList tbody tr').oncontextmenu({preventDefault(){}, shiftKey:false});
    for(let i=0;i<100 && !d.querySelector('#edDlgBody [data-vec="translation"]');i++) await sleep(30);
    const asked=fakeWg.posts.filter(p=>p[0]==='editRef').pop();
    if(!asked) fail('the reference dialog did not ask Wraithguard');
    else{
      const a=asked[1];
      if(a.cell!=='(9, 9)' || a.origin!==x[0].slice(0,at) || a.refr!==+x[0].slice(at+1) || !Array.isArray(a.plugins) || !a.plugins.length)
        fail('the reference was asked for wrongly: '+JSON.stringify(a));
      const plus=d.querySelector('#edDlgBody [data-nudge="translation"][data-i="0"][data-s="1"]');
      if(!plus) fail('the reference dialog has no nudge');
      else{
        plus.onclick({shiftKey:false});
        for(let i=0;i<100 && !E.live.size;i++) await sleep(30);
        const sent=fakeWg.posts.filter(p=>p[0]==='editRefSet').pop();
        if(!sent || sent[1].path!=='translation' || Math.abs(sent[1].value[0]-(x[3][0]+E.NUDGE))>0.11) fail('the nudge was not sent as the position: '+JSON.stringify(sent));
        const key=x[0].toLowerCase();
        const CD=w.eval('CellData');
        const cell=await CD.loadCell({kind:'ext', x:9, y:9});
        const moved=cell.refs.find(r=>String(r.key).toLowerCase()===key);
        if(!moved || !moved.edited || Math.abs(moved.pos[0]-(x[3][0]+E.NUDGE))>0.11) fail('the render window does not draw the moved reference: '+JSON.stringify(moved));
        const cached=[...CD.cache.values()].find(c=>c.refs && c.refs.some(r=>String(r.key).toLowerCase()===key));
        if(cached && cached.refs.find(r=>String(r.key).toLowerCase()===key).edited) fail('the overlay changed the cached cell');
        const del=d.querySelector('#edDlgBody [data-rpath="deleted"]');
        del.checked=true; del.onchange();
        for(let i=0;i<100 && !(E.live.get(key)||{}).deleted;i++) await sleep(30);
        if((await CD.loadCell({kind:'ext', x:9, y:9})).refs.some(r=>String(r.key).toLowerCase()===key)) fail('a deleted reference is still drawn');
        const scale=d.querySelector('#edDlgBody [data-rpath="scale"]');
        scale.value='3'; scale.onchange(); await sleep(150);
        if(!d.querySelector('#edDlgBody [data-rpath="scale"]').classList.contains('bad')) fail('a refused scale is not marked');
        // A teleport door: switched on, a cell typed, switched off - the whole
        // destination each time, then none.
        const lastSet=()=>fakeWg.posts.filter(p=>p[0]==='editRefSet').pop()[1];
        const door=()=>d.querySelector('#edDlgBody [data-door="on"]');
        door().checked=true; door().onchange();
        for(let i=0;i<100 && lastSet().path!=='destination';i++) await sleep(30);
        let v=lastSet().value;
        if(!v || !Array.isArray(v.translation) || v.translation.length!==3 || v.cell!=='') fail('switching teleport on did not send a destination: '+JSON.stringify(v));
        await sleep(100);
        const cellIn=d.querySelector('#edDlgBody [data-door="cell"]');
        if(!cellIn || d.querySelector('#edDlgBody [data-door-box]').hidden) fail('the destination inputs are not shown');
        else{
          cellIn.value='Lamp Cellar'; cellIn.onchange();
          for(let i=0;i<100 && (lastSet().value||{}).cell!=='Lamp Cellar';i++) await sleep(30);
          if((lastSet().value||{}).cell!=='Lamp Cellar') fail('the destination cell was not sent');
          const lr=CD && (await CD.loadCell({kind:'ext', x:9, y:9})).refs.find(r=>String(r.key).toLowerCase()===key);
          if(lr && !(lr.door && lr.door.cell==='Lamp Cellar')) fail('the render window does not carry the new destination');
          await sleep(100);
          door().checked=false; door().onchange();
          for(let i=0;i<100 && lastSet().value!==null;i++) await sleep(30);
          if(lastSet().value!==null) fail('switching teleport off did not clear the destination');
        }
        await E.showPending();
        if(!d.querySelector('#edPendBody [data-ref]')) fail('the pending list has no reference change to open');
        await E.refChange('editRefRevert', {});
        if(E.live.size) fail('the revert left the reference drawn moved');
      }
    }
  }
  // The dialogue window: topics by kind, a topic's responses in order, one opening.
  {
    await E.showDialogue();
    const tops=[...d.querySelectorAll('#edDialTopics tr[data-topic]')].map(tr=>tr.dataset.topic);
    if(JSON.stringify(tops)!=='["Rumors"]') fail('the Topic tab lists '+JSON.stringify(tops));
    d.querySelector('#edDialTopics tr[data-topic]').onclick();
    for(let i=0;i<100 && !d.querySelector('#edDialResp tr[data-r]');i++) await sleep(30);
    const rows=d.querySelectorAll('#edDialResp tr[data-r]');
    if(rows.length!==2) fail('the topic shows '+rows.length+' responses');
    else{
      if(!rows[1].querySelector('.bad')) fail('an orphaned response is not marked');
      rows[0].ondblclick();
      for(let i=0;i<100 && !fakeWg.posts.some(p=>p[0]==='editRecord' && p[1].tag==='INFO');i++) await sleep(30);
      const op=fakeWg.posts.filter(p=>p[0]==='editRecord' && p[1].tag==='INFO').pop();
      if(!op || op[1].id!=='101' || JSON.stringify(op[1].plugins)!=='["Lamp.esm"]') fail('a response does not open in the record dialog: '+JSON.stringify(op));
    }
    // A new response after the first, and one at the top.
    d.querySelector('#edDialResp [data-after="101"]').onclick({stopPropagation(){}});
    for(let i=0;i<100 && !fakeWg.newResp;i++) await sleep(30);
    if(!fakeWg.newResp || fakeWg.newResp.topic!=='Rumors' || fakeWg.newResp.after!=='101') fail('adding a response after another sent '+JSON.stringify(fakeWg.newResp));
    for(let i=0;i<100 && !/777/.test(d.getElementById('edDlgTitle').textContent);i++) await sleep(30);
    if(!/777/.test(d.getElementById('edDlgTitle').textContent)) fail('the new response is not in the record dialog');
    fakeWg.newResp=null;
    for(let i=0;i<100 && !d.getElementById('edRespTop');i++) await sleep(30);
    d.getElementById('edRespTop').onclick();
    for(let i=0;i<100 && !fakeWg.newResp;i++) await sleep(30);
    if(!fakeWg.newResp || fakeWg.newResp.after!=='') fail('Add at top sent '+JSON.stringify(fakeWg.newResp));
    d.querySelector('#edDialTabs [data-kind="Greeting"]').onclick();
    if(d.querySelector('#edDialTopics tr[data-topic]').dataset.topic!=='Greeting 0') fail('the Greeting tab does not list greetings');
    // Copy topic as: a taken name refused, a new one sent and opened.
    d.querySelector('#edDialTabs [data-kind="Topic"]').onclick();
    // The tab's own opening may still be in flight, and the latest opening wins: wait for
    // Rumors to be the one drawn, not only for this call to return.
    // Settled: Rumors drawn, and the same box still there a moment later (a late redraw
    // replaces it, and with it the mark the refusal puts on it).
    for(let i=0;i<100;i++){
      await E.openTopic('Rumors');
      const box=d.getElementById('edTopicCopyId');
      if(box && E.dialTopic && /rumors/i.test(E.dialTopic.topic||E._dialSel||'')){
        await sleep(150);
        if(d.getElementById('edTopicCopyId')===box) break;
      }
      await sleep(30);
    }
    d.getElementById('edTopicCopyId').value='Greeting 0';
    await E.copyTopic('Rumors');
    if(!d.getElementById('edTopicCopyId').classList.contains('bad')) fail('a taken topic name is not refused');
    d.getElementById('edTopicCopyId').value='Rumors Copy';
    const ct=await E.copyTopic('Rumors');
    if(!ct || !fakeWg.copied || fakeWg.copied.topic!=='Rumors' || fakeWg.copied.newId!=='Rumors Copy') fail('Copy topic as sent '+JSON.stringify(fakeWg.copied));
    // A journal: stages by index, the quest's name over them.
    d.querySelector('#edDialTabs [data-kind="Journal"]').onclick();
    await E.openTopic('MS_Lamp');
    const firsts=[...d.querySelectorAll('#edDialResp tr[data-r] td:nth-child(2)')].map(td=>td.textContent);
    if(!/^0/.test(firsts[0]||'') || !/^100/.test(firsts[1]||'') || !/Finished/.test(firsts[1]||'')) fail('the journal stages are not by index: '+JSON.stringify(firsts));
    if(!/Quest: The Lamp/.test(d.getElementById('edDialResp').textContent)) fail('the quest has no name over its stages');
    d.getElementById('edDial').hidden=true;
  }
  // The Script Edit window: the source, checked as typed, the listing, and saving.
  {
    const v=await E.openScript('SCPT', 'payme', null);
    const ta=d.getElementById('edScriptText');
    if(!v || !ta || ta.value!=='begin payme\nend') fail('the Script Edit window did not open with the source');
    else{
      if(d.getElementById('edScriptListing').textContent!=='0000  Return') fail('the compiled listing is not shown');
      if(!/Morrowind\.exe/.test(d.getElementById('edScriptNote').textContent)) fail('the window does not say the compiled data is not rebuilt');
      ta.value='begin payme\nif oops\nend'; ta.oninput();
      for(let i=0;i<100 && !d.querySelector('#edScriptFind .it.bad');i++) await sleep(30);
      if(!d.querySelector('#edScriptFind .it.bad')) fail('a finding is not shown as it is typed');
      ta.value='begin payme\nset x to 1\nend'; await E.checkScript();
      const n0=fakeWg.posts.length;
      await E.saveScript();
      const sv=fakeWg.posts.slice(n0).find(p=>p[0]==='editSet');
      if(!sv || sv[1].path!=='text' || sv[1].value!=='begin payme\nset x to 1\nend' || sv[1].tag!=='SCPT') fail('saving did not send the text: '+JSON.stringify(sv));
      fakeWg.queued.delete('text');
    }
    d.getElementById('edScript').hidden=true;
  }
  // The inspector's "Edit record" and "Edit reference" for a clicked object.
  const Ori=w.eval('Ori'), lamp=R.pickables.find(p=>p.id==='lamp_lit');
  if(lamp){
    await Ori.show(lamp);
    for(let i=0;i<100 && !d.getElementById('edOriEdit');i++) await sleep(30);
    if(!d.getElementById('edOriEdit')) fail('the inspector has no Edit record in the Editor');
    if(!d.getElementById('edOriRef')) fail('the inspector has no Edit reference in the Editor');
    await dragging(E, R, lamp, fail, sleep);
    await quick(w, E, R, lamp, fail, sleep);
    Ori.hide();
    await placing(w, E, R, fail, sleep);
  }
  // The Lua panel: the engine's own scan (luacore over the overlay). The fixture has no
  // scripts, so the answer is an empty one with the release it checked against.
  const lua=await E.showLua();
  if(!lua || !Array.isArray(lua.scripts) || !Array.isArray(lua.findings) || typeof lua.report!=='string' || !lua.openmw)
    fail('lua_scan answered '+JSON.stringify(lua));
  if(!d.getElementById('edLuaPanel') || d.getElementById('edLuaPanel').hidden) fail('the Lua panel did not open');
  // The window furniture (51_wg_editor_ui.js): the toolbar holds the window buttons, the
  // dialogs fold their fields into sections, a panel docks and floats again.
  if(!d.querySelector('#edTools #edPendBtn') || !d.querySelector('#edTools [data-tb="xform"]')) fail('the Editor toolbar is missing its buttons');
  if(!d.querySelector('#edTools #edPathBtn') || w.eval('typeof WgPath')!=='object') fail('the Editor toolbar has no Path grid mode');
  if(w.eval('typeof WgTools.ovl.navmesh')!=='boolean') fail('the Tools overlays have no Navmesh');
  if(!d.querySelector('#edDlgBody details.edSec')) fail('the dialog has no field sections');
  const UI=w.eval('WgUI'), lp=d.getElementById('edLuaPanel');
  UI.place(lp, 'right');
  if(!lp.parentNode || lp.parentNode.id!=='edRail') fail('a panel did not dock on the right');
  UI.place(lp, 'float');
  if(!lp.parentNode || lp.parentNode.id!=='vpwrap') fail('a docked panel did not float again');
  // The toolbar's home, with nothing saved: across the top of the window, a full-width bar before #main.
  { delete UI.state().tb; UI.applyToolbar();
    const tb=d.getElementById('edTools'), bar=d.getElementById('edTbWin'), main=d.getElementById('main');
    if(!bar) fail('the toolbar has no window bar by default');
    else if(tb.parentNode!==bar) fail('the toolbar does not start in the window bar');
    else if(bar.nextElementSibling!==main) fail('the toolbar\'s bar does not start just before #main');
    else if(!bar.classList.contains('used')) fail('the toolbar\'s bar does not start in use');
    UI.dockToolbar('top');
    if(tb.parentNode!==d.getElementById('vpwrap') || bar.classList.contains('used')) fail('the toolbar did not go over the render window');
  }
  // The toolbar docked to the window (2026-10-12): a full-width bar before or after #main.
  UI.dockToolbar('wintop');
  { const tb=d.getElementById('edTools'), bar=d.getElementById('edTbWin'), main=d.getElementById('main');
    if(!bar || tb.parentNode!==bar || bar.nextElementSibling!==main || !bar.classList.contains('used')) fail('the toolbar did not dock across the top of the window');
    UI.dockToolbar('winbottom');
    if(tb.parentNode!==bar || bar.previousElementSibling!==main) fail('the toolbar did not dock across the bottom of the window');
    UI.dockToolbar('top');
    if(tb.parentNode!==d.getElementById('vpwrap') || bar.classList.contains('used')) fail('the toolbar did not go back over the render window');
  }
  // In the Editor, Ctrl+F is the Object Window's filter, not the find bar.
  d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true}));
  if(!d.getElementById('findBar').hidden) fail('Ctrl+F in the Editor opened the find bar');
  E.leave();
  if(d.body.classList.contains('wgEditMode')) fail('leaving the Editor left the page in it');
  done.push('editor');
}

// ORI: a few seconds before the report, inspect the first pickable object.
const WAIT=+process.argv[3]||20000;
if(!MESH && !SETUP) setTimeout(()=>{ try{ dom.window.eval('(()=>{ const p=(App.R&&App.R.pickables||[])[0]; if(p) Ori.show(p); })()'); }
  catch(e){ errors.push('ori: '+short(e)); } }, Math.max(1000,WAIT-4000));
setTimeout(async ()=>{
  const d=dom.window.document;
  // A promise (a check that clicks and waits) is waited for.
  if(process.env.WG_DEBUG) console.log('debug:', await dom.window.eval(process.env.WG_DEBUG));
  console.log('calls:',[...new Set(calls)].join(' '));
  const w=dom.window;
  if(SETUP){
    const fail=m=>errors.push('setup: '+m);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const done=[];
    if(!calls.includes('setup_state')) fail('the start did not ask for the settings');
    if(calls.includes('open_install')) fail('a first start loaded something before it had a cfg');
    const page=d.getElementById('wgSetup');
    if(!page || page.hidden) fail('the Setup page did not open on a first start');
    else if(!/Welcome/.test(d.getElementById('suNote').textContent)) fail('no first-start note: '+d.getElementById('suNote').textContent);
    else done.push('opens first');
    const S=w.eval('WgSetup');
    const set=(k,v)=>{ d.getElementById('su_'+k).value=v; };
    set('cfg', CFG); set('rules', path.join(__dirname,'no_such_rules.txt'));
    await S.check();
    const cfgBox=d.getElementById('suc_cfg'), ruleBox=d.getElementById('suc_rules');
    if(!/\bok\b|\bwarn\b/.test(cfgBox.className) || !/data folder/.test(cfgBox.textContent)) fail('the cfg check: '+cfgBox.className+' '+cfgBox.textContent);
    if(!/error/.test(ruleBox.className) || !/no file is there/.test(ruleBox.textContent)) fail('a missing rule file was not marked: '+ruleBox.className+' '+ruleBox.textContent);
    else done.push('checks');
    set('rules','');
    await S.save();
    let saved={}; try{ saved=JSON.parse(fs.readFileSync(SETTINGS,'utf8')); }catch(e){ fail('nothing saved: '+e); }
    if(saved.cfg!==CFG) fail('the cfg was not saved: '+JSON.stringify(saved));
    else done.push('saves');
    await S.saveAndLoad();
    for(let i=0;i<200 && !w.eval('!!App._scene');i++) await sleep(50);
    if(!calls.includes('open_install')) fail('Save and load did not load');
    if(!page.hidden) fail('the Setup page stayed over the loaded install');
    if(!d.getElementById('btnSetup')) fail('no Setup button');
    else done.push('loads');
    try{ fs.unlinkSync(SETTINGS); }catch(_){ }
    console.log('setup:', done.join(', '));
    console.log('page errors:', errors.length); errors.slice(0,40).forEach(e=>console.log(' -',e));
    booted=true; try{ eng.kill(); }catch(_){ } process.exit(errors.length?1:0);
  }
  if(MESH){
    let done_mesh='';
    // The mesh viewer: the install opened for its files only, no cell work at all, and
    // the meshes drawn with their shape list.
    for(const c of ['preview_cell','world_map','cell_data']) if(calls.includes(c)) errors.push('the mesh viewer ran '+c);
    const n=w.eval("(App.R&&App.R.statics||[]).length");
    if(!n) errors.push('the mesh viewer drew nothing');
    if(!w.eval("!!(App.R&&App.R.statics.some(b=>b.nrm))")) errors.push('the normal map beside tr.dds was not found');
    if(!w.eval("!!(App.R&&App.R.statics.some(b=>b.spec))")) errors.push('the specular map beside tr.dds was not found');
    /* The Draw order panel (native/src/nif_order.rs's report, through Wraithguard's
       `inspect`): a row per shape, and with an edit target Optimize queues the reorder. */
    try{
      const r=w.eval(`(()=>{
        const V=WgMeshView, cur=V.list[V.idx]; if(!cur) return 'no mesh';
        cur.inspect={tree:[{index:0,type:'NiNode',name:'Root',children:[]}], blocks:{}, complete:true, draw_order:[
          {block:3, shapes:['Tri A'], vertices:25, triangles:32, unused_vertices:0,
           before:{acmr:1.2,atvr:1.5,overfetch:1.6,overdraw:1.3}, after:{acmr:0.8,atvr:1.0,overfetch:1.0,overdraw:1.1}},
          {block:5, shapes:['Tri B'], vertices:4, triangles:2, skipped:'already in good order',
           before:{acmr:0.5,atvr:1,overfetch:1,overdraw:1}, after:{acmr:0.6,atvr:1,overfetch:1,overdraw:1}}]};
        cur.edit={url:'http://127.0.0.1:1/apply', filename:'x.nif'};
        V.pending={}; V.panel();
        const rows=document.querySelectorAll('.mvOrder tbody tr').length;
        const btn=document.getElementById('mvOpt'); if(!btn) return 'no Optimize button';
        btn.click(); const on=!!V.pending.optimize && btn.classList.contains('on');
        btn.click(); const off=!V.pending.optimize;
        const good=document.querySelectorAll('.mvOrder b.good').length;
        cur.inspect.draw_order.forEach(e=>e.skipped='already in good order'); V.panel();
        const none=!document.getElementById('mvOpt');
        return [rows, on, off, good, none].join(',');
      })()`);
      if(r!=='2,true,true,3,true') errors.push('the Draw order panel: '+r);
      else done_mesh='draw order';
    }catch(e){ errors.push('draw order: '+short(e)); }
    console.log('mesh view:', n, 'batches;', w.eval("(document.getElementById('mvStats')||{}).textContent||''"), done_mesh||'');
    console.log('page errors:', errors.length); errors.slice(0,40).forEach(e=>console.log(' -',e));
    booted=true; try{ eng.kill(); }catch(_){ } process.exit(errors.length?1:0);
  }
  const loaded=calls.includes('cell_data') && !!w.eval('App._scene');
  if(!loaded) errors.push('the cell never loaded (no cell_data / scene)');
  /* The pages beside the viewport open: Load order, Conflicts, Tools (whose object once clashed
     with the Preview's tools by name, and so never ran), Help and Setup. */
  try{
    const open=w.eval(`(()=>{ const out=[];
      for(const [n,P,id] of [['loadorder',WgLoadOrder,'wgLO'],['conflicts',WgConflicts,'wgCF'],['tools',WgToolsPage,'wgTL'],['help',WgHelp,'wgHP'],['setup',WgSetup,'wgSetup']]){
        try{ P.enter(); const el=document.getElementById(id); if(!el || el.hidden) out.push(n+' did not show'); P.leave(); }catch(e){ out.push(n+': '+e.message); } }
      return out.join('; '); })()`);
    if(open) errors.push('pages: '+open);
  }catch(e){ errors.push('pages: '+short(e)); }
  // And their work against the fixture setup: a Sort (MOMW's, then plain mlox, and a dry-run
  // Export of it), a conflict scan and a Lint, through wg-view-serve's arms for them.
  try{ await pageWork(w); }catch(e){ errors.push('page work: '+short(e)); }
  for(const c of ['preview_cell','interior_scatter','cull_field','avoid_verdict','set_config','config_toml','parse_profile'])
    if(calls.includes(c)) errors.push('the page still asks for grass generation: '+c);
  const ori=(d.getElementById('oriBody')||{}).textContent||'';
  if(loaded && !/Created by/.test(ori)) errors.push('ORI did not fill in for the first object');
  else if(ori) console.log('ori:', ori.replace(/\s+/g,' ').slice(0,200));
  if(loaded && !d.querySelector('#oriBody details.oriacc')) errors.push('ORI sections are not folded into accordions');
  if(loaded) try{ await features(w); }catch(e){ errors.push('feature checks: '+short(e)); }
  /* R2 (Gardenfell 18hu's command layer, engine side): the keys the page does not read yet
     arrive, and the `still` flag is taken. */
  try{
    if(!/"refsKeptDeleted":\d+/.test(replies.open_install||'') || !/"landsFlaggedOut":\d+/.test(replies.open_install||''))
      errors.push('open_install sends no 18hu load counts');
    // Wraithguard: the merge loop by part, every part named, and the saved index's counts.
    const parts=(/"msMergeParts":(\{[^}]*\})/.exec(replies.open_install||'')||[])[1];
    const pk=parts? Object.keys(JSON.parse(parts)).join(',') : '';
    if(pk!=='setup,objects,tables,definitions,interiors,exteriors,moves,freeing') errors.push('open_install sends no merge parts: '+parts);
    if(!/"msDefs":\[\d+(,\d+){4}\],"defsCounts":\[\d+,\d+,\d+\]/.test(replies.open_install||'')) errors.push('open_install sends no definitions split');
    if(!/"meshPre":\d+,"threads":\d+,"msGeomRead":\d+,"geomClock":\[\d+,\d+,\d+,\d+\],"meshKept":\[\d+,\d+,\d+,\d+,\d+\]/.test(replies.open_install||'')) errors.push('open_install sends no geometry read numbers');
    if(!/"msTwinsAhead":\d+,"twinsAhead":\[\d+,\d+\]/.test(replies.open_install||'')) errors.push('open_install sends no twins-ahead counts');
    if(!/"indexReused":\d+,"indexWalked":\d+/.test(replies.open_install||'')) errors.push('open_install sends no saved-index counts');
    const wm=w.eval('CellMap').readHead(w.eval('unpackTables')(await engineCall('world_map',{})));
    if(!/^rgb\(\d+, \d+, \d+\)$/.test(wm.sea||'')) errors.push('world_map sends no sea colour: '+wm.sea);
    const m=w.eval("(App.R&&App.R.statics||[]).map(b=>b.relPath||b.path).filter(Boolean)[0]||''")||'meshes/x/lamp.nif';
    const a=await engineCall('mesh_data',{path:m}), b=await engineCall('mesh_data',{path:m, still:true});
    if(!(a.byteLength>0 && b.byteLength>0)) errors.push('mesh_data with still answered nothing');
    const ab=await engineCall('assets_bundle',{meshes:[m], have:[], still:[true]});
    if(!(ab.byteLength>8)) errors.push('assets_bundle with still answered nothing');
  }catch(e){ errors.push('R2 checks: '+short(e)); }
  /* Wraithguard: the lists as bytes (WGTB) on a real world - their JSON twins retired
     2026-11-17 - checked against each other: the tags and their counts, every cell's
     reference count against its own reference list, the scopes' named cells among the
     cells, a texture's uses among the land textures. */
  try{
    const tags=await w.listTags(), cells=await w.listCells(), scopes=await w.listScopes();
    const tex=await w.listLandTextures(), use=await w.listTextureUsage(), assets=await w.listAssets();
    if(!tags.length || tags.some(([tag,n])=>!/^[A-Z_]{4}$/.test(tag) || !(n>=0))) errors.push('listTags: '+JSON.stringify(tags).slice(0,200));
    if(!cells.grid.length || cells.count!==cells.grid.length || cells.interiorCount!==cells.interiors.length) errors.push('listCells: '+JSON.stringify(cells).slice(0,200));
    const named=new Set(cells.grid.map(g=>g[2]).filter(Boolean).concat(cells.interiors.map(r=>r[0])).map(s=>s.toLowerCase()));
    const stray=scopes.cells.filter(c=>!named.has(c.toLowerCase()));
    if(stray.length) errors.push('listScopes names cells the cell list has not: '+stray.slice(0,5).join(', '));
    const files=new Set(tex.map(x=>String(x.file).toLowerCase()).concat(tex.map(x=>String(x.id).toLowerCase())));
    if(!tex.length || !Object.keys(use).length) errors.push('the land textures or their uses are empty');
    if(!assets.meshes.length || !assets.textures.length) errors.push('listAssets: '+assets.meshes.length+' meshes, '+assets.textures.length+' textures');
    let checked=0, refs=0;
    for(const g of cells.grid.filter(g=>g[4]>0).slice(0,6)){
      const at=g[0]+','+g[1], r=await w.listCellRefs(at);
      if(r.rows.length!==g[4]) errors.push('listCellRefs '+at+': '+r.rows.length+' references, the cell list says '+g[4]);
      checked++; refs+=r.rows.length;
    }
    if(!checked) errors.push('no cell with references to list');
    console.log('lists as bytes:', tags.length+' tags,', cells.grid.length+' cells,', tex.length+' land textures ('+files.size+' names),', assets.meshes.length+' meshes,', refs+' references in '+checked+' cells, each as the cell list counts');
  }catch(e){ errors.push('lists as bytes: '+short(e)); }
  // Wraithguard: the connect's step, cleared once a connect has ended (`ConnectDone`).
  try{
    const cs=await engineCall('connect_stage',{});
    if(!cs || cs.step!=='' || typeof cs.ms!=='number') errors.push('connect_stage after a connect: '+JSON.stringify(cs));
  }catch(e){ errors.push('connect_stage: '+short(e)); }
  /* Wraithguard (slow cell loads, 2026-10): the Report's load detail from a real load -
     the timeline marks, and each bundle's textures with the engine's cost of them. The
     last load may have found everything cached, so any load that made bundles will do. */
  try{
    const all=JSON.parse(w.eval("JSON.stringify(App.loadTimes||[])"));
    const t=all[all.length-1];
    if(!t || !t.marks || t.marks.placed==null || t.marks.grass==null) errors.push('load timeline: no placed/grass marks: '+JSON.stringify(t&&t.marks));
    const list=all.flatMap(x=>(x.prof && x.prof.list) || []);
    const tex=list.flatMap(b=>b.tex);
    // (This fixture's cell finds its meshes cached, so it may make no bundles: the bundle
    //  lines are tested in report_loading.test.js; here, whatever bundles there are.)
    if(!list.every(b=>b.meshes && b.meshes.length)) errors.push('bundle detail: a bundle without its meshes');
    if(!tex.every(x=>x.err || (x.ext!=null && x.read!=null && x.srcW!=null))) errors.push('bundle detail: textures without the engine\'s cost: '+JSON.stringify(tex[0]));
    const name=(tex.find(x=>!x.err)||{}).name || w.eval("([...App.texGL].find(([k,r])=>r && !r.err && r.w)||[''])[0]");
    if(!name) errors.push('texture cost: no texture to ask about');
    else{
      const raw=await engineCall('texture_data',{path:name, max_size:4});
      const head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,8,new DataView(raw).getUint32(4,true))));
      if(head.srcW==null || head.read==null || head.ext==null) errors.push('texture_data: no cost fields: '+JSON.stringify(head).slice(0,200));
      else console.log('texture cost:', name, head.ext, head.srcW+'x'+head.srcH, '->', head.w+'x'+head.h, 'read', head.read, head.cut||'(none)');
    }
    console.log('load detail:', JSON.stringify(t && t.marks), list.length+' bundles over '+all.length+' loads,', tex.length+' textures');
  }catch(e){ errors.push('load detail: '+short(e)); }
  console.log('scene:', w.eval("(document.getElementById('stats')||{}).textContent||''").replace(/\s+/g,' ').slice(0,160));
  /* The report shows file names from the load order (a plugin or cfg path can carry any
     character a file system allows): as text, never as markup. */
  try{
    const marked=w.eval(`(()=>{ const before=GameData.missing.slice(), src=GameData.orderSource;
      GameData.missing.push('Evil<b data-markup="1">!</b>.esp'); GameData.orderSource=src+'<b data-markup="1">!</b>';
      openLog(); const n=document.querySelectorAll('[data-markup]').length;
      GameData.missing.length=0; before.forEach(x=>GameData.missing.push(x)); GameData.orderSource=src; return n; })()`);
    if(marked) errors.push('the report put a file name in as markup ('+marked+')');
  }catch(e){ errors.push('report with odd file names: '+short(e)); }
  /* The Editor's Physics drop (physcore, Rapier): an object of the cell lifted 200 units
     falls back onto what is around it - the other objects' collision and the land. */
  try{
    const req=JSON.parse(w.eval(`(()=>{ const o=App.R.pickables.find(p=>p.model && p.m && p.aabb && (p.aabb.x1-p.aabb.x0)<300 && (p.aabb.z1-p.aabb.z0)>8);
      if(!o) return 'null';
      const up=Object.assign({}, o, {m:Array.from(o.m)}); up.m[11]+=200;
      const b=WgPhysics.bodyOf({hit:up, ref:{}});
      return JSON.stringify(WgPhysics.request([b], {}, WgPhysics.box([[b.m[3], b.m[7]]], 0))); })()`));
    if(!req) errors.push('physics: no small object in the cell to drop');
    else{
      const z0=req.bodies[0].m[11];
      const P=w.eval('WgPhysics'), body=w.eval('packTables')(P.pack(req));
      const got=P.readDrop(w.eval('unpackTables')(await engineCall('phys_drop',{body:Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('base64'), headers:{}})));
      const last=got.frames && got.frames[got.frames.length-1];
      console.log('physics:', req.bodies[0].model, req.statics.length+' statics,', got.frames.length+' frames,', (+got.seconds).toFixed(2)+' s, settled '+got.settled+', skipped '+got.skipped.length+', z', z0.toFixed(1), '->', last && (last[0][2]).toFixed(1));
      if(!got.skipped.length && !(last && last[0][2]<z0-50)) errors.push('physics: the object did not fall: '+JSON.stringify(last));
    }
  }catch(e){ errors.push('physics: '+short(e)); }
  /* Its kinetic events: a blast beside an object of the cell, struck objects moving too - the
     objects around go to the engine as `near`, it holds what the blacklist names and moves the
     rest, and answers the bodies in the poses' order (`keys`). */
  try{
    const req=JSON.parse(w.eval(`(()=>{ const o=App.R.pickables.find(p=>p.model && p.m && p.aabb && p.refKey);
      if(!o) return 'null';
      const P=WgPhysics, was=P.st.all; P.st.all=true;
      const at=[o.m[3]+20, o.m[7], o.m[11]], o0=(App._scene||{}).origin||[0,0];
      const q=P.request([], {blast:true, at:[at[0]+o0[0], at[1]+o0[1], at[2]], radius:600, strength:900}, P.box([at], 900),
        p=>{ const d=Math.hypot(p.m[3]-at[0], p.m[7]-at[1]); return d<=900? d : Infinity; });
      P.st.all=was; q.near.forEach(n=>{ delete n.hit; });
      return JSON.stringify(q); })()`));
    if(!req) errors.push('kinetic: no object in the cell to blast beside');
    else{
      const P=w.eval('WgPhysics'), body=w.eval('packTables')(P.pack(req));
      let got=null;
      try{ got=P.readDrop(w.eval('unpackTables')(await engineCall('phys_drop',{body:Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('base64'), headers:{}}))); }
      catch(e){ if(!/Nothing can move/.test(String(e))) throw e; console.log('kinetic: '+String(e)); }
      if(got){
        console.log('kinetic: '+req.near.length+' in reach, '+got.keys.length+' moved, '+got.fixed.length+' held ('+got.fixed.slice(0,3).map(f=>f.why).join('; ')+'), '+got.frames.length+' frames');
        if(got.keys.length+got.fixed.length!==req.near.length) errors.push('kinetic: '+req.near.length+' in reach, but '+got.keys.length+' moved and '+got.fixed.length+' held');
        if(got.frames.some(f=>f.length!==got.keys.length)) errors.push('kinetic: a frame without a pose for every body');
      }
    }
  }catch(e){ errors.push('kinetic: '+short(e)); }
  /* The Preview's OpenMW Lua (viewcore::luarun) answers: a Morrowind.ini setup has none and
     says so, and a frame asked of a Lua not running is refused, not a crash. */
  try{
    const st=await engineCall('lua_run_start',{weathers:['Clear','Rain']});
    console.log('lua:', JSON.stringify(st).slice(0,200));
    if(!st || (!st.note && !st.answer)) errors.push('lua_run_start answered neither a note nor a start: '+JSON.stringify(st).slice(0,200));
    if(!st.answer){
      let refused=false; try{ await engineCall('lua_run_step',{frame:'{"dt":0.05}'}); }catch(_){ refused=true; }
      if(!refused) errors.push('lua_run_step ran with no Lua started');
    }
    await engineCall('lua_run_stop',{});
  }catch(e){ errors.push('OpenMW Lua: '+short(e)); }
  /* "Check my Lua mods" (80_wg_luacheck.js, lua_check): the engine answers a report or says why
     not (a Morrowind.ini setup has no Lua), and the Tools page draws a report from the DOM. */
  try{
    let rep=null, why='';
    try{ rep=await engineCall('lua_check',{}); }catch(e){ why=String(e); }
    if(rep){ const r=typeof rep==='string'? JSON.parse(rep) : rep; if(!Array.isArray(r.mods) || !Array.isArray(r.gaps) || !Array.isArray(r.lint)) errors.push('lua_check: no mods, gaps or lint: '+JSON.stringify(r).slice(0,200)); else console.log('lua check: '+r.mods.length+' mods, '+r.gaps.length+' gaps, '+r.lint.length+' lint'); }
    else if(!/Lua/.test(why)) errors.push('lua_check refused without saying why: '+why);
    else console.log('lua check: '+why.slice(0,80));
    w.eval('WgToolsPage.build(); WgToolsPage.show("luacheck")');
    w.eval(`WgLuaCheck.data={mods:[{name:'perks.omwscripts',kind:'openmw',scripts:['scripts/p/a.lua'],status:'dependency',found:[{class:'dependency',about:'interface ErnPerkFramework',script:'scripts/p/a.lua',text:'<b>x</b> nil'}]},{name:'ok.omwscripts',kind:'openmw',scripts:['a'],status:'ok',found:[]}],
      gaps:[{name:'openmw.postprocessing.load',mods:2,examples:['a','b']}],lint:[{kind:'copies',name:'h.omwscripts',text:'h is in 2 data folders',files:['E:/a','E:/b']}],resources:'x'}; WgLuaCheck.draw();`);
    const pane=d.getElementById('tlLua'), body=d.getElementById('tlLuaBody');
    if(!pane || pane.hidden) errors.push('the Lua mods section is not shown');
    else if(!/ErnPerkFramework/.test(body.textContent) || !/postprocessing/.test(body.textContent) || !/2 data folders/.test(body.textContent)) errors.push('the Lua mods report is not drawn: '+body.textContent.slice(0,200));
    else if(body.querySelector('b b')) errors.push('a mod\'s text reached the Lua mods report as markup');
    else if(/ok\.omwscripts/.test(body.textContent)) errors.push('the "with problems" filter shows an ok mod');
    w.eval('WgToolsPage.show("lint")');
  }catch(e){ errors.push('Lua mods check: '+short(e)); }
  // A record as Lua sees it (lua_record): an id the load order lacks is null, not an error.
  try{
    const none=await engineCall('lua_record',{tag:'MISC', id:'wg_no_such_record'});
    if(none!==null && none!=='null') errors.push('lua_record answered for a record the load order lacks: '+JSON.stringify(none));
  }catch(e){ errors.push('lua_record: '+short(e)); }
  /* WG_AI_CHECK=1: the Scripts turned on in the page, a few seconds run, and what the AI did -
     each actor with a package, where it began and where it is now (a setup whose cell has an
     actor with its own AI package: WG_VIEW_CFG). */
  if(process.env.WG_AI_CHECK){
    try{
      w.eval('WgScripts.setOn(true)');
      await new Promise(r=>setTimeout(r, 4000));
      const r=JSON.parse(w.eval(`JSON.stringify((()=>{ const S=WgScripts, out=[];
        for(const A of S.actors.values()){ if(A.key==='player') continue;
          const r=S.refOf(A.t)||{}; out.push({id:A.id, key:A.key, ai:A.ai&&{kind:A.ai.kind, range:A.ai.range, done:A.ai.done, goal:A.ai.goal, wait:A.ai.wait},
            from:(r.pos||[]).map(Math.round), now:S.posOf(A.t).map(Math.round), live:!!(App._liveRefs&&App._liveRefs.has(A.key)), anim:S.animSlots(A.key)}); }
        return {on:S.on, paused:S.paused, actors:out, live:App._liveRefs? App._liveRefs.size : -1, log:S.log.slice(-6).map(l=>l.script+': '+l.text)}; })())`));
      console.log('ai:', JSON.stringify(r));
      // Turning the Scripts on draws the scene again with each actor in batches of its own:
      // one not live is moved by the AI and never seen moving.
      const notLive=(r.actors||[]).filter(a=>!a.live).map(a=>a.id);
      if(notLive.length) errors.push('ai check: not drawn live, so not seen moving: '+notLive.join(', '));
    }catch(e){ errors.push('ai check: '+short(e)); }
  }
  if(process.env.WG_TAINT){ console.log('unescaped:', tainted.size); [...tainted].forEach(t=>console.log(' -',t)); }
  console.log('page errors:', errors.length); errors.slice(0,40).forEach(e=>console.log(' -',e));
  booted=true; try{ eng.kill(); }catch(_){ } process.exit(errors.length?1:0);
}, WAIT);
