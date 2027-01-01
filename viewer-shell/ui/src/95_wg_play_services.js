/* =====================================================================================
   Wraithguard: Play's service windows (PLAY_PLAN.md P5; the game's rules in
   cs-ghidra/archive/r52_services.md), opened from the dialogue window's service buttons and closed
   back to it.

   - The load order's side comes from `editPlayServices` (editcore play_services.rs): the
     speaker's numbers (worked out for an auto-calculated NPC), what it carries, the skills'
     use values and the settings.
   - A conversation's disposition change is partly temporary (`NPC::getDisposition`, r52
     dialogue 2): it shows while the window is up and only the permanent part stays after
     Goodbye (`settle`).
   - The windows have the game's parts and sizes (cs-ghidra/archive/r58_menus.md 4, 5) in the shared look
     (95_wg_play_look.js), read from the install at run time; no art is shipped.

   Words on screen are the install's own GMSTs. Copyright (c) 2026 StaticNation, GPL-2.0 as
   part of this page.
   ===================================================================================== */
const WgPlaySvc={
  open:false, kind:'', who:null, data:null, _el:null, _busy:false,
  rand:Math.random,

  /** The services that have a window here. */
  KINDS:{Persuasion:'persuasion', Barter:'barter', Training:'training', Travel:'travel', Spells:'spells', Repair:'repair', Spellmaking:'spellmaking', Enchanting:'enchanting'},
  has(id){ return Object.prototype.hasOwnProperty.call(this.KINDS, id); },
  /** The vanilla settings, for a load order whose answer lacks one. */
  DEFAULTS:{fFatigueBase:1, fFatigueMult:1, fPersonalityMod:5, fLuckMod:10, fReputationMod:1, fLevelMod:5, iPerMinChance:5, iPerMinChange:10,
    fPerDieRollMult:0.3, fPerTempMult:1, fBribe10Mod:35, fBribe100Mod:75, fBribe1000Mod:150, fDispositionMod:1, fBargainOfferBase:50,
    fBargainOfferMulti:-4, iBarterSuccessDisposition:1, iBarterFailDisposition:-1, fBarterGoldResetDelay:24, iTrainingMod:10,
    iLevelupMajorMult:1, iLevelupMinorMult:1, iLevelupMiscMultAttriubte:1, iLevelupTotal:10, fEndFatigueMult:0.01, fFatigueReturnBase:1.5,
    fFatigueReturnMult:1, fRestMagicMult:0.15, fTravelMult:4000,
    fTravelTimeMult:16000, fMagesGuildTravel:10, fSpellValueMult:10, fRepairMult:3, fRepairAmountMult:3},
  gm(id){ const v=this.data && this.data.gmst? this.data.gmst[id] : null; return v!=null && v!==''? +v : this.DEFAULTS[id]; },
  word(id, dflt){
    const v=this.data && this.data.gmst? this.data.gmst[id] : null;
    return v!=null && String(v).trim()? String(v) : typeof WgMenus==='object'? WgMenus.word(id, dflt) : dflt;
  },

  /* ---- the two sides -------------------------------------------------------------------- */

  /** The fatigue term: max(0, fFatigueBase - fFatigueMult x (1 - fatigue / maximum)). */
  fatigueTerm(A){
    const max=A && A.max? +A.max[2] : 0, part=max>0? (+A.fp||0)/max : 1;
    return Math.max(0, this.gm('fFatigueBase')-this.gm('fFatigueMult')*(1-part));
  },
  /** The player as the formulas read it: the eight attributes, the 27 skills, level, reputation, fatigue term. */
  pc(){
    const T=WgTalk, P=T.player()||{};
    const attr=(P.attr && P.attr.length===8)? P.attr.slice() : [50,50,50,50,50,50,50,50];
    return {P, attr, skills:T.pcSkills(P), level:+P.level||1, rep:+P.reputation||0, fp:this.fatigueTerm(P)};
  },
  /** The speaker the same way. */
  npc(){
    const n=(this.data && this.data.speaker)||{}, A=this.who && this.who.A;
    return {attr:n.attributes||[50,50,50,50,50,50,50,50], skills:n.skills||new Array(27).fill(30), level:+n.level||1, rep:+n.reputation||0,
      fp:this.fatigueTerm(A)};
  },
  /** A skill used: handed to Play's skill counter when it has one (`WgPlay.skillUse`), else kept on the player
   *  (`skillUses[skill]`, the sum of the use values). `use` and `scale` say it as OpenMW's I.SkillProgression does (its
   *  SKILL_USE_TYPES, and what the use value is multiplied by), for the Lua mods (95_wg_play_lua.js). */
  useSkill(skill, amount, use, scale){
    if(!(amount>0)) return;
    if(typeof WgPlay==='object' && typeof WgPlay.skillUse==='function'){ WgPlay.skillUse(skill, amount); return; }
    const P=WgTalk.player(); if(!P) return;
    P.skillUses=P.skillUses||{};
    P.skillUses[skill]=(P.skillUses[skill]||0)+amount;
  },
  /** A skill's use value (SKIL), `which` 0 to 3. */
  useValue(skill, which){ const s=this.data && this.data.skills && this.data.skills[skill]; return s && s.uses? +s.uses[which]||0 : 1; },

  /* ---- gold ------------------------------------------------------------------------------ */

  gold(){ return WgTalk.gold(WgTalk.player()); },
  /** `n` of the player's gold moved (negative takes it). */
  addGold(n){
    const P=WgTalk.player(); if(!P) return 0;
    if(!P.items) P.items=new Map();
    const now=Math.max(0, (P.items.get('gold_001')||0)+n);
    if(now) P.items.set('gold_001', now); else P.items.delete('gold_001');
    return now;
  },

  /* ---- disposition ------------------------------------------------------------------------ */

  /** A change the conversation made: `temp` shows now, `perm` is what stays after Goodbye. */
  shiftDisposition(temp, perm){
    const w=this.who; if(!w || !w.A) return;
    const A=w.A, W=typeof WgAI==='object'? WgAI : null;
    let byte=W && W.dispOf? W.dispOf(A) : null;
    if(byte==null) byte=A.disp!=null? +A.disp : +((this.data && this.data.speaker && this.data.speaker.disposition)!=null? this.data.speaker.disposition : 50);
    if(temp){ A.disp=byte+temp; if(w.disposition!=null) w.disposition=Math.max(0, Math.min(100, w.disposition+temp)); }
    w.dispTemp=(w.dispTemp||0)+temp;
    w.dispPerm=(w.dispPerm||0)+perm;
  },
  /** Goodbye (95_wg_play_talk.js `close`): the temporary change is dropped and the permanent one added. */
  settle(w){
    if(!w || !w.A || !(w.dispTemp || w.dispPerm)) return;
    const A=w.A;
    if(A.disp!=null) A.disp=+A.disp-(w.dispTemp||0)+(w.dispPerm||0);
    else if(w.dispPerm){ const d=this.data && this.data.speaker; A.disp=(d && d.disposition!=null? +d.disposition : 50)+w.dispPerm; }
    w.dispTemp=0; w.dispPerm=0;
  },
  /** The dialogue window closed. */
  closed(who){ this.settle(who); this.hide(); },

  /* ---- persuasion (`persuade` 0x529d10, `ui_onPersuade` 0x600230; cs-ghidra/archive/r52_services.md 3) ------- */

  /** The three ratings of one side; `npc` picks the NPC's column. */
  ratings(s, npc){
    const P=s.attr[6]/this.gm('fPersonalityMod'), L=s.attr[7]/this.gm('fLuckMod'), R=s.rep*this.gm('fReputationMod'), V=s.level*this.gm('fLevelMod');
    const speech=s.skills[25], merc=s.skills[24];
    const r1=(R+L+P+speech)*s.fp;
    return {r1, r2:npc? (V+R+L+P+speech)*s.fp : r1+V, r3:(merc+(npc? R : 0)+L+P)*s.fp};
  },
  /** The chance (a target for rand 0..99) of one kind: admire, intimidate, taunt, bribe10, bribe100, bribe1000. */
  target(kind, pc, npc, disp){
    const a=this.ratings(pc, false), b=this.ratings(npc, true), d=1-0.02*Math.abs(disp-50);
    const r=kind==='intimidate'? 'r2' : kind.startsWith('bribe')? 'r3' : 'r1';
    let t=d*(a[r]-b[r]+50);
    if(kind.startsWith('bribe')) t+=this.gm('f'+'Bribe'+kind.slice(5)+'Mod');
    return Math.max(this.gm('iPerMinChance'), t);
  },
  /** One attempt, from a roll 0..99: {success, roll, target, temp, perm, fight, flee}. `temp` is the disposition
   *  change shown (held so that `disp` stays within 0..100), `perm` what stays; fight and flee are changes. Pure. */
  outcome(kind, target, roll, disp){
    const die=this.gm('fPerDieRollMult'), tm=this.gm('fPerTempMult')||1, least=this.gm('iPerMinChange');
    // Taunt needs the roll under its target; the others succeed on a tie (cs-ghidra/archive/r72_guesses_and_rows.md 12, H). A tied Taunt changes nothing.
    const success=kind==='taunt'? roll<target : roll<=target, T=Math.trunc;
    const held=t=>Math.max(0, Math.min(100, disp+t))-disp;
    let temp=0, perm=0, fight=0, flee=0;
    if(kind==='intimidate'){
      let m=T(target-roll); if(m===0) m=1;
      const f=m*die*tm, c=-Math.abs(T(m*die));
      if(success){
        const step=Math.max(least, T(f)); flee=step; fight=-step;
        if(Math.abs(c)>=least){ temp=held(Math.abs(T(c*tm))); perm=-T(temp/tm); }
      }else{ temp=held(T(c*tm)); perm=c; }
    }else if(kind==='taunt'){
      const m=Math.abs(T(target-roll)), f=m*die*tm;
      let c=T(-m*die);
      if(success){ const step=Math.max(least, T(f)); fight=step; flee=-step; c=Math.min(c, -least); }
      temp=held(T(c*tm)); perm=T(temp/tm);
    }else{
      let c=T(die*(target-roll));
      if(success) c=Math.max(c, least);
      temp=held(T(c*tm)); perm=T(temp/tm);
    }
    // -0 reads as 0.
    return {success, roll, target, temp:temp||0, perm:perm||0, fight:fight||0, flee:flee||0};
  },
  /** The choices of the Persuasion window: [kind, GMST, fallback, gold it needs]. */
  PERSUADE:[['admire','sAdmire','Admire',0], ['intimidate','sIntimidate','Intimidate',0], ['taunt','sTaunt','Taunt',0],
    ['bribe10','sBribe10Gold','Bribe 10 Gold',10], ['bribe100','sBribe100Gold','Bribe 100 Gold',100], ['bribe1000','sBribe1000Gold','Bribe 1000 Gold',1000]],
  /** A choice made: the roll, the changes, the skill use, the gold, then the reply (the Persuasion topic for that
   *  outcome) with its result script. */
  async persuade(kind){
    const row=this.PERSUADE.find(r=>r[0]===kind), w=this.who, T=WgTalk;
    if(!row || !w || this._busy || this.gold()<row[3]) return null;
    this._busy=true;
    try{
      const disp=w.disposition==null? 50 : w.disposition;
      const roll=Math.floor(this.rand()*100);
      const o=this.outcome(kind, this.target(kind, this.pc(), this.npc(), disp), roll, disp);
      const A=w.A;
      this.shiftDisposition(o.temp, o.perm);
      if(o.fight || o.flee){
        const r=(A.rates||[0,0,0,0]).slice(), held=v=>Math.max(0, Math.min(100, v));
        r[1]=held((+r[1]||0)+o.fight); r[2]=held((+r[2]||0)+o.flee); A.rates=r;
      }
      const bribe=row[3]>0;
      if(!o.success) this.useSkill(25, this.useValue(25, 1), 1, 1);
      else{
        this.useSkill(25, this.useValue(25, 0), 0, 1);
        if(bribe){
          // The game gives Mercantile Speechcraft's failure value here, not one of its own. To OpenMW's Lua it is
          // Mercantile_Bribe (1), scaled so that it is worth the same. TODO(guess): how OpenMW's persuasion calls skillUsed for
          // a bribe (TODO.md, Play's Lua guesses).
          const mb=this.useValue(24, 1);
          this.useSkill(24, this.useValue(25, 1), 1, mb>0? this.useValue(25, 1)/mb : 1);
          this.addGold(-row[3]);
          if(A.items) A.items.set('gold_001', (A.items.get('gold_001')||0)+row[3]);
        }
      }
      this.hide();
      const word=kind.startsWith('bribe')? 'Bribe' : row[2];
      const topic=word+(o.success? ' Success' : ' Fail');
      const r=await T.ask(w, topic, 0);
      T.take(r);
      const line=r && r.line;
      // An Info Refusal in its place is not the persuasion's reply.
      if(line && String(line.topic||'').toLowerCase()===topic.toLowerCase()){ T.say(line, this.word(row[1], row[2])); await T.refresh(); }
      else T.log.push({notice:this.word(row[1], row[2])+': '+(o.success? 'success' : 'failure')});
      T.draw();
      return o;
    }catch(e){ T.log.push({error:String(e && e.message || e)}); T.draw(); return null; }
    finally{ this._busy=false; }
  },
  drawPersuasion(body){
    const gold=this.gold();
    body.appendChild(wgEl('div', {class:'gm-box', 'data-el':'MenuPersuasion_ServiceList', style:'margin:4px'},
      this.PERSUADE.map(([kind, id, dflt, need])=>wgEl('a', {class:'row'+(gold<need? ' off' : ''), 'data-pk':kind}, this.word(id, dflt)))));
    body.querySelectorAll('[data-pk]').forEach(a=>a.onclick=()=>this.persuade(a.dataset.pk));
  },

  /* ---- the price of a trade or service (`determineBarterPrice` 0x52aa50; cs-ghidra/archive/r52_services.md 1) ---- */

  /** `base` gold as this speaker asks it (`paying`) or gives it. A creature takes the base price. Pure. */
  priceFrom(base, paying, pc, npc, disp, creature){
    base=Math.trunc(base);
    if(creature) return base;
    const side=(s, add)=>(add+Math.min(100, s.skills[24])+Math.min(10, 0.1*s.attr[7])+Math.min(10, 0.2*s.attr[6]))*s.fp;
    const a=side(pc, disp-50), b=side(npc, 0);
    const buy=0.01*(100-0.5*(a-b)), sell=0.01*(50-0.5*(b-a));
    const m=Math.fround(paying? buy : Math.min(buy, sell));   // the game holds it in single precision
    return Math.max(1, m<1? Math.trunc(Math.fround(base*m)) : base+Math.trunc(Math.fround(Math.fround(m-1)*base)));
  },
  isCreature(){ const n=this.data && this.data.speaker; return !!(n && n.creature); },
  disposition(){ const w=this.who; return w && w.disposition!=null? w.disposition : 50; },
  price(base, paying){ return this.priceFrom(base, paying, this.pc(), this.npc(), this.disposition(), this.isCreature()); },

  /* ---- barter (`ui_showBarterMenu`; cs-ghidra/archive/r52_services.md 2, 10) ------------------------------------ */

  /** The record types each service flag trades (`ui_MenuBarter_serviceActorCanTradeTile` 0x5a5f00). */
  TRADES:{WEAP:'BARTERS_WEAPONS', ARMO:'BARTERS_ARMOR', CLOT:'BARTERS_CLOTHING', BOOK:'BARTERS_BOOKS', INGR:'BARTERS_INGREDIENTS',
    LOCK:'BARTERS_LOCKPICKS', PROB:'BARTERS_PROBES', LIGH:'BARTERS_LIGHTS', APPA:'BARTERS_APPARATUS', REPA:'BARTERS_REPAIR_ITEMS',
    MISC:'BARTERS_MISC_ITEMS', ALCH:'BARTERS_ALCHEMY'},
  /** Whether a merchant with these flags trades the item: an enchanted one with the magic items flag, else by its type; never
   *  gold or a key. */
  canTrade(id, item, flags){
    if(!item || /^gold_(001|005|010|025|100)$/.test(id)) return false;
    if(item.enchanted && flags.includes('BARTERS_ENCHANTED_ITEMS')) return true;
    if(item.tag==='MISC' && item.key) return false;
    const f=this.TRADES[item.tag];
    return !!f && flags.includes(f);
  },
  info(id){ return (this.data && this.data.items && this.data.items[String(id).toLowerCase()]) || null; },
  /** What a leveled list gives a player of `level`: an item id, or null. */
  leveled(id, level, depth){
    const x=this.info(id);
    if(!x || x.tag!=='LEVI') return id;
    if((depth||0)>8 || this.rand()*100<x.chanceNone) return null;
    let open=(x.list||[]).filter(e=>+e[1]<=level);
    if(!open.length) return null;
    if(!x.allLevels){ const top=Math.max(...open.map(e=>+e[1])); open=open.filter(e=>+e[1]===top); }
    const got=open[Math.floor(this.rand()*open.length)];
    return this.leveled(String(got[0]).toLowerCase(), level, (depth||0)+1);
  },
  /** Game time in hours, for the barter gold's reset: by DaysPassed, so that it runs on whatever the calendar does
   *  (`WgPlayRest.passHour`); by the date where there is no such global. */
  hours(){
    const S=typeof WgScripts==='object'? WgScripts : null, st=S && S.state; if(!st) return 0;
    const passed=st.globals && st.globals.get('dayspassed');
    let d=passed? +passed.v||0 : (+st.year||427)*365+(+st.day||1);
    for(let m=0; !passed && m<(+st.month||0); m++) d+=WgTalk.MONTH_DAYS[m]||30;
    const h=S.global? S.global('gamehour') : null;
    return d*24+(h? +h.v : 12);
  },
  merchants:new Map(),
  /** The merchant's barter gold and stock, kept by reference across cells: leveled lists picked once, and the gold back to
   *  the record's after fBarterGoldResetDelay hours. */
  merchant(){
    const w=this.who, A=w.A, n=this.data.speaker||{}, key=A.key||w.id;
    let m=this.merchants.get(key);
    if(!m){
      const stock=new Map(), level=+(WgTalk.player()||{}).level||1;
      for(const [id, signed] of A.items||[]){
        const count=Math.abs(signed), x=this.info(id);
        if(x && x.tag==='LEVI'){
          let got=null;
          for(let i=0; i<count; i++){ if(i===0 || x.each) got=this.leveled(id, level); if(got) stock.set(got, (stock.get(got)||0)+1); }
        }else stock.set(id, (stock.get(id)||0)+count);
      }
      // Its restocking entries (negative counts): never lowered by a sale, raised for good by what is sold to it.
      const fixed=new Set((n.inventory||[]).filter(([c, id])=>c<0 && (this.info(id)||{}).tag!=='LEVI').map(([, id])=>String(id).toLowerCase()));
      m={id:w.id, fixed, gold:+n.gold||0, base:+n.gold||0, stamp:0, stock, items:stock};   // `items`: the holder of its copies (95_wg_play_menus.js `WgCopies`)
      this.merchants.set(key, m);
    }
    A.items=m.stock;
    if(m.gold!==m.base && this.hours()-m.stamp>=this.gm('fBarterGoldResetDelay')) m.gold=m.base;
    return m;
  },
  /** What the merchant owns in the player's cell and sells too (`addMerchantItems` 0x6337c0): the contents of each
   *  container that is its own, and its own loose things that weigh something (no light that cannot be carried, not the
   *  werewolf robe). A faction's are not the merchant's. */
  async shelves(who){
    const S=typeof WgScripts==='object'? WgScripts : null, M=typeof WgMenus==='object'? WgMenus : null;
    if(!S || !S.cellOf || !M || typeof listCellRefs!=='function') return [];
    const inside=S.cellOf({player:true}), at=S.posOf({player:true});
    const list=await listCellRefs(inside || Math.floor(at[0]/8192)+','+Math.floor(at[1]/8192));
    await M.load();
    const owner=String(who.id).toLowerCase(), out=[];
    for(const r of list.rows){
      const key=r[0], id=String(r[1]).toLowerCase();
      if(String(r[5]||'').toLowerCase()!==owner || (S.disabled && S.disabled.has(key)) || (S.deleted && S.deleted.has(key))) continue;
      if(r[2]==='CONT'){
        const inst=S.inst && S.inst.get(key), C=(inst && S.actorOf(inst, true)) || S.actorOf({key, id}, true);
        if(C){ M.rollLists(C); out.push({C}); }
      }else{
        const [item, n]=M.stack(id), rec=M.rec('items', item);
        if(rec && item!=='werewolfrobe' && !(rec.t==='LIGH' && !rec.carry) && rec.w>0) out.push({key, id:item, n});
      }
    }
    return out;
  },
  /** The merchant's pane: its own stock and what it owns around it. */
  shelf(){
    const out=new Map(this.merchant().stock), add=(id, n)=>{ if(n && id!=='gold_001') out.set(id, (out.get(id)||0)+Math.abs(n)); };
    for(const s of this.sources||[]){ if(s.C) for(const [id, n] of s.C.items) add(id, n); else add(s.id, s.n); }
    return out;
  },
  /** The rows of `id` on the merchant's pane that are not as new: {H, n, d}, its own first, then its containers'. */
  usedOn(id){
    const out=[]; if(typeof WgCopies!=='object') return out;
    for(const H of [this.merchant(), ...(this.sources||[]).filter(s=>s.C).map(s=>s.C)]) if(H.items.has(id)) for(const x of WgCopies.list(H, id, true)) if(x.d) out.push({H, n:x.n, d:x.d});
    return out;
  },
  /** The player's or the merchant's rows of `id`, {key, n, d, worn}: on the merchant's side the number is `usedOn`'s. */
  rowsOf(side, id, n){
    if(typeof WgCopies!=='object') return [{key:id, n, d:null, worn:side==='sell' && !!((WgTalk.player()||{}).equipped||new Set()).has(id)}];
    if(side==='sell') return WgCopies.list(WgTalk.player(), id);
    const used=this.usedOn(id), fresh=n-used.reduce((a, x)=>a+x.n, 0);
    return used.map((x, i)=>({key:WgCopies.key(id, i), n:x.n, d:x.d, worn:false})).concat(fresh>0? [{key:id, n:fresh, d:null, worn:false}] : []);
  },
  part(key){ return typeof WgCopies==='object'? WgCopies.split(key) : [key, '']; },
  dataOf(side, key){
    if(typeof WgCopies!=='object') return null;
    const [id, at]=this.part(key);
    if(side==='sell') return WgCopies.dataAt(WgTalk.player()||{}, id, at);
    const x=typeof at==='number' && this.usedOn(id)[at]; return x? x.d : null;
  },
  /** Takes `n` of `id` off the pane: the merchant's own first, then its containers', then what lies about. A container's
   *  restocking entry (a negative count) stays. */
  unstock(id, n){
    const stock=this.merchant().stock, S=typeof WgScripts==='object'? WgScripts : null;
    // As new ones: what is worn is bought by its own row (`makeOffer`).
    const K=typeof WgCopies==='object'? WgCopies : null, m=this.merchant();
    const cut=(H, have)=>{ if(K){ n-=K.take(H, id, n, H.items.get(id)>0 && K.state(H, id, true).act || (H._spare && H._spare.has(id))? 'f' : '', true).n; return; }
      const t=Math.min(n, have); n-=t; if(have>t) H.items.set(id, have-t); else H.items.delete(id); };
    if(m.fixed && m.fixed.has(id) && stock.get(id)>0) n-=Math.min(n, stock.get(id));   // 0x5a6170 takes nothing off such a stack
    else if(stock.get(id)>0) cut(m, stock.get(id));
    for(const s of this.sources||[]){
      if(!(n>0)) break;
      if(s.C){
        const have=s.C.items.get(id)||0;
        if(have>0) cut(s.C, have); else n-=Math.min(n, -have);
      }else if(s.id===id && s.n>0){
        const t=Math.min(n, s.n); n-=t; s.n-=t;
        if(!s.n && S){ S.disabled.add(s.key); if(S.deleted) S.deleted.add(s.key); S._dirtyScene=true; }
      }
    }
  },
  /** Picks, probes and repair tools: worn by their uses. */
  isTool(x){ return !!x && (x.tag==='LOCK' || x.tag==='PROB' || x.tag==='REPA'); },
  /** One item's worth on a tile (0x5a46e0): a weapon or armor by that copy's condition over its best, a tool by
   *  its uses left, on either side; a filled soul gem its value x the soul's. Play keeps no light time left, so lights are at their value. */
  worth(side, key){ return this.worthWith(this.part(key)[0], this.dataOf(side, key)); },
  worthWith(id, d){
    const x=this.info(id)||{}, value=x.value||0, share=(v, max)=>Math.trunc(value*Math.min(max, v)/max);
    if(!d) return value;
    if(d.s && typeof WgPlayCraft==='object' && WgPlayCraft.soulOf(d.s)>0) return Math.trunc(value*WgPlayCraft.soulOf(d.s));
    if(this.isTool(x)) return d.u!=null? share(d.u, +x.uses||+x.health||1) : value;
    // A light: trunc(time left / light time x value) (`ui_getInventoryTileBarterValue` 0x5a46e0, cs-ghidra/items_services_and_lists.md).
    if(x.tag==='LIGH') return d.c!=null && +x.time>0? share(d.c, +x.time) : value;
    return d.c!=null && x.health>0 && (x.tag==='WEAP' || x.tag==='ARMO')? share(d.c, x.health) : value;
  },
  /** `n` of a row; of an id alone, those as new go first and the one in use last. */
  stackWorth(side, key, n){
    const [id, at]=this.part(key);
    if(side!=='sell' || at!=='' || typeof WgCopies!=='object') return n*this.worth(side, key);
    const s=WgCopies.state(WgTalk.player(), id), used=s.sp.slice().reverse().concat(s.act? [s.d] : []), k=Math.min(n, s.fresh);
    return k*this.worthWith(id, null)+used.slice(0, n-k).reduce((a, d)=>a+this.worthWith(id, d), 0);
  },
  /** The net gold the price formula gives for what is on the table (positive: the player is paid). A stack is priced as one. */
  total(){
    let net=0;
    for(const [id, n] of this.deal.sell) net+=this.price(this.stackWorth('sell', id, n), false);
    for(const [id, n] of this.deal.buy) net-=this.price(this.stackWorth('buy', id, n), true);
    return net;
  },
  /** Moves `n` of an item onto (or, negative, off) the table: side 'buy' (the merchant's) or 'sell' (the player's). */
  pick(side, key, n){
    const [id, at]=this.part(key), all=((side==='buy'? this.shelf() : (WgTalk.player()||{}).items)||new Map()).get(id)||0;
    const have=at==='' && side==='sell'? all : (this.rowsOf(side, id, all).find(x=>x.key===key)||{n:0}).n;
    if(side==='sell' && n>0 && !this.canTrade(id, this.info(id), this.data.speaker.serviceFlags||[])){
      this.note=this.word('sBarterDialog4', 'I don\'t trade in that sort of thing.'); this.draw(); return false;
    }
    const d=this.deal[side], now=Math.max(0, Math.min(have, (d.get(key)||0)+n));
    if(now) d.set(key, now); else d.delete(key);
    this.offer=null; this.note='';
    this.draw();
    return true;
  },
  /** The chance's target for an offer (`barterBargainAdjust` 0x52ad30): percent is how far the offer is from the asking total. */
  haggleTarget(asked, offered){
    const percent=asked<0? Math.trunc(100*((-asked)-(-offered))/(-asked)) : Math.trunc(100*(offered-asked)/offered);
    const side=(s, add)=>(add+s.skills[24]+0.1*s.attr[7]+0.2*s.attr[6])*s.fp;
    const a=side(this.pc(), this.gm('fDispositionMod')*(this.disposition()-50)), b=side(this.npc(), 0);
    return {percent, target:this.gm('fBargainOfferBase')+this.gm('fBargainOfferMulti')*percent+Math.abs(Math.trunc(a-b))};
  },
  /** Whether a thing the player offers was stolen from this merchant or its faction (`checkOffersForStolenGoods` 0x5a6a60, an
   *  NPC's only, before the gold is looked at): the merchant keeps that stack for nothing, a theft of its worth is reported,
   *  seen by whoever is within the alarm's reach, and the barter closes. */
  offeredStolen(P){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, T=WgTalk, w=T.who; if(!F || !F.stolenFrom || !w || this.isCreature()) return false;
    for(const [key, n] of this.deal.sell) if(this.keepStolen(P, key, n)){
      this.deal={buy:new Map(), sell:new Map()}; this.offer=null;
      this.hide(); if(T.open) T.draw();
      return true;
    }
    return false;
  },
  /** `n` of `key` if it was stolen from this speaker or its faction: the speaker keeps it, the theft is reported, and so says
   *  sNotifyMessage49 (barter, and an enchanter's service 0x5c6ca0). True when it was kept. */
  keepStolen(P, key, n){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, T=WgTalk, w=T.who; if(!F || !F.stolenFrom || !w || this.isCreature()) return false;
    const marks=['n:'+String(w.id||'').toLowerCase()]; const fac=(w.speaker && w.speaker.faction)||(this.data && this.data.speaker && this.data.speaker.faction); if(fac) marks.push('f:'+String(fac).toLowerCase());
    const [id, at]=this.part(key), mark=F.stolenFrom(P, id, marks); if(!mark) return false;
    const m=this.merchant(), r=F.itemRec(id), S=WgScripts, got=WgCopies.take(P, id, n, at);
    WgCopies.give(m, id, got.n, got.ds); P._gearSig=null;
    P._offered={mark, id:w.id, key:w.key};
    if(F.everyone) F.everyone(S);
    if(S.commitCrime) S.commitCrime('Theft', {value:+(r && r.v)||0, victim:w.t||null, known:true});
    F.say(T.fmt(this.word('sNotifyMessage49', 'The %s was stolen from this merchant'), (r && r.n)||id));
    return true;
  },
  /** The Offer button: `offer` is the net gold (positive: to the player). The gold checks, then the game's haggle. */
  makeOffer(offer){
    if(!this.deal.buy.size && !this.deal.sell.size) return false;
    const m=this.merchant(), asked=this.total(), P=WgTalk.player(), T=WgTalk;
    offer=offer==null? asked : Math.trunc(offer);
    if(this.offeredStolen(P)) return false;
    if(offer<=0 && this.gold()< -offer){ this.note=this.word('sBarterDialog1', 'You don\'t have enough gold.'); this.draw(); return false; }
    if(offer>0 && m.gold<offer){ this.note=this.word('sBarterDialog2', 'The merchant doesn\'t have enough gold.'); this.draw(); return false; }
    // Under one percent more counts as the asking total to a creature (`barterBargainAdjust` 0x52ad30: the percent is cut to 0).
    let ok=offer<=asked || (this.isCreature() && this.haggleTarget(asked, offer).percent===0);
    if(!ok && !this.isCreature()){
      const h=this.haggleTarget(asked, offer);
      ok=Math.floor(this.rand()*100)<=h.target;
      if(ok) this.useSkill(24, h.percent*this.useValue(24, 0), 0, h.percent);
    }
    if(!this.isCreature()){
      const d=this.disposition(), by=this.gm(ok? 'iBarterSuccessDisposition' : 'iBarterFailDisposition');
      this.shiftDisposition(Math.max(0, Math.min(100, d+by))-d, 0);
    }
    if(!ok){ this.note=this.word('sBarterFailure', 'The offer is refused.'); this.draw(); if(T.open) T.draw(); return false; }
    if(!P.items) P.items=new Map();
    // Each row by what it is, first: the numbers of the rows move as copies go. What is sold leaves before what is bought comes in.
    const rows=(side, D)=>[...D].map(([key, n])=>{ const [id, at]=this.part(key); return {id, n, at, d:typeof at==='number'? this.dataOf(side, key) : null, H:side==='buy' && typeof at==='number'? this.usedOn(id)[at].H : null}; });
    const buy=rows('buy', this.deal.buy), sell=rows('sell', this.deal.sell), had=[];
    for(const x of buy){ if(x.H) had.push([x.id, x.n, WgCopies.take(x.H, x.id, x.n, x.d, true).ds]); else{ this.unstock(x.id, x.n); had.push([x.id, x.n, null]); } }
    for(const x of sell){ const got=WgCopies.take(P, x.id, x.n, x.d||x.at); WgCopies.give(m, x.id, got.n, got.ds); }
    for(const [id, n, ds] of had) WgCopies.give(P, id, n, ds);
    this.addGold(offer);
    m.gold-=offer; m.stamp=this.hours();
    this.deal={buy:new Map(), sell:new Map()}; this.offer=null;
    this.note=this.word('sBarterSuccess', 'Done.');
    this.draw(); if(T.open) T.draw();
    return true;
  },
  prepareBarter(){ this.deal={buy:new Map(), sell:new Map()}; this.offer=null; this.note=''; },
  /** The filter of the merchant's window, the inventory's own five. */
  BARTER_FILTERS:[['all','MenuBarter_Wornfilter','sAllTab','All'], ['weapon','MenuBarter_WeaponFilter','sWeaponTab','Weapon'], ['apparel','MenuBarter_ApparelFilter','sApparelTab','Apparel'],
    ['magic','MenuBarter_MagicFilter','sMagicTab','Magic'], ['misc','MenuBarter_MiscFilter','sMiscTab','Misc']],
  filter:'all',
  /** A tile of the trade: `table` one that has changed sides, marked as the game marks it; a click sends one back. */
  barterTile(side, key, n, table, open, row){
    const id=this.part(key)[0], x=this.info(id)||{}, M=typeof WgMenus==='object' && WgMenus.D? WgMenus : null, P=WgTalk.player()||{};
    const attrs=Object.assign({'data-bs':side}, table? {'data-bb':key} : {'data-bi':key});
    const it={id, count:n, name:x.name||id, r:M? M.item(id) : {}, key, d:row? row.d : this.dataOf(side, key), equipped:!table && !!(row && row.worn)};
    const el=M? M.tile('MenuBarter_Thing', it, attrs, P, ()=>['Price: '+this.price(this.stackWorth(side, key, n), side==='buy'), 'Click moves one, Shift+click all'])
      : wgEl('div', Object.assign({class:'wg-cell'}, attrs), it.name+(n>1? ' ('+n+')' : ''));
    if(table) el.classList.add('deal'); else if(!open) el.classList.add('off');
    el.onclick=e=>{ if(M && M.justDragged && M.justDragged()) return; if(M) M.hideTip(); this.pick(side, key, (table? -1 : 1)*(e && e.shiftKey? 1e9 : 1)); };
    // Dragged to the other pane: onto the table, or off it, a stack asking how many (`askCount`) unless Shift is held.
    if(M && M.draggable && (table || open)) M.draggable(el, it, 'barter', (under, all)=>this.dropTile(side, key, n, table, under, all, it));
    return el;
  },
  /** Which barter pane an element lies in: 'mine' the player's, 'theirs' the merchant's, else null. */
  paneOf(el){
    if(!el || !el.closest) return null;
    if(el.closest('[data-el=MenuBarter_scrollpane]')) return 'theirs';
    if(el.closest('[data-el=MenuInventory_scrollpane]')) return 'mine';
    return null;
  },
  /** A barter tile let go over `under`: into the other pane it goes on the table (or back off it), `n` of it at most. */
  async dropTile(side, key, n, table, under, all, it){
    const at=(side==='sell')!==!!table? 'mine' : 'theirs', to=this.paneOf(under);
    if(!to || to===at) return false;
    const M=typeof WgMenus==='object'? WgMenus : null;
    const k=n>1 && !all && M && M.askCount? await M.askCount(Object.assign({}, it, {count:n}), side==='sell'? this.word('sQuanityMenuMessage01', 'How many to sell') : this.word('sQuanityMenuMessage02', 'How many to buy')) : n;
    if(!(k>0)) return false;
    return this.pick(side, key, (table? -1 : 1)*k);
  },
  /** The two windows: the player's goods at the left, the merchant's at the right with what the trade comes to. What is
   *  on the table stands in the other one's pane until the offer is taken. */
  barterWindows(){
    const m=this.merchant(), flags=this.data.speaker.serviceFlags||[], mine=(WgTalk.player()||{}).items||new Map();
    const M=typeof WgMenus==='object' && WgMenus.D? WgMenus : null, name=id=>(this.info(id)||{}).name||id;
    const cells=(side, stock, other, shows)=>{
      const out=[];
      for(const [id, n] of stock) if(shows(id)) for(const x of this.rowsOf(side, id, Math.abs(n))){ const left=x.n-(this.deal[side].get(x.key)||0); if(left>0) out.push([{r:M? M.item(id) : {}, name:name(id), id, equipped:!!x.worn}, this.barterTile(side, x.key, left, false, this.canTrade(id, this.info(id), flags), x)]); }
      // The game's order (95_wg_play_menus.js `byGame`): what is offered first (below), then worn, kind and name.
      out.sort((a, b)=>M? M.byGame(a[0], b[0]) : a[0].name.localeCompare(b[0].name));
      return [...this.deal[other]].map(([id, n])=>this.barterTile(other, id, n, true)).concat(out.map(x=>x[1]));
    };
    const pane=(el, list)=>WgLook.tiles({'data-el':el, 'data-keep':'', style:'flex:1;min-height:58px;margin:4px'}, list);
    const passes=id=>this.filter==='all' || !M || M.passes(M.item(id), this.filter);
    const filters=wgEl('div', {class:'fl'}, this.BARTER_FILTERS.map(([id, el, k, d])=>{
      const b=wgEl('button', {'data-el':el, class:this.filter===id? 'on' : ''}, this.word(k, d)); b.onclick=()=>{ this.filter=id; this.draw(); }; return b; }));
    const asked=this.total(), offer=this.offer==null? asked : this.offer;
    // The box holds the gold without its direction, which is the asking total's.
    const input=wgEl('input', {type:'number', id:'wgSvcOffer', min:0, value:Math.abs(offer), 'data-el':'MenuBarter_Price'});
    const read=()=>(asked<0? -1 : 1)*Math.abs(Math.trunc(+input.value||0));
    input.onchange=()=>{ this.offer=read(); };
    const step=by=>e=>{ input.value=Math.max(0, Math.abs(Math.trunc(+input.value||0))+by*(e && e.shiftKey? 10 : 1)); this.offer=read(); };
    const arrow=(el, cls, text, by)=>{ const b=wgEl('button', {class:'gm-arrow '+cls, 'data-el':el, 'aria-label':text, title:'Shift: by 10'}, cls==='u'? '\u25b2' : '\u25bc'); b.onclick=step(by); return b; };
    const make=wgEl('button', {id:'wgSvcMake', 'data-el':'MenuBarter_Offerbutton'}, this.word('sBarterDialog8', this.word('sOffer', 'Offer'))); make.onclick=()=>this.makeOffer(read());
    const close=wgEl('button', {id:'wgSvcClose', 'data-el':'MenuBarter_Cancelbutton'}, this.word('sCancel', 'Cancel'));
    const win=(el, title, kids)=>wgEl('div', {class:'wg-win drag box barter', 'data-el':el}, WgLook.title(title), wgEl('div', {class:'in'}, kids));
    return [
      win('MenuInventory', (WgTalk.player()||{}).name||'You', [M? wgEl('div', {class:'fl'}, M.weightBar('MenuInventory_Weightbar', M.player())) : null,
        pane('MenuInventory_scrollpane', cells('sell', mine, 'buy', id=>id!=='gold_001' && !!this.info(id)))]),
      win('MenuBarter', this.who.name||this.who.id, [filters, pane('MenuBarter_scrollpane', cells('buy', this.shelf(), 'sell', id=>this.canTrade(id, this.info(id), flags) && passes(id))),
        wgEl('div', {class:'of gm-row'}, wgEl('div', {class:'ar'}, arrow('MenuBarter_arrowup', 'u', 'More', 1), arrow('MenuBarter_arrowdown', 'd', 'Less', -1)),
          wgEl('div', {class:'tt'}, wgEl('div', null, asked<0? this.word('sTotalCost', 'Total Cost') : this.word('sTotalSold', 'Total Sold')), input),
          wgEl('div', null, wgEl('div', {class:'gd', 'data-el':'MenuBarter_yourgold'}, this.word('sYourGold', 'Your Gold')+': '+this.gold()),
            wgEl('div', {class:'mg', 'data-el':'MenuBarter_BarterGold'}, this.word('sSellerGold', 'Seller Gold')+': '+m.gold))),
        this.note? wgEl('div', {class:'nt'}, this.note) : null,
        wgEl('div', {class:'gm-end', style:'margin:4px'}, make, close)])];
  },

  /* ---- time (`game_restOneHour` 0x6350b0; cs-ghidra/archive/r52_rest_level.md 3) --------------------------------- */

  /** `n` hours of waiting: the clock an hour at a time and the player's fatigue back, by rest's own rules
   *  (95_wg_play_rest.js). Travel's hours (`asleep`) also give health and magicka, as sleep does, and to every living
   *  actor, not the player alone: the game's loop goes over all its mobile actors (0x6195f0). */
  passHours(n, asleep){
    const R=typeof WgPlayRest==='object'? WgPlayRest : null, S=typeof WgScripts==='object'? WgScripts : null; if(!R || !S || !S.state) return;
    for(let i=0; i<n; i++){
      R.hourPasses(!!asleep, !!asleep);
      R.hourRuns();
    }
  },

  /* ---- training (`ui_showTrainingWindow` 0x617b20, `onTrain` 0x618190; cs-ghidra/archive/r52_services.md 5) ------- */

  skillName(i){
    if(typeof WgPlayFight==='object' && WgPlayFight.skillName) return WgPlayFight.skillName(i);
    return 'skill '+i;
  },
  /** The trainer's three highest skills, the first in the game's order among equals. */
  trained(){
    const s=(this.data.speaker && this.data.speaker.skills)||[];
    return s.map((v, i)=>i).sort((a, b)=>s[b]-s[a] || a-b).slice(0, 3);
  },
  /** The player's skill `i` or attribute without what is fortified or drained on it (95_wg_play_fight.js `modOf`). */
  baseOf(P, kind, i, value){ const F=typeof WgPlayFight==='object'? WgPlayFight : null; return (+value||0)-(F && F.modOf && P? F.modOf(P, kind, i) : 0); },
  /** The player's skill `i` as training reads it: as it stands, what is fortified or drained on it counted (0x617b20,
   *  0x618213); the Code Patch's fix 33 takes that off (cs-ghidra/code_patch.md 7). */
  trainValue(P, i){ const v=+WgTalk.pcSkills(P)[i]||0; return this.trainBase()? this.baseOf(P, 'skill', i, v) : v; },
  trainBase(){ return typeof WgCodePatch==='object' && WgCodePatch.on(33); },
  trainingPrice(i){ return this.price(Math.trunc(this.gm('iTrainingMod')*this.trainValue(WgTalk.player(), i)), true); },
  /** One point of skill `i`, or the game's refusal. The level counters take the class settings swapped (the minor skill
   *  the Major ones), no specialization count, and the skill's experience stays. */
  train(i){
    const P=WgTalk.player(), T=WgTalk, sk=T.pcSkills(P), price=this.trainingPrice(i);
    const rec=(this.data.skills||[])[i]||{}, trainer=+((this.data.speaker.skills||[])[i])||0;
    const refuse=(id, text)=>{ this.note=this.word(id, text); this.draw(); return false; };
    // The governing attribute: the dialogue's skill table, else the menus' records (no Strength for a table not sent).
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, alt=F && F.skillType? F.skillType(P, i).attr : -1;
    const has=this.trainValue(P, i), a=rec.attribute!=null? rec.attribute|0 : alt>=0? alt : 0;
    if(has>trainer || (has===trainer && this.trainBase())) return refuse('sServiceTrainingWords', 'I cannot train you: you know more of this than I do.');
    if(this.gold()<price) return false;
    // The attribute's test is by both as they stand, patched too (0x618314).
    if(!((+sk[i]||0)<(+this.pc().attr[a]||0))) return refuse('sNotifyMessage17', 'You cannot train a skill above its governing attribute.');
    const m=this.merchant();
    // The point itself, Play's or (with OpenMW's skill scripts on) the Lua's, whose own message says it. TODO(guess): the
    // default level up handler's message and sound (TODO.md, Play's Lua guesses).
    const own=this.trainPoint(P, i, sk, rec)!==null;
    this.addGold(-price); m.gold+=price; m.stamp=this.hours();
    const said=this.word('sNotifyMessage39', 'Your %s skill increased to %d.').replace('%s', this.skillName(i)).replace('%d', this.baseOf(P, 'skill', i, sk[i]));
    const level=(P.levelProgress|0)>=this.gm('iLevelupTotal');
    this.hide(); T.close(true);
    this.passHours(2);
    if(!own) return true;
    const S=typeof WgScripts==='object'? WgScripts : null; if(S && S.sound) S.sound('skillraise', 1, null, 1);
    if(typeof WgPlay==='object' && WgPlay.say) WgPlay.say(said+(level? ' '+this.word('sLevelUpMsg', 'You should rest and meditate on what you have learned.') : ''), 5000);
    return true;
  },
  /** The trained point: the skill and the level's counters. 95_wg_play_lua.js puts the Lua's I.SkillProgression before
   *  it (source 'trainer'), and answers null when the Lua took it. */
  trainPoint(P, i, sk, rec){
    if(this.baseOf(P, 'skill', i, sk[i])<100) sk[i]+=1;
    P._gearSig=null;
    const c=(typeof WgMenus==='object' && WgMenus.classOf && WgMenus.classOf(P)) || this.data.class || {};
    const set=(c.minor||[]).includes(i)? 'iLevelupMajorMult' : (c.major||[]).includes(i)? 'iLevelupMinorMult' : null;
    const counts=P.attrCount||(P.attrCount=new Array(8).fill(0));
    if(set) P.levelProgress=(P.levelProgress|0)+this.gm(set);
    if(rec.attribute>=0 && rec.attribute<8) counts[rec.attribute]+=this.gm(set||'iLevelupMiscMultAttriubte');
    return true;
  },
  prepareTraining(){ this.note=''; },
  drawTraining(body){
    const theirs=this.data.speaker.skills||[], gold=this.gold();
    const list=wgEl('div', {class:'list gm-pane'}, this.trained().map(i=>{
      const price=this.trainingPrice(i);
      return wgEl('a', {class:'row'+(price>gold? ' off' : ''), 'data-train':String(i), title:'Trainer: '+theirs[i]+'. Yours: '+WgTalk.pcSkills(WgTalk.player())[i]},
        this.skillName(i)+' - '+price+' '+this.word('sgp', 'gp'));
    }));
    body.appendChild(list);
    if(this.note) body.appendChild(wgEl('div', {class:'nt'}, this.note));
    body.querySelectorAll('[data-train]').forEach(a=>a.onclick=()=>this.train(+a.dataset.train));
  },

  /* ---- travel (`ui_showTravelService` 0x619170, `onClickDestination` 0x6195f0; cs-ghidra/archive/r52_services.md 6) ---- */

  /** The followers who come along: those following the player (not escorting) within 512 + 128 units for each of the party,
   *  the player counted. */
  followerList(){
    const S=typeof WgScripts==='object'? WgScripts : null, P=WgTalk.player(); if(!S || !S.actors) return [];
    const party=[...S.actors.values()].filter(B=>B!==P && !B.dead && B.ai && !B.ai.done && (B.ai.kind==='follow' || B.ai.kind==='escort') &&
      B.ai.who && B.ai.who.player && !(S.disabled && S.disabled.has(B.key)) && !(S.here && !S.here(B)));
    const me=S.posOf({player:true}), reach=512+128*(party.length+1);
    return party.filter(B=>{ if(B.ai.kind!=='follow') return false; const at=S.posOf(B.t); return Math.hypot(at[0]-me[0], at[1]-me[1], at[2]-me[2])<reach; });
  },
  followers(){ return this.followerList().length; },
  /** The followers taken along through a load door and by travel (`game_cellChangeWithCompanion` 0x45c9b0; the teleport spells,
   *  jail and a script's Position take the player alone, `game_cellChange` 0x45cef0): each stands at the destination, its state and
   *  script locals with it. Its place in the old cell is left empty; in the new one it is a placed reference. One whose
   *  script has `stayoutside` at 1 does not go into an interior. */
  moveFollowers(list, cell, pos, rz){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S) return;
    const inside=String(cell||'').toLowerCase();
    for(const B of list){
      const old=B.key, it=S.inst && S.inst.get(old);
      const stay=it && it.locals && it.locals.get('stayoutside');
      if(inside && stay && stay.v===1) continue;
      let p=S.placed.find(q=>q.key===old);
      if(!p){
        const r=(B.t && S.refOf(B.t)) || {};
        p={id:(r.id || B.id), pos:[0, 0, 0], rot:[0, 0, 0], scale:r.scale||1, key:'scr:'+(++S._placeN), cell:'', from:-1, door:null, gc:false,
          mark:'', hist:null, moved:0};
        S.placed.push(p); S.disabled.add(old); S.deleted.add(old);   // nor does its script run there
        S.actors.delete(old); B.key=p.key; S.actors.set(p.key, B);
        if(S._packed) S._packed.add(p.key);
        if(it){ S.inst.delete(old); it.key=p.key; S.inst.set(p.key, it); }
      }
      p.pos=pos.slice(); p.rot=[0, 0, rz]; p.cell=inside;
      S.moved.delete(p.key);
      B.t={key:p.key, id:B.id, ref:p};
      if(it){ it.cell=inside || Math.floor(pos[0]/8192)+','+Math.floor(pos[1]/8192); it._ref=p; it.base={pos:p.pos.slice(), rot:p.rot.slice()}; }
      B._route=null; if(B.ai && B.ai.kind!=='follow') B.ai.goal=null;
      B._moved=B._moving=false; B._pace=0;
      // A fight with someone who stays behind is over.
      if(B.enemies && B.enemies.length) B.enemies=B.enemies.filter(e=>e.player || list.some(C=>C.key===e.key));
      if(B.combat && !B.combat.player && !list.some(C=>C.key===B.combat.key)){ if(S.combatEnd) S.combatEnd(B); else B.combat=null; }
      B._post=null; B._back=false;   // nor does it walk back to where that fight found it
      S._instV++;
    }
  },
  /** Followers set down on the player's own spot, stood beside it where there is room (the game's bodies push apart; ours stand). */
  besidePlayer(list, pos, rz){
    const S=typeof WgScripts==='object'? WgScripts : null, W=typeof WgWalk==='object'? WgWalk : null; if(!S || !W || !W.aiBlocked) return;
    const o=(App._scene && App._scene.origin)||[0,0], taken=[pos];
    for(const B of list){
      if(!S.here(B)) continue;
      let to=null;
      for(let i=0; i<16 && !to; i++){
        const a=rz+[Math.PI/2, -Math.PI/2, 3*Math.PI/4, -3*Math.PI/4, Math.PI/4, -Math.PI/4, 0, Math.PI][i%8], d=i<8? 72 : 120, dx=Math.sin(a)*d, dy=Math.cos(a)*d, p=[pos[0]+dx, pos[1]+dy, pos[2]];
        if(taken.some(q=>Math.hypot(q[0]-p[0], q[1]-p[1])<60) || W.aiBlocked([pos[0]-o[0], pos[1]-o[1], pos[2]], dx, dy)) continue;
        const z=S.floorAt(p, null, 0); if(!(Math.abs(z-pos[2])<=64)) continue;
        p[2]=z; to=p;
      }
      if(to){ taken.push(to); S.place(B.t, {pos:to}); }
    }
  },
  /** Where destination `i` is, what the list asks for it, what is charged, and the hours. From an interior (or the exterior
   *  cell 0,0) it is the guild guide's flat fare: listed with barter, charged without, and no time passes. */
  fare(i){
    const d=((this.data.speaker||{}).travel||[])[i]; if(!d) return null;
    const S=WgScripts, me=S.posOf({player:true}), at=typeof App==='object' && App._scene && App._scene.centre;
    const inside=!!(at && at.kind==='int') || (Math.floor(me[0]/8192)===0 && Math.floor(me[1]/8192)===0);
    const guild=Math.trunc(this.gm('fMagesGuildTravel')), to=d.pos||[0, 0, 0];
    const dist=Math.hypot(me[0]-to[0], me[1]-to[1], me[2]-to[2]);
    const base=inside? 0 : Math.trunc(dist/this.gm('fTravelMult')), n=Math.max(1, this.followers());
    return {listed:this.price((base||guild)*n, true), charge:(base? this.price(base, true) : guild)*n,
      hours:inside? 0 : Math.trunc(dist/this.gm('fTravelTimeMult'))};
  },
  /** A destination's name: its interior's, else the name or region of the exterior cell it is in. */
  placeName(d){
    if(d.cell) return d.cell;
    const x=Math.floor(d.pos[0]/8192), y=Math.floor(d.pos[1]/8192);
    // By its square: the picker's list sorts every cell of the world by name, once a destination.
    const c=typeof GameData!=='object'? null : GameData.grid && GameData.grid.get? GameData.grid.get(x+','+y)
      : GameData.cellList? (GameData.cellList(false)||[]).find(c=>c.kind==='ext' && c.x===x && c.y===y) : null;
    return (c && (c.name || c.region)) || x+', '+y;
  },
  /** (The order, and one follower costing the same as none, are `onClickDestination` 0x6195f0's own.)
   *  The trip: the hours pass, then the gold is asked for, then the talk ends and the player stands at the destination. */
  async travel(i){
    const d=((this.data.speaker||{}).travel||[])[i], f=this.fare(i), T=WgTalk;
    if(!f || f.listed>this.gold()) return false;
    const m=this.merchant(), party=this.followerList();
    this.passHours(f.hours, true);
    if(this.gold()<f.charge){ this.draw(); return false; }
    this.addGold(-f.charge); m.gold+=f.charge; m.stamp=this.hours();
    this.hide(); T.close(true);
    const play=typeof WgPlay==='object'? WgPlay : null; if(!play || !play.goDoor) return true;
    const name=d.cell && (!play.isInterior || play.isInterior(d.cell))? d.cell : '';
    await play.goDoor({cell:name, pos:d.pos.slice(), rot:[0, 0, (d.rot && +d.rot[2])||0]}, null, party);
    return true;
  },
  drawTravel(body){
    const gold=this.gold();
    body.appendChild(wgEl('div', {class:'list gm-pane'}, ((this.data.speaker||{}).travel||[]).map((d, i)=>{
      const f=this.fare(i);
      return wgEl('a', {class:'row'+(f.listed>gold? ' off' : ''), 'data-go':String(i)}, this.placeName(d)+' - '+f.listed+' '+this.word('sgp', 'gp'));
    })));
    body.querySelectorAll('[data-go]').forEach(a=>a.onclick=()=>this.travel(+a.dataset.go));
  },

  /* ---- spells (`ui_showSpellsWindow` 0x616360, `onBuy` 0x616690; cs-ghidra/archive/r52_services.md 7) ------------- */

  /** What the speaker sells: every spell in its list that the player does not have, whatever its type. */
  forSale(){
    const P=WgTalk.player()||{}, data=this.data.spells||{};
    const known=new Set([...(P.spells||[])].map(x=>String(x).toLowerCase()));
    return ((this.data.speaker||{}).spells||[]).map(x=>String(x).toLowerCase()).filter((id, i, all)=>all.indexOf(id)===i && data[id] && !known.has(id));
  },
  spellPrice(id){ const s=(this.data.spells||{})[id]||{}; return this.price(Math.trunc(this.gm('fSpellValueMult')*(+s.cost||0)), true); },
  buySpell(id){
    const P=WgTalk.player(), price=this.spellPrice(id);
    if(!P || !this.forSale().includes(id) || this.gold()<price) return false;
    const m=this.merchant();
    (P.spells||(P.spells=new Set())).add(id);
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(S && S.abilityChange) S.abilityChange(P, id, true);
    this.addGold(-price); m.gold+=price; m.stamp=this.hours();
    if(S && S.sound) S.sound('item gold up', 1, null, 1);
    this.draw();
    return true;
  },
  drawSpells(body){
    const gold=this.gold(), data=this.data.spells||{};
    body.appendChild(wgEl('div', {class:'list gm-pane'}, this.forSale().map(id=>{
      const price=this.spellPrice(id);
      return wgEl('a', {class:'row'+(price>gold? ' off' : ''), 'data-spell':id}, (data[id].name||id)+' - '+price+' '+this.word('sgp', 'gp'));
    })));
    body.querySelectorAll('[data-spell]').forEach(a=>a.onclick=()=>this.buySpell(a.dataset.spell));
  },

  /* ---- repair (cs-ghidra/archive/r52_services.md 8) -------------------------------------------------------------- */

  /** An item's condition now and at best. */
  condOf(key){
    const [id, at]=this.part(key), x=this.info(id)||{}, max=+x.health||0;
    if(max && at!==''){ const d=this.dataOf('sell', key); return {now:d && d.c!=null? Math.min(max, d.c) : max, max}; }
    if(!max || typeof WgMenus!=='object') return {now:max, max};
    return {now:Math.min(max, WgMenus.condition(WgTalk.player(), id, max)), max};
  },
  /** Sets it where Play keeps it: put away, and on the piece or weapon the fight has in use. */
  setCondition(key, v){
    const P=WgTalk.player(), f=P.fight||{}, [id, at]=this.part(key);
    if(typeof at==='number'){ WgCopies.setAt(P, id, at, Object.assign({}, WgCopies.dataAt(P, id, at), {c:v})); return; }
    (P._cond||(P._cond=new Map())).set(id, v);
    for(const p of f.armor||[]) if(p.id===id) p.cond=v;
    if(f.gear && f.gear.weapon===id) f.gear.cond=v;
    P._gearSig=null;
  },
  /** Sets the item script's `OnPCRepair`, as both repairs do (the NPC's 0x6155c0; a tool's 0x60e260, after every attempt,
   *  failed ones too). Play runs no scripts of carried items, so one that has this local starts running here. */
  async markRepaired(of){
    const id=this.part(of)[0];
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !S.inst) return;
    const key='inv:'+id;
    let it=S.inst.get(key);
    if(!it){
      let script=S.objScript.get(id);
      if(!script && !(S._asked && S._asked.has(id))){
        try{
          const got=S.readScene(unpackTables(await Engine.bytes('scene_scripts',{ids:[id]})));
          for(const [k, s] of Object.entries(got.scripts||{})) if(!S.parsed.has(k)) S.learn(k, s);
          script=(got.objects||{})[id];
        }catch(e){ return; }
      }
      if(!script) return;
      if(!S.parsed.has(script)) await S.fetch([script]);
      const sc=S.script(script);
      if(!sc || sc.error || !sc.locals.some(l=>l.name==='onpcrepair')) return;
      it=S.inst.get(key) || {key, id, script, locals:new Map(sc.locals.map(l=>[l.name, {kind:l.kind, v:0}])), cell:'',
        base:{pos:[0, 0, 0], rot:[0, 0, 0]}};
      S.inst.set(key, it);
    }
    const v=it.locals && it.locals.get('onpcrepair'); if(v) v.v=1;
  },
  /** The player's worn-down weapons and armor, a key for each different copy (`WgCopies`): the one in use by its id alone. */
  damaged(){
    const P=WgTalk.player()||{}, out=[];
    for(const id of (P.items||new Map()).keys()){
      const x=this.info(id); if(!x || (x.tag!=='WEAP' && x.tag!=='ARMO')) continue;
      const keys=typeof WgCopies==='object'? WgCopies.list(P, id).filter(r=>r.at!=='f').map(r=>r.at==='w'? id : r.key) : [id];
      for(const k of keys){ const c=this.condOf(k); if(c.now<c.max) out.push(k); }
    }
    return out;
  },
  /** The NPC's price for a full repair (`ui_onRepairService` 0x6155c0): whole steps of condition times fRepairMult. */
  repairPrice(id){
    const x=this.info(this.part(id)[0])||{}, c=this.condOf(id), step=Math.max(1, Math.trunc(c.max/(+x.value||1)));
    return this.price(Math.trunc(this.gm('fRepairMult')*Math.trunc((c.max-c.now)/step)), true);
  },
  repairBy(id){
    const price=this.repairPrice(id);
    if(!this.damaged().includes(id) || this.gold()<price) return false;
    const m=this.merchant();
    this.setCondition(id, this.condOf(id).max);
    this._marking=this.markRepaired(id);
    this.addGold(-price); m.gold+=price; m.stamp=this.hours();
    const S=typeof WgScripts==='object'? WgScripts : null; if(S && S.sound) S.sound('repair', 1, null, 1);
    this.draw();
    return true;
  },
  /** A repair tool used from the inventory: the window over it, with no one to pay. */
  async openRepair(tool){
    if(this.open || this._busy) return false;
    this._busy=true;
    try{
      { const [id, at]=this.part(tool); if(at!=='') WgCopies.wear(WgTalk.player(), id, at); tool=id; }   // the copy used is the active one
      this.who=null; this.data=await this.load(null);
      if(!this.info(tool)) return false;
      this.kind=this.KINDS.Repair; this.title='Repair'; this.toolId=tool; this.note=''; this.open=true;
      this.draw();
      return true;
    }catch(e){ return false; }
    finally{ this._busy=false; }
  },
  /** One attempt with the tool (`game_attemptRepair` 0x60ecd0): Armorer and a tenth of Strength and Luck, divided by the
   *  fatigue term as the game does, against 0..99; the roll itself sets how much comes back. A use either way. It ends
   *  the player's Invisibility (cancelInvis 0x52d200, called at 0x60e295 in the player's own repair or recharge click; an NPC's
   *  repair for gold, `repairBy`, does not). */
  useTool(id){
    const P=WgTalk.player(), tool=this.toolId, x=this.info(tool);
    if(!x || !P || !(P.items.get(tool)>0) || !this.damaged().includes(id)) return false;
    const S=typeof WgScripts==='object'? WgScripts : null;
    if(S && typeof WgMagic==='object' && WgMagic.cancelInvis) WgMagic.cancelInvis(S, P, 'it repairs');
    const a=this.pc().attr, chance=((WgTalk.pcSkills(P)[1]||0)+0.1*(a[0]||0)+0.1*(a[7]||0))/this.pc().fp;
    const roll=Math.floor(this.rand()*100), ok=roll<chance;
    if(ok){
      const c=this.condOf(id);
      this.setCondition(id, Math.min(c.max, c.now+Math.max(1, Math.trunc(this.gm('fRepairAmountMult')*(+x.quality||0)*roll))));
      this.useSkill(1, this.useValue(1, 0), 0, 1);
    }
    this._marking=this.markRepaired(id);
    if(S && S.sound) S.sound(ok? 'repair' : 'repair fail', 1, null, 1);
    // One use off it (95_wg_play_menus.js `WgCopies.use`); the window goes with the last hammer.
    if(!WgCopies.use(P, tool, +x.uses||+x.health) && !(P.items.get(tool)>0)) this.hide();
    this.draw();
    if(typeof WgMenus==='object' && WgMenus.open) WgMenus.draw();
    return ok;
  },
  prepareRepair(){ this.toolId=null; this.note=''; },
  drawRepair(body){
    const tool=this.toolId, gold=this.gold(), P=WgTalk.player()||{}, M=typeof WgMenus==='object' && WgMenus.D? WgMenus : null;
    const icon=key=>{ const id=this.part(key)[0]; return M? M.icon(M.item(id).icon, (this.info(id)||{}).name||id) : null; };
    if(tool){
      // The tool's picture, uses and quality in a row; under them each piece's picture with its condition's bar.
      const x=this.info(tool)||{}, left=P._tools && P._tools.has(tool)? P._tools.get(tool) : (+x.uses||+x.health||1);
      body.appendChild(wgEl('div', {class:'gm-row', title:x.name||tool, style:'margin:0 4px'}, icon(tool)||wgEl('span', null, x.name||tool), wgEl('span', {'data-el':'MenuRepair_uses'}, this.word('sUses', 'Uses')+' '+left),
        wgEl('span', {'data-el':'MenuRepair_quality'}, this.word('sQuality', 'Quality')+' '+(+x.quality||0).toFixed(2))));
    }
    body.appendChild(wgEl('div', {class:'list gm-pane'}, this.damaged().map(id=>{
      const c=this.condOf(id), name=this.info(this.part(id)[0]).name||this.part(id)[0], at=Math.floor(c.now)+'/'+c.max;
      if(tool) return wgEl('a', {class:'row fix', 'data-fix':id, title:name}, icon(id)||name, WgLook.bar(c.now, c.max, 'health', at, {class:'wg-wbar', style:'width:200px'}));
      const price=this.repairPrice(id);
      return wgEl('a', {class:'row'+(price>gold? ' off' : ''), 'data-fix':id}, name+'  '+at+' - '+price+' '+this.word('sgp', 'gp'));
    })));
    body.querySelectorAll('[data-fix]').forEach(a=>a.onclick=()=>tool? this.useTool(a.dataset.fix) : this.repairBy(a.dataset.fix));
  },

  /* ---- the window ------------------------------------------------------------------------- */

  /** What the load order says of the speaker, the player's things and the settings. */
  async load(who, items, spells){
    const E=WgEditor, P=WgTalk.player()||{};
    if(E.nativeLinks) await E.nativeLinks();
    const mine=P.items? [...P.items.keys()] : [];
    return E.ask('editPlayServices', {speaker:who? who.id : '', items:[...new Set(mine.concat(items||[]))], spells:spells||[], class:P.cls||''});
  },
  /** The plugins' ids of what the windows read asked for once ahead, a few seconds into a session
   *  (95_wg_play.js `begin`): the first window of a session then opens at once too. */
  ahead(){
    if(this._ahead || typeof WgEditor!=='object' || !WgEditor.ask) return;
    this._ahead=true;
    Promise.resolve().then(()=>this.load(null)).catch(()=>{ this._ahead=false; });
  },
  /** A service button: the game's "Service Refusal" for this speaker first (not for persuasion), then the window. */
  async show(id){
    const T=WgTalk, who=T.who;
    if(!this.has(id) || !who || this.open || this._busy || (T.choices && T.choices.length)) return false;
    this._busy=true;
    const t0=Date.now();
    try{
      if(id!=='Persuasion' && await this.refused(who)) return false;
      this.who=who;
      this.data=await this.load(who);
      this.sources=[];
      if(id==='Barter'){
        try{ this.sources=await this.shelves(who); }catch(e){ T.log.push({error:String(e && e.message || e)}); }
        const around=this.sources.flatMap(s=>s.C? [...s.C.items.keys()] : [s.id]);
        if(around.length) this.data=await this.load(who, around);
      }
      this.kind=this.KINDS[id]; this.title=id; this.open=true;
      if(typeof this['prepare'+id]==='function') this['prepare'+id]();
      this.draw();
      if(typeof WgLog==='object' && WgLog.add && Date.now()-t0>500) WgLog.add('Play: the '+id+' window opened in '+((Date.now()-t0)/1000).toFixed(1)+' s', 'dim');
      return true;
    }catch(e){ T.log.push({error:String(e && e.message || e)}); T.draw(); return false; }
    finally{ this._busy=false; }
  },
  async refused(who){
    const T=WgTalk, r=await T.ask(who, 'Service Refusal', 0), line=r && r.line;
    if(!line || String(line.topic||'').toLowerCase()!=='service refusal' || !String(line.text||'').trim()) return false;
    T.take(r); T.say(line, '');
    return true;
  },
  hide(){ this.open=false; if(this._el) this._el.hidden=true; this.aside(false); if(typeof WgPlayCraft==='object'){ WgPlayCraft.sm=null; WgPlayCraft.en=null; } },
  /* ---- spellmaking and enchanting (95_wg_play_craft.js) ---- */
  prepareSpellmaking(){ if(typeof WgPlayCraft==='object') WgPlayCraft.smStart(); },
  prepareEnchanting(){ if(typeof WgPlayCraft==='object') WgPlayCraft.enStart(false, null); },
  drawSpellmaking(body){ if(typeof WgPlayCraft==='object') WgPlayCraft.drawSpellmaking(body, this); },
  drawEnchanting(body){ if(typeof WgPlayCraft==='object') WgPlayCraft.drawEnchanting(body, this); },
  /** The game puts the dialogue window away while a service's is up, Persuasion's apart. */
  aside(on){ const t=typeof WgTalk==='object' && WgTalk._el; if(t) t.style.visibility=on? 'hidden' : ''; },

  styles(){
    if(typeof $==='function' && $('#wgSvcCss')) return;
    const st=document.createElement('style'); st.id='wgSvcCss';
    st.textContent=`
#wgSvc{position:absolute;inset:0;z-index:62;display:flex;align-items:center;justify-content:center;gap:8px;pointer-events:auto}
#wgSvc[hidden]{display:none}
#wgSvc .box{max-width:94%;max-height:92%;background:#000}
#wgSvc .barter{width:min(46%,430px);height:min(80%,360px)}
#wgSvc .bd{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px}
#wgSvc .list{flex:1}
#wgSvc a.row{display:block;margin:0;padding:0;min-height:0;cursor:pointer;color:var(--wgt-normal)}
#wgSvc a.row:hover{color:var(--wgt-normal-over)}
#wgSvc a.row.off{color:var(--wgt-disabled);cursor:default}
#wgSvc a.fix{display:flex;margin-bottom:7px;align-items:center;gap:20px}
#wgSvc .ft{margin-top:4px}
#wgSvc .sub{color:var(--wgt-header)}
#wgSvc .fl{display:flex;flex-wrap:wrap;gap:2px;margin:0 4px}
#wgSvc .of{margin:4px}
#wgSvc .of .ar{display:flex;flex-direction:column;gap:2px}
#wgSvc .of .tt{text-align:center}
#wgSvc .of input{width:90px;font:inherit;text-align:center;background:#000;color:var(--wgt-normal);border:1px solid #6d5f3d}
#wgSvc .wg-cell.deal{outline:1px solid var(--wgt-header);outline-offset:-2px}
#wgSvc .wg-cell.off{opacity:.45}
#wgSvc .nt{color:var(--wgt-notify);text-align:center}`;
    document.head.appendChild(st);
  },
  /** Each window: [the game's name for it, its size, heading, the line under it, the word on its button]. */
  LOOK:{
    Persuasion:['MenuPersuasion', 'width:220px', ['sPersuasionMenuTitle', 'Persuasion'], null, ['sCancel', 'Cancel']],
    Training:['MenuServiceTraining', 'width:320px;height:200px', ['sServiceTrainingTitle', 'Training'], ['sTrainingServiceTitle', ''], ['sOK', 'OK']],
    Travel:['MenuServiceTravel', 'width:500px;height:250px', ['sServiceTravelTitle', 'Travel'], ['sTravelServiceTitle', ''], ['sCancel', 'Cancel']],
    Spells:['MenuServiceSpells', 'width:450px;height:290px', ['sServiceSpellsTitle', 'Spells'], ['sSpellServiceTitle', ''], ['sOK', 'OK']],
    Repair:['MenuServiceRepair', 'width:420px;height:250px', ['sServiceRepairTitle', 'Repair'], ['sRepairServiceTitle', ''], ['sOK', 'OK']],
    tool:['MenuRepair', 'width:330px;height:250px', null, null, ['sCancel', 'Cancel']],
    Spellmaking:['MenuSpellmaking', 'width:min(92vw,560px);max-height:90vh', ['sSpellmakingMenuTitle', 'Spellmaking'], null, ['sCancel', 'Cancel']],
    Enchanting:['MenuEnchantment', 'width:min(92vw,560px);max-height:90vh', ['sEnchantmentMenu1', 'Enchanting'], null, ['sCancel', 'Cancel']],
  },
  draw(){
    if(typeof document!=='object') return;
    this.styles();
    let el=this._el;
    if(!el){ el=document.createElement('div'); el.id='wgSvc'; this._el=el; }
    // Over the menus when a tool opened it, else over the talk.
    const tooled=this.title==='Repair' && !!this.toolId, host=WgTalk.host();
    if(el.parentNode!==host) host.appendChild(el);
    el.style.zIndex=tooled? '325' : '';
    el.hidden=!this.open;
    if(!this.open) return;
    WgTalk.dress(el); this.aside(this.title!=='Persuasion' && !tooled);
    const at=[...el.querySelectorAll('.gm-pane')].map(p=>[p.scrollLeft, p.scrollTop]);
    if(this.title==='Barter') wgSet(el, this.barterWindows());
    else{
      const [name, size, head, line, done]=this.LOOK[tooled? 'tool' : this.title], body=wgEl('div', {class:'bd'}), sub=line && this.word(line[0], line[1]);
      wgSet(el, wgEl('div', {class:'wg-win fix box', 'data-el':name, style:size},
        head? wgEl('div', {class:'gh'}, this.word(head[0], head[1])) : null, sub? wgEl('div', null, sub) : null, body,
        wgEl('div', {class:'ft gm-row'}, wgEl('span', {class:'gd'}, tooled? '' : this.word('sGold', 'Gold')+': '+this.gold()), wgEl('button', {id:'wgSvcClose'}, this.word(done[0], done[1])))));
      this['draw'+this.title](body);
    }
    [...el.querySelectorAll('.gm-pane')].forEach((p, i)=>{ if(at[i]){ p.scrollLeft=at[i][0]; p.scrollTop=at[i][1]; } });
    el.querySelector('#wgSvcClose').onclick=()=>this.hide();
  },
};
