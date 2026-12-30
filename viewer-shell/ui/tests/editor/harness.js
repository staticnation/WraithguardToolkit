/* The Editor's page tests: one shared stand-in for the engine and for Wraithguard.

   `boot.js` runs the whole page against the headless engine (wg-view-serve). These run
   the Editor's own modules (`src/5*_wg_*.js` and the few they lean on) in jsdom, alone,
   with the engine's commands and Wraithguard's links answered by the test - so a
   window's behaviour (a drag, a search, a menu) is checked without a load order.

   page({modules, html, engine, links, answer}) -> {w, d, posts, toasts, run}
     modules  the src/ files to load, in order (paths relative to viewer-shell/ui)
     html     the body to start with
     engine   (cmd, args) -> answer, for Engine.call / Engine.bytes
     links    link name -> url, the extra file's `links`
     answer   (url, body) -> answer (an object is sent back as JSON), for wg_post
     editor   the launch's `extra.editor` ({plugins, journal}): the viewer's own Editor
              opened (`editor_open`, answered by `engine`) and asked its links
   `posts` holds every [url, body] the page sent Wraithguard; `native` every [link, body]
   it asked the viewer's own Editor (`editor_link`); `toasts` every toast. */
'use strict';
const fs = require('fs');
const path = require('path');
// WG_JSDOM: jsdom from elsewhere (a copy outside a slow network or VM-shared folder).
const { JSDOM } = require(process.env.WG_JSDOM || 'jsdom');

const UI = path.resolve(__dirname, '..', '..');

/* The page / Wraithguard contract (contract.json; tests/test_editor_contract.py keeps
   it to Wraithguard's handlers). Every request a page sends to a link must carry the
   keys the link needs and no key it does not read; every answer a test stands in with
   (when it is more than `{}`) must have the keys Wraithguard's answer has. What breaks
   it is kept in `violations`, which run.js fails the test on. */
const CONTRACT = JSON.parse(fs.readFileSync(path.join(__dirname, 'contract.json'), 'utf8')).links;
const violations = [];
function checkRequest(link, body) {
  const c = CONTRACT[link]; if (!c) return;
  const keys = Object.keys(body || {});
  for (const k of c.req) if (!keys.includes(k)) violations.push(link + ': the request has no ' + k + ' (' + JSON.stringify(body) + ')');
  for (const k of keys) if (!c.req.includes(k) && !c.opt.includes(k)) violations.push(link + ': the request sends ' + k + ', which Wraithguard does not read');
}
function checkAnswer(link, ans) {
  const c = CONTRACT[link]; if (!c || !Array.isArray(c.ans)) return;
  if (!ans || typeof ans !== 'object' || Array.isArray(ans) || !Object.keys(ans).length) return;
  const miss = c.ans.filter(k => !(k in ans));
  if (miss.length && Array.isArray(c.alt) && c.alt.every(k => k in ans)) return;  // its other shape
  if (miss.length)violations.push(link + ': a stand-in answer without ' + miss.join(', ') + ' (Wraithguard answers ' + c.ans.join(', ') + ')');
}

/** The source of a module, its top-level `const X=` / `class X` made globals of the
 *  window (as one concatenated page would have them). */
function source(rel) {
  // The sourceURL names the file in a stack (WG_SINKS=1 says which sink ran); no line is added or
  // dropped above it, so a line in a stack is the file's own.
  return fs.readFileSync(path.join(UI, rel), 'utf8')
    .replace(/^<script>/i, '')
    .replace(/^const (\w+)=/mg, 'var $1=')
    .replace(/^class (\w+)/mg, 'var $1=class $1') + '\n//# sourceURL=wg/' + rel.replace(/\\/g, '/');
}

/* What WG_TAINT=1 ends an answer with, by WG_TAINT_MODE (default `tag`). Each is a way markup text
   could get out of the place it was put: a tag in text, a quote that closes a double- or
   single-quoted attribute, an entity read twice, a value that starts as a script URL, and (`pack`)
   a language pack's text, which is what T() gives and is the user's to drop in. */
const TAG = '<b data-taint="1">!</b>';
const MODES = {
  tag: { add: s => s + TAG, seen: 'data-taint' },
  dq: { add: s => s + '" data-taint="1" x="', seen: 'data-taint' },
  sq: { add: s => s + "' data-taint='1' x='", seen: 'data-taint' },
  ent: { add: s => s + '&lt;b data-taint=&quot;1&quot;&gt;!&lt;/b&gt;', seen: 'data-taint' },
  url: { add: s => 'javascript:void(0)//' + s, seen: 'javascript:void(0)' },
  pack: { add: s => s, pack: s => s + TAG, seen: 'data-taint' },   // only T()'s text; the engine's answers stay as they are
};
const tainted = [];
/** How many times a payload was put on the page as plain text (the page showed it and did not read it as markup): a sweep that never saw one proved nothing. */
const shown = { n: 0 };
/** Which sink (innerHTML, outerHTML, insertAdjacentHTML) ran, by `src/<file>:<line>`, when WG_SINKS=1. */
const sinkHits = new Map();
/** The elements in a subtree the payloads made: a data-taint, or a script URL in a link. */
function bad(n) {
  if (n.nodeType !== 1) return [];
  const out = [];
  for (const e of [n, ...n.querySelectorAll('*')]) {
    if (e.hasAttribute('data-taint')) { out.push(e); continue; }
    for (const a of ['href', 'src', 'action', 'formaction', 'xlink:href']) {
      const v = e.getAttribute(a);
      if (v != null && /^(javascript:|data:text\/html)/i.test(v.replace(/[\u0000-\u0020]/g, ''))) { out.push(e); break; }
    }
  }
  return out;
}
/** Where a tainted element landed: the nearest ancestor with an id or class, and its text. */
function where(el) {
  let p = el.parentElement;
  while (p && !p.id && !p.className) p = p.parentElement;
  const tag = p ? (p.id ? '#' + p.id : '.' + String(p.className).split(/\s+/)[0]) : '?';
  return tag + ': ' + String((el.parentElement || el).textContent || '').replace(/\s+/g, ' ').slice(0, 80);
}

function page(opts = {}) {
  const dom = new JSDOM('<!doctype html><body>' + (opts.html || '<div id="main"><div id="center"><div id="vpwrap"></div></div></div>') + '</body>',
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
  const w = dom.window, d = w.document;
  w.TextDecoder = TextDecoder;
  w.TextEncoder = TextEncoder;
  const posts = [], toasts = [];
  w.__posts = posts; w.__toasts = toasts;
  /* WG_TAINT=1: every string the engine or Wraithguard answers ends in markup, as a mod's
     record name could. Plugin text is untrusted: if any of it reaches innerHTML unescaped,
     an element with data-taint appears in the page, and run.js lists where. */
  const engine0 = opts.engine || (() => ({}));
  const answer0 = opts.answer || (() => '{}');
  const tainting = !!process.env.WG_TAINT;
  const mode = MODES[process.env.WG_TAINT_MODE || 'tag'];
  if (!mode) throw new Error('WG_TAINT_MODE=' + process.env.WG_TAINT_MODE + ' is not one of ' + Object.keys(MODES).join(', '));
  const prefix = process.env.WG_TAINT_MODE && process.env.WG_TAINT_MODE !== 'tag' ? process.env.WG_TAINT_MODE + ' ' : '';
  w.__packTaint = tainting && mode.pack ? mode.pack : s => s;
  const taint = v => typeof v === 'string' ? mode.add(v)
    : v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? v            // bytes (a navmesh, a cell) are not text: leave them whole
    : Array.isArray(v) ? v.map(taint)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, taint(x)])) : v;
  w.__engine = tainting ? async (c, a) => taint(await engine0(c, a)) : engine0;
  const answer = tainting ? async (u, b) => { const r = await answer0(u, b);
    return typeof r === 'string' ? (() => { try { return JSON.stringify(taint(JSON.parse(r))); } catch (_) { return r; } })() : taint(r); } : answer0;
  if (tainting) new w.MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) {
    for (const h of bad(n)) tainted.push(prefix + where(h));
    if ((n.textContent || '').includes(mode.seen)) shown.n++; } }).observe(d, { childList: true, subtree: true });
  if (process.env.WG_SINKS) {
    const hit = () => {
      const was = Error.stackTraceLimit; Error.stackTraceLimit = 40;
      const m = /wg\/(src\/[^\s:()]+):(\d+):\d+/.exec(String(new Error().stack));
      Error.stackTraceLimit = was;
      if (m) sinkHits.set(m[1] + ':' + m[2], (sinkHits.get(m[1] + ':' + m[2]) || 0) + 1);
    };
    for (const name of ['innerHTML', 'outerHTML']) {
      const desc = Object.getOwnPropertyDescriptor(w.Element.prototype, name);
      if (desc && desc.set) Object.defineProperty(w.Element.prototype, name, { ...desc, set(v) { hit(); desc.set.call(this, v); } });
    }
    const adjacent = w.Element.prototype.insertAdjacentHTML;
    w.Element.prototype.insertAdjacentHTML = function (...a) { hit(); return adjacent.apply(this, a); };
  }
  const linkOf = {};
  for (const [name, url] of Object.entries(opts.links || {})) linkOf[url] = name;
  const native = [];
  w.__native = native;
  w.__checkRequest = checkRequest;
  w.__answer = async (url, body) => {
    const link = linkOf[url];
    if (link) checkRequest(link, body);
    const r = await answer(url, body);
    if (link) checkAnswer(link, typeof r === 'string' ? (() => { try { return JSON.parse(r); } catch (_) { return null; } })() : r);
    return r;
  };
  w.eval(`
    var $=(s,r)=>(r||document).querySelector(s); var $$=(s,r)=>[...(r||document).querySelectorAll(s)];
    function escHtml(s){ return String(s==null? '' : s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'); }
    function toast(m){ __toasts.push(String(m)); }
    function T(k){ return __packTaint(k); }
    var CELL=8192; var DEFAULT_LAND_HEIGHT=-2048; function Renderer(){} function refMatrix(){ return [1,0,0,0, 0,1,0,0, 0,0,1,0]; }
    function schedulePreview(){}
    var CellData={models:new Map(), actors:new Map()};
    var App={R:{opts:{}, pickables:[], setOverlay(k,L){ (this.ov=this.ov||{})[k]=L; }, setStaticHighlight(){}, setSelection(){}}, _scene:null};
    var Engine={
      has(){ return true; },
      async call(c,a){
        if(c==='editor_setup' || c==='editor_open') return __editorBoot(c,a||{});
        if(c==='editor_link' && __hosted(a.name)){
          // A link the test stands in for (its \`links\`, answered by URL as Wraithguard's
          // loopback links once were): what the page sent kept in \`posts\`.
          const url=__hostLinks[a.name], b=JSON.parse(a.body||'{}'); __posts.push([url,b]);
          const r=await __answer(url,b);
          return typeof r==='string'? r : JSON.stringify(r==null? {} : r);
        }
        if(c==='editor_link'){
          // A link the viewer's own Editor answers: the same contract as Wraithguard's.
          const b=JSON.parse(a.body||'{}'); __native.push([a.name,b]); __checkRequest(a.name,b);
          const r=await __engine(c,a||{});
          return typeof r==='string'? r : JSON.stringify(r==null? {} : r);
        }
        return __engine(c,a||{});
      },
      async bytes(c,a){
        // The Object Window's rows as the engine packs them (pack_rows in commands.rs),
        // from the test's own editor_records answer.
        if(c==='editor_rows'){
          const r=await __engine('editor_records',a||{}), te=new TextEncoder(), out=[];
          const u=v=>{ const b=new Uint8Array(4); new DataView(b.buffer).setUint32(0,v,true); out.push(b); };
          const s=t=>{ const b=te.encode(String(t)); u(b.length); out.push(b); };
          out.push(te.encode('WGOR')); u(2);
          const pl=(r&&r.plugins)||[], rows=(r&&r.rows)||[];
          u(pl.length); pl.forEach((n,i)=>{ s(n); const m=(r&&r.masters||[])[i]; out.push(Uint8Array.of(m===true? 1 : m===false? 0 : 2)); });
          u(rows.length);
          for(const x of rows){ s(x[0]); s(x[1]); s(x[2]); u(x[3].length); x[3].forEach(u); u(x[4]|0); }
          const all=new Uint8Array(out.reduce((n,b)=>n+b.length,0)); let at=0;
          for(const b of out){ all.set(b,at); at+=b.length; }
          return all.buffer;
        }
        /* And the other lists as WGTB (\`viewcore::wgtb\`), from the test's own answer under
           the list's JSON name (\`cells\`, \`editor_tags\`...: the engine's JSON commands were
           retired 2026-11-17, the names live on here as the stand-ins' vocabulary), so a test's
           stand-in answers in the shape the page uses and the page reads it the way it reads
           the engine's bytes. An answer that is not the list makes the bytes fail too, as the
           engine's would. */
        const lists={
          editor_report:['editor_report', r=>Array.isArray(r) && [['rows','sssssddd',r.map(x=>[x.cell||'', x.name||'', x.id||'', x.key||'', x.what||'', ...(x.pos||[0,0,0])])]]],
          editor_tags_bytes:['editor_tags', r=>Array.isArray(r) && [['tags','su',r.map(x=>[x[0], x[1]|0])]]],
          cells_bytes:['cells', r=>r && Array.isArray(r.grid) && [
            ['grid','iissuu',r.grid.map(x=>[x[0]|0, x[1]|0, x[2]||'', x[3]||'', x[4]|0, x[5]|0])],
            ['interiors','suu',(r.interiors||[]).map(x=>[x[0]||'', x[1]|0, x[2]|0])]]],
          // A stand-in's {names: [[found, cell, origin, refr]], plugins: [[row, plugin]]}, as the engine's tables.
          editor_ref_names:['editor_ref_names', r=>r && Array.isArray(r.names) && [['names','ussu',r.names.map(x=>[x[0]|0, x[1]||'', x[2]||'', x[3]|0])],
            ['plugins','us',(r.plugins||[]).map(x=>[x[0]|0, x[1]||''])]]],
          // A stand-in's phys_drop answer {frames, seconds, settled, skipped}, as the engine's tables.
          phys_drop:['phys_drop', r=>r && Array.isArray(r.frames) && [['head','duu',[[+r.seconds||0, r.settled? 1 : 0, r.frames.length]]],
            ['poses','udddddd',r.frames.flatMap((f,i)=>f.map(p=>[i, ...p]))], ['skipped','s',(r.skipped||[]).map(k=>[k])],
            ['keys','s',(r.keys||[]).map(k=>[k])], ['fixed','ss',(r.fixed||[]).map(f=>[f.key, f.why])]]],
          // A stand-in's {name: {id, text}} and {types: {id: tag}}, as the engine's tables.
          script_texts:['script_texts', r=>r && typeof r==='object' && [['scripts','sss',Object.entries(r).map(([k,s])=>[k, s.id||k, s.text||''])]]],
          lua_scene:['lua_scene', r=>r && typeof r==='object' && [['head','s',[[r.note||'']]], ['scripts','s',(r.scripts||[]).map(s=>[s.path||''])],
            ['script_flags','us',[]], ['types','ss',Object.entries(r.types||{})]]],
          editor_cell_refs_bytes:['editor_cell_refs', r=>r && Array.isArray(r.rows) && [
            ['meta','ss',[[r.name||'', r.refCell||'']]],
            ['plugins','s',(r.plugins||[]).map(p=>[p])],
            ['rows','sssdddssu',r.rows.map(x=>{ const p=x[3]||[0,0,0]; return [x[0]||'', x[1]||'', x[2]||'', +p[0]||0, +p[1]||0, +p[2]||0, x[4]||'', x[5]||'', x[6]? 1 : 0]; })]]],
        };
        if(lists[c]){
          const tables=lists[c][1](await __engine(lists[c][0],a||{}));
          if(!tables) throw new Error('not '+lists[c][0]);
          const te=new TextEncoder(), out=[];
          const put=(n,set)=>{ const b=new Uint8Array(n); set(new DataView(b.buffer)); out.push(b); };
          const u=v=>put(4,dv=>dv.setUint32(0,v,true)), i=v=>put(4,dv=>dv.setInt32(0,v,true)), dd=v=>put(8,dv=>dv.setFloat64(0,v,true));
          const s=t=>{ const b=te.encode(String(t)); u(b.length); out.push(b); };
          out.push(te.encode('WGTB')); u(1); u(tables.length);
          for(const [name, cols, rows] of tables){
            s(name); s(cols); u(rows.length);
            for(const row of rows) [...cols].forEach((k,j)=>({s, u, i, d:dd})[k](row[j]));
          }
          const all=new Uint8Array(out.reduce((n,b)=>n+b.length,0)); let at=0;
          for(const b of out){ all.set(b,at); at+=b.length; }
          return all.buffer;
        }
        return __engine(c,a||{});
      },
      // A raw request (Engine.send): the stand-in gets {body, headers} and answers as for bytes.
      // A land link's bytes (editor_land_link) are read back into its JSON body and asked as
      // editor_link, so the contract checks it and the test's links answer it as before.
      async send(c,body,headers){
        if(c==='editor_land_link'){
          const name=decodeURIComponent((headers||{})['x-link']||''), tb=unpackTables(body.buffer.slice(body.byteOffset, body.byteOffset+body.byteLength));
          const b={cell:tb.cell[0][0]};
          if(tb.heights) b.heights=Array.from(tb.heights[0][0]);
          if(tb.colors) b.colors=Array.from(tb.colors[0][0]);
          if(tb.ids) b.ids=tb.ids.map(r=>r[0]);
          if(tb.pathgrid){ if(tb.pathgrid[0][0]) b.revert=true; else { b.points=tb.points; b.edges=tb.edges; } }
          return this.call('editor_link',{name, body:JSON.stringify(b)});
        }
        return this.bytes(c,{body, headers:headers||{}});
      },
      async pick(){ return null; },
    };`);
  /* The Editor's links are the engine's own (editor_open names them, editor_link answers):
     the links a test stands in for (`links`, {name: url}) are named by editor_open beside
     the engine's, and answered by `answer` (url, body) - unless the test's engine names them
     itself. With no setup of the test's (`editor`, or an answer to editor_setup), a one-plugin
     one opens. An engine whose editor_open fails opens none (editing off). */
  const hosted = new Set(Object.keys(opts.links || {}));
  let fromEngine = new Set();
  w.__hostLinks = opts.links || {};
  w.__hosted = name => hosted.has(name) && !fromEngine.has(name);
  w.__editorBoot = async (c, a) => {
    const read = r => { if (typeof r === 'string') { try { return JSON.parse(r); } catch (_) { return r; } } return r; };
    if (c === 'editor_setup') {
      const r = read(await w.__engine(c, a));
      return r && Array.isArray(r.plugins) ? r : { plugins: [['Test.esm', '/test/Test.esm']], journal: '', folders: [] };
    }
    const r = read(await w.__engine(c, a));
    fromEngine = new Set(Array.isArray(r) ? r : []);
    return JSON.stringify([...new Set([...fromEngine, ...hosted])]);
  };
  w.__WG_VIEW__ = { extra: opts.editor ? { editor: opts.editor } : {} };
  // The DOM helpers (src/04_dom.js) before any module: a module whose markup is built with calls
  // finds wgEl (DOM-API-PLAN.md, slice 1).
  w.eval(source('src/04_dom.js'));
  for (const m of opts.modules || []) w.eval(source(m));
  // The links a test stands in for are there from the start, as an Editor already opened
  // has them (`nativeLinks` names the engine's beside them when it runs).
  if (hosted.size && w.WgEditor) w.WgEditor._ownLinks = Object.fromEntries([...hosted].map(n => [n, 'native:' + n]));
  return { w, d, posts, toasts, native, wait: ms => new Promise(r => setTimeout(r, ms || 0)) };
}

/** A pointer-ish event for jsdom (it has no PointerEvent). */
function ev(w, type, x, y, more) {
  return new w.MouseEvent(type, Object.assign({ clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true }, more || {}));
}

/** The editor's modules and what they lean on, in page order. */
/** The Editor's parts, in ORDER's order. */
const EDITOR_PARTS = ['objects', 'cells', 'record', 'ref', 'move', 'qmenu', 'place', 'dialogue', 'script', 'lua', 'uses', 'build', 'keys'];
const EDITOR = ['src/38_wg_cellkey.js', 'src/24_ori.js', 'src/50_wg_editor.js', ...EDITOR_PARTS.map(p => 'src/50_wg_editor_' + p + '.js'), 'src/51_wg_editor_ui.js', 'src/53_wg_record_forms.js', 'src/56_wg_workflow.js', 'src/69_wg_keys.js'];

/** Wraithguard: WGTB bytes (`Tables` in commands.rs) from [[name, columns, rows]...], for a
 *  test's own stand-in engine to answer a command that is bytes - the format the page's
 *  `unpackTables` reads (wgtb_tables.test.js holds it to the fixture). */
function wgtb(tables) {
  const te = new TextEncoder(), out = [];
  const put = (n, set) => { const b = new Uint8Array(n); set(new DataView(b.buffer)); out.push(b); };
  const u = v => put(4, dv => dv.setUint32(0, v, true)), i = v => put(4, dv => dv.setInt32(0, v, true)), d = v => put(8, dv => dv.setFloat64(0, v, true));
  const s = t => { const b = te.encode(String(t)); u(b.length); out.push(b); };
  out.push(te.encode('WGTB')); u(1); u(tables.length);
  for (const [name, cols, rows] of tables) {
    s(name); s(cols); u(rows.length);
    for (const row of rows) [...cols].forEach((k, j) => ({ s, u, i, d })[k](row[j]));
  }
  const all = new Uint8Array(out.reduce((n, b) => n + b.length, 0)); let at = 0;
  for (const b of out) { all.set(b, at); at += b.length; }
  return all.buffer;
}

/** The page's own `unpackTables` (50_wg_editor.js), into a test's vm context. */
function addTables(ctx) {
  const ed = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'src', '50_wg_editor.js'), 'utf8');
  const at = ed.indexOf('function unpackTables(buf){');
  ctx.TextDecoder = ctx.TextDecoder || TextDecoder;
  require('vm').runInContext(ed.slice(at, ed.indexOf('\n}\n', at) + 3), ctx);
}

function raceTables(actors, itemWeights) {
  const races = [], rows = [];
  actors.forEach(([, a], row) => {
    if (a.weight == null) return;
    const w = Array.isArray(a.weight) ? a.weight : [a.weight, a.weight], key = w.join('/');
    let at = races.findIndex(x => x[0] === key);
    if (at < 0) { races.push([key, w[0], w[1]]); at = races.length - 1; }
    rows.push([row, at, a.female ? 1 : 0]);
  });
  return [['races', 'sdd', races], ['actor_race', 'uuu', rows], ['item_weights', 'sd', Object.entries(itemWeights || {})]];
}

/** A stand-in's `scene_scripts` answer in its JSON shape, as the engine's tables. */
function sceneTables(r) {
  const actors = Object.entries(r.actors || {});
  return wgtb([
    ['objects', 'ss', Object.entries(r.objects || {})],
    ['scripts', 'sss', Object.entries(r.scripts || {}).map(([k, s]) => [k, s.id || k, s.text || ''])],
    ['start', 's', (r.start || []).map(s => [s])],
    ['globals', 'ssd', (r.globals || []).map(g => [g.name, g.kind, +g.value || 0])],
    ['actors', 'ssu', actors.map(([id, a]) => [id, a.tag || '', a.stats ? 1 : 0])],
    ['actor_items', 'usi', actors.flatMap(([, a], row) => (a.items || []).map(([item, n]) => [row, item, n | 0]))],
    ['actor_stats', 'ui', actors.flatMap(([, a], row) => (a.stats || []).map(v => [row, v | 0]))],
    // How an actor walks (commands.rs `actor_body_tables`): each distinct race weight pair once
    // (`weight`: [male, female], or one number for both), each actor's row in it and its sex
    // (`female`), and the weights of the items (`itemWeights`).
    ...raceTables(actors, r.itemWeights),
    // The class of an NPC's boots (`boots`: 1 Light, 2 Medium, 3 Heavy) and the creatures that fly (`flies`).
    ['actor_boots', 'uu', actors.flatMap(([, a], row) => a.boots ? [[row, a.boots]] : [])],
    ['actor_flies', 'u', actors.flatMap(([, a], row) => a.flies ? [[row]] : [])],
    // An NPC whose class id is "guard" (`guard`) and its abilities' constant effects (`consts`: [Burden, Feather, change to Strength, Resist Magicka]; the last is 0 when left out).
    ['actor_guard', 'u', actors.flatMap(([, a], row) => a.guard ? [[row]] : [])],
    // An NPC's own faction (`faction`: its id), which a crime against it expels from (r85 1).
    ['actor_faction', 'us', actors.flatMap(([, a], row) => a.faction ? [[row, a.faction]] : [])],
    ['actor_consts', 'uiiii', actors.flatMap(([, a], row) => a.consts ? [[row, ...a.consts.slice(0, 3), a.consts[3] | 0]] : [])],
    // The abilities among them (`abils`) and every ability's own sums (`abilityConsts`).
    ['actor_abils', 'us', actors.flatMap(([, a], row) => (a.abils || []).map(k => [row, k]))],
    ['ability_consts', 'siiii', Object.entries(r.abilityConsts || {}).map(([k, c]) => [k, ...c.slice(0, 3), c[3] | 0])],
    // A Cast's spells (`spellEffects`: {id: {others, list: [[effect, low, high, duration, range, area]]}}).
    ['spell_effects', 'siiiiiii', Object.entries(r.spellEffects || {}).flatMap(([k, v]) => v.list.map(e => [k, ...e.slice(0, 5), v.others | 0, e[5] | 0]))],
    // A Cast's bolts (`spellBolts`: {id: {effect, speed (units per second), rgb, model}}).
    ['spell_bolts', 'siiiiis', Object.entries(r.spellBolts || {}).map(([k, v]) => [k, v.effect, v.speed, ...v.rgb, v.model || ''])],
    ['actor_rates', 'uuuuu', actors.filter(([, a]) => a.rates).map(([, a]) => [actors.findIndex(x => x[1] === a), ...a.rates])],
    // Each actor's own AI packages: [kind, args `|`-separated] (commands.rs `actor_packages`).
    ['actor_packages', 'uss', actors.flatMap(([, a], row) => (a.packages || []).map(([kind, args]) => [row, kind, args]))],
  ]);
}

module.exports = { tainted, shown, MODES, sinkHits, page, ev, EDITOR, source, CONTRACT, violations, wgtb, addTables, sceneTables };
