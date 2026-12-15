# r46: record vtable slots 11-81, actor subsystems, missing slot-1 loaders (/Morrowind.Original.exe)

Read only (get_functions, get_xrefs_to, search_instructions, get_assembly_context, read_memory, own tab). Nothing in Ghidra was changed. Names file: `r46_classes_names.tsv` (277 rows: 131 high, 102 medium, 44 low; 184 rows are "(no function)" addresses that need a function created first). Confidence H/M/L. Other agents were renaming while I worked, so a few names in the file may already differ (`GUESS_` names I met are listed in the file's current_name column).

Method note: for each class I read the vtable words (`read_memory`), looked every target up (`get_functions`), and read the tiny ones through `get_assembly_context` because most of them have no Ghidra function. A record vtable has 82 slots (0..81) for the plain item classes; Weapon is 83-85 (its tail slots 82+ are the next vtable), NPC/Creature/Container are larger, Reference has 79 slots (0..78). Caller lists from `search_instructions` on `CALL [reg+slot*4]` are noisy (the same offsets are used by every other class), so a role below is called High only when the body itself or a record-specific caller shows it.

## 1. Record vtable slots 11-81 (full object classes)

Classes read: Weapon 0x74a7a4, Armor 0x748258, Clothing 0x748634, MiscItem 0x748e58, Book 0x7484ec, Activator 0x747fc4, Door 0x748a7c, Container 0x74877c, Light 0x749bf4, Static 0x749230, Ingredient 0x748bc8, Alchemy 0x749684, Npc 0x749de8, Creature 0x747a74, Reference 0x74a140. Most slots are shared defaults at 0x4ee920-0x4f1c50 (the base object ctor 0x4f0070 chain), overridden per class only for data getters.

Field facts used below: record tag at +4, flags dword at +8 (bit 5 = deleted, bit 4/15 used by the scene-node clone code, bits 16-31 = scale in thousandths), scene node +0x10 (refcounted), scene use count +0x18, second node +0x24, base object of a Reference +0x28, extra-data list of a Reference +0x44 (node: kind, next, data).

### 1.1 Slots 0-10 (re-checked, adds slots 3 and 4)
| slot | role | impl | conf |
|---|---|---|---|
| 3 | LoadViaSlot1: pushes the stream argument and calls slot 1 | 0x4ee930 shared | H |
| 4 | SaveWithHeader: when bit 5 of flags is clear writes the tag/size/flags header (flags & 0x420) through 0x4b6b00 and then the body | 0x4eeab0 shared (CELL, SCPT override) | M |
| 7 | returns 0 (StubReturnZero 0x408b30) | | H |
| 9 | CopyFrom: only on full classes; the data classes (Race.. GameSetting) have 9-12 slots and slot 9 there is the next vtable | | M |
| 10 | SetId (0x4ef880) | | H |

### 1.2 Slots 11-81
| slot | off | role (Class_Method) | evidence | conf |
|---|---|---|---|---|
| 11 | 0x2c | Object_GetSceneNode: returns node +0x10, 0 when deleted (bit 5) (base 0x4f0fd0). Reference override 0x4e81a0 builds the node when missing (through base slot 79), positions it from the extra data and returns it | NonDynamicData_createReference calls Reference slot 11 right after the ctor and uses the result as the node (error text "Object '%s' model '%s' not found") | M |
| 12 | 0x30 | Object_CanCreateReference (default true 0x6d2ec0; Reference false) | createReference warns "Trying to create reference for ..." and gives up when it returns false | M |
| 13 | 0x34 | default true (NPC, Creature, others), Reference false; role not found | | L |
| 14 | 0x38 | Object_GetName (FNAM). Weapon/Misc/Book +0x44, Ingredient +0x44, Activator +0x38, Armor +0x48, Light +0x34, NPC/Creature/Container +0x70, "" when null | used by every Save (r45) | H |
| 15 | 0x3c | Object_GetIcon: Weapon +0x50, Ingredient +0x88, Light +0x54 | | M |
| 16, 17 | | string getters that return "" in every class sampled | | L |
| 18 | 0x48 | Object_GetModel (MODL). Weapon +0x4c, Armor +0x4c? (0x4a1330 reads +0x48), Activator +0x34, Static +0x34, Door/Ingredient/Light have own functions; NPC overrides with PickNpcAnimationFileName 0x4d5df0 | LoadModel builds the path from it | H |
| 19 | 0x4c | Object_GetScript: Weapon/Misc/Book/Alchemy +0x48, Armor/Light +0x4c, Activator +0x3c, Ingredient +0x84, NPC/Creature/Door/Container +0x74 | slot 56 resolves the same field (MiscItem_ResolveLinks: "Unable to find script '%s' on object") | H |
| 20 | 0x50 | Light +0x70 (time/duration), others stub | | L |
| 21-23 | | NPC: race / class / faction id string (from the record at +0x78 data, else the record +0xb0/+0xb4/+0xb8 id) | | M |
| 24-26 | | NPC: race / class / faction record pointers (+0xb0, +0xb4, +0xb8) | 0x4dad70-90 | M |
| 27 | 0x6c | NPC IsFemale (flag bit 0 of +0x34); default -1 | | M |
| 28 | 0x70 | NPC byte +0xaa (rank?); default -1 | | L |
| 29 | 0x74 | GetLevel: NPC word +0x7c, Creature dword +0x80; default -1 | | M |
| 30, 33, 35 etc. | | see next rows | | |
| 31/35 | | NPC SetReputation / GetReputation (byte +0xa8) | | L |
| 33/34/36 | | NPC byte +0xa9: get / set / add (the get-set-mod trio fits Disposition) | | L |
| 32 | 0x80 | default returns 0 with one argument; NPC override 0x4d5d20 (207 bytes) | not read | L |
| 37 | 0x94 | GetType: Weapon sbyte +0x5c, Armor +0xa8, Clothing sbyte +0xa8 | | M |
| 38 | 0x98 | GetTypeName: type -> string through a table (Weapon 0x7a8cc8, Armor 0x7944f8, Clothing 0x794524) | | M |
| 39 | 0x9c | GetWeight (float). Weapon/Misc/Book/Alchemy +0x54, Armor/Clothing +0xac, Ingredient +0xa8, Light +0x58, Container +0x78 (capacity); default 0.0 | InventoryAddItem, ComputeInventoryBurden, Inventory_AddItem call it; ApplyEncumbrance uses weights | H |
| 40 | 0xa0 | GetValue (r39: Clothing 0x4adfb0): Weapon/Misc/Book +0x58, Alchemy word +0x58, Armor +0xb0, Light +0x5c | TestInfoConditions, barter value | H |
| 41-44 | | NPC set/get health word +0xa2, magicka +0xa4, fatigue +0xa6 (Creature +0xa4/+0xa8/..), Weapon/Armor slot 42 = max condition (+0x5e word / +0xb4) | ComputeArmorRatingAllSlots calls 42 | M |
| 45 | 0xb4 | float default 0.0 (const at 0x746468) | | L |
| 46 | 0xb8 | Armor IsLeftSide (type 2, 6 or 9: left pauldron/gauntlet/bracer), Clothing type 6 (left glove) | | M |
| 47 | 0xbc | IsEssential: NPC flag 0x2, Creature flag 0x80 | | M |
| 48 | 0xc0 | DoesRespawn: NPC flag 0x4, Creature/Container 0x2. Reference override 0x4e7e80 returns the extra-data (kind 4) override when the base is CREA/LEVC/NPC_ | | M |
| 49 | 0xc4 | NPC/Creature/Container flag bit 9 of +0x34 | | L |
| 50 | 0xc8 | default 0 (weapon-weight-for-fatigue virtual per r39_ranged: not this record slot) | | L |
| 51 | 0xcc | GetEnchantPoints (Weapon word +0x68, Armor +0xb8, Clothing word +0xb2, Book +0x64) | | M |
| 52/53 | 0xd0/0xd4 | Get/SetEnchantment: Weapon +0x74, Armor +0xc0, Book +0x68, Clothing +0xb4 | | H |
| 54 | 0xd8 | NPC: address of embedded list +0xe0, Creature +0xe4; Reference tail-calls the base's slot 54 | | L |
| 55 | 0xdc | NPC dword +0xdc, Creature +0xe0: the list of script AI packages. 0x56eeb0 calls it on the base and feeds every node to the package factory 0x56ebf0 | | M |
| 56 | 0xe0 | ResolveLinks (post-load): replace stored names by pointers (script by name through NonDynamicData_findScriptByName, enchantment) then mark modified; logs "Unable to find script". Weapon 0x4f2060, Armor 0x4a0550, Book 0x4a2040, Clothing 0x4a2e60, Light 0x4d1d30, Alchemy 0x4ac2e0, Activator 0x49fad0, Door 0x4a53d0, Ingredient 0x4a5970, Misc 0x4a64a0, Npc 0x4d7120, Creature 0x49d030, Reference 0x4e5a90 | MiscItem version read in full | H |
| 57 | | no-op with one argument (0x4f1c50) | | L |
| 58/59 | | Get/SetAutoCalc: NPC flag 0x10 of +0x34, Alchemy bit 0 of +0x11c | | M |
| 60, 68 | | empty (0x40cde0) | | L |
| 61 | 0xf4 | Object_CreateSceneInstance(ref, flag): builds or clones the scene node for a reference (names "BASE %s", "CLONE %s", "COPY %s"), sets bounds/scale, adds the node to the world, applies enchant glow (WorldController_applyEnchantEffect) when slot 0xd0/4=52 is non-null | callers: VFXManager_createForEffect, SpawnSpellProjectile, ApplyHitFrameDamage | M |
| 62 | 0xf8 | Object_ReleaseSceneNode: drop the use count, detach the node from the world, free +0x10 and +0x24. Actors use 0x4f0890. Reference 0x4e8ab0 also frees an extra-data entry (kind 1) | | M |
| 63 | 0xfc | SetModel (copy string): Weapon +0x4c, Activator +0x34, Static +0x30, Door +0x54, Ingredient +0x64, Light/Armor +0x48, NPC/Creature/Container +0x6c | | H |
| 64, 65 | | one-argument no-ops (probably SetIcon etc.) | | L |
| 66 | 0x108 | IsEditorMarker: ACTI/LIGH compares the model path with "EditorMarker.NIF" (string 0x7a8b9c), STAT checks against two globals; Reference forwards to its base | 0x4f1030, 0x4eb650 | H |
| 67 | 0x10c | SetName (copy string): Weapon +0x44, Activator +0x38, NPC/Creature/Container +0x70 | | H |
| 69 | 0x114 | Object_ReloadModelNamed(name): calls LoadModel (77), renames the node and refreshes bounds | | M |
| 70 | 0x118 | default false, one argument | | L |
| 71 | 0x11c | Object_SetSceneNode(node): replaces +0x10 (refcounted); actors 0x4f0a90, Reference 0x4e8810 | | M |
| 72/73 | 0x120/0x124 | GetScale / SetScale: scale = (flags >> 16) * 0.001 else 1.0 (editor markers skipped); SetReferenceScale 0x4f0ea0 | | H |
| 74, 75 | | default 0; called around LoadCellReferenceSubrecords (extra-data subrecord hooks) | | L |
| 76 | 0x130 | Object_SaveStolenList: writes an STLN subrecord when the stolen-from list from slot 81 is non-empty | 0x4eff30 | M |
| 77 | 0x134 | Object_LoadModel: builds "Meshes\%s" from slot 18 and loads the NIF, returns the node | 0x4f1380, 0x4d2440 (Light) | H |
| 78 | 0x138 | AttachToParentIfStatic(node, ?, parent) for ACTI/DOOR/STAT/CONT and zero-weight LIGH; base 0x4f17f0 does its own tag test | | L |
| 79 | 0x13c | Object_CreateSceneNode(ref) = slot 61 with flag 0; actors have 0x4d80c0 (NPC) / 0x49cf70 (Creature) with body-part handling; Light 0x4d22d0 | | M |
| 80 | 0x140 | Object_ReplaceSceneNodeModel(name): release node, reload model, set name; refused for NPC/CREA without the flag | | M |
| 81 | 0x144 | GetStolenList: pointer to the stolen-from owner list (0x4195e0 for items, Door/Light LEA +0x34); PhysicalObject_getStolenFlag/addStolenFlag/removeStolenFlag call it | | M |
| 84 | 0x150 | add-item (Container, Creature, Npc: 0x4957f0) - r45 | | H |

(The "Slot 11-81 table" columns are slot numbers, vtable offset = slot * 4.)

### 1.3 Per class: where the class-specific values sit (item layouts)
Weapon: name +0x44, model +0x4c, icon +0x50, weight +0x54, value +0x58, type sbyte +0x5c, health word +0x5e, enchant points word +0x68, script +0x48 (slot 19), enchantment +0x74. Armor: name +0x48(?), type +0xa8, weight +0xac, value +0xb0, health +0xb4, enchant points +0xb8, enchantment +0xc0. Clothing: type +0xa8, weight +0xac, enchant points word +0xb2, enchantment +0xb4. NPC: level +0x7c, race/class/faction records +0xb0/+0xb4/+0xb8, health/magicka/fatigue +0xa2/+0xa4/+0xa6, flags +0x34 (1 female, 2 essential, 4 respawn, 0x10 autocalc), spell/AI lists +0xdc/+0xe0. Creature: level +0x80, health +0xa4, flags +0x34 (0x2 respawn, 0x80 essential), lists +0xe0/+0xe4.

## 2. Actor subsystems

### 2.1 Magic list (active effects)
Three layers:
1. Actor list: a `std::list` of active-effect entries at actor+0x1c4 (sentinel node pointer +0x1c8, count +0x1cc). Node: next [0], prev [1], then a 0x38-byte entry copied by 0x51a6a0: +8 serial of the owning ActiveSpell, +0xc effect slot (byte, index into the spell's effect array 0-7), +0xe word effect id, +0x10 byte flag, +0x11 summon flag byte, +0x12 duration, +0x14 magnitude (r40_combat). Readers: MobileActor_isAffectedBySpell 0x52d0e0 (walk nodes, look the ActiveSpell up by serial, compare source), ...ByEnchantment 0x52d145, ...ByAlchemy 0x52d1a5, MobileActor_isDiseased 0x54db85, UpdateActiveMagicEffectIcons 0x5e25b3, PickSummonSpell/CounterEffect (0x537fc0, 0x538140), ComputeHitChance.
2. ActiveSpell objects (tag SPLL, size 0x12c, vtable 0x74aa14, ctor 0x5122c0): +0x1c eight per-effect 0x10-byte sub-tables (array ctor), +0xa0/+0xa4 source pointer and source kind byte (1 spell, 2 enchantment, 3 alchemy), +0xa8 serial (global counter 0x7cf0fc, never 0), +0xb4 state (7 = retire), +0xb8 target reference, +0xbc/+0xc0 caster reference and item/data, +0xe4 source id string (copied for kinds 1-3), +0x104..+0x124 eight-dword per-effect state, +0x124 cleared.
3. MagicInstanceController at world+0x70 (CreateActiveSpell is its method): three red-black maps, +8 serial -> ActiveSpell, +0x18 keyed by the caster/item value, +0x28 keyed by target reference, element count +0x14. Methods: CreateActiveSpell 0x454a60 (refuses when the actor already has that power: spell type 5 found in the actor's table at actor+0x214/+0x220, message GMST 0x5a8 for the player), registerActiveSpell 0x4546c0 (insert existing; each effect pushes a node onto its target's list), UpdateActiveSpellList 0x455290 (per frame: UpdateActiveSpell 0x514380 for every spell, then drop those in state 7 through retireMagicBySerial), getInstanceFromSerial 0x4553b0, FindMatchingActiveSpellOnTarget 0x4555b0, 0x455610 (clear AI packages pointing at an actor), RemoveActiveSpellsOfType 0x4556c0, removeSpellsByEffect 0x455880 (effect id + percent chance), ApplySpellEffectsToTarget 0x516d90 (appends the list node: 0x519de0 allocates, 0x51a6a0 fills).
Facts only; confidence M (structure read, field meanings of +0x10 and +0x104.. not decided).

### 2.2 AI planner and packages
- Object per actor: planner (size 0x98, ctor 0x564ab0), stored at actor+0xc8. Fields: +0 pending script-level package pointer (kind 1-5 in its first word, taken from the base record or a script AI command), +4 actor, +8 assign count (AIPlanner_assignMobileActor 0x564e40 increments it and calls actor vfunc +0x3c), +0xc 32 package pointers, +0x8c package count, +0x90 active index (-1 none), +0x94 float time offset. H.
- Methods: AddPackage 0x564d10 (max 32, active index = lowest), PushActivePackage 0x564d60 (finish current, reset actor word +0x36c, append, activate), RemovePackageAt 0x564bd0, RemoveActivePackage 0x564c50, CompactPackages 0x564cb0, ClearPackages 0x564b30, getActivePackage 0x564df0 (count and index test), IsActivePackageDone 0x564e10, DetachActor 0x564e70 (also removes the actor from the player's enemy list and clears the player-combat flag bit 16 when it was the last), RunPackageEvent 0x565090 (per tick: finish a package whose done byte is set, delete it unless its repeat byte +0x32 is set, cycle the active index; when the pending script package at +0 is set it is converted by the factory 0x56ebf0, the old ones cleared and follower groups rebuilt by 0x5648e0).
- Package wrapper (runtime object, base vtable 0x74ad58, 5 slots): +0x10 kind (Wander 0, Travel 1, Escort 2, Follow 3, Activate 4; -1 after destruction), +0x30 done byte, +0x31 forced-done byte, +0x32 repeat byte, +0x33 started byte, +0x34 actor, +0x24/+0x28/+0x2c destination xyz (0x7f7fffff = none), +0x50 path/target object, +0x14 owned buffer, +5 byte "needs path", +8 dword. Vtable: slot 0 deleting dtor, slot 1 per-tick Update, slot 2 Navigate (default 0x5331b0 steers to the destination through 0x53ed30), slot 3 Process/check (returns true while it may run), slot 4 Finish (planner sets +0x30 then calls it; Wander 0x534080 frees the path object, resets idle and sets actor mode +0xdc = 1). Slots 1-3 meanings are L; slot 4 and the fields are H/M. Existing names GUESS_AiActivateBegin/Update match slot 4 and slot 1 of Activate (the first is a Finish, not a begin).
- Classes (vtable, ctor, dtor): Wander 0x74ad6c, 0x533270, 0x533320; Travel 0x74ad80, 0x5341e0, 0x5342a0; Escort 0x74ad98, 0x534a40, 0x534ab0; Follow 0x74adb0, 0x535420, 0x535520; Activate 0x74adc4, 0x5361c0, 0x536200. Entry tables per class are in the names file.
- ProcessManager (AI manager; ctor 0x56e880): list of planners at +4, critical section +0x1c, active-planner array (max 500) counted at +0x58 from +0x5c, float +0x82c activation distance = [world+0x98] * 6000 + 1000; AddPlanner 0x56ef60, RemoveAllPlanners 0x56e910, CreatePlayerPlanner 0x56eae0, RemovePlannerForReference 0x56f040, LoadPackagesFromBase 0x56eeb0, ActorRegistry functions 0x56f250+ already named.

### 2.3 Animation controller
Names are already in place (AnimationData_ctor 0x46b7a0, UpdateActorAnimation 0x46c860, ...). AnimationData size 0x7e4 (ctor zeroes 0x1f9 dwords, then sets: slot group bytes +0x38.. = 0xff, key indices +0x48.. = -1, group tables at +0x308/+0x314, scales +0x4d8/+0x4dc = 1.0 per r44). New facts: releaseResources 0x46b830 frees 150 per-group pointers at +0x584 and the sequence controller at +0x2c0; bindRootAndBones 0x46b950 stores the root at +0 and looks up bones (Bip01 Spine2 and others into +0x14..); eye blink: amount +0x2ec (0x4706a0, clamp [0,1], -1 off), applied by 0x470700 from the table at +0x2f8; sync after group change 0x470d40 (by group kind from 0x78b0a8). The state object (r44 1b: +0x38 actor, +0x3c anim, +0x98/+0x99 groups) is returned by 0x5264b0 (actor +0x244 area).
M.

### 2.4 Inventory manager
- Inventory object (ctor 0x497a20, debug string "container object List"): +0 byte flag (bit 0 set = stacks hold an ItemStack per record), +4 linked list header, +8 count. ItemStack (class vtable 0x747a60, ctor 0x4974a0): +4 item record pointer (checked by indexOfRecord 0x497b10 and containsRecord 0x49a680), +8 pointer to the per-instance data array (ItemData entries: count, condition, charge, soul), array object +4 pointer table, +8 capacity, +0xc length, +0x10 live count.
- Methods: Inventory_ctor 0x497a20, dtor 0x497a50, clear 0x497ad0, removeStack 0x499040, addStack 0x498900, InventoryAddItem 0x497cd0 (core add, signed count marker), Inventory_AddItem 0x498530, Inventory_removeItemData 0x4997f0, InventoryRemoveItem 0x499550, copyFrom 0x49a000, sortPass 0x49a0f0 with compareStacks 0x49a880 (ordering by record tag), resolveLeveledLists 0x49a190, ComputeInventoryBurden 0x49a080 (uses record slot 39), RunOwnedItemScripts 0x49a4c0, FindInventoryStackById 0x49a6c0, getGoldStackCount 0x49a750; equip side 0x4958b0 (Actor_equipItem, 3330 bytes), 0x496710 (unequip), 0x496d90-0x496eb0 (equipped lookups). 0x499170/0x499370 clear the MobilePlayer apparatus slots at +0x59c..+0x5ac when removing an apparatus item. M.

## 3. Slot-1 loaders (and other class slots) with no Ghidra function
All addresses are code start addresses read from the vtables; no function contains them. Slot 1 (Load):
Activator 0x49fb20, Apparatus 0x49ffa0, Armor 0x4a06c0, BodyPart 0x4a1500, Book 0x4a2160, Clothing 0x4a2fd0, Container 0x4a3d20, Door 0x4a5420, Ingredient 0x4a59d0, Lockpick 0x4a5f60, MiscItem 0x4a64f0, Probe 0x4a6a20, RepairItem 0x4a6f10, Static 0x4a73b0, Class 0x4a8050, Skill 0x4a8870, Spell 0x4aa360, Enchanting 0x4aaff0, Alchemy 0x4abd90, Faction 0x4aceb0, GlobalVariable 0x4ada60, DialogueInfo 0x4af490, DialogueTopic 0x4b2460, Land 0x4cac10, Light 0x4d1dc0, Weapon 0x4f2190, Pathgrid 0x4f3f80, Script 0x4ff700, Sound 0x510680, SoundGen 0x5115f0, Region 0x480fc0 (31). Already functions: Npc 0x4d6350, Creature 0x49c680, Race 0x4a7920, MagicEffect 0x4a9520, GameSetting 0x4b6fa0, LandTexture 0x4c97c0, LeveledCreature 0x4cf420, LeveledItem 0x4d0780, Cell 0x4dcbb0 and the FUN_ ones for Birthsign 0x474840, StartScript 0x482a00.
Slot 2 (Save) without function: Armor 0x4a09c0, Clothing 0x4a3340, Race 0x4a7810, Skill 0x4a87d0, Spell 0x4aa280, Enchanting 0x4aaf40, Alchemy 0x4abc10, GameSetting 0x4b6ec0, LeveledCreature 0x4cf310, LeveledItem 0x4d0670, Npc 0x4d5f00, Creature 0x49c3f0, Birthsign 0x474720.
Slot 9 (CopyFrom, full classes only) without function: Activator 0x49fd20, Armor 0x4a0bf0, Book 0x4a24e0, Clothing 0x4a3590, Container 0x4a4070, Enchanting 0x4ab530, Alchemy 0x4ac450, LeveledCreature 0x4cf5c0, LeveledItem 0x4d0920, Npc 0x4d7340. (Reference 0x4f0e20 is slot 9 of Reference.)
Caution: Race/Class/Skill/GameSetting vtables are 9-12 slots; their slot 9 is the next class's dtor.
A creation pass should create functions at these addresses and name them `Class_Load` / `Class_Save` / `Class_CopyFrom` (rows are in the names file, role starting "(no function)"). Also functions to create for the shared defaults (0x432d80, 0x4979d0, 0x4979e0, 0x4d37a0, 0x4ee920, 0x4ee930, 0x4eeab0, 0x69fc10, 0x6d2ec0 and the tiny getters).

## 4. Not done
- Slots 13, 16, 17, 20, 32, 45, 49, 50, 57, 60, 64, 65, 68, 70, 74, 75, 78 stay L (callers found by `search_instructions` are not record-specific).
- Package vtable slots 1-3 per class: only Activate and Wander slot 4 read.
- Other classes' slot-9 CopyFrom semantics (only inferred from r45).
- NPC/Creature instance interfaces (0x749f68, 0x747bf4) and Reference slot 5-10 overrides beyond 0x4e5a40 not read.
