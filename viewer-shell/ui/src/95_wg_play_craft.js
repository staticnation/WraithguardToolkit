/* =====================================================================================
   Wraithguard: Play's crafting windows (PLAY_PLAN.md P4, P5): Alchemy, Spellmaking and
   Enchanting, Soultrap's gem, and the records the player makes.

   - Alchemy opens from an apparatus clicked in the pack, as in the game, and for a Lua mod's
     `Alchemy` mode. The window has the game's parts (the element names of its UI id stubs
     0x598d00-0x599020, cs-ghidra/archive/r46_tables.md Table A): the four apparatus slots, the
     ingredient slots, the created effects, the potion's name, Create and Cancel.
   - The brewing is the game's own (`AttemptPotionBrew` 0x59c030, the roll 0x59d610, the window 0x599040-0x59eb90:
     cs-ghidra/player_and_progress.md 14): the chance is Alchemy + 0.1 Intelligence + 0.1 Luck, the strength that x the
     mortar's quality x fPotionStrengthMult; an effect's magnitude is the strength / fPotionT1MagMult / its base cost, its
     duration the strength / fPotionT1DurMult / its base cost, then the retort, alembic and calcinator (`applyTools`).
   - A potion made is a record of Play's own (`made`): in the menus' tables, drunk through the pack
     as any potion (95_wg_play_items.js), and kept with the Play session.
   - Spellmaking and Enchanting are services in a conversation (95_wg_play_services.js); one's own
     enchanting opens from a filled soul gem clicked in the pack. The windows have the game's parts
     (`MenuSpellmaking` 0x6205d0, `MenuEnchantment` 0x5c1390, `MenuSetValues` 0x61a3d0) and its rules: the effects
     offered, their values, the running cost, the prices, the chances, the checks and the records made
     (cs-ghidra/items_services_and_lists.md 12, read in the exe). Made spells cast, and made enchantments cast,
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
  skill(A, i){ const st=this.stats(A); if(st && st.skill) return Math.max(0, +st.skill[i]||0); const M=this.M(); return M? M.skill(A, i) : 0; },
  attr(A, i){ const st=this.stats(A); if(st && st.attr) return Math.max(0, +st.attr[i]||0); const M=this.M(); return M? M.attr(A, i) : 0; },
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
  /** What the player last had in each slot (the game keeps the last used mortar, alembic, calcinator and retort). */
  last:[null, null, null, null],
  /** The apparatus carried of one type, best quality first; of two alike the one first in the pack: [{id, q}]. */
  toolsOf(A, t){
    const M=this.M(), out=[];
    for(const [id, n] of (A && A.items)||[]){
      if(!Math.abs(n|0)) continue;
      const k=String(id).toLowerCase(), r=M.item(k);
      if(r.t==='APPA' && (r.st|0)===t) out.push({id:k, q:+r.quality||0});
    }
    return out.sort((a, b)=>b.q-a.q);
  },
  /** The apparatus the window takes: of each type the one last used if it is still carried, else the best quality (0x59d730,
   *  0x49b770). A slot emptied in the open window stays empty (`alch.out`). [{id, q} or null] x 4. */
  tools(A){
    const off=(this.alch && this.alch.out)||[];
    return [0, 1, 2, 3].map(t=>{
      if(off[t]) return null;
      const list=this.toolsOf(A, t), at=list.find(x=>x.id===this.last[t]);
      return at || list[0] || null;
    });
  },
  /** A click on an apparatus slot: the next one carried of that type, after the last an empty slot, then the first again.
   *  (The game empties the slot, and asks from a list when an empty one is clicked.) */
  cycleTool(A, t){
    const list=this.toolsOf(A, t), now=this.tools(A)[t], i=now? list.findIndex(x=>x.id===now.id)+1 : 0;
    if(!this.alch || !list.length) return;
    this.alch.out[t]=i>=list.length; this.last[t]=i<list.length? list[i].id : null;
  },
  /** How many steps of fWortChanceValue the player's Alchemy has, 0 to 4: that many of an ingredient's effects are known, and
   *  twice as many of a potion's or of the created effects (0x590d90, 0x59e120). */
  known(A){ return Math.max(0, Math.min(4, Math.floor(this.skill(A, 16)/(this.gm('fWortChanceValue', 15)||15)))); },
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
  /** The effects the potion would have, known to the player or not, in the game's order (0x59c030): each ingredient against
   *  each later one, effect by effect. An effect with a skill or attribute must name the same one in both, and one effect
   *  goes in once: a second Drain Attribute on another attribute is left out. */
  common(ids){
    const L=ids.map(id=>this.effectsOf(id)), out=[];
    for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++) for(const x of L[i]) for(const y of L[j])
      if(x.key===y.key && !out.some(o=>o.e===x.e)) out.push(x);
    return out;
  },
  /** Alchemy + 0.1 Intelligence + 0.1 Luck: the roll's chance, and the strength before the mortar (0x59d610; no fatigue
   *  term). */
  factor(A){ return this.skill(A, 16)+0.1*this.attr(A, 1)+0.1*this.attr(A, 7); },
  /** The retort (R), alembic (A) and calcinator (C) on a magnitude or duration `v` (0x59c030). A harmful effect (0x10): both
   *  A and C divide by 2A + 3C, A alone by A + 1. Any other: R and C add 2R + C, R alone adds R. C alone adds C to either.
   *  `one`: the effect has only a magnitude or only a duration; then R and C add 2/3 (R + C) + 0.5, and R or C alone (C for
   *  a harmful one too) multiplies by itself + 0.5. */
  applyTools(flags, v, T, one){
    const q=i=>(T[i]? +T[i].q||0 : 0), C=q(2), side=(flags&0x10)? q(1) : q(3);
    if((flags&0x10) && side) return C? v/(2*side+3*C) : v/(side+1);
    if(side && C) return one? v+(C+side)*(2/3)+0.5 : v+2*side+C;
    const n=side || C;
    return n? (one? v*(n+0.5) : v+n) : v;
  },
  /** The potion these ingredients and apparatus make for this player: {value, weight, effects} with each effect as playdata
   *  keeps a potion's ([effect, skill, attribute, range 0 (self), area 0, duration, magnitude, magnitude]); an effect whose
   *  magnitude or duration comes to 0 is left out, one without them has 1. The weight is all the ingredients' over `icons`,
   *  how many the window has counted (`alch.icons`; else theirs). Null with no mortar. */
  brew(A, ids, T, icons){
    T=T||this.tools(A);
    if(!T[0]) return null;
    const x=this.factor(A)*T[0].q*this.gm('fPotionStrengthMult', 0.5);
    const magMult=this.gm('fPotionT1MagMult', 3)||3, durMult=this.gm('fPotionT1DurMult', 2)||2;
    const effects=[];
    for(const fx of this.common(ids)){
      const m=this.mgef(fx.e), base=m? +m.cost||0 : 0, flags=m? m.flags|0 : 0;
      if(!(base>0)) continue;   // the game would divide by 0
      const noMag=!!(flags&0x8), noDur=!!(flags&0x4), one=noMag!==noDur;
      const n=mult=>Math.floor(this.applyTools(flags, x/mult/base, T, one)+0.5);
      const mag=noMag? 1 : n(magMult), dur=noDur? 1 : n(durMult);
      if(mag>0 && dur>0) effects.push([fx.e, fx.skill, fx.attr, 0, 0, dur, mag, mag]);
    }
    const M=this.M(), weight=ids.reduce((s, id)=>s+(+M.item(id).w||0), 0)/(icons || ids.length || 1);
    return {value:Math.trunc(x*this.gm('iAlchemyMod', 10))&0xffff, weight:Math.round(weight*10000)/10000, effects};
  },
  /** The potion's look: one of six, whichever its value (0x59c030 rolls 0 to 5). */
  LOOKS:['Standard', 'Bargain', 'Cheap', 'Exclusive', 'Fresh', 'Quality'],
  look(n){
    const g=this.LOOKS[n]||this.LOOKS[0];
    return {icon:'m\\tx_potion_'+g.toLowerCase()+'_01.tga', model:'m\\Misc_Potion_'+g+'_01.nif'};
  },
  /** Whether a potion there is already is this one (0x4ac1a0): the same value and weight, and each effect of the new one
   *  there with its duration and magnitude. A skill's effect is only taken in the old one's eighth place, as in the game:
   *  such potions do not stack. */
  samePotion(r, p){
    if(r.v!==p.value || Math.abs((+r.w||0)-p.weight)>1e-4) return false;
    let same=p.effects.length>0;
    for(const e of p.effects){
      if(!same) break;
      const f=((this.mgef(e[0])||{}).flags)|0;
      for(let i=0;i<8;i++){
        const x=(r.fx||[])[i];
        same=!!(x && x[0]===e[0] && x[5]===e[5] && x[7]===e[7]);
        if(!same) continue;
        if(f&1) same=x[1]===e[1];
        else if((f&2) && x[2]!==e[2]) same=false;
        else break;
      }
    }
    return same;
  },
  /** The potion's record: a potion of the game that is the same already (the load order's too) is given instead, and takes
   *  the new name (0x59d1b6-0x59d1df); else a new one. */
  potionRecord(name, p){
    const M=this.M(), all=Object.assign({}, (M && M.D && M.D.items)||{}, this.made.items);
    for(const [k, r] of Object.entries(all)) if(r && r.t==='ALCH' && this.samePotion(r, p)){
      if(r.n!==name) this.remember('items', k, Object.assign({}, r, {n:name}));
      return k;
    }
    const id=this.newId('potion'), L=this.look(typeof WgCombat==='object' && WgCombat.r100? WgCombat.r100()%6 : Math.floor(Math.random()*6));
    return this.remember('items', id, {t:'ALCH', id, n:name, w:p.weight, v:p.value, fx:p.effects.map(e=>e.slice()), icon:L.icon, model:L.model, made:true});
  },

  /* ---- Alchemy: the window ------------------------------------------------------------------- */

  alch:null,            // the window's state while it is up: {slots: ingredient ids (4), name, out: slots of apparatus emptied (4), icons: ingredients counted}
  SLOTS:4,
  /** The window up, from an apparatus clicked in the pack (or a mod's mode). False before the records are read or with no
   *  player. */
  async alchemy(){
    const M=this.M(); if(!M) return false;
    await M.load();
    const A=M.player(); if(!A || !M.D) return false;
    if(!this.alch) this.alch={slots:new Array(this.SLOTS).fill(null), name:'', out:[false, false, false, false], icons:0};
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
    s[i]=k; this.alch.icons++; this.suggest(); return true;
  },
  removeIngredient(i){ const s=this.alch && this.alch.slots; if(!s || !s[i]) return false; s[i]=null; this.alch.icons=Math.max(0, this.alch.icons-1); this.suggest(); return true; },
  /** The name box gets the first created effect's name, known or not, or nothing, at every change of the ingredients
   *  (0x59e120). */
  suggest(){ const c=this.common(this.alch.slots.filter(Boolean))[0]; this.alch.name=c? this.effectWord(c) : ''; },
  /** An effect's name alone, with its skill or attribute. */
  effectWord(x){ return this.M().effectText([x.e, x.skill, x.attr, 0, 0, 0, 0, 0]).replace(/ on \S+$/, ''); },
  /** The ingredients in the slots that are still carried. */
  chosen(A){ const s=(this.alch && this.alch.slots)||[]; return s.filter(k=>k && Math.abs((A.items.get(k))|0)>0); },
  /** Create (0x59c010): the brewing, then the player's Invisibility ends whatever came of it. */
  create(name, roll){
    const M=this.M(), A=M.player(); if(!A) return null;
    const out=this.attempt(A, name, roll), S=this.S();
    if(this.alch){ this.alch.slots=this.alch.slots.map(k=>k && Math.abs((A.items.get(k))|0)>0? k : null); this.suggest(); }
    if(S && typeof WgMagic==='object' && WgMagic.cancelInvis) WgMagic.cancelInvis(S, A, 'it makes a potion');
    M.encumber(A);
    return out;
  },
  /** The attempt (0x59c030): a mortar, a name, two ingredients, else a message and nothing used. Then one of each ingredient
   *  goes, and a roll of 0 to 99 over the chance fails. With no shared effect a roll that succeeds says nothing; one where
   *  every effect came to 0 says it failed. `roll`: for a test. Answers 'nomortar', 'noname', 'few', 'failed', 'noeffect' or
   *  the potion's id. */
  attempt(A, name, roll){
    const T=this.tools(A), ids=this.chosen(A);
    name=String(name==null? (this.alch && this.alch.name)||'' : name);
    if(!T[0]){ this.say(this.word('sNotifyMessage45', 'You need a mortar and pestle to make a potion.')); return 'nomortar'; }
    if(!name){ this.say(this.word('sNotifyMessage37', 'You must name the potion.')); return 'noname'; }
    if(ids.length<2){ this.say(this.word('sNotifyMessage6a', 'You need at least two ingredients to make a potion.')); return 'few'; }
    this.last=T.map(t=>t && t.id);
    const p=this.brew(A, ids, T, this.alch && this.alch.icons), shared=this.common(ids).length;
    for(const k of ids) WgCopies.take(A, k, 1, '');
    const fail=()=>this.say(this.word('sNotifyMessage8', 'You failed to make a potion.'));
    if(this.factor(A)<(roll!=null? roll : this.r100())){ fail(); this.sound('potion fail'); return 'failed'; }
    if(!shared) return 'noeffect';
    if(!p.effects.length){ fail(); return 'noeffect'; }
    this.used(16, 0);   // Alchemy, use 0 (0x59d187)
    const id=this.potionRecord(name, p);
    WgCopies.give(A, id, 1, null);
    this.say(this.word('sPotionSuccess', 'You created a potion.')); this.sound('potion success');
    return id;
  },
  /** An ingredient's tooltip lines past the item's: its effects the player knows, '?' for the rest. */
  ingredientTip(A, id){ const n=this.known(A), W=this.word('sQuestionMark', '?'); return this.effectsOf(id).map(x=>x.at<n? this.effectWord(x) : W); },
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
    const tools=wgEl('div', {style:'display:flex;gap:4px'}, T.map((t, i)=>slot('MenuAlchemy_'+this.TOOLS[i]+'_slot', t && t.id, W(names[i][0], names[i][1]), ()=>{ this.cycleTool(A, i); this.drawAlchemy(); })));
    const ingr=wgEl('div', {style:'display:flex;gap:4px'}, st.slots.map((k, i)=>slot('MenuAlchemy_ingredient_'+['one', 'two', 'three', 'four'][i], k, W('sIngredients', 'Ingredients'),
      ()=>{ if(this.removeIngredient(i)) this.drawAlchemy(); })));
    const know=2*this.known(A);   // the first ones by their place in the list, whatever they are (0x59e120)
    const fx=wgEl('div', {class:'gm-box', 'data-el':'MenuAlchemy_effectarea', style:'min-height:70px;padding:2px 4px'},
      this.common(ids).map((x, i)=>wgEl('div', null, i<know? this.effectWord(x) : W('sQuestionMark', '?'))));
    const name=wgEl('input', {'data-el':'MenuAlchemy_potion_name', value:st.name, style:'flex:1;font:inherit;background:#000;color:var(--wgt-normal,#caa560);border:1px solid #6d5f3d'});
    name.oninput=()=>{ st.name=name.value; };
    const list=M.rows(A, 'all', {by:'game'}).filter(it=>it.r.t==='INGR').map(it=>{
      const c=M.tile('MenuAlchemy_thing', it, {'data-in':st.slots.includes(it.id)? '1' : '0'}, A);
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
   *  or its race knows, by name (0x621ce0, 0x5c3500). Effect ids. */
  knownEffects(A, flag){
    const M=this.M(), out=[], race=M.rec('races', String((A && A.race)||'').toLowerCase());
    for(const k of [...((A && A.spells)||[]), ...((race && race.spells)||[])]){
      const sp=M.rec('spells', k); if(!sp || (sp.type|0)!==0) continue;
      for(const e of sp.fx||[]){ const m=this.mgef(e[0]); if(m && ((m.flags|0)&flag) && !out.includes(+e[0])) out.push(+e[0]); }
    }
    return out.sort((a, b)=>this.effectName(a).toLowerCase()<this.effectName(b).toLowerCase()? -1 : 1);
  },
  /** The ranges an effect allows (its fixed flags 0x40 self, 0x80 touch, 0x100 target); a constant enchantment is on self,
   *  whatever the effect allows (0x61be10). */
  ranges(e, castType){
    if(castType===3) return [0];
    const m=this.mgef(e), f=m? m.flags|0 : 0x1c0;
    return [0, 1, 2].filter(r=>f&(0x40<<r));
  },
  /** Whether the effect takes an area at `range`: one that can reach others, not when set on self; a constant one does
   *  (0x61a9c0, 0x61be10). */
  hasArea(f, castType){ const m=this.mgef(f.e), fl=m? m.flags|0 : 0; return !!(fl&0x180) && (castType===3 || f.range!==0); },
  /** An effect as the window starts it: on Touch unless it can only be on self, magnitude 0 to 0, duration 1, area 0. */
  newEffect(e, castType){
    const m=this.mgef(e), f=m? m.flags|0 : 0, r=this.ranges(e, castType);
    return {e:+e, skill:(f&1)? 0 : -1, attr:(f&2)? 0 : -1, range:r.includes(1)? 1 : r.length? r[0] : 0, area:0, dur:1, lo:0, hi:0};
  },
  /** The magnitude sliders' top: 100 x the effect's size (0x61b14f). */
  magTop(e){ const m=this.mgef(e); return m && m.size!=null? Math.trunc(m.size*100) : 100; },
  /** An effect kept to the sliders' ranges (0x61a9c0): magnitude 0 to `magTop`, duration 1 to 1440, area 0 to 50. */
  clamp(f, castType){
    const m=this.mgef(f.e), fl=m? m.flags|0 : 0, n=(v, lo, hi)=>Math.max(lo, Math.min(hi, Math.trunc(+v||0)));
    const r=this.ranges(f.e, castType);
    const o=Object.assign({}, f, {range:r.includes(f.range)? f.range : (r[0]||0)});
    o.area=this.hasArea(o, castType)? n(f.area, 0, 50) : 0;
    const top=this.magTop(f.e); o.lo=(fl&8)? 0 : n(f.lo, 0, top); o.hi=(fl&8)? 0 : n(f.hi, 0, top);
    o.dur=(fl&4)? 1 : n(f.dur, 1, 1440);
    if(!(fl&1)) o.skill=-1; else o.skill=n(f.skill, 0, 26);
    if(!(fl&2)) o.attr=-1; else o.attr=n(f.attr, 0, 7);
    return o;
  },
  /** The running sum after each effect (0x622020, 0x5c3840; cs-ghidra/items_services_and_lists.md 12): per effect
   *  (b*0.05*A + b*0.1*(lo+hi)*0.5*D) x fEffectCostMult, with area, magnitudes and duration 0 counting as 1; D the duration
   *  + 1 for a spell, the duration for an enchantment, and for a constant one 100 when area and both magnitudes are 1, else
   *  trunc(fEnchantmentConstantDurationMult); after each effect the total at least 1, and the whole running total x 1.5
   *  when that effect's range is Target. `castType`: null for a spell. */
  running(list, castType){
    const mult=this.gm('fEffectCostMult', 0.5), out=[];
    let total=0;
    for(const f of list){
      const m=this.mgef(f.e), b=m? +m.cost||0 : 0, A=+f.area||1, lo=+f.lo||1, hi=+f.hi||1;
      let D=+f.dur||1;
      if(castType==null) D+=1;
      else if(castType===3) D=A===1 && lo===1 && hi===1? 100 : Math.trunc(this.gm('fEnchantmentConstantDurationMult', 100));
      total=Math.max(1, total+(b*0.05*A+b*0.1*(lo+hi)*0.5*D)*mult);
      if(f.range===2) total*=1.5;
      out.push(total);
    }
    return out;
  },
  /** The running sum after the last effect: a spell's cost, and what an enchantment's price is on. */
  cost(list, castType){ const r=this.running(list, castType); return r.length? r[r.length-1] : 0; },
  /** An enchantment's points: the running sums added up, cut to a whole number after each (0x5c3b6c). So the first of three
   *  effects counts three times. What the item must hold, and the record's cost. */
  points(list, castType){ return this.running(list, castType).reduce((n, r)=>Math.trunc(n+r), 0); },
  /** What one use takes from the charge, by the player's Enchant (0x5c6510): shown as the cast cost; the soul must hold it. */
  useCost(A, points){ return points? Math.max(1, Math.trunc((110-this.skill(A, 9))*0.01*points)) : 0; },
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
  /** Each school's skill (0x7bac2c): Alteration, Conjuration, Destruction, Illusion, Mysticism, Restoration. */
  SCHOOL_SKILL:[11, 13, 10, 12, 14, 15],
  /** The spell chance the window shows for a draft (0x6224e0): twice the lowest skill among its effects' schools, less the
   *  whole cost, + 0.2 Willpower + 0.1 Luck. No fatigue and no limits: it can be below 0 or over 100. */
  chance(A, list, cost){
    if(!list.length) return 0;
    const low=Math.min(...list.map(f=>this.skill(A, this.SCHOOL_SKILL[((this.mgef(f.e)||{}).school)|0])));
    return Math.trunc(2*low-Math.trunc(cost)+0.2*this.attr(A, 2)+0.1*this.attr(A, 7));
  },
  /** The services' price (95_wg_play_services.js `price`, the speaker's barter formula) of `base` gold, paying. */
  price(base){ return typeof WgPlaySvc==='object' && WgPlaySvc.price? WgPlaySvc.price(base, true) : Math.max(1, Math.trunc(base)); },
  gold(A){ return Math.abs(((A && A.items && A.items.get('gold_001'))|0)); },
  pay(A, n){ const g=this.gold(A)-n; if(g>0) A.items.set('gold_001', g); else A.items.delete('gold_001'); },

  /* ---- Spellmaking (the service; `MenuSpellmaking` 0x6205d0-0x620b10) ------------------------------------------------ */

  /** The window's state: {fx: effects, name, edit: the effect being set or null}. */
  sm:null,
  smStart(){ this.sm={fx:[], name:'', edit:null}; },
  /** Buy (0x622740): the checks in order, the price paid to the speaker, the spell known. `who`: the merchant's gold
   *  holder (95_wg_play_services.js `merchant`), or null. Answers 'noeffect', 'noname', 'nocost', 'gold' or the spell's id. */
  makeSpell(A, st, who){
    const name=String(st.name||'');
    if(!st.fx.length){ this.say(this.word('sNotifyMessage30', 'You must choose at least one effect.')); return 'noeffect'; }
    if(!name){ this.say(this.word('sNotifyMessage10', 'You must give it a name.')); return 'noname'; }
    const total=this.cost(st.fx, null), price=this.price(Math.trunc(this.gm('fSpellMakingValueMult', 1)*total));
    if(!Math.trunc(total) || !price){ this.say(this.word('sEnchantmentMenu8', 'It would cost nothing.')); return 'nocost'; }
    if(this.gold(A)<price){ this.say(this.word('sNotifyMessage12', 'You do not have enough gold.')); return 'gold'; }
    this.pay(A, price);
    if(who){ who.gold=(+who.gold||0)+price; if(typeof WgPlaySvc==='object' && WgPlaySvc.hours) who.stamp=WgPlaySvc.hours(); }
    // The record: an effect with no magnitude or no duration has 1 there.
    const fx=st.fx.map(f=>{ const fl=((this.mgef(f.e)||{}).flags)|0; return this.fx(Object.assign({}, f, (fl&8)? {lo:1, hi:1} : null, (fl&4)? {dur:1} : null)); });
    const id=this.newId('spell');
    this.remember('spells', id, {id, n:name, type:0, cost:Math.trunc(total), flags:0, fx, made:true});
    this.fight();
    (A.spells||(A.spells=new Set())).add(id);
    this.sound('spellmake success');
    st.fx=[]; st.name=''; st.edit=null;
    return id;
  },

  /* ---- Enchanting (a service, or the player's own with a filled gem; `MenuEnchantment` 0x5c1390-0x5c18b0) ---------- */

  /** The cast types an item takes with a soul of `soul` in the gem (0x5c6050): a scroll cast once; arrows, bolts and thrown
   *  weapons cast on strike; another weapon on strike or when used; armor and clothing when used; those two also constant
   *  with a soul of iSoulAmountForConstantEffect or more. */
  castTypes(r, soul){
    if(!r) return [];
    if(r.t==='BOOK') return r.scroll? [0] : [];
    const full=(+soul||0)>=this.gm('iSoulAmountForConstantEffect', 400)? [3] : [];
    if(r.t==='WEAP') return (r.st|0)>=11? [1] : [1, 2].concat(full);
    if(r.t==='ARMO' || r.t==='CLOT') return [2].concat(full);
    return [];
  },
  /** What can be enchanted (the filter 0x5c6b40): a scroll, weapon, armor or clothing not enchanted yet, whatever it can hold.
   *  What is worn is offered too, as its own row with the worn mark (the list 0x5d3e70 draws it, 0x5d46b0;
   *  cs-ghidra/archive/r73_reading_list.md §2.5), for a service and one's own alike. */
  enchantable(A){
    const M=this.M();
    return M.rows(A, 'all', {by:'game'}).filter(it=>!it.r.ench && this.castTypes(it.r).length);
  },
  /** The filled soul gems carried: one row for each soul ({key, id, soul: creature id, value}). */
  gems(A){
    const M=this.M(), out=[];
    for(const it of M.rows(A, 'all', {by:'game'})) if(it.d && it.d.s) out.push({key:it.key, id:it.id, soul:it.d.s, value:this.soulOf(it.d.s), it});
    return out;
  },
  /** The item's capacity: its enchantment points x fEnchantmentMult (the one use of that setting, 0x5c5490; cs_editor.md). */
  capacity(r){ return Math.trunc((+((r && r.charge)||0))*this.gm('fEnchantmentMult', 1)); },
  /** The chance of each effect of the player's own enchanting (0x5c3bae, 0x5c6280), which the game does not show:
   *  trunc(Enchant - fEnchantmentChanceMult x the running sum there) + trunc(0.2 Intelligence) + trunc(0.1 Luck), x the
   *  fatigue term, for a constant effect x fEnchantmentConstantChanceMult too, whole each time. */
  selfChances(A, list, castType){
    const ft=typeof WgCombat==='object' && WgCombat.ft? WgCombat.ft(A) : 1;
    return this.running(list, castType).map(r=>{
      const c=Math.trunc(this.skill(A, 9)-this.gm('fEnchantmentChanceMult', 3)*r)+Math.trunc(0.2*this.attr(A, 1))+Math.trunc(0.1*this.attr(A, 7));
      const n=Math.trunc(c*ft); return castType===3? Math.trunc(n*this.gm('fEnchantmentConstantChanceMult', 0.5)) : n;
    });
  },
  en:null,               // the window's state: {self, item: key, gem: key, type, fx, name, edit}
  enStart(self, gem){ this.en={self:!!self, item:null, gem:gem||null, type:null, fx:[], name:'', edit:null}; },
  /** An item chosen: the name box takes its name (0x5c5490). */
  enItem(st, it){ st.item=it? it.key : null; if(it) st.name=it.name; },
  /** Create (self) or Buy (a service), 0x5c3d90: the checks in order; the price paid; for one's own a roll for each effect,
   *  the first that fails ending it; the gem used up either way (Azura's Star comes back empty); the item made anew, whole
   *  and with none of its old copy's state. Answers 'nogem', 'toomuch', 'noeffect', 'noname', 'noitem', 'soul', 'gold',
   *  'failed' or the new item's id. `rolls`: for a test. */
  makeEnchantment(A, st, who, rolls){
    const M=this.M(), name=String(st.name||''), bad=(k, d, r)=>{ this.say(this.word(k, d)); return r; };
    const gem=st.gem && this.gems(A).find(g=>g.key===st.gem);
    if(!gem) return bad('sNotifyMessage52', 'You must choose a soul gem with a soul.', 'nogem');
    const it=st.item && this.enchantable(A).find(x=>x.key===st.item), types=it? this.castTypes(it.r, gem.value) : [];
    const type=!it || types.includes(st.type)? st.type : types[0], points=this.points(st.fx, type);
    if(points>(it? this.capacity(it.r) : 0)) return bad('sNotifyMessage29', 'The enchantment is too powerful for this item.', 'toomuch');
    if(!st.fx.length) return bad('sEnchantmentMenu11', 'You must choose at least one effect.', 'noeffect');
    if(!name) return bad('sNotifyMessage10', 'You must give it a name.', 'noname');
    if(!it) return bad('sNotifyMessage11', 'You must choose an item.', 'noitem');
    if(gem.value<this.useCost(A, points)) return bad('sEnchantmentMenu10', 'The soul is too weak for this enchantment.', 'soul');
    const price=st.self? 0 : this.price(Math.trunc(this.gm('fEnchantmentValueMult', 1)*this.cost(st.fx, type)));
    if(this.gold(A)<price){ this.enStart(false, null); return bad('sNotifyMessage12', 'You do not have enough gold.', 'gold'); }   // the window starts over
    if(price){ this.pay(A, price); if(who){ who.gold=(+who.gold||0)+price; if(typeof WgPlaySvc==='object' && WgPlaySvc.hours) who.stamp=WgPlaySvc.hours(); } }
    const [gid, gat]=WgCopies.split(gem.key), star=gid==='misc_soulgem_azura';
    const useGem=()=>{ const g=WgCopies.take(A, gid, 1, gat); if(star && g.n) WgCopies.give(A, gid, 1, null); };
    if(st.self) for(const c of this.selfChances(A, st.fx, type)){
      const n=Array.isArray(rolls) && rolls.length? rolls.shift() : this.r100();
      if(n<c) continue;
      this.say(this.word('sNotifyMessage34', 'You failed to enchant the item.')); this.sound('enchant fail');
      useGem(); st.gem=null; M.encumber(A);
      return 'failed';
    }
    // The very copy picked goes, with its data (0x499550). A worn one: the game takes nothing off there and leaves the worn
    // entry on the freed copy (cs-ghidra/archive/r90_magic_and_player.md §1, a fault of the game), so by default the entry
    // stays on the worn list with nothing carried behind it (`WgCopies.leaveWorn`; what the game reads there next is open:
    // TODO.md "Enchanting a worn item"). Options > Wraithguard's "Enchanting takes a worn piece off" (`enchantTakeOff`, off
    // at first) is Play's fix: the piece comes off, as a script's RemoveItem takes it, and the gear is told.
    const [bid, at]=WgCopies.split(it.key), wasWorn=!!(A.equipped && A.equipped.has(bid)) && !WgCopies.wornGone(A, bid);
    const d0=wasWorn? WgCopies.dataAt(A, bid, at) : null, got=WgCopies.take(A, bid, 1, at);
    if(!got.n) return 'noitem';
    if(wasWorn && !A.equipped.has(bid)){
      const fix=typeof WgPlayOptions==='object' && WgPlayOptions && typeof WgPlayOptions.enchantTakeOff==='function' && WgPlayOptions.enchantTakeOff();
      if(!fix) WgCopies.leaveWorn(A, bid, d0);
      else if(A.key==='player' && M.applyGear) M.applyGear(A);
    }
    const eid=this.newId('ench');
    this.remember('ench', eid, {id:eid, type, cost:points, charge:gem.value, fx:st.fx.map(f=>this.fx(type===3? Object.assign({}, f, {dur:0, range:0}) : f)), made:true});
    const id=this.newId('item'), base=M.item(bid);
    this.remember('items', id, Object.assign({}, base, {id, n:name, ench:eid, made:true, base:bid}));
    this.fight();
    WgCopies.give(A, id, 1, null);
    this.sound('enchant success');
    useGem();
    if(!star) this.say(this.word('sEnchantmentMenu12', 'You have made an enchanted item.'));   // Azura's Star is put back without it
    if(st.self) this.used(9, 2);   // Enchant, use 2 (0x5c4cb6)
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
    const avail=this.knownEffects(A, flag);
    const taken=e=>st.fx.some(f=>f.e===e) && !((((this.mgef(e)||{}).flags)|0)&3);   // a skill's or attribute's effect goes in again
    const pick=wgEl('div', {class:'gm-pane', 'data-el':pre+'_EffectsScroll', style:'flex:1;min-height:90px;max-height:24vh'}, avail.map(e=>{
      const a=wgEl('a', {class:'row'+(taken(e) || st.fx.length>=max? ' off' : ''), 'data-el':pre+'_Effect', 'data-e':e, style:'display:block;cursor:pointer'}, this.effectName(e));
      a.onclick=()=>{
        // 0x621990, 0x5c2e50: the same effect once, eight at most.
        if(taken(e)){ this.say(W('sOnetypeEffectMessage', 'This effect has already been added.')); return; }
        if(st.fx.length>=max){ this.say(W('sNotifyMessage28', 'No more effects fit.')); return; }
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
    const sel=(key, el, opts)=>{ const s=wgEl('select', {'data-el':'MenuSetValues_'+el, 'data-v':key}, opts.map(([v, t])=>wgEl('option', Object.assign({value:v}, +f[key]===v? {selected:true} : {}), t))); s.onchange=()=>{ f[key]=+s.value; if(key==='range') redraw(); }; return s; };
    const rows=[wgEl('div', {class:'gh'}, this.effectName(f.e))];
    const row=(label, ...x)=>rows.push(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:90px'}, label), ...x));
    if(fl&1) row(W('sSkill', 'Skill'), sel('skill', 'Skills', M.SKILL_IDS.map((_, i)=>[i, M.skillName(i)])));
    if(fl&2) row(W('sAttribute', 'Attribute'), sel('attr', 'Attribute', M.ATTR_NAMES.map((_, i)=>[i, M.attrName(i)])));
    row(W('sRange', 'Range'), sel('range', 'Range', this.ranges(f.e, castType).map(r=>[r, [W('sRangeSelf', 'Self'), W('sRangeTouch', 'Touch'), W('sRangeTarget', 'Target')][r]])));
    if(!(fl&8)) row(W('sMagnitude', 'Magnitude'), num('lo', 'MagLow', 0, this.magTop(f.e)), wgEl('span', null, W('sTo', 'to')), num('hi', 'MagHigh', 0, this.magTop(f.e)));
    if(!(fl&4) && castType!==3) row(W('sDuration', 'Duration'), num('dur', 'duration', 1, 1440));
    if(this.hasArea(f, castType)) row(W('sArea', 'Area'), num('area', 'area', 0, 50));
    const b=(label, el, go)=>{ const x=wgEl('button', {'data-el':'MenuSetValues_'+el}, label); x.onclick=go; return x; };
    const ok=b(W('sOK', 'OK'), 'OkButton', ()=>{ const c=this.clamp(f, castType); if(c.lo>c.hi){ this.say(W('sSetValueMessage01', 'The first magnitude is above the second.')); return; } if(ed.i<0) st.fx.push(c); else st.fx[ed.i]=c; st.edit=null; redraw(); });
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
    const total=this.cost(st.fx, null), price=st.fx.length? this.price(Math.trunc(this.gm('fSpellMakingValueMult', 1)*total)) : 0;
    const buy=wgEl('button', {'data-el':'MenuSpellmaking_Buybutton'}, W('sBuy', 'Buy'));
    buy.onclick=()=>{ const id=this.makeSpell(A, st, svc.merchant? svc.merchant() : null); if(M.rec('spells', id) && svc.hide) svc.hide(); else redraw(); };   // bought: back to the talk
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
    const types=item? this.castTypes(item.r, gem && gem.value) : [];
    if(item && !types.includes(st.type)){ st.type=types[0]; st.fx=st.fx.map(f=>this.clamp(f, st.type)); }
    // `worn`: the row has the inventory's worn mark (`.wg-cell.on`'s colors; 95_wg_play_menus.js `styles`).
    const pickRow=(el, list, cur, label, set, worn)=>{
      const s=wgEl('select', {'data-el':'MenuEnchantment_'+el, style:'flex:1'}, [wgEl('option', {value:''}, '\u2014')].concat(list.map(x=>wgEl('option', Object.assign({value:x.key}, x.key===cur? {selected:true} : {}, worn && worn(x)? {class:'on', 'data-worn':'1'} : {}), label(x)))));
      s.onchange=()=>{ set(s.value||null); redraw(); };
      return s;
    };
    const tnames=[W('sItemCastOnce', 'Cast Once'), W('sItemCastWhenStrikes', 'Cast When Strikes'), W('sItemCastWhenUsed', 'Cast When Used'), W('sItemCastConstant', 'Constant Effect')];
    const type=wgEl('select', {'data-el':'MenuEnchantment_casttype'}, types.map(t=>wgEl('option', Object.assign({value:t}, t===st.type? {selected:true} : {}), tnames[t])));
    type.onchange=()=>{ st.type=+type.value; st.fx=st.fx.map(f=>this.clamp(f, st.type)); redraw(); };
    body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sItem', 'Item')),
      pickRow('Item', items, st.item, x=>x.name+(x.count>1? ' ('+x.count+')' : ''), v=>{ this.enItem(st, items.find(x=>x.key===v)); }, x=>x.equipped)));
    body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sSoulGem', 'Soul Gem')),
      pickRow('SoulGem', gems, st.gem, g=>g.it.name+' ('+M.nameOf(g.soul, g.soul)+', '+g.value+')', v=>{ st.gem=v; })));
    if(types.length) body.appendChild(wgEl('div', {style:'display:flex;gap:6px;align-items:center;margin:2px 0'}, wgEl('span', {style:'min-width:70px'}, W('sCastType', 'Cast Type')), type));
    body.appendChild(this.nameRow('MenuEnchantment', st));
    this.effectsPane(body, 'MenuEnchantment', st, A, 0x400, item? st.type : 2, redraw);
    const ct=item? st.type : 2, total=this.cost(st.fx, ct), points=this.points(st.fx, ct), cap=item? this.capacity(item.r) : 0;
    const price=svc && st.fx.length? this.price(Math.trunc(this.gm('fEnchantmentValueMult', 1)*total)) : 0;
    const make=wgEl('button', {'data-el':'MenuEnchantment_Buybutton'}, svc? W('sBuy', 'Buy') : W('sCreate', 'Create'));
    make.onclick=()=>{
      // Something stolen from this enchanter or its faction is kept, and the talk is over (0x5c6ca0, before every check).
      if(svc && svc.keepStolen) for(const k of [st.item, st.gem]) if(k && svc.keepStolen(A, k, 1)){ if(typeof WgTalk==='object' && WgTalk.close) WgTalk.close(); return; }
      const id=this.makeEnchantment(A, st, svc && svc.merchant? svc.merchant() : null);
      if(id==='failed' || M.rec('items', id)){ if(svc) svc.hide && svc.hide(); else this.closeSelf(); return; }   // the window goes, made or failed
      redraw();
    };
    body.appendChild(wgEl('div', {class:'gm-row', style:'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px'},
      wgEl('span', {'data-el':'MenuEnchantment_EnchantmentCost'}, W('sEnchantmentMenu3', 'Enchantment')+': '+points+' / '+cap),
      wgEl('span', {'data-el':'MenuEnchantment_CastCost'}, W('sCastCost', 'Cast Cost')+': '+this.useCost(A, points)),
      wgEl('span', {'data-el':'MenuEnchantment_soulcharge'}, W('sCharges', 'Charge')+': '+(gem? gem.value : 0)),
      svc? wgEl('span', {'data-el':'MenuEnchantment_Cost'}, W('sBarterDialog7', 'Price')+': '+price) : null,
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
  'Alchemy: an apparatus clicked in the pack opens the window. The chance, the potion\'s strength, effects, value, weight and look, the apparatus and what you know of the effects follow the game as read. A click on an apparatus slot goes through those you carry; the game has a list for it.',
  'Spellmaking and Enchanting follow the game as read: the effects of the spells you know, their values, the cost, prices, chances, cast types, and the soul the item needs. Soultrap fills the smallest gem that holds the soul; a soul from a save is not read.');
