/* Wraithguard, 19_wg_codepatch.js. The Preview's Code Patch switches.

   The Morrowind Code Patch changes how the game behaves in places the Preview models. Each
   fix it changes has a switch of its own, and every switch starts off, which is the unpatched
   game. There is no guessing from the game's exe: a patched exe differs with every set of
   fixes chosen, so a match on it would be wrong more often than not. The switches are saved
   with the rest of the Preview's settings (19_settings.js), one viewport key each.

   `on(n)` is how the behavior asks; `note(n, unpatched)` is the line a script note ends with,
   so a warning says which game it describes and where to change it. The fix numbers are the
   Code Patch's own (its feature list), and what each switch changes is in cs-ghidra/r40.md. */
const WgCodePatch={
  /* [fix, viewport key, label, what it changes]. Only fixes whose behavior the Preview
     actually models are here; a switch that changed nothing would mislead. */
  FIXES:[
    [20,  'mcp_magnitude',  'Spell magnitude', 'A variable magnitude reaches its top value as often as any other (unpatched: the top value needs one draw in 32768).'],
    [40,  'mcp_fist_str',   'Strength-based hand to hand', 'Hand to hand damage is scaled by Strength / 40 (unpatched: the skill alone).'],
    [73,  'mcp_race_speed', 'Racial variation in speed', 'An NPC\'s walk and run speed no longer carry its race\'s weight (unpatched: a heavier race covers more ground).'],
    [95,  'mcp_stopsound',  'Voiceover script functions', 'StopSound stops only the sound named (unpatched: every sound and voice on the object).'],
    [132, 'mcp_playgroup',  'Improved animation support', 'PlayGroup and LoopGroup play on the whole body (unpatched: an NPC\'s lower body only).'],
    [143, 'mcp_getangle',   'Get/SetAngle enhancement', 'GetAngle on an actor reads the way it faces now (unpatched: its placed rotation).'],
    [164, 'mcp_global_var', 'Reading vars from a global script', 'id.var on a running global script reads that script\'s local (unpatched: the reading script\'s own local in its place).'],
    [190, 'mcp_const_ench', 'Constant effects after combat', 'An NPC\'s worn constant-effect enchantments stay on once its first fight starts (unpatched: they come off as each fight ends).'],
    [175, 'mcp_moveworld',  'MoveWorld Z fix', 'MoveWorld Z moves its speed per second (unpatched: speed plus the frame time, every frame).'],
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
  /** The settings' rows: [setting, selector, kind] and [viewport key, selector, kind]. */
  settingKeys(){ return this.FIXES.map(([n])=>['mcp'+n, '#'+this.id(n), 'bool']); },
  nativeKeys(){ return this.FIXES.map(([n, key])=>[key, '#'+this.id(n), 'bool']); },
  /** The rows of the Preview's Code Patch section, built once into `#mcpRows`. */
  build(){
    const host=typeof document!=='undefined' && typeof document.getElementById==='function' && document.getElementById('mcpRows');
    if(!host || host.childElementCount) return;
    for(const [n, , label, what] of this.FIXES){
      const row=document.createElement('div'); row.className='row';
      const l=document.createElement('label'); l.textContent=label+' ('+n+')'; l.title=what;
      const ctl=document.createElement('div'); ctl.className='ctl';
      const sw=document.createElement('label'); sw.className='sw';
      const box=document.createElement('input'); box.type='checkbox'; box.id=this.id(n);
      const tr=document.createElement('span'); tr.className='tr';
      sw.append(box, tr); ctl.append(sw); row.append(l, ctl); host.append(row);
    }
  },
};
WgCodePatch.build();
