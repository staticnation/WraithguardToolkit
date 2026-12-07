/* =====================================================================================
   The Help page - Wraithguard (port step 4.4). The program's own documents (Quick start,
   Read me, Writing mlox rules), rendered by `toolscore::docs` (`help_doc`, the renderer
   `wraithguard/viz/docs.py` had) and read here: the document, its contents beside it,
   a link to another of them opening here, a web link in the browser (`help_open_link`).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */

const WgHelp={
  on:false,
  docs:[], doc:'',

  view(){ return window.__WG_VIEW__||{}; },
  extra(){ return this.view().extra||{}; },
  dirs(){ const d=this.extra().docsDir; return d? [String(d)] : []; },

  button(){
    if($('#btnHelp')) return;
    const after=$('#btnTools')||$('#btnConflicts')||$('#btnLoadOrder')||$('#btnReport'); if(!after) return;
    const b=document.createElement('button');
    b.className='btn dim'; b.id='btnHelp'; b.textContent='Help';
    b.title='The program\'s documents: Quick start, Read me, Writing mlox rules';
    b.onclick=()=> this.on? this.leave() : this.enter();
    after.insertAdjacentElement('afterend', b);
  },

  enter(){
    if(this.on) return;
    if(typeof WgLoadOrder==='object' && WgLoadOrder.on) WgLoadOrder.leave();
    if(typeof WgConflicts==='object' && WgConflicts.on) WgConflicts.leave();
    if(typeof WgToolsPage==='object' && WgToolsPage.on) WgToolsPage.leave();
    this.on=true;
    this.build();
    $('#wgHP').hidden=false;
    const i=document.querySelector('#brand i'); if(i){ this._brand=i.textContent; i.textContent='Help'; }
    document.title='Wraithguard - Help';
    const b=$('#btnHelp'); if(b) b.classList.add('on');
    const want=this.extra().helpDoc; if(want) this.extra().helpDoc='';
    this.list(want||this.doc||'');
  },

  leave(){
    if(!this.on) return;
    this.on=false;
    $('#wgHP').hidden=true;
    const i=document.querySelector('#brand i'); if(i && this._brand) i.textContent=this._brand;
    const b=$('#btnHelp'); if(b) b.classList.remove('on');
  },

  build(){
    if($('#wgHP')) return;
    const st=document.createElement('style');
    st.textContent=`
#wgHP{position:fixed;left:0;right:0;top:var(--top-h,40px);bottom:0;z-index:60;background:var(--bg);color:var(--tx);
  display:grid;grid-template-columns:240px 1fr;gap:8px;padding:8px;overflow:hidden;font-size:13px}
#wgHP[hidden]{display:none}
#wgHP .side{display:flex;flex-direction:column;gap:6px;min-height:0;background:var(--bg2);border:1px solid var(--line);border-radius:var(--r-box);padding:8px;overflow:auto}
#wgHP .side b{color:var(--tx3);font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin-top:6px}
#wgHP .side a{display:block;color:var(--tx);text-decoration:none;padding:2px 0 2px 8px;border-left:2px solid transparent;cursor:pointer}
#wgHP .side a:hover{color:var(--ac);border-left-color:var(--ac)}
#wgHP .side a.on{border-left-color:var(--ac);color:var(--ac)}
#wgHP .side a.sub2{padding-left:20px;color:var(--tx2);font-size:12px}
#wgHP .side .missing{color:var(--tx3);padding-left:10px;font-size:12px}
#wgHP .doc{position:relative;overflow:auto;min-height:0;background:var(--bg2);border:1px solid var(--line);border-radius:var(--r-box)}
#wgHP main{max-width:860px;margin:0 auto;padding:12px 26px 40px;line-height:1.65}
#wgHP main .src{color:var(--tx3);font-size:12px}
#wgHP main h1,#wgHP main h2,#wgHP main h3{line-height:1.3;margin:1.4em 0 .5em}
#wgHP main h1{font-size:22px}#wgHP main h2{font-size:18px;border-bottom:1px solid var(--line);padding-bottom:4px}#wgHP main h3{font-size:15px}
#wgHP main a{color:var(--ac)}
#wgHP main code{font-family:var(--mono);background:var(--bg3);padding:1px 4px;border-radius:3px;font-size:.92em}
#wgHP main pre{background:var(--bg3);border:1px solid var(--line);border-radius:6px;padding:10px 12px;overflow:auto}
#wgHP main pre code{background:none;padding:0}
#wgHP main blockquote{margin:1em 0;padding:4px 14px;border-left:3px solid var(--ac);color:var(--tx2)}
#wgHP main table{border-collapse:collapse;margin:1em 0;display:block;overflow:auto}
#wgHP main th,#wgHP main td{border:1px solid var(--line);padding:4px 8px;text-align:left;vertical-align:top}
#wgHP main th{background:var(--bg3)}
#wgHP main hr{border:0;border-top:1px solid var(--line);margin:2em 0}
#wgHP main mark{background:var(--warn);color:var(--bg);padding:0 .2em;border-radius:2px}
#wgHP main .math{font-family:var(--mono);font-style:italic}
#wgHP main .alert{margin:1em 0;padding:4px 14px;background:var(--bg3);border-left:4px solid var(--ac);border-radius:3px}
#wgHP main .alert-title{font-weight:600;margin:.4em 0 .2em}
#wgHP main .alert-tip{border-left-color:var(--ac2)}#wgHP main .alert-important{border-left-color:var(--info)}
#wgHP main .alert-warning{border-left-color:var(--warn)}#wgHP main .alert-caution{border-left-color:var(--err)}
#wgHP main dt{font-weight:600;margin-top:.7em}#wgHP main dd{margin:.2em 0 .2em 1.8em}
#wgHP main .footnotes{margin-top:2em;font-size:.92em;color:var(--tx2)}#wgHP main .footnotes hr{border:0;border-top:1px solid var(--line)}
#wgHP main sup.fnref a,#wgHP main a.fnback{text-decoration:none}
#wgHP main li.task{list-style:none;margin-left:-1.3em}
#wgHP main li.task input{margin-right:.5em;vertical-align:middle}
#wgHP main img{max-width:100%}`;
    document.head.appendChild(st);
    const el=document.createElement('div');
    el.id='wgHP'; el.hidden=true;
    el.innerHTML=`<div class="side" id="hpSide"><div class="empty">Reading...</div></div>
<div class="doc" id="hpDoc"><main id="hpMain"><div class="empty">Pick a document.</div></main></div>`;
    document.body.appendChild(el);
    if(typeof WgSplit==='object') WgSplit.make(el, 'help', [240]);
    el.addEventListener('click', e=>this.click(e));
  },

  async list(want){
    try{ this.docs=await Engine.call('help_docs',{dirs:this.dirs()}); }
    catch(e){ this.docs=[]; toast(String(e.message||e),'err',5000); }
    const first=this.docs.find(d=>d.found);
    const pick=this.docs.find(d=>d.name===want && d.found)||this.docs.find(d=>d.name===this.doc && d.found)||first;
    if(pick) await this.open(pick.name);
    else this.drawSide(null);
  },

  async open(name, anchor){
    try{
      const d=await Engine.call('help_doc',{name, dirs:this.dirs()});
      this.doc=name;
      this._fnrefs={};
      wgSet($('#hpMain'), wgEl('div',{class:'src'},d.path), this.blocks(d.blocks));
      this.drawSide(d);
      const box=$('#hpDoc');
      const at=anchor? document.getElementById(anchor) : null;
      box.scrollTop= at? at.offsetTop-8 : 0;
    }catch(e){ wgSet($('#hpMain'), wgEl('div',{class:'empty'},String(e.message||e))); }
  },

  /* A document is a tree of blocks (`toolscore::docs::blocks_json`, the `help_doc` answer): strings are text, and
     the page makes an element for each kind it knows and for nothing else, so a document cannot carry markup.
     Blocks: h (level, id), p, pre, hr, quote, ul / ol (li with its words `c` and its blocks `n`, `check` on a task
     item, `start` on an ordered list), table (`align` per column). Inline: a string, code, strong, em, del, a
     (href), img (src, alt), br, mark, sup, sub, math (s), fnref (n). More blocks: alert (kind, title),
     dl (terms with their details), footnotes (numbered notes, last). */
  _hrefOk(h){
    // The same rule as the engine's (`safe_href`), kept as a second line: http, https, mailto, a `#`, or a
    // relative path; any other scheme is not a link.
    const low=String(h==null? '' : h).trim().toLowerCase();
    return /^(https?:\/\/|mailto:|#)/.test(low) || !low.split('/')[0].includes(':');
  },
  _fnrefs:{},
  _fnNumber(x){ const k=Math.round(+x); return Number.isFinite(k) && k>=1 && k<=9999? k : null; },
  inl(list){
    if(!Array.isArray(list)) return typeof list==='string'? list : null;
    return list.map(n=>{
      if(typeof n==='string' || Array.isArray(n)) return this.inl(n);
      if(!n || typeof n!=='object') return null;
      const kids=()=>this.inl(n.c);
      switch(n.t){
        case 'code': return wgEl('code',null,String(n.s==null? '' : n.s));
        case 'strong': return wgEl('strong',null,kids());
        case 'em': return wgEl('em',null,kids());
        case 'del': return wgEl('del',null,kids());
        case 'br': return wgEl('br');
        case 'mark': return wgEl('mark',null,kids());
        case 'sup': return wgEl('sup',null,kids());
        case 'sub': return wgEl('sub',null,kids());
        case 'math': return wgEl('span',{class:'math'},String(n.s==null? '' : n.s));
        case 'fnref': {
          // the numbers of the notes: ids made here from a number, never from the document's words
          const k=this._fnNumber(n.n); if(k==null) return null;
          const seen=this._fnrefs[k]=(this._fnrefs[k]||0)+1;
          return wgEl('sup',{class:'fnref'},wgEl('a',{href:'#fn-'+k,id:'fnref-'+k+(seen>1? '-'+seen : '')},String(k)));
        }
        case 'a': return this._hrefOk(n.href)? wgEl('a',{href:String(n.href)},kids()) : kids();
        case 'img': return this._hrefOk(n.src)? wgEl('img',{src:String(n.src),alt:String(n.alt==null? '' : n.alt)}) : String(n.alt==null? '' : n.alt);
        default: return null;
      }
    });
  },
  blocks(list, depth=0){
    return Array.isArray(list)? list.map(b=>this.block(b, depth)) : null;
  },
  block(b, depth=0){
    if(!b || typeof b!=='object' || depth>40) return null;
    switch(b.t){
      case 'h': { const lv=Math.round(+b.level); const tag='h'+((lv>=1 && lv<=6)? lv : 6);
        return wgEl(tag,{id:b.id==null? null : String(b.id)},this.inl(b.c)); }
      case 'p': return wgEl('p',null,this.inl(b.c));
      case 'pre': return wgEl('pre',null,wgEl('code',null,String(b.s==null? '' : b.s)));
      case 'hr': return wgEl('hr');
      case 'quote': return wgEl('blockquote',null,this.blocks(b.c, depth+1));
      case 'ul': case 'ol': {
        const start=Math.round(+b.start);
        const li=it=>{
          const task=typeof it.check==='boolean';
          return wgEl('li',{class:task? 'task' : null},task? wgEl('input',{type:'checkbox',disabled:true,checked:it.check}) : null,this.inl(it.c),this.blocks(it.n, depth+1));
        };
        return wgEl(b.t,{start:b.t==='ol' && Number.isFinite(start) && start>=0 && start!==1? String(start) : null},
          Array.isArray(b.c)? b.c.map(it=> it && it.t==='li'? li(it) : (it && (it.t==='ul' || it.t==='ol')? this.block(it, depth+1) : null)) : null);
      }
      case 'alert': {
        const names={note:'Note',tip:'Tip',important:'Important',warning:'Warning',caution:'Caution'};
        const kind=Object.prototype.hasOwnProperty.call(names,b.kind)? b.kind : 'note';
        return wgEl('div',{class:'alert alert-'+kind},wgEl('p',{class:'alert-title'},typeof b.title==='string' && b.title? b.title : names[kind]),this.blocks(b.c, depth+1));
      }
      case 'dl':
        return wgEl('dl',null,Array.isArray(b.c)? b.c.map(it=> it && typeof it==='object'? [
          Array.isArray(it.term) && it.term.length? wgEl('dt',null,this.inl(it.term)) : null,
          Array.isArray(it.details)? it.details.map(d=>wgEl('dd',null,this.blocks(d, depth+1))) : null] : null) : null);
      case 'footnotes':
        return wgEl('section',{class:'footnotes'},wgEl('hr'),wgEl('ol',null,Array.isArray(b.c)? b.c.map(f=>{
          const k=this._fnNumber(f && f.n); if(k==null) return null;
          return wgEl('li',{id:'fn-'+k,value:k},this.blocks(f.c, depth+1),' ',wgEl('a',{href:'#fnref-'+k,class:'fnback',title:'Back to the text'},'\u21A9'));
        }) : null));
      case 'table': {
        // a column's alignment: only these three words are taken, whatever the tree says
        const al=i=>{ const a=Array.isArray(b.align)? b.align[i] : null; return a==='left' || a==='center' || a==='right'? 'text-align:'+a : null; };
        const cells=(tag,row)=>Array.isArray(row)? row.map((c,i)=>wgEl(tag,{style:al(i)},this.inl(c))) : null;
        return wgEl('table',null,wgEl('thead',null,wgEl('tr',null,cells('th',b.head))),
          wgEl('tbody',null,Array.isArray(b.rows)? b.rows.map(r=>wgEl('tr',null,cells('td',r))) : null));
      }
      default: return null;
    }
  },

  /* The documents, and the open one's contents (`_contents`: levels 2 and 3, when there are three or more). */
  drawSide(d){
    const out=[wgEl('b',null,'Documents')];
    for(const doc of this.docs){
      out.push(doc.found? wgEl('a',{'data-doc':doc.name,class:doc.name===this.doc?'on':''},doc.title)
        : wgEl('div',{class:'missing',title:'Not found beside the program'},doc.title+' (not found)'));
    }
    if(!this.docs.some(x=>x.found)) out.push(wgEl('div',{class:'empty'},'None of the documents was found beside the program. They ship with it; in a checkout they are in the project folder.'));
    const entries=d? d.headings.filter(h=>h[0]===2||h[0]===3) : [];
    if(entries.length>=3){
      out.push(wgEl('b',null,'On this page'));
      for(const [level,text,id] of entries) out.push(wgEl('a',{'data-anchor':id,class:level===3?'sub2':''},text));
    }
    wgSet($('#hpSide'), out);
  },

  /* Links: an anchor scrolls, another document opens here, the web goes to the browser. */
  click(e){
    const a=e.target.closest('a'); if(!a) return;
    if(a.dataset.doc){ e.preventDefault(); this.open(a.dataset.doc); return; }
    if(a.dataset.anchor){ e.preventDefault(); this.scrollTo(a.dataset.anchor); return; }
    const href=a.getAttribute('href'); if(href==null) return;
    e.preventDefault();
    if(href.startsWith('#')){ this.scrollTo(decodeURIComponent(href.slice(1))); return; }
    if(/^(https?:|mailto:)/i.test(href)){
      Engine.call('help_open_link',{url:href}).catch(err=>toast(String(err.message||err),'err',5000));
      return;
    }
    const [file, anchor]=href.split('#');
    const name=file.split(/[\\/]/).pop();
    if(this.docs.some(d=>d.name.toLowerCase()===name.toLowerCase() && d.found)) this.open(this.docs.find(d=>d.name.toLowerCase()===name.toLowerCase()).name, anchor);
    else if(/\.md$/i.test(name)) this.open(name, anchor);
    else toast(`${href} is a file in the project, not one of these documents`,'warn',4000);
  },

  scrollTo(id){
    const at=document.getElementById(id);
    if(at) $('#hpDoc').scrollTop=at.offsetTop-8;
  },
};
