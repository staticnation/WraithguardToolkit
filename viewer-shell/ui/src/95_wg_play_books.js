/* =====================================================================================
   Wraithguard: books, scrolls and the journal in Play (duet plan 07). Using a book in the
   pack, or activating one lying in the world, opens it; the Journal key opens the journal.
   The world holds and the mouse is free while one is open (a `WgMenus.dialog`).

   - The text is read by id when the book opens (`play_book_text`, viewcore playdata.rs), not
     sent with every record. It is the game's simple HTML: BR, P, DIV ALIGN, FONT COLOR / SIZE /
     FACE, B and IMG SRC / WIDTH / HEIGHT. `parse` reads it into a tree of those tags alone and
     `build` makes elements of it with `wgEl`: any other tag is dropped and its text stays text.
     Pictures come from `BookArt\` through the menus' own texture reader.
   - The page layout was not read in the exe: two facing pages for a book and one sheet for a
     scroll, at sizes of Wraithguard's own (`PAGE`, marked on the Fidelity card). The buttons are
     the install's `Tx_menubook_*` art where it has them, the GMST words where it does not.
   - Element names are the game's (cs-ghidra/r46_tables_names.tsv): MenuBook, MenuScroll.
   - Take, in the world: Play's take path (`WgMenus.take`), a theft when the book is owned.
   - A skill book raises its skill by one point the first time it is read in the session.
   - The journal (cs-ghidra/r14.md 4, r52_dialogue.md 3): a script's `Journal` adds the topic's FIRST entry of that index
     in the game's order (`play_journal`), once, with the day it was written (`WgScripts.state.entries`, kept with the
     Play session). Quests raised before entries were kept show their current entry without a date.
   - Its topic and quest lists (element names MenuJournal_*): the topics the player has heard answered, each with who said
     what (`WgScripts.state.heard`), by letter; the quests by their QSTN name (topics of one name are one quest), active
     (not finished: the last entry with QSTF or QSTR decides) or all.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayBooks={
  /** The page sizes, Wraithguard's own (the exe's book layout is unread): a book's page, a scroll's sheet. */
  PAGE:{w:260, h:340, gap:36, scrollW:420, scrollH:460},
  /** The tags the game's book text has, and the attributes each keeps. */
  TAGS:{br:[], p:[], div:['align'], font:['color', 'size', 'face'], b:[], img:['src', 'width', 'height']},
  /** Tags whose text is not shown either (they are no book markup). */
  DROP:new Set(['script', 'style']),
  read:new Set(),       // the books read this session (lower-case ids): a skill book teaches once
  cur:null,             // the open book: {id, r, scroll, o, page, pages}
  _text:new Map(),      // id -> Promise of its text (null where the load order has none)
  _quests:new Map(),    // quest -> Promise of play_journal's answer

  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  word(k, d){ const M=this.M(); return M? M.word(k, d) : d; },

  /* ---- the text --------------------------------------------------------------------------- */

  /** `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&nbsp;` and numbered ones; any other stays as written. Pure. */
  entities(s){
    const named={amp:'&', lt:'<', gt:'>', quot:'"', apos:'\'', nbsp:'\u00a0'};
    return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, n)=>{
      if(n[0]==='#'){ const c=n[1]==='x' || n[1]==='X'? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10); return c>0 && c<0x110000? String.fromCodePoint(c) : m; }
      const v=named[n.toLowerCase()]; return v==null? m : v;
    });
  },
  /** A tag's attributes: the kept ones only, names lower-cased, values unquoted. Pure. */
  attrs(tag, body){
    const keep=this.TAGS[tag]||[], out={}, re=/([a-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
    let m; while((m=re.exec(body))){ const k=m[1].toLowerCase(); if(keep.includes(k) && !(k in out)) out[k]=this.entities(m[2]!=null? m[2] : m[3]!=null? m[3] : m[4]); }
    return out;
  },
  /** The game's book HTML as a tree: each node a string (text) or {tag, attrs, kids}. Only `TAGS` are kept; the rest are
   *  dropped and their text stays text (a script's or a style's goes too). A `<` that opens no tag is text; a tag never
   *  closed ends with the text; a close with no open tag is dropped. BR, P and IMG hold nothing; a DIV closes the one
   *  before it (the game's books open a DIV per paragraph and seldom close one). Pure. */
  parse(src){
    const root={tag:'', kids:[]}, stack=[root], top=()=>stack[stack.length-1];
    const text=t=>{ if(!t) return; const k=top().kids, s=this.entities(t); if(typeof k[k.length-1]==='string') k[k.length-1]+=s; else k.push(s); };
    const s=String(src==null? '' : src); let at=0, drop=null;
    while(at<s.length){
      const lt=s.indexOf('<', at);
      if(lt<0){ if(!drop) text(s.slice(at)); break; }
      const m=/^<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>/i.exec(s.slice(lt));
      if(!m){ if(!drop) text(s.slice(at, lt+1)); at=lt+1; continue; }   // a `<` that opens no tag
      if(!drop) text(s.slice(at, lt));
      at=lt+m[0].length;
      const close=!!m[1], tag=m[2].toLowerCase();
      if(drop){ if(close && tag===drop) drop=null; continue; }
      if(this.DROP.has(tag)){ if(!close && !/\/\s*$/.test(m[3])) drop=tag; continue; }
      if(!(tag in this.TAGS)) continue;
      if(close){
        const i=stack.map(n=>n.tag).lastIndexOf(tag);
        if(i>0) stack.length=i;
        continue;
      }
      const node={tag, attrs:this.attrs(tag, m[3]), kids:[]};
      if(tag==='br' || tag==='p' || tag==='img'){ top().kids.push(node); continue; }
      if(tag==='div'){ const i=stack.map(n=>n.tag).lastIndexOf('div'); if(i>0) stack.length=i; }
      if(stack.length>32) continue;   // nesting that deep is no book's: the text goes on in the tag above
      top().kids.push(node); stack.push(node);
    }
    return root.kids;
  },
  /** A FONT COLOR as a CSS color: six hex digits, with or without `#`; anything else none. */
  color(v){ const m=/^#?([0-9a-f]{6})$/i.exec(String(v||'').trim()); return m? '#'+m[1].toLowerCase() : null; },
  /** A picture's path under BookArt: backslashes, a leading `bookart\` and any `..` taken out. */
  artPath(src){
    const p=String(src||'').replace(/\//g, '\\').split('\\').filter(x=>x && x!=='.' && x!=='..');
    if(p.length && p[0].toLowerCase()==='bookart') p.shift();
    return p.length? 'bookart\\'+p.join('\\') : '';
  },
  /** The tree as elements (made with `wgEl`, so text stays text). */
  build(nodes){
    const out=[];
    for(const n of nodes||[]){
      if(typeof n==='string'){ out.push(n); continue; }
      const a=n.attrs||{}, kids=this.build(n.kids);
      if(n.tag==='br') out.push(wgEl('br'));
      else if(n.tag==='p') out.push(wgEl('div', {class:'bk-p'}));
      else if(n.tag==='b') out.push(wgEl('b', null, kids));
      else if(n.tag==='div'){
        const al=String(a.align||'').toLowerCase();
        out.push(wgEl('div', {class:'bk-div', style:['left', 'center', 'right', 'justify'].includes(al)? 'text-align:'+al : null}, kids));
      }else if(n.tag==='font'){
        // SIZE is kept on the element and not drawn: the game's book font has one size here (its layout is unread).
        const c=this.color(a.color), face=String(a.face||'').trim();
        out.push(wgEl('span', {class:'bk-font'+(/daedric/i.test(face)? ' bk-daedric' : ''), style:c? 'color:'+c : null, 'data-size':a.size||null, 'data-face':face||null}, kids));
      }else if(n.tag==='img') out.push(this.picture(a));
    }
    return out;
  },
  /** An IMG: its size as written (1 to 2048), its picture read from BookArt when it comes. */
  picture(a){
    const size=v=>{ const n=Math.trunc(+v); return n>=1 && n<=2048? n : null; };
    const path=this.artPath(a.src), im=wgEl('img', {class:'bk-img', alt:'', width:size(a.width), height:size(a.height), 'data-art':path||null});
    const M=this.M();
    if(path && M) M.image(path).then(u=>{ if(u) im.src=u; });
    return im;
  },
  /** A book's text from the load order, read once a session. */
  text(id){
    const k=String(id||'').toLowerCase();
    if(!this._text.has(k)) this._text.set(k, (async()=>{
      try{ let r=await Engine.call('play_book_text', {id:k}); if(typeof r==='string') r=JSON.parse(r); return r && typeof r.text==='string'? r.text : null; }
      catch(_){ return null; }
    })());
    return this._text.get(k);
  },

  /* ---- opening ----------------------------------------------------------------------------- */

  /** Whether a record opens here: a book or a scroll. An enchanted scroll that casts once is readied, not read (M: as the
   *  game's inventory does). */
  readable(r){ return !!r && r.t==='BOOK'; },
  castsOnce(r){ const M=this.M(), en=M && r && r.ench? M.rec('ench', r.ench) : null; return !!(en && en.type===0); },
  /** The inventory's click on a book: an enchanted scroll readied as magic, any other read. */
  use(id){
    const M=this.M(), r=M && M.item(id); if(!this.readable(r)) return false;
    if(this.castsOnce(r)){ M.selectMagic('item', id); return true; }
    this.show(id, null);
    return true;
  },
  /** A book lying in the world, activated: it opens with Take. */
  activate(o){
    const M=this.M(), id=String((o && o.id)||'').toLowerCase(), r=M && M.rec('items', id);
    if(!this.readable(r)) return false;
    this.show(id, o);
    return true;
  },
  /** Opens a book (`o` the world's object, or null from the pack). */
  async show(id, o){
    const M=this.M(); if(!M) return false;
    await M.load();
    const k=String(id||'').toLowerCase(), r=M.item(k);
    const src=await this.text(k);
    this.cur={id:k, r, scroll:!!r.scroll, o:o||null, page:0, pages:1, tree:this.parse(this.expand(src||'', true))};
    this.teach(k, r);
    this.draw();
    return true;
  },
  /** A skill book's point (BKDT's skill), once a session: as an ordinary increase (the exe's own path is unread: M). */
  teach(id, r){
    const i=+((r && r.skill)==null? -1 : r.skill);
    if(this.read.has(id)) return false;
    this.read.add(id);
    if(!(i>=0 && i<27) || typeof WgPlayFight!=='object' || !WgPlayFight.skillUse) return false;
    const A=WgPlayFight.player && WgPlayFight.player(); if(!A || !A.pcSkills) return false;
    return WgPlayFight.skillUse(i, Math.max(1, Math.ceil(WgPlayFight.requirement(A, i))));
  },
  nameOf(c){ return c.journal? 'MenuJournal' : c.scroll? 'MenuScroll' : 'MenuBook'; },
  close(){
    const c=this.cur; this.cur=null;
    const M=this.M(); if(M && c) M.undialog(this.nameOf(c));
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
  },
  /** Take, from the world: the book into the pack by Play's take path (a theft when it is owned), and the book closes. */
  async take(){
    const c=this.cur, M=this.M(); if(!c || !c.o || !M) return false;
    this.close();
    return M.take(c.o);
  },
  /** One spread on (+1) or back (-1). */
  turn(d){
    const c=this.cur; if(!c || c.scroll) return false;
    const last=Math.max(0, Math.ceil(c.pages/2)-1), to=Math.max(0, Math.min(last, c.page+d));
    if(to===c.page) return false;
    c.page=to; this.place();
    return true;
  },

  /* ---- the journal ----------------------------------------------------------------------------- */

  S(){ return typeof WgScripts==='object' && WgScripts.state? WgScripts : null; },
  /** A quest's entries in the game's order (`play_journal`), read once: {name, entries:[{info, index, text, name, finished,
   *  restart}]}, or null. */
  quest(q){
    const k=String(q||'').toLowerCase();
    if(!this._quests.has(k)) this._quests.set(k, (async()=>{
      try{ let r=await Engine.call('play_journal', {quest:k}); if(typeof r==='string') r=JSON.parse(r); return r && Array.isArray(r.entries)? r : null; }
      catch(_){ return null; }
    })());
    return this._quests.get(k);
  },
  /** The entry the game takes for an index: the first in the topic's order with it (r14 4). */
  pick(J, index){ return J && J.entries.find(e=>e.index===index) || null; },
  /** The text with its macros filled (95_wg_play_talk.js `fill`): for the one speaking while a conversation is up, else for
   *  the player, as a book's are. */
  expand(text, book){ const T=typeof WgTalk==='object' && WgTalk.fill? WgTalk : null; return T? T.fill(text, !book && T.open && !T._msg? T.who : null) : String(text); },
  /** The days passed (the `DaysPassed` global), for the entry's date. */
  passed(S){ const g=S.state.globals && S.state.globals.get && S.state.globals.get('dayspassed'); return Math.trunc(+((g && typeof g==='object')? g.v : g)||0); },
  /** A script's `Journal <quest> <index>` (73_wg_scripts.js): the entry the game takes, logged once with today's date. Null
   *  when the topic has none of that index (nothing is logged; the index is still raised: r14 4) or it is logged already. */
  async entry(quest, index){
    const S=this.S(); if(!S) return null;
    const st=S.state, q=String(quest||'').toLowerCase(), when={day:st.day, month:st.month, year:st.year, passed:this.passed(S)};
    const e=this.pick(await this.quest(q), index|0);
    if(!e || e.text==null) return null;
    const list=st.entries||(st.entries=[]);
    if(list.some(x=>x.topic===q && x.info===e.info)) return null;
    const rec=Object.assign({topic:q, info:e.info}, when, {text:this.expand(e.text), finished:!!e.finished, restart:!!e.restart});
    list.push(rec);
    if(this.cur && this.cur.journal) this.draw();
    return rec;
  },
  /** The date line over an entry: the day, the month's GMST name and the days passed (as the rest menu writes it). */
  dateOf(e){
    const m=typeof WgPlayRest==='object' && WgPlayRest.MONTHS? WgPlayRest.MONTHS[(+e.month||0)%12] : '';
    return (+e.day||1)+' '+this.word('sMonth'+m, m)+' ('+this.word('sDay', 'Day')+' '+(+e.passed||0)+')';
  },
  /** The quests raised before entries were kept (a save's, an older session's): their current entry, with no date. */
  async undated(){
    const S=this.S(); if(!S) return [];
    const logged=new Set((S.state.entries||[]).map(e=>e.topic)), out=[];
    for(const [q, i] of S.state.journal||[]){
      if(!(i>0) || logged.has(q)) continue;
      const e=this.pick(await this.quest(q), i|0);
      if(e && e.text) out.push({topic:q, info:e.info, text:this.expand(e.text), finished:!!e.finished, restart:!!e.restart});
    }
    return out;
  },
  /** Every entry: the undated ones first, then by the day they were written. */
  entries(){ const c=this.cur, S=this.S(); return ((c && c.undated)||[]).concat((S && S.state.entries)||[]); },
  /** The journal's pages: every entry, or one quest's (all its topics of one name), or one topic's answers. */
  pages(){
    const c=this.cur, v=(c && c.view)||{};
    if(v.topic) return this.topicPages(v.topic);
    let list=this.entries();
    if(v.quest){ const qs=new Set(this.questOf(v.quest)); list=list.filter(e=>qs.has(e.topic)); }
    if(!list.length) return [];
    let last=null;
    return list.map(e=>{
      const date=e.day==null? null : this.dateOf(e), head=date && date!==last? wgEl('div', {class:'bk-date'}, date) : null;
      if(date) last=date;
      return wgEl('div', {class:'bk-entry', 'data-q':e.topic}, head, wgEl('div', {class:'bk-etext'}, wgLines(e.text)));
    });
  },
  /** Opens the journal at its last spread. */
  async journal(){
    const M=this.M(); if(!M) return false;
    this.cur={journal:true, page:0, pages:1, undated:[], view:{}, list:null, active:true, names:new Map()};
    const c=this.cur;
    c.undated=await this.undated();
    await this.names(c);
    if(this.cur!==c) return false;
    this.draw();
    this.turn(1e6);
    return true;
  },

  /* ---- the journal's topics and quests ----------------------------------------------------------------- */

  /** A topic's answer, said in the dialogue window (95_wg_play_talk.js `say`): kept with who said it, once each. */
  heard(topic, who, text){
    const S=this.S(), t=String(topic||'').trim(), s=String(text||'').trim(); if(!S || !t || !s) return null;
    const list=S.state.heard||(S.state.heard=[]), k=t.toLowerCase();
    if(list.some(h=>h.topic.toLowerCase()===k && h.text===s && h.who===(who||''))) return null;
    const rec={topic:t, who:String(who||''), text:s};
    list.push(rec);
    return rec;
  },
  /** The topics heard, sorted by name with case ignored (the dialogue window's own order), and the letters they begin with. */
  topics(){
    const S=this.S(), seen=new Map();
    for(const h of (S && S.state.heard)||[]){ const k=h.topic.toLowerCase(); if(!seen.has(k)) seen.set(k, h.topic); }
    const T=typeof WgTalk==='object' && WgTalk.listed? WgTalk : null, names=[...seen.values()];
    return T? T.listed(names, true) : names.sort((a, b)=>a.localeCompare(b, 'en', {sensitivity:'base'}));
  },
  letterOf(name){ const c=String(name).normalize('NFD')[0]||''; return /[a-z]/i.test(c)? c.toUpperCase() : '#'; },
  /** One topic's pages: its name, then each answer under who said it. */
  topicPages(topic){
    const S=this.S(), k=String(topic).toLowerCase(), list=((S && S.state.heard)||[]).filter(h=>h.topic.toLowerCase()===k);
    return [wgEl('div', {class:'bk-date', 'data-el':'MenuJournal_focus'}, topic)].concat(list.map(h=>
      wgEl('div', {class:'bk-entry'}, h.who? wgEl('b', null, h.who+': ') : null, wgLines(h.text))));
  },
  /** The quests' names (QSTN, r14 4), read for every quest with an entry. */
  async names(c){
    const qs=new Set(this.entries().map(e=>e.topic));
    for(const q of qs){ const J=await this.quest(q); c.names.set(q, (J && J.name) || q); }
  },
  /** The quests as the journal lists them: one row a name (topics of the same name, case ignored, are one quest), whether it
   *  is finished (the latest of its entries with QSTF or QSTR decides), and its topics. */
  quests(){
    const c=this.cur, by=new Map();
    for(const e of this.entries()){
      const name=(c && c.names.get(e.topic)) || e.topic, k=name.toLowerCase();
      const q=by.get(k)||(by.set(k, {name, topics:new Set(), finished:false}), by.get(k));
      q.topics.add(e.topic);
      if(e.finished) q.finished=true; else if(e.restart) q.finished=false;
    }
    return [...by.values()].sort((a, b)=>a.name.localeCompare(b.name, 'en', {sensitivity:'base'}));
  },
  questOf(name){ const q=this.quests().find(x=>x.name.toLowerCase()===String(name).toLowerCase()); return q? [...q.topics] : []; },
  /** The bookmark: Topics, Quests (Active / All) and Cancel; the list it opens beside the pages. */
  bookmark(){
    const c=this.cur, W=(k, d)=>this.word(k, d);
    const b=(el, art, word, f)=>{ const x=this.button(el, art, word); x.onclick=f; return x; };
    const row=wgEl('div', {class:'gm-row bk-marks', 'data-el':'MenuJournal_bookmark_layout'},
      b('MenuJournal_button_bookmark_topics', 'topics', W('sTopics', 'Topics'), ()=>this.show_list('topics')),
      b('MenuJournal_button_bookmark_quests', 'quests', W('sQuests', 'Quests'), ()=>this.show_list('quests')),
      c.view.topic || c.view.quest? b('MenuJournal_button_bookmark_cancel', 'cancel', W('sCancel', 'Cancel'), ()=>{ c.view={}; c.list=null; c.page=0; this.draw(); this.turn(1e6); }) : null);
    if(!c.list) return row;
    let items;
    if(c.list==='topics'){
      const names=this.topics(), letters=[...new Set(names.map(n=>this.letterOf(n)))];
      items=[wgEl('div', {class:'bk-letters', 'data-el':'MenuJournal_topics_index_1'}, letters.map(l=>{
        const a=wgEl('a', {'data-letter':l}, l); a.onclick=()=>{ const t=c.el && c.el.querySelector('[data-first="'+l+'"]'); if(t) t.scrollIntoView({block:'nearest'}); }; return a; })),
      wgEl('div', {class:'bk-list gm-sb', 'data-el':'MenuJournal_topics_list'}, names.map((n, i)=>{
        const l=this.letterOf(n), first=i===0 || this.letterOf(names[i-1])!==l;
        const a=wgEl('a', {'data-topic':n, 'data-first':first? l : null}, n); a.onclick=()=>this.open_view({topic:n}); return a; }))];
    }else{
      const all=this.quests(), shown=c.active? all.filter(q=>!q.finished) : all;
      items=[wgEl('div', {class:'gm-row'},
        b('MenuJournal_button_bookmark_quests_active', 'quests_active', W('sQuestsActive', 'Active'), ()=>{ c.active=true; this.draw(); }),
        b('MenuJournal_button_bookmark_quests_all', 'quests_all', W('sQuestsAll', 'All'), ()=>{ c.active=false; this.draw(); })),
      wgEl('div', {class:'bk-list gm-sb', 'data-el':'MenuJournal_topics_list'}, shown.map(q=>{
        const a=wgEl('a', {'data-quest':q.name, class:q.finished? 'done' : null}, q.name); a.onclick=()=>this.open_view({quest:q.name}); return a; }))];
    }
    return wgEl('div', {class:'bk-side', 'data-el':'MenuJournal_bookmark'}, row, items);
  },
  show_list(kind){ const c=this.cur; if(!c || !c.journal) return; c.list=c.list===kind? null : kind; this.draw(); },
  /** One topic's or one quest's pages, from its first spread. */
  open_view(v){ const c=this.cur; if(!c || !c.journal) return; c.view=v; c.list=null; c.page=0; this.draw(); },
  /** The Journal key: the journal opens, or closes when it is up. Not over another window, a conversation or Menu Mode's
   *  own dialogs. */
  journalKey(){
    if(this.cur && this.cur.journal){ this.close(); return true; }
    const M=this.M(); if(!M || !(WgPlay.session && WgPlay.session.started)) return false;
    if(this.cur || M._dlg.length || (typeof WgTalk==='object' && WgTalk.open) || (typeof WgChargen==='object' && WgChargen.menu)) return false;
    this.journal();
    return true;
  },

  /* ---- the window --------------------------------------------------------------------------- */

  /** A button in the install's `Tx_menubook_<art>_idle / _over / _pressed`, its GMST word where the install has none. */
  button(el, art, word){
    const b=wgEl('button', {'data-el':el, class:'bk-btn', 'aria-label':word}, word);
    if(typeof WgLook==='object') Promise.all(['idle', 'over', 'pressed'].map(s=>WgLook.pic('tx_menubook_'+art+'_'+s))).then(l=>{
      if(!l[0]) return;
      b.classList.add('art');
      const u=p=>p? 'url("'+p.url+'")' : 'none';
      b.style.cssText='width:'+l[0].w+'px;height:'+l[0].h+'px;--bk-idle:'+u(l[0])+';--bk-over:'+u(l[1]||l[0])+';--bk-pressed:'+u(l[2]||l[1]||l[0]);
    }).catch(()=>{});
    return b;
  },
  draw(){
    const c=this.cur, M=this.M(); if(!c || !M) return null;
    this.styles();
    const P=this.PAGE, name=this.nameOf(c);
    for(const n of ['MenuBook', 'MenuScroll', 'MenuJournal']) if(n!==name) M.undialog(n);
    const close=this.button(c.scroll? 'MenuScroll_Close' : 'MenuBook_button_close', 'close', this.word('sClose', 'Close'));
    close.onclick=()=>this.close();
    const take=c.o? this.button(c.scroll? 'MenuBook_PickupButton' : 'MenuBook_button_take', 'take', this.word('sTake', 'Take')) : null;
    if(take) take.onclick=()=>this.take();
    const flow=wgEl('div', {class:'bk-flow', 'data-el':c.journal? 'MenuJournal_text' : c.scroll? 'MenuScroll_text' : 'MenuBook_hypertext'}, c.journal? this.pages() : this.build(c.tree));
    let win;
    if(c.scroll){
      flow.style.cssText='width:'+P.scrollW+'px;height:'+P.scrollH+'px';
      win=wgEl('div', {class:'wg-win fix wg-book scroll', 'data-el':'MenuScroll', role:'dialog', 'aria-label':c.r.n||c.id},
        flow, wgEl('div', {class:'gm-end bk-bar'}, take, close));
    }else{
      flow.style.cssText='width:'+(2*P.w+P.gap)+'px;height:'+P.h+'px;column-width:'+P.w+'px;column-gap:'+P.gap+'px';
      const prev=this.button('MenuBook_button_prev', 'prev', this.word('sPrev', 'Prev')), next=this.button('MenuBook_button_next', 'next', this.word('sNext', 'Next'));
      prev.onclick=()=>this.turn(-1); next.onclick=()=>this.turn(1);
      win=wgEl('div', {class:'wg-win fix wg-book'+(c.journal? ' journal' : ''), 'data-el':name, role:'dialog', 'aria-label':c.journal? this.word('sJournal', 'Journal') : c.r.n||c.id},
        c.journal? this.bookmark() : null,
        wgEl('div', {class:'bk-pages'}, flow),
        wgEl('div', {class:'gm-row bk-bar'},
          wgEl('div', {'data-el':'MenuBook_buttons_left', class:'gm-row'}, prev, wgEl('span', {'data-el':'MenuBook_page_number_1', class:'bk-n'})),
          wgEl('div', {'data-el':'MenuBook_buttons_right', class:'gm-row'}, wgEl('span', {'data-el':'MenuBook_page_number_2', class:'bk-n'}), take, close, next)));
    }
    M.dialog(name, '', null, '', win);
    c.el=win;
    if(!c.scroll) this.place();
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    return win;
  },
  /** The spread shown: the flow's columns are the pages; its page numbers and the turning buttons follow. */
  place(){
    const c=this.cur; if(!c || c.scroll || !c.el) return;
    const P=this.PAGE, flow=c.el.querySelector('.bk-flow');
    const pages=flow && flow.scrollWidth>0? Math.max(1, Math.round((flow.scrollWidth+P.gap)/(P.w+P.gap))) : c.pages;
    c.pages=Math.max(1, pages);
    c.page=Math.max(0, Math.min(c.page, Math.ceil(c.pages/2)-1));
    if(flow) flow.scrollLeft=c.page*2*(P.w+P.gap);
    const n1=c.el.querySelector('[data-el="MenuBook_page_number_1"]'), n2=c.el.querySelector('[data-el="MenuBook_page_number_2"]');
    if(n1) n1.textContent=String(2*c.page+1);
    if(n2) n2.textContent=2*c.page+2<=c.pages? String(2*c.page+2) : '';
    const prev=c.el.querySelector('[data-el="MenuBook_button_prev"]'), next=c.el.querySelector('[data-el="MenuBook_button_next"]');
    if(prev) prev.hidden=c.page<=0;
    if(next) next.hidden=2*c.page+2>=c.pages;
  },
  /** Esc closes a book, a scroll or the journal; the arrows turn the pages; the Journal key opens and closes the journal. */
  key(e){
    if(!(typeof WgPlay==='object' && WgPlay.on)) return;
    const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable)) return;
    if(!e.repeat && WgPlay.actionsFor && WgPlay.actionsFor(e.code).includes('journal') && this.journalKey()){ e.preventDefault(); e.stopPropagation(); return; }
    const c=this.cur; if(!c) return;
    if(e.code==='Escape'){ e.preventDefault(); e.stopPropagation(); this.close(); }
    else if(!c.scroll && (e.code==='ArrowRight' || e.code==='ArrowLeft')){ e.preventDefault(); this.turn(e.code==='ArrowRight'? 1 : -1); }
  },
  /** A new game: nothing open, nothing read. */
  forget(){ if(this.cur) this.close(); this.read.clear(); },
  /** Another install or load order: the texts are read again. */
  reread(){ this._text.clear(); this._quests.clear(); },

  styles(){
    if(typeof document!=='object' || document.getElementById('wgBookCss')) return;
    const st=document.createElement('style'); st.id='wgBookCss';
    st.textContent=`
.wg-book{background:#e8dcbc;color:#1c140a;padding:18px 22px 10px;max-width:96vw;max-height:90vh;box-sizing:border-box}
.wg-book .bk-pages{overflow:hidden}
.wg-book .bk-flow{column-fill:auto;overflow:hidden;line-height:1.3;white-space:normal;overflow-wrap:break-word}
.wg-book.scroll .bk-flow{overflow:hidden auto}
.wg-book .bk-p{height:.7em}
.wg-book .bk-img{max-width:100%;height:auto;break-inside:avoid}
.wg-book .bk-daedric{font-style:italic}
.wg-book .bk-entry{margin-bottom:.8em}
.wg-book .bk-date{font-weight:bold;margin-bottom:.2em}
.wg-book .bk-marks{justify-content:flex-start;margin-bottom:6px}
.wg-book .bk-side{margin-bottom:6px}
.wg-book .bk-letters{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}
.wg-book .bk-list{max-height:140px;overflow:hidden auto;display:flex;flex-direction:column}
.wg-book .bk-list a,.wg-book .bk-letters a{cursor:pointer;color:var(--gm-link,#3a2f8f)}
.wg-book .bk-list a.done{opacity:.6}
.wg-book .bk-bar{margin-top:8px;gap:8px}
.wg-book .bk-n{min-width:2em;text-align:center}
.wg-book .bk-btn.art{border:0;background:var(--bk-idle) center/100% 100% no-repeat;font-size:0;padding:0;min-height:0}
.wg-book .bk-btn.art:hover{background-image:var(--bk-over)}
.wg-book .bk-btn.art:active{background-image:var(--bk-pressed)}`;
    document.head.appendChild(st);
  },

  FIDELITY:['Books and scrolls: the text is the game\'s simple HTML (BR, P, DIV, FONT, B, IMG) in the install\'s font and BookArt pictures. The game draws the book as a 3D model whose page layout was not read: Play shows two facing pages of 260 x 340 pixels, a scroll as one 420 x 460 sheet, its own sizes, and FONT SIZE and the Daedric face are not drawn. A skill book counts its point as an ordinary skill increase.',
    'Journal: the entries a script\'s Journal adds, as the game picks them (r14), with the day they were written, on the book\'s pages. Quests raised before Play kept entries (a save\'s) show their current entry without a date. Entries are text without their links, and the journal\'s page layout is the book\'s. Its topic list holds the answers heard in Play\'s dialogue window (a save\'s are not read), and the bookmark\'s place is Wraithguard\'s own.'],
};
if(typeof WgPlay==='object' && WgPlay.FIDELITY) WgPlay.FIDELITY.push(...WgPlayBooks.FIDELITY);
if(typeof window==='object' && window.addEventListener) window.addEventListener('keydown', e=>WgPlayBooks.key(e), true);
