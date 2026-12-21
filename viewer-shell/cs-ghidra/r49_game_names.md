# R49: Greatness7's updated database ("Astra") carried into the game program

Static imported Greatness7's updated IDB (Astra: full variable names, unions converted to classes)
into `/MW/Morrowind.Original.exe` on 2026-12-21. It takes priority over every earlier MWSE source.
Its class-qualified text export is `decomp/mw/Output/functions.tsv`; the older
`decomp/mw/exports/Morrowind/functions.tsv` (file date Dec 5) is the r47-era baseline for the delta.
Only `/CS-Ghidra/Morrowind.Original.exe` was written (1099 changes, then saved; 12782 -> 12806
functions). Nothing was written to the `/MW` programs or the CS program.

## Counts

| Task | Changes |
|---|---|
| 1. The five confirmed MWSE mislabels | 5 renamed (`renamed_fix`) |
| 2. Namespace audit: our `<Type>_name` differs from Astra's class | 108 renamed |
| 2. Namespace audit: bare generic name, class added | 116 renamed |
| 2. Namespace audit: unnamed in ours, generic Astra name given its class | 626 named |
| 3. G7 delta: renamed since r47 | 158 renamed (`renamed_g7`) |
| 3. G7 delta: new names for functions that were unnamed in ours | 62 named (`renamed_g7`) |
| 3. G7 delta: functions ours lacked, created and named | 24 created (`created_g7`) |

The three namespace rows are status `renamed_ns` in `names.tsv`. Every row is in
`r49_game_names.tsv` (address, old, new, why).

## 1. The five fixes (bytes win over the label)

| Address | MWSE label | Astra label | Name now | Why |
|---|---|---|---|---|
| 0x4a6b70 | Probe::saveRecordSpecific with a copy-pasted this=Lockpick* | Probe::saveRecordSpecific | Probe_saveRecordSpecific | the class is Probe; we had followed the wrong this type (Lockpick_) |
| 0x531d70 | MACT::aiActionLookAtWeighting | MACT::aiActionAvoidWeighting | MACT_aiActionAvoidWeighting | the bytes compute the avoid-fighters step-away score (r42); Astra already corrected it |
| 0x5217e0 | MACT::isFemale | MACT::isFemale | MACT_isBipedCreature | the bytes return the creature biped bit (0 for NPCs); Astra still carries the MWSE label |
| 0x440820 | WeatherController::ToggleSkyOff | WeatherController::enableSky | WeatherController_enableSky | enable and disable were swapped; Astra already corrected it |
| 0x440870 | WeatherController::ToggleSkyOn | WeatherController::disableSky | WeatherController_disableSky | same swap; Astra already corrected it |

## 2. Namespace audit

Compared our name with Astra's `Class::name` at the same address, for the game functions
where both programs have the function.

- 945 of ours were `<Type>_<name>`: 791 already match Astra's class; 108 renamed to
  `<AstraClass>_<name>` (for example `MiscItem_ctor` -> `Misc_ctor`, `KillCounter_*` ->
  `PlayerKillStats_*`, `MobileActor_resurrect` -> `MACT_resurrect`, `Creature_ctor` ->
  `CreatureBase_ctor` where the address is the base-record constructor); 1 is the Probe fix above.
  27 are `_claude_*` names Astra now names without a class (handled in the delta below). 18 were
  left: Astra's class is an IDA `j_` thunk label that equals ours, an `aliased_method` marker, a
  `$n` anonymous nested type, or an `_or_` guess.
- Astra classes are applied with `::` written as `_` (`ScriptHelpers::MACT` ->
  `ScriptHelpers_MACT_getFight`, `NiTexturingProperty::Map` -> `NiTexturingProperty_Map_dtor`).
- 123 of ours were a bare generic name (a name used three or more times in the program, such as
  `getName`, `ctor_args`, `saveRecordSpecific`) at an address where Astra has a class: 116 got
  the class; 7 stay bare because Astra's class is an `aliased_method` marker or an anonymous `$n` type.
- Unnamed (`FUN_`, `thunk_FUN_`) functions whose Astra name is generic (ctor, dtor,
  deleting_dtor, a single word): r47 skipped these for lack of a class. 724 candidates; 626 named
  `<Class>_<name>` (thunks keep `thunk_`); 98 stay unnamed because Astra gives no class or only an
  anonymous one.
- Same name already used elsewhere: `_<address>` (for example `Creature_ctor_0049d410`).

## 3. G7 delta

Astra against the Dec 5 export differs in 252 function names (plus one entry that had an empty
name). Per address, by what ours held:

- 158 were our r47 name (the old IDA name, with or without our type prefix): renamed to Astra's
  name, keeping our prefix (`Attribute_adjustCapSkill` -> `Attribute_modSkillCapped`). Includes
  the `_claude_` names (the export prefix is gone), the D3DX dispatch stubs, the weather, DataHandler, Reference
  and TES3File renames, and the swapped `NiPathController` pair (0x744f60 now
  `ComputePathSpeed`, 0x744fd0 `ComputePathLength`).
- 62 were still `FUN_`/`thunk_FUN_` (Astra named a `sub_`): named, for example the
  `ui_MenuJournal_*`, `ui_MenuMap_*` and `TES3WaterNVLake` helpers' `sub_` names.
- 24 are functions the game program had no function at; created with `create_function` and named
  (list in the TSV, status `created_g7`): releaseScene 0x4331b0, updateMovementAndAnimation 0x523700,
  createLightIfUnderLimit 0x573fd0, nine `ui_Menu*` handlers, three D3DX dispatch stubs, and the
  `ComputeMaxCurvature_Bezier`/`_TCB` pair.
- 3 are among the five fixes; 3 left alone because ours was already a good name (0x441c40
  `SetWeatherImmediate` for Astra's `switchWeather`, 0x5d6a10 `ui_closeJournal` for
  `closeOrReturnToPage`, 0x5eb760 already identical); 2 needed no change.

Not done: `/MW` has 5253 real-named functions at addresses where ours has no function. They
were already unpaired at r47 and none is new in Astra, so none was created; say if they should be.

## Method

`find_functions` and `rename_function` by address in `/CS-Ghidra/Morrowind.Original.exe`;
`create_function` for the 24; one `save_program` at the end. The two renames in the
`NiPathController` swap needed `strict_mode=false` (Ghidra's naming-quality gate refused the swap).
