/* Wraithguard, 19_wg_codepatch.js. The Preview's Code Patch switches.

   The Morrowind Code Patch changes how the game behaves in places the Preview models. Each
   fix it changes has a switch of its own, and every switch starts off, which is the unpatched
   game. There is no guessing from the game's exe: a patched exe differs with every set of
   fixes chosen, so a match on it would be wrong more often than not. The switches are saved
   with the rest of the Preview's settings (19_settings.js), one viewport key each.

   `on(n)` is how the behavior asks; `note(n, unpatched)` is the line a script note ends with,
   so a warning says which game it describes and where to change it. The fix numbers are the
   Code Patch's own (its feature list); which functions each fix changes, and what the unpatched game does there, is in
   cs-ghidra/code_patch.md (read from one exe per fix). */
const WgCodePatch={
  /* [fix, viewport key, label, what it changes]. Only fixes whose behavior the Preview
     actually models are here; a switch that changed nothing would mislead. */
  FIXES:[
    [18,  'mcp_exhaust',    'Exhaust NPCs with Damage Fatigue', 'Damage Fatigue goes on below 0 fatigue and can knock an actor out (unpatched: it stops at 0; a Drain Fatigue has no floor either way).'],
    [20,  'mcp_magnitude',  'Spell magnitude', 'A variable magnitude reaches its top value as often as any other (unpatched: the top value needs one draw in 32768).'],
    [21,  'mcp_dispel',     'Dispel', 'Each Dispel gets one try at its rolled magnitude and nothing carries over to the next, the Code Patch\'s rule, not the game\'s (unpatched: one chance shared by every Dispel in the game, grown each frame a Dispel runs by its magnitude x the frame\'s seconds cut to a whole number and never reset, so a weak one with a duration adds nothing and a second strong one is certain).'],
    [24,  'mcp_npc_potions','NPC potion use AI', 'An NPC waits a little between two potions and also drinks Restore or Fortify Magicka under half magicka (unpatched: a potion at every decision, health and fatigue kinds only).'],
    [25,  'mcp_blind',      'Blind', 'A blinded player hits worse by the magnitude (unpatched: better by it; everyone else hits worse in both).'],
    [33,  'mcp_training',   'Training price and stats', 'Training goes by your skill without what is fortified or drained on it, and a trainer no better than you refuses (unpatched: by the skill as it stands, and an equal trainer still teaches).'],
    [38,  'mcp_load_sounds','Load interface gameplay sounds', 'An armor hit always plays at the master and effects sliders x (200 + 50 x the swing) / 250 (unpatched: at full volume, whatever the sliders, when the armor took at least twice what was left). Play models only this part of the fix.'],
    [40,  'mcp_fist_str',   'Strength-based hand to hand', 'Hand to hand damage is scaled by Strength / 40 (unpatched: the skill alone).'],
    [46,  'mcp_drop',       'PlaceAt Drop fix', 'A script\'s Drop puts the thing where the actor stands (unpatched: where the ray through the middle of the screen meets the world, whoever drops it).'],
    [72,  'mcp_blight_disease','Blight storm disease fix', 'A blight storm never gives you a blight disease (unpatched: each frame of it can add one to your spells).'],
    [73,  'mcp_race_speed', 'Racial variation in speed', 'An NPC\'s walk and run speed no longer carry its race\'s weight (unpatched: a heavier race covers more ground).'],
    [74,  'mcp_spell_fatigue','Spell-casting fatigue', 'A cast costs (fFatigueSpellBase + fFatigueSpellMult x burden / capacity) x its cost in fatigue (unpatched: the base multiplies, base x mult x burden / capacity x its cost).'],
    [95,  'mcp_stopsound',  'Voiceover script functions', 'StopSound stops only the sound named (unpatched: every sound and voice on the object).'],
    [96,  'mcp_reach',      'Weapon reach issues', 'A weapon\'s reach under 1 counts as it is, and bare hands always have their own reach (unpatched: under 1 counts as 1, and so do your bare hands while a spell is chosen).'],
    [112, 'mcp_disintegrate','Disintegrate', 'Disintegrate Weapon and Armor take magnitude x duration off the piece at once, a weapon as new too (unpatched: a whole number each frame, so a small one takes nothing at usual frame rates, and a weapon as new is never touched).'],
    [119, 'mcp_crea_voice', 'Creature voiceover', 'Creatures say Attack voice lines made for them as they enter a fight and swing (unpatched: only NPCs do).'],
    [132, 'mcp_playgroup',  'Improved animation support', 'PlayGroup and LoopGroup play on the whole body (unpatched: an NPC\'s lower body only).'],
    [134, 'mcp_npc_minor',  'NPC minor behavior fixes', 'A fleeing actor stands once fFleeDistance from its foe, whatever the foe fights with, and an AIActivate package ends once it has activated (unpatched: it stands just out of the foe\'s melee reach and never from a bow or a spell, and AIActivate never ends).'],
    [141, 'mcp_expr_parser','Script expression parser fix', 'A script\'s Random reads its maximum whole, and the rest of a set, if or while after it is kept (unpatched: under 256 everything after it is lost, in an if or while the comparison too, so the test is true whenever the roll is not 0; a maximum with one of the low bytes 65 66 68 70 71 76 77 79 82 83 84 rolls 0 to 1023 + that byte; a multiple of 256 is a divide fault).'],
    [143, 'mcp_getangle',   'Get/SetAngle enhancement', 'GetAngle on an actor reads the way it faces now (unpatched: its placed rotation).'],
    [155, 'mcp_sneak_boots','Sneaking boots penalty', 'Armored boots weigh on your sneaking (unpatched: only shoes do).'],
    [164, 'mcp_global_var', 'Reading vars from a global script', 'id.var on a running global script reads that script\'s local (unpatched: the reading script\'s own local in its place).'],
    [190, 'mcp_const_ench', 'Constant effects after combat', 'An NPC\'s worn constant-effect enchantments stay on once its first fight starts (unpatched: they come off as each fight ends).'],
    [175, 'mcp_moveworld',  'MoveWorld Z fix', 'MoveWorld Z moves its speed per second (unpatched: speed plus the frame time, every frame).'],
    [192, 'mcp_area_down',  'Spell area hit detection', 'A spell\'s area also reaches actors knocked down or out (unpatched: only those that can act).'],
  ],
  /** Tests (and a caller with no page) set a fix here; it wins over the checkbox. */
  forced:{},
  id(n){ return 'p_mcp'+n; },
  on(n){
    if(Object.prototype.hasOwnProperty.call(this.forced, n)) return !!this.forced[n];
    const e=typeof document!=='undefined' && typeof document.getElementById==='function' && document.getElementById(this.id(n));
    return !!(e && e.checked);
  },
  /** The end of a note about an unpatched-game behavior: which game the Preview is showing. */
  note(n){
    return this.on(n)? ' (the Preview has the Code Patch\'s fix '+n+' switched on, so it shows the patched game)'
                     : ' (the Morrowind Code Patch\'s fix '+n+' changes this; switch it on under Preview > Code Patch to see the patched game)';
  },
  /** A Script Edit or Verify finding about an unpatched-game bug ends "(fix n)" or "(Code Patch fix n)"; when n
   *  has a switch here, say which game the Preview is showing, so the note and the Preview can be told apart. */
  annotate(msg){
    const m=/\((?:Code Patch )?fix (\d+)\)/.exec(String(msg||''));
    if(!m || !this.FIXES.some(([n])=>n===+m[1])) return msg;
    return msg+(this.on(+m[1])? ' The Preview shows the patched game (fix '+m[1]+' switched on).'
                              : ' The Preview shows the unpatched game; switch fix '+m[1]+' on under Preview > Code Patch to see it patched.');
  },
  /** The settings' rows: [setting, selector, kind] and [viewport key, selector, kind]. The first is the opt-in "Follow
   *  the Code Patch's record" (`fromRecord`). */
  settingKeys(){ return [['mcpFollow', '#p_mcp_follow', 'bool']].concat(this.FIXES.map(([n])=>['mcp'+n, '#'+this.id(n), 'bool'])); },
  nativeKeys(){ return [['mcp_follow', '#p_mcp_follow', 'bool']].concat(this.FIXES.map(([n, key])=>[key, '#'+this.id(n), 'bool'])); },
  /** At a connect (13_mo2.js): when "Follow the Code Patch's record" is on and the setup's game folder has the Code
   *  Patch's record (`mcpatch\installed`, `viewcore::mge::mcp_features`), each switch is set to whether the record says
   *  that feature was applied. The switches' numbers are the Code Patch's own feature numbers, the ones its record
   *  keeps, so the match is by number. Never read from the exe's bytes: every set of fixes makes a different exe. Off,
   *  or with no record, the switches stay as the person set them. Returns how many switches changed, or null when it
   *  did nothing. */
  fromRecord(applied){
    if(!Array.isArray(applied)) return null;
    const f=typeof document!=='undefined' && typeof document.getElementById==='function' && document.getElementById('p_mcp_follow');
    if(!(f && f.checked)) return null;
    const have=new Set(applied.map(Number));
    let changed=0;
    for(const [n] of this.FIXES){
      const box=document.getElementById(this.id(n)); if(!box) continue;
      const want=have.has(n);
      if(box.checked!==want){ box.checked=want; changed++; box.dispatchEvent(new Event('change', {bubbles:true})); }
    }
    return changed;
  },
  /** The rows of the Preview's Code Patch section, built once into `#mcpRows`. */
  build(){
    const host=typeof document!=='undefined' && typeof document.getElementById==='function' && document.getElementById('mcpRows');
    if(!host || host.childElementCount) return;
    const rows=[['p_mcp_follow', 'Follow the Code Patch\'s record', 'At each connect, set every switch below to what the Code Patch\'s own record beside Morrowind.exe says it applied (mcpatch\\installed). Off: the switches stay as you set them.']]
      .concat(this.FIXES.map(([n, , label, what])=>[this.id(n), label+' ('+n+')', what]));
    for(const [id, label, what] of rows){
      const row=document.createElement('div'); row.className='row';
      const l=document.createElement('label'); l.textContent=label; l.title=what;
      const ctl=document.createElement('div'); ctl.className='ctl';
      const sw=document.createElement('label'); sw.className='sw';
      const box=document.createElement('input'); box.type='checkbox'; box.id=id;
      const tr=document.createElement('span'); tr.className='tr';
      sw.append(box, tr); ctl.append(sw); row.append(l, ctl); host.append(row);
    }
  },
};
WgCodePatch.build();
