# R57: names for what was still unnamed in the game and the Construction Set

Static asked for the missing names on 2026-12-22. Written into `/CS-Ghidra/Morrowind.Original.exe` and
`/CS-Ghidra/TES Construction Set.exe` only, both saved. The change tokens of the two `/MW` programs did not move.
Only names were written: no types, prototypes, functions or comments. Every name was read back after the writes.
Facts only; no code is quoted.

`r57_names.tsv` has 2,352 of the 2,945 names (program, address, kind, old, new, confidence, evidence). The other 593 are
the game's runtime exit stubs, described below. The rows are not appended to `names.tsv`.

## Counts (recounted after the writes)

| | Before | After |
|---|---|---|
| Game: functions still `FUN_`, `thunk_FUN_` or `sub_` | 1,754 | 1,045 (1,029 without the thunks) |
| ... below 0x660000, `GUESS_` names included | 413 | 17 (13 of them now `GUESS_`) |
| Game: `DAT_` globals with a reference | 1,154 | 710 |
| CS: functions still `FUN_` or `thunk_FUN_` | 1,902 | 555 (505 without the thunks) |
| CS: `DAT_` globals with a reference | 1,072 | 563 |

`GUESS_` names from this pass: 13 game functions, 18 CS functions, 2 CS globals. All others are marked high.

## How the CS's 1,190 function names were reached

| How | Count | Read one by one? |
|---|---|---|
| Runtime stubs that register or run an exit callback (`crt_atexit_sub_`, `crt_exit_sub_`) | 337 | no, by byte pattern |
| Small bodies whose bytes say all they do (`StubNoOp`, `constantZero`, `getField10`, `deleting_dtor`, `NiPointer_dtor` + address) | 276 | no, by byte pattern |
| NetImmerse and TES3 classes from vtables: the class from the RTTI object that slot 1 returns, the slot's name from the game's vtable of that class, destructors and constructors from the vtable they set | 239 | no, by rule |
| Matched to a named game function by its bytes, or by size and place beside a match | 196 | the weaker matches only |
| Read in the decompiler, with callers or strings where they helped | 142 | yes |

So almost nine in ten came from a rule or a match, not from reading.

**The vtable rule.** 112 tables in the CS and 111 in the game return a class RTTI in slot 1. Where both programs already
had a name for the same slot, 2,241 agreed; most of the rest differ in spelling or run past the end of a table. A function
goes to the topmost class that has it in that slot.

**The byte match.** Same length, at least 86% of the bytes equal, the best candidate at least 5 points ahead; what
differs is addresses. Lower scores were kept only with a second sign: the body agrees, or the function stands at the same
place beside a match. The score of each is in the evidence column. A name taken this way is only as good as the game's
name.

**Check of a random 20** (exit stubs left out), against the bytes and the decompiled body: 19 held. The other,
0x5a6a40 `GUESS_NiDX8SourceCubeMapData_dtor`, is a destructor of a class with a resource at 0x68, but the bytes do not
say which class; it stays a `GUESS_`. The 20: 0x443320, 0x4bb0d0, 0x4f6ec0, 0x4fe1e0, 0x501260, 0x527dd0, 0x528210,
0x54e610, 0x56b9a0, 0x59e1b0, 0x5a6a40, 0x5bdba0, 0x5bea30, 0x5bfce0, 0x5c62f0, 0x5c9cc0, 0x5cef00, 0x5d0cf0, 0x60c420,
0x60f0c0. The larger bodies (0x59e1b0, 0x4bb0d0) were checked at their start only.

## The game's 710 function names

- 593 runtime exit stubs, `crt_ios_base_Init_dtor_<object>` and `crt_Winit_dtor_<object>`: each loads a static object and
  jumps to an imported destructor. The program already named 42 of them so. Most of the "410 below 0x660000" were these.
- 84 read one by one, 25 by byte pattern, 8 matched to named CS functions (the segment and triangle distance code).
- `ui_clickBarter_body` and its six siblings: Ghidra split the body off each service button. 0x5beffa was our
  `GUESS_ShowServiceRefusal`, which described only its first part; it also opens the barter menu.

## Globals

- CS, 754: 344 IDA labels (below), 94 vtables by RTTI, 127 one-time guards (`sg_init_guard_`, IDA's style), 126 fields or
  elements of a named table or structure, 63 read from their use.
- Game, 291: 133 guards, 141 fields or elements, 17 read from their use.
- 0x7de6d0, 0x7de6d4 (the most-used in the game) are the y and z of `data_zeroVec3`; the CS's 0x6d7198 and 0x6d719c the
  same of `vec3_zero`.
- 0x7c6181 stays unnamed: it is not a variable. It is the second byte of the empty string, which inlined string copies
  touch. The same goes for the other references one to eight bytes into a string (0x7b467d, 0x788758, 0x7b1774, 0x7ce6fc).

### The IDA labels (r49, r52)

The addresses were checked from use on about ten variables before the bulk write (settings read from the registry, the
marker objects, WinMain's windows), and by the bytes for every RTTI object and TES3 vtable.
- Of the 137 `sg_RTTI_` labels, 100 are right. **10 name the wrong class** and got the class the RTTI constructor is given:
  0x6d722c NiSkinPartition, 0x6d72a0 NiCamera, 0x6d7394 NiParticlesData, 0x6d73ac NiParticles, 0x6d746c NiPalette,
  0x6d7650 NiPointLight, 0x6d770c NiShadeProperty, 0x6d7838 NiTriShapeData, 0x6d7930 NiTriStripsData, 0x6d84a0 NiPosData.
  **27 are not RTTI**: only the runtime's init and exit stubs use them, for its stream objects; not carried.
- Ours kept: `DataHandlerGlobal` (IDA tes3_dataHandler), `RenderSceneVtable` (IDA vtbl_NetImmerseInstance).
- Not carried: import slots, IDA's argument-type names, string labels, and a few names that say nothing (`other`, `value`).

## Mislabels in the programs (renamed 2026-12-22)

`r58_open.md` 22 confirmed them and Static approved the new names. They are in the two `/CS-Ghidra` programs only; the
`/MW` imports keep the old ones. `names.tsv` has all 58 rows (`renamed_bytes`), with the thunks and address suffixes that
the wrong names had forced. A new run of `ImportIdbData.java` would bring the old names back.

CS, by the bytes:
- Seven `GetRTTI` names give the wrong class. They return: 0x5b32e0 NiObjectNET (named NiNode), 0x5be770
  NiClusterAccumulator (NiLines), 0x5c0960 NiSkinData (NiPalette), 0x5c7330 NiBSPNode (NiRTTI), 0x5ceb20
  NiRotatingParticles (NiStringExtraData), 0x60efa0 NiMorphData (NiMaterialColorController), 0x613180
  NiMaterialColorController (NiFloatController). Four right names had to take an address suffix because of them.
- 0x443170 `readRegistrySettingsAndGetProcAddress` reads no registry: it resolves six multiple-monitor functions of
  user32, as the Windows SDK's stub header does. 0x4433b0 `validateDisplayMode` is that header's MonitorFromRect stub and
  0x443500 `loadDisplaySettingsFromSystem` its GetMonitorInfo stub.
- Destructors named for another class, by the vtable they belong to: 0x4d6430 `Cell_dtor` (Class), 0x4d72d0 `Cell_dtor_2`
  (Skill), 0x4f9b90 `Cell_dtor_3` (GameSetting), 0x4e4670 (Faction), 0x4ee510 (DialogueInfo), 0x4e1a80 `strstreambuf_dtor`
  (Alchemy), 0x4f2a60 `_Locimp_dtor` (Dialogue), 0x4ceeb0, 0x4d19a0, 0x4d3010 `PhysicalObject_dtor` (Lockpick, Probe,
  RepairTool), 0x610c50 `NiParticleModifier_dtor` (NiLightColorController). Some may be one body shared by equal classes.
- `global_soulGemData` (0x6a3410) is the item field of the first soul gem, not the table's start (0x6a33f8).

Game: the `bink_*` functions at 0x67d000-0x692fff sit among the static Direct3D helper library, beside the JPEG and PNG
message texts, and Bink itself is imported from its DLL. They look like that library's JPEG decoder. The strings point
that way; the functions were not read.

## The disc check (2026-12-22)

- It is no function of its own but part of `_WinMain@16` (0x416e10), 0x416e59-0x41703b (H). Each drive is listed
  (`GetLogicalDriveStringsA`) and asked its type (`GetDriveTypeA`, 5 = CD). On a CD drive it looks for a file of the disc's
  autorun program (name at 0x776d6c; `_access` mode 0, so only that it exists) and keeps the drive's letter in
  `global_cdDriveLetter` 0x7c6d8c. No CD drive: the message at 0x776e5c, and it quits. No disc: the message at 0x776dec, and
  each Retry lists the drives again (0x416f48-0x41703b).
- `openBink` reads the letter as well (0x424d39, 0x424ee0): a movie can come from the disc. The app reads only the install's
  `Video` folder.
- Beside it, `GUESS_CDAPFN_*` 0x411b80-0x411c90 are four levels of a copy protection kit's hooks; their property tables are
  exports (0x775f08, 0x776018, 0x776128 among them). The `CDAPFN` prefix is SafeDisc's (M).
- For naming only. The app needs none of it.

## Where the game's own code ends

Not at 0x660000. The water code runs on to 0x660fff (`PixelWaterCoupler`) and its static initializers through 0x661fff.
Then 0x662000-0x665fff is a texture compressor (called from `compress_image_dxt`) and import thunks,
0x667000-0x692fff the Direct3D helper library with its image decoders, 0x693000-0x726fff NetImmerse, and from 0x727000 the
C runtime and exception handlers.

## What stays unnamed

- Game, 1,029: 4 below 0x660000 (0x53a1b0, 0x650360, 0x6567a0, 0x657c50: what they do is clear, what they are for is not);
  the rest from 0x660000 up, mostly the libraries above.
- CS, 505: 156 below 0x573000, the editor's own, mostly larger bodies seen only in part or whose purpose the body does not
  show; 349 above it, library code. The 50 thunks take their target's name once it has one. The render window
  procedure (0x45a3f0) is too large for the decompiler, so globals used only there were read from its instructions, and
  many are left.
- Globals: parts of the hand effect slots (0x7cefcc-0x7cf0f4), the particle and D3D state blocks, string tails.

## The CS's last 156, batch 1 (52 functions, 0x408e70-0x4a3880)

Each was read in the decompiler with its callers (through the jump thunks) and its neighbors. Most have no caller:
their thunk has no reference, so the name rests on the body and the class around it. Where the body is clear but the
class is not, the name says what it does and ends in the address (`getStringField34_00481330`). `_body` marks the rest
of a function Ghidra split off. Two are `GUESS_`. With their 20 thunks, 72 rows in `names.tsv`; saved.

## Batch 2 (52 functions, 0x4a3b00-0x529b50)

Read the same way. Also used: the writers of a field (the `RecordHandler` animation tables at 0x9b10-0xaba4, the
`DataHandler` flags from 0xb57c up), the strings (spell failure sounds) and the vtables (`SetAppCulled` for the water's
hide and show). Four are `GUESS_`. With their 10 thunks, 62 rows in `names.tsv`; saved.

## Batch 3 (52 functions, 0x52b130-0x571a70), and where the CS stands

Read the same way. `BNAM` and `KNAM` in the NPC loader give the head and hair setters; the cell writer's `NAM5` gives
the map color; callers and field writers give the rest. Three are `GUESS_`. With their 18 thunks, 70
rows in `names.tsv`; saved. Change tokens of the two `/MW` programs did not move.

- The three batches: 156 functions (147 plain, 9 `GUESS_`) and 48 thunks, 204 rows.
- Counted again in Ghidra: no `FUN_` function below 0x573000. 349 remain above it (library code), and 2 `thunk_FUN_`
  whose targets are among them.
- A random 10 checked against the bytes and disassembly held: 0x49eb10, 0x4b23c0, 0x4b48e0, 0x4b4f00, 0x4fe200,
  0x509580, 0x539480, 0x54b1a0, 0x552b60, 0x571a70.
- A plain name that ends in an address (`zeroField0_00571900`, `getFloatFieldAC_004dcc50`) says only what the body
  does. Its class and the field's meaning are still unknown; "plain" does not mean they are settled.

## Existing names that look wrong (not changed)

- 0x56a0e0 `SoundGen_dtor`: it frees a binary tree node after calling itself on the children at +4 and +8, and the
  tree's reset (0x56a730) calls it. It looks like the tree node's destructor. The sound generator's is apparently
  `SoundGen_dtor_0056d500`.
- 0x4d6340 `getAttributeBonus` and 0x4d6310 `getSkillBonus`: each takes a sex (0 or 1) and returns a float at +0xd0 or
  +0xc8, else 1.0. 0x540370 scales an NPC's x and y by the first and z by the second, so they look like the race's
  weight and height.
- 0x52c770 `vanilla_NPCBase_getRaceId`: it reads the head (the loader's `BNAM` string at +0xc, or the object at +0xd4),
  and the NPC writer puts its result in `BNAM`.
