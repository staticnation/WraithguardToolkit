# Records, plugin and save files

This file covers the plugin and master file formats and how each program reads and writes them: the file layer and
header, the record classes and their virtual slots, the Construction Set's save order, deleted records and header
flags, CELL and reference records (with moved references and a later plugin's partial record, "Phase 2b"), initially
disabled references (ZNAM), LAND, LTEX and VTEX, path grid records, the load-time repairs and messages the CS (and the
game) give, save games (.ess) as far as the loaders show them, game settings (GMST) as data, and how a file name is
resolved against archives and loose files.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

Notes on tags: early rounds (q1 to r25) read `/Morrowind.exe`; their game addresses are the same in the unpatched build
outside the Code Patch's changed functions (METHOD.md). A section name in quotes in the bundle is cited here by the
round and its section number or a short name, e.g. `r4 §Phase 2b`, `q1_save §a`.

## 1. The plugin file layer and the header

### 1.1 Reading and writing records (CS class `TES3File`, 0x4f53c0-0x4f8000)
- The CS's own method names are in its error strings: `TES3File::NextForm`, `SetOffset`, `GetChunkData`, `CloseForm`,
  `CreateTES`. [settled; r40_cs §2.2]
- Writer side: `OpenForm(tag, flags)` writes the 16-byte record header (0x4f7930); `WriteChunk(tag, data, len)` writes
  an 8-byte subrecord header plus the body and adds len+8 to the running length (0x4f79c0); `CloseForm` back-patches the
  length (0x4f7a40). A write failure reports "Write Error in TES file" (0x4f7d10). [settled; r40_cs §2.2]
- Reader side: GetFormTag 0x4f74e0, GetChunkTag 0x4f7580, NextChunk 0x4f75c0, NextForm 0x4f70c0. The header reader is
  0x4f6040 (TES3, HEDR, MAST, DATA). Master checks: "Missing Masterfile" (0x4f6620), "Required file has been altered"
  (0x4f6b10). The CS copies the old file to ".bak" before saving (0x4f7f50). [settled; r40_cs §2.2]
- The CS's data handler builds the file list from `*.esm`, `*.esp` and `*.es?.map` (`BuildPluginFileList` 0x500cb0);
  `ShowLoadProgress` 0x503d50; Object and Reference count reports 0x4ff2b0, 0x4ff4d0; `DataHandler_AddNewObject`
  0x4fd540 holds the "ID is not unique" check; the "BEGIN EXPORT" driver 0x502de0 creates a new plugin (with an
  overwrite prompt). [settled; r40_cs §2.3]

### 1.2 The TES3 header and masters (CS writer 0x4f62b0)
- HEDR is 300 bytes. Then, for each file in the active file's master list (list at plugin+0x4e0, in list order), a
  MAST (the name with its NUL) and an 8-byte DATA taken from a FindFirstFile on "Data Files\<name>" (zeros when the
  file is missing; taken to be the master's size, medium). The header record's own flag dword is 0. [settled; r25 §R25-4]
- Neither program contains the string "Morrowind.esm". The CS adds no master on its own: the list is the plugin's
  masters as they were when it was saved. [settled; r25 §R25-4]
  - App (as of r25): Wraithguard adds the first loaded `.esm` when a patch has none; that is its own choice, not a CS
    rule.
- The header counts are written when the file is closed, at the end of the save. [settled; q1_save §a]

### 1.3 Chunk size limits on read
- The game's ReadChunkData reads an id chunk (0x20, e.g. an NPC NAME) of up to 32 bytes whole. A longer chunk is cut to
  31 characters plus NUL and logs "Chunk size %d too big in chunk %s" (0x79435c). A 32-byte chunk with no NUL fills the
  buffer unterminated. The CS dialogs allow 31 characters (NPC names 23, spells 31: q2_q7, r18). [settled; r25 §R25-5]
- The CS's creature loader warns "The name for Creature '%s' exceeds 23 characters". [settled; r41_cs §3]

### 1.4 Record header flags
- The CS writes `form flags & 0x2420` as a record's header flags (ComputeRecordHeaderFlags, FUN_00547c50): deleted
  0x20, persistent 0x400, blocked 0x2000. Every other in-memory flag is dropped. [settled; q1_save §c, r2_load_prefs §4]
- A CELL loaded from a file is the exception: its writer 0x538f00 writes header flags 0 (section 5.1).
  [settled; r41_cs §1]
- MWSE's form flag names (confirmed in r47_review): 0x2 modified, 0x20 deleted, 0x400 persistent, 0x800 disabled,
  0x2000 blocked. [settled; r47_review]
- The persistent flag 0x400 is set or cleared by FUN_00547910, called from the OK handler of about twenty record dialogs
  from a "Persistent" checkbox, and copied (bit 10) by the copy constructors. Nothing forces NPC_ or CREA persistent, and a
  new NPC_ starts without it. [settled; r68_cs_editor §2, r25 §R25-9]
- The game's shared slot-4 "SaveWithHeader" (0x4eeab0) writes the tag/size/flags header with `flags & 0x420` when bit 5
  (deleted) is clear (game save path). [open (M); r46_classes §1.1]
- App (as of r40_cs): the editor masks flags to the CS set (`CS_FLAGS`) and writes CS-style deleted stubs.

Sources: [r106](archive/r106_replaced_refs_cell_cache_loot_bag.md), [r40_cs](archive/r40_cs.md), [r25](archive/r25.md), [q1_save](archive/q1_save.md), [r2_load_prefs](archive/r2_load_prefs.md), [r41_cs](archive/r41_cs.md), [r47_review](archive/r47_review.md), [r46_classes](archive/r46_classes.md)

## 2. Record classes and their virtual slots

### 2.1 The CS: one vtable layout for every form type
- Every CS object class has the same virtual slots (checked from the data references of 188 functions). r40 gave the
  offsets counted from the Load slot; the vtable offsets (as r3 and r41 use them) are 4 more: [settled; r40_cs §2.1, r41_cs §3]

| vtable offset (r40's offset) | role |
|---|---|
| +0x04 (+0x00) | Load record body: reads subrecords by tag, handles DELE, "Unrecognized ... data" messages |
| +0x08 (+0x04) | Save record: ComputeRecordHeaderFlags, then NAME/MODL/FNAM/... through the chunk writer |
| +0x10 | the "stub for a record loaded from a file" slot (section 4) |
| +0x24 (+0x20) | CopyFrom(other form): type tag check, then field copies |
| +0xe0 (+0xdc) | resolve links after load ("Unable to find script %s on object", "Unable to locate Enchanting %s"); also the post-load repairs of section 9 |
| +0x100 / +0x104 (+0xfc / +0x100) | dialog Fill (record to controls) / Read (controls to record) |

- The vtable offset column is derived (r40's offset + 4); r41 confirmed load +4 and save +8 on Creature (0x6738a8) and
  CELL (0x676084), and r3 places the post-load virtual at +0xe0. [settled; r40_cs §2.1, r41_cs §3, r3 §2]
- Examples of load/save pairs: Armor 0x674018/0x67401c, Clothing 0x674498/0x67449c, Faction 0x675778/0x67577c. Types
  covered: Activator, Apparatus, Armor, BodyPart, Book, Clothing, Container, Door, Ingredient, Lockpick, MiscItem, Probe,
  RepairItem, Static, Light, Npc, Weapon (loader 0x54c800), Race, Class, Skill, MagicEffect, Spell, Enchanting, Alchemy,
  Faction, GlobalVariable, GameSetting, LeveledCreature, LeveledItem, LandTexture, Script, Sound, SoundGen.
  [settled; r40_cs §2.1]
- Outside the vtable each type has `Import<T>TextTable` / `Export<T>TextTable` / `Write<T>ExportRow` (Tools menu), called
  from HandleToolsMenuCommand 0x444590 at 0x4455xx-0x4461xx. [settled; r40_cs §2.1]
- CS loaders and savers found outside that first list: Creature load 0x4bb650, save 0x4bb310; Birthsign load 0x47f9d0,
  save 0x47f890, ctor 0x47f6c0, dtor 0x47f7b0 (M); Region load 0x4957d0, save 0x495bd0, ctor 0x4953e0; PGRD load
  0x5517b0, save 0x5514b0; LAND load 0x50ec00, save 0x510070; CELL load 0x535fc0. [settled; r41_cs §3, r42_cs §4, r45_ltex §2, r4 §How the CS loads it]
- 0x495600 is the Region CopyFrom (copies name, display name, the 10 weather bytes, sleep creature, map colour, sound
  list), not its save. [corrected; r42_cs §4 over r41_cs §3 (which took 0x495600 for the save, medium)]
- 0x50f620, called from the plugin load driver and referring to the LAND/PGRD passes 0x503a40 and 0x503b50, looks like
  the plugin-wide pass that triggers them. No: it reads one LAND when it is needed. [corrected; r118 §3 over r41_cs §3]

### 2.2 The game: record classes (vtables 0x747644-0x74b6fc)
- Every plugin record object has the record tag at +4 (four letters, little-endian), a flags dword at +8 and a vtable.
  Flag bits: bit 1 modified, bit 5 deleted (0x20), bit 6 (0x40) set/cleared by slot 6, bits 4 and 15 used by the
  scene-node clone code, bits 16-31 the scale in thousandths. [settled; r45_classes §2, r46_classes §1]
- Two families: full object classes (items, actor bases, cell, reference; about 82-83 slots, Container, Creature, Npc,
  Spell, Light and Weapon larger) and data records with 9-12 slots (Race, Class, Skill, MagicEffect, Faction, Global,
  Info, Topic, ...). Constructor chain: Record 0x4ee8d0 (vtable 0x74a2d8, 9 slots) -> 0x4eee80 (0x74a2fc) -> 0x4f0070
  (0x74a580, the shared object base every item constructor calls first). Object base fields: +0x10 and +0x24
  ref-counted NetImmerse objects (scene node, second node), +0x14 owner list, +0x18 scene use count, +0x1c/+0x20
  prev/next links, +0x2c id string. A Reference's base object is at +0x28 and its extra-data list at +0x44 (node: kind,
  next, data). [settled; r45_classes §2, r46_classes §1]
- A plain item class has 82 slots (0-81); Weapon 83-85 (its tail runs into the next vtable); NPC, Creature and Container
  are larger; Reference has 79 slots (0-78). [corrected; r46_classes intro over r45_classes §2 (which gave Reference ~82)]
- The class table (sizes from each record factory's allocation, M; slot counts approximate where vtables abut):
  [settled; r45_classes §2]

| class | tag | vtable | slots~ | size | ctor | dtor body |
|---|---|---|---|---|---|---|
| Activator | ACTI | 0x747fc4 | 83 | 0x40 | 0x49f990 | 0x49fa50 |
| Apparatus | APPA | 0x748110 | 82 | 0xb8 | 0x49fe70 | 0x49ff30 |
| Armor | ARMO | 0x748258 | 83 | 0xc4 | 0x4a0360 | 0x4a0450 |
| BodyPart | BODY | 0x7483a4 | 82 | 0x40 | 0x4a1340 | 0x4a1410 |
| Book | BOOK | 0x7484ec | 82 | 0x70 | 0x4a1e90 | 0x4a1f70 |
| Clothing | CLOT | 0x748634 | 82 | 0xb8 | 0x4a2c70 | 0x4a2d60 |
| Container | CONT | 0x74877c | 96 | 0x7c | 0x4a3be0 | 0x4a3ca0 |
| (container-inventory interface) | CONT | 0x7488fc (8) and 0x74891c (88) | | 0x70 | 0x4a41b0 | 0x4a4450 |
| Door | DOOR | 0x748a7c | 83 | 0x80 | 0x4a5300 | 0x4a53a0 |
| Ingredient | INGR | 0x748bc8 | 82 | 0xe0 | 0x4a57f0 | 0x4a5900 |
| Lockpick | LOCK | 0x748d10 | 82 | 0xb8 | 0x4a5de0 | 0x4a5ea0 |
| MiscItem | MISC | 0x748e58 | 82 | 0x60 | 0x4a6320 | 0x4a6400 |
| Probe | PROB | 0x748fa0 | 82 | 0xb8 | 0x4a68f0 | 0x4a69b0 |
| RepairItem | REPA | 0x7490e8 | 82 | 0xb8 | 0x4a6de0 | 0x4a6ea0 |
| Static | STAT | 0x749230 | 82 | 0x34 | 0x4a72d0 | 0x4a7350 |
| Race | RACE | 0x749378 | 9 | 0x1d8 | 0x4a7530 | 0x4a7680 |
| Class | CLAS | 0x74939c | 9 | 0x94 | 0x4a7ee0 | 0x4a7f90 |
| Skill | SKIL | 0x7493c0 | 9 | - | 0x4a8680 | 0x4a87a0 |
| MagicEffect (guess; no tag) | - | 0x7493e4 | 9 | - | 0x4a8c90 | 0x4a8e70 |
| Spell | SPEL | 0x749408 | 80 | 0xf8 | 0x4a9fd0 | 0x4aa0e0 |
| Enchanting | ENCH | 0x749548 | 79 | 0xf8 | 0x4aada0 | 0x4aaea0 |
| Alchemy | ALCH | 0x749684 | 82 | 0x120 | 0x4aba40 | 0x4abb70 |
| Faction | FACT | 0x7497cc | 9 | 0x2a0 | 0x4acc20 | 0x4accf0 |
| GlobalVariable | GLOB | 0x7497f0 | 10 | 0x38 | 0x4ad980 | 0x4ad9f0 |
| DialogueInfo | INFO | 0x749818 | 9 | - | 0x4ae7a0 | 0x4ae8a0 |
| DialogueTopic | DIAL | 0x74983c | 11 | 0x30 | 0x4b2230 | 0x4b2aa0 |
| GameSetting | GMST | 0x749868 | 19 | 0x18 | 0x4b6d80 | 0x4b6e80 |
| LandTexture | LTEX | 0x7498b4 | 9 | - | 0x4c9490 | 0x4c9590 |
| Land | LAND | 0x7498d8 | 32 | - | 0x4c9ff0 | 0x4ca1a0 |
| LeveledCreature | LEVC | 0x749958 | 84 | 0x44 | 0x4cf1a0 | 0x4cf250 |
| LeveledItem | LEVI | 0x749aa8 | 83 | 0x40 | 0x4d0500 | 0x4d05b0 |
| Light | LIGH | 0x749bf4 | 125? | 0x74 | 0x4d1ba0 | 0x4d1c90 |
| Npc | NPC_ | 0x749de8 | 96 | 0xf0 | 0x4d5980 | 0x4d5b20 |
| (Npc instance interface) | NPC_ | 0x749f68 | 100 | - | 0x4d82b0 | 0x4d8300 |
| Creature | CREA | 0x747a74 | 96 | 0xe8 | 0x49c0c0 | 0x49c280 |
| (Creature instance interface) | CREA | 0x747bf4 | large | - | 0x49d410 | 0x49d4f0 |
| Cell | CELL | 0x74a0f8 | 9 | 0x94 | 0x4db500 | 0x4db660 |
| Reference | REFR | 0x74a140 | 79 | - | 0x4e45c0 (guess) | |
| Weapon | WEAP | 0x74a7a4 | 85 | 0x78 | 0x4f1ee0 | 0x4f1fa0 |
| Pathgrid | PGRD | 0x74a8f8 | 10 | 0x3c | 0x4f3b50 | 0x4f3c10 |
| Script | SCPT | 0x74a990 | 12 | 0x70 | 0x4fd830 | 0x4fd8e0 |
| Sound | SOUN | 0x74a9c0 | 11 | 0x58 | 0x510490 | 0x510500 |
| SoundGen | SNDG | 0x74a9ec | 10 | 0x3c | 0x511450 | 0x5114a0 |
| Birthsign | BSGN | 0x747644 | 10 | 0x58 | 0x4745c0 | 0x474680 |
| Region | REGN | 0x7477bc | 10 | 0x78 | 0x480c40 | 0x480d10 |
| StartScript | SSCR | 0x747810 | 10 | 0x34 | 0x482870 | 0x482900 |
| AnimationGroup | ANIG | 0x747880 | 12 | - | 0x4927f0 | 0x492880 |
| Weather records (11 types) | - | 0x746bd4-0x746ca0 | 4-6 each | - | ConstructXxxWeatherRecord | |
| CellManager | - | 0x747838 / 0x74784c | | 0x24 | 0x483620 | |
| InventoryEntry/ItemStack (guess) | - | 0x747a60 | | 0x18 | 0x4974a0 | |
| ActiveSpell | SPLL | 0x74aa14 | 9 | | 0x5122c0 | 0x512190 |

- Container, Creature and NPC each carry two vtable families: the record class and an instance/inventory interface
  (0x7488fc / 0x747bf4 / 0x749f68, the "instance vtables" r39 saw AddItem reach). [settled; r45_classes §2]
- Mobile objects: MobileActor (guess, tag MACT, vtables 0x74ab4c / 0x74ac54 / 0x74ac64, 0x44 sub-object, ctor 0x51f600,
  ConstructActorBase 0x51f970); MobileNpc MACH 0x74ae6c (size 0x56c, ctor 0x54c930, builder ConstructNpcActor 0x54ca50);
  MobileCreature MACR 0x74afa4 (0x3d8, 0x55a2e0); MMBL 0x74b0c0 (role unknown, 0x55e3e0); MobilePlayer MACP 0x74b174
  (0x5662f0, builder 0x565b80); MobileProjectile MPRJ 0x74b2b4 (0xac, 0x572340); MobileSpellProjectile MPSP 0x74b360
  (0xb4, 0x575710). Known slots (r39): projectile +0x14 BeginMove, +0x80..+0x8c contact handlers, +0x98 Launch, +0x9c
  Init/AddToManager, +0xa0 FillSaveRecord; on the NPC class +0xe4 = ComputeArmorRatingAllSlots 0x54d3b0.
  [settled; r45_classes §Mobile objects]

### 2.3 The game: record vtable slots
- Slots 0-10 (all 39 vtables share the fixed addresses): [settled; r45_classes §2, r46_classes §1.1]

| slot | off | role | conf |
|---|---|---|---|
| 0 | +0x00 | scalar-deleting dtor (per class) | H |
| 1 | +0x04 | Load: read the record body (CELL 0x4dcbb0, NPC_ 0x4d6350, RACE 0x4a7920) | H |
| 2 | +0x08 | Save: write subrecords (Activator writes NAME, MODL, FNAM, SCRI) | H |
| 3 | +0x0c | LoadViaSlot1: pushes the stream and calls slot 1 (shared 0x4ee930) | H |
| 4 | +0x10 | SaveWithHeader (shared 0x4eeab0; CELL and SCPT override), see 1.4 | M |
| 5 | +0x14 | SetModified(bool): bit 1 of +8 (0x4eecf0) | H |
| 6 | +0x18 | set/clear bit 6 (0x40) of +8 (0x4eedc0) | L |
| 7 | +0x1c | returns 0 (StubReturnZero 0x408b30) | H |
| 8 | +0x20 | GetId: string at +0x2c or "" (0x4ef8c0); Save also calls it on the script pointer at +0x3c | H |
| 9 | +0x24 | CopyFrom(other): tag check then field copy (APPA 0x4a01e0, BODY 0x4a1710); full classes only. On the 9-12-slot data classes slot 9 is the next class's dtor | M |
| 10 | +0x28 | SetId (0x4ef880) | H |

- Slots 11-81 (offset = slot x 4; most are shared defaults at 0x4ee920-0x4f1c50, overridden per class for data getters;
  classes read: Weapon, Armor, Clothing, MiscItem, Book, Activator, Door, Container, Light, Static, Ingredient, Alchemy,
  Npc, Creature, Reference). Roles marked H in the table are settled; M and L are open. [settled/open as marked; r46_classes §1.2, r45_classes §2]

| slot | role | conf |
|---|---|---|
| 11 | GetSceneNode: node +0x10, 0 when deleted (base 0x4f0fd0); Reference 0x4e81a0 builds the node when missing (through slot 79) and positions it from extra data | M |
| 12 | CanCreateReference (default true 0x6d2ec0; Reference false); createReference warns "Trying to create reference for ..." when false | M |
| 13 | default true, Reference false; role not found | L |
| 14 | GetName (FNAM): Weapon/Misc/Book/Ingredient +0x44, Activator +0x38, Armor +0x48, Light +0x34, NPC/Creature/Container +0x70 | H |
| 15 | GetIcon: Weapon +0x50, Ingredient +0x88, Light +0x54 | M |
| 16, 17 | string getters returning "" in every class sampled | L |
| 18 | GetModel (MODL): Weapon +0x4c, Activator/Static +0x34, Door/Ingredient/Light own functions; NPC overrides with PickNpcAnimationFileName 0x4d5df0 | H |
| 19 | GetScript: Weapon/Misc/Book/Alchemy +0x48, Armor/Light +0x4c, Activator +0x3c, Ingredient +0x84, NPC/Creature/Door/Container +0x74 | H |
| 20 | Light +0x70 (time), others stub | L |
| 21-23 / 24-26 | NPC race / class / faction: id string / record pointer (+0xb0, +0xb4, +0xb8) | M |
| 27 | NPC IsFemale (bit 0 of +0x34); default -1 | M |
| 28 | NPC byte +0xaa (rank?); default -1 | L |
| 29 | GetLevel: NPC word +0x7c, Creature dword +0x80; default -1 | M |
| 31/35 | NPC Set/GetReputation (byte +0xa8) | L |
| 32 | default 0; NPC override 0x4d5d20 not read | L |
| 33/34/36 | NPC byte +0xa9 get / set / add (fits Disposition) | L |
| 37 | GetType: Weapon sbyte +0x5c, Armor +0xa8, Clothing sbyte +0xa8 | M |
| 38 | GetTypeName through a table (Weapon 0x7a8cc8, Armor 0x7944f8, Clothing 0x794524) | M |
| 39 | GetWeight: Weapon/Misc/Book/Alchemy +0x54, Armor/Clothing +0xac, Ingredient +0xa8, Light +0x58, Container +0x78 (capacity) | H |
| 40 | GetValue: Weapon/Misc/Book +0x58, Alchemy word +0x58, Armor +0xb0, Light +0x5c (Clothing 0x4adfb0) | H |
| 41-44 | NPC health/magicka/fatigue words +0xa2/+0xa4/+0xa6 (Creature +0xa4/+0xa8/..); Weapon/Armor slot 42 = max condition (+0x5e / +0xb4) | M |
| 45 | float default 0.0 | L |
| 46 | Armor IsLeftSide (types 2, 6, 9), Clothing type 6 | M |
| 47 | IsEssential: NPC flag 0x2, Creature 0x80 | M |
| 48 | DoesRespawn: NPC 0x4, Creature/Container 0x2; Reference 0x4e7e80 returns the extra-data (kind 4) override for CREA/LEVC/NPC_ bases | M |
| 49 | NPC/Creature/Container bit 9 of +0x34 | L |
| 50 | default 0 | L |
| 51 | GetEnchantPoints: Weapon word +0x68, Armor +0xb8, Clothing word +0xb2, Book +0x64 | M |
| 52/53 | Get/SetEnchantment: Weapon +0x74, Armor +0xc0, Book +0x68, Clothing +0xb4 | H |
| 54 | NPC embedded list +0xe0, Creature +0xe4; Reference forwards to its base | L |
| 55 | NPC +0xdc, Creature +0xe0: the AI package list; 0x56eeb0 feeds each node to the package factory 0x56ebf0 | M |
| 56 | ResolveLinks (post-load): names to pointers (script via NonDynamicData_findScriptByName, enchantment), mark modified, "Unable to find script". Weapon 0x4f2060, Armor 0x4a0550, Book 0x4a2040, Clothing 0x4a2e60, Light 0x4d1d30, Alchemy 0x4ac2e0, Activator 0x49fad0, Door 0x4a53d0, Ingredient 0x4a5970, Misc 0x4a64a0, Npc 0x4d7120, Creature 0x49d030, Reference 0x4e5a90 | H |
| 57 | no-op, one argument (0x4f1c50) | L |
| 58/59 | Get/SetAutoCalc: NPC flag 0x10 of +0x34, Alchemy bit 0 of +0x11c | M |
| 60, 68 | empty (0x40cde0) | L |
| 61 | CreateSceneInstance(ref, flag): builds or clones the node ("BASE %s", "CLONE %s", "COPY %s"), bounds, scale, adds it to the world, enchant glow when slot 52 is set | M |
| 62 | ReleaseSceneNode (actors 0x4f0890; Reference 0x4e8ab0 also frees extra kind 1) | M |
| 63 | SetModel: Weapon +0x4c, Activator +0x34, Static +0x30, Door +0x54, Ingredient +0x64, Light/Armor +0x48, NPC/Creature/Container +0x6c | H |
| 64, 65 | one-argument no-ops | L |
| 66 | IsEditorMarker: ACTI/LIGH model "EditorMarker.NIF" (0x7a8b9c), STAT two globals; Reference forwards (0x4f1030, 0x4eb650) | H |
| 67 | SetName: Weapon +0x44, Activator +0x38, NPC/Creature/Container +0x70 | H |
| 69 | ReloadModelNamed(name) via slot 77 | M |
| 70 | default false | L |
| 71 | SetSceneNode (actors 0x4f0a90, Reference 0x4e8810) | M |
| 72/73 | GetScale / SetScale: (flags >> 16) x 0.001 else 1.0 (editor markers skipped); SetReferenceScale 0x4f0ea0 | H |
| 74, 75 | default 0; called around LoadCellReferenceSubrecords (extra-data hooks) | L |
| 76 | SaveStolenList: writes STLN when slot 81's list is not empty (0x4eff30) | M |
| 77 | LoadModel: "Meshes\%s" from slot 18 (0x4f1380; Light 0x4d2440) | H |
| 78 | AttachToParentIfStatic (ACTI/DOOR/STAT/CONT, zero-weight LIGH; base 0x4f17f0) | L |
| 79 | CreateSceneNode(ref) = slot 61 with flag 0; NPC 0x4d80c0, Creature 0x49cf70, Light 0x4d22d0 | M |
| 80 | ReplaceSceneNodeModel(name); refused for NPC/CREA without the flag | M |
| 81 | GetStolenList (0x4195e0 for items; Door/Light +0x34) | M |
| 84 | add-item of container-like bases (Container, Creature, Npc: 0x4957f0 -> inventory add 0x497cd0) | H |

- Item layouts: Weapon name +0x44, model +0x4c, icon +0x50, weight +0x54, value +0x58, type sbyte +0x5c, health word
  +0x5e, enchant points word +0x68, script +0x48, enchantment +0x74. Armor name +0x48(?), type +0xa8, weight +0xac, value
  +0xb0, health +0xb4, enchant points +0xb8, enchantment +0xc0. Clothing type +0xa8, weight +0xac, enchant points word
  +0xb2, enchantment +0xb4. NPC level +0x7c, race/class/faction +0xb0/+0xb4/+0xb8, health/magicka/fatigue
  +0xa2/+0xa4/+0xa6, flags +0x34 (1 female, 2 essential, 4 respawn, 0x10 autocalc), lists +0xdc/+0xe0. Creature level
  +0x80, health +0xa4, flags +0x34 (0x2 respawn, 0x80 essential), lists +0xe0/+0xe4. [open (M); r46_classes §1.3]
- Slot-1 loaders (Load) that have no Ghidra function in the r46 reading: Activator 0x49fb20, Apparatus 0x49ffa0, Armor
  0x4a06c0, BodyPart 0x4a1500, Book 0x4a2160, Clothing 0x4a2fd0, Container 0x4a3d20, Door 0x4a5420, Ingredient
  0x4a59d0, Lockpick 0x4a5f60, MiscItem 0x4a64f0, Probe 0x4a6a20, RepairItem 0x4a6f10, Static 0x4a73b0, Class 0x4a8050,
  Skill 0x4a8870, Spell 0x4aa360, Enchanting 0x4aaff0, Alchemy 0x4abd90, Faction 0x4aceb0, GlobalVariable 0x4ada60,
  DialogueInfo 0x4af490, DialogueTopic 0x4b2460, Land 0x4cac10, Light 0x4d1dc0, Weapon 0x4f2190, Pathgrid 0x4f3f80,
  Script 0x4ff700, Sound 0x510680, SoundGen 0x5115f0, Region 0x480fc0. Already functions: Npc 0x4d6350, Creature
  0x49c680, Race 0x4a7920, MagicEffect 0x4a9520, GameSetting 0x4b6fa0, LandTexture 0x4c97c0, LeveledCreature 0x4cf420,
  LeveledItem 0x4d0780, Cell 0x4dcbb0, Birthsign 0x474840, StartScript 0x482a00. [settled; r46_classes §3]
- Slot 2 (Save) with no function: Armor 0x4a09c0, Clothing 0x4a3340, Race 0x4a7810, Skill 0x4a87d0, Spell 0x4aa280,
  Enchanting 0x4aaf40, Alchemy 0x4abc10, GameSetting 0x4b6ec0, LeveledCreature 0x4cf310, LeveledItem 0x4d0670, Npc
  0x4d5f00, Creature 0x49c3f0, Birthsign 0x474720. Weapon_Save, Lockpick_Save and Probe_Save are 0x4f2490, 0x4a60b0 and
  0x4a6b70 (METHOD.md). [settled; r46_classes §3]
- Slot 9 (CopyFrom) with no function: Activator 0x49fd20, Armor 0x4a0bf0, Book 0x4a24e0, Clothing 0x4a3590, Container
  0x4a4070, Enchanting 0x4ab530, Alchemy 0x4ac450, LeveledCreature 0x4cf5c0, LeveledItem 0x4d0920, Npc 0x4d7340;
  Reference's slot 9 is 0x4f0e20. Their semantics beyond r45's two are inferred. [open (M); r46_classes §3, r46_classes §4]
- r46 named these as functions created in its pass (METHOD.md); shared defaults to create were 0x432d80, 0x4979d0,
  0x4979e0, 0x4d37a0, 0x4ee920, 0x4ee930, 0x4eeab0, 0x69fc10, 0x6d2ec0. [settled; r46_classes §3]

Sources: [r40_cs](archive/r40_cs.md), [r41_cs](archive/r41_cs.md), [r42_cs](archive/r42_cs.md), [r3](archive/r3.md), [r4](archive/r4.md), [r45_ltex](archive/r45_ltex.md), [r45_classes](archive/r45_classes.md), [r46_classes](archive/r46_classes.md)

## 3. How the CS saves a plugin

### 3.1 Order of records (save driver `SavePluginFile` 0x501f10)
- The driver logs "Begin Saving...", writes the header (0x4f62b0), then saves in fixed phases, each named by a log string
  (0x6bd7b8-0x6bdb8c). Its 51 callees are mostly TES3File methods through thunks. [settled; q1_save §a, r40_cs §2.3]
  1. HEDR / TES3 header.
  2. "SAVE gamesettings": the fixed GMST table (the pointer array at +0x10..+0x17d4 of the data handler).
  3. "globals and classes": GLOB list, then CLAS list.
  4. "factions": FACT.
  5. "races and sounds": RACE list, then (inside a lock, 0x573890/0x5738a0: r118 §4) the sound list.
  6. "skills and magiceffects": the 27 SKIL, then the 143 MGEF, both in fixed index order.
  7. "scripts and regions": SCPT, then REGN.
  8. "birthsigns and StartScripts": BSGN, then SSCR.
  9. "Land Textures": LTEX, renumbered on the way out (3.2).
  10. "the spells" / "all objects": three passes over the data handler's object lists: in merge mode only the special
      forms (FUN_00507990) first, then the +0xc list, then the +8 list's non-special forms. Inside a list the order is the
      list's own (creation/load insertion order), not grouped by type or sorted by id.
  11. "Sort Cell List": merge mode only (3.3).
  12. "SAVE all Cells and Refs": every CELL with its references; after each CELL its LAND (when it has one), then its
      PGRD (when it has one). Land and path grid are interleaved per cell, not in blocks.
  13. "sound gens": SNDG.
  14. "SAVE dialogue": journal topics (type 4) first, then all others; each DIAL followed at once by its INFOs.
  15. Close the file and write the header counts.
- Which of the +8 and +0xc object lists holds which record types was not resolved (Ghidra dropped the `this` pointers).
  The +0xc list holds SPEL only, the +8 list every other object with an id. [settled; r118 §4]
- The order matters to the game only for LTEX before LAND within a file (section 7.3). Morrowind otherwise indexes
  records by type while loading. [settled; q1_save §a, r45_ltex §a]
- Every record goes through `DecideDeletedRecordSave` 0x4fd1d0 (section 4). [settled; r41_cs §1]
- SavePluginFile also calls 0x4f3f90, the routine that strips dialogue hyperlinks (the dialogue export calls it when
  [General] ExportDialogueWithHyperlinks is 0): at every normal save, not in a merge. [settled; r118 §4]
- App (as of r40_cs): the editor writes records in CS order (`build.rs` `cs_order`).

### 3.2 LTEX on save
- "SAVE Land Textures" (string 0x6bd8c8) resets every LTEX's INTV (+0x140) to -1 and the counter DAT_006d3160 to 0, then
  writes each LTEX (0x50cff0) with a fresh INTV from the counter (0, 1, 2, ... in save order, unrelated to a master's
  numbers). [settled; r45_ltex §2, q1_save §a]
- Which LTEX are written: all of them in merge mode; otherwise one that is flagged modified (flags bit 1), or whose owner
  file is the active plugin, or that has no owner. An untouched master LTEX is not written and keeps INTV -1.
  [settled; r45_ltex §2] (the "active file" test itself read through a decompiler variable: M)
- The LTEX full writer's order: DELE first if deleted, NAME, INTV (renumbered), DATA (texture path). [settled; r3 §1b]
- The LAND writer 0x510070 writes, for each VTEX tile, INTV+1 of the stored LTEX (by list slot) as it stands after the
  renumber; a tile whose LTEX was not written has INTV -1 and is written as 0 (no texture). So the CS never renumbers
  VTEX against a master: it writes its own LTEX list and renumbers VTEX against it. [settled; r45_ltex §2]
- How often a used master LTEX is left unwritten is unknown; painting or loading probably flags used LTEX modified (a
  Nexus thread reports CS landmass plugins carrying "dirty" copies of master LTEX). [open (M); r45_ltex §2]
- The CS clears every INTV after each plugin it loads, as the game does. [settled; r118 §3]

### 3.3 Cell sort (merge mode only, `SortCellsForMergeSave` 0x500550)
- Interiors first, sorted by name case-insensitively; then exteriors, x-major then y ascending. A normal save does no
  sort and writes the cell list in its held order. [settled; q1_save §a]
- The data handler flag at +0xb0c8 is the merge-mode flag; with it set, moved-reference blocks are not written, an
  empty path grid is skipped, and the CS decodes every LAND layer on load. [corrected; r42_cs §4 over r5 §1 and q1_save §b (which left the flag unidentified)]

### 3.4 DIAL and its INFOs (`SaveDialogueTopicRecord` 0x4f2ba0)
- DIAL's full writer: NAME, DATA (1 byte, the type at +0x14), end of record; then the topic's INFO list in its held
  order. [settled; q1_save §d, r3 §1a]
- Before each INFO it recomputes PNAM (previous id) and NNAM (next id) from the list neighbours (0x4f2fe0, 0x4f3050),
  so the chain is regenerated at every save. Each INFO is written through the normal dispatcher. [settled; q1_save §d]
- The topics "Initial" and "General" get an extra flag set before saving. [settled; q1_save §d]
- INFO body (`SaveInfoRecord` 0x4ee6c0): INAM, PNAM, NNAM, DATA (12 bytes), ONAM, RNAM, CNAM, FNAM (a "FFFF"-style 5-byte
  string when the faction is the any/-1 marker), ANAM, DNAM, SNAM (only if type == 1), NAME (text, character-cleaned),
  the SCVR filters (each followed by INTV or FLTV), BNAM (result script, not for journal type 4), then QSTN / QSTF / QSTR
  (1 byte each, from flags 0x40 / 0x100 / 0x200). [settled; q1_save §d]
- The NAME text is written whole without a terminator, with trailing space, CR and LF trimmed (0x4ee670, 0x4ee640).
  [settled; q3_q6_dialogue_load §INFO text]
- The CS's DIAL loader `LoadDialogueTopicRecord` 0x4f2dc0 accepts DATA of 1 or 4 bytes and DELE, and maps the
  misspelled topic "Inital" to "Initial". Other helpers: `ChangeDialogueTopicType` 0x4f3360,
  `CheckInfoNeighborStrings` 0x4f30c0 (the "Previous/Following string is different" check), `ConstructInfoRecord`
  0x4ee370. [settled; r40_cs §2.5]
- The game places an INFO by its PNAM only. [settled; r40_cs §3]
- App (as of r40_cs): the editor relinks INFO neighbours only on its own reorder/insert paths (`dialogue.rs`), not on
  every save as the CS does; its QSTN/F/R placement matches the CS.

### 3.5 Dialogue export (related save-like path)
- Export driver 0x4e90c0: opens the export file (mode 1, or 2 for modified-only, buffer 0x2800), reads [General]
  ExportDialogueWithHyperlinks and when it is 0 strips hyperlinks first (0x4f3f90); writes journal topics (type 4)
  first, then three fixed special-topic arrays (table 0x6a5a08), then ordinary topics (type 0). [settled; r41_cs §3]
- Per topic (0x4e84b0, M-H): first rewrites each INFO's previous/next ids, then writes one tab-separated row per response
  (all, or only modified ones): info id, previous id, next id, topic type name (table 0x6a58e8: Topic, Voice, Greeting,
  Persuasion, Journal), topic name, speaker id, response text (blank for journals), disposition/index, rank, sex (blank
  when -1), PC rank, speaker, race, class, faction ("NO FACTION" when -1), cell, PC faction, sound file, six conditions
  (function/type, operator, value each), and for journals "Q%d%d%d" quest flags (bits 6 and 8 of the INFO flags). The
  banner "Exporting %s" goes to the status line. [open (M); r41_cs §3] The full column layout is settled in the text-table
  notes (r59_text_tables, r49_cs_compare).

Sources: [q1_save](archive/q1_save.md), [r40_cs](archive/r40_cs.md), [r41_cs](archive/r41_cs.md), [r45_ltex](archive/r45_ltex.md), [r3](archive/r3.md), [r42_cs](archive/r42_cs.md), [r5](archive/r5.md), [q3_q6_dialogue_load](archive/q3_q6_dialogue_load.md)

## 4. Deleted records

### 4.1 The dispatcher and the stub slot (CS)
- `DecideDeletedRecordSave` 0x4fd1d0: a deleted form that is new to this file is not written at all. A form that came
  from a file (form flag bit 0) is written through vtable slot +0x10; a form made in this session through slot +8 (the
  full writer). [settled; q1_save §c, r2_load_prefs §4, r41_cs §1]
- The generic slot +0x10 is the stub writer 0x547550 (base thunk 0x4023e7; in nearly all of the 50 record and helper
  vtables at 0x673600-0x676c00): when the record is not deleted (flag bit 5 clear) it just calls the full writer (+8);
  when deleted it writes the tag-specific part, then DELE (4 bytes, 0), then closes the record. [settled; r3 §1a, r3 §1b]
- That a form flag bit 0 means "loaded from a file" was an uncertainty in q1; r41 reads the CELL dispatch by it.
  [settled; r41_cs §1 over q1_save uncertainties]

### 4.2 What the stub writes, per class
- Default (CLAS 0x675278, SPEL 0x6752fc, NPC_ 0x675ec0, CREA 0x6738a8, STAT 0x6750cc, DOOR 0x6747c8, MISC 0x674c4c and the
  generic object classes): NAME (id + NUL, id via virtual +0x20), DELE. No body. [settled; r3 §1b]
- GLOB: NAME (recomputed length), DELE. [settled; r2_load_prefs §4, r3 §1b]
- SKIL, MGEF: INDX (4 bytes), DELE. [settled; r2_load_prefs §4]
- DIAL: NAME (topic id + NUL), DATA of 4 bytes from the object's +0x14 (the type byte plus the 3 padding bytes after
  it), DELE. The full writer writes DATA as 1 byte; real Morrowind-written files carry 1 byte and the game reads either
  length. [corrected; r3 §1a over q1_save §c (which gave the stub's DATA as 1 byte)] The padding bytes' values (zeros or
  stale memory): nothing sets them, so whatever was in memory (M). [settled; r118 §4]
- INFO and SSCR: the full body (virtual +8), then DELE. For INFO that body is INAM, PNAM, NNAM, ..., NAME (the text, or
  the literal "EMPTY" when empty). [settled; q1_save §c, r2_load_prefs §4]
- SOUN: NAME (id from +0x11), DELE. [settled; r2_load_prefs §4]
- Internal tag 0x47494e41 writes a 4-byte subrecord with tag 0x59544741 from a byte at +0x10, then DELE. As ASCII the tags
  read 'ANIG' and 'AGTY', and the game's class table has an AnimationGroup class tagged ANIG; the class was not
  identified in the CS. It is AnimationGroup, which only lives in memory. [settled; r118 §4]
- Classes that override slot +0x10:
  - SCPT (vtable 0x676aa4, ctor 0x561a56): thunk 0x404499 -> 0x5643a0 forwards to the full writer, so a deleted master
    script is written in full: SCHD (0x34 bytes), DELE right after it, then SCVR / SCDT / SCTX (full writer 0x5643c0).
    [corrected; r3 §1b over r2_load_prefs §4 (which assumed SCPT used the NAME+DELE base stub)]
  - LTEX (vtable 0x67587c, ctor 0x50ca80): thunk 0x402b99 -> 0x50cfd0 forwards to the full writer: DELE, NAME, INTV,
    DATA. [corrected; r3 §1b over r2_load_prefs §4 (base-stub assumption)]
  - CELL (vtable 0x676084): -> 0x538f00, the cell writer, which writes DELE itself after NAME. [settled; r3 §1b, r41_cs §1]
  - vtable 0x67360c -> 0x49ba60: DELE (value 1 here) then DATA of strlen size from +0x10; vtable 0x676b0c -> 0x56d5b0:
    NAME, DATA 4 bytes from +0x38. They are StartScript and SoundGen. [settled; r118 §4]
- Full writers with their own deleted branch write DELE first, then the whole body: Region 0x495bd0, BSGN 0x47f890,
  0x49ba80 (DELE value 1). This branch is reached only when the driver calls +8 on a deleted form, which the normal path
  does not do except through the overrides above. [settled; r2_load_prefs §4, q1_save §c, r42_cs §4]
- CLAS uses the base stub (NAME + DELE), not a DELE-first full body as q1 grouped it. [corrected; r3 §1b over q1_save §c]
- CELL: NAME, DELE, then the full cell; references: the full reference with DELE in place of DATA. [settled; q1_save §c, r2_load_prefs §4]
- LAND (0x510070) and PGRD (0x5514b0) writers have no DELE branch: a deleted LAND or PGRD is never marked by a stub.
  [settled; r2_load_prefs §4, r13 §CS]
- DELE is 4 zero bytes everywhere (except the 0x49ba60/0x49ba80 writers, value 1). [settled; q1_save §c, r3 §1b]
- App (as of r40_cs): Wraithguard writes CS-style stubs (`cs_stub`); a deleted record that only the file itself has is
  taken out of the file, which agrees with the CS omitting new deleted records.

Sources: [q1_save](archive/q1_save.md), [r2_load_prefs](archive/r2_load_prefs.md), [r3](archive/r3.md), [r41_cs](archive/r41_cs.md), [r42_cs](archive/r42_cs.md), [r13](archive/r13.md), [r45_classes](archive/r45_classes.md)

## 5. CELL records

### 5.1 The two CS cell writers
- `SavePluginFile` reaches both, by case, through the dispatcher: CELL vtable 0x676084 slot +8 is stub 0x402702 ->
  0x537e40 (cells made in this session, flag bit 0 clear); slot +0x10 is stub 0x40114f -> 0x538f00 `WriteCellRecord`
  (cells loaded from a file). [corrected; r41_cs §1 over r40_cs §2.4 (which could not tell which one the driver reaches)]

| | 0x537e40 (new cells) | 0x538f00 (cells from a file) |
|---|---|---|
| header flags | form flags AND 0x2420 | 0 |
| deleted cell | writes nothing | DELE (4 bytes, 0) right after NAME |
| skip rule | writes nothing when the cell is not modified, the plugin is not a master, and no reference or moved record in it belongs to this plugin | none (the dispatcher filtered) |
| references written | those accepted in "new" mode: not deleted, and from this plugin or modified | only references with the modified bit (bit 1), not deleted-new, and not on the two special base objects (DAT_006d5664/68) |

  [settled; r41_cs §1]
- 0x537e40 reads the ini key `NoPermanentTeleportDoors` and writes NAME/DATA/RGNN like the other. [settled; r40_cs §2.4, r41_cs §1]

### 5.2 Subrecord order (both writers)
1. NAME: the cell name. An exterior named "wilderness" or equal to its region's name is written as an empty string (one
   NUL). [corrected; r41_cs §1 over q1_save §b (which said an exterior with no custom name is empty, otherwise grid or region name)]
2. DELE (538f00 only, deleted cells).
3. DATA, 12 bytes: flags dword (bit 0 interior and bit 0x80 "behaves like exterior" recomputed from the live cell), grid
   x, grid y.
4. Exterior or 0x80 cell: RGNN (region id) when a region is set, then NAM5 (4 bytes, map colour) only when the cell's own
   flag 0x40 is set. Plain interior: WHGT (4 bytes) then AMBI (16 bytes: ambient, sunlight, fog colours, fog density). So a
   0x80 interior gets RGNN/NAM5 and no WHGT/AMBI.
5. Moved references (skipped when the data handler flag +0xb0c8 is set): per record MVRF, then CNDT (8 bytes) for an
   exterior destination or CNAM (name) for an interior one, then the whole reference block (section 6.6).
6. Persistent list (cell+0x30): each reference block.
7. Temporary list (cell+0x40): references whose base object has flag 0x400, or that are teleport doors (unless the ini
   key NoPermanentTeleportDoors is set), are written here as persistent; the rest are only counted.
8. NAM0 (4 bytes, the count of the remaining references) when that count is not 0, then those references.
   [settled; r41_cs §1, q1_save §b]
- App (as of r40_cs): the editor's cell layout writes NAME then DELE like 538f00. Wraithguard trusts the file's
  `temporary` flag for NAM0 placement where the CS decides persistence from the base object (0x400) or a teleport door.

### 5.3 Reading a CELL (game: header pass 0x4bd670, body `LoadCellRecord` 0x4dcbb0; CS 0x503e70 / 0x535fc0)
- The header pass reads only NAME (up to 0x40 bytes), DELE and DATA to find or create the cell object. Both programs read
  NAME into a 64-byte local (CS FUN_00503e70, game FUN_004bd670), so 63 characters plus the terminator is the design
  limit; whether a 64-byte name is terminated depends on the buffer being zeroed (not checked). [settled; r44_cells §1.2, r13 §6]
- DATA is accepted at 12 or 24 bytes (the first 12 used). Flags of 0x100 or more: "File '%s' contains corrupt data for
  cell" (CS 0x6be07c, game 0x7a6b80) and the game treats the cell as interior (flag 1 forced). [settled; r13 §6, r44_cells §1.2]
- Below 0x100: if the cell is exterior (bit 0 clear) or has bit 0x80, bit 2 (value 2, "has water") is forced on. A plain
  interior has water only when its own bit 2 is set. [settled; r44_cells §1.2]
- An exterior is found by grid x/y only, an interior by name. A found cell of the other kind logs "Exterior Cell (%d, %d)
  trying to become Interior Cell '%s'!" / "Interior Cell '%s' trying to become Exterior Cell (%d, %d)!"; in save-load mode
  (flag handler+0xb375) the game refuses, otherwise it goes on and overwrites the flags. Not found: a new cell on the
  list at handler+0xb264. [settled; r44_cells §1.2]
- Then: the name is set by 0x4e25e0 (empty NAME, or an exterior whose NAME equals its region id, is stored empty); if
  the cell was not behave-like-exterior before and the new flags are interior+0x80 the water height is reset to 0; flags
  (0x4db9c0), grid x (0x4db9e0, +0x24), grid y (0x4dba00, +0x28). A per-plugin entry {file, offset of this CELL record,
  NAM0 offset = -1} is appended to the list at cell+0x68. A later plugin's cell of the same grid or name merges into the
  same object, the last NAME/DATA/RGNN/AMBI winning field by field. [settled; r44_cells §1.2]
- Interior cell names match case-insensitively in both programs: CS FUN_005008e0 and game FUN_004ba9b0 walk the interior
  list with `_stricmp` (game list at context +0xb264). No hash or normalised key; only ASCII case folds (C locale).
  Exterior cells are keyed by grid (CS FUN_00500960). [settled; r4 §Phase 2c]
- CS callers of the name lookup (26, through thunk 0x403b66): the plugin cell loader FUN_00503e70 (to find the cell to
  merge into, and the "Interior Cell '%s' trying to become exterior" check), the moved-ref resolver, the text import
  FUN_0053a480, script/COC-like paths and door destinations. Game callers (24): the starting-cell loader FUN_0041a070,
  script compile and run (FUN_004fc090, FUN_004f73e0, FUN_004fdb00), save-load FUN_00567040, the moved-ref resolver,
  FUN_00491d90, FUN_0049d030, FUN_004e7d70 and others. [settled; r4 §Phase 2c]
- Which spelling is kept when two plugins differ only in case (the first loaded is expected) was not verified then:
  the last loaded is kept, in both programs. [corrected; r118 §5 over r4 §Recommendation]
- Body subrecords (0x4dcbb0, the cell's vtable +4): NAME (ignored), DATA ("Attempting to reload data for cell"), RGNN,
  NAM5, WHGT, INTV, AMBI, NAM8 (save games), MVRF, CNDT, FRMR, NAM0, DELE. [settled; r44_cells §1.2]
  - RGNN (32 bytes): only for exterior or 0x80 cells; region looked up by id (FindRegionById 0x4ba610, case-insensitive,
    linear) and stored at cell+0x90; not found: "Unable to find Region '%s' in Load for cell".
  - NAM5 (4 bytes): map colour at +0x1c, only for exterior or 0x80 cells.
  - WHGT (float) and the older INTV (int, converted) -> water height at cell+0x90, only for a plain interior; the last
    one read wins. For exterior and 0x80 cells +0x90 is the region pointer; GetCellWaterHeight 0x4e28b0 returns 0.0 and
    SetCellWaterHeight 0x4e2890 does nothing for them.
  - AMBI (16 bytes) -> +0x1c..+0x28 (ambient, sunlight, fog colour bytes R,G,B; fog density float at +0x28), read for
    any cell with no check.
  - NAM0: in a normal plugin load (handler+0xb375 = 0) the offset of this subrecord is stored in the file's cell+0x68
    entry and the loop stops; the temporary references after it are read later, on demand. In save-load mode the loop
    reads every reference.
  [settled; r44_cells §1.2]
- For an exterior, the AMBI slots are shared with the land pointer (+0x20) and the grid x/y (+0x24/+0x28; 0x4e2790,
  0x4e2820), so an AMBI inside an exterior CELL would overwrite them (the CS never writes one there). [open (M); r44_cells §1.2]
- Persistence in a plugin is positional: references before the cell's NAM0 are the persistent list, read when the plugin
  loads; later ones are read on demand by file offset. No per-reference persistent flag is read in the reference loader.
  [open (M-L); r23 §5] New references go to cell+0x30 for NPC_/CREA/NPCC/CREC bases and +0x40 for the rest during the
  persistent pass, +0x58 during the lazy pass. [open (M-H); r44_cells §2.4]

### 5.4 Region record (CS)
- Load 0x4957d0: REGN; NAME (32), FNAM (display name; falls back to the id when empty), WEAT (a 10-byte block), BNAM (sleep
  creature id), CNAM (4-byte map colour), SNAM (33 bytes: id + chance; a missing sound logs "Could not find sound '%s'
  in load for region '%s'."), DELE; afterwards a check warns "Weather Chances do not total 100 percent".
  [settled; r41_cs §3]
- Save 0x495bd0 (vtable 0x6735a8 slot +8, stub 0x403b16): header flags from ComputeRecordHeaderFlags; DELE (4 zero bytes)
  first when deleted (unlike CELL, which writes NAME then DELE); NAME; FNAM; WEAT (10 bytes); BNAM only when a creature is
  set; CNAM (4 bytes); SNAM per sound in list order (33 bytes: the 32-byte id, padded with uncleared memory after the
  NUL, then the chance byte). [settled; r42_cs §4]
- Constructor 0x4953e0 defaults: weather chance bytes 5, 25, 35, 20, 10, 5, 0, 0, 0, 0 (sum 100); map colour 0.
  [settled; r42_cs §4]

### 5.5 Birthsign and Creature loaders (CS)
- Birthsign load 0x47f9d0: BSGN; NAME (32), FNAM, TNAM (texture), DESC (allocated), NPCS spell ids (32 bytes each,
  appended), DELE. [settled; r41_cs §3]
- Creature load 0x4bb650 holds "The name for Creature '%s' exceeds 23 characters" and the type-name mismatch messages;
  save 0x4bb310 writes the subrecords and the AI / travel / NPC-item lists. [settled; r41_cs §3]

Sources: [r41_cs](archive/r41_cs.md), [r40_cs](archive/r40_cs.md), [q1_save](archive/q1_save.md), [r44_cells](archive/r44_cells.md), [r13](archive/r13.md), [r4](archive/r4.md), [r23](archive/r23.md), [r42_cs](archive/r42_cs.md)

## 6. References

### 6.1 How the CS writes a reference (`WriteCellReferenceBlock` 0x5386e0)
- FRMR (the master-index byte remapped through the load order; a new reference takes the next number from the cell's
  counter at +0x13b*4), NAME, UNAM (1 byte, 0, if form flag 0x2000), XSCL (if scale is not 1.0), owner (ANAM NPC / BNAM
  global, or CNAM faction / INDX rank), XSOL, XCHG, INTV + NAM9, DODT then DNAM (destination cell, interior only), FLTV,
  KNAM, TNAM, ZNAM (1 byte, if form flag 0x800), then DATA (24 bytes) or, for a deleted reference, DELE (4 bytes) in place
  of DATA. [settled; q1_save §b, r41_cs §1]
- The CS drops a scale of 1 (no XSCL) and a count of 1 (cleaning). [settled; q1_save §b]
- App (as of r40_cs): Wraithguard's reference run has the same order and keeps the file's XSCL as is (no clamp, no drop
  of 1.0), on purpose.

### 6.2 How the game reads a reference (`LoadCellReferenceSubrecords` 0x4de380)
- Arguments: (ref, file, warn when a base object is missing, ref is new, cell). Called from 0x4dcbb0, 0x4dd6a0 (the
  lazy temporary part) and the savegame loaders 0x4de0a0 / 0x4e0ab0. It first clears record flag 0x8 with 0x4eed40
  (MWSE: `Record::setLinksResolved`; not the blocked flag) and reads subrecords until DATA or DELE, which end the
  reference. An unknown tag is a hard error "LoadReference abnormally terminated..." ("Reference '%s' in Load for cell
  '%s'" / "Unknown Reference in Load for cell"); LVCR is skipped through a nested load. [settled; r44_cells §2, §2.1]
- After a NAME whose base object is not found ("Object reference '%s' missing in..." or "Missing object '%s' for
  reference") an abort flag makes the loader ignore everything but DATA and DELE: the reference is discarded.
  [settled; r44_cells §2]
- Per subrecord: [settled; r44_cells §2.1 unless marked]

| tag | what the game does |
|---|---|
| NAME | 0x20 id; base looked up (0x481eb0); stored at +0x28. For an NPC_ or CREA base (also CONT with an old base) the base's back-pointer +0x18 ("the single persistent instance") is set to this reference; if it already points to another, the second is rejected (warning, treated as missing). PlayerSaveGame is special-cased in saves |
| XSCL | float -> SetReferenceScale 0x4f0ea0 (vtable +0x124): printed with "%.2f" and read back (2 decimals), clamped to 0.5-2.0, stored as thousandths in the high 16 bits of the flags dword (+8), 3D node rescaled |
| ANAM | owner NPC id: must be an NPC_ ("Unable to locate Ownership NPC..."); creates the extra data (0x4e7640), NPC at extra+4 |
| CNAM | owner faction (faction table 0x4ba750) at the same extra+4 slot: owner and faction share it, the last read wins |
| BNAM | global variable (0x4ba820) at extra+8, only if the extra data already exists |
| INDX | faction rank (up to 0x20 bytes) into extra+8, sharing the slot with the global |
| XSOL | soul creature id (0x4b8b60); not found: "Unable to locate soul trapped creature"; an invalid one is cleared with "Invalid trapped soul cleared" (two text variants); valid: extra+0x10 |
| XCHG | enchantment charge float at extra+0x10 (same offset as the soul; an item has one or the other) [settled; r104_held_actors_dead_saves_placed_items §3] |
| INTV | health / condition left, uses or light time, extra+0xc. XHLT is an inventory's tag only, never a reference's [settled; r104_held_actors_dead_saves_placed_items §3] |
| NAM9 | stack count, first field of the extra data |
| FLTV | lock level (signed): creates the lock extra (0x4e7df0). > 0 sets the locked bit (bit 0 of its flags) and the level; 0 or less clears the bit and stores the absolute value; 0x7fffffff becomes 0 |
| KNAM | key id, only after an FLTV, at lock+4; outside a save (handler+0xb375 = 0) a found key also forces the locked bit on |
| TNAM | trap spell id, only after FLTV, at lock+8 after 0x4aa1a0 says it is a usable trap; else "Trap spell '%s' is invalid trap..." and cleared |
| DODT | 24 bytes (position, rotation) -> teleport extra (0x4e7b80) |
| DNAM | destination cell name, only after DODT; a door without DNAM leads to the exterior |
| UNAM | accepted and ignored |
| MNAM | sets flag 0x2000 with 0x4eecc0 (MWSE `Record::setFlagEmptyInventory`); most likely a save-game marker |
| ZNAM | SetReferenceDisabledFlag(true) 0x4eee10 (flag 0x800), reads 1 byte and discards it |
| DATA | ends the reference: 24 bytes, position (ref+0x38..0x40) and rotation (ref+0x2c..0x34); other sizes go through an older layout (L); clears the deleted flag; stores the reference in its base's persistent-instance slot |
| DELE | ends the reference: clears extra data, SetFormDeletedFlag(true), virtual +0x12c on the reference and on its base's instance |

- Lock extra layout: +0 level, +4 key, +8 trap, +0xc flags (bit 0 locked). [settled; r44_cells §2.3]
- MVRF and CNDT belong to the cell loop, not the reference loader. [settled; r44_cells §2.1]
- The CS's reference reader is FUN_005369f0; it applies each present subrecord to the object. [settled; r4 §How the CS loads it, r13 §1]

### 6.3 Scale
- Range 0.5-2.0, clamped silently (not an error) on load, with 2 decimals, in both programs: the scale setter (CS
  FUN_00549720 via thunk 0x4049bc, format "%.2f" at 0x692ff4; game 0x4f0ea0) is called with the clamp flag 1 at every call
  site read (XSCL on load, the render-window scale keys, the reference dialog, the reset to 1.0). [settled; r13 §1, r13 §5, r44_cells §2.1]
- App (as of r13 status): `places.rs` clamps to 0.5-2.0; Verify warns for a loaded scale outside the range.

### 6.4 Initially disabled references (ZNAM, flag 0x800)
- The disabled state is stored only as the ZNAM subrecord in the reference block; references have no record header (they
  are subrecords of the CELL), and a CELL's header flag 0x800 is not what the game uses. [settled; r41_cs §2]
- CS writer (0x538d15): ZNAM with one byte, explicitly 0, when form flag 0x800 is set; after TNAM, before DATA/DELE.
  [settled; r41_cs §2, q1_save §b]
- Both loaders read it, and presence is the whole signal: CS 0x5369f0 calls SetReferenceDisabledFlag(ref, true) 0x547bb0
  and reads the byte into an unused scratch; the game 0x4de380 (case 0x4d414e5a) calls 0x4eee10 and discards the byte.
  [corrected; r41_cs §2, r47_review over r40_cs §3 (which called ZNAM write-only because it searched for a PUSH, not the loaders' switch)]
- The game's reference loader sets the flag for ZNAM in any file it reads; it does not ask whether the file is a save.
  0x4de380 is called from the plugin cell loader 0x4dcbb0 as well as the save loaders, so a plugin's ZNAM is read by the
  game. [settled; r65_leveled_spawns §7, r44_cells §2]
- Before a later record's subrecords are applied to a reused reference, both programs clear 0x800 first; ZNAM then sets it
  again (section 7.4). [settled; r13 §1, r41_cs §2]
- Only loading sets 0x800 in the CS: 0x547bb0 has three callers, the reference loader's ZNAM case (sets it), the cell loader
  0x535fc0 and an unused reload 0x537820 (both clear it). No dialog calls it, the reference dialog 0x41ef80 included, so the
  CS keeps and writes back a ZNAM it loads but cannot add or remove one. MWSE names 0x800 `RecordFlags_Disabled`; the tes3
  maintainer calls ZNAM a save's disabled flag. [corrected; r68_cs_editor §1 over r41_cs §2 (which called ZNAM the CS's
  "initially disabled", then left open what sets it)]
- OpenMW's `CellRef` loader has no ZNAM case: it ends the reference before DATA and `Cell::getNextRef` then stops
  reading the cell's references. [settled; r41_cs §2]
- App (as of r41_cs correction): Wraithguard reads and keeps ZNAM, never sets it, and Verify warns of it.

### 6.5 Blocked (UNAM, flag 0x2000)
- The CS writes UNAM (1 byte, 0) for form flag 0x2000; the game does not read UNAM at all, so "blocked" is a CS setting
  only. The game's MNAM sets 0x2000 (the "emptied" flag, section 11; plugins do not carry MNAM on references).
  [corrected; r44_cells §2.1 over r13 §1 (which named the game's 0x4eecc0 a clear of the "UNAM blocked flag")]
- On reuse of a reference the CS clears only 0x800 (it does not call FUN_00547880 on that path), so a CS load keeps an
  earlier UNAM; the game clears 0x2000 too. [settled; r13 §1, r44_cells §2.2]

### 6.6 Reference ids: FRMR and the master byte
- The FRMR dword's top byte, when non-zero, is the 1-based place of a master in the loading plugin's own master list
  (CS FUN_004f6790, game FUN_004b5cf0; 0 means "this plugin"). The master's load-order slot is kept at file+0x4dc
  (1-based; set by FUN_004bb1d0's two appends, `+0x4dc = count + 1`). [settled; r25 §R25-3, r44_cells §2.2, r35]
- Unpatched game (`LoadCellRecord` 0x4dcbb0, and 0x4dd6a0 for the temporary part): the full id is formed as slot x
  0x1000000 + (FRMR & 0xffffff) and looked for in the cell's own lists (+0x30 by full id, 0x4dba60 on +0x40 and +0x58),
  and when there is no such reference (the master not loaded, or r35's "the AND is not the slot") the first reference in
  the cell with the same low 24 bits (0x4dba10 over +0x30, +0x40, +0x58) is taken, whatever plugin it came from. [corrected; r35, r44_cells §2.2 over r25 §R25-3 (which said a byte past the list or an unloaded master matches nothing: that is the Code Patch's behaviour in /Morrowind.exe)]
- The two readers differ. Before NAM0 (0x4dcbb0) a reference with a zero top byte (the plugin's own) is not looked for: it is
  always new. After NAM0 (0x4dd6a0) it is looked for by its full id and, only when the plugin's header has the master flag
  (TES3 flags bit 0), by the low 24 bits. The full id is a true shift there; r35's AND is in 0x4dcbb0 alone.
  [corrected; r106 §1 over r35, r44_cells §2.2 (an own reference taking a master's over)]
- A match by the low 24 bits edits the reference before NAM0. After NAM0 the reference is kept as it is and the record is
  skipped, except its DELE. So a plugin with the master flag gets no temporary reference whose number is taken in the cell.
  [settled; r106 §1]
- After NAM0 a match by this plugin's own place is kept and skipped in the same way; only a match by a master's own full id is read over. [settled; r116 §5]
  - App (as of r106): `by_low_index` / `in_cell` (gardenfell-world world.rs) let every plugin's own reference take over.
- Only the cell being loaded is searched in the game; there is no neighbour or global search.
  [corrected; r44_cells §2.2 over r4 §Morrowind.exe and r5 (which said the game also searched a global list, FUN_00736830)]
- Not found: a new object; low id = FRMR low 24 bits, full = file slot x 0x1000000 + low; the file's highest reference
  number (file+0x4ec) is raised to cover it. [settled; r44_cells §2.2]
- "Keep Replaced Refs" does not exist in the unpatched game: it is a Code Patch console switch (byte 0x78a450, bit 0); in
  the original the bytes at 0x78a448-0x78a45f are text. The replacement overwrites in place, never kept as a second copy.
  [settled; r44_cells §2.2]
- App (as of r35): Gardenfell's `RefNum::resolve` resolves the patched way; the build warns when a master's place ANDs
  wrong with its load place (`build::master_slot_warnings`).

### 6.7 Deleted references (game)
- A FRMR with DELE in a later plugin: found by id, extra data cleared (0x4e7ab0), SetFormDeletedFlag(true) (0x4eec70),
  virtual +0x12c on it and on its base's reference slot (unlink / destroy). A deleted reference never gets 3D (0x486330
  returns at once when flag bit 5 is set) and the moved-ref resolver detaches the 3D of a deleted moved reference. A
  FRMR with only DELE and no existing object makes a new empty object flagged deleted. [settled; r44_cells §1.2]
- In the lazy pass the same rule applies, and the cell's moved-out id list (+0x54) stops a reference moved away by
  another plugin from coming back to its home cell. It holds MVRF's number as written (the master's place in the plugin's
  own list) and is compared with the load place, so where the two differ the reference is made again and stands twice.
  [settled (the doubling M); r106 §2 over r44_cells §1.2 (M)]

### 6.8 An NPC placed twice
- Message (CS 0x6bf010, game 0x7a7b74): `This npc "%s" has already been used.` + newline + `Only the first reference will
  be used.` [settled; r2_load_prefs §1]
- Each NPC base keeps one "live instance": CS FUN_00531e80 (a virtual on the NPC base, vtable 0x675ff8) checks the base's
  extra-data entry type 1 (pointer at +8; helpers FUN_0053cf50 find, FUN_0053d410 get, FUN_0053d320 set); when it is
  filled it logs the message (Warnings.txt via FUN_00485400) and returns NULL, so the second reference is not
  instantiated. It stays in the plugin. The game does the same inline at 0x4d81a6 (log 0x477400, returns 0), and its
  reference loader rejects a second reference to an NPC_ or CREA base at NAME (6.2). Keyed by base object, not by
  cell; no persistent or "unique" check. [settled; r2_load_prefs §1, r44_cells §2.1] (q3_q6 had left the trigger
  unconfirmed.)
- "Which reference counts as first" is the first instantiated, i.e. by cell load order. [open (M); r2_load_prefs §1]

Sources: [q1_save](archive/q1_save.md), [r41_cs](archive/r41_cs.md), [r44_cells](archive/r44_cells.md), [r13](archive/r13.md), [r4](archive/r4.md), [r40_cs](archive/r40_cs.md), [r47_review](archive/r47_review.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md), [r25](archive/r25.md), [r35](archive/r35.md), [r5](archive/r5.md), [r2_load_prefs](archive/r2_load_prefs.md), [q3_q6_dialogue_load](archive/q3_q6_dialogue_load.md)

## 7. Moved references and a later plugin's partial record (Phase 2b)

### 7.1 How a move is stored on save (CS 0x538f00)
- Each cell keeps a list at cell+0x50 of moved-ref records (flags byte, ref pointer +4, FRMR index +8, CNDT data or CNAM
  name +0xc); the loader fills the same list from MVRF. [settled; r5 §Save]
- The writer's first loop walks that list in the cell being written. For each record whose flag bit 0 is clear (the
  reference is no longer in this cell) and whose reference passes "modified" (FUN_005384b0) it writes MVRF (4-byte index),
  then CNDT (grid x, y of the reference's current cell, read at save time via ref+0x14) for an exterior or CNAM (the
  current cell's name) for an interior, then the full reference (FUN_005386e0), all in the same CELL record.
  [settled; r5 §Save]
- The record is created in the cell the reference left (FUN_00535380 -> FUN_00535820 with the old cell; the editor move
  path is FUN_00507740), so MVRF + CNDT + full reference are written in the home cell's record, not the destination's.
  [settled; r5 §Save]
- The destination cell does not write it again: moved references carry flag 0x40 (set by the reference method at
  vtable +0x18, body FUN_00547980, called with 1 in the move) and FUN_005384b0 rejects a 0x40 reference in the normal
  per-cell loops; only the MVRF loop passes it. A merge writes it in place. [settled; r118 §4]
- A reference moved again (A -> B -> C) gets no new record in B: the record stays in A and CNDT is re-read from its
  current cell (C). Moving it back to the cell holding the record deletes the record (FUN_00535380 else-branch).
  [settled; r5 §Save]
- A reference edited but not moved after a loaded move still writes MVRF + CNDT in the home cell, so a CS-saved plugin
  that merely edits a moved reference re-emits the move (code path only; no real plugin inspected). [open (M); r5 §Save]

### 7.2 How a move is read (CS `FUN_00535fc0`; game 0x4dcbb0)
- On MVRF the loader makes a pending moved record in cell+0x50 with the 4-byte index, flagged unresolved (game: flag 2,
  "pending move"; 16 bytes: flag byte, ref pointer, FRMR id, data); CNDT stores the grid pair (8 bytes) or CNAM the
  interior name (flag bit 4). [settled; r4 §How the CS loads it, r44_cells §1.2]
- On FRMR, if a pending record exists and its index differs, the loader logs "MovedRef (%i) and LoadRef (%i) mismatch in
  load for Cell" (CS 0x6bf314, game 0x7a7dd8), frees the pending record, and the reference stays put. The compare is on
  the low 24 bits only; in the game, with a zero top byte the check is not done. [settled; r4, r25 §R25-10, r44_cells §1.2]
- CS lookup: the cell record being loaded (FUN_00534ed0, lists +0x30 and +0x40), and only if missing and the cell is an
  exterior, the 8 neighbouring grid cells (if loaded). No global search. Interiors have no neighbour search.
  [settled; r5 §Load, r4 §How the CS loads it]
- Found: the object is detached from its cell and reused (no new object), its extra data cleared (7.4), and the record's
  subrecords applied field by field (FUN_005369f0); it is re-inserted in the cell being loaded. Not found with a pending
  record: the CS asks "Moved reference not found in master file. Create New Reference?" (0x6bf2c4). Not found without
  one: a new reference is created silently. [settled; r4 §How the CS loads it]
- Game, not found: the moved reference is created new and the pending record is flagged 8. The move is still carried out;
  only the record and the moved flag go afterwards. The game never asks. [corrected; r106 §2 over r44_cells §1.2 (L-M)]
- Flags of the game's moved record: 1 = back in this cell, 2 = still to be carried out, 4 = the destination is a room's name,
  8 = the reference was made new. [settled; r106 §2]
- Separate duplicate cleanup in the CS (FUN_00535d00, "Duplicate ... removed", 0x6bf218 / 0x6bf258) works by name and
  position, not by index. [settled; r4 §How the CS loads it]

### 7.3 The deferred move
- CS: the resolver FUN_00535a30 is called only from FUN_005349f0, which only `InitializeReferencesAfterLoad` FUN_00501500
  calls, once after all plugins load (phase "Initializing References"). For each pending record that still holds a
  reference it finds the CNDT cell (grid) or the interior by name, and moves the object there (FUN_00535380) when its
  current cell differs. Errors: "Unable to locate Cell (%d, %d) for moved reference" (0x6bf154), "Unable to locate
  Interior Cell '%s' ..." (0x6bf194), "Could not find reference object for moved reference" (0x6bf1d8); a failure deletes
  the pending record. [settled; r4 §How the CS loads it, r5 §Load]
- Game: 0x4bb1d0 calls 0x4db8c0 on every cell, which calls `ResolveMovedReferences` 0x4dc610 (also called from 0x4c54c0),
  after all plugins load. Destination by CNDT (FindExteriorCellByGrid) or CNAM (FindInteriorCellByName); not found:
  "Unable to locate Cell (%d, %d) for MovedRef..." / "Unable to locate Interior Cell '%s'..." (0x7a7cfc, 0x7a7d30,
  0x7a7d6c) and the record is dropped (the reference stays where its FRMR was read). Found: the reference moves to the
  destination's lists (0x4dc0a0: NPC_/CREA/NPCC/CREC to +0x30, others to +0x40); if the destination is the cell itself
  the record gets flag 1; a live reference's 3D is rebuilt at its position. Records flagged 8 are freed at the end.
  [settled; r44_cells §1.2, r4 §Morrowind.exe]
- During load the object stays in the cell record that loaded it (B's home-cell record), so a later plugin's plain FRMR
  in the home cell finds it for an adjacent, a far or an interior destination alike. [settled; r5 §Load]

### 7.4 What a reused reference keeps (CS FUN_00535fc0 -> FUN_005369f0; game 0x4dcbb0 -> 0x4de380)
- The loader detaches the found object and clears its whole extra-data set before reading the later record: CS FUN_0053ced0
  runs 12 clear helpers (extra kinds 0-11) and clears 0x800 via FUN_00547bb0(0); the game clears the persistent-instance
  back-pointer, the blocked and disabled flags, and ClearReferenceExtraData 0x4e4a10 wipes owner, lock, key, trap, soul,
  charge, health, count, teleport. [settled; r13 §1, r44_cells §2.2] The kinds are in r118 §4 [settled].
- Not reset: position, rotation (DATA), scale, the base (unless NAME is present). A field the later record leaves out
  keeps the earlier value for scale, position and rotation and is wiped for owner, lock, key, trap, soul, charge, health,
  count, teleport door and the disabled flag (the game also wipes blocked). [settled; r13 §Answer, r44_cells §2.2]
- So a scale of 1 cannot undo an earlier scale: the CS never writes XSCL for 1, and the reference stays at the earlier
  scale in both programs. A record with no DATA keeps the earlier position; a CS-saved record always has DATA. An owner the
  earlier plugin set is gone when the later record has none. [settled; r13 §Answer]
- App (as of r13 status): Wraithguard carries scale, translation and rotation from the earlier version when the later
  one lacks them (`ordercore::refs::inherited_from`, `editcore::build::carry_geometry`), and takes the later extra-data
  set whole.

### 7.5 Master A, plugin B moves a reference, later plugin C has a plain record for it in its home cell
- One reference, in B's destination cell, with C's fields applied: C's DATA (if present) sets the position, so the
  reference ends up at C's home coordinates inside B's cell and B's position is lost; without DATA B's position
  survives. C does not undo the move by itself. The game gives the same result. [settled; r4 §Answer, r5 §Load, r44_cells §1.2] (exact end position: M-H in r4)
- Two copies arise only when: (1) B's pending record is dropped (MovedRef/LoadRef mismatch, or "No" to "Create New
  Reference?") and a new object is made; (2) C's plain FRMR sits in a different cell record from the one holding the
  object (not home, and in the CS not within the 3x3 around it): the lookup misses and a new object is made silently;
  (3) the master has no such reference. [corrected; r5 §Load over r4 §Answer (which said an interior or far destination could make a duplicate)]
- Which cell record B's MVRF block sits in on load does not change the outcome (r4); on save the CS writes it in the home
  cell (7.1). [settled; r4 §Confidence, r5 §Save]
- App (as of r39_backlog): the moved-reference compare ignores the master byte, as the game's low-24-bit compare does
  (`gardenfell-tes3` `esp.rs`, `world.rs` `drop_mismatched_move`).

Sources: [r4](archive/r4.md), [r5](archive/r5.md), [r13](archive/r13.md), [r25](archive/r25.md), [r44_cells](archive/r44_cells.md), [r39_backlog](archive/r39_backlog.md)

## 8. LAND, LTEX and VTEX

### 8.1 The game's LAND load (0x4cac10, slot 1 of vtable 0x7498d8; no Ghidra function there)
- At plugin load (0x4bd670 LAND branch, a 0x240-byte object): INTV (8 bytes, grid x, y -> +0x230/+0x234) is read first to
  find the cell by grid; the cell must exist already or the LAND is dropped silently. [settled; r44_cells §4]
- DATA (4 bytes) is kept `& 0xfffffc07`: value 1 = heights and normals (VNML, VHGT), 2 = colours (VCLR), 4 = textures
  (VTEX); bit 3 (value 8) is used later as "layers already read". A LAND whose flags have none of bits 0-2 is deleted at
  once. [corrected; r44_cells §4, r23 §5 over r13 §Game (which read value 8 as "no data")]
- WNAM is read only when the chunk is exactly 0x51 bytes (9x9 map colours, via 0x4ce800); VTEX only when DATA has 4.
  The record's file offset is kept at land+0x18 and the flags at +0x14. [settled; r44_cells §4, r13 §Game]
- Heights, normals and colours are not kept at load. When the cell is built, 0x4caf40 (`LoadLandCellLayers`) reopens the
  file at land+0x18 and reads VNML (if 1; 3 bytes per vertex, 65x65), VCLR (if 2; 65x65x3 bytes -> per-chunk ARGB, alpha
  0xff) and VHGT (if 1); 0x4cead0 does the same for WNAM. [settled; r13 §Game, r44_cells §4]
- VHGT decode: a float offset, then per row signed bytes summed, each row's first value carried from the row above; the
  65x65 array is split into 16 chunks of 17x17 (the 4 chunks per side share edge vertices as copies), height stored
  times 8 as a short. [settled; r44_cells §4, r13 §CS]
- Warning 0x7a7794 "Land for cell (%i, %i) in file '%s' does not contain Normal data." when heights were read and normals
  were not. [settled; r13 §Game, r44_cells §4]
- A second LAND for the same cell replaces the first whole (0x4e2820 frees the old object). So the last LAND is the only
  source of every layer: a layer it lacks gets the default, and a LAND with no VTEX does not inherit an earlier plugin's
  textures (all 0xffff). [corrected; r44_cells §4 over r13 §Game (which thought the texture array stayed as an earlier record left it, medium)] (r45_ltex relied on this without rechecking.)
- No join with neighbouring cells: each cell's 65x65 heights come from its own record (the decode loops and the mesh
  builder 0x4cc490 touch only that cell's arrays); a gap between cells is drawn as stored. [settled; r13 §Game, r23 §5, r44_cells §4]
- Land quads are cut by parity: same-parity quads (x and y indices both even or both odd) are cut (x,y)-(x+1,y+1), the
  others (x+1,y)-(x,y+1) (index buffer 0x4ca3c0); the game's height query 0x4ca9e0 uses the same rule (r21).
  [settled; r13 §Ranked differences, r13 §status, r44_cells §4]
- App (as of r13): `landcore` writes a merged cell's LAND as the record the game loads whole, which follows the game;
  its per-layer preview overlay follows the CS only.
- App (as of r13 status): land triangulation by parity is done (`physcore::land_tris`, the preview, `luarun.rs`
  `ground`); Verify warns when a patch's LAND lacks the height bit an earlier plugin's has (`verify::land_loses_heights`).

### 8.2 Defaults for an absent layer and for new land
- Heights -2048.0 units (VHGT offset -256 in eighths, all deltas 0), normals (0, 0, 1) (VNML 0, 0, 127), colours white
  (0xffffff, VCLR 255, 255, 255), textures none (0xffff in memory). CS templates FUN_0050e1c0, copied by
  `BuildLandArraysFromTemplates` FUN_005108f0; game FUN_004ca3c0, and 0x4cbdf0 fills the 16 chunk arrays from the
  template via 0x4ce760 / 0x4ce6d0. [settled; r13 §4, r44_cells §4]
- The CS also keeps a 17x17 per-vertex byte of 1 in a template (DAT_006d3180); not a file field, not traced.
  [open (L); r13 §4]

### 8.3 VTEX to LTEX in the game
- VTEX is 256 16-bit values (16 rows of 16, row-major in record order) stored in the land array at +0x2c. v == 0 is
  stored as 0xffff (none). Otherwise v-1 is the wanted index: a per-LAND cache is tried, then the data handler's global
  LTEX list (handler+0x20, 0x47e710 first / 0x47e720 next) is walked comparing each record's INTV field (+0x13c); the
  first match in list order wins and its list slot (+0x138) is stored. (0x4cad91..0x4cae22) [settled; r45_ltex §1, r44_cells §4]
- No match: "Land (%i, %i) unable to load texture idx %i." (0x7a7764, logged via 0x4cae3f -> 0x477400) with the grid
  x, y and the wanted index v-1 (not v), once per bad tile; the slot stays 0xffff. No second search. [settled; r45_ltex §1, §c]
- Same plugin only: INTV (+0x13c) is set only by the LTEX loader 0x4c97c0 (NAME -> +0x10, DATA file name -> +0x34, INTV ->
  +0x13c), and after each plugin is read the load loop 0x4bb1d0 writes -1 into every LTEX's +0x13c. So a LAND sees only
  the LTEX of its own plugin read before it; a master's LTEX never matches; there is no fallback to a master and no
  "last loaded with that index" rule. [settled; r45_ltex §a, r44_cells §4]
- Consequence: within one file the LTEX must come before the LAND (the CS writes them so); a tool-built plugin with LTEX
  after LAND gets unmatched textures. [open (M); r45_ltex §a] (derived from the code, not tested with data)
- VTEX 0, an unmatched index and an absent VTEX layer all end at 0xffff, which the mesh builder 0x4cc490 draws with the
  default material (0x4c9d50 with a NULL key): "_land_default.tga" (0x7a7750; "Textures\_land_default.tga" at 0x7b859c).
  VTEX 0 is "no texture", not a lookup of INTV -1. The constructor 0x4c9ff0 fills the 128 dwords with 0xffffffff.
  [settled; r45_ltex §b, r44_cells §4] (which function loads the file: M-H, from r44)
- The LTEX table is keyed by NAME, case-insensitive (0x4bd670's LTEX branch walks handler+0x20 with `_stricmp`); INTV is
  only a per-load scratch field. A later plugin's LTEX with the same id keeps the existing record (slot +0x138
  unchanged, 0x4bd670 copies it before merging) and FUN_004c96c0 copies the new name, texture path and INTV into it, so an
  LTEX override retextures master land too (land slots point at the record). [settled; r45_ltex §d, r44_cells §4]
- Two plugins with the same INTV for different ids: two records, each plugin sees only its own. [settled; r45_ltex §d]
- Two LTEX in one plugin with the same INTV: the first in global list order wins, in both programs. [settled; r118 §3]
- The mesh builder indexes the same list by the stored slot (0x47e740), so the land array holds a global list slot, not
  the file's index. [settled; r44_cells §4]
- Outside sources agree: OpenMW keeps LTEX per plugin, treats raw 0 as the base texture, applies index-1, and draws
  `_land_default.dds` with a warning when the lookup fails (its bug #3037 made missing LTEX non-fatal, which shows plugins
  with LAND and no LTEX exist). Tamriel Rebuilt, Merged Lands and Wrye's tool notes are consistent with per-plugin
  indices; no community source says vanilla shows a master's texture. The links are in r45_ltex §3. [open (M-H); r45_ltex §3]
- Whether Tribunal and Bloodmoon tiles depend on cross-file INTV was not checked against the masters (expected
  self-contained). [open (M); r45_ltex §4]
- App (as of r45_ltex, 2026-12-22): the silent fallback to earlier plugins' LTEX was taken out (Static); the load
  warning that names such plugins stays.

### 8.4 The CS's LAND load (`LoadLandRecord` 0x50ec00)
- Eager for every plugin: header (flag offset/size words to +8; the form's file offset +0x18 and the file's (+0x280,
  +0x284) pair to +0x1c/+0x20), DATA (flags into land+0x14, then the "built" bit cleared by 0x5108c0(0)), INTV (grid x, y
  to +0x240/+0x244), VTEX only if DATA has 4 (index-1 mapped to the LTEX form by INTV (+0x140) with its own cache; "Land
  (%i, %i) unable to load texture" (0x6be820) when missing). [settled; r42_cs §4, r45_ltex §c, §2]
- VNML, VHGT and VCLR are decoded only when the loading file is the active plugin (0x4f6f00) or merge mode (+0xb0c8) is
  set, and only for their DATA bit (VNML + VHGT: 1; VCLR: 2); `BuildLandArraysFromTemplates` allocates the 16 sub-meshes
  only then. Each present layer overwrites only its own arrays, so in the CS a later LAND with only VTEX changes only the
  textures. [settled; r42_cs §4, r13 §CS]
- Decoding: VHGT as in the game (x,y = index*128-1024, z = height*8; 16 sub-meshes of 17x17, stride 65); VNML = 65x65x3
  signed bytes / 127, renormalised (zero vectors stay zero); VCLR -> ARGB (alpha 0xff). After the loop, for the active
  plugin outside merge mode: set the "built" bit (0x8), `RecomputeLandNormals` (the stored VNML is not what is used),
  then 0x510ec0 builds the meshes. Scene node name "LAND (x,y)". [settled; r42_cs §4]
- Land and path grids of a plain master are left unallocated; their file offsets are stored by the loader and by the
  passes 0x503a40 (LAND: reads only INTV, finds the cell by grid, stores offset and file pair via 0x539e40) and 0x503b50
  (PGRD: reads DATA and NAME, finds the cell by interior name or grid, stores them at path grid +0x34/+0x38/+0x3c). What
  triggers the later read from those offsets was not found (master LAND and PGRD presumably read when a cell is
  activated). It is read when a cell is shown, by the land editor, by an export and by Fix invalid points (0x50f560). [settled; r118 §3]
- The CS also has editing flags (data handler +0xb0c8, form flag 0x4d8 bit 3) gating whether layers are read.
  [settled; r13 §CS, r42_cs §4] (0x4d8 bit 3 is "active file": r118 §3)

### 8.5 The CS's LAND writer and the first brush stroke
- `SaveLandRecord` 0x510070 writes by the flags: 1 = VNML, VHGT, WNAM (normals renormalised, heights 8 per step, clamp
  127), 2 = VCLR, 4 = VTEX; the raw flags dword is written as DATA, which in memory also carries value 8 (set by
  FUN_005108c0 after the build; vanilla LAND DATA values like 9 and 13 show it). [open (M); r23 §5]
- First brush stroke: the height, texture-style and slope brushes (FUN_005158a0, FUN_00516000, FUN_00517650) call
  FUN_005110d0, which builds absent arrays from the templates and ORs land flag 1; the vertex-colour brush (FUN_00518840)
  ORs 2; none sets 4. A new LAND's flags start at 0 (0x50dcd0). So a first height stroke gives DATA = 9, no VCLR, no VTEX.
  [settled; r23 §5, r69_open_rows §9]
- VHGT: heights are cut to eighths and steps held to +-127; after the first cut step the running height follows what was
  written, and "Error saving land height data" shows. [settled; r69_open_rows §9]
- With normals recomputed on load for the active plugin, the stored VNML of an edited plugin is not trusted; VNML is
  written back from the recomputed normals. [open (M); r42_cs §5]

Sources: [r13](archive/r13.md), [r23](archive/r23.md), [r42_cs](archive/r42_cs.md), [r44_cells](archive/r44_cells.md), [r45_ltex](archive/r45_ltex.md), [r41_cs](archive/r41_cs.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. Path grid records (PGRD)
- CS writer `FUN_005514b0`: DATA (12 bytes; the point count is a 16-bit field), NAME, PGRP (16 bytes per point: x, y, z
  rounded to integers, a flag byte, and the point's edge count as one byte) only when there are points, then PGRC (4 bytes
  per edge: the target index) only when the total edge count is not 0. With the merge flag +0xb0c8 set and no points, the
  record is skipped. [settled; r2_load_prefs §4, r25 §R25-8]
- The per-point count and the sum keep only the low 8 bits (`& 0xff`) while the PGRC loop writes every real edge, so a
  point with more than 255 links gives a PGRC longer than the sum says. [settled; r25 §R25-8] What a reader then does
  (a corrupt file): both programs read only what the counts add up to; and a link to a missing point does not use up its
  number, so every link after the first bad one is lost. [settled; r118 §1]
- Link add (FUN_00550070) rejects a duplicate link and has no cap; add point (FUN_00552110) rejects an exact x, y, z
  duplicate when asked. [settled; r25 §R25-8]
- CS loader 0x5517b0: DATA of 44 bytes (x, y, granularity?, point count at +0x1e; the 0x2c layout ends in a 0x20 name
  tail) or the older 12 bytes; PGRP 16 bytes per point (x, y, z, auto flag, connection count); PGRC all connections as
  32-bit indices, each point taking its count's worth. A full load only for the active plugin (0x4f6f00) or in merge
  mode; for masters only the offset is kept (8.4). [settled; r41_cs §3, r42_cs §4]
- App (as of r25): the path grid editor caps at 65535 points (agrees); Verify warns past 2000 points; nothing for edges.

Sources: [r2_load_prefs](archive/r2_load_prefs.md), [r25](archive/r25.md), [r41_cs](archive/r41_cs.md), [r42_cs](archive/r42_cs.md)

## 10. Load-time repairs and the CS's load messages

### 10.1 The magic-effect flag table and forced fields
- The CS keeps 143 dwords of magic-effect flags at 0x673a60, indexed by effect id (in-memory bits, not the file MGEF
  bits): 0x4 no duration, 0x8 no magnitude, 0x40 can be cast on self, 0x80 touch, 0x100 target; 0x1000 and 0x20000
  cost-related (0x20000 is set only for 85-89, the Absorb effects). [corrected; r2_load_prefs §3 over q3_q6_dialogue_load (which counted 137 entries)]
- No duration (bit 0x4; duration forced to 1): 12, 13, 57, 60, 61, 62, 63, 69, 70, 71, 72, 73, 133. [settled; r2_load_prefs §3, q3_q6_dialogue_load]
- No magnitude (bit 0x8; min and max forced to 1): 0, 2, 39, 45, 46, 58, 60-63, 69-73, 102-116, 120-134, 136-142.
  [corrected; r2_load_prefs §3 over q3_q6_dialogue_load (which ended the list at 136)]
- Lacking 0x40 (not allowed in Constant Effect; 21 ids, 122 of 143 have it): 12 Lock, 13 Open, 44 Charm, 49-56
  Calm/Frenzy/Demoralize/Rally (Humanoid and Creature), 58 Soul Trap, 85-89 Absorb Attribute/Health/Magicka/Fatigue/Skill,
  101 Turn Undead, 118 Command Creature, 119 Command Humanoid, 126 Extra Spell. [settled; q3_q6_dialogue_load, r2_load_prefs §3]
- ENCH post-load `FUN_004df710` (vtable thunk 0x401519, slot +0xe0): for each of the 8 effect slots with a valid id:
  if the cast type (byte +0x2c) is 3 (Constant Effect) the range is set to Self (0), and an effect without 0x40 logs
  `Enchanting '%s' effect %i has invalid forced Self range.` (0x6a5700) and is removed (id -1); for every cast type, bit
  0x8 forces magnitude 1/1 and bit 0x4 duration 1, silently; for type 3 afterwards the autocalc bit (flags bit 0) is
  cleared and two 16-bit fields next to the type byte (cost and charge, probably) are zeroed. [settled; q3_q6_dialogue_load, r2_load_prefs §3] (the zeroed fields are cost and charge: r118 §2)
- ALCH post-load `FUN_004e2440`: the same two forced-to-1 rules on its 8 effects, silently, then the value is recomputed
  if autocalc is set. [settled; r2_load_prefs §3]
- SPEL post-load (vtable 0x6752fc slot +0xe0, thunk 0x402c5c -> 0x4dc800, no Ghidra function): per effect (stride 0x18
  from +0x34) the same 0x8 / 0x4 forcing; if the spell type byte (+0x30) is 1-4 (ability, blight, disease, curse) range =
  Self and area 0, otherwise the range is checked against the allowed-range flags (0x40, 0x80, 0x100) and replaced by a
  default from helper 0x403a85 when not allowed; flag 0x2000 caps magnitudes at 100; then with the autocalc bit (+0xf4
  bit 0) the cost is recomputed into the word at +0x32. No message. [corrected; r3 §2 over r2_load_prefs §3 (which had not found a spell equivalent)] A harmful effect defaults to Target, Touch, Self, another to Self, Touch, Target; the cap is on minimum and maximum alike. [settled; r118 §2]
- INGR post-load (vtable 0x67494c slot +0xe0, thunk 0x402658 -> 0x4cd770) only resolves the script link (+0x88; "Unable
  to find script '%s' on object '%s'.") and calls the shared base post-load: nothing is forced. [settled; r3 §2]
- The game has no "forced Self range" string; the game repairs no spell, enchantment or potion at load (0x4aa680, 0x4ab2e0, 0x4ac2e0). [settled; r118 §2]

### 10.2 Enchantment cast type against the item
- "Enchanting '%s' has invalid cast type for object '%s'" (0x6a4720), rule FUN_004df830 (called from FUN_0054c680 and the
  ARMO, CLOT and BOOK loaders: 0x4c2d35, 0x4c6782, 0x4c8665, 0x54c722); on failure the enchantment link is cleared.
  [settled; q3_q6_dialogue_load]
- Armor and Clothing: Cast When Used (2) or Constant Effect (3) only. Book: Cast Once (0) only, and only when the book's
  +0x60 field is non-zero (almost certainly the scroll flag). Weapon: Cast Once (0) invalid; Cast On Strike (1) always
  valid; 2 and 3 only for weapon types 10 or less; Thrown (11), Arrow (12), Bolt (13) only Cast On Strike.
  [settled; q3_q6_dialogue_load]

### 10.3 Weapon type
- CS WEAP loader FUN_0054c800 (WPDT sizes 0x20 and 0x38 accepted, else "Unrecognized TES3ObjectWEAP WPDT"): the type byte
  (struct +0x60) is compared with 14 signed (JL at 0x54ca73). 14-127 log `Weapon "%s" type is wrong. It is being forced to
  a ShortBladeOneHand.` (CS 0x6c0490, game 0x7a8e00) and become 0. Bytes 0x80-0xFF read as negative and pass unchanged.
  Only the low byte of the 16-bit file field is tested (0x0100 passes as 0). [settled; r2_load_prefs §2, r3 §6]
- Game WEAP loader (0x4f2405..0x4f2425, byte at weapon+0x5c): the same signed test and forcing; then a signed `>= 12`
  turns the record tag to AMMO (0x4f4d4d41 at +4) for types 12 and 13. Negative types fail both and stay weapons.
  [settled; r2_load_prefs §2, r3 §6, r5 §2]
- What a negative type does later in the game (read with MOVSX, tables indexed without a bounds check): the skill table
  at 0x7a8c0c (14 dwords: 22, 5, 5, 4, 4, 4, 7, 6, 6, 23, 23, 23, 23, 23; users 0x473277, 0x4d9d05, 0x4e65c2, 0x4e8ca6,
  0x4e9034, 0x5376a8, 0x556c5e, 0x591404, 0x54d395) gives 255 -> 4 (blunt), 254 -> 23 (marksman), 253 -> 22, 252 -> 7,
  251 -> 6, 250 -> 5; 249..128 read other data (244, 237, 232, 227, 225, 172, 152 give 0; 168 gives 10). The animation
  group table 0x7a8c44 (14 bytes, 0x8a-0x8f) gives bytes 0-127, never a weapon group, and FUN_0054d330 returns that raw
  byte. The name table 0x7a8cc8 (14 pointers "ShortBladeOneHand".."Bolt", read by 0x4f2800, vtable 0x74a7a4 + 0x98)
  returns a non-pointer; any dereference crashes. FUN_004f2810 (9/10/11 -> 12/13/11, else -1) is safe. FUN_004ba570
  returns NULL for skill ids outside 0-26 and FUN_005568f0 (0x556c6e..0x556c73) reads [result+0x1c] unchecked, so most of
  128-249 likely crash on the player's first hit (not run). Damage does not use the type. [settled; r5 §2] (crash path
  M-H, animation path M)
- The other type messages (weapon 0-13, armor 0-10, clothing 0-9, creature 0-3, apparatus 0-3, and "Invalid weapon type for
  weapon '%s'. Weapon type will remain..." 0x6c0658) belong to the text-table import, not load. [settled; q3_q6_dialogue_load, r2_load_prefs §2]
- "Script is not allowed on Ammo" (FUN_0054c680): the test is weapon type >= 11, so Thrown counts as ammo with Arrow and
  Bolt. [settled; q3_q6_dialogue_load]

### 10.4 Other load messages
- "Race \"%s\" already has a default body part" (0x6a5034, FUN_004d4d60, called from FUN_00507870 after load): over BODY
  records that are not deleted, whose id has no ".1st" and whose part type (+0x53 of BYDT) is 0 (Skin), slotted by race,
  sex (flags & 1), vampire flag and part 0-14. A filled slot, except Head (0) and Hair (1), logs "already has a default
  body part for the %s, %s (%s) ... The first part was ... the new part is ..."; the new part replaces the old one (the
  last wins). [settled; q3_q6_dialogue_load]
- "Trap spell '%s' is invalid trap" (0x6bf49c, 0x6bf4f0; CS FUN_005369f0 TNAM case): the spell (FUN_004fd7a0) is checked
  by FUN_004dbd70 over its first 8 slots: valid if it has at least one effect and every present effect is Touch (1)
  without flag 0x20000 (no Absorb, 85-89). Otherwise the trap is cleared and the message logged (with grid coordinates
  for exterior cells); a spell id not found clears the trap silently. [settled; q3_q6_dialogue_load]
- "Invalid trapped soul cleared for soul gem" (0x6bf614, 0x6bf668; XSOL case): accepted only if FUN_00549a80 is false and
  the object has a non-zero value at +0xC8 (the creature's soul value). FUN_00549a80 is true for CNTC, NPCC, CRCC and, by
  bit 3 of +0x4c, for CONT, NPC_ and CREA. In practice: a creature with a non-zero soul value; NPCs and containers are
  rejected. [settled; q3_q6_dialogue_load] The bit is probably FLAG's value 8, as in the game's twin 0x4f0ff0 (true when it is clear). [open (M); r81_open_rows §7] 0x4f0ff0 is `isClone`: always true for NPCC, CREC, CNTC. [settled; r106 §7]
- INFO response text over 512 characters: the CS loader (FUN_004eeee0, NAME case) allocates len+1, keeps it all and only
  warns "Infostring is too long. Should be less than 512 characters.." (0x6a747c). Truncation happens only in the dialogue
  editor and text import ("Characters beyond the 512th will be truncated", 0x6a6b60 via FUN_004e9410; 0x6a6de8 and
  0x6a6d6c via FUN_004eaea0, beyond the 64th for the other field). [settled; q3_q6_dialogue_load]
- The game reads INFO text lazily: FUN_004b1b80 seeks to the INFO by its stored file offset (+0x24) and reads NAME with
  `operator_new(size+1)`, no 512 cap; its main INFO loop (0x4af490) has no NAME case and reads only DATA, DELE, sound and
  conditions. Whether the dialogue window clips long text was not checked. [settled; q3_q6_dialogue_load] (display: open)
- "Text in book '%s' contains invalid characters" (0x6a4b70) is in the book text export FUN_004c78c0, not load: CR LF ->
  `[CRLF]`, tab -> `[TAB]`, then each character checked (FUN_0046cf50 / FUN_0046cf10): valid if `isalnum` or neither a
  control character (below 0x20 as a signed char, so 0x80-0xFF too) nor DEL (0x7f). The same export warns over 29000
  characters, for empty text ("Book '%s' is empty.") and for bad markup. How high bytes fare in the C locale's `isalnum`
  was not checked. [settled; q3_q6_dialogue_load] (high bytes: open (M))
- Other load warnings listed in METHOD.md: "Count of 0 not allowed on items", "The name for NPC '%s' exceeds 23
  characters", "Book '%s' is contains over 29000 characters". [settled; METHOD.md]

Sources: [q3_q6_dialogue_load](archive/q3_q6_dialogue_load.md), [r2_load_prefs](archive/r2_load_prefs.md), [r3](archive/r3.md), [r5](archive/r5.md)

## 11. Save games (.ess) as the loaders show them
- The game's reference loader 0x4de380 also reads save-game subrecords: AI_E / AI_T / AI_W / AI_F / AI_A (packages),
  NPDT / CHRD / CREC / ACDT (actor data), ACSC / LSAC / NTSC ... (state clones), TDAD / TDAA, XPWS?, SPWP / SPLS
  (spells), LVCR (a nested leveled-creature record), NAM0 and others. [settled; r44_cells §2.1] (field names L)
- Save-load mode is the data handler flag +0xb375: the cell loader then reads every reference past NAM0, refuses an
  interior/exterior swap, and a key (KNAM) does not force a lock on. CELL bodies in saves can carry NAM8. The save
  loaders 0x4de0a0 and 0x4e0ab0 are near-copies of the reference loader path. [settled; r44_cells §1.2, §2.1, r4 §Morrowind.exe]
- MNAM (1 byte, flag 0x2000) is a container's or body's "emptied" flag (the game's own name for the setter 0x4eecc0; worked out as
  its window closes, 0x4a4460, and dropped by the respawn, 0x4c3b00), not a mark of a save. [settled; Play 2026-12-28; corrects r44_cells §2.1]
- ZNAM in a save sets the disabled flag the same way as in a plugin. [settled; r65_leveled_spawns §7]
- The save-load code FUN_00567040 finds interior cells by name with `_stricmp`. [settled; r4 §Phase 2c]

### 11.1 What the game writes, and in what order (`saveGame2` 0x4bbc30, called by `saveGame` 0x4c4250)
All of 11.1 to 11.5 is [settled; Play 2026-12-28], read in the unpatched Morrowind.exe and held against three real saves.
- Order: TES3; GLOB (every global); then what is changed or made: CLAS, FACT, SCPT, REGN, SPEL; the changed base records
  (NPC_, CREA, CONT, BOOK, ...), with every live clone among them (NPCC, CREC, CNTC); CELL; the player's REFR; DIAL with its
  INFOs (journal topics first); QUES; JOUR; KLST; FMAP; PROJ; PCDT; STLN; GAME; SPLM; VFXM.
- Header (`writeSaveHeader` 0x4b54a0): HEDR (file type 32, the description is the name the load menu lists), MAST + DATA (the
  file's size, low dword first), GMDT (124: health now, health most, GameHour, Day, Month, Year, the cell's name in 64,
  DaysPassed, the player's name in 32), SCRD (20) and SCRS (the picture; both may be missing, 0x4b4940 and 0x4b4c00).
- A master that is missing or of another size brings a warning with a choice, not a refusal (0x4c4530, 0x4b5ae0, 0x4b6040).

### 11.2 How a save is loaded (`loadSaveGameCommonCode` 0x4c54c0, records through 0x4bd670)
- One pass in file order. An unknown record or one that fails is logged and skipped, and the load goes on with a message at
  the end; a missing record leaves what the load order gives. No QUES: the journal starts empty.
- What the order must keep:
  - NPCC of the player before its REFR: the REFR's NAME is looked up among the objects (0x4de380), and DATA then asks that
    object whether it is a clone with no check for none, so a player's reference with no object crashes.
  - In the REFR, NAME before ACDT before CHRD: ACDT makes the player's actor. The FRMR is read and not used.
  - The REFR before PCDT: with no actor yet the whole of PCDT is skipped, with no word.
- GAME (GMDT, 96: the cell's name in 64, grid x, grid y, the weather now, the next one or -1, the change's percent in a byte
  at +80, the hour of the next change at +84, the midnights before it at +88, the red moon at +92). The name is compared with
  every cell's own (0x4e2590: a room's or square's name, else its region's name, else `sDefaultCellname`); when the one found
  is outside, the square is then found by the grid. Not found: the player is put at the nearest Divine Intervention marker to
  0, 0, 0, its position lost.
- A CELL of a room must be one the load order has (0x4bd670 refuses it otherwise), and its DATA flags replace the cell's
  (a bare 0x1 would take away its water and let the player sleep there). An outside square with no record is made.

### 11.3 The player's records
- NPC_ `player`: a plugin's record, which takes the place of the load order's whole (so head, hair, race and class must be in
  it). FLAG 0x8 (a base record) and 0x1 female; auto-calculate is dropped for the player (0x4d6350). A race or class with no
  record becomes the first of the load order (0x4d7060). A class made in the game is a CLAS with the id
  `NEWCLASSID_CHARGEN`, always in the save.
- NPCC `PlayerSaveGame`: NPDT (8) is disposition (a short), the reputation (a byte; the player's own), and the clone's number.
  NPCO as in a plugin, each stack's own data after it (0x4998e0: XIDX its place, the owner, SCRI and locals, XCHG the charge or XSOL the soul, then always
  XHLT, the condition as an int or a light's time as a float) [settled; r73_reading_list §5.3]. App (5.0.11,
  `save_ess_write.rs` `copy_data`): the player's copies that are not as new, XIDX from 0, XCHG or XSOL, XHLT; no owner or
  SCRI (Play keeps none on a copy); the worn copy's place in its WIDX. XIDX is 4 bytes, the place in the stack's data list from 0, in that
  list's order (no order by worn or not); XHLT is written for every copy that has data; XCHG when the charge is not -1, not
  below 0 and the object has an enchantment, whatever its cast type [settled; r97_saved_effects §3]. WIDX is a place in the inventory sorted by name, then by id, no case
  (`game_inventorySort` 0x5dfc40, done before the save and again at the load), and the place of the item's data or -1 (the
  game then gives the worn thing new data, 0x495110). A thing the load order has not is dropped with a message.
- ACDT, 264 bytes (`MACT::save` 0x51ffc0, read by 0x5213c0; shorter is filled with 0, longer refused): velocity +0; flags
  +12 (0x1 holding breath, 0x8 weapon drawn, 0x10 magic readied, 0x8000 werewolf, 0x200 nobody has looked for the player yet, 0x1000 has noticed; the rest in r117 §1 [corrected; r117 §1]); breath
  +16 (with 0x1 clear the value goes into the game's one step-down height, 64, so a 0 there makes every actor fall off
  every slope); the target's first place +20; ammunition +32; why it fights +36 (-1 none); health +40, **fatigue +48,
  magicka +56**, the magicka multiplier +64, weight +72, each now then most; the eight attributes +80; 28 ints +144: the 24
  effect slots (combat.md), then fight, flee, hello, alarm (the player's 30, 30, 30, 0); barter gold +256; the hour of
  death +260; an AI byte +262.
- At the load the most magicka (intelligence x the multiplier), fatigue (four attributes) and weight are worked out again,
  the shares kept (0x527bc0). Health under 1 is a dead player.
- CHRD: 27 skills, now then base. ACSC, ACSL, STPR, ND3D and the rest may be missing.
- The player's abilities and worn constant enchantments are in force only through SPLM: the load starts none of them
  (0x52c9b0 and 0x52cf40 have no caller on this path).

### 11.4 PCDT (`MACP::save` 0x566770, `MACP::load` 0x567040): every subrecord may be missing
- DNAM a topic known, one each. MNAM the Mark's cell, before PNAM.
- PNAM, 212: flags +0; the level's progress +4 (a byte); the experience in each skill +8 (27 floats, not a share); the skill
  gains of each attribute +116 (8 bytes) and of each specialization +208 (3 bytes: combat, magic, stealth); telekinesis +124,
  the vision change +128, the detect ranges +132 to +140; the Mark's place +144, facing +156 and square +160; the last
  ammunition count +168; the look up and down as a 3 x 3 rotation +172 (all 0 leaves the camera no rotation).
- Flags: 0x1 view switch off, 0x4 controls off, 0x10 / 0x20 / 0x40 sleeping, resting, waiting, 0x80 weapon and 0x100 magic
  readied, 0x200 in jail, 0x400 the bounty suspended, 0x1000 jumping off, 0x2000 looking off, 0x4000 vanity off, 0x8000
  fighting off, 0x10000 magic off, 0x20000 third person, 0x40000 teleporting off (+0xe0), 0x80000 levitation off (+0xe1),
  0x100000 known as a werewolf. A new game and a load clear +0xe0 and +0xe1 first (0x40e8a0).
- SNAM 30 places the player was at, NAM9 the last one used; CNAM the bounty (left out at 0); BNAM the birthsign; NAM0 to NAM3
  the apparatus last used; ENAM the last outside square, LNAM the square the land is loaded round; KNAM ten quick keys of 40
  (a kind: 1 a thing, 2 magic; the id at +1; the item's data at +36, -1 none); AADT, ANIS, RNAM and WERE as they apply.
- FNAM, 44: rank, reputation and flags as ints (0x1 joined, 0x2 expelled), the id at +12 (0x4ad8c0, 0x4ad910). Written for
  every faction with any of the three (0x4ad950).

### 11.5 For the export's next step: the world's changes
- CELL (0x4e1d10): NAME, DATA (the cell's own flags, x, y), WHGT for a room, NAM8, then each changed reference as in a plugin,
  with no NAM0 count. For a room write the flags the load order gives it.
- FRMR (`saveReference` 0x4e1400): the low 24 bits are the reference's number in its own plugin, the top byte the plugin's
  place in the save's MAST list, from 1; 0 is a reference made in the game, numbered from 1 through the whole save. The
  loader (0x4dcbb0) takes the place back to the load slot. (A save with eight-byte FRMRs comes from a patched game.)
- A changed reference is written whole and the loader first clears what it had (attachments, the emptied and disabled
  flags): NAME, what applies of ACTN, STPR, MNAM, XSCL, owner, charge, INTV and NAM9, the door's end, the lock (FLTV, a lock
  that is open as a negative level), KNAM, TNAM, the actor's data (11.3), SCRI and locals, ZNAM when disabled, and DATA last.
  Taken or deleted: DELE in the place of DATA.
- An actor or container that has been live is a clone. Its own record (NPCC, CREC, CNTC: NAME the base id, NPDT or INDX the
  clone's number, then its things) comes before the CELL, and the reference's NAME is the clone's id: the base id cut to 23
  characters and the number as eight hex digits (0x494db0).
- The dead: the reference's ACDT with health 0 and the hour of death, and ACSC (exactly 112 bytes, `MACT::save` 0x51ffc0, load 0x4de6a5) with the actor's
  state: +16 AI behaviour -1 (14 in water, 15 flying), +17 action state 19 (dead), +19 and +23 0xff, +22 the death's animation group (Death1 to 5: 0x1b to 0x1f,
  DeathKnockDown 0x20, DeathKnockOut 0x21, SwimDeath 0x24 to 0x26, swimming knocked down 0x27 and out 0x28) [corrected; r117 §2 over r73_reading_list §5], +40 the hour of death (unsigned short), the rest 0. Every field is in r73_reading_list §5. [settled; r73_reading_list §5] A body with
  health 0 and no ACSC is made idle and dies again when near: a new death group, the kill counted twice, OnDeath set. [settled; r104_held_actors_dead_saves_placed_items §2]
- SPLM (0x4544e0, 0x4545b0): each spell in force: NAME a number, SPDT 160 (source kind 1 spell, 2 enchantment, 3 alchemy; id +4; caster +52; item +84), TNAM; for each
  effect and target NPDT 56 (target, effect index +32, magnitude +40, time +44, state +52), INAM, CNAM or VNAM, NAM0; XNAM last. [settled; r73_reading_list §5]
  The rest of SPDT: cast chance +36, Corprus hours +40, cast time +44, state +48, the item's charge +116, the place of the item's data +120 (-1 none),
  another text +124 (the source's own item name, normally empty; not the item's id again) [corrected; r116 §1], ignore resistances the byte at +159, +156 to +158 padding [corrected; r97_saved_effects §2] (160 in all, so the ids are 32 bytes: +4, +52, +84, +124); NPDT: resisted percent +36, the sum so
  far +48; states 4 starting, 5 working, 6 ending, 7 over, 8 Fortify working, 9 Fortify ending; INAM (40) for Disintegrate and Bound, CNAM (36) for
  summons, VNAM (4) for Vampirism. An ability is kind 1 and a worn enchantment kind 2 with its item, effects in state 5 (8 is Corprus's for one call and never in a save:
  below) [corrected; r97_saved_effects §1 over r73_reading_list §5.3]. An unknown caster,
  target or item drops the spell. [settled; r73_reading_list §5.3] App (5.0.11, `save_ess_write.rs` `splm`, `95_wg_play_save.js` `essActive`): the
  player's own spells of type 1 to 4 in force, its worn constant enchantments (the worn copy's XIDX place at +120), and what it cast on itself or
  drank that still runs, the player caster and only target; another's spell, INAM and CNAM effects and eaten ingredients are left out. The types of
  the other fields are read (r116, below); every working effect is written in state 5,
  NAM0 and XNAM as one byte, NAME from 0 (r97, below).
- State 8 is Corprus's for one call only and never belongs in a save: loaded, it adds the magnitude at each update and does not run out. A working Fortify is 5. A load does not start
  a working effect again; eleven are applied again at the load unless they are ending (Slow Fall, Lock, Open, Light, Blind, Spell
  Absorption, Reflect, Command Creature, Command Humanoid, Corprus, Vampirism). NAME is the serial number; NAM0 and XNAM are one byte. [corrected; r97_saved_effects §1, §2]
- The casting item is found by +84. No item data: place -1 and charge -1; a cast-once enchantment or a potion with data: place -1 and its charge; else its place and
  charge. On a load place -1 with any other charge makes data no stack has, and a worn enchantment, which ends by its item's data (0x454df0), then never ends.
  The cast time is (year x 365 + the days before the month + the day) x 24 + the hour (0x411000); the cast chance is 0 but for an override; TNAM is the
  reference aimed at, only when there is one; VNAM the number of the head before Vampirism. Kind 1 is anything from a SPEL record; an eaten
  ingredient is kind 3, a made ALCH. [settled; r116 §1]
- Item data (0x4998e0): a place whose data is gone is skipped but counted; XHLT is always written, 0 for a thing with no condition; XSOL is the creature's id
  with its NUL, for the game's own soul gems. [settled; r116 §2]
- KLST: KNAM and CNAM (a count) for each base id killed, then a 4-byte INTV.

Sources: [r73_reading_list](archive/r73_reading_list.md), [r44_cells](archive/r44_cells.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md), [r4](archive/r4.md)

## 12. Game settings (GMST) as data
- The game keeps a table of 1283 settings, 20 bytes each, ending at 0x79ac28 (the last is fFleeDistance, index 0x502):
  the name, a text default (the word NONE for a number setting), an int default (+8), a float default (+12), and a fifth
  dword that is not the value's type. A setting's type is its name's first letter (s, i, f). [corrected; r36 §Defaults and categories over r8 (which took the last field for the type)]
- Code reads a setting by index: float via FUN_0040f950(idx), int via FUN_0040f930(idx); the GMST pointer global is
  0x7c67dc. Index = 0x502 - (0x79ac28 - entry) / 0x14 (anchored by fFatigueBase = 0x3ee). Morrowind.esm may override the
  exe defaults. [settled; r8, r9]
- Defaults read in the unpatched exe (the same as r9 read in the patched one): 971 fSwimHeightScale 0.9, 987
  fMaxHeadTrackDistance 400, 988 fInteriorHeadTrackMult 0.5. Other examples: iGreetDistanceMultiplier 10, iGreetDuration
  3, fMinWalkSpeed 150, fFleeDistance 3000. The 341 number settings' defaults are the third column of
  `editcore/data/gmst_names.txt`. [settled; r36 §Defaults]
- Names the game knows: MWSE's list (1524 names at indexes 0-1520, the second table of effect and class names from 1283
  on), kept as `editcore/data/gmst_names.txt`. The game's own misspellings are real names: fWereWolfIntellegence,
  iLevelupMiscMultAttriubte, fStromWindSpeed, iDispTresspass. [settled; r36 §Names the game knows]
- The CS saves its GMSTs from a fixed pointer table in the data handler (+0x10..+0x17d4), first after the header.
  [settled; q1_save §a]
- App (as of r36): Verify errs when a value's type does not match the name's first letter and gives an info for an unknown
  name with a near known one; the editor's GMST categories are Wraithguard's own (`editcore/src/gmst.rs` `category`).

Sources: [r36](archive/r36.md), [r8](archive/r8.md), [r9](archive/r9.md), [q1_save](archive/q1_save.md)

## 13. How a file name is resolved (archives and loose files)
- The game's resolver FUN_0047a960(path, out) returns 0 none, 1 loose, 2 archive: an absolute path ("X:") goes to disk
  only; otherwise the archives first (archive manager DAT_007c9f74, FUN_004936a0: every registered archive, starting from
  the one that last answered, wrapping round), then loose "Data Files\" + path (skipped if the path began ".\"), then the
  bare path against the current directory. A ".tga" or ".bmp" name (0x789ca4 / 0x789ca8) is tried as ".dds" first at
  every level. [settled; r19 §1, r24 §2]
- Archive set (FUN_0047a600): "Data Files\Morrowind.bsa", then [Archives] Archive 0, 1, 2 ... in ini order, then the
  ArchiveInvalidationList.txt lines. [settled; r19 §1]
- Loose against archive is settled once, at registration (`DisableArchiveEntriesWithNewerLooseFiles` 0x493dd0, from
  0x493730): an archive with a name list (Morrowind.bsa has one) is gone through entry by entry, and an entry whose loose
  twin under Data Files is newer than the BSA file is switched off. [General] TryArchiveFirst (default 0): -1 loads no
  archive at all (0x47a68a); otherwise it matters only for an archive without names, where 0 scans only the Meshes and
  Textures folders and a non-zero value skips the scan (the archive always wins). [corrected; r58_open §20, r24 §2 over r19 §1 (which had -1 only skipping registration and the nameless branch at medium)]
- Net rule: a loose file beats the archive only when newer than the BSA; among archives the first that has it wins
  (Morrowind.bsa, then Archive 0 ...); a ".dds" beats a ".tga" of the same name at each level, so an archive ".tga" beats a
  loose ".dds" unless the loose file is newer. Single Data Files folder, no other layering. [settled; r24 §2, r19 §1]
- Icons: FUN_005cb4b0 builds "Icons\<name>" (0x775a80, format 0x775a78) and falls back to "Icons\Default Icon.tga"
  (0x775a64) when nothing is found or the name is empty; about ten other callers use the same "%s\Default Icon.tga"
  (FUN_00607830, FUN_00567cb0, FUN_005f3180, FUN_005cbcc0 ...). [settled; r19 §1]
- The CS uses the same archive manager and the same newer-than-BSA rule (0x4b24d0 / 0x4b2650 / 0x4b26e0, strings
  "Archives" 0x6998bc, "Archive %d", "TryArchiveFirst" 0x6998f8; users FUN_004b24d0, FUN_00489b20), but has no
  ".dds"-for-".tga" rewrite: it loads textures through the NiStream readers by the exact name. [settled; r24 §2, r19 §1]
- The CS mesh preview FUN_00457490 sets the texture prefix "Textures" (FUN_005afa50), loads the NIF by the name as given,
  then tries `Meshes\<name>` (0x696ad4); a failure sets the window title "Preview Window" and shows nothing (no fallback
  model). The icon picker is a loose-files open dialog (FUN_00414e10) in "Data Files\Icons\" (0x6936d4; FUN_0041afd0,
  FUN_004318d0, FUN_00434940) with filters "Morrowind DDS Icons (*.DDS)" / "TGA" (0x692d88 / 0x692daa), keeping the path
  relative to that folder; archive icons cannot be browsed. [settled; r24 §2, r19 §1]
- The game's image readers are DDS, TGA and BMP. [settled; r24 §2]
- App (as of r24): Wraithguard's VFS is OpenMW-style (loose roots first, the last archive wins, ".png"/".jpg" too),
  documented as a deliberate difference; r58_open notes `vfs.rs` states the game's rule.

Sources: [r19](archive/r19.md), [r24](archive/r24.md), [r58_open](archive/r58_open.md)

## 14. Code claims checked against the programs (r25's grep)
- r25 graded claims in Wraithguard's code that had no note behind them. The ones about this topic agree: a FRMR byte past
  the masters (agrees in wording; it matches nothing in the patched game, 6.6), a move naming another reference dropped
  as the game does (agrees, 7.2), a LAND with no usable VHGT replacing earlier land with flat ground ("usable" is the DATA
  bit, not the bytes; agrees), scale clamped on write as the game clamps on the way in (agrees), weapon types 14-127 reset
  and 128+ negative (agrees), DIAL DATA 1 byte in the game's files and 4 in a CS stub (agrees). [settled; r25 §3]
- Claims from other subjects in the same grep, with where they were settled: the `.kf` beside a mesh (the game makes
  X<name>.NIF and X<name>.KF itself at first load: r44_anim §3b), the root node's transform (replaced: r58_open §29), a
  detail map's UV set and vertex colours (r58_open §28), NoSorter shapes (r58_open §20), script runtime claims (r11, r12:
  agree), fight distance and head tracking (r8, r9: agree), sky timing (r20: done). [settled; r25 §3, OPEN.md]

Sources: [r25](archive/r25.md), [r44_anim](archive/r44_anim.md), [r58_open](archive/r58_open.md)
