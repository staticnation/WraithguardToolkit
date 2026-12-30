/* =====================================================================================
   Wraithguard: the look of Play's windows (PLAY_PLAN.md P4; the game's numbers in
   cs-ghidra/archive/r58_menus.md), shared by the menus, the dialogue window, the services, rest and
   character creation.

   - Everything is read from the user's install at run time and nothing is shipped: the thick,
     thin and button frames, the title row's block, the scroll bar's arrows and handle, the fill
     bar, the divider, the item tiles, and the font Morrowind.ini names as `Font 0`.
   - The font is the game's own bitmap font, its letters traced into outlines and loaded as a
     font of the page, so every text, field and button has it, wraps and is read aloud as text.
   - What an install lacks keeps the plain look: `<html data-gm="...">` lists what was read
     (thick thin button head scroll bar divider tile font), and each rule asks for its part.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgLook={
  FONT:'WG Game Font',
  _ready:null, _pics:new Map(),

  /** The colors a menu uses that Play's own table lacks (the stock [FontColor] values). */
  COLORS:{active:[96,112,202], active_over:[159,169,223], active_pressed:[223,226,244], disabled:[179,168,135], disabled_over:[223,201,159],
    disabled_pressed:[243,237,221], normal_pressed:[243,237,221], link:[112,126,207], link_over:[143,155,218], answer:[150,50,30], answer_over:[223,201,159],
    positive:[223,201,159], negative:[200,60,30], count:[223,201,159]},
  colors(){ return Object.assign({}, this.COLORS, typeof WgPlay==='object' && WgPlay.colors? WgPlay.colors() : {}); },
  /** The colors as `--gm-<name>` on the page. `color_background` at the menus' alpha (95_wg_play_options.js `menuAlpha`, 0.8 at
   *  first): every window's back takes it at once, as the Preferences slider sets it (0x602030). */
  paint(){
    const root=document.documentElement, O=typeof WgPlayOptions==='object' && WgPlayOptions.menuAlpha? WgPlayOptions : null;
    for(const [k, c] of Object.entries(this.colors())) if(Array.isArray(c)){
      const a=k==='background' && O? O.menuAlpha() : 1;
      root.style.setProperty('--gm-'+k.replace(/_/g, '-'), a<1? 'rgba('+c.join(',')+','+a+')' : 'rgb('+c.join(',')+')');
    }
  },

  /** Reads the install's parts once and dresses the page; `forget()` for another install. */
  prepare(){
    if(typeof document!=='object') return Promise.resolve([]);
    this.styles(); this.paint();
    if(!this._ready) this._ready=this.read().catch(()=>[]);
    return this._ready;
  },
  forget(){
    this._ready=null; this._pics.clear();
    if(typeof document==='object') delete document.documentElement.dataset.gm;
  },
  async read(){
    const root=document.documentElement, got=[];
    const set=(part, vars)=>{ for(const [k, v] of Object.entries(vars)) root.style.setProperty('--gm-'+k, v); got.push(part); root.dataset.gm=got.join(' '); };
    const url=p=>'url("'+p.url+'")';
    // The scroll bar's pictures stand in the top left 20 of their 32 pixels.
    const cut=p=>{ const n=Math.round(p.w*20/32), cv=document.createElement('canvas'); cv.width=cv.height=n; const g=cv.getContext('2d'); if(!g) return url(p); g.drawImage(p.img, 0, 0); return 'url("'+cv.toDataURL()+'")'; };
    const frame=(part, name, b)=>this.frame(name, b).then(f=>{ if(f) set(part, {[part]:'url("'+f+'")'}); });
    const pics=(part, names, vars)=>Promise.all(names.map(n=>this.pic(n))).then(l=>{ if(l.every(Boolean)) set(part, vars(l)); });
    await Promise.all([
      frame('thick', 'menu_thick_border', 4), frame('thin', 'menu_thin_border', 2), frame('button', 'menu_button_frame', 4),
      Promise.all([this.frame('menu_head_block', 2), this.pic('menu_head_block_middle')]).then(([f, m])=>{ if(f && m) set('head', {head:'url("'+f+'")', 'head-mid':url(m)}); }),
      pics('scroll', ['menu_scroll_up', 'menu_scroll_down', 'menu_scroll_left', 'menu_scroll_right', 'menu_scroll_elevator'],
        l=>({up:cut(l[0]), down:cut(l[1]), left:cut(l[2]), right:cut(l[3]), knob:cut(l[4]), arrows:'block'})),
      pics('bar', ['menu_bar_gray'], l=>({bar:url(l[0])})),
      pics('divider', ['menu_divider'], l=>({divider:url(l[0])})),
      pics('tile', ['menu_icon_equip', 'menu_icon_magic', 'menu_icon_magic_equip'], l=>({'tile-equip':url(l[0]), 'tile-magic':url(l[1]), 'tile-both':url(l[2])})),
      this.font().then(px=>{ if(px) set('font', {'font-size':px+'px'}); }),
    ].map(p=>p.catch(()=>{})));
    return got;
  },

  /* ---- pictures ------------------------------------------------------------------------- */

  /** `Textures\<name>` as {url, w, h}, or null. The engine takes a .dds for a .tga or .bmp first, as the game does. */
  pic(name){
    if(this._pics.has(name)) return this._pics.get(name);
    const p=(async()=>{
      for(const ext of ['.tga', '.bmp']){
        const u=typeof WgMenus==='object'? await WgMenus.image('textures/'+name+ext) : null;
        if(!u) continue;
        const i=await this.img(u); if(i) return {url:u, w:i.width, h:i.height, img:i};
      }
      return null;
    })();
    this._pics.set(name, p);
    return p;
  },
  img(u){ return typeof Image!=='function'? Promise.resolve(null) : new Promise(ok=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ok(null); i.src=u; }); },
  /** A frame's eight pieces put together as one border image with borders of `b`, its sides at their own length so that
   *  they repeat as the game's do. Null when a piece is missing. */
  async frame(name, b){
    const l=await Promise.all(['top_left_corner', 'top', 'top_right_corner', 'left', 'right', 'bottom_left_corner', 'bottom', 'bottom_right_corner'].map(n=>this.pic(name+'_'+n)));
    if(!l.every(Boolean)) return null;
    const [tl, t, tr, le, r, bl, bo, br]=l, w=t.w, h=le.h, cv=document.createElement('canvas');
    cv.width=w+2*b; cv.height=h+2*b;
    const g=cv.getContext('2d'); if(!g) return null;
    const put=(p, x, y, pw, ph)=>g.drawImage(p.img, 0, 0, p.w, p.h, x, y, pw, ph);
    put(tl, 0, 0, b, b); put(t, b, 0, w, b); put(tr, b+w, 0, b, b);
    put(le, 0, b, b, h); put(r, b+w, b, b, h);
    put(bl, 0, b+h, b, b); put(bo, b, b+h, w, b); put(br, b+w, b+h, b, b);
    return cv.toDataURL();
  },

  /* ---- the font (cs-ghidra/archive/r58_menus.md 1.4) -------------------------------------------- */

  /** A `.fnt`: {size (the line height), page, glyphs}. The line height, the page count, the page names, then 256 glyphs of
   *  14 floats: one not used, the four corners' uvs, width, height, kerning before and after, ascent. */
  parseFnt(buf){
    if(!buf || buf.byteLength<296+256*56) return null;
    const v=new DataView(buf instanceof ArrayBuffer? buf : buf.buffer, buf.byteOffset||0, buf.byteLength);
    let page=''; for(let i=12; i<296; i++){ const c=v.getUint8(i); if(!c) break; page+=String.fromCharCode(c); }
    const glyphs=[];
    for(let i=0; i<256; i++){
      const f=j=>v.getFloat32(296+i*56+j*4, true);
      glyphs.push({u:f(1), v:f(2), u2:f(3), v2:f(6), width:f(9), height:f(10), before:f(11), kerning:f(12), ascent:f(13)});
    }
    return {size:v.getFloat32(0, true), page, glyphs};
  },
  /** A `.tex`: {w, h, a} with the alpha alone; null when it is no such file. */
  parseTex(t){
    if(!t || t.byteLength<8) return null;
    const d=new DataView(t instanceof ArrayBuffer? t : t.buffer, t.byteOffset||0, t.byteLength), w=d.getInt32(0, true), h=d.getInt32(4, true);
    if(!(w>0 && h>0 && w<=4096 && h<=4096) || d.byteLength<8+w*h*4) return null;
    const a=new Uint8Array(w*h); for(let i=0; i<a.length; i++) a[i]=d.getUint8(8+i*4+3);
    return {w, h, a};
  },
  /** Where the glyphs of 128 and up stand: the game turns Windows-1252 into the DOS page 437 (its table at 0x775abc). */
  HIGH:'\u00c7\u00fc\u00e9\u00e2\u00e4\u00e0\u00e5\u00e7\u00ea\u00eb\u00e8\u00ef\u00ee\u00ec\u00c4\u00c5\u00c9\u00e6\u00c6\u00f4\u00f6\u00f2\u00fb\u00f9\u00ff\u00d6\u00dc\u00a2\u00a3\u00a5\u20a7\u0192\u00e1\u00ed\u00f3\u00fa\u00f1\u00d1',
  /** The glyph a character takes, or -1: itself, its place in the page, else its plain letter, as the game's table has it. */
  glyphOf(ch){
    const c=ch.codePointAt(0); if(c<128) return c;
    if(c===0xdf) return 225;
    const i=this.HIGH.indexOf(ch); if(i>=0) return 128+i;
    const same={'\u2018':96, '\u2019':39, '\u201c':34, '\u201d':34, '\u2013':45, '\u2014':45, '\u00a0':32, '\u2026':46}[ch]; if(same) return same;
    const plain=ch.normalize('NFD')[0]; return plain!==ch && plain.charCodeAt(0)<128? plain.charCodeAt(0) : -1;
  },
  /** The outlines of one glyph's picture: closed loops of [x, y] in pixels from its top left, where the alpha crosses
   *  `level`, clockwise around what is filled. Pure. */
  trace(tex, x0, y0, w, h, level){
    const at=(x, y)=>x<0 || y<0 || x>=w || y>=h || x0+x>=tex.w || y0+y>=tex.h? 0 : tex.a[(y0+y)*tex.w+x0+x];
    const next=new Map(), key=(x, y)=>Math.round(x*4096)*1e7+Math.round(y*4096);
    const cut=(a, b)=>(level-a)/(b-a);
    for(let y=-1; y<h; y++) for(let x=-1; x<w; x++){
      // The four samples of a cell, at pixel centers: top left, top right, bottom right, bottom left.
      const a=at(x, y), b=at(x+1, y), c=at(x+1, y+1), d=at(x, y+1);
      const m=(a>=level? 8 : 0)|(b>=level? 4 : 0)|(c>=level? 2 : 0)|(d>=level? 1 : 0); if(!m || m===15) continue;
      const cx=x+0.5, cy=y+0.5;
      const T=()=>[cx+cut(a, b), cy], R=()=>[cx+1, cy+cut(b, c)], B=()=>[cx+cut(d, c), cy+1], L=()=>[cx, cy+cut(a, d)];
      const go=(p, q)=>{ const k=key(p[0], p[1]); (next.get(k)||next.set(k, []).get(k)).push([p, q]); };
      switch(m){
        case 1: go(B(), L()); break; case 2: go(R(), B()); break; case 3: go(R(), L()); break; case 4: go(T(), R()); break;
        case 5: go(T(), R()); go(B(), L()); break; case 6: go(T(), B()); break; case 7: go(T(), L()); break; case 8: go(L(), T()); break;
        case 9: go(B(), T()); break; case 10: go(L(), T()); go(R(), B()); break; case 11: go(R(), T()); break; case 12: go(L(), R()); break;
        case 13: go(B(), R()); break; case 14: go(L(), B()); break;
      }
    }
    const loops=[];
    while(next.size){
      const first=next.keys().next().value, loop=[]; let k=first;
      for(;;){
        const l=next.get(k); if(!l) break;
        const [p, q]=l.pop(); if(!l.length) next.delete(k);
        loop.push(p); k=key(q[0], q[1]); if(k===first) break;
      }
      if(loop.length>2) loops.push(loop.reverse());
    }
    return loops;
  },
  /** A glyph's outlines in the font's own pixels. Its picture is where its uvs say: a page of a finer font (a mod's) has
   *  more pixels to a glyph than the glyph's width and height, which are its size on the screen. Pure. */
  glyphLoops(tex, g){
    const x0=Math.round(g.u*tex.w), y0=Math.round(g.v*tex.h);
    const w=g.u2>g.u? Math.round((g.u2-g.u)*tex.w) : Math.round(g.width), h=g.v2>g.v? Math.round((g.v2-g.v)*tex.h) : Math.round(g.height);
    if(!(w>0 && h>0)) return [];
    const sx=g.width/w, sy=g.height/h, loops=this.trace(tex, x0, y0, w, h, this.LEVEL);
    return sx===1 && sy===1? loops : loops.map(l=>l.map(([x, y])=>[x*sx, y*sy]));
  },
  LEVEL:72,             // the alpha an outline follows: low enough to keep the stock font's thin strokes whole
  /** A TrueType font of a `.fnt` and its page: 64 units a pixel, the line height the em, so CSS at the line height's
   *  pixels is the game's own size. Pure: an ArrayBuffer. */
  build(fnt, tex, family){
    const U=64, em=Math.round(fnt.size*U), chars=[];
    const seen=c=>{ const i=this.glyphOf(c); if(i<0) return; const g=fnt.glyphs[i]; if(g && (g.width>0 || i===32)) chars.push([c.codePointAt(0), g]); };
    for(let c=32; c<127; c++) seen(String.fromCharCode(c));
    for(let c=0xa0; c<0x180; c++) seen(String.fromCharCode(c));
    for(const c of '\u2013\u2014\u2018\u2019\u201c\u201d\u2026') seen(c);
    chars.sort((a, b)=>a[0]-b[0]);
    if(chars.length<60) return null;
    const bytes=(n, f)=>{ const b=new ArrayBuffer(n), d=new DataView(b); f(d); return b; };
    const glyf=[], loca=[0], adv=[], lsb=[]; let at=0, most=0, loopsMost=0, pointsMost=0, xMin=0, yMin=0, xMax=0, yMax=0;
    const add=(g)=>{
      const loops=g && g.width>0 && g.height>0? this.glyphLoops(tex, g)
        .map(l=>l.map(([x, y])=>[Math.round((x+g.before)*U), Math.round((g.ascent-y)*U)]).filter((p, i, a)=>{ const q=a[(i+1)%a.length]; return p[0]!==q[0] || p[1]!==q[1]; })).filter(l=>l.length>2) : [];
      const pts=loops.flat(); let n=0, box=[0, 0, 0, 0];
      if(pts.length){
        const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]); box=[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        n=10+2*loops.length+2+pts.length*5; const size=(n+3)&~3;
        glyf.push(bytes(size, d=>{
          d.setInt16(0, loops.length); box.forEach((v, i)=>d.setInt16(2+2*i, v));
          let o=10, end=-1; for(const l of loops){ end+=l.length; d.setUint16(o, end); o+=2; }
          d.setUint16(o, 0); o+=2;
          for(let i=0; i<pts.length; i++) d.setUint8(o+i, 1);
          o+=pts.length;
          for(const k of [0, 1]){ let was=0; for(const p of pts){ d.setInt16(o, p[k]-was); was=p[k]; o+=2; } }
        }));
        at+=size;
        loopsMost=Math.max(loopsMost, loops.length); pointsMost=Math.max(pointsMost, pts.length);
        xMin=Math.min(xMin, box[0]); yMin=Math.min(yMin, box[1]); xMax=Math.max(xMax, box[2]); yMax=Math.max(yMax, box[3]);
      }
      loca.push(at); const w=g? Math.max(0, Math.round((g.before+g.width+g.kerning)*U)) : em>>1; adv.push(w); lsb.push(box[0]); most=Math.max(most, w);
    };
    add(null); for(const [, g] of chars) add(g);
    const N=adv.length, ascent=em, over=Math.max(1, ...chars.map(([, g])=>fnt.size-g.ascent+g.height))-fnt.size, descent=Math.round(over*U);
    const names=[[1, family], [2, 'Regular'], [3, family], [4, family], [5, 'Version 1.0'], [6, family.replace(/\W/g, '')]];
    const tables={
      'OS/2':bytes(96, d=>{ d.setUint16(0, 4); d.setInt16(2, Math.round(adv.reduce((a, b)=>a+b, 0)/N)); d.setUint16(4, 400); d.setUint16(6, 5);
        d.setInt16(10, em>>1); d.setInt16(12, em>>1); d.setInt16(16, em>>3); d.setInt16(18, em>>1); d.setInt16(20, em>>1); d.setInt16(24, em>>2); d.setInt16(26, em>>4); d.setInt16(28, em>>2);
        d.setUint32(42, 1); d.setUint32(58, 0x57475247); d.setUint16(62, 64); d.setUint16(64, 32); d.setUint16(66, 0xffff&chars[chars.length-1][0]);
        d.setInt16(68, ascent); d.setInt16(70, -descent); d.setUint16(74, Math.max(ascent, yMax)); d.setUint16(76, Math.max(descent, -yMin)); d.setUint32(78, 1);
        d.setInt16(86, em>>1); d.setInt16(88, (em*3)>>2); d.setUint16(92, 32); d.setUint16(94, 1); }),
      cmap:bytes(12+16+12*chars.length, d=>{ d.setUint16(2, 1); d.setUint16(4, 3); d.setUint16(6, 10); d.setUint32(8, 12);
        d.setUint16(12, 12); d.setUint32(16, 16+12*chars.length); d.setUint32(24, chars.length);
        chars.forEach(([c], i)=>{ d.setUint32(28+12*i, c); d.setUint32(32+12*i, c); d.setUint32(36+12*i, i+1); }); }),
      glyf:bytes(Math.max(4, at), d=>{ let o=0; for(const g of glyf){ new Uint8Array(d.buffer, o, g.byteLength).set(new Uint8Array(g)); o+=g.byteLength; } }),
      head:bytes(54, d=>{ d.setUint32(0, 0x10000); d.setUint32(4, 0x10000); d.setUint32(12, 0x5f0f3cf5); d.setUint16(16, 3); d.setUint16(18, em);
        [xMin, yMin, xMax, yMax].forEach((v, i)=>d.setInt16(36+2*i, v)); d.setUint16(46, 8); d.setInt16(48, 2); d.setInt16(50, 1); }),
      hhea:bytes(36, d=>{ d.setUint32(0, 0x10000); d.setInt16(4, ascent); d.setInt16(6, -descent); d.setUint16(10, most); d.setInt16(12, xMin); d.setInt16(16, xMax); d.setInt16(18, 1); d.setUint16(34, N); }),
      hmtx:bytes(4*N, d=>{ for(let i=0; i<N; i++){ d.setUint16(4*i, adv[i]); d.setInt16(4*i+2, lsb[i]); } }),
      loca:bytes(4*(N+1), d=>loca.forEach((v, i)=>d.setUint32(4*i, v))),
      maxp:bytes(32, d=>{ d.setUint32(0, 0x10000); d.setUint16(4, N); d.setUint16(6, pointsMost); d.setUint16(8, loopsMost); d.setUint16(14, 2); }),
      name:bytes(6+12*names.length+2*names.reduce((n, x)=>n+x[1].length, 0), d=>{ d.setUint16(2, names.length); d.setUint16(4, 6+12*names.length); let o=0;
        names.forEach(([id, s], i)=>{ [3, 1, 0x409, id, 2*s.length, o].forEach((v, j)=>d.setUint16(6+12*i+2*j, v)); for(let j=0; j<s.length; j++) d.setUint16(6+12*names.length+o+2*j, s.charCodeAt(j)); o+=2*s.length; }); }),
      post:bytes(32, d=>{ d.setUint32(0, 0x30000); d.setInt16(8, -(em>>3)); d.setInt16(10, em>>4); }),
    };
    const tags=Object.keys(tables).sort((a, b)=>a<b? -1 : 1), T=tags.length, pad=n=>(n+3)&~3, size=12+16*T+tags.reduce((n, t)=>n+pad(tables[t].byteLength), 0);
    const sum=(d, o, n)=>{ let s=0; for(let i=0; i<n; i+=4) s=(s+d.getUint32(o+i))>>>0; return s; };
    return bytes(size, d=>{
      const e=Math.floor(Math.log2(T)), r=16*2**e; let o=12+16*T, head=0;
      d.setUint32(0, 0x10000); d.setUint16(4, T); d.setUint16(6, r); d.setUint16(8, e); d.setUint16(10, 16*T-r);
      tags.forEach((t, i)=>{
        const b=tables[t], p=12+16*i; new Uint8Array(d.buffer, o, b.byteLength).set(new Uint8Array(b));
        for(let j=0; j<4; j++) d.setUint8(p+j, t.charCodeAt(j));
        d.setUint32(p+4, sum(d, o, pad(b.byteLength))); d.setUint32(p+8, o); d.setUint32(p+12, b.byteLength);
        if(t==='head') head=o;
        o+=pad(b.byteLength);
      });
      d.setUint32(head+8, (0xb1b0afba-sum(d, 0, size))>>>0);
    });
  },
  /** Morrowind.ini's `[Fonts]` `Font 0`, or the stock one. */
  fontName(ini){
    let sec='';
    for(const raw of String(ini||'').split(/\r?\n/)){
      const l=raw.trim(), h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].toLowerCase(); continue; }
      const m=sec==='fonts' && /^font 0\s*=\s*([^;\\/:]+)/i.exec(l); if(m && m[1].trim()) return m[1].trim();
    }
    return 'magic_cards_regular';
  },
  /** The game's font loaded into the page: its line height in pixels, or 0. */
  async font(){
    if(typeof FontFace!=='function' || !document.fonts || typeof VFS!=='object') return 0;
    let ini=''; try{ const b=await VFS.read('Morrowind.ini'); if(b) ini=new TextDecoder('latin1').decode(b); }catch(_){}
    const fnt=this.parseFnt(await VFS.read('Fonts/'+this.fontName(ini)+'.fnt')); if(!fnt || !fnt.page || !(fnt.size>=6 && fnt.size<=200)) return 0;
    const tex=this.parseTex(await VFS.read('Fonts/'+fnt.page+'.tex')); if(!tex) return 0;
    const ttf=this.build(fnt, tex, this.FONT); if(!ttf) return 0;
    const f=new FontFace(this.FONT, ttf); await f.load();
    if(this._face) document.fonts.delete(this._face);
    this._face=f; document.fonts.add(f);
    return Math.round(fnt.size);
  },

  /* ---- pieces of a window ---------------------------------------------------------------- */

  /** The title row: the caption between two blocks. */
  title(text){ return wgEl('div', {class:'mt', 'aria-label':text}, wgEl('i', {class:'hb'}), wgEl('span', {class:'mt-text'}, text), wgEl('i', {class:'hb'})); },
  divider(){ return wgEl('div', {class:'gm-div', role:'separator'}); },
  /** A fill bar: `name` one of [FontColor]'s; `text` in its middle. */
  bar(cur, max, name, text, attrs){
    return wgEl('div', Object.assign({class:'wg-wbar'}, attrs||{}),
      wgEl('i', {style:'width:'+(max>0? Math.max(0, Math.min(100, 100*cur/max)) : 0)+'%;background-color:var(--gm-'+name.replace(/_/g, '-')+')'}),
      text==null? null : wgEl('span', null, text));
  },
  /** An item pane: tiles down each column, columns to the right; the wheel turns it sideways. */
  tiles(attrs, cells){
    const g=wgEl('div', Object.assign({class:'wg-grid gm-pane'}, attrs||{}), cells);
    g.addEventListener('wheel', e=>{ if(!e.deltaY || g.scrollWidth<=g.clientWidth) return; e.preventDefault(); g.scrollLeft+=Math.sign(e.deltaY)*88; }, {passive:false});
    return g;
  },

  styles(){
    if(document.getElementById('wgLookCss')) return;
    const st=document.createElement('style'); st.id='wgLookCss';
    // A pane's scroll bar; anything else that scrolls takes `gm-sb`. (The arrows take no `data-gm`: Chrome
    // does not match a button's state under it.)
    const SB=part=>['.gm-pane', '.gm-sb'].map(c=>':root[data-gm~="scroll"] '+c+'::-webkit-scrollbar'+part).join(',');
    // First the plain look, then each part the install gave.
    st.textContent=`
:root{--gm-font-size:13px}
.gm,.wg-win,#wgTalk,#wgTalkMsg,#wgSvc,#wgTip{font-family:"${this.FONT}","Magic Cards","OpenMW Mystic Cards","Pelagiad",Georgia,serif;font-size:var(--gm-font-size);line-height:normal}
.gm-div{height:2px;margin:8px;flex:none;background:#6d5f3d}
.gm-pane{box-sizing:border-box;border:1px solid #6d5f3d;padding:4px;overflow:hidden auto;min-height:0;min-width:0}
.gm-box{box-sizing:border-box;border:1px solid #6d5f3d;padding:4px}
.gm-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.gm-end{display:flex;justify-content:flex-end;align-items:center;gap:8px}
.gm-hd{color:var(--gm-header)}
:root[data-gm~="font"] :is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc,#wgTip){-webkit-font-smoothing:auto;font-kerning:none;font-synthesis:none}
:root[data-gm~="thin"] :is(.gm-pane,.gm-box,.wg-wbar){border:2px solid #6d5f3d;border-image:var(--gm-thin) 2 repeat}
:root[data-gm~="thin"] :is(.gm-pane,.gm-box){padding:2px}
:root[data-gm~="divider"] .gm-div{background:var(--gm-divider) repeat-x}
:root[data-gm~="bar"] .wg-wbar i{background-image:var(--gm-bar);background-size:auto 100%;background-blend-mode:multiply;opacity:1}
:root[data-gm~="button"] :is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button:not(.gm-arrow,.bk-btn){background:none;border:4px solid #8b7a4f;border-image:var(--gm-button) 4 repeat;padding:0 3px 1px;min-height:25px}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button:not(.bk-btn){color:var(--gm-normal)}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button:not(.bk-btn):hover{color:var(--gm-normal-over)}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button:not(.bk-btn):active{color:var(--gm-normal-pressed)}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button.on{color:var(--gm-active);background:none}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button.on:hover{color:var(--gm-active-over)}
:is(.wg-win,#wgTalk,#wgTalkMsg,#wgSvc) button:disabled{color:var(--gm-disabled);opacity:.7}
${SB('')}{width:14px;height:14px}
${SB('-track')}{background:none;border:2px solid #6d5f3d;border-image:var(--gm-thin,none) 2 repeat}
${SB('-thumb')}{background:var(--gm-knob) center/14px 14px no-repeat;border-radius:0;min-width:14px;min-height:14px}
${SB('-corner')}{background:none}
.gm-pane::-webkit-scrollbar-button:single-button,.gm-sb::-webkit-scrollbar-button:single-button{display:var(--gm-arrows,none);width:14px;height:14px;background:none}
.gm-pane::-webkit-scrollbar-button:single-button:vertical:decrement,.gm-sb::-webkit-scrollbar-button:single-button:vertical:decrement{background:var(--gm-up) center/14px 14px no-repeat}
.gm-pane::-webkit-scrollbar-button:single-button:vertical:increment,.gm-sb::-webkit-scrollbar-button:single-button:vertical:increment{background:var(--gm-down) center/14px 14px no-repeat}
.gm-pane::-webkit-scrollbar-button:single-button:horizontal:decrement,.gm-sb::-webkit-scrollbar-button:single-button:horizontal:decrement{background:var(--gm-left) center/14px 14px no-repeat}
.gm-pane::-webkit-scrollbar-button:single-button:horizontal:increment,.gm-sb::-webkit-scrollbar-button:single-button:horizontal:increment{background:var(--gm-right) center/14px 14px no-repeat}
.gm-slide{display:flex;align-items:center;height:14px}
.gm-slide input[type=range]{flex:1;min-width:0;margin:0}
.gm-arrow{width:14px;height:14px;min-height:0;padding:0;line-height:12px;flex:none}
:root[data-gm~="scroll"] .gm-arrow{border:0;font-size:0;background:center/14px 14px no-repeat}
:root[data-gm~="scroll"] .gm-arrow.l{background-image:var(--gm-left)}
:root[data-gm~="scroll"] .gm-arrow.r{background-image:var(--gm-right)}
:root[data-gm~="scroll"] .gm-arrow.u{background-image:var(--gm-up)}
:root[data-gm~="scroll"] .gm-arrow.d{background-image:var(--gm-down)}
:root[data-gm~="scroll"] .gm-slide input[type=range]{appearance:none;height:14px;box-sizing:border-box;background:none;border:2px solid #6d5f3d;border-image:var(--gm-thin,none) 2 repeat}
:root[data-gm~="scroll"] .gm-slide input[type=range]::-webkit-slider-thumb{appearance:none;width:14px;height:14px;border:0;background:var(--gm-knob) center/14px 14px no-repeat}
.wg-win .mt{display:flex;align-items:stretch;gap:0;text-align:center;color:var(--gm-normal);min-height:18px;margin-bottom:4px;border-bottom:1px solid #6d5f3d}
.wg-win .mt .hb{flex:1;min-width:0}
.wg-win .mt .mt-text{padding:0 10px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:80%;box-sizing:border-box}
.wg-win .in{flex:1;min-height:0;display:flex;flex-direction:column}
:root[data-gm~="thick"] .wg-win{border:4px solid #8b7a4f;border-image:var(--gm-thick) 4 repeat;padding:6px}
:root[data-gm~="thick"] .wg-win.drag{padding:0}
:root[data-gm~="thick"] .wg-win.drag .in{border:4px solid #8b7a4f;border-image:var(--gm-thick) 4 repeat;padding:8px 4px 4px}
:root[data-gm~="thick"] .wg-win.drag .mt{border-bottom:0;margin-bottom:0}
:root[data-gm~="head"] .wg-win .mt .hb{box-sizing:border-box;border:2px solid #6d5f3d;border-image:var(--gm-head) 2 repeat;background:var(--gm-head-mid) padding-box}
.wg-win .body.fill{overflow:hidden;display:flex;flex-direction:column;gap:4px}
.wg-win .gh{text-align:center;color:var(--gm-header);margin-bottom:4px}`;
    document.head.appendChild(st);
  },
};
