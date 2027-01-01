/* =====================================================================================
   Wraithguard: the sounds an actor's animation plays - its footsteps and the rest - from
   the text keys of the group it is playing, as Morrowind.exe has them (cs-ghidra/archive/r24.md
   section 3c: `ParseAnimationTextKeys`, `PlayAnimationSoundEvent`):

   - `Sound: <id>[, volume[, pitch]]` plays that sound record; `SoundGen: <name>`, the names
     Left, Right, SwimLeft, SwimRight, Moan, Roar, Scream and Land (the SNDG types, in that
     order), plays the creature's SNDG of that type. For an NPC only Left and Right sound,
     as the Foot* ids; the other SoundGen keys are dropped.
   - Keys fire in order once a play's clock passes the key time. A play that runs the same
     group as the slot before it (slots 1 and 2 in the game; the page's four bone groups
     make it 1 to 3) fires nothing: one body-wide group is one set of steps.
   - The engine reads the keys (`anim_groups`' fifth column, `viewcore::anim::sound_keys`):
     `[time from the group's start, "sound", id, volume, pitch]` or `[time, "gen", type]`.
     73_wg_scripts.js keeps them on each play (`keys`) and calls `frame` every frame.

   An NPC's steps are chosen as the game does (cs-ghidra/archive/r16.md): the Water pair when its feet are in the
   water the Preview draws (the water level above its z), else by the class of its boots (the
   engine sends the first Boots armor the NPC carries: the game's own pick is not known): Light,
   Medium or Heavy, and the Bare pair with none. Not as the game: the pitch is not applied. The first-person
   body (71_wg_walk.js) has no animation here and steps by stride length instead - the
   Preview's own timing.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgAnimSound={
  GEN:['Left','Right','SwimLeft','SwimRight','Moan','Roar','Scream','Land'],
  /** An NPC's SoundGen Left / Right (types 0 and 1), by the boots' weight class (r16). */
  FEET:{bare:['FootBareLeft','FootBareRight'], light:['footLightLeft','footLightRight'],
        medium:['FootMedLeft','FootMedRight'], heavy:['footHeavyLeft','footHeavyRight'], water:['FootWaterLeft','FootWaterRight']},
  _gens:new Map(),

  /** A play's firing state: the next key, the pass of the loop it is in. */
  fresh(){ return {idx:0, pass:0, done:false}; },
  /** The keys now due for a play whose clock reads `clock` seconds (the time gone since it
   *  began, times its speed), of a group `len` seconds long that loops: each key whose time
   *  the clock has passed, once, in order; a loop gone round fires the rest of its last pass
   *  first. A group with no length fires its keys once. `st` is the play's `fresh()`. */
  due(st, keys, len, clock){
    const out=[];
    if(!keys || !keys.length || !(clock>=0)) return out;
    if(!(len>0)){ if(!st.done){ st.done=true; for(const k of keys) out.push(k); } return out; }
    const pass=Math.floor(clock/len), local=clock-pass*len;
    // A long hitch: only the last pass's keys count, not every one of the passes missed.
    if(pass-st.pass>1){ st.pass=pass-1; st.idx=keys.length; }
    while(st.pass<pass){ while(st.idx<keys.length) out.push(keys[st.idx++]); st.idx=0; st.pass++; }
    while(st.idx<keys.length && keys[st.idx][0]<=local+1e-9) out.push(keys[st.idx++]);
    return out;
  },
  /** The plays of an actor's four bone-group slots that fire: each once, none that runs the
   *  same group as the slot before it (r24 3c: slots 1 and 2 skip, so the one body-wide
   *  group is not heard four times). */
  firing(slots){
    const out=[];
    for(let i=0;i<slots.length;i++){
      const p=slots[i];
      if(!p || out.includes(p)) continue;
      const q=i>0? slots[i-1] : null;
      if(q && String(q.group).toLowerCase()===String(p.group).toLowerCase()) continue;
      out.push(p);
    }
    return out;
  },
  /** The foot pair for an NPC: water when it wades, else its boots' class (1 Light, 2 Medium,
   *  3 Heavy), else bare. */
  feet(boots, wading){
    return wading? this.FEET.water : this.FEET[['bare','light','medium','heavy'][boots|0]||'bare'];
  },
  /** What a key plays for an actor: `{id, vol, pitch, foot}` (the sound's id, 1: the key's own volume is stored but not
   *  used, 0x492b20; the key's pitch, which is; a step), or null for a key that plays nothing
   *  (cs-ghidra/archive/r113_combat_magic_sound_animation.md 4). `gens`: a creature's SNDG sound ids by type.
   *  `o` (an NPC's): `{boots, wading}` for `feet`. */
  sound(key, npc, gens, o){
    if(key[1]==='sound') return {id:String(key[2]), vol:1, pitch:+key[4]>0? +key[4] : 1, foot:false};
    if(key[1]!=='gen') return null;
    const type=key[2]|0;
    if(npc){
      // An NPC or the player: Left and Right its boots', SwimLeft and SwimRight the default generator's; Moan, Roar,
      // Scream and Land are silent (cs-ghidra/archive/r58_open.md 27).
      if(type===2 || type===3){ const s=gens && gens[type]; return s? {id:s, vol:1, foot:true} : null; }
      if(type>1) return null;
      return {id:this.feet(o && o.boots, o && o.wading)[type], vol:1, foot:true};
    }
    const id=gens && gens[type];
    return id? {id, vol:1, foot:type<4} : null;
  },
  /** A creature's SNDG sound ids by type (`sound_gens`), asked once. */
  async gensOf(id){
    const k=String(id||'').toLowerCase();
    if(!this._gens.has(k)){
      this._gens.set(k, (async()=>{
        try{ const r=await Engine.call('sound_gens',{ids:[id]}); const o=typeof r==='string'? JSON.parse(r) : r; const g=(o && o[k])||(o && o[id]); return Array.isArray(g)? g : null; }
        catch(_){ return null; }
      })());
    }
    return this._gens.get(k);
  },
  /** One frame: every playing actor's due keys, heard at the actor. */
  frame(S, now){
    if(typeof WgSound!=='object' || !WgSound.place || !WgSound.place.on) return;
    for(const [key, st] of S.anims){
      for(const p of this.firing(st.slots)){
        if(!p.keys || !p.keys.length) continue;
        // A play whose first pass starts part way in (MWScript's flag 2 at Loop Start, openmw.animation's startPoint):
        // its clock from there, the keys before it skipped (cs-ghidra/archive/r74_todo_guesses.md 2.3).
        const off=p.startPoint>0 && p.len>0? p.startPoint*p.len : 0;
        if(!p._snd){ p._snd=this.fresh(); if(off>0) while(p._snd.idx<p.keys.length && p.keys[p._snd.idx][0]<off-1e-9) p._snd.idx++; }
        const due=this.due(p._snd, p.keys, p.len, off+Math.max(0, (now-p.t0)/1000*p.speed));
        for(const k of due) this.play(S, key, k);
      }
    }
  },
  /** Whether a step is skipped for a werewolf (0x46f4e0; cs-ghidra/archive/r113_combat_magic_sound_animation.md 4): the mobile
   *  flag's bit 10, the werewolf bit (the player in werewolf form, `WgAI.playerWerewolf`; an actor's `_werewolf`), running,
   *  with no weapon drawn. */
  wolfRun(A, running){
    if(!A) return false;
    const me=A.key==='player', wolf=me? !!(typeof WgAI==='object' && WgAI.playerWerewolf) : !!A._werewolf;
    if(!wolf || !running) return false;
    const F=typeof WgPlayFight==='object' && WgPlayFight.player? WgPlayFight : null, B=me && F? F.player()||A : A;
    return !(B && B._cb && B._cb.drawn);
  },
  /** Whether an actor's feet are in the water the Preview draws: its water level above its z. */
  wading(S, at){
    const R=typeof App==='object' && App.R, w=R && R.water;
    if(!w || !(w.z>-Infinity)) return false;
    const p=S.posOf(at);
    return !!p && w.z>p[2];
  },
  async play(S, key, k){
    const A=S.actors.get(key) || S.actorOf(S.inst.get(key) || {key, id:''}, true);
    const npc=!A || A.tag!=='CREA';
    const gens=k[1]==='gen' && (!npc || k[2]===2 || k[2]===3)? await this.gensOf(A? A.id : 'player') : null;
    const at=S.inst.get(key) || {key, id:A? A.id : ''};
    const s=this.sound(k, npc, gens, npc? {boots:A && A.boots, wading:this.wading(S, at)} : null);
    if(!s) return;
    if(s.foot && this.wolfRun(A, !!(A && A._running))) return;
    const d=await S.rec(s.id); if(!d) return;
    // No distance silences a key: only the slot's own "do not animate" bit does (0x46f4e0;
    // cs-ghidra/archive/r113_combat_magic_sound_animation.md 4). The sound's own fall-off is the panner's.
    const foot=s.foot && typeof WgWalk==='object'? (WgWalk.footLevel? WgWalk.footLevel() : Math.max(0, WgWalk.st.footVol)/100) : 1;
    // With the eye under the water of a cell that has some, the pitch x NearWaterUnderwaterFreq (Morrowind.ini [Water]; r113 §4).
    const Wd=typeof WgSound==='object'? WgSound : null, under=!!(Wd && Wd.place && Wd.place.under);
    const pitch=(s.pitch||1)*(under && Wd.fbNum? Wd.fbNum('Water_NearWaterUnderwaterFreq', 0.3) : 1);
    S.playAt(s.foot && typeof WgPlay==='object' && WgPlay.on? Object.assign({}, d, {own:true}) : d, s.vol*foot, at, key+'|#step', pitch);   // into the byte (r113 1)
  },
};
