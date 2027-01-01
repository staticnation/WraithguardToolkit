/* =====================================================================================
   Wraithguard: Play's menus (PLAY_PLAN.md P4). Menu Mode (the game's key: right mouse)
   opens the windows the game opens together; this file holds their base and the inventory.

   - The records come from the load order (`play_data`, viewcore playdata.rs); frames,
     fonts and icons from the install's own files, read at run time and never shipped.
     Element names are the game's (cs-ghidra/archive/r46_tables.md Table A), as `data-el`.
   - Menu Mode holds the world (scripts run with MenuMode on; 73_wg_scripts.js asks
     `holds()`), as the dialogue window does.
   - Inventory: the game's four filters, equip by the game's slots, drop, drag and drop (to the world, the figure or a
     container, a stack asking how many first), tooltips,
     weight against fEncumbranceStrMult x Strength (cs-ghidra/archive/r16.md 4), which the
     walking body feels.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
/** An item's copies. The game keeps condition, uses left and charge on the copy, not on the kind. A holder (the player, an
 *  actor, a container, a merchant) has `items` (id to count); beside the count, `_cond`, `_tools` and `_charge` are those of
 *  its active copy (the one worn or in use), which the fight, the magic and the Lua read, and `_spare` holds the others that
 *  are not as new: id -> [{c: condition, u: uses, q: charge}]. The rest of the count is as new. Who a thing was stolen from
 *  stays with the kind, as in the game (`A._stolen`, cs-ghidra/archive/r61_stolen_goods.md 1).
 *  A copy is named by a key: the id alone (its only row, or no copy in particular), or the id and which: `w` the active
 *  one, `f` one as new, a number for `_spare`. */
const WgCopies={
  MAPS:[['_cond', 'c'], ['_tools', 'u'], ['_charge', 'q'], ['_soul', 's']],
  key(id, at){ return at===''? id : id+'\u0001'+at; },
  split(key){ const s=String(key), i=s.indexOf('\u0001'); if(i<0) return [s.toLowerCase(), '']; const at=s.slice(i+1); return [s.slice(0, i), /^\d+$/.test(at)? +at : at]; },
  /** The data without what is as new; null when all is. */
  norm(id, d){
    if(!d) return null;
    const r=WgMenus.item(id), en=r.ench && WgMenus.rec('ench', r.ench), out={};
    // A light's `c` is its time left (INTV, XHLT; cs-ghidra/archive/r104_held_actors_dead_saves_placed_items.md 3), as new at its
    // record's light time.
    const most=r.t==='LIGH'? +r.time : +r.health;
    if(d.c!=null && !(most>0 && d.c>=most)) out.c=Math.max(0, d.c);
    if(d.u!=null && !(+r.health>0 && d.u>=+r.health)) out.u=d.u;
    if(d.q!=null && !(en && +en.charge>0 && d.q>=+en.charge)) out.q=d.q;
    if(d.s) out.s=String(d.s).toLowerCase();   // a soul gem's soul: the creature's id (Soultrap, 95_wg_play_craft.js)
    return Object.keys(out).length? out : null;
  },
  same(a, b){ return !!a && !!b && a.c===b.c && a.u===b.u && a.q===b.q && a.s===b.s; },
  /** A worn entry left on a copy that is gone: the game's way when the worn copy is enchanted from (95_wg_play_craft.js
   *  `makeEnchantment`; cs-ghidra/archive/r90_magic_and_player.md §1: neither 0x5c3d90 nor 0x499550 touches the worn list, and
   *  the copy's data is freed). The id stays in `A.equipped` and `A._wornGone` holds it: the active copy's data (`_cond` and
   *  the fight's reading) is that entry's, and no copy carried is the worn one or the active one (`state`). Off once the id is
   *  not equipped. TODO.md "Enchanting a worn item". */
  wornGone(A, id){ const G=A && A._wornGone; return G instanceof Set && G.has(id) && !!(A.equipped && typeof A.equipped.has==='function' && A.equipped.has(id)); },
  /** The worn entry of `id` left on the copy just gone, with that copy's last data `d` (what the game reads there is freed;
   *  TODO.md "Enchanting a worn item"). A copy carried that took the active place meanwhile goes back among the others. */
  leaveWorn(A, id, d){
    if(Math.abs(A.items.get(id)|0) && !this.whole(id)){
      const cur=this.active(A, id);
      if(cur){ const S=A._spare||(A._spare=new Map()); S.set(id, (S.get(id)||[]).concat([cur])); }
    }
    (A.equipped||(A.equipped=new Set())).add(id);
    (A._wornGone instanceof Set? A._wornGone : (A._wornGone=new Set())).add(id);
    this.setActive(A, id, this.norm(id, d));
  },
  /** That entry gone from the worn list (taken off, or replaced by a copy carried put on): `drop` forgets its data too. */
  unGone(A, id, drop){
    const G=A && A._wornGone; if(!(G instanceof Set) || !G.has(id)) return false;
    G.delete(id); if(!G.size) A._wornGone=null;
    if(drop) this.setActive(A, id, null);
    return true;
  },
  /** The active copy's data: the fight's own reading first, where it has the piece in use. */
  active(A, id){
    const d={}, f=A.fight||{};
    for(const [m, k] of this.MAPS) if(A[m] && A[m].has(id)) d[k]=A[m].get(id);
    const p=(f.armor||[]).find(x=>x.id===id);
    if(p && p.cond!=null) d.c=p.cond; else if(f.gear && f.gear.weapon===id && f.gear.cond!=null) d.c=f.gear.cond;
    return this.norm(id, d);
  },
  setActive(A, id, d){
    for(const [m, k] of this.MAPS){ const v=d? d[k] : null; if(v!=null) (A[m]||(A[m]=new Map())).set(id, v); else if(A[m]) A[m].delete(id); }
    const f=A.fight||{}, c=d && d.c!=null? d.c : null;
    for(const p of f.armor||[]) if(p.id===id) p.cond=c!=null? c : p.health!=null? p.health : null;
    if(f.gear && f.gear.weapon===id) f.gear.cond=c;
    A._gearSig=null;
  },
  /** Ammunition and thrown weapons are worn as the whole stack. */
  whole(id){ const r=WgMenus.item(id); return r.t==='WEAP' && ((r.st|0)>=11); },
  /** Where the copies of `id` stand: {n, worn, act: its own row, d, sp, fresh}. A script may have changed the count: as new
   *  ones go first, then the others, the active last. `bare`: what is worn is no matter (a container, a body). */
  state(A, id, bare){
    // A worn entry left on a gone copy that something else took off the worn list: its data goes with it.
    if(A._wornGone instanceof Set && A._wornGone.has(id) && !this.wornGone(A, id)) this.unGone(A, id, true);
    const gone=!bare && this.wornGone(A, id);
    const n=Math.abs(A.items.get(id)|0), worn=!bare && !!(A.equipped && A.equipped.has(id)) && !gone, S=A._spare;
    if(!n){ if(!gone) this.clear(A, id); return {n:0, worn:false, act:false, d:null, sp:[], fresh:0}; }
    const sp=(S && S.get(id))||[];
    if(this.whole(id)) return {n, worn, act:false, whole:true, d:null, sp:[], fresh:n};
    // The active data is the gone copy's worn entry's: none of those carried is it.
    let d=gone? null : this.active(A, id);
    // Nothing active and none as new: the first of the others is.
    if(!d && !worn && !gone && sp.length && sp.length>=n){ d=sp.shift(); this.setActive(A, id, d); }
    const act=worn || !!d, most=n-(act? 1 : 0);
    if(sp.length>most) sp.length=most;
    if(S && !sp.length) S.delete(id);
    return {n, worn, act, d, sp, fresh:most-sp.length};
  },
  /** The rows a window shows: one for what is worn, one for each different state, one for those as new: {key, at, n, d, worn}. */
  list(A, id, bare){
    const s=this.state(A, id, bare), out=[];
    if(!s.n) return out;
    if(s.act) out.push({at:'w', n:1, d:s.d, worn:s.worn});
    s.sp.forEach((d, i)=>{ const o=out.find(x=>x.at!=='w' && this.same(x.d, d)); if(o) o.n++; else out.push({at:i, n:1, d, worn:false}); });
    if(s.fresh>0) out.push({at:'f', n:s.fresh, d:null, worn:!!s.whole && s.worn});
    // Not the id alone while a worn entry is left on a gone copy: what reads the id reads that entry.
    if(out.length===1 && !(!bare && this.wornGone(A, id))) out[0].at='';
    for(const x of out) x.key=this.key(id, x.at);
    return out;
  },
  dataAt(A, id, at){ return typeof at==='number'? ((A._spare && A._spare.get(id))||[])[at]||null : at==='f'? null : this.active(A, id); },
  /** That copy's data changed (a repair). */
  setAt(A, id, at, d){
    d=this.norm(id, d);
    if(typeof at!=='number'){ this.setActive(A, id, d); return; }
    const sp=(A._spare && A._spare.get(id))||[]; if(at>=sp.length) return;
    if(d) sp[at]=d; else sp.splice(at, 1);
  },
  /** Takes up to `n` copies out: of the row `at`, or of those with the data `at`, or ('') as new ones first and the active
   *  last. {n: how many, ds: the data of those not as new}, to `give` to another holder. */
  take(A, id, n, at, bare){
    const s=this.state(A, id, bare), ds=[], d0=typeof at==='number'? s.sp[at] : at && typeof at==='object'? at : null;
    let want=Math.max(0, Math.min(s.n, n|0)), got=0, gone=false;
    const fresh=()=>{ const k=Math.min(want, s.fresh); want-=k; got+=k; };
    const spare=ok=>{ for(let i=s.sp.length-1; i>=0 && want>0; i--) if(ok(s.sp[i])){ ds.push(s.sp.splice(i, 1)[0]); want--; got++; } };
    const active=()=>{ if(want>0 && s.act){ if(s.d) ds.push(s.d); gone=true; want--; got++; } };
    if(at==='f') fresh();
    else if(at==='w') active();
    else if(d0){ spare(x=>this.same(x, d0)); if(want>0 && !s.worn && this.same(s.d, d0)) active(); }
    else if(at==='' || at==null){ fresh(); spare(()=>true); active(); }
    if(!got) return {n:0, ds};
    const left=s.n-got;
    if(left) A.items.set(id, left); else A.items.delete(id);
    // A worn entry left on a gone copy is none of these: it stays while some are left, and comes off with the last, as
    // what is worn does (TODO.md "Enchanting a worn item").
    if(gone || !left){ if(!bare && A.equipped) A.equipped.delete(id); this.unGone(A, id); this.setActive(A, id, null); }
    if(!left) this.clear(A, id); else this.state(A, id, bare);
    return {n:got, ds};
  },
  /** The game's RemoveItem: `n` times one copy (`Actor::removeItem` 0x4965d0, through 0x499370; cs-ghidra/script_runtime.md).
   *  Each time a worn one is taken off first (silently; the actor does not dress again), then the first copy with data of its
   *  own goes and the last such copy moves into its place; as-new copies go last. Play's order of the copies with data is
   *  the active one, then `_spare` in order (as `list` shows them). How many went. Sales and moves keep `take`. */
  remove(A, id, n, bare){
    let got=0;
    for(let i=0; i<(n|0); i++){
      // TODO.md "RemoveItem copy order": one worn copy per id in Play (two of a ring worn: which one the game takes off).
      // A worn entry left on a gone copy comes off the same way, its data with it (TODO.md "Enchanting a worn item").
      if(!bare && A.equipped && (this.unGone(A, id, true), A.equipped.delete(id))) A._gearSig=null;
      const s=this.state(A, id, bare); if(!s.n) break;
      const S=A._spare||(A._spare=new Map()), sp=s.sp;
      // TODO.md "RemoveItem copy order": the active copy stands first of those with data (the game's index 0) is a guess.
      if(s.d){ this.setActive(A, id, sp.length? sp.pop() : null); }
      else if(sp.length){ const last=sp.pop(); if(sp.length) sp[0]=last; }
      if(sp.length) S.set(id, sp); else S.delete(id);
      const left=s.n-1; got++;
      if(left) A.items.set(id, left); else{ A.items.delete(id); this.clear(A, id); break; }
      this.state(A, id, bare);
    }
    if(got) A._gearSig=null;
    return got;
  },
  give(A, id, n, ds){
    if(!(n>0)) return;
    A.items.set(id, Math.abs(A.items.get(id)|0)+n);
    const list=(ds||[]).map(d=>this.norm(id, d)).filter(Boolean); if(!list.length) return;
    const S=A._spare||(A._spare=new Map());
    S.set(id, (S.get(id)||[]).concat(list));
    A._gearSig=null;
  },
  /** That copy becomes the active one, the one before it kept. */
  wear(A, id, at){
    if(at!=='f' && typeof at!=='number') return;
    const s=this.state(A, id), S=A._spare||(A._spare=new Map()), sp=s.sp;
    let d=null;
    if(at==='f'){ if(!(s.fresh>0)) return; } else{ d=sp[at]; if(!d) return; sp.splice(at, 1); }
    if(s.d) sp.push(s.d);
    if(sp.length) S.set(id, sp); else S.delete(id);
    this.setActive(A, id, d);
  },
  /** One use off the active copy of a lockpick, probe or repair hammer (`_tools`); the last one breaks it, and the next
   *  copy (a worn-down one first, else one as new) is the one in use, still equipped where it was. `full`: the record's
   *  uses where the menus' records are not read. The uses left on it; 0 when it broke. One rule for the fight's tools and
   *  the repair window's (95_wg_play_fight.js `wear`, 95_wg_play_services.js `useTool`). */
  use(A, id, full){
    id=String(id).toLowerCase();
    const r=typeof WgMenus==='object' && WgMenus.D? WgMenus.item(id) : null, most=(r && +r.health>0? +r.health : +full)||1;
    const M=A._tools||(A._tools=new Map()), left=(M.has(id)? M.get(id) : most)-1;
    if(left>0){ M.set(id, left); A._gearSig=null; return left; }
    const worn=!!(A.equipped && A.equipped.has(id));
    M.delete(id);
    // The broken one is the active copy: taken out, the next takes its place.
    if(!this.take(A, id, 1, 'w').n) this.take(A, id, 1, '');
    if(worn && A.items.get(id)>0) A.equipped.add(id);
    A._gearSig=null;
    return 0;
  },
  /** None left: nothing remembered for the next one. */
  clear(A, id){ if(A._spare) A._spare.delete(id); this.setActive(A, id, null); },
  /** The holder as a tooltip reads it, with this copy as the active one. */
  view(A, id, d){
    const V=Object.create(A||null);
    for(const [m, k] of this.MAPS) V[m]=new Map(d && d[k]!=null? [[id, d[k]]] : []);
    V.fight=Object.assign({}, (A && A.fight)||{}, {armor:[], gear:null});
    return V;
  },
};
const WgMenus={
  D:null,               // play_data's tables, once read
  open:false,           // Menu Mode's windows are up
  filter:'all',
  sort:{by:'game', desc:false},
  /** The menus a script has let the player open (chargen turns them on one by one). */
  allowed:{inventory:true, magic:true, stats:true, map:true},
  _el:null, _loading:null, _art:new Map(),

  /* ---- the records ---------------------------------------------------------------------- */

  async load(){
    if(this.D) return this.D;
    if(!this._loading) this._loading=(async()=>{
      try{ let r=await Engine.call('play_data'); if(typeof r==='string') r=JSON.parse(r); this.D=r && r.items? r : null; }catch(_){ this.D=null; }
      if(this.D && typeof WgPlayCraft==='object') WgPlayCraft.into(this.D);   // the potions, spells and enchantments the player made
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
  /** A skill a Drain took below 0 reads as 0, as `attr` (cs-ghidra/archive/r73_reading_list.md; what the stats window prints for it is
   *  a guess, TODO.md "Drain below 0"). */
  skill(A, i){ const v=A && A.pcSkills; if(v) return Math.max(0, +v[i]||0); return typeof WgTalk==='object'? Math.max(0, +WgTalk.pcSkills(A)[i]||0) : 30; },

  /* ---- items: what they are ---------------------------------------------------------------- */

  /** An item's record; gold's coins and any unknown id answer a plain stand-in. */
  item(id){ return this.rec('items', id)||{id:String(id), n:String(id), t:'MISC', w:0, v:0, unknown:true}; },
  /** The name of an NPC, a creature, a container or an activator: '' for one without, its id while the records are not read. */
  nameOf(id, other){ const n=this.D && this.D.names, k=String(id).toLowerCase(); return n && n[k]!=null? n[k] : other||String(id); },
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
  /** Where a record type stands in the game's order of tiles; what is not here comes after, the larger record tag first. */
  TILE_RANK:{WEAP:0, ARMO:2, CLOT:3, ALCH:4, INGR:5, APPA:6},
  /** The game's order of two item tiles (0x6319f0, its picker's 0x5d4420; cs-ghidra/archive/r75_play_plan_and_open_rows.md 1.1):
   *  what is worn, then weapons, ammunition, armor, clothing, potions, ingredients, apparatus, then the other kinds by their
   *  record tag as a number, the larger first (books and scrolls, lockpicks, lights, miscellaneous, probes, repair items),
   *  then the name by its bytes, capitals before small letters. `a`, `b`: {r, name, id, equipped}. */
  byGame(a, b){
    const rank=r=>r.t==='WEAP' && (r.st===12 || r.st===13)? 1 : this.TILE_RANK[r.t]!=null? this.TILE_RANK[r.t] : 9;
    const tag=r=>{ let n=0; const t=String(r.t||''); for(let i=3;i>=0;i--) n=n*256+(t.charCodeAt(i)||0); return n; };
    const d=(b.equipped? 1 : 0)-(a.equipped? 1 : 0) || rank(a.r)-rank(b.r);
    if(d) return d;
    if(rank(a.r)===9 && a.r.t!==b.r.t) return tag(b.r)-tag(a.r);
    return a.name<b.name? -1 : a.name>b.name? 1 : a.id<b.id? -1 : a.id>b.id? 1 : 0;
  },
  /** The inventory's rows: what is carried, filtered, in the game's order (`byGame`) or by name, weight, value or type (ties by name). */
  rows(A, filter, sort){
    const out=[];
    for(const [id, n] of (A && A.items)||[]){
      const count=Math.abs(n|0); if(!count) continue;
      const r=this.item(id);
      if(!this.passes(r, filter||this.filter)) continue;
      // One row for each different copy (`WgCopies`); `A.of`: the container or body these are in.
      const k=String(id).toLowerCase(), rows=k===id? WgCopies.list(A.of||A, k, !!A.of) : [{key:k, n:count, d:null, worn:!!(A.equipped && A.equipped.has(k))}];
      for(const x of rows) out.push({id:k, key:x.key, d:x.d, r, count:x.n, name:r.n||String(id), weight:+r.w||0, value:+r.v||0, equipped:x.worn, slot:this.slotOf(r)});
    }
    const s=sort||this.sort, by=s.by||'game';
    if(by==='game') return out.sort((a, b)=>this.byGame(a, b));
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
    if((r.t==='WEAP' || r.t==='ARMO') && r.health>0 && A && A._cond && A._cond.get(String(r.id).toLowerCase())<=0) return this.word('sInventoryMessage1', 'It is broken.');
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
    const A=this.player(), [k, at0]=WgCopies.split(id); if(!A || !(A.items.get(k)>0 || A.items.has(k))) return false;
    // The id alone while a worn entry is left on a gone copy: a copy carried, the first row (not that entry's data).
    let at=at0; if(at==='' && WgCopies.wornGone(A, k)){ const x=WgCopies.list(A, k)[0]; at=x? x.at : 'f'; }
    const r=this.item(k);
    if(!this.slotOf(r)) return false;
    const why=this.cannotWear(at===''? A : WgCopies.view(A, k, WgCopies.dataAt(A, k, at)), r);
    if(why){ this.say(why); return false; }
    WgCopies.wear(A, k, at);
    for(const x of this.displaced(A.equipped, k)){ WgCopies.unGone(A, x, true); A.equipped.delete(x); }
    WgCopies.unGone(A, k);   // a worn entry left on a gone copy: the copy put on takes its place (`wear` gave it its data)
    A.equipped.add(k);
    this.applyGear(A);
    return true;
  },
  unequip(id){
    const A=this.player(), k=String(id).toLowerCase(); if(!A || !A.equipped.has(k)) return false;
    WgCopies.unGone(A, k, true);   // a worn entry left on a gone copy: off, its data with it
    A.equipped.delete(k);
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
  /** A piece's rating against the player's skill, by the fight's rule (95_wg_play_fight.js `pieceRating`). */
  rating(A, r){
    const skill=+r.w>0? this.armorClass(r).skill : -1, base=Math.max(1, this.gm('iBaseArmorSkill', 30)), ar=+r.ar||0;
    if(typeof WgPlayFight==='object') return WgPlayFight.pieceRating(ar, skill, skill<0? 0 : this.skill(A, skill), base);
    return skill<0? ar : ar*this.skill(A, skill)/base;
  },
  /** The combat's slot index (92_wg_combat.js `armorRating`): 0 helmet .. 7 right hand, 8 shield. */
  AR_SLOT:{helmet:0, cuirass:1, lpauldron:2, rpauldron:3, greaves:4, boots:5, lhand:6, rhand:7, shield:8},
  AR_SHARE:[0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1],
  /** The armor worn: {pieces:[{slot, rating, health, cond}], ar} - `ar` the whole rating, the bare slots by Unarmored.
   *  In Play it is the fight's (`armorNow`); the sum here stands only where there is no fight. */
  armor(A){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, S=typeof WgScripts==='object'? WgScripts : null;
    if(F && F.armorNow && A){
      const defs=[...(A.equipped||[])].flatMap(id=>{
        const r=this.item(id), slot=r.t==='ARMO'? this.AR_SLOT[this.slotOf(r)] : null;
        return slot==null? [] : [[id, {weight:+r.w||0, slot, skill:+r.w>0? this.armorClass(r).skill : -1, rating:+r.ar||0, health:r.health|0}]];
      });
      const now=F.armorNow(S, A, defs); if(now) return now;
    }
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
  /** Drops `n` of an item onto the world (unequipped first when none would be left): as the game's (0x58f810, 0x590560,
   *  0x49b090; cs-ghidra/archive/r73_reading_list.md 2.4), where `landing` puts it under the cursor `at` ({x, y}, the
   *  pointer's client position), turned as the player is, and its OnPCDrop set (73_wg_scripts.js `pcDrop`). Nothing is
   *  dropped while bartering, and a bound item is refused with sBarterDialog12. */
  drop(id, n, at){
    const A=this.player(), [k, at0]=WgCopies.split(id); if(!A) return false;
    if(this.bartering()) return false;
    if(this.boundItem(k)){ this.say(this.word('sBarterDialog12', 'You cannot sell or drop bound items.')); return false; }
    const got=WgCopies.take(A, k, Math.max(1, n|0||1), at0), count=got.n; if(!count) return false;
    this.applyGear(A);
    const S=WgScripts, L=this.landing(at);
    if(S.placed && L){
      const refs=[], put=(id, i, n, data, gold)=>{
        const ref={id, pos:[L.pos[0]+i*4, L.pos[1], L.pos[2]], rot:L.rot.slice(), scale:1, key:'scr:'+(++S._placeN),
          data:data||null, cell:S.cellOf({player:true}), from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
        if(n>1) ref.count=n;
        if(gold>0) ref.gold=gold;
        S.placed.push(ref); refs.push(ref);
        if(S.pcDrop) S.pcDrop(ref);
      };
      // One reference for the stack, with its count (0x49b090, cs-ghidra/archive/r103_drops_and_view.md 3): nothing is lost
      // over 20. Gold becomes one pile by its amount, which it keeps (table 0x791c54). Each copy with data of its own is a
      // reference of its own (TODO(r103 guess): they lie 4 apart, as Play's own spacing).
      if(k==='gold_001') put(this.goldPile(count), 0, 1, null, count);
      else{
        const fresh=count-got.ds.length;
        got.ds.forEach((d, i)=>put(this.item(k).id||k, i, 1, d));
        if(fresh>0) put(this.item(k).id||k, got.ds.length, fresh, null);
      }
      this.lift(k, refs);
      S._dirtyScene=true;
    }
    return true;
  },
  /** The gold pile a drop of `n` gold makes (table 0x791c54, cs-ghidra/archive/r103_drops_and_view.md 3): under 5 gold_001,
   *  from 5 gold_005, from 10 gold_010, from 25 gold_025, from 100 gold_100. */
  goldPile(n){ return n>=100? 'gold_100' : n>=25? 'gold_025' : n>=10? 'gold_010' : n>=5? 'gold_005' : 'gold_001'; },
  /** Whether the barter window is up: nothing is dropped then (0x58f810). */
  bartering(){ const V=typeof WgPlaySvc==='object'? WgPlaySvc : null; return !!(V && V.open && V.kind==='barter'); },
  /** Whether `id` is a bound item: one a Bound effect gives (93_wg_magic.js `ids`, the sMagicBound*ID settings). */
  boundItem(id){
    const G=typeof WgMagic==='object'? WgMagic : null; if(!G || !G.ids) return false;
    const low=String(id||'').toLowerCase();
    for(const e of [120, 121, 122, 123, 124, 125, 127, 128, 129, 130, 131]) if((G.ids.get(e)||[]).some(x=>String(x).toLowerCase()===low)) return true;
    return false;
  },
  /** Where a drop lands (0x590560, 0x49b090): `{pos, rot}` in the world. A ray from the camera through the cursor `at`,
   *  iMaxActivateDist long (95_wg_play.js `reach`), against the drawn objects (skinned shapes left out) and the land: the
   *  nearest hit takes it when its normal's z is 0.5 or more. Otherwise (or with no cursor) the player's own position, set
   *  down by a ray straight down from half the body's height to as far below the feet (`settle`). Turned as the player is. */
  landing(at, ray, who){
    const S=WgScripts, p=S.posOf? S.posOf({player:true}) : null; if(!p) return null;
    const R=typeof App==='object'? App.R : null, o=(typeof App==='object' && App._scene && App._scene.origin)||[0, 0];
    // Turned as the one who drops it is: all three angles (0x5902f0 on; r103 3).
    const r=S.rotOf? S.rotOf(who||{player:true}) : [0, 0, 0], rot=who? (r||[0, 0, 0]).slice(0, 3) : [0, 0, (r && +r[2])||0];
    const reach=typeof WgPlay==='object' && +WgPlay.reach>0? +WgPlay.reach : 192;
    if((ray || at) && R && (ray || R.rayAt)){
      const {eye, dir}=ray || R.rayAt(at.x, at.y);
      const h=this.nearestHit(R, eye, dir, reach);
      if(h && h.n && h.n[2]>=0.5) return {pos:[h.p[0]+o[0], h.p[1]+o[1], h.p[2]], rot};
    }
    return {pos:this.settle(R, p, o), rot};
  },
  /** The nearest of the drawn objects (skinned shapes left out) and the land along a ray, within `max`: {p, t, n} (renderer
   *  units), or null. The land's normal is its slope there (`landNz`). */
  nearestHit(R, eye, dir, max){
    let best=null;
    if(R.pickRay){ const h=R.pickRay(eye, dir, max, {noSkin:true}); if(h && h.t<=max) best={p:h.p, t:h.t, n:h.n||null}; }
    if(R.groundZ){
      let g=null;
      // Straight down needs no march: the land's height under the start.
      if(Math.abs(dir[0])<1e-9 && Math.abs(dir[1])<1e-9){ const z=R.groundZ(eye[0], eye[1]); if(z!=null && isFinite(z) && dir[2]<0 && z<=eye[2]) g=[eye[0], eye[1], z]; }
      else g=this.landAlong(R, eye, dir, max);
      if(g){ const t=Math.hypot(g[0]-eye[0], g[1]-eye[1], g[2]-eye[2]); if(t<=max && (!best || t<best.t)) best={p:g, t, n:this.landNz(R, g[0], g[1])}; }
    }
    return best;
  },
  /** Where a ray first goes under the land within `max` (renderer units), bisected to a fraction of a unit, or null. */
  landAlong(R, eye, dir, max){
    const at=t=>[eye[0]+dir[0]*t, eye[1]+dir[1]*t, eye[2]+dir[2]*t];
    const under=q=>{ const z=R.groundZ(q[0], q[1]); return z==null || !isFinite(z)? null : q[2]<=z; };
    if(under(at(0))===true) return at(0);
    const step=8;
    let prev=under(at(0));
    for(let t=step;t<max+step;t+=step){
      const tt=Math.min(t, max), b=under(at(tt));
      if(b===true && prev!==true){
        let lo=Math.max(0, tt-step), hi=tt;
        for(let i=0;i<20;i++){ const mid=(lo+hi)/2; if(under(at(mid))===true) hi=mid; else lo=mid; }
        return at(hi);
      }
      prev=b;
      if(tt>=max) break;
    }
    return null;
  },
  /** The land's unit normal at (x, y) from its heights 16 round it (71_wg_walk.js `landNormal`), or null. */
  landNz(R, x, y){
    if(typeof WgWalk==='object' && WgWalk.landNormal){ const n=WgWalk.landNormal(x, y); if(n) return n; }
    const e=16, h=[R.groundZ(x-e, y), R.groundZ(x+e, y), R.groundZ(x, y-e), R.groundZ(x, y+e)];
    if(!h.every(v=>v!=null && isFinite(v))) return null;
    const gx=(h[1]-h[0])/(2*e), gy=(h[3]-h[2])/(2*e), l=Math.sqrt(1+gx*gx+gy*gy);
    return [-gx/l, -gy/l, 1/l];
  },
  /** The player's own position for a drop (0x590560; cs-ghidra/archive/r103_drops_and_view.md 2): standing on something (mobile
   *  flag bit 21, Play's walk's `ground`), the feet's own; in the air, levitating or swimming, a ray straight down from half the
   *  body's height, as far as it goes, against the objects and the land, the nearest hit giving the height with no test of
   *  its slope, so a thing dropped while levitating falls to the ground. `p` is the world position of the feet, `o` the
   *  scene's origin. */
  settle(R, p, o){
    const W=typeof WgWalk==='object' && WgWalk.headHeight? WgWalk : null, half=(W? +W.headHeight() : 133)/2;
    if(!R || !(half>0) || (R.walkSt && R.walkSt.ground)) return p.slice();
    const eye=[p[0]-o[0], p[1]-o[1], p[2]+half], h=this.nearestHit(R, eye, [0, 0, -1], 1e6);
    return h? [p[0], p[1], h.p[2]] : p.slice();
  },
  /** A dropped item raised by its box's depth under its origin, when that is under 128 (0x49b090): its mesh's drawn box,
   *  read now if the mesh is at hand, else once it is (`loadMesh`). */
  lift(id, refs){
    const m=String(this.item(id).model||'').trim(); if(!m || !refs.length || typeof meshKey!=='function') return;
    const path='Meshes\\'+m, raise=info=>{
      const a=info && info.visAabb, dz=a? -a.z0 : 0;
      if(!(dz>0 && dz<128)) return;
      for(const r of refs) r.pos[2]+=dz;
      WgScripts._dirtyScene=true;
    };
    const have=typeof App==='object' && App.meshCache? App.meshCache.get(meshKey(path)) : null;
    if(have) raise(have);
    else if(typeof loadMesh==='function') loadMesh(path).then(raise, ()=>{});
  },

  /* ---- weight (cs-ghidra/archive/r16.md 4) ------------------------------------------------------------------ */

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

  /* ---- art: the install's pictures (the frames, bars and font: 95_wg_play_look.js) --------------- */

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
    const im=wgEl('img', {class:'mi', alt:title||'', width:32, height:32, draggable:'false'});
    if(path) this.image('icons/'+path).then(u=>{ if(u) im.src=u; else this.image('icons/default icon.tga').then(d=>{ if(d) im.src=d; }); });
    return title? this.tip(im, ()=>[title]) : im;     // the game's tooltip, never the browser's own beside it
  },
  css(name){ const c=(typeof WgPlay==='object' && WgPlay.colors)? WgPlay.colors()[name] : null; return c? 'rgb('+c.join(',')+')' : '#caa560'; },

  /* ---- the windows ----------------------------------------------------------------------- */

  styles(){
    if($('#wgMenuCss')) return;
    const st=document.createElement('style'); st.id='wgMenuCss';
    st.textContent=`
#wgMenus,.wg-dlg-back{position:absolute;inset:0;z-index:310}
:is(#wgMenus,.wg-dlg-back):is(body>*){position:fixed;top:var(--top-h,40px)}
#wgMenus[hidden],.wg-dlg-back[hidden]{display:none}
#wgMenus.pin-only,#wgMenus.pin-only *{pointer-events:none}
.wg-pin{position:absolute;right:4px;top:2px;z-index:2;font:inherit;font-size:11px;line-height:1;padding:1px 4px;background:transparent;color:inherit;border:1px solid currentColor;opacity:.55;cursor:pointer}
.wg-pin.on{opacity:1}
.wg-dlg-back{display:flex;align-items:center;justify-content:center;gap:8px;z-index:320}
.wg-dlg-back:is([data-dlg^=MenuOptions],[data-dlg=MenuPrefs],[data-dlg=MenuSave],[data-dlg=MenuInputSave],[data-dlg=MenuLoad]){z-index:330}
body:has([data-dlg=MenuOptions],[data-dlg=MenuPrefs],[data-dlg=MenuSave],[data-dlg=MenuLoad]) :is(#wgMenus,#wgTalk,[data-dlg=MenuContents]),body:has([data-dlg=MenuOptions]) #wgPlayHud{visibility:hidden!important}
.wg-win{user-select:none;-webkit-user-select:none;box-sizing:border-box;display:flex;flex-direction:column;min-height:0;background:var(--gm-background,#000);color:var(--gm-normal,#caa560);border:4px solid #8b7a4f;padding:4px 6px}
#wgMenus .wg-win{position:absolute}
.wg-win .mt[data-move]{cursor:move;touch-action:none}
.wg-win :is(input,textarea){user-select:text;-webkit-user-select:text}
.wg-grip{position:absolute;touch-action:none;z-index:1}
.wg-win .body{flex:1;min-height:0;overflow:auto}
.wg-win button{font:inherit;background:#000;color:inherit;border:1px solid #8b7a4f;padding:2px 10px;cursor:pointer}
.wg-win button:disabled{cursor:default}
.wg-win input,.wg-win select,.wg-win textarea{font:inherit;background:#000;color:inherit;border:1px solid #8b7a4f}
.wg-row{display:flex;justify-content:space-between;gap:8px}
.wg-row>span:last-child{text-align:right;flex:none}
.wg-row>span:last-child:not(.wg-wbar){white-space:nowrap}
.wg-row .hd{color:var(--gm-header)}
.wg-head{color:var(--gm-header)}
.wg-in{padding-left:10px;padding-right:5px}
.wg-pick{cursor:pointer}
.wg-pick:hover{color:var(--gm-normal-over)}
.wg-pick.on{color:var(--gm-active)}
.wg-pick.on:hover{color:var(--gm-active-over)}
.wg-pick.off{color:var(--gm-disabled);cursor:default}
.wg-grid{display:flex;flex-flow:column wrap;align-content:flex-start;overflow-x:auto;overflow-y:hidden}
.wg-cell{position:relative;box-sizing:border-box;width:44px;height:44px;flex:none;border:1px solid transparent;display:flex;align-items:center;justify-content:center;cursor:pointer}
.wg-cell:hover{border-color:#8b7a4f}
.wg-cell.on{border-color:var(--gm-header);background:#3a2f16}
.wg-win option.on{background:#3a2f16;color:var(--gm-header)}
.wg-cell img{filter:drop-shadow(4px 4px 0 rgba(0,0,0,.5))}
:root[data-gm~="tile"] .wg-cell{border:0}
:root[data-gm~="tile"] .wg-cell:hover{outline:1px solid rgba(139,122,79,.6);outline-offset:-1px}
:root[data-gm~="tile"] .wg-cell.on{background:var(--gm-tile-equip) 0 0 no-repeat}
:root[data-gm~="tile"] .wg-cell.ench{background:var(--gm-tile-magic) 0 0 no-repeat}
:root[data-gm~="tile"] .wg-cell.ench.on{background:var(--gm-tile-both) 0 0 no-repeat}
.wg-cell .n{position:absolute;right:5px;bottom:3px;line-height:1;color:var(--gm-count);text-shadow:0 0 2px #000,0 0 2px #000}
.wg-wbar{position:relative;box-sizing:border-box;height:20px;border:1px solid #8b7a4f;background:#000;text-align:center;flex:none;display:flex;align-items:center;justify-content:center;overflow:hidden}
.wg-wbar i{position:absolute;left:0;top:0;bottom:0;background-color:var(--gm-magic);opacity:.7}
.wg-wbar span{position:relative;line-height:1;white-space:nowrap}
.wg-wbar.v{width:130px;height:18px}
.wg-wbar.w{width:100px;height:24px}
:root[data-gm~="thick"] .wg-win.map .in{padding:4px 0 0}
.wg-fx{display:flex;flex-wrap:wrap;min-height:16px}
.wg-fx img{width:16px;height:16px}
#wgNotes{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:330;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none}
#wgNotes .wg-win{width:min(70vw,340px);text-align:center;white-space:pre-wrap;padding:2px 2px 4px}
#wgTip{position:fixed;z-index:340;pointer-events:none;max-width:min(420px,60vw);min-width:50px;box-sizing:border-box;padding:4px 8px;background:var(--gm-background,#000);border:2px solid #8b7a4f;color:var(--gm-normal,#caa560);text-align:center}
#wgTip[hidden]{display:none}
#wgTip div:first-child{color:var(--gm-header,#dfc99f)}
:root[data-gm~="thin"] #wgTip{border-image:var(--gm-thin) 2 repeat;padding:4px}`;
    document.head.appendChild(st);
  },
  /** What the windows stand in: the view, beside the app's own panel and under its bar (the page, with no view). */
  view(){ return $('#vpwrap') || document.body; },
  /** The windows dressed: the shared look first (its rules stand under these). */
  prepare(){ if(typeof WgLook==='object') WgLook.prepare(); this.styles(); this.tipEl(); },
  say(text){ if(typeof WgPlay==='object' && WgPlay.say) WgPlay.say(text); else toast(text, 'warn', 3000); },
  /** One of the game's two frames (cs-ghidra/archive/r58_menus.md 1.1): the drag menu, with its title row and a second frame around the
   *  content, or the fixed frame, whose heading is a line of its own. `fill`: the content keeps to the window and scrolls
   *  in its own panes. */
  win(name, title, style, o){
    o=o||{};
    const body=wgEl('div', {class:'body gm-sb'+(o.fill? ' fill' : '')});
    const el=o.fixed? wgEl('div', {class:'wg-win fix', 'data-el':name, style:style||''}, title? wgEl('div', {class:'gh'}, title) : null, body)
      : wgEl('div', {class:'wg-win drag', 'data-el':name, style:style||''}, WgLook.title(title), wgEl('div', {class:'in'}, body));
    return {el, body};
  },
  /** A tooltip on an element: `lines()` answers its lines when the pointer comes. */
  tipEl(){
    let t=$('#wgTip');
    if(!t){ t=wgEl('div', {id:'wgTip', hidden:''}); document.body.appendChild(t); }
    return t;
  },
  /** It shows once the pointer has been on the element the Preferences' help delay (95_wg_play_options.js `helpDelay`, 0 to 2
   *  seconds, 0 at first: at once), and follows the pointer from then on (`MenuMulti_help_box`, 0x595f30). TODO.md "Options
   *  sliders": that the wait counts from the pointer's coming, and a move does not start it again, is a guess. */
  tip(el, lines){
    let shown=false, at=null;
    const draw=()=>{
      if(!at || !el.isConnected) return;
      shown=true;
      const t=this.tipEl(), l=lines();
      if(!l || !l.length){ t.hidden=true; return; }
      wgSet(t, l.map(x=>wgEl('div', null, x)));
      t.hidden=false;
      t.style.left=Math.max(4, Math.min(at[0]+14, window.innerWidth-t.offsetWidth-4))+'px';
      t.style.top=Math.max(4, Math.min(at[1]+14, window.innerHeight-t.offsetHeight-4))+'px';
    };
    el.addEventListener('pointermove', e=>{
      if(e._tipped) return; e._tipped=true;           // the innermost one's
      at=[e.clientX, e.clientY];
      if(shown) return draw();
      if(this._tipFor===el) return;                   // waiting out the delay
      this.hideTip();
      const wait=typeof WgPlayOptions==='object' && WgPlayOptions.helpDelay? WgPlayOptions.helpDelay() : 0;
      if(!(wait>0)) return draw();
      this._tipFor=el; this._tipWait=setTimeout(()=>{ this._tipFor=null; this._tipWait=null; draw(); }, wait*1000);
    });
    el.addEventListener('pointerleave', ()=>{ shown=false; at=null; this.hideTip(); });
    return el;
  },
  /** The tooltip hidden, and one still waiting out the help delay dropped. */
  hideTip(){
    if(this._tipWait){ clearTimeout(this._tipWait); this._tipWait=null; }
    this._tipFor=null;
    const t=$('#wgTip'); if(t) t.hidden=true;
  },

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
  /** An item's tooltip rows, in the game's order (cs-ghidra/archive/r89_play_guesses.md 8, H): the name (a filled soul gem's with the
   *  soul's name in brackets); a weapon's type with its skill, and one or two hands for melee, then Attack or Chop, Slash and
   *  Thrust, then Condition (not a thrown weapon or ammunition); armor's rating, condition, then the weight with its class in
   *  brackets; a lockpick's, probe's or hammer's uses then quality, an apparatus' quality; the weight only over 0, the value
   *  only when it and the weight are over 0 (a filled gem's value times the soul's); no row for a light's time; a potion's
   *  or ingredient's effects, then the enchantment. TODO(r89 guess): the type row reads "Type: <skill>, <hands>". */
  itemTip(id, count, A){
    const r=this.item(id), W=(k, d)=>this.word(k, d);
    const soul=A && A._soul && A._soul.get(String(id).toLowerCase()), soulN=soul? this.nameOf(soul, soul) : '';
    const soulV=soul && typeof WgPlayCraft==='object' && WgPlayCraft.soulOf? +WgPlayCraft.soulOf(soul)||0 : 0;
    const out=[(r.n||id)+(soul? ' ('+soulN+')' : '')+(count>1? ' ('+count+')' : '')];
    const P=A||this.player(), wt=+r.w||0, val=soul && soulV? (+r.v||0)*soulV : +r.v;
    if(r.t==='WEAP'){
      const st=r.st|0, SK=[['sSkillShortblade', 'Short Blade'], ['sSkillLongblade', 'Long Blade'], ['sSkillLongblade', 'Long Blade'], ['sSkillBluntweapon', 'Blunt Weapon'],
        ['sSkillBluntweapon', 'Blunt Weapon'], ['sSkillBluntweapon', 'Blunt Weapon'], ['sSkillSpear', 'Spear'], ['sSkillAxe', 'Axe'], ['sSkillAxe', 'Axe'],
        ['sSkillMarksman', 'Marksman'], ['sSkillMarksman', 'Marksman'], ['sSkillMarksman', 'Marksman'], ['sSkillMarksman', 'Marksman'], ['sSkillMarksman', 'Marksman']][st];
      const melee=st<=8, two=[2, 4, 5, 6, 8].includes(st);
      if(SK) out.push(W('sType', 'Type')+': '+W(SK[0], SK[1])+(melee? ', '+(two? W('sTwoHanded', 'Two Handed') : W('sOneHanded', 'One Handed')) : ''));
      if(r.dmg){
        if(st>=9) out.push(W('sAttack', 'Attack')+': '+r.dmg[0]+' - '+r.dmg[1]);
        else [['sChop','Chop',0], ['sSlash','Slash',2], ['sThrust','Thrust',4]].forEach(([k, d, i])=>out.push(W(k, d)+': '+r.dmg[i]+' - '+r.dmg[i+1]));
      }
      if(r.health>0 && st<11) out.push(W('sCondition', 'Condition')+': '+Math.floor(this.condition(P, id, r.health))+'/'+r.health);
    }
    if(r.t==='ARMO'){
      out.push(W('sArmorRating', 'Armor Rating')+': '+Math.floor(this.rating(P, r)));
      if(r.health>0) out.push(W('sCondition', 'Condition')+': '+Math.floor(this.condition(P, id, r.health))+'/'+r.health);
    }
    if(r.t==='LOCK' || r.t==='PROB' || r.t==='REPA'){ const used=P && P._tools && P._tools.get(String(id).toLowerCase()); out.push(W('sUses', 'Uses')+': '+(used!=null? used : r.health|0)); out.push(W('sQuality', 'Quality')+': '+(+(+r.quality||0).toFixed(2))); }
    if(r.t==='APPA') out.push(W('sQuality', 'Quality')+': '+(+(+r.quality||0).toFixed(2)));
    // The weight only over 0, a potion's always (r89 8).
    if(wt>0 || r.t==='ALCH'){
      const cls=r.t==='ARMO'? ' ('+W(['sLight','sMedium','sHeavy'][this.armorClass(r).cls], ['Light','Medium','Heavy'][this.armorClass(r).cls])+')' : '';
      out.push(W('sWeight', 'Weight')+': '+(+wt.toFixed(2))+cls);
    }
    if(val>0 && wt>0) out.push(W('sValue', 'Value')+': '+val);
    // A potion shows its first 2, 4, 6 or 8 effects by the player's Alchemy, '?' for the rest (0x590d90, fWortChanceValue).
    if(r.t==='ALCH'){ const P=this.player(), n=P? 2*Math.floor(this.skill(P, 16)/(this.gm('fWortChanceValue', 15)||15)) : 8; (r.fx||[]).forEach((e, i)=>out.push(i<n? this.effectText(e) : W('sQuestionMark', '?'))); }
    if(r.t==='INGR' && typeof WgPlayCraft==='object') out.push(...WgPlayCraft.ingredientTip(this.player(), id));
    const en=r.ench && this.rec('ench', r.ench);
    if(en){
      out.push([W('sItemCastOnce', 'Cast Once'), W('sItemCastWhenStrikes', 'Cast When Strikes'), W('sItemCastWhenUsed', 'Cast When Used'), W('sItemCastConstant', 'Constant Effect')][en.type|0]||'');
      for(const e of en.fx||[]) out.push(this.effectText(e));
      if(en.type!==3 && en.charge>0) out.push(W('sCharges', 'Charge')+': '+this.chargeLeft(A||this.player(), id, en)+'/'+en.charge);
    }
    return out;
  },

  /* ---- the inventory window --------------------------------------------------------------- */

  /** A stack's tile (cs-ghidra/archive/r58_menus.md 1.2): the icon on its background, the count at the bottom right (10000 and up in K). */
  tile(el, it, attrs, A, more){
    const n=it.count<10000? String(it.count) : Math.floor(it.count/1000)+'K';
    const c=wgEl('div', Object.assign({class:'wg-cell'+(it.equipped? ' on' : '')+(it.r.ench? ' ench' : ''), 'data-el':el, 'data-id':it.id, role:'button', 'aria-label':it.name+(it.count>1? ' ('+it.count+')' : '')}, attrs||{}),
      this.icon(it.r.icon), it.count>1? wgEl('span', {class:'n', 'data-el':el.replace('Thing', 'count')}, n) : null);
    const of=it.key!=null? WgCopies.view(A||this.player(), it.id, it.d) : A;
    return this.tip(c, ()=>this.itemTip(it.id, it.count, of).concat(more? more() : []));
  },
  /** The weight carried of the weight that can be, as the game's 100 x 24 bar. */
  weightBar(el, A){
    const cap=this.capacity(A), b=this.burden(A), t=Math.floor(b)+'/'+Math.floor(cap);
    return WgLook.bar(b, cap, 'magic', t, {class:'wg-wbar w', 'data-el':el, 'aria-label':this.word('sEncumbrance', 'Encumbrance')+' '+t});
  },
  /** The inventory's caption is the readied weapon's name, as the game's. */
  /** The weapon in hand: its id, or '' for bare hands (the HUD's slot reads it too). */
  weaponInHand(A){ return [...((A && A.equipped)||[])].find(k=>this.slotOf(this.item(k))==='weapon')||''; },
  readied(A){ const id=this.weaponInHand(A); return id? this.itemName(id) : this.word('sSkillHandtohand', 'Hand to Hand'); },
  /** The player's body as one mesh name, for the inventory's figure and for the body in the world: the engine puts it together
   *  (`__npc/`, viewcore npc.rs `Look`) from the race, sex, head, hair and exactly what is worn. `drawn`: the weapon in hand;
   *  left out, whenever one is worn. '' while the race is not known. */
  figurePath(A, drawn, drop){
    const race=A && this.rec('races', A.race); if(!race) return '';
    const safe=v=>/[&|?]/.test(v||'')? '' : String(v||''), worn=[...(A.equipped||[])].filter(safe).filter(id=>!(drop && drop.has(id))).sort();
    if(drawn==null) drawn=worn.some(id=>this.slotOf(this.item(id))==='weapon');
    return '__npc/player?look&race='+safe(race.id)+(A.sex==='f'? '&f' : '')+'&head='+safe(A.head)+'&hair='+safe(A.hair)+'&worn='+worn.join('|')
      +(drawn? '&drawn' : '')+(worn.some(id=>this.item(id).t==='LIGH')? '&night' : '');
  },
  /** The paper doll's own mesh name (`ui_MenuInventory_updateCharacterImage` 0x5cd560, cs-ghidra/archive/r77_open_rows.md 3,
   *  cs-ghidra/animation_and_nif.md 13): the weapon in the figure's hand, drawn or not (put there when it is not, and a thrown one
   *  in the first person too); with a weapon that leaves the off hand busy (anything but a one-handed or a thrown one) the
   *  shield and a carried light come off the figure. A free hand keeps what is worn (the shield or the light, the one slot they
   *  share here). A lockpick or probe is not asked about: the test reads a weapon's type byte at +0x5c, which in a tool is the
   *  25th character of its name (cs-ghidra/archive/r117_open_rows.md 3). A name of up to 24 characters reads 0, a short blade, and the
   *  off hand stays; a longer one reads a letter, no one-handed group, and the shield or light comes off (the game's accident). */
  dollPath(A){
    const w=this.readied(A);
    return this.figurePath(A, !!w, this.offHandDrop(A));
  },
  /** The readied thing in the weapon slot (a weapon, lockpick or probe), or null. */
  readied(A){ const wid=[...((A && A.equipped)||[])].find(id=>this.slotOf(this.item(id))==='weapon'); return wid? this.item(wid) : null; },
  /** What comes off the off hand for the readied thing (`dollPath`, and the drawn stance in the world, 0x52d5b0, which reads the
   *  same type byte: cs-ghidra/archive/r117_open_rows.md 3): the worn shield and light when it leaves the off hand busy, else null. */
  offHandDrop(A){
    const w=this.readied(A), worn=[...((A && A.equipped)||[])];
    const tool=!!w && (w.t==='LOCK' || w.t==='PROB'), kind=w && w.t==='WEAP'? w.st|0 : -1;
    const free=!w || (tool? String(w.n==null? '' : w.n).length<=24 : w.t!=='WEAP' || [0, 1, 3, 7, 11].includes(kind));
    return free? null : new Set(worn.filter(id=>this.slotOf(this.item(id))==='shield'));
  },
  /** The player standing in the inventory's box, drawn by the Preview's renderer: as tall as the box, half as wide. */
  figure(A){
    const cv=wgEl('canvas', {'data-el':'MenuInventory_CharacterImage', role:'img', 'aria-label':A.name||'', style:'flex:1;min-height:0;display:block'}), path=this.dollPath(A);
    if(path && typeof App==='object' && App.R && App.R.thumbBegin && typeof loadMeshes==='function') this.figureMesh(path);
    cv._draw=()=>this.drawFigure(cv);
    // A click on what the figure wears takes it off (`ui_MenuInventory_clickCharacterImage` 0x5cb740, r63_paper_doll 7).
    cv.addEventListener('click', e=>{ if(this.figureClick(cv, e.clientX, e.clientY)) e.preventDefault(); });
    return cv;
  },
  /** The item worn under a point of the figure's canvas (client coordinates), or null: the engine tags each part the figure
   *  wears with its item (`npc::assemble`, `DrawPart::item`), and the renderer finds the part drawn nearest there
   *  (06_gl.js `thumbPick`, the same framing as `drawFigure`'s). */
  figureItemAt(cv, x, y){
    const f=this._figure; if(!f || f.R!==App.R || !f.R.thumbPick || !cv.getBoundingClientRect) return null;
    const r=cv.getBoundingClientRect(), H=cv.height|0, w=cv.width|0; if(!(r.width>0 && r.height>0 && H>16)) return null;
    const px=(x-r.left)*w/r.width+((H-w)>>1), py=(y-r.top)*H/r.height;
    const part=f.R.thumbPick(f.h, Math.PI/2, H, {el:0}, f.parts, px, py);
    return part && part.item? String(part.item).toLowerCase() : null;
  },
  /** A click on the figure: the worn item there comes off. The game puts it on the cursor too, with its Down sound; here it
   *  goes back into the pack (TODO.md "Inventory figure"). */
  figureClick(cv, x, y){
    const id=this.figureItemAt(cv, x, y), A=this.player(); if(!id || !A || !A.equipped || !A.equipped.has(id)) return false;
    if(!this.unequip(id)) return false;
    this.draw();
    return true;
  },
  async figureMesh(path){
    const R=App.R, F=this._figure;
    if((F && F.path===path && F.R===R) || this._figureAsk===path) return;
    this._figureAsk=path;
    let m=null; try{ [m]=await loadMeshes([path]); }catch(_){}
    if(this._figureAsk!==path) return;
    this._figureAsk='';
    if(App.R!==R || !this.open) return;
    const h=m && !m.err && m.parts && m.parts.length? R.thumbBegin(m.parts) : null; if(!h) return;
    this.dropFigure();
    Object.assign(h, this.figureFrame(m.parts));
    this._figure={h, R, path, parts:m.parts};
    const live=this._el && this._el.querySelector('[data-el="MenuInventory_CharacterImage"]'); if(live && live._draw) live._draw();
  },
  /** What the figure's picture holds ({c, rz, rxy}): all of the parts as they are drawn, in a box half as wide as it is tall. */
  figureFrame(parts){
    const lo=[Infinity, Infinity, Infinity], hi=[-Infinity, -Infinity, -Infinity];
    for(const p of parts) for(let i=0; i<p.pos.length; i++){ const k=i%3, v=p.pos[i]; if(v<lo[k]) lo[k]=v; if(v>hi[k]) hi[k]=v; }
    const side=Math.max(-lo[0], hi[0], 1), rz=Math.max((hi[2]-lo[2])/2, side*2)*0.9;   // 0.9: `thumbDraw` adds 1.14 of air
    return {c:[0, (lo[1]+hi[1])/2, (lo[2]+hi[2])/2], rz, rxy:rz};
  },
  dropFigure(){ const f=this._figure; this._figure=null; if(f && typeof App==='object' && App.R===f.R) f.R.thumbEnd(f.h); },
  /** The figure on its canvas, the last one until a new one is read. */
  drawFigure(cv){
    const f=this._figure, H=Math.min(720, cv.clientHeight|0); if(!f || f.R!==App.R || H<16) return false;
    const w=Math.max(8, H>>1);
    try{
      const p=f.R.thumbDraw(f.h, Math.PI/2, H, {el:0}), g=p && cv.getContext('2d'); if(!g) return false;
      cv.width=w; cv.height=H; cv.style.width=w+'px';
      g.putImageData(new ImageData(new Uint8ClampedArray(p.data.buffer, p.data.byteOffset||0, p.w*p.h*4), p.w, p.h), -((H-w)>>1), 0);
      return true;
    }catch(_){ return false; }
  },
  inventory(style){
    const A=this.player(), W=(k, d)=>this.word(k, d);
    const win=this.win('MenuInventory', this.readied(A), style, {fill:true});
    win.el.setAttribute('aria-label', W('sInventory', 'Inventory'));
    const filters=wgEl('div', {'data-el':'MenuInventory_button_layout', style:'display:flex;gap:2px;flex-wrap:wrap;flex:1'});
    for(const [id, el, k, d] of [['all','MenuInventory_FilterOnOff','sAllTab','All'], ['weapon','MenuInventory_weapon_filter','sWeaponTab','Weapon'],
      ['apparel','MenuInventory_apparel_filter','sApparelTab','Apparel'], ['magic','MenuInventory_magic_filter','sMagicTab','Magic'], ['misc','MenuInventory_misc_filter','sMiscTab','Misc']]){
      const b=wgEl('button', {'data-el':el, 'data-f':id, class:this.filter===id? 'on' : ''}, W(k, d));
      b.onclick=()=>{ this.filter=id; this.draw(); };
      filters.appendChild(b);
    }
    const sort=wgEl('select', {'data-s':'by', style:'margin-left:auto', title:'Order of the items (Game: what is worn, then by kind and name, as the game lists them; the other orders are Wraithguard\'s)'},
      [['game','Game'], ['name','Name'], ['type','Type'], ['weight','Weight'], ['value','Value']].map(([v, t])=>wgEl('option', Object.assign({value:v}, this.sort.by===v? {selected:true} : {}), t)));
    sort.onchange=()=>{ this.sort={by:sort.value, desc:sort.value==='weight' || sort.value==='value'}; this.draw(); };
    filters.appendChild(sort);
    const cells=this.rows(A).map(it=>{
      const c=this.tile('MenuInventory_Thing', it, null, A, ()=>['Ctrl+click drops'+(it.count>1? ' (Shift: all)' : ''), 'Drag it to the world to drop it, to the figure to wear it']);
      this.draggable(c, it, 'pack');
      c.onclick=e=>{
        if(this.justDragged()) return;
        this.hideTip();
        if(e.ctrlKey){ this.drop(it.key, e.shiftKey? it.count : 1, {x:e.clientX, y:e.clientY}); }
        else if(it.equipped) this.unequip(it.id);
        else if(it.slot) this.equip(it.key);
        else if(it.r.t==='REPA' && typeof WgPlaySvc==='object') WgPlaySvc.openRepair(it.key);
        else if(it.r.t==='BOOK' && Boolean(globalThis.WgPlayBooks)) globalThis.WgPlayBooks.use(it.id);
        else if((it.r.t==='ALCH' || it.r.t==='INGR') && typeof WgPlayItems==='object') WgPlayItems.use(it.key);   // drunk or eaten (95_wg_play_items.js)
        else if(it.r.t==='APPA' && typeof WgPlayCraft==='object') WgPlayCraft.alchemy();   // the Alchemy window (95_wg_play_craft.js)
        else if(it.d && it.d.s && typeof WgPlayCraft==='object') WgPlayCraft.enchanting(it.key);   // a filled soul gem: one's own enchanting
        this.draw();
      };
      return c;
    });
    wgSet(win.body,
      wgEl('div', {style:'display:flex;gap:6px;align-items:flex-start;padding:0 4px'}, this.weightBar('MenuInventory_Weightbar', A), filters),
      wgEl('div', {style:'flex:1;min-height:0;display:flex;gap:4px;padding:0 4px 4px'},
        wgEl('div', {class:'gm-box', 'data-el':'MenuInventory_character_box', style:'display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-width:96px;flex:none'}, this.figure(A),
          wgEl('div', {'data-el':'MenuInventory_ArmorRating'}, W('sArmor', 'Armor')+': '+Math.floor(this.armor(A).ar))),
        WgLook.tiles({'data-el':'MenuInventory_scrollpane', 'data-keep':'', style:'flex:1'}, cells)));
    win.el._sized=()=>{ const c=win.el.querySelector('[data-el="MenuInventory_CharacterImage"]'); if(c && c._draw) c._draw(); };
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
  row(label, value, el, lines, head){
    const r=wgEl('div', {class:'wg-row', 'data-el':el||null}, wgEl('span', head? {class:'hd'} : null, label), wgEl('span', null, String(value)));
    if(lines) this.tip(r, lines);
    return r;
  },
  bar(label, cur, max, color, el){
    return wgEl('div', {class:'gm-row', 'data-el':el}, wgEl('span', {class:'gm-hd'}, label), WgLook.bar(cur, max, color, Math.floor(cur)+'/'+Math.floor(max), {class:'wg-wbar v'}));
  },
  stats(style){
    const A=this.player(), W=(k, d)=>this.word(k, d), S=typeof WgScripts==='object'? WgScripts : null;
    const win=this.win('MenuStat', A.name||W('sStats', 'Stats'), style, {fill:true});
    const max=A.max||[0, 0, 0];
    const race=this.rec('races', A.race), sign=this.rec('signs', A.sign), cls=this.classOf(A);
    const box=(...kids)=>wgEl('div', {class:'gm-box', style:'flex:none'}, kids);
    // Three boxes at the left (cs-ghidra/archive/r58_menus.md 3): the bars, who the player is, the attributes.
    const left=wgEl('div', {class:'gm-sb', 'data-el':'MenuStat_left_main', 'data-keep':'', style:'flex:0 0 228px;min-width:0;overflow:hidden auto;display:flex;flex-direction:column;gap:8px;padding:4px'},
      box(this.bar(W('sHealth', 'Health'), +A.hp||0, +max[0]||0, 'health', 'MenuStat_health_layout'),
        this.bar(W('sMagic', 'Magicka'), +A.mp||0, +max[1]||0, 'magic', 'MenuStat_magica_layout'),
        this.bar(W('sFatigue', 'Fatigue'), +A.fp||0, +max[2]||0, 'fatigue', 'MenuStat_fatigue_layout')),
      box(this.row(W('sLevel', 'Level'), A.level||1, 'MenuStat_level_layout', ()=>[W('sLevelProgress', 'Level progress')+': '+((A.levelProgress|0))+'/'+this.gm('iLevelUpTotal', 10)], true),
        this.row(W('sRace', 'Race'), (race && race.n)||A.race||'-', 'MenuStat_race_layout', ()=>race && race.desc? [race.n, race.desc] : null, true),
        this.row(W('sClass', 'Class'), (cls && cls.n)||A.cls||'-', 'MenuStat_class_layout', ()=>cls && cls.desc? [cls.n, cls.desc] : null, true)),
      wgEl('div', {class:'gm-box', 'data-el':'MenuStat_attribute_layout', style:'flex:none'},
        this.ATTR_NAMES.map((n, i)=>this.row(this.attrName(i), Math.floor(this.attr(A, i)), 'MenuStat_attribute_layout_'+(i===1? 'intellegence' : n.toLowerCase())))));
    const list=[];
    const part=(el, head, rows)=>{ if(list.length) list.push(WgLook.divider()); list.push(wgEl('div', {'data-el':el}, wgEl('div', {class:'wg-head'}, head), wgEl('div', {class:'wg-in'}, rows))); };
    const heads={major:['sSkillClassMajor', 'Major Skills', 'MenuStat_major_layout'], minor:['sSkillClassMinor', 'Minor Skills', 'MenuStat_minor_layout'], misc:['sSkillClassMisc', 'Misc Skills', 'MenuStat_misc_layout']};
    for(const [key, ids] of this.skillGroups(A)){
      const [k, d, el]=heads[key];
      part(el, W(k, d), ids.map(i=>this.row(this.skillName(i), Math.floor(this.skill(A, i)), null,
        ()=>{ const r=this.rec('skills', String(i)); return r? [this.skillName(i)+' ('+this.attrName(r.attr)+')', r.desc||''] : null; })));
    }
    const factions=[...((A.factions && A.factions.entries && A.factions.entries())||[])];
    part('MenuStat_faction_layout', W('sFaction', 'Factions'),
      factions.length? factions.map(([id, rank])=>{ const f=this.rec('factions', id); const r=f && f.ranks && f.ranks[rank]; return wgEl('div', null, ((f && f.n)||id)+(r? ', '+r : '')); }) : wgEl('div', null, '-'));
    if(sign) part('MenuStat_birth_layout', W('sBirthSign', 'Birthsign'), this.tip(wgEl('div', null, sign.n), ()=>[sign.n, sign.desc||'']));
    list.push(WgLook.divider(), wgEl('div', {class:'wg-in'}, this.row(W('sReputation', 'Reputation'), A.reputation|0),
      this.row(W('sBounty', 'Bounty'), S && S.bounty? S.bounty() : 0, 'MenuStat_Bounty_layout')));
    wgSet(win.body, wgEl('div', {style:'flex:1;min-height:0;display:flex'}, left,
      wgEl('div', {class:'gm-pane', 'data-el':'MenuStat_scroll_pane', 'data-keep':'', style:'flex:1;margin:4px'}, list)));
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
  /** What one use of an enchanted item costs this character, and the charge it has left (92_wg_combat.js, r60). */
  useCost(A, en){ return typeof WgCombat==='object' && WgCombat.enchCost? Math.trunc(WgCombat.enchCost(A, en)) : en.cost|0; },
  chargeLeft(A, id, en){ return Math.trunc(typeof WgCombat==='object' && WgCombat.chargeOf? WgCombat.chargeOf(A, String(id).toLowerCase(), en) : +en.charge||0); },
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
  /** The magic effects in force on the player, by effect id: what was cast on it, and its abilities'. */
  inForce(A){
    const ids=new Set([...((A && A._mg)||[]), ...((A && A.dots)||[])].map(x=>+x.e).filter(e=>e>=0));
    // Not a blight a storm gave with nothing started (95_wg_play_fight.js `blightStep`): it is in the list with no effect.
    const own=[...((A && A.spells)||[])], F=typeof WgPlayFight==='object' && WgPlayFight.started? WgPlayFight : null;
    for(const k of F? F.started(A, own) : own){ const sp=this.rec('spells', k); if(sp && sp.type>=1 && sp.type<=4) for(const e of sp.fx||[]) ids.add(e[0]); }
    // What is worn with a constant effect is in force too: its enchantment is one of the active magics (0x5e2480).
    for(const id of (A && A.equipped)||[]){ const it=this.item(id), en=it && it.ench && this.rec('ench', it.ench); if(en && en.type===3) for(const e of en.fx||[]) ids.add(e[0]); }
    return [...ids].filter(e=>this.rec('effects', e));
  },
  magic(style){
    const A=this.player(), W=(k, d)=>this.word(k, d), m=this.magicRows(A), R=A.readyMagic;
    // The caption is what is readied, as the game's.
    const ready=R && (R.kind==='item'? this.itemName(R.id) : (this.rec('spells', R.id)||{}).n);
    const win=this.win('MenuMagic', ready||W('sNone', 'None'), style, {fill:true});
    win.el.setAttribute('aria-label', W('sMagicMenu', 'Magic'));
    const on=(kind, id)=>R && R.kind===kind && R.id===id;
    const line=(kind, x, right, lines)=>{
      const el=wgEl('div', {class:'wg-pick wg-row'+(on(kind, x.id)? ' on' : ''), 'data-el':'MenuMagic_'+kind, 'data-id':x.id, role:'button'},
        wgEl('span', null, x.name), wgEl('span', null, right));
      el.onclick=()=>{ this.hideTip(); this.selectMagic(kind, x.id); this.draw(); };
      return this.tip(el, lines);
    };
    const spell=x=>()=>[x.name].concat((x.sp.fx||[]).map(e=>this.effectText(e)));
    const head=(k, d, k2, d2)=>wgEl('div', {class:'wg-head wg-row'}, wgEl('span', null, W(k, d)), k2? wgEl('span', null, W(k2, d2)) : null);
    // One pane, three lists with dividers between them (cs-ghidra/archive/r58_menus.md 3); the abilities after them are ours.
    const out=[head('sTypePower', 'Powers'), m.powers.map(x=>line('spell', x, '', spell(x))), WgLook.divider(),
      head('sTypeSpell', 'Spells', 'sCostChance', 'Cost/Chance'), m.spells.map(x=>line('spell', x, (x.sp.cost|0)+'/'+Math.floor(this.castChance(A, x.id)), spell(x))), WgLook.divider(),
      head('sMagicItem', 'Magic Items', 'sCostCharge', 'Cost/Charge'), m.items.map(x=>line('item', x, x.en.type===0? '' : this.useCost(A, x.en)+'/'+this.chargeLeft(A, x.id, x.en), ()=>this.itemTip(x.id, 1, A)))];
    const abil=[...(A.spells||[])].map(k=>this.rec('spells', k)).filter(sp=>sp && sp.type>=1 && sp.type<=4);
    if(abil.length) out.push(WgLook.divider(), head('sTypeAbility', 'Abilities'), abil.map(sp=>this.tip(wgEl('div', null, sp.n||sp.id), ()=>[sp.n||sp.id].concat((sp.fx||[]).map(e=>this.effectText(e))))));
    const force=this.inForce(A).map(e=>{ const r=this.rec('effects', e), name=W(((this.D && this.D.effectNames)||[])[e]||'', 'Effect '+e), i=this.icon(r.icon, name); i.width=i.height=16; return this.tip(i, ()=>[name]); });
    wgSet(win.body, wgEl('div', {class:'gm-box', 'data-el':'MagicMenu_icons_list', style:'flex:none;margin:4px 4px 0'}, wgEl('div', {class:'wg-fx'}, force)),
      wgEl('div', {class:'gm-pane', 'data-el':'MagicMenu_spells_list', 'data-keep':'', style:'flex:1;margin:4px'}, out));
    return win.el;
  },

  /* ---- dialogs ------------------------------------------------------------------------------ */

  _dlg:[],              // the modal windows up, the last on top: [{name, el}]
  /** A modal window over the game (MessageBox, Container, character creation's menus): the world holds under it. `wins`:
   *  windows made already, in place of the one built here. */
  dialog(name, title, nodes, style, wins){
    this.prepare(); this.undialog(name);
    const win=this.win(name, title, style||'min-width:320px;max-width:min(92vw,760px);max-height:86vh', {fixed:true});
    wgSet(win.body, nodes);
    const back=wgEl('div', {class:'wg-dlg-back', 'data-dlg':name}, wins||win.el);
    this.view().appendChild(back);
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
    this.dialog('MenuMessage', '', [wgEl('div', {'data-el':'MenuMessage_message', style:'text-align:center;white-space:pre-wrap;margin:5px'}, m.text),
      wgEl('div', {'data-el':'MenuMessage_button_layout', style:'display:flex;flex-direction:'+(buttons.length>3? 'column' : 'row')+';flex-wrap:wrap;justify-content:center;align-items:center;gap:8px'}, buttons)],
      'min-width:200px;max-width:min(92vw,428px);max-height:86vh');
  },
  _notes:[],
  /** How long a message stays: its length x fMessageTimePerChar seconds, with no minimum (cs-ghidra/archive/r52_misc.md 11). */
  noteTime(text){ return String(text).length*this.gm('fMessageTimePerChar', 0.1)*1000; },
  /** A message box without buttons: three at once, the oldest giving way (`ui_messagePlayer` 0x5f90c0). False
   *  outside Play or before the records are read. */
  notify(text){
    if(!this.D || !(typeof WgPlay==='object' && WgPlay.on) || !String(text).trim()) return false;
    this.prepare();
    let box=$('#wgNotes');
    if(!box){ box=wgEl('div', {id:'wgNotes'}); document.body.appendChild(box); }
    const el=wgEl('div', {class:'wg-win fix', 'data-el':'MenuNotify'}, String(text));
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
    const k=this.kindAt(o); if(k==='actor') return null;
    // An item lying in the world: its whole tooltip, as in the inventory (cs-ghidra/archive/r70_open_rows.md, H), read off its own
    // copy (a dropped one keeps its wear, charge and soul, `drop`), never the player's copy of the same record.
    if(k==='item'){
      const id=String(o.id).toLowerCase(), S=typeof WgScripts==='object'? WgScripts : null, key=o.refKey||o.key;
      const lay=S && key? (S.placed||[]).find(p=>p.key===key) : null, n=this.refCount(o, lay);
      // The name gets the reference's count for a stack of 2 or more, and a gold pile its amount (0x590d90,
      // cs-ghidra/archive/r74_todo_guesses.md 8.3, H). The amount is the count times the pile's own size (gold_005: 5), as
      // `take` gives it, and shows at 1 too (M, TODO.md "Tooltips").
      const out=this.itemTip(id, n, WgCopies.view(this.player(), id, (lay && lay.data)||null)), [gid, each]=this.stack(id);
      if(gid==='gold_001') out[0]=(this.item(id).n||id)+' ('+(lay && lay.gold>0? lay.gold|0 : n*each)+')';
      return out;
    }
    const name=o && o.id? this.nameOf(o.id, o.name) : '';
    if(!k) return name && this.D && this.D.names && this.D.names[String(o.id).toLowerCase()]? [name] : null;   // an activator: its name, none without one
    const P=typeof WgPlay==='object' && WgPlay.lockOf? WgPlay : null, st=k==='container' && P? P.lockOf(o) : null, out=name? [name] : [];
    const lk=st && P.lockLine? P.lockLine(st) : null; if(lk) out.push(lk);
    if(st && P.isTrapped(o)) out.push(P.word('sTrapped'));
    return out.length? out : null;
  },
  /** Whether the object's script asks OnActivate: then the script decides what activating does. */
  scripted(inst){
    const S=WgScripts, sc=inst && S.parsed && S.parsed.get(String(inst.script).toLowerCase());
    return !!sc && !sc.error && JSON.stringify(sc.body||[]).toLowerCase().includes('"onactivate"');
  },
  /** The Activate key on an object: true when the menus took it. */
  activate(o){
    const S=typeof WgScripts==='object'? WgScripts : null; if(!S || !o || this.holds()) return false;
    const key=o.refKey||o.key;
    // Its script known but not started (73_wg_scripts.js `bindMissed`): started now, so its OnActivate takes this activation.
    if(key && S.inst && !S.inst.has(key) && S.bindMissed) S.bindMissed();
    const inst=S.inst && S.inst.get(key);
    if(inst && this.scripted(inst)){ inst._activate=true; this._asked=Object.assign({}, o, {key}); return true; }
    this.unscripted(S, o, key, inst);
    return this.open_(o);
  },
  /** Why an activated object whose record has a script takes the default action instead, in the Log once each (Static
   *  2026-12-27: the census agent's dialogue opened in place of his script's class menu, and nothing said why). */
  unscripted(S, o, key, inst){
    const id=String(o.id||'').toLowerCase(), name=(inst && inst.script) || (S.objScript && S.objScript.get(id)); if(!name || !S.say) return;
    const sc=S.parsed && S.parsed.get(String(name).toLowerCase()), dead=S.dead && S.dead.get(String(name).toLowerCase());
    const why=!inst? 'its reference is not among the scene\'s scripted ones' : !sc? 'the script has not been read' : sc.error? 'the script did not parse: '+sc.error
      : dead? 'the script stopped: '+dead : 'its script does not ask OnActivate';
    if(why==='its script does not ask OnActivate') return;
    const k=key+'|'+why; this._unSaid=this._unSaid||new Set(); if(this._unSaid.has(k)) return; this._unSaid.add(k);
    S.say(name, 'warn', id+' activated: its script '+name+' is not running ('+why+'), so the default action happens');
  },
  /** The default activation (also a script's `Activate` on itself): the container, the body or the item taken. */
  open_(o){
    const k=this.kindAt(o);
    // A living NPC in a fight, or one that would attack the player on sight: sActorInCombat, neither pockets nor talk
    // (95_wg_play_items.js `inCombat`; cs-ghidra/archive/r73_reading_list.md). One activated while sneaking, or knocked out: its pockets;
    // else it is someone to talk to.
    if(k==='actor'){
      const I=typeof WgPlayItems==='object'? WgPlayItems : null; if(!I) return false;
      if(I.inCombat(I.npcAt(o))){ this.say(I.combatWord()); return true; }
      return !!I.canPick(o) && (I.pickpocket(o), true);
    }
    if(!k) return false;
    if(typeof WgPlay==='object' && WgPlay.isLocked && WgPlay.isLocked(o)){ this.say('Locked'); return true; }
    // A book opens to be read, with Take (95_wg_play_books.js).
    if(k==='item'){ if(!(Boolean(globalThis.WgPlayBooks) && globalThis.WgPlayBooks.activate(o))) this.take(o); }
    else this.container(o);
    return true;
  },
  /** A script's `Activate` on the object the player last activated. */
  scriptActivate(t){
    const o=this._asked; if(!o || !t || t.key!==o.key) return false;
    this._asked=null;
    // Its lock and trap stand before the default action all the same (0x4e9610: the script is asked first, then its
    // `Activate` runs the rest).
    if(typeof WgPlayFight==='object' && WgPlayFight.scriptedLock && WgPlayFight.scriptedLock(o)) return true;
    if(o.door && typeof WgPlay==='object' && WgPlay.leads && WgPlay.leads(o.door)){ WgPlay.goThrough(o.door, o.doorDef); return true; }
    if(o.doorDef && !o.door && typeof WgPlay==='object' && WgPlay.useDoor) return WgPlay.useDoor(o);   // a swinging door
    return this.open_(o) || (typeof WgTalk==='object' && !!WgTalk.activate(o));
  },
  /** A placed reference's stack size: its NAM9 from the cell data (17_cell.js `refs`), else a script's placed copy's, else 1. */
  refCount(o, lay){ const n=(o && o.count) || (lay && lay.count); return n>1? n|0 : 1; },
  /** Gold's piles all count as gold_001. */
  stack(id){ const m=/^gold_(\d+)$/.exec(id); return m? ['gold_001', Math.max(1, +m[1])] : [id, 1]; },
  /** A thing lying in the world into the pack. */
  async take(o){
    const A=this.player(), S=WgScripts, key=o.refKey||o.key; if(!A || !key || S.disabled.has(key)) return false;
    const [id, n]=this.stack(String(o.id).toLowerCase());
    const owner=await this.ownerOf(o);
    if(S.disabled.has(key)) return false;
    S.disabled.add(key); if(S.deleted) S.deleted.add(key); S._dirtyScene=true;
    const lay=(S.placed||[]).find(p=>p.key===key);
    // The whole stack (its NAM9 count, as the tooltip names it: cs-ghidra/archive/r74_todo_guesses.md 8.3).
    const count=lay && lay.gold>0? lay.gold|0 : n*this.refCount(o, lay);
    WgCopies.give(A, id, count, lay && lay.data? [lay.data] : lay? null : await this.placedData(o, id, count));
    const inst=S.inst && S.inst.get(key); if(inst) inst._pcAdded=true;
    if(owner){ this.stole(id, o); this.theft(+this.item(id).v||0, owner); }
    this.encumber(A);
    return true;
  },
  /** A placed item's own data, as its reference carries it (`loadReference` 0x4de380, cs-ghidra/archive/r104_held_actors_dead_saves_placed_items.md
   *  3): INTV its condition (a lockpick's, probe's or repair tool's uses), XCHG its charge, XSOL its soul. One entry for each
   *  copy of the reference (TODO(r104 guess): a stack of several with data gives each copy the same), or null when it has none. */
  async placedData(o, id, count){
    const F=typeof WgPlayFight==='object' && WgPlayFight.refData? WgPlayFight : null; if(!F) return null;
    let d={}; try{ d=(await F.refData(o))||{}; }catch(_){ d={}; }
    const r=this.item(id), out={};
    if(d.uses!=null && isFinite(+d.uses)) out[r.t==='LOCK' || r.t==='PROB' || r.t==='REPA'? 'u' : 'c']=+d.uses;
    if(d.charge!=null && isFinite(+d.charge)) out.q=+d.charge;
    if(d.soul) out.s=String(d.soul).toLowerCase();
    return Object.keys(out).length? new Array(Math.max(1, count|0)).fill(out) : null;
  },
  /** A theft of `value` from `owner` (an NPC's or a faction's id; `victim`: the person whose body or pockets it came from): the
   *  owner's faction goes with the crime (73_wg_scripts.js `commitCrime`, cs-ghidra/archive/r114_todo_guesses.md 1). */
  theft(value, owner, victim){
    const S=WgScripts; if(!(value>0) || !S.commitCrime) return;
    const go=()=>{ if(typeof WgPlayFight==='object') WgPlayFight.everyone(S); S.commitCrime('Theft', {value, owner:owner||'', victim:victim||null}); };
    // An owner NPC whose record the scene has not read yet is read first, for its faction (`withOwner`).
    if(owner && S.withOwner) S.withOwner(owner, go); else go();
  },
  /** A thing taken from `o` marked as stolen from its owner (95_wg_play_fight.js `markStolen`). */
  stole(id, o, name){
    const F=typeof WgPlayFight==='object'? WgPlayFight : null, A=this.player(); if(!F || !F.markStolen) return;
    const d=F._ref && F._ref.get(o.refKey||o.key), mark=(d && F.ownerMark(A, d)) || (name? (this.rec('factions', name)? 'f:' : 'n:')+String(name).toLowerCase() : '');
    F.markStolen(A, id, mark);
  },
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
    // The prison's chest holds what was confiscated into it (95_wg_play_fight.js `confiscate`, by the chest's key); any
    // other `stolen_goods` is a plain container (cs-ghidra/archive/r73_reading_list.md 2.6).
    const P=this.player(), box=String(key||'').toLowerCase(), got=P && P._confiscated && P._confiscated.get(box);
    if(got){ const D=P._confData && P._confData.get(box); for(const [k, n] of got){ if(typeof WgCopies==='object') WgCopies.give(C, k, n, D && D.get(k)); else{ if(!C.items) C.items=new Map(); C.items.set(k, (C.items.get(k)||0)+n); } } P._confiscated.delete(box); if(D) P._confData.delete(box); }
    this._cont={C, name:this.nameOf(o.id, o.name), body, owner, o, worth:0};
    this.drawContainer();
    return true;
  },
  /** Companion Share (the dialogue's service when the speaker's script has `companion` above 0,
   *  cs-ghidra/dialogue_and_journal.md 6; its window cs-ghidra/ui_menus_and_video.md 8.1): the companion's things as a
   *  container, nothing a theft, with the companion's weight bar and the profit (cs-ghidra/archive/r73_reading_list.md, H): it starts
   *  from the companion script's `minimumProfit` local, what you give adds its value and what you take subtracts it, and
   *  it is written back to `minimumProfit` as the share ends; below 0 the game warns. `inst` is the companion's script
   *  instance (its locals), `back` brings the dialogue window back when the share ends. The value moved is the item's
   *  value x the count (gold by count); the profit shows only when the script has `minimumProfit` (r73_reading_list 2.3). */
  async share(t, name, inst, back){
    const S=WgScripts, C=t && S.actorOf(t, true); if(!C) return false;
    await this.load();
    if(!C.items) C.items=new Map();
    const run=inst || (S.inst && t.key!=null && S.inst.get(t.key)) || null, mp=run && run.locals && run.locals.get('minimumprofit');
    this._cont={C, name:name||this.nameOf(t.id||C.id, ''), body:false, owner:'', o:{key:t.key, refKey:t.key, id:t.id}, worth:0, share:true,
      profit:mp? +mp.v||0 : 0, mp:mp||null, back:typeof back==='function'? back : null};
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
    // `pickFrom` (0x4cf870, 0x4d0bd0; r65): down the list as it stands, up to the first entry over the level.
    const all=!!(x.flags&(table==='levi'? 2 : 1)), list=x.list||[];
    let at=-1, n=1, top=0;
    for(let i=0; i<list.length; i++){
      const lv=+list[i][1]||0; if(lv>level) break;
      if(lv>top && (!top || !all)){ at=i; n=1; top=lv; } else n++;
    }
    const got=at<0? null : list[at+Math.floor(rand()*n)];
    return got? this.rollList(table, got[0], level, rand, (depth||0)+1) : null;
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
  move(key, n, take){
    const c=this._cont, A=this.player(); if(!c) return false;
    if(c.pick) return typeof WgPlayItems==='object' && WgPlayItems.move(key, n, take);   // pickpocketing rolls each stack
    const [id, at]=WgCopies.split(key), got=take? WgCopies.take(c.C, id, n, at, true) : WgCopies.take(A, id, n, at), count=got.n; if(!count) return false;
    const [to_id, each]=take? this.stack(id) : [id, 1];
    WgCopies.give(take? A : c.C, to_id, count*each, got.ds);
    // Theft from a container is one crime of the whole worth, seen or not as the menu closes (`game_checkForTheftWitnesses`
    // 0x5b7c50); each thing is marked at once.
    if(take && c.owner){ this.stole(to_id, c.o||{}, c.owner); c.worth=(c.worth||0)+(+this.item(id).v||0)*count; }
    // Giving adds, taking subtracts, the item's value x the count (cs-ghidra/archive/r73_reading_list.md 2.3).
    if(c.share) c.profit+=(take? -1 : 1)*(+this.item(id).v||0)*count;
    this.applyGear(A);
    return true;
  },
  drawContainer(){
    const c=this._cont; if(!c) return;
    const A=this.player(), W=(k, d)=>this.word(k, d);
    // Pickpocketing: what the victim wears is not offered (95_wg_play_items.js `worn`).
    const worn=c.pick && typeof WgPlayItems==='object'? WgPlayItems.worn(c.C) : null;
    const pane=(items, take, el)=>WgLook.tiles({'data-el':el, 'data-keep':'', style:'flex:1;min-height:102px'},
      this.rows(take? {items, of:c.C} : A, 'all', {by:'game'}).filter(it=>!it.r.unknown && !(take && worn && worn.has(it.id) && (it.r.t!=='CLOT' || (it.count-=1)<1))).map(it=>{   // an id the load order's records lack is left out
        const cell=this.tile('MenuContents_Thing', it, {'data-take':take? '1' : '0'}, A);
        this.draggable(cell, it, take? 'cont' : 'pack');
        // A stack asks how many; Shift takes it all and Ctrl one (0x5b4bd0, 0x5b4d70, 0x5cb530).
        cell.onclick=e=>{
          if(this.justDragged()) return; this.hideTip();
          const go=n=>{ if(!(n>0) || this._cont!==c) return; this.move(it.key, n, take); if(this._cont) this.drawContainer(); };
          if(e.shiftKey || it.count<=1) go(it.count); else if(e.ctrlKey) go(1); else this.askCount(it).then(go);
        };
        return cell;
      }));
    const all=wgEl('button', {'data-el':'MenuContents_takeallbutton'}, W('sTakeAll', 'Take All'));
    all.onclick=()=>{ c.all=true; for(const [id, n] of [...c.C.items]) if(!this.item(id).unknown) this.move(id, Math.abs(n), true); this.closeContainer(); };
    // A body's own button takes everything first, whether or not the body can go (`ui_MenuContents_disposeCorpse` 0x5b7b60).
    const P=typeof WgPlaySpawn==='object'? WgPlaySpawn : null, rid=c.body && P && c.C.dead? wgEl('button', {'data-el':'MenuContents_removebutton', style:'margin-right:auto'}, W('sDisposeofCorpse', 'Dispose of Corpse')) : null;
    if(rid) rid.onclick=()=>{ all.onclick(); if(!P.dispose(c.C) && typeof WgPlay==='object') WgPlay.say(W('sDisposeCorpseFail', 'This body stays where it is.')); };
    const close=wgEl('button', {'data-el':'MenuContents_closebutton'}, W('sClose', 'Close'));
    close.onclick=()=>this.closeContainer();
    // The pack at the left, the container at the right, as the game opens its inventory beside it (cs-ghidra/archive/r58_menus.md 4).
    const size='width:min(46vw,420px);height:min(70vh,320px)';
    const mine=this.win('MenuInventory', this.readied(A), size, {fill:true}), its=this.win('MenuContents', c.name, size, {fill:true});
    wgSet(mine.body, wgEl('div', {class:'gm-row', style:'padding:0 4px'}, this.weightBar('MenuContents_EncumbranceBar', A), wgEl('span', null, W('sArmor', 'Armor')+': '+Math.floor(this.armor(A).ar))),
      pane(A.items, false, 'MenuInventory_scrollpane'));
    const share=c.share? wgEl('div', {class:'gm-row', style:'padding:0 4px'}, this.weightBar('MenuContents_CompanionEncumbrance', c.C),
      c.mp? wgEl('span', {'data-el':'MenuContents_Profit'}, W('sProfitValue', 'Profit')+': '+Math.round(c.profit||0)) : null) : null;   // the profit shows only when the script has `minimumProfit` (r73_reading_list 2.3)
    wgSet(its.body, c.owner? wgEl('div', {style:'color:var(--gm-negative)'}, W('sOwned', 'Owned')) : null, share, pane(c.C.items, true, 'MenuContents_scrollpane'),
      wgEl('div', {class:'gm-end'}, rid, all, close));
    const was=this._dlg.find(x=>x.name==='MenuContents'), at=was? [...was.el.querySelectorAll('[data-keep]')].map(p=>p.scrollLeft) : [];
    const d=this.dialog('MenuContents', '', null, '', [mine.el, its.el]);
    [...d.el.querySelectorAll('[data-keep]')].forEach((p, i)=>{ p.scrollLeft=at[i]||0; });
  },
  /* ---- drag and drop: an item picked up follows the pointer and goes where it is let go (PLAY_PLAN.md P4) ---- */

  _drag:null,           // the item being dragged: {it, from: 'pack' | 'cont', ghost}
  _dragEnd:-Infinity,   // when the last drag ended: the click after it is not a click
  justDragged(){ return performance.now()-this._dragEnd<300; },
  /** A tile made draggable: a press that moves 6 px picks `it` up (`from` the player's pack or the open container); let go
   *  over the other pane, the figure or the world, it goes there (`letGo`). A press that does not move stays a click.
   *  `drop(el, shift)`: another window's own rule for where it is let go (the barter window's panes), in place of `letGo`. */
  draggable(c, it, from, drop){
    c.addEventListener('pointerdown', e=>{
      if(e.button!==0 || e.ctrlKey) return;
      const x0=e.clientX, y0=e.clientY;
      const move=ev=>{
        if(!this._drag){ if(Math.hypot(ev.clientX-x0, ev.clientY-y0)<6) return; this.pickUp(it, from, c); }
        const g=this._drag && this._drag.ghost; if(g){ g.style.left=(ev.clientX-16)+'px'; g.style.top=(ev.clientY-16)+'px'; }
      };
      const up=ev=>{
        window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true);
        if(!this._drag) return;
        const under=document.elementFromPoint? document.elementFromPoint(ev.clientX, ev.clientY) : null;
        if(drop){ const d=this._drag; this._drag=null; this._dragEnd=performance.now(); if(d && d.ghost) d.ghost.remove(); drop(under, ev.shiftKey); return; }
        this.letGo(this.targetOf(under), ev.shiftKey, ev.ctrlKey, {x:ev.clientX, y:ev.clientY});
      };
      window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true);
    });
  },
  pickUp(it, from, tile){
    this.hideTip();
    const im=tile && tile.querySelector('img'), ghost=wgEl('img', {class:'mi', alt:'', width:32, height:32, draggable:'false', src:(im && im.src)||'',
      style:'position:fixed;z-index:400;pointer-events:none;opacity:.85'});
    document.body.appendChild(ghost);
    this._drag={it, from, ghost};
    return this._drag;
  },
  /** Where an element under the pointer lies: 'cont' the container's pane, 'pack' the player's, 'figure' the inventory's
   *  figure, 'world' outside every window (the view, or a window's dimmed backdrop), null another window. */
  targetOf(el){
    if(!el || !el.closest) return 'world';
    if(el.closest('[data-el=MenuContents_scrollpane]')) return 'cont';
    if(el.closest('[data-el=MenuInventory_character_box]')) return 'figure';
    if(el.closest('[data-el=MenuInventory_scrollpane]')) return 'pack';
    return el.closest('.wg-win')? null : 'world';
  },
  /** The dragged item let go over `to` (`targetOf`): to the world it drops, into the container it goes in, out of it
   *  into the pack, onto the figure it is worn (or used, as a click would). A stack asks how many first (`askCount`),
   *  unless Shift is held, which moves it all, or Ctrl, which moves one. Nothing happens over another window, or dropped where it came from.
   *  `at`: where the pointer was let go ({x, y}), under which a drop to the world lands (`drop`). */
  async letGo(to, all, one, at){
    const d=this._drag; this._drag=null; this._dragEnd=performance.now();
    if(d && d.ghost) d.ghost.remove();
    if(!d || !to) return false;
    const it=d.it, c=this._cont;
    let act=null;
    if(d.from==='pack'){
      if(to==='world' && !(c && c.pick)){ act=n=>this.drop(it.key, n, at); }
      else if(to==='cont' && c){ act=n=>this.move(it.key, n, false); }
      else if(to==='figure'){
        // Worn, or used, one at a time: no count is asked.
        if(it.equipped) return false;
        if(it.slot) this.equip(it.key);
        else if((it.r.t==='ALCH' || it.r.t==='INGR') && typeof WgPlayItems==='object') WgPlayItems.use(it.key);
        else if(it.r.t==='BOOK' && Boolean(globalThis.WgPlayBooks)) globalThis.WgPlayBooks.use(it.id);
        else return false;
        this.redrawItems(); return true;
      }
    }else if(d.from==='cont' && c && (to==='pack' || to==='figure')){ act=n=>this.move(it.key, n, true); }
    else if(d.from==='cont' && c && !c.pick && to==='world'){
      // Out of a container straight to the ground: taken (a theft, if it is owned, as any take) and dropped under the pointer.
      // As the game's: what is picked up is the player's from then on, then the world takes it (0x5b4d70, 0x58f810).
      act=n=>{ const before=this.player().items.get(this.stack(WgCopies.split(it.key)[0])[0])|0; if(!this.move(it.key, n, true)) return false;
        const [id]=this.stack(WgCopies.split(it.key)[0]), got=(this.player().items.get(id)|0)-before; return got>0? this.drop(id, got, at) : false; };
    }
    if(!act) return false;
    const n=it.count>1 && !all? (one? 1 : await this.askCount(it)) : it.count;
    if(!(n>0)) return false;
    const ok=act(n);
    this.redrawItems();
    return ok;
  },
  redrawItems(){ if(this._cont) this.drawContainer(); this.draw(); },
  /** The game's quantity window (MenuQuantity, 0x602d70, 0x603170): the heading, the thing's name with the count beside it,
   *  a slider that starts at the whole stack, Cancel and OK. Enter and the space bar are OK (0x6037c0, 0x603910). The count
   *  chosen, or 0. `head`: a trade's own heading. */
  askCount(it, head){
    return new Promise(done=>{
      const max=Math.max(1, it.count|0), W=(k, d)=>this.word(k, d), name=/^gold_\d+$/i.test(it.id||'')? W('sGold', 'Gold') : it.name;
      const num=wgEl('span', {'data-el':'MenuQuantity_amount'}, String(max));
      const range=wgEl('input', {type:'range', min:1, max, step:1, value:max, 'data-el':'MenuQuantity_scrollbar', 'aria-label':name, style:'width:100%;margin:3px 0'});
      const end=n=>{ this.undialog('MenuQuantity'); done(n); };
      range.oninput=()=>{ num.textContent=range.value; };
      const ok=wgEl('button', {'data-el':'MenuQuantity_buttonok'}, W('sOK', 'OK')), no=wgEl('button', {'data-el':'MenuQuantity_buttoncancel'}, W('sCancel', 'Cancel'));
      ok.onclick=()=>end(Math.max(1, Math.min(max, +range.value||1)));
      no.onclick=()=>end(0);
      // Esc as Cancel is Play's own: the game's does nothing here (0x603244).
      range.onkeydown=e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); e.stopPropagation(); ok.onclick(); } else if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); end(0); } };
      const dlg=this.dialog('MenuQuantity', '', [wgEl('div', {style:'text-align:center;margin:3px'}, head||W('sPickUp', 'Pick up')),
        wgEl('div', {style:'display:flex;gap:20px;margin:3px;padding:0 10px'}, wgEl('span', null, name), num), range, wgEl('div', {style:'display:flex;justify-content:center;gap:10px'}, no, ok)], 'min-width:300px');
      dlg.el._done=end;
      setTimeout(()=>{ try{ range.focus(); }catch(_){} }, 0);
    });
  },
  /** `force`: shut with no question (Play ending, a Lua close). A companion's share below 0 first asks (`shareWarn`). */
  closeContainer(force){
    const c=this._cont;
    // Guess (TODO.md "Companion Share"): with no `minimumProfit` there is nothing to write back and no warning.
    if(c && c.share && c.mp && !force && (c.profit||0)<0 && !c.warned) return this.shareWarn(c);
    this._cont=null; this.undialog('MenuContents');
    if(c && c.share){ this.undialog('MenuCompanionWarning'); this.shareEnd(c); return; }
    if(c && c.pick){ if(typeof WgPlayItems==='object') WgPlayItems.close(c); return; }   // pickpocketing: one more roll
    if(c && c.worth>0) this.theft(c.worth, c.owner);
  },
  /** The share ends: the profit written back to the companion's `minimumProfit` (cs-ghidra/archive/r73_reading_list.md 2.3),
   *  the dialogue window back, or, left below 0 by the warning's first answer, the talk ended. */
  shareEnd(c){
    if(c.mp) c.mp.v=typeof WgScripts==='object' && WgScripts.fit? WgScripts.fit(c.mp.kind, c.profit||0) : c.profit||0;
    // Left below 0 by the warning's first answer: the talk ends too (r73_reading_list 2.3); else the dialogue comes back.
    if(c.warned && typeof WgTalk==='object' && WgTalk.open){ WgTalk.close(); return; }
    if(c.back) c.back();
  },
  /** The game's warning when the share is closed below 0 (cs-ghidra/archive/r73_reading_list.md 2.3, H): sCompanionWarningMessage;
   *  the first answer writes the profit back, closes and ends the talk, the second stays in the share. */
  shareWarn(c){
    const W=(k, d)=>this.word(k, d);
    const one=wgEl('button', {'data-el':'MenuMessage_button', 'data-b':0}, W('sCompanionWarningButtonOne', 'Let the mercenary quit.'));
    const two=wgEl('button', {'data-el':'MenuMessage_button', 'data-b':1}, W('sCompanionWarningButtonTwo', 'Return to Companion Share display.'));
    one.onclick=()=>{ this.undialog('MenuCompanionWarning'); if(this._cont===c){ c.warned=true; this.closeContainer(); } };
    two.onclick=()=>this.undialog('MenuCompanionWarning');
    this.dialog('MenuCompanionWarning', '', [wgEl('div', {'data-el':'MenuMessage_message', style:'text-align:center;white-space:pre-wrap;margin:5px'},
      W('sCompanionWarningMessage', 'Your companion\'s profit is below 0.')),
      wgEl('div', {'data-el':'MenuMessage_button_layout', style:'display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px'}, [one, two])],
      'min-width:200px;max-width:min(92vw,428px);max-height:86vh');
    return false;
  },

  /* ---- the map -------------------------------------------------------------------------------- */

  /** 95_wg_play_map.js. */
  map(style){ return typeof WgPlayMap==='object'? WgPlayMap.window(style) : this.win('MenuMap', '', style).el; },

  /* ---- Menu Mode --------------------------------------------------------------------------- */

  /** Whether a window of Play's is up, so that the world holds still and the body stands. */
  holds(){ return this.open || this._dlg.length>0 || !!(typeof WgPlayOptions==='object' && WgPlayOptions.holds()) || !!(typeof WgChargen==='object' && WgChargen.menu && !(typeof WgPlay==='object' && WgPlay._left)); },
  /** What keeps Menu Mode from opening or shutting now: a video playing, the death panel, a message box with buttons (a
   *  script's or the dialogue's), the console, Options. The game takes one menu's input at a time (duet_plans/REVIEW.md 17); a
   *  string says which, '' for none. */
  /** Whether something stands over Menu Mode and takes the keys: a modal dialog (MessageBox, Container, rest, quick keys)
   *  or a video, or a dialogue a script forced while a menu was up. */
  over(){ return this._dlg.length>0 || (this.open && typeof WgTalk==='object' && !!WgTalk.open) || !!(typeof WgVideo==='object' && WgVideo._cur); },
  /** Whether a container that is no companion's is on top: Esc and the menu button pass it, the others hold them back
   *  (`ui_MenuContents_onUnfocus` 0x5b6fe0). */
  plainContainer(){ const top=this._dlg[this._dlg.length-1]; return !!top && top.name==='MenuContents' && !(this._cont && this._cont.share); },
  /** The menu button: Menu Mode shut or opened, and an open container shut with it (`ui_toggleInventory` 0x594c10). */
  button(){
    if(this.plainContainer()){ this.closeContainer(); if(this.open) this.close(); else if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook(); return; }
    this.toggle();
  },
  /** A Lua mod's own window open over the game's (95_wg_play_lua.js `virtual`): its Esc comes first. */
  modOver(){ const L=typeof WgPlayLua==='object'? WgPlayLua : null; return !!(L && L.virtual && L.virtual.length && (!L.running || L.running())); },
  blocked(){
    if(typeof WgVideo==='object' && WgVideo._cur) return 'video';
    const seen=id=>{ const el=document.getElementById(id); return !!el && !el.hidden && el.style.display!=='none'; };
    if((typeof WgPlayFight==='object' && WgPlayFight._panel) || seen('wgPlayDead')) return 'death';
    if(this._msg || this._dlg.some(x=>x.name==='MenuMessage') || seen('wgTalkMsg')) return 'message';
    if(typeof WgPlayOptions==='object' && WgPlayOptions._con) return 'console';
    if(typeof WgPlayOptions==='object' && WgPlayOptions.shown()) return 'options';
    if(typeof WgPlayOptions==='object' && WgPlayOptions.mainShown && (WgPlayOptions.mainShown() || WgPlayOptions.askShown())) return 'main';
    return '';
  },
  /** Menu Mode's windows: the builder (and its allowed flag) and where each first stands, as fractions of the view
   *  [left, top, width, height]: the Preview's own arrangement, unless Morrowind.ini's [MenuStates] has the player's
   *  (cs-ghidra/archive/r58_menus.md 2). Moved by the title and sized by any edge, as the game's; a double click on the title puts it back.
   *  The places are kept in the browser: the INI is only read. */
  WINDOWS:[['stats', [0.01, 0.01, 0.34, 0.52]], ['map', [0.36, 0.01, 0.31, 0.52]], ['inventory', [0.01, 0.55, 0.66, 0.44]], ['magic', [0.68, 0.01, 0.31, 0.98]]],
  MIN:[0.16, 0.18],     // no window smaller than this (width, height)
  STATES:{stats:'menustat', map:'menumap', inventory:'menuinventory', magic:'menumagic', talk:'menudialog'},
  /** [MenuStates] of a Morrowind.ini: {menu (lower case): {home, moved, docked, hidden}}, each place [left, top, width, height] in
   *  fractions of the screen. The file holds the size, then the share of the room it leaves; the three numbers at the end are
   *  home (1 uses the first place), docked (0: pinned, never hidden) and hidden (`ui_saveMenuPosition` 0x596fa0,
   *  `ui_loadMenuPosition` 0x5972c0). A line of another version is not read. */
  parseStates(text){
    const out={}; let sec='';
    for(const raw of String(text||'').split(/\r?\n/)){
      const l=raw.trim(), h=/^\[(.+)\]$/.exec(l); if(h){ sec=h[1].toLowerCase(); continue; }
      const eq=l.indexOf('='); if(sec!=='menustates' || eq<0) continue;
      const v=l.slice(eq+1).trim().split(/\s+/).map(Number);
      if(v.length<12 || !v.every(Number.isFinite) || Math.abs(v[0]-1.7)>0.001) continue;
      const at=([w, h, x, y])=>w>0 && h>0 && w<=1 && h<=1? [x*(1-w), y*(1-h), w, h] : null;
      const home=at(v.slice(1, 5)), moved=at(v.slice(5, 9));
      out[l.slice(0, eq).trim().toLowerCase()]={home, moved, place:v[9]? home : moved, docked:v[10]!==0, hidden:v[10]!==0 && !!v[11]};
    }
    return out;
  },
  /** The INI's places read once, before the windows first open. */
  async readStates(){
    if(this._states) return this._states;
    this._states={};
    try{ const b=await VFS.read('Morrowind.ini'); if(b) this._states=this.parseStates(new TextDecoder('latin1').decode(b)); }catch(_){}
    return this._states;
  },
  /** Whether the INI's places leave each of the four windows in sight: no two of them share over a quarter of the smaller.
   *  Morrowind's own first places lie on top of each other, and a player who never moved them has those. */
  statesApart(){
    const at=this.WINDOWS.map(([k])=>(this._states||{})[this.STATES[k]]).map(s=>s && s.place? this.fitRect(s.place) : null).filter(Boolean);
    const over=(a, b, i)=>Math.max(0, Math.min(a[i]+a[i+2], b[i]+b[i+2])-Math.max(a[i], b[i]));
    return at.every((a, i)=>at.slice(i+1).every(b=>over(a, b, 0)*over(a, b, 1)<=0.25*Math.min(a[2]*a[3], b[2]*b[3])));
  },
  /** Where a window first stands: the game's own saved place, else ours (Menu Mode's four: ours too when the saved ones hide
   *  each other). */
  firstAt(key, first){
    const s=this._states && this._states[this.STATES[key]]; if(!s || !s.place) return first;
    return this.WINDOWS.some(([k])=>k===key) && !this.statesApart()? first : this.fitRect(s.place);
  },
  rects(){
    if(!this._rects){
      this._rects={};
      try{ const saved=JSON.parse(localStorage.getItem('wgPlayWindows2')||'{}'); for(const [k, r] of Object.entries(saved||{})) if(Array.isArray(r) && r.length===4 && r.every(Number.isFinite)) this._rects[k]=this.fitRect(r); }catch(_){}
    }
    return this._rects;
  },
  // `wgPlayWindows2`: shares of the view (the first `wgPlayWindows` held shares of the whole window).
  keepRects(){ try{ localStorage.setItem('wgPlayWindows2', JSON.stringify(this.rects())); }catch(_){} },
  /** A rectangle kept on the screen and no smaller than the least. */
  fitRect(r){
    const w=Math.max(this.MIN[0], Math.min(1, r[2])), h=Math.max(this.MIN[1], Math.min(1, r[3]));
    return [Math.max(0, Math.min(1-w, r[0])), Math.max(0, Math.min(1-h, r[1])), w, h];
  },
  place(el, r){ const pc=v=>(Math.round(v*10000)/100)+'%'; el.style.left=pc(r[0]); el.style.top=pc(r[1]); el.style.width=pc(r[2]); el.style.height=pc(r[3]); },
  /** The edges that size a window: [sides, CSS]; the corner first. */
  EDGES:[['rb', 'right:0;bottom:0;width:14px;height:14px;cursor:nwse-resize'], ['l', 'left:0;top:14px;bottom:14px;width:5px;cursor:ew-resize'],
    ['r', 'right:0;top:14px;bottom:14px;width:5px;cursor:ew-resize'], ['t', 'left:14px;right:14px;top:0;height:4px;cursor:ns-resize'],
    ['b', 'left:14px;right:14px;bottom:0;height:5px;cursor:ns-resize'], ['lt', 'left:0;top:0;width:14px;height:6px;cursor:nwse-resize'],
    ['rt', 'right:0;top:0;width:14px;height:6px;cursor:nesw-resize'], ['lb', 'left:0;bottom:0;width:14px;height:14px;cursor:nesw-resize']],
  _front:[],            // the windows clicked last, the topmost at the end
  toFront(key, el){ this._front=this._front.filter(k=>k!==key).concat(key); el.style.zIndex=String(this._front.length+1); for(const w of el.parentNode? el.parentNode.children : []) if(w!==el && w.dataset.win) w.style.zIndex=String(this._front.indexOf(w.dataset.win)+1); },
  /** A window placed: its title is the handle that moves it, its edges size it, a click brings it to the front. `box` is
   *  what it moves in (Menu Mode's root unless given). */
  movable(key, el, first, box){
    first=this.firstAt(key, first);
    el.dataset.win=key;
    this.place(el, this.rects()[key]||first);
    el.style.zIndex=String(this._front.indexOf(key)+1);
    const live=()=>{ const root=box||this._el; return [...root.children].find(w=>w.dataset && w.dataset.win===key) || el; };
    const drag=(e, sides)=>{
      if(e.button) return;
      e.preventDefault();
      const root=box||this._el, W=root.clientWidth||window.innerWidth, H=root.clientHeight||window.innerHeight;
      const from=(this.rects()[key]||first).slice(), x=e.clientX, y=e.clientY;
      const move=m=>{
        const dx=(m.clientX-x)/W, dy=(m.clientY-y)/H; let [l, t, w, h]=from;
        if(!sides){ l+=dx; t+=dy; }
        if(sides.includes('r')) w=Math.min(w+dx, 1-l);
        if(sides.includes('b')) h=Math.min(h+dy, 1-t);
        if(sides.includes('l')){ const d=Math.max(-l, Math.min(w-this.MIN[0], dx)); l+=d; w-=d; }
        if(sides.includes('t')){ const d=Math.max(-t, Math.min(h-this.MIN[1], dy)); t+=d; h-=d; }
        const r=this.fitRect([l, t, w, h]); this.rects()[key]=r;
        const on=live(); this.place(on, r); if(on._sized) on._sized();
      };
      const up=()=>{ window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); this.keepRects(); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
    for(const [sides, css] of this.EDGES){
      const g=wgEl('div', {class:'wg-grip', 'data-grip':key, 'data-sides':sides, style:css});
      g.addEventListener('pointerdown', e=>drag(e, sides));
      el.appendChild(g);
    }
    el.addEventListener('pointerdown', ()=>this.toFront(key, el), true);
    const title=el.querySelector('.mt');
    title.dataset.move='1';
    // The pin: the window stays up outside Menu Mode.
    if(!box && this.WINDOWS.some(([w])=>w===key)){
      const on=this.pinned().has(key), b=wgEl('button', {class:'wg-pin'+(on? ' on' : ''), 'data-pin':key, title:on? 'Pinned: stays up outside Menu Mode' : 'Pin: keep it up outside Menu Mode', 'aria-pressed':on? 'true' : 'false'}, on? 'Pinned' : 'Pin');
      b.addEventListener('pointerdown', e=>e.stopPropagation());
      b.onclick=e=>{ e.stopPropagation(); this.pin(key); this.draw(); };
      el.style.position=el.style.position||'absolute';
      el.appendChild(b);
    }
    title.addEventListener('pointerdown', e=>drag(e, ''));
    title.addEventListener('dblclick', ()=>{ delete this.rects()[key]; this.keepRects(); this.place(live(), first); const on=live(); if(on._sized) on._sized(); });
    return el;
  },
  async show(){
    if(this.open) return true;
    if(this.blocked()) return false;
    if(typeof WgTalk==='object' && WgTalk.open) return false;
    if(typeof WgChargen==='object' && WgChargen.menu) return false;
    // Not over a load screen: the game keeps Menu Mode shut until the world is drawn.
    const loading=()=>typeof WgPlay==='object' && WgPlay.loadingScreen && WgPlay.loadingScreen();
    if(loading()) return false;
    if(!await this.load()){ this.say('The menus need the load order\'s records, and none could be read.'); return false; }
    if(!this.WINDOWS.some(([k])=>this.allowed[k])) return false;
    this.prepare();
    await this.readStates();
    if(this.open) return true;       // asked for twice while the records were read
    if(loading() || this.blocked()) return false;      // a load, a video or a message began while they were read
    this.open=true; this._seenAt=Infinity;
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    this.draw();
    // The moment the windows are on the screen: one frame begun after this one was drawn.
    const seen=()=>{ this._seenAt=performance.now(); };
    if(typeof requestAnimationFrame==='function') requestAnimationFrame(()=>requestAnimationFrame(seen)); else seen();
    return true;
  },
  /* ---- pinned windows ([MenuStates]' docked 0, cs-ghidra/archive/r58_menus.md 2): shown outside Menu Mode too ---- */

  /** The windows pinned (by key: 'stats', 'map', 'inventory', 'magic'), kept in the browser. Until one is pinned or let go
   *  in Play they are the ones Morrowind.ini has undocked ([MenuStates], docked 0). */
  pinned(){
    if(!this._pins){
      let l=null; try{ l=JSON.parse(localStorage.getItem('wgPlayPinned')||'null'); }catch(_){}
      if(!Array.isArray(l)) return new Set(this.WINDOWS.map(([k])=>k).filter(k=>{ const s=(this._states||{})[this.STATES[k]]; return !!s && !s.docked; }));
      this._pins=new Set(l.filter(k=>this.WINDOWS.some(([w])=>w===k)));
    }
    return this._pins;
  },
  /** A window pinned or let go; true when it is now pinned. */
  pin(key, on){
    const s=this._pins=new Set(this.pinned()); if(on==null) on=!s.has(key);
    if(on) s.add(key); else s.delete(key);
    try{ localStorage.setItem('wgPlayPinned', JSON.stringify([...s])); }catch(_){}
    if(!this.open) this.draw();
    return on;
  },
  /** Outside Menu Mode the pinned windows are drawn again once a second (Play's tick), as what they show changes. */
  pinTick(){
    if(this.open || !(typeof WgPlay==='object' && WgPlay.on && WgPlay.session && WgPlay.session.started)) return;
    if(!this._states) this.readStates();
    if(!this.pinned().size) return;
    const now=performance.now(); if(now-(this._pinAt||0)<1000) return;
    this._pinAt=now; this.draw();
  },
  close(){
    this.open=false; this.hideTip(); this._figureAsk=''; this.dropFigure();
    if(this._el) this._el.hidden=true;
    // The pinned ones stay up, and take no clicks until Menu Mode is back (Play's choice; the game's are the same windows).
    if(this.pinned().size && !this._ending) this.draw();
    if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook();
    if(typeof WgPlaySvc==='object' && WgPlaySvc.toolId) WgPlaySvc.hide();
  },
  _seenAt:0,
  /** Whether a press (its event) came before the windows it would shut could be seen, with a moment to see them: a second click
   *  made because nothing had happened yet. It opened them already, and shuts nothing. */
  tooSoon(e){ return this.open && !!e && e.timeStamp<this._seenAt+250; },
  toggle(){ if(this.blocked()) return Promise.resolve(this.open); if(this.open){ this.close(); return Promise.resolve(false); } return this.show(); },
  draw(){
    const pins=this.open? null : this.pinned();
    if(!this.open && (!pins.size || this._ending || !(typeof WgPlay==='object' && WgPlay.on) || this.blocked() || (typeof WgTalk==='object' && WgTalk.open))){ if(!this.open && this._el) this._el.hidden=true; return; }
    let root=this._el;
    if(!root){ root=this._el=wgEl('div', {id:'wgMenus'}); this.view().appendChild(root); }
    root.hidden=false;
    root.classList.toggle('pin-only', !this.open);
    // Each pane's scroll kept over a redraw.
    const panes=()=>[...root.querySelectorAll('.wg-win')].flatMap(w=>[...w.querySelectorAll('.body, [data-keep]')].map((p, i)=>[w.dataset.el+' '+i, p]));
    const at=new Map(panes().map(([k, p])=>[k, [p.scrollLeft, p.scrollTop]]));
    // A window a Lua mod draws itself is left to it (95_wg_play_lua.js).
    const wins=this.WINDOWS.filter(([k])=>this.allowed[k] && (!pins || pins.has(k)) && !(typeof WgPlayLua==='object' && WgPlayLua.covers(k))).map(([k, first])=>this.movable(k, this[k](), first));
    wgSet(root, wins);
    for(const [k, p] of panes()){ const t=at.get(k); if(t){ p.scrollLeft=t[0]; p.scrollTop=t[1]; } }
    for(const w of wins) if(w._sized) w._sized();
  },

  /* ---- hooks from Play ----------------------------------------------------------------------- */

  /** Play entered: the records read ahead, the Menu Mode button listened for. */
  begin(){
    this.end();
    this.load().then(()=>this.encumber());
    if(typeof WgLook==='object') WgLook.prepare();   // the look read ahead, so the first window opens dressed
    const button=()=>{ const m=(typeof WgPlay==='object' && WgPlay.mouseOf)? WgPlay.mouseOf('menu') : 1; return m<0? -1 : [0, 2, 1][m]!=null? [0, 2, 1][m] : m; };
    this._md=e=>{
      // Pressed while another button is down, it comes as a pointermove that names it.
      const b=button();
      if(!WgPlay.on || b<0 || e.button!==b || !(e.buttons&[1, 4, 2][b])) return;
      const inUi=e.target && e.target.closest && e.target.closest('#wgPlayCard, #wgTalk, .wg-dlg-back, header, #toolbar');
      if((inUi && !this.plainContainer()) || (this.over() && !this.plainContainer())) return;
      e.preventDefault(); e.stopPropagation();
      if(!this.tooSoon(e)) this.button();
    };
    this._cm=e=>{ if(typeof WgPlay==='object' && WgPlay.on && WgPlay.session && WgPlay.session.started) e.preventDefault(); };
    this._key=e=>{
      const t=e.target; if(t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA')) return;
      // One key, one window: what stands over Menu Mode takes it (a book or the journal before this listener, a dialog, a
      // mod's own window or a video after it). Esc is not the windows': it opens the main menu over them, which stand
      // hidden until it shuts (`ui_handleEscapeKey` 0x597f20; 95_wg_play_options.js `begin`).
      if(e.defaultPrevented || (this.over() && !this.plainContainer())) return;
      const code=(typeof WgPlay==='object' && WgPlay.codeOf)? WgPlay.codeOf('menu') : null;
      if(code && e.code===code && !e.repeat){ e.preventDefault(); if(!this.tooSoon(e)) this.button(); }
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
    this._ending=true;
    try{ this.close(); }finally{ this._ending=false; }
    if(typeof WgPlayRest==='object') WgPlayRest.end();
    if(this._cont) this.closeContainer(true);   // what was taken is still filed
    this._msg=null; this.undialog();
    while(this._notes.length) this._notes.shift().remove();
  },
  /** Another install or load order: the records are read again. */
  forget(){ this.D=null; this._states=null; this._refs=null; this._art.clear(); if(typeof WgLook==='object') WgLook.forget(); if(Boolean(globalThis.WgPlayBooks)) globalThis.WgPlayBooks.reread(); },
};
