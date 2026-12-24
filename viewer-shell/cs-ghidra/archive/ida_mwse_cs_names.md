# MWSE's IDA database of the Construction Set: what it says on the open CS questions

Source: Static's `mwse-ida-to-ghidra-bundle.zip` (2026-12-19), `exports/ConstructionSet/` only: an IDA 9.1 export of
MWSE's `TES Construction Set.i64` (19,920 functions, 18,862 named; 27,383 names; 77,020 comments). Names, prototypes,
argument labels and types only: no decompiled code and no string literals (the comments are almost all argument labels
and switch-table notes). So it settles none of the open questions below by itself; it names the functions and data to
read in Ghidra, and it corrects two readings. Facts only (names and addresses); nothing was run from the bundle.

## The report lists (TODO: the CS's Object Window)

| Address | MWSE's name | Note |
|---|---|---|
| 0x43a190 | ExteriorDoorsDialogProc | a fourth report r42 does not list ("Exterior Doors"; r40 3 saw the title) |
| 0x43a6f0 | InteriorDoorsDialogProc | r42's "Interior Doors" |
| 0x43ab80 | InteriorDoors_DialogProc | the second proc r42 gives for "Interior Doors" |
| 0x43a110 | Door::getDisplayName | used by the door reports' rows (by address; not read) |
| 0x43b1c0 | DialogueConflictsDialog::proc | "Dialogue Conflicts" |
| 0x43b010 / 0x43b0d0 | ObjectWindow::compareObjectsByType / formatObjectTypeDisplayText | its Type column, by address |
| 0x43b6f0 | LandTest_DialogProc | "Cells with Bad Land" (window "Land Test") |
| 0x43b650 | LandTest_formatCellGridText | its Cell Coord column |
| 0x6d5664 / 0x6d5668 / 0x6d566c | global_doorMarker / global_travelMarker / global_northMarker | r42's "base 0x6d566c" in Interior Doors is the **NorthMarker**, not a door: what the report tests for is still to read |

Still open (Ghidra): what puts a row in each report. The bundle has no code, and no comment in those ranges says more
than an argument's name.

## Text tables (TODO: the CS's text tables)

`exportDialogueRecord` (0x4e84b0, `record, stream, flags`) has a 13-case switch at 0x4e8bf8: by its place after the
response columns, most likely the condition's function type written as text (not read). `exportDialogueToTSV`
(0x4e90c0) and `importDialogueData` (0x4e9410). Each other table's writer and reader, by MWSE's names:

| Address | Name |
|---|---|
| 0x44b870 | exportTrainingAndObjectsToTSV |
| 0x46bc50 | importRecordTextFromTSV |
| 0x46c300 | exportRaceClassTextToTSV |
| 0x46c8d0 | exportBirthSignRegionTextToTSV |
| 0x4bc730 | importCreatureDataFromTSV |
| 0x4bd3b0 | exportCreatureDataToTSV |
| 0x4bd590 | Creature::exportTSVRow |
| 0x4c09b0 | importObjectsFromTSV |
| 0x4c0e60 | exportActivatorsToTSV |
| 0x4c1040 | exportObjectIdAndNameToTSV |
| 0x4c1af0 | importApparatusFromTSV |
| 0x4c2240 | exportApparatusToTSV |
| 0x4c2420 | exportApparatusFieldsToTSV |
| 0x4c3900 | importArmorFromTSV |
| 0x4c4070 | exportArmorToTSV |
| 0x4c4250 | exportArmorFieldsToTSV |
| 0x4c6fd0 | importBookDataFromTSV |
| 0x4c76e0 | exportBooksToTSV |
| 0x4c78c0 | exportBookFieldsToTSV |
| 0x4c92e0 | importClothingFromTSV |
| 0x4c9a10 | exportClothingToTSV |
| 0x4c9bf0 | exportClothingFieldsToTSV |
| 0x4cb1c0 | importContainerFromTSV |
| 0x4cb730 | exportContainersToTSV |
| 0x4cb910 | exportContainerItemToTSV |
| 0x4cca80 | importDoorFromTSV |
| 0x4ccfa0 | exportDoorsToTSV |
| 0x4cd180 | exportDoorFieldsToTSV |
| 0x4cde10 | importIngredientFromTSV |
| 0x4ce3a0 | exportIngredientsToTSV |
| 0x4ce580 | exportIngredientToTSV |
| 0x4cf430 | importObjectDataFromTSV_B |
| 0x4cfa70 | exportLockpicksToTSV |
| 0x4cfd40 | exportLockpickToTSV |
| 0x4d0ad0 | importObjectDataFromTSVGeneric |
| 0x4d1040 | exportMiscItemsToTSV |
| 0x4d1220 | exportMiscItemToTSV |
| 0x4d2010 | importObjectDataFromTSV_C |
| 0x4d2650 | exportProbesToTSV |
| 0x4d28d0 | exportProbeToTSV |
| 0x4d3b30 | exportRepairItemsToTSV |
| 0x4d3d10 | exportRepairItemToTSV |
| 0x4d7c40 | importSkillDataFromTSV |
| 0x4d8280 | exportSkillsToTSV |
| 0x4d8460 | exportSkillDataToTSV |
| 0x4da7f0 | importMagicEffectDataFromTSV |
| 0x4dad30 | exportMagicEffectsToTSV |
| 0x4daf10 | SpellEffect::exportToTSV |
| 0x4dcc90 | importSpellDataFromTSV |
| 0x4dd580 | exportSpellsToTSV |
| 0x4dd840 | exportSpellToTSV |
| 0x4dfcb0 | importObjectDataFromTSVEx |
| 0x4e02a0 | exportEnchantmentsToTSV |
| 0x4e04d0 | Enchantment::exportToTSV |
| 0x4e28c0 | importAlchemyFromTSV |
| 0x4e2eb0 | exportAlchemyToTSV |
| 0x4e3090 | Alchemy::exportToTSV |
| 0x4e58b0 | importFactionData |
| 0x4e60e0 | exportFactionData |
| 0x4e90c0 | exportDialogueToTSV |
| 0x4e9410 | importDialogueData |
| 0x4fa230 | exportGameSettingToTSV |
| 0x4fa570 | importGameSettingFromTSV |
| 0x524210 | importLightsFromTSV |
| 0x524840 | exportLightsToTSV |
| 0x524a20 | exportLightRecordData |
| 0x52f490 | importObjectDataFromTSV |
| 0x52ff80 | exportNPCDataToTSV |
| 0x530160 | NPC::exportTSVRow |
| 0x53a480 | importInteriorCellDataFromTSV |
| 0x53a9a0 | exportInteriorCellsToTSV |
| 0x53abb0 | Cell::writeToTSV |
| 0x53ad40 | importExteriorCellDataFromTSV |
| 0x53b2c0 | exportExteriorCellDataToTSV |
| 0x53b4d0 | Cell::exportDataToStream |
| 0x54d010 | importWeaponFromTSV |
| 0x54d900 | exportWeaponsToTSV |
| 0x54dae0 | WeaponRecord::exportFieldsToTSV |

The column order of each still needs the writer read in Ghidra (r40 2.1 lists the functions, not their columns).
