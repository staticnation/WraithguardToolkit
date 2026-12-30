# The Construction Set's editor tools

This file covers the Construction Set's own tools and user interface: the two CS builds and their resources, the record
dialogs with their limits, clamps and layouts, what the CS and the game accept that Verify might flag, the render window
and its keys, copy and paste, drop to ground and the field of view, path grid mode and Fix invalid points, the landscape
brush, Preferences, the Object Window, Use Info and the report lists, and the text tables (import and export, dialogue
included). Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

All addresses below are in the CS unless the game is named. Since r49 the CS is also available as
`/CS-Ghidra/TES Construction Set.exe` (our modified build) beside MWSE's `/MW/TES Construction Set.original.exe`; the
code addresses are the same in both (section 1).

## 1. The two Construction Set programs and their resources

### 1.1 Same code, different resources
- `/MW/TES Construction Set.original.exe` (MWSE's IDA import, now Greatness7's updated database) is the untouched
  original; `/CS-Ghidra/TES Construction Set.exe` (ours) is a modified build. Both have build timestamp 3ef325dc and
  version 1.6.1820. `.text` (0x401000, size 0x272000), `.rdata`, `.data`, `.idata` and `TAKEOUT_` are byte-identical in
  place and size; only `.rsrc` differs, and `.reloc` moved with it. The original's `.rsrc` is 0x1388cc bytes (the last
  211,968 are zero padding); ours is 0x10299a bytes with no padding. The code is the same: the modification is a
  re-skin of the editor's dialogs, a few images and the version info [settled; r49_cs_compare §1].
- The modification is "Resdayn Revival UI Version 1.01": the About box (template 100) gains that second line under "The
  Elder Scrolls III Construction Set" [settled; r49_cs_compare §1.1].
- Both resource trees hold the same 154 resources (same type, id and language 1033). By class: RT_MENU (11), RT_CURSOR
  (3), RT_GROUP_CURSOR (3) and RT_TOOLBAR (3) are all identical, so no menu item or command id changed; RT_BITMAP 16 (2
  changed); RT_ICON 21 (7 changed); RT_GROUP_ICON 19 (7 changed); RT_DIALOG 77 (all 77 changed); RT_VERSION 1 (changed).
  Neither program has RT_STRING or RT_ACCELERATOR resources [settled; r49_cs_compare §1].
- MWSE's IDA data labels compared with ours are listed in [r49_cs_data_labels.tsv](r49_cs_data_labels.tsv) (700 rows)
  and [r52_cs_data_labels.tsv](r52_cs_data_labels.tsv) (none written into our program); the named function changes from
  that comparison are in [r49_cs_names.tsv](r49_cs_names.tsv). r49 also names a per-resource listing `r49_cs_rsrc.tsv`
  that is not in this folder [settled; r49_cs_compare §"intro", r49_cs_compare §5].

### 1.2 Resource types and the missing accelerator table
- The CS `.rsrc` (at 0x6dc000, about 1 MB) holds cursor (1), bitmap (2), icon (3), menu (4), dialog (5), group cursor
  (0xC), group icon (0xE), version (0x10) and toolbar (0xF1, 241). There is no RT_ACCELERATOR (type 9) [settled; r3 §4a,
  r24 §1].
- The message pump (FUN_00493c80) calls TranslateAcceleratorA with a NULL table handle, and nothing imports
  LoadAccelerators or CreateAcceleratorTable. So there is no key-to-command table: any "Ctrl+X" text in a menu is a label
  only, and every shortcut is hand-coded in a window procedure [settled; r3 §4a].

### 1.3 The 77 dialogs
- 77 dialog templates, all one language, ids 100-238 [settled; r24 §1, r49_cs_compare §1].
- In the modified build every template's font goes from MS Sans Serif 8 pt to MS Shell Dlg 8 pt (extended templates
  also lose charset 1; the face name's case varies), which alone shifts every dialog by a unit or two (e.g. 371x322 to
  370x322) [settled; r49_cs_compare §1.1].
- Style bits: DS_3DLOOK (0x4) is dropped where it was set on the object-edit dialogs (Weapon, Armor, Clothing, Misc
  Item, Ingredient, Static, Lockpick, Apparatus, Container, Probe, Activator, NPC, Dialogue, Creature, Body Part, Light,
  Faction, Race, Class, Skill, Data Files, Magic Effects, Spellmaking, Alchemy, Enchanting, Repair Item, Leveled
  Creature, Land Texture and others); DS_CENTER (0x800) is added to Interior Cell, Exterior Cell, File Details, Script
  Edit, Script Pick and Text Search. Some check boxes get a right-aligned text style (0x200 on the button) [settled;
  r49_cs_compare §1.1].
- About 50 dialogs have most controls moved or resized, and many windows are resized, some a lot: Book / Scroll 456x194
  to 680x278, Landscape Edit Settings 277x276 to 726x276, Container 351x130 to 328x310, Class 304x258 to 478x212,
  Alchemy 452x178 to 564x190, Faction 384x269 to 494x320, NPC 309x350 to 460x346, Data Files 417x173 to 416x330, the
  report lists 118x246 to 180x294 [settled; r49_cs_compare §1.1].
- Labels and decoration only (control ids and classes unchanged): group boxes added to NPC (Hair Options, Head Options,
  Stats), Creature (Stats), Landscape Edit Settings (Vertex Colors, RMB, LMB, Textures, Selected Texture, Favourite
  Colours (LMB/RMB to Pick)), Faction (Standings), Class and Birthsigns (Description, Specials) and Region Painter
  (Regions); statics padded or reworded ("Faction && Rank" to a two-line "Faction && Rank:", "Health/Magicka/Fatigue" to
  "HP/MP/FP", "x:/y:/z:" to "X:/Y:/Z:", "Full Name" to "Name"); the Dialogue dialog's speaker-condition statics get ids
  2000-2010 (they were -1) [settled; r49_cs_compare §1.1].
- Caption changes on controls that code reaches by id: Container button 1206 "Animation" is now "Add Animation File";
  NPC check box 1215 "Auto Calculate Stats" is "Auto Calc All"; Light check box 1578 "Can carry" is "This light can be
  carried"; Preferences check box 1006 "Auto Save" is "Auto Save every" (the separate "every" static 1682 is gone);
  Landscape Edit Settings button 1008 "Edit Colors" is "Edit Vertices Colors"; the AI Follow Package dialog's radio 1006
  "Follow To" is "Escort To" (so a reader sees Escort wording in the Follow package) [settled; r49_cs_compare §1.1].
- Controls removed: static 1564 "Type:" in AI - Object Name (154) and static 1682 "every" in Preferences (169), both
  non-input; the AI package proc 0x4a7900 has no reference to 1564. No input control (edit, combo, list, button, check
  box) is added or removed in any dialog, and none changes class [settled; r49_cs_compare §1.1].
- The same procs run against the re-laid-out templates and behavior follows the unchanged control ids; no code seen
  reads a changed label back, so the text changes are display only. Procs by template: About (100, 0x4173b0), Interior
  Cell (126, 0x417970), Exterior Cell (182, 0x419910), Reference Data (141, 0x41ef80), Data Files (162, 0x415a40), File
  Details (180, 0x416d40), Landscape Edit Settings (203, 0x44d470), AI packages (154, 0x4a7900; Travel 207, Wander 210,
  Escort 211, Activate 213), Text Search (233, 0x438610), Start Scripts (238, 0x49c040). The main-window menu handler
  0x444590 is unchanged because the menus are [settled; r49_cs_compare §2].
- The five report dialogs (Ex Door w/o Teleport 224, Int w/o Teleport Door 229, Int w/o North Marker 231, Dialogue Name
  Conflicts 227, Use Report 220) are only widened (118x246 to 180x294). The object-edit dialogs (Weapon 135 ... Door
  196), Dialogue editor (151), NPC (148), Creature (152), Faction (157), Race (159), Class (160) and the magic dialogs
  (163-166) are re-laid-out with group boxes; their procs share the generic proc or a register-chosen template, so no
  per-proc statement was made [settled; r49_cs_compare §2].
- Whether any template's new size interacts with code that sizes child windows from the template is not settled; the
  report procs size their list from WM_SIZE and the saved window position, so they do not [open (M); r49_cs_compare §2].

### 1.4 Images, icons, version
- Bitmap 178 (384x16, 8 bit; an image strip loaded by the Cell View, Object Window and three other dialog procs:
  0x40efa0, 0x423060, 0x425560, 0x429670, 0x451320) has 5092 of its 7208 bytes redrawn [settled; r49_cs_compare §1.2].
- Bitmap 234 (640x480, 24 bit; 30460 bytes differ) is the splash screen and About picture. No code loads it by number:
  template 235 (one static picture control, id 0x7aa; proc 0x4175d0, which centers the window on the picture: the
  splash screen) and template 100, About (id 0x7ac), name it. MWSE's IDA program has the same two references
  [corrected; r52_cs §3 over r49_cs_compare §1.2 (which found no code reference and left it unsettled)].
- Icons 11-17 (32x32) are re-encoded as PNG in ours (744 or 2216 bytes down to 250-463); their group directories 143,
  144, 145, 146, 149, 150, 151 differ. WinMain (0x443cf0) loads exactly these group ids for its window classes (151 also
  by the main window proc, the 3D renderer's code and two dialogs reading the same number as something else), so the
  modification restyles the window-class icons. Icons 1-10, 18-21 and groups 128-137, 191, 204 are untouched [settled;
  r49_cs_compare §1.2].
- Version info: ours drops the empty Comments, LegalTrademarks, PrivateBuild and SpecialBuild strings; the file,
  product and copyright strings and 1.6.1820 are the same [settled; r49_cs_compare §1.2].

Sources: [r49_cs_compare](archive/r49_cs_compare.md), [r52_cs](archive/r52_cs.md), [r3](archive/r3.md), [r24](archive/r24.md)

## 2. Record dialogs: text limits, ID checks and numeric clamps

### 2.1 How limits are applied
- Record dialogs have almost no spin controls (UDM_SETRANGE 0x465/0x46F appear only in unrelated code). Text limits are
  EM_LIMITTEXT (0xC5) sends in each dialog's init; numbers go through one silent clamp helper [settled; q2_q7_limits
  §"intro"].
- The clamp helper FUN_0046b180(hwnd, controlId, min, max) (thunk 0x4044c6) reads the control's integer (a non-number
  reads as 0) and silently clamps it to [min, max]; there is no message. 24 calls were found [settled; q2_q7_limits §Q2].
  Two more helpers clamp: 0x46d580 hooks an edit box with a range as it is typed in, and 0x48b610 clamps a plain number,
  which is what the NPC dialog's OK uses [settled; r68_cs_editor §3].
- There are no per-field out-of-range messages and no hard-coded limits for health, enchant points or weight beyond the
  helper's ranges [settled; q2_q7_limits §Q2].

### 2.2 Text limits (EM_LIMITTEXT)
| Dialog (proc) | Control | Limit |
|---|---|---|
| Generic object dialog FUN_0041afd0 (ACTI/ALCH-like items, WEAP, ARMO, BOOK, CLOT, CONT, DOOR, INGR, LIGH, LOCK, MISC, PROB, REPA, APPA, STAT) | 0x404 ID | 31; 23 when the record is CONT |
| same | 0x424 name, 0x425 script, 0x414 icon ("Inventory Image") | 31 each |
| NPC FUN_00423060 | 0x404 ID / 0x424 name | 23 / 31 |
| Creature FUN_00425560 | 0x404 ID / 0x424 name | 23 / 31 |
| Spell FUN_00432ae0 | 0x404 / 0x424 | 31 / 31 |
| Enchanting FUN_00433a40 | 0x3e8 / 0x404 | 31 / 31 |
| Alchemy FUN_00434940 | 0x404 / 0x424 | 31 / 31 |
| Faction FUN_004270b0, Magic effect FUN_004318d0 (0x414-0x419), Sound FUN_0056da30, Birthsign FUN_0047fe00, Region FUN_00496220, others | ID, names, icon/particle/sound ids | 31 each |
| Leveled lists FUN_0051d5e0, FUN_00520240 | chance (one control) / ID | 4 chars / 31 |
| Infostring / Book edit FUN_004eaea0 | two edits | 64 (0x40) and 512 (0x200); strings "Characters beyond the 64th/512th will be truncated" (0x6a6d6c / 0x6a6de8) |
| Rename-object dialog FUN_00503e70 (DialogBoxParam 0xAE) | new id | 31 (global 0x692c58 set to 0x1f); "You didn't rename the object" if unchanged |

Script name: limit 31 (same as an ID). An over-long ID cannot be typed (the edit stops at the limit, no message)
[settled; q2_q7_limits §Q2].
- Model, icon and texture paths are not typed by hand: the model button (control 0x413, "Add Art File") picks a file;
  icons use control 0x414 with limit 31. "Filename must contain less than 32 characters" (0x692cc4) is used by the NIF,
  Sound, Image and Texture import dialogs (FUN_0044fbb0, 0042dff0, 00414bc0, 00414e10). "Filename \"%s\" too long. Must
  be less than %d characters. The texture/object will not be created." (0x693ea4 / 0x696968): both callers
  (FUN_0044d470/0042f293 for textures, FUN_00451320 for objects) pass 32 and refuse a name of 32 or more. So every path or
  file name field in a record is capped at 31 characters in effect [settled; q2_q7_limits §Q2].
- The load-time warnings "The name for NPC '%s' exceeds 23 characters" (0x6bef20, code at 0x4bb7ec) and "...Creature..."
  (0x6a3930, code at 0x52d158) compare the record's ID (the 0x20-byte NAME subrecord via the same getter the ID box
  uses), not FNAM. They match the 23-character ID limit on NPC, Creature and Container; only NPC and Creature have a load
  string [settled; q2_q7_limits §Q2].
  App (as of q2_q7): verify.rs checked FNAM over 23 (wrong field) and the new-id box allowed 31 for all types.

### 2.3 ID checks and messages
- An empty ID gives "All Objects must have an ID!" ("No ID"). A duplicate gives "Objects ID is not unique! Previous
  object is type %s." (title "Object ID Error"). A changed ID on an existing record asks "Create a new object?" (Old ID /
  New ID) [settled; q2_q7_limits §Q2, r18 §3].
- These ID checks are the only refusals in the Spell, Enchanting, Alchemy, Weapon/Armor (generic), Race, Birthsign and
  leveled list dialogs (details in section 2.5) [settled; r17 §2-4, r18 §3, r21 §2].

### 2.4 Numeric clamps by dialog
- NPC dialog FUN_00423060 main page: level 0x427 0..65535 (stored as a short at +0x94); the eight attributes
  0x640-0x647 0..255 (Strength also refreshes the carry-capacity text using GMST 0x438); health 0x400, magicka 0x49a,
  fatigue 0x49b each 0..65535 (record u16 at +0xba/+0xbc/+0xbe); disposition 0x3ed 0..100 (u8 +0xc0); reputation 0x3ee
  0..255 (u8 +0xc1). The CS also reads level with 0..0xffff and attributes with 0..0xff while typing [corrected; r21 §3
  over r18 §3 (only level and attributes clamped) and q2_q7_limits §Q2's first version (every NPC number 0..255)].
- 0x3ed is disposition and 0x3ee reputation: the template labels them "Disp:" and "Rep:", they fill from and store to +0xc0
  and +0xc1, and Auto Calc All greys out and computes 0x3ee only. OK clamps 0x3ed to 0..255; only the edit box's own hook
  holds it to 100 [settled; r68_cs_editor §3].
- NPC skills (27; list view 0x43f, in-place edit, editable only when not auto-calc): atoi of the text; a value below 0
  or above 255 is reset to 0 (not clamped to 255); stored as a byte at +0x9e+skill [settled; r21 §3].
- NPC rank is a combo; its row is clamped to 0..255 on a change and on OK, so no choice reads as 0 [corrected; r68_cs_editor
  §3 over r21 §3 (no clamp seen)].
- AI Data dialog FUN_004a7900: Fight, Flee, Alarm (0x626-0x628) 0..100; Hello 0x629 0..65535. Record sizes: AI Hello is
  an i16, fight/flee/alarm i8; disposition/reputation/rank i8 in the codec [settled; r21 §3, r18 §3].
- AI packages: Wander (FUN_004aa510): seven idle chance boxes 0x3ed-0x3f3 each 0..100, duration 0x5f4 0..24, time of
  day 0x40b 0..23. Travel / Escort / Follow / Activate dialogs (FUN_004aa910, FUN_004abb80): duration 0x5f4 0..24
  [settled; r21 §3]. The record has eight idle bytes (Idle2..Idle9) while the dialog was read as seven boxes; no limit on
  the number of packages or destinations was found; the meaning of the package's reset byte in the CS was not traced
  [open (M); r24 §1b].
- Creature dialog FUN_00425560: stats 0..255 [settled; q2_q7_limits §Q2]. The paired attack min/max damage controls are
  read by q2 as 0..2147483647 and coupled (editing one reads its +/-3 partner), while r24 found no CS clamp for the
  Attack 1-3 boxes; the two readings disagree [open (M); q2_q7_limits §Q2, r24 §1a].
- Faction FUN_004270b0: reaction (0x3e9) -128..128; 0x4a7, 0x4a8, 0x4aa, 0x4ab 0..255; 0x4a9 (rank cost-type value)
  0..2147483647 [settled; q2_q7_limits §Q2].
- Generic object dialog FUN_0041afd0 (weapon, armor and the rest): the only clamp calls are the three damage pairs,
  chop 0x5c7/0x5c8, slash 0x5c9/0x5ca, thrust 0x5cb/0x5cc. Minimum clamps 0..2147483647, maximum 1..2147483647 (a maximum
  of 0 cannot be typed). A minimum typed above the maximum raises the maximum; a maximum below the minimum lowers the
  minimum. Weight, value, health and quality have no clamp here (weight is a float) [corrected; r18 §3 over
  q2_q7_limits §Q2 (value/health/quality 0..2147483647)].
- The record stores weapon damage as bytes (WPDT), so a value over 255 is cut on save (not decoded) [open (M); r18 §3].
- Spell (0x432f0b/0x432f6e) and Enchanting (0x433f66/0x433fc9) numeric boxes: 0..2147483647 [settled; q2_q7_limits
  §Q2, r18 §3].
- Globals dialog (0x42fd40): the value 0x405 is clamped to -32768..32767 for a short (0x430443), the full signed range for a
  long (0x430471). Sound dialog (0x42e4e0): minimum and maximum range 0x3ea/0x3eb 0..255 [settled; r69_open_rows §9].
- Other clamp calls whose dialog was not identified: control 0x427 0..100 (0x420cd6); 0x400 0..2^31-1 (0x4210ac)
  [open (M); q2_q7_limits §Q2].
- Leveled lists: a level edited in place is accepted only when it is 1 or more (4 characters at most); "Chance None" is
  held to 0..100 as it is typed [settled; r52_cs §1].
  App (as of r24): `CS_RANGES` / `CS_PACKAGE_RANGES` in the record forms carry these ranges (marked, never changed);
  weapon damage pairs are coupled as in the CS.

### 2.5 What each dialog checks on OK
- Spell dialog FUN_00432ae0: ID and name boxes 31. Only the ID checks refuse; no message for an empty name, zero
  effects or any effect field [settled; r18 §3].
- Spell, Enchanting (FUN_00433a40, pEnchStatics) and Alchemy (FUN_00434940, pAlchStatics) OK handlers: the only
  MessageBox calls are ID empty, ID not unique and the "Create New Object" rename; there is no effect-count check, and a
  record with zero effects is saved without a warning [settled; r21 §2]. That no silent early return exists is medium
  (every message box was read, not every branch) [open (M); r21 §2].
- Choosing an effect in a row (FUN_004ddda0 / FUN_004e0a30): an effect with none of the three cast bits (0x1c0) gives
  "Range Error: The effect you selected has no range defined" (0x6a5604, title 0x6a5674) and blanks the row; a
  no-magnitude effect has min/max forced to 1 and disabled; a no-duration effect has duration forced to 1 and disabled
  [settled; r18 §3, q2_q7_limits §Q2].
- The spell dialog's min and max magnitude boxes are coupled: a minimum above the maximum raises the maximum, a maximum
  below the minimum lowers the minimum. Nothing refuses on load or save [settled; r18 §3].
- "The maximum magnitude can not be less then the minimum magnitude!" is a string of the game's spellmaking menu
  (Morrowind.exe 0x79fc0c); in the CS (0x6b5798) it has no code reference, so it is GMST text only. Likewise "The cast
  cost can not exceed the charge amount put into the item" is a runtime string [settled; r18 §3, q2_q7_limits §Q2].
- The game's own menus refuse what the CS accepts: "You must add at least one effect to an enchantment" (0x7a1448), "You
  have to add at least one effect to a spell" (0x7a31b4); potion making needs at least two ingredients. These are menu
  rules (GMST strings, no loader xref) [settled; r21 §2]. The ENCH/ALCH record loaders were not traced; no loader message
  exists, so loading appears silent [open (M-L); r21 §2].
- Enchanting dialog FUN_00433a40: only ID checks; no cost-versus-capacity check. The only enchant link check at object
  load is "Enchanting '%s' has invalid cast type for object '%s'" (0x6a4720); "Only scrolls can be enchanted now.
  Enchanting cleared on book" (0x6a4a90) is a BOOK rule; "Enchanting '%s' effect %i has invalid forced Self range" is a
  load warning [settled; r17 §5, q2_q7_limits §Q2].
- Class dialog FUN_0042aab0: the five major/minor skill combos (0x415-0x419 and ten ids) and the two attribute combos
  (0x487, 0x488) share one branch that copies the dialog into a scratch record (FUN_004d6e40) and runs FUN_004d6da0,
  which fails if attribute1 == attribute2 or any of the 10 skill slots equals another. On failure: "Class %s contains
  invalid data. Make sure all attributes and skills are unique." (0x693a60), title "Invalid Class Data" (0x693a48).
  Nothing is reverted, and the OK path (FUN_004d69d0 -> FUN_004d6ab0, a "changed?" compare; FUN_004d6c60 commits) never
  calls the validator: the CS warns and accepts [settled; r17 §1].
- No description is required anywhere in the class dialog or loader. "The class needs a description." (0x6b7970) is the
  game's character-creation menu string [settled; r17 §1].
- Race dialog FUN_00429670: only two refusals: duplicate ID and "Cannot delete a race currently assigned to an NPC!"
  (0x6939a4, title "Race Delete Canceled", check at 0x4231bd in the NPC dialog). No clamp and no message for height,
  weight, attributes or description; the race fields are bound through a generic table (FUN_004d5680) [settled; r17 §2].
- Birthsign dialog FUN_0047fe00: only ID uniqueness and "BirthSign '%s' already exists." (0x699594, title "BirthSign
  Naming Error"). No description or texture requirement; the texture field is "Constellation Image" [settled; r17 §3].
- Faction dialog (0x427b.., GUESS_HandleFactionDialogMessages): the only message boxes are the two "Object ID Error"
  ones; no duplicate test for the two favored attributes or seven favored skills ("Fav Skill", "Pri Skill" are column
  labels, 0x693948, 0x693954). No string in either program says a faction's attributes or skills must be unique, and
  there is no SKIL check string (a negative result over every message box of the proc and all strings) [settled;
  r25 §R25-2].
- Leveled list dialogs FUN_0051d5e0 / FUN_00520240: only the ID checks and the 4-char chance field; no empty-list or
  empty-entry refusal [settled; r17 §4].
- NPC dialog: refuses to open a new NPC when there is no race ("You need to add a race first.") or no class ("You need
  to add a class first."), title "Create NPC Error" [settled; r18 §3].
- The NPC dialog's race, class, faction, head and hair lists are sorted by id (case ignored; whether the Windows locale sort puts ids with `_` or other signs
  elsewhere than a byte order is open (M), r99_new_npc_dialog §1); a new NPC takes entry 0 of race and class, and `rand %` the count of the sorted heads and hairs.
  The writer 0x52cb20 clamps no rank and sets no disposition. [settled; r99_new_npc_dialog §1, §3]
- A new NPC (init 0x423060, constructor 0x52c3c0) starts with: Corpses Persist, Blocked, Essential, Respawn and Female off;
  Auto Calc All on (`FLAG` 0x18); blood type 0; level 1; disposition 50; reputation, rank and gold 0; the first race and
  class of their combos; no faction; a random head and hair of that race and sex, never a vampire's (no playable test was seen: r74_todo_guesses §9, over r68) (0x4029b9: srand(time) once a session, then rand; r69_open_rows §9); Hello, Fight and Flee 30, Alarm
  0; no services; one Wander package (0x4aec60: distance 512, duration 5, hour 0, idles 60, 20, 10, then five 0). Its stats
  and spells are auto-calculated, so `NPDT` is saved in its 12-byte form [settled; r68_cs_editor §2]. The combos are sorted
  by the template, so "first" is by name [open (M); r68_cs_editor §2].
- The only CS warning about required records is on deleting "Player": "Deleting the Player Character can cause the game
  to crash" (0x694b94) [settled; r18 §2].

### 2.6 The persistent flag
- The persistent flag (0x400 of the form flags) is set or cleared by FUN_00547910, called from the OK handler of about
  twenty record dialogs from their "Persistent" check box, and copied (bit 10) by the copy constructors [settled;
  r25 §R25-9]. Nothing forces NPC_ or CREA persistent: the setter's callers are the dialogs, the copies, the
  record loader, the built-in objects and the Object Window, and a new NPC starts without it [settled; r68_cs_editor §2].
  The cell writer reads the flag from the base object [open (M); r25 §R25-9].
- The check box is captioned "References Persist" (control 0x693) on object dialogs and "Corpses Persist" on NPC and
  Creature [settled; r24 §1].

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [q2_q7_limits](archive/q2_q7_limits.md), [r17](archive/r17.md), [r18](archive/r18.md), [r21](archive/r21.md), [r24](archive/r24.md), [r25](archive/r25.md), [r52_cs](archive/r52_cs.md), [r68_cs_editor](archive/r68_cs_editor.md),
[r69_open_rows](archive/r69_open_rows.md)

## 3. Record dialog layouts

Read from the RT_DIALOG templates (tab order = template z-order; control ids hex). Dialog resource ids: 148 NPC, 152
Creature, 135 Weapon, 136 Armor, 137 Clothing, 138 Misc, 139 Ingredient, 142 Lockpick, 143 Apparatus, 144 Book, 145
Container, 146 Probe, 147 Activator, 156 Light, 159 Race, 160 Class, 163 Magic Effects, 164 Spellmaking, 165 Alchemy,
166 Enchanting; the ids match the procs' control ids (0x427 level, 0x640-0x647 attributes, effect rows, damage,
0x5d1 weight class) [settled; r24 §1]. These are the original layouts; the modified build moves controls without
changing ids (section 1.3).

- Common to object forms: ID (0x404 edit) first, Name (0x424), Script combo (0x4ca) and "..." button (0x426); at the end
  OK (1), Cancel (2), ICON preview (0x422), "References Persist" (0x693) and "Blocked" (0x694) [settled; r24 §1].
- **NPC** (tab dialog, main page): Hair Options / Head Options buttons, ID, Name, Script (+...), Race combo (0x43b) and
  Female (0x43e), Class combo (0x486), Level (0x427), Faction combo (0x490) and Rank combo (0x491), Essential (0x49c),
  Respawn (0x4c0), Corpses Persist (0x693); group "Stats": Str 0x640, Int 641, Wil 642, Agi 643, Spd 644, End 645, Per
  646, Luc 647, HP 0x400, MP 0x49a, FP 0x49b, Disp 0x3ed, Rep 0x3ee; Blood Texture (a static with a combo); Auto Calc All
  (0x4bf); buttons Dialogue (0x4b7), Animation (0x4b6), AI (0x4b5); items list 0x4a2 and spells list 0x4a3; Add Animation
  File (0x413); Encumbrance text (0x49e); a list (0x3fa); Blocked. Race, class and faction are combos. Gold is not on
  this page (it is in the AI/barter sub-dialog) [settled; r24 §1].
- **Creature**: ID, Name, Script, Type combo (0x41a), Level 0x427, Essential, Corpses Persist, Respawn; "Stats": Str..Luc
  0x640-647, HP 0x400, MP 0x49a, FP 0x49b, Soul 0x4ad; "Skills": Combat 0x416, Magic 0x417, Stealth 0x418; Min/Max for
  Attack 1 0x4af/0x4b2, Attack 2 0x4b0/0x4b3, Attack 3 0x4b1/0x4b4; Blood Texture; Sound Gen Creature combo 0x493;
  Dialogue/Animation/AI buttons; Add Animation File; Scale 0x401; "Weapon && Shield" 0x3f0; group "Movement": Flies 0x4c2,
  Walks 0x4c3, Swims 0x4c1, Biped 0x3ef, None 0x4c5; lists; Blocked [settled; r24 §1].
- **Weapon**: ID, Name, Type combo 0x48d, Script, Weight 0x5c6, Value 0x405, Health 0x400, Speed 0x3f5, Enchantment
  (points) 0x41d, Reach 0x3f6, Enchanting combo 0x443, "Ignores Normal Weapon Resistance" 0x3ee, Add Art File, Inventory
  Image, group "Damage" (Minimum/Maximum): Chop 5c7/5c8, Slash 5c9/5ca, Thrust 5cb/5cc, References Persist, OK / Cancel
  / ICON / Blocked, and "Silver Weapon" (0x3ef) last in tab order [settled; r24 §1].
- **Armor**: ID, Name, Type combo 0x48f, Script, Weight 0x5c6, the weight class text 0x5d1 (not a tab stop) beside
  weight, AR 0x42c, Health 0x400, Value 0x405, Add World Art, Inventory Image, Enchantment 0x41d, Enchanting 0x443, then
  three columns of 7 combos: "Biped Object" 0x579-0x57f, "Male Armor" 0x580-0x586, "Female Armor" 0x587-0x58d (x
  184/284/404); OK/Cancel/ICON/Persist/Blocked. So the armor dialog holds 7 biped rows [settled; r24 §1]. The clothing
  dialog (137) was not read for its row count, nor the female part's sex filter [open; r24 §1b].
- **Spellmaking**: ID, Full Name, the Effects grid (headers Effects, Cost, Range, Area, Duration, Magnitude, Total Cost)
  of 8 rows; each row left to right and in tab order: Range combo 0x555+n, Attribute/Skill combo 0x658+n, Effect combo
  0x4df+n, Area 0x4e7+n, Duration 0x4ef+n, Magnitude min 0x4f7+n, max 0x4ff+n (a cost static per row 0x507+n/0x514+n);
  then Type combo 0x41a, "Always Succeeds" 0x4c1, "PC Start Spell" 0x4c0, "Auto Calculate Cost" 0x4bf, Spell Cost 0x50f
  (edit, right) [settled; r24 §1, r18 §3].
- **Enchanting**: ID (no name), Cast Type combo 0x439, the same 8-row grid (same ids), Charge Amount 0x43d, Enchantment
  Cost 0x55e, "Auto Calculate:" 0x4bf [settled; r24 §1].
- **Alchemy**: ID, Name, Script, Add Art File, Inventory Image, Weight 0x5c6, References Persist, group "Results": an
  8-row grid with no range and no area: effect combo 0x555+n, attribute/skill combo 0x658+n, Duration 0x4ef+n, Magnitude
  0x56f+n (one magnitude, no min/max); then "Auto Calculate Value:" 0x4bf, Potion Value 0x43c, OK/Cancel/ICON/Blocked
  [settled; r24 §1].
- **Container**: ID, Name, Script, Organic Container 0x687, Respawns 0x4c0, Weight 0x5c6 (capacity), Add Animation File
  0x4b6, Add Art File 0x413, References Persist, Encumbrance text 0x49e, contents list 0x3fa, OK/Cancel/Blocked [settled;
  r24 §1].
- The armor dialog writes Light/Medium/Heavy into control 0x5d1 live as weight or type change, through FUN_004c4d40, the
  same classifier the Object Window's Weight Class column uses (FUN_0043c330). The rule (one function in each program;
  the game's FUN_004a0f30): base = the slot's integer GMST, limit = base x fLightMaxMod (0x3e4, default 0.6) or
  fMedMaxMod (0x3e5, 0.9); Light if weight <= limit1 + 0.0005, else Medium if weight <= limit2 + 0.0005, else Heavy, so a
  weight exactly on a limit stays in the lower class. GMST ids: 0x3dd iHelmWeight, 0x3de iPauldronWeight, 0x3df
  iCuirassWeight, 0x3e0 iGauntletWeight, 0x3e1 iGreavesWeight, 0x3e2 iBootsWeight, 0x3e3 iShieldWeight (game table
  0x794800 + id*0x14; type-to-id maps CS 0x6a7df4, game 0x7944cc). Slot map by armor type 0..10: Helmet 3dd, Cuirass 3df,
  Left/Right Pauldron 3de, Greaves 3e1, Boots 3e2, Left/Right Gauntlet 3e0, Shield 3e3, Left/Right Bracer 3e0. Weight 0:
  the game's armor rating (FUN_004a0fd0 / 004a1120) returns the stored rating unscaled [settled; r18 §1].
  App (as of r18): columns.rs and the armor form agree (same slot map, defaults and 5e-4 slack).
  App (as of r24): the record forms follow these layouts (NPC attributes and HP/MP/FP, Creature attacks and "None"
  movement, "Corpses persist", ALCH rows without range/area, ARMO weight class beside Weight); widgets replace the CS's
  Hair/Head, AI, Dialogue and Animation sub-dialogs; the CS's per-row cost statics are not shown.

Sources: [r24](archive/r24.md), [r18](archive/r18.md)

## 4. What the CS and the game accept (the basis for Verify's levels)

- Class with an attribute or skill listed twice: the CS dialog warns and keeps it (section 2.5). The CS loader
  (FUN_004d6530) accepts CLDT of size 0x3c or 0x40 (else "Unrecognized Class Data format"), runs the same validator and
  only logs the text (FUN_00485400 = warning log); the record is kept. The game has the identical load check (string
  0x792d88, code 0x4a81ae), logs and returns success [settled; r17 §1]. What the game does at run time with a skill
  listed twice (major/minor type comes from the class lists, fMajor/fMinorSkillBonus via FUN_0056a520) was not traced;
  likely the later list wins, no crash [open (L); r17 §1].
- Race height and weight: neither program checks them at load (the CS loader only logs "Race ... already has a default
  body part", 0x6a5034). In the game race+0xd0 floats scale NPCs; a height of 0 gives a zero scale, not a refusal [open
  (L); r17 §2].
- Faction with the same favored attribute or skill twice: neither program checks; skill records have no check string
  either [settled; r25 §R25-2].
- Leveled lists: the resolve step (CS FUN_0051cff0 creatures, FUN_0051fe20 items; entries 0x22 bytes = 32-byte id +
  u16 level) logs an entry whose id does not resolve (an empty id included) as "Unable to locate creature/object '%s'
  in Leveled Creature/Item '%s'." (0x6bebfc / 0x6bec80), marks the list modified and drops the entry, so the list is
  saved without it. The game logs the same two messages (0x7a783c / 0x7a7908, code 0x4cf807 / 0x4d0b67) and drops it.
  The game's pick FUN_004d0bd0: a null or empty list returns null (no spawn, no error); chance-none (+0x3c) rolled as
  rand%100 < chance returns null; entries above the player's level are skipped; none eligible returns null (message only
  in a debug build); nested lists recurse [settled; r17 §4].
- Enchantment over capacity: fEnchantmentMult (GMST index 0x41f, exe default table entry 0x799a60) has one code use,
  FUN_005c5490, the player's enchanting menu. Nothing compares an existing item's enchantment cost with its points; such
  an item in a plugin loads and works [settled; r17 §5].
- Spells, enchantments and potions with zero effects, or max magnitude below min: the CS saves them and a plugin with
  them loads; only the game's player menus refuse them (section 2.5) [settled; r18 §4, r21 §2]. Whether the game rolls
  a negative range in play for max < min was not read here (the magic topic gives the roll as an integer in [min, max))
  [open; r18 §4].
- Required globals: the CS string table has no "GameHour", "DaysPassed", "PCRace", "Month" or "TimeScale". The game
  (world init FUN_0040e920) looks each of these up by name and creates it when missing: GameHour (float 12.0), Year
  (short 427), Month (short 7), Day (short 17), DaysPassed (short 1), TimeScale (float 30.0), CharGenState (short 0),
  MonthsToRespawn (short 1). PCRace is neither created nor required (only a name table entry at 0x775b58) [settled; r18
  §2].
- Other hard requirements in the game: the starting cell "Imperial Prison Ship" for a new game ("Starting interior cell
  ... not found!", game 0x7a0c48, CS 0x6b6a88), the "Player" NPC, and the combat sounds by id (Missing Combat Sound:
  DefaultLandWater, DefaultLand, Critical Damage, Miss, Hand to Hand Hit 2, Hand To Hand Hit, Drowning Damage, Drown,
  Health Damage, Heavy/Medium/Light Armor Hit, Weapon Swish; 0x7763f8-0x7765bc), which are logged only [settled; r18 §2].
- Region weather chances not totaling 100: both programs only log it ("Weather Chances do not total 100 percent") and
  load the region [settled; r25 §1, r25 §5].
- No basis in either program for: a playable class with no description, a race or birthsign with no description
  [settled; r17 §1-3].
- App (as of r25): Verify was brought to these levels (class duplicates warning; leveled empty-id warning; race
  height/weight warnings; description checks info; required globals info with the game's defaults, PCRace removed; max
  below min and Spell "no magic effects" warnings; region total warning; faction duplicates info; enchantment capacity a
  warning worded as the player's menu rule). Enchanting and Alchemy "no magic effects" stayed errors as of r18.

Sources: [r17](archive/r17.md), [r18](archive/r18.md), [r21](archive/r21.md), [r25](archive/r25.md)

## 5. The render window

### 5.1 The window procedure and its state flags
- The render window proc is FUN_0045a3f0 (HandleRenderWindowMessages, 0x45a3f0). It is too large for the decompiler, so
  it was read from its message jump tables and instructions [settled; q2_q7_limits §Q7, q7_pathgrid_keys §"intro"].
- WM_KEYDOWN (0x100) is at 0x45a7ba; wParam-8 indexes a byte table at 0x460b30 into the jump table 0x460a84. The
  WM_COMMAND handler indexes id - 0x9cd5 into table 0x460d50 (byte table 0x460d64). Commands are posted as WM_COMMAND
  to the main window (0x6ce934) or the render window [settled; r3 §4b, r2_load_prefs §7].
- State globals: 0x6cf78c = Ctrl held (refreshed by GetKeyState(VK_CONTROL) at the top of every message, 0x45a56d);
  0x6cf784 = Shift held; 0x6cf78a = Space held; 0x6cf78f = left button down; 0x6cf794 / 0x6cf795 = left / right button
  used for camera navigation; 0x6cf786 / 787 / 788 = X / Y / Z held (set by VK 'X' 0x45b00a, 'Y' 0x45b037, 'Z' 0x45b069,
  cleared on key-up, 0x45c0a0..); 0x6cf78b toggled by Scroll Lock; 0x6cf785 set by S and by Ctrl+S [settled;
  q7_pathgrid_keys §"Globals (render window proc FUN_0045a3f0)", r3 §4b]. r3 reads the modifier flags from
  GetAsyncKeyState at the top of the proc; q7 names GetKeyState for Ctrl [open (M); r3 §4b, q7_pathgrid_keys §"Globals
  (render window proc FUN_0045a3f0)"].
- Mode flags: 0x6cf790 = landscape-edit mode, 0x6cf791 = path grid editing mode, 0x6cf792 = another edit mode. When set
  they disable many reference commands [settled; q7_pathgrid_keys §"Globals (render window proc FUN_0045a3f0)", r3 §4b].
- The selection list is at 0x6ce968; the reference clipboard list at 0x6ce96c [corrected; r3 §4b over r2_load_prefs §7
  (which took 0x6ce96c for the selection list)].

### 5.2 Keys
| Key | Action |
|---|---|
| Ctrl+C | WM_COMMAND 0x9cd5 = copy: clears the clipboard list (0x6ce96c) and copies every selected reference into it |
| Ctrl+X | 0x9cd6 = cut: copy, then delete the selected references; refuses Door Markers, Travel Markers and blocked references ("Door Marker Warning", "Travel Marker Warning", "Blocked Reference Warning") |
| Ctrl+V | 0x9cd7 = paste all (section 5.3) |
| Ctrl+Shift+V | 0x9cfc = paste only the first clipboard reference |
| Ctrl+D | sends 0x9cd5 then 0x9cfc: duplicates the first selected reference (flag 0x6cf79b set around the paste) |
| Delete | deletes the selected references (same marker/blocked refusals); in path grid mode deletes the selected point instead |
| Ctrl+Z / Ctrl+Y | 0x9ccf / 0x9ce4 to the main window |
| Ctrl+S | 0x9cd2 to the main window, and sets 0x6cf785 |
| Ctrl+F | 0x9ca5 |
| F (no Ctrl) | drop the selection to the ground (section 5.5) |
| X, Y, Z (no Ctrl) | axis-lock flags while held, used to constrain drags |
| S (no Ctrl) | sets 0x6cf785 while held (scale or snap) |
| A / H | 0x9d10 / 0x9cfe to the main window |
| W | 0x9cb6 to the render window |
| M / L | 0x9c5e / 0x9c5f |
| O | toggles bit 0x4 of flag word 0x6ce9c8 and check box 0x3f0 (only in mode 0x6cf792) |
| Shift+C (no Ctrl) | toggles camera flag 0x6cf799 (camera virtual +0x50) |
| B | toggles a state via 0x403fc1 (when not blocked) |
| Ctrl+I / Space+I | message box "Get data about References?" / "Get data about Objects?" |
| Ctrl+Shift+Space+R | a reference reset-type operation (list helpers 0x401aeb) |
| T | sends private message 0x40e with the first selected reference and a name pointer (flags 0x6cf7b4/0x6cf79a set around it) |
| F2, F3, F4, F5 | 0x9d01, 0x9d00, toggle 0x9cfd (a menu check) with a view refresh; F5 a refresh/camera helper |
| F11 | in path grid mode, Fix invalid points on the current grid (section 6.3) |
| Arrow keys | Shift: rotate the camera in 0.1 radian steps (0xbdcccccd/0x3dcccccd); otherwise move by a fixed step (-4096.0 seen for one direction) |
| PageUp / Home | camera rotation helper 0x40494e, axis 6, -0.1 / +0.1 |
| Space | sets 0x6cf78a |
| Backspace | clears something through 0x4044fd (argument 0) |
| 0, 1, 5-9 | 0: a helper on the selected references in some mode; 1: remembers the first selected reference (0x6cf7a8); 5-9: per-selected-reference calls (0x40248c, mode dependent) |
| Q, Alt | no handler (Q falls to the ignored group; VK_MENU is not in the table) |
| Pause (VK 0x13), Shift | each has a larger selection-related case |

[settled; r3 §4b] for the command ids of Ctrl+C/X/V/D/Shift+V/Z/Y/S and the clipboard model; arrow, PageUp and Home
details are medium, and the meanings of T, R, 0-9, H, A, M, L, W, B, Backspace, Pause, Shift and F2-F5 are not resolved
(only the command ids are certain) [open (L); r3 §4b]. F was "not resolved" in r3 and is now drop to ground [corrected;
r26 §5 over r3 §4b]. With a path grid point selected, C and T centre the view on the point's position instead of an
object's (0x45b294..0x45b313, 0x45b446..0x45b4d3) [settled; q7_pathgrid_keys §"CS bindings while the mode"]. Whether Edit
menu items send the same command ids was not read [open; r3 §4b].

### 5.3 Copy, cut, paste and duplicate
- The CS has a reference clipboard. Paste all (0x9cd7, Ctrl+V) duplicates every reference in the clipboard (new
  references from helper 0x403f9e) and places the group in front of the camera: camera position + view direction x
  (group extent + a constant, with a minimum), keeping the relative layout inside the group; the pasted copies become the
  selection. 0x9cfc (Ctrl+Shift+V, and Ctrl+D after 0x9cd5) pastes only the first clipboard reference the same way
  [corrected; r3 §4b over r2_load_prefs §7 (which said there is no clipboard, that 0x9cd7 duplicates the selection in
  place and the copy lands exactly on the original)].
- The duplicate helper FUN_00465da0 ("REFR CopyReference", 0x6973b4) creates a new reference of the same base object,
  copying position, rotation, scale (if not 1.0) and one attachment's two values; the owner is not copied [settled;
  r69_open_rows §9].
- Paste and paste-first are refused while path grid, landscape or another mode is active (0x6cf790/791/792); cut
  (0x9cd6) also when Shift or modifier flags 0x6cf781/783/784 are set [settled; r3 §4b].

### 5.4 Moving a reference and snap
- FUN_004646f0 moves the selected reference by a mouse delta (arguments: the delta, three axis flags and a
  "snap allowed" byte). After the delta, if Preferences flag bit 0x1 (snap to grid; prefs flags at 0x6ce9a4) is set and
  snap is allowed, it rounds all three coordinates to the grid (Snap Grid at 0x6ce9a8), whichever axis moved. Rounding is
  in absolute world units, with its own sign branch for z. Delta = mouse pixels x distance to the camera x Obj Move
  (0x6ce9b4) x (1/300) [settled; r25 §R25-6].
- Snap Grid and Snap Angle are registry/INI value strings at 0x6965cc and 0x6965d8; "Snap to grid" and "Snap to angle"
  are menu strings at 0x6980bf and 0x6980cc. The selection-box and the rest of the selection code were not located; the
  camera-centre helpers are 0x4a1370 (change the active cell to a form and centre on a position) and 0x469b40
  (refresh/render to a position) [open (L); r42_cs §3, r42_cs §6].

### 5.5 Drop to ground (F)
- Case 'F' (0x46) of the render window, only when 0x6cf78c == 0 (r26 calls it the normal edit mode; it is the Ctrl-held
  flag of section 5.1). It loops over the whole selection; for each REFR it calls FUN_00466810 (DropReferenceToGround);
  on success a non-light reference gets its render data refreshed (FUN_0049f980) and a light gets its light entry
  rebuilt; the change is flagged modified and recorded as an undo step of type 3 [settled; r26 §5].
- FUN_00466810 needs the reference's scene node (none = nothing). It updates the node; FUN_004664c0 returns the lowest
  world z over the node's vertices (children walked, world-space vertex arrays, so rotation and scale count; hidden
  children skipped; no geometry = FLT_MAX = fail). FUN_004665f0 collects every vertex within 1.0 unit of that lowest z
  (the feet, not the centre). For each, a ray straight down (0,0,-1) from the vertex against the cell's scene (picker
  FUN_005b35b0, root DataHandler+0x4b4): a hit on the same reference is ignored; a hit on anything else counts if its drop
  distance is below the best so far and at least 0.1. In an exterior (DataHandler+0x14c flag 0) the land height under the
  vertex (FUN_004a4360) is also tried, at any distance, and it may be above the vertex (a sunk object is lifted). The
  smallest absolute distance over all vertices and both sources wins. If nothing is found, an exterior falls back to the
  land height under the first foot vertex; an interior fails silently and nothing changes [settled; r26 §5].
- Only z changes (z += best distance); x, y, rotation and scale are untouched; no extra offset, so the lowest vertex ends
  exactly on the surface [settled; r26 §5].
  App (as of r26): Wraithguard drops one object, casting one ray from the AABB centre and taking the higher of land and
  hit below it, so sloped, stepped or sunk objects land differently.

### 5.6 Field of view and frustum
- There is no FOV setting in the CS: no string, registry value, INI key or Preferences control [settled; r2_load_prefs
  §5, r3 §3].
- The frustum is written by the render-scene object's vtable slot +0x7c (object from ctor 0x40ba10, vtable 0x673030;
  slot thunk 0x4028fb -> 0x40be60, which has no Ghidra function), called from the WM_SIZE handler (0x45a6d3), 0x460141
  and 0x463d52 with (camera, width, height, view distance from 0x6cea30 = the Clip Dist pref). It writes the NiCamera
  frustum floats at camera +0x100..+0x114 (left, right, top, bottom, near, far): left = -0.5, right = +0.5 (constants);
  top = +0.5 x (height/width), bottom = -0.5 x (height/width) (constants 0x6730d8 = 0.5, 0x6730d4 = -0.5); far = the view
  distance; near = max(12.0, far/10000 (0x6cac24)) floored by 0.1 (0x6cac20), so 12 units with the default (12.0 at
  0x6730d0) [settled; r3 §3, r39_backlog §S13].
- The extents are at unit distance (the game's 0x404960 writes the same fields as tan(fov/2)), so the CS view is fixed
  horizontally at 2 x atan(0.5) = 53.13 degrees, the vertical following the window's aspect [corrected; r39_backlog §S13
  over r3 §3 (medium on the unit-distance convention) and r2_load_prefs §5 (FOV not found)].
- For comparison, the game's normal camera is a fixed 75 degrees horizontal (no INI key); Morrowind.ini `[General]
  Werewolf FOV` (string 0x7762cc, read with GetPrivateProfileInt in FUN_0040dac0, default 120, stored at world
  controller +0xa0) is the only game FOV setting. The inventory camera uses its own small fixed frustum (about
  -0.085..0.085 by -0.17..0.18 at 0x417880) [corrected; r5 §3 over r3 §3 (normal game FOV not found)].
  App (as of r39): `06_gl.js` and its FOV test use 53.13 for the Editor view: matches.

Sources: [r3](archive/r3.md), [q7_pathgrid_keys](archive/q7_pathgrid_keys.md), [r2_load_prefs](archive/r2_load_prefs.md), [r25](archive/r25.md), [r26](archive/r26.md), [r39_backlog](archive/r39_backlog.md), [r5](archive/r5.md), [r42_cs](archive/r42_cs.md), [q2_q7_limits](archive/q2_q7_limits.md),
[r69_open_rows](archive/r69_open_rows.md)

## 6. Path grid mode

### 6.1 The mode and its globals
- The Path Grid dialog (code at 0x553xxx) sends user message 0x41A (0x6ce93c) to the render window; its case is at
  0x45fe58 with a sub-code in wParam: 0 clears (0x6cf7a0 = 0, 0x6cf7a4 = 0, 0x696db8 = -1, 0x6cf791 = 0); 1 sets
  0x6cf7a0; 2 sets 0x6cf7a4 and 0x696db8 = the point index [settled; q7_pathgrid_keys §"Globals (render window proc
  FUN_0045a3f0)"].
- 0x6cf791 (byte) = path grid editing mode on; 0x6cf7a0 = the cell's grid being edited; 0x6cf7a4 = the one selected
  point (selection is single); 0x696db8 = its index [settled; q7_pathgrid_keys §"Globals (render window proc
  FUN_0045a3f0)"].
- A point's scene node is named "PGPt<index>" (string 0x696e7c); a pick whose node name has that prefix is a point. The
  point list used for editing and drawing is a linked list, not a fixed array [settled; q7_pathgrid_keys §"Globals
  (render window proc FUN_0045a3f0)", q2_q7_limits §Q7].
- Strings: "Path Grid editing" (0x6980ec) is a toolbar tooltip in a string table (no code xref; next to "Landscape
  editing"); "Path Grid Point" (0x696ebc, used at 0x45cad3) is the hover label with "%.0f, %.0f, %.0f (idx %i)"; window
  title "Path Grid - %s (%i, %i)" (0x6c0b94); "Save changes to path grid of cell '%s' (%i, %i)?" (0x6c0bbc);
  "TogglePathGrid" (0x6c4b6c); "Connection List", "PGPt -%i", "Tossing connect Point %i -> Point %i..." [settled;
  q2_q7_limits §Q7].
- "Invalid PathGrid data." (0x6be158, FUN_00503e70 at 0x50439c) fires when a PGRD record's cell name is empty (an
  interior with no name), and the grid is rejected [settled; q2_q7_limits §Q7].

### 6.2 Mouse and keys in the mode
| Input | Action |
|---|---|
| Left click on a point (no Ctrl) | selects it; the old one is deselected; clicking the selected one does nothing (WM_LBUTTONDOWN 0x45ce18 -> 0x45d166, select 0x45d28d..0x45d2d9) |
| Ctrl+left click on another point | toggles the link between the selected point and the clicked one, both directions (helpers 0x550020 "is linked", 0x550070 add both ways, 0x5500f0 remove both ways); the selected point stays the old one; with none selected, nothing (0x45d2e3..0x45d32c) |
| Left click on empty space or a non-point | deselects (0x45d3a4..0x45d3c1) |
| Left drag, no Ctrl, a point selected | moves the selected point with the mouse; links redraw live; Ctrl blocks dragging (WM_MOUSEMOVE 0x45e359 -> 0x45e466..0x45e557; move helper 0x403ad0 -> FUN_00464000, which also reads the snap flags at 0x6ce9a4) |
| X / Y held while dragging | constrain the move to that axis; Z held moves it vertically |
| Right click | adds a point at the surface under the cursor (nearest static or landscape hit; with no hit, 500 units out along the view ray); in an exterior the position is wrapped/clamped to the current cell; the new point becomes the selection (WM_RBUTTONDOWN 0x45da12 -> 0x45da7c..0x45ddf7; add 0x552110) |
| Delete | deletes the selected point and its links (FUN_005521e0), then clears the selection; ignored while Shift is down or in camera-nav states (0x45b998, 0x45b9f1..0x45ba37) |
| F11 | Fix invalid points on the current grid |
| C / T | with a point selected, centre the view on the point |
| 0, 1, 5-9, Pause | disabled while the mode is on (gated on 0x6cf791; 0x45b5b1, 0x45b67f, 0x45bc3d) |
| Alt, Shift+click, box select, chains | none: no Shift branch in the click path, selection is single |
| Esc | not path grid specific |

[settled; q7_pathgrid_keys §"CS bindings while the mode", r2_load_prefs §"Extra facts seen"] for clicks, right click,
delete and drag. The X/Y/Z meaning is inferred from which key flags the move helper receives (not decompiled), and "no
auto-link on right click" from the absence of a link call in 0x45da12..0x45ddf7 (callee 0x403396 not decompiled) [open
(M); q7_pathgrid_keys §"Recommended changes (ranked)"]. The CS help has nothing on these controls; it only describes
"Test/Fix All Path Grids" [settled; q7_pathgrid_keys §"CS bindings while the mode"]. These bindings were "not recovered"
in the first pass [corrected; q7_pathgrid_keys over q2_q7_limits §Q7].
- App (as of q7): Wraithguard adds a point with Shift+click linked to the selection (the CS: right click, no link),
  moves the selection to the clicked point after Ctrl+click (the CS keeps the old one), has no X/Y lock, and adds
  multi-select, box select, J/U chains, Ctrl+drag linking and Backspace as its own.

### 6.3 Fix invalid points (FUN_00552cb0)
- FUN_00552cb0 is a path grid object method returning the number fixed (thunk 0x402fc2). Callers: the render window's
  F11 case (key table at 0x45c17c; message "FixInvalidPoints fixed %i PathGrid points.", 0x697018) for the current grid,
  and the Test/Fix all batch (section 6.4) [settled; r2_load_prefs §6].
- Passes in order (each removal also removes the point's links) [settled; r2_load_prefs §6, q2_q7_limits §Q7]:
  1. Exterior cell: for each point, world position = cell x 8192 + local x/y; read the land height there. If it cannot
     be read: warn "Unable to GetLandHeight for Pt ( x, y, z ) in Cell ..." and leave the point. If land height <= z
     (on or above the land): remove only if z < 0 ("Removing underwater point"). If land height > z (under the
     terrain): if land height <= 0 remove it ("Removing underwater point"), else raise it to land height + 5.0
     ("Elevating underground point"). A point above the land with z >= 0 is left, however high.
     Interior cell: only when the cell has the water flag (DATA flag 2, cell +0x18): every point with z strictly below
     the water height (FUN_00539fe0) is removed. No land test for interiors.
  2. Duplicates: each point is compared with all later points; a duplicate is exactly equal x, y and z as floats (no
     tolerance); it is removed ("Removing duplicate point").
  3. Unconnected: any point with an empty connection list is removed ("Removing unconnected point"; exterior 0x6c0890,
     interior 0x6c08ec). One pass only: points left unlinked by passes 1-2 are caught, but not a second time.
  4. Warnings only: 0 points "PathGrid now EMPTY!!" (0x6c0824/0x6c0860); more than 2000 points "PathGrid contains %i
     points!!" (exterior 0x6c07a8, interior 0x6c07ec). No change, and 2000 is not a hard limit.
- Which point of a duplicate pair is removed: it acts on the later one in the nested loop [open (M); r2_load_prefs §6].
- Links to nonexistent indices, or more links than a count, are not examined; no hard maximum on links per point was
  found in the editor [settled; r2_load_prefs §6, q2_q7_limits §Q7]. (How PGRD stores counts, a point's link count in
  one byte, is in the records topic: r25 §R25-8.)
- Messages are logged to the Warning file; interiors use `Interior '%s' - ...` formats [settled; r2_load_prefs §6]. If the
  count is > 0 the grid is marked modified (virtual +0x14); r3 took this from r2 without re-reading it [open (M);
  r2_load_prefs §6, r3 §5].

### 6.4 Test/Fix All Path Grids
- A Tools menu command (0x76) handled inside the main window proc FUN_00444590 (decompile times out; read as disassembly
  at 0x446a5d..0x446ae2). It walks the data handler's CELL list (field +0xafb8 of the data object at 0x6ce8f0, the same
  list the save driver uses): all cells, interior and exterior, from every loaded file. For each it reads the cell's path
  grid pointer (cell +0x58, helper 0x539f40) and calls the fix routine (0x552cb0 via 0x402fc2). It loads nothing: cells
  with no grid in memory are skipped [settled; r3 §5, q2_q7_limits §Q7]. r2 had said a grid loaded only for the test is
  unloaded when nothing changed; r3's walk loads none [open (M); r2_load_prefs §6, r3 §5].
- Per grid with fixes it logs "--------------------%i invalid points found in pathgrid.--------------------" (0x695140);
  at the end a message box "Fixed %i pathgrids with invalid points. Check the Warning file for more info." (0x6950e0,
  title "Invalid PathGrids Found"), or "PathGrid test complete. All PathGrid points valid." (title "All good") [settled;
  r3 §5, r2_load_prefs §6, q2_q7_limits §Q7].
- It fixes, not only tests: removed or raised points are real edits to in-memory grids, so grids fixed from a master
  become part of the active file on the next save (through the modified flag above, medium); it does not save by
  itself. Flag 0x6d0b6d is set to 1 during the run and restored after [settled; r3 §5].

Sources: [q2_q7_limits](archive/q2_q7_limits.md), [q7_pathgrid_keys](archive/q7_pathgrid_keys.md), [r2_load_prefs](archive/r2_load_prefs.md), [r3](archive/r3.md)

## 7. The landscape brush

- The height brush FUN_00516000 (param_2 = the height change): radius = the brush-size pref (0x6ce9cc) x 128 units; the
  "Falloff" pref (0x6ce9d0) becomes 1 + falloff x 0.01; the effect fades linearly over a band of 640 units outside the
  radius (constant 1/640 = 0.0015625); changes beyond about 5080 units from the target height are skipped in places
  [open (M); r25 §R25-7].
- Land Mult (0x6ce9c4) is used in the render window's mouse move: the vertical mouse delta in pixels x Land Mult x 4.0
  is the height change passed to the brush. So it scales how far a drag raises the land per pixel; it is not a per-dab
  strength [open (M); r25 §R25-7]. The vertex-colour and texture strokes were not read [open; r25 §R25-7].
- The first stroke on a cell with no land: r23 (in the world topic) reads that the height, texture-style and slope
  brushes (FUN_005158a0, 00516000, 00517650) build the arrays from templates (height -2048, normals up, colours white, no
  texture) and set land flag 1, the vertex-colour brush (FUN_00518840) flag 2, so a first height stroke saves DATA = 9,
  no VCLR, no VTEX. The writer and the new record's empty flags bear it out [settled; r23 §5, r69_open_rows §9].
- The Landscape Edit Settings dialog (template 203) is run by proc 0x44d470, which also opens the Land Texture dialog
  [settled; r49_cs_compare §2].

Sources: [r25](archive/r25.md), [r23](archive/r23.md), [r49_cs_compare](archive/r49_cs_compare.md),
[r69_open_rows](archive/r69_open_rows.md)

## 8. Preferences

- Dialog proc FUN_0042bbb0 (menu "Preferences"); defaults and registry read FUN_0044ac70, registry write FUN_0044a770
  [settled; r2_load_prefs §5].
- Storage: the Windows registry, HKEY_LOCAL_MACHINE, key `Software\Bethesda Softworks\TES3 Editor\Movement` (DWORD
  values; floats stored as raw 4 bytes). Sub-keys `...\Landscape` (Flags, Radius, Falloff, defColors, LColR/G/B,
  RColR/G/B) and `...\FilePath` (string FilePath). Not in Morrowind.ini. Morrowind.ini `[General]` holds only `Editor
  Starting Cell`, `Editor Starting Pos` and `Editor Starting Dir 0/1/2`, written by FUN_00449700 [settled; r2_load_prefs §5].

| Value name | Dialog control | Default | Notes |
|---|---|---|---|
| Obj Rotate | 0x403 | 1.0 | text, atof, no clamp |
| Obj Move | 0x404 | 1.0 | text, atof, no clamp (global 0x6ce9b4) |
| Camera Rotate | 0x405 | 1.0 | text, atof, no clamp |
| Camera Zoom | 0x406 | 2.0 | text, atof, no clamp |
| Camera Pan | 0x407 | 5.0 | text, atof, no clamp |
| Land Mult | 0x408 | 1.0 | text, atof (global 0x6ce9c4) |
| Snap Grid | 0x450 | 64 | GetDlgItemInt (global 0x6ce9a8) |
| Snap Angle | 0x452 | 45 | GetDlgItemInt |
| Flags | check boxes | 0x3c | 0x1 snap to grid (toolbar 0x9cc6), 0x2 snap to angle (0x9cc7), 0x4 / 0x10 = check boxes 0x3f0 / 0x3f1, 0x20 = use local files (check box 0x3f2; looks for the CS CD path; "Could not find Construction Set CD. Using Local Files." / title "Invalid Path"); global 0x6ce9a4 |
| Clip Dist | slider 0x3f6 | 40960.0 (float 0x47200000) | view distance; slider range 5..100 (percent), tick 20, value = pos x 0.01 x 40960, so 2048..40960; the label (0x68a) is formatted differently outside 2000..8192; global 0x6cea30 |
| AS Time | edit 1000 + check 0x3ee | 0 = off | autosave interval in minutes (SetTimer id 2, minutes x 60000 ms, FUN_0046b5e0); unchecking sets 0 |

[settled; r2_load_prefs §5, r25 §R25-6, r3 §3]
- Autosave writes `Data Files\AutoSave.bak` (strings 0x693054, 0x6bd764) through FUN_00501e00 with the normal save
  driver; status text "AutoSaving..." / "AutoSaving...Done!" (0x69770c / 0x6976f4) [settled; r2_load_prefs §5].
- No range clamps for speeds; the generic clamp helper is not used here. There is no separate "movement speed" setting:
  the relevant values are the multipliers Obj Move, Camera Pan, Camera Zoom, Camera Rotate and Obj Rotate [settled;
  r2_load_prefs §5].
- The brush size and falloff live at 0x6ce9cc and 0x6ce9d0 (section 7) [open (M); r25 §R25-7].
- Window positions are kept elsewhere: HKCU `Software\Bethesda Softworks\TES3\<class>` (Screen X, Y, W, H) (section 9.10)
  [settled; r42_cs §"Window and column state"].

Sources: [r2_load_prefs](archive/r2_load_prefs.md), [r25](archive/r25.md), [r3](archive/r3.md), [r42_cs](archive/r42_cs.md)

## 9. The Object Window

### 9.1 The window and its tabs
- The Object Window proc is 0x451320 (title "Object Window", 0x696624). 0x4360a0 and 0x43b6f0 are not the Cell View
  and Object Window procs: 0x435b80 / 0x4360a0 are the Use Info dialog and 0x43b6f0 the Bad Land list [corrected; r42_cs
  §"intro", r42_cs §2 over r41_cs §4 and q2_q7_limits §"Column titles"]. The column formatter is 0x43c330
  (FormatObjectWindowColumn, 6.9 KB; it calls ClassifyArmorWeightClass for the armor column) [settled; r41_cs §4].
- 23 tabs, in order: 0 Activator, 1 Apparatus, 2 Armor, 3 Body Part, 4 Book, 5 Clothing, 6 Container, 7 Door, 8
  Ingredient, 9 Light, 10 Lockpick, 11 Misc Item, 12 Probe, 13 Repair Item, 14 Static, 15 Weapon, 16 NPC, 17 Creature,
  18 Leveled Creature, 19 Spellmaking (SPEL), 20 Enchanting (ENCH), 21 Alchemy (ALCH), 22 Leveled Item. Tab label table
  0x6a3c08 and record tag table 0x6a3cc4 share the tab index; the current tab is at 0x6ceffc; per-tab column-set objects
  at 0x6cef38, 0x10 bytes each (tag, saved sort, column width state, list of forms) [settled; r42_cs §"Tabs (H)"].
- Spells and the magic records come from the data handler's spell list (+0xc), every other tab from the object list
  (+8). A tab holds only forms whose type tag equals the tab's tag. Tab / Shift+Tab (list key handler, notify -155 with
  key 9) move to the next / previous tab, wrapping at 23. Statics are listed (tab 14); there is no Region, Cell or Script
  tab [settled; r42_cs §"Tabs (H)"].

### 9.2 Columns per tab
Every tab starts with ID (left) and Count (centred); then (C = centred) [settled; r42_cs §"Columns per tab (H; from"]:
| Tab | Columns after ID and Count |
|---|---|
| Activator | Name, Script, Model |
| Apparatus | Type(C), Name, Script, Weight, Value, Quality, Inventory |
| Armor | Type(C), Name, Script, Weight, Weight Class(C), Value, Health, Enchanting, Enchantment, Rating, Inventory |
| Body Part | Type(C), Race, Part, Female(C), Playable(C); no Model/Persists, ends with Blocked |
| Book | Name, Script, Weight, Value, Scroll(C), Teaches, Enchanting, Enchantment, Inventory |
| Clothing | Type(C), Name, Script, Weight, Value, Enchanting, Enchantment |
| Container | Name, Script, Weight, Organic, Respawns, Item List |
| Door | Name, Script |
| Ingredient | Name, Script, Weight, Value, Effect 1..4, Inventory |
| Light | Name, Script, Sound, Weight, Value, Time, Radius, Inventory |
| Lockpick / Probe / Repair Item | Name, Script, Weight, Value, Quality, Inventory |
| Misc Item | Name, Script, Weight, Value, Inventory |
| Static | only the common ones |
| Weapon | Type(C), Name, Script, Weight, Health, Value, Enchanting, Enchantment, Speed, Reach, Chop Min/Max, Slash Min/Max, Thrust Min/Max, Inventory, Ignores Resist, Silver Weapon |
| NPC | Name, Script, Level, Race, Female, Class, Faction, (header 0x6944d4, probably Rank/Cost), AutoCalc, Essential, Respawns, Animation, Persists |
| Creature | Name, Type(C), Script, Sound, Level, Essential, Respawns, Movement Type, Weapon/Shield, Biped Anim, Persists |
| Leveled Creature | All <= PC(C), Creature List, Persists |
| Leveled Item | All <= PC(C), Item List |
| Spellmaking | Name, Type(C), (header 0x694558, Cost), AutoCalc, PC Start Spell |
| Enchanting | Charge, Type, Cost, AutoCalc |
| Alchemy | Name, Script, Weight, Cost, AutoCalc, Inventory |

- Common tail for tabs that fall through: Model, then Persists(C) for the types that can persist, then always
  Blocked(C); the exact per-type tail is in the column builder 0x441050 (Body Part goes to LAB_004411cc and skips
  Persists) [settled; r42_cs §"Columns per tab (H; from"].
- Medium: the Body Part "Part" header (0x694874), the headers at 0x6944d4 and 0x694558, and the centred flags of
  Creature "Type" and Weapon "Name" (decoded, not rechecked) [open (M); r42_cs §7].
- Columns are inserted with format 0 (left) or 2 (centred); the column id order is creation order [settled; r42_cs
  §"Columns per tab (H; from"].

### 9.3 Header table and exact titles
- The global header table 0x6944b0 has 64 entries; the index is the sort key: 0 ID, 1 Count, 2 Model, 3 Name, 4 Race, 5
  Class, 6 Faction, 7 Script, 8 (header at 0x69437c), 9 Rank, 10 Type, 11 Weight, 12 Value, 13 Health, 14 Quality, 15
  Inventory, 16 Enchantment, 17 Rating, 18 Speed, 19 Block, 20 Reach, 21..26 Chop Min, Chop Max, Slash Min, Slash Max,
  Thrust Min, Thrust Max, 27 Ignores Resist, 28 Part, 29 Female, 30 Scroll, 31 Teaches, 32 Level, 33 Key, 34 Trap, 35..38
  Effect 1..4, 39 Time, 40 Radius, 41 Uses, 42 Cost, 43 Item Name, 44 Animation, 45 Creature List, 46 Item List, 47
  Enchanting, 48 Playable, 49 Charge, 50 Weight Class, 51 AutoCalc, 52 Organic, 53 Essential, 54 Respawns, 55 Movement
  Type, 56 Weapon/Shield, 57 Biped Anim, 58 All <= PC, 59 Persists, 60 PC Start Spell, 61 Blocked, 62 Sound, 63 Silver
  Weapon. The strings are exact [settled; r42_cs §"Columns per tab (H; from"]. The index for entries from 8 up is
  medium (read by address order) [open (M); r42_cs §"Columns per tab (H; from", r42_cs §7].
- Exact spellings to note: "AutoCalc", "Ignores Resist", "Silver Weapon", "PC Start Spell", "All <= PC", "Item List",
  "Creature List", "Movement Type", "Biped Anim", "Weapon/Shield", "Enchantment" (points) beside "Enchanting", "Weight
  Class"; chop/slash/thrust are separate Min and Max columns; no "Chance None" title was found; the ID column title is
  "ID" and there is no deleted column [settled; q2_q7_limits §"Column titles", r26 §6, r42_cs §"Columns per tab (H; from"].
  App (as of q2_q7): `columns.rs` uses shorter spellings ("Autocalc", "Silver", "PC start", "All levels", one "Chop"
  min-max column, ...) and has its own "Defined in", "Matched", "Modified", "Fight", "Soul" and sound columns.

### 9.4 The Count column, modified and deleted marks
- Count shows the integer from the form's virtual slot +0x1c (for items the field at form+0x40; in the Armor vtable
  the slot is stub 0x4042c3 -> 0x4b6980, returning form+0x40) as "%d", then " *" when the form's modified bit (form
  flags bit 1) is set, then " D" when the deleted bit (bit 5) is set [settled; r42_cs §"Count and users (M)"]. So the CS
  does show a "D" mark, inside the Count cell [corrected; r42_cs §"Count and users (M)" over r26 §6 (no "D" found)].
- The count is a use count, not only placed references: +0x128 adds one, +0x12c takes one; 0x46a8a0 keeps it when a
  record is edited: each leveled list entry counts 1; a container's, NPC's or creature's items count their stack size
  times the holder's own Count; an NPC's or creature's spells count the holder's Count [corrected; r52_cs §6 over r42_cs
  §"Count and users (M)" (number of references)]. That placing a reference also adds one is not read [open (M); r52_cs
  §6].
- The same use count feeds the delete confirmation (FUN_004401b0): "%s is in use %d times." + "Delete it and its
  references?" (0x694a74), "... in use 1 time..." (0x694ab4), "Delete object '%s'?" for 0 uses (0x694a5c); scripts:
  "Script '%s' is used %i times. Are you sure you wish to delete it?" (0x693b64). Deleting removes the references too.
  Deleting a default object is refused (0x694b0c) [settled; r2_load_prefs §8, r26 §6].
- Other lists show the word DELETED: dialogue topic rows via FUN_00431010 use "%s - DELETED" (0x6940bc) for deleted (bit
  5) and "%s *" (0x69391c) for modified (bit 1); other dialogs use "%s      DELETED" (0x693d84), "DELETED - %s"
  (0x693f44), "- DELETED" / "DELETED - " (0x6a6fc8, 0x6a6fd8), " DELETED" (0x6995fc, birthsign, region and others). The
  Data Files detail dialog has Deleted and Ignored columns (0x692a5c, 0x692a50) [settled; r26 §6].

### 9.5 Sorting (comparator 0x43ed10)
- The sort state is headerIndex x 2 + bit; the initial state is 1 for all 23 tabs (ID, bit set). Bit set = ascending
  (the comparator reverses its sign). Clicking a header matches its text against the 64-entry table: the same header
  toggles the bit, another header sets bit 1 (a new column starts ascending). The key is the header, not the column
  position, so it stays valid across tabs. Sort state is per tab and kept for the session only [settled; r42_cs §"Sort
  rules (H, comparator 0x43ed10)", r42_cs §"Window and column state"].
- Text columns (ID, Name, Model, Race, Class, Faction, Script, Item Name, Teaches, Animation, Sound, the first entry of
  Item/Creature List, Effect 1-4 ...) compare case-insensitively (_stricmp) through the virtual accessors: ID slot +0x20,
  name +0x38, model path +0x48, script +0x4c [corrected; r52_cs §6 over r42_cs §"Sort rules (H, comparator 0x43ed10)"
  (name +0x48, model +0x38)].
- Number columns (Count, Weight float, Value, Health, Quality float, Enchantment points, Rating, Speed, Reach, damage
  bytes, Level, Cost, Radius, Time, Uses, Charge) compare the record's field numerically, never the cell text; flag
  columns compare by bit; Weight Class by the classifier's result; Weapon Type / Armor Type by text through the type
  name table (0x6a3d40 etc.) or by index [settled; r42_cs §"Sort rules (H, comparator 0x43ed10)"].
- There is no secondary key: equal keys return +1 both ways (before the sign flip), so equal rows end in whatever order
  the list control leaves (not stable). A missing value (null script or enchantment pointer) sorts as less than any
  value [settled; r42_cs §"Sort rules (H, comparator 0x43ed10)"].
- The list re-sorts after a tab switch, the Tab key, a new object (0x453b70), a delete and message 0x41b [settled;
  r42_cs §"Sort rules (H, comparator 0x43ed10)"].

### 9.6 Filtering and search
- There is no text filter box in the 1.2 Object Window beyond the tab itself; the only other filtering is the list
  view's own type-ahead [open (M); r42_cs §"Filter (M)", r42_cs §7].
- The global Text Search dialog (template 233, proc 0x438610) is the search: 0x4378d0 drives it, filling list 1 with
  scripts by source text, list 2 with dialogue (topic name, each response's text and result text, speaker, cell, filter
  arguments) as topic-with-matching-infos groups, and list 3 with everything else through 0x4370c0; it returns true when
  any list has a hit. 0x4370c0 lowers the pattern and substring-searches GMST strings whose name starts with 's', classes
  (description, id, name), races (description, id, name), factions (name and the ten rank names), birthsigns
  (description, name, texture), spells, and all objects (id, name, script id; books also their text) [open (M);
  r41_cs §4, r49_cs_compare §2].

### 9.7 Double-click, right-click menus and rename in place
- Double-click (NM_DBLCLK, -3) on a row (0x43ff60) opens the record's edit dialog modelessly: Enchanting, Creature,
  Leveled Creature, Leveled Item, Spell and NPC have their own procs; Alchemy an unnamed proc 0x4035bc; everything else
  the generic object dialog (GUESS_HandleObjectDialogMessages). The template id table at 0x69460c has 8 bytes per tab; a
  0 id means no dialog and returns silently [settled; r42_cs §"Double click, drag, menus (H)"].
- Right-click (NM_RCLICK, -5) shows a popup by tab: ObjPopup_AC_P, ObjPopup_AC (alchemy, enchanting), ObjPopup_SM
  (spells); Leveled Creature/Item and Body Part use ObjPopup; NPC adds "Toggle Auto Calc" (id 0x9d2f inserted before and
  removed after) to ObjPopup_P [settled; r42_cs §"Double click, drag, menus (H)"].
- Menu commands: 0x9cf6/0x9cf8 new object variants (a synthetic click at the cursor); 0x9cf7 edit selected; 0x9d2c
  toggles AutoCalc on every selected non-deleted record (Spell, Alchemy, Enchanting, NPC only); 0x9d3b toggles the "PC
  start" spell flag (bit 1) on selected non-deleted spells; 0x9d1b.. makes an Enchanting from the selected spell or item,
  asking for an "<id>_EN" name, looping the "ID is not unique" dialog on duplicates, and adding via
  DataHandler_AddNewObject; 0x2d new (0x4404a0 creates the dialog for the tab); 0x2e delete (ConfirmDeleteObject for each
  selected; the Body Part tab revalidates default body parts); 0x70 Use Info; 0x71 select all; the 0x9d2f case also
  toggles the persistent flag on every selected non-spell/enchant record and asks whether to alter references (string
  0x697734) [settled; r42_cs §"Double click, drag, menus (H)"].
- Rename in place (LVN_ENDLABELEDIT, 0x440630): ids longer than 32 characters (23 for creature, container and NPC) are
  cut; an empty id gives "All objects must have an ID"; a changed id asks "Create a new object?" (Yes/No, title "Create
  New Object"); Yes makes a copy of the same class under the new id through the right constructor and adds it, the old
  one staying; an existing id gives "Object's ID is not unique. Previously defined in ..." (naming the defining plugin)
  [settled; r42_cs §"Double click, drag, menus (H)"].

### 9.8 Dragging records
- LVN_BEGINDRAG (-109) starts a drag with a custom cursor unless the tab is Enchanting (20); it first pre-loads the
  model nif of each selected item ("Meshes\\%s") for tabs with a model, and captures the mouse. On release (0x202) it
  posts message 0x407 with the drop point to (a) the render window, except for Spellmaking, Enchanting and Leveled Item
  (tabs 19, 20, 22): new references are placed at the cursor; or (b) a child list of an edit dialog (list ids 0x3fa,
  0x5cd, 0x3eb, 0x639) when that dialog's title contains Leveled, Container, NPC, Race, Creature, AI or Birth. The not-allowed
  cursor shows otherwise (mouse move 0x200) [settled; r42_cs §"Double click, drag, menus (H)", r49_cs_compare §4.3; Race and AI
  r68_cs_editor §4].
- The Object Window's own source-tab limits: a "Leveled Creature" dialog takes only the NPC, Creature and Leveled
  Creature tabs (16, 17, 18); a Birthsign dialog only the Spellmaking tab (19). A Leveled Item list is not limited here
  [corrected; r49_cs_compare §4.3 over r42_cs §"Double click, drag, menus (H)" (Leveled Item: items only)].
- Leveled lists decide in their own procs' 0x407 case: Leveled Item 0x520240 (template 217), Leveled Creature 0x51d5e0
  (template 168). Both walk the dragged selection, append, then sort [settled; r52_cs §1]:
  - A Leveled Item list takes any dragged record except NPC, Creature, Leveled Creature, Body Part, Static, Activator,
    Door, Container, SPEL, ENCH and the list itself; so it takes the inventory types and other leveled item lists. There
    is no carriable test on lights. The self test compares with the record the dialog was opened on, so it does nothing
    for a list not yet saved; longer loops (A holds B holds A) are not checked.
  - A Leveled Creature list takes only NPC, Creature and Leveled Creature, with no self test.
  - The level given is that of the list's last entry at the time of the append, which is the highest (the list is kept
    sorted); 1 when the list is empty. There is no count field: an entry is a record and a level, and dropping a record
    again adds another entry.
  - After a drop and after a level edit the list is sorted by level, ascending, equal levels keeping their order
    (0x51ffe0, 0x51d1b0; both first test bit 3 of the record's flags word). Delete removes the selected entries.
- Container (0x41afd0), NPC (0x423060) and Creature (0x425560) inventories add through one function (0x4b4210, then
  0x4b6f50), a count of 1 each [settled; r68_cs_editor §4]:
  - It refuses, silently, ACTI, BODY, CONT, CREA, DOOR, ENCH, LEVC, NPC_, SPEL and STAT; the item types and leveled item
    lists go in. There is no carriable test on lights.
  - A spell dropped on an NPC or a creature goes to its spells instead, from either tab, once each; an NPC with Auto Calc
    All on ignores it. A container refuses it.
  - An item already there gets one more, not a second row (a restocking count goes one further down: -3 to -4; r74_todo_guesses §9).
  - `Gold_005` to `Gold_100` become `Gold_001` times the value (0x4b8d40).
- The Race dialog (0x429670, list 0x5cd) takes spells only [settled; r68_cs_editor §4].

### 9.9 Dropping mesh files
- WM_DROPFILES (0x233) on the Object Window is handled only on tabs 0-17 and 21 (Activator ... Creature, and Alchemy).
  For each file whose path contains `Data Files\Meshes\` (case ignored), the part after it must be under 32 characters
  (else "Filename '%s' too long"); a copy of it (folders and extension kept) is made; the original is cut at its last dot
  and then its last backslash to give the ID. A path with no dot makes nothing; the extension is not tested. If no record
  has that ID, the tab's record type is constructed (default constructor) and given, in order, the ID (vtable +0x28), the
  model path = the kept copy (vtable +0xfc, setModelPath: Static +0x48, Activator +0x4c) and the modified mark (+0x14),
  then added and the list refreshed [corrected; r52_cs §2 over r49_cs_compare §4.3 (model path open) and r42_cs
  §"Double click, drag, menus (H)" (any file's base name, model by the Fill default)].

### 9.10 Window and column state
- Window position is stored under "Object Window" in HKCU `Software\Bethesda Softworks\TES3\<class>` (Screen X, Y, W, H);
  on first run it takes the left half of the main client area below the toolbar [settled; r42_cs §"Window and column
  state"].
- Column widths are kept globally by header text: 0x442770 reads the live widths on tab leave and window close; 0x442700
  inserts each column with its saved width [settled; r42_cs §"Columns per tab (H; from"].
- App (as of r42): the Editor's Object Window adds "Defined in", "Modified", a text filter and a stable sort; it had no
  drag and drop and no file drop.

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r42_cs](archive/r42_cs.md), [r41_cs](archive/r41_cs.md), [r52_cs](archive/r52_cs.md), [r49_cs_compare](archive/r49_cs_compare.md), [r26](archive/r26.md), [r2_load_prefs](archive/r2_load_prefs.md), [q2_q7_limits](archive/q2_q7_limits.md), [r68_cs_editor](archive/r68_cs_editor.md)

## 10. Use Info and the report lists

### 10.1 Use Info (the "Use Report")
- The Use Info dialog (template 220, the "Use Report"; procs 0x435b80, which creates the window, and 0x4360a0) is
  opened by menu command 0x70. It holds two lists: objects (control 0x665: Type, Object ID 200 px, Ref Count) and cells
  (control 0x666: Cell Name 200 px, an "x, y" column 60 px, Ref Count 40 px) [corrected; r42_cs §2, r49_cs_compare §2
  over r2_load_prefs §8 (no Use Report found)].
- 0x436af0 fills the display text: object rows show the 4-letter form type, the id and the value of the object's
  virtual +0x1c; cell rows the cell name, "x, y" or "Interior", and a count kept beside the cell [open (M); r41_cs §4].
- Rows: for a SPEL, MGEF or ENCH record the objects are those that use it; for an ordinary form, each object that names
  it in its own fields (leveled lists, containers by inventory, NPCs and creatures by spell, item, class or faction). The
  cell list walks every cell, interior and exterior, in the cell tables (+0xafb8) and counts references in the
  persistent list (+0x30; others use the temporary list +0x40 when the target is not an NPC, creature or container) whose
  base object (ref+0x28) is the form and which are not deleted (flag bit 5); one row per cell. Region records list the
  cells whose region matches. The per-type field offsets were not mapped one by one [open (M); r42_cs §"Count and users
  (M)", r42_cs §7].
- Sorting: key = column x 2 + descending bit, both lists starting at column 0 ascending; clicking the same header
  toggles the bit. Objects (0x436c70): column 0 compares the type's tab label case-insensitively, column 1 the id. Cells
  (0x436d80): name and grid text case-insensitive, count numerically [settled; r42_cs §"Count and users (M)", r41_cs §4].
- Selecting a row does nothing. Double-click on a cell row (when the target is not SPEL, ENCH, LEVI or LTEX) finds the
  first matching reference in that cell (0x535140): if the cell is current, the camera moves to it; otherwise the cell
  is loaded and centred (0x4a1370 then 0x469b40). The dialog closes on OK / Cancel (ids 1, 2) [settled; r42_cs §2].

### 10.2 The report lists
All four door and marker reports list the data handler's cells (getCellCount, getCellByIndex), keep the interior or
exterior ones, and scan the cell's reference list at cell+0x40 only; their templates' titles name them. They sort like
Use Info (header x 2 + bit, toggled) [settled; r49_cs_compare §4.1, r42_cs §2].
- **Ex Door w/o Teleport** (0x43a190, MWSE ExteriorDoorsDialogProc, template 224): exterior cells; one row per
  reference whose base object's type tag is DOOR and which has no load-door (teleport) attachment. Double-click loads
  the exterior cell at that reference's position (ref+0x38..0x40) [settled; r49_cs_compare §4.1, ida_mwse_cs_names
  §"The report lists (TODO: the"].
- **Int w/o Teleport Door** (0x43a6f0, InteriorDoorsDialogProc, template 229): one row per interior cell with no DOOR
  reference that has a load-door attachment. Double-click goes to the cell's first reference (not a door) and loads
  the cell there [corrected; r49_cs_compare §4.1 over r42_cs §2 (double-click to the first door reference)].
- **Int w/o North Marker** (0x43ab80, InteriorDoors_DialogProc, template 231): one row per interior cell with no
  reference whose base object is the NorthMarker static (global 0x6d566c, MWSE global_northMarker; the pointer is
  compared, so any reference to it counts) [corrected; r49_cs_compare §4.1 over r42_cs §2 (a door test on base
  0x6d566c)]. MWSE names the neighbouring globals global_doorMarker 0x6d5664 and global_travelMarker 0x6d5668 [settled;
  ida_mwse_cs_names §"The report lists (TODO: the"].
- **Dialogue Name Conflicts** (0x43b1c0, DialogueConflictsDialog::proc, template 227): for each topic in the data
  handler's dialogue list (+0x38), its id is looked up in the object-id table; a row (columns ID, Type) for every topic
  whose id is also an object record's id [settled; r49_cs_compare §4.1]. The lookup's case rule is the table's [open (M);
  r49_cs_compare §4.1].
- **Cells with Bad Land** (0x43b6f0, LandTest_DialogProc, window "Land Test"; Cell Coord column by
  LandTest_formatCellGridText 0x43b650): collectCellLandData (0x4fed60) loads the land of every exterior cell and its
  eight neighbours inside the grid extent, then validateEdgeVertices (0x514f10) compares the edge vertex heights of each
  17x17 block with the neighbour's; a cell with a mismatch is listed (log "Land ( x, y ) has bad edge vertex
  NW/NE/N/SW/... Height diff = ..."; -2048.0 stands for "no neighbour data"). Columns Cell Name (200) and Cell Coord;
  double-click centres the camera at x = (grid << 13) + 4096 [settled; r49_cs_compare §4.1, r42_cs §2]. The compare is an
  exact float inequality, only for land with the height-data flag [open (M); r49_cs_compare §4.1].
- MWSE's names for the Object Window's Type column are compareObjectsByType 0x43b010 and formatObjectTypeDisplayText
  0x43b0d0, and Door::getDisplayName 0x43a110 is used by the door reports' rows (by address, not read) [open (M);
  ida_mwse_cs_names §"The report lists (TODO: the"].

### 10.3 The Main Cell View
- The main Cell View window (interior/exterior switch and its columns) was not located; its strings are at 0x6928f0 /
  0x6962fc. The strings "Ownership", "Type", "Object ID", "Path", "Ref Count" (0x6928d0), "Grid", "Cell Name" (0x6928e4),
  "Cell View", "Status" sit together at 0x6928d0.. [open; r42_cs §6, q2_q7_limits §"Column titles"].

Sources: [r42_cs](archive/r42_cs.md), [r49_cs_compare](archive/r49_cs_compare.md), [ida_mwse_cs_names](archive/ida_mwse_cs_names.md), [r41_cs](archive/r41_cs.md), [r2_load_prefs](archive/r2_load_prefs.md), [q2_q7_limits](archive/q2_q7_limits.md)

## 11. Text tables (File > Import Data / Export Data)

### 11.1 Commands and files
- File > Import Data (one item per table) and File > Export Data (a submenu per table: "All ..." and "New ..."). "New"
  writes only rows whose record has the modified bit (form flags bit 1, the Object Window's " *"). Under them: Hint Guide
  (0x44b870), Export All Data and Export All New Data [settled; r59_text_tables §1]. That the active plugin's records
  carry the modified bit at load is inferred (its setter not read) [open (M); r59_text_tables §1].
- A table's own item asks for a file (0x415270, "Text File (Tab Delimited) (*.TXT)") starting in the CS's folder with
  no name suggested. Export All asks once, then writes every table into the current folder over files of the same name;
  Export All New Data puts `new ` before each name [settled; r59_text_tables §1].

| Table | File | Export (MWSE name) | Row writer | Import (MWSE name) |
|---|---|---|---|---|
| BirthSign && Region Text | birthsign-region.txt | 0x46c8d0 exportBirthSignRegionTextToTSV | | 0x46bc50 importRecordTextFromTSV |
| Race && Class Text | race-class.txt | 0x46c300 exportRaceClassTextToTSV | | 0x46bc50 importRecordTextFromTSV |
| Cell Exteriors | cell-exteriors.txt | 0x53b2c0 exportExteriorCellDataToTSV | 0x53b4d0 Cell::exportDataToStream | 0x53ad40 importExteriorCellDataFromTSV |
| Cell Interiors | cell-interiors.txt | 0x53a9a0 exportInteriorCellsToTSV | 0x53abb0 Cell::writeToTSV | 0x53a480 importInteriorCellDataFromTSV |
| Dialogue | dialogue.txt | 0x4e90c0 exportDialogueToTSV | 0x4e84b0 exportDialogueRecord | 0x4e9410 importDialogueData |
| Factions | factions.txt | 0x4e60e0 exportFactionData | 0x4e62b0 | 0x4e58b0 importFactionData |
| Game Settings | gamesettings.txt | 0x4fa230 exportGameSettingToTSV | | 0x4fa570 importGameSettingFromTSV |
| Magic Effects | magiceffects.txt | 0x4dad30 exportMagicEffectsToTSV | 0x4daf10 SpellEffect::exportToTSV | 0x4da7f0 importMagicEffectDataFromTSV |
| Skills | skills.txt | 0x4d8280 exportSkillsToTSV | 0x4d8460 exportSkillDataToTSV | 0x4d7c40 importSkillDataFromTSV |
| Activators | activators.txt | 0x4c0e60 exportActivatorsToTSV | 0x4c1040 exportObjectIdAndNameToTSV | 0x4c09b0 importObjectsFromTSV |
| Alchemy | alchemy.txt | 0x4e2eb0 exportAlchemyToTSV | 0x4e3090 Alchemy::exportToTSV | 0x4e28c0 importAlchemyFromTSV |
| Apparatus | apparatus.txt | 0x4c2240 exportApparatusToTSV | 0x4c2420 exportApparatusFieldsToTSV | 0x4c1af0 importApparatusFromTSV |
| Armor | armor.txt | 0x4c4070 exportArmorToTSV | 0x4c4250 exportArmorFieldsToTSV | 0x4c3900 importArmorFromTSV |
| Books | books.txt | 0x4c76e0 exportBooksToTSV | 0x4c78c0 exportBookFieldsToTSV | 0x4c6fd0 importBookDataFromTSV |
| Clothing | clothing.txt | 0x4c9a10 exportClothingToTSV | 0x4c9bf0 exportClothingFieldsToTSV | 0x4c92e0 importClothingFromTSV |
| Containers | containers.txt | 0x4cb730 exportContainersToTSV | 0x4cb910 exportContainerItemToTSV | 0x4cb1c0 importContainerFromTSV |
| Creatures | creature.txt | 0x4bd3b0 exportCreatureDataToTSV | 0x4bd590 Creature::exportTSVRow | 0x4bc730 importCreatureDataFromTSV |
| Doors | doors.txt | 0x4ccfa0 exportDoorsToTSV | 0x4cd180 exportDoorFieldsToTSV | 0x4cca80 importDoorFromTSV |
| Enchanting | enchanting.txt | 0x4e02a0 exportEnchantmentsToTSV | 0x4e04d0 Enchantment::exportToTSV | 0x4dfcb0 importObjectDataFromTSVEx |
| Ingredients | ingredient.txt | 0x4ce3a0 exportIngredientsToTSV | 0x4ce580 exportIngredientToTSV | 0x4cde10 importIngredientFromTSV |
| Lights | lights.txt | 0x524840 exportLightsToTSV | 0x524a20 exportLightRecordData | 0x524210 importLightsFromTSV |
| Lockpicks | lockpicks.txt | 0x4cfa70 exportLockpicksToTSV | 0x4cfd40 exportLockpickToTSV | 0x4cf430 importObjectDataFromTSV_B |
| Miscellaneous Items | miscellaneous.txt | 0x4d1040 exportMiscItemsToTSV | 0x4d1220 exportMiscItemToTSV | 0x4d0ad0 importObjectDataFromTSVGeneric |
| NPCs | npcs.txt | 0x52ff80 exportNPCDataToTSV | 0x530160 NPC::exportTSVRow | 0x52f490 importObjectDataFromTSV |
| Probes | probes.txt | 0x4d2650 exportProbesToTSV | 0x4d28d0 exportProbeToTSV | 0x4d2010 importObjectDataFromTSV_C |
| Repair Items | repair items.txt | 0x4d3b30 exportRepairItemsToTSV | 0x4d3d10 exportRepairItemToTSV | 0x4d3590 |
| Spellmaking | spellmaking.txt | 0x4dd580 exportSpellsToTSV | 0x4dd840 exportSpellToTSV | 0x4dcc90 importSpellDataFromTSV |
| Weapons | weapons.txt | 0x54d900 exportWeaponsToTSV | 0x54dae0 WeaponRecord::exportFieldsToTSV | 0x54d010 importWeaponFromTSV |

[settled; r59_text_tables §1, ida_mwse_cs_names §"Text tables (TODO: the CS's", r52_cs §4.2] (the row-writer pairing is by
MWSE's names and address). Each Import/Export menu case first calls 0x415270 and then one worker [settled; r59_text_tables
§1].
- Leveled lists, statics, body parts, sounds, globals and scripts have no table [settled; r52_cs §4.2].
- Hint Guide (0x44b870, MWSE exportTrainingAndObjectsToTSV) is a report, not a record table: training NPCs, then objects
  with their locations. Its format was not read [open; r52_cs §4.2, r59_text_tables §5].

### 11.2 The file format
- One file per exporter, no header row. Each row starts with the record type's 4-letter tag, then the ID, then the
  fields; rows are in the data handler's list order (the race table's races before its classes, the birthsign table's
  signs before its regions; skills and effects by index) [settled; r52_cs §4.1, r59_text_tables §2].
- Quoting (0x46bb40): text and numbers are written `"value"` followed by a tab; an empty text is a bare tab; a row ends
  CR LF after the last tab. In names, descriptions, texts and result scripts CR LF, a lone CR and a lone LF each become
  `[CRLF]`, a tab `[TAB]`, a quote two quotes; IDs, rank names and dialogue's sound file go out as they are [corrected;
  r59_text_tables §2 over r52_cs §4.1 (every text field escaped the same way)].
- Integers are `%i`, floats `%.2f` (game settings `%.4f`) [settled; r52_cs §4.1].
- A book's text over 29,000 characters or without line breaks is only remarked on, and is written [settled;
  r59_text_tables §2].

### 11.3 Columns, after the tag and ID
| Tag (writer) | Columns |
|---|---|
| ACTI (0x4c0e60), DOOR (0x4ccfa0) | name |
| APPA (0x4c2240) | name, type number, type name, weight, value, quality |
| ARMO (0x4c4070) | name, type number, type name, weight, value, enchant capacity, health, armor rating |
| BOOK (0x4c76e0) | name, text, weight, value, skill taught, scroll, enchant capacity |
| CLOT (0x4c9a10) | name, type number, type name, weight, value, enchant capacity |
| CONT (0x4cb730) | name, weight capacity, organic 0/1, respawns 0/1 (no items) |
| INGR (0x4ce3a0) | name, weight, value (no effects) |
| LOCK (0x4cfa70), PROB (0x4d2650), REPA (0x4d3b30) | name, weight, value, quality, uses |
| MISC (0x4d1040) | name, weight, value |
| LIGH (0x524840) | name, weight, value, time, radius, red, green, blue |
| WEAP (0x54d900) | name, type number, type name, weight, value, enchant capacity, health, speed, reach, chop min, chop max, slash min, slash max, thrust min, thrust max, ignores resistance 0/1 (silver is not written) |
| SPEL (0x4dd580) | name, type number, cost, autocalc 0/1 (no effects) |
| ENCH (0x4e02a0) | type number, cost, charge, autocalc 0/1 (no name, no effects) |
| ALCH (0x4e2eb0) | name, weight, value, autocalc 0/1 (no effects) |
| CREA (0x4bd3b0) | name, type number, type name, level, health, magicka, fatigue, soul, gold, combat, magic, stealth, fight, flee, alarm, hello, attack 1 min, max, attack 2 min, max, attack 3 min, max, strength, intelligence, willpower, agility, speed, endurance, personality, luck |
| NPC_ (0x52ff80) | name, level, health, magicka, fatigue, gold, disposition, reputation, fight, flee, alarm, hello, faction ID, rank, class ID, race ID, autocalc 0/1, the eight attributes in the order above (no skills) |
| FACT (0x4e60e0, row 0x4e62b0) | name, ten rank names |
| RACE, CLAS (0x46c300, one file) | name (FNAM, the display name), description (DESC) |
| BSGN, REGN (0x46c8d0, one file) | BSGN: name, description. REGN: name |
| SKIL (0x4d8280) | the ID column is the skill index; name (its game setting), description, attribute, specialization, four use values |
| MGEF (0x4dad30) | (index) name (its game setting), description, school, base cost, speed, size, size cap |
| CELL, interiors (0x53a9a0) | name in place of the ID, name again, then cell flag 0x04 as 0/1, cell flag 0x02 as 0/1 |
| CELL, exteriors (0x53b2c0) | no ID: grid X, grid Y, name, cell flag 0x04, cell flag 0x40, map colour red, green, blue |

[settled; r52_cs §4.2, r59_text_tables §2]
- RACE and CLAS "name" is FNAM: written through the name slot and read into record +0x30, where both loaders put FNAM
  (0x4d65d0, 0x4d4f4d) [settled; r59_text_tables §2].
- The CELL bits are the DATA flags (cell +0x18, whose bit 0 is the interior test 0x5397a0): 0x04 no resting, 0x02 has
  water, 0x40 has a map colour (the saver writes NAM5 only when it is set, 0x5390d3) [settled; r59_text_tables §2].
- Game settings (0x4fa230) have no tag: `"index"`, `"name"`, then three columns for text, integer and float values, of
  which only the one matching the setting's first letter (s, i, f) is filled: a text as `"text"` and two bare tabs, a
  whole number as a tab, the unquoted number and two tabs, a float as two tabs, the unquoted `%.4f` and a tab; a text
  with no value is three tabs. The index is the setting's place in the table at 0x6a8128 (1,521 entries of 20 bytes; the
  same numbers as `gmst_names.txt`) [corrected; r59_text_tables §2 over r52_cs §4.1 (numbers quoted)].

### 11.4 Reading a table back (every importer but dialogue's)
- A row is read up to CR; a CR with no LF after it stops the import there (earlier rows stand). Trailing CR and LF are
  removed and the row is cut at every tab. Columns past the last known are ignored; a column the row does not reach is
  left alone; one that is there but empty is applied (a text becomes empty, a number 0, a yes/no no) [settled;
  r59_text_tables §3].
- The first column must be the table's tag (quoted or not), the second the ID (outer quotes removed). No tag, a wrong
  tag, no ID, an unknown ID or a record of another type: one line in Warnings.txt and on to the next row. Import changes
  only records that already exist [settled; r59_text_tables §3, r52_cs §4.3].
- Texts: quotes off; `[CRLF]`, `[TAB]` and doubled quotes turned back (0x46b840); a text not starting with a quote is
  taken as it stands. A name over 32 characters is cut to 31 and applied with a warning; a cell name over 64 is cut to 63
  [corrected; r59_text_tables §3 over r52_cs §4.3 (an over-long name refused)].
- Numbers go through C's atoi and atof (what does not start with a number is 0); only what is listed below is range
  checked, and small fields keep the low 8 or 16 bits. A yes/no is no only for exactly `0` and yes for `1`, `t`, `y`,
  `true` or `yes` (case ignored); anything else is no [settled; r59_text_tables §3].
- Every row found marks its record changed, even when nothing differs [settled; r59_text_tables §3].

| Table | Rule |
|---|---|
| Armor, clothing, apparatus, weapons, creatures | the type number must be 0..10, 0..9, 0..3, 0..13, 0..3, else warned and left; then the type name: one the table knows (case ignored) wins over the number; an unknown one is warned about |
| Lights | the three colours are written together when any is there, a missing one as 0; the fourth byte becomes 0 |
| Weapons, containers | the yes/no columns change only their own bits: silver and the rest stay |
| Spells, enchantments, potions, NPCs | auto-calculate goes through the record's own switch; a spell's or enchantment's type number is not checked |
| NPCs | faction, class and race are looked up: an unknown one is warned and left. An empty faction column changes nothing (a faction cannot be cleared); an empty class or race is an unknown one. Setting the faction makes the rank 0 before the rank column is applied |
| Factions | the ten rank names lose their outer quotes only and are not length checked |
| Skills, magic effects | found by index; out of range is warned. The name is not imported (it is a game setting's). Attribute 0..7, specialization 0..2, school 0..5, else warned and left |
| Race, class, birthsign, region | one importer takes all four tags, so either file goes in either menu item; a region has a name only |
| Interior cells | found by name; the second name column renames the cell (0x53a200) and its path grid; refused when another cell has the name |
| Exterior cells | found by grid, which is needed; the map colour only when all three numbers are there |
| Game settings | index 0..1521 (one past the table), then the name must be the table's at that index; when it is not, the name's own place is used, and a name not in the table is warned. The first of the three value columns with something in it is the value: the setting's own letter is not checked |

[settled; r59_text_tables §3]

### 11.5 Dialogue export and import
- The export driver 0x4e90c0 opens the file (mode 1, or 2 for modified-only; buffer 0x2800), reads Morrowind.ini
  `[General] ExportDialogueWithHyperlinks` and, when it is 0, strips the `@topic#` hyperlink marks first through
  0x4f3f90 (the call SavePluginFile also makes). It writes journal topics (type 4) first, then the fixed special-topic
  lists (table 0x6a5a08): voices (Hello, Idle, Intruder, Thief, Hit, Attack, Flee), greetings (0-9) and persuasion (Info
  Refusal, Admire, Intimidate and Taunt success and fail, Service Refusal, Bribe success and fail), then ordinary topics.
  "New" appends to the file rather than replacing it. The banner "Exporting %s" goes to the status line [settled;
  r59_text_tables §4, r41_cs §3].
- The per-topic writer 0x4e84b0 (exportDialogueRecord) first recomputes each response's previous and next ids
  (skipping deleted ones), then writes one row per response, all or only modified ones [settled; r49_cs_compare §4.2,
  r41_cs §3].
- A row: previous ID, ID, next ID, topic type (Topic, Voice, Greeting, Persuasion, Journal; table 0x6a58e8), topic, text
  (empty for none), result script (BNAM, info +0x84; empty for a journal entry), disposition (a journal's index), rank,
  sex, PC rank, speaker, race, class, faction, cell, PC faction, sound file (SNAM, +0xa0; voices), six conditions of four
  columns, and the journal flags. No header row; every field tab-terminated, a row ending in a tab before CR LF
  [corrected; r59_text_tables §4 over r49_cs_compare §4.2 (field 7 the sound file, no sound column after the PC
  faction)].
- Quoting: texts are quoted; the numbers are unquoted and empty when 0; sex is Male or Female, unquoted, empty for
  either (-1); `-NO FACTION-` is unquoted; a condition is unquoted: kind, function or ID, comparison (=, !=, >, >=, <,
  <=), value `%0.2f`; an unused slot is four empty fields. The flags are `Q` and three 0/1 digits for name, finished and
  restart, empty on non-journal rows; r41 reads the quest flags from bits 6 and 8 of the INFO flags [corrected;
  r59_text_tables §4, r41_cs §3 over r49_cs_compare §4.2 (numbers and conditions described as quoted)].
- The condition kind names are the table at 0x6a58fc (blank, Function, Global, Local, Journal, Item, Dead, Not ID ...);
  the 13-case switch at 0x4e8bf8 picks which piece is the id or name per condition type [settled; r49_cs_compare §4.2,
  ida_mwse_cs_names §"Text tables (TODO: the CS's"].
- Import (0x4e9410) [settled; r59_text_tables §4]:
  - A type that is not one of the five, no topic, no ID or no text: warned, next row. So is a topic that exists with
    another type, and a voice, greeting or persuasion topic that does not exist.
  - A response the topic already has gets its text and its result, and nothing else (0x4e9adb to 0x4e9b4f): the sound,
    disposition, conditions and the rest of the row are not read into it. A journal's result is not touched. Its
    previous and next ID are written, and every topic's links are worked out again at the end.
  - A response it does not have is made, with its topic when that is a topic or journal: after the previous ID or before
    the next when either is there, else at an end (Morrowind.ini `MaintainImportedDialogueOrder`); it gets a new ID unless
    `KeepImportedDialogueIDs`. Only then are the other columns read.
  - A text over 512 characters is cut to 512 with a warning. This is the one import that makes records.
- App (as of r59): `editcore/src/texttables.rs` compares each row with the record and queues only differences; what the
  CS would zero, wrap or drop silently is refused and listed; dialogue import makes nothing; an interior cell is not
  renamed.

Sources: [r59_text_tables](archive/r59_text_tables.md), [r52_cs](archive/r52_cs.md), [r49_cs_compare](archive/r49_cs_compare.md), [ida_mwse_cs_names](archive/ida_mwse_cs_names.md), [r41_cs](archive/r41_cs.md)
