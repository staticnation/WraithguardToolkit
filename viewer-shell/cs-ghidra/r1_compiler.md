# R1: the Construction Set script compiler (TES Construction Set.exe, read-only Ghidra)

Confidence tags: [C] confirmed in decompile, [I] inferred. Wraithguard sources at c2df826 were only read.
Companion file: `/tmp/gh/r1_signatures.tsv` (445 rows, opcodes 0x1000-0x11BC; legend at the end of this file).

## Architecture (what the "per-function table" really is)

- The function table at 0x6c1350 (12-byte rows: name, alias, opcode) holds NO argument data. 0x560b80 (FUN_00560b80) is only a name -> opcode lookup: case-insensitive compare against name, then alias, linear over the table (end 0x6c282f). A miss prints "Syntax Error Line %d. Could not find function". [C]
- The keyword table is at 0x6c1038 (66 rows, same layout, opcodes 0x100-0x141); the line tokenizer FUN_00560cb0 (0x560cb0) checks it first, then the function table, then reports "Script command "%s" not found on line %d" (string 0x6c7cf0). [C]
- Arguments are checked BY HAND, per function, in one big statement compiler FUN_00559f30 (0x559f30; a switch grouping 445 opcodes into about 60 handlers) and, for functions inside `if`/`elseif`/`while`/`set` expressions, in the expression compiler FUN_0055fb60 (0x55fb60). [C]
- The bytes at 0x560b98-0x560daf are code, not a table: 0x560b80 (lookup), 0x560c40 (animation-group lookup in the 150-name table at 0x69ab3c: Idle .. InventoryWeaponTwoWide, exact name, case-insensitive), 0x560cb0 (command word -> opcode). [C]
- Compile driver FUN_00559ad0 (0x559ad0): first statement must be `begin` (0x100) else "You need to start scripts with "begin ScriptName"" (0x6c538c); runs 0x559f30 per statement; refuses after any statement that leaves the output above 0x3FFF bytes ("MAX_SCRIPT_SIZE breached", 0x6c52cc); no `end` -> "You need to end a script with end scriptname" (0x6c5264). [C]
- There is NO per-function "needs a reference" flag in the CS. `ref->` is cut from the line by FUN_00560fd0 (0x560fd0) before the statement is compiled, for ANY command: the CS only checks that the text before `->` (a quoted id or a run of letters/digits/./-/_) is "Player" or an object that has a placed reference (FUN_004fda00, "Line %d function reference object "%s" not found", 0x6c7dac). Only the first `->` in a line is cut. If the object is not persistent and not an NPC/creature, a log warning "Object '%s' is not persistent. Its presence is not guaranteed in game." (0x6bd490) is written. The "ref required" flags in Wraithguard's tables (from MWEdit) are therefore stricter than the CS; the CS compiles `GetItemCount "x"` with or without a reference. [C]

## Q1. Argument signatures

Decoded for all 445 functions in `r1_signatures.tsv` (statement form). Basis: handler group inside FUN_00559f30; error strings anchored below (all addresses are string addresses; xref sites are in 0x55a2xx-0x55e1xx).

Handlers (statement form; "word" = next token, see Q5; "line" = source line number):

| Group | Functions | Rule and message |
|---|---|---|
| g0,g3,g10,g16,g20 | all Get*/no-arg commands | no arguments read; trailing words are ignored (no end-of-line check anywhere) |
| g7,g1,g17,g19, plus 0x1030/0x1031/0x1060/0x1061 [I] | Set*/Mod* stats, skills, resists, Fight/Flee/Alarm/Hello, Mod/Hurt health etc., SetScale... | `val`: literal (first char below ':', so digit - . +) via atof, or a LOCAL variable. Else "Only local variables allowed on line %d?" (0x6c7430); missing: "You need to enter a value (float or int)" (0x6c7490). |
| g8 SetPos, SetAngle | axis + `val` | axis word: only its first char is taken and upper-cased, NOT validated here; missing: "You need to enter an axis (X,Y,Z)" (0x6c755c) |
| g9 GetPos/GetAngle/GetStartingPos/GetStartingAngle as statements | axis | first char only, not validated |
| g15 Move, Rotate, MoveWorld, RotateWorld | axis + float | atof only (a variable reads 0, no message); "You need to enter a value (float or int)." |
| g13 Position | 4 floats (x,y,z,zrot) | atof; messages for x/y/z position and z rotation (0x6c774c, 0x6c76e8, 0x6c7684, 0x6c7620) |
| g14 PositionCell | same + cell name | cell name is NOT looked up; "You need to enter a cell id" (0x6c75c0) |
| g11 PlayGroup / g12 LoopGroup | group name, [loop count], [flag] | name must be in the 150-entry table: "Animation group "%s" not found" (0x6c7364); missing: 0x6c73c8; LoopGroup count required: "Animation group loop count not found" (0x6c72fc); flag atoi optional |
| g2,g36 StartCombat, GetLineOfSight/GetLOS, GetDetected, GetTarget; 0x1001 GetDistance | refid | "Player" or an object with a placed reference: "NPC/Creature %s was not found" (0x6c6d44) / "Need an NPC/Creature id" (0x6c6da4) |
| g4 | StartScript, StopScript, ScriptRunning | script id must exist: "Script %s was not found" (0x6c7254) / "Need a script id" (0x6c72ac) |
| g5 Random (statement) | int | atoi; "You need to enter an integer" (0x6c6ce4); 0 passes here (the expression form refuses 0, see below) |
| g6 AddTopic, g23 GetJournalIndex | topic id | exists as a DIAL record: "Dialogue topic %s was not found" (0x6c6c04) / "Function needs to have a dialogue topic ID" (0x6c6c68) |
| g22 Journal, SetJournalIndex | topic + index | index = literal (atoi) or LOCAL variable; "You need to enter a journal index" (0x6c6b24); "Journal needs to have a dialogue jounal ID" (0x6c6b88) |
| g18,g24 PCExpelled, PCRaiseRank, PCLowerRank, PCExpell, PCClearExpelled, GetPCFacRep, GetPCRank, PCJoinFaction | optional faction id | word copied as is; NO existence check, no message |
| g27 SetPCFacRep, ModPCFacRep | float + optional faction | "You need to enter a value (float or int)" |
| g25 AddItem, RemoveItem, Drop | item id + count | id exists (any record, FUN_004fd7a0): "Item %s was not found" (0x6c6a54) / "Item function needs to have an item ID" (0x6c6aac); count atoi, "You need to enter a count" (0x6c69f8). A variable reads as 0 silently. |
| g28 PlaceAtPC, PlaceAtMe | item, count, distance(float), direction | direction atoi must be 0 to 3: "The direction entered is wrong" (0x6c6070); missing: "enter a distance" (0x6c6134) / "enter a direction" (0x6c60d4) |
| g29 HasSoulGem, RemoveSoulGem, DropSoulGem, GetItemCount, GetDeadCount, Equip, RepairedOnMe, HitOnMe, HitAttemptOnMe, HasItemEquipped | one id | exists (any record type); same two item messages |
| g30 AddSoulGem | two ids | both must exist |
| g31 AIActivate | refid + optional reset | actor ("Player" ok); the optional word is only measured, not parsed [I] |
| g32 AIEscort, AIFollow | refid, duration(int), x, y, z, optional reset | messages: duration (0x6c5f98), target x/y/z positions (0x6c774c,0x6c76e8,0x6c7684) |
| g33 AIEscortCell, AIFollowCell | refid, cell id (must exist: "Cell %s was not found", 0x6c6730; "Need a Cell id", 0x6c5f48), duration, x, y, z | |
| g34 AITravel | x y z (+reset) | |
| g35 AIWander | range, duration, time, any number of idle chances (atoi), reset | messages 0x6c5eec (range), 0x6c5f98 (duration), 0x6c5e90 (time) |
| g37 SetFactionReaction, ModFactionReaction, GetFactionReaction | faction, faction, amount | both must exist (0x6c5db8); "Faction reaction needs to have two faction IDs" (0x6c5d38); amount required for all three, atoi: "You need to enter an amount" (0x6c5cd8) |
| g38 Say | sound filename, quoted text | filename NOT looked up; quotes balanced else "Syntax Error Line %d. Miss matched quotes"; text 512 bytes or more: "Your text message on line %d is too big" (0x6c5bac) |
| g39 AddSpell, RemoveSpell, GetSpell, RemoveSpellEffects, GetSpellEffects; 0x11AD ExplodeSpell | spell id | exists as ANY record (type not checked): "Spell %s was not found" (0x6c5adc) / "Spell function needs to have a spell ID" (0x6c5b34) |
| g41 Cast | spell, target | target exists (any record): "Target ID %s was not found" (0x6c5994); "Cast function needs to have a target ID after the spell ID" (0x6c59f0) |
| g40 RemoveEffects | int | "You need to enter the effect integer" (0x6c5a74) |
| g42 ChangeWeather | region, weather(int) | region exists (0x6c58c0 / 0x6c5918); "You need to enter the weather type" (0x6c5858) |
| g43 ModRegion | region + 10 chances | each atoi, a missing one is 0, each clamped to 100; sum must be exactly 100: "The weather chances must total 100" (0x6c57f0) |
| g44 CenterOnExterior/COE | cell x, cell y (int) | 0x6c6f40 / 0x6c6ed8 |
| g26 CenterOnCell/COC, GetPCCell, ShowMap | cell name | NOT looked up; "You need to enter a cell id" |
| g45 PlaySoundVP, PlaySound3DVP, PlayLoopSound3DVP | sound, volume 0..1, pitch | sound exists (0x6c7190); volume: 0x6c7134 missing, "Your volume must be between 0.0 and 1.0" (0x6c706c); pitch required, any value (0x6c70d8) |
| g46 PlaySound3D, PlayLoopSound3D, StopSound, GetSoundPlaying; 0x1002 PlaySound | sound | exists; "Well what sound do you want me to play" (0x6c71e8) |
| 0x1003 StreamMusic | quoted file | quotes must balance; no lookup |
| g47 FadeIn, FadeOut | float | greater than 0 and at most 10: 0x6c5720; missing: 0x6c5784 |
| g51 FadeTo | alpha int, time float | alpha 0..100: 0x6c5634 (missing 0x6c56a8); time rule as above |
| g48 Lock | int | "You need to enter a lock level integer" (0x6c556c) |
| g49 GetEffect | name | statement form: exact sEffect... name; no match = silently emits nothing; "You need to enter a Magic Effect name" (0x6c6e6c) |
| g50 GetRace | race id | exists (0x6c54a0 / 0x6c54f8) |
| g52 PlayBink | file + flag(int) | "Well what bink do you want me to play" (0x6c5434); "You need to enter a flag for interupt" (0x6c53c8) |
| g53 SetLevel, GetArmorType | int | 0x6c6ce4 / expression form see below |
| g54 Face | x, y floats | "You need to enter target x/y position" (0x6c7004, 0x6c6f9c) |
| g55 PlaceItem; g56 PlaceItemCell | item [cell] X Y Z zrot | item and cell must exist; every coordinate and the rotation = literal or LOCAL variable ("Only local variables allowed"); messages X/Y/Z coordinate (0x6c6994,0x6c6930,0x6c68cc), Z rotation (0x6c6868) |
| g57 AddToLevCreature, RemoveFromLevCreature | levc id, creature/NPC/levc id, PC level | first must be a LEVC record: "Object %s on line %d must be a LeveledCreature" (0x6c65e8) / "LeveledCreature %s was not found" (0x6c6650); second must be CREA, NPC_ or LEVC: 0x6c6458; level atof: "You need to enter a PC level" (0x6c63f8) |
| g58 AddToLevItem, RemoveFromLevItem | levi id, object id, PC level | first must be LEVI (0x6c62bc, 0x6c6320); second refused if it is DOOR, ENCH, CREA, LEVC, ACTI, SPEL, BODY, STAT, CONT or NPC_: "Object %s on line %d is invalid type" (0x6c6194); everything else, including a LEVI itself, passes |
| g59 SetDelete | 0 or 1 | else "You need to enter a 1 or 0" (0x6c55d8); a variable is refused here |
| g60 GetSquareRoot | val | literal or LOCAL variable |
| g21 Choice | rest of the line | text and quoted buttons copied as is |
| 0x1000 MessageBox | quoted text, %-variables, buttons | quotes must balance (0x6c79a8); more than 9 `%` -> "Max variables of 10" (0x6c781c); 10 or more quote pairs after the text -> "Max buttons of 10" (0x6c7858); each %-variable is resolved by 0x560650 with errors on: it must exist |
| g9/expr | see "Expression-only rules" | |

Expression-only rules (inside `if`, `elseif`, `while`, `set x to ...`), FUN_0055fb60. The statement table above does NOT apply there:
- 0x100A-0x100F (GetPos, GetAngle, GetStartingPos, GetStartingAngle): the next one or two characters after the name are skipped, then ONE letter must be X, Y or Z (any case): else "You need to enter an axis (X,Y,Z)". Only that single letter is consumed, so `GetPos Zoo` reads axis Z. [C]
- 0x1021 Random: needs an integer within two characters of the name and it must be non-zero: else "You need to enter the max integer" (0x6c7aa8). [C]
- 0x1198 GetArmorType: needs an integer else "You need to enter the armor part" (0x6c7a44). [C]
- 0x1138 GetEffect: the text after the name is matched as a prefix of an effect GMST name; a number has no entry. [C]
- All other functions: the argument is just the next term, resolved by the order in Q4 (existence in ANY class suffices; no record-kind check). IDs are tagged by class: 'm' script, 'c' cell, 'o' object, 'r' reference (only for 0x1001, 0x10F3, 0x10FC, 0x114E, 0x1150), 't' faction, 'a' race, 'd' topic, 'b' sound. [C]

Confidence: all rows [C] except the four functions marked "inferred" in the TSV (0x1030, 0x1031, 0x1060, 0x1061: they sit outside the case lists and follow the same Set/Mod pattern), and the AI "reset" word handling.

## Q2. Keywords below 0x1000

Table at 0x6c1038 (name, alias, opcode) [C]. Handlers are the lower cases of FUN_00559f30.

| Opcode | Word | Rule |
|---|---|---|
| 0x100 | Begin | takes one word, copied into the script name used in messages; NOT compared to the record id |
| 0x101 | End | emits 2 bytes; the driver stops after it |
| 0x102 / 0x103 / 0x104 | Short, Long, Float | take a word; add it to the local lists; nothing emitted; no duplicate or keyword check; the names go in a 0x1000-byte block ("MAX_VAR_NAMES_SIZE too small") |
| 0x105 | Set | `set <var> to <expr>`: variable resolved by 0x560650 with errors on; the next word must merely START with "to" (first two letters t, o: `top` passes); then a balanced-parentheses check, InfixToPostfix and 0x55fb60; errors "Syntax Error in line %d missing "to"" (0x6c77b0), "InfixToPostfix Error" (0x6c77e8) |
| 0x106 / 0x108 / 0x10A | If, ElseIf, While | balanced parentheses ("Miss mached parenthesis" 0x6c7960), expression compiled; nesting 10 and mismatch messages as in q4_q5 |
| 0x107 / 0x109 / 0x10B | Else, EndIf, EndWhile | no arguments |
| 0x10C | -> | the ref prefix described above |
| 0x10D | Show | variable word via 0x560650; global or local |
| 0x10E-0x129, 0x12B-0x141 | ShowVars, Toggle*, Return (0x124), ... | emitted with no argument checks |
| 0x126 | MenuTest | one word, copied |
| 0x12A | BetaComment | no checks |

## Q3. A variable where the CS wants a literal

Two cases, and neither says "literal required".
1. Literal-or-local slots (the `val` groups): first character below ':' is read as a number; otherwise the word must compile to exactly one LOCAL variable (types short/long/float, found by 0x55fb60). A global, a function, an id, a variable of another script: "Script %s Only local variables allowed on line %d?" (0x6c7430). If the word is not found anywhere the message is the Could-not-find one and nothing more. Slots: Set*/Mod* value (g1,g7,g17,g19), SetPos/SetAngle value, Journal and SetJournalIndex index, PlaceItem and PlaceItemCell coordinates and rotation, GetSquareRoot. [C]
2. Pure number slots (atof or atoi directly on the word): a variable name SILENTLY reads as 0, no message. Covers Position, PositionCell, Move/Rotate/MoveWorld/RotateWorld value, AddItem/RemoveItem/Drop count, PlaceAtPC/PlaceAtMe count, distance, direction, Random (statement), SetLevel, GetArmorType, Lock, RemoveEffects, ChangeWeather type, ModRegion chances, CenterOnExterior, PlaySound*VP volume and pitch, AIEscort/AIFollow/AITravel/AIWander values, Face, AddToLev* level, PlayGroup/LoopGroup counts, PlayBink flag, SetFactionReaction amount, SetPCFacRep/ModPCFacRep. Where a range rule exists, the silent 0 can trip it: FadeIn/FadeOut (0 is refused: "greater than 0"), FadeTo time, ModRegion (sum is not 100), SetDelete (refused: "1 or 0"), PlaceAtPC/PlaceAtMe direction (0 passes). [C]; the "variable reads as 0" conclusion is [I] from atof/atoi semantics.

## Q4. Id resolution order for a bare word

Statement form (`PlaySound "Drink"`, `AddItem x 1`): the word goes straight to the one lookup that function wants (sound, item, topic...). Variables are NOT consulted. [C]

Expression form (anything inside `if`, `elseif`, `while`, the right side of `set`, `GetSoundPlaying "Drink"` in a condition), FUN_0055fb60. Each word (quoted or not; quotes are stripped first) is tried in this order [C]:
1. `name.` prefix: "Player", then an object with a placed reference (0x4fda00), then a script id (0x500060); else "Object/Script ID (%s) not found". The word after the dot is then looked up in that object's or script's locals only.
2. Variable, FUN_00560650: (a) the current script's locals being compiled, short then long then float; (b) the already-known locals of the current script, short, long, float; (c) a GLOBAL variable record (0x500310); (d) ANY other non-deleted script that declares a local with that name (FUN_00568610 loops over every script record and asks FUN_00568500): returned as type 'V' and compiled as a variable reference. Yes: the CS does search the locals of every script, after the globals. In case (d) no index is set, so the emitted reference is meaningless [I on effect, C on search].
3. Function name or alias (0x560b80).
4. Script id (tag 'm'), then cell (0x5008e0, 'c'), then any object record (0x4fd7a0, 'o' or 'r'), faction ('t'), race ('a'), dialogue topic ('d'), sound ('b').
5. Else "Syntax Error Line %d. Could not find variable or function "%s."" (0x6c79e8).

So `if GetSoundPlaying "Drink"` compiles the second word as a variable, never as the sound, whenever the current script, a global, or ANY script in the plugin or its masters has a local named drink. A local also hides function names such as a local `random`. Case is ignored. Wraithguard's cs_local_shadows (check.rs:156) covers only the current script's locals and skips MessageBox, Say, Choice (correct: those take quoted text); it should also cover globals and every other script's locals, and apply to unquoted words in conditions and set expressions, not only quoted ones. The same order means an id shared by a script/cell/object and a sound resolves as the earlier class (no sound check at all in expressions).

## Q5. Commas

- Line reader FUN_00560e40 (0x560e40): a comma is an ordinary character kept in the line. Leading characters of a line that are not letter, digit or quote (comma, '(', '-', '.') are dropped. `;` starts a comment to end of line. A line of 512 or more characters: "Line %d too long in script" (0x6c7d80). Trailing blanks trimmed. [C]
- Word tokenizer FUN_00561150 + FUN_00561180 (0x561150, 0x561180): before each word it skips any mix of spaces, tabs and commas. A word consists of letters, digits, `.`, `-`, `_`; any other character (a comma included) ends it; a word starting with a quote runs to the closing quote and then may be followed by `.name`. So between arguments a comma is whitespace, any number of them, and `Position 1,2,3,4`, `AddItem "gold_001",100` and `AddItem "gold_001" , , 100` are identical. [C]
- Where a misplaced comma silently changes the meaning [C for the rule, I for the examples]:
  - Inside a number: `PlaySoundVP "s", 0,5, 1` reads volume 0, pitch 5; `AddItem "x", 1,000` adds 1. `Move X, 1,5` moves 1 (the 5 is never read). Nothing checks the end of the line, so extra words are ignored in every statement.
  - Next to an optional trailing argument (PlayGroup flag, AIEscort reset, PCRaiseRank faction): an accidental comma or extra word becomes that argument.
  - A comma attached to a name is not part of the name: `GetPlayerViewSwitch,` can never be typed, because the CS's own table spells the name `GetPlayerViewSwitch,` (row at opcode 0x10E4, in the CS table at 0x6c1350 and, per the task notes, Morrowind.exe's); the lookup compares the whole word, so it is "not found". Wraithguard already knows this (compiler.rs:298).
  - In conditions and set expressions commas are NOT whitespace: the text after the first word is passed raw to InfixToPostfix (0x486b60) and 0x55fb60, which never treat a comma specially; an unknown character is copied into the compiled expression. The CS gives no message for it. What the game does with the byte is not shown by the CS code [I]. Recommend a warning "comma in an expression".
- Only the first `->` in a line is split off, and quoted ids before it are allowed.

## Wraithguard recommendations, ranked

1. check.rs cs_local_shadows: extend to globals and other scripts' locals (Q4 steps 2c, 2d), to unquoted words and to every condition and set expression, and note functions are shadowed too.
2. Add a Script Edit warning for the literal slots in Q3 case 2: a local or global variable where the CS reads 0 silently, and an error for case 1: a global (or non-local) where only literals/locals are allowed ("Only local variables allowed on line N").
3. Raise the missing existence checks as warnings when the data is loaded: topic, script, sound, item, spell, faction, region, race, cell ids in statement form; levc/levi kind rules for AddToLev*; Add/RemoveFromLevItem refused types.
4. Warn on stray words and commas inside numbers (Q5), and on an expression comma.
5. Script size: refuse or warn at 16384 bytes of compiled output (q4_q5).
6. cs_axis: only one letter is read; `GetPos Zoo` is axis Z (check.rs:138 treats the whole word).
7. AIEscort/AIFollow/AITravel/AIWander/AIActivate trailing flag: the CS only measures the word [I]; do not treat the value as meaningful.

## Legend for `r1_signatures.tsv`

Columns: opcode, name, alias (CS table), statement_args, ref_prefix (always "any": no function check), basis (handler group gN in FUN_00559f30 at 0x559f30, "if" = reached by the range tests ahead of the switch, "inferred", "plain" = falls to the generic emit).
Tokens (statement form, in order): `-` none; `val` number literal (first char below ':') or LOCAL variable; `float`, `int` number read by atof/atoi (names read as 0); `int?` `flag?` optional; `int*` any number of; `axis` first letter only; `refid` "Player" or an object with a placed reference; `id:item|spell|object|script|sound|topic|faction|region|race|cell|levc|levi` must exist in the loaded data (for `object` and `item` any record kind passes unless a kind is shown); `id:faction?` optional and unchecked; `cellname`, `filename` free text, not looked up; `qstr` quoted text; `restofline` the whole remainder; `animgroup` one of the 150 animation group names; `effectname` an sEffect GMST name; `dir0-3` integer 0..3; `float0-1`, `float(0,10]`, `int0-100` range-checked; `0/1` SetDelete; `int*10(sum=100)` ModRegion chances.

## Wraithguard compared (2026-12-01)

Statement-form id slots in `r1_signatures.tsv` against `editcore/src/mwscript/` (the compiler, a port of MWEdit's, and the checker in `check.rs`). Method: every slot was compiled in a probe with an id that exists in the right kind, an id nothing defines, and an id of another kind (a throwaway test, not kept), at the default message level.

Result: Wraithguard's compiler already ERRORS on an id that does not exist, for every slot the CS looks up. No slot is left that the CS checks for existence and Wraithguard lets through, so no new existence warning was added. (At the "weak" message level the compiler reports the same as a warning.) What differs is the kind each side wants.

| CS slot (statement form) | CS check and message | Wraithguard | Status |
|---|---|---|---|
| topic: AddTopic | DIAL record: "Dialogue topic %s was not found" | error "The object ID '%s' is not valid!" / "not a Topic type" | same |
| topic: Journal, SetJournalIndex, GetJournalIndex | DIAL record (any dialogue type) | error unless the DIAL is a Journal type | Wraithguard stricter, kept |
| script: StartScript, StopScript, ScriptRunning | SCPT: "Script %s was not found" | error, SCPT | same |
| sound: PlaySound, PlaySound3D, PlayLoopSound3D, the VP forms, StopSound, GetSoundPlaying | SOUN: 0x6c7190 | error, SOUN | same |
| item (any record): AddItem, Drop, PlaceAtPC, PlaceAtMe, PlaceItem, PlaceItemCell | any record: "Item %s was not found" | error when no record; any kind passes | same |
| item (any record): RemoveItem, GetItemCount, Equip, HasItemEquipped, RepairedOnMe, HitOnMe, HitAttemptOnMe | any record | error unless the record is carryable | Wraithguard stricter, kept |
| HasSoulGem, RemoveSoulGem, DropSoulGem, GetDeadCount | any record | error unless a creature (GetDeadCount: NPC or creature) | Wraithguard stricter, kept (the argument is an actor in the game) |
| AddSoulGem | two ids, any record | first must be a `misc_soulgem_` MISC, second a creature | Wraithguard stricter, kept |
| spell: AddSpell, RemoveSpell, GetSpell, RemoveSpellEffects, GetSpellEffects, ExplodeSpell, Cast (first) | any record: "Spell %s was not found" | error unless a SPEL | Wraithguard stricter, kept |
| Cast target | any record: "Target ID %s was not found" | error unless NPC or creature | Wraithguard stricter, kept |
| faction: SetFactionReaction, ModFactionReaction, GetFactionReaction | both must exist | error unless a FACT | same |
| amount: GetFactionReaction (third word; Set/ModFactionReaction already take it) | required for all three ("You need to enter an amount"). Bytes read in `r7.md`: statement form is u16 opcode, u8 len + faction1, u8 len + faction2, i16 amount (the game's reader takes all three for all three opcodes, Get ignores the value); expression form (`if`, `set`) has no amount | done 2026-12-01: accepted as an optional third word (number; a variable is warned of "does not accept variable input"). Statement form: always writes the i16 (the given number, else 0; a variable writes 0); without it, a warning "the Construction Set refuses this: it wants an amount. Wraithguard writes 0 so the game reads the script right". Expression form: read and dropped, nothing written (the warning stays, without the 0 sentence) | covered (statement-form bytes differ from MWEdit's, by `r7.md`; the faction operand encoding, u8 length without NUL, was already the same) |
| stray words after a statement's arguments (`AddItem gold_001 10 20`) | the end of a line is never checked: extra words are ignored | the compiler ERRORS ("Syntax Error: Expected 'end' but found 'Number' (20)", or "Unknown object ID" for a word); tested, no code needed | Wraithguard stricter, kept; no warning added |
| faction, optional: PCExpelled, PCRaiseRank, PCLowerRank, PCExpell, PCClearExpelled, PCJoinFaction, GetPCRank, GetPCFacRep, SetPCFacRep, ModPCFacRep | NO check, word copied as is | error when an id is given that no record has; the faction-typed ones (GetPCRank, GetPCFacRep, SetPCFacRep, ModPCFacRep) also error on a record that is not a FACT | CS does not check; Wraithguard errors, kept |
| region: ChangeWeather, ModRegion | REGN: 0x6c58c0 | error, REGN | same |
| race: GetRace | RACE: 0x6c54a0 | error, RACE | same |
| cell: AIEscortCell, AIFollowCell, PlaceItemCell | CELL must exist: "Cell %s was not found" | error, CELL | same |
| cellname: CenterOnCell, PositionCell | NOT looked up | error when no cell has the name | CS does not check; Wraithguard errors, kept |
| cellname: GetPCCell, ShowMap | NOT looked up | no check (the argument takes any text) | same |
| Say file | NOT looked up | the file must be a quoted string (an unquoted word is "does not accept a symbol"); the file is not looked up | CS does not check; Wraithguard errors, kept |
| PlayBink, StreamMusic file | NOT looked up | PlayBink needs a quoted file; StreamMusic any | CS does not check; kept |
| levc: AddToLevCreature, RemoveFromLevCreature, first | must be a LEVC: "Object %s on line %d must be a LeveledCreature" / "LeveledCreature %s was not found" | error unless a LEVC; the checker also names the CS's message | same |
| AddToLevCreature, RemoveFromLevCreature, second | CREA, NPC_ or LEVC | error unless CREA or NPC_ (a LEVC inside a LEVC is refused) | Wraithguard stricter, kept |
| levi: AddToLevItem, RemoveFromLevItem, first | must be a LEVI | error unless a LEVI | same |
| AddToLevItem, second | any record except DOOR, ENCH, CREA, LEVC, ACTI, SPEL, BODY, STAT, CONT, NPC_: "Object %s on line %d is invalid type" | compiler passes any record that exists; the checker warns by kind ("the Construction Set refuses this: Object %s is invalid type") when the id's kind is known | the one kind rule the CS has and the compiler lacks: covered by the Script Edit warning (`cs_levlist`) |
| RemoveFromLevItem, second | the same refused list | error unless carryable (stricter); the checker also warns by kind | covered |
| `ref->` Set/Mod stat functions (0x1024-0x10C8, ModCurrentHealth; `r10.md` 5) | no check at compile time; at run time a base that is not NPC_ or CREA leaves the function a silent no-op | no check; Script Edit warns "the game does nothing here: <ref> is not an NPC or creature" when the id's record kind is known and is not NPC_, CREA or LEVC (`cs_actor_only`) | covered by the Script Edit warning |
| `ref.var`, set or read (`r10.md` 5) | bind time: an error when the base has no script; run time: a set on a ref with no script block is skipped | the compiler's own rules; Script Edit warns "the game skips this: <ref> has no script" when the id is a script-capable record kind whose script field is empty (`cs_remote_var`, `check_script_refs`) | covered by the Script Edit warning |
| a function after `Choice` on its line (`r10.md` 4) | the rest of the line is the button list (quoted labels, numbers); other words are dropped | the compiler passes it; Script Edit warns "the game takes the rest of a Choice line as its buttons: <function> is not run" (`cs_choice`; scripts only, no check runs on dialogue result text) | covered by the Script Edit warning |

Left as they are, and not warnings:
- **Placed reference** (done 2026-12-01): the CS wants the refid argument of StartCombat, GetDistance, AIActivate, AIEscort..., and the id before `->`, to be "Player" or an object with a placed reference ("NPC/Creature %s was not found", "Line %d function reference object "%s" not found"). Wraithguard's compiler checks only that a record of the right kind exists, so Script Edit now warns ("the Construction Set refuses this: <id> has no reference placed in the world"), asking the Use Report's index (`Session::placed_in_plugins`) and counting the patch's new references; an id no record has, or one the index cannot answer for on a big load order, is not judged. The compiler's output is untouched.
- **GetFactionReaction amount** (done 2026-12-01, bytes per `r7.md`, see the table): the statement form writes the i16 amount (0 when the script gives none) and warns when it is missing; the expression form writes none.
- Weak and strong message levels change only whether the compiler's id errors are warnings; the table is for the default level.

What changed in code: only the wording of the leveled-list warnings in `check.rs` (`cs_levlist`) now follows "the Construction Set refuses this: <its message>" where the CS's text is known (invalid type; must be a LeveledCreature). Compiler output is untouched.
