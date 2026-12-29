/* =====================================================================================
   Wraithguard: Play's quick keys and its Next and Previous keys (PLAY_PLAN.md P1).

   - Next and Previous Weapon, Next and Previous Spell (actions 13 to 16; 0x56c090, 0x56c2a0, 0x56c4e0, 0x56c690), refused for a
     werewolf. The weapons in the order they came into the inventory (no arrows, bolts, lockpicks or probes), one worn out
     passed over; the magic window's list (powers, spells, then the enchanted items); both wrap round. A weapon is worn (and is
     in hand if one was drawn); a spell or an item is chosen, and is in hand if magic is readied.
   - Quick1 to Quick10 (actions 22 to 31; 0x6085c0) run once character creation is over, with no menu up; with the player
     mid-swing, knocked down or paralyzed they wait, four at most (0x7d5598), and all run once it is free. An item is worn or
     used as from the inventory, and a weapon (or lockpick) in hand drawn, one already worn too; a spell or an enchanted item
     is chosen and magic readied. The tenth is always bare hands: the weapon put off and the fists raised. A thing no longer
     carried is said on the screen; an empty slot does nothing.
   - The Quick Menu key opens the quick keys window: ten slots; a slot asks for an item or magic, or to be cleared. The
     slots are kept with the Play session (`WgPlay.session.quick`); a save's own quick keys are not read.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgQuick={
  /* ---- the slots ------------------------------------------------------------------------------ */

  /** The ten slots, each null, {type:'item', id} or {type:'magic', kind:'spell'|'item', id}. */
  slots(){
    const s=typeof WgPlay==='object'? WgPlay.session : null;
    const ok=q=>Array.isArray(q) && q.length===10;
    if(!s){ if(!ok(this._loose)) this._loose=new Array(10).fill(null); return this._loose; }
    if(!ok(s.quick)) s.quick=new Array(10).fill(null);
    return s.quick;
  },
  /** A slot set (or cleared with null). False for no such slot (the tenth is bare hands, for good) or a thing no slot takes. */
  HANDS:9,
  set(i, v){
    if(!(i>=0 && i<this.HANDS) || (v && !this.valid(v))) return false;
    this.slots()[i]=v? Object.assign({}, v, {id:String(v.id).toLowerCase()}) : null;
    return true;
  },
  valid(v){ return !!v && typeof v.id==='string' && !!v.id && (v.type==='item' || (v.type==='magic' && (v.kind==='spell' || v.kind==='item'))); },

  /* ---- the pure parts ---------------------------------------------------------------------- */

  /** The weapons carried that Next and Previous Weapon go through: in the order they came into the inventory, arrows and bolts
   *  left out, and those worn out (a condition under 2; one of the kind that is not will do). */
  weapons(A){
    const M=WgMenus, out=[];
    for(const [id, n] of (A && A.items)||[]){
      if(!Math.abs(n|0)) continue;
      const r=M.item(id); if(r.t!=='WEAP' || r.st===12 || r.st===13) continue;
      if(r.health>0 && M.condition && M.condition(A, id, r.health)<2) continue;
      out.push(String(id).toLowerCase());
    }
    return out;
  },
  /** What Next and Previous Spell go through: the magic window's rows, as {kind, id}. */
  magicList(A){
    const m=WgMenus.magicRows(A);
    return m.powers.concat(m.spells).map(x=>({kind:'spell', id:x.id})).concat(m.items.map(x=>({kind:'item', id:x.id})));
  },
  /** The one after `cur` in `list` (`dir` 1) or before it (-1), wrapping round; from none, the first or the last. `same(a, b)`
   *  compares two entries. Null for an empty list. */
  step(list, cur, dir, same){
    const n=list.length; if(!n) return null;
    const eq=same||((a, b)=>a===b), i=cur==null? -1 : list.findIndex(x=>eq(x, cur));
    if(i<0) return dir<0? list[n-1] : list[0];
    return list[(i+(dir<0? -1 : 1)+n)%n];
  },

  /* ---- Next and Previous ------------------------------------------------------------------------ */

  player(){ return typeof WgMenus==='object' && WgMenus.player? WgMenus.player() : null; },
  F(){ return typeof WgPlayFight==='object'? WgPlayFight : null; },
  /** Why the player cannot use these keys now, or ''. */
  why(A, what){
    const F=this.F();
    if(F && F.refusal){ const no=F.refusal(A, what); if(no) return no; }
    else if(!A) return 'there is no player yet';
    const st=A && A._cb;
    if(st && (st.swing || st.cast || st.draw || st.away>0)) return st.swing? 'a swing is under way' : st.cast? 'a spell is being cast' : 'a weapon is being drawn or put away';
    return '';
  },
  refused(key, why){ if(typeof WgLog==='object') WgLog.add('Play: '+key+' did nothing: '+why, 'info'); return false; },
  /** As the game: a werewolf is told (sWerewolfRefusal). */
  werewolf(){
    if(!(typeof WgAI==='object' && WgAI.playerWerewolf)) return false;
    const F=this.F(); if(F && F.say) F.say(F.gmst('sWerewolfRefusal', 'A werewolf cannot do that.'));
    return true;
  },
  /** Next (1) or Previous (-1) Weapon: the next weapon carried is worn. */
  cycleWeapon(dir){
    const A=this.player(), key=dir<0? 'Previous Weapon' : 'Next Weapon', no=this.why(A, 'fighting');
    if(no) return this.refused(key, no);
    if(this.werewolf()) return false;
    const M=WgMenus, list=this.weapons(A), hand=M.weaponInHand(A);
    // From a lockpick or a probe in hand, Next begins at the second (the game's search ends on the first and goes on from it).
    const cur=hand && M.item(hand).t==='WEAP'? hand : null, next=hand && !cur && dir>0? (list[1]||list[0]||null) : this.step(list, cur, dir);
    if(!next || next===cur) return this.refused(key, list.length? 'it is the only weapon carried' : 'no weapon is carried');
    return M.equip(next);
  },
  /** Next (1) or Previous (-1) Spell: the next of the magic window's list is chosen (95_wg_play_menus.js `selectMagic`). */
  cycleSpell(dir){
    const A=this.player(), key=dir<0? 'Previous Spell' : 'Next Spell', no=this.why(A, 'magic');
    if(no) return this.refused(key, no);
    if(this.werewolf()) return false;
    const list=this.magicList(A), cur=A.readyMagic && A.readyMagic.id? A.readyMagic : (A.readySpell? {kind:'spell', id:A.readySpell} : null);
    const same=(a, b)=>a.kind===b.kind && a.id===b.id;
    // With none chosen, or one no longer there, both keys begin at the first.
    const next=cur && list.some(x=>same(x, cur))? this.step(list, cur, dir, same) : list[0]||null;
    if(!next || (cur && next.kind===cur.kind && next.id===cur.id)) return this.refused(key, list.length? 'it is the only one' : 'the player has no spell, power or enchanted item');
    return !!WgMenus.selectMagic(next.kind, next.id);
  },

  /* ---- the quick keys -------------------------------------------------------------------------- */

  _queue:[],
  /** Whether the keys wait: a swing, a cast or a draw under way, the player knocked down or paralyzed. */
  busy(A){
    const st=A && A._cb;
    return !!((st && (st.swing || st.cast || st.draw || st.away>0)) || (A && (A.out || A.down>0)) || (A && typeof WgMagic==='object' && WgMagic.mag && WgMagic.mag(A, 'paralyze')>0));
  },
  /** Whether the quick keys run at all: character creation over (`CharGenState` -1; a game with no such global too), the
   *  controls on. */
  live(){
    const S=typeof WgScripts==='object'? WgScripts : null, g=S && S.state && S.state.globals && S.state.globals.get? S.state.globals.get('chargenstate') : null;
    return !(S && S.controlsOff) && !(g && +g.v!==-1);
  },
  /** Quick key `i` (0 to 9) pressed: run now, or kept for when the player is free (four at most). */
  press(i){
    if((!this.slots()[i] && i!==this.HANDS) || !this.live()) return false;
    const A=this.player(); if(A && A.dead) return false;
    if(this.werewolf()) return false;
    if(this.busy(A)){ if(this._queue.length<4) this._queue.push(i); return true; }
    return this.use(i);
  },
  /** What waits runs, all of it, once the player is free. */
  drain(){
    if(!this._queue.length || this.busy(this.player())) return;
    if(typeof WgPlay==='object' && WgPlay.inWorld && !WgPlay.inWorld()) return;
    for(const i of this._queue.splice(0)) this.use(i);
  },
  /** A slot's thing is no longer carried: said on the screen, as the game does. */
  gone(id, key){
    const F=this.F(); if(F && F.say) F.say(F.gmst('sQuickMenu5', 'No longer carried:')+' '+WgMenus.itemName(id));
    return this.refused(key, 'the player no longer carries '+id);
  },
  /** The weapon stance taken, when it is not. */
  draw(A){ const F=this.F(); if(F && F.state && !F.state(A).drawn) F.toggle(); },
  /** Quick key `i`: its item worn or used, or its magic chosen and readied. */
  use(i){
    const v=this.slots()[i], A=this.player(), M=WgMenus, F=this.F(), key='Quick'+(i+1);
    if(!v && i!==this.HANDS) return false;
    if(!A) return this.refused(key, 'there is no player yet');
    if(i===this.HANDS){
      const no=this.why(A, 'fighting'); if(no) return this.refused(key, no);
      const w=M.weaponInHand(A); if(w && M.unequip) M.unequip(w);
      this.draw(A); return true;
    }
    const has=id=>Math.abs((A.items && A.items.get(id))|0)>0;
    if(v.type==='magic'){
      if(v.kind==='spell' && !(A.spells && [...A.spells].some(k=>String(k).toLowerCase()===v.id))) return this.refused(key, 'the player no longer knows '+v.id);
      if(v.kind==='item' && !has(v.id)) return this.gone(v.id, key);
      const no=this.why(A, 'magic'); if(no) return this.refused(key, no);
      M.selectMagic(v.kind, v.id);
      const st=F && F.state? F.state(A) : null;
      if(F && st && !st.magic) F.toggleMagic();
      return true;
    }
    if(!has(v.id)) return this.gone(v.id, key);
    const r=M.item(v.id), slot=M.slotOf(r);
    if(slot){
      const no=this.why(A, 'fighting'); if(no) return this.refused(key, no);
      if(!(A.equipped && A.equipped.has(v.id)) && !M.equip(v.id)) return false;
      // A weapon (or a lockpick or probe) comes to hand.
      if(slot==='weapon') this.draw(A);
      return true;
    }
    // A book opens over the world only: not behind a menu, the dialogue or a video, nor for one dead or knocked down.
    if(r.t==='BOOK' && Boolean(globalThis.WgPlayBooks)){ const no=this.why(A, 'book'); if(no) return this.refused(key, no); globalThis.WgPlayBooks.use(v.id); return true; }
    if((r.t==='ALCH' || r.t==='INGR') && typeof WgPlayItems==='object'){ const no=this.why(A, 'fighting'); if(no) return this.refused(key, no); return WgPlayItems.use(v.id)!==false; }   // drunk or eaten (95_wg_play_items.js)
    return this.refused(key, 'Play cannot use '+(r.n||v.id)+' yet');
  },
  /** What a slot shows: the thing's name, or '' for an empty one. */
  label(v){
    if(!v) return '';
    const M=WgMenus;
    if(v.type==='magic' && v.kind==='spell'){ const s=M.rec('spells', v.id); return (s && s.n)||v.id; }
    return M.itemName(v.id);
  },

  /* ---- the window ---------------------------------------------------------------------------- */

  /** The window's words: the load order's, else these (the settings are the game's own: 0x6067b0, 0x6076c0). */
  word(k, d){ return typeof WgMenus==='object' && WgMenus.word? WgMenus.word(k, d) : d; },
  NAMES:['MenuQuick', 'MenuQuickAssign', 'MenuQuickPick'],
  shown(){ const M=typeof WgMenus==='object'? WgMenus : null; return !!(M && M._dlg && M._dlg.some(d=>this.NAMES.includes(d.name))); },
  close(){ for(const n of this.NAMES) WgMenus.undialog(n); if(typeof WgPlay==='object' && WgPlay.syncLook) WgPlay.syncLook(); },
  /** The quick keys window: ten slots, each with its key and what it holds. */
  show(){
    const M=WgMenus; if(!M || !M.dialog) return false;
    const q=this.slots(), keys=typeof WgPlay==='object'? WgPlay.keymap() : null;
    const rows=q.map((v, i)=>{
      const b=wgEl('button', {'data-el':'MenuQuick_button', 'data-q':i, style:'display:flex;gap:10px;justify-content:flex-start;min-width:240px'},
        wgEl('b', {style:'min-width:24px'}, keys && WgPlay.label? WgPlay.label(keys['quick'+(i+1)]) : String((i+1)%10)), wgEl('span', null, i===this.HANDS? this.word('sSkillHandtohand', 'Hand to Hand') : this.label(v)||'\u2014'));
      if(i===this.HANDS) b.disabled=true; else b.onclick=()=>this.assign(i);
      return b;
    });
    const ok=wgEl('button', {'data-el':'MenuQuick_OkButton'}, this.word('sOK', 'OK'));
    ok.onclick=()=>this.close();
    M.dialog('MenuQuick', this.word('sQuickMenuTitle', 'Quick Keys'), [
      wgEl('div', {'data-el':'MenuQuick_instruct', style:'margin:4px 4px 8px'}, this.word('sQuickMenuInstruc', 'Choose a slot to assign it.')),
      wgEl('div', {style:'display:flex;flex-direction:column;gap:3px'}, rows),
      wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:8px'}, ok)]);
    return true;
  },
  /** A slot picked: an item, magic, clear, or nothing. */
  assign(i){
    const M=WgMenus, b=(label, el, go)=>{ const x=wgEl('button', {'data-el':el}, label); x.onclick=go; return x; };
    M.dialog('MenuQuickAssign', this.word('sQuickMenu1', 'Assign a Quick Key'), [wgEl('div', {style:'display:flex;flex-direction:column;gap:6px;align-items:stretch'},
      b(this.word('sQuickMenu2', 'Item'), 'MenuQuickAssign_item', ()=>this.pick(i, 'item')),
      b(this.word('sQuickMenu3', 'Magic'), 'MenuQuickAssign_magic', ()=>this.pick(i, 'magic')),
      b(this.word('sQuickMenu4', 'Delete'), 'MenuQuickAssign_delete', ()=>{ this.set(i, null); M.undialog('MenuQuickAssign'); this.show(); }),
      b(this.word('sCancel', 'Cancel'), 'MenuQuickAssign_cancel', ()=>M.undialog('MenuQuickAssign')))], 'min-width:200px;max-width:min(92vw,320px)');
  },
  /** The things a slot can take: what is carried in the game's order (95_wg_play_menus.js `byGame`), or the magic window's list. */
  choices(A, kind){
    const M=WgMenus;
    if(kind==='magic') return this.magicList(A).map(m=>({v:{type:'magic', kind:m.kind, id:m.id}, name:this.label({type:'magic', kind:m.kind, id:m.id})}));
    return M.rows(A, 'all', {by:'game'}).filter((x, i, all)=>all.findIndex(y=>y.id===x.id)===i).map(x=>({v:{type:'item', id:x.id}, name:x.name+(x.count>1? ' ('+x.count+')' : '')}));
  },
  pick(i, kind){
    const M=WgMenus, A=this.player(); M.undialog('MenuQuickAssign');
    const list=this.choices(A, kind).map(c=>{ const x=wgEl('div', {'data-el':'MenuQuickPick_row', style:'padding:2px 8px;cursor:pointer'}, c.name);
      x.onclick=()=>{ this.set(i, c.v); M.undialog('MenuQuickPick'); this.show(); }; return x; });
    const cancel=wgEl('button', {'data-el':'MenuQuickPick_cancel'}, this.word('sCancel', 'Cancel'));
    cancel.onclick=()=>M.undialog('MenuQuickPick');
    M.dialog('MenuQuickPick', kind==='magic'? this.word('sMagicSelectTitle', 'Select Magic') : this.word('sItemSelectTitle', 'Select an Item'), [
      wgEl('div', {style:'max-height:50vh;overflow:auto;min-width:240px'}, list.length? list : wgEl('div', {style:'padding:4px 8px'}, '\u2014')),
      wgEl('div', {style:'display:flex;justify-content:flex-end;margin-top:8px'}, cancel)]);
  },

  /* ---- Play's hooks (95_wg_play.js `begin`, `unlisten`) ------------------------------------------- */

  begin(){
    this.end();
    const P=WgPlay, typing=t=>t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.isContentEditable);
    this._kd=e=>{
      if(typing(e.target) || e.repeat || !P.on) return;
      if(e.code==='Escape' && this.shown()){ e.preventDefault(); e.stopPropagation(); this.close(); return; }
      const acts=P.actionsFor(e.code);
      if(acts.includes('quickMenu')){
        e.preventDefault();
        if(this.shown()) this.close(); else if(P.inWorld()) this.show();
        return;
      }
      if(!P.inWorld()) return;
      let did=false;
      if(acts.includes('nextWeapon')) did=this.cycleWeapon(1) || did;
      if(acts.includes('prevWeapon')) did=this.cycleWeapon(-1) || did;
      if(acts.includes('nextSpell')) did=this.cycleSpell(1) || did;
      if(acts.includes('prevSpell')) did=this.cycleSpell(-1) || did;
      for(const a of acts){ const m=/^quick(\d+)$/.exec(a); if(m && this.press(+m[1]-1)) did=true; }
      if(did) e.preventDefault();
    };
    window.addEventListener('keydown', this._kd, true);
    this._timer=setInterval(()=>this.drain(), 100);
  },
  end(){
    if(this._kd){ window.removeEventListener('keydown', this._kd, true); this._kd=null; }
    if(this._timer){ clearInterval(this._timer); this._timer=0; }
    this._queue.length=0;
    if(typeof WgMenus==='object' && WgMenus._dlg) this.close();
  },
};
