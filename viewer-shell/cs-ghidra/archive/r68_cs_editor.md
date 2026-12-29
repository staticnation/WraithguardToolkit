# r68: what sets ZNAM, a new NPC's defaults, disposition and reputation, inventory drops (CS, read 2026-12-28)

H = read in the code, M = inferred from it. Read only: nothing in the Ghidra project was changed.

Program: the project now lists it as `/CS-Ghidra/TES Construction Set.exe`; the old path `/TES Construction Set.exe` does
not resolve. Checked first: the script function table is at 0x6c1350 (445 entries, 0x1000 `MessageBox` to 0x11BC).

## 1. Who sets a reference's disabled flag (0x800, ZNAM)

- 0x547bb0 is reached only through the stub 0x40204f, which has three callers [H]. A scan of the code and
  data found no other call, jump or pointer to either address.

| Call | In | What it does |
|---|---|---|
| 0x537030 | reference loader 0x5369f0, case ZNAM | sets the flag: the only call that does |
| 0x536476 | cell loader 0x535fc0 | clears it before a later plugin's subrecords are applied |
| 0x537b56 | reference reload 0x537820 | clears it; nothing calls or points to this function |

- No caller is in a dialog. The reference dialog 0x41ef80 never calls it; its flag call is the Blocked one (0x2000) [H].
- No other OR of 0x800 in the CS's own code touches a record's flags: 0x4a8a82 is an AI service bit, 0x4db554 an effect
  flag [H]. A copied reference (0x465da0) is built new, without the flag [M].
- So the CS keeps a ZNAM it loads and writes it back, but no dialog adds or removes one [H].
- Wraithguard: `editcore/src/verify.rs:386-401`, `editcore/src/places.rs:50-52`, `ui/src/17_cell.js:353-359` and the
  `#p_startdis` tooltip in `ui/src/02_body.html` say this already. Matches.

## 2. A new NPC's defaults

The dialog's init (0x423060, message 0x110) makes a blank NPC (0x52c3c0 over the actor's 0x4b3ee0), fills in the combos'
first rows, auto-calculates, then shows it (0x530a20). OK reads it back (0x531100).

| Field | Value | Evidence |
|---|---|---|
| Persistent ("Corpses Persist" 0x693) | **off** | flags start 0 (0x547280), the constructor adds only bit 3; the box shows bit 10; OK stores the box [H] |
| Blocked, Essential, Respawn, Female | off | same [H] |
| `FLAG` | 0x18: 0x8 (0x4b3ee0) and auto-calculate 0x10 | Auto Calc All is checked for a new NPC; OK stores it [H] |
| Blood type | 0 | first row chosen [H] |
| Level, disposition | 1, 50 | 0x52c3c0 [H] |
| Reputation, rank, gold | 0 | no faction [H] |
| Race, class | the first row of each combo | [H]; the template sorts both, so the first by name [M] |
| Faction | none (the blank row) | [H]; it sorts first [M] |
| Head, hair | a random one of the race's playable parts for the sex, when none is set | 0x530e43-0x530e88, 0x530eab-0x530ef0 [H] |
| Hello, Fight, Flee, Alarm | 30, 30, 30, 0 | 0x52c3c0; the writer 0x52cb20 gives the order [H] |
| Services | none | [H] |
| AI packages | one Wander: distance 512, duration 5, hour 0, idles 60, 20, 10, 0, 0, 0, 0, 0 | 0x4aec60, written as `AI_W` by 0x4ae5d0 [H]; the reset byte is left unset there [H] |
| Attributes, skills, health, magicka, fatigue, spells | auto-calculated for level 1 | 0x52eab0 [H] |

- Saved while auto-calculated, `NPDT` is the 12-byte form [H, 0x52cb20].
- Nothing forces an NPC persistent. The 0x400 setter 0x547910 is called by the record dialogs, the copies, the record loader,
  the built-in objects (0x507d00) and the Object Window; no other OR of 0x400 touches a record's flags [H].
- Wraithguard: `editcore/src/edit.rs:521` (`insert`) takes `blank.rs:20`'s zeros: level 0, disposition 0, not auto-calculated,
  AI all 0, no package, no race or class. Persistent off matches.

## 3. Controls 0x3ed and 0x3ee

- **0x3ed is disposition, 0x3ee is reputation** [H], three ways: the template (dialog 148) labels them "Disp:" and "Rep:";
  they fill from and store to +0xc0 and +0xc1, which the disposition and reputation getters (0x533a60, 0x533aa0) return; and
  Auto Calc All greys out 0x3ee and computes +0xc1 from the settings at 0x42e and 0x42f, never touching 0x3ed.
- Three clamp helpers: 0x46b180 reads and clamps a control; 0x46d580 hooks an edit box with a range (0x3ed 0..100, 0x3ee
  0..255); 0x48b610 clamps a number. OK uses the last, with 0..255 for 0x3ed and for the rank's row, so only the edit
  box's hook holds disposition to 100 [H].
- Wraithguard: `ui/src/50_wg_editor_record.js:388` matches.

## 4. What an inventory list takes (message 0x407)

- The dialogs: NPC 0x423060, Creature 0x425560, Container 0x41afd0 (by a jump table). Each needs the pointer over list
  0x3fa and walks the dragged selection [H].
- All three add through the same function (vtable +0x148, 0x4b4210, then 0x4b6f50) with a count of 1 [H]. The filter is there.

| Dragged type | Container | NPC | Creature |
|---|---|---|---|
| ACTI, BODY, CONT, CREA, DOOR, ENCH, LEVC, NPC_, STAT | refused, silently | refused | refused |
| SPEL | refused | added to its spells, unless Auto Calc All is on | added to its spells |
| any other | added | added | added |

- "Any other" on the Object Window's tabs is ALCH, APPA, ARMO, BOOK, CLOT, INGR, LIGH, LOCK, MISC, PROB, REPA, WEAP and
  LEVI [H for the refusals, M for this list]. A light that cannot be carried is not refused [H].
- An item already in the list gets one more instead of a second row; a restocking (negative) count goes one further down [H].
- `Gold_005`, `_010`, `_025` and `_100` become `Gold_001` times the value (0x4b8d40) [H].
- A spell drop works from either tab, Items or Spells, and one already there is not added twice (0x4e4110) [H].
- The Object Window posts the drop to windows titled Leveled, Container, NPC, Race, Creature, AI or Birth [H, 0x451320]. The
  Race dialog 0x429670 takes SPEL only, on list 0x5cd [H].
- Wraithguard: `ui/src/50_wg_editor_record.js:772` has the right item kinds; a drop always adds a row (`:824`), and no
  NPC, creature or race spell list takes a drop.

## Left open

- The seed of the random head and hair (0x4029b9); whether opening the dialog changes a loaded disposition over 100.

## Proposed names (not applied; `names.tsv` unchanged)

| Address | Now | Proposed |
|---|---|---|
| 0x547910 | setNeedsSave | SetPersistentFlag (0x400) |
| 0x547880 | setPersistent | SetBlockedFlag (0x2000) |
| 0x547bb0 | setFlag_bit11 | SetReferenceDisabledFlag |
| 0x4b6f50 | addItemWithoutData | Inventory_AddItem |
| 0x4b8d40 | getGoldItem | ConvertGoldToGold001 |
| 0x4aec60 | createDefaultAIPackage | AddDefaultWanderPackage |
| 0x41afd0 | DialogProc_7 | DlgProc_ObjectAndContainer |
| 0x47fe00 | DialogProc_13 | DlgProc_Birthsign |

## Recommended changes, ranked

1. New NPC defaults: `editcore/src/edit.rs:521-541`, from the table in 2. Not in `blank.rs`, whose zeros a test pins.
2. A second drop of an item adds to its count: `ui/src/50_wg_editor_record.js:823-825` (`dropOnList`), inventories only.
3. Spell drops on NPC, creature and race spell lists: `ui/src/50_wg_editor_record.js:765-775` (`dropList`); an
   auto-calculated NPC refuses.
4. Dropped gold becomes `Gold_001` times its value: same place as 2.
5. Comments only: cite r68 1 in `verify.rs:386`, `places.rs:50` and `17_cell.js:353`, and r68 2 in `places.rs:65`.
