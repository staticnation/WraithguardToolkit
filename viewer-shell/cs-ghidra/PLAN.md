# Where Ghidra checks Wraithguard next

A plan, not a finding: nothing here has been read in Ghidra yet. Written 2026-12-07 from `TODO.md`, `DECISIONS.md`,
the notes in this folder (q1..q7, r1..r10) and a grep of the code for claims that it copies the Construction Set (CS)
or the game. How a research pass reaches Ghidra: `METHOD.md`. Addresses below are the ones the notes already give; "new"
means no note has an address for it yet. Effort: small is one function and an hour, medium a few functions, large a
subsystem that needs tracing across many.

The grep was by phrase ("Construction Set", "the CS", "the game", "Morrowind.exe", "vanilla", "the engine"), so it
finds claims worded that way. A claim the code makes without those words is not listed.

## 1. TODO items Ghidra can answer or settle (ranked by value)

Ranked by how much code or doc rests on the answer. Rows 1-4 settle a DECISIONS.md entry or a stated gap.

1. **Phase 2b: a partial record from a later plugin** (TODO, The Editor; DECISIONS "Phase 2b").
   - Ask: when the CS or the game loads a second REFR for the same FRMR, does it replace the whole reference or only the
     subrecords present? What does a scale of 1 (absent XSCL) do?
   - Anchors: `archive/r4.md` and `archive/r5.md` (FUN_005369f0 is the CS's reference loader; FUN_00538f00 the cell writer); Morrowind.exe
     has no address yet (new: its cell's reference loader).
   - Changes: `editcore/src/build.rs` near line 613 (`moved_cell`, the "last version wins" merge); the TODO's open
     question about a field C leaves out. Closes the item without loading `WG_Move_B/C.esp`, or tells what to load.
   - Effort: medium.
2. **The AI's left-over rules** (TODO, Scripts in the scene, AI `77_wg_ai.js`).
   - Ask, one each: the default disposition of an NPC record with none; Chameleon and invisibility in the greeting
     and fight tests; crime, werewolf and the guard's reaction; the keep-room radius (collision or a constant);
     the over-encumbered stop; flying speed; the race-weight divisor.
   - Anchors: `archive/r8.md` (greeting, flee, fight, wander functions), `archive/r9.md` 1 (walk speed FUN_00527050, 0x5270b0,
     0x527130; the divisor FUN_00745900, medium-low confidence). New: the crime and werewolf functions.
   - Changes: `ui/src/77_wg_ai.js` (pace, Hello filter), `ui/src/79_wg_actorinfo.js`.
   - Effort: medium for the divisor and disposition, large for crime.
3. **Race-weight divisor in the NPC walk** (inside row 2, called out because it is the one low-confidence number).
   Check FUN_00745900's two floats at race+0xd0 against Morrowind.esm's RACE data (height and weight pairs).
   Changes: `77_wg_ai.js` pace. Effort: small.
4. **MWScript: spell effects and combat in the scene** (TODO, "MWScript not run").
   - `archive/r10.md` 2 and 3 already answer GetEffect, GetSpellEffects, hit, block, damage and fatigue. What stays open is
     small: which stat is +0x2f4 (Sanctuary) and +0x344 (Blind), which `archive/r10.md` marks medium, and the spell-casting
     fatigue terms (fFatigueSpellBase 0x40f, "not traced").
   - Anchors: FUN_00555290, FUN_005557f0, FUN_00556f40, FUN_00529d10.
   - Changes: `ui/src/73_wg_scripts.js` line ~939 (the swing). Mostly code now, not research. Effort: small.
5. **Compiler checks still missing** (TODO, MWScript compiler).
   - Ask: what the CS's compiler and the game do with a companion's `Set`/`Mod` without `mycompanion.`; `RemoteLocalVar`
     in a targeted script; a region name given to `PositionCell` (`archive/r1_compiler.md` row g14 says the cell is not looked
     up; check the region case).
   - Anchors: FUN_00559f30 (per-function checks), the table at 0x6c1350, the game's at 0x7a9540, jump table 0x50d648;
     strings "You need to enter a cell id" (0x6c75c0). New: strings for "mycompanion" and remote variables.
   - Changes: `editcore/src/mwscript/check.rs` (a new check beside the `Choice` and `ref.var` ones). Effort: medium.
6. **"Mark the scripts a patch recompiled; never recompile one it did not change"** (TODO, MWScript compiler).
   - Ask: does the CS recompile a script on load, on save, or only when its source is edited; does it keep the stored
     compiled bytes (SCDT) of an unedited one; are the SCHD numbers rewritten?
   - Anchors: `archive/q1_save.md` (SCPT written in the save order); FUN_00501f10 (save driver, "not traced"); the "Script %s"
     strings. Changes: `editcore/src/build.rs` and `editcore/src/scripts.rs`. Effort: medium.
7. **Icons through the data-files lookup** (TODO, CSSE "icon overrides").
   - Ask: in what order does the game look for `icons\...` (loose files, then archives, then the base); does the CS use
     the same? Anchors: new (search "icons\\" and "Textures\\" prefixes in both programs). Changes: the Editor's icon
     loader, a new layer for a replacement folder (no seam today). Effort: small.
8. **Merge Lands: what the game does at a border and with a partial LAND** (TODO, Merge Lands seams;
   DECISIONS, Merge Lands).
   - Ask: does Morrowind.exe replace a LAND record whole or per subrecord (VHGT, VNML, VCLR, VTEX, WNAM); does it join
     the edge vertices of two cells or draw each as stored (so a gap above 24 is only ever shown, never mended)?
   - Anchors: new (strings "VHGT", "VNML", "VTEX", "WNAM"; the CS's LAND load). Changes: `landcore/src/pipeline.rs`
     (lines ~723 "As the game loads it", ~780, ~817). Effort: large.
9. **A filled bone on the creature's window length** (TODO, Creature animation).
   - Ask: for a bone the `.kf` leaves out, does the game keep the base pose, loop the base key or hold the first? What
     window does a text-key group give a controller?
   - Anchors: `archive/r6.md` 3 (FUN_004c30f0 text keys, table 0x78a970; FUN_0046bd50 root translation, "Bip01", "Root Bone", "MRT"
     track; FUN_0046bb50 the Lower/Upper/Special split). Changes: `viewcore` anim fill, `ui/src/78_wg_animblend.js`.
     Effort: medium.
10. **Meshes at NIF 4.0.0.0 and the two-root guess repair** (TODO, Meshes).
    - Already answered for the game: `archive/r6.md` 1 (3.3.0.4 through 4.0.0.2 all load; header check FUN_006c3790) and 2
      (only root 0 is used; FUN_006c3be0). Not asked: does the game read a 4.0.0.0 file's blocks differently from
      4.0.0.2 (the 3.3.0.7 and 3.3.0.10 switches)? That decides whether the 40 corpus files load as the check says.
    - Changes: Check meshes (`gardenfell` NIF reader). Effort: small.
11. **First person: encumbrance from what the body wears** (After 5.0).
    - Ask: how the game sums a body's burden and its capacity (the encumbrance object at actor+0x2cc, fEncumbranceStrMult).
      Anchors: `archive/r9.md` 1. Changes: `ui/src/71_wg_walk.js`. Effort: small.
12. **Verify's game settings** (TODO, The Editor): timing only, see section 3.
13. **ZNAM: who sets a reference's flag 0x800** (added 2026-12-20; `archive/r41_cs.md` 2, correction). Two checks:
    - Ask: does anything in the CS call 0x547bb0 (`setFlag_bit11`, MWSE IDA) other than the loader 0x5369f0, and is
      any caller reached from a dialog (the reference dialog `ReferenceData::DialogProc` 0x41ef80 first)? None means
      the CS cannot set `ZNAM` and the plugins that carry one got it another way.
    - Ask: does Morrowind.exe's reference loader 0x4de380 (case `ZNAM`, 0x4eee10) run for plugins as well as saves,
      or only on a save's path? If only for saves, a plugin's `ZNAM` is not read by the game and the Preview's
      "Hide ZNAM references" (on by default) should be off by default.
    - Anchors: `archive/r41_cs.md` 2, MWSE's IDA database (0x547bb0 `setFlag_bit11`, enum value 0x800 `RecordFlags_Disabled`; not yet in `archive/r47_mwse_ida.md`), `archive/r13.md` (the readers clear
      the flag first). Changes: `ui/src/17_cell.js` `hideStartsDisabled`, `ui/src/02_body.html` `#p_startdis`'s
      default, `editcore/src/verify.rs` `save_flag`'s wording. Effort: small.
    - Answered (2026-12-28): the CS check by `archive/r68_cs_editor.md` (0x547bb0's three callers are none of them in a
      dialog; only the loader's ZNAM case 0x5369f0 sets it), the game check by `archive/r65_leveled_spawns.md` 7 (it reads
      a plugin's ZNAM). Both match what the code already assumes, so the three places keep their behavior and defaults;
      their comments cite r68.

## 2. Code that copies the CS or the game with no note behind it

Each line: the claim, where it lives, the question, effort. Claims a note does back (the save order, Fix invalid points,
the load-time repairs, constant effects, the clipboard keys, the script checks, the path grid keys, the Hello pick,
head tracking) are left out.

**Verify checks**
- Class, race, birthsign and skill record checks (`verify.rs` ~640-700: the same attribute or skill twice, a playable
  class with no description, a race height not above 0 or weight below 0, weather chances not 100). These come from
  OpenMW-CS (`verify.rs` line 5), not the CS. Ask: does the CS or the game refuse, repair or ignore each? Anchors: the
  class, race and region dialogs' OK handlers (`archive/q2_q7_limits.md` lists FUN_0041afd0 and siblings). Medium.
- Leveled lists: "the list is empty", "an entry with no id" (`verify.rs` 317). Ask: what the game does with an empty
  list and an unknown id (skips, or errors in the log). Small.
- Journal: "index twice", "more than one quest name", "stage has no text" (`verify.rs` 408). Ask: how the game picks
  among duplicate indexes. Anchors: `archive/q1_save.md` (journal topics first, type byte 4). Small.
- Dialogue chain: "names a response the topic does not have: the game reads it last" (`verify.rs` 399;
  `dialogue.rs` ~68-117). Anchors: `archive/q1_save.md` (PNAM/NNAM, FUN_004ee6c0). Ask: where the game puts an orphan, and
  whether the CS rewrites PNAM and NNAM from list order. Medium.
- Enchantment capacity: "its enchantment costs N; the item carries points x fEnchantmentMult" (`verify.rs` 779).
  Ask: does the CS or the game check or clamp it at all. Small.
- Required ids ("Globals every game needs", `verify.rs` 152) and `required_ids`: from OpenMW-CS. Ask: which ids
  Morrowind.exe fetches by name at startup and fails without. Medium.
- Weather chances "add up to 100" in a Region (`verify.rs`), against the CS's script rule (`check.rs` 129): does the
  region dialog or the game normalize? Small.
- Voice file `.wav` found as `.mp3` (`verify.rs` 450). Ask: the game's lookup order for a voice file. Small.
- Land borders and `border_gaps` (`verify.rs` 1345): see row 8 above.

**Save layout and records**
- Header flags and the master order ("the game's base file goes in, as the CS always puts it", `build.rs` 1035):
  `archive/q1_save.md` covers the writer; the master list and size fields are not named. Small.
- Script source CRLF (`edit.rs` 63): a note (`q3_q6`) mentions CRLF; confirm that it is the writer and not a loader.
  Small.
- The longest id: 32 bytes (`edit.rs` 37) against the CS's 31-character dialogs (`q2_q7`). Small.
- Scale 0.5 to 2.0 (`places.rs` 60): no note has the CS's scale limit (only `archive/q1_save.md` 56 on XSCL). Ask which dialog
  or drag clamps it. Small.
- Cell name 63 characters (`places.rs` 66) and persistent NPC/CREA placement (`places.rs` 63): not in a note.
  Small.
- Default land height -2048 and "what the CS makes on the first brush stroke" (`places.rs` 247; `50_wg_editor_cells.js`
  146). `archive/r2_load_prefs.md` has the number only in a different context. Ask: the first land stroke's VHGT offset and
  texture index. Small.
- Armor weight class, "the game's rule" (`53_wg_record_forms.js` 193; `columns.rs` 399, 470): Light and Medium by
  fLightMaxMod and fMedMaxMod. No note. Anchors: the GMST names; the armor dialog. Small.
- Record forms' layout, field order and flag names (`53_wg_record_forms.js` header "as the CS lays it out"): `q2_q7`
  has limits and column titles only, not the dialog layout. Large; do by type in order of use (NPC, creature, weapon,
  armor, spell).
- The Quick-Menu and Object Window "D" mark for deleted, and columns for types not in `archive/q2_q7_limits.md` Q7. Small.

**Preview: AI, physics, animation, walking**
- Physics: "the surfaces are the game's", land quads "cut from (x+1, y) to (x, y+1) as the game cuts it"
  (`physcore/src/lib.rs` 8, 424); 70 units to the meter. Ask: the diagonal Morrowind.exe uses to triangulate a land
  cell, and whether the CS's render differs. Anchors: new (LAND mesh builder). Medium.
- The first-person body's jump, swim, levitate and strafe terms come from OpenMW (`71_wg_walk.js` header). `archive/r9.md` 1 has
  walk, run, sneak and swim; jump (fJumpAcrobaticsBase, fJumpAcroMultiplier), levitate and the 3/4 strafe are not
  checked in the game. Small to medium.
- Sky, weather ramp and sun arc "as the game does", with "Hardcoded in the game" numbers (`25_sky.js` 8, 205, 212,
  296, 319): the -0.268 tilt, star timing, night crossfade. Anchors: strings for "[Weather" ini keys. Medium.
- Water and underwater fog blend "the game's" (`25_sky.js` 514, 565, 582; `26_water.js`). Medium.
- Creature walk velocity: decided (`DECISIONS.md`); no further question.
- Footstep sound ids and the boots weight classes (`71_wg_walk.js` 313). Ask: the sound id the game picks per boot
  weight and surface. Small.
- Alpha, texture-set and glow handling written as "vanilla" in `viewcore/src/preview.rs` (309-412): these state what
  vanilla meshes contain (a count of 447 shapes), which is a corpus fact, not a game behavior; leave it.

**Land and path grid tools**
- Path grid mode's keys and mouse: backed (`archive/q7_pathgrid_keys.md`, `archive/r3.md`). Not backed: the "drop to ground" in
  `50_wg_editor_move.js` 736 and "snap on puts x, y and z" (`51_wg_editor_ui.js` 956). Anchors: Preferences flag bits in
  `archive/r2_load_prefs.md` 5 (bit 0x1 snap to grid); FUN_0045a3f0. Small.
- Land Mult for the landscape edit multiplier (`67_wg_land.js` 964): `archive/r2_load_prefs.md` has the dialog but not the
  brush's falloff, strength or the vertex-color and texture strokes. Anchors: new (the land brush window procedure).
  Large.
- "Where a point's height under the land is read" is backed (Fix invalid points), but the path grid's edge limits
  (the 2000 point warning and 8192 cap are backed; the edge count limit is not). Small.

**Dialogue filters**
- The rehearsal of the dialogue window (`52_wg_dialogue_views.js` 8-22): "the first whose conditions all hold is said";
  speaker filters, cell, sex, race, faction, rank, level, disposition. Backed for the Hello voice (`archive/r9.md` 2) and the
  condition names (`q3_q6`), not for the order the game tries a topic's responses or which filter fails first,
  or the six condition slots. Anchors: `q3_q6` (table 0x6a5a38; Matching IDs 0x6bde50, FUN_00503e70); new: the game's
  response picker. Medium.
- A response holds six conditions (`edit.rs` 334): `archive/q1_save.md` 92 lists SCVR filters; the count is not stated. Small.
- Topic hyperlinks ("words the game hyperlinks", `52_wg_dialogue_views.js` 9): which words, in what order, with what
  case rule. New. Medium.
- Choice in a dialogue result and the speaker's variables: backed (`archive/r10.md` 4, 5).

## 3. What Ghidra cannot help with

Set aside; each is about code or services outside the two programs.

- OpenMW's behavior: OpenMW Lua modules and type tables, each OpenMW release (`API_REVISION`), the OpenMW Lua round
  trip, the Lua scripts that fail (fresh-loot, MRF and the rest), OpenMW's `.kf` and 4.0.0.0 handling, the animation
  comparison with OpenMW, G7's Blender exporter comparison.
- MWSE: `tes3` coverage and events, the MWSE API surface tool.
- Robin's crates, Greatness7's tes3 offers and patches, the `gardenfell-g7` fixtures, the tes3 fork's four fixes, the
  string audit rebase.
- CI and release: the MOMW Tools Pack, the AppImage catalog PR, the Tauri pins, signing and WebView2, `cargo deny`.
- Performance: Merge Lands speed and memory, opening a big install (read, parse, merge loop), the weak GPU passes,
  Verify's game settings timing, MGE XE ideas (VRAM streaming, atlases).
- Interface and platform work: orbit navigation, translations, Android and iOS, the installer, lint on the scan cache,
  glam, the innerHTML lint and the Lua worker's memory limit.
- Verification that only a run settles: Phase 2b's load of `WG_Move_B/C.esp` in the CS itself (Ghidra can narrow it,
  row 1, not replace it).

## 4. Suggested order: batches for research agents

Each batch is 3-6 questions that touch one part of the binary, so an agent's anchors overlap. A batch's output is one
note, `rNN.md`, in the format `METHOD.md` asks for. Run the first batch alone if the HTTP server is slow; batches
touch different areas and can run side by side.

1. **Load and cell/reference/land records** (CS cell and LAND loaders, FUN_005369f0, FUN_00538f00, Morrowind.exe cell
   load). Rows 1, 8; section 2 scale range, cell name length, default land height, the land triangle diagonal.
   Highest value: it settles Phase 2b and the Merge Lands questions that decide the largest TODO sections.
2. **Compiler and scripts** (FUN_00559f30, table 0x6c1350, 0x7a9540, 0x50d648). Rows 5, 6; the six condition slots;
   the CRLF source question; the remaining compiler strings. Anchors from `archive/r1_compiler.md` and `archive/r7.md` overlap fully.
3. **NPC and actor behavior in Morrowind.exe** (`r8`/`r9` functions, 0x527050-0x527130, FUN_00745900, 0x55aaf0).
   Rows 2, 3, 4, 11; jump, levitate, strafe and footstep ids (section 2, Preview). One agent reading the actor's stat
   object once saves repeated tracing.
4. **Dialogue and journal** (FUN_004ee6c0, FUN_004f2ba0, FUN_00503e70, table 0x6a5a38, the game's response picker).
   Section 2: dialogue chain, the order a response is tried, hyperlinked words, journal duplicates, orphan handling.
5. **Record dialogs and Verify's OpenMW-CS-derived checks** (FUN_0041afd0, FUN_00423060 and siblings; `q2_q7` anchors).
   Section 2: class, race, birthsign, leveled list, enchantment capacity, the armor weight class, required ids, the
   layout of the NPC, weapon, armor and spell forms. The largest batch; split it by record type if one agent runs long.
6. **NIF, animation, assets** (FUN_006c3790, FUN_004c30f0, FUN_0046bd50, FUN_0046bb50). Rows 9, 10, 7; the voice file
   lookup; the icon lookup. Anchors overlap with `archive/r6.md`.
7. **Render and weather** (the game's sky, water and fog code). Section 2: the sun arc, star timing, night crossfade,
   water and underwater blend. Lowest value and the hardest to anchor (values come from ini strings, not text keys);
   run last, or only if a mismatch is seen on screen first.

Top five by value: batches 1, 2, 3, 4 and 5, in that order. Batch 1 is first because two DECISIONS entries and the
Merge Lands notes rest on it; batch 2 because every script check is a user-visible warning; batch 3 because the
AI's gap list is long and its numbers are the least certain; batch 4 because the dialogue rehearsal states a rule
no note backs; batch 5 because Verify's OpenMW-CS-derived checks may warn on what the CS and the game accept.
