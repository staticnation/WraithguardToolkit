/* =====================================================================================
   The record dialog as the Construction Set lays it out - Wraithguard. Each record type
   has its own form there: a weapon's damage in a Minimum/Maximum grid, a light's colour
   with a picker and its flicker as one choice, an NPC's flags as checkboxes, a book's
   text in a pane of its own, the art file and inventory image with their pictures. This
   draws that form at the top of the record dialog (50_wg_editor.js drawRecord), every
   input the same field the dialog's sections below have ("All fields", folded), so a
   change goes the same way - to Wraithguard's patch pool - and a field no form shows is
   still there.

   Flags are checkboxes: ticking one writes the flags field with that flag set or taken
   off (References Persist and Blocked are the record's own flags, as the CS has them at
   the foot of every form).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgForms={
  /* A layout is a list of parts:
       'path'                       a field, its label from F_LABELS (or the path's words)
       ['path', 'Label']            a field with its own label
       {flag:'path', name:'X', label:'Y', not:true}  one flag as a checkbox (not: inverted)
       {radio:'path', label:'Flicker', names:[['FLICKER','Flicker'], ...]}  flags as one choice
       {group:'Title', parts:[...], cols:2}          a box of parts
       {grid:'Damage', rows:[['Chop','data.chop_min','data.chop_max'], ...], heads:['Minimum','Maximum']}
       {list:'path', label:'Items'}                  a list field (its table)
       {text:'path', label:'Book text'}              a long text, in its own pane
       {color:'path'}                                a colour, with a picker
       {ai:true, ...}   the AI section (NPC and creature): the AI data numbers, services and barter as boxes, the
                        AI packages and the travel destinations as rows (`this.AI`)
       {biped:'path', kind:'Armor', label:'..'}      the biped grid (armor, clothing): a row per slot, a male and a female part
       {actions:['dialogue']}                         buttons of the actor's form
     The art file (mesh) and inventory image (icon) are drawn by the form itself, with
     their pictures, when the record has them. */
  PERSIST:{flag:'flags', name:'PERSISTENT', label:'References persist'},
  /* An NPC's or creature's form calls the same PERSISTENT flag "Corpses Persist" (`cs-ghidra/archive/r24.md` 1: the CS's
     checkbox 0x693 has the one id and one flag, and a different caption on those two forms). */
  PERSIST_ACTOR:{flag:'flags', name:'PERSISTENT', label:'Corpses persist',
    tip:'The record\'s Persistent flag (flags: PERSISTENT), which the Construction Set calls Corpses Persist on an NPC or creature: the body it leaves is kept in the world, not cleaned up'},
  BLOCKED:{flag:'flags', name:'BLOCKED', label:'Blocked'},
  ATTRIBUTES:['Str','Int','Wil','Agi','Spd','End','Per','Luc'],
  ATTRIBUTE_NAMES:['Strength','Intelligence','Willpower','Agility','Speed','Endurance','Personality','Luck'],
  RANGES:['OnSelf','OnTouch','OnTarget'],
  EFFECT_ATTRIBUTES:['None','Strength','Intelligence','Willpower','Agility','Speed','Endurance','Personality','Luck'],
  EFFECT_SKILLS:['None','Acrobatics','Alchemy','Alteration','Armorer','Athletics','Axe','Block','BluntWeapon','Conjuration','Destruction','Enchant','HandToHand',
    'HeavyArmor','Illusion','LightArmor','LongBlade','Marksman','MediumArmor','Mercantile','Mysticism','Restoration','Security','ShortBlade','Sneak','Spear','Speechcraft','Unarmored'],
  /* An effect row's columns in the CS's order (`cs-ghidra/archive/r24.md` 1): a spell's and an enchantment's are Range, Attribute/Skill,
     Effect, Area, Duration, Min, Max; a potion's are Effect, Attribute/Skill, Duration and one Magnitude. */
  EFFECT_COLS:{
    SPEL:[['range','Range','range'],['attribute','Attribute','attribute'],['skill','Skill','skill'],['magic_effect','Effect','text'],['area','Area','num'],['duration','Duration','num'],['min_magnitude','Min','num'],['max_magnitude','Max','num']],
    ALCH:[['magic_effect','Effect','text'],['attribute','Attribute','attribute'],['skill','Skill','skill'],['duration','Duration','num'],['min_magnitude','Magnitude','mag']],
  },
  F_LABELS:{id:'ID', name:'Name', script:'Script', 'data.weight':'Weight', 'data.value':'Value', 'data.quality':'Quality',
    'data.uses':'Uses', 'data.health':'Health', 'data.enchantment':'Enchantment', enchanting:'Enchanting',
    'data.armor_rating':'AR', 'data.armor_type':'Type', 'data.clothing_type':'Type', 'data.weapon_type':'Type',
    'data.apparatus_type':'Type', 'data.speed':'Speed', 'data.reach':'Reach', 'data.level':'Level', race:'Race', class:'Class',
    faction:'Faction', 'data.rank':'Rank', 'data.stats.health':'Health', 'data.stats.magicka':'Magicka', 'data.stats.fatigue':'Fatigue', 'data.gold':'Barter gold', 'data.disposition':'Disp.', 'data.reputation':'Rep.', 'data.creature_type':'Type',
    scale:'Scale', blood_type:'Blood texture', sound:'Sound gen', open_sound:'Open sound', close_sound:'Close sound',
    'data.radius':'Radius', 'data.time':'Time', encumbrance:'Weight', chance_none:'Chance none', 'data.skill':'Teaches',
    'data.part':'Part', 'data.bodypart_type':'Part type', 'data.vampire':'Vampire', 'data.spell_type':'Type', 'data.cost':'Cost',
    'data.enchant_type':'Cast type', 'data.max_charge':'Charge amount', head:'Head', hair:'Hair', 'data.soul':'Soul',
    'ai_data.fight':'Fight', 'ai_data.flee':'Flee', 'ai_data.alarm':'Alarm', 'ai_data.hello':'Hello'},

  /** The AI section of an NPC's and a creature's form (`cs-ghidra/archive/r24.md` 1b): the numbers of the CS's AI Data dialog
   *  (gold is its Barter gold), its services and barter boxes, then the AI packages and the travel destinations as rows
   *  here, where the CS opens a dialog for each. */
  AI:{ai:true, data:['ai_data.fight','ai_data.flee','ai_data.alarm','ai_data.hello','data.gold'], services:'ai_data.services',
    packages:'ai_packages', destinations:'travel_destinations'},
  /** The AI Data dialog's boxes, by the service flag each writes (`ai_data.services`). */
  SERVICES:[
    ['Barter', [['BARTERS_WEAPONS','Weapons'],['BARTERS_ARMOR','Armor'],['BARTERS_CLOTHING','Clothing'],['BARTERS_BOOKS','Books'],
      ['BARTERS_INGREDIENTS','Ingredients'],['BARTERS_LOCKPICKS','Picks'],['BARTERS_PROBES','Probes'],['BARTERS_LIGHTS','Lights'],
      ['BARTERS_APPARATUS','Apparatus'],['BARTERS_REPAIR_ITEMS','Repair items'],['BARTERS_MISC_ITEMS','Misc'],
      ['BARTERS_ENCHANTED_ITEMS','Magic items'],['BARTERS_ALCHEMY','Potions']]],
    ['Services', [['OFFERS_SPELLS','Spells'],['OFFERS_TRAINING','Training'],['OFFERS_SPELLMAKING','Spellmaking'],
      ['OFFERS_ENCHANTING','Enchanting'],['OFFERS_REPAIRS','Repair']]],
  ],
  /** An AI package row by its `type` (the record's `ai_packages` entries): the boxes, in the CS's order. A cell is
   *  [key, label, kind]: `n` a whole number, `xyz` a position, `actor` an NPC or creature id, `object` any object id,
   *  `cell` a cell name. Every row ends with the reset box. Ranges come from `CS_PACKAGE_RANGES`. */
  PACKAGE_CELLS:{
    Wander:[['distance','Distance','n'],['duration','Duration','n'],['game_hour','Time of day','n'],['idle2','Idle 2','n'],['idle3','Idle 3','n'],
      ['idle4','Idle 4','n'],['idle5','Idle 5','n'],['idle6','Idle 6','n'],['idle7','Idle 7','n'],['idle8','Idle 8','n'],['idle9','Idle 9','n']],
    Travel:[['location','Position','xyz']],
    Escort:[['target','Target','actor'],['duration','Duration','n'],['location','Position','xyz'],['cell','Cell','cell']],
    Follow:[['target','Target','actor'],['duration','Duration','n'],['location','Position','xyz'],['cell','Cell','cell']],
    Activate:[['target','Target','object']],
  },
  PACKAGE_TIPS:{distance:'How far from its spot it wanders', duration:'Hours (0 to 24)', game_hour:'The hour it starts (0 to 23)',
    idle2:'Chance of the idle animation (0 to 100)', target:'The id it goes after', cell:'The target\'s cell (empty: outside)'},
  /** A new row of each kind, as the record holds one (the engine takes it whole). */
  newPackage(type){
    const z=()=>[0,0,0];
    switch(type){
      case 'Wander': return {type, distance:512, duration:0, game_hour:0, idle2:0, idle3:0, idle4:0, idle5:0, idle6:0, idle7:0, idle8:0, idle9:0, reset:0};
      case 'Travel': return {type, location:z(), reset:0};
      case 'Escort': case 'Follow': return {type, location:z(), duration:0, target:'', reset:0, cell:''};
      default: return {type:'Activate', target:'', reset:0};
    }
  },
  newDestination(){ return {translation:[0,0,0], rotation:[0,0,0], cell:''}; },
  /** The biped objects (body slots) in the game's order, with the CS's names. */
  BIPED_SLOTS:[['Head','Head'],['Hair','Hair'],['Neck','Neck'],['Chest','Chest'],['Groin','Groin'],['Skirt','Skirt'],['RightHand','Right hand'],
    ['LeftHand','Left hand'],['RightWrist','Right wrist'],['LeftWrist','Left wrist'],['Shield','Shield'],['RightForearm','Right forearm'],
    ['LeftForearm','Left forearm'],['RightUpperArm','Right upper arm'],['LeftUpperArm','Left upper arm'],['RightFoot','Right foot'],['LeftFoot','Left foot'],
    ['RightAnkle','Right ankle'],['LeftAnkle','Left ankle'],['RightKnee','Right knee'],['LeftKnee','Left knee'],['RightUpperLeg','Right upper leg'],
    ['LeftUpperLeg','Left upper leg'],['RightPauldron','Right pauldron'],['LeftPauldron','Left pauldron'],['Weapon','Weapon'],['Tail','Tail']],
  /** How many biped rows the Construction Set's armor dialog holds (7 combos a column, `cs-ghidra/archive/r24.md` 1; assumed for clothing). A
   *  record with more is shown whole, the Add box just stops. */
  BIPED_MAX:7,

  layouts(){
    const P=this.PERSIST, PA=this.PERSIST_ACTOR, B=this.BLOCKED;
    const use=['id','name','script',{group:'', cols:2, parts:['data.weight','data.value','data.uses','data.quality']},P,B];
    return {
      ACTI:['id','name','script',P,B],
      STAT:['id',P,B],
      DOOR:['id','name','script','open_sound','close_sound',P,B],
      MISC:['id','name','script',{group:'', cols:2, parts:['data.weight','data.value']},{flag:'data.flags', name:'KEY', label:'Key'},P,B],
      LOCK:use, PROB:use, REPA:use,
      APPA:['id','name','data.apparatus_type','script',{group:'', cols:2, parts:['data.weight','data.value','data.quality']},P,B],
      ALCH:['id','name','script','data.weight',{effects:'effects', kind:'ALCH', label:'Results'},
        {flag:'data.flags', name:'AUTO_CALCULATE', label:'Auto calculate value'},['data.value','Potion value'],P,B],
      INGR:['id','name','script',{group:'', cols:2, parts:['data.weight','data.value']},
        {group:'Effects', parts:[{list:'data.effects', label:'Effects'},{list:'data.attributes', label:'Attributes'},{list:'data.skills', label:'Skills'}]},P,B],
      BOOK:['id','name','script','data.skill',{group:'', cols:2, parts:['data.weight','data.value','data.enchantment']},
        {flag:'data.book_type', name:'SCROLL', label:'Scroll', enum:['Book','Scroll']},'enchanting',P,B,{text:'text', label:'Book text'}],
      CLOT:['id','name','data.clothing_type','script',{group:'', cols:2, parts:['data.weight','data.value']},'data.enchantment','enchanting',
        {biped:'biped_objects', kind:'Clothing', label:'Biped object, male and female clothing'},P,B],
      ARMO:['id','name','data.armor_type','script',{group:'', cols:2, parts:['data.weight',{armorClass:true},'data.armor_rating','data.health','data.value']},
        'data.enchantment','enchanting',{biped:'biped_objects', kind:'Armor', label:'Biped object, male and female armor'},P,B],
      WEAP:['id','name','data.weapon_type','script',{group:'', cols:2, parts:['data.weight','data.value','data.health','data.speed','data.enchantment','data.reach']},
        'enchanting',{grid:'Damage', heads:['Minimum','Maximum'], rows:[['Chop','data.chop_min','data.chop_max'],['Slash','data.slash_min','data.slash_max'],['Thrust','data.thrust_min','data.thrust_max']]},
        {flag:'data.flags', name:'IGNORES_NORMAL_WEAPON_RESISTANCE', label:'Ignores normal weapon resistance'},
        {flag:'data.flags', name:'SILVER', label:'Silver weapon'},P,B],
      LIGH:['id','script','sound',{flag:'data.flags', name:'CAN_CARRY', label:'This light can be carried'},'name',
        {group:'', cols:2, parts:['data.weight','data.value','data.time']},{flag:'data.flags', name:'OFF_BY_DEFAULT', label:'Off by default'},
        {group:'Color', parts:[{color:'data.color'}]},'data.radius',
        {radio:'data.flags', label:'Flicker effect', names:[['FLICKER','Flicker'],['FLICKER_SLOW','Flicker slow'],['PULSE','Pulse'],['PULSE_SLOW','Pulse slow'],['','None']]},
        {flag:'data.flags', name:'FIRE', label:'Fire'},{flag:'data.flags', name:'NEGATIVE', label:'Negative'},{flag:'data.flags', name:'DYNAMIC', label:'Dynamic'},P,B],
      CONT:['id','name','script',{flag:'container_flags', name:'ORGANIC', label:'Organic container'},{flag:'container_flags', name:'RESPAWNS', label:'Respawns'},
        'encumbrance',{list:'inventory', label:'Count / Object ID'},P,B],
      BODY:['id','data.part',['data.bodypart_type','Part type'],{flag:'data.flags', name:'FEMALE', label:'Female'},
        {flag:'data.flags', name:'NOT_PLAYABLE', label:'Playable', not:true},{group:'Skin info', parts:['race','data.vampire']},B],
      NPC_:['id','name','script',{actions:['dialogue']},{group:'', cols:2, parts:['race',{flag:'npc_flags', name:'FEMALE', label:'Female'},'class','data.level','faction','data.rank']},
        {flag:'npc_flags', name:'ESSENTIAL', label:'Essential'},{flag:'npc_flags', name:'RESPAWN', label:'Respawn'},PA,
        {group:'Stats', parts:[{nums:'data.stats.attributes', names:this.ATTRIBUTES},
          {group:'', cols:3, parts:['data.stats.health','data.stats.magicka','data.stats.fatigue']},
          {group:'', cols:2, parts:['data.disposition','data.reputation']}]},
        'blood_type',{flag:'npc_flags', name:'AUTO_CALCULATE', label:'Auto calc all'},
        {group:'Head and hair', cols:2, parts:['head','hair']},
        this.AI,
        {list:'inventory', label:'Items'},{list:'spells', label:'Spells'},B],
      CREA:['id','name','script',{actions:['dialogue']},{group:'', cols:2, parts:['data.creature_type','data.level','scale']},
        {flag:'creature_flags', name:'WEAPON_AND_SHIELD', label:'Weapon & shield'},{flag:'creature_flags', name:'ESSENTIAL', label:'Essential'},
        {flag:'creature_flags', name:'RESPAWN', label:'Respawn'},PA,'blood_type',
        {group:'Stats', cols:3, parts:[['data.strength','Str'],['data.speed','Spd'],['data.health','HP'],['data.intelligence','Int'],['data.endurance','End'],
          ['data.magicka','MP'],['data.willpower','Wil'],['data.personality','Per'],['data.fatigue','FP'],['data.agility','Agi'],['data.luck','Luc'],['data.soul','Soul']]},
        {group:'Skills', cols:3, parts:[['data.combat','Combat'],['data.magic','Magic'],['data.stealth','Stealth']]},
        {pairs:'Attacks', heads:['Minimum','Maximum'], rows:[['Attack 1','data.attack1'],['Attack 2','data.attack2'],['Attack 3','data.attack3']]},
        'sound',{group:'Movement', parts:[{flag:'creature_flags', name:'FLIES', label:'Flies'},{flag:'creature_flags', name:'WALKS', label:'Walks'},
          {flag:'creature_flags', name:'SWIMS', label:'Swims'},{flag:'creature_flags', name:'BIPED', label:'Biped'},
          {none:'creature_flags', names:['FLIES','WALKS','SWIMS','BIPED'], label:'None'}]},
        this.AI,
        {list:'inventory', label:'Items'},{list:'spells', label:'Spells'},B],
      LEVC:['id','chance_none',{flag:'leveled_creature_flags', name:'CALCULATE_FROM_ALL_LEVELS', label:"Calculate from all levels <= PC's level"},
        {list:'creatures', label:'PC level / Creature name'},B],
      LEVI:['id','chance_none',{flag:'leveled_item_flags', name:'CALCULATE_FROM_ALL_LEVELS', label:"Calculate from all levels <= PC's level"},
        {flag:'leveled_item_flags', name:'CALCULATE_FOR_EACH_ITEM', label:'Calculate for each item in count'},{list:'items', label:'PC level / Item name'},B],
      SPEL:['id','name',{effects:'effects', kind:'SPEL', label:'Effects'},'data.spell_type',{flag:'data.flags', name:'ALWAYS_SUCCEEDS', label:'Always succeeds'},
        {flag:'data.flags', name:'PC_START_SPELL', label:'PC start spell'},{flag:'data.flags', name:'AUTO_CALCULATE', label:'Auto calculate cost'},['data.cost','Spell cost'],B],
      ENCH:['id','data.enchant_type',{effects:'effects', kind:'SPEL', label:'Effects'},'data.max_charge',['data.cost','Enchantment cost'],
        {flag:'data.flags', name:'AUTO_CALCULATE', label:'Auto calculate'},B],
    };
  },

  /** One number of a list field as a box (`data-fnum` the list's path, `data-fi` its place), range-marked. */
  numBox(E, f, list, i, rg){
    const val=list[i];
    const bad=!!rg && typeof val==='number' && E.outOfRange(val, rg);
    return wgEl('input', {class:'fld'+(bad? ' bad' : ''), type:'number', step:'1', min:rg? rg[0] : 0, max:rg? rg[1] : null,
      title:rg? E.rangeTitle(rg, bad) : null, 'data-fnum':String(f.path), 'data-fi':i,
      value:val==null? '' : String(val), disabled:!f.editable, spellcheck:'false'});
  },

  /** A spell's, enchantment's or potion's effects as rows in the CS's column order (`EFFECT_COLS`). A change sends the
   *  whole list (`data-feff` the list's path, `data-r` the row, `data-k` the key); a potion's one Magnitude is both
   *  the minimum and the maximum, as the CS writes it. */
  effectsEl(E, f, x, list){
    const cols=this.EFFECT_COLS[x.kind]||this.EFFECT_COLS.SPEL, P=String(f.path), dis=!f.editable;
    const opts={range:this.RANGES, attribute:this.EFFECT_ATTRIBUTES, skill:this.EFFECT_SKILLS};
    const cell=(e, r, [k,, type])=>{
      const val=e? e[k] : null;
      if(opts[type]){
        const o=opts[type].includes(String(val))? opts[type] : [String(val), ...opts[type]];
        return wgEl('select', {class:'fld', 'data-feff':P, 'data-r':r, 'data-k':k, disabled:dis}, o.map(n=>wgEl('option', {value:n, selected:String(n)===String(val)}, n)));
      }
      const num=type==='num' || type==='mag' || typeof val==='number';
      return wgEl('input', {class:'fld', type:num? 'number' : 'text', step:num? '1' : null, min:num? 0 : null, 'data-feff':P, 'data-r':r, 'data-k':k,
        'data-mag':type==='mag'? '1' : null, value:val==null? '' : String(val), disabled:dis, spellcheck:'false'});
    };
    const heads=[]; // Attribute and Skill share one heading, as the CS's one combo does
    cols.forEach(([k, h])=>{
      if(k==='attribute') heads.push(wgEl('th', {colspan:'2'}, 'Attribute/Skill'));
      else if(k!=='skill') heads.push(wgEl('th', null, h));
    });
    const rows=list.slice(0, 8+64).map((e, r)=>wgEl('tr', null, cols.map(c=>wgEl('td', null, cell(e, r, c))),
      wgEl('td', null, f.editable? wgEl('button', {class:'btn dim ic', 'data-feffdel':P, 'data-r':r, title:'Remove this effect'}, '\u2715') : null)));
    return wgEl('fieldset', {class:'edFGroup edFList'+(('queued' in f)? ' edited' : ''), 'data-kind':x.kind},
      wgEl('legend', null, x.label+' ', wgEl('span', {class:'from'}, list.length)),
      wgEl('table', {class:'edFGrid edFEff'}, wgEl('thead', null, wgEl('tr', null, heads, wgEl('th'))), wgEl('tbody', null, rows)),
      f.editable? wgEl('button', {class:'btn sm', 'data-feffadd':P, title:'Another effect, like the last'}, 'Add') : null);
  },

  /* ---- the AI section, the biped grid, the pickers --------------------------------------------------------- */

  /** A list field as it is now (a waiting change over the record's), copied. */
  listNow(path){
    const f=(this._F||{})[path];
    const v=f? (('queued' in f)? f.queued : f.value) : [];
    return JSON.parse(JSON.stringify(Array.isArray(v)? v : []));
  },

  /** A whole number or position box of a row (`attrs` says which row and key). */
  rowNum(E, tag, range, attrs, val, dis){
    const bad=!!range && typeof val==='number' && E.outOfRange(val, range);
    return wgEl('input', Object.assign({class:'fld'+(bad? ' bad' : ''), type:'number', step:range||attrs.int? '1' : 'any', min:range? range[0] : (attrs.int? 0 : null), max:range? range[1] : null,
      title:range? E.rangeTitle(range, bad) : null, value:val==null? '' : String(val), disabled:dis, spellcheck:'false'}, attrs.at));
  },

  /** The AI packages as rows: one box (or one box a part) for each field the kind has, the CS's limits on the numbers,
   *  and up, down and remove on every row. A change sends the whole list (`data-fpkg` the list's path, `data-r` the row,
   *  `data-k` the key, `data-i` the place in a position). */
  packagesEl(E, v, f){
    const P=String(f.path), dis=!f.editable, list=this.listNow(P), last=list.length-1;
    const rows=list.slice(0, 200).map((e, r)=>{
      const type=e && typeof e==='object'? String(e.type) : '';
      const cells=this.PACKAGE_CELLS[type];
      const at=(k, i)=>Object.assign({'data-fpkg':P, 'data-r':r, 'data-k':k}, i!=null? {'data-i':i} : null);
      const cell=([k, label, kind])=>{
        let input;
        if(kind==='n') input=this.rowNum(E, v.tag, E.csRange(v.tag, P+'.'+k, ''), {int:true, at:at(k)}, e[k], dis);
        else if(kind==='xyz') input=wgEl('span', {class:'edVec'}, ['x','y','z'].map((a, i)=>this.rowNum(E, v.tag, null, {at:Object.assign(at(k, i), {placeholder:a, 'aria-label':label+' '+a})},
          Array.isArray(e[k])? e[k][i] : 0, dis)));
        else input=wgEl('input', {class:'fld', type:'text', maxlength:kind==='cell'? null : 31, 'data-fkind':kind, 'data-fpkg':P, 'data-r':r, 'data-k':k,
          value:e[k]==null? '' : String(e[k]), disabled:dis, spellcheck:'false', placeholder:kind==='cell'? 'Outside' : null});
        return wgEl('label', {class:'edFPkgCell'+(kind==='xyz'? ' wide' : ''), title:this.PACKAGE_TIPS[k]||null}, wgEl('span', null, label), input);
      };
      const body=cells
        ? [cells.map(cell), wgEl('label', {class:'edFCheck', title:'The record\'s reset byte (0 or 1)'},
            wgEl('input', {type:'checkbox', 'data-fpkg':P, 'data-r':r, 'data-k':'reset', checked:!!e.reset, disabled:dis}), ' Reset')]
        : wgEl('code', {class:'from'}, JSON.stringify(e));
      return wgEl('div', {class:'edFPkg', 'data-type':type},
        wgEl('div', {class:'edFPkgHead'}, wgEl('b', null, type||'?'), ' ', wgEl('span', {class:'from'}, (r+1)+' of '+list.length), wgEl('span', {style:'flex:1'}),
          dis? null : [
            wgEl('button', {class:'btn dim ic', 'data-fpkg-up':P, 'data-r':r, disabled:r===0, title:'Move this package up: they run in this order'}, '↑'),
            wgEl('button', {class:'btn dim ic', 'data-fpkg-down':P, 'data-r':r, disabled:r===last, title:'Move this package down'}, '↓'),
            wgEl('button', {class:'btn dim ic', 'data-fpkg-del':P, 'data-r':r, title:'Remove this package'}, '✕')]),
        wgEl('div', {class:'edFPkgBody'}, body));
    });
    return wgEl('fieldset', {class:'edFGroup edFList edFPkgs'+(('queued' in f)? ' edited' : '')},
      wgEl('legend', null, 'AI packages ', wgEl('span', {class:'from'}, list.length)),
      rows.length? rows : wgEl('div', {class:'from'}, 'none: the actor stays where it is placed'),
      list.length>200? wgEl('div', {class:'from'}, (list.length-200)+' more packages, not shown') : null,
      dis? null : wgEl('div', {class:'edVec'},
        wgEl('select', {class:'fld', 'data-fpkg-type':P, title:'The kind of package to add'}, Object.keys(this.PACKAGE_CELLS).map(k=>wgEl('option', {value:k}, k))),
        wgEl('button', {class:'btn sm', 'data-fpkg-add':P, title:'A package of that kind at the end of the list'}, 'Add')));
  },

  /** The travel destinations (where a travel service takes the player): a position and a cell a row. A row's rotation
   *  is kept as it is. `data-fdest` the list's path, `data-r`, `data-k` (translation or cell), `data-i`. */
  destinationsEl(E, v, f){
    const P=String(f.path), dis=!f.editable, list=this.listNow(P);
    const rows=list.slice(0, 200).map((e, r)=>{
      const at=(k, i)=>Object.assign({'data-fdest':P, 'data-r':r, 'data-k':k}, i!=null? {'data-i':i} : null);
      return wgEl('tr', null,
        ['x','y','z'].map((a, i)=>wgEl('td', null, this.rowNum(E, v.tag, null, {at:Object.assign(at('translation', i), {placeholder:a, 'aria-label':'Position '+a})}, Array.isArray(e.translation)? e.translation[i] : 0, dis))),
        wgEl('td', null, wgEl('input', {class:'fld', type:'text', 'data-fkind':'cell', 'data-fdest':P, 'data-r':r, 'data-k':'cell', value:e.cell==null? '' : String(e.cell),
          disabled:dis, spellcheck:'false', placeholder:'Outside'})),
        wgEl('td', null, dis? null : wgEl('button', {class:'btn dim ic', 'data-fdest-del':P, 'data-r':r, title:'Remove this destination'}, '✕')));
    });
    return wgEl('fieldset', {class:'edFGroup edFList'+(('queued' in f)? ' edited' : '')},
      wgEl('legend', null, 'Travel destinations ', wgEl('span', {class:'from'}, list.length)),
      rows.length? wgEl('table', {class:'edFGrid edFDest'}, wgEl('thead', null, wgEl('tr', null, ['X','Y','Z','Cell'].map(h=>wgEl('th', null, h)), wgEl('th'))), wgEl('tbody', null, rows))
        : wgEl('div', {class:'from'}, 'none'),
      list.length>200? wgEl('div', {class:'from'}, (list.length-200)+' more destinations, not shown') : null,
      dis? null : wgEl('button', {class:'btn sm', 'data-fdest-add':P, title:'Another destination, at the origin of the exterior'}, 'Add'));
  },

  /** The AI section: AI data numbers, services and barter, packages, destinations (`this.AI`). `part` draws a field. */
  aiEl(E, v, x, part, cur){
    const F=this._F, has=p=>!!F[p];
    const nums=x.data.filter(has);
    const sv=F[x.services];
    const services=sv? wgEl('fieldset', {class:'edFGroup'}, wgEl('legend', null, 'Services and barter'),
      this.SERVICES.map(([title, flags])=>wgEl('div', {class:'edFSvc'}, wgEl('div', {class:'from'}, title),
        flags.map(([name, label])=>part({flag:x.services, name, label, tip:x.services+': '+name}))))) : null;
    const pk=F[x.packages] && Array.isArray(F[x.packages].value)? this.packagesEl(E, v, F[x.packages]) : null;
    const ds=F[x.destinations] && Array.isArray(F[x.destinations].value)? this.destinationsEl(E, v, F[x.destinations]) : null;
    if(!nums.length && !services && !pk && !ds) return null;
    return wgEl('details', {class:'edFAi', open:true}, wgEl('summary', {title:'The Construction Set\'s AI Data and AI Packages dialogs, here as one section'}, 'AI'),
      nums.length? wgEl('fieldset', {class:'edFGroup'}, wgEl('legend', null, 'AI data'),
        wgEl('div', {class:'edFCols', style:'grid-template-columns:repeat(2,minmax(0,1fr))'}, nums.map(p=>part(p)))) : null,
      services, pk, ds);
  },

  /** The biped grid of armor and clothing: a row a body slot, the slot as a choice, the male and the female body part
   *  as ids offered from the BODY records of the garment's kind (`bodyChoices`). `data-fbip` the list's path, `data-r`, `data-k`. */
  bipedEl(E, v, x, f){
    const P=String(f.path), dis=!f.editable, list=this.listNow(P), full=list.length>=this.BIPED_MAX;
    const slots=this.BIPED_SLOTS;
    const rows=list.slice(0, 200).map((e, r)=>{
      const at=k=>({'data-fbip':P, 'data-r':r, 'data-k':k});
      const cur=String(e.biped_object_type==null? '' : e.biped_object_type);
      const opts=slots.some(([n])=>n===cur)? slots : [[cur, cur], ...slots];
      const part=k=>wgEl('input', Object.assign({class:'fld', type:'text', 'data-fkind':'body', 'data-fbody':x.kind, value:e[k]==null? '' : String(e[k]), disabled:dis, spellcheck:'false', maxlength:31}, at(k)));
      return wgEl('tr', null,
        wgEl('td', null, wgEl('select', Object.assign({class:'fld', disabled:dis}, at('biped_object_type')), opts.map(([n, l])=>wgEl('option', {value:n, selected:n===cur}, l)))),
        wgEl('td', null, part('male_bodypart')), wgEl('td', null, part('female_bodypart')),
        wgEl('td', null, dis? null : wgEl('button', {class:'btn dim ic', 'data-fbip-del':P, 'data-r':r, title:'Remove this row'}, '✕')));
    });
    return wgEl('fieldset', {class:'edFGroup edFList edFBiped'+(('queued' in f)? ' edited' : '')},
      wgEl('legend', null, x.label+' ', wgEl('span', {class:'from'}, list.length)),
      rows.length? wgEl('table', {class:'edFGrid edFBip'}, wgEl('thead', null, wgEl('tr', null, ['Biped object','Male '+x.kind.toLowerCase(),'Female '+x.kind.toLowerCase()].map(h=>wgEl('th', null, h)), wgEl('th'))),
        wgEl('tbody', null, rows)) : wgEl('div', {class:'from'}, 'no body parts'),
      dis? null : wgEl('button', {class:'btn sm', 'data-fbip-add':P, disabled:full, title:full? 'The Construction Set\'s dialog has '+this.BIPED_MAX+' rows' : 'A row for the next free body slot'}, 'Add'));
  },

  /** Every BODY record as `{id, known, type, race, part, female}`: its ids (the load order's and the patch's) and the
   *  Object Window's BODY columns (`editColumns`: Type, Race, Part, Female). `known` is false for a record the
   *  columns have no row for. */
  async bodyParts(E){
    let ids=[];
    try{ ids=await E.idsOf('BODY'); }catch(_){ }
    try{ if(E.loadColumns) await E.loadColumns('BODY'); }catch(_){ }
    const c=(E._cols||{}).BODY, labels=c && Array.isArray(c.columns)? c.columns.map(x=>x.label) : [];
    const at=n=>labels.indexOf(n), iT=at('Type'), iR=at('Race'), iP=at('Part'), iF=at('Female');
    return ids.map(id=>{
      const row=c && c.rows && iP>=0? c.rows[String(id).toLowerCase()] : null;
      return row? {id:String(id), known:true, type:String(row[iT]||''), race:String(row[iR]||''), part:String(row[iP]||''), female:String(row[iF])==='yes'}
        : {id:String(id), known:false, type:'', race:'', part:'', female:false};
    });
  },

  /** The ids the pickers offer, by what `o` asks: `kind` (the BODY type: Armor, Clothing, Skin), `part` (Head, Hair...),
   *  `race` (empty: any), `female` (true, false, or null: either). Names are compared without case. With no BODY
   *  columns to filter by, every id (the box still takes any typed). */
  bodyChoices(parts, o){
    const low=x=>String(x==null? '' : x).toLowerCase();
    if(!parts.some(b=>b.known)) return parts.map(b=>b.id);
    return parts.filter(b=>b.known && (!o.kind || low(b.type)===low(o.kind)) && (!o.part || low(b.part)===low(o.part))
      && (!o.race || low(b.race)===low(o.race)) && (o.female==null || b.female===!!o.female)).map(b=>b.id);
  },

  /** Offers a body part box its ids (a `<datalist>`; typing any id stays possible). For an NPC's `head` or `hair` box that is the
   *  BODY records of that part for the NPC's race and sex as the form has them now; for a biped row's box, the records of the
   *  garment's kind. False when the box is neither. */
  async offerBody(E, el){
    const ds=el.dataset||{};
    let o=null;
    if(ds.fbody) o={kind:ds.fbody};
    else if(ds.path==='head' || ds.path==='hair'){
      const root=el.closest('#edDlgBody')||document, F=this._F||{};
      const cur=f=>f? (('queued' in f)? f.queued : f.value) : '';
      const race=root.querySelector('[data-path="race"]'), fem=root.querySelector('[data-fflag="npc_flags"][data-name="FEMALE"]');
      o={part:ds.path==='head'? 'Head' : 'Hair', race:race? race.value.trim() : String(cur(F.race)||'').trim(), female:fem? fem.checked : this.has(cur(F.npc_flags), 'FEMALE')};
    }
    if(!o) return false;
    WgUI.offer(el, this.bodyChoices(await this.bodyParts(E), o).sort((a, b)=>a.localeCompare(b)));
    return true;
  },

  /** Whether a flags value (`A | B`, or a list) holds a flag. */
  has(raw, name){
    if(Array.isArray(raw)) return raw.map(x=>String(x).toUpperCase()).includes(name);
    return String(raw||'').split('|').map(x=>x.trim().toUpperCase()).includes(name);
  },
  /** A flags value with a flag set or taken off, written back the way it came. */
  setFlag(raw, name, on){
    const list=Array.isArray(raw)? raw.map(String) : String(raw||'').split('|').map(x=>x.trim()).filter(Boolean);
    const out=list.filter(x=>x.toUpperCase()!==name);
    if(on) out.push(name);
    return Array.isArray(raw)? out : out.join(' | ');
  },

  /** The form for a record as a node, or null for a type without one (`wgSet` and `wgEl` skip a null). */
  el(E, v){
    const L=this.layouts()[v.tag];
    if(!L) return null;
    const F={}; for(const f of v.fields) F[f.path]=f;
    this._F=F; this._E=E;
    const cur=f=> ('queued' in f)? f.queued : f.value;
    const label=(p, own)=>own || this.F_LABELS[p] || WgUI.label(p);
    const field=(p, own)=>{
      const f=F[p]; if(!f) return null;
      const q='queued' in f;
      let input=E.inputEl(f);
      if(p==='script' && cur(f)) input=wgEl('span', {class:'edVec'}, input, wgEl('button', {class:'btn sm', 'data-fscript':String(cur(f)), title:'Open the script in Script Edit'}, '\u2026'));
      return wgEl('div', {class:'edFRow'+(q? ' edited' : '')}, wgEl('label', {title:p}, label(p, own)), wgEl('div', null, input));
    };
    const part=x=>{
      if(typeof x==='string') return field(x);
      if(Array.isArray(x)) return field(x[0], x[1]);
      if(x.flag){
        const f=F[x.flag]; if(!f) return null;
        if(x.enum){
          const on=String(cur(f)||'').toLowerCase()===x.enum[1].toLowerCase();
          return wgEl('label', {class:'edFCheck'}, wgEl('input', {type:'checkbox', 'data-fenum':x.flag, 'data-on':x.enum[1], 'data-off':x.enum[0], checked:on, disabled:!f.editable}), ' '+x.label);
        }
        const on=this.has(cur(f), x.name)!==!!x.not;
        return wgEl('label', {class:'edFCheck'+(('queued' in f)? ' edited' : ''), title:x.tip || x.flag+': '+x.name},
          wgEl('input', {type:'checkbox', 'data-fflag':x.flag, 'data-name':x.name, 'data-not':x.not? '1' : null, checked:on, disabled:!f.editable}), ' '+x.label);
      }
      if(x.radio){
        const f=F[x.radio]; if(!f) return null;
        const names=x.names.map(n=>n[0]).filter(Boolean);
        const now=names.find(n=>this.has(cur(f), n))||'';
        return wgEl('fieldset', {class:'edFGroup'}, wgEl('legend', null, x.label), wgEl('div', {class:'edFRadios'}, x.names.map(([n,l])=>
          wgEl('label', {class:'edFCheck'}, wgEl('input', {type:'radio', name:'edFR_'+x.radio, 'data-fradio':x.radio, 'data-name':n, 'data-all':names.join(','), checked:n===now, disabled:!f.editable}), ' '+l))));
      }
      if(x.group!==undefined){
        return wgEl('fieldset', {class:'edFGroup'}, x.group? wgEl('legend', null, x.group) : null,
          wgEl('div', {class:'edFCols', style:'grid-template-columns:repeat('+(x.cols||1)+',minmax(0,1fr))'}, x.parts.map(part)));
      }
      if(x.grid){
        return wgEl('fieldset', {class:'edFGroup'}, wgEl('legend', null, x.grid), wgEl('table', {class:'edFGrid'},
          wgEl('thead', null, wgEl('tr', null, wgEl('th'), x.heads.map(h=>wgEl('th', null, h)))),
          wgEl('tbody', null, x.rows.map(([l,...ps])=>wgEl('tr', null, wgEl('td', null, l), ps.map(p=>wgEl('td', null, F[p]? E.inputEl(F[p]) : null)))))));
      }
      if(x.nums){
        // A list of numbers as a box each (an NPC's eight attributes): a change sends the whole list.
        const f=F[x.nums]; if(!f || !Array.isArray(f.value)) return null;
        const list=Array.isArray(cur(f))? cur(f) : f.value, rg=E.csRange(v.tag, x.nums, '');
        return wgEl('div', {class:'edFCols'+(('queued' in f)? ' edited' : ''), style:'grid-template-columns:repeat(4,minmax(0,1fr))'}, x.names.map((n,i)=>
          wgEl('div', {class:'edFRow'}, wgEl('label', {title:this.ATTRIBUTE_NAMES[i]||n}, n), wgEl('div', null, this.numBox(E, f, list, i, rg)))));
      }
      if(x.pairs){
        const rows=x.rows.filter(([, p])=>F[p] && Array.isArray(F[p].value));
        if(!rows.length) return null;
        return wgEl('fieldset', {class:'edFGroup'}, wgEl('legend', null, x.pairs), wgEl('table', {class:'edFGrid'},
          wgEl('thead', null, wgEl('tr', null, wgEl('th'), x.heads.map(h=>wgEl('th', null, h)))),
          wgEl('tbody', null, rows.map(([l,p])=>wgEl('tr', null, wgEl('td', null, l), [0,1].map(i=>wgEl('td', null, this.numBox(E, F[p], Array.isArray(cur(F[p]))? cur(F[p]) : F[p].value, i, null))))))));
      }
      if(x.effects){
        const f=F[x.effects]; if(!f || !Array.isArray(f.value)) return null;
        return this.effectsEl(E, f, x, Array.isArray(cur(f))? cur(f) : f.value);
      }
      if(x.none){
        const f=F[x.none]; if(!f) return null;
        const none=!x.names.some(n=>this.has(cur(f), n));
        return wgEl('label', {class:'edFCheck', title:'None of '+x.names.join(', ').toLowerCase()+'. Ticking it clears them'},
          wgEl('input', {type:'checkbox', 'data-fnone':x.none, 'data-all':x.names.join(','), checked:none, disabled:!f.editable}), ' '+x.label);
      }
      if(x.list){
        const f=F[x.list]; if(!f) return null;
        return wgEl('fieldset', {class:'edFGroup edFList'+(('queued' in f)? ' edited' : '')},
          wgEl('legend', null, x.label+' ', wgEl('span', {class:'from'}, Array.isArray(cur(f))? cur(f).length : 0)), E.inputEl(f));
      }
      if(x.text){
        const f=F[x.text]; if(!f) return null;
        return wgEl('fieldset', {class:'edFGroup edFText'}, wgEl('legend', null, x.label), E.inputEl(f));
      }
      if(x.ai) return this.aiEl(E, v, x, part, cur);
      if(x.biped){
        const f=F[x.biped]; if(!f || !Array.isArray(f.value)) return null;
        return this.bipedEl(E, v, x, f);
      }
      if(x.actions){
        const dlg=typeof WgDial==='object' && E.links().editDialoguePlay && !v.new;
        const kinds={dialogue:()=>dlg? wgEl('button', {class:'btn sm', 'data-fdialogue':v.id, 'data-ftag':v.tag,
          title:'The Dialogue window talking to this actor: the topics they answer and their greeting, as their race, class, faction, sex and rank allow'}, 'Dialogue') : null};
        const btns=x.actions.map(a=>kinds[a] && kinds[a]()).filter(Boolean);
        return btns.length? wgEl('div', {class:'edFActions'}, btns) : null;
      }
      if(x.armorClass){
        return wgEl('div', {class:'edFRow'}, wgEl('label', {title:'Not stored in the record: the game works it out from the slot\'s base weight game setting times fLightMaxMod or fMedMaxMod'}, 'Weight class'),
          wgEl('div', null, wgEl('b', {id:'edFArmorClass'}), ' ', wgEl('span', {class:'from', id:'edFArmorLim'})));
      }
      if(x.color){
        const f=F[x.color]; if(!f) return null;
        const c=cur(f), rgb=Array.isArray(c)? c : [255,255,255,0];
        const hex='#'+rgb.slice(0,3).map(n=>Math.max(0,Math.min(255,n|0)).toString(16).padStart(2,'0')).join('');
        return wgEl('div', {class:'edFColor'}, wgEl('input', {type:'color', 'data-fcolor':x.color, value:hex, disabled:!f.editable, title:'Pick the light\'s color'}),
          wgEl('span', {class:'from'}, 'R '+(rgb[0]|0)+' G '+(rgb[1]|0)+' B '+(rgb[2]|0)));
      }
      return null;
    };
    const main=L.filter(x=>!(x && x.text)).map(part);
    const text=L.filter(x=>x && x.text).map(part);
    // An NPC's or creature's MODL is its animation file (the CS's "Add Animation File"): an NPC's is usually empty, the race's base animation then.
    const anim=v.tag==='NPC_' || v.tag==='CREA';
    const art=F.mesh? wgEl('div', {class:'edFArt'}, wgEl('canvas', {class:'edPrevCv', width:'128', height:'128', id:'edFMesh', title:anim? 'The animation file, turning' : 'The art file, turning'}),
      field('mesh', anim? 'Animation file' : 'Art file')) : null;
    const inv=F.icon? wgEl('div', {class:'edFArt'}, wgEl('div', {class:'edFIcon'}, wgEl('img', {id:'edFIcon', alt:''})), field('icon','Inventory image')) : null;
    // (the string form's `text` is '' when no part makes one; a part with no field is '' too)
    return wgEl('div', {class:'edForm'+(text.some(Boolean)? ' withText' : '')}, wgEl('div', {class:'edFMain'}, main), wgEl('div', {class:'edFSide'}, art, inv, text));
  },

  /** Morrowind.esm's settings, until Wraithguard sends the load order's. */
  ARMOR_DEFAULT:{slots:{Helmet:5, Cuirass:30, LeftPauldron:10, RightPauldron:10, Greaves:15, Boots:20,
    LeftGauntlet:5, RightGauntlet:5, LeftBracer:5, RightBracer:5, Shield:15}, light:0.6, medium:0.9},

  /** Light, Medium or Heavy for a slot and weight (the game's rule; `armor.py` has it
   *  for the Object Window's column). */
  armorClass(t, type, weight){
    const base=t.slots[type]; if(base==null || !Number.isFinite(weight)) return null;
    const light=base*t.light, med=base*t.medium, slack=5e-4;
    return {cls: weight<=light+slack? 'Light' : weight<=med+slack? 'Medium' : 'Heavy', light, med};
  },

  /** The armor form's Weight class, worked out again as the weight or the slot changes. */
  wireArmorClass(E, body){
    const out=body.querySelector('#edFArmorClass'), lim=body.querySelector('#edFArmorLim');
    const w=body.querySelector('.edFMain [data-path="data.weight"]'), ty=body.querySelector('.edFMain [data-path="data.armor_type"]');
    const F=this._F||{}, cur=f=> f? (('queued' in f)? f.queued : f.value) : null;
    const table=()=>{ const c=(E._cols||{}).ARMO; return (c && c.armorClass) || null; };
    const draw=()=>{
      const t=table()||this.ARMOR_DEFAULT;
      const type=ty? ty.value : cur(F['data.armor_type']);
      const weight=parseFloat(w? w.value : cur(F['data.weight']));
      const r=this.armorClass(t, String(type||''), weight);
      out.textContent=r? r.cls : '—';
      out.className='edArmor'+(r? ' '+r.cls.toLowerCase() : '');
      const fmt=n=>String(Math.round(n*100)/100);
      lim.textContent=r? '(Light up to '+fmt(r.light)+', Medium up to '+fmt(r.med)+(table()? '' : '; Morrowind\'s settings')+')' : '';
    };
    for(const el of [w, ty]) if(el){ el.addEventListener('input', draw); el.addEventListener('change', draw); }
    draw();
    // The load order's own settings, when the Object Window has not fetched them yet.
    if(!table() && E.canEdit && E.canEdit() && E.links().editColumns){
      E.ask('editColumns', {tag:'ARMO'}).then(c=>{ E._cols=E._cols||{}; E._cols.ARMO=c; if(document.body.contains(out)) draw(); }).catch(()=>{});
    }
  },

  /** The form's own controls: flags, choices, colour, script buttons, the pictures. */
  wire(E, body, v){
    const F=this._F||{};
    const cur=f=> ('queued' in f)? f.queued : f.value;
    const send=(path, value, el)=>E.change('editSet', {path, value}, el);
    body.querySelectorAll('[data-fflag]').forEach(cb=>cb.onchange=()=>{
      const f=F[cb.dataset.fflag]; if(!f) return;
      const on=cb.checked!==(cb.dataset.not==='1');
      send(cb.dataset.fflag, this.setFlag(cur(f), cb.dataset.name, on), cb);
    });
    body.querySelectorAll('[data-fenum]').forEach(cb=>cb.onchange=()=>send(cb.dataset.fenum, cb.checked? cb.dataset.on : cb.dataset.off, cb));
    body.querySelectorAll('[data-fradio]').forEach(rb=>rb.onchange=()=>{
      const f=F[rb.dataset.fradio]; if(!f || !rb.checked) return;
      let raw=cur(f);
      for(const n of rb.dataset.all.split(',')) if(n) raw=this.setFlag(raw, n, false);
      if(rb.dataset.name) raw=this.setFlag(raw, rb.dataset.name, true);
      send(rb.dataset.fradio, raw, rb);
    });
    body.querySelectorAll('[data-fcolor]').forEach(ci=>ci.onchange=()=>{
      const f=F[ci.dataset.fcolor]; if(!f) return;
      const h=ci.value.replace('#',''), old=Array.isArray(cur(f))? cur(f) : [0,0,0,0];
      send(ci.dataset.fcolor, [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16), old[3]||0], ci);
    });
    body.querySelectorAll('[data-fnum]').forEach(el=>{
      if(el.min!=='' && el.max!==''){ const rg=[Number(el.min), Number(el.max)]; el.addEventListener('input', ()=>E.markRange(el, rg)); }
      el.onkeydown=e=>{ if(e.key==='Enter') el.blur(); e.stopPropagation(); };
      el.onchange=()=>{
        const f=F[el.dataset.fnum]; if(!f) return;
        const list=JSON.parse(JSON.stringify(cur(f))), i=+el.dataset.fi;
        list[i]= el.value===''? '' : Number(el.value);
        send(el.dataset.fnum, list, el);
      };
    });
    body.querySelectorAll('[data-fnone]').forEach(cb=>cb.onchange=()=>{
      const f=F[cb.dataset.fnone]; if(!f) return;
      if(!cb.checked){ cb.checked=true; return; } // nothing to choose instead: it stays until one of the others is
      let raw=cur(f);
      for(const n of cb.dataset.all.split(',')) raw=this.setFlag(raw, n, false);
      send(cb.dataset.fnone, raw, cb);
    });
    const effList=path=>JSON.parse(JSON.stringify(cur(F[path])||[]));
    body.querySelectorAll('[data-feff]').forEach(el=>{
      el.onkeydown=e=>{ if(e.key==='Enter') el.blur(); e.stopPropagation(); };
      el.onchange=()=>{
        const path=el.dataset.feff, list=effList(path), e=list[+el.dataset.r], k=el.dataset.k;
        if(!e) return;
        const v=el.type==='number'? (el.value===''? '' : Number(el.value)) : el.value;
        e[k]=v;
        if(el.dataset.mag==='1') e.max_magnitude=v; // one magnitude: both ends
        send(path, list, el);
      };
    });
    body.querySelectorAll('[data-feffdel]').forEach(b=>b.onclick=()=>{ const l=effList(b.dataset.feffdel); l.splice(+b.dataset.r, 1); send(b.dataset.feffdel, l, b); });
    body.querySelectorAll('[data-feffadd]').forEach(b=>b.onclick=()=>{
      const l=effList(b.dataset.feffadd); if(!l.length) return;
      l.push(JSON.parse(JSON.stringify(l[l.length-1]))); send(b.dataset.feffadd, l, b);
    });
    body.querySelectorAll('[data-fscript]').forEach(b=>b.onclick=()=>E.openScript('SCPT', b.dataset.fscript, null));
    this.wireRows(E, body, v, send);
    body.querySelectorAll('[data-fdialogue]').forEach(b=>b.onclick=()=>WgDial.forActor(b.dataset.ftag, b.dataset.fdialogue));
    if(body.querySelector('#edFArmorClass')) this.wireArmorClass(E, body);
    // The pictures: the art file turning, the inventory image.
    const cv=body.querySelector('#edFMesh');
    if(this._spin){ this._spin.stop(); this._spin=null; }
    if(cv && F.mesh && cur(F.mesh)) this._spin=WgUI.spinner(cv, {tag:v.tag, id:v.id, model:cur(F.mesh)});
    else if(cv && v.tag==='NPC_') this._spin=WgUI.spinner(cv, {tag:'NPC_', id:v.id, model:''});
    const img=body.querySelector('#edFIcon');
    if(img && F.icon && typeof loadTexture==='function') this.showIcon(img, cur(F.icon));
    // A weapon's damage boxes: the minimum and maximum of a row move together, as the CS's do.
    for(const kind of ['chop','slash','thrust']){
      const lo=body.querySelector('.edFMain [data-path="data.'+kind+'_min"]'), hi=body.querySelector('.edFMain [data-path="data.'+kind+'_max"]');
      if(!lo || !hi) continue;
      for(const [el, edited] of [[lo,'min'],[hi,'max']]) el.addEventListener('change', ()=>{
        if(el.value==='') return;
        const r=this.coupleDamage(Number(lo.value), Number(hi.value), edited);
        const other=edited==='min'? hi : lo, path=edited==='min'? 'data.'+kind+'_max' : 'data.'+kind+'_min';
        const was=other===hi? r.max : r.min;
        if(other.value!=='' && Number(other.value)===was) return;
        other.value=String(was);
        send(path, was, other);
      });
    }
  },

  /** The rows' controls (AI packages, travel destinations, biped rows): each change sends the whole list. A box's value is read
   *  by its kind (a checkbox 0 or 1, a number, a text), and put in the row's key (`data-k`), at `data-i` of a position. */
  wireRows(E, body, v, send){
    const now=path=>this.listNow(path);
    const read=el=>el.type==='checkbox'? (el.checked? 1 : 0) : el.type==='number'? (el.value===''? 0 : Number(el.value)) : el.value;
    const put=(list, el)=>{
      const e=list[+el.dataset.r]; if(!e) return false;
      const k=el.dataset.k, val=read(el);
      if(el.dataset.i!=null){ const at=Array.isArray(e[k])? e[k].slice() : [0,0,0]; at[+el.dataset.i]=val; e[k]=at; } else e[k]=val;
      return true;
    };
    const cells=()=>[...new Set((E.cells||[]).map(c=>c && c.name).filter(Boolean))];
    for(const attr of ['fpkg','fdest','fbip']) body.querySelectorAll('[data-'+attr+']').forEach(el=>{
      const path=el.dataset[attr];
      if(el.type==='number' && el.min!=='' && el.max!==''){ const rg=[Number(el.min), Number(el.max)]; el.addEventListener('input', ()=>E.markRange(el, rg)); }
      if(el.tagName==='INPUT' && el.type!=='checkbox') el.onkeydown=e=>{ if(e.key==='Enter') el.blur(); e.stopPropagation(); };
      el.onchange=()=>{ const list=now(path); if(put(list, el)) send(path, list, el); };
      // Ids as they are typed: actors for a target, cells, the body parts of the garment's kind.
      const kind=el.dataset.fkind;
      if(kind==='actor') el.addEventListener('focus', ()=>E.offerIds(el, ['NPC_','CREA']));
      else if(kind==='object') el.addEventListener('focus', ()=>E.offerIds(el, ['NPC_','CREA','ACTI','DOOR','CONT']));
      else if(kind==='cell') el.addEventListener('focus', ()=>WgUI.offer(el, cells()));
      else if(kind==='body') el.addEventListener('focus', ()=>this.offerBody(E, el));
    });
    const move=(path, r, by)=>{ const l=now(path), to=r+by; if(to<0 || to>=l.length) return; [l[r], l[to]]=[l[to], l[r]]; send(path, l, null); };
    body.querySelectorAll('[data-fpkg-up]').forEach(b=>b.onclick=()=>move(b.dataset.fpkgUp, +b.dataset.r, -1));
    body.querySelectorAll('[data-fpkg-down]').forEach(b=>b.onclick=()=>move(b.dataset.fpkgDown, +b.dataset.r, 1));
    for(const attr of ['fpkg-del','fdest-del','fbip-del']) body.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>{
      const path=b.dataset[attr.replace(/-(\w)/g, (m, c)=>c.toUpperCase())], l=now(path); l.splice(+b.dataset.r, 1); send(path, l, null);
    });
    body.querySelectorAll('[data-fpkg-add]').forEach(b=>b.onclick=()=>{
      const path=b.dataset.fpkgAdd, sel=body.querySelector('[data-fpkg-type="'+path+'"]'), l=now(path);
      l.push(this.newPackage(sel? sel.value : 'Wander')); send(path, l, null);
    });
    body.querySelectorAll('[data-fdest-add]').forEach(b=>b.onclick=()=>{ const path=b.dataset.fdestAdd, l=now(path); l.push(this.newDestination()); send(path, l, null); });
    body.querySelectorAll('[data-fbip-add]').forEach(b=>b.onclick=()=>{
      const path=b.dataset.fbipAdd, l=now(path);
      if(l.length>=this.BIPED_MAX) return;
      const used=new Set(l.map(e=>e.biped_object_type)), slot=(this.BIPED_SLOTS.find(([n])=>!used.has(n))||this.BIPED_SLOTS[0])[0];
      l.push({biped_object_type:slot, male_bodypart:'', female_bodypart:''}); send(path, l, null);
    });
  },

  /** The Construction Set's damage pair: a minimum is 0 or more, a maximum 1 or more; a minimum typed above
   *  the maximum raises the maximum to it, a maximum typed below the minimum lowers the minimum to it
   *  (`cs-ghidra/archive/r18.md` 3). `edited` is 'min' or 'max', the box just typed in. */
  coupleDamage(min, max, edited){
    if(!Number.isFinite(min) || !Number.isFinite(max)) return {min, max};
    let lo=Math.max(min, 0), hi=Math.max(max, 1);
    if(lo>hi){ if(edited==='min') hi=lo; else lo=hi; }
    // The box not typed in only moves for the coupling; the typed one keeps what was typed.
    return {min: edited==='min'? min : lo, max: edited==='max'? max : hi};
  },

  /** The default picture the game draws for an icon it cannot find (or an empty one). */
  DEFAULT_ICON:'Default Icon.tga',
  /** Draws an icon into `img`: the file under `Icons\`, or `Icons\Default Icon.tga` when it is empty or
   *  not found, as the game's icon loader does (`cs-ghidra/archive/r19.md` 1). */
  async showIcon(img, name){
    img.dataset.icon=name||'';   // drawn again from it when the folder of replacement icons changes (`setIconDir`)
    const thumb=async n=>{ try{ const t=n? await loadTexture('icons\\'+n) : null; return t && t.thumb? t.thumb : null; }catch(_){ return null; } };
    const src=(await thumb(name)) || (await thumb(this.DEFAULT_ICON));
    if(src) img.src=src;
  },
};
