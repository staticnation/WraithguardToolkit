/* =====================================================================================
   Wraithguard: Play's menus (PLAY_PLAN.md P4). Menu Mode (the game's key: right mouse)
   opens the windows the game opens together; this file holds their base and the inventory.

   - The records come from the load order (`play_data`, viewcore playdata.rs); frames,
     fonts and icons from the install's own files, read at run time and never shipped.
     Element names are the game's (cs-ghidra/r46_tables.md Table A), as `data-el`.
   - Menu Mode holds the world (scripts run with MenuMode on; 73_wg_scripts.js asks
     `holds()`), as the dialogue window does.
   - Inventory: the game's four filters, equip by the game's slots, drop, tooltips,
     weight against fEncumbranceStrMult x Strength (cs-ghidra/r16.md 4), which the
     walking body feels.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgMenus={
  D:null,               // play_data's tables, once read
  open:false,           // Menu Mode's windows are up
  filter:'all',
  sort:{by:'name', desc:false},
  /** The menus a script has let the player open (chargen turns them on one by one). */
  allowed:{inventory:true, magic:true, stats:true, map:true},
  _el:null, _loading:null, _art:new Map(),

  /* ---- the records ---------------------------------------------------------------------- */

  async load(){
    if(this.D) return this.D;
    if(!this._loading) this._loading=(async()=>{
      try{ let r=await Engine.call('play_data'); if(typeof r==='string') r=JSON.parse(r); this.D=r && r.items? r : null; }catch(_){ this.D=null; }
      this._loading=null;
      return this.D;
    })();
    return this._loading;
  },
  /** A game setting of the load order (a number), or `dflt`. */
  gm(name, dflt){ const v=this.D && this.D.gmst && this.D.gmst[String(name).toLowerCase()]; return typeof v==='number'? v : dflt; },
  /** A string setting of the load order (the game's own words), or `dflt`. */
  word(name, dflt){ const v=this.D && this.D.gmst && this.D.gmst[String(name).toLowerCase()]; return typeof v==='string' && v.trim()? v : dflt; },
  rec(table, id){ const t=this.D && this.D[table]; return (t && t[String(id==null? '' : id).toLowerCase()])||null; },

  ATTR_NAMES:['Strength','Intelligence','Willpower','Agility','Speed','Endurance','Personality','Luck'],
  SKILL_IDS:['Block','Armorer','MediumArmor','HeavyArmor','BluntWeapon','LongBlade','Axe','Spear','Athletics','Enchant','Destruction','Alteration',
    'Illusion','Conjuration','Mysticism','Restoration','Alchemy','Unarmored','Security','Sneak','Acrobatics','LightArmor','ShortBlade',
    'Marksman','Mercantile','Speechcraft','HandToHand'],
  attrName(i){ return this.word('sAttribute'+this.ATTR_NAMES[i], this.ATTR_NAMES[i]||''); },
  skillName(i){ const id=this.SKILL_IDS[i]; return id? this.word('sSkill'+id, id.replace(/([a-z])([A-Z])/g, '$1 $2')) : ''; },

  /* ---- the player ------------------------------------------------------------------------ */

  player(){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !S.actorOf) return null;
    const A=(S.actors && S.actors.get('player'))||S.actorOf({player:true}, true); if(!A) return null;
    if(!A.items) A.items=new Map();
    if(!A.equipped) A.equipped=new Set();
    return A;
  },
  attr(A, i){ return Math.max(0, +((A && A.attr)||[])[i]||0); },
  skill(A, i){ const v=A && A.pcSkills; if(v) return +v[i]||0; return typeof WgTalk==='object'? +WgTalk.pcSkills(A)[i]||0 : 30; },

  /* ---- items: what they are ---------------------------------------------------------------- */

  /** An item's record; gold's coins and any unknown id answer a plain stand-in. */
  item(id){ return this.rec('items', id)||{id:String(id), n:String(id), t:'MISC', w:0, v:0, unknown:true}; },
  itemName(id){ return this.item(id).n||String(id); },
  /** The inventory window's filter an item belongs to (besides All): weapon, apparel, magic or misc. */
  kindOf(r){
    if(r.t==='WEAP') return 'weapon';
    if(r.t==='ARMO' || r.t==='CLOT') return 'apparel';
    if(r.t==='ALCH' || (r.t==='BOOK' && r.scroll)) return 'magic';
    return 'misc';
  },
  /** The filter's test: the Magic filter also holds every enchanted item. */
  passes(r, filter){
    if(!filter || filter==='all') return true;
    if(filter==='magic') return this.kindOf(r)==='magic' || !!r.ench;
    return this.kindOf(r)===filter;
  },
  /** The inventory's rows: what is carried, filtered, sorted by name, weight, value or type (ties by name). */
  rows(A, filter, sort){
    const out=[];
    for(const [id, n] of (A && A.items)||[]){
      const count=Math.abs(n|0); if(!count) continue;
      const r=this.item(id);
      if(!this.passes(r, filter||this.filter)) continue;
      out.push({id:String(id).toLowerCase(), r, count, name:r.n||String(id), weight:+r.w||0, value:+r.v||0, equipped:!!(A.equipped && A.equipped.has(String(id).toLowerCase())),
        slot:this.slotOf(r)});
    }
    const s=sort||this.sort, by=s.by||'name';
    const name=(a, b)=>a.name.localeCompare(b.name, 'en', {sensitivity:'base'}) || (a.id<b.id? -1 : a.id>b.id? 1 : 0);
    out.sort((a, b)=>{
      let d=by==='weight'? a.weight-b.weight : by==='value'? a.value-b.value : by==='type'? a.r.t.localeCompare(b.r.t)||((a.r.st|0)-(b.r.st|0)) : name(a, b);
      if(s.desc) d=-d;
      return d||name(a, b);
    });
    return out;
  },

  /* ---- the equip slots ------------------------------------------------------------------- */

  /** WEAP types that take both hands (WPDT's type: long blade and blunt two-handers, spear, axe, bow, crossbow). */
  TWO_HANDED:{2:1, 4:1, 5:1, 6:1, 8:1, 9:1, 10:1},
  /** The slot(s) an item is worn in, or null when it cannot be equipped. 'ring' stands for either ring finger. */
  slotOf(r){
    if(!r) return null;
    if(r.t==='WEAP') return (r.st===12 || r.st===13)? 'ammo' : 'weapon';
    if(r.t==='ARMO') return ['helmet','cuirass','lpauldron','rpauldron','greaves','boots','lhand','rhand','shield','lhand','rhand'][r.st]||null;
    if(r.t==='CLOT') return ['pants','boots','shirt','belt','robe','rhand','lhand','skirt','ring','amulet'][r.st]||null;
    if(r.t==='LIGH') return r.carry? 'shield' : null;
    if(r.t==='LOCK' || r.t==='PROB') return 'weapon';
    return null;
  },
  /** Why the game would not let this player wear it, or ''. */
  cannotWear(A, r){
    const race=this.rec('races', A && A.race);
    if(race && race.beast && this.slotOf(r)==='boots') return this.word(r.t==='CLOT'? 'sNotifyMessage15' : 'sNotifyMessage14', 'A beast race cannot wear this.');
    if((r.t==='WEAP' || r.t==='ARMO') && r.health>0 && A && A.broken && A.broken.has(String(r.id).toLowerCase())) return this.word('sInventoryMessage1', 'It is broken.');
    return '';
  },
  /** What equipping `id` takes off: the pure slot rule over the equipped ids. */
  displaced(equipped, id){
    const r=this.item(id), slot=this.slotOf(r), out=[];
    if(!slot) return out;
    const worn=[...equipped].filter(x=>x!==String(id).toLowerCase()).map(x=>({id:x, r:this.item(x), slot:this.slotOf(this.item(x))}));
    if(slot==='ring'){
      const rings=worn.filter(w=>w.slot==='ring');
      if(rings.length>=2) out.push(rings[0].id);   // both fingers full: the one worn longest comes off
    }else for(const w of worn) if(w.slot===slot) out.push(w.id);
    // Both hands: a two-handed weapon and a shield (or a light) never together.
    if(slot==='weapon' && r.t==='WEAP' && this.TWO_HANDED[r.st]) for(const w of worn) if(w.slot==='shield') out.push(w.id);
    if(slot==='shield') for(const w of worn) if(w.slot==='weapon' && w.r.t==='WEAP' && this.TWO_HANDED[w.r.st]) out.push(w.id);
    return out;
  },
  equip(id){
    const A=this.player(), k=String(id).toLowerCase(); if(!A || !(A.items.get(k)>0 || A.items.has(k))) return false;
    const r=this.item(k);
    if(!this.slotOf(r)) return false;
    const why=this.cannotWear(A, r);
    if(why){ this.say(why); return false; }
    for(const x of this.displaced(A.equipped, k)) A.equipped.delete(x);
    A.equipped.add(k);
    this.applyGear(A);
    return true;
  },
  unequip(id){
    const A=this.player(); if(!A || !A.equipped.delete(String(id).toLowerCase())) return false;
    this.applyGear(A);
    return true;
  },
  /** An armor piece's class by its weight against the slot's GMST weight: 0 light, 1 medium, 2 heavy; and the skill. */
  armorClass(r){
    const W=['iHelmWeight','iCuirassWeight','iPauldronWeight','iPauldronWeight','iGreavesWeight','iBootsWeight','iGauntletWeight','iGauntletWeight','iShieldWeight','iGauntletWeight','iGauntletWeight'][r.st];
    const D={iHelmWeight:5, iCuirassWeight:30, iPauldronWeight:10, iGreavesWeight:15, iBootsWeight:20, iGauntletWeight:5, iShieldWeight:15};
    const base=this.gm(W, D[W]||0), w=+r.w||0;
    const c=w<=base*this.gm('fLightMaxMod', 0.6)+0.0005? 0 : w<=base*this.gm('fMedMaxMod', 0.9)+0.0005? 1 : 2;
    return {cls:c, skill:[21, 2, 3][c]};
  },
  /** A piece's rating against the player's skill: its armor x skill / iBaseArmorSkill. */
  rating(A, r){ return (+r.ar||0)*this.skill(A, this.armorClass(r).skill)/Math.max(1, this.gm('iBaseArmorSkill', 30)); },
  /** The combat's slot index (92_wg_combat.js `armorRating`): 0 helmet .. 7 right hand, 8 shield. */
  AR_SLOT:{helmet:0, cuirass:1, lpauldron:2, rpauldron:3, greaves:4, boots:5, lhand:6, rhand:7, shield:8},
  AR_SHARE:[0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1],
  /** The armor worn: {pieces:[{slot, rating, health, cond}], ar} - `ar` the whole rating, the bare slots by Unarmored. */
  armor(A){
    const pieces=[];
    for(const id of (A && A.equipped)||[]){
      const r=this.item(id); if(r.t!=='ARMO') continue;
      const slot=this.AR_SLOT[this.slotOf(r)]; if(slot==null) continue;
      pieces.push({slot, rating:this.rating(A, r), health:r.health|0, cond:r.health|0, id});
    }
    const un=this.skill(A, 17), bare=(this.gm('fUnarmoredBase1', 0.1)*un)*(this.gm('fUnarmoredBase2', 0.065)*un);
    const by=new Map(pieces.map(p=>[p.slot, p.rating]));
    const ar=pieces.length? this.AR_SHARE.reduce((t, share, i)=>t+share*(by.has(i)? by.get(i) : bare), 0) : 0;
    return {pieces, ar};
  },
  /** What is equipped, told to the fight and the walk: the weapon, ammunition, shield and armor. */
  applyGear(A){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!A) return;
    const worn=[...A.equipped].map(id=>({id, r:this.item(id)}));
    const hand=worn.find(x=>x.r.t==='WEAP' && this.slotOf(x.r)==='weapon'), ammo=worn.find(x=>this.slotOf(x.r)==='ammo');
    const W=S && S.weapons;
    for(const x of [hand, ammo]) if(x && W && !W.has(x.id)){
      const r=x.r; W.set(x.id, {kind:r.st|0, attack:(r.dmg||[0,0,0,0,0,0]).slice(), speed:+r.speed||1, reach:+r.reach||1, weight:+r.w||0, health:r.health|0, enchant:!!r.ench});
    }
    A.fight=A.fight||{};
    // Play's fight builds the gear it reads from `A.equipped` itself (95_wg_play_fight.js `gear`): told it changed.
    if(typeof WgPlayFight==='object') A._gearSig=null;
    else{
      const a=this.armor(A);
      A.fight.armor=a.pieces;
      A.fight.gear={weapon:hand? hand.id : '', ar:a.ar, shield:worn.some(x=>x.r.t==='ARMO' && this.slotOf(x.r)==='shield'), ammo:ammo? ammo.id : '',
        ammoCount:ammo? Math.abs(A.items.get(ammo.id)|0) : 0};
    }
    const boots=worn.find(x=>this.slotOf(x.r)==='boots');
    A.boots=boots && boots.r.t==='ARMO'? this.armorClass(boots.r).cls+1 : 0;
    if(typeof WgWalk==='object') WgWalk.st.feet=['bare','light','medium','heavy'][A.boots];
    this.encumber(A);
  },
  /** Drops `n` of an item at the player's feet (unequipped first when none would be left). */
  drop(id, n){
    const A=this.player(), k=String(id).toLowerCase(); if(!A) return false;
    const have=Math.abs(A.items.get(k)|0); if(!have) return false;
    const count=Math.max(1, Math.min(have, n|0||1));
    if(count>=have){ A.items.delete(k); A.equipped.delete(k); }
    else A.items.set(k, have-count);
    this.applyGear(A);
    const S=WgScripts, p=S.posOf? S.posOf({player:true}) : null;
    if(S.placed && p){
      for(let i=0;i<Math.min(count, 20);i++) S.placed.push({id:this.item(k).id||k, pos:[p[0]+40+i*4, p[1], p[2]], rot:[0,0,0], scale:1, key:'scr:'+(++S._placeN),
        cell:S.cellOf({player:true}), from:-1, door:null, gc:false, mark:'', hist:null, moved:0});
      S._dirtyScene=true;
    }
    return true;
  },

  /* ---- weight (r16.md 4) ------------------------------------------------------------------ */

  /** The burden: each item's weight x its count; Burden and Feather from abilities join it, never below 0. */
  burden(A){
    let w=0;
    for(const [id, n] of (A && A.items)||[]) w+=(+this.item(id).w||0)*Math.abs(n|0);
    return Math.max(0, w+((A && A.move && +A.move.burdenMod)||0));
  },
  capacity(A){ return Math.max(0, this.attr(A, 0)+((A && A.move && +A.move.strengthMod)||0))*this.gm('fEncumbranceStrMult', 5); },
  /** The walking body's Encumbrance percent from the pack; over 100 it cannot move. Nothing known: left alone. */
  encumber(A){
    A=A||this.player();
    if(!this.D || !A || !A.attr || typeof WgWalk!=='object') return null;
    const cap=this.capacity(A), b=this.burden(A), pct=cap>0? 100*b/cap : (b>0? 101 : 0);
    WgWalk.st.encumbrance=pct;
    return pct;
  },

  /* ---- art: the install's frame, icons and font ------------------------------------------- */

  /** A texture of the install as a data URL (decoded by the engine), or null. */
  image(path){
    const k=String(path||'').replace(/\//g, '\\').toLowerCase();
    if(this._art.has(k)) return this._art.get(k);
    const p=(async()=>{
      try{
        const buf=await Engine.bytes('texture_data',{path:k.replace(/\\/g,'/'), bc:false, maxSize:512, bcx:[]});
        const t=readTextureBytes(buf), l=t.levels[0];
        if(t.kind==='file') return URL.createObjectURL(new Blob([l.data]));
        return rgbaToDataURL({w:l.w, h:l.h, data:l.data}, 512);
      }catch(_){ return null; }
    })();
    this._art.set(k, p);
    return p;
  },
  /** An img element for an icon path of a record ("w\\x.tga" under Icons), filled when the texture is read. */
  icon(path, title){
    const im=wgEl('img', {class:'mi', alt:title||'', width:32, height:32});
    if(path) this.image('icons/'+path).then(u=>{ if(u) im.src=u; else this.image('icons/default icon.tga').then(d=>{ if(d) im.src=d; }); });
    return im;
  },
  /** The thick border's eight pieces put together as one CSS border-image, once. */
  async frame(){
    if(this._frame!==undefined) return this._frame;
    this._frame=null;
    const names=['top_left_corner','top','top_right_corner','left',null,'right','bottom_left_corner','bottom','bottom_right_corner'];
    const urls=await Promise.all(names.map(n=>n? this.image('textures/menu_thick_border_'+n+'.dds') : null));
    if(urls.some((u, i)=>names[i] && !u) || typeof Image!=='function') return null;
    try{
      const imgs=await Promise.all(urls.map(u=>u? new Promise((ok, no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=u; }) : null));
      const b=imgs[0].width||4, mid=64, cv=document.createElement('canvas'); cv.width=cv.height=2*b+mid;
      const g=cv.getContext('2d');
      const x=[0, b, b+mid], size=[b, mid, b];
      imgs.forEach((im, i)=>{ if(im) g.drawImage(im, x[i%3], x[(i/3)|0], size[i%3], size[(i/3)|0]); });
      this._frame={url:cv.toDataURL(), b};
      const root=document.documentElement;
      root.style.setProperty('--wg-frame', 'url('+this._frame.url+')'); root.style.setProperty('--wg-frame-w', String(b));
    }catch(_){ this._frame=null; }
    return this._frame;
  },

  /** The game's bitmap font (`Fonts\*.fnt` with its `.tex` page), for titles. The .fnt is the size, two counts, the
   *  page's name (284 bytes), then 256 glyphs of 14 floats: unused, four corner uvs, width, height, unused, kerning,
   *  ascent. The .tex is width, height, then RGBA. */
  parseFnt(buf){
    if(!buf || buf.byteLength<296+256*56) return null;
    const v=new DataView(buf instanceof ArrayBuffer? buf : buf.buffer, buf.byteOffset||0, buf.byteLength);
    const size=v.getFloat32(0, true);
    let page=''; for(let i=12;i<296;i++){ const c=v.getUint8(i); if(!c) break; page+=String.fromCharCode(c); }
    const glyphs=[];
    for(let i=0;i<256;i++){
      const f=[]; for(let j=0;j<14;j++) f.push(v.getFloat32(296+i*56+j*4, true));
      glyphs.push({u:f[1], v:f[2], width:f[9], height:f[10], kerning:f[12], ascent:f[13]});
    }
    return {size, page, glyphs};
  },
  /** The advance of a string in the font's pixels. */
  textWidth(font, text){ let w=0; for(const ch of String(text)){ const g=font.glyphs[ch.charCodeAt(0)&255]; if(g) w+=g.width+g.kerning; } return Math.ceil(Math.max(1, w)); },
  async font(){
    if(this._font!==undefined) return this._font;
    this._font=null;
    try{
      const fnt=this.parseFnt(await VFS.read('Fonts/magic_cards_regular.fnt'));
      if(!fnt || !fnt.page) return null;
      const t=await VFS.read('Fonts/'+fnt.page+'.tex'); if(!t) return null;
      const d=new DataView(t instanceof ArrayBuffer? t : t.buffer, t.byteOffset||0, t.byteLength), w=d.getInt32(0, true), h=d.getInt32(4, true);
      if(!(w>0 && h>0 && w<=4096 && h<=4096) || d.byteLength<8+w*h*4) return null;
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      const id=cv.getContext('2d').createImageData(w, h);
      id.data.set(new Uint8Array(d.buffer, d.byteOffset+8, w*h*4));
      cv.getContext('2d').putImageData(id, 0, 0);
      this._font=Object.assign(fnt, {canvas:cv});
    }catch(_){ this._font=null; }
    return this._font;
  },
  /** A window title: the words as text, drawn over with the game's glyphs when the font is read. */
  title(text){
    const s=wgEl('span', {class:'mt-text'}, text), el=wgEl('div', {class:'mt', 'aria-label':text}, s);
    this.font().then(F=>{
      if(!F || !el.isConnected) return;
      const cv=document.createElement('canvas'), h=Math.ceil(F.size)+4;
      cv.width=this.textWidth(F, text); cv.height=h;
      const g=cv.getContext('2d'); if(!g) return;
      let x=0;
      for(const ch of String(text)){
        const q=F.glyphs[ch.charCodeAt(0)&255]; if(!q) continue;
        if(q.width>0 && q.height>0) g.drawImage(F.canvas, q.u*F.canvas.width, q.v*F.canvas.height, q.width, q.height, x, Math.max(0, Math.ceil(F.size)-q.ascent), q.width, q.height);
        x+=q.width+q.kerning;
      }
      // The glyphs are white: tinted with the header color.
      g.globalCompositeOperation='source-in'; g.fillStyle=this.css('header'); g.fillRect(0, 0, cv.width, cv.height);
      s.hidden=true; el.appendChild(cv);
    });
    return el;
  },
  css(name){ const c=(typeof WgPlay==='object' && WgPlay.colors)? WgPlay.colors()[name] : null; return c? 'rgb('+c.join(',')+')' : '#caa560'; },

  /* ---- the windows ----------------------------------------------------------------------- */

  styles(){
    if($('#wgMenuCss')) return;
    const st=document.createElement('style'); st.id='wgMenuCss';
    st.textContent=`
#wgMenus,.wg-dlg-back{position:fixed;left:0;top:var(--top-h,40px);right:0;bottom:0;z-index:310;font-family:"Magic Cards","OpenMW Mystic Cards","Pelagiad",Georgia,serif;font-size:13px}
#wgMenus[hidden],.wg-dlg-back[hidden]{display:none}
.wg-dlg-back{display:flex;align-items:center;justify-content:center;z-index:320}
.wg-win{box-sizing:border-box;display:flex;flex-direction:column;min-height:0;background:rgba(0,0,0,.92);color:var(--wg-normal,#caa560);border:4px solid #8b7a4f;
  border-image:var(--wg-frame,none) var(--wg-frame-w,4) repeat;padding:4px 6px}
#wgMenus .wg-win{position:absolute}
#wgMenus .mt{cursor:move;user-select:none;touch-action:none}
.wg-grip{position:absolute;right:0;bottom:0;width:12px;height:12px;cursor:nwse-resize;touch-action:none}
.wg-win .mt{text-align:center;color:var(--wg-header,#dfc99f);border-bottom:1px solid #6d5f3d;margin-bottom:4px;min-height:18px}
.wg-win .body{flex:1;min-height:0;overflow:auto}
.wg-win button{font:inherit;background:#000;color:inherit;border:1px solid #8b7a4f;padding:2px 10px;cursor:pointer}
.wg-win button:hover{color:var(--wg-normal-over,#dfc99f)}
.wg-win button.on{background:#3a2f16;color:var(--wg-header,#dfc99f)}
.wg-win button:disabled{opacity:.45;cursor:default}
.wg-win input,.wg-win select{font:inherit;background:#000;color:inherit;border:1px solid #8b7a4f}
.wg-row{display:flex;justify-content:space-between;gap:8px}
.wg-row>span:last-child{text-align:right}
.wg-head{color:var(--wg-header,#dfc99f);margin-top:6px}
.wg-pick{cursor:pointer;padding:0 4px}
.wg-pick:hover{color:var(--wg-normal-over,#dfc99f)}
.wg-pick.on{background:#3a2f16;color:var(--wg-header,#dfc99f)}
.wg-grid{display:flex;flex-wrap:wrap;gap:2px;align-content:flex-start}
.wg-cell{position:relative;width:40px;height:40px;border:1px solid transparent;display:flex;align-items:center;justify-content:center;cursor:pointer}
.wg-cell:hover{border-color:#8b7a4f}
.wg-cell.on{border-color:var(--wg-header,#dfc99f);background:#3a2f16}
.wg-cell .n{position:absolute;right:1px;bottom:0;font-size:11px;text-shadow:0 0 2px #000,0 0 2px #000}
.wg-wbar{position:relative;height:14px;border:1px solid #8b7a4f;background:#000;text-align:center;font-size:11px;line-height:13px}
.wg-wbar i{position:absolute;left:0;top:0;bottom:0;background:var(--wg-weapon_fill,#c83c1e);opacity:.7}
.wg-wbar span{position:relative}
#wgNotes{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:330;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;font-family:"Magic Cards",Georgia,serif;font-size:13px}
#wgNotes .wg-win{max-width:min(70vw,520px);text-align:center;white-space:pre-wrap}
#wgTip{position:fixed;z-index:340;pointer-events:none;max-width:280px;padding:4px 8px;background:#000;border:2px solid #8b7a4f;color:#caa560;font-family:"Magic Cards",Georgia,serif;font-size:12px;text-align:center}
#wgTip[hidden]{display:none}
#wgTip div:first-child{color:#dfc99f}`;
    document.head.appendChild(st);
  },
  /** The install's [FontColor] as the windows' CSS variables. */
  colors(){
    const col=(typeof WgPlay==='object' && WgPlay.colors)? WgPlay.colors() : {}, root=document.documentElement;
    for(const k of ['normal','normal_over','header','weapon_fill']) if(col[k]) root.style.setProperty('--wg-'+k, 'rgb('+col[k].join(',')+')');
  },
  prepare(){ this.styles(); this.colors(); this.frame(); this.tipEl(); },
  say(text){ if(typeof WgPlay==='object' && WgPlay.say) WgPlay.say(text); else toast(text, 'warn', 3000); },
  /** A window: the game's menu element by name, a title and a body. */
  win(name, title, style){
    const body=wgEl('div', {class:'body'});
    const el=wgEl('div', {class:'wg-win', 'data-el':name, style:style||''}, this.title(title), body);
    return {el, body};
  },
  /** A tooltip on an element: `lines()` answers its lines when the pointer comes. */
  tipEl(){
    let t=$('#wgTip');
    if(!t){ t=wgEl('div', {id:'wgTip', hidden:''}); document.body.appendChild(t); }
    return t;
  },
  tip(el, lines){
    el.addEventListener('pointermove', e=>{
      const t=this.tipEl(), l=lines();
      if(!l || !l.length){ t.hidden=true; return; }
      wgSet(t, l.map(x=>wgEl('div', null, x)));
      t.hidden=false;
      t.style.left=Math.max(4, Math.min(e.clientX+14, window.innerWidth-t.offsetWidth-4))+'px';
      t.style.top=Math.max(4, Math.min(e.clientY+14, window.innerHeight-t.offsetHeight-4))+'px';
    });
    el.addEventListener('pointerleave', ()=>this.hideTip());
    return el;
  },
  hideTip(){ const t=$('#wgTip'); if(t) t.hidden=true; },

  NO_MAGNITUDE:/waterbreathing|waterwalking|invisibility|paralyze|silence|cure|mark$|recall|intervention|summon|bound|stuntedmagicka|soultrap|vampirism|corprus|removecurse/,
  NO_DURATION:/dispel|cure|^seffectlock|^seffectopen|mark$|recall|intervention|removecurse/,
  /** One effect of a spell or enchantment in words: name, magnitude, duration, area and range. */
  effectText(e){
    const [id, skill, attr, range, area, dur, lo, hi]=e, D=this.D;
    let name=this.word(((D && D.effectNames)||[])[id]||'', 'Effect '+id);
    // A skill or attribute effect names its own: "Fortify Attribute" -> "Fortify Strength".
    if(attr>=0 && /attribute/i.test(name)) name=name.replace(/attribute/i, this.attrName(attr));
    if(skill>=0 && /skill/i.test(name)) name=name.replace(/skill/i, this.skillName(skill));
    // Which effects show no magnitude or no duration is the exe's, not the record's: told by the effect's GMST name.
    const key=String(((D && D.effectNames)||[])[id]||'');
    let s=name;
    if(!this.NO_MAGNITUDE.test(key) && (lo||hi)) s+=' '+(lo===hi? lo : lo+' '+this.word('sTo', 'to')+' '+hi)+' '+this.word('spoints', 'pts');
    if(!this.NO_DURATION.test(key) && dur>0) s+=' '+this.word('sfor', 'for')+' '+dur+' '+this.word('sseconds', 'secs');
    if(area>0) s+=' '+this.word('sin', 'in')+' '+area+' '+this.word('sfeet', 'ft');
    s+=' '+this.word('sonword', 'on')+' '+[this.word('sRangeSelf', 'Self'), this.word('sRangeTouch', 'Touch'), this.word('sRangeTarget', 'Target')][range|0];
    return s;
  },
  /** A piece's condition now: what the fight keeps of its wear, else its best. */
  condition(A, id, best){
    const k=String(id).toLowerCase(), f=(A && A.fight)||{};
    const p=(f.armor||[]).find(x=>x.id===k); if(p && p.cond!=null) return Math.max(0, p.cond);
    if(f.gear && f.gear.weapon===k && f.gear.cond!=null) return Math.max(0, f.gear.cond);
    return A && A._cond && A._cond.has(k)? Math.max(0, A._cond.get(k)) : best;
  },
  /** An item's tooltip lines: name, what it does in numbers, weight, value and enchantment. */
  itemTip(id, count, A){
    const r=this.item(id), out=[(r.n||id)+(count>1? ' ('+count+')' : '')];
    const W=(k, d)=>this.word(k, d);
    if(r.t==='WEAP' && r.dmg){
      if(r.st===12 || r.st===13 || r.st===11 || r.st===9 || r.st===10) out.push(W('sAttack', 'Attack')+': '+r.dmg[0]+' - '+r.dmg[1]);
      else [['sChop','Chop',0], ['sSlash','Slash',2], ['sThrust','Thrust',4]].forEach(([k, d, i])=>out.push(W(k, d)+': '+r.dmg[i]+' - '+r.dmg[i+1]));
    }
    if(r.t==='ARMO'){
      out.push(W('sArmorRating', 'Armor Rating')+': '+Math.floor(this.rating(A||this.player(), r)));
      out.push(W(['sLight','sMedium','sHeavy'][this.armorClass(r).cls], ['Light','Medium','Heavy'][this.armorClass(r).cls]));
    }
    if((r.t==='WEAP' || r.t==='ARMO') && r.health>0) out.push(W('sCondition', 'Condition')+': '+Math.floor(this.condition(A||this.player(), id, r.health))+'/'+r.health);
    if(r.t==='LOCK' || r.t==='PROB' || r.t==='REPA'){ out.push(W('sUses', 'Uses')+': '+(r.health|0)); out.push(W('sQuality', 'Quality')+': '+(+(+r.quality||0).toFixed(2))); }
    out.push(W('sWeight', 'Weight')+': '+(+(+r.w||0).toFixed(2)));
    if(r.v!=null) out.push(W('sValue', 'Value')+': '+r.v);
    if(r.t==='ALCH') for(const e of r.fx||[]) out.push(this.effectText(e));
    const en=r.ench && this.rec('ench', r.ench);
    if(en){
      out.push([W('sItemCastOnce', 'Cast Once'), W('sItemCastWhenStrikes', 'Cast When Strikes'), W('sItemCastWhenUsed', 'Cast When Used'), W('sItemCastConstant', 'Constant Effect')][en.type|0]||'');
      for(const e of en.fx||[]) out.push(this.effectText(e));
      if(en.type!==3 && en.charge>0) out.push(W('sCharges', 'Charge')+': '+en.charge+'/'+en.charge);
    }
    return out;
  },

  /* ---- the inventory window --------------------------------------------------------------- */

  inventory(style){
    const A=this.player(), W=(k, d)=>this.word(k, d);
    const win=this.win('MenuInventory', W('sInventory', 'Inventory'), style);
    const bar=wgEl('div', {class:'wg-wbar', 'data-el':'MenuInventory_Weightbar'});
    const ar=wgEl('div', {'data-el':'MenuInventory_ArmorRating'});
    const filters=wgEl('div', {'data-el':'MenuInventory_button_layout', style:'display:flex;gap:2px;flex-wrap:wrap'});
    for(const [id, el, k, d] of [['all','MenuInventory_FilterOnOff','sAllTab','All'], ['weapon','MenuInventory_weapon_filter','sWeaponTab','Weapon'],
      ['apparel','MenuInventory_apparel_filter','sApparelTab','Apparel'], ['magic','MenuInventory_magic_filter','sMagicTab','Magic'], ['misc','MenuInventory_misc_filter','sMiscTab','Misc']]){
      const b=wgEl('button', {'data-el':el, 'data-f':id, class:this.filter===id? 'on' : ''}, W(k, d));
      b.onclick=()=>{ this.filter=id; this.draw(); };
      filters.appendChild(b);
    }
    const sort=wgEl('select', {'data-s':'by', title:'Order of the items (the game lists them by name; the other orders are Wraithguard\'s)'},
      [['name','Name'], ['type','Type'], ['weight','Weight'], ['value','Value']].map(([v, t])=>wgEl('option', Object.assign({value:v}, this.sort.by===v? {selected:''} : {}), t)));
    sort.onchange=()=>{ this.sort={by:sort.value, desc:sort.value==='weight' || sort.value==='value'}; this.draw(); };
    filters.appendChild(sort);
    const grid=wgEl('div', {class:'wg-grid', 'data-el':'MenuInventory_scrollpane'});
    for(const it of this.rows(A)){
      const c=wgEl('div', {class:'wg-cell'+(it.equipped? ' on' : ''), 'data-el':'MenuInventory_Thing', 'data-id':it.id, role:'button', 'aria-label':it.name+(it.count>1? ' ('+it.count+')' : '')},
        this.icon(it.r.icon, it.name), it.count>1? wgEl('span', {class:'n', 'data-el':'MenuInventory_count'}, String(it.count)) : null);
      c.onclick=e=>{
        this.hideTip();
        if(e.ctrlKey){ this.drop(it.id, e.shiftKey? it.count : 1); }
        else if(it.equipped) this.unequip(it.id);
        else if(it.slot) this.equip(it.id);
        else if(it.r.t==='REPA' && typeof WgPlaySvc==='object') WgPlaySvc.openRepair(it.id);
        this.draw();
      };
      this.tip(c, ()=>this.itemTip(it.id, it.count, A).concat(it.equipped? [] : [], ['Ctrl+click drops'+(it.count>1? ' (Shift: all)' : '')]));
      grid.appendChild(c);
    }
    const cap=this.capacity(A), b=this.burden(A);
    wgSet(bar, wgEl('i', {style:'width:'+(cap>0? Math.min(100, 100*b/cap) : 0)+'%'}), wgEl('span', null, W('sEncumbrance', 'Encumbrance')+' '+Math.floor(b)+' / '+Math.floor(cap)));
    const a=this.armor(A);
    ar.textContent=W('sArmor', 'Armor')+': '+Math.floor(a.ar);
    wgSet(win.body, bar, ar, filters, grid);
    return win.el;
  },

  /* ---- the stats window ------------------------------------------------------------------- */

  /** The class record of the player's character: a custom one is the character's own. */
  classOf(A){ return (A && A.classDef) || this.rec('classes', A && A.cls) || Object.values((this.D && this.D.classes)||{}).find(c=>c.n && c.n===(A && A.cls)) || null; },
  /** The 27 skills as the game groups them: the class's five majors and five minors, then the rest. */
  skillGroups(A){
    const c=this.classOf(A), major=(c && c.major)||[], minor=(c && c.minor)||[];
    const rest=[]; for(let i=0;i<27;i++) if(!major.includes(i) && !minor.includes(i)) rest.push(i);
    return [['major', major], ['minor', minor], ['misc', rest]];
  },
  row(label, value, el, lines){
    const r=wgEl('div', {class:'wg-row', 'data-el':el||null}, wgEl('span', null, label), wgEl('span', null, String(value)));
    if(lines) this.tip(r, lines);
    return r;
  },
  bar(label, cur, max, color, el){
    return wgEl('div', {class:'wg-row', 'data-el':el},
      wgEl('span', null, label), wgEl('span', {class:'wg-wbar', style:'width:130px'}, wgEl('i', {style:'width:'+(max>0? Math.max(0, Math.min(100, 100*cur/max)) : 0)+'%;background:'+color}), wgEl('span', null, Math.floor(cur)+'/'+Math.floor(max))));
  },
  stats(style){
    const A=this.player(), W=(k, d)=>this.word(k, d), S=typeof WgScripts==='object'? WgScripts : null;
    const win=this.win('MenuStat', A.name||W('sStats', 'Stats'), style);
    const max=A.max||[0, 0, 0];
    const race=this.rec('races', A.race), sign=this.rec('signs', A.sign), cls=this.classOf(A);
    const left=wgEl('div', {'data-el':'MenuStat_left_main'},
      this.bar(W('sHealth', 'Health'), +A.hp||0, +max[0]||0, this.css('health'), 'MenuStat_health_layout'),
      this.bar(W('sMagic', 'Magicka'), +A.mp||0, +max[1]||0, this.css('magic'), 'MenuStat_magica_layout'),
      this.bar(W('sFatigue', 'Fatigue'), +A.fp||0, +max[2]||0, this.css('fatigue'), 'MenuStat_fatigue_layout'),
      this.row(W('sLevel', 'Level'), A.level||1, 'MenuStat_level_layout', ()=>[W('sLevelProgress', 'Level progress')+': '+((A.levelProgress|0))+'/'+this.gm('iLevelUpTotal', 10)]),
      this.row(W('sRace', 'Race'), (race && race.n)||A.race||'-', 'MenuStat_race_layout', ()=>race && race.desc? [race.n, race.desc] : null),
      this.row(W('sClass', 'Class'), (cls && cls.n)||A.cls||'-', 'MenuStat_class_layout', ()=>cls && cls.desc? [cls.n, cls.desc] : null),
      sign? this.row(W('sBirthSign', 'Birthsign'), sign.n, 'MenuStat_birth_layout', ()=>[sign.n, sign.desc||'']) : null,
      wgEl('div', {'data-el':'MenuStat_attribute_layout', style:'margin-top:6px'},
        this.ATTR_NAMES.map((n, i)=>this.row(this.attrName(i), Math.floor(this.attr(A, i)), 'MenuStat_attribute_layout_'+(i===1? 'intellegence' : n.toLowerCase())))));
    const list=[];
    const heads={major:['sSkillClassMajor', 'Major Skills', 'MenuStat_major_layout'], minor:['sSkillClassMinor', 'Minor Skills', 'MenuStat_minor_layout'], misc:['sSkillClassMisc', 'Misc Skills', 'MenuStat_misc_layout']};
    for(const [key, ids] of this.skillGroups(A)){
      const [k, d, el]=heads[key];
      list.push(wgEl('div', {'data-el':el}, wgEl('div', {class:'wg-head'}, W(k, d)), ids.map(i=>this.row(this.skillName(i), Math.floor(this.skill(A, i)), null,
        ()=>{ const r=this.rec('skills', String(i)); return r? [this.skillName(i)+' ('+this.attrName(r.attr)+')', r.desc||''] : null; }))));
    }
    const factions=[...((A.factions && A.factions.entries && A.factions.entries())||[])];
    list.push(wgEl('div', {'data-el':'MenuStat_faction_layout'}, wgEl('div', {class:'wg-head'}, W('sFaction', 'Factions')),
      factions.length? factions.map(([id, rank])=>{ const f=this.rec('factions', id); return this.row((f && f.n)||id, (f && f.ranks && f.ranks[rank])||''); }) : wgEl('div', null, '-')));
    list.push(this.row(W('sReputation', 'Reputation'), A.reputation|0),
      this.row(W('sBounty', 'Bounty'), S && S.bounty? S.bounty() : 0, 'MenuStat_Bounty_layout'));
    wgSet(win.body, wgEl('div', {style:'display:grid;grid-template-columns:1fr 1fr;gap:10px'}, left, wgEl('div', {'data-el':'MenuStat_scroll_pane'}, list)));
    return win.el;
  },

  /* ---- the magic window ------------------------------------------------------------------- */

  /** The skill of each school, by the effect record's school index (Alteration, Conjuration, Destruction, Illusion, Mysticism, Restoration). */
  SCHOOL_SKILL:[11, 13, 10, 12, 14, 15],
  /** The school a spell is cast by: of its effects', the one where twice the skill less the effect's cost is lowest. */
  spellSchool(A, sp){
    let best=null, low=Infinity;
    for(const e of (sp && sp.fx)||[]){
      const [id, , , range, area, dur, lo, hi]=e, m=this.rec('effects', id); if(!m) continue;
      let x=Math.max(1, dur)*0.1*(+m.cost||0)*0.5*(lo+hi)+area*0.05*(+m.cost||0);
      if(range===2) x*=1.5;
      x*=this.gm('fEffectCostMult', 0.5);
      const skill=this.SCHOOL_SKILL[m.school], d=2*this.skill(A, skill)-x;
      if(d<low){ low=d; best=skill; }
    }
    return best;
  },
  /** The chance to cast the spell `id`, 0..100 as shown: the fight's own (92_wg_combat.js `castChance`), so what the
   *  window says is what a cast rolls against (silence, the fatigue term, the sheet the fight reads). */
  castChance(A, id){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!A || !S || typeof WgCombat!=='object') return 0;
    if(typeof WgPlayFight==='object' && WgPlayFight.sheet) WgPlayFight.sheet(S, A);
    return Math.max(0, Math.min(100, WgCombat.castChance(A, id)));
  },
  /** What the magic window lists: {powers, spells, items} - the character's powers and spells by name, and the carried
   *  items whose enchantment is used (cast once or when used). */
  magicRows(A){
    const powers=[], spells=[], items=[];
    for(const k of (A && A.spells)||[]){
      const sp=this.rec('spells', k); if(!sp) continue;
      if(sp.type===5) powers.push({id:k, name:sp.n||k, sp});
      else if(sp.type===0) spells.push({id:k, name:sp.n||k, sp});
    }
    for(const [id, n] of (A && A.items)||[]){
      if(!n) continue;
      const r=this.item(id), en=r.ench && this.rec('ench', r.ench);
      if(en && (en.type===0 || en.type===2)) items.push({id:String(id).toLowerCase(), name:r.n||id, r, en});
    }
    const by=(a, b)=>a.name.localeCompare(b.name, 'en', {sensitivity:'base'});
    return {powers:powers.sort(by), spells:spells.sort(by), items:items.sort(by)};
  },
  /** The readied magic: {kind:'spell'|'item', id}, or null. Kept on the player (`A.readyMagic`; a spell's id also
   *  in `A.readySpell`), and handed to the fight when it casts (`WgPlayFight.selectSpell`). */
  selectMagic(kind, id){
    const A=this.player(); if(!A) return null;
    const k=String(id||'').toLowerCase();
    A.readyMagic=k? {kind, id:k} : null;
    A.readySpell=k && kind==='spell'? k : null;
    if(typeof WgPlayFight==='object' && WgPlayFight.selectSpell) WgPlayFight.selectSpell(A, A.readyMagic);
    return A.readyMagic;
  },
  effectIcon(e){ const m=this.rec('effects', e[0]); return this.icon(m && m.icon, this.effectText(e)); },
  magic(style){
    const A=this.player(), W=(k, d)=>this.word(k, d), m=this.magicRows(A);
    const win=this.win('MenuMagic', W('sMagicMenu', 'Magic'), style);
    const on=(kind, id)=>A.readyMagic && A.readyMagic.kind===kind && A.readyMagic.id===id;
    const line=(kind, x, right, lines)=>{
      const fx=(x.sp||x.en).fx||[];
      const el=wgEl('div', {class:'wg-pick wg-row'+(on(kind, x.id)? ' on' : ''), 'data-el':'MenuMagic_'+kind, 'data-id':x.id, role:'button'},
        wgEl('span', null, fx[0]? this.effectIcon(fx[0]) : null, ' '+x.name), wgEl('span', null, right));
      el.onclick=()=>{ this.hideTip(); this.selectMagic(kind, x.id); this.draw(); };
      return this.tip(el, lines);
    };
    const out=[];
    const head=(k, d)=>wgEl('div', {class:'wg-head'}, W(k, d));
    if(m.powers.length) out.push(head('sPowers', 'Powers'), m.powers.map(x=>line('spell', x, '', ()=>[x.name].concat((x.sp.fx||[]).map(e=>this.effectText(e))))));
    out.push(wgEl('div', {class:'wg-head wg-row'}, wgEl('span', null, W('sSpells', 'Spells')), wgEl('span', null, W('sCostChance', 'Cost/Chance'))),
      m.spells.map(x=>line('spell', x, (x.sp.cost|0)+'/'+Math.floor(this.castChance(A, x.id)), ()=>[x.name].concat((x.sp.fx||[]).map(e=>this.effectText(e))))));
    if(m.items.length) out.push(head('sMagicItem', 'Magic Items'),
      m.items.map(x=>line('item', x, x.en.type===0? '' : (x.en.cost|0)+'/'+(x.en.charge|0), ()=>this.itemTip(x.id, 1, A))));
    // The effects in force from abilities and the race: shown so a person can read them.
    const abil=[...(A.spells||[])].map(k=>this.rec('spells', k)).filter(sp=>sp && sp.type>=1 && sp.type<=4);
    if(abil.length) out.push(head('sTypeAbility', 'Abilities'), abil.map(sp=>this.tip(wgEl('div', {class:'wg-pick'}, sp.n||sp.id), ()=>[sp.n||sp.id].concat((sp.fx||[]).map(e=>this.effectText(e))))));
    wgSet(win.body, out);
    return win.el;
  },

  /* ---- dialogs ------------------------------------------------------------------------------ */

  _dlg:[],              // the modal windows up, the last on top: [{name, el}]
  /** A modal window over the game (MessageBox, Container, character creation's menus): the world holds under it. */
  dialog(name, title, nodes, style){
    this.prepare(); this.undialog(name);
    const win=this.win(name, title, style||'min-width:320px;max-width:min(92vw,760px);max-height:86vh');
    wgSet(win.body, nodes);
    const back=wgEl('div', {class:'wg-dlg-back', 'data-dlg':name}, win.el);
    document.body.appendChild(back);
    this._dlg.push({name, el:back});
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    return {el:back, body:win.body};
  },
  undialog(name){
    for(let i=this._dlg.length-1;i>=0;i--) if(!name || this._dlg[i].name===name){ this._dlg[i].el.remove(); this._dlg.splice(i, 1); }
    this.hideTip();
  },

  /* ---- MessageBox ---------------------------------------------------------------------------- */

  /** A script's MessageBox with buttons (73_wg_scripts.js `drawMsg`): `m` {text, buttons} or null when answered. */
  message(m, choose){
    if(!m){ if(this._msg){ this._msg=null; this.undialog('MenuMessage'); } return; }
    if(!(typeof WgPlay==='object' && WgPlay.on) || this._msg===m) return;
    this._msg=m;
    const buttons=m.buttons.map((b, i)=>{
      const el=wgEl('button', {'data-el':'MenuMessage_button', 'data-b':i}, b);
      el.onclick=()=>choose(i);
      return el;
    });
    this.dialog('MenuMessage', '', [wgEl('div', {'data-el':'MenuMessage_message', style:'text-align:center;white-space:pre-wrap;margin:6px 10px'}, m.text),
      wgEl('div', {'data-el':'MenuMessage_button_layout', style:'display:flex;flex-direction:column;align-items:center;gap:4px'}, buttons)]);
  },
  _notes:[],
  /** How long a message stays: its length x fMessageTimePerChar seconds, with no minimum (cs-ghidra/r52_misc.md 11). */
  noteTime(text){ return String(text).length*this.gm('fMessageTimePerChar', 0.1)*1000; },
  /** A message box without buttons: three at once, the oldest giving way (`ui_messagePlayer` 0x5f90c0). False
   *  outside Play or before the records are read. */
  notify(text){
    if(!this.D || !(typeof WgPlay==='object' && WgPlay.on) || !String(text).trim()) return false;
    this.styles();
    let box=$('#wgNotes');
    if(!box){ box=wgEl('div', {id:'wgNotes'}); document.body.appendChild(box); }
    const el=wgEl('div', {class:'wg-win', 'data-el':'MenuNotify'}, String(text));
    box.appendChild(el); this._notes.push(el);
    while(this._notes.length>3) this._notes.shift().remove();
    setTimeout(()=>{ el.remove(); const i=this._notes.indexOf(el); if(i>=0) this._notes.splice(i, 1); }, this.noteTime(text));
    return true;
  },

  /* ---- activation: items, containers, the dead ------------------------------------------------ */

  /** What a pick's object is to the menus: 'actor', 'container', 'body', 'item' or null. */
  kindAt(o){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !o || !o.id) return null;
    const id=String(o.id).toLowerCase(), key=o.refKey||o.key, def=S.actorDefs && S.actorDefs.get(id);
    if(def && def.tag==='CONT') return 'container';
    if(def){ const A=S.actors && S.actors.get(key); return A && A.dead? 'body' : 'actor'; }
    const r=this.rec('items', id);
    return r && !(r.t==='LIGH' && !r.carry)? 'item' : null;
  },
  tipFor(o){
    const k=this.kindAt(o); if(!k || k==='actor') return null;
    const locked=typeof WgPlay==='object' && WgPlay.isLocked && WgPlay.isLocked(o)? ['Locked'] : [];
    if(k==='item') return this.itemTip(String(o.id).toLowerCase(), 1, this.player()).slice(0, 1).concat(locked);
    return [o.name||o.id].concat(locked);
  },
  /** Whether the object's script asks OnActivate: then the script decides what activating does. */
  scripted(inst){
    const S=WgScripts, sc=inst && S.parsed && S.parsed.get(String(inst.script).toLowerCase());
    return !!sc && !sc.error && JSON.stringify(sc.body||[]).toLowerCase().includes('"onactivate"');
  },
  /** The Activate key on an object: true when the menus took it. */
  activate(o){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !o || this.holds()) return false;
    const key=o.refKey||o.key, inst=S.inst && S.inst.get(key);
    if(inst && this.scripted(inst)){ inst._activate=true; this._asked=Object.assign({}, o, {key}); return true; }
    return this.open_(o);
  },
  /** The default activation (also a script's `Activate` on itself): the container, the body or the item taken. */
  open_(o){
    const k=this.kindAt(o);
    if(!k || k==='actor') return false;
    if(typeof WgPlay==='object' && WgPlay.isLocked && WgPlay.isLocked(o)){ this.say('Locked'); return true; }
    if(k==='item') this.take(o); else this.container(o);
    return true;
  },
  /** A script's `Activate` on the object the player last activated. */
  scriptActivate(t){
    const o=this._asked; if(!o || !t || t.key!==o.key) return false;
    this._asked=null;
    if(o.door && typeof WgPlay==='object' && WgPlay.leads && WgPlay.leads(o.door)){ WgPlay.goDoor(o.door, o.doorDef); return true; }
    return this.open_(o) || (typeof WgTalk==='object' && !!WgTalk.activate(o));
  },
  /** Gold's piles all count as gold_001. */
  stack(id){ const m=/^gold_(\d+)$/.exec(id); return m? ['gold_001', Math.max(1, +m[1])] : [id, 1]; },
  /** A thing lying in the world into the pack. */
  async take(o){
    const A=this.player(), S=WgScripts, key=o.refKey||o.key; if(!A || !key || S.disabled.has(key)) return false;
    const [id, n]=this.stack(String(o.id).toLowerCase());
    const owner=await this.ownerOf(o);
    if(S.disabled.has(key)) return false;
    S.disabled.add(key); if(S.deleted) S.deleted.add(key); S._dirtyScene=true;
    A.items.set(id, (A.items.get(id)||0)+n);
    const inst=S.inst && S.inst.get(key); if(inst) inst._pcAdded=true;
    if(owner) this.theft(+this.item(id).v||0);
    this.encumber(A);
    return true;
  },
  theft(value){ const S=WgScripts; if(!(value>0) || !S.commitCrime) return; if(typeof WgPlayFight==='object') WgPlayFight.everyone(S); S.commitCrime('Theft', {value}); },
  /** Who owns a placed thing, from the cell's records, or '' (the player's own and a faction of theirs are no theft). */
  async ownerOf(o){
    // The reference's own fields when the program has them: a faction's and its rank, the owner's global.
    if(typeof WgPlayFight==='object'){ const d=await WgPlayFight.refData(o); if(d.owner || d.faction) return WgPlayFight.owned(this.player(), d)? d.owner||d.faction : ''; }
    const S=WgScripts, key=o.refKey||o.key, cell=S.inst && S.inst.get(key) && S.inst.get(key).cell;
    const c=((App._scene && App._scene.cells)||[]).find(c=>(c.refs||[]).some(r=>r && r.key===key));
    const name=c? (c.kind==='int'? c.name : c.gx+','+c.gy) : cell;
    if(!name || typeof listCellRefs!=='function') return '';
    try{
      this._refs=this._refs||new Map();
      if(!this._refs.has(name)) this._refs.set(name, listCellRefs(name));
      const list=await this._refs.get(name);
      const pos=o.pos||((S.refByKey && S.refByKey(key))||{}).pos;
      const row=list.rows.find(r=>r[0]===key) || list.rows.find(r=>String(r[1]).toLowerCase()===String(o.id).toLowerCase() && pos && Math.hypot(r[3][0]-pos[0], r[3][1]-pos[1], r[3][2]-pos[2])<2);
      const owner=String((row && row[5])||'').trim(), who=owner.toLowerCase(), A=this.player();
      return !owner || who==='player' || (A.factions && A.factions.has && A.factions.has(who))? '' : owner;
    }catch(_){ return ''; }
  },
  /** The Container menu: what it holds on one side, the pack on the other; a click moves a stack (Ctrl: one). */
  async container(o){
    const S=WgScripts, key=o.refKey||o.key, id=String(o.id).toLowerCase();
    const C=(S.inst && S.inst.get(key) && S.actorOf(S.inst.get(key), true)) || S.actorOf({key, id}, true);
    if(!C) return false;
    const body=this.kindAt(o)==='body', owner=body? '' : await this.ownerOf(o);
    await this.load();
    this.rollLists(C);
    this._cont={C, name:o.name||o.id, body, owner};
    this.drawContainer();
    return true;
  },
  rand(){ return Math.random(); },
  /** One roll of a leveled list (`levi` items, `levc` creatures) for a player of `level`: none by its chance; of the
   *  entries up to the level only the highest, unless the list takes all (LEVI flag 2, LEVC flag 1). An id that is no
   *  list is itself. Null for nothing. */
  rollList(table, id, level, rand, depth){
    const k=String(id).toLowerCase(), x=this.rec(table, k);
    if(!x) return k;
    if((depth||0)>8 || rand()*100<x.chanceNone) return null;
    let open=(x.list||[]).filter(e=>e[1]<=level);
    if(!open.length) return null;
    if(!(x.flags&(table==='levi'? 2 : 1))){ const top=Math.max(...open.map(e=>e[1])); open=open.filter(e=>e[1]===top); }
    return this.rollList(table, open[Math.floor(rand()*open.length)][0], level, rand, (depth||0)+1);
  },
  /** A container's leveled lists made into items, at its first opening: one roll for the whole count, or one each
   *  (flag 1). What is rolled stays with the container. */
  rollLists(C){
    const level=+(this.player()||{}).level||1;
    for(const [id, signed] of [...C.items]){
      const x=this.rec('levi', id); if(!x) continue;
      C.items.delete(id);
      const n=Math.abs(signed|0), each=!!(x.flags&1);
      let got=null;
      for(let i=0; i<n; i++){
        if(i===0 || each) got=this.rollList('levi', id, level, ()=>this.rand());
        if(got) C.items.set(got, Math.abs(C.items.get(got)|0)+1);
      }
    }
  },
  /** Moves `n` of `id` out of the container (`take`) or into it. A container has no capacity check yet but its own. */
  move(id, n, take){
    const c=this._cont, A=this.player(); if(!c) return false;
    const from=take? c.C.items : A.items, to=take? A.items : c.C.items;
    const have=Math.abs(from.get(id)|0), count=Math.max(0, Math.min(have, n|0)); if(!count) return false;
    if(count>=have){ from.delete(id); if(!take) A.equipped.delete(id); } else from.set(id, have-count);
    const [to_id, each]=take? this.stack(id) : [id, 1];
    to.set(to_id, Math.abs(to.get(to_id)|0)+count*each);
    if(take && c.owner) this.theft(+this.item(id).v||0);
    this.applyGear(A);
    return true;
  },
  drawContainer(){
    const c=this._cont; if(!c) return;
    const A=this.player(), W=(k, d)=>this.word(k, d);
    const grid=(items, take, el)=>{
      const g=wgEl('div', {class:'wg-grid', 'data-el':el, style:'width:300px;min-height:120px;max-height:40vh;overflow:auto;border:1px solid #6d5f3d'});
      for(const it of this.rows({items, equipped:take? new Set() : A.equipped}, 'all', {by:'name'})){
        if(it.r.unknown) continue;   // an id the load order's records lack
        const cell=wgEl('div', {class:'wg-cell'+(it.equipped? ' on' : ''), 'data-el':'MenuContents_Thing', 'data-id':it.id, 'data-take':take? '1' : '0', role:'button', 'aria-label':it.name},
          this.icon(it.r.icon, it.name), it.count>1? wgEl('span', {class:'n'}, String(it.count)) : null);
        cell.onclick=e=>{ this.hideTip(); this.move(it.id, e.ctrlKey? 1 : it.count, take); this.drawContainer(); };
        g.appendChild(this.tip(cell, ()=>this.itemTip(it.id, it.count, A)));
      }
      return g;
    };
    const all=wgEl('button', {'data-el':'MenuContents_takeallbutton'}, W('sTakeAll', 'Take All'));
    all.onclick=()=>{ for(const [id, n] of [...c.C.items]) if(!this.item(id).unknown) this.move(id, Math.abs(n), true); this.closeContainer(); };
    const close=wgEl('button', {'data-el':'MenuContents_closebutton'}, W('sClose', 'Close'));
    close.onclick=()=>this.closeContainer();
    const bar=wgEl('div', {class:'wg-wbar', 'data-el':'MenuContents_EncumbranceBar'},
      wgEl('i', {style:'width:'+Math.min(100, 100*this.burden(A)/Math.max(1, this.capacity(A)))+'%'}), wgEl('span', null, Math.floor(this.burden(A))+' / '+Math.floor(this.capacity(A))));
    this.dialog('MenuContents', c.name, [
      wgEl('div', {style:'display:flex;gap:10px;flex-wrap:wrap'},
        wgEl('div', null, c.owner? wgEl('div', {style:'color:#c8503c'}, W('sOwned', 'Owned')) : null, grid(c.C.items, true, 'MenuContents_scrollpane')),
        wgEl('div', null, bar, grid(A.items, false, 'MenuInventory_scrollpane'))),
      wgEl('div', {style:'display:flex;justify-content:flex-end;gap:8px;margin-top:6px'}, all, close)]);
  },
  closeContainer(){ this._cont=null; this.undialog('MenuContents'); },

  /* ---- the map -------------------------------------------------------------------------------- */

  mapMode:'local', mapZoom:{local:1, world:1},
  /** Where a world position falls on a map of `w` x `h` pixels centered on (cx, cy) at `scale` pixels a unit; north up. */
  mapPoint(pos, center, scale, w, h){ return [w/2+(pos[0]-center[0])*scale, h/2-(pos[1]-center[1])*scale]; },
  playerPlace(){
    const S=typeof WgScripts==='object'? WgScripts : null, R=App.R, sc=App._scene;
    const pos=S && S.posOf? S.posOf({player:true}) : [0, 0, 0];
    const c=sc && sc.centre, inside=!!(c && c.kind==='int');
    const heading=R && R.cam && typeof WgPlay==='object' && WgPlay.headingFor? WgPlay.headingFor(R.cam.az) : 0;
    const name=inside? String(c.name||'') : String((((sc && sc.cells)||[]).find(k=>k.gx===Math.floor(pos[0]/8192) && k.gy===Math.floor(pos[1]/8192))||{}).name||'');
    return {pos, inside, heading, name};
  },
  map(style){
    const W=(k, d)=>this.word(k, d), at=this.playerPlace();
    const world=this.mapMode==='world';
    const win=this.win('MenuMap', at.name||(at.inside? '' : W('sDefaultCellname', 'Wilderness')), style);
    const cv=wgEl('canvas', {width:420, height:300, 'data-el':world? 'MenuMap_world' : 'MenuMap_local', style:'width:100%;background:#1b2a33;cursor:pointer'});
    const sw=wgEl('button', {'data-el':'MenuMap_switch', style:'align-self:flex-end'}, world? W('sLocal', 'Local') : W('sWorld', 'World'));
    sw.onclick=()=>{ this.mapMode=world? 'local' : 'world'; this.draw(); };
    cv.addEventListener('wheel', e=>{ e.preventDefault(); const m=this.mapMode;
      this.mapZoom[m]=Math.max(0.25, Math.min(8, this.mapZoom[m]*(e.deltaY<0? 1.25 : 0.8))); this.paintMap(cv); }, {passive:false});
    wgSet(win.body, wgEl('div', {'data-el':'MenuMap_panel', style:'display:flex;flex-direction:column;gap:3px'},
      wgEl('div', {'data-el':world? 'MenuMap_world_pane' : 'MenuMap_map_pane'}, cv), sw,
      wgEl('span', {'data-el':world? 'MenuMap_world_player' : 'MenuMap_local_player', hidden:''})));
    this.paintMap(cv);
    // The world's tiles may still be on their way.
    if(typeof CellMap==='object' && CellMap.load && !(CellMap.world && CellMap.world.done)) CellMap.load().then(()=>{ if(this.open) this.paintMap(cv); }).catch(()=>{});
    return win.el;
  },
  /** The map's picture: the world's cell tiles (the cell map's own, 31_cellmap.js), in an interior the placed things;
   *  the doors, and the player as an arrow along the heading. */
  paintMap(cv){
    const g=cv.getContext && cv.getContext('2d'); if(!g) return false;
    const w=cv.width, h=cv.height, at=this.playerPlace(), world=this.mapMode==='world', C=8192;
    g.clearRect(0, 0, w, h);
    const inside=at.inside && !world;
    // Local: about three cells across outdoors, 3000 units indoors. World: forty cells across.
    const scale=(world? w/(40*C) : inside? w/3000 : w/(3*C))*this.mapZoom[this.mapMode];
    const tiles=typeof CellMap==='object' && CellMap.world && CellMap.world.tiles;
    let center=at.pos;
    if(world && at.inside) center=this._lastOutside||[0, 0, 0];
    else if(!at.inside) this._lastOutside=at.pos.slice();
    if(!inside && tiles){
      const x0=Math.floor((center[0]-w/2/scale)/C), x1=Math.floor((center[0]+w/2/scale)/C);
      const y0=Math.floor((center[1]-h/2/scale)/C), y1=Math.floor((center[1]+h/2/scale)/C);
      for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
        const bm=tiles.get(x+','+y); if(!bm) continue;
        const p=this.mapPoint([x*C, (y+1)*C], center, scale, w, h);
        g.drawImage(bm, p[0], p[1], C*scale+0.5, C*scale+0.5);
      }
    }
    if(!world){
      for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]){
        if(!r || !r.pos) continue;
        if(r.door){ const p=this.mapPoint(r.pos, center, scale, w, h); g.fillStyle='#e0c060'; g.fillRect(p[0]-3, p[1]-3, 6, 6); }
        else if(inside){ const p=this.mapPoint(r.pos, center, scale, w, h); g.fillStyle='rgba(202,165,96,.35)'; g.fillRect(p[0]-1.5, p[1]-1.5, 3, 3); }
      }
    }
    const p=this.mapPoint(world && at.inside? center : at.pos, center, scale, w, h);
    g.save(); g.translate(p[0], p[1]); g.rotate(at.heading);
    g.fillStyle='#fff'; g.strokeStyle='#000';
    g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
    return true;
  },

  /* ---- Menu Mode --------------------------------------------------------------------------- */

  /** Whether a window of Play's is up, so that the world holds still and the body stands. */
  holds(){ return this.open || this._dlg.length>0 || !!(typeof WgChargen==='object' && WgChargen.menu); },
  /** The windows Menu Mode shows, by the allowed flags: [builder, style]. */
  /** Menu Mode's windows: the builder (and its allowed flag) and where each first stands, as fractions of the screen
   *  [left, top, width, height]. The player moves them by the title and sizes them by the corner; the game keeps the
   *  same in Morrowind.ini's [MenuStates] (cs-ghidra/r50_ui.md 1), whose numbers are not read yet, so these are the
   *  Preview's own arrangement and are kept in the browser. */
  WINDOWS:[['stats', [0.01, 0.01, 0.34, 0.52]], ['map', [0.36, 0.01, 0.31, 0.52]], ['inventory', [0.01, 0.55, 0.66, 0.44]], ['magic', [0.68, 0.02, 0.31, 0.97]]],
  MIN:[0.16, 0.18],     // no window smaller than this (width, height)
  rects(){
    if(!this._rects){
      this._rects={};
      try{ const saved=JSON.parse(localStorage.getItem('wgPlayWindows')||'{}'); for(const [k, r] of Object.entries(saved||{})) if(Array.isArray(r) && r.length===4 && r.every(Number.isFinite)) this._rects[k]=this.fitRect(r); }catch(_){}
    }
    return this._rects;
  },
  /** A rectangle kept on the screen and no smaller than the least. */
  fitRect(r){
    const w=Math.max(this.MIN[0], Math.min(1, r[2])), h=Math.max(this.MIN[1], Math.min(1, r[3]));
    return [Math.max(0, Math.min(1-w, r[0])), Math.max(0, Math.min(1-h, r[1])), w, h];
  },
  place(el, r){ const pc=v=>(Math.round(v*10000)/100)+'%'; el.style.left=pc(r[0]); el.style.top=pc(r[1]); el.style.width=pc(r[2]); el.style.height=pc(r[3]); },
  /** A window placed, its title made the handle that moves it and a corner that sizes it. */
  movable(key, el, first){
    this.place(el, this.rects()[key]||first);
    const grip=wgEl('div', {class:'wg-grip', 'data-grip':key});
    el.appendChild(grip);
    const drag=(e, size)=>{
      if(e.button) return;
      e.preventDefault();
      const box=this._el, W=box.clientWidth||window.innerWidth, H=box.clientHeight||window.innerHeight;
      const from=(this.rects()[key]||first).slice(), x=e.clientX, y=e.clientY;
      const move=m=>{
        const dx=(m.clientX-x)/W, dy=(m.clientY-y)/H;
        const to=size? [from[0], from[1], Math.min(from[2]+dx, 1-from[0]), Math.min(from[3]+dy, 1-from[1])] : [from[0]+dx, from[1]+dy, from[2], from[3]];
        const r=this.fitRect(to); this.rects()[key]=r;
        const live=box.querySelector('[data-grip="'+key+'"]'); if(live) this.place(live.parentNode, r);
      };
      const up=()=>{
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        try{ localStorage.setItem('wgPlayWindows', JSON.stringify(this.rects())); }catch(_){}
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
    const title=el.querySelector('.mt');
    title.addEventListener('pointerdown', e=>drag(e, false));
    grip.addEventListener('pointerdown', e=>drag(e, true));
    return el;
  },
  async show(){
    if(this.open) return true;
    if(typeof WgTalk==='object' && WgTalk.open) return false;
    if(typeof WgChargen==='object' && WgChargen.menu) return false;
    if(!await this.load()){ this.say('The menus need the load order\'s records, and none could be read.'); return false; }
    if(!this.WINDOWS.some(([k])=>this.allowed[k])) return false;
    this.prepare();
    this.open=true;
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    this.draw();
    return true;
  },
  close(){
    this.open=false; this.hideTip();
    if(this._el) this._el.hidden=true;
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    if(typeof WgPlaySvc==='object' && WgPlaySvc.toolId) WgPlaySvc.hide();
  },
  toggle(){ if(this.open){ this.close(); return Promise.resolve(false); } return this.show(); },
  draw(){
    if(!this.open) return;
    let root=this._el;
    if(!root){ root=this._el=wgEl('div', {id:'wgMenus'}); document.body.appendChild(root); }
    root.hidden=false;
    // Each window's scroll kept over a redraw.
    const at=new Map([...root.querySelectorAll('.wg-win')].map(w=>[w.dataset.el, w.querySelector('.body').scrollTop]));
    const wins=this.WINDOWS.filter(([k])=>this.allowed[k]).map(([k, first])=>this.movable(k, this[k](), first));
    wgSet(root, wins);
    for(const w of wins){ const t=at.get(w.dataset.el); if(t) w.querySelector('.body').scrollTop=t; }
  },

  /* ---- hooks from Play ----------------------------------------------------------------------- */

  /** Play entered: the records read ahead, the Menu Mode button listened for. */
  begin(){
    this.end();
    this.load().then(()=>this.encumber());
    const button=()=>{ const m=(typeof WgPlay==='object' && WgPlay.mouseOf)? WgPlay.mouseOf('menu') : 1; return m<0? -1 : [0, 2, 1][m]!=null? [0, 2, 1][m] : m; };
    this._md=e=>{
      // Pressed while another button is down, it comes as a pointermove that names it.
      const b=button();
      if(!WgPlay.on || b<0 || e.button!==b || !(e.buttons&[1, 4, 2][b])) return;
      const inUi=e.target && e.target.closest && e.target.closest('#wgPlayCard, #wgTalk, .wg-dlg-back, header, #toolbar');
      if(inUi) return;
      e.preventDefault(); e.stopPropagation();
      this.toggle();
    };
    this._cm=e=>{ if(typeof WgPlay==='object' && WgPlay.on && WgPlay.session && WgPlay.session.started) e.preventDefault(); };
    this._key=e=>{
      const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA')) return;
      if(e.code==='Escape' && this.open){ e.preventDefault(); e.stopPropagation(); this.close(); return; }
      const code=(typeof WgPlay==='object' && WgPlay.codeOf)? WgPlay.codeOf('menu') : null;
      if(code && e.code===code && !e.repeat){ e.preventDefault(); this.toggle(); }
    };
    window.addEventListener('pointerdown', this._md, true); window.addEventListener('pointermove', this._md, true);
    window.addEventListener('contextmenu', this._cm, true);
    window.addEventListener('keydown', this._key, true);
  },
  end(){
    if(this._md){ window.removeEventListener('pointerdown', this._md, true); window.removeEventListener('pointermove', this._md, true); }
    if(this._cm) window.removeEventListener('contextmenu', this._cm, true);
    if(this._key) window.removeEventListener('keydown', this._key, true);
    this._md=this._cm=this._key=null;
    this.close();
    if(typeof WgPlayRest==='object') WgPlayRest.end();
    this._msg=null; this._cont=null; this.undialog();
    while(this._notes.length) this._notes.shift().remove();
  },
  /** Another install or load order: the records are read again. */
  forget(){ this.D=null; this._refs=null; this._art.clear(); this._font=undefined; this._frame=undefined; },
};
