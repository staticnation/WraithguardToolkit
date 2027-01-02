/* =====================================================================================
   Wraithguard: MWScript running in the scene (the Preview's "Scripts").

   The scene's objects' scripts (and the start scripts, and those they start) run as the
   game runs them: each object's own copy every frame, with its own locals, against a game
   state the panel sets - the hour (the Preview's clock), the day, the weather, the globals,
   journal indexes, the player (the camera). What they do shows in the scene:
   - Enable / Disable: objects taken out of the scene and put back (static swaps, lamps by
     the hour), and GetDisabled answers so;
   - StreamMusic, PlaySound(3D)(VP), PlayLoopSound3D(VP), StopSound, Say: through the
     Preview's sound (Sounds on);
   - SetPos, SetAngle, Move, Rotate, MoveWorld, RotateWorld, Position(Cell), PlaceAtMe,
     PlaceAtPC, SetScale, ModScale: placed objects moved, turned, scaled and added;
   - ChangeWeather, ForceWeather: the Preview's weather; FadeIn, FadeOut, FadeTo: the view;
     GameHour set: the Preview's clock;
   - actors: what each carries (the load order's NPCO; AddItem, RemoveItem, Drop,
     GetItemCount), its health, magicka and fatigue (Set/Mod/ModCurrent*, GetHealth, OnDeath,
     Resurrect), its AI package (AiWander, AiTravel, AiFollow, AiEscort, AiActivate walk it
     through the scene; GetCurrentAIPackage, GetAIPackageDone) and its fights (StartCombat,
     StopCombat: it closes in and strikes until one falls; GetAttacked, GetTarget);
   - GetSoundPlaying and SayDone from what is playing; GetLOS and GetDetected from the
     scene's own geometry; a MessageBox's buttons put to the person, the choice the script's
     GetButtonPressed; AddTopic noted; ForceGreeting shows who greets (the dialogue itself
     is not chosen or shown).
   Anything else a script calls is logged (once per script and function), not guessed at.

   The language as the Construction Set reads it: `begin`/`end`, `short`/`long`/`float`
   locals, `set x to expr`, `if`/`elseif`/`else`/`endif`, `while`/`endwhile`, `return`,
   `ref->Function args`, `ref.variable`, functions in expressions taking their arguments
   without parentheses (each function's count in `FN`). Written for this page from the
   language's documentation (the MWEdit port in editcore::mwscript checks and compiles it;
   this runs it). Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgScripts={
  on:false, paused:false,
  state:{day:16, month:7, year:427, globals:new Map(), journal:new Map(), entries:[], heard:[], pcBountySuspended:false},
  inst:new Map(),        // ref key -> {key, id, script, locals, cell}
  globalRun:new Map(),   // lowercased script id -> {script, locals}: the start and started scripts
  parsed:new Map(),      // lowercased script id -> parsed script (or {error})
  _liveWant:new Set(),   // keys of statics/activators to draw live (`liveWanted`)
  objScript:new Map(),   // lowercased object id -> lowercased script id
  // What the scripts did to the scene: by ref key.
  disabled:new Set(), _changed:new Set(), _seeded:new Set(), deleted:new Set(), deadCount:new Map(), locks:new Map(), controlsOff:false, moved:new Map(), placed:[], _placeN:0,
  // A reference's stored placement as Position, PositionCell and SetPos rewrite it (GetStartingPos / Angle): key -> {pos, rot}.
  // The levels SetLevel gives, by the actor's id (the game keeps it on the base record).
  _startAt:new Map(), _levelSet:new Map(), _held:new Map(), _away:new Map(),   // _away: references PositionCell sent to another interior (F-03); _held: a reference's stored angles while RotateWorld has turned it (F-04)
  // The cell a reference is in now when a script moved it to another (Position, PositionCell: `cellNow`), and the load order's
  // reference of each one standing away from the cell that lists it, with that cell (`overlay` draws it where it is).
  _cellNow:new Map(), _homeRef:new Map(),
  // The animation group a script plays on an object (PlayGroup, LoopGroup, openmw.animation),
  // by ref key: {group, loops, speed, at (the renderer's clock when it began), t0, ends}.
  anims:new Map(), _groups:new Map(),
  // MWScripts turned off in Which scripts run (lower-case ids), kept across sessions.
  mwOff:(()=>{ try{ return new Set(JSON.parse(localStorage.getItem('wgMwOff')||'[]')); }catch(_){ return new Set(); } })(),
  _whichQ:'',
  log:[], _logged:new Set(), _dirtyScene:false, _lastRebuild:0, _raf:0, _last:0, _sceneSeen:null,
  loops:new Map(),       // key|sound -> the looping voice
  playing:new Map(),     // key|sound -> when a one-shot ends (GetSoundPlaying, SayDone)
  // The actors and containers the scripts touch, by ref key ('player' for the player):
  // what each carries, its health, magicka and fatigue, its AI package and its fight.
  actors:new Map(), actorDefs:new Map(), itemWeights:new Map(),
  abilityConsts:new Map(), // ability id -> [Burden, Feather, change to Strength, Resist Magicka], for AddSpell / RemoveSpell (cs-ghidra/archive/r27.md 5, cs-ghidra/archive/r31.md)
  rng:Math.random,         // a test fixes this: the roll of a Cast's magnitude (`castSpell`)
  spellEffects:new Map(),  // spell id -> {others, list:[[effect, low, high, duration s, range, area ft]]}: the effects a Cast / ExplodeSpell works out (`castSpell`)
  armorDefs:new Map(),     // armor id -> {slot, skill, rating (its own), health}: the Bound armor's (92_wg_combat.js `wearBound`)
  armorRules:{base:30, bare:0.0065},   // iBaseArmorSkill, and fUnarmoredBase1 x fUnarmoredBase2
  itemEnch:new Map(),      // item id -> its enchantment that casts, as a key of `spellDefs` ('ench:' + its id)
  spellDefs:new Map(),     // spell id -> {kind, cost, flags, effects:[[effect, attribute, range, area, duration, least, most, skill]]}: what actors cast in a fight (92_wg_combat.js)
  mgefInfo:new Map(),      // effect id -> {school, flags, base, speed}: the magic effects of those spells
  potionDefs:new Map(),    // potion id -> {value, effects:[as spellDefs']}: the potions actors carry, drunk in a fight (92_wg_combat.js)
  weapons:new Map(),       // weapon id -> {kind, attack:[chop lo, hi, slash lo, hi, thrust lo, hi], speed, reach, weight}: the ones actors carry drawn (80_wg_combat.js)
  spellBolts:new Map(),    // spell id -> {effect, speed (units per second), rgb:[r, g, b], model}: the bolt a Cast launches for a spell's first Target-range effect (`launchBolt`)
  boltPool:new Map(),      // bolt static id (lowercase) -> [{key, id, ref, t, busy}]: the effect meshes a bolt is drawn as, parked until one flies (`boltMesh`)
  spellFx:new Map(),       // spell id -> {kind (SPDT type), list:[[effect, range, duration s]]}: every spell, for GetEffect and GetSpellEffects (`inForceAdd`)
  bolts:[], bursts:[], _castN:0,   // the bolts in flight, the rings where they landed (drawn a moment), and the count of casts (`boltsFrame`)
  topics:new Set(),
  msg:null,              // a MessageBox with buttons, waiting: {run, text, buttons}

  /* ---- the language: tokens ----------------------------------------------------------- */

  tokens(line){
    const out=[]; let i=0;
    while(i<line.length){
      const c=line[i];
      if(c===';') break;
      if(/\s|,/.test(c)){ i++; continue; }
      if(c==='"'){ const j=line.indexOf('"', i+1); const end=j<0? line.length : j; out.push({t:'str', v:line.slice(i+1, end)}); i=end+1; continue; }
      const two=line.substr(i,2);
      if(['==','!=','<=','>=','->'].includes(two)){ out.push({t:'op', v:two}); i+=2; continue; }
      if('<>+-*/()'.includes(c)){ out.push({t:'op', v:c}); i++; continue; }
      if(c==='.' && /[A-Za-z_]/.test(line[i+1]||'') && out.length && out[out.length-1].t==='id'){ out.push({t:'op', v:'.'}); i++; continue; }
      const m=/^(?:\d+\.?\d*|\.\d+)/.exec(line.slice(i));
      if(m && !/[A-Za-z_]/.test(line[i+m[0].length]||'')){ out.push({t:'num', v:parseFloat(m[0]), f:m[0].includes('.')}); i+=m[0].length; continue; }
      const w=/^[A-Za-z0-9_'.]+/.exec(line.slice(i));
      if(w){
        // An id may hold a dot (`ref.variable` splits at it).
        let s=w[0].replace(/\.+$/,'');
        const dot=s.indexOf('.'); if(dot>0 && !/^\d/.test(s)) s=s.slice(0, dot);
        out.push({t:'id', v:s}); i+=s.length; continue;
      }
      i++;
    }
    return out;
  },

  /* ---- the language: the functions it knows, by how many arguments they take ----------- */

  // In expressions (they answer a value).
  EXPR:{getsecondspassed:0, menumode:0, onactivate:0, cellchanged:0, getdisabled:0, getdistance:1, getjournalindex:1,
    random:1, getpos:1, getangle:1, getpccell:1, getcurrentweather:0, getmasserphase:0, getsecundaphase:0, getlocked:0, getitemcount:1, getbuttonpressed:0,
    getstandingpc:0, getstandingactor:0, scriptrunning:1, getsoundplaying:1, getdeadcount:1, gethealth:0, getpcrunning:0,
    getpcsneaking:0, getinterior:0, getwaterlevel:0, getscale:0, getstartingpos:1, getstartingangle:1, getpcinjail:0,
    getcurrentaipackage:0, getplayercontrolsdisabled:0, geteffect:1, getspell:1, getspelleffects:1, getrace:1,
    ondeath:0, onknockout:0, onmurder:0, onpcadd:0, onpcdrop:0, onpchitme:0, onpcsoulgemuse:0, onrepair:0, getlos:1,
    getdetected:1, gettarget:1, getaipackagedone:0, getsquareroot:1, getcurrenttime:0, getlevel:0,
    getcommondisease:0, getblightdisease:0, getwerewolfkills:0, ispcwerewolf:0, getpcfacrep:1, getfight:0, getflee:0,
    gethello:0, getalarm:0, getweapondrawn:0, getspellreadied:0, getforcesneak:0, getforcerun:0, hitonme:1,
    getresistmagicka:0, getattacked:0, getcollidingpc:0, getcollidingactor:0, getpcsleep:0, getpctraveling:0,
    getmagicka:0, getfatigue:0, getstrength:0, getspeed:0, getpcjumping:0, saydone:0, getlineofsight:1, getpccrimelevel:0,
    getpcrank:1, pcexpelled:1, samefaction:0},
  // As statements, the arguments each takes (the rest of the line is its own).
  STMT:{enable:0, disable:0, streammusic:1, playsound:1, playsound3d:1, playsoundvp:3, playsound3dvp:3, playloopsound3d:1,
    playloopsound3dvp:3, stopsound:1, say:2, setpos:2, setangle:2, move:2, rotate:2, moveworld:2, rotateworld:2, position:4,
    positioncell:5, placeatme:4, placeatpc:4, setscale:1, modscale:1, changeweather:2, forceweather:1, modregion:11, fadein:1, fadeout:1,
    fadeto:2, startscript:1, stopscript:1, setjournalindex:2, journal:2, messagebox:-1, lock:-1, unlock:0, activate:0,
    setdelete:1, additem:2, removeitem:2, playgroup:-1, loopgroup:-1, enableplayercontrols:0, disableplayercontrols:0,
    enablenamemenu:0, enableracemenu:0, enableclassmenu:0, enablebirthmenu:0, enablestatreviewmenu:0, enablestatsmenu:0, enableinventorymenu:0,
    enablemagicmenu:0, enablemapmenu:0, enableteleporting:0, disableteleporting:0, enableplayerfighting:0, disableplayerfighting:0, enableplayermagic:0, disableplayermagic:0,
    enableplayerjumping:0, disableplayerjumping:0, enableplayerviewswitch:0, disableplayerviewswitch:0, enablevanitymode:0, disablevanitymode:0, enablerest:0,
    togglesky:0, setatstart:0, setfight:1, setflee:1, sethello:1, setalarm:1, modfight:1, modflee:1, modhello:1, modalarm:1, aiwander:-1, aitravel:-1, aiactivate:-1,
    aifollow:-1, aiescort:-1, forcegreeting:0, showmap:1, centeroncell:1, coc:1, cow:2, wakeuppc:0, showrestmenu:0, playbink:-1,
    modpcfacrep:2, setpcfacrep:2, pcjoinfaction:1, pcraiserank:1, pclowerrank:1, pcexpell:1, pcclearexpelled:1, setpccrimelevel:1, modpccrimelevel:1, cast:2, explodespell:1, addspell:1, removespell:1, addtopic:1,
    payfine:0, gotojail:0, resurrect:0, sethealth:1, modhealth:1, setmagicka:1, setfatigue:1, modcurrenthealth:1,
    skipanim:0, drop:2, equip:1, startcombat:1, stopcombat:0, modmagicka:1, modfatigue:1, modcurrentmagicka:1, modcurrentfatigue:1, choice:-1,
    goodbye:0, payfinethief:0, moddisposition:1, setdisposition:1, fall:0},

  // The functions whose argument is a name (an id, an axis), not a value.
  WORDS:{getdistance:1, getpccell:1, getjournalindex:1, getitemcount:1, scriptrunning:1, getsoundplaying:1, getdeadcount:1,
    geteffect:1, getspell:1, getspelleffects:1, getrace:1, getlos:1, getlineofsight:1, getdetected:1, gettarget:1, getpcfacrep:1, getpcrank:1, pcexpelled:1, hitonme:1,
    getpos:1, getangle:1, getstartingpos:1, getstartingangle:1},
  // The statements whose first argument is an axis (X, Y or Z), a word even where a local has that name (the compiler's).
  AXIS:{setpos:1, setangle:1, move:1, moveworld:1, rotate:1, rotateworld:1},
  // AI packages as GetCurrentAIPackage numbers them.
  AI:{wander:0, travel:1, escort:2, follow:3, activate:4},
  // An actor's AI settings, in its `rates` (its record's AIDT order).
  RATE:{gethello:0, getfight:1, getflee:2, getalarm:3, sethello:0, setfight:1, setflee:2, setalarm:3, modhello:0, modfight:1, modflee:2, modalarm:3},
  /* The attribute, skill and effect-slot families (cs-ghidra/archive/r43_script.md 3, 5: 177 opcodes, a Get, Set and Mod of each,
     the shared cases picking the slot by (opcode - the family's first) / 3). In the record's order: the attributes as NPDT
     has them, the skills as SKIL's index, and the actor's effect slots (cs-ghidra/archive/r40_combat.md 1.1: the float array at actor
     +0x2f0, one slot each, 0-12 for 0x10A2-0x10C8 and 13-23 for 0x1167-0x1187). `FAMILY` (below the object) names each. */
  ATTRS:['strength', 'intelligence', 'willpower', 'agility', 'speed', 'endurance', 'personality', 'luck'],
  SKILLS:['block', 'armorer', 'mediumarmor', 'heavyarmor', 'bluntweapon', 'longblade', 'axe', 'spear', 'athletics', 'enchant',
    'destruction', 'alteration', 'illusion', 'conjuration', 'mysticism', 'restoration', 'alchemy', 'unarmored', 'security',
    'sneak', 'acrobatics', 'lightarmor', 'shortblade', 'marksman', 'mercantile', 'speechcraft', 'handtohand'],
  SLOTS:['attackbonus', 'defendbonus', 'resistmagicka', 'resistfire', 'resistfrost', 'resistshock', 'resistdisease',
    'resistblight', 'resistcorprus', 'resistpoison', 'resistparalysis', 'chameleon', 'resistnormalweapons', 'waterbreathing',
    'waterwalking', 'swimspeed', 'superjump', 'flying', 'armorbonus', 'castpenalty', 'silence', 'blindness', 'paralysis', 'invisible'],
  /* The magic effects by index, as GetEffect names them (`sEffect` + this; the CS emits the index: cs-ghidra/archive/r10.md 2,
     editcore::mwscript::data::EFFECT_IDS). */
  EFFECTS:('WaterBreathing SwiftSwim WaterWalking Shield FireShield LightningShield FrostShield Burden Feather Jump Levitate '+
    'SlowFall Lock Open FireDamage ShockDamage FrostDamage DrainAttribute DrainHealth DrainSpellpoints DrainFatigue DrainSkill '+
    'DamageAttribute DamageHealth DamageMagicka DamageFatigue DamageSkill Poison WeaknessToFire WeaknessToFrost WeaknessToShock '+
    'WeaknessToMagicka WeaknessToCommonDisease WeaknessToBlightDisease WeaknessToCorprusDisease WeaknessToPoison '+
    'WeaknessToNormalWeapons DisintegrateWeapon DisintegrateArmor Invisibility Chameleon Light Sanctuary NightEye Charm Paralyze '+
    'Silence Blind Sound CalmHumanoid CalmCreature FrenzyHumanoid FrenzyCreature DemoralizeHumanoid DemoralizeCreature '+
    'RallyHumanoid RallyCreature Dispel Soultrap Telekinesis Mark Recall DivineIntervention AlmsiviIntervention DetectAnimal '+
    'DetectEnchantment DetectKey SpellAbsorption Reflect CureCommonDisease CureBlightDisease CureCorprusDisease CurePoison '+
    'CureParalyzation RestoreAttribute RestoreHealth RestoreSpellPoints RestoreFatigue RestoreSkill FortifyAttribute '+
    'FortifyHealth FortifySpellpoints FortifyFatigue FortifySkill FortifyMagickaMultiplier AbsorbAttribute AbsorbHealth '+
    'AbsorbSpellPoints AbsorbFatigue AbsorbSkill ResistFire ResistFrost ResistShock ResistMagicka ResistCommonDisease '+
    'ResistBlightDisease ResistCorprusDisease ResistPoison ResistNormalWeapons ResistParalysis RemoveCurse TurnUndead '+
    'SummonScamp SummonClannfear SummonDaedroth SummonDremora SummonAncestralGhost SummonSkeletalMinion SummonLeastBonewalker '+
    'SummonGreaterBonewalker SummonBonelord SummonWingedTwilight SummonHunger SummonGoldensaint SummonFlameAtronach '+
    'SummonFrostAtronach SummonStormAtronach FortifyAttackBonus CommandCreatures CommandHumanoids BoundDagger BoundLongsword '+
    'BoundMace BoundBattleAxe BoundSpear BoundLongbow ExtraSpell BoundCuirass BoundHelm BoundBoots BoundShield BoundGloves '+
    'Corpus Vampirism SummonCenturionSphere SunDamage StuntedMagicka SummonFabricant SummonCreature01 SummonCreature02 '+
    'SummonCreature03 SummonCreature04 SummonCreature05').toLowerCase().split(' '),

  /* ---- the language: parsing ----------------------------------------------------------- */

  /** A script's source, parsed: {name, locals: [{name, kind}], body: [statements]}. */
  parse(text){
    const lines=String(text||'').replace(/\r/g,'').split('\n');
    const locals=[], top=[];
    let name='', i=0;
    const stack=[{k:'root', body:top}];
    const cur=()=>stack[stack.length-1];
    const body=()=>{ const c=cur(); return c.k==='if'? c.branches[c.branches.length-1].body : c.k==='else'? c.body : c.body; };
    for(; i<lines.length; i++){
      const toks=this.tokens(lines[i]);
      if(!toks.length) continue;
      const w=toks[0].t==='id'? toks[0].v.toLowerCase() : '';
      const ln=i+1;
      if(w==='begin'){ name=(toks[1]&&toks[1].v)||''; continue; }
      if(w==='end'){ break; }
      if(w==='short' || w==='long' || w==='float'){ for(const t of toks.slice(1)) if(t.t==='id') locals.push({name:t.v.toLowerCase(), kind:w}); continue; }
      // `at`, `line`, `judged`: what the condition reader's second conversion of it needs (`condRead`).
      // A stop in place of the condition (or a set's value) where a minus is glued to a value (`gluedStop`); `bare`: the names another script may declare (`bareNames`).
      if(w==='if'){ const c=this.gluedStop(lines[i], 'if') || this.expr(toks.slice(1), ln); const s={k:'if', line:ln, branches:[{cond:c, game:this.gameRead(c, true), at:'if', line:ln, judged:this.rcJudged(lines[i]), bare:this.bareNames(lines[i]), body:[]}], els:null}; body().push(s); stack.push(s); continue; }
      if(w==='elseif'){ const s=cur(); if(s.k==='if'){ const c=this.gluedStop(lines[i], 'elseif') || this.expr(toks.slice(1), ln); s.branches.push({cond:c, game:this.gameRead(c, true), at:'elseif', line:ln, judged:this.rcJudged(lines[i]), bare:this.bareNames(lines[i]), body:[]}); } continue; }
      if(w==='else'){ const s=cur(); if(s.k==='if'){ s.els=[]; s.branches.push({cond:null, body:s.els}); } continue; }
      if(w==='endif'){ if(cur().k==='if') stack.pop(); continue; }
      if(w==='while'){ const c=this.gluedStop(lines[i], 'while') || this.expr(toks.slice(1), ln); const s={k:'while', line:ln, cond:c, game:this.gameRead(c, true), at:'while', judged:this.rcJudged(lines[i]), bare:this.bareNames(lines[i]), body:[]}; body().push(s); stack.push(s); continue; }
      if(w==='endwhile'){ if(cur().k==='while') stack.pop(); continue; }
      if(w==='return'){ body().push({k:'return', line:ln}); continue; }
      if(w==='set'){
        const to=toks.findIndex(t=>t.t==='id' && t.v.toLowerCase()==='to');
        if(to<2) continue;
        const tgt=toks.slice(1, to);
        let target;
        if(tgt.length===3 && tgt[1].v==='.') target={ref:tgt[0].v.toLowerCase(), name:tgt[2].v.toLowerCase()};
        else if(tgt.length===3 && tgt[1].v==='->') target={ref:tgt[0].v.toLowerCase(), name:tgt[2].v.toLowerCase()};
        else target={name:tgt[0].v.toLowerCase()};
        const e=this.gluedStop(lines[i], 'set') || this.expr(toks.slice(to+1), ln);
        const bare=this.bareNames(lines[i]);
        body().push({k:'set', line:ln, target, expr:e, game:this.gameRead(e, false), ...(bare.length? {bare} : {})});
        continue;
      }
      // A call: `ref->Fn args` or `Fn args`.
      let ref=null, at=0;
      if(toks.length>2 && toks[1].v==='->'){ ref=toks[0].v.toLowerCase(); at=2; }
      const fn=toks[at] && toks[at].t==='id'? toks[at].v.toLowerCase() : '';
      if(!fn) continue;
      const args=this.args(toks.slice(at+1), ln);
      if(this.AXIS[fn] && args[0] && args[0].k==='var' && !args[0].ref) args[0]={k:'word', v:args[0].name};
      body().push({k:'call', line:ln, ref, fn, args, raw:lines[i].trim()});
    }
    return {name, locals, body:top};
  },
  /** A statement's arguments: primaries one after another (a parenthesised one an
   *  expression), the line's own commas and spaces between. */
  args(toks, ln){
    const out=[]; const p={toks, i:0, ln};
    while(p.i<toks.length){
      const t=toks[p.i];
      const e=t.t==='id' || t.t==='str'? this.unary(p) : this.term(p);
      if(!e) break; out.push(e);
    }
    return out;
  },
  expr(toks, ln){ const p={toks, i:0, ln}; return this.compare(p)||{k:'num', v:0}; },
  compare(p){
    let a=this.additive(p);
    // One comparator a condition, as the game reads it (r12 row 8): a second one is dropped, `a < b < c` does not chain.
    if(p.i<p.toks.length && ['==','!=','<','>','<=','>='].includes(p.toks[p.i].v)){
      const op=p.toks[p.i++].v; const b=this.additive(p); a={k:'bin', op, a, b};
    }
    return a;
  },
  additive(p){
    let a=this.term(p);
    while(p.i<p.toks.length && (p.toks[p.i].v==='+' || p.toks[p.i].v==='-') && p.toks[p.i].t==='op'){
      const op=p.toks[p.i++].v; const b=this.term(p); a={k:'bin', op, a, b};
    }
    return a;
  },
  term(p){
    let a=this.unary(p);
    while(p.i<p.toks.length && (p.toks[p.i].v==='*' || p.toks[p.i].v==='/')){
      const op=p.toks[p.i++].v; const b=this.unary(p); a={k:'bin', op, a, b};
    }
    return a;
  },
  unary(p){
    const t=p.toks[p.i]; if(!t) return null;
    if(t.v==='-' && t.t==='op'){ p.i++; const e=this.unary(p); return {k:'neg', e}; }
    if(t.v==='('){ p.i++; const e=this.compare(p); for(let d=0; p.i<p.toks.length; p.i++){ const v=p.toks[p.i].v; if(v==='(') d++; else if(v===')'){ if(!d){ p.i++; break; } d--; } } return e; }
    if(t.t==='num'){ p.i++; return {k:'num', v:t.v, f:!!t.f}; }
    if(t.t==='str'){ p.i++; return {k:'str', v:t.v}; }
    if(t.t!=='id') { p.i++; return null; }
    p.i++;
    let ref=null, name=t.v.toLowerCase(), s=t.v;   // `s`: as written, for the Log (`rcText`)
    if(p.toks[p.i] && p.toks[p.i].v==='->' && p.toks[p.i+1]){ ref=name; s=p.toks[p.i+1].v; name=s.toLowerCase(); p.i+=2; }
    else if(p.toks[p.i] && p.toks[p.i].v==='.' && p.toks[p.i+1]){ const v=p.toks[p.i+1].v.toLowerCase(); p.i+=2; return {k:'remote', ref:name, name:v}; }
    const n=this.EXPR[name];
    // GetSquareRoot with a parenthesis (`GetSquareRoot ( ( luck / 10 ) + 1 )`, Tamriel Rebuilt), as the CS stores it and the game
    // reads it (cs-ghidra/archive/r108_compiler_leftovers.md §3, H; script_runtime.md §3.1): the infix converter drops the
    // parentheses and stores the values first, so the game takes the root of the FIRST value in it alone and works the rest
    // out on that root (sqrt(luck) / 10 + 1); the grouping stays with what is outside it. That first value is then judged as
    // any operand is (`fn` below: a local of 0 or more, else an expression error). Guessed: the rest is worked out on the
    // root, from the stored order (TODO.md "GetSquareRoot with a parenthesis"). Script Edit warns (check.rs `square_root_reads`).
    if(name==='getsquareroot' && p.toks[p.i] && p.toks[p.i].v==='('){
      const g=this.unary(p);
      const first=x=>x && x.k==='bin'? first(x.a) : x;
      const put=(x, leaf)=>{ if(x && x.k==='bin'){ x.a=put(x.a, leaf); return x; } return leaf; };
      const sq=v=>({k:'fn', ref, name, args:v? [v] : [], s});
      return g && g.k==='bin'? put(g, sq(first(g))) : sq(g);
    }
    if(n!=null){
      const args=[];
      for(let j=0;j<n && p.i<p.toks.length;j++){
        const a=p.toks[p.i];
        // An argument is a word or a value, never an operator that ends the call.
        if(a.t==='op' && a.v!=='(' && a.v!=='-') break;
        if(a.t==='id' && this.WORDS[name]){ p.i++; args.push({k:'word', v:a.v}); }
        else args.push(this.unary(p));
      }
      return {k:'fn', ref, name, args, s};
    }
    return {k:'var', ref, name, s};
  },

  /* Random as the unpatched game reads it back (cs-ghidra/code_patch.md 3.1, script_runtime.md 3.4; r69_open_rows §1, r74_todo_guesses
     §2, H). The CS stores an expression operands first (`a + b * c` is `a b c * +`) and Random's maximum in two bytes; the game's
     reader takes the low byte as a number and the high one as text:
     - under 256 the high byte is 0 and ends the expression. In `set` the operands and operators after the Random are lost (what is
       left must be one value: `5 + Random 10` leaves two, an error that stops the script); in `if`, `elseif` and `while` the
       Random on the left of the comparator ends the whole condition, the comparison included, so the test is the value != 0;
       on the right the comparison is kept (each side is evaluated apart);
     - a low byte of A B D F G L M O R S T (65 66 68 70 71 76 77 79 82 83 84) with a high byte under 0x20 has its high byte replaced
       by 4 (0x478e90): the roll is 0 to 1023 + the low byte, and nothing is lost. In a condition 67 (C) too (0x478620);
     - a multiple of 256 (a low byte of 0): a maximum of 0, an integer divide fault.
     The Code Patch's fix 141 copies the maximum whole: with its switch on Play reads the line as written (`asRead`).
     Guesses (TODO.md "Random as the unpatched game reads it"): a letter maximum in a condition rolls wide with the rest read as
     any condition's (`reconvert`, which takes what this leaves); a condition side whose Random is not its first value stops the script as `set` does; a multiple of 256 is a
     divide fault; a unary minus over a Random is `-1 *`; 256 and up with no letter low byte reads as written in a condition.
     `gameRead` answers null when the game reads the expression as written, else {e: the expression as the game reads it, why}. */
  RANDOM_WIDE:[65, 66, 68, 70, 71, 76, 77, 79, 82, 83, 84],
  gameRead(e, cond){
    const lit=x=>x && x.k==='fn' && x.name==='random' && !x.ref && x.args[0] && x.args[0].k==='num' && !x.args[0].f
      && Number.isInteger(x.args[0].v) && x.args[0].v>0 && x.args[0].v<65536;
    const has=x=>!!x && (lit(x) || (x.k==='bin' && (has(x.a) || has(x.b))) || (x.k==='neg' && has(x.e)));
    if(!has(e)) return null;
    // The expression in the order the CS stores it: operands, then the operator. A unary minus is `-1 *` (r12 row 3) where a Random
    // is under it; any other is one operand.
    const post=(x, out)=>{
      if(x && x.k==='bin'){ post(x.a, out); post(x.b, out); out.push({op:x.op}); }
      else if(x && x.k==='neg' && has(x.e)){ out.push({leaf:{k:'num', v:-1}}); post(x.e, out); out.push({op:'*'}); }
      else out.push({leaf:x});
      return out;
    };
    // What the game does differently, said once in the Log (`asRead`); an error the expression ends in says itself as it stops the script.
    const why=[];
    let changed=false;
    // One run of operands and operators as the reader takes it: {items, cut (it ended at a Random under 256), dropped (anything
    // after it was lost), n (that Random's maximum)}.
    const read=items=>{
      for(let i=0;i<items.length;i++){
        const x=items[i].leaf; if(!lit(x)) continue;
        const n=x.args[0].v, lo=n&0xff, hi=n>>8;
        if(!lo){
          changed=true; items=items.slice();
          items[i]={leaf:{k:'fail', why:'Random '+n+': a multiple of 256, the game reads a maximum of 0, an integer divide fault (DIVIDEBYZERO)'}};
          return {items, cut:false};
        }
        if(hi<0x20 && hi!==4 && (this.RANDOM_WIDE.includes(lo) || (cond && n===67))){
          changed=true;
          why.push('Random '+n+': the game rolls 0 to '+(1023+lo)+' for this maximum, not 0 to '+(n-1)
            +(cond? '; what an if or while reads after it is not known, Play reads the rest as any condition' : ''));
          items=items.slice(); items[i]={leaf:{k:'fn', ref:null, name:'random', s:x.s, as:(x.s||'Random')+' '+n, args:[{k:'num', v:lo|0x400}]}};   // `as`: as written, for `rcText`
          continue;
        }
        if(!hi){ const dropped=i+1<items.length; if(dropped) changed=true; return {items:items.slice(0, i+1), cut:true, dropped, n}; }
      }
      return {items, cut:false};
    };
    // Back to an expression. More than one value left over is the game's expression error, which stops the script.
    const build=r=>{
      const st=[];
      for(const it of r.items){ if(it.leaf) st.push(it.leaf); else { const b=st.pop(), a=st.pop(); st.push({k:'bin', op:it.op, a, b}); } }
      if(st.length===1) return st[0];
      return {k:'fail', why:'Random '+r.n+': under 256, the game ends the expression after it and is left with '+st.length+' values, an expression error'};
    };
    const CMP=['==','!=','<','>','<=','>='];
    let out;
    if(cond && e.k==='bin' && CMP.includes(e.op)){
      const L=read(post(e.a, []));
      if(L.cut){
        // The left side ends the condition: the comparator and the right side are gone.
        changed=true; out=build(L);
        if(out.k!=='fail') why.push('Random '+L.n+': under 256 in an if or while, the game drops everything after it, the comparison included, so the test is true whenever the roll is not 0');
      } else {
        const R=read(post(e.b, [])), b=build(R);
        if(R.dropped && b.k!=='fail') why.push('Random '+R.n+': under 256 on the right of an if or while, the game drops what follows it on that side');
        out={k:'bin', op:e.op, a:build(L), b};
      }
    } else {
      const A=read(post(e, []));
      out=build(A);
      if(A.dropped && out.k!=='fail') why.push('Random '+A.n+': under 256 in '+(cond? 'an if or while, the game drops everything after it' : 'a set, the game drops everything after it, so the variable gets the roll alone'));
    }
    return changed? {e:out, why:why.join('; ')} : null;
  },

  /* A condition's arithmetic as the game works it out (cs-ghidra/archive/r110_condition_reconversion.md §1, H; script_runtime.md). The
     CS stores each side of an `if`, `elseif` or `while` operands first (`a 1 +`); `set` evaluates those as they are, but the condition
     reader puts each side through the infix converter once more (call at 0x4fffcc; 0x478620), as if it were written out:
     - the operators are ordered again with no parentheses (they are gone): an operator waits behind one of the same level, so
       `a * 2 + 1` is a + 2 * 1, `( a + 1 ) * 2` a + 1 * 2, `a - 1 - 1` a - (1 - 1), `a * 3 / 2` a * (3 / 2) with whole numbers;
     - a minus is a sign when the last plain character before it is an operator or there is none (0x4787f3-0x478892: a variable
       or a function leaves that character alone, a number does not), so `f - g` leaves two values;
     - a local is written out with no space before it (0x478c95) and the reader joins it to the value before it: it is lost
       (`f + a`, `a + b`, `1 + a`).
     Values and operators that do not fit then are the evaluator's expression error (0x4790e0): the script stops for good. The
     Code Patch does not cure it (fix 141 changes how wide a function's bytes are here, not these), so there is no switch: Play
     does as the game does always, and says once a line where the game's answer differs from what is written. The same model as
     Script Edit's warning (editcore mwscript/check.rs `condition_arithmetic`, `reconvert`, `evaluate`), which this mirrors: a
     reordering that gives the same answer for every value (`a * 2 / 2` of a float) is not said, a side with `ref.var` is read as
     written (not judged), and so is a line Script Edit does not judge (`rcJudged`). Random's own reading (`gameRead`) comes first:
     its bytes are read as the stored side is copied into this second conversion (0x478e90 in 0x478620), and what is left of the
     side is converted (TODO.md "Condition arithmetic in the Runner"). */
  CMP:['==','!=','<','>','<=','>='],
  /** Whether Script Edit judges a condition line's arithmetic (check.rs `condition_arithmetic`, `condition_tokens`): not with a second
   *  `->` (read wrongly for its own reason, cs-ghidra/script_compiler.md, r108 §2), `<>`, or a minus glued to the word before it, or
   *  between two values glued to the word after it (`a -b`: the CS reads it as part of the word). Such a line is run as written. */
  rcJudged(line){
    let s=String(line||'').replace(/"[^"]*"?/g, '""');
    const semi=s.indexOf(';'); if(semi>=0) s=s.slice(0, semi);
    s=s.replace(/^\s*[A-Za-z]+/, '');   // the keyword
    if((s.match(/->/g)||[]).length>1 || s.includes('<>')) return false;
    const W=/[\p{L}\p{N}_.]/u;
    for(let i=0;i<s.length;i++){
      if(s[i]!=='-' || s[i+1]==='>') continue;
      if(i>0 && W.test(s[i-1])) return false;
      let j=i-1; while(j>=0 && /[\s,]/.test(s[j])) j--;
      if(j>=0 && (W.test(s[j]) || s[j]===')' || s[j]==='"') && W.test(s[i+1]||'')) return false;
    }
    return true;
  },
  /* Two forms the Construction Set compiles in silence and the game stops the script on for good (error 5, an expression error),
     found the way Script Edit finds them (editcore mwscript/check.rs `glued_sign` in `quirks`, and `advice`), so the Runner stops
     where Script Edit warns (cs-ghidra/archive/r108_compiler_leftovers.md §1, §2; script_runtime.md §3.1):
     - a minus glued to the value after it, with a value before it (`a-1`, `a -1`, `(a)-1`, `1-a`), in an if, elseif or while
       condition or a set's value: the infix converter (CS 0x486b60, its tokenizer 0x401221) ends a word before a `-` and takes
       the `-` as that value's sign, so two values are stored with no operator; the evaluator (0x4790e0) finds a value left
       over. `a - 1`, `a- 1`, `-1`, `a * -1`, `( -a )`, `a > -1` and `set a to-1` are not this. A minus after a Random is left to
       Random's own reading (`gameRead`), as Script Edit leaves it to its Random notes;
     - a bare name that is no local, global or function here and that another script declares (`bareStop`): compiled `V 01 00`
       (CS 0x560650), it ends a condition with no operand, error 5 (the game's 0x4790e0); as a set's target the value is
       stored nowhere (0x50554c), which `assign` already does (it logs setting neither a local nor a global).
     The stop comes at the line, when it is reached, as any expression error's: what ran before it in that run stands. A line
     with a glued minus is one Script Edit's condition arithmetic does not judge (`rcJudged`), so the stop is its only reading. */
  /** A line without its comment (`;` outside quotes), trimmed (check.rs `code_of`). */
  codeOf(line){
    const s=String(line||''); let quoted=false;
    for(let i=0;i<s.length;i++){ if(s[i]==='"') quoted=!quoted; else if(s[i]===';' && !quoted) return s.slice(0, i).trim(); }
    return s.trim();
  },
  /** `code` with every quoted span, its quotes too, blanked to spaces (check.rs `unquoted`). */
  unquoted(code){ let q=false; return Array.from(String(code)).map(ch=>{ if(ch==='"'){ q=!q; return ' '; } return q? ' ' : ch; }).join(''); },
  /** A line's first word as Script Edit takes it (lower case, commas after it dropped), and its code. */
  lineHead(line){ const code=this.codeOf(line); return {code, first:(code.toLowerCase().split(/\s+/)[0]||'').replace(/,+$/, '')}; },
  /** The first minus glued to a value with a value before it in an if, elseif or while condition or a set's value, as written
   *  (check.rs `glued_sign`, line for line), or null. */
  gluedSign(line){
    const {code, first}=this.lineHead(line);
    const u=this.unquoted(code);
    let text;
    if(first==='set'){ const m=/^\s*set\s+.+?\s+to\s/i.exec(u); if(!m) return null; text=u.slice(m[0].length); }   // `set x to-1` is not this
    else if(first==='if' || first==='elseif' || first==='while') text=u.trimStart().slice(first.length);
    else return null;
    const c=Array.from(text.replace(/->/g, '  '));
    const word=ch=>!!ch && /^[\p{Alphabetic}\p{N}_.]$/u.test(ch);
    for(let i=0;i<c.length;i++){
      if(c[i]!=='-' || !word(c[i+1])) continue;
      let j=i-1; while(j>=0 && (/^\s$/u.test(c[j]) || c[j]===',')) j--;
      if(j<0) continue;
      // Where the value before the minus starts: its word, or the `(` that pairs with its `)`.
      let start;
      if(c[j]===')'){ let depth=0, at=j; for(;;){ if(c[at]===')') depth++; else if(c[at]==='(') depth--; if(!depth || !at) break; at--; } start=at; }
      else if(word(c[j])){ start=j; while(start>0 && word(c[start-1])) start--; }
      else continue;
      const before=c.slice(start, j+1).join('');
      // A number's exponent (`1e-3`) is not this (TODO.md "A minus glued to a value").
      if(/^\d/.test(before) && /[eE]$/.test(before)) continue;
      if(c.slice(0, i).join('').toLowerCase().split(/[^\p{Alphabetic}\p{N}]/u).includes('random')) return null;
      let end=i+1; while(end<c.length && word(c[end])) end++;
      return c.slice(start, end).join('');
    }
    return null;
  },
  /** A `stop` node for a line with a glued minus (`gluedSign`), evaluated in place of the condition or the set's value; else null. */
  gluedStop(line, at){
    const form=this.gluedSign(line); if(form==null) return null;
    const place=at==='set'? 'a set' : at==='elseif'? 'an elseif' : at==='while'? 'a while' : 'an if';
    return {k:'stop', why:'\''+form+'\' in '+place+': a minus glued to the value after it, with a value before it, is read as that value\'s sign, so the Construction Set compiled two values with no operator between them; the game finds a value left over, an expression error (write a space after the minus)'};
  },
  KEYWORDS:['begin', 'end', 'short', 'long', 'float', 'if', 'elseif', 'else', 'endif', 'while', 'endwhile', 'set', 'return'],
  /** The bare names of an if, elseif, while or set line where Script Edit looks for another script's local (check.rs `advice`):
   *  a word with no dot and no `->` after it, after `(`, a comparator, an operator, `to` or `set`, the first place of each name
   *  only, with what it is there: 'cond', 'target' (a set's) or 'value' (in a set's value). The functions and keywords the
   *  Runner knows are left out here; a local, a global and another script's locals are asked as it runs (`bareStop`). */
  bareNames(line){
    const {code, first}=this.lineHead(line);
    if(!['set', 'if', 'elseif', 'while'].includes(first)) return [];
    const toks=this.unquoted(code).match(/->|==|!=|<=|>=|[<>+\-*/()]|[\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}.]+/gu)||[];
    const OPS=['(', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/'];
    const out=[], seen=new Set();
    toks.forEach((tok, i)=>{
      const low=tok.toLowerCase(), prev=i? toks[i-1].toLowerCase() : '';
      const word=/^[\p{Alphabetic}_]/u.test(low) && !low.includes('.');
      if(!word || !i || !(OPS.includes(prev) || prev==='to' || prev==='set') || toks[i+1]==='->' || seen.has(low)) return;
      if(this.EXPR[low]!=null || this.STMT[low]!=null || (this.FAMILY && this.FAMILY[low]) || this.KEYWORDS.includes(low)) return;
      seen.add(low);
      out.push({low, s:tok, role:first!=='set'? 'cond' : prev==='set'? 'target' : 'value'});
    });
    return out;
  },
  /** The id of a script the Runner has read, other than `own`, that declares `low` as a local; null for none. Only the scripts
   *  loaded so far are known (the scene's and those started), not the whole load order as Script Edit's (TODO.md "A bare
   *  name that is only another script's local"). */
  _ownV:0,
  localOwner(low, own){
    if(!this._ownIx || this._ownAt!==this._ownV || this._ownOf!==this.parsed){
      this._ownIx=new Map(); this._ownAt=this._ownV; this._ownOf=this.parsed;
      for(const [k, p] of this.parsed) for(const l of (p && Array.isArray(p.locals)? p.locals : [])){
        const n=String(l.name||'').toLowerCase(); if(!n) continue;
        if(!this._ownIx.has(n)) this._ownIx.set(n, []);
        this._ownIx.get(n).push(String(p.id||k));
      }
    }
    for(const id of this._ownIx.get(low)||[]) if(id.toLowerCase()!==own) return id;
    return null;
  },
  /** A bare name (`bareNames`) that is no local of this run and no global, and that another script declares: in a condition the
   *  script stops (error 5); in a set's value it is taken to stop as well (a guess: TODO.md "A bare name that is only another
   *  script's local"); as a set's target nothing is stopped (`assign` stores it nowhere). A dialogue result's own are the
   *  speaker's locals. */
  bareStop(list, ctx){
    const run=ctx.run||{}, L=run.locals, own=String(run.script||'').toLowerCase();
    for(const b of list){
      if(b.role==='target' || (L && L.has(b.low)) || this.global(b.low)) continue;
      const from=this.localOwner(b.low, own); if(!from) continue;
      throw new Error(b.s+' is not declared in this script, another script ('+from+') declares it: the Construction Set compiled it as a variable of no script, and the game '
        +(b.role==='cond'? 'stops the script when it reads the condition, an expression error' : 'is taken to stop the script reading it in a set\'s value, as in a condition (not read in the game)')
        +' (declare it here, or write '+from+'.'+b.s+')');
    }
  },
  /** The expression a condition (`h`: an if's branch or a while) evaluates: Random as the unpatched game reads it back (`gameRead`, said
   *  once; as written with fix 141 on), then each side as the second conversion leaves it (`reconvert`), said once a line when its answer
   *  differs from what is written. Kept on `h` while fix 141's switch and, in a dialogue result, the speaker's locals stay the same. */
  condRead(h, ctx){
    if(h.line) ctx.line=h.line;
    // A bare name that only another script declares stops the script before anything else is read (`bareStop`).
    if(h.bare && h.bare.length) this.bareStop(h.bare, ctx);
    const p=this.patched(141);
    let e=h.cond;
    if(h.game && !p){
      const k='r141|'+(ctx.run && ctx.run.script)+'|'+h.game.why;
      if(h.game.why && !this._logged.has(k)){ this._logged.add(k); this.say(ctx.run && ctx.run.script, 'warn', h.game.why+(typeof WgCodePatch==='object'? WgCodePatch.note(141) : '')); }
      e=h.game.e;
    }
    const L=(ctx.run && ctx.run.locals) || new Map();
    const key=(p? 'p' : 'u')+(ctx.dialogue? '|'+[...L].map(([n, l])=>n+':'+l.kind).join(',') : '');
    let c=h._rc;
    if(!c || c.key!==key){ c=h._rc={key, ...(h.judged===false? {e, why:''} : this.reconvert(e, h.at||'if', n=>{ const l=L.get(n); return l? l.kind : null; }))}; }
    if(c.why){
      const k='r110|'+(ctx.run && ctx.run.script)+'|'+(h.line||ctx.line);
      if(!this._logged.has(k)){ this._logged.add(k); this.say(ctx.run && ctx.run.script, 'warn', 'line '+(h.line||ctx.line)+': '+c.why); }
    }
    return c.e;
  },
  /** A condition after the reader's second conversion of each side: {e: the expression to evaluate, why: what Play says, '' when the
   *  answer is what is written}. A side whose values and operators no longer fit is a `stop` node: its evaluation stops the script.
   *  `kind(name)` is a local's kind (short, long, float), null for a name that is no local. */
  reconvert(e, at, kind){
    const place=at==='elseif'? 'an elseif' : at==='while'? 'a while' : 'an if';
    const isCmp=x=>x && x.k==='bin' && this.CMP.includes(x.op);
    const sides=isCmp(e)? [e.a, e.b] : [e];
    const arith=x=>!!x && (x.k==='neg' || (x.k==='bin' && !this.CMP.includes(x.op)));
    const any=(x, f)=>!!x && (f(x) || (x.k==='bin' && (any(x.a, f) || any(x.b, f))) || (x.k==='neg' && any(x.e, f)));
    // A value: {node, kind: 'num' a plain character, 'local' written out glued on, 'other' (a function, a global, `ref->`) neither}.
    const valKind=x=>x.k==='num'? 'num' : (x.k==='var' && !x.ref && kind(x.name)!=null)? 'local' : 'other';
    // Test values, as Script Edit's (check.rs `condition_tokens`): a number its own, the locals by first appearance then the rest,
    // nine bases (and a half for a float); a function or a global a float (r12 row 2; TODO.md "Condition arithmetic" (2)).
    const order=[], seen=new Set();
    const walk=x=>{ if(!x) return; if(x.k==='bin'){ walk(x.a); walk(x.b); } else if(x.k==='neg') walk(x.e); else if(x.k!=='num') order.push(x); };
    for(const sd of sides) walk(sd);
    const keyOf=x=>this.rcText(x).toLowerCase();
    const tests=new Map();
    const BASE=[7, 3, 12, 5, 11, 2, 9, 4, 13];
    const give=(x, whole)=>{ const k=keyOf(x); if(tests.has(k)) return; const n=tests.size, h=whole? 0 : 0.5; tests.set(k, [BASE[(n*3)%9]+h, BASE[(n*3+1)%9]+h, BASE[(n*3+2)%9]+h]); };
    for(const x of order) if(valKind(x)==='local' && !seen.has(keyOf(x))){ seen.add(keyOf(x)); give(x, kind(x.name)!=='float'); }
    for(const x of order) if(valKind(x)!=='local') give(x, false);
    const leaf=x=>{
      const vk=valKind(x);
      if(vk==='num') return {leaf:x, kind:vk, test:[x.v, x.v, x.v], whole:!x.f, text:this.rcText(x)};
      return {leaf:x, kind:vk, test:tests.get(keyOf(x)), whole:vk==='local' && kind(x.name)!=='float', text:this.rcText(x)};
    };
    // The CS's operands-first form; a unary minus is `-1 *` (r12 row 3; TODO.md "Condition arithmetic" (3)).
    const post=(x, out)=>{
      if(x.k==='bin'){ post(x.a, out); post(x.b, out); out.push({op:x.op}); }
      else if(x.k==='neg'){ out.push(leaf({k:'num', v:-1})); post(x.e, out); out.push({op:'*'}); }
      else out.push(leaf(x));
      return out;
    };
    const prec=op=>op==='*' || op==='/'? 2 : 1;
    // The second conversion (check.rs `reconvert`).
    const again=input=>{
      const level=t=>t.sign? 3 : t.op? prec(t.op) : 0;
      const out=[], ops=[];
      let plainIsOp=true;
      for(const t of input){
        if(t.leaf){
          if(t.kind==='num') plainIsOp=false;
          // TODO.md "Condition arithmetic" (1): a local written out right after an operator is taken as lost too.
          if(t.kind!=='local' || !out.length) out.push(t);
        } else if(t.op==='-' && plainIsOp) ops.push({sign:true});
        else {
          while(ops.length && level(ops[ops.length-1])>level(t)) out.push(ops.pop());
          ops.push(t); plainIsOp=true;
        }
      }
      while(ops.length) out.push(ops.pop());
      return out;
    };
    // Worked out on the test values (check.rs `evaluate`): whole numbers stay whole, int / int truncates; null where it does not fit.
    const work=list=>{
      const st=[], wrap=(s, c)=>c? '( '+s+' )' : s;
      for(const t of list){
        if(t.leaf){ st.push({v:t.test, w:t.whole, s:t.text, c:false}); continue; }
        if(t.sign){ const a=st.pop(); if(!a) return null; st.push({v:a.v.map(x=>-x), w:a.w, s:'-'+wrap(a.s, a.c), c:false}); continue; }
        const b=st.pop(), a=st.pop(); if(!a || !b) return null;
        const w=a.w && b.w;
        const v=a.v.map((x, i)=>{ const y=b.v[i]; return t.op==='+'? x+y : t.op==='-'? x-y : t.op==='*'? x*y : w? Math.trunc(x/y) : x/y; });
        st.push({v, w, s:wrap(a.s, a.c)+' '+t.op+' '+wrap(b.s, b.c), c:true});
      }
      return st.length===1? st[0] : null;
    };
    // Back to an expression for `val`; null where it does not fit.
    const build=list=>{
      const st=[];
      for(const t of list){
        if(t.leaf) st.push(t.leaf);
        else if(t.sign){ if(!st.length) return null; st.push({k:'neg', e:st.pop()}); }
        else { const b=st.pop(), a=st.pop(); if(!a || !b) return null; st.push({k:'bin', op:t.op, a, b}); }
      }
      return st.length===1? st[0] : null;
    };
    const tail='(the Morrowind Code Patch does not change this; work it out with a set on the line before and test that variable)';
    const why=[];
    const done=sides.map(sd=>{
      // Nothing to convert, `ref.var` (not judged), a comparison inside a side, or Random's error (it stops the script itself): as written.
      if(!arith(sd) || any(sd, x=>x.k==='remote' || x.k==='fail' || x.k==='stop' || isCmp(x))) return sd;
      const stored=post(sd, []);
      const meant=work(stored), list=again(stored), got=work(list), written=this.rcText(sd);
      if(!got){
        return {k:'stop', why:written+' in '+place+': the game converts a condition\'s arithmetic a second time, and this one is left with values and operators that do not fit, an expression error '+tail};
      }
      const differs=meant && got.v.some((g, i)=>{ const m=meant.v[i]; return isFinite(g) && isFinite(m)? Math.abs(g-m)>1e-9*Math.max(Math.abs(m), 1) : isFinite(g)!==isFinite(m); });
      if(differs) why.push(written+' in '+place+': the game converts a condition\'s arithmetic a second time and works out '+got.s+' instead, a wrong answer with no error; Play does as the game does '+tail);
      return build(list) || sd;
    });
    return {e:isCmp(e)? {k:'bin', op:e.op, a:done[0], b:done[1]} : done[0], why:why.join('; ')};
  },
  /** An expression as text, its parentheses only where they are needed (`reconvert`'s messages). */
  rcText(x){
    if(!x) return '';
    const prec=op=>op==='*' || op==='/'? 2 : this.CMP.includes(op)? 0 : 1;
    switch(x.k){
      case 'num': return x.f && Number.isInteger(x.v)? x.v.toFixed(1) : String(x.v);
      case 'str': return '"'+x.v+'"';
      case 'word': return String(x.v);
      case 'var': return (x.ref? x.ref+'->' : '')+(x.s||x.name);
      case 'remote': return x.ref+'.'+x.name;
      case 'fn': return x.as || [(x.ref? x.ref+'->' : '')+(x.s||x.name), ...x.args.map(a=>a && a.k==='bin'? '( '+this.rcText(a)+' )' : this.rcText(a))].join(' ');
      case 'neg': return '-'+(x.e && x.e.k==='bin'? '( '+this.rcText(x.e)+' )' : this.rcText(x.e));
      case 'bin': {
        const p=prec(x.op);
        const l=x.a && x.a.k==='bin' && prec(x.a.op)<p? '( '+this.rcText(x.a)+' )' : this.rcText(x.a);
        const r=x.b && x.b.k==='bin' && (prec(x.b.op)<p || (prec(x.b.op)===p && (x.op==='-' || x.op==='/')))? '( '+this.rcText(x.b)+' )' : this.rcText(x.b);
        return l+' '+x.op+' '+r;
      }
    }
    return '';
  },

  /* ---- running ------------------------------------------------------------------------- */

  script(id){
    const k=String(id||'').toLowerCase();
    if(!this.parsed.has(k)) return null;
    return this.parsed.get(k);
  },
  /** One frame of every running script. */
  frame(dt){
    this._dt=dt; this._frameN++;
    const P=typeof WgPerf==='object'? WgPerf : null, t0=performance.now();
    // Debug.toggleMWScript from a Lua script (74_wg_lua.js `debug`): no MWScript runs while it is off.
    if(!this.mwDebugOff){
      for(const g of this.globalRun.values()) this.runOne(g, null);
      // A disabled object's script runs on (it is how a lamp turns itself back on).
      // As the game (r22 row 26): a deleted reference (SetDelete) runs no script; a merely disabled one still does.
      // Only the references of the cells loaded: the room indoors, the 3x3 about the grid's centre outdoors
      // (`executeReferenceScripts` 0x48ac30, cs-ghidra/world_and_cells.md 4). A cell left keeps its references and their
      // locals; their scripts stop, and go on when it is loaded again.
      const on=this.scriptCells();
      this.cellsChanged(on);
      for(const it of this.inst.values()) if(this.runsNow(it, on)) this.runOne(it, it);
    }
    const t1=performance.now();
    if(P) P.add('mwscript', t1-t0);
    // A menu up in Play (the dialogue window): scripts run with MenuMode on, the world holds still (r52 3: time stops).
    // With Lua mods in Play (95_wg_play_lua.js) their scripts run on meanwhile, and may keep the world going or hold it.
    const menus=(typeof WgTalk==='object' && WgTalk.holds()) || (typeof WgMenus==='object' && WgMenus.holds());
    if(typeof WgPlayLua==='object'? WgPlayLua.stands(menus, dt) : menus){ this._mwNow.clear(); this.keepLive(); return; }
    for(const k of new Set([...this._mwNow.keys(), ...this.mwCost.keys()])) this.mwCost.set(k, (this.mwCost.get(k)||0)*0.9+(this._mwNow.get(k)||0)*0.1);
    this._mwNow.clear();
    // OpenMW Lua (74_wg_lua.js), against the same scene.
    if(typeof WgLua==='object') WgLua.frame(dt);
    if(typeof WgPlayLua==='object') dt=WgPlayLua.scaled(dt);   // world.setSimulationTimeScale
    // Tools → HTN AI's Preview run (82_wg_htn.js): its actor's next step, before the AI moves it.
    if(typeof WgHtn==='object' && WgHtn.run) WgHtn.frame(dt);
    const t2=performance.now();
    this.actorsFrame(dt);
    this.spellsFrame(dt);
    if(typeof WgMagic==='object') WgMagic.frame(this, dt);   // the effects kept on actors (93_wg_magic.js)
    this.boltsFrame(dt);
    if(P){ P.add('ai', performance.now()-t2); P.count('actors', this.actors.size); }
    this.animsFrame();
    this.loopsFrame();
    if(this._dirtyAI && performance.now()-this._lastRebuild>1500){ this._dirtyAI=false; this._dirtyScene=true; }
    /* A change to what they play is drawn once it has lasted 300 ms: a group played once and
       played again by its script the next frame (the mist's) is gone for a frame between. */
    if(this._dirtyAnim || this._animSince){
      this._dirtyAnim=false;
      const t=performance.now();
      if(this.animSig()===this._animSigDrawn) this._animSince=0;
      else if(!this._animSince) this._animSince=t;
      else if(t-this._animSince>=300){ this._animSince=0; this._dirtyScene=true; }
    }
    if(this._dirtyScene && typeof WgPlaySpawn==='object') WgPlaySpawn.sync();   // Play: at once, in place
    if(this._dirtyScene) this.flushScene();
    this.keepLive();
  },
  /** Once the scene has been drawn again, every live actor put straight where the scripts
   *  have it: a drawing takes where each stood when it began, and they walk on meanwhile -
   *  left alone, each snapped back until its next step (Static: "the movement rubberbands"). */
  keepLive(){
    const L=App._liveRefs;
    if(!L || L===this._liveSeen) return;
    this._liveSeen=L;
    if(this._warmWant) for(const k of [...this._warmWant]) if(L.has(k)){ this._warmWant.delete(k); this.warm(k); }
    if(typeof previewMoveRef!=='function') return;
    for(const [k, m] of this.moved){
      if(!m.pos || !L.has(k)) continue;
      const r=this.refByKey(k);
      previewMoveRef(k, m.pos, m.rot || (r && r.rot) || [0,0,0], m.scale!=null? m.scale : ((r && r.scale) || 1));
    }
  },
  runOne(run, self){
    const name=String(run.script||'').toLowerCase();
    if(this.mwOff.has(name) || this.dead.has(name)) return;
    // A script inside PlayBink waits for its video (`binkWait`): the call has not returned yet.
    if(run.binkWait) return;
    const sc=this.script(run.script);
    if(!sc || sc.error) return;
    if(!run.locals){ run.locals=new Map(); for(const l of sc.locals) run.locals.set(l.name, {kind:l.kind, v:0}); }
    const ctx={run, self, sc, steps:0, line:0, pos:[], depth:0, resume:run.resume||null};
    run.resume=null;
    const t0=performance.now();
    try{ this.block(sc.body, ctx); }
    catch(e){
      if(e && e.bink) this.binkWait(run, self, e);
      else if(e!==this.RETURN){
        // As the game: an errored script is dead for the session, for every ref using it (r12 row 17). Said once.
        const msg=String(e && e.message || e)+(ctx.line? ' (line '+ctx.line+')' : '');
        this.dead.set(name, msg);
        this.say(run.script, 'error', msg+' - the game stops this script for the rest of the session, every object using it');
        this.mwErr.set(name, (this.mwErr.get(name)||0)+1);
      }
    }
    // Wraithguard: each script's time a frame, all its instances (the Scripts panel's cost column).
    this._mwNow.set(name, (this._mwNow.get(name)||0)+performance.now()-t0);
  },
  /** Each MWScript's errors, and its time a frame (ms, smoothed), by lowercased name (Static 2026-11-23). */
  mwErr:new Map(), mwCost:new Map(), _mwNow:new Map(),
  /** Scripts the game would have killed (lowercased id -> why): never run again until Reset (r12 row 17). */
  dead:new Map(),
  /** The locals of a script stopped by StopScript, by id: StartScript takes them back (r12 row 20). */
  _kept:new Map(),
  RETURN:{},
  /* Static 2026-11-23 (the Preview's report: "MWScript 163.8 ms a frame"): `Return` is a value
     handed back up the blocks, not a thrown one - most object scripts return early every frame
     (`if ( MenuMode ) return`), and a throw per script per frame is costly. `block` answers
     true when the script returned. */
  /* Where the run stands is kept as it goes (`ctx.pos`: at each depth the statement and, in an `if`, the branch taken), so a
     script stopped inside PlayBink goes on from the statement after it once the video ends (`ctx.resume`, the path of
     the PlayBink call: the branches it was in are entered again without their conditions asked, as the game's
     interpreter simply carries on from where it was, cs-ghidra/archive/r50_play_research.md 1.2). */
  block(list, ctx, depth){
    depth=depth|0;
    if(!ctx.pos) ctx.pos=[];   // a caller's own context (a dialogue result, 95_wg_play_talk.js `runResult`) has none
    let from=0;
    const r=ctx.resume && ctx.resume[depth];
    if(r){
      from=r.i+1;
      if(depth>=ctx.resume.length-1) ctx.resume=null;   // the PlayBink itself: it has returned
      else {
        const s=list[r.i];
        ctx.pos[depth]={i:r.i, b:r.b}; ctx.depth=depth;
        if(s && s.k==='if' && s.branches[r.b]){ if(this.block(s.branches[r.b].body, ctx, depth+1)) return true; }
        else if(s && s.k==='while'){ if(this.block(s.body, ctx, depth+1)) return true; if(this.whileLoop(s, ctx, depth)) return true; }
        ctx.resume=null;
      }
    }
    for(let i=from;i<list.length;i++){
      const s=list[i];
      ctx.line=s.line||ctx.line;
      ctx.pos[depth]={i, b:-1}; ctx.depth=depth;
      if(++ctx.steps>20000) throw new Error('more than 20000 steps in one frame (a loop that never ends? the game would hang here, the Preview stops it)');
      switch(s.k){
        case 'set': if(s.bare) this.bareStop(s.bare, ctx); this.assign(s.target, this.val(this.asRead(s.expr, s.game, ctx), ctx), ctx); break;
        case 'if': for(let b=0;b<s.branches.length;b++){ const br=s.branches[b]; if(br.cond==null || this.val(this.condRead(br, ctx), ctx)){ ctx.pos[depth].b=b; if(this.block(br.body, ctx, depth+1)) return true; break; } } break;
        case 'while': if(this.whileLoop(s, ctx, depth)) return true; break;
        case 'return': return true;
        case 'call': this.call(s, ctx); break;
      }
    }
    return false;
  },
  /** A `while`: its body for as long as the condition holds (true when the script returned inside it). */
  whileLoop(s, ctx, depth){
    let n=0;
    while(this.val(this.condRead(s, ctx), ctx)){
      if(++n>10000) throw new Error('a while loop ran 10000 times in one frame (line '+s.line+'): the game would hang here, the Preview stops it');
      ctx.pos[depth]={i:ctx.pos[depth].i, b:-1};
      if(this.block(s.body, ctx, depth+1)) return true;
    }
    return false;
  },
  /** PlayBink (cs-ghidra/archive/r50_play_research.md 1.2): the call does not return until the video ends or is skipped. The world stands
   *  meanwhile (`WgVideo.covers`); the script waits, then goes on from the next statement the same frame the video ends. */
  binkWait(run, self, e){
    run.binkWait=true;
    const go=()=>{
      run.binkWait=false;
      if(!this.on) return;
      run.resume=e.path;
      this.runOne(run, self);
    };
    Promise.resolve(WgVideo.play(e.file, {esc:e.esc, pauseMusic:true})).then(go, go);
  },
  num(v){ return typeof v==='number'? v : (+v||0); },
  FLT_MAX:3.4028235e38,
  isF(k){ return k==='float' || k==='f'; },
  /** Whether an expression is a float, as the game tags its stack (r12 rows 1-2): a literal with a dot,
   *  a float variable, any function's result, or an operation with a float in it; the rest are ints. */
  floaty(e, ctx){
    if(!e) return false;
    switch(e.k){
      case 'num': return !!e.f;
      case 'neg': return this.floaty(e.e, ctx);
      case 'bin': return ['+','-','*','/'].includes(e.op) && (this.floaty(e.a, ctx) || this.floaty(e.b, ctx));
      case 'fn': return true;
      case 'var': case 'remote': return this.varFloat(e.ref, e.name, ctx);
    }
    return false;
  },
  varFloat(ref, name, ctx){
    if(ref){ const it=this.firstOf(ref), run=it || this.globalRun.get(ref); const l=run && run.locals && run.locals.get(name); return !!l && this.isF(l.kind); }
    const l=ctx.run.locals && ctx.run.locals.get(name); if(l) return this.isF(l.kind);
    const g=this.global(name); if(g) return this.isF(g.kind);
    return name in this.EXPR;
  },
  /** + - * / on the game's tagged values: int op int is 32-bit and / truncates; a zero divisor kills the script. */
  arith(e, op, a, b, ctx){
    a=this.num(a); b=this.num(b);
    const f=this.floaty(e.a, ctx) || this.floaty(e.b, ctx);
    if(op==='/'){
      if(b===0) throw new Error('division by zero (DIVIDEBYZERO)');
      return f? a/b : Math.trunc(a/b)|0;
    }
    if(f) return op==='+'? a+b : op==='-'? a-b : a*b;
    return op==='+'? (a+b)|0 : op==='-'? (a-b)|0 : Math.imul(a, b);
  },
  /** A value as a variable of this kind stores it (r12 rows 5-6): a short its low 16 bits, a long 32, a float 32-bit. */
  fit(kind, x){
    if(this.isF(kind)) return Math.fround(x);
    x=Math.trunc(x)||0;
    return kind==='short' || kind==='s'? (x<<16)>>16 : x|0;
  },
  val(e, ctx){
    if(!e) return 0;
    switch(e.k){
      case 'num': return e.v;
      case 'str': return e.v;
      case 'word': return e.v;
      case 'neg': return -this.num(this.val(e.e, ctx));
      case 'bin': {
        const a=this.val(e.a, ctx), b=this.val(e.b, ctx);
        if(typeof a==='string' || typeof b==='string'){ const x=String(a).toLowerCase(), y=String(b).toLowerCase(); return e.op==='=='? +(x===y) : e.op==='!='? +(x!==y) : 0; }
        switch(e.op){
          case '+': case '-': case '*': case '/': return this.arith(e, e.op, a, b, ctx);
          case '==': return +(a===b); case '!=': return +(a!==b); case '<': return +(a<b); case '>': return +(a>b);
          case '<=': return +(a<=b); case '>=': return +(a>=b);
        }
        return 0;
      }
      case 'var': return this.read(e.ref, e.name, ctx);
      case 'remote': return this.readRemote(e.ref, e.name, ctx);
      case 'fn': return this.fn(e, ctx);
      // The unpatched game's error on reading a Random back (`gameRead`): the script stops.
      case 'fail': throw new Error(e.why+(typeof WgCodePatch==='object'? WgCodePatch.note(141) : ''));
      // The condition reader's second conversion left values and operators that do not fit (`reconvert`): the script stops.
      case 'stop': throw new Error(e.why);
    }
    return 0;
  },
  read(ref, name, ctx){
    if(ref) return this.readRemote(ref, name, ctx);
    const l=ctx.run.locals.get(name); if(l) return l.v;
    // A global is a 32-bit float whatever its kind; a short or long one is cut toward zero as it is read (0x479743, r107 §2).
    const g=this.global(name); if(g) return this.isF(g.kind)? g.v : Math.trunc(g.v);
    // A bare word that is neither: a function with no arguments, or an id.
    if(name in this.EXPR) return this.fn({name, args:[]}, ctx);
    return name;
  },
  /** `ref.var` read. Through a reference whose script runs: its local. Through a global script's id with no
   *  reference, the unpatched game reads with "the running script's block" on (cs-ghidra/archive/r33.md, the evaluator's 'M'
   *  operand; the Morrowind Code Patch's fix 164 turns it off): the READING script's own local of the same type at the
   *  same place (the target's n-th float gives the reader's n-th float), 0 when the reader has no such local. Writing
   *  works (`assign`). Logged once per name. */
  /** Whether the Preview's switch for the Code Patch's fix `n` is on (19_wg_codepatch.js; off: the unpatched game). */
  patched(n){ return typeof WgCodePatch==='object' && WgCodePatch.on(n); },
  /** The expression a `set`, `if`, `elseif` or `while` evaluates: as the unpatched game reads it back (`game`, from `gameRead`), said once
   *  in the Log, or as written with the Code Patch's fix 141 switched on (or when the game reads it as written). */
  asRead(e, game, ctx){
    if(!game || this.patched(141)) return e;
    const k='r141|'+(ctx.run && ctx.run.script)+'|'+game.why;
    if(game.why && !this._logged.has(k)){ this._logged.add(k); this.say(ctx.run && ctx.run.script, 'warn', game.why+(typeof WgCodePatch==='object'? WgCodePatch.note(141) : '')); }
    return game.e;
  },
  readRemote(ref, name, ctx){
    const it=this.firstOf(ref);
    if(it && it.locals && it.locals.has(name)) return it.locals.get(name).v;
    const run=!it && this.globalRun.get(ref);
    // Fix 164 switched on: the global script's own local.
    if(run && run.locals && run.locals.has(name) && this.patched(164)) return run.locals.get(name).v;
    if(run && run.locals && run.locals.has(name)){
      const want=run.locals.get(name), same=k=>(this.isF(k)? 'f' : k)===(this.isF(want.kind)? 'f' : want.kind);
      const at=[...run.locals.values()].filter(l=>same(l.kind)).indexOf(want);
      const mine=ctx && ctx.run && ctx.run.locals? [...ctx.run.locals.entries()].filter(([, l])=>same(l.kind))[at] : null;
      const k='remote:'+ref+'.'+name;
      if(!this._logged.has(k)){ this._logged.add(k); this.say(ctx && ctx.run && ctx.run.script, 'warn', ref+'.'+name+' reads '+(mine? 'this script\'s own '+mine[0] : '0 (this script has no local in its place)')+': the unpatched game reads a global script\'s local through its id from the reading script'+(typeof WgCodePatch==='object'? WgCodePatch.note(164) : '')); }
      return mine? mine[1].v : 0;
    }
    return 0;
  },
  global(name){
    const k=String(name).toLowerCase();
    if(k==='gamehour'){ const h=$('#p_hour'); return {v:h? +h.value : 12, kind:'float'}; }
    if(k==='day') return {v:this.state.day, kind:'short'};
    if(k==='month') return {v:this.state.month, kind:'short'};
    if(k==='year') return {v:this.state.year, kind:'short'};
    return this.state.globals.get(k)||null;
  },
  assign(t, v, ctx){
    v=this.num(v);
    const fit=(kind, x)=> this.fit(kind, x);
    if(t.ref){
      const it=this.firstOf(t.ref) || this.globalRun.get(t.ref);
      if(it && it.locals && it.locals.has(t.name)){ const l=it.locals.get(t.name); l.v=fit(l.kind, v); }
      return;
    }
    const l=ctx.run.locals.get(t.name);
    if(l){ l.v=fit(l.kind, v); return; }
    const k=t.name;
    if(k==='gamehour'){ const h=$('#p_hour'); if(h){ h.value=String(((v%24)+24)%24); h.dispatchEvent(new Event('input')); } return; }
    if(k==='day'){ this.state.day=Math.trunc(v); this.drawState(); return; }
    if(k==='month'){ this.state.month=Math.trunc(v); this.drawState(); return; }
    if(k==='year'){ this.state.year=Math.trunc(v); this.drawState(); return; }
    const g=this.state.globals.get(k);
    // Every global is stored as a 32-bit float, whatever its kind and uncut (0x502db5, r107 §2): a long over 16777216 loses
    // its last digits, and a short or long one is cut toward zero only where an expression reads it (`read`).
    if(g){ g.v=Math.fround(v); this.drawState(); return; }
    this.say(ctx.run.script, 'warn', 'sets '+t.name+', which is neither a local nor a global');
  },
  /** The scene object a script's `ref->` names: its own reference, the player, or the
   *  first loaded reference of that id (as the game takes it). */
  firstOf(ref){
    if(!ref) return null;
    // An index by id, made again when the scripted objects change (`_instV`, or their count):
    // asked for every `ref->` of every script every frame, it was a walk over all of them.
    if(this._firstV!==this._instV || this._firstN!==this.inst.size){
      this._firstV=this._instV; this._firstN=this.inst.size; this._firstIx=new Map();
      for(const it of this.inst.values()) if(!this._firstIx.has(it.id)) this._firstIx.set(it.id, it);
    }
    return this._firstIx.get(ref) || null;
  },
  _idOff:new Map(),   // ref id -> true (Disable) or false (Enable) given while no reference of it was loaded (`call`, `bindScene`)
  _instV:0, _bound:new Map(),   // name -> the object a script last found under it
  target(ref, ctx){
    if(!ref) return ctx.self;
    if(ref==='player') return {player:true};
    const it=this.firstOf(ref); if(it){ this._bound.set(ref, it); return it; }
    // An object of the scene without a script.
    const r=this.refById(ref);
    if(r){ const b={key:r.key, id:ref, ref:r}; this._bound.set(ref, b); return b; }
    // Named before and out of the loaded cells now: still that object, where it was (the game binds a script's references once).
    const was=this._bound.get(ref); if(was) return was;
    // The game binds `ref->` once and kills the script when no such object is placed (r12 row 21); here it is said, once.
    const k=ctx.run.script+'|ref|'+ref;
    if(!this._logged.has(k)){ this._logged.add(k); this.say(ctx.run.script, 'warn', ref+'-> is not in the scene (the game says "Unable to find referenced object" and stops the script)'); }
    return null;
  },
  /** A reference's lock now: what a script or a spell left (`locks`: over 0 locked at it, 0 or less unlocked with that
   *  size kept; `LOCK_0`, a half, locked at level 0), else the plugins' (`lock`, cs-ghidra/archive/r52_misc.md 9). `data`: whether it has lock data at all. */
  LOCK_0:0.5,
  lockState(t){
    const r=this.refOf(t), l=(r && r.lock) || (t && t._ref && t._ref.lock) || null;
    if(t && this.locks.has(t.key)){ const v=this.locks.get(t.key); return {locked:v>0, level:Math.trunc(Math.abs(v)), data:true}; }
    return l? {locked:!!l.locked, level:Math.abs(l.level|0), data:true} : {locked:false, level:0, data:false};
  },
  unlockRef(t){ const lv=this.lockState(t).level; const prev=this.locks.get(t.key); const mag=lv || (typeof prev==='number'? Math.abs(prev) : 0); this.locks.set(t.key, -mag); },
  /** Whether a menu is up, as MenuMode sees one (r12 row 27): a MessageBox with buttons, or the game's Dialogue window (the Dialogue window's In game tab). */
  menuOpen(){
    if(this.msg) return true;
    if(typeof WgMenus==='object' && WgMenus.holds()) return true;   // Play's menus (95_wg_play_menus.js)
    if(typeof WgTalk==='object' && WgTalk.open) return true;   // Play's dialogue window (95_wg_play_talk.js)
    return typeof WgDial==='object' && !!WgDial.E && !!WgDial.E.dial && !WgDial.E.dial.hidden && WgDial.view==='play';
  },
  /** The scene's references by key and by id, and the interior holding each, made again
   *  when the scene changes - another scene, or cells or references come or go (counted at
   *  most once a frame). The scripts and the AI ask these for every object every frame. */
  sceneIx(){
    const sc=App._scene;
    if(this._ixScene===sc && this._ixFrame===this._frameN) return this._ix;
    let n=0; for(const c of (sc && sc.cells)||[]) n+=(c.refs||[]).length;
    const sig=((sc && sc.cells)||[]).length+':'+n;
    this._ixFrame=this._frameN;
    if(this._ixScene===sc && this._ixSig===sig) return this._ix;
    this._ixScene=sc; this._ixSig=sig;
    const byKey=new Map(), byId=new Map(), cellOfKey=new Map();
    for(const c of (sc && sc.cells)||[]) for(const r of c.refs||[]){
      if(!r) continue;
      if(r.key){ byKey.set(r.key, r); if(c.kind==='int') cellOfKey.set(r.key, c); }
      const k=String(r.id).toLowerCase(); if(!byId.has(k)) byId.set(k, r);
    }
    return (this._ix={byKey, byId, cellOfKey});
  },
  _frameN:0,
  /** A reference of the scene by its key (`sceneIx`: the AI asks every frame). */
  refByKey(key){
    return this.sceneIx().byKey.get(key) || this.placed.find(p=>p.key===key) || null;
  },
  refById(id){
    // The first reference of each id (`sceneIx`).
    return this.sceneIx().byId.get(id) || null;
  },
  refOf(t){
    if(!t || t.player) return null;
    if(t.ref) return t.ref;
    // The scene's own reference by key (`refByKey`'s index; it was a walk over every reference,
    // for every position a script or the AI asked for), else the one it was bound with.
    if(t.key){ const r=this.sceneIx().byKey.get(t.key); if(r) return r; }
    return t._ref||null;
  },
  /** Where something stands now: its position as the scripts have left it. */
  posOf(t){
    if(!t) return [0,0,0];
    if(t.player){ const R=App.R, o=(App._scene && App._scene.origin)||[0,0]; if(!R || !R.cam) return [0,0,0]; const c=R.cam, ce=Math.cos(c.el),
      d=R.thirdDist>0? 0 : c.dist;   // the third person's pivot is the head; the camera stands behind it
      return [c.tx+d*ce*Math.cos(c.az)+o[0], c.ty+d*ce*Math.sin(c.az)+o[1], c.tz+d*Math.sin(c.el)-116]; }
    const m=this.moved.get(t.key); if(m && m.pos) return m.pos.slice();
    const r=this.refOf(t); return r && r.pos? r.pos.slice() : (t.base && t.base.pos? t.base.pos.slice() : [0,0,0]);
  },
  /** `posOf` for a quick look that changes nothing: the position itself, not a copy, where one is kept (the AI's
   *  per-frame distance tests: 77_wg_ai.js `room`, `headFrame`). The caller must not change or keep it. */
  posAt(t){
    if(!t || t.player) return this.posOf(t);
    const m=this.moved.get(t.key); if(m && m.pos) return m.pos;
    const r=this.refOf(t); return r && r.pos? r.pos : (t.base && t.base.pos? t.base.pos : this.posOf(t));
  },
  rotOf(t){
    // The player faces where the camera looks (its heading, clockwise from +Y, as an actor's z rotation).
    // While Play's camera swings round the player (`walkAz`, 95_wg_play.js `swingStart`), it faces where it did when the swing began.
    if(t && t.player && typeof App==='object' && App.R && App.R.walkAz!=null){ const a=App.R.walkAz; return [0, 0, Math.atan2(-Math.cos(a), -Math.sin(a))]; }
    if(t && t.player){ const R=App.R, l=R && R.cam && R.cameraLook? R.cameraLook() : null; return [0, 0, l? Math.atan2(l[0], l[1]) : 0]; }
    const m=t && this.moved.get(t.key); if(m && m.rot) return m.rot.slice();
    const r=this.refOf(t); return r && r.rot? r.rot.slice() : (t && t.base && t.base.rot? t.base.rot.slice() : [0,0,0]);
  },
  axis(a){ return {x:0, y:1, z:2}[String(a).toLowerCase()]; },
  /** Whether a target is an NPC or creature reference (not the player). */
  isActorRef(t){ if(!t || t.player) return false; const d=this.actorDefs.get(String(t.id||'').toLowerCase()); return !!d && (d.tag==='NPC_' || d.tag==='CREA'); },
  /** An actor reference's own rotation, the one the unpatched game's GetAngle reads: a script's SetAngle, else as
   *  placed. */
  refRot(t){
    const k=this._refRot && this._refRot.get(t.key); if(k) return k.slice();
    const r=this.refOf(t); return r && r.rot? r.rot.slice() : (t.base && t.base.rot? t.base.rot.slice() : null);
  },

  /** The actor state of an NPC or creature reference, or the player; nothing for any other object (the game's
   *  actor-only functions do nothing there and answer 0: cs-ghidra/archive/r12.md row 22, cs-ghidra/archive/r10.md 5). */
  actorOnly(t){ return t && (t.player || this.isActorRef(t))? this.actorOf(t) : null; },
  /** Whether an entry of `actors` is a body that walks, settles, blocks and is hit: the player, an NPC or a creature. A
   *  container's or an activator's state is kept there too (its items, a PlayGroup's group, a GetHealth asked of it), and
   *  it is none of those (Static 2026-12-26: chargen's trigger boxes stood as invisible walls, animated containers sank and
   *  played footsteps, activators moved like actors). */
  isBody(A){ return !!A && (A.key==='player' || A.tag==='NPC_' || A.tag==='CREA'); },
  /** A log line said once a script (`k` tells which). */
  once(script, k, kind, text){ const w=k+'|'+script; if(this._logged.has(w)) return; this._logged.add(w); this.say(script, kind, text); },
  /** A ...VP form's pitch operand as a playback rate (none, or 0 and below: the normal pitch). */
  pitch(v){ const x=this.num(v); return x>0? x : 1; },
  /** Position, PositionCell and SetPos write the reference's stored placement (ref+0x28: the block GetStartingPos and
   *  GetStartingAngle read, cs-ghidra/archive/r43_script.md 2): the position, and for Position the Z rotation (X and Y as they were). */
  startSet(t, pos, z){
    if(!t || !t.key) return;
    const r=this.refOf(t), was=this._startAt.get(t.key)||{};
    const rot=was.rot || ((t.base && t.base.rot) || (r && r.rot) || [0, 0, 0]).slice();
    if(z!=null) rot[2]=z;
    this._startAt.set(t.key, {pos, rot});
  },
  /** GetEffect's argument as an effect's index: its `sEffect...` name (case ignored), or a number (MWEdit's compiler takes
   *  one; the CS does not). -1 for neither. */
  effectId(v){
    if(typeof v==='number') return v>=0 && v<this.EFFECTS.length? Math.trunc(v) : -1;
    const w=String(v==null? '' : v).trim().toLowerCase();
    if(/^\d+$/.test(w)) return this.effectId(+w);
    return this.EFFECTS.indexOf(w.replace(/^seffect/, ''));
  },
  /** Whether an effect is in force on an actor (GetEffect walks the actor's active effects, any source: cs-ghidra/archive/r10.md 2): its
   *  abilities, blights, diseases and curses (SPEL types 1-4, in force from the start: cs-ghidra/archive/r40_combat.md 1.2), a spell cast on
   *  it while that effect's duration runs (a script's Cast, a fight's: `inForceAdd`), a fight's effect running on it. */
  /** Whether a spell of SPEL type `type` is in the actor's own list: its record's afflictions less what a cure took
   *  (93_wg_magic.js `afflictions`), what AddSpell gave it, and for the player Play's list (95_wg_play_fight.js `spellIds`). */
  hasSpellType(A, type){
    const G=typeof WgMagic==='object' && WgMagic.afflictions? WgMagic : null;
    if(G && G.afflictions(this, A).some(a=>a[1]===type)) return true;
    const P=A.key==='player' && typeof WgPlayFight==='object' && WgPlayFight.spellIds? WgPlayFight : null;
    const M=typeof WgMenus==='object' && WgMenus.D && WgMenus.rec? WgMenus : null;
    const kind=k=>{ const d=this.spellDefs.get(k); if(d) return d.kind; const r=M && M.rec('spells', k); return r? r.type : -1; };
    return [...(A.spells||[]), ...(P? P.spellIds(A) : [])].some(k=>kind(String(k).toLowerCase())===type);
  },
  /** Whether a script's PlayGroup or LoopGroup holds the actor `key` (mobile flag bit 28): a play of theirs on its bones that is
   *  not Idle (PlayGroup Idle, or a LoopGroup whose count ran out, lets go: r104 1). TODO(r104 guess): a play on the upper
   *  body alone (the Code Patch's whole-body PlayGroup off, an NPC's lower body only) holds it as well. */
  scriptHeld(key){
    const st=key && this.anims && this.anims.get(key);
    return !!st && st.slots.some(p=>p && (p.by==='PlayGroup' || p.by==='LoopGroup') && String(p.group||'').toLowerCase()!=='idle');
  },
  /** A script's Drop (`dropItemScriptCommand` 0x52c460, 0x50b353; cs-ghidra/archive/r103_drops_and_view.md 4): no test that the actor
   *  carries it; one is taken from its pack if there is one, and ONE reference with the whole count is placed (`Drop gold_001
   *  100` takes one coin and leaves 100); a count of 0 places one; a copy with data of its own places one, with that data.
   *  Unpatched the thing lands where the ray through the middle of the screen meets the world (95_wg_play_menus.js `landing`,
   *  else the player's own spot), whoever drops it, turned as that actor is; the Code Patch's fix 46 puts it where the actor
   *  stands. TODO(r103 guess): which copy is taken (as a sale takes it: as-new first), and a gold count stays gold_001 with
   *  that count (not made a pile). */
  scriptDrop(t, A, id, n, name){
    let data=null;
    if((A.items.get(id)||0)>0){
      if(typeof WgCopies==='object' && WgCopies.take){ const got=WgCopies.take(A, id, 1, ''); data=(got.ds && got.ds[0])||null; }
      else{ const left=(A.items.get(id)|0)-1; if(left>0) A.items.set(id, left); else{ A.items.delete(id); if(A.equipped) A.equipped.delete(id); } }
      A._gearSig=null;
      if(A.key==='player' && typeof WgMenus==='object' && WgMenus.D && WgMenus.applyGear) WgMenus.applyGear(A);
    }
    const count=data? 1 : Math.max(1, Math.abs(n|0)), r=this.rotOf(t), here=this.posOf(t);
    let spot={pos:here.slice(), rot:(r||[0, 0, 0]).slice(0, 3)};
    const M=typeof WgMenus==='object' && WgMenus.landing? WgMenus : null, R=typeof App==='object' && App.R;
    if(!this.patched(46) && M && R && R.cameraEye && R.cameraLook){
      const L=M.landing(null, {eye:R.cameraEye(), dir:R.cameraLook()}, t); if(L) spot=L;
    }
    const ref={id:String(name), pos:spot.pos, rot:spot.rot, scale:1, key:'scr:'+(++this._placeN), data, cell:this.cellOf(t), from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
    if(count>1) ref.count=count;
    this.placed.push(ref); this._dirtyScene=true;
    return ref;
  },
  /** Whether AddSpell finds spell `k` already on the actor (0x50ba40, cs-ghidra/archive/r105_blight_heights_placeatme.md 1): its own list
   *  (AddSpell's, its record's, its abilities and afflictions in force, for the player Play's list), its race's spells and,
   *  for the player, its birthsign's (an NPC's race's from `race_spells`, which RemoveSpell does not take away). A cure's or
   *  RemoveSpell's taking one is the list as it stands. */
  carriesSpell(A, k){
    if(!A) return false;
    if((A.spells && A.spells.has(k)) || (A.abil && A.abil.has(k)) || (A.cspells && A.cspells.has(k))) return true;
    if(((A.fight && A.fight.spells)||[]).includes(k)) return true;
    // An NPC's race's own list (RACE NPCS), which RemoveSpell does not touch.
    if(A.key!=='player'){
      const def=(typeof WgPlaySpawn==='object' && WgPlaySpawn.defOf && WgPlaySpawn.defOf(A.key, A.id)) || this.actorDefs.get(A.id);
      return !!(def && def.raceSpells && def.raceSpells.has(k));
    }
    if(typeof WgPlayFight==='object' && WgPlayFight.spellIds && WgPlayFight.spellIds(A).includes(k)) return true;
    const M=typeof WgMenus==='object' && WgMenus.D && WgMenus.rec? WgMenus : null, me=M && M.player? M.player() : null;
    const has=r=>!!(r && (r.spells||[]).some(x=>String(x).toLowerCase()===k));
    return !!(me && (has(M.rec('races', me.race)) || has(M.rec('signs', me.sign))));
  },
  effectOn(A, e){
    // The magic effects running on it and the fight's damage over time (93_wg_magic.js, when the page has it).
    if(typeof WgMagic!=='undefined' && WgMagic.has && WgMagic.has(A, e)) return true;
    if(A.cspells) for(const k of A.cspells){ const fx=this.spellFx.get(k); if(fx && fx.list.some(x=>x[0]===e)) return true; }
    if(A.on && A.on.some(x=>x.e===e && x.left>0)) return true;
    return !!(A.dots && A.dots.some(x=>x.e===e && x.left>0));
  },
  /** Whether a spell is a source of effects in force on it (GetSpellEffects, cs-ghidra/archive/r37.md 1). A spell whose effects the data
   *  did not give stands in for ten seconds, as before (`standIn`). */
  spellOn(A, k){
    if(A.cspells && A.cspells.has(k)) return true;
    if(A.on && A.on.some(x=>x.k===k && x.left>0)) return true;
    if(A.fx && [...A.fx.keys()].some(f=>f.startsWith(k+'|'))) return true;
    return ((A.active && A.active.get(k))||0)>performance.now();
  },
  /** A spell landing on an actor: its effects of that range (0 Self, 1 Touch, 2 Target) with a duration are in force for
   *  it, on the Preview's clock (`spellsFrame`). The same spell's effect again starts its time again. */
  inForceAdd(A, k, range){
    const sp=A && !A.dead && this.spellFx.get(k); if(!sp) return;
    for(const [e, rg, dur] of sp.list){
      if(rg!==range || !(dur>=1)) continue;
      A.on=A.on||[];
      const was=A.on.find(x=>x.k===k && x.e===e);
      if(was) was.left=dur; else A.on.push({k, e, left:dur});
    }
  },
  /** A cast spell the load order's data did not describe: counted as on the target for GetSpellEffects for ten seconds. */
  standIn(A, k){ if(!A || this.spellFx.has(k)) return; A.active=A.active||new Map(); A.active.set(k, performance.now()+10000); },
  /** The level: SetLevel's for its id, else its record's (NPDT; an auto-calculated NPC's too). The player's from the save
   *  read (Scripts → From a save), else 1. */
  levelOf(A){
    if(A.key==='player') return this.state.pcLevel||1;
    const s0=this._levelSet.get(A.id);
    return s0!=null? s0 : (A.level|0);
  },
  /** An actor's attributes and skills as the scripts see them (base values; `famGet` adds what modifies them). Made the
   *  first time a script asks: from its record (NPDT); the fight and the walk read the same arrays from then on
   *  (92_wg_combat.js `attr`, `skill`; 77_wg_ai.js `speeds`). An auto-calculated NPC's are worked out by the program
   *  (`ordercore::autocalc`) and sent as a record's. The player outside a save, and an NPC without its race or class, have none: the Preview's stand-ins (its fights' 50s); no skills: 0, which the scripts are told. A creature has its
   *  combat skill only: its 27 skills are 0 here. */
  statsOf(A){
    if(A.stat) return A.stat;
    const f=A.fight||{}, sh=f.sheet, mv=A.move||{};
    const attr=sh && sh.attrs? sh.attrs.map(x=>+x||0) : [f.str||50, 50, 50, f.agi||50, mv.speed!=null? +mv.speed : 50, 50, 50, 50];
    const skill=f.skills? f.skills.map(x=>+x||0) : new Array(27).fill(0);
    A.stat={attr, skill, guessAttr:!(sh && sh.attrs), guessSkill:!f.skills};
    if(sh && sh.attrs) f.sheet=Object.assign({}, sh, {attrs:attr});
    if(f.skills) f.skills=skill;
    return A.stat;
  },
  /** An effect slot's value (cs-ghidra/archive/r40_combat.md 1.1): what its constant effects, the effects running on it and the scripts'
   *  Set / Mod hold (92_wg_combat.js `resist`, which the fight reads); the scripts' part alone without the fight. */
  effectSlot(A, i){
    if(typeof WgCombat==='object' && WgCombat.resist) return WgCombat.resist(A, i);
    return (A._ss && +A._ss[i])||0;
  },
  /** Get<Attribute>, Get<Skill>, Get<Effect> (cs-ghidra/archive/r43_script.md 3): the attribute's and the skill's CURRENT value (what
   *  modifies it included: Strength's Fortify and Drain, `move.strengthMod`); an effect slot's sum as an integer. A Drain can take
   *  an attribute or skill below 0, and a negative one is read as 0 (cs-ghidra/archive/r73_reading_list.md). */
  famGet(f, t, ctx){
    const A=this.actorOnly(t); if(!A) return 0;
    if(f.kind==='slot') return Math.trunc(this.effectSlot(A, f.i));
    const st=this.statsOf(A), who=A.key==='player'? 'the player' : A.id;
    if(f.kind==='attr'){
      if(st.guessAttr) this.once(ctx.run.script, 'gattr|'+A.key, 'warn', who+' has no attributes to read: Get'+this.ATTRS[f.i]+' answers the Preview\'s stand-in');
      // TODO(r73): whether Get<Attribute> itself answers 0 for a drained-negative value (r73: "read as 0 everywhere"; M).
      return Math.max(0, st.attr[f.i]+(f.i===0? (A.move && +A.move.strengthMod)||0 : 0));
    }
    if(st.guessSkill) this.once(ctx.run.script, 'gskill|'+A.key, 'warn', who+' has no skills in its record ('+(A.tag==='CREA'? 'a creature: combat, magic and stealth only' : 'no numbers to read')+'): Get'+this.SKILLS[f.i]+' answers 0 until a script sets it');
    return Math.max(0, st.skill[f.i]);
  },
  /** Set<X> and Mod<X> (cs-ghidra/archive/r43_script.md 3). An attribute or skill: Set gives base and current the value (0x401290), Mod
   *  adds to both, the base no lower than 0 (0x401060); with a Fortify or Drain on it the current is what Set asked for.
   *  An effect slot: Set writes the slot (0x50f7c0), Mod adds to it (0x521b20), the value rounded to an integer; the
   *  effects running on it add and take away their own share as they start and end. Answers whether it did anything.
   *  A Drain passes `floor:false`: it has no floor, so it can take the value below 0 (cs-ghidra/archive/r73_reading_list.md); any
   *  other Mod stops at 0 and never lifts a value a Drain left below 0 by more than it adds. The walk's and the fight's
   *  stand-ins read a negative value as 0. */
  famSet(f, t, v){
    const A=this.actorOnly(t); if(!A) return false;
    if(f.kind==='slot'){
      const ss=(A._ss=A._ss||new Array(24).fill(0)), x=Math.round(v);
      ss[f.i]=f.op==='set'? x-(this.effectSlot(A, f.i)-ss[f.i]) : ss[f.i]+x;
      return true;
    }
    const st=this.statsOf(A), arr=f.kind==='attr'? st.attr : st.skill;
    const mod=f.kind==='attr' && f.i===0? (A.move && +A.move.strengthMod)||0 : 0;
    const cur=+arr[f.i]||0;
    arr[f.i]=f.op==='set'? v-mod : f.floor===false? cur+v : Math.max(Math.min(0, cur), cur+v);
    // What the walk and the fight's stand-ins read (an NPC with no record numbers has them there): a negative as 0.
    const b=Math.max(0, arr[f.i]), fi=A.fight, mv=A.move;
    if(f.kind==='attr'){
      if(f.i===0){ if(fi) fi.str=b; if(mv) mv.strength=b; }
      if(f.i===3 && fi) fi.agi=b;
      if(f.i===4 && mv) mv.speed=b;
    }else if(f.i===8 && mv && !mv.creature) mv.athletics=b;
    return true;
  },

  fn(e, ctx){
    const a=e.args.map(x=>this.val(x, ctx)), name=e.name;
    const t=this.target(e.ref, ctx);
    const fam=this.FAMILY[name]; if(fam && fam.op==='get') return this.famGet(fam, t, ctx);
    switch(name){
      case 'getsecondspassed': return this._dt||0;
      case 'menumode': return this.menuOpen()? 1 : 0;
      // Read and clear, on the call (r12 row 29): the flag stays set until some script asks.
      case 'onpcadd': if(t && t._pcAdded){ t._pcAdded=false; return 1; } return 0;
      case 'onactivate': if(t && t._activate){ t._activate=false; return 1; } return 0;
      case 'cellchanged': { const was=ctx.run._cellSeen, now=this._sceneKey||''; ctx.run._cellSeen=now; return was!==undefined && was!==now? 1 : (was===undefined? 1 : 0); }
      // One whose cell is not loaded: what a script last gave it (`_idOff`).
      case 'getdisabled': if(!t && e.ref) return this._idOff.get(e.ref)? 1 : 0; return t && this.disabled.has(t.key) && !this._away.has(t.key)? 1 : 0;
      case 'getdistance': {
        if(!t) return 0;
        const other=this.target(String(a[0]).toLowerCase(), ctx);
        // The game's default is FLT_MAX: the real distance only for a target that resolves, in the same interior or both outside (r12 row 23).
        if(!other || this.cellOf(t)!==this.cellOf(other)) return this.FLT_MAX;
        const p=this.posOf(t), q=this.posOf(other);
        return Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]);
      }
      case 'getjournalindex': return this.state.journal.get(String(a[0]).toLowerCase())||0;
      // The game's rand() % n (r22 row 11): rand() is 0..32767, so n above 32767 never reaches the top; a negative n
      // gives 0..|n|-1; n = 0 is an integer divide fault that kills the script.
      case 'random': { const n=Math.trunc(this.num(a[0])); if(n===0) throw new Error('Random 0: integer divide fault (DIVIDEBYZERO)'); return Math.floor(Math.random()*32768)%Math.abs(n); }
      case 'getpos': { const i=this.axis(a[0]); return i==null? 0 : this.posOf(t)[i]; }
      // An NPC's or creature's GetAngle reads the reference's own rotation (as placed, or as a script last set it), not
      // the way the actor has since turned: the unpatched game (cs-ghidra/archive/r34.md; the Morrowind Code Patch's fix 143 reads the
      // actor's live facing).
      case 'getangle': { const i=this.axis(a[0]); if(i==null) return 0; const own=!this.patched(143) && this.isActorRef(t) && this.refRot(t); return (own || (t && t.key && this._held.get(t.key)) || this.rotOf(t))[i]*180/Math.PI; }
      // The reference's stored placement (cs-ghidra/archive/r43_script.md 2): as placed, until a Position, PositionCell or SetPos writes it
      // (`_startAt`). An actor's is written as it walks, so its (and the player's) is where it is now
      // (cs-ghidra/archive/r72_guesses_and_rows.md 11, H); the angle is not.
      case 'getstartingpos': { const i=this.axis(a[0]); if(i!=null && t && (t.player || this.isActorRef(t))) return this.posOf(t)[i]; const r=this.refOf(t); if(i==null || !r) return 0; const s0=this._startAt.get(t.key); return s0 && s0.pos? s0.pos[i] : (t.base? t.base.pos[i] : r.pos[i]); }
      case 'getstartingangle': { const i=this.axis(a[0]); const r=this.refOf(t); if(i==null || !r) return 0; const s0=this._startAt.get(t.key); return (s0 && s0.rot? s0.rot[i] : (t.base? t.base.rot[i] : r.rot[i]))*180/Math.PI; }
      // The player's own cell only, its name's start, case ignored (cs-ghidra/archive/r43_script.md 2: not any loaded neighbor).
      case 'getpccell': { const want=String(a[0]).toLowerCase(), sc=App._scene, c=sc && (sc.centre || (sc.cells||[])[0]); return c && String(c.name||'').toLowerCase().startsWith(want)? 1 : 0; }
      case 'getcurrentweather': { const w=$('#p_weather'); return w? Math.max(0, w.selectedIndex) : 0; }
      // Both answer Secunda's phase, 0 (new) to 4 (full), as the unpatched game does (cs-ghidra/archive/r69_open_rows.md, rated H;
      // `getMoonPhase` 0x442500 reads Secunda for either index). No Code Patch fix for it is noted (cs-ghidra/code_patch.md).
      case 'getmasserphase': case 'getsecundaphase': return this.moonPhaseValue('secunda');
      case 'getinterior': { const sc=App._scene; return sc && sc.centre && sc.centre.kind==='int'? 1 : 0; }
      case 'getwaterlevel': { const R=App.R; return R && R.water? R.water.z : 0; }
      case 'getscale': { const m=t && this.moved.get(t.key); const r=this.refOf(t); return m && m.scale!=null? m.scale : (r && r.scale) || 1; }
      case 'scriptrunning': return this.globalRun.has(String(a[0]).toLowerCase())? 1 : 0;
      case 'getsoundplaying': return t && this.soundOn(t, String(a[0]))? 1 : 0;
      // On a reference with no animation (not an actor) the game kills the script with "SayDone needs to have animation
      // on <id>" (cs-ghidra/archive/r46_todo.md 7).
      case 'saydone': if(t && !t.player && !this.isActorRef(t)) throw new Error('SayDone needs to have animation on "'+(t.id||'?')+'"'); return t && this.soundOn(t, '#say')? 0 : 1;   // the key `voice` keeps (it read '*say': always done)
      // Both ends must be actors (cs-ghidra/archive/r43_script.md 2).
      case 'getlos': case 'getlineofsight': { const o=this.target(String(a[0]).toLowerCase(), ctx); return this.isActorRef(t) && o && (o.player || this.isActorRef(o)) && this.los(t, o)? 1 : 0; }
      // Whether anyone notices the subject named (cs-ghidra/archive/r46_todo.md 3): any non-allied living NPC (never a creature) within
      // sight. A non-player subject is noticed at once; the player too, as the Preview's player does not sneak.
      case 'getdetected': {
        // `detectPresence` 0x570a60 (cs-ghidra/archive/r86_r74_leftovers.md 4): the subject must be active, enabled, no creature and
        // not dead; the observers are the active NPCs not on its side, with no distance limit (sight ends at the view distance),
        // and the player as the subject gets each one's sneak roll.
        const o=this.target(String(a[0]).toLowerCase(), ctx) || t; if(!o) return 0;
        const me=!!o.player, V=me? null : this.actorOf(o);
        if(!me && (!V || V.dead || V.tag==='CREA' || (o.key && this.disabled && this.disabled.has(o.key)))) return 0;
        const W=typeof WgAI==='object'? WgAI : null;
        const mine=new Set(this.allies(o).map(B=>B.t && B.t.key));
        for(const B of this.actors.values()){
          // Only an observer of the loaded cells, the player's own interior indoors (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md).
          if(B.dead || !B.t || this.sameRef(B.t, o) || mine.has(B.t.key) || !this.cellHere(B)) continue;
          if(B.t.key && this.disabled && this.disabled.has(B.t.key)) continue;
          const d=this.actorDefs.get(String(B.id||'').toLowerCase()); if(!d || d.tag!=='NPC_') continue;
          if(this.los && !this.los(B.t, o)) continue;
          if(me && W && W.sneakNoticed && !W.sneakNoticed(this, B, o)) continue;
          return 1;
        }
        return 0;
      }
      case 'getitemcount': { const A=this.actorOf(t); return A? A.items.get(String(a[0]).toLowerCase())||0 : 0; }
      case 'gethealth': { const A=this.actorOf(t); return A? A.hp : 0; }
      // What scripts gave it, or its record, race or the game's pick for an auto-calculated NPC did.
      case 'getspell': { const A=this.actorOf(t), k=String(a[0]).toLowerCase(), f=A && A.fight; return A && ((A.spells && A.spells.has(k)) || (f && (f.spells||[]).includes(k)) || (A.abil && A.abil.has(k)) || (A.cspells && A.cspells.has(k)))? 1 : 0; }
      // GetCommonDisease and GetBlightDisease (0x50c87c, 0x50c905; cs-ghidra/script_runtime.md): 1 when a spell of type 3 or 2
      // is in its own list, its effects started or not (a blight storm's: 95_wg_play_fight.js `blightStep`).
      case 'getcommondisease': case 'getblightdisease': { const A=this.actorOf(t); return A && this.hasSpellType(A, name==='getblightdisease'? 2 : 3)? 1 : 0; }
      // Effects in force (cs-ghidra/archive/r10.md 2, cs-ghidra/archive/r37.md 1): GetEffect, any of that effect on the actor whatever its source;
      // GetSpellEffects, any effect whose source is that spell. A spell the actor merely knows is not in force. Actors only.
      case 'geteffect': { const A=this.actorOnly(t), e=this.effectId(a[0]); return A && e>=0 && this.effectOn(A, e)? 1 : 0; }
      case 'getspelleffects': { const A=this.actorOnly(t); return A && this.spellOn(A, String(a[0]).toLowerCase())? 1 : 0; }
      // The level (base vfunc +0x74, cs-ghidra/archive/r43_script.md 3): its record's, as SetLevel leaves it.
      case 'getlevel': { const A=this.actorOnly(t); return A? this.levelOf(A) : 0; }
      case 'getmagicka': { const A=this.actorOf(t); return A? A.mp : 0; }
      case 'getfatigue': { const A=this.actorOf(t); return A? A.fp : 0; }
      // OnKnockout and OnMurder (cs-ghidra/archive/r39_settle.md 7): bits on the reference (0x20, 0x40) its knockout (92_wg_combat.js
      // `knockOut`) and a murder (`hurt`) set; the reader answers the bit and clears it, whoever reads first (one shot).
      case 'ondeath': { const A=this.actorOf(t); if(A && A.dead && !A.ondeathSeen){ A.ondeathSeen=true; return 1; } return 0; }
      case 'onmurder': case 'onknockout': { const A=this.actorOf(t), bit=name==='onmurder'? 0x40 : 0x20; if(A && (A._ev&bit)){ A._ev&=~bit; return 1; } return 0; }
      // The game's tally of deaths by id, kept since the game began (cs-ghidra/archive/r43_script.md 2), not the corpses loaded now.
      case 'getdeadcount': return this.deadCount.get(String(a[0]).toLowerCase())||0;
      // An actor's AI settings (cs-ghidra/archive/r43_script.md 3): Hello, Fight, Flee, Alarm, as SetFight and the rest leave them.
      case 'gethello': case 'getfight': case 'getflee': case 'getalarm': { const A=this.actorOf(t); return A? (A.rates[this.RATE[name]]||0) : 0; }
      case 'getweapondrawn': { const A=this.actorOf(t); return A && A._cb && A._cb.drawn && (A._cb.mode==='melee' || A._cb.mode==='ranged')? 1 : 0; }
      case 'getspellreadied': { const A=this.actorOf(t); return A && A._cb && A._cb.drawn && (A._cb.mode==='spell' || A._cb.mode==='util')? 1 : 0; }
      // The player's race is Play's character (95_wg_play_chargen.js); RaceCheck asks.
      case 'getrace': { const A=t && t.player? this.actors.get('player') : null;
        if(A && A.race) return String(A.race).toLowerCase()===String(a[0]).toLowerCase()? 1 : 0;
        break; }
      case 'getlocked': return t && this.lockState(t).locked? 1 : 0;
      // The Preview's player has no body or input: it never stands on, touches, runs, sneaks, jumps or sleeps.
      case 'getstandingpc': case 'getstandingactor': case 'getcollidingpc': case 'getcollidingactor': case 'getpcrunning':
      case 'getpcsleep': return typeof WgPlayRest==='object' && WgPlayRest.sleeping? 1 : 0;   // asleep in Play (95_wg_play_rest.js)
      case 'getpcsneaking': case 'getpcjumping': case 'getpctraveling': case 'getpcinjail': return 0;
      case 'getplayercontrolsdisabled': return this.controlsOff? 1 : 0;
      // The player's bounty (SetPCCrimeLevel, ModPCCrimeLevel, PayFine, the Scripts panel): what the guards' confront reads.
      case 'getpccrimelevel': return this.bounty();
      // The player's factions (`faction` below). Expelled or not, GetPCRank is the rank; -1 when never joined.
      case 'getpcrank': { const f=this.factionOf(a[0], t), P=this.playerFactions(); return f && P.factions.has(f)? P.factions.get(f)|0 : -1; }
      case 'pcexpelled': { const f=this.factionOf(a[0], t); return f && this.playerFactions().facOut.has(f)? 1 : 0; }
      case 'getpcfacrep': { const f=this.factionOf(a[0], t); return f? this.playerFactions().facRep.get(f)|0 : 0; }
      case 'samefaction': { const f=this.factionOf(null, t); return f && this.playerFactions().factions.has(f)? 1 : 0; }
      case 'getattacked': { const A=this.actorOf(t); return A && A.attacked? 1 : 0; }
      case 'gettarget': { const A=this.actorOf(t), o=this.target(String(a[0]).toLowerCase(), ctx); return A && A.combat && o && (A.combat.player? o.player : A.combat.key===o.key)? 1 : 0; }
      case 'getcurrentaipackage': { const A=this.actorOf(t); return A && A.ai && !A.ai.done? this.AI[A.ai.kind] : -1; }
      case 'getaipackagedone': { const A=this.actorOf(t); return A && A.ai && A.ai.done? 1 : 0; }
      // In an expression the game wants a LOCAL variable that is >= 0; anything else is expression error 5 and the script
      // dies (r22 row 10). The -1.0 for a negative argument is only reachable outside the expression check.
      case 'getsquareroot': {
        const x=e.args[0], l=x && x.k==='var' && !x.ref? ctx.run.locals.get(x.name) : null, v=l? this.num(l.v) : NaN;
        if(!l || !(v>=0)) throw new Error('GetSquareRoot needs a local variable that is 0 or more (expression error)');
        return Math.sqrt(v);
      }
      case 'getcurrenttime': { const h=$('#p_hour'); return h? +h.value : 12; }
      case 'getbuttonpressed': {
        // The button chosen in this script's MessageBox, once; -1 while none is.
        const b=ctx.run._button; if(b==null) return -1;
        ctx.run._button=null; return b;
      }
    }
    this.unknown(ctx.run.script, name);
    return 0;
  },

  call(s, ctx){
    const a=s.args.map(x=>this.val(x, ctx)), fn=s.fn;
    const t=this.target(s.ref, ctx);
    const did=(what)=>this.say(ctx.run.script, 'do', what+(t && t.id && t!==ctx.self? ' ('+t.id+')' : ''));
    const fam=this.FAMILY[fn]; if(fam && fam.op!=='get'){ if(this.famSet(fam, t, this.num(a[0]))) did(s.raw); return; }
    // Choice, Goodbye and the disposition in Play's dialogue window (95_wg_play_talk.js).
    if(typeof WgTalk==='object' && WgTalk.CMDS[fn] && WgTalk.command(fn, a, t, ctx, did)) return;
    if((fn==='enable' || fn==='disable') && !t && s.ref && s.ref!=='player'){
      /* A reference of a cell not loaded: the game binds every script's `ref->` once, at a new game or a load, to the first
         reference of the id that is not deleted, going through every cell in the plugins' order, loaded or not
         (`findFirstInstanceOfObjectId` 0x4b8f50 from 0x40fc40), and acts on that one at once (CharGenClassNPC disables
         the ship and dock objects from inside the Census Office). Kept by id here and put on its reference when a scene
         holding it is bound (`bindScene`): with several placed that is the first one met, which may be another. */
      this._idOff.set(s.ref, fn==='disable'); did((fn==='enable'? 'Enable ' : 'Disable ')+s.ref+' (not loaded: kept for when its cell is)'); return;
    }
    switch(fn){
      // Either marks the reference changed, as every setter of one does (record flag bit 1, `setModified` 0x4e5a40;
      // cs-ghidra/archive/r116_unread_leftovers.md 5): the loot bag counts it (95_wg_play_spawn.js `WgLootBag`).
      case 'enable': if(t && t.key && this.disabled.delete(t.key)){ this._changed.add(t.key); this._dirtyScene=true; did('Enable'); } return;
      case 'disable': if(t && t.key && !this.disabled.has(t.key)){ this._seeded.delete(t.key); this.disabled.add(t.key); this._changed.add(t.key); this._dirtyScene=true; did('Disable'); } return;
      // SetDelete 1 deletes; SetDelete 0 brings a deleted reference back (cs-ghidra/archive/r43_script.md 2).
      case 'setdelete': if(t && t.key){
        if(this.num(a[0])){ this.disabled.add(t.key); this.deleted.add(t.key); this._dirtyScene=true; did('SetDelete 1'); }
        else if(this.deleted.has(t.key)){ this.deleted.delete(t.key); this.disabled.delete(t.key); this._dirtyScene=true; did('SetDelete 0'); }
      } return;
      case 'streammusic': did('StreamMusic '+a[0]); this.music(String(a[0])); return;
      // The ...VP forms: the unpatched game ignores the volume (the Morrowind Code Patch's fix 103), so full volume, and
      // plays at the pitch asked for (cs-ghidra/archive/r43_script.md 2).
      case 'playsound': case 'playsoundvp': did('PlaySound '+a[0]); this.sound(String(a[0]), 1, null, fn==='playsoundvp'? this.pitch(a[2]) : 1);
        (this._unbound=this._unbound||new Set()).add('player|'+String(a[0]).toLowerCase()); return;   // no reference's (StopSound)
      // At the script's reference: a global script has none, and the game plays nothing (cs-ghidra/archive/r43_script.md 2; a dialogue
      // result's stands in with its speaker).
      case 'playsound3d': case 'playsound3dvp':
        if(!t){ this.once(ctx.run.script, 'p3d|'+fn, 'do', (fn==='playsound3d'? 'PlaySound3D' : 'PlaySound3DVP')+' in a global script: the game plays nothing (no reference to play it at)'); return; }
        did(s.raw); this.sound(String(a[0]), 1, t, fn==='playsound3dvp'? this.pitch(a[2]) : 1); return;
      // The loop's VP form honors its volume and its pitch (cs-ghidra/archive/r43_script.md 2).
      case 'playloopsound3d': case 'playloopsound3dvp': {
        const vp=fn==='playloopsound3dvp';
        if(!t){ this.once(ctx.run.script, 'p3d|'+fn, 'do', (vp? 'PlayLoopSound3DVP' : 'PlayLoopSound3D')+' in a global script: the game plays nothing (no reference to play it at)'); return; }
        this.loop(t, String(a[0]), vp? this.num(a[1]) : 1, ctx, vp? this.pitch(a[2]) : 1); return;
      }
      // The unpatched game (cs-ghidra/archive/r37.md 1): the named sound on it, and every voice and one-shot sound the reference has
      // playing, whatever its name (the game's list of those matches on the reference alone; the Code Patch's fix 95).
      // Fix 95 switched on: the named sound alone.
      case 'stopsound':
        // With no reference (a global script) only the sounds that have none (cs-ghidra/archive/r58_open.md 25).
        if(!t){ const k='player|'+String(a[0]).toLowerCase(); if(this._unbound && this._unbound.delete(k)) this.oneShotsStop({player:true}, String(a[0]).toLowerCase()); return; }
        { this.loopStop((t.player? 'player' : t.key)+'|'+String(a[0]).toLowerCase()); this.oneShotsStop(t, this.patched(95)? String(a[0]).toLowerCase() : null); } return;
      case 'say': did('Say '+a[0]+(a[1]? ': '+a[1] : '')); this.voice(String(a[0]), t); return;
      // The whole position is copied into the reference's stored placement too (GetStartingPos reads it: cs-ghidra/archive/r43_script.md 2).
      case 'setpos': { const i=this.axis(a[0]); if(i==null || !t || t.player) return; const p=this.posOf(t); p[i]=this.num(a[1]); this.place(t, {pos:p}); this.startSet(t, p.slice(), null); return; }
      case 'setangle': { const i=this.axis(a[0]); if(i==null || !t || t.player) return; const r=(this._held.get(t.key) || this.rotOf(t)).slice(); this._held.delete(t.key); r[i]=this.num(a[1])*Math.PI/180; this.place(t, {rot:r});
        if(this.isActorRef(t)){ const own=this.refRot(t) || [0,0,0]; own[i]=r[i]; (this._refRot=this._refRot||new Map()).set(t.key, own); } return; }
      case 'move': case 'moveworld': {
        const i=this.axis(a[0]); if(i==null || !t || t.player) return;
        const d=this.num(a[1])*(this._dt||0), p=this.posOf(t);
        // MoveWorld on Z: the unpatched game adds the frame time to the speed instead of scaling by it, so Z moves
        // speed + dt units every frame (cs-ghidra/archive/r34.md; the Morrowind Code Patch's fix 175). X and Y are per second.
        if(fn==='moveworld') p[i]+=i===2 && !this.patched(175)? this.num(a[1])+(this._dt||0) : d;
        else{ const v=[0,0,0]; v[i]=d; const w=this.local(this.rotOf(t), v); p[0]+=w[0]; p[1]+=w[1]; p[2]+=w[2]; }
        this.place(t, {pos:p}); return;
      }
      // Rotate adds speed x dt to one axis of the reference's stored rotation, wrapped into 0..2 pi, and draws it from
      // that (0x5068e6). RotateWorld turns the drawn orientation about the world axis and writes the node only (0x506ac4):
      // the stored angles, which GetAngle reads and Rotate and SetAngle build from, stay (cs-ghidra/archive/r43_script.md 2.2, the audit's
      // F-04). `_held` keeps them while the drawn orientation differs.
      case 'rotate': {
        const i=this.axis(a[0]); if(i==null || !t || t.player) return;
        const r=(this._held.get(t.key) || this.rotOf(t)).slice(), tw=2*Math.PI;
        r[i]=((r[i]+this.num(a[1])*(this._dt||0)*Math.PI/180)%tw+tw)%tw;
        this._held.delete(t.key); this.place(t, {rot:r}); return;
      }
      case 'rotateworld': {
        const i=this.axis(a[0]); if(i==null || !t || t.player) return;
        const now=this.rotOf(t), kept=this._held.get(t.key) || now.slice();
        this.place(t, {rot:this.turnWorld(now, i, this.num(a[1])*(this._dt||0)*Math.PI/180)});
        this._held.set(t.key, kept); return;
      }
      case 'position': case 'positioncell': {
        if(!t) return;
        // The player: the game teleports it; the Preview has a free camera, so it says so (cs-ghidra/archive/r43_script.md 2).
        if(t.player && typeof WgPlay==='object' && WgPlay.scriptMove
          && WgPlay.scriptMove([this.num(a[0]), this.num(a[1]), this.num(a[2])], this.num(a[3]), fn==='positioncell'? String(a[4]||'') : null)){
          did((fn==='positioncell'? 'PositionCell ' : 'Position ')+a.slice(0, 4).join(' ')+' '+(a[4]||'')); return; }
        if(t.player){ did((fn==='positioncell'? 'PositionCell' : 'Position')+': the game moves the player to '+a.slice(0, 3).join(' ')+(a[4]? ' in '+a[4] : '')+' (the Preview\'s camera stays)'); return; }
        // PositionCell (0x5063b3, ScriptHelpers::relocateReference 0x50edd0 in MWSE's IDA names; cs-ghidra/archive/r43_script.md 2.2, the
        // audit's F-03): the destination is the reference's own cell when the name is its cell's (case-insensitive),
        // else the interior of that name; with neither, the game does nothing at all. Another interior: the object
        // leaves this scene (the Preview shows one cell at a time), kept away until the scene is reset.
        if(fn==='positioncell'){
          const want=String(a[4]||'').toLowerCase(), own=this.ownCellNamed(t, want);
          if(!own){
            const there=typeof GameData==='object' && (GameData.interiors||[]).find(c=>String(c.name||'').toLowerCase()===want);
            if(!there){ this.say(ctx.run.script, 'warn', 'PositionCell '+(a[4]||'')+': no cell of that name is the object\'s own or an interior, so the game does nothing'); return; }
            const z=((this.num(a[3])*Math.PI/180)%(2*Math.PI)+2*Math.PI)%(2*Math.PI), to=[this.num(a[0]), this.num(a[1]), this.num(a[2])];
            // Play: it is in that room now (0x4dc030), drawn there when the player goes in, and its script runs there.
            if(t.key && typeof inPlayMode==='function' && inPlayMode()){
              const r0=this._held.get(t.key) || this.rotOf(t); this._held.delete(t.key);
              this.moveToCell(t, String(there.name).toLowerCase());
              this.place(t, {pos:to, rot:[r0[0], r0[1], z]});
              this.startSet(t, to, z);
              did('PositionCell: '+(t.id||'it')+' moved to '+there.name); return;
            }
            if(t.key){ this._away.set(t.key, there.name); this.disabled.add(t.key); this.moveToCell(t, String(there.name).toLowerCase()); this._dirtyScene=true; }
            this.startSet(t, to, z);
            did('PositionCell: '+(t.id||'it')+' moved to '+there.name+' (not drawn here)'); return;
          }
        }
        // An exterior's reference goes to the square of its new position (Position 0x5062b8 by the >> 13 grid); one in a room
        // stays there. PositionCell to its own cell does the same.
        if(t.key){ const now=this.cellNow(t.key, (this.inst.get(t.key)||{}).cell || this.cellOfKeyNow(t.key), t.id); if(this.isGrid(now)) this.moveToCell(t, this.gridKey([this.num(a[0]), this.num(a[1])])); }
        // Its X and Y rotation kept; Z set (cs-ghidra/archive/r43_script.md 2).
        const r0=this._held.get(t.key) || this.rotOf(t); this._held.delete(t.key);
        this.place(t, {pos:[this.num(a[0]), this.num(a[1]), this.num(a[2])], rot:[r0[0], r0[1], this.num(a[3])*Math.PI/180]});
        // The stored placement too: the position, and Z wrapped into 0..2 pi (GetStartingPos / Angle: cs-ghidra/archive/r43_script.md 2).
        { const tw=2*Math.PI, z=((this.num(a[3])*Math.PI/180)%tw+tw)%tw; this.startSet(t, [this.num(a[0]), this.num(a[1]), this.num(a[2])], z); }
        did(fn==='positioncell'? 'PositionCell '+a.slice(0,4).join(' ')+' '+(a[4]||'') : 'Position '+a.slice(0,4).join(' ')); return;
      }
      case 'setscale': if(t && !t.player){ this.place(t, {scale:this.num(a[0])}); did('SetScale '+a[0]); } return;
      case 'modscale': if(t && !t.player){ const m=this.moved.get(t.key); const r=this.refOf(t); const sc=(m && m.scale!=null? m.scale : (r && r.scale) || 1)+this.num(a[0]); this.place(t, {scale:sc}); } return;
      case 'placeatme': case 'placeatpc': {
        const at=fn==='placeatpc'? {player:true} : t; if(!at) return;
        // A count of 0 or less places nothing (r12 row 34). The game has no cap (cs-ghidra/archive/r46_todo.md 2); the page stops at 200 a
        // call so a runaway script cannot fill the scene. The copies go into the player's cell, not the anchor's.
        const want=Math.trunc(this.num(a[1])); if(want<=0) return;
        const id=String(a[0]), n=Math.min(200, want), dist=this.num(a[2]), dir=this.num(a[3])|0;
        if(want>200) this.say(ctx.run.script, 'warn', 'PlaceAtMe '+want+': the Preview places 200 (the game places them all)');
        const sc=App._scene, pc=sc && sc.centre? this.cellOf({player:true}) : null;
        const r=this.rotOf(at), cell=pc!=null && (pc || !(sc.centre && sc.centre.kind==='int'))? pc : this.cellOf(at);
        // Out from the anchor, the next direction when the way is blocked, onto the surface (`placeSpot`, cs-ghidra/archive/r69_open_rows.md).
        // A spot for every copy, with the earlier copies already in the world (the loop 0x5097f2 to 0x509943 calls 0x45d960 for
        // each: cs-ghidra/archive/r74_todo_guesses.md 2.1, H). Only statics block the level ray (r72 5), so the copies of a static
        // stand in the way of the later ones; those of anything else do not, and share the first spot.
        const rot=[r[0]||0, r[1]||0, r[2]||0], blocks=this.isStaticObj({id}), box=blocks? this.placeBox(id) : null, earlier=[];
        let pos=null;
        for(let k=0;k<n;k++){
          if(!pos || box) pos=this.placeSpot(at, dist, dir, id, earlier);
          // The anchor's whole rotation, all three axes (the player's is its heading): cs-ghidra/archive/r69_open_rows.md.
          this.placed.push({id, pos:pos.slice(), rot:rot.slice(), scale:1, key:'scr:'+(++this._placeN), cell, from:-1, door:null, gc:false, mark:'', hist:null, moved:0});
          if(box) earlier.push({pos:pos.slice(), rot, box, parts:this.placeParts(id)});
        }
        this._dirtyScene=true; did(fn==='placeatpc'? 'PlaceAtPC '+id : 'PlaceAtMe '+id); return;
      }
      case 'changeweather': case 'forceweather': {
        const n=this.num(a[fn==='changeweather'? 1 : 0])|0, w=$('#p_weather');
        // The game's ChangeWeather sets one region's weather, 0-9 (cs-ghidra/archive/r43_sky.md); ForceWeather is not a game
        // function (the CS would not compile it). The Preview has one sky, so it shows the weather asked for.
        if(fn==='forceweather'){ const k='fw|'+ctx.run.script; if(!this._logged.has(k)){ this._logged.add(k); this.say(ctx.run.script, 'warn', 'ForceWeather is not a Morrowind function (the Preview runs it; the game does not)'); } }
        if(fn==='changeweather' && (n<0 || n>9)){ this.say(ctx.run.script, 'warn', 'ChangeWeather '+n+': the game takes 0-9'); return; }
        // That region's weather (25_sky.js); what is seen changes only when the player is in it (cs-ghidra/archive/r43_script.md 2.2): with
        // "Weather changes" on, by the game's transition; off, the picker follows.
        const r=fn==='changeweather' && typeof Sky==='object' && Sky.changeWeather? Sky.changeWeather(String(a[0]), n) : {here:true};
        if(fn==='changeweather') did('ChangeWeather '+a[0]+' '+n+(r.here? '' : ' (not the player\'s region: nothing changes in view)'));
        if(r.here && !(typeof Sky==='object' && Sky.simulate && fn==='changeweather') && w && w.options[n] && w.selectedIndex!==n){
          w.selectedIndex=n; w.dispatchEvent(new Event('change')); if(fn==='forceweather') did('ForceWeather '+n);
        }
        return;
      }
      // ModRegion "region" clear cloudy foggy overcast rain thunder ash blight snow blizzard: the ten chances (each a
      // byte), then the region's weather rolled again at once (cs-ghidra/archive/r43_sky.md 1); seen as ChangeWeather's is.
      case 'modregion': {
        if(typeof Sky!=='object' || !Sky.modRegion) return;
        const r=Sky.modRegion(String(a[0]), a.slice(1, 11).map(x=>this.num(x)));
        did('ModRegion '+a[0]+' -> '+(Sky.WEATHERS[r.idx]||r.idx)+(r.here? '' : ' (not the player\'s region)'));
        const w=$('#p_weather');
        if(r.here && !Sky.simulate && w && w.options[r.idx] && w.selectedIndex!==r.idx){ w.selectedIndex=r.idx; w.dispatchEvent(new Event('change')); }
        return;
      }
      case 'fadein': this.fade(0, this.num(a[0])); did('FadeIn '+a[0]); return;
      case 'fadeout': this.fade(1, this.num(a[0])); did('FadeOut '+a[0]); return;
      case 'fadeto': this.fade(this.num(a[0])/100, this.num(a[1])); did('FadeTo '+a[0]); return;
      case 'startscript': this.start(String(a[0])); did('StartScript '+a[0]); return;
      case 'stopscript': { const k=String(a[0]).toLowerCase(), g=this.globalRun.get(k); if(g){ if(g.locals) this._kept.set(k, g.locals); this.globalRun.delete(k); did('StopScript '+a[0]); } return; }
      case 'setjournalindex': case 'journal': {
        const k=String(a[0]).toLowerCase(), v=this.num(a[1])|0;
        if(fn==='setjournalindex' || v>(this.state.journal.get(k)||0)) this.state.journal.set(k, v);
        // `Journal` also writes the index's entry in Play's journal (95_wg_play_books.js; SetJournalIndex writes none).
        if(fn==='journal' && Boolean(globalThis.WgPlayBooks) && globalThis.WgPlayBooks.entry) globalThis.WgPlayBooks.entry(k, v);
        did((fn==='journal'? 'Journal ' : 'SetJournalIndex ')+a[0]+' '+v); this.drawState(); return;
      }
      case 'messagebox': {
        // The text's %s, %g, %.2f filled from the arguments after it; the rest are buttons.
        const raw=String(a[0]==null? '' : a[0]); let k=1;
        // The game passes every number as a double, so %d prints garbage there (cs-ghidra/archive/r43_script.md 2).
        if(/%d/i.test(raw)){ const w='mb%d|'+ctx.run.script; if(!this._logged.has(w)){ this._logged.add(w); this.say(ctx.run.script, 'warn', 'MessageBox %d: the game passes numbers as doubles, so %d prints garbage there; use %g or %.0f'); } }
        let text=raw.replace(/%(\.\d+)?[sgfd]/gi, m=>{ const v=a[k++]; return typeof v==='number' && /f/i.test(m)? v.toFixed(+((m.match(/\.(\d+)/)||[])[1]||2)) : String(v==null? '' : v); });
        // Then ^PCName and the rest, the player's (95_wg_play_talk.js `fill`; the game calls it from here, 0x505cd6).
        if(typeof WgTalk==='object' && WgTalk.fill && typeof WgPlay==='object' && WgPlay.on) text=WgTalk.fill(text, null);
        const buttons=a.slice(k).map(String);
        did('MessageBox '+text+(buttons.length? ' ['+buttons.join(' | ')+']' : ''));
        if(buttons.length){ this.msg={run:ctx.run, text, buttons}; this.drawMsg(); }
        else if(typeof WgMenus==='object') WgMenus.notify(text);
        return;
      }
      case 'choice': did('Choice '+a.filter((_, i)=>i%2===0).join(' | ')+' (only in a dialogue result)'); return;
      case 'addtopic': { const k=String(a[0]); this.topics.add(k); did('AddTopic '+k); this.drawState(); return; }
      case 'forcegreeting': if(t && !t.player){
        this.flash(t);
        // Play: the greeting in the game's dialogue window (95_wg_play_talk.js).
        if(typeof WgTalk==='object' && WgTalk.canTalk()){ did('ForceGreeting: '+t.id+' greets the player'); WgTalk.talkTo(t, {}); return; }
        // The greeting itself in the Dialogue window's In game tab, when the Editor has it.
        const open=typeof WgDial==='object' && WgDial.greetFrom? WgDial.greetFrom(t.id) : Promise.resolve(false);
        Promise.resolve(open).then(ok=>did('ForceGreeting: '+t.id+' greets the player'+(ok? ' (in the Dialogue window\'s In game tab)' : ' (open the Editor to see the dialogue)')));
      } return;
      case 'additem': case 'removeitem': case 'drop': {
        const A=this.actorOf(t); if(!A){ if(fn==='drop' && t) this.say(ctx.run.script, 'warn', 'Drop: the game drops only from an actor'); return; }
        const id=String(a[0]).toLowerCase(), n=Math.trunc(this.num(a[1]));
        if(fn==='drop'){ this.scriptDrop(t, A, id, n, a[0]); did('Drop '+a[0]+' '+n); this.drawState(); return; }
        // As the game (r22 row 2): AddItem adds |n| (0 adds 1 and logs "Count of 0 not allowed on items"); RemoveItem
        // removes one at a time, n times, so 0 or less removes nothing. (The game keeps a negative sign on the stack
        // for AddItem -n; every reader uses the absolute value, so it is not modeled.)
        let add=Math.abs(n);
        if(fn==='additem' && n===0){ add=1; this.say(ctx.run.script, 'warn', 'Count of 0 not allowed on items'); }
        const was=A.items.get(id)||0, now=fn==='additem'? was+add : Math.max(0, was-Math.max(0, n));
        // RemoveItem takes a worn one off before each it removes (`Actor::removeItem` 0x4965d0, silently), so what is left of
        // the stack is not worn; an actor does not dress again by it.
        // Which copy goes: one with data of its own first, as-new ones last (95_wg_play_menus.js `WgCopies.remove`, 0x499370).
        if(fn==='removeitem' && typeof WgCopies==='object' && WgCopies.remove){
          if(n>0 && was>0){ WgCopies.remove(A, id, n); if(A.key==='player' && typeof WgMenus==='object' && WgMenus.D) WgMenus.applyGear(A); }
        }
        else{
          if((!now || (fn==='removeitem' && n>0 && was>0)) && A.equipped && A.equipped.delete(id)) A._gearSig=null;
          if(now) A.items.set(id, now); else{ A.items.delete(id); if(typeof WgCopies==='object') WgCopies.clear(A, id); }
        }
        did((fn==='additem'? 'AddItem ' : 'RemoveItem ')+a[0]+' '+n+' ('+now+' now)');
        this.drawState(); return;
      }
      case 'equip': did('Equip '+a[0]); return;
      case 'addspell': case 'removespell': {
        const A=this.actorOf(t); if(!A) return;
        A.spells=A.spells||new Set();
        const k=String(a[0]).toLowerCase();
        // AddSpell of a spell the actor carries does nothing at all: its own list, then its race's, then for the player its
        // birthsign's are tested first (0x50ba40 to 0x50ba5c; cs-ghidra/archive/r105_blight_heights_placeatme.md 1). So it does not start
        // a storm's blight the player carries with nothing started; RemoveSpell and then AddSpell does.
        if(fn==='addspell' && this.carriesSpell(A, k)){ did('AddSpell '+a[0]+': already carried, nothing done'); return; }
        if(fn==='addspell') A.spells.add(k); else A.spells.delete(k);
        // A storm's blight taken off goes with its mark: given again, it starts (95_wg_play_fight.js `idle`).
        if(fn==='removespell' && A._blightIdle) A._blightIdle.delete(k);
        // What it can cast in a fight, its own list (the record's stays as it is).
        if(A.fight && A.key!=='player'){
          const l=(A.fight.spells||[]).filter(x=>x!==k), d=this.spellDefs.get(k);
          if(fn==='addspell' && d && (d.kind===0 || d.kind===5)) l.push(k);
          A.fight.spells=l;
        }
        this.abilityChange(A, k, fn==='addspell');
        // An ability, blight, disease or curse is in force at once; RemoveSpell ends every effect whose source it is
        // (cs-ghidra/archive/r43_script.md 2; GetEffect, GetSpellEffects).
        { const fx=this.spellFx.get(k); A.cspells=A.cspells||new Set();
          if(fn==='addspell'){ if(fx && fx.kind>=1 && fx.kind<=4) A.cspells.add(k); }
          else{ A.cspells.delete(k); if(A.on) A.on=A.on.filter(x=>x.k!==k); } }
        did((fn==='addspell'? 'AddSpell ' : 'RemoveSpell ')+a[0]); this.drawState(); return;
      }
      case 'cast': case 'explodespell': {
        // The caster is the script's own reference (`ref->` names another), the target the named actor for Cast and
        // the caster for ExplodeSpell (cs-ghidra/archive/r30.md 1). A global script has no reference: the game does nothing.
        const sk=String(a[0]).toLowerCase();
        if(!t){ this.say(ctx.run.script, 'do', (fn==='cast'? 'Cast ' : 'ExplodeSpell ')+a[0]+' does nothing: a global script has no reference to cast from'); return; }
        const on=fn==='cast'? this.target(String(a[1]||'').toLowerCase(), ctx) : t;
        // At an object that is no actor, its Lock and Open land on that object (93_wg_magic.js `castAtObject`,
        // cs-ghidra/archive/r52_followups.md 3).
        if(on && !on.player && !this.isActorRef(on) && typeof WgMagic==='object'){ const lk=WgMagic.castAtObject(this, on, sk); if(lk) this.say(ctx.run.script, 'do', 'Cast '+a[0]+' on '+(on.id||'it')+': '+lk); }
        if(!this.actorOf(on)) return;
        const A=this.actorOf(on), castN=++this._castN, label=(fn==='cast'? 'Cast ' : 'ExplodeSpell ')+a[0]+(fn==='cast'? ' on '+(on.player? 'the player' : on.id) : '');
        // A Cast with a Target-range effect launches a bolt (`launchBolt`): its Self and Touch effects land at the
        // release, its Target effects where the bolt ends. Without one (an ExplodeSpell aims at itself; a spell the
        // data has no bolt for) all of it lands at once, on the named target, as before.
        const spec=fn==='cast'? this.spellBolts.get(sk) : null;
        if(spec){
          const now=this.castSpell(t, on, sk, 'now', castN), flight=this.launchBolt(t, on, sk, spec, ctx.run.script, castN);
          // In force (GetEffect, GetSpellEffects): its Self effects on the caster, its Touch ones on the target now; its
          // Target ones where the bolt lands (`endBolt`).
          this.inForceAdd(this.actorOf(t, true), sk, 0); this.inForceAdd(A, sk, 1);
          if(now){ this.standIn(A, sk); this.flash(on); }
          did(label+' ('+(now? now+'; ' : '')+flight+')'); return;
        }
        // In force: Self effects on the caster, the others on the target; flashed.
        this.inForceAdd(this.actorOf(t, true), sk, 0); this.inForceAdd(A, sk, 1); this.inForceAdd(A, sk, 2);
        this.standIn(A, sk);
        this.flash(on);
        const what=this.castSpell(t, on, sk, undefined, castN);
        did(label+' ('+what+')'); return;
      }
      case 'fall': {
        // Fall (0x507148, cs-ghidra/archive/r107_script_runtime_leftovers.md 3): the actor falls from where it stands, its present
        // height the one fallen from, with no knock-down and no damage of its own; the landing hurts by the distance since, and on
        // the ground it lands at once with none. The player: the walk's own fall takes over (06_gl.js `_walkStep`, the landing's
        // cost in 71_wg_walk.js `fall`). TODO(r107 guess): Play has no fall for an NPC or creature, so there it does nothing.
        if(t && t.player){
          const R=typeof App==='object' && App.R, w=R && R.walkSt, eye=(typeof WALK==='object' && WALK.eye)||116;
          if(w && !R.noclip && typeof R._eye==='function'){ const e=R._eye(); w.ground=false; w.z0=e[2]-eye; did('Fall'); }
          return;
        }
        this.say(ctx.run.script, 'skip', 'Fall on '+((t && t.id)||'it')+': Play has no fall for an NPC or creature');
        return;
      }
      case 'playgroup': case 'loopgroup': {
        // Played on the object's mesh (`playAnim`). The unpatched game asks PlayGroup's group with the loop count -1
        // and LoopGroup's with its count (r43_script 2.2), the flag handed over as the request mode, and the group's kind
        // (`groupKind`, the game's table 0x78b0a8) decides what both do (cs-ghidra/archive/r70_open_rows.md 2 and
        // r74_todo_guesses.md 2, rated H; animation_and_nif 7.4):
        // - kind 1, a looping group (the idles, the walks, Torch...): flag 0 (the default) after what a script already plays
        //   on it (a looping group then ends at the end of its loop, `loopCut`), 1 at once from Start, 2 at once from Loop
        //   Start (key index 2), the sound keys before it skipped (r74 2.3). PlayGroup loops it until something else is
        //   asked for on those bones, LoopGroup the count's times more, in every mode. Asked again for while it plays,
        //   before its Loop Stop, nothing restarts in any mode; only what waits on those bones is dropped (r74 2.2).
        // - kind 0 (the hits, deaths, knock-downs): flags 0 and 1; 2 does nothing for it (r70), played as flag 0 does.
        // - kinds 2 to 7 have no loop counter (r74 2.4): played once. Kinds 2, 3 and 4 (the creature attacks, the ranged
        //   weapon groups, Shield) start at once whatever the flag; kind 5 (PickProbe) takes flag 1 alone; kinds 6 and 7
        //   (SpellCast, HandToHand and the melee weapon groups) take none of flags 0 to 2, so a script cannot play them.
        // The unpatched game asks for a script's group on its first slot alone, the lower body (Bip01, the pelvis, spine
        // and legs): an NPC's upper body and arms stay in what they played (cs-ghidra/archive/r37.md 1, against r29: the
        // all-three-slots request it read is the Morrowind Code Patch's own code). A creature whose bones are not Biped
        // is all lower body, so it plays whole. Mask 1, the LowerBody bone group; with fix 132 switched on, the whole body.
        if(!t || t.player) return;
        const lg=fn==='loopgroup', grp=String(a[0]), kind=this.groupKind(grp), f0=this.num(a[lg? 2 : 1])|0;
        const mask=this.patched(132)? 15 : 1;
        if((kind===6 || kind===7) && f0>=0 && f0<=2 || kind===5 && (f0===0 || f0===2)){
          const said='nokind|'+grp.toLowerCase()+'|'+f0;
          if(!this._logged.has(said)){ this._logged.add(said); this.say('', 'skip', (lg? 'LoopGroup ' : 'PlayGroup ')+a.join(' ')+': the game plays nothing for '+grp+' with flag '+f0+' (r74)'); }
          return;
        }
        // Flag 2 on a play-once group does nothing: flag 0's (r70). A name outside the game's 150 groups (the compiler
        // refuses it; Play still runs it) counts as play-once for PlayGroup and keeps its count for LoopGroup.
        // Kinds 2 to 5 start at once.
        const flag=kind>=2? 1 : f0===2 && kind!==1? 0 : f0;
        if(kind===1 && this.sameBeforeLoopStop(t.key, grp, mask)) return;
        // Asked again while it plays (every frame, in some scripts): nothing to do or to say.
        if(flag!==0 && this.animPlaying(t.key, grp) && !lg) return;
        const loops=kind!==1 && kind!=null? 0 : lg? Math.max(0, this.num(a[1])|0) : kind===1? Infinity : 0;
        this.playAnim(t.key, grp, loops, 1, lg? 'LoopGroup' : 'PlayGroup', {queued:flag===0, mask, fromLoopStart:kind===1 && flag===2});
        did((fn==='playgroup'? 'PlayGroup ' : 'LoopGroup ')+a.join(' ')); this.drawLive(); return;
      }
      // SkipAnim (0x507252: every body slot of the reference held, cs-ghidra/archive/r52_anim.md 6): its animation does not
      // advance this frame. The game's animation update sets the hold again for any reference with a mobile, so it lasts
      // one frame: a script calls it every frame to keep the pose. Asked twice in a frame, it holds once. The game holds
      // any animated reference; the Preview only one drawn from its animation pool (the others share their clocks with
      // every copy of the mesh): its links' clocks are put back by this frame's time.
      case 'skipanim': {
        const L=t && t.key && typeof App==='object' && App._liveRefs && App._liveRefs.get(t.key);
        if(!L || !L.pool || typeof WgAnimPool!=='object' || L._skipFrame===this._frameN) return;
        L._skipFrame=this._frameN;
        const dt=this._dt||0;
        for(const x of WgAnimPool.links(L)) if(x && x.freq) x.phase=(+x.phase||0)-x.freq*dt;
        return;
      }
      case 'sethealth': case 'setmagicka': case 'setfatigue':
      case 'modhealth': case 'modmagicka': case 'modfatigue':
      case 'modcurrenthealth': case 'modcurrentmagicka': case 'modcurrentfatigue': {
        const A=this.actorOf(t); if(!A) return;
        const which=/health/.test(fn)? 0 : /magicka/.test(fn)? 1 : 2, v=this.num(a[0]);
        const field=['hp','mp','fp'][which];
        if(fn.startsWith('set')){ A[field]=v; A.max[which]=v; }
        else if(fn.startsWith('modcurrent')) A[field]=Math.min(A.max[which], A[field]+v);
        else { A.max[which]+=v; A[field]+=v; }
        did(s.raw);
        if(which===0) this.hurt(A, 0, null, ctx);
        this.drawState(); return;
      }
      case 'resurrect': { const A=this.actorOf(t); if(A && A.dead){ A.dead=false; A.hp=A.max[0]; A.ondeathSeen=false; A._ev=0; A._lie=null; A._laid=false; A._reactUntil=0; A._face=null; A._faceAt=null; { const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(A.key); if(L) L.hold=false; } const r=this.rotOf(t); r[0]=0; this.place(t, {rot:r}); did('Resurrect'); } return; }
      case 'aiwander': case 'aitravel': case 'aifollow': case 'aiescort': case 'aiactivate': this.ai(t, fn.slice(2), a, ctx); did(s.raw); return;
      // StartCombat adds the foe to the actor's enemies (the first one is its target); the foe is not told: it fights
      // back once struck, or when its own fight score says so (cs-ghidra/archive/r38.md 1).
      // StartCombat also marks the target attacked (GetAttacked 1: cs-ghidra/archive/r39_settle.md, cs-ghidra/archive/r43_script.md 2).
      // Only when the target's group has no alert state yet or is the assaulted side: then that group is the assaulted
      // side (0) and the starter's the aggressor's (1; `alertSet`).
      case 'startcombat': {
        const A=this.actorOf(t), o=this.target(String(a[0]).toLowerCase(), ctx);
        if(A && o && !A.dead){
          const tg=o.player? {player:true} : o, al=this.alertOf(tg);
          this.enemyAdd(A, tg);
          if(al==null || al===0){ const B=!o.player && this.actorOf(o, true); if(B) B.attacked=true; this.alertSet(tg, 0); this.alertSet(A.t, 1); }
          did('StartCombat '+a[0]);
        }
        return;
      }
      // StopCombat (cs-ghidra/archive/r52_followups.md 2, cs-ghidra/archive/r39_settle.md 2, cs-ghidra/archive/r40_combat.md 4.4): only an actor in combat; then
      // each member of its ally group that is fighting (itself included), and, when it had a target, each fighting
      // member of the target's group. No one else in the cell.
      case 'stopcombat': {
        const A=this.actorOf(t); if(!A || !this.inCombat(A)) return;
        // A group always holds its own actor; `allies` leaves the player out of the player's own.
        const group=o=>(o.player? [this.actorOf({player:true}, true)] : []).concat(this.allies(o));
        const tg=A.combat, who=group(A.t).concat(tg? group(tg) : []);
        let any=false;
        for(const B of who) if(B && this.inCombat(B)){ this.combatEnd(B); any=true; }
        if(any) did('StopCombat'); return;
      }
      // The game runs the object's own activation here (a door opens, an item is taken, an NPC talks) and leaves
      // OnActivate at 0 (cs-ghidra/archive/r43_script.md 2: so "if OnActivate ... Activate" does not loop).
      case 'activate': if(t && typeof WgMenus==='object' && WgMenus.scriptActivate(t)){ did('Activate: '+(t.id||'it')); return; }
        // A door whose script an NPC asked by walking into it (95_wg_play.js `npcDoor`): it swings.
        if(t && typeof WgPlay==='object' && WgPlay.npcActivated && WgPlay.npcActivated(t)){ did('Activate: '+(t.id||'it')+' (asked by an NPC)'); return; }
        if(t) did('Activate: the game activates '+(t.id||'it')+' here (its door, pickup or dialogue)'); return;
      // Lock writes the level given and the locked bit, 0 too: locked at level 0 (0x50c54f). Without a level: the one it had.
      case 'lock': if(t && !t.player){ const lv=a.length? Math.max(0, this.num(a[0])|0) : this.lockState(t).level; this.locks.set(t.key, lv||(a.length? this.LOCK_0 : 100)); did('Lock '+(a[0]==null? '' : a[0])); } return;
      case 'enablelevelupmenu': if(typeof WgPlayFight==='object' && typeof WgPlay==='object' && WgPlay.on) WgPlayFight.levelMenu(); did('EnableLevelupMenu'); return;
      case 'unlock': if(t && !t.player){ this.unlockRef(t); did('Unlock'); } return;
      case 'setfight': case 'setflee': case 'sethello': case 'setalarm': case 'modfight': case 'modflee': case 'modhello': case 'modalarm': {
        const A=this.actorOf(t); if(!A) return;
        const i=this.RATE[fn], v=this.num(a[0])|0;
        A.rates=A.rates.slice(); A.rates[i]=fn.startsWith('mod')? (A.rates[i]||0)+v : v;
        did(fn+' '+a[0]); return;
      }
      // The level is the base record's (cs-ghidra/archive/r43_script.md 3), so every reference of that NPC; the player's too.
      case 'setlevel': { const A=this.actorOnly(t); if(!A || A.tag!=='NPC_') return; if(A.key==='player') this.state.pcLevel=this.num(a[0])|0; else this._levelSet.set(A.id, this.num(a[0])|0); did(s.raw); return; }
      case 'pcjoinfaction': case 'pcraiserank': case 'pclowerrank': case 'pcexpell': case 'pcclearexpelled': did(this.faction(fn, this.factionOf(a[0], t))); return;
      case 'setpcfacrep': case 'modpcfacrep': did(this.faction(fn, this.factionOf(a[1], t), this.num(a[0])|0)); return;
      // The player's bounty (cs-ghidra/archive/r42_fight.md 1.2: the guards' confront reads it). PayFine takes the stolen goods.
      case 'setpccrimelevel': case 'modpccrimelevel': {
        const v=this.num(a[0])|0;
        this.state.pcBounty=Math.max(0, fn==='modpccrimelevel'? this.bounty()+v : v); did(fn+' '+a[0]+' (bounty '+this.state.pcBounty+')'); return;
      }
      // PayFine and PayFineThief (`crimePayFine` 0x56ae70, `crimePayFineThief` 0x56b3a0; cs-ghidra/archive/r52_dialogue.md 7.2): no gold
      // taken and the bounty kept (the guard's result script removes the gold and runs SetPCCrimeLevel 0 itself); every
      // arrest and the fights with the player's side end. PayFine also confiscates the stolen goods (95_wg_play_fight.js), and
      // either ends the marks of whoever the player talks to and offered a thing stolen from them.
      case 'payfine': case 'payfinethief': this.arrestOver();
        if(typeof WgPlayFight==='object' && WgPlayFight.confiscate){
          const P=this.actors.get('player');
          if(fn==='payfine') WgPlayFight.confiscate(P);
          if(P && P._offered){ const who=typeof WgTalk==='object' && WgTalk.who; if(!who || who.key===P._offered.key || who.id===P._offered.id) WgPlayFight.forgive(P, P._offered.mark); P._offered=null; }
        } did((fn==='payfine'? 'PayFine' : 'PayFineThief')+' (the arrest ends; bounty '+this.bounty()+')'); return;
      // GoToJail (`goToJail` 0x56b5d0, r52 7.3): the bounty 0 and the arrest over at once; the days in prison are Play's.
      case 'gotojail': {
        const b=this.bounty(); this.state.pcBounty=0; this.arrestOver();
        did('GoToJail (bounty '+b+')');
        if(typeof WgTalk==='object') WgTalk.jail(b);
        return;
      }
      case 'disableplayercontrols': this.controlsOff=true; did('DisablePlayerControls'); return;
      case 'showmap': if(typeof WgPlayMap==='object') WgPlayMap.show(a[0]); did('ShowMap '+a[0]); return;
      // PlayBink "file" skip: the video over the whole window, Esc closing it when the second argument is not 0
      // (cs-ghidra/archive/r50_play_research.md 1.2). The script stops here and goes on after the video (`binkWait`).
      case 'playbink': {
        const file=String(a[0]==null? '' : a[0]).trim(), esc=!!this.num(a[1]);
        if(!file){ this.say(ctx.run.script, 'warn', 'PlayBink: the file name is required'); return; }
        if(typeof WgVideo!=='object' || !WgVideo.play){ did('PlayBink '+file+' (no video player on this page)'); return; }
        did('PlayBink '+file+(esc? ' (Esc skips)' : ' (it cannot be skipped)'));
        throw {bink:true, file, esc, path:ctx.pos.slice(0, ctx.depth+1).map(p=>({i:p.i, b:p.b}))};
      }
      case 'enableplayercontrols': this.controlsOff=false; did('EnablePlayerControls'); return;
      // Play's rest (95_wg_play_rest.js).
      case 'showrestmenu': if(typeof WgPlayRest==='object') WgPlayRest.fromScript(ctx.self); did('ShowRestMenu'); return;
      case 'wakeuppc': if(typeof WgPlayRest==='object') WgPlayRest.wake(); did('WakeUpPC'); return;
      // Character creation and what a new game turns off and on: Play's (95_wg_play_chargen.js).
      case 'enablenamemenu': case 'enableracemenu': case 'enableclassmenu': case 'enablebirthmenu': case 'enablestatreviewmenu':
      case 'enablestatsmenu': case 'enableinventorymenu': case 'enablemagicmenu': case 'enablemapmenu': case 'enableplayerfighting':
      case 'disableplayerfighting': case 'enableplayermagic': case 'disableplayermagic': case 'enableplayerjumping': case 'disableplayerjumping':
      case 'enableplayerviewswitch': case 'disableplayerviewswitch': case 'enablevanitymode': case 'disablevanitymode': case 'enablerest':
        if(typeof WgChargen==='object') WgChargen.script(fn);
        did(fn); return;
      // Mark, Recall and the Interventions refused, or not (the game's one byte for it: cs-ghidra/archive/r52_misc.md 6).
      // Kept after the chargen calls above, never between them: the menus' labels fell through to EnableTeleporting there.
      case 'enableteleporting': if(typeof WgChargen==='object') WgChargen.off.delete('teleport'); did('EnableTeleporting'); return;
      case 'disableteleporting': if(typeof WgChargen==='object') WgChargen.off.add('teleport'); did('DisableTeleporting'); return;
    }
    this.unknown(ctx.run.script, fn);
  },
  /* ---- actors: what they carry, their health, AI and fights ------------------------------ */

  /** The cell an object stands in: an interior's lowercased name, or '' for an exterior. */
  /** Whether `name` (lower case) is the name of the cell the reference is in now: its interior, or the exterior cell of
   *  the scene that holds it (a named exterior cell, as the game compares the cell's own name). */
  ownCellNamed(t, name){
    if(!name) return false;
    if(this.cellOf(t)===name) return true;
    const key=t && t.key;
    return !!key && ((App._scene && App._scene.cells)||[]).some(c=>c.kind!=='int' && String(c.name||'').toLowerCase()===name && (c.refs||[]).some(r=>r && r.key===key));
  },
  cellOf(t){
    const sc=App._scene, cells=(sc && sc.cells)||[];
    if(t && t.player){ const c=sc && sc.centre; return c && c.kind==='int'? String(c.name||'').toLowerCase() : ''; }
    const key=t && t.key;
    // Which interior holds it, by an index per scene (it was a walk over every reference).
    { const c=key && this.sceneIx().cellOfKey.get(key); if(c) return String(c.name||'').toLowerCase(); }
    const it=key && this.inst.get(key); if(it && it.cell && !/^-?\d+,-?\d+$/.test(it.cell)) return it.cell;
    const p=key && this.placed.find(q=>q.key===key); if(p) return p.cell||'';
    const int=cells.find(c=>c.kind==='int');
    return int && !cells.some(c=>c.kind!=='int')? String(int.name||'').toLowerCase() : '';
  },
  /** An actor's (or container's) state, made the first time a script asks: what the load
   *  order says it carries and its health, magicka and fatigue (an NPC whose stats the game
   *  works out starts at 100 each). The player starts with nothing and 100s; the panel sets
   *  both. */
  actorOf(t, quiet){
    if(!t) return null;
    const key=t.player? 'player' : t.key; if(!key) return null;
    let A=this.actors.get(key);
    if(A) return A;
    const def=t.player? null : (typeof WgPlaySpawn==='object' && WgPlaySpawn.defOf(key, t.id)) || this.actorDefs.get(t.id);
    const st=(def && def.stats)||[100, 100, 100];
    const items=new Map(((def && def.items)||[]).filter(([, n])=>n).map(([i, n])=>[i, Math.abs(n)]));
    A={key, id:t.player? 'player' : t.id, tag:t.player? 'NPC_' : def? def.tag : '', t:t.player? {player:true} : t,
      items,
      // The abilities (SPEL type 1) whose constant effects are in `move.burdenMod` / `strengthMod` (its record's, then AddSpell / RemoveSpell: `abilityChange`).
      abil:new Set((def && def.abils)||[]),
      // Its level (NPDT: GetLevel) and the spells in force on it from the start (GetEffect, GetSpellEffects).
      level:def? (def.level!=null? def.level|0 : def.stats? def.stats[3]|0 : 0) : 0, cspells:new Set((def && def.cspells)||[]),
      hp:st[0], mp:st[1], fp:st[2], max:st.slice(0, 3), ai:null, combat:null, dead:false, attacked:false, _hitT:0,
      // How it fights (its NPDT's level, strength, agility, attack skill and, for a creature,
      // its strongest attack); the player, and an NPC without its race or class: middling numbers.
      fight:{level:st[3]||1, str:st[4]||50, agi:st[5]||50, attack:st[6]||(t.player? 50 : 35), most:st[7]||0,
        // Its fight sheet, skills and gear (92_wg_combat.js; `readScene`): null for the player and such an NPC.
        sheet:(def && def.fighter)||null, skills:(def && def.skills)||null, gear:(def && def.gear)? Object.assign({}, def.gear) : null,
        // Its own copies of what wears (r39.md 4): each armor piece's condition, its weapon's, its ammunition left; its spells.
        armor:((def && def.armor)||[]).map(p=>Object.assign({cond:p.health}, p)), spells:(def && def.spells)||[],
        // Its resistances by slot from abilities (always) and worn constant enchantments (on from load, off after a
        // fight: cs-ghidra/archive/r52_followups.md 1), cs-ghidra/archive/r40_combat.md 1.
        resist:(def && def.resist)||null, resistEn:(def && def.resistEn)||null, enchFx:(def && def.enchFx)||null, shields:(def && def.shields)||null},
      // How it moves (its Speed and Athletics; a creature has no Athletics) and its AI
      // ratings, [hello, fight, flee, alarm], for 77_wg_ai.js. Such an NPC moves
      // at a middling Speed.
      move:{speed:st[8]!=null? st[8] : 50, athletics:st[9]!=null? st[9] : (def && def.tag==='CREA'? -1 : 30), creature:!!(def && def.tag==='CREA'),
        // Its race's weight for its sex (the walk divisor; none when the race is unknown), its
        // Strength (capacity = 5 x it) and what it carries by what each weighs, for the
        // over-encumbered stop (77_wg_ai.js `speeds`, cs-ghidra/archive/r16.md 2 and 4). `items` is the
        // live inventory, so a burden follows what a script gives or takes. Such an
        // NPC has no Strength here: its burden is not known and it is never stopped.
        weight:(def && +def.weight>0)? +def.weight : 0, strength:(def && def.stats && +def.stats[4]>0)? +def.stats[4] : 0,
        // Its abilities' constant effects (cs-ghidra/archive/r27.md 5): Burden less Feather added to the burden (below 0 is 0), and Fortify
        // less Drain on Strength, so that capacity is by the current Strength (77_wg_ai.js `encumbrance`).
        burdenMod:def && def.consts? (def.consts[0]|0)-(def.consts[1]|0) : 0, strengthMod:def && def.consts? def.consts[2]|0 : 0,
        // Its Resist Magicka less Weakness to Magicka (abilities, worn enchantments): what a Cast's Burden and Drain
        // Strength are resisted by (`castSpell`, cs-ghidra/archive/r31.md).
        resistMagicka:def && def.consts? def.consts[3]|0 : 0,
        items:def? items : null, itemWeight:def? (id=>this.itemWeights.get(String(id).toLowerCase())||0) : null},
      rates:(def && def.rates)||[0, 0, 0, 0],
      // The class of the boots it wears (0 none, 1 Light, 2 Medium, 3 Heavy: its footsteps,
      // 91_wg_animsound.js) and whether it flies (the fight score's vertical term, 77_wg_ai.js).
      boots:(def && def.boots)|0, flies:!!(def && def.flies),
      // A creature with the Biped or Weapon and Shield flag opens swinging doors it walks into, as an NPC does (95_wg_play.js `opensDoors`).
      biped:!!(def && def.biped),
      // Whether its class id is "guard": the fight score's rule against a werewolf or a creature fighting an NPC (cs-ghidra/archive/r27.md 4).
      guard:!!(def && def.guard),
      // Its own faction, lower case ('' none or a creature): `crimeSeen`'s expulsion, `factionOf`.
      faction:(def && def.faction)||''};
    this.actors.set(key, A);
    // Its worn constant enchantments are on from load: equipping such an item starts its effects with no combat or
    // player test (cs-ghidra/archive/r52_followups.md 1); a fight's end takes them off (`combatEnd`), the next fight puts them back.
    if(A.fight.enchFx || A.fight.resistEn){ A._enchOn=true; if(typeof WgCombat==='object' && WgCombat.enchApply) WgCombat.enchApply(this, A, true); }
    if(typeof WgPlaySpawn==='object') WgPlaySpawn.made(A);
    if(!quiet) this.drawState();
    return A;
  },
  dist(a, b){ if(!a || !b) return Infinity; const p=this.posOf(a), q=this.posOf(b); return Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]); },
  /** How high the sight ray starts and ends over an actor's feet (scene units, `los`): 5 above the actor's own height
   *  (its float at +0x2c), not scaled by race or by the reference's scale: 133 + 5 = 138 for the player and every NPC, a
   *  creature its own model's box height + 5 (`modelHeight`; cs-ghidra/archive/r74_todo_guesses.md 3.1, H, 0x53b200, 0x53b190). */
  SIGHT_ABOVE:5,
  headOf(t){
    if(!t || t.player || t.key==='player') return this.BODY_HEIGHT+this.SIGHT_ABOVE;
    const r=this.refOf(t), d=this.actorDefs.get(String(t.id||(r && r.id)||'').toLowerCase());
    if(d && d.tag==='NPC_') return this.BODY_HEIGHT+this.SIGHT_ABOVE;
    return this.modelHeight(t)+this.SIGHT_ABOVE;
  },
  /** The distance sight ends at: the game's Render Distance setting, held to 2500..7168 (cs-ghidra/archive/r72_guesses_and_rows.md 1,
   *  H): in Play its Options' slider (95_wg_play_options.js `viewDist`). Until that is moved, an OpenMW install's viewing
   *  distance (25_sky.js `openmwFog`) stands in, held to the same limits, else 7168, the slider's top (M; the exe's own
   *  default is 4834). */
  viewDistance(){
    const own=typeof WgPlay==='object' && WgPlay && WgPlay.on && typeof WgPlayOptions==='object' && WgPlayOptions.viewDist? WgPlayOptions.viewDist() : null;
    if(own!=null) return own;
    const f=typeof Sky==='object' && Sky && Sky.data && Sky.data.renderer && Sky.data.renderer.fog, v=f? +f.viewingDistance : 0;
    return v>0? Math.max(2500, Math.min(7168, v)) : 7168;
  },
  /** Whether a can see b: a ray from head to head (`headOf`) through the collision shapes, both faces, as the game's
   *  (cs-ghidra/archive/r71_theft_and_stairs.md, H; walls blocking from either side, M): the actors' collision world, the one their
   *  walking meets (71_wg_walk.js `aiWorld`, `lineIn`), where no actor's own body is, full length with no slack at either
   *  end. Out of doors the land is asked first (`landIn`), before the statics and activators (cs-ghidra/archive/r74_todo_guesses.md
   *  3.2, H). Every sight test asks it: theft and the other crimes seen (`commitCrime`), GetLOS, GetDetected, the AI's
   *  picks and its flee, combat, sneaking, resting. Past the view distance (`viewDistance`, 3D) nothing is seen
   *  (cs-ghidra/archive/r72_guesses_and_rows.md 1, H).
   *  With the Collision shapes off or that world not built yet: what the scene draws (back faces culled, so through a
   *  wall from behind), past a's own body and short of b's (Play's own slack, not the game's), the land still asked. */
  los(a, b){
    if(!a || !b) return false;
    const o=(App._scene && App._scene.origin)||[0,0];
    const p=this.posOf(a), q=this.posOf(b);
    if(Math.hypot(q[0]-p[0], q[1]-p[1], q[2]-p[2])>this.viewDistance()) return false;
    const eye=[p[0]-o[0], p[1]-o[1], p[2]+this.headOf(a)], to=[q[0]-o[0], q[1]-o[1], q[2]+this.headOf(b)];
    if(this.landIn(eye, to)) return false;
    const Wk=typeof WgWalk==='object' && WgWalk.lineIn && WgWalk.aiWorld? WgWalk : null, W=Wk? Wk.aiWorld(eye) : null;
    if(W) return !Wk.lineIn(W, eye, to);
    const R=App.R; if(!R || !R.pickRay) return true;
    const d=[to[0]-eye[0], to[1]-eye[1], to[2]-eye[2]], len=Math.hypot(...d)||1;
    const dir=d.map(x=>x/len);
    // Start past a's own body, so it does not hide b from itself.
    const start=eye.map((x, i)=>x+dir[i]*40);
    const hit=R.pickRay(start, dir, len);
    if(!hit || hit.t>=len-80) return true;
    const k=hit.obj && hit.obj.refKey;
    return !!k && (k===b.key || k===a.key);
  },
  /** How far apart `landIn` takes the land's height along the ray (cs-ghidra/archive/r89_play_guesses.md 4, H, 0x53b200): every
   *  128 units from the observer, then at the target. */
  LAND_STEP:128,
  /** Whether the land stands in the way between `a` and `b` (renderer units) out of doors: a sample of the land's height
   *  (App.R `groundZ`) every `LAND_STEP` from `a`, then at `b`, lies over the ray there; a sample with no land ends the test
   *  (r89 4, H: the game samples, it does not test the land as a surface). Indoors there is no land and nothing is asked
   *  (cs-ghidra/archive/r74_todo_guesses.md 3.2, H). TODO(r89 4 guess): the steps are along the ray in 3D, the first at the
   *  observer itself. */
  landIn(a, b){
    const sc=App._scene, R=App.R;
    if(!sc || (sc.centre && sc.centre.kind==='int') || !R || typeof R.groundZ!=='function') return false;
    const d=[b[0]-a[0], b[1]-a[1], b[2]-a[2]], len=Math.hypot(d[0], d[1], d[2]);
    const under=f=>{ const g=R.groundZ(a[0]+d[0]*f, a[1]+d[1]*f); if(g==null || !isFinite(g)) return null; return a[2]+d[2]*f<g; };
    for(let s=0; s<len; s+=this.LAND_STEP){ const u=under(len>0? s/len : 0); if(u==null) return false; if(u) return true; }
    return under(1)===true;
  },
  /** An AI package for an actor: `AiWander range, duration, time, idles…`, `AiTravel x, y,
   *  z`, `AiFollow target, duration, x, y, z`, `AiEscort target, duration, x, y, z`,
   *  `AiActivate target`. A duration is game hours (30 game seconds a real one). */
  /** An AI package on an actor, from MWScript's Ai* or a record's own (`own`: no redraw of
   *  the panel per actor). The Reset flag, last, has it start again once done (OpenMW's
   *  repeat); AiWander's `time` is kept as read (OpenMW keeps it and does not act on it). */
  ai(t, kind, a, ctx, own){
    const A=this.actorOf(t, own); if(!A || A.dead || t.player) return;
    const hours=x=>this.num(x)>0? this.num(x)*3600/30 : Infinity;
    const p=this.posOf(t), reset=x=>this.num(x)!==0;
    // AiWander range duration time idle2 ... idle9 [reset]: the idles' chances, for the waits.
    if(kind==='wander') A.ai={kind, home:p, range:Math.max(0, this.num(a[0])), left:hours(a[1]), time:this.num(a[2]), goal:null, wait:0, idle:a.slice(3, 11).map(x=>this.num(x)), repeat:reset(a[11])};
    else if(kind==='travel') A.ai={kind, goal:[this.num(a[0]), this.num(a[1]), this.num(a[2])], repeat:reset(a[3])};
    else if(kind==='follow' || kind==='escort'){
      const who=this.target(String(a[0]).toLowerCase(), ctx);
      const goal=a.length>=5 && (this.num(a[2]) || this.num(a[3]) || this.num(a[4]))? [this.num(a[2]), this.num(a[3]), this.num(a[4])] : null;
      A.ai={kind, who, left:hours(a[1]), goal, repeat:reset(a[5])};
      // The package's target joins its group again (MergeAllyGroups 0x521b70, from the Follow and Escort setters).
      A._alone=false; const L=who && !who.player? this.actorOf(who, true) : null; if(L) L._alone=false;
    }
    else if(kind==='activate') A.ai={kind, who:this.target(String(a[0]).toLowerCase(), ctx), repeat:reset(a[1])};
    if(A.ai){ A.ai.done=false; A.ai.args=a.slice(); A.ai.own=!!own; A._route=null; }
    if(!own){ A.packages=null; this.drawState(); }
  },
  /** A package done: again when it repeats, else the record's next one, if it has more. */
  nextPackage(A){
    const ai=A.ai; if(!ai || !ai.done || A.dead) return;
    const t=A.t;
    if(ai.repeat){ this.ai(t, ai.kind, ai.args, {self:t}, ai.own); if(!ai.own) A.packages=null; return; }
    if(A.packages && A.pkg<A.packages.length-1){
      A.pkg++;
      const [k, args]=A.packages[A.pkg];
      this.ai(t, k, args, {self:t}, true);
    }
  },
  /** One frame of every actor that has somewhere to go: a fight first, then its package.
   *  Routes over the pathgrid and the walk while it moves are 77_wg_ai.js's (`go`). */
  actorsFrame(dt){
    const walk=150, run=300, W=typeof WgAI==='object'? WgAI : null;
    const turns=this.aiTurns(); let nth=0;
    for(const A of this.actors.values()){
      // The player has no AI: Play's fight takes its step (its tick, swing and death, 95_wg_play_fight.js).
      if(A.key==='player'){ if(typeof WgPlayFight==='object') WgPlayFight.frame(this, A, dt); if(this.god) this.godHold(A); continue; }
      // A container's or an activator's state (a PlayGroup, an item count): no AI, no settling, no walk or idle (`isBody`).
      if(!this.isBody(A)) continue;
      const moved=A._moved, running=A._running;    // kept through a frame that is not its turn (`aiTurns`)
      A._moved=false; A._running=false;
      // Its own pace, from its record (77_wg_ai.js `speeds`).
      let pace=W? W.speeds(A) : {walk, run};
      // Flying (a creature with the Flies flag, or Levitate on it): its one fly pace, run or not; else swimming: the
      // water's pace (the walk or the run, times the swim factor). The dispatcher's order (cs-ghidra/archive/r9.md 1).
      if(W && W.flying && W.flying(A)) pace={walk:pace.fly||pace.walk, run:pace.fly||pace.walk};
      else if(W && W.swimming(A)) pace={walk:pace.swimWalk, run:pace.swimRun};
      // Only an actor of a loaded cell, and of the player's own interior indoors, thinks and walks (`cellHere`;
      // cs-ghidra/archive/r71_theft_and_stairs.md): one of a cell left behind keeps its state and goes on when its cell is loaded again.
      if(!this.cellHere(A)) continue;
      // One actor's failure is said once and does not stop the others' frame.
      if(!A.dead && !this.disabled.has(A.key)){
        try{
          // A Lua script that took the AI off drives it itself (`self.controls`); else the AI does.
          if(A.luaAI===false){ if(A.ctl) this.byControls(A, dt, pace); }
          else if(!A.combat && this.warming(A.key)){ /* waits for its walk mesh (`warm`) */ }
          // The console's ToggleAI (95_wg_play_options.js): no actor thinks or moves; the player and the scripts go on.
          else if(this.aiOff){ /* held */ }
          // Running out of an opening door's way (95_wg_play.js `asideStep` moves it): its own walk waits.
          else if(typeof WgPlay==='object' && WgPlay.on && WgPlay.asideNow && WgPlay.asideNow(A)) A._moved=A._running=true;
          else if(turns && this.byTurns(A, turns.far)){
            // Past the AI distance: its turn every other frame, with the time it missed (`aiTurns`).
            if((nth++ + turns.frame)%2){ A._owed=(+A._owed||0)+dt; A._moved=moved; A._running=running; }
            else{ const t=dt+(+A._owed||0); A._owed=0; this.actorStep(A, t, pace.walk, pace.run, W); }
          }
          else{ A._owed=0; this.actorStep(A, dt, pace.walk, pace.run, W); }
        }
        catch(e){ const k='aierr|'+A.key; if(!this._logged.has(k)){ this._logged.add(k); this.say(A.id, 'error', 'AI: '+String(e && e.message || e)); } }
      }
      if(!A.dead && !A._moved) this.settleActor(A, W);
      if(A._moved && A._running && typeof WgCombat==='object' && WgCombat.runCost) WgCombat.runCost(A, dt);
      // Its head toward the nearest other actor or the player (77_wg_ai.js `headFrame`).
      // Timed on its own inside the AI's part (05_wg_perf.js: the Report's page CPU line), as the spacing and the look are.
      if(W){ const t0=performance.now(); try{ W.headFrame(A, dt); }catch(_){ } if(typeof WgPerf==='object') WgPerf.add('ai.head', performance.now()-t0); }
      // And its torso along its shot (92_wg_combat.js `torsoFrame`).
      if(typeof WgCombat==='object' && WgCombat.torsoFrame) WgCombat.torsoFrame(A);
      // The walk while it moves, at the game's rate (a follower's eased toward its leader's: `WgAI.leadOf`); its idle
      // once it stops (a script's own group wins, `WgAI.loop`).
      // Only near the camera: farther off a walk is not seen, and each change is a new mesh.
      if(A.key && typeof WgCombat==='object' && WgCombat.keep) WgCombat.keep(this, A);
      // A fighter the fight animates (92_wg_combat.js `anim`) and a body lying where it fell are left alone.
      const fights=A.dead || (typeof WgCombat==='object' && (A.combat || A.down>0 || A.out) && WgCombat.animates(A));
      if(W && A.key && W.near(A) && !fights){ if(A._moved && !A._settle && !A.dead) W.loop(A.key, A._running? 'RunForward' : 'WalkForward', A._running? pace.run : pace.walk, W.leadOf(A)); else W.still(A.key, A); }
    }
  },
  /** The AI distance's turns (`fillProcessLists` 0x571190; cs-ghidra/archive/r87_storm_breath_witnesses.md 2): past the distance
   *  from the player (95_wg_play_options.js `aiDistance`: 1000 + 6000 x the Preferences slider, 2000 at first; process manager
   *  +0x82c, 0x571510) an actor that wanders or has no package, and is neither fighting nor making an arrest, is run by turns, half
   *  of them each frame, each with the time it missed kept for it. Nothing stops. In Play only (its Options hold the slider).
   *  {far, frame}, or null when no actor goes by turns. TODO.md "Options sliders": which half goes first (here every other one in
   *  the actors' order, swapping each frame) and that the distance is in 3D are guesses. */
  aiTurns(){
    const O=typeof WgPlayOptions==='object' && WgPlayOptions.aiDistance? WgPlayOptions : null;
    if(!O || typeof WgPlay!=='object' || !WgPlay.on) return null;
    this._aiFrame=((this._aiFrame|0)+1)%2;
    return {far:O.aiDistance(), frame:this._aiFrame};
  },
  byTurns(A, far){
    if(A.combat || A._arrest || (A.ai && A.ai.kind!=='wander')) return false;
    const p=this.posOf(A.t), c=this.posOf({player:true});
    return Math.hypot(p[0]-c[0], p[1]-c[1], (p[2]||0)-(c[2]||0))>far;
  },
  /** Whether an actor's cell is loaded: in Play, as in the game, no one walks, fights or follows in a cell the player has left. */
  here(A){
    const sc=App._scene;
    if(typeof WgPlay!=='object' || !WgPlay.on || !sc || !sc.centre || !A.key || !A.t) return true;
    if(this.elsewhere(A.key)) return false;    // a script sent it to a cell not loaded
    if(this.sceneIx().byKey.has(A.key)) return true;
    const p=this.placed.find(q=>q.key===A.key); if(!p) return false;
    return sc.centre.kind==='int'? p.cell===String(sc.centre.name||'').toLowerCase() : !p.cell;
  },
  /* ---- which cell a reference is in (cs-ghidra/world_and_cells.md 2, 4; script_runtime.md 10.4) ---------------------- */

  /** A cell's name as the scripts keep it: an interior's lowercased name, an exterior's "gx,gy". */
  cellKeyOf(c){ return !c? '' : c.kind==='int'? String(c.name||'').toLowerCase() : c.gx+','+c.gy; },
  gridKey(p){ return Math.floor((+p[0]||0)/8192)+','+Math.floor((+p[1]||0)/8192); },
  isGrid(k){ return /^-?\d+,-?\d+$/.test(String(k==null? '' : k)); },
  /** The cells whose references' scripts run: the scene's (Play's room, or its 3x3; the Preview's cells). Null with no scene,
   *  and then every reference's script runs, as before there was a scene. */
  scriptCells(){
    const sc=App._scene, cells=sc && sc.cells; if(!cells || !cells.length) return null;
    if(this._onScene===sc && this._onN===cells.length) return this._onCells;
    this._onScene=sc; this._onN=cells.length;
    return (this._onCells=new Set(cells.map(c=>this.cellKeyOf(c)).filter(k=>this.inGameGrid(k))));
  },
  /** Whether a cell is one the game would have loaded: in Play outdoors, the 3x3 about the scene's centre. Options' "Wider
   *  view" draws more about it (18_cellpreview.js `playWideRings`; Static 2027-01-02), and those cells' scripts and actors
   *  stand still, as the game does not load them. Every cell counts without the Wider view drawing more (`wideNow`), indoors,
   *  or with no centre, and a key that is not a grid cell's. */
  inGameGrid(k){
    const sc=App._scene, c=sc && sc.centre;
    if(!this.wideNow() || !c || c.kind==='int' || !this.isGrid(k)) return true;
    const i=String(k).indexOf(','), gx=+String(k).slice(0, i), gy=+String(k).slice(i+1);
    return Math.abs(gx-c.gx)<=1 && Math.abs(gy-c.gy)<=1;
  },
  /** Whether Play draws cells past the 3x3 now (18_cellpreview.js `playWideRings`). Only then is a cell or an actor past it
   *  left standing: with the 3x3 alone nothing changes, an actor that walked out of it among them. */
  wideNow(){ return typeof WgPlay==='object' && !!WgPlay.on && typeof playWideRings==='function' && playWideRings()>0; },
  /** `inGameGrid` of the grid cell a world position stands in. */
  inGameGridAt(p){
    const sc=App._scene, c=sc && sc.centre;
    if(!this.wideNow() || !c || c.kind==='int' || !p) return true;
    return Math.abs(Math.floor((+p[0]||0)/8192)-c.gx)<=1 && Math.abs(Math.floor((+p[1]||0)/8192)-c.gy)<=1;
  },
  /** The cells loaded changed (`scriptCells`, null meanwhile). A door, a teleport or travel (`jumped`, or no cell kept) stops
   *  every looping sound but the player's own: `removeSounds` 0x48c720 runs from `cellChangeToInterior` 0x489050 and
   *  `cellChangeToExterior` 0x4897e0 only, not from a walk into the next square. A script starts its own again. Whatever
   *  the references and actors of a cell left were playing stops too (0x483410, 0x484d80). */
  cellsChanged(on){
    if(!on || (on===this._onSeen && !this.jumped)) return;
    const was=this._onSeen, jumped=this.jumped; this._onSeen=on; this.jumped=false;
    // A jump into the room one is in already changes no cell.
    const same=was && on.size===was.size && [...on].every(k=>was.has(k)), room=![...on].some(k=>this.isGrid(k));
    if(was && !(same && room) && (jumped || ![...on].some(k=>was.has(k)))) for(const k of [...this.loops.keys()]) if(!k.startsWith('player|')) this.loopStop(k);
    if(!was || same) return;
    const ix=this.sceneIx();
    for(const k of new Set([...this.playing.keys()].map(x=>x.slice(0, x.lastIndexOf('|'))))){
      if(!k || k==='player' || ix.byKey.has(k) || !(this.inst.has(k) || this.actors.has(k))) continue;
      if(this.placedOf(k) && on.has(this.cellNow(k, '', ''))) continue;
      this.oneShotsStop({key:k});
    }
  },
  jumped:false,   // the player went through a load door, teleported or travelled since the last `cellsChanged` (95_wg_play.js)
  /** A thing placed by a script or a spawn, by key (an index, as the scripts ask every frame). */
  placedOf(key){
    if(!this.placed.length) return null;
    if(this._plIx && this._plArr===this.placed && this._plN===this.placed.length && this._plF===this._frameN) return this._plIx.get(key)||null;
    this._plArr=this.placed; this._plN=this.placed.length; this._plF=this._frameN;
    this._plIx=new Map(this.placed.map(p=>[p.key, p]));
    return this._plIx.get(key)||null;
  },
  /** Whether the object `id` is an NPC or a creature: one that walks over a cell's border into the next. */
  walker(id){
    const k=String(id||'').toLowerCase(), d=this.actorDefs.get(k); if(d) return d.tag==='NPC_' || d.tag==='CREA';
    const a=typeof CellData==='object' && CellData.actors && CellData.actors.get(k);
    return !!a && (a.kind==='npc' || a.kind==='crea');
  },
  /** The cell reference `key` is in now, as `cellKeyOf` names it; `home` the cell it was found in, `id` its object.
   *  - Position and PositionCell move it between cells (0x50edd0 with 0x4dc030: an exterior by the new position's square,
   *    PositionCell to the interior of that name); SetPos, Move and MoveWorld do not (script_runtime.md 10.4).
   *  - A placed thing is in its interior, or in the exterior square it stands in.
   *  - An NPC or creature outdoors is in the square it stands in (`updateScenegraph` 0x523da0:
   *    once it is over the border it leaves its cell's list for the new one's, persistent or not).
   *  - Anything else stays in the cell that lists it. */
  cellNow(key, home, id){
    const c=this._cellNow.get(key); if(c!=null) return c;
    if(typeof key==='string' && key.startsWith('scr:')){
      const p=this.placedOf(key);
      if(p){ if(p.cell) return p.cell; const m=this.moved.get(key); return this.gridKey((m && m.pos) || p.pos || [0, 0]); }
    }
    const m=this.moved.get(key);
    if(m && m.pos && this.isGrid(home) && this.walker(id)) return this.gridKey(m.pos);
    return home;
  },
  /** Whether instance `it`'s script runs this frame: not deleted, and in a cell loaded (`on`, `scriptCells`; null: any). */
  runsNow(it, on){ return !this.deleted.has(it.key) && (!on || on.has(this.cellNow(it.key, it.cell, it.id))); },
  /** Whether a script sent reference `key` to a cell that is not loaded now. */
  elsewhere(key){
    const c=this._cellNow.get(key); if(c==null) return false;
    const on=this.scriptCells(); return !!on && !on.has(c);
  },
  /** The scene's cell that lists reference `key`, or null. */
  sceneCellOf(key){
    for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r && r.key===key) return {c, r};
    return null;
  },
  /** The scene's cell that lists reference `key`, by `cellKeyOf`'s name, or ''. */
  cellOfKeyNow(key){ const at=this.sceneCellOf(key); return at? this.cellKeyOf(at.c) : ''; },
  /** A script moved reference `t` into cell `to` (`cellNow`'s name): kept, so the cell it is in now draws it and runs its script. */
  moveToCell(t, to){
    if(!t || t.player || !t.key || to==null) return;
    const from=this.cellNow(t.key, (this.inst.get(t.key)||{}).cell, t.id);
    if(!this._homeRef.has(t.key)){ const at=this.sceneCellOf(t.key); if(at) this._homeRef.set(t.key, {ref:at.r.home || at.r, home:this.cellKeyOf(at.c)}); }
    this._cellNow.set(t.key, to);
    if(from!==to) this._dirtyScene=true;
  },
  /** In Play, an actor standing still drops onto what is under it, as the game's gravity has it: a placed height
   *  above the ground, a step or a floor. Once for each collision world (71_wg_walk.js `_ai`), and only when that
   *  world is of the scene as it is drawn now and reaches the actor, so nothing falls through what has not
   *  loaded; only down. Not one that flies, swims or is disabled. */
  settleActor(A, W){
    if(this.collideOff()) return;   // no gravity under ToggleCollision
    if(typeof WgPlay!=='object' || !WgPlay.on || typeof WgWalk!=='object' || !WgWalk.st.collide || !A.key || !A.t) return;
    if(this.disabled.has(A.key) || (W && ((W.flying && W.flying(A)) || (W.swimming && W.swimming(A))))) return;
    const R=App.R, picks=R && R.pickables, c=R && R.cam, S=WgWalk._ai;
    if(!picks || !picks.length) return;
    if(c) WgWalk.watch([c.tx, c.ty], S);
    if(!S._world || S._world.partial || S._building || S._picksRef!==picks || A._settledIn===S._world) return;
    const o=(App._scene && App._scene.origin)||[0,0], p=this.posOf(A.t);
    if(!S._builtAt || Math.hypot(p[0]-o[0]-S._builtAt[0], p[1]-o[1]-S._builtAt[1])>WgWalk.NEAR-512) return;
    const z=this.floorAt(p, null, 0);
    // The land far under it while objects are still coming in: what it stands on may be one of them.
    if(p[2]-z>64 && App._scene.rest && Math.abs(z-this.landAt(p))<1) return;
    A._settledIn=S._world;
    if(p[2]-z>1) this.place(A.t, {pos:[p[0], p[1], z]});
  },
  /** The console's ToggleCollision is off (95_wg_play_options.js `collision`: App.R `noclip`): no collision and no gravity for
   *  anyone, the player and every NPC and creature (0x118, 0x55eeac, 0x5638ad; cs-ghidra/archive/r73_reading_list.md 5.2). */
  collideOff(){ return !!(typeof App==='object' && App && App.R && App.R.noclip); },
  /** ToggleCollision on again: every actor put on the ground (r73 5.2), each body of a loaded cell that is not disabled, on what
   *  `floorAt` finds under it (the land, else what it stands over). How many it moved. TODO.md "tcl": whether the game also
   *  puts down those that fly or swim, and how it finds the ground (from the feet down, or the land when under it), is not read. */
  groundAll(){
    let n=0;
    for(const A of this.actors.values()){
      if(A.key==='player' || !A.t || !this.isBody(A) || this.disabled.has(A.key) || !this.cellHere(A)) continue;
      const p=this.posOf(A.t); if(!p) continue;
      let z=this.floorAt(p, null, 0);
      const land=this.landAt(p);
      if(isFinite(land) && (z==null || !isFinite(z) || z<land)) z=land;   // under the land: up onto it
      if(z==null || !isFinite(z) || Math.abs(p[2]-z)<0.01) continue;
      this.place(A.t, {pos:[p[0], p[1], z]});
      A._settledIn=null; n++;
    }
    return n;
  },
  /** An actor moved by its Lua script's controls, as OpenMW's character controller takes them:
   *  `yawChange` turned (radians, this frame), then forward (`movement`) and to the right
   *  (`sideMovement`), each -1 to 1 of its walk or run, on the ground. */
  byControls(A, dt, pace){
    const c=A.ctl; if(!c) return;
    const r=this.rotOf(A.t);
    if(c.y){ r[2]+=c.y; }
    const sp=(c.run? pace.run : pace.walk)*dt, f=Math.max(-1, Math.min(1, c.m)), sd=Math.max(-1, Math.min(1, c.s));
    if(!f && !sd){ if(c.y) this.place(A.t, {rot:r}); return; }
    const p=this.posOf(A.t), yaw=r[2];
    // Forward is +y turned by the yaw (as `stepTo` faces: atan2(dx, dy)); right is +x turned.
    const mx=Math.sin(yaw)*f+Math.cos(yaw)*sd, my=Math.cos(yaw)*f-Math.sin(yaw)*sd;
    // Storm wind on the walk, as the AI's (`WgAI.stormWalk`, cs-ghidra/archive/r74_todo_guesses.md 4.4).
    const W=typeof WgAI==='object'? WgAI : null, wf=W && W.stormWalk? W.stormWalk(A, [mx, my], p, W.swimming(A)) : 1;
    p[0]+=mx*sp*wf; p[1]+=my*sp*wf;
    if(!this.collideOff()){   // ToggleCollision: no floor, no room (`collideOff`)
      p[2]=this.floorAt(p, null, 0);
      if(typeof WgAI==='object' && A.key) WgAI.room(A.key, p);
    }
    this.place(A.t, {pos:p, rot:r});
    A._moved=true; A._running=!!c.run;
  },
  /** Whether two references are the same (the player, or one key). */
  /** An actor's ally group (cs-ghidra/archive/r40_combat.md Q4): itself, the actors following or escorting it, and the one it
   *  follows or escorts, those not disabled. The game keeps the group as a list on each actor that a follow package
   *  joins; this is that list for the packages the Preview runs. `t` is an object (the player too: its followers). */
  allies(t){
    const out=[], seen=new Set(), add=B=>{ if(B && !seen.has(B) && !(B.t && B.t.key && this.disabled.has(B.t.key))){ seen.add(B); out.push(B); } };
    const A=t && !t.player? this.actorOf(t, true) : null;
    if(A) add(A);
    // One that struck its own ally has left its group (`hostile`, the game's 0x521c80): itself alone, and in no one's.
    if(A && A._alone) return out;
    const follows=B=>!B._alone && B.ai && !B.ai.done && (B.ai.kind==='follow' || B.ai.kind==='escort') && B.ai.who;
    for(const B of this.actors.values()) if(B!==A && follows(B) && this.sameRef(B.ai.who, t)) add(B);
    if(A && follows(A)){ const L=A.ai.who.player? null : this.actorOf(A.ai.who, true); if(!(L && L._alone)) add(L); }
    return out;
  },
  /** Whether it is in a fight (the game's in-combat bit, +0x10 bit 16: set by AddEnemy, cleared as its fight ends). */
  inCombat(A){ return !!A && !!(A.combat || (A.enemies && A.enemies.length)); },
  /** A blow or a harmful spell from `by` lands on A (cs-ghidra/archive/r40_combat.md 4.3, cs-ghidra/archive/r39_settle.md 3: the weapon hit
   *  0x556f40 and the spell hit 0x516d90 through the gate 0x556ed0). It is hostile when A is already among the striker's
   *  enemies (an NPC or creature striking; a blow of the player's, a script's `player->Cast` here, when A is not of the
   *  player's group, or from the fourth such blow on a follower: the friendly-fire count); then, when either of the two is not yet in a
   *  fight, the two sides are made hostile (`hostile`). So a StartCombat on an NPC draws it in at the first blow, and a
   *  victim already fighting someone else keeps to its fight. GetAttacked is set on a victim that is no creature when
   *  the striker is the player or of its group (cs-ghidra/archive/r39_settle.md 7). */
  struck(A, by, spell){
    if(!A || !by || !by.t || A===by || A.dead) return;
    // The HUD's bar for the one the player struck (95_wg_play.js `noteFoe`; its misses too: 92_wg_combat.js `foeSeen`).
    if(by.key==='player' && typeof WgPlay==='object' && WgPlay.noteFoe) WgPlay.noteFoe(A);
    const mine=this.allies({player:true}), none=this.alertOf(A.t)==null;
    if(none && (by.key==='player' || mine.includes(by)) && A.tag!=='CREA' && A.key!=='player') A.attacked=true;
    // The gate (0x556ed0): the player striking a member of its own group is hostile only from the fourth blow (the
    // victim's counter +0x36e takes the first three; cs-ghidra/archive/r39_settle.md, cs-ghidra/archive/r39_down.md), else any non-ally; anyone else's blow
    // when the victim is already in its enemy list.
    let foe;
    if(by.key==='player'){
      foe=!mine.includes(A);
      if(!foe){ A._ff=(A._ff|0)+1; foe=A._ff>3; if(!foe) this.say(A.id, 'do', A.id+' lets the player\'s blow pass ('+A._ff+' of 3)'); }
    }else foe=(by.enemies||[]).some(e=>this.sameRef(e, A.t));
    if(!foe) return;
    const both=this.inCombat(by) && this.inCombat(A);
    // The victim's group the assaulted side and the striker's the aggressor's, when the victim's has none yet (the hit
    // blocks write the alert byte: cs-ghidra/archive/r39_settle.md 7; the values as StartCombat's).
    // The player's blow has a crime block (0x556f40, cs-ghidra/archive/r48_crimes.md 1.1) that the fight's state does not gate: when the
    // victim's group has no alert state yet and the player's group is not in the crime state (2) already it writes those
    // two states and files an Attack crime (`commitCrime`); with the player's group at 2 it does neither (the states stay).
    const pc=by.key==='player' && A.key!=='player';
    const block=!pc || this.alertOf({player:true})!==2;
    if(both && !(pc && none && block)) return;
    if(none && block){ this.alertSet(A.t, 0); this.alertSet(by.t, 1); }
    if(!both) this.hostile(by.t, A.t);
    // A spell's crime is judged round the one it hit, a blow's round the striker (`commitCrime` `atVictim`).
    if(pc && none && block) this.commitCrime('Attack', {victim:A.t, atVictim:!!spell});
  },
  /** Two sides made hostile (cs-ghidra/archive/r40_combat.md 4.3, the game's 0x556320, `a` the striker): when b is in a's group,
   *  a leaves it first (and a in b's, b); then every living member of each side's group takes the other side and its
   *  whole group as enemies. The player has no AI here: its side's fighters are its followers, and the player
   *  itself only keeps the list (`pcFoeAdd`; cs-ghidra/archive/r39_settle.md 1: the player has one). */
  hostile(a, b){
    if(!a || !b) return;
    const A=!a.player && this.actorOf(a, true), B=!b.player && this.actorOf(b, true);
    if(A && this.allies(a).some(M=>M.t && this.sameRef(M.t, b))) A._alone=true;
    if(B && this.allies(b).some(M=>M.t && this.sameRef(M.t, a))) B._alone=true;
    const ga=this.allies(a), gb=this.allies(b);
    const foesOf=(t, g)=>[t].concat(g.map(B=>B.t)).filter((x, i, l)=>x && l.findIndex(y=>this.sameRef(y, x))===i);
    const fa=foesOf(a, ga), fb=foesOf(b, gb);
    // Against the player, a member whose script has a local short OnPCHitMe has it set to 1 instead of fighting: the
    // script decides (cs-ghidra/archive/r40_combat.md 4.3, cs-ghidra/archive/r39_settle.md: 0x556320).
    for(const M of ga) if(!M.dead && !(b.player && this.pcHitMe(M))) for(const f of fb) this.enemyAdd(M, f);
    for(const M of gb) if(!M.dead && !(a.player && this.pcHitMe(M))) for(const f of fa) this.enemyAdd(M, f);
    if(a.player) for(const f of fb) this.pcFoeAdd(f);
    if(b.player) for(const f of fa) this.pcFoeAdd(f);
  },
  /** OnPCHitMe (0x556320): when the actor's script has a local short of that name, it is set to 1 and true is returned
   *  (the actor does not join the fight); false otherwise. The player itself never. */
  pcHitMe(M){
    if(!M || M.key==='player' || !M.t || !M.t.key) return false;
    const it=this.inst.get(M.t.key); if(!it || !it.script) return false;
    if(!it.locals){ const sc=this.script(it.script); if(!sc || sc.error) return false; it.locals=new Map(); for(const l of sc.locals) it.locals.set(l.name, {kind:l.kind, v:0}); }
    const l=it.locals.get('onpchitme'); if(!l || l.kind!=='short') return false;
    l.v=1; this.say(M.id, 'do', M.id+': OnPCHitMe set (its script decides, it does not fight)'); return true;
  },
  /** OnPCDrop (0x58f810, cs-ghidra/archive/r73_reading_list.md 2.4): the reference the player just dropped (`ref`, one of
   *  `placed`), when its object's script declares a local of that name, has it set to 1 (the script clears it). Its
   *  instance is made now, as `bindScene` would make it, so the scene's next gathering keeps it. */
  pcDrop(ref){
    const id=String((ref && ref.id)||'').toLowerCase(), s=id && this.objScript.get(id); if(!s || !ref.key) return false;
    let it=this.inst.get(ref.key);
    if(!it){
      const p=ref.pos||[0, 0, 0], cell=ref.cell? String(ref.cell).toLowerCase() : Math.floor(p[0]/8192)+','+Math.floor(p[1]/8192);
      it={key:ref.key, id, script:s, locals:null, cell, base:{pos:p.slice(), rot:(ref.rot||[0, 0, 0]).slice()}, _ref:ref};
      this.inst.set(ref.key, it); this._instV++;
    }
    if(!it.locals){ const sc=this.script(it.script); if(!sc || sc.error) return false; it.locals=new Map(); for(const l of sc.locals) it.locals.set(l.name, {kind:l.kind, v:0}); }
    const l=it.locals.get('onpcdrop'); if(!l) return false;
    l.v=1; return true;
  },
  /** `foe` in the player's enemy list (no target, no fight: the Preview's player has no AI). What reads it: whether the
   *  player is in combat (`pcFighting`), and an actor with no foe of its own that the player hunts (`huntedBy`). */
  pcFoeAdd(foe){
    const P=this.actorOf({player:true}, true);
    if(!P || P.dead || !foe || foe.player) return;
    P.enemies=P.enemies||[];
    if(!P.enemies.some(e=>this.sameRef(e, foe))) P.enemies.push(foe);
  },
  /** The player's bounty (the game's crime level; GetPCCrimeLevel): SetPCCrimeLevel, ModPCCrimeLevel, PayFine and the
   *  Scripts panel set it; Scripts → From a save reads the save's (`dialogue_state_from_save`'s `bounty`). */
  /** The player's one faction record, which the menus, ownership, dialogue and Lua read too: `factions` (id to rank from 0),
   *  `facOut` (expelled), `facRep` (reputation). */
  playerFactions(){
    const A=this.actorOf({player:true}, true)||this.state.pcFac||(this.state.pcFac={});
    if(!(A.factions instanceof Map)) A.factions=new Map(Object.entries(A.factions||{}));
    if(!A.facOut) A.facOut=new Set();
    if(!A.facRep) A.facRep=new Map();
    return A;
  },
  /** The faction a guild command is about (PCJoinFaction, PCRaiseRank, PCLowerRank, PCExpell, PCClearExpelled, Set/ModPCFacRep,
   *  GetPCRank, PCExpelled, GetPCFacRep, SameFaction; 0x5086ab to 0x508b4f, 0x50b30b): the one named, else that of the
   *  executing reference when it is an NPC, else none ('': nothing happens; cs-ghidra/archive/r73_reading_list.md §1.7).
   *  The executing reference is the script's own or the `ref->` one, so `player->PCRaiseRank` names the player, whose record
   *  has no faction, and a global script has none; a creature or any other object has none either. A dialogue result runs
   *  with the speaker as its reference (95_wg_play_talk.js `runResult`, 0x4b1e40), so there it is the speaker's. No other
   *  fall back on whoever is being spoken to. */
  factionOf(name, t){
    const n=String(name==null? '' : name).trim().toLowerCase(); if(n) return n;
    // TODO.md "Guild commands with no faction": the player taken as having none, whatever its record says.
    if(!t || t.player) return '';
    const A=this.actorOnly(t); if(!A || A.tag!=='NPC_') return '';
    if(A.faction) return String(A.faction).toLowerCase();
    // The same reference as the one being spoken to: the engine's speaker record has its (base record's) faction too.
    const w=typeof WgTalk==='object' && WgTalk.open? WgTalk.who : null, sp=w && w.speaker;
    return sp && sp.faction && String(t.id||'').toLowerCase()===String(w.id||'').toLowerCase()? String(sp.faction).toLowerCase() : '';
  },
  /** One faction command, by the game's own rules (PCJoinFaction 0x50fb20, PCRaiseRank 0x4ad360, PCLowerRank 0x4ad400,
   *  PCExpell 0x4ad2e0); the answer is its Log line. */
  faction(fn, f, n){
    if(!f) return fn+': no faction is named and none is known here, so nothing changed';
    const P=this.playerFactions(), F=P.factions, M=typeof WgMenus==='object' && WgMenus.D? WgMenus : null, rec=M && M.rec('factions', f);
    switch(fn){
      case 'pcjoinfaction': if(!F.has(f)) F.set(f, 0); break;     // the rank and an expulsion stay
      case 'pcraiserank': {                                        // an outsider only joins
        if(!F.has(f)){ F.set(f, 0); break; }
        const r=F.get(f)|0; if(r<9 && (!rec || !rec.ranks || rec.ranks[r+1])) F.set(f, r+1); break; }
      case 'pclowerrank': if(F.has(f)) F.set(f, Math.max(0, (F.get(f)|0)-1)); break;
      case 'pcexpell': {
        P.facOut.add(f);
        if(typeof WgPlay==='object' && WgPlay.on && WgPlay.say){
          const g=M && M.D.gmst, m=g && g.sexpelledmessage; WgPlay.say((m? String(m).trimEnd() : 'Expelled:')+' '+((rec && rec.n)||f));
        }
        break; }
      case 'pcclearexpelled': P.facOut.delete(f); break;
      case 'setpcfacrep': P.facRep.set(f, n); break;
      case 'modpcfacrep': P.facRep.set(f, (P.facRep.get(f)|0)+n); break;
    }
    return fn+' '+f+' ('+(F.has(f)? 'rank '+F.get(f) : 'not a member')+(P.facOut.has(f)? ', expelled' : '')+', reputation '+(P.facRep.get(f)|0)+')';
  },
  bounty(){ return Math.max(0, +this.state.pcBounty||0); },
  /** A group's alert state (cs-ghidra/archive/r39_settle.md 7: the actor's +0x224, `startCombatReason` in MWSE's IDA names: 0 it was
   *  attacked, 1 it struck first, 2 the crime/arrest state, 3 a marked victim; null none): written for every living
   *  member of t's group not at 3 (0x556e50), read from the first (0x556de0). The player's group is the player and its
   *  followers. */
  alertSet(t, v){
    if(!t) return;
    const g=this.allies(t);
    if(t.player){ const P=this.actorOf({player:true}, true); if(P) g.unshift(P); }
    for(const M of g) if(!M.dead && M._alert!==3) M._alert=v;
  },
  alertOf(t){
    if(!t) return null;
    const M=t.player? this.actorOf({player:true}, true) : this.allies(t).find(B=>!B.dead);
    return M && M._alert!=null? M._alert : null;
  },
  /** What an actor's look found (77_wg_ai.js `look`), done as the scan does (cs-ghidra/archive/r42_fight.md 1.2, 0x558bc0):
   *  - fight, a target off the player's side: both groups hostile (`hostile`); on the player's side (the player, a follower):
   *    A's group the aggressor (alert 1), the target's assaulted (0, or 1 when its group holds the crime state 2), the
   *    target attacked (GetAttacked), and the target in A's list alone (AddEnemy: the foe is not made hostile in return);
   *  - confront (the bounty, a guard's: `aiBeginStateArrest` 0x531980): at iCrimeThresholdMultiplier x iCrimeThreshold
   *    (1000) or more both sides hostile, else A goes into the player's list and walks up to it (mode 9, the arrest:
   *    `_arrest`, `arrestStep`);
   *  - avoid: it steps away from the nearest fight (mode 4: `_avoid`). */
  react(A, r){
    const W=typeof WgAI==='object'? WgAI : null, T=r.T, who=T.player? 'the player' : (T.id||'?');
    // The scan clears the idle flag (the exe's `persistedAIState`, +0xc0) whenever it found anything to do, before it acts
    // (0x558bc0; cs-ghidra/archive/r48_guards.md 3): a step away after a step away needs a find in between.
    A._idleFlag=false;
    if(r.kind==='fight'){
      const B=this.actorOf(T, true), side=T.player || this.allies({player:true}).includes(B);
      const M=this.allies(A.t).find(M=>M!==A && (M.enemies||[]).some(e=>this.sameRef(e, T)));
      const what=M? A.id+' joins '+M.id+'\'s fight' : A.id+' starts a fight with '+who;
      if(!side){ this.hostile(A.t, T); this.say(A.id, 'do', what); return; }
      const crime=this.alertOf(T)===2;
      this.alertSet(A.t, 1); this.alertSet(T, crime? 1 : 0);
      if(B) B.attacked=true;
      this.enemyAdd(A, T.player? {player:true} : T);
      this.say(A.id, 'do', what);
    }else if(r.kind==='confront'){
      const g=W.gs.ai, b=this.bounty();
      if(b>=g.iCrimeThresholdMultiplier*g.iCrimeThreshold){ this.hostile(A.t, {player:true}); this.say(A.id, 'do', A.id+' attacks the player for a bounty of '+b); }
      else{ this.pcFoeAdd(A.t); A._arrest=true; A._arrestSaid=false; A._arrestBit=false; A._route=null; this.say(A.id, 'do', A.id+' comes to arrest the player (bounty '+b+')'); }
    }else if(r.kind==='avoid'){
      if(!A._avoid) this.say(A.id, 'do', A.id+' steps away from the fight');
      A._avoid=true; A._route=null;
    }
  },
  /* ---- crimes (cs-ghidra/archive/r48_crimes.md) ---- */
  /** A GMST of the crime code (`WgAI.gs.crime`: the exe's own value, or the load order's once the engine sends it). */
  cg(k){ const W=typeof WgAI==='object'? WgAI : null, v=W && W.gs && W.gs.crime? W.gs.crime[k] : null; return v!=null && isFinite(+v)? +v : 0; },
  /** A crime of the player's, blamed on it (cs-ghidra/archive/r48_crimes.md 1): `type` Attack, Killing, Pickpocket, Theft or
   *  Trespass, `o.victim` the actor attacked, killed or robbed (a ref; none for a theft or trespass), `o.value` the stolen
   *  goods' value. The witnesses are those the game's report collects. An Attack (the weapon hit, 0x556f40): the victim is
   *  always one (an NPC reacts through `crimeSeen`; a creature fights back by the hit's own hostility), and when any actor
   *  outside the player's group within fAlarmRadius sees the player (`detectAttack` 0x570c60: its line of sight, the same cell
   *  indoors; then its sneak roll, `WgAI.sneakNoticed`; a creature counts) every NPC within fAlarmRadius of the player is one too
   *  (`checkAlarmRadius` 0x5704b0: the same cell indoors, no sight needed, no creatures). A Killing (the kill branch
   *  0x557840): only the second kind, and the dying victim is not one. A harmful spell's Attack (`o.atVictim`, 0x5174af,
   *  0x5174c9; cs-ghidra/archive/r75_play_plan_and_open_rows.md 3.1) asks both round the VICTIM instead: any actor not of the victim's
   *  group, within fAlarmRadius of it and in sight of it, then every NPC within fAlarmRadius of it; no sneak roll hides an NPC. A Theft or Trespass is seen by an NPC alone
   *  (`detectPresence` 0x570a60: no creature notices either; cs-ghidra/archive/r71_theft_and_stairs.md, r58_open.md 11). Every list holds only
   *  actors in a loaded cell, and in the player's own cell when the player is indoors (`crimeHere`; crime_and_stealth.md
   *  5.1-5.3, 11.2; r71). With no witness there is no crime. The game files the
   *  crime and reports it on the criminal's or victim's next decision (`crimeReport` 0x521eb0, then each witness's
   *  `processCrimes` 0x522040); the Preview runs it at once. Answers the ids of the witnesses that reacted. */
  commitCrime(type, o){
    o=o||{};
    const W=typeof WgAI==='object'? WgAI : null; if(!W) return [];
    const mine=this.allies({player:true}), rad=this.cg('fAlarmRadius')||2000, P={player:true};
    const V=o.victim? this.actorOf(o.victim, true) : null;
    // Only actors where the game's crime code looks: a loaded cell, and the player's own cell indoors (`crimeHere`).
    // `actors` keeps those of cells left behind, at their own cell's coordinates (cs-ghidra/archive/r71_theft_and_stairs.md).
    const live=[...this.actors.values()].filter(B=>B.key!=='player' && B.t && !B.dead && !(B.t.key && this.disabled && this.disabled.has(B.t.key)) && this.crimeHere(B));
    // Whom the two tests are asked about: the player, or a spell's victim. TODO(r75 guess): the player is not counted as one who sees it.
    const at=o.atVictim && V && V.t? V.t : P, own=at===P? mine : this.allies(at);
    const near=B=>this.dist(B.t, at)<=rad;
    // A creature notices no trespass (cs-ghidra/archive/r58_open.md 11) and no theft (cs-ghidra/archive/r71_theft_and_stairs.md).
    const npcOnly=type==='Trespass' || type==='Theft';
    const seen=o.known || live.some(B=>!own.includes(B) && (at===P || B!==V) && (!npcOnly || B.tag==='NPC_') && near(B) && (!this.los || this.los(B.t, at)) && W.sneakNoticed(this, B, at));
    const wit=seen? live.filter(B=>B.tag==='NPC_' && near(B) && B!==V) : [];
    // The Attack's own victim is on the list whether or not anyone saw it (0x556f40 adds its planner after the radius).
    if(type==='Attack' && V && !V.dead) wit.unshift(V);
    // A pickpocket is known to everyone within the alarm's reach of the player, no one's notice tested (0x5b4d70, 0x5b7330 into
    // `checkAlarmRadius` 0x5704b0); the victim, who is one of them, comes first here.
    else if(type==='Pickpocket' && V && V.tag==='NPC_' && !V.dead){ if(wit.includes(V)) wit.splice(wit.indexOf(V), 1); wit.unshift(V); }
    else if(V && V.tag==='NPC_' && !V.dead && wit.includes(V)) wit.splice(wit.indexOf(V), 1);
    if(!wit.length) return [];
    // The event's faction, which the first witness with Alarm 100 expels from (no crime type tested, 0x530fb0;
    // cs-ghidra/archive/r85_data_rows.md 1, r114_todo_guesses.md 1): an Attack's, a Killing's or a Pickpocket's (0x5b7330) the NPC
    // victim's own, none for a creature; a Theft's (0x52c010, 0x5b7c50) or Trespass's (0x4e9610, 0x45fb40, 0x568910) the owner's
    // (`o.faction` for a faction's thing, an owning NPC's own faction for an NPC's, `ownerFaction`), else a person's body or
    // pockets' own (the victim).
    const npcFac=V && V.tag==='NPC_'? String(V.faction||'').toLowerCase() : '';
    const faction=(type==='Attack' || type==='Killing' || type==='Pickpocket')? npcFac
      : (type==='Theft' || type==='Trespass')? (String(o.faction||'').toLowerCase() || this.ownerFaction(o.owner) || npcFac) : '';
    const ev={type, stamp:(this._crimeStamp=(this._crimeStamp|0)+1), victim:V, value:+o.value||0, faction};
    const out=[];
    for(const B of wit) if(this.crimeSeen(B, ev)) out.push(B.id);
    return out;
  },
  /** The faction a thing's owner stands for in a crime (cs-ghidra/archive/r114_todo_guesses.md 1): a faction that owns it, itself; an
   *  NPC that owns it, that NPC's own faction (NPC_ ANAM); '' for none or the player. */
  ownerFaction(owner){
    const k=String(owner||'').trim().toLowerCase(); if(!k || k==='player') return '';
    const M=typeof WgMenus==='object' && WgMenus.D && WgMenus.rec? WgMenus : null;
    if(M && M.rec('factions', k)) return k;
    const d=this.actorDefs.get(k);
    return d && d.faction? String(d.faction).toLowerCase() : '';
  },
  /** Whether `ownerFaction` has to read the owning NPC first: an owner that is no faction and whose record is not among the
   *  scene's actors (its own cell not loaded, or away from it). */
  ownerUnread(owner){
    const k=String(owner||'').trim().toLowerCase(); if(!k || k==='player' || this.actorDefs.has(k)) return false;
    const M=typeof WgMenus==='object' && WgMenus.D && WgMenus.rec? WgMenus : null;
    return !(M && M.rec('factions', k));
  },
  /** Reads the owning NPC's record (`scene_scripts`, its faction among the rest) into `actorDefs`, so the crime carries its
   *  faction (r114 1); then `go`. Without an engine, or on a failed read, `go` all the same. */
  withOwner(owner, go){
    if(!this.ownerUnread(owner) || typeof Engine!=='object' || !Engine.bytes || typeof unpackTables!=='function') return go();
    const k=String(owner).trim().toLowerCase();
    Promise.resolve().then(()=>Engine.bytes('scene_scripts', {ids:[k]})).then(b=>{
      const got=this.readScene(unpackTables(b));
      for(const [id, d] of Object.entries(got.actors||{})) if(!this.actorDefs.has(id)) this.actorDefs.set(id, d);
    }).catch(()=>{}).then(go);
  },
  /** Whether actor `B` is one the game's crime code looks at (cs-ghidra/crime_and_stealth.md 5.1-5.3, 11.2; cs-ghidra/archive/r71_theft_and_stairs.md):
   *  an active actor, one in a loaded cell (`here`: Play's room, or its 3x3 outdoors), and, when the player is indoors (the
   *  data handler's interior flag +0xac), in the player's own cell; outdoors any loaded exterior cell, never an interior. */
  crimeHere(B){ return !!B && !!B.t && this.cellHere(B); },
  /** The game's same-cell test, one for every place that looks for actors near something (cs-ghidra/archive/r71_theft_and_stairs.md, H):
   *  only actors of a loaded cell (`here`: Play's room, or its 3x3 outdoors) and, when the player is indoors, of the
   *  player's own interior; outdoors any loaded exterior cell, never an interior. `actors` keeps the actors of cells left
   *  behind, at their own cell's coordinates, and interiors sit near the same origin: without the test they are unseen
   *  bodies in the room. Their state is kept as it is, so they go on when their cell is loaded again. With no scene, or one
   *  with no centre, no cell is known and every actor counts, as before. Used by crimes (`crimeHere`), the AI's frame
   *  (`actorsFrame`), its look and avoid (77_wg_ai.js `look`, `nearFighter`), the head turn and the spacing (77_wg_ai.js
   *  `headFrame`, `room`), the player's body (71_wg_walk.js `actorAt`), blows and arrows (95_wg_play_fight.js `aimed`,
   *  92_wg_combat.js `arrowsFrame`), GetDetected, the sneak eye, rest, Idle lines, Detect on the map, the door's way, the actor info overlay. */
  cellHere(B){
    if(!B) return false;
    if(!this.here(B)) return false;
    const sc=App._scene; if(!B.t || !sc || !sc.centre) return true;
    const pc=this.cellOf({player:true}), k=B.t.key;
    const at=k? this.cellNow(k, this.cellOf(B.t), B.t.id) : this.cellOf(B.t);
    // Outdoors with no cell of its own named, the grid cell it stands in (`inGameGridAt`: Options' Wider view).
    return pc? at===pc : !at? this.inGameGridAt(this.posAt? this.posAt(B.t) : this.posOf(B.t)) : this.isGrid(at) && this.inGameGrid(at);
  },
  /** What one witness does with a crime (the witness's `processCrimes` 0x522040 into `crimeWitnessed` 0x530fb0; cs-ghidra/archive/r48_crimes.md 2).
   *  processCrimes: no creature; a crime against a creature that is not of the witness's group is no one's business; the
   *  offender is the player whatever of its group struck; a werewolf offender only when it is known. crimeWitnessed: not knocked
   *  down or out, not of the player's group; one reaction a crime; a new crime clears the player's bounty-suspended byte; the
   *  witness takes the arrest flag (bit 20, `_arrestBit`) and its group the alert state 2. Then, by the crime, a disposition change
   *  `a` and a Fight change `b` (GMSTs; Alarm% = Alarm / 100 scales both for a witness that is not the victim or is a guard:
   *  `b` = ((iFightDistanceBase - fFightDistanceMultiplier x distance + b0 + fFightDispMult x (50 - a)) x Alarm%, capped so Fight
   *  stays 100 at most, 0 at least); both are applied. With Alarm 100 or more the first such witness of the crime reports the
   *  bounty (`updateBounty`: iCrimeKilling 1000, iCrimeAttack 40, iCrimePickPocket 25, iCrimeTresspass 5, a theft
   *  fCrimeStealing x the value) and a guard goes to the player: fights at a bounty of 0 or iCrimeThreshold and over, else it
   *  walks up to arrest (mode 9). Any other witness takes back its two changes when its Fight is under 100, else it fights.
   *  Answers whether it reacted. */
  crimeSeen(W, ev){
    const AI=typeof WgAI==='object'? WgAI : null; if(!AI || !W || W.dead || W.tag!=='NPC_' || W.key==='player') return false;
    const mine=this.allies({player:true}), st=this.state, V=ev.victim, P0={player:true};
    if(V && V.tag==='CREA' && V!==W && !this.allies(W.t).includes(V)) return false;
    // processCrimes: a werewolf's Attack or Killing is seen only once the form is known (the other crimes have no such gate).
    const wolfHid=!!AI.playerWerewolf && !AI.playerKnownWerewolf();
    if(wolfHid && (ev.type==='Attack' || ev.type==='Killing')) return false;
    if(W.out || +W.down>0 || mine.includes(W)) return false;
    if(st.crimeStamp!==ev.stamp){ st.crimeStamp=ev.stamp; st.crimeOnce=false; st.pcBountySuspended=false; }
    if(W._crimeStamp===ev.stamp) return false;
    W._crimeStamp=ev.stamp;
    if(!W._arrestBit){ W._arrestBit=true; this.alertSet(W.t, 2); }
    const isV=!!V && V===W, g=k=>this.cg(k), t=ev.type;
    let a, b;
    if(t==='Attack'){ if(isV){ a=g('fDispAttacking'); b=g('iFightAttack'); } else { a=g('iDispAttackMod'); b=g('iFightAttacking'); } }
    else if(t==='Theft'){ if(!(ev.value>0)) return false; a=g('fDispStealing')*ev.value; b=g('fFightStealing')*ev.value; }
    else if(t==='Pickpocket'){ a=g('fDispPickPocketMod'); b=g('iFightPickpocket'); }
    else if(t==='Trespass'){ a=g('iDispTresspass'); b=g('iFightTrespass'); }
    else if(t==='Killing'){ a=g('iDispKilling'); b=g('iFightKilling'); }
    else return false;
    const guard=!!W.guard, rates=W.rates=((W.rates||[0, 0, 0, 0]).slice());
    let m=(+rates[3]||0)*0.01;
    if(t==='Pickpocket' && isV){ b=g('iFightPickpocket')*4; if(!(m>0)) m=1; }
    let d=this.dist(W.t, P0);
    if(W.flies || AI.swimming(W)) d-=Math.abs(this.posOf(W.t)[2]-this.posOf(P0)[2]);
    if(!isV || guard) a*=m;
    b+=g('fFightDispMult')*(50-a);
    b=(g('iFightDistanceBase')-g('fFightDistanceMultiplier')*d+b)*m;
    const F=+rates[1]||0;
    if(F+b>100) b=100-F;
    if(b<0) b=0;
    const fc=Math.trunc(b); W._fightChange=(W._fightChange|0)+fc;
    const dispWas=AI.dispOf(W);
    let dc=0;
    if(dispWas!=null){ const nd=Math.max(0, Math.min(100, dispWas+Math.trunc(a))); dc=nd-dispWas; W.disp=nd; }
    if(!isV || guard) W._dispChange=(W._dispChange|0)+dc;
    rates[1]=Math.max(0, Math.min(100, F+fc));
    this.say(W.id, 'do', W.id+' sees the '+t.toLowerCase()+': Fight '+(fc>=0? '+' : '')+fc+(dc? ', disposition '+(dc>0? '+' : '')+dc : ''));
    if(rates[3]>=100){
      if(!st.crimeOnce){
        const amt=t==='Killing'? g('iCrimeKilling') : t==='Attack'? g('iCrimeAttack') : t==='Pickpocket'? g('iCrimePickPocket') : t==='Trespass'? g('iCrimeTresspass') : Math.trunc(g('fCrimeStealing')*ev.value);
        st.crimeOnce=true;
        // The victim's faction, when the player has joined it and is not expelled, expels the player first, the bounty
        // after, and with or without one: a hidden werewolf's crime that gets no bounty expels too (`crimeWitnessed`
        // 0x5315be into `setExpelled` 0x4ad2e0, PCExpell's own; cs-ghidra/archive/r85_data_rows.md 1).
        const fac=ev.faction, PF=fac? this.playerFactions() : null;
        if(PF && PF.factions.has(fac) && !PF.facOut.has(fac)) this.say(W.id, 'do', W.id+' reports the '+t.toLowerCase()+': '+this.faction('pcexpell', fac));
        if(!wolfHid){ st.pcBounty=Math.max(0, this.bounty()+amt); this.say(W.id, 'do', W.id+' reports the '+t.toLowerCase()+': the player\'s bounty is '+st.pcBounty+(amt? ' (+'+amt+')' : '')); }
      }
      if(guard){
        if(!W._arrest){
          W._idleFlag=false;
          const b2=this.bounty();
          if(b2===0 || b2>=AI.gs.ai.iCrimeThreshold){ this.hostile(W.t, P0); this.say(W.id, 'do', W.id+' attacks the player for the '+t.toLowerCase()+' (bounty '+b2+')'); }
          else{ this.pcFoeAdd(W.t); W._arrest=true; W._arrestSaid=false; W._route=null; this.say(W.id, 'do', W.id+' comes to arrest the player (bounty '+b2+')'); }
        }
        return true;
      }
    }
    if((+rates[1]||0)<100){
      rates[1]=Math.max(0, rates[1]-(W._fightChange|0)); W._fightChange=0;
      if(!isV && AI.dispOf(W)!=null){ W.disp=Math.max(0, Math.min(100, AI.dispOf(W)+Math.abs(W._dispChange|0))); }
      W._dispChange=0;
    }else{ W._idleFlag=false; this.hostile(W.t, P0); this.say(W.id, 'do', W.id+' attacks the player (Fight '+rates[1]+')'); }
    return true;
  },
  /** One frame of a guard's arrest (mode 9: `MACT::aiStopInTheNameOfTheLaw` 0x531a00, cs-ghidra/archive/r48_guards.md 2), as the game
   *  runs it each frame:
   *  1. the player's bounty suspended (`pcBountySuspended`) with a bounty left: the guard attacks (both sides hostile);
   *  2. no bounty left (PayFine, SetPCCrimeLevel 0): the byte is set, every arrest ends (`arrestEnd`);
   *  3. within reach (the centres' distance less half of each height, under 128) and in sight: it turns to the player
   *     and, facing it, opens the arrest dialogue unless the byte is already set (and the player is no werewolf), then sets
   *     the byte (the arrest guard's flag bit 20, `_arrestBit`). The Preview has no dialogue window yet: the dialogue is
   *     as one the player dismisses without a choice, so the next frame is branch 1 and the guard attacks. Its choices
   *     before that are `resistArrest` and a bounty of 0 (PayFine, `setBounty`), taken while the guard walks up;
   *  4. else it walks up to the player. */
  arrestStep(A, dt, run){
    if(typeof WgTalk==='object' && WgTalk.open) return;   // the arrest dialogue up: the next frame out of the menu decides
    const W=typeof WgAI==='object'? WgAI : null, b=this.bounty(), st=this.state;
    if(st.pcBountySuspended && b>0){
      this.arrestEnd(A, false); this.hostile(A.t, {player:true});
      this.say(A.id, 'do', A.id+' attacks the player: the arrest was refused (bounty '+b+')'); return;
    }
    if(b===0){
      st.pcBountySuspended=true;
      for(const X of this.actors.values()) if(X._arrest || X._arrestBit) this.arrestEnd(X, true);
      this.say(A.id, 'do', A.id+' stops: the player\'s bounty is gone'); return;
    }
    const H=(typeof WgCombat==='object' && WgCombat.HEIGHT)||128, reach=this.dist(A.t, {player:true})-H<128 && (!this.los || this.los(A.t, {player:true}));
    if(reach){
      this.face(A.t, this.posOf({player:true}));
      if(!st.pcBountySuspended && !(W && W.playerWerewolf)){
        A._arrestBit=true; A._arrestSaid=true;
        // Play: the guard's ordinary greeting in the dialogue window (r52 7.1: the arrest is dialogue data, no menu of its own).
        if(typeof WgTalk==='object' && WgTalk.canTalk()){ this.say(A.id, 'do', A.id+' reaches the player: the arrest dialogue'); WgTalk.talkTo(A.t, {arrest:true}); }
        else this.say(A.id, 'do', A.id+' reaches the player: the arrest dialogue opens here in the game; the Preview has no window for it yet, so it is dismissed without a choice');
      }
      st.pcBountySuspended=true;
    }else if(!this.targetAttackable(A, {player:true}, true)){
      // `isTargetAttackable` false (0x531a00 sets its behavior state to 3, combat): the guard fights instead of walking.
      this.arrestEnd(A, false); this.hostile(A.t, {player:true});
      this.say(A.id, 'do', A.id+' cannot get at the player: it fights instead (the arrest walk needs a target it can attack)'); return;
    }else{ A._running=true; this.go(A, this.posOf({player:true}), run, 150, dt, true); }
    A._state='arresting';
  },
  /** Whether `A` can attack `T` as `MACT::isTargetAttackable` 0x5588f0 asks it (cs-ghidra/archive/r48_crimes.md 8.1, cs-ghidra/archive/r50_stealth.md 2): the arrest walk
   *  with the sneak test on, the look's last test without it. False for no target, a dead or dying one, one that is not
   *  active or is disabled, the actor itself. With `useSneak`, a player who is invisible or has Chameleon must also fail the
   *  observer's detection roll (`WgAI.sneakNoticed`: false when it is not noticed). Then, when the actor and target are within
   *  reach and in sight (the limit 0, the walk's 128 is the arrest's own) it is true; a walker (an NPC) cannot follow a target
   *  that is swimming (movement bit 11) and gets none that levitates higher than its reach above the ground (bit 13: the
   *  Preview's player does not levitate); else true when a path to the target's position exists (`WgAI.canReach`: a floor
   *  within fFallDamageDistanceMin under it). */
  targetAttackable(A, T, useSneak){
    const W=typeof WgAI==='object'? WgAI : null, B=T && !T.player? this.actorOf(T, true) : null;
    if(!A || !T || (B && (B.dead || B===A))) return false;
    if(B && B.t && B.t.key && this.disabled && this.disabled.has(B.t.key)) return false;
    if(useSneak && T.player && W){
      const ps=W.playerStatus();
      if((ps.invisible || ps.chameleon>0) && !W.sneakNoticed(this, A, T)) return false;
    }
    const H=(typeof WgCombat==='object' && WgCombat.HEIGHT)||128;
    if(this.dist(A.t, T)-H<0 && (!this.los || this.los(A.t, T))) return true;
    if(W && A.tag!=='CREA' && !A.flies && W.swimming({t:T})) return false;
    return !W || !W.canReach || W.canReach(this, A, T);
  },
  /** An arrest over for A (`MACT::aiCancelArrest` 0x531c30 and `stopCombatAfterArrest` 0x531b60, cs-ghidra/archive/r48_guards.md 2): its flag
   *  bit 20 off, its alert state cleared, its idle flag set, and with `peace` the player's list and A's own let go. */
  arrestEnd(A, peace){
    A._arrest=false; A._arrestBit=false; A._arrestSaid=false; A._route=null; A._idleFlag=true;
    if(A._alert===2) A._alert=null;
    // aiCancelArrest takes back what the witnessing changed in its Fight and (an NPC) its disposition.
    if(A.rates && (A._fightChange|0)){ A.rates=A.rates.slice(); A.rates[1]=Math.max(0, (+A.rates[1]||0)-(A._fightChange|0)); }
    A._fightChange=0;
    if((A._dispChange|0) && typeof WgAI==='object' && WgAI.dispOf(A)!=null) A.disp=Math.max(0, Math.min(100, WgAI.dispOf(A)+Math.abs(A._dispChange|0)));
    A._dispChange=0;
    if(peace){
      const P=this.actors.get('player'); if(P && P.enemies) P.enemies=P.enemies.filter(e=>!this.sameRef(e, A.t));
      A.enemies=(A.enemies||[]).filter(e=>!e.player);
    }
  },
  /** The arrest dialogue's Resist Arrest, for the guards walking up to arrest the player: the bounty stays and the byte
   *  is set, so each attacks on its next frame. Answers whether any guard was coming with a bounty left. */
  resistArrest(){
    if(!this.bounty() || ![...this.actors.values()].some(A=>A._arrest && !A.dead)) return false;
    this.state.pcBountySuspended=true; return true;
  },
  /** The arrest over and the fights with the player's side ended (PayFine, PayFineThief, GoToJail; r52 7.2). */
  arrestOver(){
    for(const X of this.actors.values()){
      if(X.key==='player') continue;
      if(X._arrest || X._arrestBit) this.arrestEnd(X, true);
      if(X.enemies && X.enemies.some(e=>e.player)){ X.enemies=X.enemies.filter(e=>!e.player); if(!X.enemies.length) this.combatEnd(X); }
    }
    const P=this.actors.get('player'); if(P) P.enemies=[];
  },
  /** The nearest fighter within 640 units of A that it can see (0x531f20 `MACT::aiActorAvoid`; the player counts), or null.
   *  Only fighters of the loaded cells, the player's own interior indoors (`cellHere`; cs-ghidra/archive/r71_theft_and_stairs.md). */
  nearFighter(A){
    const W=typeof WgAI==='object'? WgAI : null; let best=null, bd=640;
    const ts=[...this.actors.values()].filter(B=>B!==A && B.key!=='player' && !B.dead && B.t && (B.combat || (B.enemies && B.enemies.length)) && !(B.t.key && this.disabled.has(B.t.key)) && this.cellHere(B)).map(B=>B.t);
    if(W && W.inCombat(this, {key:'player'})) ts.push({player:true});
    for(const t of ts){ const d=this.dist(A.t, t); if(d<=bd && (!this.los || this.los(A.t, t))){ bd=d; best=t; } }
    return best;
  },
  /** Whether the player is in combat as the AI tests it (its flag bit 16: an enemy list), alive. */
  pcFighting(){
    const P=this.actors.get('player');
    return !!(P && !P.dead && P.enemies && P.enemies.some(e=>{ const B=this.actorOf(e, true); return B && !B.dead && !(e.key && this.disabled.has(e.key)); }));
  },
  /** An actor in a fight whose own list has no foe left, while the player is in combat and holds it in its enemy list
   *  (cs-ghidra/archive/r42_fight.md 2.4 c, cs-ghidra/archive/r39_settle.md 1: 0x54a7a0, `CombatSession::selectPlayerIfHostile` in MWSE's IDA names):
   *  the player becomes its target and its mode is forced to flee. */
  huntedBy(A){
    const P=this.actors.get('player');
    return !!(A && !A.dead && P && !P.dead && this.pcFighting() && (P.enemies||[]).some(e=>this.sameRef(e, A.t)));
  },
  sameRef(a, b){ return !!a && !!b && (a.player? !!b.player : !b.player && a.key===b.key); },
  /** `foe` in A's enemies (cs-ghidra/archive/r38.md 1): an actor has a list, and one target - the first of them that can be
   *  fought; a new enemy does not change a target it has. */
  enemyAdd(A, foe){
    if(!A || !foe || A.dead || this.sameRef(A.t, foe)) return;
    A.enemies=A.enemies||[];
    if(!A.enemies.some(e=>this.sameRef(e, foe))){
      A.enemies.push(foe);
      // The attack voice line (AddEnemy 0x530470: an NPC's; creatures' too with the Code Patch's fix 119).
      if(typeof WgAI==='object' && WgAI.attackVoice) WgAI.attackVoice(A, foe, 'enemy');
    }
    // Its worn constant enchantments go on again as it enters a fight (startCombat 0x530470, cs-ghidra/archive/r52_followups.md 1;
    // they are on from load and come off as a fight ends): the slots (`resist`) and the other effects (92_wg_combat.js
    // `enchApply`).
    if(!A._enchOn){ A._enchOn=true; if(typeof WgCombat==='object' && WgCombat.enchApply) WgCombat.enchApply(this, A, true); }
    if(!A.combat) this.retarget(A);
  },
  /** A's target again: the first of its enemies alive and not disabled (the game's list order, no scoring, cs-ghidra/archive/r38.md 2);
   *  none left, its fight is over. */
  retarget(A){
    const ok=e=>{ const B=this.actorOf(e, true); return B && !B.dead && !(e.key && this.disabled.has(e.key)); };
    A.enemies=(A.enemies||[]).filter(ok);
    // Each step the nearest of them within 4000 units, the player counted fCombatDistance (128) nearer, and of two at
    // the same distance the later in the list (0x549fb0, the combat loop's: cs-ghidra/archive/r39_settle.md 1; the list's first
    // is what a fight that ended takes up again: r39.md 5).
    let next=null, best=Infinity;
    const near=(typeof WgAI==='object' && WgAI.gs && WgAI.gs.ai && +WgAI.gs.ai.fCombatDistance) || 128;
    for(const e of A.enemies){
      const d=this.dist(A.t, e)-(e.player? near : 0);
      if(d<=4000 && d<=best){ best=d; next=e; }
    }
    if(!next) next=A.enemies[0]||null;
    // None: hunted by the player, it takes the player as its target and runs (`huntedBy`); else the fight is over.
    if(!next && A.combat && this.huntedBy(A)){
      if(!A._hunted){ A._hunted=true; A.combat={player:true}; A._route=null; this.say(A.id, 'do', A.id+' has no foe left; the player hunts it: it runs from the player'); }
      return A.combat;
    }
    A._hunted=false;
    if(!next){ if(A.combat) this.combatEnd(A); return null; }
    if(!this.sameRef(A.combat, next)){ A.combat=next; A._route=null; }
    return next;
  },
  /** The combat's target choice with the player hidden (`selectAttackableHostile` 0x549fb0, asked on every frame of a fight:
   *  cs-ghidra/archive/r52_misc.md 4, archive/r50_stealth.md 1.4): of its enemies the nearest within 4000 (the player fCombatDistance nearer,
   *  a tie to the later), where only one nearer than the best so far is asked `isTargetAttackable` with the sneak test, so the
   *  player, invisible or with Chameleon, must also be noticed (a fresh roll each step, `WgAI.sneakNoticed`). Answers the
   *  pick; null when the hidden player was the only one and went unnoticed (this step only); undefined when the player is
   *  not hidden or not its enemy (the plain `retarget` stands). The other enemies' own `isTargetAttackable` (reach, path)
   *  is not asked here. */
  hiddenPick(A){
    const W=typeof WgAI==='object'? WgAI : null; if(!W || !W.playerStatus || !W.sneakNoticed) return undefined;
    const list=A.enemies||[]; if(!list.some(e=>e && e.player)) return undefined;
    const ps=W.playerStatus(); if(!(ps.invisible || ps.chameleon>0)) return undefined;
    const near=(W.gs && W.gs.ai && +W.gs.ai.fCombatDistance) || 128, r100=typeof WgCombat==='object' && WgCombat.r100? ()=>WgCombat.r100() : undefined;
    let next=null, best=4000, hid=false;
    for(const e of list){
      const B=e.player? null : this.actorOf(e, true);
      if(!e.player && (!B || B.dead || (e.key && this.disabled.has(e.key)))) continue;
      const d=this.dist(A.t, e)-(e.player? near : 0);
      if(!(d<=best)) continue;
      if(e.player && !W.sneakNoticed(this, A, e, r100? r100() : undefined)){ hid=true; continue; }
      best=d; next=e;
    }
    return next || (hid? null : undefined);
  },
  /** A fight over (cs-ghidra/archive/r38.md 3): the enemies and the target gone, and its AI package goes on (the fight was only a mode). */
  combatEnd(A){
    // Its worn constant enchantments come off with the fight, for anyone but the player (stopCombat 0x558720,
    // cs-ghidra/archive/r52_followups.md 1; the Code Patch's fix 190 keeps them).
    if(!this.patched(190) && A.key!=='player' && A._enchOn){ A._enchOn=false; if(typeof WgCombat==='object' && WgCombat.enchApply) WgCombat.enchApply(this, A, false); }
    // An NPC that wanders or has no package goes back to where the fight found it (`backToPost`).
    if(A.dead) A._post=null; else if(A._post) A._back=true;
    A.enemies=[]; A.combat=null; A._route=null; A._fleeing=false; A._fleeTo=null; A._pulse=null; A._hunted=false;
    // Its alert state cleared unless its group holds the crime state (2), and its idle flag (+0xc0) set while it lives
    // (EndActorCombat, cs-ghidra/archive/r40_combat.md 4.4): that flag keeps it from stepping away from later fights (`WgAI.avoidScore`).
    if(this.alertOf(A.t)!==2) A._alert=null;
    if(!A.dead) A._idleFlag=true;
    if(A.key!=='player') A._ff=0;   // the friendly-fire count cleared (0x558720, non-players)
    if(A._cb){ A._cb.swing=null; A._cb.cast=null; A._cb.draw=null; A._cb.strafe=0; }
    // A fight over: its weapon put away (r39.md 4), unless it died.
    if(!A.dead && typeof WgCombat==='object') WgCombat.sheathe(this, A);
  },
  /** An actor's place and heading. */
  pose(A){ return {p:this.posOf(A.t).slice(), yaw:this.rotOf(A.t)[2]}; },
  /** After a fight (`aiAfterCombatEnds` 0x52f010, cs-ghidra/archive/r58_open.md 15), one frame of it: a Travel, Escort or Follow
   *  package just goes on; otherwise, its weapon put away, the actor walks back to where the fight found it and turns to
   *  the heading it had. True while it is at this. */
  backToPost(A, dt, walk){
    const ai=A.ai, post=A._post, done=()=>{ A._back=false; A._post=null; A._atPost=false; };
    if(!post || (ai && !ai.done && (ai.kind==='travel' || ai.kind==='escort' || ai.kind==='follow'))){ done(); return false; }
    if(ai) ai.goal=ai.kind==='wander'? null : ai.goal;
    const R=typeof App==='object' && App.R;
    if(A._reactUntil>((R && R._uvSecs)||0)){ A._state='putting away'; return true; }
    A._state='returning';
    if(!A._atPost){
      A._running=false;
      if(this.go(A, post.p, walk, 16, dt, false)) A._atPost=true;
      return true;
    }
    const r=this.rotOf(A.t), [yaw, left]=this.turned(r[2], post.yaw, dt);
    r[2]=yaw; this.place(A.t, {rot:r});
    if(!left) done();
    return true;
  },
  actorStep(A, dt, walk, run, W){
    // Every actor's fatigue comes back, and one at or under 0 is knocked out (92_wg_combat.js `tick`, r39.md 1).
    if(typeof WgCombat==='object' && !A.dead) WgCombat.tick(this, A, dt);
    // Knocked out, or paralyzed (93_wg_magic.js; cs-ghidra/archive/r45_magic.md 2: its actions stop): it does nothing.
    if(A.out || (typeof WgMagic==='object' && WgMagic.paralyzed(A))) return;
    if(A.combat){
      // Where it stands and faces as a fight starts, before a greeting turned it.
      if(!A._post) A._post=A._state==='greeting' && A._greetPose? A._greetPose : this.pose(A);
      A._back=false;
      let foe=A.combat, fa=this.actorOf(foe);
      if(!fa || fa.dead || (foe.key && this.disabled.has(foe.key)) || (A.enemies && A.enemies.length>1) || A._hunted){
        foe=this.retarget(A); if(!foe) return;
        fa=this.actorOf(foe);
      }
      // The player hidden by Invisibility or Chameleon: the target is chosen again with the sneak roll each step (r52_misc.md
      // 4). Unnoticed and no one else to fight, the game's fallback (0x54a7a0, cs-ghidra/combat.md 2.5): when the player is
      // fighting it, the player is its target and its mode is forced to flee, which holds until its next decision; else
      // the fight is over.
      let hp=this.hiddenPick(A);
      if(hp===null){
        if(!this.huntedBy(A)){ A._state='lost sight of the player'; this.combatEnd(A); return; }
        if(!A._fleeing){ A._fleeing=true; A._route=null; A._fleeTo=null; this.say(A.id, 'do', A.id+' loses sight of the player and runs'); }
        hp={player:true};
      }
      if(hp){ if(!this.sameRef(A.combat, hp)){ A.combat=hp; A._route=null; } foe=hp; fa=this.actorOf(foe); }
      const d=this.dist(A.t, foe);
      const C=typeof WgCombat==='object'? WgCombat : null;
      // How it fights is decided at its first step and again on the game's 3-second pulse (cs-ghidra/archive/r42_fight.md 4):
      // flee when the flee score (counted at 100) is above both its weapon's and its best attack spell's (2.2).
      const pulse=C? C.newPulse(A) : {first:false};   // with no combat model: every step
      if(pulse){
        const was=!!A._fleeing, busy=A._cb && (A._cb.swing || A._cb.cast);
        // Re-decided in a mode (not its first step): the choice's heal, cure and buff roll comes first, one roll for them all
        // (cs-ghidra/archive/r40_combat.md 2.1, 2.4, 92_wg_combat.js `utilityPick`, the buffs by the mode it was in); one found, it casts that
        // (mode 8), a fleer too. A roll with nothing found is the choice's roll: the rest of the choice does not roll again.
        const again=!!(C && !busy && !pulse.first);
        // The potions come first, with no roll, by the same mode (0x538f00; cs-ghidra/archive/r50_stealth.md 5).
        const pot=again && C.potionPick? C.potionPick(this, A, fa, C.gameMode(A)) : null;
        const buff=!pot && again && C.utilityPick? C.utilityPick(this, A, fa, C.gameMode(A)) : null;
        if(pot){
          const st=A._cb||(A._cb={timer:0, th:0, swing:null, drawn:false, draw:null, mode:null, strafe:0});
          st.mode='drink'; st.potion=pot; A._fleeing=false;
        }else if(buff){
          const st=A._cb||(A._cb={timer:0, th:0, swing:null, drawn:false, draw:null, mode:null, strafe:0});
          st.mode='util'; st._was='util'; st.spell=buff; st.drawn=true; A._fleeing=false;
          this.say(A.id, 'do', A.id+' readies '+buff+(was? ' (stops fleeing)' : ''));
        }else{
          A._fleeing=!!(W && (C? W.fleeWins(A, d, C, foe) : W.flees(A, d)));
          if(A._fleeing && !was){ A._route=null; A._fleeTo=null; this.say(A.id, 'do', A.id+' flees from '+(fa.id||'?')); if(typeof WgTalk==='object') WgTalk.onFlee(A); }
          // The weapon, spell or heal is chosen again too (unless a swing or cast is under way).
          if(again && A._cb){ A._cb.mode=null; A._cb.rolled=true; }
        }
      }
      // Hunted by the player with no foe of its own: forced to flee each step (2.4 c).
      if(A._hunted) A._fleeing=true;
      // A fleer with Flee 0 stops at once (2.4 b).
      if(A._fleeing && !((A.rates && A.rates[2])||0)) A._fleeing=false;
      if(A._fleeing && W){
        // Far (past fFleeDistance) and out of sight: it stops fleeing and decides again (2.4 a).
        if(d>W.FLEE && this.los && !this.los(A.t, foe)){ A._fleeing=false; if(A._cb) A._cb.mode=null; this.say(A.id, 'do', A.id+' stops fleeing'); return; }
        // Out of the foe's reach it stands, still fleeing (2.3); from a bow or a spell it never stops.
        const T=C? C.fleeClear(fa) : Infinity;
        if(d>=T){ A._running=false; A._moved=false; this.face(A.t, this.posOf(foe)); return; }
        A._running=true;
        // A random pathgrid node, else straight away from the foe (planned again every two seconds).
        if(!A._fleeTo || (A._fleeAway && (A._fleeAge=(A._fleeAge||0)+dt)>2)){
          const n=W.fleeNode(this.posOf(A.t));
          A._fleeAway=!n; A._fleeTo=n||W.fleePoint(this.posOf(A.t), this.posOf(foe)); A._fleeAge=0;
        }
        if(this.go(A, A._fleeTo, run, 64, dt, false)) A._fleeTo=null;
        return;
      }
      A._fleeing=false;
      // The fight itself: the unpatched game's reach, timing, swings and blows (92_wg_combat.js).
      if(typeof WgCombat==='object' && WgCombat.step(this, A, foe, fa, dt, walk, run)) return;
      if(d>120){ A._running=true; this.go(A, this.posOf(foe), run, 100, dt, true); }
      else{
        this.face(A.t, this.posOf(foe));
        A._hitT+=dt;
        if(A._hitT>=1){ A._hitT=0; this.blow(A, fa); }
      }
      return;
    }
    // The game looks for targets once a second, each actor at its own offset (cs-ghidra/archive/r42_fight.md 1): joining an ally's
    // fight, the guards' rule, the Fight score against the player's side (with "fight on sight" on), the bounty confront
    // and stepping away from a fight within 640 (77_wg_ai.js `look`; `react`).
    A._scanT=(A._scanT==null? Math.random() : A._scanT)+dt;
    if(A._scanT>=1){
      A._scanT-=1;
      const t0=performance.now(), r=W && W.look? W.look(this, A) : null;
      if(typeof WgPerf==='object') WgPerf.add('ai.look', performance.now()-t0);
      if(r){ this.react(A, r); if(r.kind!=='avoid') return; }
    }
    // Walking up to arrest the player (mode 9: `arrestStep`).
    if(A._arrest && W){ this.arrestStep(A, dt, run); return; }
    // Stepping away (mode 4): from the nearest fighter within 640 it can see, at a walk; none, it stops (0x531f20).
    if(A._avoid){
      const f=this.nearFighter(A);
      if(!f){ A._avoid=false; A._idleFlag=true; this.say(A.id, 'do', A.id+' stops stepping away'); }   // aiActorAvoid's end sets +0xc0 (cs-ghidra/archive/r48_guards.md 3)
      else{
        const p=this.posOf(A.t), q=this.posOf(f); let dx=p[0]-q[0], dy=p[1]-q[1]; const l=Math.hypot(dx, dy)||1; dx/=l; dy/=l;
        this.go(A, [p[0]+dx*256, p[1]+dy*256, p[2]], walk, 16, dt, true); A._state='stepping away'; return;
      }
    }
    if(A.ai && A.ai.done) this.nextPackage(A);
    if(A._back && this.backToPost(A, dt, walk)) return;
    const ai=A.ai;
    // A greeting: within its Hello's reach of the player, one standing or wandering turns to it and stands.
    if(W && (!ai || ai.done || ai.kind==='wander')){
      const was=A._state==='greeting'? null : this.pose(A);
      if(W.greet(A, dt)){ if(was) A._greetPose=was; A._state='greeting'; return; }
    }
    if(!ai || ai.done) return;
    if(ai.left!=null && ai.left!==Infinity){ ai.left-=dt; if(ai.left<=0){ ai.done=true; A._route=null; return; } }
    switch(ai.kind){
      case 'travel': if(this.go(A, ai.goal, walk, 64, dt, false)) ai.done=true; break;
      case 'wander': {
        // With no point to walk to, each AI tick (77_wg_ai.js `wanderTick`, cs-ghidra/archive/r44_anim.md 2): an idle it chose plays out,
        // else one roll for the next; none wins, it walks on to the next grid point in its range (with no range it
        // stays and rolls again). No timer between them.
        if(!ai.goal){
          if((W? W.wanderTick(A, ai) : 'walk')!=='walk' || !ai.range){ A._state='waiting'; break; }
          ai.goal=W? W.wanderPoint(ai.home, ai.range, this.posOf(A.t), !!(W && ai.fails>=W.PATH_FAILS)) : (()=>{ const r=Math.random()*ai.range, th=Math.random()*Math.PI*2; return [ai.home[0]+r*Math.cos(th), ai.home[1]+r*Math.sin(th), ai.home[2]]; })();
          ai.homing=ai.goal.every((x, i)=>x===ai.home[i]);
          // A point the grid has no way to is a path failure: no walk, and it picks again; a way found clears the count. The
          // seventh in a row drops the grid for this wander, for good (`selectNextWanderPoint` 0x533d00). A leg given up
          // against a wall is none.
          if(W && W.grid && W.route && !(ai.fails>=W.PATH_FAILS)){
            const pts=W.route(this.posOf(A.t), ai.goal);
            if(pts.failed){
              ai.fails=(ai.fails||0)+1; ai.goal=null; A._state='waiting';
              if(ai.fails>=W.PATH_FAILS) this.say(A.id, 'do', A.id+' gives up its path grid after '+ai.fails+' points with no way to them');
              break;
            }
            ai.fails=0; A._route={to:ai.goal.slice(), pts, path:pts.length>1}; A._routeAge=0;
          }
        }
        A._state='walking';
        if(this.go(A, ai.goal, walk, 32, dt, false)) ai.goal=null;
        // Out to its distance and it stops there, wherever the point was (cs-ghidra/archive/r58_open.md 10); not on the way home.
        else if(!ai.homing && W && W.strayed(this.posOf(A.t), ai.home, ai.range, W.flying && W.flying(A))){
          ai.goal=null; A._route=null; A._moved=false; A._moving=false; A._pace=0; A._settle=false;
        }
        break;
      }
      case 'follow': case 'escort': {
        if(ai.goal && this.dist({pos:ai.goal, key:'#'}, A.t)<200 && ai.kind==='escort'){ ai.done=true; break; }
        if(ai.kind==='follow' && ai.goal && Math.hypot(...this.posOf(A.t).map((x, i)=>x-ai.goal[i]))<200){ ai.done=true; break; }
        const toGoal=ai.kind==='escort' && ai.goal;
        const lead=toGoal? ai.goal : this.posOf(ai.who);
        const far=this.dist(A.t, ai.who)>600;
        A._running=far;
        this.go(A, lead, far? run : walk, toGoal? 64 : 180, dt, !toGoal);
        break;
      }
      // Within 128 units it activates its target (cs-ghidra/archive/r40_mcp_b.md, 0x536480). The unpatched game never sets the
      // package's done flag, so it stands there and GetAIPackageDone stays 0; the Code Patch's fix 134 ends it.
      case 'activate':
        // Through a load door: it stands on the far side, its package not done (TODO(r77 guess): what the game's package does
        // with a target left in another cell).
        if(ai.through) break;
        if(this.go(A, this.posOf(ai.who), walk, 128, dt, false)){
          if(!ai.fired){
            ai.fired=true; if(ai.who) ai.who._activate=true;
            // A load door takes it through (0x5364cd into the plain activation 0x4e9610; cs-ghidra/archive/r77_open_rows.md 5).
            if(ai.who && typeof WgPlay==='object' && WgPlay.npcThroughDoor && WgPlay.npcThroughDoor(A, ai.who)) ai.through=true;
            // Activating ends its Invisibility (cancelInvis 0x52d200, cs-ghidra/archive/r52_followups.md 4).
            if(typeof WgMagic==='object') WgMagic.cancelInvis(this, A, 'it activates');
            this.say(A.id, 'do', 'activated '+(ai.who && ai.who.id || '')+(this.patched(134)? '' : ': the package goes on'+(typeof WgCodePatch==='object'? WgCodePatch.note(134) : ''))); }
          if(this.patched(134)) ai.done=true;
        }
        break;
    }
  },
  /** An actor along a route to `dest` (`WgAI.route`, over the pathgrid; a straight line
   *  without one), at `speed` units a second; true once within `near` of it. Planned again
   *  when the destination moves away from where the route ends, and every two seconds after
   *  one that moves (`moving`: a target it follows or fights). */
  /** The blends an actor's walk (or run) meets: `inn`, from its idle to the walk, and `out`, the walk to its idle - each
   *  `{dur, ease}` by the rule `WgAnimBlend` finds for them (the load order's, or OpenMW's), or null when blending is off
   *  or no rule fits (the pace is then the plain ramp, and it stops dead as before). */
  fades(A){
    const B=typeof WgAnimBlend==='object'? WgAnimBlend : null;
    if(!B || !B.on) return {inn:null, out:null};
    const model=A.key? this.modelOfKey(A.key) : null, g=A._running? 'runforward:start' : 'walkforward:start';
    const one=(from, to)=>{ const r=B.find(from, to, model), e=r && B.EASE[r.easing]; return r && r.duration>0 && e? {dur:r.duration, ease:e} : null; };
    return {inn:one('idle:start', g), out:one(g, 'idle:start')};
  },
  go(A, dest, speed, near, dt, moving){
    if(!dest) return true;
    // An actor a script's PlayGroup or LoopGroup holds stops walking the next frame (mobile flag bit 28: the frame's walk
    // is added by `movementPhysics` 0x53e270 alone, which a held actor does not reach, and 0x56f9e0 zeroes it each frame;
    // cs-ghidra/archive/r104_held_actors_dead_saves_placed_items.md 1). It walks on once the script lets go.
    if(this.scriptHeld(A.key)){ A._pace=0; return false; }
    const W=typeof WgAI==='object'? WgAI : null;
    let R=A._route;
    A._routeAge=(A._routeAge||0)+dt;
    if(!R || Math.hypot(R.to[0]-dest[0], R.to[1]-dest[1])>(moving? 150 : 1) || (moving && A._routeAge>2)){
      R=A._route={to:dest.slice(), pts:W? W.route(this.posOf(A.t), dest) : [dest.slice()]};
      R.path=R.pts.length>1;   // routed through grid or navmesh points: "on a path" (`edgeFree`)
      A._routeAge=0;
    }
    if(moving) R.pts[R.pts.length-1]=dest.slice();
    /* Its pace eases up to the walk or the run over a fifth of a second, and starts again from
       still after it stood (Static 2026-11-23: "could still use optimization to be more fluid
       and smooth"): no jump from standing to full stride. With animation blending on, the pace
       follows the blend instead (`fades`): the legs go from the idle pose to the walk by the rule's
       easing over its duration, and the body from still to the walk's pace by the same - a body
       that moves faster than its legs show slid. */
    const fd=this.fades(A), grp=A._running? 'runforward:start' : 'walkforward:start';
    if(!(A._pace>0)) A._rampT=0;
    A._rampT=(A._rampT||0)+dt;
    let sp=fd.inn? speed*Math.max(0, Math.min(1, fd.inn.ease(Math.min(1, A._rampT/fd.inn.dur)))) : Math.min(speed, (A._pace||0)+speed*5*dt);
    /* And it comes to rest as the blend to its idle runs (`fd.out`): from where the pace, falling to nothing over
       the rule's duration, would stop it at the point (the distance left less `near`), so the legs do not turn
       over in the idle blend while the body has stopped dead. `_settle` says it has begun: the AI then plays its
       idle (`actorsFrame`) while it still comes in. Never under 12 units a second, so it arrives. */
    A._settle=false;
    /* Near where it is going a walk is slowed by the game's speed scale (`walkScale`, r52_anim 2): the game's movement
       multiplies its speed by it (`movementPhysics` 0x53e270), as the walk's rate does. `_pace` stays unscaled, the
       rate applying the scale itself (`WgAI.loop`). */
    const at=this.posOf(A.t), sc=W && W.walkScale? W.walkScale(A, Math.hypot(R.to[0]-at[0], R.to[1]-at[1]), !!A._running) : 1;
    // The game's arrival (below) ends a walk to a point 64 units short of it, so the body comes to rest there.
    const gameArrival=!moving && near<=64 && !!(W && W.arrived);
    if(fd.out){
      const p=at; let rem=Math.hypot(R.pts[0][0]-p[0], R.pts[0][1]-p[1]);
      for(let i=1;i<R.pts.length;i++) rem+=Math.hypot(R.pts[i][0]-R.pts[i-1][0], R.pts[i][1]-R.pts[i-1][1]);
      rem=Math.max(0, rem-(gameArrival? 64 : near))/sc;   // in the unscaled pace's units
      if(rem<=0.5*speed*fd.out.dur){ A._settle=true; sp=Math.max(Math.min(12, sp), Math.min(sp, Math.sqrt(2*speed*rem/fd.out.dur))); }
    }
    A._pace=sp; A._grp=grp;
    for(let n=0;n<64;n++){
      const last=R.pts.length===1;
      // The walk to a point ends by the game's arrival (`onWalkToTarget` 0x53ed30, `WgAI.arrived`;
      // cs-ghidra/animation_and_nif.md 9.4): |dx| + |dy| within max(64, speed x frame time x the walk clip's rate). Every
      // walk of the AI asks it at each point of its way (Travel 0x534740, Escort 0x534b40, Follow 0x535b30, Wander 0x5333b0, a path 0x5464e0), so a corner is
      // passed by it too. For the end only of a walk to a fixed point it was sent to within 64 (travel, wander, flee, its
      // post, an escort's goal): a follower or a fighter keeps its own distance. A creature's own rule (less half its
      // bound height) the Preview has not got.
      if((last? gameArrival : W && W.arrived)){
        const p=this.posOf(A.t), own=A.key && W.own? W.own(A.key) : null;
        if(W.arrived(R.pts[0][0]-p[0], R.pts[0][1]-p[1], sp, dt, own && own.speed>0? own.speed : 1)){
          if(!last){ R.pts.shift(); continue; }
          A._route=null; A._moved=false; A._moving=false; A._pace=0; A._settle=false; return true;
        }
      }
      // Storm wind on the walk (`WgAI.stormWalk`, 0x53e270, cs-ghidra/archive/r74_todo_guesses.md 4.4): outdoors in wind over
      // fStromWindSpeed and not swimming, the speed x (1 + fStromWalkMult x the dot of its way and the wind's).
      const q=this.posOf(A.t), wf=W && W.stormWalk? W.stormWalk(A, [R.pts[0][0]-q[0], R.pts[0][1]-q[1]], q, W.swimming(A)) : 1;
      // Without that test a corner is taken early (a turn begun a stride before the point), not walked into.
      const st=this.stepTo(A.t, R.pts[0], sp*sc*wf*dt, last? near : Math.max(48, sp*sc*0.6));
      if(st==='blocked'){
        // Held by a wall or an object, or by another actor (no progress, `stepTo`): a moment, then this leg is given
        // up - a wanderer picks somewhere else, anything else plans its way again. It stands meanwhile: it no longer
        // counts as walking (cs-ghidra/archive/r71_theft_and_stairs.md).
        /* Temporary, for Static's stairs test (r71): what holds it up, once as it first counts as blocked. */
        if(A._heldBy && !(A._blockedT>0)){
          const h=A._heldBy;
          this.say(A.id, 'do', A.id+' is held up: '+(h.id? 'it slid on '+h.id+' and made no progress' : 'it made no progress'));
        }
        A._heldBy=null; A._moving=false;
        A._blockedT=(A._blockedT||0)+dt;
        if(A._blockedT>0.75){ A._blockedT=0; A._route=null; return true; }
        return false;
      }
      A._blockedT=0;
      // Waiting for a door it opened, or out of a moving one's way: it stands, the leg kept.
      if(st==='door'){ A._moved=false; A._moving=false; return false; }
      if(!st){ A._moved=true; A._moving=true; return false; }
      if(last){ A._route=null; A._moved=false; A._moving=false; A._pace=0; A._settle=false; return true; }   // arrived: it stands (its idle, or one the AI plays)
      R.pts.shift();
    }
    return false;
  },
  /** An actor a step toward a point, facing it, on the ground; true once within `near`. */
  /* Turning (Static 2026-11-23, smoother movement): an actor turns toward where it goes at
     `TURN` radians a second - not at once - and walks the way it faces, slowed while it still
     faces away (no sideways slide); its height eases over the floor's small bumps (the land's
     and the collision surfaces' unevenness) rather than jittering, and takes a step - a stair,
     a ledge - of more than `STEP_Z` at once. */
  TURN:8, STEP_Z:8, CLIMB_LAG:2,
  /** Less of the asked step than this moved counts as no progress (`stepTo`; a guess, TODO.md r71). */
  NO_PROGRESS:0.1,
  /** b - a, the short way round, in (-π, π]. */
  angleTo(a, b){ const T=Math.PI*2; let d=((b-a)%T+T)%T; if(d>Math.PI) d-=T; return d; },
  /** A yaw turned toward `want` by at most TURN·dt: [the new yaw, what is left to turn]. */
  turned(yaw, want, dt){
    const d=this.angleTo(yaw, want), m=this.TURN*Math.max(0, dt);
    if(Math.abs(d)<=m) return [want, 0];
    return [yaw+Math.sign(d)*m, Math.abs(d)-m];
  },
  stepTo(t, goal, step, near){
    if(!goal) return true;
    // Stepping out of a moving door's way (95_wg_play.js `stepAside`): its walk waits.
    if(t.key && typeof WgPlay==='object' && WgPlay.on && WgPlay.asideNow && WgPlay.asideNow(this.actors.get(t.key))) return 'door';
    const p=this.posOf(t), dx=goal[0]-p[0], dy=goal[1]-p[1], d=Math.hypot(dx, dy);
    if(d<=near) return true;
    const dt=this._dt>0? this._dt : 1/60;
    const r=this.rotOf(t), [yaw, left]=this.turned(r[2], Math.atan2(dx, dy), dt);
    r[2]=yaw;
    // The way it faces, slowed by how far it still has to turn (still at a right angle or more).
    const fx=Math.sin(yaw), fy=Math.cos(yaw), k=Math.max(0, Math.cos(Math.min(Math.PI/2, left)));
    const s=Math.min(step*k, d-near*0.9);
    if(!(s>0.01)){ this.place(t, {rot:r}); return false; }
    const o=(App._scene && App._scene.origin)||[0,0];
    /* What the walking camera collides with holds an actor too (71_wg_walk.js `aiMove`: the objects' collision shapes,
       the body's rays at the knee and the chest), as the game's actors move (cs-ghidra/archive/r71_theft_and_stairs.md, H): along a wall
       it slides, the part of its step into the wall taken off; a slope under 46 degrees or a step under 32 is no wall
       (the floor, `floorAt`, follows it). Only a slid step blocked too, or one head-on, stops it: it stands, facing the
       way it meant to go, and `go` gives the leg up after a moment. */
    let mv=[fx*s, fy*s];
    // The console's ToggleCollision (95_wg_play_options.js `collision`, 0x118): no actor collides or falls. It walks through walls,
    // doors and the others at the height it has (cs-ghidra/archive/r73_reading_list.md 5.2).
    const free=this.collideOff();
    if(!free && typeof WgWalk==='object' && t.key && (WgWalk.aiMove || WgWalk.aiBlocked)){
      const at=[p[0]-o[0], p[1]-o[1], p[2]];
      const r2=WgWalk.aiMove? WgWalk.aiMove(at, mv[0], mv[1]) : {m:WgWalk.aiBlocked(at, mv[0], mv[1])? null : mv, wall:null};
      // A swinging door it walks into it opens, as the game's NPCs do (95_wg_play.js `npcDoor`): it stands while it swings.
      if((r2.wall || !r2.m) && typeof WgPlay==='object' && WgPlay.on && WgPlay.npcDoor){
        const A=this.actors.get(t.key); if(A && WgPlay.npcDoor(A, p, fx, fy)){ this.place(t, {rot:r}); return 'door'; }
      }
      if(!r2.m){ this.place(t, {rot:r}); return 'blocked'; }
      mv=r2.m;
    }
    const from=p.slice();
    p[0]+=mv[0]; p[1]+=mv[1];
    // Room: out of the other actors' way, and the walking player's (77_wg_ai.js): sliding past them, as the game's do.
    let held=null;
    if(free){ this.place(t, {pos:p, rot:r}); return false; }
    if(typeof WgAI==='object' && t.key){
      { const t0=performance.now(); WgAI.room(t.key, p, from); if(typeof WgPerf==='object') WgPerf.add('ai.room', performance.now()-t0); }
      /* The room's slide (or push out) is a move of its own, off the step the walls were asked about: asked of them too
         (`aiBlocked`), so sliding round another actor never carries it through a wall beside it. Held there, it stands:
         no progress, below. */
      const rx=p[0]-from[0]-mv[0], ry=p[1]-from[1]-mv[1];
      if((rx*rx+ry*ry)>1e-6 && typeof WgWalk==='object' && WgWalk.aiBlocked && WgWalk.aiBlocked([from[0]-o[0], from[1]-o[1], from[2]], p[0]-from[0], p[1]-from[1])){
        p[0]=from[0]; p[1]=from[1];
      }
      /* No progress: an actor that moved less than `NO_PROGRESS` of the step it asked (its slide round another
         held by a wall) counts as blocked, as the game's does (cs-ghidra/archive/r71_theft_and_stairs.md, H for the
         rule): `go`'s timer runs and gives the leg up, rather than the walk going on in place forever. What the game
         measures (the distance to the goal, or the movement) r71 does not state: the movement (TODO.md, a guess). */
      if(Math.hypot(p[0]-from[0], p[1]-from[1])<s*this.NO_PROGRESS) held=WgAI.lastRoom || {};
    }
    if(typeof WgWalk==='object' && WgWalk.edgeStop) WgWalk.held=null;
    const z0=p[2], z=this.floorAt(p, goal, s/d, t, r[2]);
    /* The edge stop (cs-ghidra/archive/r74_todo_guesses.md 4.2, H, 0x552290): an NPC that only a corner of its box still
       holds, the floor under its middle more than max(64, its width) lower, stops at the edge - the step is not taken, and
       `go` gives the leg up after a moment. Not the player, nor one on a path or following (`edgeFree`). */
    if(typeof WgWalk==='object' && WgWalk.edgeStop && WgWalk.edgeStop(z0) && !this.edgeFree(t)){
      p[0]=from[0]; p[1]=from[1]; p[2]=z0;
      this.place(t, {rot:r});
      return 'blocked';
    }
    p[2]=Math.abs(z-z0)>this.STEP_Z? z : z0+(z-z0)*Math.min(1, dt*14);
    /* Going up it trails the floor by `CLIMB_LAG` at most (Static 2026-11-24: "npcs seem to get
       stuck on stairs? one step and then they stop"): eased on its own, the height fell up to
       STEP_Z behind a rising stair or ramp, and the knee probe (71_wg_walk.js `aiWall`),
       measured from those trailing feet, met the stairs ahead as a wall. */
    if(z>p[2]+this.CLIMB_LAG) p[2]=z-this.CLIMB_LAG;
    this.place(t, {pos:p, rot:r});
    if(held){ const A=this.actors.get(t.key); if(A) A._heldBy=held; return 'blocked'; }
    return false;
  },
  /** Who walks off an edge a corner still holds it at (`stepTo`'s edge stop; cs-ghidra/archive/r89_play_guesses.md 2, H): the
   *  player, and an actor whose active, unfinished package is Follow, or uses the path planner and is not Wander, so an
   *  escort only while on a path. "Uses the path planner" is taken as a walk the path grid or the navmesh routed (its route
   *  had points before the goal: `_route.path`); AI state 6 and the combat-and-arrest exception are not kept in Play (TODO.md
   *  "The edge stop"). */
  edgeFree(t){
    if(!t || t.player || t.key==='player') return true;
    const A=this.actors.get(t.key);
    if(!A) return true;
    const pk=A.ai && !A.ai.done? A.ai.kind : null;
    if(pk==='follow') return true;
    return !!(pk && pk!=='wander' && A._route && A._route.path);
  },
  /** The land's height at `p` (world units), NaN for none. */
  landAt(p){ const R=App.R, o=(App._scene && App._scene.origin)||[0,0], z=R && R.groundZ? R.groundZ(p[0]-o[0], p[1]-o[1]) : null; return z==null? NaN : z; },
  /** The height an actor stepping to `p` (world units, its feet's height still the old one)
   *  stands at: on the land and on the objects' collision surfaces, a step up at most, the highest under its middle and
   *  its box's four corners when the middle is over 2 from the feet (71_wg_walk.js `aiFloor`, `bodyFloor`; r71, r74 4.1); with
   *  neither under it, the land, else toward the goal's height by `frac` of the way, as before. `t`, `h`: the actor and
   *  its heading, which turn and scale its box (its reference's scale; none given: heading 0, scale 1). */
  floorAt(p, goal, frac, t, h){
    const R=App.R, o=(App._scene && App._scene.origin)||[0,0];
    const gz=R && R.groundZ? R.groundZ(p[0]-o[0], p[1]-o[1]) : null;
    if(typeof WgWalk==='object' && WgWalk.aiFloor){
      // The floor under the body's middle and its box's corners, as the game's (cs-ghidra/archive/r74_todo_guesses.md 4.1, `bodyFloor`).
      let sc=1;
      if(t && !t.player){ const m=this.moved.get(t.key), r=this.refOf(t); sc=(m && m.scale!=null? m.scale : (r && r.scale)) || 1; }
      if(h==null && t) h=this.rotOf(t)[2];
      const f=WgWalk.aiFloor(p[0]-o[0], p[1]-o[1], p[2], gz, true, h||0, sc, t? this.bodyBox(t) : null);
      // In Play no one steps down onto the sea bed under a dock that has not come in.
      if(typeof WgPlay==='object' && WgPlay.on && WgWalk.floorUnknown && WgWalk.floorUnknown(p[0]-o[0], p[1]-o[1])) return p[2];
      if(f!=null) return f;
    }
    if(gz!=null) return gz;
    return goal && goal[2]!=null && Math.abs(goal[2]-p[2])<400? p[2]+(goal[2]-p[2])*Math.min(1, frac) : p[2];
  },
  face(t, at){ const p=this.posOf(t), r=this.rotOf(t); const z=Math.atan2(at[0]-p[0], at[1]-p[1]); if(Math.abs(this.angleTo(r[2], z))>0.05){ r[2]=this.turned(r[2], z, this._dt>0? this._dt : 1/60)[0]; this.place(t, {rot:r}); } },
  /** One swing of a fight, roughly as the game weighs it: the chance to hit is the
   *  attacker's skill and a fifth of its agility, less a fifth of the defender's; the blow is
   *  a creature's attack (up to its strongest) or what an NPC's strength and skill give a
   *  blow - with no weapons, armor or fatigue. */
  blow(A, D){
    const f=A.fight||{}, g=D.fight||{};
    const chance=Math.max(5, Math.min(95, (f.attack||35)+(f.agi||50)/5+5-((g.agi||50)/5+5)));
    if(Math.random()*100>=chance){ this.say(A.id, 'do', A.id+' misses '+D.id+' ('+Math.round(chance)+'% to hit)'); return; }
    const n=f.most? 1+Math.floor(Math.random()*f.most) : Math.max(1, Math.round((1+(f.str||50)/10+(f.attack||35)/20)*(0.5+Math.random())));
    this.hurt(D, n, A, null);
  },
  /** A blow (or a health change): at 0 an actor dies, lies down, and stops fighting; the one
   *  struck fights back. */
  /** God mode's player loses no health and no fatigue; nothing is filled up, and magicka is spent as ever (0x557d0d, 0x5276d3,
   *  0x514e59). `_godV`: what it had last. */
  godHold(A){
    if(!A || A.dead) return;
    const g=this._godV; if(g && g.A===A){ if(+A.hp<g.hp) A.hp=g.hp; if(+A.fp<g.fp) A.fp=g.fp; }
    this._godV={A, hp:+A.hp||0, fp:+A.fp||0};
  },
  hurt(A, n, by, ctx){
    if(A.dead) return;
    // The console's ToggleGodMode (95_wg_play_options.js): the player is hit but loses nothing and does not die.
    if(this.god && A.key==='player'){ if(by && by!==A) this.struck(A, by); return; }
    if(n){ A.hp-=n; this.say(by? by.id : '', 'do', (by? by.id : '?')+' hits '+A.id+' for '+n+' ('+Math.max(0, Math.round(A.hp))+' left)'); }
    if(n>0 && typeof WgTalk==='object') WgTalk.onHurt(A, A.hp<=1);   // the Hit voice (r52 4)
    if(n>0 && by && by.key==='player' && typeof WgPlay==='object' && WgPlay.noteFoe) WgPlay.noteFoe(A);   // a killing blow shows the bar too
    // Struck: the two sides made hostile when the blow is (`struck`, cs-ghidra/archive/r40_combat.md 4.3: group to group).
    if(by && !A.dead) this.struck(A, by);
    // Dead at health 1 or below (cs-ghidra/r39.md 1: the hit path's compare is <= 1.0, the actor tick's < 1.0).
    if(A.hp<=1 && (n || A.hp<1)){
      // A murder (cs-ghidra/archive/r39_settle.md 7, the kill branch 0x557840, then the death routine's OnMurder): damage killing an NPC
      // (no creature; a werewolf neither, none here) whose enemy list is empty or holds the player and whose group is
      // not the aggressor's. The killer is never asked: a peaceful NPC killed by a spell or another NPC's first blow
      // before it fought back is one; an NPC fighting an NPC (the blow put the striker in its list first) is not.
      // The branch's gate (0x557840): the first living member of the victim's group has the state 0, 2 or none (1, the
      // aggressor's, and 3 do not pass), and the victim's enemy list is empty or holds the player.
      const al=this.alertOf(A.t), murder=n>0 && A.key!=='player' && A.tag!=='CREA' && (!(A.enemies||[]).length || A.enemies.some(e=>e.player)) && (al==null || al===0 || al===2);
      if(murder) A._ev=(A._ev|0)|0x40;
      // The same branch files a Killing crime, blamed on the player whoever struck (cs-ghidra/archive/r48_crimes.md 1.2); a blow or spell
      // reaches it, a script's damage (no striker) does not.
      if(murder && by) this.commitCrime('Killing', {victim:A.t});
      A.hp=0; A.dead=true; this.combatEnd(A); if(A.ai) A.ai.done=true;
      // Its face is set once its death animation has ended (18_cellpreview.js `WgBlink.time`; `die` puts that time later).
      A._face=null; A._faceAt=(typeof App==='object' && App.R && App.R._uvSecs)||0;
      this.deadCount.set(A.id, (this.deadCount.get(A.id)||0)+1);   // GetDeadCount's tally
      // Out of every list; each hunter takes its next enemy (or its fight ends) on its next step.
      for(const B of this.actors.values()) if(B.enemies && B.enemies.length) B.enemies=B.enemies.filter(e=>!this.sameRef(e, A.t));
      this.say(A.id, 'do', A.id+' dies');
      // Its death group, held (92_wg_combat.js `die`); an actor the pool cannot play it on is laid down as before.
      const fell=A.key!=='player' && typeof WgCombat==='object' && WgCombat.die(this, A);
      if(A.key!=='player' && !fell){ A._laid=true; const r=this.rotOf(A.t); r[0]=-Math.PI/2; this.place(A.t, {rot:r}); }
    }
    this.drawState();
  },
  /** A greeting shown on the object for a moment (lit gold, as a hovered object is). */
  flash(t){
    const R=App.R; if(!R || !t || t.player || !R.setStaticHighlight) return;
    const pk=(R.pickables||[]).find(o=>o.refKey===t.key); if(!pk) return;
    try{ R.setStaticHighlight([pk]); setTimeout(()=>{ try{ R.setStaticHighlight(null); }catch(_){ } }, 1500); }catch(_){ }
  },

  /** (x, y, z) in an object's own frame, turned into the world's (the game's z, then y, x). */
  /** A drawn rotation turned by `ang` radians about world axis `i` (RotateWorld): the orientation local() draws, R_i(-ang)
   *  before it (the sense Rotate turns an unrotated object), and read back into the scene's X, Y, Z angles. */
  turnWorld(rot, i, ang){
    const col=j=>this.local(rot, [0, 1, 2].map(k=>k===j? 1 : 0));
    const M=[[], [], []]; for(let j=0;j<3;j++){ const c=col(j); for(let k=0;k<3;k++) M[k][j]=c[k]; }
    const c=Math.cos(-ang), s=Math.sin(-ang), R=[[1,0,0],[0,1,0],[0,0,1]];
    const [u, v]=[[1, 2], [2, 0], [0, 1]][i]; R[u][u]=c; R[u][v]=-s; R[v][u]=s; R[v][v]=c;
    const N=[0, 1, 2].map(r=>[0, 1, 2].map(q=>R[r][0]*M[0][q]+R[r][1]*M[1][q]+R[r][2]*M[2][q]));
    // N = Rz(-z) Ry(-y) Rx(-x) (local()'s order).
    const b=Math.asin(Math.max(-1, Math.min(1, -N[2][0]))), al=Math.atan2(N[2][1], N[2][2]), ga=Math.atan2(N[1][0], N[0][0]);
    return [-al, -b, -ga];
  },
  /** A moon's phase as the game's scripts see it, 0 (new) to 4 (full) (cs-ghidra/archive/r69_open_rows.md, r52_sky 1): the phase day
   *  the moon holds in the sky (25_sky.js `moons`, else the 24-day clock), its texture folded onto the distance from new:
   *  one_wan 1, new 0, one_wax 1, half_wax 2, three_wax 3, full 4, three_wan 3, half_wan 2
   *  (cs-ghidra/archive/r72_guesses_and_rows.md 4, H). */
  MOON_PHASE_VALUE:[1, 0, 1, 2, 3, 4, 3, 2],
  moonPhaseValue(name){
    if(typeof Sky!=='object' || !Sky.moonPhase) return 0;
    // The held phase day only while it is that of today or the day before (a moon still up past midnight); one left from
    // an earlier day (the sky not drawn since, a load) gives way to the clock.
    const h=Sky._moonHeld && Sky._moonHeld[name], day=Math.max(0, Math.floor(+Sky.days||0));
    const stage=h && h.stage!=null && day-h.day>=0 && day-h.day<=1? h.stage : Sky.moonPhase().stage;
    return this.MOON_PHASE_VALUE[Math.floor(stage/3)%8]|0;
  },
  /** Where PlaceAtMe / PlaceAtPC put a copy of `id` (the position helper 0x45d960 with its try-function 0x45dc60;
   *  cs-ghidra/archive/r72_guesses_and_rows.md 5, H). `dist` out from the anchor's position at the direction's angle (0 in front, 1 behind, 2
   *  to its left, 3 to its right) plus its heading alone. A spot with something in the way (`placeBlocked`) or no ground
   *  (`placeGround`) passes to the next direction, 0 -> 3 -> 1 -> 2 -> 0, four tries in all; with all four gone, exactly the
   *  anchor's own position. Then the copy goes onto the surface near it (`placeFloor`). World units. */
  placeSpot(at, dist, dir, id, earlier){
    const p=this.posOf(at), h=this.rotOf(at)[2]||0, wide=this.placeWide(id);
    const DEG=[0, 180, 270, 90], NEXT=[3, 2, 0, 1];
    let d=(dir>=0 && dir<=3)? dir : 0;
    for(let i=0;i<4;i++, d=NEXT[d]){
      const a=(DEG[d]*Math.PI/180)+h, u=[Math.sin(a), Math.cos(a)], q=[p[0]+u[0]*dist, p[1]+u[1]*dist, p[2]];
      if(this.placeBlocked(at, p, u, dist+wide, earlier) || !this.placeGround(p, q)) continue;
      q[2]=this.placeFloor(q, dist, earlier);
      return q;
    }
    return p.slice();
  },
  /** The wider side, x or y, of an object's model: one the scene draws, else its mesh read before; 0 when neither is known. */
  placeWide(id){
    const v=this.placeBox(id), w=v? Math.max(v.x1-v.x0, v.y1-v.y0) : 0;
    return w>0 && isFinite(w)? w : 0;
  },
  /** An object's model box in its own frame (x0..x1, y0..y1, z0..z1): one the scene draws, else its mesh read before; or null. */
  placeBox(id){
    const k=String(id||'').toLowerCase(), pk=((App.R && App.R.pickables)||[]).find(o=>String(o.id||'').toLowerCase()===k);
    let v=pk && pk.visAabb;
    if(!v && typeof CellData==='object' && CellData.models && App.meshCache){
      const m=CellData.models.get(k), M=m && typeof meshKey==='function'? App.meshCache.get(meshKey('Meshes\\'+m)) : null;
      v=M && M.visAabb;
    }
    return v && [v.x0, v.x1, v.y0, v.y1, v.z0, v.z1].every(x=>isFinite(x))? v : null;
  },
  /** An object's drawn triangles (the renderer's parts), from one the scene draws, else its mesh read before; or null. */
  placeParts(id){
    const k=String(id||'').toLowerCase(), pk=((App.R && App.R.pickables)||[]).find(o=>String(o.id||'').toLowerCase()===k && o.parts);
    if(pk) return pk.parts;
    if(typeof CellData==='object' && CellData.models && App.meshCache){
      const m=CellData.models.get(k), M=m && typeof meshKey==='function'? App.meshCache.get(meshKey('Meshes\\'+m)) : null;
      if(M && Array.isArray(M.parts) && M.parts.length) return M.parts;
    }
    return null;
  },
  /** How far along a ray (world units, from `o` along `d`) it meets a placed copy (at `c.pos`, turned by `c.rot`, scale 1), or
   *  null. By its triangles where its mesh is loaded (`c.parts`, the renderer's own test: front faces only, so a ray through an
   *  arch or over a low corner passes, as the game's level ray meets triangles: r105 3), else by the front of its box (`c.box`;
   *  a ray that starts inside the box does not meet it, r74 2.1). */
  placeCopyHit(c, o, d){
    const col=[0, 1, 2].map(j=>this.local(c.rot, [0, 1, 2].map(k=>k===j? 1 : 0)));
    const R=App.R;
    if(c.parts && R && typeof R._hitParts==='function'){
      // The copy's matrix, rows of three with the position last (the renderer's pickables' layout).
      const m=[col[0][0], col[1][0], col[2][0], c.pos[0], col[0][1], col[1][1], col[2][1], c.pos[1], col[0][2], col[1][2], col[2][2], c.pos[2]];
      const t=R._hitParts({m, parts:c.parts}, o, d, Infinity);
      return t!=null && t>=0? t : null;
    }
    const rel=[o[0]-c.pos[0], o[1]-c.pos[1], o[2]-c.pos[2]];
    // Into the copy's own frame (the transpose of its turn).
    const lo=col.map(v=>v[0]*rel[0]+v[1]*rel[1]+v[2]*rel[2]), ld=col.map(v=>v[0]*d[0]+v[1]*d[1]+v[2]*d[2]);
    const b=c.box, lim=[[b.x0, b.x1], [b.y0, b.y1], [b.z0, b.z1]];
    let t0=-Infinity, t1=Infinity;
    for(let i=0;i<3;i++){
      if(Math.abs(ld[i])<1e-12){ if(lo[i]<lim[i][0] || lo[i]>lim[i][1]) return null; continue; }
      let a=(lim[i][0]-lo[i])/ld[i], z=(lim[i][1]-lo[i])/ld[i]; if(a>z) [a, z]=[z, a];
      t0=Math.max(t0, a); t1=Math.min(t1, z);
    }
    return t0<=t1 && t0>=0? t0 : null;
  },
  /** Whether a drawn object is one the game keeps under its world object root, the statics: doors, containers, activators,
   *  items and actors hang elsewhere. By the engine's list (`staticIds`), else by what the page can tell. */
  isStaticObj(o){
    if(!o) return false;
    const id=String(o.id||'').toLowerCase();
    if(this.staticIds.size) return this.staticIds.has(id);
    return !(o.door || o.doorDef || o.light || this.actorDefs.has(id) || this.objScript.has(id) || (typeof WgMenus==='object' && WgMenus.rec && WgMenus.rec('items', id)));
  },
  staticIds:new Set(),
  /** A ray through the scene (scene units) that passes through what `through(obj)` lets it. */
  rayPast(o, d, max, through){
    const R=App.R; if(!R || !R.pickRay) return null;
    let from=o.slice(), gone=0;
    for(let i=0;i<64;i++){
      const h=R.pickRay(from, d, max-gone);
      if(!h || !(h.t>=0)) return null;
      if(!(through && through(h.obj))) return Object.assign({}, h, {t:h.t+gone});
      const step=h.t+1; gone+=step; if(gone>=max) return null;
      from=from.map((x, k)=>x+d[k]*step);
    }
    return null;
  },
  /** Whether a static stands in the way: a level ray from the anchor at its height + the player's camera height, `len` (the
   *  distance + the object's wider side) along `u`. The anchor itself is passed through. No view, nothing blocks. */
  placeBlocked(at, p, u, len, earlier){
    if(!(len>0)) return false;
    const eye=(typeof WALK==='object' && WALK.eye)||116;
    // The earlier copies of this call (statics, already in the world: r74 2.1), not drawn yet.
    for(const c of earlier||[]){ const t=this.placeCopyHit(c, [p[0], p[1], p[2]+eye], [u[0], u[1], 0]); if(t!=null && t<len) return true; }
    const R=App.R; if(!R || !R.pickRay) return false;
    const o=(App._scene && App._scene.origin)||[0,0], own=at.player? null : at.key;
    const h=this.rayPast([p[0]-o[0], p[1]-o[1], p[2]+eye], [u[0], u[1], 0], len, x=>!!x && ((own && x.refKey===own) || !this.isStaticObj(x)));
    return !!h && h.t<len;
  },
  /** The land's height at a scene point, or null. */
  placeLand(x, y){
    const R=App.R; let z=null; try{ z=R && R.groundZ? R.groundZ(x, y) : null; }catch(_){ z=null; }
    return z!=null && isFinite(z)? z : null;
  },
  /** Whether a spot has ground: out of doors, land at or above the anchor, less than fFallDamageDistanceMin under it, or not
   *  loaded; else a static straight below, the ray from the anchor's height + the camera's height, fFallDamageDistanceMin long
   *  (0x45dc60, cs-ghidra/archive/r105_blight_heights_placeatme.md 3). No view, there is. */
  placeGround(p, q){
    const R=App.R; if(!R || !R.pickRay) return true;
    const sc=App._scene, o=(sc && sc.origin)||[0,0], x=q[0]-o[0], y=q[1]-o[1];
    const drop=(typeof WgAI==='object' && +WgAI.gs.ai.fFallDamageDistanceMin)||300;
    if(!(sc && sc.centre && sc.centre.kind==='int')){ const z=this.placeLand(x, y); if(z==null || p[2]-z<drop) return true; }
    // From the camera's height over the anchor, against statics alone: indoors a spot up to that much higher passes, and a drop
    // deeper than the length less it does not.
    const eye=(typeof WALK==='object' && WALK.eye)||116;
    return !!this.rayPast([x, y, p[2]+eye], [0, 0, -1], drop, o2=>!!o2 && !this.isStaticObj(o2));
  },
  /** The surface at a copy's spot `q` (world units): the first thing or land a ray meets from `dist` over the anchor's height
   *  to `dist` under it, taken when its normal's z is at least 0.5; else the anchor's height stays, as it does at a distance
   *  of 0. The normal is read from the heights a unit to each side (the renderer's ray gives none). The earlier copies of the
   *  same call are in the world by then, so a later one lands on them (`earlier`, by their triangles or boxes: `placeCopyHit`; r105 3). */
  placeFloor(q, dist, earlier){
    const R=App.R; if(!R || !(dist>0)) return q[2];
    const o=(App._scene && App._scene.origin)||[0,0], x=q[0]-o[0], y=q[1]-o[1], top=q[2]+dist, low=q[2]-dist;
    const zAt=(a, b)=>{
      const g=this.placeLand(a, b), h=R.pickRay? R.pickRay([a, b, top], [0, 0, -1], 2*dist) : null;
      let c=-Infinity;
      for(const e of earlier||[]){ const t=this.placeCopyHit(e, [a+o[0], b+o[1], top], [0, 0, -1]); if(t!=null && t<=2*dist && top-t>c) c=top-t; }
      const z=Math.max(g!=null && g<=top? g : -Infinity, h && h.t>=0 && h.t<=2*dist? top-h.t : -Infinity, c);
      return z>=low? z : null;
    };
    const z=zAt(x, y); if(z==null) return q[2];
    // The gentler of the two sides: an edge beside the spot is not its slope.
    const slope=(a, b)=>{ const s=[zAt(x+a, y+b), zAt(x-a, y-b)].filter(v=>v!=null).map(v=>Math.abs(v-z)); return s.length? Math.min(...s) : 0; };
    return 1/Math.hypot(1, slope(1, 0), slope(0, 1))>=0.5? z : q[2];
  },
  local(rot, v){
    const [rx, ry, rz]=rot||[0,0,0];
    let [x, y, z]=v;
    // x
    let c=Math.cos(-rx), s=Math.sin(-rx); [y, z]=[y*c-z*s, y*s+z*c];
    c=Math.cos(-ry); s=Math.sin(-ry); [x, z]=[x*c+z*s, -x*s+z*c];
    c=Math.cos(-rz); s=Math.sin(-rz); [x, y]=[x*c-y*s, x*s+y*c];
    return [x, y, z];
  },
  place(t, change){
    const m=Object.assign({}, this.moved.get(t.key)||{});
    let same=true;
    for(const k of Object.keys(change)){
      const a=change[k], b=m[k];
      if(!(Array.isArray(a) && Array.isArray(b) && a.every((x,i)=>Math.abs(x-b[i])<1e-4)) && a!==b){ same=false; m[k]=Array.isArray(a)? a.slice() : a; }
    }
    if(same) return;
    this.moved.set(t.key, m);
    /* An actor drawn live is moved where it stands (18_cellpreview.js `previewMoveRef`), so
       it glides; anything else waits for the scene to be drawn again, a few times a second. */
    // A target's `_ref` that is only a stand-in for its lock (95_wg_play_fight.js `lockRef`) is no reference to move: the
    // scene's own is looked up by key, as `posOf` and `rotOf` do.
    const own=t._ref && (t._ref.key || t._ref.pos)? t._ref : null;
    const r=own || t.ref || this.refByKey(t.key) || t._ref;
    const live=typeof previewMoveRef==='function' && r &&
      previewMoveRef(t.key, m.pos || r.pos || [0,0,0], m.rot || r.rot || [0,0,0], m.scale!=null? m.scale : (r.scale||1));
    if(!live){
      this._dirtyScene=true;
      /* A static or activator is drawn in the shared groups until a script moves it: it is drawn live
         from the next build on (`liveWanted`), which `flushScene` asks for once, and a rebuild
         puts it where it was moved (`overlay`) in the meantime. */
      if(r && r.key && !this._liveWant.has(r.key) && !(App._liveRefs && App._liveRefs.has(r.key))){
        this._liveWant.add(r.key); this._needLive=true;
      }
    }
  },
  /** Whether a reference is drawn live (its own batches, moved in place by matrix writes, 18_cellpreview.js
   *  `previewMoveRef`): one that a script has moved. Actors always are. */
  liveWanted(ref){
    if(!this.on || !ref || !ref.key) return false;
    // Only what a script moves: drawing every scripted reference live would cost a batch each (2026-12-01).
    return this._liveWant.has(ref.key) || this.moved.has(ref.key);
  },

  /* ---- animation groups ------------------------------------------------------------------ */

  /** The name a model's animations go by: an NPC's are its skeleton's, whatever it is dressed in, so its flags are cut
   *  but for the race and sex of a `look` name (Play's character). Pure. */
  animName(model){
    const m=/^(__npc\/[^?]*)\?(.*)$/.exec(String(model||'')); if(!m) return String(model||'');
    const q=m[2].split('&'); if(q[0]!=='look') return m[1];
    return m[1]+'?look'+q.filter(x=>x==='f' || x==='first' || x.startsWith('race=')).map(x=>'&'+x).join('');
  },
  /** The groups a model's `.kf` marks, `[[group, start, stop], ...]` (the engine's
   *  `anim_groups`), asked once a model. */
  async groupsOf(model){
    const k=this.animName(model);
    if(!k) return [];
    if(!this._groups.has(k)){
      this._groups.set(k, (async()=>{ try{ const r=await Engine.call('anim_groups',{models:[k]}); const o=typeof r==='string'? JSON.parse(r) : r; const l=(o && o[k])||[]; (this._groupsDone||(this._groupsDone=new Map())).set(k, l); return l; }catch(_){ return []; } })());
    }
    return this._groups.get(k);
  },
  /** The groups of a model once they are known, at once (null until then; asked for then). */
  groupsKnown(model){
    const k=this.animName(model);
    const l=this._groupsDone && this._groupsDone.get(k);
    if(!l && k) this.groupsOf(k);
    return l||null;
  },
  /** The model an object is drawn with (the renderer's pickable), without a group a
   *  script is playing on it. */
  modelOfKey(key){
    const pk=((App.R && App.R.pickables)||[]).find(o=>o.refKey===key);
    const m=pk && pk.model || '';
    return m.replace(/^__grp\/[^\/]+\//, '').replace(/([?&])group=[^&]*&?/, '$1').replace(/[?&]$/, '');
  },
  /** The game's looping groups (`AnimationGroupKindTable` 0x78b0a8 kind 1, cs-ghidra animation_and_nif 6.1 and 6.3,
   *  r44_anim 1d), lower case: the idles, Torch, KnockOut, the swims' walks, runs and turns, every stance's walks, runs,
   *  sneaks, turns and Jump, SpellTurnLeft / Right and the Inventory groups. */
  LOOP_GROUPS:new Set(['idle', 'idle2', 'idle3', 'idle4', 'idle5', 'idle6', 'idle7', 'idle8', 'idle9', 'idlehh', 'idle1h', 'idle2c',
    'idle2w', 'idleswim', 'idlespell', 'idlecrossbow', 'idlesneak', 'idlestorm', 'torch', 'knockout', 'swimknockout',
    'swimwalkforward', 'swimwalkback', 'swimwalkleft', 'swimwalkright', 'swimrunforward', 'swimrunback', 'swimrunleft',
    'swimrunright', 'swimturnleft', 'swimturnright', 'spellturnleft', 'spellturnright',
    'inventoryhandtohand', 'inventoryweapononehand', 'inventoryweapontwohand', 'inventoryweapontwowide']
    .concat(...['', 'hh', '1h', '2c', '2w'].map(x=>['walkforward', 'walkback', 'walkleft', 'walkright', 'turnleft', 'turnright',
      'runforward', 'runback', 'runleft', 'runright', 'sneakforward', 'sneakback', 'sneakleft', 'sneakright', 'jump'].map(g=>g+x)))),
  /** The game's other groups, played once whatever the count (kinds 0 and 2 to 7: the hits, deaths and knock-downs, the
   *  attacks, the weapon, spell, shield and pick groups). */
  ONCE_GROUPS:new Set(['hit1', 'hit2', 'hit3', 'hit4', 'hit5', 'swimhit1', 'swimhit2', 'swimhit3', 'death1', 'death2', 'death3',
    'death4', 'death5', 'deathknockdown', 'deathknockout', 'knockdown', 'swimdeath', 'swimdeath2', 'swimdeath3',
    'swimdeathknockdown', 'swimdeathknockout', 'swimknockdown', 'spellcast', 'attack1', 'attack2', 'attack3', 'swimattack1',
    'swimattack2', 'swimattack3', 'handtohand', 'crossbow', 'bowandarrow', 'throwweapon', 'weapononehand', 'weapontwohand',
    'weapontwowide', 'shield', 'pickprobe']),
  /** The game's kinds 2 to 7 (`AnimationGroupKindTable` 0x78b0a8, cs-ghidra animation_and_nif 6.3; viewcore anim.rs
   *  `group_kind`): 2 the creature attacks, 3 the ranged weapon groups, 4 Shield, 5 PickProbe, 6 SpellCast, 7 HandToHand and
   *  the melee weapon groups. */
  GROUP_KINDS:{attack1:2, attack2:2, attack3:2, swimattack1:2, swimattack2:2, swimattack3:2, crossbow:3, bowandarrow:3,
    throwweapon:3, shield:4, pickprobe:5, spellcast:6, handtohand:7, weapononehand:7, weapontwohand:7, weapontwowide:7},
  /** A group's kind in the game's table (0 once, 1 loop, 2 to 7 as `GROUP_KINDS`), null for a name it does not have. */
  groupKind(group){
    const g=String(group||'').toLowerCase();
    return this.LOOP_GROUPS.has(g)? 1 : this.GROUP_KINDS[g]!=null? this.GROUP_KINDS[g] : this.ONCE_GROUPS.has(g)? 0 : null;
  },
  /** PlayGroup or LoopGroup of the looping group already playing on those bones of `key`, before its Loop Stop: nothing
   *  restarts, in any mode, and only what waits on those bones is dropped (cs-ghidra/archive/r74_todo_guesses.md 2.2, H:
   *  0x470ae0, 0x470df0), the loop then going on for its own count. True when that was so. A play's Loop Stop is its last
   *  pass's (one that loops for ever is always before it); with the key not known, before it. */
  sameBeforeLoopStop(key, group, mask){
    const st=this.anims.get(key), g=String(group).toLowerCase();
    const p=st && st.slots.find((x, i)=>x && (mask>>i)&1 && x.group.toLowerCase()===g);
    if(!p) return false;
    // TODO(r74): after its last Loop Stop (a LoopGroup's count run out, on to Stop) Play keeps what it did before:
    // nothing restarts and what waits is kept. Read 0x470ae0 / 0x470df0 for a request of the same group past its Loop Stop.
    if(isFinite(p.loops) && p.len>0 && p.loopStop!=null && p.endsOwn!=null && performance.now()>=p.endsOwn-(p.len-p.loopStop)/p.speed*1000) return true;
    const before=st.queue.length;
    st.queue=st.queue.filter(q=>!(q.mask & mask));
    if(st.queue.length!==before) for(const x of new Set(st.slots.filter(Boolean))){ x.ends=x.endsOwn!=null? x.endsOwn : null; this.loopCut(st, x); }
    return true;
  },
  /** A looping play that a queued request for another group waits behind on its bones ends at the end of the loop it is in, whatever its
   *  count: the game starts the pending group at a looping group's Loop Stop (cs-ghidra animation_and_nif 7.4, r44_anim 1d;
   *  cs-ghidra/archive/r70_open_rows.md: PlayGroup's loop goes on until something else is asked for). Play loops the whole group,
   *  Start to Stop, so its loop ends where the group's length does. */
  loopCut(st, p){
    if(!p || !(p.len>0) || !(p.loops>0) || !st.queue.some(q=>(q.mask & p.mask) && q.group.toLowerCase()!==p.group.toLowerCase())) return;
    const per=p.len/p.speed*1000, first=p.t0+per*(1-p.startPoint);
    const end=first+Math.max(0, Math.ceil((performance.now()-first)/per))*per;
    if(p.ends==null || end<p.ends) p.ends=end;
  },
  /** A script plays `group` on the object `key`, on the bone groups in `mask` (OpenMW's
   *  BLEND_MASK: 1 lower body, 2 torso, 4 left arm, 8 right arm; 15, the default, the whole
   *  body). Drawn from the group's first frame, `loops` times more after the first
   *  (Infinity: until something else is played on those bones), at `speed`, then those
   *  bones go back to the idle. `queued`: after what a script already plays on any of those
   *  bones has ended (playQueued; PlayGroup's flag 0), else at once. The group's length comes
   *  from the `.kf`; one the file does not have is reported and nothing changes. `by` names
   *  the caller for the log. openmw.animation's options: `startKey` / `stopKey` (the stretch
   *  between two of the group's text keys, lower case, `windowOf`) and `startPoint` (0 to 1:
   *  how far into it the first loop starts). Returns the play, or null when it waits in the queue. */
  playAnim(key, group, loops, speed, by, opt){
    const o=opt||{}, mask=(o.mask|0)&15 || 15;
    let st=this.anims.get(key);
    if(!st){ st={slots:[null, null, null, null], queue:[]}; this.anims.set(key, st); }
    /* The same group already on those bones (a script that calls PlayGroup every frame, as the
       mist and banner mods do): left playing, not started over - which would draw the scene
       again every frame. */
    const same=[0, 1, 2, 3].filter(i=>(mask>>i)&1).map(i=>st.slots[i]);
    if(!o.queued && same[0] && same.every(x=>x===same[0]) && same[0].group.toLowerCase()===String(group).toLowerCase() && same[0].mask===mask) return same[0];
    const p={group:String(group), loops:loops==null? 0 : loops, speed:speed>0? speed : 1, mask, by:by||'animation', at:0, t0:0, ends:null, len:null, quiet:!!o.quiet, onLack:o.onLack||null, fixedAt:o.at,
      startKey:o.startKey? String(o.startKey).toLowerCase() : null, stopKey:o.stopKey? String(o.stopKey).toLowerCase() : null, startPoint:Math.max(0, Math.min(1, +o.startPoint||0)), fromLoopStart:!!o.fromLoopStart};
    if(o.queued && st.slots.some((x, i)=>x && (mask>>i)&1)){
      // Queued once: a script asking every frame does not pile up a queue.
      const g=p.group.toLowerCase();
      if(!st.queue.some(q=>q.group.toLowerCase()===g && q.mask===mask) && !st.slots.some((x, i)=>x && (mask>>i)&1 && x.group.toLowerCase()===g)) st.queue.push(p);
      for(const x of new Set(st.slots.filter(Boolean))) this.loopCut(st, x);
      return null;
    }
    this.startPlay(key, st, p);
    return p;
  },
  /** A play put on its bones now: the renderer's clock noted (the engine times the clip by
   *  it), the actor told, the scene drawn again, and its length asked of the `.kf`. */
  startPlay(key, st, p){
    const R=App.R;
    // `fixedAt`: the AI's looping walk begins at 0, so an actor's walk is one request whenever it starts.
    p.at=p.fixedAt!=null? p.fixedAt : Math.round((((R && R._uvSecs)||0))*1000)/1000; p.t0=performance.now();
    for(let i=0;i<4;i++) if((p.mask>>i)&1) st.slots[i]=p;
    // An actor's group noted for its AI; an animated activator or container is made no actor for it (`isBody`).
    const t=this.inst.get(key) || {key, id:''}, A=this.actors.get(key) || (t.id && !this.isActorRef(t)? null : this.actorOf(t, true));
    if(A) A.anim={group:p.group, loops:p.loops};
    this.redraw(p, key);
    const model=this.modelOfKey(key);
    if(!model) return;
    this.groupsOf(model).then(list=>{
      if(!st.slots.includes(p)) return;
      const g=list.find(x=>String(x[0]).toLowerCase()===p.group.toLowerCase());
      // A group with no length (a banner's Idle, its still pose): the mesh's own idle.
      if(g && !((+g[2])-(+g[1])>1e-6)){ this.endPlay(key, st, p); return; }
      if(!g){
        this.endPlay(key, st, p);
        if(p.onLack) p.onLack();
        if(p.quiet) return;   // the AI's walk on a mesh without one: it just slides, as before
        // Said once a mesh and group, however often a script asks.
        const said='nogroup|'+model+'|'+p.group.toLowerCase();
        if(this._logged.has(said)) return;
        this._logged.add(said);
        this.say('', 'skip', p.by+': '+model+' has no group '+p.group+(list.length? ' (it has '+list.map(x=>x[0]).join(', ')+')' : ' (no .kf beside it)'));
        return;
      }
      p.group=String(g[0]); p.len=Math.max(0, (+g[2])-(+g[1]));
      p.keys=Array.isArray(g[4])? g[4] : [];   // its Sound / SoundGen text keys (91_wg_animsound.js)
      if(A && A.anim) A.anim.group=p.group;   // the file's spelling
      this.windowOf(key, p, model);
      // Its Loop Start and Loop Stop (seconds from its start): the engine's sixth and seventh, else the animation pool's.
      const km=(g[5]==null || g[6]==null) && p.from==null? this.poolKeys(key, p.group) : null;
      const lk=(i, n)=>typeof g[i]==='number'? g[i] : km && km.has(n)? km.get(n) : null;
      if(p.from==null){ p.loopStart=lk(5, 'loop start'); p.loopStop=lk(6, 'loop stop'); }
      // MWScript's flag 2: the first pass from Loop Start (cs-ghidra/archive/r74_todo_guesses.md 2.3); a group without
      // one from Start (its Loop Start is its Start, animation_and_nif 6.2).
      if(p.fromLoopStart && p.loopStart>0 && p.loopStart<p.len) p.startPoint=p.loopStart/p.len;
      // startPoint: the clock the clip runs on set back, so the first loop starts that far in (and ends sooner).
      if(p.startPoint>0) p.at=Math.round((p.at-p.startPoint*p.len/p.speed)*1000)/1000;
      if(isFinite(p.loops)) p.ends=p.endsOwn=p.t0+p.len*(p.loops+1-p.startPoint)/p.speed*1000;
      this.loopCut(st, p);   // something already waits for its bones
      this.redraw(p, key);
    });
  },
  /** openmw.animation's startKey / stopKey: the play's stretch of its group (`from`, `to`, seconds from the group's
   *  start, and `len` the stretch's), by the group's text keys (OpenMW's `<group>: <key>`). The keys are read from the
   *  actor's animation pool (18_cellpreview.js `WgAnimPool.keys`), so only an actor drawn from it plays the stretch;
   *  anything else plays the whole group, said once a model and group. */
  /** A group's text key times by key (lower case), for an actor drawn from its animation pool; null for anything else. */
  poolKeys(key, group){
    const L=typeof App==='object' && App._liveRefs && App._liveRefs.get(key);
    return L && L.pool && typeof WgAnimPool==='object'? WgAnimPool.keys(L.base, group) : null;
  },
  windowOf(key, p, model){
    if(!p.startKey && !p.stopKey) return;
    const km=this.poolKeys(key, p.group);
    const a=p.startKey? km && km.get(p.startKey) : 0, b=p.stopKey? km && km.get(p.stopKey) : p.len;
    if(a!=null && b!=null && b>=a){ p.from=a; p.to=b; p.len=b-a; return; }
    const said='window|'+model+'|'+p.group.toLowerCase();
    if(this._logged.has(said)) return;
    this._logged.add(said);
    this.say('', 'skip', p.by+': '+p.group+' played whole on '+model+' ('+[p.startKey, p.stopKey].filter(Boolean).join(' to ')+
      (km? ': no such text key' : ': its text keys are read only for an actor drawn from its animation pool')+')');
  },
  /** An adopted actor's slots set to what plays on it with each play's stretch (`windowOf`), crossfaded from what it
   *  played by the rule for the group and its start key (78_wg_animblend.js: the label's first group is
   *  `group:startkey`). False when the pool cannot (the caller swaps the mesh as for any play). */
  setWindow(key, L){
    const st=this.anims.get(key), spec=this.animSpec(key);
    if(!st || !spec || typeof WgAnimPool!=='object') return false;
    const sl=WgAnimPool.slots(spec);
    if(!sl) return false;
    const out=sl.map((x, i)=>{ const q=st.slots[i]; return q && q.from!=null? Object.assign({}, x, {from:q.from, to:q.to}) : x; });
    const one=q=>q? String(q.group).replace(/[\/\\?&=,@*:]/g, '')+(q.startKey? ':'+q.startKey.replace(/[\/\\?&=,@*:]/g, '') : '')+'@'+q.at+(q.speed!==1? '*'+q.speed : '') : '';
    const s=st.slots, label=(s[0] && s.every(q=>q===s[0]))? one(s[0]) : s.map(one).join(',');
    return WgAnimPool.set(L, out, false, label);
  },
  /** A play off its bones (they go back to the idle), and whatever waited for them started. */
  endPlay(key, st, p){
    for(let i=0;i<4;i++) if(st.slots[i]===p) st.slots[i]=null;
    this.redraw(p, key);
    while(st.queue.length && !st.slots.some((x, i)=>x && (st.queue[0].mask>>i)&1)) this.startPlay(key, st, st.queue.shift());
    const live=st.slots.find(Boolean);
    const A=this.actors.get(key); if(A) A.anim=live? {group:live.group, loops:live.loops} : null;
    if(!live && !st.queue.length) this.anims.delete(key);
  },
  /** The scene drawn again for a play that changed: at once for a script's; for the AI's walks
   *  and idles, gathered up and drawn at most every second and a half (`frame`) - a town of
   *  wanderers would otherwise have it drawn again all the time. */
  redraw(p, key){
    // A live actor (an actor while the Scripts run) has its own mesh swapped, alone and at once
    // (18_cellpreview.js `previewSwapActor`); the scene is drawn again only if that cannot be.
    if(key && typeof previewSwapActor==='function' && App._liveRefs && App._liveRefs.has(key)){
      // A stretch of a group (openmw.animation's startKey / stopKey) on an actor drawn from its pool: set on its links.
      const st=this.anims.get(key), L=App._liveRefs.get(key);
      if(st && st.slots.some(q=>q && q.from!=null) && L && L.pool && this.setWindow(key, L)) return;

      const spec=this.animSpec(key);
      const pending=previewSwapActor(key, spec);
      const wish=L.wish;

      pending.then(ok=>{
        // Ignore results from an actor that was replaced or a newer swap request.
        if(App._liveRefs.get(key)!==L || L.wish!==wish) return;

        if(ok && p && p.by==='AI' && typeof WgAI==='object'){
          const m=this.modelOfKey(key);
          if(m) WgAI.markBuilt(m, p.group, p.speed);
        }

        // Only the current request can request a scene redraw.
        if(!ok && this.animSpec(key)===spec){
          if(p && p.by==='AI') this._dirtyAI=true;
          else this._dirtyScene=true;
        }
      }, ()=>{
        // A failed obsolete request must not redraw the scene either.
        if(App._liveRefs.get(key)!==L || L.wish!==wish) return;
        if(p && p.by==='AI') this._dirtyAI=true;
        else this._dirtyScene=true;
      });

      return;
    }
    /* Anything else shows a group only by the scene being drawn again - but only when what
       the objects play has changed (`animSig`): a mist that plays its idle2 again and again
       (MWScript `PlayGroup idle2 1`, every frame) drew the scene again three times a second,
       and each time put every walking actor back where it stood when the drawing began. */
    this._dirtyAnim=true;
  },
  /** What the objects not drawn live play, as the scene draws it: each one's groups and
   *  speeds, not when each began (a group begun again looks the same). */
  animSig(){
    const live=App._liveRefs, out=[];
    for(const k of this.anims.keys()){
      if(live && live.has(k)) continue;
      const sp=this.animSpec(k);
      if(sp) out.push(k+'='+sp.replace(/@[^,*]*/g, ''));
    }
    return out.sort().join('|');
  },
  /** Stop `group` (every group, when not given) on `key`, playing or queued. */
  stopAnim(key, group){
    const st=this.anims.get(key); if(!st) return;
    const is=p=>!group || p.group.toLowerCase()===String(group).toLowerCase();
    st.queue=st.queue.filter(p=>!is(p));
    for(const p of new Set(st.slots.filter(Boolean))) if(is(p)) this.endPlay(key, st, p);
  },
  /** What waits on `key` dropped (clearAnimationQueue). */
  clearQueue(key){ const st=this.anims.get(key); if(st){ st.queue=[]; if(!st.slots.some(Boolean)) this.anims.delete(key); } },
  /** Whether `group` (any, when not given) is playing on `key` now, on any bone group. */
  animPlaying(key, group){
    const st=this.anims.get(key);
    return !!st && st.slots.some(p=>p && (!group || p.group.toLowerCase()===String(group).toLowerCase()));
  },
  /** The four bone groups' groups on `key`, '' where the idle plays. */
  animSlots(key){ const st=this.anims.get(key); return [0, 1, 2, 3].map(i=>st && st.slots[i]? st.slots[i].group : ''); },
  /** The engine's request for what plays on `key` (viewcore anim.rs `parse_spec`): one slot
   *  when one play has the whole body, else four; null when only the idle plays. */
  animSpec(key){
    const st=this.anims.get(key); if(!st || !st.slots.some(Boolean)) return null;
    const one=p=>p? String(p.group).replace(/[\/\\?&=,@*]/g, '')+'@'+p.at+(p.speed!==1? '*'+p.speed : '') : '';
    const s=st.slots;
    return (s[0] && s.every(p=>p===s[0]))? one(s[0]) : s.map(one).join(',');
  },
  /** The plays whose time is up leave their bones, and the queue moves on. */
  animsFrame(){
    if(!this.anims.size) return;
    const now=performance.now();
    if(typeof WgAnimSound==='object') WgAnimSound.frame(this, now);
    for(const [k, st] of [...this.anims]) for(const p of new Set(st.slots.filter(Boolean))){
      if(p.ends!=null && now>=p.ends) this.endPlay(k, st, p);
      /* A play once whose length never came (the model not known when it began, or the
         engine not answering): ended after five seconds, rather than holding whatever waits
         on it - a wanderer waiting out its idle - for ever. */
      else if(p.ends==null && isFinite(p.loops) && now-p.t0>5000) this.endPlay(k, st, p);
    }
  },

  /* ---- what the scene shows ------------------------------------------------------------ */

  /** A cell's references with ZNAM (a save's disabled flag) start disabled, once each: GetDisabled says 1 and Enable
   *  shows them, as in Morrowind.exe. Not when Preview > Scene > "Hide ZNAM references" is off. */
  seedDisabled(rec){
    const play=typeof inPlayMode==='function' && inPlayMode();   // Play goes by the reference, not by the Preview's switch
    if(!rec || !rec.refs || (!play && typeof hideStartsDisabled==='function' && !hideStartsDisabled())) return;
    for(const r of rec.refs) if(r.startsDisabled && r.key && !this._seeded.has(r.key)){ this._seeded.add(r.key); this.disabled.add(r.key); }
  },
  /** The switch turned off: what only started disabled is shown again (a script's Disable stays). */
  unseedDisabled(){
    if(typeof inPlayMode==='function' && inPlayMode()) return;
    for(const k of this._seeded) this.disabled.delete(k);
    this._seeded.clear();
  },
  /** A cell as the scripts leave it (17_cell.js `live`): disabled references out, moved
   *  ones where the scripts put them, placed ones in the cell they were placed in. */
  overlay(rec){
    if(!this.on || !rec || !rec.refs) return rec;
    const touch=this.disabled.size || this.moved.size || this.placed.length || this.anims.size || this._cellNow.size || this._homeRef.size;
    if(!touch) return rec;
    // Play keeps the disabled in the cell, undrawn: their scripts run and `Enable` finds them (95_wg_play_spawn.js).
    const keep=typeof inPlayMode==='function' && inPlayMode();
    const refs=[];
    // A group a script plays: on the reference for the renderer (18_cellpreview.js `animModel`).
    const withAnim=(r)=>{ const sp=this.anims.size? this.animSpec(r.key) : null; return sp? Object.assign({}, r, {anim:sp}) : r; };
    const recKey=this.cellKeyOf(rec);
    for(const r0 of rec.refs){
      if(keep? this.deleted.has(r0.key) : this.disabled.has(r0.key)) continue;
      // Play: a reference in another cell now is drawn there, not here (`cellNow`).
      if(keep && r0.key && this.cellNow(r0.key, recKey, r0.id)!==recKey){ if(!this._homeRef.has(r0.key)) this._homeRef.set(r0.key, {ref:r0, home:recKey}); continue; }
      const r=withAnim(r0);
      const m=this.moved.get(r.key);
      if(!m){ refs.push(r); continue; }
      const n=Object.assign({}, r, {home:r0});   // where the load order has it
      if(m.pos) n.pos=m.pos.slice(); if(m.rot) n.rot=m.rot.slice(); if(m.scale!=null) n.scale=m.scale;
      refs.push(n);
    }
    const isInt=rec.kind==='int';
    for(const p of this.placed){
      if(keep? this.deleted.has(p.key) : this.disabled.has(p.key)) continue;
      // An exterior's placed objects go in the cell they stand in.
      const m=this.moved.get(p.key), at=(m && m.pos) || p.pos;
      if(!isInt){ const gx=Math.floor(at[0]/8192), gy=Math.floor(at[1]/8192); if(p.cell || gx!==rec.gx || gy!==rec.gy) continue; }
      else if(p.cell!==String(rec.name||'').toLowerCase()) continue;
      refs.push(withAnim(m? Object.assign({}, p, m.pos? {pos:m.pos.slice()} : {}, m.rot? {rot:m.rot.slice()} : {}, m.scale!=null? {scale:m.scale} : {}) : p));
    }
    // Play: the load order's references that are in this cell now, from the cells that list them (a script's Position or
    // PositionCell, an NPC or creature walked over the border), with their state: the same key, so the same actor.
    if(keep && this._homeRef.size){
      const have=new Set(refs.map(r=>r.key));
      for(const [k, h] of this._homeRef){
        if(h.home===recKey || have.has(k) || this.deleted.has(k) || this.cellNow(k, h.home, h.ref.id)!==recKey) continue;
        const m=this.moved.get(k), n=Object.assign({}, h.ref, {home:h.ref});
        if(m){ if(m.pos) n.pos=m.pos.slice(); if(m.rot) n.rot=m.rot.slice(); if(m.scale!=null) n.scale=m.scale; }
        refs.push(withAnim(n)); have.add(k);
      }
    }
    return Object.assign({}, rec, {refs});
  },
  /** The scene drawn again, at most a few times a second, when the scripts changed it. */
  /* What the scripts changed that is not moved in place - an object turned off or placed, an
     animation on something not drawn live - used to ask for the preview again here, every
     350 ms at most (and every 1.5 s while the AI walked). The scene key does not change while
     they run, so that never built the scene again: it scattered the grass of every loaded cell
     anew and changed nothing else - on a big load order, a stall several times a second while
     the actors walked (Static 2026-11-23: "while moving ... performance tanks"). It asks for
     nothing now; those changes are drawn when the scene is next built (closing the Scripts
     builds it again when there are any, `reset`). Actors are moved and swapped in place. */
  flushScene(){
    const now=performance.now();
    if(now-this._lastRebuild<350) return;
    this._dirtyScene=false; this._dirtyAI=false; this._lastRebuild=now;
    this._animSigDrawn=this.animSig();
    /* A static or activator a script moved for the first time is built again, once, to be drawn live
       (`liveWanted`). The scene key does not change, so its cached key is cleared (not the scene: the
       one on screen stays, with its origin and references, until the new one replaces it). */
    if(this._needLive){
      this._needLive=false;
      if(typeof schedulePreview==='function'){ if(App._scene) App._scene.key=null; schedulePreview(); }
    }
  },
  fade(to, secs){
    let el=$('#wgScrFade');
    if(!el && to<=0) return;
    if(!el){ el=document.createElement('div'); el.id='wgScrFade';
      el.style.cssText='position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5;transition:opacity 0s linear';
      ($('#vpwrap')||document.body).appendChild(el); }
    el.style.transition='opacity '+Math.max(0, secs)+'s linear';
    el.style.opacity=String(Math.max(0, Math.min(1, to)));
  },

  /* ---- sound ----------------------------------------------------------------------------- */

  async rec(id){
    try{ const rows=await Engine.call('sound_records',{ids:[id]}); return Array.isArray(rows) && rows[0]? rows[0] : null; }catch(_){ return null; }
  },
  /** PlaySound(3D): the record's file, at the object when it has one (heard from where the
   *  camera is), and remembered as playing until it ends (GetSoundPlaying). `flat`: past the master and effects sliders,
   *  as the game plays a sound it gives the full byte 250 (an armor hit, 92_wg_combat.js `armorHitVolume`). */
  async sound(id, vol, at, pitch, flat){
    const k=(at && at.key || 'player')+'|'+id.toLowerCase();
    this.playing.set(k, performance.now()+1000);   // until its length is known
    if(typeof WgSound!=='object' || !WgSound.place.on) return;
    const d=await this.rec(id); if(!d){ this.playing.delete(k); return; }
    this.playAt(d, Math.max(0, Math.min(1, vol)), at && !at.player? at : null, k, pitch, flat);
  },
  /** Say: the voice file at the speaker; SayDone is false until it ends. */
  async voice(path, at){
    const k=(at && at.key || 'player')+'|#say';
    this.playing.set(k, performance.now()+3000);
    if(typeof WgSound!=='object' || !WgSound.place.on) return;
    // Options' Voice slider (95_wg_play_options.js `voiceVolume`) scales every spoken line.
    const vol=typeof WgPlayOptions==='object' && WgPlayOptions.voiceVolume? WgPlayOptions.voiceVolume()/100 : 1;
    this.playAt({file:path, gain:1, own:true}, vol, at && !at.player? at : null, k);
  },
  /** The ranges a file under `Vo\` gets, whatever its record says (0x48c2b0; cs-ghidra/archive/r113_combat_magic_sound_animation.md 2):
   *  fAudioVoiceDefaultMin/MaxDistance x fAudioMin/MaxDistanceMult, 10 x 20 = 200 and 60 x 50 = 3000 units with the masters'. */
  voiceRange(){
    const F=typeof WgPlayFight==='object' && WgPlayFight.gmst? WgPlayFight : null;
    const g=(k, d)=>{ const v=F? +F.gmst(k, d) : d; return isFinite(v) && v>0? v : d; };
    return {min:g('fAudioVoiceDefaultMinDistance', 10)*g('fAudioMinDistanceMult', 20), max:g('fAudioVoiceDefaultMaxDistance', 60)*g('fAudioMaxDistanceMult', 50)};
  },
  /** Whether a sound's file is a voice's (`vo\` in its path, any case: 0x48c2b0). */
  isVoiceFile(file){ return /(^|[\\/])vo[\\/]/i.test(String(file||'')); },
  /** StopSound's other half: every one-shot sound and voice playing on `t` (`playAt`'s), stopped, so GetSoundPlaying
   *  and SayDone see them ended. Its loops are `loopStop`'s. */
  oneShotsStop(t, only){
    const pre=(t.player? 'player' : t.key)+'|', hit=k=> only? k===pre+only : k.startsWith(pre);
    for(const k of [...this.playing.keys()]) if(hit(k)) this.playing.delete(k);
    const src=this._oneShots;
    if(src) for(const [k, list] of src) if(hit(k)){ for(const x of list){ try{ x.stop(); }catch(_){ } } src.delete(k); }
  },
  /** `mult`: what is multiplied into the record's volume byte before the game's curve (a script's volume, a slider of its own;
   *  63_wg_sound.js `level`, cs-ghidra/archive/r113_combat_magic_sound_animation.md 1). */
  async playAt(d, mult, at, k, pitch, flat){
    const S=WgSound, rate=pitch>0? pitch : 1;
    try{
      const ac=S.audio(); S.placeGraph(ac);
      const buf=await S.playable(d);
      this.playing.set(k, performance.now()+buf.duration*1000/rate);
      if(!S.place.fx) return;
      // The same sound started again on the same thing while it still plays is restarted from 0, not layered, and at the
      // raw byte: the record's own volume is left out (0x48bd40; cs-ghidra/archive/r113_combat_magic_sound_animation.md 2). On
      // another thing a copy plays.
      const same=d.file? String(k).split('|')[0]+'|'+String(d.file).toLowerCase() : '', live=(this._listed=this._listed||new Map()), was=same? live.get(same) : null;
      if(was){
        live.delete(same); try{ was.onended=null; was.stop(); }catch(_){ }
        for(const [kk, l] of this._oneShots||[]){ const i=l.indexOf(was); if(i>=0){ l.splice(i, 1); if(!l.length) this._oneShots.delete(kk); } }
      }
      const how=flat? 'flat' : d.own? 'own' : 'fx', rec=was? Object.assign({}, d, {volume:255}) : d;
      const src=ac.createBufferSource(), g=ac.createGain();
      src.buffer=buf; g.gain.value=S.level? S.level(rec, mult, how) : Math.min(1, (d.gain==null? 1 : d.gain)*mult);
      if(rate!==1 && src.playbackRate) src.playbackRate.value=rate;
      let out=g;
      if(at && ac.createPanner){
        const pan=ac.createPanner(), o=(App._scene && App._scene.origin)||[0,0], p=this.posOf(at);
        // A file under `Vo\` takes the voice ranges, not its record's (r113 §2).
        const rg=this.isVoiceFile(d.file)? this.voiceRange() : {min:d.min||100, max:d.max||2000};
        pan.panningModel='HRTF'; pan.distanceModel='inverse'; pan.refDistance=Math.max(1, rg.min); pan.maxDistance=Math.max(pan.refDistance+1, rg.max);
        try{ pan.positionX.value=p[0]-o[0]; pan.positionY.value=p[1]-o[1]; pan.positionZ.value=p[2]; }catch(_){ }
        g.connect(pan); out=pan;
      }
      // A voice and a footstep have their own volumes in Options, beside Effects and not under it (`own`; 0x528f80, 0x46f4e0).
      // `flat`: straight out, under neither slider (`sound`).
      src.connect(g); out.connect(flat && ac.destination || d.own && S.place.master || S.place.fx); src.start();
      // Kept until it ends, for StopSound (`oneShotsStop`).
      const all=(this._oneShots=this._oneShots||new Map());
      if(!all.has(k)) all.set(k, []);
      all.get(k).push(src);
      if(same) live.set(same, src);
      src.onended=()=>{ if(live.get(same)===src) live.delete(same); const l=all.get(k); if(l){ const i=l.indexOf(src); if(i>=0) l.splice(i, 1); if(!l.length) all.delete(k); } };
    }catch(_){ this.playing.delete(k); }
  },
  soundOn(t, id){
    const k=(t.player? 'player' : t.key)+'|'+id.toLowerCase();
    if(this.loops.has(k)) return true;
    const until=this.playing.get(k);
    if(until==null) return false;
    if(until<performance.now()){ this.playing.delete(k); return false; }
    return true;
  },
  /** StreamMusic: the file, through the Preview's music volume, in place of what plays. */
  async music(path){
    if(typeof WgSound!=='object' || !WgSound.place.on || WgSound.place.musicOn===false) return;
    const S=WgSound, P=S.place, ctx=S.audio();
    S.placeGraph(ctx);
    S.musicStop();
    const p=String(path).replace(/\\/g,'/'), file=/^music\//i.test(p)? p : 'Music/'+p;
    const m=P.music={src:null, file, asked:true};
    try{
      const buf=await S.buffer({path:file, cache:null, info:null});
      if(P.music!==m) return;
      const src=ctx.createBufferSource(); src.buffer=buf; src.connect(P.mus); src.start(); m.src=src;
      src.onended=()=>{ if(P.music===m) P.music=null; };
    }catch(err){ this.say('', 'warn', 'StreamMusic '+path+' did not play: '+String(err && err.message || err)); }
  },
  /** PlayLoopSound3D on an object: one loop a key and sound, at the object. The game starts it only while the player is
   *  closer than 2048 units to the object, asked again on every call (cs-ghidra/archive/r43_script.md 2: a script calling it each frame
   *  starts it once the player walks within range); once playing it plays on at any distance. */
  async loop(t, id, vol, ctx, pitch){
    if(!t) return;
    const k=(t.player? 'player' : t.key)+'|'+id.toLowerCase();
    if(this.loops.has(k)) return;
    const far=this.dist({player:true}, t);
    if(!(far<2048)){ this.once(ctx.run.script, 'loopfar|'+k, 'do', 'PlayLoopSound3D '+id+': the player is '+Math.round(far)+' units away; the game starts it within 2048 (each call asks again)'); return; }
    if(typeof WgSound!=='object' || !WgSound.place.on) return;
    this.loops.set(k, {t, pending:true});
    this.say(ctx.run.script, 'do', 'PlayLoopSound3D '+id);
    const d=await this.rec(id); const v=this.loops.get(k);
    if(!d || !v){ this.loops.delete(k); return; }
    try{
      const S=WgSound, ac=S.audio(); S.placeGraph(ac);
      const buf=await S.playable(d);
      if(this.loops.get(k)!==v) return;
      const src=ac.createBufferSource(), g=ac.createGain(), pan=ac.createPanner();
      pan.panningModel='HRTF'; pan.distanceModel='inverse'; pan.refDistance=Math.max(1, d.min||100); pan.maxDistance=Math.max(pan.refDistance+1, d.max||2000); pan.rolloffFactor=1;
      src.buffer=buf; src.loop=true; g.gain.value=S.level? S.level(d, vol, 'fx') : Math.min(1, (d.gain==null? 1 : d.gain)*vol);
      if(pitch>0 && pitch!==1 && src.playbackRate) src.playbackRate.value=pitch;
      src.connect(g).connect(pan).connect(S.place.fx); src.start();
      Object.assign(v, {src, g, pan, pending:false, max:d.max||2000, d, vol});
    }catch(_){ this.loops.delete(k); }
  },
  loopStop(k){
    const v=this.loops.get(k); if(!v) return;
    this.loops.delete(k);
    try{ if(v.src) v.src.stop(); }catch(_){}
  },
  loopsFrame(){
    const o=(App._scene && App._scene.origin)||[0,0], on=this.scriptCells();
    for(const [k, v] of this.loops){
      if(!v.pan) continue;
      if(this.disabled.has(v.t.key)){ this.loopStop(k); continue; }
      // A reference whose cell was left: its script has stopped and would never stop the sound (the game stops
      // it as the cell leaves the 3x3, cached or not: 0x483410; the script starts it again on return).
      if(on && v.t.key && v.t.key!=='player'){ const it=this.inst.get(v.t.key); if(it && !on.has(this.cellNow(it.key, it.cell, it.id))){ this.loopStop(k); continue; } }
      const p=this.posOf(v.t);
      try{ v.pan.positionX.value=p[0]-o[0]; v.pan.positionY.value=p[1]-o[1]; v.pan.positionZ.value=p[2]; }catch(_){ }
    }
  },

  /* ---- the run ----------------------------------------------------------------------------- */

  say(script, kind, text){
    // The same line again straight after (a script doing one thing every frame): counted, not repeated.
    const last=this.log[this.log.length-1];
    if(last && last.script===(script||'') && last.kind===kind && last.text===text){ last.n=(last.n||1)+1; last.t=Date.now(); this.drawLog(); return; }
    this.log.push({t:Date.now(), script:script||'', kind, text});
    if(this.log.length>400) this.log.splice(0, this.log.length-400);
    this.drawLog();
  },
  unknown(script, fn){
    const k=script+'|'+fn;
    if(this._logged.has(k)) return;
    this._logged.add(k);
    this.say(script, 'skip', fn+' is not run in the preview');
  },
  start(id){
    const k=String(id).toLowerCase();
    if(this.globalRun.has(k)) return;
    this.globalRun.set(k, {script:k, locals:this._kept.get(k)||null, key:'global:'+k});
    if(!this.parsed.has(k)) this.fetch([k]);
  },
  async fetch(names){
    const want=names.filter(n=>!this.parsed.has(n));
    if(!want.length) return;
    for(const n of want) this.parsed.set(n, {error:'loading', locals:[], body:[]});
    let got={};
    // WGTB (`script_texts`): `scripts` [name, id, text] - back into {name: {id, text}}.
    try{ for(const [k,id,text] of unpackTables(await Engine.bytes('script_texts',{names:want})).scripts||[]) got[k]={id, text}; }catch(_){ }
    for(const n of want) this.learn(n, got && got[n]);
  },
  learn(k, s){
    if(!s){ this.parsed.set(k, {error:'not in the load order', locals:[], body:[]}); this.say(k, 'warn', 'the script '+k+' is not in the load order'); return; }
    this._ownV++;   // the locals each script declares (`localOwner`)
    try{ const p=this.parse(s.text); p.id=s.id; p.hides=/\b(disable|setdelete)\b/i.test(s.text); this.parsed.set(k, p); }
    catch(e){ this.parsed.set(k, {error:String(e && e.message || e), locals:[], body:[]}); this.say(k, 'error', 'did not parse: '+String(e && e.message || e)); }
  },
  /** The load order's globals at their start values, when none are known yet (the
   *  Dialogue window's In game tab checks conditions on them, the scripts not running). */
  /** A save's game: its globals, its journal and what the player carries, into the game
   *  state (the scripts, OpenMW Lua's quests and the dialogue rehearsal read them). Answers
   *  what the save holds (`dialogue_state_from_save`), null when none was read. */
  /** The player's bounty-suspended byte (+0x668) from a Morrowind save's player flag word: bit 0x400 (`MACP::save` 0x566944 writes it
   *  when the byte is not 0, `MACP::load` 0x56754d sets it when the bit is; cs-ghidra/archive/r48_crimes.md 8). */
  suspendedOf(flags){ return ((flags|0)&0x400)!==0; },
  async fromSave(path){
    let p=path;   // Play's start form picks once and passes the path
    if(!p){ try{ p=await Engine.pick('open',{filters:[{name:'Saves (OpenMW, Morrowind)', extensions:['omwsave','ess']}]}); }catch(_){ return null; } }
    if(!p) return null;
    let g;
    try{ g=this.readSave(unpackTables(await Engine.bytes('dialogue_state_from_save',{path:String(p)}))); }
    catch(e){ toast(String(e.message||e),'err',6000); return null; }
    const S=this.state;
    if(+g.level>0) S.pcLevel=+g.level|0;   // GetLevel on the player
    if(g.bounty!=null) S.pcBounty=Math.max(0, +g.bounty|0);   // GetPCCrimeLevel, the guards' confront and the arrest
    if(g.pcFlags!=null) S.pcBountySuspended=this.suspendedOf(g.pcFlags);   // the player's byte +0x668 (cs-ghidra/archive/r48_crimes.md 8)
    for(const x of g.globals||[]) S.globals.set(x.name.toLowerCase(), {name:x.name, kind:x.kind, v:x.value});
    S.journal.clear();
    for(const [q, i] of g.journal||[]) S.journal.set(String(q).toLowerCase(), i);
    const A=this.actorOf({player:true});
    if(A && g.inventory){ A.items.clear(); for(const [id, n] of g.inventory) A.items.set(String(id).toLowerCase(), n); }
    if(A && g.equipped && g.equipped.length) this.wear(A, g.equipped);
    this.drawState(); this.drawPlayer && this.drawPlayer();
    this.say('', 'do', 'from '+(g.name||'a save')+': '+(g.globals||[]).length+' globals, '+(g.journal||[]).length+' quests, '+(g.inventory||[]).length+' kinds of item'+
      (g.equipped && g.equipped.length? ', '+g.equipped.length+' equipped' : '')+(g.bounty? ', a bounty of '+g.bounty : ''));
    return g;
  },
  /** What a save says an actor has equipped (a Morrowind save's `WIDX` list, `equipped`): the ids in `A.equipped`; of them, the
   *  weapon the scene's weapon table knows goes in hand and an arrow or bolt in the quiver (`fight.gear`, 92_wg_combat.js; weapon
   *  types 12 and 13 are ammunition). An id the table does not know stays in `A.equipped` only. */
  wear(A, ids){
    if(!A) return A;
    A.equipped=new Set((ids||[]).map(x=>String(x).toLowerCase()));
    if(!A.fight) return A;
    const W=this.weapons||new Map(), known=[...A.equipped].filter(k=>W.has(k)), ammo=k=>{ const x=W.get(k); return x && (x.kind===12 || x.kind===13); };
    const hand=known.find(k=>!ammo(k)), quiver=known.find(ammo);
    if(hand || quiver){
      const gr=A.fight.gear||{weapon:'', ar:0, shield:false, ammo:'', ammoCount:0};
      if(hand) gr.weapon=hand;
      if(quiver){ gr.ammo=quiver; gr.ammoCount=(A.items && A.items.get(quiver))|0; }
      A.fight.gear=gr;
    }
    return A;
  },
  async loadGlobals(){
    if(this.state.globals.size) return;
    let got;
    try{ got=this.readScene(unpackTables(await Engine.bytes('scene_scripts',{ids:[]}))); }catch(_){ return; }
    for(const g of (got && got.globals)||[]){ const k=g.name.toLowerCase(); if(!this.state.globals.has(k)) this.state.globals.set(k, {name:g.name, kind:g.kind, v:g.value}); }
  },
  /** An ability added or removed at run time (AddSpell / RemoveSpell; only abilities, SPEL type 1, are in
   *  `abilityConsts`): its Burden less Feather, change to Strength and Resist Magicka join or leave the actor's sums, each ability
   *  once (one its record already has is not added again, one it does not have is not taken away).
   *  Spells in force (a Cast) are `castSpell`'s. */
  abilityChange(A, k, on){
    const c=this.abilityConsts.get(k); if(!c || !A || !A.move || !A.abil || A.abil.has(k)===on) return;
    if(on) A.abil.add(k); else A.abil.delete(k);
    const sg=on? 1 : -1;
    A.move.burdenMod=(A.move.burdenMod||0)+sg*((c[0]|0)-(c[1]|0)); A.move.strengthMod=(A.move.strengthMod||0)+sg*(c[2]|0);
    A.move.resistMagicka=(A.move.resistMagicka||0)+sg*(c[3]|0);
  },
  /** A Cast or an ExplodeSpell's spell from `caster` (the script's own reference) at `target` (cs-ghidra/archive/r27.md 5, cs-ghidra/archive/r30.md 1, 2, 4):
   *  its Burden, Feather and Strength Fortify and Drain effects join the sums (the same `move.burdenMod` /
   *  `strengthMod` as an ability) of whoever they land on, for the spell's duration in seconds of the Preview's clock
   *  (`spellsFrame` counts it down and takes them off). Where each lands, by the effect's range: Self on the caster,
   *  Touch on the named target, Target on the named target too (the game launches a projectile that may miss; that is
   *  not modeled). ExplodeSpell's target is the caster, so all of it is on the caster. The cast is free and always
   *  succeeds (no magicka, no animation). Magnitude: an integer in [low, high] rolled once per effect per cast
   *  (all four effects are AppliedOnce in the game), the unpatched game's way (the top value almost never; cs-ghidra/archive/r33.md),
   *  by `this.rng` so a test can fix it. Stacking is by (spell,
   *  caster): the same spell from the same caster replaces the old one on that actor (duration restarts, magnitude
   *  rolled again); another caster's adds a second instance. The game's NonRecastable effect flag (the old instance
   *  stays) is not modeled: none of these four effects has it (cs-ghidra/archive/r30.md 2) and the MGEF flags are not sent. Resist
   *  rolls (cs-ghidra/archive/r31.md): Burden and Drain Strength are resisted by the target's Resist Magicka less Weakness to Magicka (`move.resistMagicka`,
   *  capped at 100; a weakness makes it stronger): what lands is the magnitude x (1 - resist / 100), and at 100 nothing lands
   *  ("resisted"). Feather and Fortify Strength are never resisted. The game's Willpower and Luck saving throw adds under
   *  one point to the resist for these effects (they have a magnitude), so it is left out. Area (cs-ghidra/archive/r30.md 3): a Touch or Target
   *  effect with an area also lands on every other living actor whose mid-body is strictly within area x 22.1 units (3D) of
   *  the one it hit, the caster never among them (`areaActors`; r69); each rolls its own magnitude. Self effects have none. A
   *  duration under 1 second lasts nothing and is not applied. `phase` splits a Cast that launches a bolt
   *  (`launchBolt`): 'now' is what the cast itself lands (Self and Touch, at the release), 'bolt' what the bolt
   *  lands when it hits (the Target-range effects, on whoever it hit); left out, all of it at once. `cast` is the
   *  cast's number: the two phases of one cast on the same actor are one spell in force (they add to its entry),
   *  not a recast that replaces it. Returns the log text ('' for a phase with no effect of its own). */
  castSpell(caster, target, k, phase, cast){
    const sp=this.spellEffects.get(k);
    if(!sp || !sp.list.length) return phase? '' : 'its effects are not worked out';
    const list=phase? sp.list.filter(e=>phase==='bolt'? e[4]===2 : e[4]!==2) : sp.list;
    if(phase && !list.length) return '';
    // `target.point`: a bolt's contact with no actor (a wall, the land): only its area lands, around that point.
    const pt=!!(target && target.point);
    if(pt && !list.some(e=>e[4]>0 && e[5]>0)) return '';
    const ck=caster.player? 'player' : caster.key, fk=k+'|'+ck, ta=pt? null : this.actorOf(target);
    const mine=new Map();   // recipient actor -> its effects' parts
    let any=false, lost=false;
    for(const [e, low, high, dur, range, area] of list){
      if(dur<1 || (e!==7 && e!==8 && e!==79 && e!==17)) continue;
      any=true;
      const A=range===0? this.actorOf(caster) : ta;
      if(pt && !(range>0 && area>0)) continue;
      if(!pt && (!A || !A.move)){ lost=true; continue; }
      // The unpatched game's roll (cs-ghidra/archive/r33.md): rand() in 0..32767, min + trunc(rand / 32767 x (max - min)), so the top
      // value needs the one top draw in 32768 (the Morrowind Code Patch's fix 20 adds 1 to the span).
      // With fix 20 switched on, every value from low to high is equally likely. Each actor it reaches has its own entry,
      // so its own roll (cs-ghidra/magic.md 3.4, r39_spells 3).
      const span=Math.max(low, high)-low, fix20=this.patched(20);
      const roll=()=>{ const draw=Math.min(32767, Math.floor(this.rng()*32768)); return fix20? low+Math.trunc(draw/32768*(span+1)) : low+Math.trunc(draw/32767*span); };
      const onto=(pt? [] : [A]).concat(range>0 && area>0? this.areaActors(range===2 && !target.point? Object.assign({}, target, {point:this.midBody(target)}) : target, area, caster) : []);
      const me=this.actorOf(caster), WC=typeof WgCombat==='object' && WgCombat.absorbs? WgCombat : null;
      for(const B of onto){
        // Another actor's Spell Absorption takes it first (Reflect is not asked for a script's Cast; cs-ghidra/magic.md 4.1).
        if(WC && B!==me && WC.absorbs(this, B, k)){
          let r=mine.get(B); if(!r){ r={b:0, st:0, left:0, parts:[]}; mine.set(B, r); }
          r.parts.push(({7:'Burden', 8:'Feather', 79:'Fortify Strength', 17:'Drain Strength'})[e]+' absorbed'); continue;
        }
        const m=roll();
        let r=mine.get(B); if(!r){ r={b:0, st:0, left:0, parts:[]}; mine.set(B, r); }
        // Burden and Drain Strength: resisted by Resist Magicka (cs-ghidra/archive/r31.md); Feather and Fortify: never.
        // A script's SetResistMagicka / ModResistMagicka count as well (the same slot, `famSet`).
        const res=(e===7 || e===17)? Math.min((B.move.resistMagicka||0)+((B._ss && +B._ss[2])||0), 100) : 0;
        const v=m*(1-res/100), say=(Math.round(v*10)/10)+(res? ' ('+m+', '+res+'% resisted)' : '');
        if(v<=0){ r.parts.push((e===7? 'Burden' : 'Drain Strength')+' resisted'); continue; }
        r.left=Math.max(r.left, dur);
        if(e===7 || e===17) r.harm=true;
        if(e===7){ r.b+=v; r.parts.push('Burden '+say); } else if(e===8){ r.b-=v; r.parts.push('Feather '+say); }
        else if(e===79){ r.st+=v; r.parts.push('Fortify Strength '+say); } else { r.st-=v; r.parts.push('Drain Strength '+say); }
      }
    }
    if(!mine.size && pt) return any? 'no one within its area' : '';
    if(!mine.size) return any? 'its Burden, Feather and Strength effects have nothing to land on' : 'its Burden, Feather and Strength effects last no time; other effects are not worked out';
    const out=[];
    // A harmful effect that lands (Burden, Drain Strength) is a hit through the hostility gate, as a fight's spell is
    // (0x516d90, cs-ghidra/archive/r40_combat.md 4.3): the player's `player->Cast` included, with its friendly-fire count and OnPCHitMe.
    const by=caster && this.actorOf(caster, true);
    for(const [A, r] of mine) if(r.left && r.harm && by && A!==by && !A.dead) this.struck(A, by, true);
    const WC=typeof WgCombat==='object'? WgCombat : null;
    for(const [A, r] of mine){
      A.fx=A.fx||new Map();
      let was=A.fx.get(fk);
      // A recast ends the earlier copy even when all of it is resisted (cs-ghidra/archive/r58_open.md 4).
      const again=was && !(cast!=null && was.cast===cast);
      if(WC && WC.recast && by) WC.recast(this, by, A, k, cast, 0);
      if(again){
        if(A.fx.get(fk)===was){ A.move.burdenMod-=was.b; A.move.strengthMod-=was.st; A.fx.delete(fk); }
      }
      was=A.fx.get(fk);
      if(!r.left){ out.push((mine.size>1? (A.id||'?')+': ' : '')+r.parts.join(', ')); continue; }
      if(was){
        // The same cast's other phase (its bolt landing where its Touch did): one spell in force, both parts of it.
        was.b+=r.b; was.st+=r.st; was.left=Math.max(was.left, r.left); was.dur=Math.max(was.dur, r.left);
        A.move.burdenMod=(A.move.burdenMod||0)+r.b; A.move.strengthMod=(A.move.strengthMod||0)+r.st;
        out.push((mine.size>1? (A.id||'?')+': ' : '')+r.parts.join(', ')+' for '+r.left+' s');
        continue;
      }
      A.fx.set(fk, {left:r.left, dur:r.left, b:r.b, st:r.st, cast});
      A.move.burdenMod=(A.move.burdenMod||0)+r.b; A.move.strengthMod=(A.move.strengthMod||0)+r.st;
      out.push((mine.size>1? (A.id||'?')+': ' : '')+r.parts.join(', ')+' for '+r.left+' s'+(again? ', restarted' : ''));
    }
    return out.join('; ')+(lost? '; an effect on a reference that is no actor is lost' : '')+(sp.others>0 && phase!=='bolt'? '; its other effects are not worked out' : '');
  },
  /** The other actors a Touch or Target effect's area reaches (cs-ghidra/archive/r30.md 3): the living ones (the player and the
   *  scene's NPCs and creatures that are not disabled, also those a script placed) within `area` x 22.1 units, 3D, of `hit` (whoever the
   *  effect landed on), not `hit` itself and never the caster. The game measures from the impact point to each actor's
   *  mid-body (its position plus half its own height, `bodyHeight`) and takes it only strictly inside: distance < radius,
   *  one on the edge is missed (cs-ghidra/archive/r69_open_rows.md, cs-ghidra/archive/r72_guesses_and_rows.md 2, H). Only actors with a body
   *  (`move`), and (unpatched) only NPCs and creatures that can act; the player counts even when knocked down (r69). */
  /** An actor's own height (mobile +0x2c, `setupCollision` 0x52b9d0; cs-ghidra/archive/r105_blight_heights_placeatme.md 2): 133 for the
   *  player and every NPC, a creature's its box's height (`modelHeight`), else its bounding radius. Neither the race's height
   *  nor the reference's scale goes in. TODO(r105 guess): the box is the drawn model's, where the game takes the mesh's
   *  "Bounding Box" node when it has one (0x4eefc0). */
  BODY_HEIGHT:133,
  bodyHeight(t){
    if(!t || t.player || t.key==='player') return this.BODY_HEIGHT;
    const r=this.refOf(t), d=this.actorDefs.get(String(t.id||(r && r.id)||'').toLowerCase());
    if(d && d.tag==='NPC_') return this.BODY_HEIGHT;
    return this.modelHeight(t);
  },
  /** A creature's own height, unscaled: its drawn model's box (z1 - z0), else `BOLT_BODY`'s 128 for one not drawn yet. The game
   *  reads its model's box, a box with no height giving the bounding radius (r74 3.1); the undrawn fallback is M (TODO.md "Line of sight"). */
  modelHeight(t){
    const L=typeof App==='object' && App._liveRefs && t.key? App._liveRefs.get(t.key) : null;
    const pk=L? null : ((App.R && App.R.pickables)||[]).find(o=>o.refKey===t.key), v=(L && L.vis) || (pk && pk.visAabb), h=v? v.z1-v.z0 : 0;
    return h>0 && isFinite(h)? h : (this.BOLT_BODY && this.BOLT_BODY.h) || 128;
  },
  /** A creature's own body box, half-widths [across (x), along (y)], centred on it and unscaled (the caller scales it by the
   *  reference's scale): half its model's box in x and y, else its bounding radius each way (cs-ghidra/archive/r89_play_guesses.md
   *  1, H). Null for the player and an NPC (they share `WgWalk.BOX`) and for a creature not drawn yet. TODO(r89 1, r105 guess):
   *  the box is the drawn model's, where the game takes the mesh's "Bounding Box" node when it has one, and the bounding radius
   *  is the box's half diagonal. */
  bodyBox(t){
    if(!t || t.player || t.key==='player') return null;
    const r=this.refOf(t), d=this.actorDefs.get(String(t.id||(r && r.id)||'').toLowerCase());
    if(!d || d.tag==='NPC_') return null;
    // The model's own box (`vis`, before the reference's place and turn), as a drawn actor keeps it.
    const L=typeof App==='object' && App._liveRefs && t.key? App._liveRefs.get(t.key) : null, v=L && L.vis;
    if(!v) return null;
    const hx=(v.x1-v.x0)/2, hy=(v.y1-v.y0)/2;
    if(hx>0 && hy>0 && isFinite(hx) && isFinite(hy)) return [hx, hy];
    const rad=Math.hypot(hx||0, hy||0, ((v.z1-v.z0)||0)/2);
    return rad>0 && isFinite(rad)? [rad, rad] : null;
  },
  /** The middle of an actor's body: where a bolt or an arrow that hit it is taken to have hit. */
  midBody(t){ const p=this.posOf(t); return [p[0], p[1], p[2]+this.bodyHeight(t)/2]; },
  areaActors(hit, area, caster){
    const rad=area*22.1, at=hit && hit.point? hit.point.slice() : this.posOf(hit), out=[];
    const skip=new Set([hit && (hit.player? 'player' : hit.key), caster && (caster.player? 'player' : caster.key)]);
    // To the mid-body, strictly inside (cs-ghidra/archive/r69_open_rows.md): one exactly on the radius is not reached.
    const near=t=>{ const p=this.posOf(t), dx=p[0]-at[0], dy=p[1]-at[1]; return Math.hypot(dx, dy)<rad && Math.hypot(dx, dy, p[2]+this.bodyHeight(t)/2-at[2])<rad; };
    // The unpatched game's list (0x5702b0) takes only actors that can act (CanActorAct: fatigue at or above 0, not knocked
    // down or out); the Code Patch's fix 192 drops that test, so only the dead are left out (cs-ghidra/archive/r40_mcp_b.md).
    // The player is never put to that test: knocked down, out or under 0 fatigue, it still counts (cs-ghidra/archive/r69_open_rows.md).
    const acts=A=>A.key==='player' || this.patched(192) || !(A.out || +A.down>0 || +A.fp<0);
    const take=t=>{ const A=this.actorOf(t, true); if(A && A.move && !A.dead && acts(A) && !out.includes(A)) out.push(A); };
    if(!skip.has('player') && near({player:true})) take({player:true});
    const refs=[];
    for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r) refs.push(r);
    for(const r of refs.concat(this.placed)){
      if(!r.key || skip.has(r.key) || this.disabled.has(r.key)) continue;
      const id=String(r.id).toLowerCase(), d=this.actorDefs.get(id);
      if(!d || (d.tag!=='NPC_' && d.tag!=='CREA')) continue;
      const t=this.inst.get(r.key) || {key:r.key, id, ref:r};
      if(near(t)) take(t);
    }
    return out;
  },
  /* ---- the bolt of a Cast with a Target-range effect (cs-ghidra/archive/r30.md 1, TODO) ------------------------------- */

  /** What a Cast does with a Target-range effect (cs-ghidra/archive/r30.md 1): the game launches a projectile (`FUN_005165b0`) and the
   *  effect lands on whatever the bolt hits, not on the actor the script named. The Preview flies it: one bolt per
   *  Cast, made from the spell's first Target effect (`spellBolts`: its MGEF's colour and bolt static), a straight line
   *  (no gravity) at the named target's body centre (its position plus half its height) where it stood at the release,
   *  `bolt.speed` units a second: the average MGEF speed of all the spell's effects x 1000 (`fTargetSpellMaxSpeed`'s
   *  default; cs-ghidra/archive/r37.md 1, the unpatched game's SpellProjectile aim), on the Preview's clock (a pause stops it). It starts
   *  at an actor caster's chest, 0.7 of its height up and a body's half-width ahead along its facing; a caster that is no
   *  actor (an activator's Cast) launches it from its own origin, no offset (cs-ghidra/archive/r37.md 1). It hits the first living actor its
   *  path reaches (`BOLT_BODY`: a cylinder, an ordinary actor's; the caster never), a wall or an object (`wallAhead`), the
   *  ground, or nothing: the game has no range or lifetime, the Preview stops at `BOLT_RANGE`. Not modeled: the game's
   *  lead on a walking target beyond 512 units, and a player caster firing along the view. Returns the text for the
   *  log, or '' when there is nothing to fly. */
  launchBolt(caster, named, k, spec, script, cast){
    const from=this.posOf(caster).slice(), at=this.posOf(named).slice();
    if(caster.player || this.isActorRef(caster)){
      const yaw=this.rotOf(caster)[2]||0, ahead=this.BOLT_BODY.r/2;
      from[0]+=Math.sin(yaw)*ahead; from[1]+=Math.cos(yaw)*ahead; from[2]+=0.7*this.BOLT_BODY.h;
    }
    at[2]+=this.BOLT_BODY.h/2;
    const d=[at[0]-from[0], at[1]-from[1], at[2]-from[2]], len=Math.hypot(d[0], d[1], d[2]);
    // Aimed at the caster's own spot: straight up the way it faces would be a guess; it has nothing to fly at.
    if(len<1) return 'the target is where the caster is: no bolt flies';
    const speed=Math.max(1, spec.speed||1000);
    const skip=new Set([caster.player? 'player' : caster.key]);
    const b={k, spec, script, cast, caster, named, p:from, dir:d.map(x=>x/len), speed, travelled:0, from:from.slice(), cands:this.bodyCandidates(skip), trail:[from.slice()]};
    this.bolts.push(b);
    this.wallAhead(b);
    return 'a bolt is launched at '+(named.player? 'the player' : named.id)+' ('+Math.round(len)+' units away, '+speed+' units a second: about '+(Math.round(len/speed*10)/10)+' s)';
  },
  /** What a bolt cannot fly through: asked of the program once, at the launch (`scene_bolt_ray`, which casts the segment
   *  to the bolt's range against the collision shapes of the objects it crosses and, outside, the land: the way
   *  `nearby.castRay` does, without OpenMW Lua running). It answers after the bolt has set off: `b.wall` is
   *  `{dist, key}` (the object's key, null for the land) or null for nothing, and the bolt stops there (`boltsFrame`); one that
   *  was already past it ends at it at once. Actors are not asked (their cylinders are); the objects are the renderer's
   *  pickables (`R.pickables`) whose box the segment crosses, the nearest 64. A failed question is no wall. */
  async wallAhead(b){
    b.wall=null;
    try{
      const o=(App._scene && App._scene.origin)||[0,0], c=App._scene && App._scene.centre, exterior=!(c && c.kind==='int');
      const objects=this.wallCandidates(b, o);
      if(!objects.length && !exterior) return;
      const end=b.from.map((x,i)=>x+b.dir[i]*this.BOLT_RANGE);
      let got=await Engine.call('scene_bolt_ray', {args:JSON.stringify({a:b.from, b:end, origin:o, exterior, objects})});
      if(typeof got==='string') got=JSON.parse(got);
      if(got && got.hit && isFinite(got.dist)) b.wall={dist:Math.max(0, got.dist), key:got.key||null};
    }catch(_){ b.wall=null; }
  },
  /** The renderer's objects the bolt's segment crosses, as {key, model, m} (the shape's model and its 3x4 matrix), nearest
   *  first, at most 64: not the caster's own, not an actor (an actor's body is a cylinder, `boltsFrame`). */
  wallCandidates(b, o){
    const R=App.R, out=[], p0=[b.from[0]-o[0], b.from[1]-o[1], b.from[2]], d=b.dir;
    const keys=new Set([b.caster.player? 'player' : b.caster.key]);
    const actorKey=new Map();
    for(const c of b.cands) if(c.key) actorKey.set(c.key, true);
    for(const pk of (R && R.pickables)||[]){
      if(!pk.refKey || !pk.model || !pk.m || !pk.aabb || keys.has(pk.refKey) || actorKey.has(pk.refKey) || pk.refKey.startsWith('scr:bolt:')) continue;
      const bx=pk.aabb;
      // The slab test of the segment (p0, p0 + d x range) against the object's box, in the scene's frame.
      let t0=0, t1=this.BOLT_RANGE, ok=true;
      for(const [lo, hi, a, dd] of [[bx.x0, bx.x1, p0[0], d[0]], [bx.y0, bx.y1, p0[1], d[1]], [bx.z0, bx.z1, p0[2], d[2]]]){
        if(Math.abs(dd)<1e-9){ if(a<lo || a>hi){ ok=false; break; } continue; }
        let u0=(lo-a)/dd, u1=(hi-a)/dd; if(u0>u1){ const x=u0; u0=u1; u1=x; }
        t0=Math.max(t0, u0); t1=Math.min(t1, u1);
        if(t0>t1){ ok=false; break; }
      }
      if(ok) out.push({t:t0, key:pk.refKey, model:pk.model, m:Array.from(pk.m)});
    }
    out.sort((x, y)=>x.t-y.t);
    return out.slice(0, 64).map(({key, model, m})=>({key, model, m}));
  },
  BOLT_BODY:{r:30, h:128},   // an ordinary actor, as the bolt meets it: radius and height of its cylinder (an assumption: the Preview has no collision size per actor)
  BOLT_RANGE:32768,          // how far a bolt flies before the Preview drops it: four cells (the game has no limit, cs-ghidra/archive/r37.md 1: a bolt lives until it hits)
  /** The actors a bolt can meet, found once at its launch: the player and every NPC or creature of the scene (those a
   *  script placed too) but `skip`. Their positions are read as the bolt flies (`posOf`), so they can move out of the way. */
  bodyCandidates(skip){
    const out=[];
    if(!skip.has('player')) out.push({player:true});
    const refs=[];
    for(const c of (App._scene && App._scene.cells)||[]) for(const r of c.refs||[]) if(r) refs.push(r);
    for(const r of refs.concat(this.placed)){
      if(!r.key || skip.has(r.key)) continue;
      const id=String(r.id).toLowerCase(), d=this.actorDefs.get(id);
      if(!d || (d.tag!=='NPC_' && d.tag!=='CREA')) continue;
      out.push(this.inst.get(r.key) || {key:r.key, id, ref:r});
    }
    return out;
  },
  /** The bolts' flight, a frame of `dt` seconds: each moves on in steps of at most 8 units, and ends where it meets a
   *  living actor with a body (not disabled or dead), the ground, or its range. Then the bolts and the rings where they
   *  landed are drawn (`drawBolts`). */
  boltsFrame(dt){
    // The fights' arrows (92_wg_combat.js `arrowsFrame`) fly on the same clock.
    if(typeof WgCombat==='object') WgCombat.arrowsFrame(this, dt);
    if(!this.bolts.length && !this.bursts.length) return;
    const R=App.R, o=(App._scene && App._scene.origin)||[0,0], body=this.BOLT_BODY;
    for(const b of this.bolts.slice()){
      let left=b.speed*Math.max(0, dt), end=null;
      // The wall can be answered after the bolt has passed it: it ends there at once.
      const atWall=()=>{ if(!b.wall || b.travelled<b.wall.dist-1e-9) return false; b.travelled=b.wall.dist; b.p=b.from.map((x, i)=>x+b.dir[i]*b.wall.dist); return true; };
      if(atWall()) end={wall:b.wall};
      while(left>1e-9 && !end){
        const s=Math.min(8, left, this.BOLT_RANGE-b.travelled, b.wall? b.wall.dist-b.travelled : Infinity); left-=s;
        const was=b.p[2];
        b.p=[b.p[0]+b.dir[0]*s, b.p[1]+b.dir[1]*s, b.p[2]+b.dir[2]*s]; b.travelled+=s;
        // The water stops it there, and the spell goes off (0x574da0, cs-ghidra/archive/r58_open.md 16).
        if(this.meetsWater(was, b.p[2])){ end={ground:true, water:true}; break; }
        const gz=R && R.groundZ? R.groundZ(b.p[0]-o[0], b.p[1]-o[1]) : null;
        if(gz!=null && b.p[2]<gz){ end={ground:true}; break; }
        for(const t of b.cands){
          if(t.key && this.disabled.has(t.key)) continue;
          const A=this.actorOf(t, true); if(!A || !A.move || A.dead) continue;
          const q=this.posOf(t);
          if(Math.hypot(b.p[0]-q[0], b.p[1]-q[1])<=body.r && b.p[2]>=q[2] && b.p[2]<=q[2]+body.h){ end={hit:t}; break; }
        }
        if(!end && atWall()) end={wall:b.wall};
        if(!end && b.travelled>=this.BOLT_RANGE-1e-9) end={gone:true};
      }
      b.trail.push(b.p.slice()); if(b.trail.length>8) b.trail.shift();
      if(end) this.endBolt(b, end);
    }
    this.drawBolts(dt);
  },
  /** Whether a flight from height `a` to height `b` goes through the water's surface, from either side. */
  meetsWater(a, b){
    const R=typeof App==='object' && App.R, w=R && R.water;
    return !!(w && w.z>-Infinity) && ((a>=w.z && b<w.z) || (a<w.z && b>=w.z));
  },
  /** A bolt's end: on a hit, the Target-range effects land on whoever it hit (and its area, `castSpell`'s) and the actor
   *  flashes; on a wall, an object, the land or the ground, nothing lands directly but an effect with an area still reaches
   *  the actors around the contact point (cs-ghidra/archive/r37.md 1: every contact is the same impact); at the Preview's range, nothing.
   *  Said in the log either way, and a ring is drawn there. */
  endBolt(b, end){
    this.bolts.splice(this.bolts.indexOf(b), 1);
    this.boltMeshFree(b);
    this.bursts.push({p:b.p.slice(), rgb:b.spec.rgb, t:0});
    const named=b.named.player? 'the player' : b.named.id, sp=b.spec;
    if(end.hit){
      const hit=end.hit, A=this.actorOf(hit, true), who=hit.player? 'the player' : hit.id;
      this.inForceAdd(A, b.k, 2); this.standIn(A, b.k);
      this.flash(hit);
      const what=this.castSpell(b.caster, hit, b.k, 'bolt', b.cast);
      if(typeof WgCombat==='object') WgCombat.boltHit(this, b, hit);
      const same=(hit.player && b.named.player) || (hit.key && hit.key===b.named.key);
      this.say(b.script, 'do', 'Cast '+b.k+': the bolt hit '+who+(same? '' : ', not '+named+' it was aimed at')+' after '+Math.round(b.travelled)+' units ('+(what||'its Target effects are not worked out')+')');
    }else{
      const where=end.wall? 'hit '+(end.wall.key? 'an object ('+end.wall.key+')' : 'the land')+' after '+Math.round(b.travelled)+' units' : end.water? 'hit the water' : end.ground? 'hit the ground' : 'flew '+Math.round(b.travelled)+' units and was dropped (the game flies on until it hits)';
      const what=(end.wall || end.ground)? this.castSpell(b.caster, {point:b.p.slice()}, b.k, 'bolt', b.cast) : '';
      // A fight's bolt: its health, magicka and fatigue effects' area around the point too (92_wg_combat.js `boltMiss`).
      if(typeof WgCombat==='object' && WgCombat.boltMiss) WgCombat.boltMiss(this, b, end);
      this.say(b.script, 'do', 'Cast '+b.k+': the bolt '+where+' without hitting '+(end.wall||end.ground? named+' or anyone' : 'anyone')+
        (what? '; its area: '+what : '; its Target effects landed on no one'));
    }
  },
  /** The bolt's own mesh (what the spell's effect names, BVFX: the static of its bolt; `VFX_DefaultBolt` when it names
   *  none, as OpenMW does), drawn where the bolt is. The renderer moves an object in place only once it is drawn live
   *  (`previewMoveRef`), and a new one takes a scene build, so a bolt cannot bring its own: each model has a pool of
   *  objects the page placed, parked far below the world (`BOLT_PARK`) and drawn live; a bolt takes a free one that is
   *  live and moves it every frame, and gives it back parked when it ends. The first bolt of a model finds none (it asks
   *  for one, which the next scene build draws) and is drawn as lines until one is ready; a model the scene has no static
   *  for never becomes live, so those stay lines. At most 3 of a model. */
  boltMesh(b){
    const id=String(b.spec.model || 'VFX_DefaultBolt'), k=id.toLowerCase();
    let pool=this.boltPool.get(k); if(!pool){ pool=[]; this.boltPool.set(k, pool); }
    const live=e=>App._liveRefs && App._liveRefs.has(e.key);
    const free=pool.find(e=>!e.busy && live(e));
    if(free){ free.busy=true; return free; }
    if(pool.length<3 && pool.every(e=>live(e))){
      const key='scr:bolt:'+(++this._boltN), ref={id, pos:this.BOLT_PARK.slice(), rot:[0, 0, 0], scale:1, key, cell:this.cellOf(b.caster), from:-1, door:null, gc:false, mark:'', hist:null, moved:0};
      this.placed.push(ref);
      pool.push({key, id, ref, t:{key, id:k, ref}, busy:false});
      this._liveWant.add(key); this._needLive=true; this._dirtyScene=true;
    }
    return null;
  },
  BOLT_PARK:[0, 0, -100000],   // where an idle bolt object waits: nobody sees it
  _boltN:0,
  /** The orientation (`refMatrix`'s Euler angles) that turns a model's +Y, the way OpenMW points a projectile's, along `d`. */
  boltRot(d){
    const c=Math.sqrt(Math.max(0, 1-d[0]*d[0]));
    const x=c>1e-6? Math.atan2(d[2], d[1]) : 0, z=-Math.asin(Math.max(-1, Math.min(1, d[0])));
    return [-x, 0, -z];
  },
  /** A bolt's mesh back to its pool, parked. */
  boltMeshFree(b){
    const e=b.mesh; if(!e) return;
    b.mesh=null; e.busy=false;
    this.place(e.t, {pos:this.BOLT_PARK.slice()});
  },
  /** The bolts in the viewport: the effect's own mesh moved to the head when one is ready (`boltMesh`), else as lines
   *  (`setOverlay`, 47_wg_overlay.js): a short fading streak behind the head, a ring
   *  round it and a cross, in the effect's own colour; and a ring that opens where a bolt landed. */
  drawBolts(dt){
    for(const b of this.bolts){
      if(!b.mesh) b.mesh=this.boltMesh(b);
      if(b.mesh) this.place(b.mesh.t, {pos:b.p.slice(), rot:this.boltRot(b.dir)});
    }
    const R=App.R; if(!R || !R.setOverlay || typeof OvlLines==='undefined') return;
    const o=(App._scene && App._scene.origin)||[0,0], L=new OvlLines(), sh=p=>[p[0]-o[0], p[1]-o[1], p[2]];
    for(const b of this.bolts){
      if(b.mesh) continue;   // the effect's own mesh is drawn instead
      const c=b.spec.rgb.map(x=>x/255), h=sh(b.p);
      for(let i=1;i<b.trail.length;i++){
        const a=i/b.trail.length;
        L.seg(sh(b.trail[i-1]), sh(b.trail[i]), [c[0], c[1], c[2], 0.15+0.85*a]);
      }
      L.circle(h, 7, [c[0], c[1], c[2], 1], 'x', 12); L.circle(h, 7, [c[0], c[1], c[2], 1], 'y', 12);
      L.cross(h, 10, [1, 1, 1, 0.9]);
    }
    for(const u of this.bursts.slice()){
      u.t+=Math.max(0, dt);
      if(u.t>0.45){ this.bursts.splice(this.bursts.indexOf(u), 1); continue; }
      const f=u.t/0.45, c=u.rgb.map(x=>x/255), h=sh(u.p);
      L.circle(h, 8+60*f, [c[0], c[1], c[2], 1-f], 'z', 24); L.circle(h, 8+60*f, [c[0], c[1], c[2], 1-f], 'x', 24); L.circle(h, 8+60*f, [c[0], c[1], c[2], 1-f], 'y', 24);
    }
    R.setOverlay('wg_bolts', L.size? L : null);
  },
  /** The bolts and their rings gone (a new scene, Scripts off, the page's reset). */
  clearBolts(quiet){
    if(!quiet) for(const b of this.bolts) this.boltMeshFree(b);
    this.bolts=[]; this.bursts=[];
    const R=App.R; if(R && R.setOverlay){ try{ R.setOverlay('wg_bolts', null); }catch(_){ } }
  },
  /** The spells in force count down by the Preview's clock (frames, so a pause stops them) and come off at 0. */
  spellsFrame(dt){
    for(const A of this.actors.values()){
      // The effects in force for GetEffect and GetSpellEffects (`inForceAdd`), on the same clock.
      if(A.on && A.on.length){ for(const x of A.on) x.left-=dt; A.on=A.on.filter(x=>x.left>0); }
      if(!A.fx || !A.fx.size) continue;
      for(const [k, f] of A.fx){
        f.left-=dt;
        if(f.left>0) continue;
        A.fx.delete(k);
        if(A.move){ A.move.burdenMod-=f.b; A.move.strengthMod-=f.st; }
      }
    }
  },
  /** `dialogue_state_from_save`'s tables (WGTB, commands) as the object its JSON was: {name,
   *  sex, race, class, level, factions, globals:[{name, kind, value}], journal, inventory}, and from a Morrowind save `equipped`
   *  (item ids) and `place` {cell, pos:[x,y,z], rot:[x,y,z] radians, interior: true, false or null when the save does not say}. */
  readSave(tb){
    const [name,sex,race,cls,level]=(tb.save||[])[0]||['','','','',0];
    return {name, sex, race, class:cls, level, factions:tb.factions||[],
            globals:(tb.globals||[]).map(([name,kind,value])=>({name, kind, value})), journal:tb.journal||[], inventory:tb.inventory||[],
            bounty:tb.bounty && tb.bounty[0]? +tb.bounty[0][0]||0 : null,
            // The player's flag word of a Morrowind save, when the engine sends one (an OpenMW save has none: `pcflags`, one row of one int, sent from an `.ess`'s `PCDT`).
            pcFlags:tb.pcflags && tb.pcflags[0]? tb.pcflags[0][0]|0 : null,
            equipped:(tb.equipped||[]).map(r=>String(r[0])),
            // A Morrowind save's: the spells known, the charge its enchanted things have left, what was stolen from whom.
            spells:(tb.known_spells||[]).map(r=>String(r[0])), charges:(tb.charges||[]).map(([id, n])=>[String(id), +n||0]),
            stolen:(tb.stolen||[]).map(([id, faction, owner])=>[String(id), !!+faction, String(owner)]),
            place:tb.place && tb.place[0]? (([cell, x, y, z, rx, ry, rz, inn])=>({cell:String(cell||''), pos:[+x||0, +y||0, +z||0], rot:[+rx||0, +ry||0, +rz||0],
              interior:inn==null || inn<0? null : !!inn}))(tb.place[0]) : null};
  },
  /** `scene_scripts`' tables (WGTB, commands) as the object its JSON was: {objects:{id:
   *  script}, scripts:{name:{id, text}}, start, globals:[{name, kind, value}], actors:{id:
   *  {tag, items:[[item, count]], stats:[...] | null, weight?: the NPC's race weight for its sex, boots?: 1-3, flies?: true,
   *  guard?: true (its class id is "guard"), consts?: [Burden, Feather, change to Strength, Resist Magicka less Weakness to Magicka] (its abilities' and worn enchantments' constant effects; a creature's abilities),
   *  abils?: [ability ids among them]}},
   *  itemWeights:{item: weight}, abilityConsts:{ability id: [Burden, Feather, change to Strength, Resist Magicka]},
   *  spellEffects:{spell id: {others, list:[[effect, low, high, duration s, range, area ft]]}},
   *  spellBolts:{spell id: {effect, speed: units per second, rgb:[r, g, b], model: the bolt's static id}}}. */
  readScene(tb){
    const actors={}, rows=(tb.actors||[]).map(([id,tag,has])=>(actors[id]={tag, items:[], stats:has? [] : null}));
    for(const [row,item,n] of tb.actor_items||[]) rows[row].items.push([item,n]);
    for(const [row,v] of tb.actor_stats||[]) rows[row].stats.push(v);
    // Each race's RADT weight [male, female] once, and an NPC's row in it and its sex: its walk
    // divisor (`weight`, 0 when its race is unknown). Item weights: `itemWeights`.
    const races=(tb.races||[]).map(([id,m,f])=>({id, w:[m,f]}));
    // A race's own spells (RACE NPCS), which AddSpell finds before it adds (`carriesSpell`, r105 §1).
    for(const [at, k] of tb.race_spells||[]) if(races[at]) (races[at].spells=races[at].spells||new Set()).add(String(k).toLowerCase());
    for(const [row,at,female] of tb.actor_race||[]) if(rows[row] && races[at]){ rows[row].weight=races[at].w[female? 1 : 0]; rows[row].race=races[at].id; if(races[at].spells) rows[row].raceSpells=races[at].spells; }
    const itemWeights={};
    for(const [item,x] of tb.item_weights||[]) itemWeights[item]=x;
    // The class of an NPC's boots (1 Light, 2 Medium, 3 Heavy; none: bare) and the creatures that fly (cs-ghidra/archive/r16.md).
    for(const [row,c] of tb.actor_boots||[]) if(rows[row]) rows[row].boots=c;
    for(const [row] of tb.actor_flies||[]) if(rows[row]) rows[row].flies=true;
    for(const [row] of tb.actor_bipeds||[]) if(rows[row]) rows[row].biped=true;
    for(const [row] of tb.actor_respawns||[]) if(rows[row]) rows[row].respawns=true;
    // The containers with the Organic flag (CONT FLAG 0x1): the Lock spell leaves them alone (93_wg_magic.js `lockOpen`,
    // cs-ghidra/archive/r69_open_rows.md).
    for(const [row] of tb.actor_organic||[]) if(rows[row]) rows[row].organic=true;
    // An NPC whose class id is "guard" (the fight score's guard rule, cs-ghidra/archive/r27.md 4) and its abilities' constant effects:
    // Burden, Feather and the change to Strength (Fortify less Drain; cs-ghidra/archive/r27.md 5).
    for(const [row] of tb.actor_guard||[]) if(rows[row]) rows[row].guard=true;
    // An NPC's own faction (NPC_ ANAM): the victim's faction an Attack or Killing against it expels from (`crimeSeen`,
    // cs-ghidra/archive/r85_data_rows.md 1), and the one a script on it means when it names none (`factionOf`).
    for(const [row, f] of tb.actor_faction||[]) if(rows[row] && f) rows[row].faction=String(f).toLowerCase();
    for(const [row,b,f,st,rm] of tb.actor_consts||[]) if(rows[row]) rows[row].consts=[b,f,st,rm|0];
    // Resistances by slot (cs-ghidra/archive/r40_combat.md 1): the abilities' part and the worn enchantments' part.
    // Every effect slot (0-23; cs-ghidra/archive/r40_combat.md 1.1), not only the resistances: Fortify Attack, Sanctuary, Chameleon and the rest.
    for(const [row, slot, ab, en] of tb.actor_resists||[]) if(rows[row] && slot<24){
      const r=rows[row]; (r.resist=r.resist||new Array(24).fill(0))[slot]=ab|0; (r.resistEn=r.resistEn||new Array(24).fill(0))[slot]=en|0;
    }
    // Its worn constant enchantments' other effects, on from load and off after a fight (92_wg_combat.js `enchApply`): [effect,
    // attribute, skill, magnitude].
    // Its constant elemental shields (effects 4-6, 92_wg_combat.js `shieldBurn`), Spell Absorption and Reflect (67, 68, `wards`):
    // [effect, magnitude, whether a worn enchantment gives it].
    for(const [row, e, m, worn] of tb.actor_shields||[]) if(rows[row]) (rows[row].shields=rows[row].shields||[]).push([e, m, !!worn]);
    for(const [row, e, attr, skill, m] of tb.actor_ench_fx||[]) if(rows[row]) (rows[row].enchFx=rows[row].enchFx||[]).push([e, attr, skill, m]);
    // The level (NPDT; an auto-calculated NPC's too) and the spells in force from the start: an NPC's own and its race's
    // abilities, blights, diseases and curses, a creature's own (SPEL types 1-4: cs-ghidra/archive/r40_combat.md 1.2). Every spell's
    // type and effects (effect, range, duration): `spellFx`.
    for(const [row, lv] of tb.actor_level||[]) if(rows[row]) rows[row].level=lv|0;
    for(const [row, k] of tb.actor_cspells||[]) if(rows[row]) (rows[row].cspells=rows[row].cspells||[]).push(String(k).toLowerCase());
    const spellFx={};
    for(const [k, kind, e, range, dur] of tb.spell_fx||[]) (spellFx[k]=spellFx[k]||{kind, list:[]}).list.push([e, range, dur]);
    // The abilities among them (by row) and every ability's own sums, for AddSpell / RemoveSpell (`abilityChange`).
    for(const [row,k] of tb.actor_abils||[]) if(rows[row]) (rows[row].abils=rows[row].abils||[]).push(k);
    const abilityConsts={};
    for(const [k,b,f,st,rm] of tb.ability_consts||[]) abilityConsts[k]=[b,f,st,rm|0];
    // A Cast's spells: {id: {others, list:[[effect, low, high, duration, range, area in feet]]}} (`castSpell`).
    const spellEffects={};
    for(const [k,e,lo,hi,dur,range,others,area] of tb.spell_effects||[]) (spellEffects[k]=spellEffects[k]||{others, list:[]}).list.push([e, lo, hi, dur, range, area|0]);
    // A Cast's bolts: {spell id: {effect, speed, rgb, model}} (`launchBolt`). The speed is the effect's MGEF speed times
    // fTargetSpellMaxSpeed's 1000 (the table carries it in thousandths of the multiplier, which is units per second).
    const spellBolts={};
    for(const [k,e,milli,r,g,b,model] of tb.spell_bolts||[]) spellBolts[k]={effect:e, speed:milli, rgb:[r,g,b], model:String(model||'')};
    // Wraithguard: the AI ratings, [hello, fight, flee, alarm] (77_wg_ai.js).
    for(const [row,h,f,fl,al] of tb.actor_rates||[]) if(rows[row]) rows[row].rates=[h,f,fl,al];
    // Its own AI packages, in order: [kind, args] (MWScript's Ai* arguments, `|` between).
    for(const [row,kind,args] of tb.actor_packages||[]) if(rows[row]) (rows[row].packages=rows[row].packages||[]).push([kind, String(args).split('|')]);
    /* What each fights with (80_wg_combat.js; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md): `fighter` {creature, weaponShield, combat, attrs:[the
       eight], attacks:[[least, most] x3]}; an NPC's 27 skills; `gear` {weapon (the auto-equip pass's, '' none), ar (its armor
       rating), shield}; `weapons` {id: {kind, attack:[six], speed, reach, weight}}. */
    for(const r of tb.actor_fight||[]){
      const [row, cr, ws, combat]=r;
      // A 19th column, when the table carries it, is a creature's record type (2 Undead: 93_wg_magic.js `mindTakes`).
      if(rows[row]) rows[row].fighter={creature:!!cr, weaponShield:!!ws, combat, attrs:r.slice(4, 12), attacks:[[r[12], r[13]], [r[14], r[15]], [r[16], r[17]]], type:r[18]==null? null : r[18]|0};
    }
    for(const r of tb.actor_skills||[]) if(rows[r[0]]) rows[r[0]].skills=r.slice(1, 28);
    for(const [row, weapon, ar, shield, ammo, count] of tb.actor_gear||[]) if(rows[row]) rows[row].gear={weapon:String(weapon||''), ar:+ar||0, shield:!!shield, ammo:String(ammo||''), ammoCount:count|0};
    const weapons={};
    for(const r of tb.weapons||[]) weapons[r[0]]={kind:r[1], attack:r.slice(2, 8), speed:+r[8]||1, reach:+r[9]||1, weight:+r[10]||0, health:r[11]|0, enchant:!!+r[12], ignores:!!+r[13]};
    // Each worn armor piece {slot, rating at full condition, health, skill its weight class is rated by}; what each casts; the spells and their effects.
    for(const [row, slot, rating, health, skill, id] of tb.actor_armor||[]) if(rows[row]) (rows[row].armor=rows[row].armor||[]).push(Object.assign({slot, rating:+rating||0, health:health|0}, skill==null? {} : {skill:skill|0}, id? {id} : {}));
    for(const [row, k] of tb.actor_spells||[]) if(rows[row]) (rows[row].spells=rows[row].spells||[]).push(k);
    const spellDefs={}, mgefInfo={};
    for(const [k, kind, cost, flags] of tb.spells||[]) spellDefs[k]={kind, cost, flags, effects:[]};
    for(const [k, e, attr, range, area, dur, lo, hi, skill] of tb.spell_all||[]) if(spellDefs[k]) spellDefs[k].effects.push([e, attr, range, area, dur, lo, hi, skill==null? -1 : skill]);
    // What enchantments cast (cs-ghidra/archive/r60_enchanted_items.md): {item id: 'ench:' + the enchantment's id}, and each as a
    // spell of kind 10 {cost, charge, type: 0 cast once, 1 on strike, 2 when used} that never fails (92_wg_combat.js `castChance`).
    const itemEnch={}, armorDefs={}, rules=tb.item_rules && tb.item_rules[0];
    for(const [id, , slot, skill, rating, health] of tb.item_defs||[]) if(slot>=0) armorDefs[id]={slot, skill, rating:+rating||0, health:health|0};
    for(const [k, type, cost, charge] of tb.ench_defs||[]){
      spellDefs['ench:'+k]={kind:10, type, cost, charge, flags:4, effects:[]}; spellFx['ench:'+k]={kind:10, list:[]};
    }
    for(const [k, e, attr, range, area, dur, lo, hi, skill] of tb.ench_all||[]) if(spellDefs['ench:'+k]){
      spellDefs['ench:'+k].effects.push([e, attr, range, area, dur, lo, hi, skill==null? -1 : skill]); spellFx['ench:'+k].list.push([e, range, dur]);
      // Its Burden, Feather and Strength effects as a Cast's (`castSpell`), whose other effects the fight lands.
      (spellEffects['ench:'+k]=spellEffects['ench:'+k]||{others:0, list:[]}); if(e===7 || e===8 || ((e===79 || e===17) && attr===0)) spellEffects['ench:'+k].list.push([e, lo, hi, dur, range, area|0]);
    }
    for(const [k, e, milli, r, g, b, model] of tb.ench_bolts||[]) spellBolts['ench:'+k]={effect:e, speed:milli, rgb:[r,g,b], model:String(model||'')};
    for(const [id, k] of tb.item_ench||[]) itemEnch[id]='ench:'+k;
    for(const [e, school, flags, base, speed] of tb.mgef_info||[]) mgefInfo[e]={school, flags, base:+base||0, speed:+speed||1};
    // The potions they carry (ALCH: value and effects; cs-ghidra/archive/r40_combat.md 2.6).
    const potionDefs={};
    for(const [k, value] of tb.potions||[]) potionDefs[k]={value:+value||0, effects:[]};
    for(const [k, e, attr, range, area, dur, lo, hi, skill] of tb.potion_all||[]) if(potionDefs[k]) potionDefs[k].effects.push([e, attr, range, area, dur, lo, hi, skill==null? -1 : skill]);
    // The magic effects' data (93_wg_magic.js): beast races, own afflictions, the Summon and Bound GMSTs' records.
    const magic=typeof WgMagic==='object'? WgMagic.readTables(tb, rows) : null;
    return {magic, statics:(tb.statics||[]).map(r=>r[0]), objects:Object.fromEntries(tb.objects||[]), scripts:Object.fromEntries((tb.scripts||[]).map(([k,id,text])=>[k,{id,text}])),
            start:(tb.start||[]).map(r=>r[0]), globals:(tb.globals||[]).map(([name,kind,value])=>({name, kind, value})), actors, itemWeights, abilityConsts, spellEffects, spellBolts, weapons, spellDefs, mgefInfo, spellFx, potionDefs, itemEnch, armorDefs, armorRules:rules? {base:+rules[0]||30, bare:+rules[1]||0} : null};
  },
  /** The scene's scripted objects, read again when the scene changes (state kept by key). */
  async gather(ahead){
    // `ahead`: the cells of a scene still being built (Play), their records only.
    const sc=ahead? {cells:ahead} : App._scene; if(!sc) return;
    if(!ahead) this._sceneSeen=sc;
    if(!ahead) this._sceneKey=(sc.cells||[]).map(c=>c.kind==='int'? (CellKey.doorKey({kind:'int', name:c.name||''})||'i:') : c.gx+','+c.gy).join(';');
    const refs=[];
    for(const c of sc.cells||[]) for(const r of c.refs||[]) if(r && r.id && !r.gc) refs.push([c, r]);
    // Only the ids not asked about yet (the scene is built again often while scripts move things).
    this._asked=this._asked||new Set();
    const ids=[...new Set(refs.map(([,r])=>String(r.id).toLowerCase()))].filter(id=>!this._asked.has(id));
    for(const id of ids) this._asked.add(id);
    let got={objects:{}, scripts:{}, start:[], globals:[]};
    if(ids.length || (!this._globalsRead && !ahead)) try{ const p=Engine.bytes('scene_scripts',{ids}), on=(this._gathering=this._gathering||new Set()); on.add(p); let b; try{ b=await p; }finally{ on.delete(p); } got=this.readScene(unpackTables(b)); }
    catch(e){ for(const id of ids) this._asked.delete(id); this.say('', 'error', 'the scene\'s scripts did not load: '+String(e && e.message || e)); return; }
    if(!this.on && !ahead) return;
    /* What came back is kept even when the scene was built again meanwhile (the scripts,
       objects and actors are by id, not by scene): those ids are marked asked, so a gathering
       of the newer scene does not ask again, and dropping this answer left a big load order's
       scene with no object scripts and no actor - none of them moved. */
    for(const [k, s] of Object.entries(got.scripts||{})) if(!this.parsed.has(k) || this.parsed.get(k).error==='loading') this.learn(k, s);
    for(const [id, s] of Object.entries(got.objects||{})) this.objScript.set(id, s);
    for(const [id, d] of Object.entries(got.actors||{})) this.actorDefs.set(id, d);
    for(const id of got.statics||[]) this.staticIds.add(id);
    for(const [id, x] of Object.entries(got.itemWeights||{})) this.itemWeights.set(id, x);
    for(const [id, x] of Object.entries(got.abilityConsts||{})) this.abilityConsts.set(id, x);
    for(const [id, x] of Object.entries(got.spellEffects||{})) this.spellEffects.set(id, x);
    for(const [id, x] of Object.entries(got.spellBolts||{})) this.spellBolts.set(id, x);
    for(const [id, x] of Object.entries(got.weapons||{})) this.weapons.set(id, x);
    for(const [id, x] of Object.entries(got.spellDefs||{})) this.spellDefs.set(id, x);
    for(const [id, x] of Object.entries(got.itemEnch||{})) this.itemEnch.set(id, x);
    for(const [id, x] of Object.entries(got.armorDefs||{})) this.armorDefs.set(id, x);
    if(got.armorRules) this.armorRules=got.armorRules;
    for(const [id, x] of Object.entries(got.mgefInfo||{})) this.mgefInfo.set(+id, x);
    for(const [id, x] of Object.entries(got.potionDefs||{})) this.potionDefs.set(id, x);
    if(got.magic && typeof WgMagic==='object') WgMagic.learn(got.magic);
    for(const [id, x] of Object.entries(got.spellFx||{})) this.spellFx.set(id, x);
    if(ahead){
      if(this._gathering) await Promise.allSettled([...this._gathering]);   // ids another gathering asked about
      // Landed after the scene's own gathering had bound it (Play builds a scene without waiting past 6 s for this one,
      // 18_cellpreview.js `scriptsAhead`): its scripted references are bound now, or their scripts would never run.
      if(this.on && App._scene && this._sceneSeen===App._scene) this.bindScene();
      return;
    }
    if(!this._globalsRead){
      this._globalsRead=true;
      for(const g of got.globals||[]){ const k=g.name.toLowerCase(); if(!this.state.globals.has(k)) this.state.globals.set(k, {name:g.name, kind:g.kind, v:g.value}); }
      for(const s of got.start||[]) this.start(s);
    }
    /* A gathering ahead (95_wg_play_spawn.js `prepare`) may still be out for ids this one took as asked and skipped. Bound
       before it lands, the scene's scripted references got no instance: the Census Office's scripts never ran in a new
       game on a big load order (Static 2026-12-25: Socucius answered with plain dialogue and the stats sheet stood on the
       table). Waited for here, at most 30 s; one that lands later binds the scene itself (above). */
    if(this._gathering && this._gathering.size) await Promise.race([Promise.allSettled([...this._gathering]), new Promise(r=>setTimeout(r, 30000))]);
    if(!this.on) return;
    this.bindScene();
  },
  /** An actor the AI walks, its walk mesh asked for ahead (18_cellpreview.js
   *  `previewWarmActor`), one at a time behind the others: built when it first walked, it
   *  glided there meanwhile. The AI's walk begins at 0 (`loop`), so it is the very mesh. */
  warm(key){
    if(typeof previewWarmActor!=='function') return;
    /* Static 2026-11-23 ("while in 'warmup' actors slide around"): it waits where it stands
       until its walk mesh is in (`warming`, `actorsFrame`), rather than gliding in its idle
       pose meanwhile - a minute at most. */
    const W=(this._warming=this._warming||new Map());
    if(!W.has(key)) W.set(key, performance.now());
    // Not drawn live yet (the AI takes them up before the scene is drawn with them live):
    // kept until it is (`keepLive`).
    if(!(App._liveRefs && App._liveRefs.has(key))){ (this._warmWant=this._warmWant||new Set()).add(key); return; }
    (this._warmList=this._warmList||[]).push(key);
    // The wait is counted from here, not from when the AI took it up: a big scene is some time becoming live, and a
    // minute that ran out before the queue had begun left every actor to glide (the recording of Seyda Neen).
    W.set(key, performance.now());
    // A walk of its model is already built, at some rate: it starts on that (`loop`'s stand-in) rather than waiting
    // for its own, which is built meanwhile.
    const st=(this._warmStats=this._warmStats||{n:0, rates:new Set(), standIns:0, t0:performance.now()});
    if(!st.t0) st.t0=performance.now();
    st.n++;
    this.releaseStandIns(this.modelOfKey(key), key);
    // Three at a time (the engine builds each walk mesh; one at a time, the last of a town's
    // people waited out all the others'), the nearest to the player first.
    this._warmBusy=this._warmBusy|0;
    while(this._warmBusy<this.WARM_PARALLEL && this._warmList.length){
      this._warmBusy++;
      const next=async()=>{
        const k=this.nextWarm();
        if(k==null){
          this._warmBusy--;
          if(!this._warmBusy) this.warmDone();
          return;
        }
        try{
          if(this.on){
            // The very mesh its walk will be: at its pace against the walk's velocity (77_wg_ai.js `playRate`).
            const A=this.actors.get(k), model=this.modelOfKey(k), t0=performance.now();
            (this._warmBuilding=this._warmBuilding||new Map()).set(k, t0);
            await this.groupsOf(model);
            const pace=(A && typeof WgAI==='object')? WgAI.speeds(A).walk : 0;
            const rate=typeof WgAI==='object'? WgAI.playRate(model, 'WalkForward', pace, WgAI.stretch(k)) : 1;
            st.rates.add(rate);
            const ok=await previewWarmActor(k, 'WalkForward@0'+(rate!==1? '*'+rate : ''));
            if(ok && typeof WgAI==='object'){ WgAI.markBuilt(model, 'WalkForward', rate); this.releaseStandIns(model); }
            this._warmBuilding.delete(k);
            (st.times=st.times||[]).push([A && A.id || k, performance.now()-t0, !!ok]);
            this.warmProgress(st);
          }
        }catch(_){ }
        if(this._warmBuilding) this._warmBuilding.delete(k);
        this._warming.delete(k);
        return next();
      };
      next();
    }
  },
  /** Every actor waiting for a walk mesh of `model` is let go (`warming`) once one of that model is built: it walks on the
   *  nearest rate built (`WgAI.standIn`), its own is built after. `only`: just that actor. Counted for `warmDone`. */
  releaseStandIns(model, only){
    if(!model || typeof WgAI!=='object' || !WgAI.builtRates(model, 'WalkForward').size) return;
    const W=this._warming; if(!W) return;
    const st=this._warmStats;
    for(const k of [...W.keys()]){
      if((only && k!==only) || this.modelOfKey(k)!==model) continue;
      W.delete(k); if(st) st.standIns++;
    }
  },
  WARM_PARALLEL:6,   // walk meshes built at once: a burst of ~30 on demand was built in about 10 s, so the engine takes more than the three this was
  WARM_RANGE:3000,   // an actor farther from the camera than this is not held for its walk mesh: it cannot be seen glide
  /** While the queue works, a line every 10 seconds: how many are built, how long they take, the slowest. */
  warmProgress(st){
    const now=performance.now();
    if(st.said && now-st.said<10000) return;
    if(!this._warmList.length && !this._warmBusy) return;
    st.said=now;
    const t=st.times||[], ms=t.map(x=>x[1]), avg=ms.length? ms.reduce((a, b)=>a+b, 0)/ms.length : 0, worst=t.reduce((a, b)=>b[1]>(a? a[1] : -1)? b : a, null);
    this.say('', 'do', 'AI: walk meshes: '+t.length+' of '+st.n+' built, '+this._warmList.length+' waiting, '+(this._warmBuilding? this._warmBuilding.size : 0)+' building (each takes '
      +Math.round(avg/100)/10+' s on average'+(worst? ', the slowest '+Math.round(worst[1]/100)/10+' s: '+worst[0] : '')+')');
  },
  /** Where `key` stands for its walk mesh, for the Actor info: building (how long), queued (how many wait), not live yet. */
  warmState(key){
    const b=this._warmBuilding && this._warmBuilding.get(key);
    if(b!=null) return 'building for '+Math.round((performance.now()-b)/100)/10+' s';
    if(this._warmList && this._warmList.includes(key)) return 'queued, '+this._warmList.length+' waiting';
    if(this._warmWant && this._warmWant.has(key)) return 'not drawn live yet';
    return null;
  },
  /** The next actor to warm: the nearest to the player (the camera's spot) of those waiting. */
  nextWarm(){
    const L=this._warmList; if(!L || !L.length) return null;
    let at=0;
    if(L.length>1){
      const me=this.posOf({player:true}); let best=Infinity;
      L.forEach((k, i)=>{
        const A=this.actors.get(k), p=A && A.t? this.posOf(A.t) : null;
        const d=p? (p[0]-me[0])**2+(p[1]-me[1])**2 : Infinity;
        if(d<best){ best=d; at=i; }
      });
    }
    return L.splice(at, 1)[0];
  },
  /** The queue emptied: said once, with what it took - how many actors, how many distinct rates (each a mesh built),
   *  how many started on another actor's rate while their own was built. */
  warmDone(){
    const st=this._warmStats; this._warmStats=null;
    if(!st || !st.n) return;
    this.say('', 'do', 'AI: walk meshes ready for '+st.n+' actor'+(st.n===1? '' : 's')+': '+st.rates.size+' distinct rate'+(st.rates.size===1? '' : 's')
      +(st.standIns? ', '+st.standIns+' started on a neighbouring rate while their own was built' : '')+', in '+Math.round((performance.now()-st.t0)/100)/10+' s');
  },
  /** Whether `key` still waits for its walk mesh (`warm`): held where it stands, a minute at most from its place in the
   *  queue, and only while within `WARM_RANGE` of the camera. */
  warming(key){
    const W=this._warming, t=W && W.get(key);
    if(t==null) return false;
    if(performance.now()-t>60000){ W.delete(key); return false; }
    // One too far to be seen is not held: it may glide where nobody looks (its mesh is built all the same).
    const A=this.actors.get(key);
    if(A && A.t){
      const me=this.posOf({player:true}), p=this.posOf(A.t);
      if(Math.hypot(p[0]-me[0], p[1]-me[1])>this.WARM_RANGE) return false;
    }
    return true;
  },
  /** The current scene's references to what is known of them: an instance for each scripted
   *  one, and each actor's own AI packages started. Run after each gathering, whichever scene
   *  it asked about. */
  bindScene(){
    const sc=App._scene; if(!sc || !this.on) return;
    const refs=[];
    for(const c of sc.cells||[]) for(const r of c.refs||[]) if(r && r.id && !r.gc) refs.push([c, r]);
    this._instV++;
    // An Enable or Disable a script gave while its reference's cell was not loaded (`call`): on its first reference now.
    for(const [id, off] of this._idOff){
      const r=this.refById(id); if(!r || !r.key) continue;
      this._idOff.delete(id);
      if(off && !this.disabled.has(r.key)){ this._seeded.delete(r.key); this.disabled.add(r.key); this._dirtyScene=true; }
      else if(!off && this.disabled.delete(r.key)) this._dirtyScene=true;
    }
    for(const [c, r] of refs){
      const id=String(r.id).toLowerCase(), s=this.objScript.get(id);
      if(!s || this.inst.has(r.key)) continue;
      this.inst.set(r.key, {key:r.key, id, script:s, locals:null, cell:c.kind==='int'? String(c.name||'').toLowerCase() : c.gx+','+c.gy,
        base:{pos:(r.pos||[0,0,0]).slice(), rot:(r.rot||[0,0,0]).slice()}, _ref:r});
    }
    /* The actors' own AI packages (their records' AI_W, AI_T, AI_F, AI_E, AI_A): the first
       started on each actor of the scene that has any, the rest after it in order - which is
       what has a town's people walk about. Once per reference; a script's own Ai* replaces it. */
    this._packed=this._packed||new Set();
    const started={};
    for(const [, r] of refs){
      if(this._packed.has(r.key) || this.disabled.has(r.key)) continue;
      const d=this.actorDefs.get(String(r.id).toLowerCase());
      if(!d || !d.packages || !d.packages.length) continue;
      this._packed.add(r.key);
      const t=this.inst.get(r.key) || {key:r.key, id:String(r.id).toLowerCase(), ref:r};
      const A=this.actorOf(t, true); if(!A || A.ai) continue;
      A.packages=d.packages; A.pkg=0;
      this.ai(t, A.packages[0][0], A.packages[0][1], {self:t}, true);
      if(A.ai){ const k=A.ai.kind+(A.ai.kind==='wander'? (A.ai.range>0? ' with a distance' : ' in place') : ''); started[k]=(started[k]||0)+1; }
      if(A.ai && !(A.ai.kind==='wander' && !(A.ai.range>0))) this.warm(r.key);
    }
    // Said once a gathering: how many actors the AI took up, and how (the panel's Actors list has each).
    const total=Object.values(started).reduce((a, b)=>a+b, 0);
    if(total) this.say('', 'do', 'AI: '+total+' actor'+(total===1? '' : 's')+' on their own packages ('+Object.entries(started).map(([k, n])=>n+' '+k).join(', ')+')');
    else if(!this._aiSaid && [...this.actorDefs.values()].some(d=>d.tag==='NPC_' || d.tag==='CREA') && ![...this.actorDefs.values()].some(d=>d.packages)){
      this._aiSaid=true;
      this.say('', 'warn', 'AI: no actor in the scene came with an AI package (an engine older than this page?)');
    }
    this.drawState(); this.drawWhich();
    if(typeof WgAI==='object') WgAI.load();
  },
  /** The scene's scripted references with no instance, though their object's script is known: bound now, and said once
   *  each. A gathering that bound the scene before the answer for them landed (or any other way of missing them) left
   *  their scripts never running: Static 2026-12-27, Socucius Ergalla gave plain dialogue in a new game and walking up to
   *  him did nothing. Checked once a second (`loopRun`) and before an activation (95_wg_play_menus.js `activate`). */
  bindMissed(){
    const sc=App._scene; if(!sc || !this.on || !this.objScript.size) return 0;
    const miss=[];
    for(const c of sc.cells||[]) for(const r of c.refs||[]) if(r && r.key && r.id && !r.gc && !this.inst.has(r.key) && this.objScript.has(String(r.id).toLowerCase())) miss.push(r);
    if(!miss.length) return 0;
    this.bindScene();
    const late=miss.filter(r=>this.inst.has(r.key));
    this._lateSaid=this._lateSaid||new Set();
    const fresh=late.filter(r=>!this._lateSaid.has(r.key)); for(const r of fresh) this._lateSaid.add(r.key);
    if(fresh.length) this.say('', 'warn', 'bound late: the scripts of '+fresh.slice(0, 8).map(r=>String(r.id).toLowerCase()+' ('+this.objScript.get(String(r.id).toLowerCase())+')').join(', ')+(fresh.length>8? ' and '+(fresh.length-8)+' more' : '')+' had not been started');
    return late.length;
  },
  loopRun(){
    cancelAnimationFrame(this._raf);
    const step=now=>{
      if(!this.on){ this._raf=0; return; }
      this._raf=requestAnimationFrame(step);
      const dt=Math.min(0.2, Math.max(0, (now-(this._last||now))/1000)); this._last=now;
      if(App._scene!==this._sceneSeen && App._scene && performance.now()-this._lastRebuild>300) this.gather().then(()=>{ if(typeof WgLua==='object') WgLua.gather(); });
      this._missT=(this._missT||0)+dt; if(this._missT>1){ this._missT=0; if(App._scene===this._sceneSeen) this.bindMissed(); }
      // The world stands while a video holds the window (96_wg_video.js; cs-ghidra/archive/r50_play_research.md 1.3).
      if(!this.paused && dt>0 && !(typeof WgVideo==='object' && WgVideo.covers())) this.frame(dt);
      this._uiT=(this._uiT||0)+dt; if(this._uiT>0.5){ this._uiT=0; this.drawLive(); this.drawBadges(); }
    };
    this._raf=requestAnimationFrame(step);
  },
  /** Off the screen with the world kept (Play leaving, when the Scripts were off before it): the scene is drawn as
   *  the load order has it, and `unsuspend` draws the kept world again. */
  suspend(){
    this.on=false; this._suspended=true;
    cancelAnimationFrame(this._raf); this._raf=0;
    const b=$('#tbScripts'); if(b) b.classList.remove('on');
    if(this._el) this._el.hidden=true;
    for(const k of [...this.loops.keys()]) this.loopStop(k);
    this.fade(0, 0);
    this.redrawWorld();
  },
  unsuspend(){ if(!this._suspended || !this.on) return; this._suspended=false; this.redrawWorld(); },
  /** What makes a world: everything the scripts did to the scene and to themselves (what `reset` clears), but not what the
   *  load order gives (the records' tables) nor the drawing's own caches. The Preview and Play each keep one (Static
   *  2026-12-25: two worlds), swapped on entering and leaving Play (95_wg_play.js `snapshot`, `restore`). */
  WORLD:['state', 'inst', 'globalRun', '_liveWant', '_needLive', 'objScript', 'disabled', '_seeded', 'deleted', 'deadCount', 'locks',
    'controlsOff', 'moved', 'placed', '_placeN', '_startAt', '_levelSet', '_held', '_away', '_cellNow', '_homeRef', 'anims', 'log',
    '_logged', 'playing', 'actors', 'topics', 'msg', 'dead', '_kept', '_bound', '_globalsRead'],
  /** Whether a world changed the scene, so that the scene must be built again when it comes or goes. */
  worldShows(w){ return !!w && (w.disabled.size>0 || w.placed.length>0 || w.moved.size>0 || w.deleted.size>0 || w.anims.size>0 || w._cellNow.size>0); },
  /** Takes the world out (returned) and puts `w` in its place, or a fresh one (as `reset` leaves it, on the same date). The
   *  scene is built again when either changed it. Running sounds and bolts in flight end. The OpenMW Lua is not swapped: Play's
   *  starts and ends with Play, and the Preview's starts again after it (95_wg_play_lua.js `leave`). */
  swapWorld(w){
    for(const k of [...this.loops.keys()]) this.loopStop(k);
    this.clearBolts(true);
    const out={};
    for(const k of this.WORLD) out[k]=this[k];
    if(w) for(const k of this.WORLD){ if(k in w) this[k]=w[k]; }
    else{
      for(const k of this.WORLD){ const v=out[k]; this[k]=v instanceof Map? new Map() : v instanceof Set? new Set() : Array.isArray(v)? [] : typeof v==='boolean'? false : typeof v==='number'? 0 : null; }
      const st=out.state||{};
      this.state={day:st.day, month:st.month, year:st.year, globals:new Map(), journal:new Map(), entries:[], heard:[], pcLevel:0, pcBounty:0, pcBountySuspended:false};
    }
    this._instV++; this._firstV=-1;
    if(this.worldShows(out) || this.worldShows(this)){ App._scene=null; this._sceneSeen=null; if(typeof schedulePreview==='function') schedulePreview(); }
    this.drawMsg(); this.drawState(); this.drawLog();
    return out;
  },
  redrawWorld(){
    this._sceneSeen=null;
    if(!(this.moved.size || this.disabled.size || this.placed.length || this.anims.size)) return;
    App._scene=null;
    if(typeof schedulePreview==='function') schedulePreview();
  },
  setOn(on){
    // Turned on in the Preview while Play's world is kept (`suspend`): the Preview's scripts start from the load order, and
    // Play's world is put aside for its next visit (`swapWorld`, 95_wg_play.js `snapshot`).
    const fresh=!!on && this._suspended && !(typeof WgPlay==='object' && WgPlay.on);
    if(fresh){ if(typeof WgPlay==='object') WgPlay._playWorld=this.swapWorld(null); else this.reset(false); this._suspended=false; }
    this.on=!!on;
    const b=$('#tbScripts'); if(b) b.classList.toggle('on', this.on);
    if(this.on){
      // The scene is kept: its actors already draw on their own (18_cellpreview.js `live`).
      this.panel(); this._el.hidden=false; this.gather().then(()=>this.startLua()); this._last=0; this.loopRun();
    }
    else this.reset(true);
  },
  /** OpenMW Lua beside MWScript: started once the scene's objects are known. */
  async startLua(){
    if(typeof WgLua!=='object' || !this.on) return;
    if(typeof WgPlay==='object' && WgPlay.on && typeof WgPlayLua==='object') return;   // Play starts it with its player
    await WgLua.start();
    this.drawLive();
  },
  /** Back to the scene as the load order has it: every change the scripts made undone, their
   *  locals and the started scripts forgotten. */
  reset(off){
    this.mwDebugOff=false; this._suspended=false;
    /* The scene is kept when only actors moved or played: each is put back where the load order
       has it, with its own idle (18_cellpreview.js `previewMoveRef`, `previewSwapActor`). What
       else the scripts changed - an object turned off, one placed - needs the scene built again. */
    const rebuild=this.disabled.size>0 || this.placed.length>0;
    if(App._liveRefs && typeof previewMoveRef==='function'){
      for(const k of new Set([...this.moved.keys(), ...this.anims.keys()])){
        if(!App._liveRefs.has(k)) continue;
        const r=this.refByKey(k);
        if(r && r.pos) previewMoveRef(k, r.pos, r.rot||[0,0,0], r.scale||1);
        if(typeof previewSwapActor==='function') previewSwapActor(k, null).catch(()=>{});
      }
    }
    if(rebuild) App._scene=null;
    if(typeof WgPlaySpawn==='object') WgPlaySpawn.forget();
    this.disabled.clear(); if(this._changed) this._changed.clear(); this._idOff.clear(); this._seeded.clear(); this.deleted.clear(); this.deadCount.clear(); this.locks.clear(); this.controlsOff=false; this.moved.clear(); this._liveWant.clear(); this._needLive=false; this.anims.clear(); this.placed=[]; this.boltPool.clear(); this.inst.clear(); this._bound.clear(); this._instV++; this.globalRun.clear(); this.dead.clear(); this._kept.clear();
    for(const k of [...this.loops.keys()]) this.loopStop(k);
    this._globalsRead=false; this._asked=null; this._packed=null; this._warming=null; this._warmList=[]; this._warmWant=null; this.objScript.clear(); this.state.globals.clear(); this.state.journal.clear(); this.state.entries=[]; this.state.heard=[]; this.state.pcLevel=0; this.state.pcBounty=0; this.state.pcBountySuspended=false; this._logged.clear(); this.log=[];
    this.actors.clear(); this.actorDefs.clear(); this.staticIds.clear(); this.itemWeights.clear(); this.abilityConsts.clear(); this.spellEffects.clear(); this.spellBolts.clear(); this.weapons.clear(); this.itemEnch.clear(); this.armorDefs.clear(); this.armorRules={base:30, bare:0.0065}; this.spellDefs.clear(); this.mgefInfo.clear(); this.potionDefs.clear(); this.spellFx.clear(); this._startAt.clear(); this._levelSet.clear(); this._held.clear(); this._away.clear(); this._cellNow.clear(); this._homeRef.clear(); this._onSeen=null; this.clearBolts(true); this.playing.clear(); this.topics.clear(); this.msg=null; this.drawMsg();
    this.fade(0, 0);
    if(typeof WgLua==='object') WgLua.stop();
    if(off){ cancelAnimationFrame(this._raf); this._raf=0; if(this._el) this._el.hidden=true; }
    this._sceneSeen=null;
    if(rebuild && typeof schedulePreview==='function') schedulePreview();
    this.drawState(); this.drawLog();
  },

  /* ---- the panel --------------------------------------------------------------------------- */

  wire(){
    const b=$('#tbScripts'); if(!b || b._wired) return;
    b._wired=true; b.onclick=()=>this.setOn(!this.on);
  },
  panel(){
    if(this._el) return;
    const d=document.createElement('div');
    d.id='wgScrPanel'; d.className='ori'; d.hidden=true;
    d.dataset.anywhere='';   // the Preview's own: shown docked outside the Editor too (51_wg_editor_ui.js)
    d.innerHTML='<div class="orihead"><b>Scripts</b><span style="flex:1"></span>'+
      '<button class="btn sm" id="wgScrPause" title="Stop the scripts where they are">Pause</button>'+
      '<button class="btn sm" id="wgScrStep" title="One frame of every script">Step</button>'+
      '<button class="btn sm" id="wgScrReset" title="Undo what the scripts did and start them again">Reset</button>'+
      '<button class="btn dim ic" id="wgScrX" title="Stop the scripts">&#x2715;</button></div>'+
      '<div class="oribody"><div class="hint">The scene\'s MWScript and the load order\'s OpenMW Lua run as the game runs them, against the state below; the hour is the Preview\'s clock and the weather its weather. Activate an object: <b>Ctrl+click</b> it.</div>'+
      '<div id="wgScrMsg" hidden></div>'+
      '<div class="orisec">Game state</div><div id="wgScrState"></div>'+
      '<div class="orisec">Running</div><div id="wgScrLive" class="hint"></div>'+
      '<div class="orisec">Which scripts run</div><div id="wgScrWhich"></div>'+
      '<div class="orisec">The player</div><div id="wgScrPlayer"></div>'+
      '<div class="orisec">Actors</div><div id="wgScrActors" class="hint"></div>'+
      '<div class="orisec">Lua console <span class="hint" id="wgScrConMode"></span></div>'+
      '<div id="wgScrConOut" style="max-height:140px;overflow:auto;font-family:var(--mono);font-size:11px;background:rgba(0,0,0,0.35);padding:2px 4px"></div>'+
      '<input class="fld" id="wgScrCon" placeholder="OpenMW\'s Lua console: luap, luag or luas, then Lua; exit() to leave" title="What OpenMW\'s console takes, sent to the player scripts\' onConsoleCommand (OpenMW\'s console/player.lua when the built-ins run). Up and Down recall what was typed." style="width:100%;font-family:var(--mono)">'+
      '<div class="orisec">What they did <button class="btn dim sm" id="wgScrClear">Clear</button></div><div id="wgScrLog" style="max-height:220px;overflow:auto;font-family:var(--mono);font-size:11px"></div></div>';
    if(typeof WgUI==='object' && WgUI.mount) WgUI.mount(d); else ($('#vpwrap')||document.body).appendChild(d);
    this._el=d;
    d.querySelector('#wgScrX').onclick=()=>this.setOn(false);
    d.querySelector('#wgScrPause').onclick=e=>{ this.paused=!this.paused; e.target.classList.toggle('pri', this.paused); e.target.textContent=this.paused? 'Resume' : 'Pause'; };
    d.querySelector('#wgScrStep').onclick=()=>{ this.frame(1/30); this.drawLive(); };
    d.querySelector('#wgScrReset').onclick=()=>{ this.reset(false); this.gather().then(()=>this.startLua()); };
    d.querySelector('#wgScrClear').onclick=()=>{ this.log=[]; this.drawLog(); };
    // The Lua console: Enter sends the line (74_wg_lua.js `consoleSend`); Up and Down go through what was sent.
    const con=d.querySelector('#wgScrCon'), hist=[]; let at=0;
    con.onkeydown=e=>{
      if(e.key==='Enter'){ const v=con.value; if(typeof WgLua==='object') WgLua.consoleSend(v); if(v.trim()) hist.push(v); at=hist.length; con.value=''; e.preventDefault(); }
      else if(e.key==='ArrowUp' && hist.length){ at=Math.max(0, at-1); con.value=hist[at]; e.preventDefault(); }
      else if(e.key==='ArrowDown' && hist.length){ at=Math.min(hist.length, at+1); con.value=hist[at]||''; e.preventDefault(); }
    };
    if(typeof WgLua==='object' && WgLua.conDraw) WgLua.conDraw();
    this.drawWhich();
    // Ctrl+click on an object activates it (OnActivate is true for its script's next frame).
    const R=App.R;
    if(R && R.cv && !this._actWired){
      this._actWired=true;
      R.cv.addEventListener('pointerdown', e=>{
        if(!this.on || !e.ctrlKey || e.button!==0) return;
        const hit=R.pickAt? R.pickAt(e.clientX, e.clientY) : null;
        const it=hit && hit.refKey? this.inst.get(hit.refKey) : null;
        if(it){ it._activate=true; this.say(it.script, 'do', 'activated ('+it.id+')'); }
        // The player activating anything ends its Invisibility (cancelInvis 0x52d200, cs-ghidra/archive/r52_followups.md 4).
        const P=hit && hit.refKey && this.actors.get('player');
        if(P && typeof WgMagic==='object') WgMagic.cancelInvis(this, P, 'it activates');
        if(hit && hit.refKey && typeof WgLua==='object' && WgLua.running) WgLua.activate(hit.refKey);
      }, true);
    }
    this.drawState();
  },
  /** Which scripts run: a switch for each of the scene's MWScripts and the load order's
   *  Lua scripts (and one for OpenMW's built-ins), a filter over both, and All/None for what
   *  the filter shows. A Lua change starts the Lua again; an MWScript change is at once. */
  /** Each row's errors and time a frame (Static 2026-11-23): a Lua script's from the engine's
   *  step (`WgLua.errs`, `.cost`), a file's its scripts' together, an MWScript's from the page. */
  drawBadges(){
    const box=this._el && this._el.querySelector('#wgScrWhich'); if(!box) return;
    const L=typeof WgLua==='object'? WgLua : null;
    for(const el of box.querySelectorAll('.wgBadge')){
      const [kind, ...rest]=String(el.dataset.bk||'').split('|'), key=rest.join('|');
      let err=0, ms=0;
      if(kind==='lua' && L){ err=L.errs.get(L.key(key))||0; ms=L.cost.get(L.key(key))||0; }
      else if(kind==='luafile' && L){ for(const p of (this._whichFiles && this._whichFiles.get(key))||[]){ err+=L.errs.get(L.key(p))||0; ms+=L.cost.get(L.key(p))||0; } }
      else if(kind==='mw'){ err=this.mwErr.get(key)||0; ms=this.mwCost.get(key)||0; }
      const t=(err? '⚠'+err+' ' : '')+(ms>=0.05? ms.toFixed(1)+' ms' : '');
      if(el.textContent!==t) el.textContent=t;
      el.style.color=err? 'var(--err)' : 'var(--tx3)';
      el.title=(err? err+' error'+(err===1? '' : 's')+' (see the log). ' : '')+(ms>=0.05? 'About '+ms.toFixed(2)+' ms a frame.' : '');
    }
  },
  async drawWhich(force){
    const box=this._el && this._el.querySelector('#wgScrWhich'); if(!box) return;
    if(!force && box.contains(document.activeElement) && document.activeElement.id==='wgWhichQ') return;   // not under the person typing
    const lua=typeof WgLua==='object'? await WgLua.scriptList() : [];
    const mw=[...new Set([...[...this.inst.values()].map(i=>String(i.script||'').toLowerCase()), ...[...this.globalRun.keys()]].filter(Boolean))].sort();
    const q=this._whichQ.toLowerCase();
    const show=t=>!q || t.toLowerCase().includes(q);
    const row=(kind, key, label, on, sub)=>wgEl('label',{class:'wgWhich',style:'display:flex;gap:6px;align-items:center;font-size:12px'},
      wgEl('input',{type:'checkbox','data-kind':kind,'data-key':key,checked:on}),
      wgEl('span',{style:'font-family:var(--mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap',title:key},label),
      sub? wgEl('span',{class:'hint'},sub) : null,
      // Wraithguard: its errors and its time a frame, filled by `drawBadges` (Static 2026-11-23).
      wgEl('span',{class:'wgBadge','data-bk':kind+'|'+key,style:'margin-left:auto;font-family:var(--mono);font-size:11px;white-space:nowrap'}));
    const h=[wgEl('div',{style:'display:flex;gap:4px;margin-bottom:4px'},wgEl('input',{id:'wgWhichQ',class:'inp',placeholder:'Filter scripts',style:'flex:1',value:this._whichQ}),
      wgEl('button',{class:'btn sm',id:'wgWhichAll',title:'Run every script the filter shows'},'All'),wgEl('button',{class:'btn sm',id:'wgWhichNone',title:'Run none of the scripts the filter shows'},'None'),
      wgEl('button',{class:'btn sm'+(this.whichByFile()? ' pri' : ''),id:'wgWhichByFile',title:'Turn Lua mods on and off by the .omwscripts (or .omwaddon) file that registers them, or one script at a time'},this.whichByFile()? 'By file' : 'By script'))];
    const luaRows=lua.filter(r=>show(r.path));
    const bi=typeof WgLua==='object' && !WgLua.isOff('@builtins');
    h.push(wgEl('div',{class:'hint'},'OpenMW Lua'));
    if(show('openmw built-ins @builtins')) h.push(row('lua', '@builtins', 'OpenMW\'s built-ins', bi, 'I.AI, activation, music, combat'));
    // MWSE mods (MWSE/mods/**/main.lua), all at once: their events, timers and core tes3 calls run on the scene.
    if(show('mwse mods @mwse')) h.push(row('lua', '@mwse', 'MWSE mods', typeof WgLua==='object' && !WgLua.isOff('@mwse'), 'main.lua: events, timers, core tes3'));
    /* By file (Static 2026-11-23: "can openmw lua mods be selected by its omwscripts file not the
       individual lua files as an alternative mode?"): one switch a content file that registers
       scripts, turning all of them on or off together; part-on shows as neither. */
    const byFile=this.whichByFile(), files=new Map();
    if(byFile){
      for(const r of lua) for(const f of (r.files&&r.files.length? r.files : ['(registered elsewhere)'])){ if(!files.has(f)) files.set(f, []); files.get(f).push(r.path); }
      this._whichFiles=files;
      h.push([...files.entries()].filter(([f, ps])=>show(f) || ps.some(show)).map(([f, ps])=>{
        const on=ps.filter(p=>!WgLua.isOff(p)).length;
        return row('luafile', f, f, on===ps.length, ps.length+' script'+(ps.length===1? '' : 's')+(on && on<ps.length? ', '+on+' on' : ''));
      }));
    }
    else h.push(luaRows.map(r=>row('lua', r.path, r.path.replace(/^scripts\//i, ''), !WgLua.isOff(r.path), r.flags.join(' '))));
    if(!lua.length) h.push(wgEl('div',{class:'hint'},(typeof WgLua==='object' && WgLua._note) || 'No registered Lua scripts.'));
    h.push(wgEl('div',{class:'hint',style:'margin-top:4px'},'MWScript (this scene)'));
    const mwRows=mw.filter(show);
    h.push(mwRows.length? mwRows.map(k=>row('mw', k, k, !this.mwOff.has(k), '')) : wgEl('div',{class:'hint'},'None in the scene.'));
    wgSet(box, h);
    const qi=box.querySelector('#wgWhichQ');
    qi.oninput=()=>{ this._whichQ=qi.value; clearTimeout(this._whichT); this._whichT=setTimeout(()=>this.drawWhich(true).then(()=>{ const n=box.querySelector('#wgWhichQ'); if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }), 150); };
    // A file part-on is shown as neither.
    if(byFile) box.querySelectorAll('input[data-kind=luafile]').forEach(cb=>{ const ps=files.get(cb.dataset.key)||[]; const on=ps.filter(p=>!WgLua.isOff(p)).length; cb.indeterminate=on>0 && on<ps.length; });
    const set=(kind, keys, on)=>{
      if(!keys.length) return;
      /* Wraithguard (Static 2026-11-23): a Lua script turned on brings what it needs - the scripts
         that provide the interfaces its mod uses (`lua_deps`), OpenMW's built-ins among them. */
      if(on && (kind==='lua' || kind==='luafile') && typeof WgLua==='object'){
        const ps=kind==='luafile'? [].concat(...keys.map(k=>files.get(k)||[])) : keys;
        WgLua.withNeeds(ps).then(([, why])=>{
          const more=[...new Set(why.map(w=>w[2]))].filter(p=>WgLua.isOff(p));
          if(!more.length) return;
          WgLua.setOff(more, false);
          for(const [who, iface, by] of why) if(more.includes(by)) this.say('', 'do', 'also turned on '+(by==='@builtins'? 'OpenMW\'s built-ins' : by.replace(/^scripts\//i, ''))+': '+who.replace(/^scripts\//i, '')+' uses I.'+iface);
          this.drawWhich(true);
        }).catch(()=>{});
      }
      // A file stands for the scripts it registers.
      if(kind==='luafile'){ const ps=[].concat(...keys.map(k=>files.get(k)||[])); if(ps.length) WgLua.setOff(ps, !on); this.say('', 'do', (on? 'turned on ' : 'turned off ')+(keys.length===1? keys[0] : keys.length+' files')+' ('+ps.length+' script'+(ps.length===1? '' : 's')+')'+(WgLua.running? ' (the Lua starts again)' : '')); return; }
      if(kind==='lua') WgLua.setOff(keys, !on);
      else{ for(const k of keys){ if(on) this.mwOff.delete(k); else this.mwOff.add(k); } try{ localStorage.setItem('wgMwOff', JSON.stringify([...this.mwOff])); }catch(_){ } }
      this.say('', 'do', (on? 'turned on ' : 'turned off ')+(keys.length===1? keys[0].replace('@builtins', 'OpenMW\'s built-ins') : keys.length+' scripts')+(kind==='lua' && WgLua.running? ' (the Lua starts again)' : ''));
    };
    box.querySelectorAll('input[type=checkbox]').forEach(cb=>cb.onchange=()=>{ set(cb.dataset.kind, [cb.dataset.key], cb.checked); if(cb.dataset.kind==='luafile') this.drawWhich(true); });
    this.drawBadges();
    const all=on=>{
      const shownLua=[...box.querySelectorAll('input[data-kind=lua]')].map(c=>c.dataset.key);
      const shownFiles=[...box.querySelectorAll('input[data-kind=luafile]')].map(c=>c.dataset.key);
      const shownMw=[...box.querySelectorAll('input[data-kind=mw]')].map(c=>c.dataset.key);
      set('lua', shownLua, on); set('luafile', shownFiles, on); set('mw', shownMw, on); this.drawWhich(true);
    };
    box.querySelector('#wgWhichAll').onclick=()=>all(true);
    box.querySelector('#wgWhichNone').onclick=()=>all(false);
    box.querySelector('#wgWhichByFile').onclick=()=>{ try{ localStorage.setItem('wgWhichByFile', this.whichByFile()? '0' : '1'); }catch(_){ } this.drawWhich(true); };
  },
  /** Whether Which scripts run lists the Lua mods by the files that register them (kept). */
  whichByFile(){ try{ return localStorage.getItem('wgWhichByFile')==='1'; }catch(_){ return false; } },
  /** The game state drawn again - gathered up, at most every 400 ms, and held while the
   *  pointer is over it (Static, 2026-11-19: "part above journal below globals wont scroll"):
   *  a script that does something every frame redrew it every frame, and a list rebuilt under
   *  the wheel never scrolls. Drawn once the pointer leaves. */
  drawState(){
    if(typeof setTimeout!=='function'){ this.drawStateNow(); return; }   // no clock to wait on
    this._stateDue=true;
    if(this._stateT) return;
    const go=()=>{
      this._stateT=0;
      if(!this._stateDue) return;
      const box=this._el && this._el.querySelector('#wgScrState');
      if(box && box.matches && box.matches(':hover')){ this._stateT=setTimeout(go, 400); return; }
      this._stateDue=false;
      this.drawStateNow();
    };
    const since=performance.now()-(this._stateAt||0);
    if(since>=400){ this._stateAt=performance.now(); go(); }
    else this._stateT=setTimeout(()=>{ this._stateAt=performance.now(); go(); }, 400-since);
  },
  drawStateNow(){
    const box=this._el && this._el.querySelector('#wgScrState'); if(!box) return;
    if(box.contains(document.activeElement)) return;   // not under the person typing
    /* Drawn again as the scripts change things: the globals list keeps where it was
       scrolled and what it was filtered by (Static, 2026-11-03: "cant scroll down the
       first inner window it resets to top when I try"). */
    const oldG=box.querySelector('#wgScrGlobals'), keepTop=oldG? oldG.scrollTop : 0;
    const oldF=box.querySelector('#wgScrGF'), keepF=oldF? oldF.value : '';
    const S=this.state, row=(label, ...input)=>wgEl('div',{class:'orirow'},wgEl('span',{class:'k'},label),wgEl('span',{class:'v'},input));
    const h=[row('Day / month / year',wgEl('input',{class:'fld',type:'number','data-st':'day',value:S.day,style:'width:52px'}),' ',wgEl('input',{class:'fld',type:'number','data-st':'month',value:S.month,style:'width:44px'}),' ',wgEl('input',{class:'fld',type:'number','data-st':'year',value:S.year,style:'width:60px'}))];
    h.push(row('Game',wgEl('button',{class:'btn sm',id:'wgScrSave',title:'A save\'s globals, journal and what the player carries'},'From a save…')));
    h.push(row('Globals',wgEl('input',{class:'fld',id:'wgScrGF',placeholder:'Filter',style:'width:100%'})),wgEl('div',{id:'wgScrGlobals',style:'max-height:160px;overflow:auto'}));
    h.push(row('Journal',wgEl('input',{class:'fld',id:'wgScrJId',placeholder:'Quest id',style:'width:110px'}),' ',wgEl('input',{class:'fld',type:'number',id:'wgScrJIx',placeholder:'Index',style:'width:60px'}),' ',wgEl('button',{class:'btn sm',id:'wgScrJSet'},'Set')));
    h.push(wgEl('div',{class:'hint'},[...S.journal].map(([k,v])=>k+' '+v).join(' · ')));
    h.push(row('Fight on sight',wgEl('label',{title:'An actor whose fight score reaches 100 against the player (the camera) within 7168 units starts combat, as Morrowind.exe does. Off by default: a mod that sets Fight high makes a town hostile.'},wgEl('input',{type:'checkbox',id:'wgScrFightNear',checked:typeof WgAI==='object' && WgAI.fightNear}),' by proximity')));
    h.push(row('Head tracking',wgEl('label',{title:'Actors turn their heads to the nearest other actor or the camera within 400 units (200 in a room), in front of them, as Morrowind.exe does.'},wgEl('input',{type:'checkbox',id:'wgScrHeadTrack',checked:typeof WgAI==='object' && WgAI.headTrack}),' look at the nearest')));
    // The Preview has no player effects: two switches stand in for them in the game's greeting and fight tests (77_wg_ai.js `playerUnseen`).
    h.push(row('Player invisible',wgEl('label',{title:'Test switch: the player has Invisibility. Models the game\'s greeting and fight tests, which fail for an invisible player: no actor greets it, and no fight starts on sight. With the magic layer (93_wg_magic.js) on the page, the player\'s own effects count too.'},wgEl('input',{type:'checkbox',id:'wgScrPInvis',checked:typeof WgAI==='object' && WgAI.playerInvisible}),' Invisibility on')));
    h.push(row('Player Chameleon %',wgEl('input',{class:'fld',type:'number',id:'wgScrPCham',min:'0',max:'100',step:'1',value:typeof WgAI==='object'? WgAI.playerChameleon : 0,style:'width:60px',title:'Test switch: the player\'s Chameleon magnitude, 0 to 100. Models the game\'s greeting and fight tests: above 74 no actor greets the player and no fight starts on sight. With the magic layer (93_wg_magic.js) on the page, the player\'s own effects count too.'})));
    // The player's stealth for the sneak roll (77_wg_ai.js `sneakNoticed`, cs-ghidra/archive/r50_stealth.md 1): Ctrl in the walking body sneaks too.
    const ps=typeof WgAI==='object'? WgAI.playerStealth : null, sf=(k, w, tip)=>wgEl('input',{class:'fld',type:'number','data-pst':k,min:'0',max:k==='fatigue'? '1' : '1000',step:k==='fatigue'? '0.05' : '1',value:ps? ps[k] : 0,style:'width:'+w+'px',title:tip});
    h.push(row('Player stealth',wgEl('label',{title:'Test switch: the player sneaks (the walking body does with Ctrl held). The game\'s sneak roll (a look at the player, an arrest walk to a hidden one) is the player\'s term less the observer\'s: Sneak x fSneakSkillMult + 0.2 Agility + 0.1 Luck, the boots\' weight x fSneakBootMult, the fatigue term, the distance, Chameleon and Invisibility, against the observer\'s Sneak, Agility, Luck, Blind and facing. Not sneaking, with no Chameleon, the roll never hides the player.'},wgEl('input',{type:'checkbox','data-pst':'sneaking',checked:!!(ps && ps.sneaking)}),' sneaking'),' ',sf('sneak', 52, 'Sneak skill'),' ',sf('agility', 52, 'Agility'),' ',sf('luck', 52, 'Luck'),' ',sf('boots', 52, 'Weight of the boots'),' ',sf('fatigue', 52, 'Fatigue as a fraction of its most, 0 to 1')));
    // The player's werewolf form (its flag bit 10): the Preview has no transformation (77_wg_ai.js `playerWerewolf`). The known
    // werewolf state is the Global PCKnownWerewolf, in the list above.
    h.push(row('Player werewolf',wgEl('label',{title:'Test switch: the player is in werewolf form. Models the AI\'s werewolf rules (cs-ghidra/archive/r42_fight.md 2.1-2.2): an NPC below iWereWolfLevelToAttack flees it with iWereWolfFleeMod, and a fighter whose flee score is above 100 flees even when it does not win. Being a known werewolf is the Global PCKnownWerewolf.'},wgEl('input',{type:'checkbox',id:'wgScrPWolf',checked:typeof WgAI==='object' && WgAI.playerWerewolf}),' in werewolf form')));
    // The bounty (GetPCCrimeLevel): what the guards' confront reads (cs-ghidra/archive/r42_fight.md 1.2; 77_wg_ai.js `alarmScore`).
    h.push(row('Player bounty',wgEl('input',{class:'fld',type:'number','data-st':'pcBounty',min:'0',step:'1',value:String(this.bounty()),style:'width:70px',title:'The player\'s bounty (crime level), as SetPCCrimeLevel, ModPCCrimeLevel and PayFine leave it. At iCrimeThreshold (100) or more an NPC with Alarm may come to arrest the player (Alarm + a tenth of the bounty at 100 or more); at 10 times that it attacks. Scripts → From a save reads the save\'s.'})));
    h.push(row('Arrest dialogue',wgEl('button',{class:'btn sm',id:'wgScrResist',title:'The game opens a dialogue when a guard reaches the player to arrest it; the Preview has no window for it yet, so it counts as dismissed and the guard attacks. Resist arrest is that dialogue\'s choice, taken early: the bounty stays and a guard walking up attacks on its next frame. Paying the fine or going to jail is a bounty of 0 (PayFine, or the field above) before the guard reaches the player.'},'Resist arrest'),' ',wgEl('span',{class:'hint'},[...this.actors.values()].filter(A=>A._arrest && !A.dead).map(A=>A.id+' is coming').join(', ') || (this.state.pcBountySuspended? 'bounty suspended' : ''))));
    if(this.topics.size) h.push(row('Topics added',wgEl('span',{class:'hint'},[...this.topics].join(', '))));
    wgSet(box, h);
    this.drawPlayer();
    // A bounty typed here is a new crime as far as the guards go: the player's bounty-suspended byte is cleared, as a
    // witnessed crime clears it (0x530fb0, cs-ghidra/archive/r48_guards.md 2).
    box.querySelectorAll('[data-st]').forEach(i=>i.onchange=()=>{ S[i.dataset.st]=Math.trunc(+i.value||0); if(i.dataset.st==='pcBounty' && S.pcBounty>0) S.pcBountySuspended=false; });
    const rs=box.querySelector('#wgScrResist'); if(rs) rs.onclick=()=>{ this.resistArrest(); this.drawState(); };
    box.querySelector('#wgScrSave').onclick=()=>this.fromSave();
    box.querySelector('#wgScrHeadTrack').onchange=e=>{ if(typeof WgAI==='object') WgAI.setHeadTrack(e.target.checked); };
    box.querySelector('#wgScrFightNear').onchange=e=>{ if(typeof WgAI==='object') WgAI.setFightNear(e.target.checked); };
    box.querySelector('#wgScrPInvis').onchange=e=>{ if(typeof WgAI==='object') WgAI.setPlayerInvisible(e.target.checked); };
    box.querySelectorAll('[data-pst]').forEach(i=>i.onchange=()=>{ if(typeof WgAI==='object'){ const o={}; o[i.dataset.pst]=i.type==='checkbox'? i.checked : +i.value; WgAI.setPlayerStealth(o); i.value=i.type==='checkbox'? i.value : WgAI.playerStealth[i.dataset.pst]; } });
    box.querySelector('#wgScrPWolf').onchange=e=>{ if(typeof WgAI==='object') WgAI.setPlayerWerewolf(e.target.checked); };
    box.querySelector('#wgScrPCham').onchange=e=>{ if(typeof WgAI==='object'){ WgAI.setPlayerChameleon(e.target.value); e.target.value=WgAI.playerChameleon; } };
    const drawG=()=>{
      const f=(box.querySelector('#wgScrGF').value||'').toLowerCase();
      const list=[...S.globals.entries()].filter(([k])=>!f || k.includes(f)).sort((a,b)=>a[0]<b[0]?-1:1).slice(0, 200);
      const g=box.querySelector('#wgScrGlobals');
      wgSet(g, list.length? list.map(([k,v])=>wgEl('div',{class:'orirow'},wgEl('span',{class:'k',title:v.kind==='f'? 'float' : v.kind==='l'? 'long' : 'short'},v.name),
        wgEl('span',{class:'v'},wgEl('input',{class:'fld',type:'number',step:'any','data-g':k,value:Number(v.v),style:'width:90px'})))) : wgEl('div',{class:'hint'},'No global matches.'));
      g.querySelectorAll('[data-g]').forEach(i=>i.onchange=()=>{ const v=S.globals.get(i.dataset.g); if(v) v.v=v.kind==='f'? +i.value||0 : Math.trunc(+i.value||0); });
    };
    box.querySelector('#wgScrGF').value=keepF;
    box.querySelector('#wgScrGF').oninput=drawG;
    box.querySelector('#wgScrJSet').onclick=()=>{
      const id=(box.querySelector('#wgScrJId').value||'').trim().toLowerCase(); if(!id) return;
      S.journal.set(id, Math.trunc(+box.querySelector('#wgScrJIx').value||0)); this.drawStateNow();
    };
    drawG();
    box.querySelector('#wgScrGlobals').scrollTop=keepTop;
  },
  drawLive(){
    const box=this._el && this._el.querySelector('#wgScrLive'); if(!box) return;
    const by=new Map();
    for(const it of this.inst.values()) by.set(it.script, (by.get(it.script)||0)+1);
    const bad=[...this.parsed].filter(([,p])=>p.error && p.error!=='loading').map(([k])=>k);
    wgSet(box, (this.inst.size+' object'+(this.inst.size===1?'':'s')+' with scripts, '+this.globalRun.size+' global script'+(this.globalRun.size===1?'':'s')+
      ' ('+[...this.globalRun.keys()].slice(0, 8).join(', ')+(this.globalRun.size>8? '…' : '')+'). ')+
      (this.disabled.size? this.disabled.size+' disabled. ' : '')+(this.moved.size? this.moved.size+' moved. ' : '')+(this.placed.length? this.placed.length+' placed. ' : ''),
      bad.length? [wgEl('br'), 'Not run: '+bad.slice(0, 6).join(', ')] : null);
    if(typeof WgLua==='object'){
      const st=WgLua.status(), n=x=>x+' ';
      box.append(wgEl('br'), st? 'OpenMW Lua on '+WgLua.backend.replace(/ - .*/, '')+': '+n(st.global)+'global, '+n(st.player)+'player and '+st['local']+' object script'+(st['local']===1?'':'s')+(st.mwse? ', '+st.mwse+' MWSE mod'+(st.mwse===1?'':'s') : '')+(st.timers? ', '+st.timers+' timer'+(st.timers===1?'':'s')+' waiting' : '')+'.'+
        (st.failing && st.failing.length? ' Failing: '+[].concat(st.failing).slice(0, 6).join(', ') : '')+(WgLua.note? ' '+WgLua.note : '') :
        'OpenMW Lua: '+(WgLua.note||(WgLua.running? 'starting…' : 'not running.')));
      let dir=''; try{ dir=localStorage.getItem('wgOpenMWDir')||''; }catch(_){ }
      box.append(' ', wgEl('button',{class:'btn sm',id:'wgScrOmw',title:'The OpenMW folder (the one with openmw.exe): its LuaJIT runs the scripts and its built-in scripts (AI, activation, music, combat) run with them'+(dir? '. Now: '+dir : '')},'OpenMW folder…'),
        ...(WgLua.resources? [' ', wgEl('span',{class:'hint'},'Built-ins from '+WgLua.resources)] : []));
      const ob=box.querySelector('#wgScrOmw'); if(ob) ob.onclick=()=>WgLua.chooseOpenMW();
    }
    const ab=this._el.querySelector('#wgScrActors');
    if(ab){
      const AIN={wander:'wandering', travel:'traveling', follow:'following', escort:'escorting', activate:'going to activate'};
      // Those with an AI package first, nearest the camera first, with what each is doing now.
      const cam=this.posOf({player:true}), far=A=>{ const p=this.posOf(A.t); return Math.hypot(p[0]-cam[0], p[1]-cam[1]); };
      const all=[...this.actors.values()].filter(A=>A.key!=='player');
      all.sort((a, b)=>(!!b.ai-!!a.ai) || (far(a)-far(b)));
      const rows=all.slice(0, 40).map(A=>{
        let what=A.dead? 'dead' : A.combat? 'fighting '+(A.combat.player? 'the player' : A.combat.id) : A.ai && !A.ai.done? AIN[A.ai.kind]+(A.ai.who? ' '+(A.ai.who.player? 'the player' : A.ai.who.id) : '') : A.ai? A.ai.kind+' done' : '';
        if(A.ai && !A.ai.done && A.ai.kind==='wander') what+=' '+Math.round(A.ai.range)+(A._state? ' ('+A._state+')' : '');
        if(A.ai){ const r=this.refOf(A.t), p=this.posOf(A.t); if(r && r.pos) what+=', moved '+Math.round(Math.hypot(p[0]-r.pos[0], p[1]-r.pos[1]))+(App._liveRefs && App._liveRefs.has(A.key)? '' : ' (not drawn live)'); }
        return wgEl('div',null,A.id+(A.tag==='CONT'? '' : ': '+Math.max(0, Math.round(A.hp))+'/'+Math.round(A.max[0])+' health')+(what? ', '+what : '')+
          (A.anim? ', playing '+A.anim.group : '')+(A.spells && A.spells.size? ', '+A.spells.size+' spell'+(A.spells.size===1? '' : 's') : '')+(A.items.size? ', carries '+A.items.size+' kinds' : ''));
      });
      wgSet(ab, rows.length? rows : 'None yet: an actor is listed once a script asks about it.');
    }
    const pa=this.actors.get('player');
    if(pa && this._el.querySelector('#wgScrPlayer [data-pf="hp"]') && Math.round(+this._el.querySelector('#wgScrPlayer [data-pf="hp"]').value)!==Math.round(pa.hp)) this.drawPlayer();
  },
  /** The player's health and what they carry: what `GetItemCount` and combat read. */
  drawPlayer(){
    const box=this._el && this._el.querySelector('#wgScrPlayer'); if(!box || box.contains(document.activeElement)) return;
    const A=this.actorOf({player:true});
    wgSet(box,
      wgEl('div',{class:'orirow'},wgEl('span',{class:'k'},'Health / magicka / fatigue'),wgEl('span',{class:'v'},
        ['hp','mp','fp'].map((f,i)=>[i? ' ' : null, wgEl('input',{class:'fld',type:'number','data-pf':f,value:String(Math.round(A[f])),style:'width:52px'})]))),
      wgEl('div',{class:'orirow'},wgEl('span',{class:'k'},'Carries'),wgEl('span',{class:'v'},
        wgEl('input',{class:'fld',id:'wgScrPItem',placeholder:'Item id',style:'width:110px'}),' ',
        wgEl('input',{class:'fld',type:'number',id:'wgScrPN',value:'1',style:'width:52px'}),' ',
        wgEl('button',{class:'btn sm',id:'wgScrPAdd'},'Set'))),
      wgEl('div',{class:'hint'},[...A.items].map(([k, n])=>k+' ×'+n).join(' · ')||'Nothing.',A.dead? [' ',wgEl('b',null,'Dead.')] : null));
    box.querySelectorAll('[data-pf]').forEach(i=>i.onchange=()=>{ A[i.dataset.pf]=+i.value||0; if(A.dead && A.hp>0) A.dead=false; });
    box.querySelector('#wgScrPAdd').onclick=()=>{
      const id=(box.querySelector('#wgScrPItem').value||'').trim().toLowerCase(); if(!id) return;
      const n=Math.max(0, Math.trunc(+box.querySelector('#wgScrPN').value||0));
      if(n) A.items.set(id, n); else A.items.delete(id);
      this.drawPlayer();
    };
  },
  /** A MessageBox's buttons, waiting for the person: the choice is that script's next
   *  GetButtonPressed. */
  drawMsg(){
    // Play: the buttons as the game's MessageBox menu (95_wg_play_menus.js).
    if(typeof WgMenus==='object') WgMenus.message(this.msg, i=>this.choose(i));
    const box=this._el && this._el.querySelector('#wgScrMsg'); if(!box) return;
    const m=this.msg;
    box.hidden=!m;
    if(!m){ box.innerHTML=''; return; }
    wgSet(box, wgEl('div',{class:'orisec'},m.run.script+' asks'), wgEl('div',{style:'margin:4px 0'},m.text),
      m.buttons.map((b, i)=>[i? ' ' : null, wgEl('button',{class:'btn sm'+(i? '' : ' pri'),'data-b':i},b)]));
    box.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>this.choose(+b.dataset.b));
  },
  choose(i){
    const m=this.msg; if(!m) return;
    m.run._button=i; this.msg=null; this.drawMsg();
    this.say(m.run.script, 'do', 'chose '+m.buttons[i]);
  },
  /** The log drawn again as `drawState` is: gathered up, held while the pointer is over it. */
  drawLog(){
    if(typeof setTimeout!=='function'){ this.drawLogNow(); return; }
    this._logDue=true;
    if(this._logT) return;
    const go=()=>{
      this._logT=0;
      if(!this._logDue) return;
      const box=this._el && this._el.querySelector('#wgScrLog');
      if(box && box.matches && box.matches(':hover')){ this._logT=setTimeout(go, 400); return; }
      this._logDue=false; this._logAt=performance.now();
      this.drawLogNow();
    };
    const since=performance.now()-(this._logAt||0);
    if(since>=400) go(); else this._logT=setTimeout(go, 400-since);
  },
  drawLogNow(){
    const box=this._el && this._el.querySelector('#wgScrLog'); if(!box) return;
    const col={do:'', warn:'color:var(--warn)', error:'color:var(--err)', skip:'opacity:0.6'};
    wgSet(box, this.log.slice(-200).reverse().map(l=>wgEl('div',{style:col[l.kind]||''},l.script+': '+l.text,l.n>1? [' ',wgEl('span',{class:'hint'},'×'+l.n)] : null)));
  },
};
/* The 177 Get / Set / Mod functions of the attribute, skill and effect-slot families (cs-ghidra/archive/r43_script.md 3), named in the
   language's tables: `FAMILY` gives each its kind, slot and form (`famGet`, `famSet`). */
WgScripts.FAMILY=Object.create(null);
for(const [kind, list] of [['attr', WgScripts.ATTRS], ['skill', WgScripts.SKILLS], ['slot', WgScripts.SLOTS]]){
  list.forEach((n, i)=>{
    for(const op of ['get', 'set', 'mod']) WgScripts.FAMILY[op+n]={kind, i, op};
    WgScripts.EXPR['get'+n]=0; WgScripts.STMT['set'+n]=1; WgScripts.STMT['mod'+n]=1;
  });
}
WgScripts.STMT.setlevel=1;
