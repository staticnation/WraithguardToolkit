/* =====================================================================================
   Wraithguard: Play's crafting windows (PLAY_PLAN.md P4, P5): Alchemy, Spellmaking and
   Enchanting, Soultrap's gem, and the records the player makes.

   - Alchemy opens from an apparatus clicked in the pack, as in the game, and for a Lua mod's
     `Alchemy` mode. The window has the game's parts (the element names of its UI id stubs
     0x598d00-0x599020, cs-ghidra/archive/r46_tables.md Table A): the four apparatus slots, the
     ingredient slots, the created effects, the potion's name, Create and Cancel.
   - `AttemptPotionBrew` 0x59c030 is NOT read (cs-ghidra/player_and_progress.md 8.4 names it and
     its Alchemy use at 0x59d187): the numbers below are Play's guess after OpenMW's
     AlchemyManager and UESP, each marked on the Fidelity card and in TODO.md's Ghidra list.
     The strength x = (Alchemy + 0.1 Intelligence + 0.1 Luck) x the mortar's quality x
     fPotionStrengthMult; each effect two ingredients share gets magnitude x / fPotionT1MagMult /
     its base cost and duration x / fPotionT1DurMult / its base cost, the retort (good effects),
     alembic (harmful ones) and calcinator adding or dividing; the value x x iAlchemyMod; the
     roll a d100 over Alchemy + 0.1 Intelligence + 0.1 Luck fails.
   - A potion made is a record of Play's own (`made`): in the menus' tables, drunk through the pack
     as any potion (95_wg_play_items.js), and kept with the Play session.
   - Spellmaking and Enchanting are services in a conversation (95_wg_play_services.js); one's own
     enchanting opens from a filled soul gem clicked in the pack. The windows have the game's parts
     (`MenuSpellmaking` 0x6205d0, `MenuEnchantment` 0x5c1390, `MenuSetValues` 0x61a3d0). The running
     cost, the prices and one's own chance are the exe's as read (cs-ghidra/items_services_and_lists.md
     12, M); the success roll, the effect list, the sliders' ranges, the cast types and the made
     item's numbers are guesses after OpenMW (TODO.md). Made spells cast, and made enchantments cast,
     strike and are worn, through the fight as the load order's do.
   - Soultrap: a creature dying under it fills its caster's smallest empty gem that holds its soul
     (cs-ghidra/magic.md 8.9); the soul rides on that copy (`WgCopies` `s`).

   Words on screen are the install's GMSTs where the game's are known, else OpenMW's names for
   them with English stand-ins. Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlayCraft={
  /** What the player made: records by table, as the menus keep them (`items`, `spells`, `ench`). */
  made:{items:{}, spells:{}, ench:{}},

  /* ---- the shared parts ---------------------------------------------------------------------- */

  M(){ return typeof WgMenus==='object'? WgMenus : null; },
  S(){ return typeof WgScripts==='object'? WgScripts : null; },
  /** A game setting: the load order's, else `dflt`. */
  gm(name, dflt){ const M=this.M(); return M && M.gm? M.gm(name, dflt) : dflt; },
  word(k, d){ const M=this.M(); return M && M.word? M.word(k, d) : d; },
  r100(){ return typeof WgCombat==='object' && WgCombat.r100? WgCombat.r100() : Math.floor(Math.random()*100); },
  say(text){ const M=this.M(); if(M && M.say) M.say(text); },
  sound(id){ if(typeof WgPlay==='object' && WgPlay.sound) WgPlay.sound(id); },
  used(skill, action){ if(typeof WgPlayFight==='object' && WgPlayFight.used) WgPlayFight.used(skill, action); },
  /** The player's skill and attribute now: the fight's sheet where the Scripts have one, else the menus'. */
  stats(A){ const S=this.S(); return S && S.statsOf? S.statsOf(A) : null; },
  skill(A, i){ const st=this.stats(A); if(st && st.skill) return +st.skill[i]||0; const M=this.M(); return M? M.skill(A, i) : 0; },
  attr(A, i){ const st=this.stats(A); if(st && st.attr) return +st.attr[i]||0; const M=this.M(); return M? M.attr(A, i) : 0; },
  /** An effect's MGEF row ({school, cost, flags}), or null. */
  mgef(e){ const M=this.M(); return M? M.rec('effects', String(e)) : null; },

  /** The made records into the menus' tables (`WgMenus.load` calls it when it reads them). */
  into(D){
    if(!D) return D;
    for(const t of Object.keys(this.made)){ const T=D[t]||(D[t]={}); for(const [k, r] of Object.entries(this.made[t])) T[k]=r; }
    this.fight();
    return D;
  },
  /** A made record kept, and put where the menus read it. */
  remember(table, id, rec){
    const k=String(id).toLowerCase();
    this.made[table][k]=rec;
    const M=this.M(); if(M && M.D){ const T=M.D[table]||(M.D[table]={}); T[k]=rec; }
    return k;
  },
  /** A new id of Play's for a made record (`wg_<kind>_<n>`), one no table has yet. */
  newId(kind){
    const M=this.M(), D=(M && M.D)||{};
    for(let n=1;;n++){ const k='wg_'+kind+'_'+n; if(!['items', 'spells', 'ench'].some(t=>(D[t] && D[t][k]) || this.made[t][k])) return k; }
  },
  /** For the session (95_wg_play.js `saveSession`, `restoreSession`). */
  save(){ return JSON.parse(JSON.stringify(this.made)); },
  load(m){
    if(!m || typeof m!=='object') return;
    for(const t of Object.keys(this.made)) if(m[t] && typeof m[t]==='object') for(const [k, r] of Object.entries(m[t])) if(r && typeof r==='object') this.remember(t, k, r);
  },

  /* ---- Alchemy: the pure parts ----------------------------------------------------------------- */

  /** APPA's type (AADT +0): 0 mortar and pestle, 1 alembic, 2 calcinator, 3 retort. */
  TOOLS:['mortar', 'alembic', 'calcinator', 'retort'],
  /** The apparatus the window takes: of each type the best quality carried, by quality then id (Play's guess after OpenMW,
   *  which fills each slot with the best; how the game fills them is not read). [{id, q} or null] x 4. */
  tools(A){
    const M=this.M(), out=[null, null, null, null];
    for(const [id, n] of (A && A.items)||[]){
      if(!Math.abs(n|0)) continue;
      const k=String(id).toLowerCase(), r=M.item(k); if(r.t!=='APPA') continue;
      const t=r.st|0, q=+r.quality||0; if(!(t>=0 && t<4)) continue;
      const b=out[t]; if(!b || q>b.q || (q===b.q && k<b.id)) out[t]={id:k, q};
    }
    return out;
  },
  /** How many of an ingredient's effects the player knows: Alchemy / fWortChanceValue, cut down (OpenMW's rule; the
   *  game's is not read). */
  known(A){ return Math.max(0, Math.floor(this.skill(A, 16)/(this.gm('fWortChanceValue', 15)||15))); },
  /** An ingredient's effects, in order: {e, skill, attr, key}. The key tells two effects apart by their skill or attribute
   *  where the effect names one (MGEF flags 0x1 skill, 0x2 attribute; without MGEF, by what the ingredient gives). */
  effectsOf(id){
    const M=this.M(), r=M.item(id), g=r.ingr; if(r.t!=='INGR' || !Array.isArray(g)) return [];
    const out=[];
    for(let i=0;i<4;i++){
      const e=+((g[0]||[])[i]); if(!(e>=0)) continue;
      const sk=+((g[1]||[])[i]), at=+((g[2]||[])[i]), m=this.mgef(e), f=m? m.flags|0 : (sk>=0? 1 : at>=0? 2 : 0);
      const skill=(f&1) && sk>=0? sk : -1, attr=(f&2) && at>=0? at : -1;
      out.push({e, skill, attr, key:e+':'+(skill>=0? 's'+skill : attr>=0? 'a'+attr : ''), at:i});
    }
    return out;
  },
  /** The effects the potion would have: each one at least two different ingredients share, in the order first met. Every
   *  shared effect counts, known or not (Play's guess after OpenMW: whether the game leaves out the unknown is not read). */
  common(ids){
    const seen=new Map(), order=[];
    for(const id of [...new Set(ids.map(x=>String(x).toLowerCase()))]) for(const x of this.effectsOf(id)){
      if(!seen.has(x.key)){ seen.set(x.key, {x, n:0}); order.push(x.key); }
      seen.get(x.key).n++;
    }
    return order.filter(k=>seen.get(k).n>=2).map(k=>seen.get(k).x);
  },
  /** Alchemy + 0.1 Intelligence + 0.1 Luck: the roll's chance, and the strength before the mortar (OpenMW's
   *  `getAlchemyFactor`; no fatigue term). */
  factor(A){ return this.skill(A, 16)+0.1*this.attr(A, 1)+0.1*this.attr(A, 7); },
  /** The retort (a good effect) or alembic (a harmful one, MGEF flag 0x10) and the calcinator on a magnitude or duration
   *  (OpenMW's `applyTools`): the retort adds its quality; the alembic alone divides by twice its quality; the calcinator
   *  alone adds its quality; the calcinator with either adds both. */
  applyTools(flags, v, T){
    const neg=!!(flags&0x10), tool=neg? T[1] : T[3], calc=T[2];
    const setup=(tool? 1 : 0)+(calc? 2 : 0); if(!setup) return v;
    const tq=tool? tool.q : 0, cq=calc? calc.q : 0;
    const q=setup===1? (neg? 2*tq : tq) : setup===2? cq : cq+tq;
    if(setup===3 || !neg) return v+q;
    return q>0? v/q : v;
  },
  /** The potion these ingredients and apparatus make for this player: {value, weight, effects} with each effect as playdata
   *  keeps a potion's ([effect, skill, attribute, range 0 (self), area 0, duration, magnitude, magnitude]); an effect whose
   *  magnitude or duration rounds to 0 is left out. Null with no mortar. Pure but for the records it reads. */
  brew(A, ids, T){
    T=T||this.tools(A);
    if(!T[0]) return null;
    const x=this.factor(A)*T[0].q*this.gm('fPotionStrengthMult', 0.5);
    const magMult=this.gm('fPotionT1MagMult', 1.5)||1.5, durMult=this.gm('fPotionT1DurMult', 0.5)||0.5;
    const effects=[];
    for(const fx of this.common(ids)){
      const m=this.mgef(fx.e), base=m? +m.cost||0 : 0, flags=m? m.flags|0 : 0;
      if(!(base>0)) continue;   // OpenMW skips an effect with no cost (it would divide by 0)
      const noMag=!!(flags&0x8), noDur=!!(flags&0x4);
      let mag=noMag? 1 : x/magMult/base, dur=noDur? 1 : x/durMult/base;
      if(!noMag) mag=this.applyTools(flags, mag, T);
      if(!noDur) dur=this.applyTools(flags, dur, T);
      mag=Math.round(mag); dur=Math.round(dur);
      if(mag>0 && dur>0) effects.push([fx.e, fx.skill, fx.attr, 0, 0, dur, mag, mag]);
    }
    const M=this.M(), list=ids.map(id=>M.item(id)), weight=list.length? list.reduce((s, r)=>s+(+r.w||0), 0)/list.length : 0;
    return {value:Math.trunc(x*this.gm('iAlchemyMod', 2)), weight:Math.round(weight*100)/100, effects};
  },
  /** The potion's look by its value (Play's guess: OpenMW picks one of the six vanilla potions; the game's rule is not read). */
  LOOKS:[[5, 'Bargain'], [15, 'Cheap'], [35, 'Fresh'], [80, 'Standard'], [175, 'Quality'], [Infinity, 'Exclusive']],
  look(value){
    const g=(this.LOOKS.find(([top])=>value<=top)||this.LOOKS[0])[1];
    return {icon:'m\\tx_potion_'+g.toLowerCase()+'_01.tga', model:'m\\Misc_Potion_'+g+'_01.nif'};
  },
  /** The potion's record: one made before with the same name, numbers and effects is used again, so the two stack. */
  potionRecord(name, p){
    const fx=JSON.stringify(p.effects);
    for(const [k, r] of Object.entries(this.made.items)) if(r.t==='ALCH' && r.n===name && r.v===p.value && r.w===p.weight && JSON.stringify(r.fx)===fx) return k;
    const id=this.newId('potion'), L=this.look(p.value);
    return this.remember('items', id, {t:'ALCH', id, n:name, w:p.weight, v:p.value, fx:p.effects.map(e=>e.slice()), icon:L.icon, model:L.model, made:true});
  },

  /* ---- Alchemy: the window ------------------------------------------------------------------- */

  alch:null,            // the window's state while it is up: {slots: ingredient ids (4), name}
  SLOTS:4,
  /** The window up, from an apparatus clicked in the pack (or a mod's mode). False before the records are read or with no
   *  player. */
  async alchemy(){
    const M=this.M(); if(!M) return false;
    await M.load();
    const A=M.player(); if(!A || !M.D) return false;
    if(!this.alch) this.alch={slots:new Array(this.SLOTS).fill(null), name:''};
    this.drawAlchemy();
    this.escape(true);
    return true;
  },
  shownAlchemy(){ const M=this.M(); return !!(M && M._dlg && M._dlg.some(d=>d.name==='MenuAlchemy')); },
  closeAlchemy(){
    this.alch=null; if(!this.shownSelf()) this.escape(false);
    const M=this.M(); if(M) M.undialog('MenuAlchemy');
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
  },
  /** Esc closes the window, as the game's Cancel. */
  escape(on){
    if(this._esc){ window.removeEventListener('keydown', this._esc, true); this._esc=null; }
    if(!on || typeof window!=='object') return;
    this._esc=e=>{
      if(e.code!=='Escape' || e.repeat) return;
      if(this.shownAlchemy()){ e.preventDefault(); e.stopPropagation(); this.closeAlchemy(); }
      else if(this.shownSelf()){ e.preventDefault(); e.stopPropagation(); this.closeSelf(); }
    };
    window.addEventListener('keydown', this._esc, true);
  },
  /** An ingredient put into the first free slot (once each: the game takes one of each kind). */
  addIngredient(id){
    const s=this.alch && this.alch.slots; if(!s) return false;
    const k=String(id).toLowerCase(); if(s.includes(k)) return false;
    const i=s.indexOf(null); if(i<0) return false;
    s[i]=k; return true;
  },
  removeIngredient(i){ const s=this.alch && this.alch.slots; if(!s || !s[i]) return false; s[i]=null; return true; },
  /** The ingredients in the slots that are still carried. */
  chosen(A){ const s=(this.alch && this.alch.slots)||[]; return s.filter(k=>k && Math.abs((A.items.get(k))|0)>0); },
  /** Create: the checks in OpenMW's order and the game's words, then the roll (Play's guess). `roll`: for a test. Answers
   *  'noname', 'nomortar', 'few', 'noeffect', 'failed' or the potion's id. */
  create(name, roll){
    const M=this.M(), A=M.player(); if(!A) return null;
    name=String(name==null? (this.alch && this.alch.name)||'' : name).trim();
    const T=this.tools(A), ids=this.chosen(A);
    if(!name){ this.say(this.word('sNotifyMessage37', 'You must name the potion.')); return 'noname'; }
    if(!T[0]){ this.say(this.word('sNotifyMessage45', 'You need a mortar and pestle to make a potion.')); return 'nomortar'; }
    if(ids.length<2){ this.say(this.word('sNotifyMessage6a', 'You need at least two ingredients to make a potion.')); return 'few'; }
    const p=this.brew(A, ids, T);
    if(!p || !p.effects.length){ this.sound('potion fail'); this.say(this.word('sNotifyMessage8', 'You failed to make a potion.')); return 'noeffect'; }
    // One of each ingredient goes, made or not.
    for(const k of ids) WgCopies.take(A, k, 1, '');
    const n=roll!=null? roll : this.r100();
    let out;
    if(this.factor(A)<n){ this.sound('potion fail'); this.say(this.word('sNotifyMessage8', 'You failed to make a potion.')); out='failed'; }
    else{
      const id=this.potionRecord(name, p);
      WgCopies.give(A, id, 1, null);
      this.sound('potion success'); this.say(this.word('sPotionSuccess', 'You created a potion.'));
      this.used(16, 0);   // Alchemy, use 0 (the call at 0x59d187: which use is not read)
      out=id;
    }
    if(this.alch) this.alch.slots=this.alch.slots.map(k=>k && Math.abs((A.items.get(k))|0)>0? k : null);
    M.encumber(A);
    return out;
  },
  /** One effect as the window lists it: its words, or '?' when the player does not know it on any ingredient in the slots. */
  effectLine(A, e, ids){
    const M=this.M(), n=this.known(A);
    const knew=ids.some(id=>this.effectsOf(id).some(x=>x.at<n && x.e===e[0] && x.skill===e[1] && x.attr===e[2]));
    return knew? M.effectText(e).replace(/ on \S+$/, '') : '?';
  },
  /** An ingredient's tooltip lines past the item's: its effects the player knows, '?' for the rest. */
  ingredientTip(A, id){ const M=this.M(), n=this.known(A); return this.effectsOf(id).map(x=>x.at<n? M.effectText([x.e, x.skill, x.attr, 0, 0, 0, 0, 0]).replace(/ on \S+$/, '') : '?'); },
  drawAlchemy(){
    const M=this.M(), A=M.player(), st=this.alch; if(!M || !A || !st) return;
    const W=(k, d)=>this.word(k, d), T=this.tools(A), ids=this.chosen(A);
    st.slots=st.slots.map(k=>k && ids.includes(k)? k : null);
    const slot=(el, id, label, onclick)=>{
      const r=id? M.item(id) : null;
      const c=wgEl('div', {class:'wg-cell', 'data-el':el, role:'button', title:label+(r? ': '+(r.n||id) : ''), style:'width:42px;height:42px'}, r? M.icon(r.icon) : null);
      if(onclick) c.onclick=onclick;
      return r? M.tip(c, ()=>[label, r.n||id].concat(r.t==='APPA'? [W('sQuality', 'Quality')+': '+(+(+r.quality||0).toFixed(2))] : this.ingredientTip(A, id))) : c;
    };
    const names=[['sMortarPestle', 'Mortar and Pestle'], ['sAlembic', 'Alembic'], ['sCalcinator', 'Calcinator'], ['sRetort', 'Retort']];
    const tools=wgEl('div', {style:'display:flex;gap:4px'}, T.map((t, i)=>slot('MenuAlchemy_'+this.TOOLS[i]+'_slot', t && t.id, W(names[i][0], names[i][1]))));
    const ingr=wgEl('div', {style:'display:flex;gap:4px'}, st.slots.map((k, i)=>slot('MenuAlchemy_ingredient_'+['one', 'two', 'three', 'four'][i], k, W('sIngredients', 'Ingredients'),
      ()=>{ if(this.removeIngredient(i)) this.drawAlchemy(); })));
    const p=T[0] && ids.length>=2? this.brew(A, ids, T) : null;
    const fx=wgEl('div', {class:'gm-box', 'data-el':'MenuAlchemy_effectarea', style:'min-height:70px;padding:2px 4px'},
      (p? p.effects : []).map(e=>wgEl('div', null, this.effectLine(A, e, ids))));
    const name=wgEl('input', {'data-el':'MenuAlchemy_potion_name', value:st.name, style:'flex:1;font:inherit;background:#000;color:var(--wgt-normal,#caa560);border:1px solid #6d5f3d'});
    name.oninput=()=>{ st.name=name.value; };
    const list=M.rows(A, 'all', {by:'name'}).filter(it=>it.r.t==='INGR').map(it=>{
      const c=M.tile('MenuAlchemy_thing', it, {'data-in':st.slots.includes(it.id)? '1' : '0'}, A, ()=>this.ingredientTip(A, it.id));
      c.onclick=()=>{ M.hideTip(); if(this.addIngredient(it.id)) this.drawAlchemy(); };
      return c;
    });
    const make=wgEl('button', {'data-el':'MenuAlchemy_create_button'}, W('sCreate', 'Create'));
    make.onclick=()=>{ this.create(st.name); this.drawAlchemy(); };
    const cancel=wgEl('button', {'data-el':'MenuAlchemy_cancel_button'}, W('sCancel', 'Cancel'));
    cancel.onclick=()=>this.closeAlchemy();
    const head=t=>wgEl('div', {class:'gh', style:'margin:4px 0 2px'}, t);
    M.dialog('MenuAlchemy', W('sSkillAlchemy', 'Alchemy'), [
      head(W('sApparatus', 'Apparatus')), tools,
      head(W('sIngredients', 'Ingredients')), ingr,
      head(W('sCreatedEffects', 'Created Effects')), fx,
      wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:6px 0'}, wgEl('span', null, W('sName', 'Name')), name),
      WgLook.tiles({'data-el':'MenuAlchemy_scrollpane', 'data-keep':'', style:'min-height:96px;max-height:30vh'}, list),
      wgEl('div', {class:'gm-end', style:'display:flex;justify-content:flex-end;gap:6px;margin-top:6px'}, make, cancel)],
      'min-width:360px;max-width:min(92vw,460px);max-height:90vh');
  },

  /* ---- souls (Soultrap's gem, 93_wg_magic.js; cs-ghidra/magic.md 8.9) ------------------------------------------ */

  /** The six soul gems the game fills (only the built-in records, `fillSoulGemForActor` 0x49ac30). */
  GEMS:['misc_soulgem_petty', 'misc_soulgem_lesser', 'misc_soulgem_common', 'misc_soulgem_greater', 'misc_soulgem_grand', 'misc_soulgem_azura'],
  /** A creature's soul value (CREA NPDT +52, `play_data`'s `souls`), 0 for none. */
  soulOf(id){ const M=this.M(), t=M && M.D && M.D.souls; return (t && +t[String(id||'').toLowerCase()])||0; },
  /** Of `C`'s empty gems, the one Soultrap fills with a soul of `soul`: the smallest whose capacity trunc(fSoulGemMult) x its
   *  value holds it [settled; r52_magic]. Its id, or null. */
  gemFor(C, soul){
    const M=this.M(), mult=Math.trunc(this.gm('fSoulGemMult', 3));
    let best=null, low=Infinity;
    for(const id of this.GEMS){
      if(!(Math.abs(((C && C.items && C.items.get(id))|0))>0) || !(WgCopies.state(C, id, C.key!=='player').fresh>0)) continue;
      const cap=mult*(+M.item(id).v||0);
      if(cap>=soul && cap<low){ low=cap; best=id; }
    }
    return best;
  },
  /** A Soultrap on `D` from `x.by` once `D` is dead: the caster's gem filled (one empty copy now holds `D`'s soul); for the
   *  player the Conjuration hit sound and sSoultrapSuccess. True when a gem was filled. */
  trap(S, D, x){
    const C=x && x.by, soul=this.soulOf(D && D.id); if(!C || !C.items || !(soul>0)) return false;
    const gem=this.gemFor(C, soul); if(!gem) return false;
    const bare=C.key!=='player';
    WgCopies.take(C, gem, 1, 'f', bare);
    WgCopies.give(C, gem, 1, [{s:String(D.id).toLowerCase()}]);
    if(C.key==='player'){ this.sound('conjuration hit'); this.say(this.word('sSoultrapSuccess', 'You have trapped a soul.')); }
    if(S && S.say) S.say(D.id, 'do', 'the soul of '+D.id+' fills '+(C.id||C.key)+'\'s '+gem);
    return true;
  },

  /* ---- Spellmaking and Enchanting: the pure parts ------------------------------------------------------------ */

  /** The effects the player can put in a spell (MGEF flag 0x200) or an enchantment (0x400): those of the spells (type 0) it
   *  knows, in the order met (OpenMW's rule; the game's list is not read). Effect ids. */
  knownEffects(A, flag){
    const M=this.M(), out=[];
    for(const k of (A && A.spells)||[]){
      const sp=M.rec('spells', k); if(!sp || (sp.type|0)!==0) continue;
      for(const e of sp.fx||[]){ const m=this.mgef(e[0]); if(m && ((m.flags|0)&flag) && !out.includes(+e[0])) out.push(+e[0]); }
    }
    return out;
  },
  /** The ranges an effect allows (MGEF 0x40 self, 0x80 touch, 0x100 target), less what the cast type refuses: a constant
   *  effect is on self only, one cast on strike never on self (OpenMW's rule, a guess). */
  ranges(e, castType){
    const m=this.mgef(e), f=m? m.flags|0 : 0x1c0;
    let out=[0, 1, 2].filter(r=>f&(0x40<<r));
    if(castType===3) out=out.filter(r=>r===0);
    if(castType===1) out=out.filter(r=>r!==0);
    return out;
  },
  /** An effect as the window starts it: the first range it allows, magnitude 1, duration 1, area 0. */
  newEffect(e, castType){
    const m=this.mgef(e), f=m? m.flags|0 : 0, r=this.ranges(e, castType);
    return {e:+e, skill:(f&1)? 0 : -1, attr:(f&2)? 0 : -1, range:r.length? r[0] : 0, area:0, dur:(f&4) || castType===3? 0 : 1, lo:(f&8)? 0 : 1, hi:(f&8)? 0 : 1};
  },
  /** An effect kept to what the windows allow: magnitude 1 to 100, duration 1 to 1440, area 0 to 50 (OpenMW's sliders, a
   *  guess), none for an effect without them, low at most high. */
  clamp(f, castType){
    const m=this.mgef(f.e), fl=m? m.flags|0 : 0, n=(v, lo, hi)=>Math.max(lo, Math.min(hi, Math.trunc(+v||0)));
    const r=this.ranges(f.e, castType);
    const o=Object.assign({}, f, {range:r.includes(f.range)? f.range : (r[0]||0), area:n(f.area, 0, 50)});
    if(fl&8){ o.lo=0; o.hi=0; } else{ o.lo=n(f.lo, 1, 100); o.hi=n(f.hi, o.lo, 100); }
    o.dur=(fl&4) || castType===3? 0 : n(f.dur, 1, 1440);
    if(!(fl&1)) o.skill=-1; else o.skill=n(f.skill, 0, 26);
    if(!(fl&2)) o.attr=-1; else o.attr=n(f.attr, 0, 7);
    return o;
  },
  /** The running sum the Spellmaking and Enchanting windows show (cs-ghidra/items_services_and_lists.md 12, read in assembly,
   *  M): per effect (b*0.05*A + b*0.1*(lo+hi)*0.5*D) x fEffectCostMult, with area, magnitudes 0 counting as 1; D the
   *  duration + 1 for a spell, the duration (0 as 1) for an enchantment, and for a constant one 100 when area and both
   *  magnitudes are 1, else trunc(fEnchantmentConstantDurationMult); after each effect the total at least 1, and the whole
   *  running total x 1.5 when that effect's range is Target. `castType`: null for a spell. */
  cost(list, castType){
    const mult=this.gm('fEffectCostMult', 0.5);
    let total=0;
    for(const f of list){
      const m=this.mgef(f.e), b=m? +m.cost||0 : 0, A=+f.area||1, lo=+f.lo||1, hi=+f.hi||1;
      let D;
      if(castType==null) D=(+f.dur||0)+1;
      else if(castType===3) D=A===1 && lo===1 && hi===1? 100 : Math.trunc(this.gm('fEnchantmentConstantDurationMult', 100));
      else D=+f.dur||1;
      total=Math.max(1, total+(b*0.05*A+b*0.1*(lo+hi)*0.5*D)*mult);
      if(f.range===2) total*=1.5;
    }
    return total;
  },
  /** An effect as playdata keeps it: [effect, skill, attribute, range, area, duration, least, most]. */
  fx(f){ return [f.e, f.skill, f.attr, f.range, f.area, f.dur, f.lo, f.hi]; },
  /** The same as the fight keeps it: [effect, attribute, range, area, duration, least, most, skill]. */
  fightFx(f){ return [f.e, f.attr, f.range, f.area, f.dur, f.lo, f.hi, f.skill]; },
  /** The made spells and enchantments where the fight reads them (`WgScripts`): its spells, their effects, what an item
   *  casts, and a made item's weapon and armor numbers from the item it was made from. */
  fight(){
    const S=this.S(), M=this.M(); if(!S || !S.spellDefs) return;
    for(const [k, sp] of Object.entries(this.made.spells)) if(!S.spellDefs.has(k)){
      const list=(sp.fx||[]).map(e=>this.fightFx({e:e[0], skill:e[1], attr:e[2], range:e[3], area:e[4], dur:e[5], lo:e[6], hi:e[7]}));
      S.spellDefs.set(k, {kind:sp.type|0, cost:sp.cost|0, flags:sp.flags|0, effects:list});
      if(S.spellFx) S.spellFx.set(k, {kind:sp.type|0, list:list.map(e=>[e[0], e[2], e[4]])});
    }
    for(const [k, en] of Object.entries(this.made.ench)) if(!S.spellDefs.has('ench:'+k)){
      const list=(en.fx||[]).map(e=>this.fightFx({e:e[0], skill:e[1], attr:e[2], range:e[3], area:e[4], dur:e[5], lo:e[6], hi:e[7]}));
      S.spellDefs.set('ench:'+k, {kind:10, type:en.type|0, cost:en.cost|0, charge:en.charge|0, flags:4, effects:list});
      if(S.spellFx) S.spellFx.set('ench:'+k, {kind:10, list:list.map(e=>[e[0], e[2], e[4]])});
    }
    const A=S.actors && S.actors.get('player');
    for(const [k, r] of Object.entries(this.made.items)){
      if(r.ench && S.itemEnch && !S.itemEnch.has(k)) S.itemEnch.set(k, 'ench:'+r.ench);
      const b=r.base; if(!b) continue;
      if(S.weapons && S.weapons.has(b) && !S.weapons.has(k)) S.weapons.set(k, Object.assign({}, S.weapons.get(b), {enchant:true}));
      if(S.armorDefs && S.armorDefs.has(b) && !S.armorDefs.has(k)) S.armorDefs.set(k, S.armorDefs.get(b));
      if(S.itemWeights && S.itemWeights.has(b) && !S.itemWeights.has(k)) S.itemWeights.set(k, S.itemWeights.get(b));
      if(A && A._defs && A._defs.has(b) && !A._defs.has(k)) A._defs.set(k, A._defs.get(b));
      if(A && A._asked) A._asked.add(k);   // the program has no such record to ask about
    }
  },
  /** The spell chance the window shows for a draft: the fight's own (92_wg_combat.js `castChance`) on it, 0..100. */
  chance(A, list, cost){
    const S=this.S(), M=this.M(); if(!S || !S.spellDefs || typeof WgCombat!=='object' || !list.length) return 0;
    if(typeof WgPlayItems==='object') for(const f of list) WgPlayItems.effectInfo(f.e);
    const k='\u0001draft';
    S.spellDefs.set(k, {kind:0, cost:Math.trunc(cost), flags:0, effects:list.map(f=>this.fightFx(f))});
    try{ return Math.floor(M.castChance(A, k)); }finally{ S.spellDefs.delete(k); }
  },
  /** The services' price (95_wg_play_services.js `price`, the speaker's barter formula) of `base` gold, paying. */
  price(base){ return typeof WgPlaySvc==='object' && WgPlaySvc.price? WgPlaySvc.price(base, true) : Math.max(1, Math.trunc(base)); },
  gold(A){ return Math.abs(((A && A.items && A.items.get('gold_001'))|0)); },
  pay(A, n){ const g=this.gold(A)-n; if(g>0) A.items.set('gold_001', g); else A.items.delete('gold_001'); },

  /* ---- Spellmaking (the service; `MenuSpellmaking` 0x6205d0-0x620b10) ------------------------------------------------ */

  /** The window's state: {fx: effects, name, edit: the effect being set or null}. */
  sm:null,
  smStart(){ this.sm={fx:[], name:'', edit:null}; },
  /** Buy: the checks (OpenMW's order and words), the price paid to the speaker, the spell known. `who`: the merchant's gold
   *  holder (95_wg_play_services.js `merchant`), or null. Answers 'noeffect', 'noname', 'gold' or the spell's id. */
  makeSpell(A, st, who){
    const name=String(st.name||'').trim();
    if(!st.fx.length){ this.say(this.word('sNotifyMessage30', 'You must choose at least one effect.')); return 'noeffect'; }
    if(!name){ this.say(this.word('sNotifyMessage10', 'You must give it a name.')); return 'noname'; }
    const total=this.cost(st.fx, null), price=this.price(Math.trunc(this.gm('fSpellMakingValueMult', 7)*total));
    if(this.gold(A)<price){ this.say(this.word('sNotifyMessage18', 'You do not have enough gold.')); return 'gold'; }
    this.pay(A, price);
    if(who){ who.gold=(+who.gold||0)+price; if(typeof WgPlaySvc==='object' && WgPlaySvc.hours) who.stamp=WgPlaySvc.hours(); }
    const id=this.newId('spell');
    this.remember('spells', id, {id, n:name, type:0, cost:Math.trunc(total), flags:0, fx:st.fx.map(f=>this.fx(f)), made:true});
    this.fight();
    (A.spells||(A.spells=new Set())).add(id);
    this.sound('item gold down');
    st.fx=[]; st.name=''; st.edit=null;
    return id;
  },

  /* ---- Enchanting (a service, or the player's own with a filled gem; `MenuEnchantment` 0x5c1390-0x5c18b0) ---------- */

  /** The cast types an item takes: a scroll cast once; arrows, bolts and thrown weapons cast on strike; another weapon on
   *  strike, when used or constant; armor and clothing when used or constant (OpenMW's rule, a guess). */
  castTypes(r){
    if(!r) return [];
    if(r.t==='BOOK') return r.scroll? [0] : [];
    if(r.t==='WEAP') return (r.st|0)>=11? [1] : [1, 2, 3];
    if(r.t==='ARMO' || r.t==='CLOT') return [2, 3];
    return [];
  },
  /** What can be enchanted: carried, not enchanted yet, with enchantment points (its record's `charge`) and a cast type. */
  enchantable(A){
    const M=this.M();
    return M.rows(A, 'all', {by:'name'}).filter(it=>!it.r.ench && (+it.r.charge||0)>0 && this.castTypes(it.r).length && !it.equipped);
  },
  /** The filled soul gems carried: one row for each soul ({key, id, soul: creature id, value}). */
  gems(A){
    const M=this.M(), out=[];
    for(const it of M.rows(A, 'all', {by:'name'})) if(it.d && it.d.s) out.push({key:it.key, id:it.id, soul:it.d.s, value:this.soulOf(it.d.s), it});
    return out;
  },
  /** The item's capacity: its enchantment points x fEnchantmentMult (the one use of that setting, 0x5c5490; cs_editor.md). */
  capacity(r){ return Math.trunc((+((r && r.charge)||0))*this.gm('fEnchantmentMult', 0.1)); },
  /** The chance the player's own enchanting shows: trunc(Enchant - fEnchantmentChanceMult x the total) (r52_services 9, M). */
  selfChance(A, total){ return Math.trunc(this.skill(A, 9)-this.gm('fEnchantmentChanceMult', 3)*total); },
  en:null,               // the window's state: {self, item: key, gem: key, type, fx, name, edit}
  enStart(self, gem){ this.en={self:!!self, item:null, gem:gem||null, type:null, fx:[], name:'', edit:null}; },
  /** Create (self) or Buy (a service): the checks, the roll for one's own (a guess: a d100 under the shown chance succeeds;
   *  `AttemptCreateEnchantedItem` 0x5c3d90 unread), the gem used up (Azura's Star kept, empty: UESP), the item made anew
   *  with its copy's condition. Answers 'noeffect', 'noname', 'nogem', 'noitem', 'toomuch', 'gold', 'failed' or the new
   *  item's id. `roll`: for a test. */
  makeEnchantment(A, st, who, roll){
    const M=this.M(), name=String(st.name||'').trim();
    if(!st.fx.length){ this.say(this.word('sEnchantmentMenu11', 'You must choose at least one effect.')); return 'noeffect'; }
    if(!name){ this.say(this.word('sNotifyMessage10', 'You must give it a name.')); return 'noname'; }
    const gem=st.gem && this.gems(A).find(g=>g.key===st.gem);
    if(!gem){ this.say(this.word('sNotifyMessage52', 'You must choose a soul gem with a soul.')); return 'nogem'; }
    const it=st.item && this.enchantable(A).find(x=>x.key===st.item);
    if(!it){ this.say(this.word('sNotifyMessage11', 'You must choose an item.')); return 'noitem'; }
    const type=this.castTypes(it.r).includes(st.type)? st.type : this.castTypes(it.r)[0];
    const total=this.cost(st.fx, type);
    if(total>this.capacity(it.r)){ this.say(this.word('sNotifyMessage29', 'The enchantment is too powerful for this item.')); return 'toomuch'; }
    const price=st.self? 0 : this.price(Math.trunc(this.gm('fEnchantmentValueMult', 25)*total));
    if(this.gold(A)<price){ this.say(this.word('sNotifyMessage18', 'You do not have enough gold.')); return 'gold'; }
    // The gem goes whatever comes of it; Azura's Star comes back empty.
    const [gid]=WgCopies.split(gem.key), g=WgCopies.take(A, gid, 1, WgCopies.split(gem.key)[1]);
    if(!g.n) return 'nogem';
    if(gid==='misc_soulgem_azura') WgCopies.give(A, gid, 1, null);
    if(price){ this.pay(A, price); if(who){ who.gold=(+who.gold||0)+price; if(typeof WgPlaySvc==='object' && WgPlaySvc.hours) who.stamp=WgPlaySvc.hours(); } }
    if(st.self){
      const n=roll!=null? roll : this.r100();
      if(!(n<this.selfChance(A, total))){
        this.sound('enchant fail'); this.say(this.word('sNotifyMessage34', 'You failed to enchant the item.'));
        st.gem=null; M.encumber(A);
        return 'failed';
      }
    }
    const [bid, at]=WgCopies.split(it.key), got=WgCopies.take(A, bid, 1, at);
    if(!got.n) return 'noitem';
    const eid=this.newId('ench');
    this.remember('ench', eid, {id:eid, type, cost:Math.trunc(total), charge:type===3? 0 : gem.value, fx:st.fx.map(f=>this.fx(f)), made:true});
    const id=this.newId('item'), base=M.item(bid);
    this.remember('items', id, Object.assign({}, base, {id, n:name, ench:eid, made:true, base:bid}));
    this.fight();
    WgCopies.give(A, id, 1, got.ds.map(d=>Object.assign({}, d, {q:null})));
    this.sound('enchant success'); this.say(this.word('sEnchantmentMenu12', 'You have made an enchanted item.'));
    if(st.self) this.used(9, 2);   // Enchant, use 2 (the call at 0x5c4cb6: which use is not read)
    st.fx=[]; st.name=''; st.edit=null; st.item=null; st.gem=null; st.type=null;
    M.encumber(A);
    return id;
  },

  /* ---- the two windows' content ------------------------------------------------------------------------------ */

  SCHOOLS:[['sSchoolAlteration', 'Alteration'], ['sSchoolConjuration', 'Conjuration'], ['sSchoolDestruction', 'Destruction'], ['sSchoolIllusion', 'Illusion'], ['sSchoolMysticism', 'Mysticism'], ['sSchoolRestoration', 'Restoration']],
  effectName(e){ const M=this.M(); return this.word(((M.D && M.D.effectNames)||[])[e]||'', 'Effect '+e); },
  /** The effect list, the chosen effects and the effect being set, into `body`. `pre`: the window's element prefix,
   *  `st` its state, `castType` null for a spell, `redraw` draws the window again. */
  effectsPane(body, pre, st, A, flag, castType, redraw){
    const M=this.M(), W=(k, d)=>this.word(k, d), max=8;
    const avail=this.knownEffects(A, flag).filter(e=>this.ranges(e, castType).length);
    const pick=wgEl('div', {class:'gm-pane', 'data-el':pre+'_EffectsScroll', style:'flex:1;min-height:90px;max-height:24vh'}, avail.map(e=>{
      const a=wgEl('a', {class:'row'+(st.fx.some(f=>f.e===e) || st.fx.length>=max? ' off' : ''), 'data-el':pre+'_Effect', 'data-e':e, style:'display:block;cursor:pointer'}, this.effectName(e));
      a.onclick=()=>{
        // The same effect once (OpenMW's sOnetypeEffectMessage), eight at most (the window's eight effect slots).
        if(st.fx.some(f=>f.e===e)){ this.say(W('sOnetypeEffectMessage', 'This effect has already been added.')); return; }
        if(st.fx.length>=max) return;
        st.edit={i:-1, f:this.newEffect(e, castType)}; redraw();
      };
      return a;
    }));
    const chosen=wgEl('div', {class:'gm-pane', 'data-el':pre+'_EffectinList', style:'flex:1;min-height:90px;max-height:24vh'}, st.fx.map((f, i)=>{
      const a=wgEl('a', {class:'row', 'data-fx':i, style:'display:block;cursor:pointer'}, M.effectText(this.fx(f)));
      a.onclick=()=>{ st.edit={i, f:Object.assign({}, f)}; redraw(); };
      return a;
    }));
    body.appendChild(wgEl('div', {style:'display:flex;gap:6px'}, pick, chosen));
    if(st.edit) body.appendChild(this.editPane(pre, st, castType, redraw));
  },
  /** The effect's values (the game's MenuSetValues): range, magnitude, duration, area, and its skill or attribute. */
  editPane(pre, st, castType, redraw){
    const M=this.M(), W=(k, d)=>this.word(k, d), ed=st.edit, f=ed.f, m=this.mgef(f.e), fl=m? m.flags|0 : 0;
    const num=(key, el, lo, hi)=>{ const i=wgEl('input', {type:'number', min:lo, max:hi, value:f[key], 'data-el':'MenuSetValues_'+el, 'data-v':key, style:'width:64px;font:inherit;background:#000;color:inherit;border:1px solid #6d5f3d'}); i.oninput=()=>{ f[key]=+i.value; }; return i; };
    const sel=(key, el, opts)=>{ const s=wgEl('select', {'data-el':'MenuSetValues_'+el, 'data-v':key}, opts.map(([v, t])=>wgEl('option', Object.assign({value:v}, +f[key]===v? {selected:true} : {}), t))); s.onchange=()=>{ f[key]=+s.value; }; return s; };
    const rows=[wgEl('div', {class:'gh'}, this.effectName(f.e))];
    const row=(label, ...x)=>rows.push(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:90px'}, label), ...x));
    if(fl&1) row(W('sSkill', 'Skill'), sel('skill', 'Skills', M.SKILL_IDS.map((_, i)=>[i, M.skillName(i)])));
    if(fl&2) row(W('sAttribute', 'Attribute'), sel('attr', 'Attribute', M.ATTR_NAMES.map((_, i)=>[i, M.attrName(i)])));
    row(W('sRange', 'Range'), sel('range', 'Range', this.ranges(f.e, castType).map(r=>[r, [W('sRangeSelf', 'Self'), W('sRangeTouch', 'Touch'), W('sRangeTarget', 'Target')][r]])));
    if(!(fl&8)) row(W('sMagnitude', 'Magnitude'), num('lo', 'MagLow', 1, 100), wgEl('span', null, W('sTo', 'to')), num('hi', 'MagHigh', 1, 100));
    if(!(fl&4) && castType!==3) row(W('sDuration', 'Duration'), num('dur', 'duration', 1, 1440));
    row(W('sArea', 'Area'), num('area', 'area', 0, 50));
    const b=(label, el, go)=>{ const x=wgEl('button', {'data-el':'MenuSetValues_'+el}, label); x.onclick=go; return x; };
    const ok=b(W('sOK', 'OK'), 'OkButton', ()=>{ const c=this.clamp(f, castType); if(ed.i<0) st.fx.push(c); else st.fx[ed.i]=c; st.edit=null; redraw(); });
    const del=ed.i>=0? b(W('sDelete', 'Delete'), 'Deletebutton', ()=>{ st.fx.splice(ed.i, 1); st.edit=null; redraw(); }) : null;
    const no=b(W('sCancel', 'Cancel'), 'Cancelbutton', ()=>{ st.edit=null; redraw(); });
    rows.push(wgEl('div', {style:'display:flex;gap:6px;justify-content:flex-end;margin-top:4px'}, ok, del, no));
    return wgEl('div', {class:'gm-box', 'data-el':'MenuSetValues', style:'margin-top:6px;padding:4px'}, rows);
  },
  nameRow(pre, st){
    const W=(k, d)=>this.word(k, d), i=wgEl('input', {'data-el':pre+'_SpellName', value:st.name, style:'flex:1;font:inherit;background:#000;color:inherit;border:1px solid #6d5f3d'});
    i.oninput=()=>{ st.name=i.value; };
    return wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:4px 0'}, wgEl('span', null, W('sName', 'Name')), i);
  },
  /** The Spellmaking service's window body (95_wg_play_services.js `drawSpellmaking`). */
  drawSpellmaking(body, svc){
    const M=this.M(), A=M.player(), W=(k, d)=>this.word(k, d); if(!A) return;
    if(!this.sm) this.smStart();
    const st=this.sm, redraw=()=>svc.draw();
    body.appendChild(this.nameRow('MenuSpellmaking', st));
    this.effectsPane(body, 'MenuSpellmaking', st, A, 0x200, null, redraw);
    const total=this.cost(st.fx, null), price=st.fx.length? this.price(Math.trunc(this.gm('fSpellMakingValueMult', 7)*total)) : 0;
    const buy=wgEl('button', {'data-el':'MenuSpellmaking_Buybutton'}, W('sBuy', 'Buy'));
    buy.onclick=()=>{ this.makeSpell(A, st, svc.merchant? svc.merchant() : null); redraw(); };
    body.appendChild(wgEl('div', {class:'gm-row', style:'display:flex;gap:12px;align-items:center;margin-top:6px'},
      wgEl('span', {'data-el':'MenuSpellmaking_SpellPointCost'}, W('sMagickaCost', 'Magicka Cost')+': '+Math.trunc(total)),
      wgEl('span', {'data-el':'MenuSpellmaking_SpellChance'}, W('sSpellChance', 'Spell Chance')+': '+this.chance(A, st.fx, total)),
      wgEl('span', {'data-el':'MenuSpellmaking_SpellCost', style:'margin-left:auto'}, W('sBarterDialog7', 'Price')+': '+price), buy));
  },
  /** The Enchanting window body: the item, the gem, the cast type, the effects and the numbers. `svc`: the service (its
   *  window draws again), or null for one's own (`enchanting`). */
  drawEnchanting(body, svc){
    const M=this.M(), A=M.player(), W=(k, d)=>this.word(k, d); if(!A) return;
    if(!this.en) this.enStart(!svc, null);
    const st=this.en, redraw=()=>svc? svc.draw() : this.drawSelf();
    const items=this.enchantable(A), item=items.find(x=>x.key===st.item)||null, gems=this.gems(A), gem=gems.find(g=>g.key===st.gem)||null;
    const types=item? this.castTypes(item.r) : [];
    if(item && !types.includes(st.type)){ st.type=types[0]; st.fx=st.fx.map(f=>this.clamp(f, st.type)); }
    const pickRow=(el, list, cur, label, set)=>{
      const s=wgEl('select', {'data-el':'MenuEnchantment_'+el, style:'flex:1'}, [wgEl('option', {value:''}, '\u2014')].concat(list.map(x=>wgEl('option', Object.assign({value:x.key}, x.key===cur? {selected:true} : {}), label(x)))));
      s.onchange=()=>{ set(s.value||null); redraw(); };
      return s;
    };
    const tnames=[W('sItemCastOnce', 'Cast Once'), W('sItemCastWhenStrikes', 'Cast When Strikes'), W('sItemCastWhenUsed', 'Cast When Used'), W('sItemCastConstant', 'Constant Effect')];
    const type=wgEl('select', {'data-el':'MenuEnchantment_casttype'}, types.map(t=>wgEl('option', Object.assign({value:t}, t===st.type? {selected:true} : {}), tnames[t])));
    type.onchange=()=>{ st.type=+type.value; st.fx=st.fx.map(f=>this.clamp(f, st.type)).filter(f=>this.ranges(f.e, st.type).length); redraw(); };
    body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sItem', 'Item')),
      pickRow('Item', items, st.item, x=>x.name+(x.count>1? ' ('+x.count+')' : ''), v=>{ st.item=v; })));
    body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sSoulGem', 'Soul Gem')),
      pickRow('SoulGem', gems, st.gem, g=>g.it.name+' ('+M.nameOf(g.soul, g.soul)+', '+g.value+')', v=>{ st.gem=v; })));
    if(types.length) body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sCastType', 'Cast Type')), type));
    body.appendChild(this.nameRow('MenuEnchantment', st));
    this.effectsPane(body, 'MenuEnchantment', st, A, 0x400, item? st.type : 2, redraw);
    const total=this.cost(st.fx, item? st.type : 2), cap=item? this.capacity(item.r) : 0;
    const price=svc && st.fx.length? this.price(Math.trunc(this.gm('fEnchantmentValueMult', 25)*total)) : 0;
    const make=wgEl('button', {'data-el':'MenuEnchantment_Buybutton'}, svc? W('sBuy', 'Buy') : W('sCreate', 'Create'));
    make.onclick=()=>{ this.makeEnchantment(A, st, svc && svc.merchant? svc.merchant() : null); redraw(); };
    body.appendChild(wgEl('div', {class:'gm-row', style:'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px'},
      wgEl('span', {'data-el':'MenuEnchantment_EnchantmentCost'}, W('sEnchantmentPoints', 'Enchantment')+': '+Math.trunc(total)+' / '+cap),
      wgEl('span', {'data-el':'MenuEnchantment_soulcharge'}, W('sCharge', 'Charge')+': '+(gem? gem.value : 0)),
      svc? wgEl('span', {'data-el':'MenuEnchantment_Cost'}, W('sBarterDialog7', 'Price')+': '+price)
        : wgEl('span', {'data-el':'MenuEnchantment_chance'}, W('sChance', 'Chance')+': '+Math.max(0, this.selfChance(A, total))),
      wgEl('span', {style:'margin-left:auto'}), make));
  },
  /** One's own enchanting: a filled soul gem clicked in the pack (`gemKey`: that copy). */
  async enchanting(gemKey){
    const M=this.M(); if(!M) return false;
    await M.load();
    if(!M.player() || !M.D) return false;
    this.enStart(true, gemKey||null);
    this.drawSelf();
    return true;
  },
  shownSelf(){ const M=this.M(); return !!(M && M._dlg && M._dlg.some(d=>d.name==='MenuEnchantment')); },
  closeSelf(){ this.en=null; if(!this.shownAlchemy()) this.escape(false); const M=this.M(); if(M) M.undialog('MenuEnchantment'); if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook(); },
  drawSelf(){
    const M=this.M(), W=(k, d)=>this.word(k, d), body=wgEl('div');
    this.drawEnchanting(body, null);
    const cancel=wgEl('button', {'data-el':'MenuEnchantment_Cancelbutton'}, W('sCancel', 'Cancel'));
    cancel.onclick=()=>this.closeSelf();
    M.dialog('MenuEnchantment', W('sEnchantment', 'Enchanting'), [body, wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:6px'}, cancel)],
      'min-width:420px;max-width:min(92vw,560px);max-height:90vh');
    this.escape(true);
  },
};
if(typeof WgPlay==='object' && Array.isArray(WgPlay.FIDELITY)) WgPlay.FIDELITY.push(
  'Alchemy: an apparatus clicked in the pack opens the window with the best of each kind you carry. The potion\'s strength, magnitudes, durations, value, weight and look, the apparatus\' parts in it, which effects count and the roll that fails are a guess after OpenMW: the game\'s own routine is not read yet.',
  'Spellmaking and Enchanting: the cost, the prices and your own chance follow the game as read; which effects you can choose (those of the spells you know), the sliders\' ranges, which cast types an item takes, your own enchanting\'s roll, the made item\'s value and charge, and Azura\'s Star kept empty are a guess after OpenMW. Soultrap fills the smallest gem that holds the soul; a soul from a save is not read.');
