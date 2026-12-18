/* Wraithguard: the magic effects the Preview keeps on an actor beyond its health, magicka, fatigue and resistances
   (viewer-shell/cs-ghidra/r45_magic.md 2, 3), for the spells its fights cast (92_wg_combat.js `effects` hands them here):
   - the effects the game keeps as a magnitude on the actor (its counters): Swift Swim (1), Water Walking (2), Jump (9),
     Levitate (10), Slow Fall (11), Invisibility (39), Chameleon (40), Sanctuary (42), Paralyze (45) and Silence (46).
     Each is rolled once as it starts (resisted by its slot: Paralyze by Resist Paralysis as a chance, Silence by Resist
     Magicka as a chance, the others never), added to the counter for its duration and taken back at its end. A NoMagnitude
     effect (Water Walking, Invisibility, Paralyze, Silence) counts 1. What reads them: `chameleon`, `invisible`,
     `sanctuary`, `unseen` (for the AI and the hit roll), `paralyzed` (the actor does nothing: 73_wg_scripts.js
     `actorStep`), `silenced` (its cast chance is 0: 92_wg_combat.js `castChance`), and the player's body
     (71_wg_walk.js: Levitate, Jump, Swift Swim, Water Walking, Slow Fall add to its own);
   - Charm (44): an NPC's disposition up by the magnitude, capped so the total stays at or under 100, taken back at its
     end (the Preview has no disposition of its own: 50, as the fight score takes none);
   - Command Creature and Humanoid (118, 119): a creature (118) or an NPC (119), not the player, whose level is at most
     the magnitude follows the caster (a follow package; it stops fighting the caster) and goes back to its own package
     at the end; a weaker magnitude drops the effect;
   - Summons (102-116, 134, 137-142): the creature the effect's GMST names (`magic_ids`) is placed by the caster and
     follows it; it is taken away at the end, or when the caster dies;
   - Bound items (120-125, 127-131): the item the GMST names joins the caster's inventory (a weapon is held in place of
     its own, which comes back at the end); a beast race is refused Bound Helm and Bound Boots (sNotifyMessage13/14);
   - Dispel (57), Cure Common Disease (69), Cure Blight Disease (70) and Remove Curse (100) take spells off by type
     (`removeType`, the game's 0x4556c0): every running spell of type 0, 3, 2 or 4, each on its own roll rand%100 <= the
     chance (Dispel's and Remove Curse's the rolled magnitude, the cures' 100), all its effects ended and taken back; the
     cures and Remove Curse also take the disease, blight or curse out of the actor's own spell list; a blight with
     Corprus is spared. Cure Poison (72) and Cure Paralyzation (73) end every Poison (27) or Paralyze (45) at once.
   A recast of the same spell by the same caster replaces what it had on that actor (r30.md 2); a Bound effect is
   NonRecastable (flag 0x4000): the one running stays and the recast lands nothing.
   Not modeled: the fade of an invisible or chameleon model (`alpha` gives the game's numbers, nothing draws them),
   Invisibility ending on the actor's own action (not read), Levitate refused by DisableLevitation (no such switch in the
   Preview), a summon's or bound item's place in the AI's choice of spells, bound armor's rating, and the effects the
   game itself was not read for (Light's radius, Night Eye, Calm, Frenzy, Demoralize, Rally, Turn Undead, Soultrap,
   Corprus, Vampirism, Sun Damage). Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page. */
'use strict';

const WgMagic={
  /** The counters (r45_magic.md 2: the actor record's +0x32c, +0x328, +0x330, +0x334, slow fall's entry, +0x34c, +0x31c,
   *  +0x2f4, +0x348, +0x340), by effect id. */
  COUNTER:{1:'swiftSwim', 2:'waterWalking', 9:'jump', 10:'levitate', 11:'slowFall', 39:'invisibility', 40:'chameleon',
    42:'sanctuary', 45:'paralyze', 46:'silence'},
  NOMAG:new Set([2, 39, 45, 46]),   // the effect table's NoMagnitude bit (0x8): the counter takes 1
  /** The spell type each list removal takes (0x4556c0) and its chance: null = the rolled magnitude. */
  BY_TYPE:{57:[0, null], 69:[3, 100], 70:[2, 100], 100:[4, null]},
  BY_EFFECT:{72:27, 73:45},          // Cure Poison, Cure Paralyzation (0x455880, 100%)
  ids:new Map(),                     // effect id -> [record ids] (`magic_ids`: the GMSTs 1457-1490)

  summon(e){ return (e>=102 && e<=116) || e===134 || (e>=137 && e<=142); },
  bound(e){ return (e>=120 && e<=125) || (e>=127 && e<=131); },
  /** Whether this effect is kept here (92_wg_combat.js `effects` hands it over). */
  handles(e){
    return this.COUNTER[e]!=null || e===44 || e===118 || e===119 || this.summon(e) || this.bound(e) ||
      this.BY_TYPE[e]!=null || this.BY_EFFECT[e]!=null;
  },
  C(){ return typeof WgCombat==='object'? WgCombat : null; },
  name(D){ return D.key==='player'? 'the player' : D.id; },

  /* ---- the data (`scene_scripts`: `magic_ids`, `actor_beast`, `actor_afflictions`) ---- */
  /** Read in 73_wg_scripts.js `readScene`: a beast-race NPC's def gets `beast`, an actor's own blights, diseases and
   *  curses `afflictions` [[spell id, type, has Corprus]]; returns {ids:{effect: [record ids]}}. */
  readTables(tb, rows){
    for(const [row] of tb.actor_beast||[]) if(rows[row]) rows[row].beast=true;
    for(const [row, k, type, corprus] of tb.actor_afflictions||[]) if(rows[row]) (rows[row].afflictions=rows[row].afflictions||[]).push([k, type, !!corprus]);
    const ids={};
    for(const [e, id] of tb.magic_ids||[]) (ids[e]=ids[e]||[]).push(String(id));
    return {ids};
  },
  learn(m){ for(const [e, list] of Object.entries((m && m.ids)||{})) this.ids.set(+e, list); },
  def(S, A){ return A && A.id && S.actorDefs? S.actorDefs.get(A.id) : null; },
  /** Its own blights, diseases and curses still on it: [[id, type, corprus]] (its record's, less what a cure took). */
  afflictions(S, A){
    if(!A._ill){ const d=this.def(S, A); A._ill=((d && d.afflictions)||[]).map(x=>x.slice()); }
    return A._ill;
  },

  /* ---- the queries ---- */
  /** A counter's sum now (0 for none): 'chameleon', 'invisibility', 'sanctuary', 'paralyze', 'silence', 'levitate',
   *  'waterWalking', 'jump', 'slowFall', 'swiftSwim'. The effects alone; `chameleon` and `invisible` add the player's
   *  test switches. */
  mag(A, name){ return (A && A._mgc && +A._mgc[name])||0; },
  /** Chameleon in percent (the game's +0x31c, not capped): the effects on it, and for the player the Scripts panel's
   *  test switch (77_wg_ai.js `playerChameleon`) as well. The AI's sight and greeting tests treat over 74 as unseen;
   *  the hit roll takes min(100, 0.2 x it) off (r38.md 3, not done here). */
  chameleon(A){
    let v=this.mag(A, 'chameleon');
    if(A && (A.key==='player' || A.player) && typeof WgAI==='object') v+=+WgAI.playerChameleon||0;
    return v;
  },
  /** Invisibility on it (the game's +0x34c nonzero): an effect, or for the player the test switch. */
  invisible(A){
    if(this.mag(A, 'invisibility')>0) return true;
    return !!(A && (A.key==='player' || A.player) && typeof WgAI==='object' && WgAI.playerInvisible);
  },
  /** Sanctuary's magnitude (+0x2f4): what an attacker's hit chance loses (the hit roll, not done here). */
  sanctuary(A){ return this.mag(A, 'sanctuary'); },
  /** Not seen by the AI's tests (r27.md 6, r42_fight.md 3): invisible, or Chameleon over 74. */
  unseen(A){ return this.invisible(A) || this.chameleon(A)>74; },
  paralyzed(A){ return this.mag(A, 'paralyze')>0; },
  silenced(A){ return this.mag(A, 'silence')>0; },
  /** The model's opacity the game gives it (0x542030; not drawn by the Preview): invisible 0.25 for the player, 0.05 for
   *  another actor; else 1 - Chameleon / 100 (medium confidence: the low-magnitude ladder was not read), at least 0. */
  alpha(A){
    if(this.invisible(A)) return A && A.key==='player'? 0.25 : 0.05;
    return Math.max(0, Math.min(1, 1-this.chameleon(A)/100));
  },
  /** Whether effect `e` is running on it (one kept here, or a health, magicka, fatigue, resist or weakness one). */
  has(A, e){ return !!A && (((A._mg||[]).some(x=>x.e===e)) || ((A.dots||[]).some(x=>x.e===e))); },

  /* ---- landing ---- */
  /** Effect `e` of spell `k` (null: not a spell) from `A` lands on `D`: [least, most], `dur` seconds. */
  land(S, A, D, e, lo, hi, dur, k){
    const C=this.C(); if(!D || D.dead || !C) return;
    if(this.BY_EFFECT[e]!=null) return this.removeEffect(S, D, this.BY_EFFECT[e], e);
    if(this.BY_TYPE[e]!=null){
      const m=C.roll(lo, hi); if(!(m>0)) return;
      const [type, chance]=this.BY_TYPE[e];
      return this.removeType(S, D, type, chance==null? m : chance, e);
    }
    // An effect that lasts: no duration, nothing (it starts and ends at once).
    if(!(dur>=1)) return;
    const was=(D._mg||[]).find(x=>x.e===e && x.k===k && k!=null && x.by===A);
    if(was && this.bound(e)){ S.say(D.id, 'do', this.label(e)+' is already on '+this.name(D)+' (not recast)'); return; }
    if(was) this.end(S, D, was, 'recast');
    // Resisted (92_wg_combat.js `resistRoll`): Paralyze and Silence by a chance, Charm by Resist Magicka; the others never.
    const r=C.resistSlot(e)>=0? C.resistRoll(A, D, e, k) : 0;
    if(r>=100-0.001){ S.say(D.id, 'do', this.name(D)+' resists '+this.label(e)); return; }
    const rolled=C.roll(lo, hi);
    const x={e, k, by:A, left:dur, dur};
    if(this.COUNTER[e]!=null){
      x.v=this.NOMAG.has(e)? 1 : rolled*(1-r/100);
      if(!(x.v>0)) return;
      x.name=this.COUNTER[e];
      this.add(D, x.name, x.v);
      if(e===45 && D._cb){ D._cb.swing=null; D._cb.cast=null; }
    }else if(e===44){
      // Charm (0x4611f0, through 0x54dc90): NPCs only, the total kept at or under 100.
      if(D.key==='player' || D.tag!=='NPC_') return;
      const now=D.disp==null? 50 : +D.disp;
      x.v=Math.max(0, Math.min(rolled*(1-r/100), 100-now));
      D.disp=now+x.v;
    }else if(e===118 || e===119){
      // Command (0x4651c0): a creature for 118, an NPC for 119, never the player; level at most the magnitude.
      if(D.key==='player' || D===A || D.tag!==(e===118? 'CREA' : 'NPC_')) return;
      const lvl=(D.fight && +D.fight.level)||1;
      if(!(rolled>0) || rolled<lvl){ S.say(D.id, 'do', this.label(e)+' '+rolled+' is too weak for '+this.name(D)+' (level '+lvl+')'); return; }
      x.ai=D.ai; x.packages=D.packages;
      D.ai={kind:'follow', who:A.t, left:Infinity, goal:null, repeat:false, done:false, args:[], own:true}; D._route=null;
      if(D.enemies) D.enemies=D.enemies.filter(t=>!S.sameRef(t, A.t));
      if(D.combat && S.sameRef(D.combat, A.t)) D.combat=null;
    }else if(this.summon(e)){
      if(!this.spawn(S, A, D, x)) return;
    }else if(this.bound(e)){
      if(!this.equip(S, D, x)) return;
    }
    (D._mg=D._mg||[]).push(x);
    S.say(D.id, 'do', this.label(e)+(x.v!=null && !this.NOMAG.has(e)? ' '+Math.round(x.v*10)/10 : '')+' on '+this.name(D)+' for '+dur+' s');
  },
  add(D, name, v){ (D._mgc=D._mgc||{})[name]=(+D._mgc[name]||0)+v; },
  label(e){
    const L={1:'Swift Swim', 2:'Water Walking', 9:'Jump', 10:'Levitate', 11:'Slow Fall', 39:'Invisibility', 40:'Chameleon',
      42:'Sanctuary', 44:'Charm', 45:'Paralyze', 46:'Silence', 57:'Dispel', 69:'Cure Common Disease', 70:'Cure Blight Disease',
      72:'Cure Poison', 73:'Cure Paralyzation', 100:'Remove Curse', 118:'Command Creature', 119:'Command Humanoid'};
    return L[e] || (this.summon(e)? 'Summon' : this.bound(e)? 'Bound item' : 'effect '+e)+' ('+e+')';
  },

  /* ---- summons and bound items ---- */
  /** A summon starts (0x4664c0): its creature placed by the caster (in front of it, 128 units: the Preview's place, the
   *  game's was not read), taken by the scene like a PlaceAtMe; it follows the caster once its record is read (`frame`). */
  spawn(S, A, D, x){
    const id=(this.ids.get(x.e)||[])[0];
    if(!id){ S.say(D.id, 'do', this.label(x.e)+': its GMST names no creature (the load order sets none)'); return false; }
    const t=D.t, p=S.posOf(t), r=t.player? [0, 0, 0] : S.rotOf(t), w=S.local? S.local(r, [0, 128, 0]) : [0, 128, 0];
    const ref={id, pos:[p[0]+w[0], p[1]+w[1], p[2]], rot:[r[0]||0, r[1]||0, r[2]||0], scale:1, key:'scr:'+(++S._placeN), cell:S.cellOf? S.cellOf(t) : null,
      from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
    S.placed.push(ref); S._dirtyScene=true;
    x.ref=ref; x.joined=false;
    return true;
  },
  /** A bound item starts (0x465b70 weapons, 0x466270 armor): into the caster's inventory, a weapon held in place of its
   *  own. Bound Helm and Bound Boots are refused a beast race (state 6). */
  equip(S, D, x){
    const list=this.ids.get(x.e)||[];
    if(!list.length){ S.say(D.id, 'do', this.label(x.e)+': its GMST names no item (the load order sets none)'); return false; }
    if((x.e===128 || x.e===129) && D.key!=='player'){
      const d=this.def(S, D);
      if(d && d.beast){ S.say(D.id, 'do', this.name(D)+' cannot wear '+(x.e===128? 'the Bound Helm' : 'the Bound Boots')+' (a beast race)'); return false; }
    }
    if(D.items) for(const id of list) D.items.set(id, (D.items.get(id)||0)+1);
    x.items=list.slice();
    if(x.e<=125){
      const gr=D.fight && (D.fight.gear=D.fight.gear||{weapon:'', ar:0, shield:false, ammo:'', ammoCount:0, _bare:true});
      if(gr){ x.held={weapon:gr.weapon, cond:gr.cond}; gr.weapon=list[0]; gr.cond=null; if(D._cb){ D._cb.mode=null; D._cb.drawn=false; } }
    }
    return true;
  },

  /* ---- ending ---- */
  /** An effect kept here ends (its time up, a recast, a Dispel or cure, its caster's death): what it changed taken back. */
  end(S, D, x, why){
    const i=(D._mg||[]).indexOf(x); if(i<0) return;
    D._mg.splice(i, 1);
    if(x.name) this.add(D, x.name, -x.v);
    else if(x.e===44) D.disp=(D.disp==null? 50 : +D.disp)-x.v;
    else if(x.e===118 || x.e===119){ D.ai=x.ai||null; D.packages=x.packages||null; D._route=null; }
    else if(x.ref){
      const j=S.placed.indexOf(x.ref); if(j>=0) S.placed.splice(j, 1);
      if(S.disabled) S.disabled.add(x.ref.key);
      if(S.actors) S.actors.delete(x.ref.key);
      S._dirtyScene=true;
    }else if(x.items){
      if(D.items) for(const id of x.items){ const n=(D.items.get(id)||0)-1; if(n>0) D.items.set(id, n); else D.items.delete(id); }
      const gr=D.fight && D.fight.gear;
      if(x.held && gr && gr.weapon===x.items[0]){
        if(gr._bare) D.fight.gear=null; else { gr.weapon=x.held.weapon; gr.cond=x.held.cond; }
        if(D._cb){ D._cb.mode=null; D._cb.drawn=false; }
      }
    }
    if(why!=='recast') S.say(D.id, 'do', this.label(x.e)+' ends on '+this.name(D)+(why && why!=='time'? ' ('+why+')' : ''));
  },
  /** Each frame (73_wg_scripts.js): every actor's effects counted down (the last frame cut to what is left) and ended at
   *  0; a summon ends with its caster's death, and follows its caster once the scene has its creature. */
  frame(S, dt){
    for(const D of S.actors.values()){
      if(!D._mg || !D._mg.length) continue;
      for(const x of D._mg.slice()){
        if(x.ref && !x.joined && S.actorDefs.has(x.ref.id)){
          const B=S.actorOf({key:x.ref.key, id:x.ref.id, ref:x.ref}, true);
          if(B){ x.joined=true; B.ai={kind:'follow', who:D.t, left:Infinity, goal:null, repeat:false, done:false, args:[], own:true}; B.summonedBy=D.key; }
        }
        x.left-=Math.min(dt, x.left);
        if(x.ref && D.dead) this.end(S, D, x, 'its caster died');
        else if(x.left<=0) this.end(S, D, x, 'time');
      }
    }
  },
  /** Dispel, the disease cures and Remove Curse (0x4556c0): each running spell of `type` on `D` (by spell and caster,
   *  one instance as the game keeps it; a spell the page has no record of counts as type 0) goes when rand%100 <=
   *  `chance`, every effect of it ended and taken back; for a disease, blight or curse its own spell list too (a blight
   *  with Corprus spared). */
  removeType(S, D, type, chance, e){
    const C=this.C(), kind=k=>{ const d=k!=null && S.spellDefs? S.spellDefs.get(k) : null; return d? d.kind : 0; };
    const groups=new Map(), key=(k, by)=>k+'|'+(by && by.key);
    for(const x of D.dots||[]) if(x.k!=null && kind(x.k)===type){ const g=key(x.k, x.by); (groups.get(g)||groups.set(g, {dots:[], mg:[]}).get(g)).dots.push(x); }
    for(const x of D._mg||[]) if(x.k!=null && kind(x.k)===type){ const g=key(x.k, x.by); (groups.get(g)||groups.set(g, {dots:[], mg:[]}).get(g)).mg.push(x); }
    let n=0;
    for(const g of groups.values()){
      if(!(C.r100()<=chance)) continue;
      n++;
      for(const x of g.dots){ if(x.slot!=null && D._rs) D._rs[x.slot]-=x.v; D.dots.splice(D.dots.indexOf(x), 1); }
      for(const x of g.mg) this.end(S, D, x, this.label(e));
    }
    const gone=[];
    if(type>=2 && type<=4){
      const ill=this.afflictions(S, D);
      for(const a of ill.slice()) if(a[1]===type && !(type===2 && a[2]) && C.r100()<=chance){ ill.splice(ill.indexOf(a), 1); gone.push(a[0]); }
    }
    if(n || gone.length) S.say(D.id, 'do', this.label(e)+': '+(n? n+' spell'+(n>1? 's' : '')+' ended' : '')+(n && gone.length? ', ' : '')+(gone.length? gone.join(', ')+' cured' : '')+' on '+this.name(D));
  },
  /** Cure Poison and Cure Paralyzation (0x455880): every running effect `id` on `D` ends. */
  removeEffect(S, D, id, e){
    let n=0;
    if(D.dots){ const keep=[]; for(const x of D.dots){ if(x.e===id){ n++; if(x.slot!=null && D._rs) D._rs[x.slot]-=x.v; } else keep.push(x); } D.dots=keep; }
    for(const x of (D._mg||[]).slice()) if(x.e===id){ n++; this.end(S, D, x, this.label(e)); }
    if(n) S.say(D.id, 'do', this.label(e)+': '+n+' effect'+(n>1? 's' : '')+' off '+this.name(D));
  },
};
