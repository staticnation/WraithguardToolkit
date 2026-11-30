# Q3 + Q6: dialogue conditions, Matching IDs, INFO text length, CS load rules

Sources: TES Construction Set.exe (CS) and Morrowind.exe in Ghidra, read only. Wraithguard at c2df826.

## Q3. Dialogue conditions

### Condition function names (CS table at 0x6a5a38)
- It is a table of 74 name pointers (the 75th dword is not a pointer), so function codes run 0..73. Index equals the two-digit decimal SCVR function code.
- Order: 00 Reaction Low, 01 Reaction High, 02 Rank Requirement, 03 Reputation, 04 Health Percent, 05 PC Reputation, 06 PC Level, 07 PC Health Percent, 08 PC Magicka, 09 PC Fatigue, 10 PC Strength, 11 PC Block, 12 PC Armorer, 13 PC Medium Armor, 14 PC Heavy Armor, 15 PC Blunt Weapon, 16 PC Long Blade, 17 PC Axe, 18 PC Spear, 19 PC Athletics, 20 PC Enchant, 21 Destruction, 22 Alteration, 23 Illusion, 24 Conjuration, 25 Mysticism, 26 Restoration, 27 Alchemy, 28 Unarmored, 29 Security, 30 Sneak, 31 Acrobatics, 32 PC Light Aarmor (the CS spells it "Aarmor"), 33 Short Blade, 34 Marksman, 35 Mercantile, 36 Speechcraft, 37 Hand To Hand, 38 PC Sex, 39 PC Expelled, 40 PC Common Disease, 41 PC Blight Disease, 42 PC Clothing Modifier, 43 PC Crime Level, 44 Same Sex, 45 Same Race, 46 Same Faction, 47 Faction Rank Difference, 48 Detected, 49 Alarmed, 50 Choice, 51 PC Intelligence, 52 Willpower, 53 Agility, 54 Speed, 55 Endurance, 56 Personality, 57 Luck, 58 PC Corprus, 59 Weather, 60 PC Vampire, 61 Level, 62 Attacked, 63 Talked To PC, 64 PC Health, 65 Creature Target, 66 Friend Hit, 67 Fight, 68 Hello, 69 Alarm, 70 Flee, 71 Should Attack, 72 Werewolf, 73 PC Werewolf Kills.
- The CS loader (FUN_004eeee0, SCVR case) reads the function number from chars 2-3 of the SCVR as two decimal digits. If it is negative or above 0x49 (73), it resets it to 0 (Reaction Low). So only codes 00-73 survive a CS load.
- Comparison operators (strings at 0x6a6104-0x6a6118): `=`, `!=`, `>`, `>=`, `<`, `<=`, which are SCVR chars '0'..'5'. The loader stores char[4]-'0'.
- Condition types (SCVR char 1; digit, or letter minus 0x37 when >= 'A'): 1 Function, 2 Global, 3 Local, 4 Journal, 5 Item, 6 Dead, 7 Not ID, 8 Not Faction, 9 Not Class, 10 (A) Not Race, 11 (B) Not Cell, 12 (C) Not Local.
- The saver (FUN_004ee6c0) writes `%d%d%02d%d` for functions (slot, type, function, comparison). For the other types it writes slot, type, a letter, 'X' and the comparison. The letters are J, I, D, X, F, C, R, L, and the global/local letter is stored with the condition. INTV (int) is written for functions and for non-'f' variables; FLTV (float) is written when the variable letter is 'f'.
- Maximum conditions: 6. The saver loops while slot < 6 over 16-byte records, and the loader indexes slots with the first SCVR digit. Slot index is the SCVR's first char.
- A condition whose referenced object is not found has its type cleared to 0 (None) on load, with a warning. This applies to global, local, journal, item, dead, Not ID, Not Faction and similar.

### Wraithguard
- `viewer-shell/ui/src/56_wg_workflow.js:163-168,175`: the UI limits to 6 (`rows.length>=6`), and `C.comparisons`, `C.types` and `C.functions` come from `editcore/data/fields.json` `filter_choices`, served by `fields::filter_choices` (editcore/src/fields.rs:75). The codec constants are in `gardenfell-tes3/.../consts.rs:594-690`.
- Types (13) and comparisons (6) match the CS exactly. The first 74 functions match the CS order and codes exactly.
- The dropdown has 87 functions. The extra 13 (NotClass, DeadType, NotFaction, ItemType, JournalType, NotCell, NotRace, NotIdType, Global, PcGold, CompareGlobal, CompareLocal, VariableCompare) are codes found in files. They are not in the CS list, and the CS resets them to function 0 (Reaction Low) on load.
- Recommendation: offer only the first 74 in the "Function" dropdown (slice `functions` to `..74` in `fields::filter_choices`, or in the UI `sel(C.functions...)`). Keep the extras decodable. Also make the backend `editSet` for `filters` reject more than 6 rows. The UI-only cap is the sole guard.

### "Matching IDs" (string 0x6bde50, xref FUN_00503e70 at 0x505f69)
- FUN_00503e70 is the CS's ConstructObject, run for every record loaded from a plugin. It looks up the new record's id (case-insensitive) in the global object table (FUN_0049a390).
- If an existing record has the same id and a different type tag, the check proceeds. AMMO and WEAP are treated as the same type. If the existing one is not exempt (FUN_00507990) and the "silent" flag at +0xb0c8 is not set, it shows the message listing both ids and types.
- Same-type duplicates are not warned about; that is a normal override or merge.
- Then it shows a rename dialog (dialog 0xae, 31-character limit, `DAT_00692c58 = 0x1f`) and loops until the new id is unused. It renames the record being loaded, not the existing one. If the user cancels it reports "You didn't rename the object %s".
- It is a load-time cross-type id collision, not a rename-time check.
- Wraithguard matches the rule for creating or renaming ids. `edit.rs:451-478` (`new_id`) enforces MAX_ID 31 and refuses an id used by any other object type, and `verify.rs:662,913` plus `uses.rs:550` report twins as "Matching IDs". `rename.rs` only does word replacement in script text (`replace_id`) and has no id check. `50_wg_editor_uses.js:41-44` shows the twin warning in the Use Report. **Matches.**
- Possible refinement: AMMO is WEAP in Wraithguard already. Check that `object_tags()` (verify.rs:28) covers exactly the CS's global id table. It lists ITEM_TAGS (including LEVI), ACTI, CONT, DOOR, STAT, BODY, CREA, NPC_, LEVC. I did not decompile which tags the CS's table holds.

### INFO response text past 512 characters
- CS load (FUN_004eeee0, case NAME 0x454d414e): allocates len+1, reads the whole NAME, and keeps it all. If len > 0x200 it only warns "Infostring is too long. Should be less than 512 characters.." (string 0x6a747c). It does **not** cut the text.
- The CS saver (FUN_004ee6c0) writes the full text without a terminator and trims trailing space, CR and LF (FUN_004ee670 and FUN_004ee640).
- Truncation happens only in the dialogue editor and text import: strings at 0x6a6b60 (xref FUN_004e9410, import) and 0x6a6de8 and 0x6a6d6c (FUN_004eaea0, field edit): "Characters beyond the 512th will be truncated" and beyond the 64th for the other field.
- Morrowind.exe: the response text is read lazily. FUN_004b1b80 seeks to the INFO record using the stored file offset (param_1+0x24) and reads the NAME sub-record with `operator_new(size+1)`, so the full length is read with no 512 cap there. Its main INFO load loop (around 0x4af490) has no NAME case and only reads DATA, DELE, sound and conditions. Whether the dialogue window clips long text on display was not checked.
- **Wraithguard is wrong here**: `verify.rs:404-408` says "the Construction Set keeps the first 512 when it loads the plugin". The CS keeps all of it on load and warns. Recommendation: change the message to "over 512 characters: the Construction Set warns (Infostring is too long) and cuts it if you edit or import it; the game reads all of it". Keep it a warning.

## Q6. CS load messages

### "Enchanting '%s' effect %i has invalid forced Self range" (0x6a5700, FUN_004df710)
- Post-load fix for each ENCH. For each of the 8 effect slots (not -1), when the cast type (byte at +0x2c) is 3 (Constant Effect), the effect's range is set to Self (0) silently.
- Then it looks up a per-effect flag word in a table at 0x673a60 (137 entries, indexed by effect id). If flag 0x40 is missing it prints the message and removes the effect (id = -1).
- Effects lacking flag 0x40, hence not allowed in Constant Effect: 12 Lock, 13 Open, 44 Charm, 49-56 Calm/Frenzy/Demoralize/Rally (Humanoid and Creature), 58 Soul Trap, 85-89 Absorb Attribute/Health/Magicka/Fatigue/Skill, 101 Turn Undead, 118 Command Creature, 119 Command Humanoid, 126 Extra Spell (21 ids).
- Same pass for all cast types: flag 8 (no magnitude; ids 0, 2, 39, 45, 46, 58, 60-63, 69-73, 102-116, 120-134, 136) forces min and max magnitude to 1; flag 4 (no duration: 12, 13, 57, 60-63, 69-73, 133) forces duration to 1. The full lists were computed from the table.
- For type 3 it also clears the auto-calc flag and zeroes two 16-bit fields next to the type byte (probably cost and charge).
- Wraithguard: `verify.rs:417-428` only checks max < min. `verify.rs:552-557` only checks cost > charge for non-constant. **Add**: in `record_checks`, for `Enchanting` with `data.enchant_type == "ConstantEffect"`, warn for each effect whose id is in {12,13,44,49,50,51,52,53,54,55,56,58,85,86,87,88,89,101,118,119,126}: "effect N (name) cannot be Constant Effect: the Construction Set removes it on load". Also warn when a ConstantEffect effect's range is not Self ("the CS forces Self"). Optionally warn for no-magnitude and no-duration effects whose magnitude or duration is not 1.

### "Enchanting '%s' has invalid cast type for object '%s'" (0x6a4720)
- Rule in FUN_004df830 (called from FUN_0054c680 and the ARMO, CLOT and BOOK loaders: xrefs 0x4c2d35, 0x4c6782, 0x4c8665 and 0x54c722). On failure the object's enchantment link is cleared.
- Armor and Clothing: cast type must be Cast When Used (2) or Constant Effect (3). Cast Once (0) and Cast On Strike (1) are invalid.
- Book: only Cast Once (0), and only when the book's field at +0x60 is non-zero (almost certainly the scroll flag).
- Weapon: Cast Once (0) is invalid. Cast On Strike (1) is always valid. Types 2 and 3 are valid only if the weapon type is 10 or less (melee, bow, crossbow). Thrown (11), Arrow (12) and Bolt (13) accept only Cast On Strike.
- Wraithguard: `verify.rs:926` only does `enchant_capacity`. **Add** a check in the enchantment-vs-item pass (where `record.enchanting` is resolved to an ENCH via `find("ENCH", ...)`, `verify.rs:697`) using the table above.

### Type ranges
- Weapon (loader FUN_0054c800, WPDT case): type > 13 is forced to 0 ShortBladeOneHand, with the message "Weapon \"%s\" type is wrong. It is being forced to a ShortBladeOneHand."
- The other type messages are text-import validators, not load-time: Invalid weapon type (0-13), Armor (0-10), Clothing (0-9), Creature (0-3), Apparatus (0-3). They match Wraithguard's enum modules in `consts.rs:418-485`, which already match these maximums.
- Recommendation: if the codec keeps an out-of-range weapon type, warn "weapon type N: the CS forces it to ShortBladeOneHand". I did not check how Wraithguard decodes an out-of-range value.
- "Script is not allowed on Ammo" (FUN_0054c680 test: `'\n' < weapon type`, so type >= 11). Thrown weapons (11) count as ammo as well as Arrow and Bolt. Wraithguard (`verify.rs:~385`) tests only "Arrow" | "Bolt". **Fix**: add "MarksmanThrown" to that list.

### "Race \"%s\" already has a default body part" (0x6a5034, FUN_004d4d60, called from FUN_00507870)
- After load, FUN_00507870 iterates all records. It takes BODY records that are not deleted, whose id does not contain ".1st", and whose part-type byte (+0x53 of BYDT, 0 = Skin) is 0.
- For each, it finds the race named by the part and slots it by (sex = flags & 1, vampire flag, bodypart id 0-14). If the slot is already filled, and the part is not Head (0) or Hair (1), it prints "already has a default body part for the %s, %s (%s) ... The first part was ... the new part is ...". The new part replaces the old one.
- Wraithguard: `verify.rs:~485` checks only that a Skin part has a race. **Add** to the BODY pass in `Editor::verify_with`: group the live (winning, non-deleted) Skin BODY records with a non-empty race whose id does not contain ".1st", by (race lower, female, vampire, part). Skip Head and Hair. Warn on each group with more than one record, naming the first and the last (the last wins). This needs a cross-record scan, so it cannot live in `record_checks` alone.

### "This npc \"%s\" has already been used" (0x6bf010, FUN_00531e80)
- FUN_00531e80 builds a cell reference to an NPC. The message text says "Only the first reference will be used", and the function then returns null, so the second reference is dropped. What FUN_0053d410 tests is NOT verified (my reading: the NPC already has a placed reference). Treat the exact trigger as unconfirmed.
- Likely trigger: the same NPC id placed twice. Wraithguard has no check. **Add** to the cell-level verify (`places.rs` or the verify pass over cells): warn when an NPC id is placed more than once (case-insensitive id, across cells in the load order after override resolution). I did not read the cell-level code to find the exact place.

### "Trap spell '%s' is invalid trap" (0x6bf49c and 0x6bf4f0, FUN_005369f0, TNAM case)
- The id is resolved to a spell (FUN_004fd7a0). FUN_004dbd70 then walks the first 8 effect slots. It is valid if there is at least one effect and every present effect has range Touch (1) and its flag word at 0x673a60 does not have bit 0x20000.
- Bit 0x20000 is set only for 85-89, the Absorb effects. A spell with no effects, with any non-Touch effect, or with an Absorb effect is invalid. The trap is cleared and the message appears (variant with cell grid coordinates for exterior cells).
- If the spell id is not found, the trap is cleared with no message.
- Wraithguard: reference `trap` is decoded (`reference.rs:44`) but not verified. **Add**: for each cell reference with `trap` set, resolve the spell and warn if it is missing, has no effects, has a non-Touch effect, or has an Absorb effect (85-89).

### "Invalid trapped soul cleared for soul gem" (0x6bf614 and 0x6bf668, FUN_005369f0, XSOL case)
- The XSOL id is resolved (FUN_004fd7a0). The soul is accepted only if the object passes FUN_00549a80 being false and has a non-zero value at +0xC8 (soul value in the CS creature layout). Otherwise the soul is cleared.
- FUN_00549a80 returns true for the instanced types CNTC, NPCC and CRCC, and for CONT, NPC_ and CREA depending on a bit (bit 3 of the field at +0x4c); it returns false for others. I could not determine what that bit means from decompilation alone. In practice the rule is: the soul must be a Creature with a non-zero soul value; NPCs and containers are rejected.
- Wraithguard: `reference.rs:45` decodes `soul`, with no verify check. **Add**: for a cell reference with `soul` set, warn if the id is not a Creature record or the creature's soul value is 0 ("cleared on load").

### "Text in book '%s' contains invalid characters" (0x6a4b70, FUN_004c78c0)
- This is in the book text export (FUN_004c78c0 writes the tab-separated export), not in load. It converts CR LF to `[CRLF]` and tab to `[TAB]`, then checks every character with FUN_0046cf50 / FUN_0046cf10.
- A character is valid if it is alphanumeric (C `isalnum`), or if it is neither a control character (below 0x20, as a signed char so bytes 0x80-0xFF also count), nor DEL (0x7f). Practically: control characters other than CR, LF and tab, DEL, and possibly high-bit bytes. High bytes depend on how `isalnum` handles negative chars in the C locale, which I did not verify.
- The same function also warns for text over 29000 characters, for empty text ("Book '%s' is empty.") and for improperly formatted markup.
- Wraithguard: `verify.rs:400-408` has the 29000 check. **Add** (low priority, export-only): warn on control characters other than CR/LF/tab (0x00-0x1F, 0x7F) in `text`. I would not warn on high-bit bytes without testing.

## Ranked changes
1. `verify.rs` DialogueInfo message: the CS does not cut at 512 on load, it warns; the game reads it all. Fix the wording (Q3).
2. `verify.rs`: enchantment cast type vs item type (armor/clothing 2-3, book Cast Once on a scroll, weapon rules, ranged only On Strike).
3. `verify.rs`: Constant Effect with the 21 disallowed effects (CS removes them on load), and non-Self range.
4. `verify.rs`: ammo script check should include MarksmanThrown.
5. `fields.rs`/`56_wg_workflow.js`: offer only functions 00-73 in the condition editor, and enforce the 6-condition cap in the backend.
6. Cell checks: trap spell validity (Touch-only, no Absorb, at least one effect), trapped soul must be a creature with a soul value, NPC placed twice.
7. BODY skin duplicates per race, sex, vampire and part (not Head or Hair; ids with ".1st" ignored).
8. Weapon type above 13 warning (CS forces it to 0); book control-character warning (export-only).
Matches already: condition types, comparisons and the first 74 functions; max 6; Matching IDs (creation guard and verify twin warning).
