/* =====================================================================================
   Wraithguard: Play's crafting windows (PLAY_PLAN.md P4, P5): Alchemy, and the records the
   player makes.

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
    return {icon:'m\\Tx_potion_'+g.toLowerCase()+'_01.tga', model:'m\\Misc_Potion_'+g+'_01.nif'};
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
    this.alch=null; this.escape(false);
    const M=this.M(); if(M) M.undialog('MenuAlchemy');
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
  },
  /** Esc closes the window, as the game's Cancel. */
  escape(on){
    if(this._esc){ window.removeEventListener('keydown', this._esc, true); this._esc=null; }
    if(!on || typeof window!=='object') return;
    this._esc=e=>{
      const t=e.target;
      if(e.code!=='Escape' || e.repeat || (t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA') && !this.shownAlchemy())) return;
      if(this.shownAlchemy()){ e.preventDefault(); e.stopPropagation(); this.closeAlchemy(); }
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
};
if(typeof WgPlay==='object' && Array.isArray(WgPlay.FIDELITY)) WgPlay.FIDELITY.push(
  'Alchemy: an apparatus clicked in the pack opens the window with the best of each kind you carry. The potion\'s strength, magnitudes, durations, value, weight and look, the apparatus\' parts in it, which effects count and the roll that fails are a guess after OpenMW: the game\'s own routine is not read yet.');
