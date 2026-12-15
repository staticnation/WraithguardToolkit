# R46: MWSE's function names (addresses as facts)

MWSE and CSSE (GPL) name about 830 functions by address in Morrowind.exe 1.6.1820 (`/Morrowind.Original.exe`) and the
Construction Set. Only each address and MWSE's identifier were taken, as facts; no code. They were applied to Ghidra
as authoritative names (no GUESS_) where the function had no real name; a 5-byte JMP stub became `thunk_<name>` and its
target got the name. Placeholder identifiers (fn, search, ctor and the like) were skipped. The extraction lives on
Static's computer (`~/gh/mwse_addrs.tsv`, `ext.py`); the result is in `names.tsv` (the later row for an address wins).

## Earlier GUESS_ names MWSE replaced (131)

Where these disagree in meaning, the earlier pass guessed wrong; MWSE's name stands.

| program | address | was | now |
|---|---|---|---|
| /TES Construction Set.exe | 0x00500960 | GUESS_FindExistingCellForMerge | RecordHandler_getCellByGridPosition |
| /TES Construction Set.exe | 0x004f3360 | GUESS_ChangeDialogueTopicType | Dialogue_LoadOver |
| /TES Construction Set.exe | 0x00485400 | GUESS_WriteWarningsLogMessage | ShowDuplicateReferenceWarning |
| /TES Construction Set.exe | 0x004f6620 | GUESS_TES3File_ResolveMasters | cs_GameFile_CreateMasterArray |
| /TES Construction Set.exe | 0x00414e10 | GUESS_BrowseForIconFile | RequestIconFilename |
| /TES Construction Set.exe | 0x0043c260 | GUESS_AddObjectWindowRow | AddObjectToWindow |
| /TES Construction Set.exe | 0x00469b40 | GUESS_RefreshRenderViewAtPosition | SendCommandToLoadCell |
| /TES Construction Set.exe | 0x0043bf60 | GUESS_ConstructObjectWindowTab | TabController_ctor |
| /Morrowind.Original.exe | 0x005662f0 | GUESS_MobilePlayer_ctor | MobilePlayer_Dtor |
| /Morrowind.Original.exe | 0x0052d5b0 | GUESS_SyncShieldAndLightSlots | MobileActor_offhandAnimState |
| /Morrowind.Original.exe | 0x00554960 | GUESS_PickMeleeTargetAtRelease | CombatPhysicalHitDetection |
| /Morrowind.Original.exe | 0x0052afd0 | GUESS_RollPickpocketSuccess | MobileActor_Pickpocket |
| /Morrowind.Original.exe | 0x004d51b0 | GUESS_AdjustForLoaderThread | getThreadSafeStringBuffer |
| /Morrowind.Original.exe | 0x004ae8a0 | GUESS_DialogueInfo_dtor | DialogueInfo_dtor |
| /Morrowind.Original.exe | 0x004b90f0 | GUESS_GetFirstReferenceOfBase | RecordsHandler_findEntityInWorld |
| /Morrowind.Original.exe | 0x00534d70 | GUESS_SetFollowPackageTarget | AIPackage_setTargetActorAsFriend |
| /Morrowind.Original.exe | 0x00535730 | GUESS_SetEscortPackageTarget | AIPackage_setTargetActorAsFriendIfActive |
| /Morrowind.Original.exe | 0x0049fa50 | GUESS_Activator_dtor | Activator_dtor |
| /Morrowind.Original.exe | 0x004958b0 | GUESS_EquipItem | Actor_equipItem |
| /Morrowind.Original.exe | 0x00496710 | GUESS_UnequipItem | Actor_unequipItem |
| /Morrowind.Original.exe | 0x00496e60 | GUESS_FindEquippedArmorForSlot | Actor_getEquippedArmorBySlot |
| /Morrowind.Original.exe | 0x00496dd0 | GUESS_FindInventoryItemByRecord | Actor_getEquippedItem |
| /Morrowind.Original.exe | 0x00496eb0 | GUESS_GetClassSkillCategory | Actor_getEquippedWeapon |
| /Morrowind.Original.exe | 0x00496680 | GUESS_UnequipAllItems | Actor_unequipAllItems |
| /Morrowind.Original.exe | 0x0053fba0 | GUESS_SelectActorAnimationGroups | ActorAnimationController_actionDataStateMachine |
| /Morrowind.Original.exe | 0x00542030 | GUESS_SetActorModelAlpha | ActorAnimationController_setOpacity |
| /Morrowind.Original.exe | 0x00540a90 | GUESS_ApplyActorAnimationSlotRequests | ActorAnimController_selectMovementAnimAndUpdate |
| /Morrowind.Original.exe | 0x004abb70 | GUESS_Alchemy_dtor | Alchemy_dtor |
| /Morrowind.Original.exe | 0x00470ae0 | GUESS_RequestAnimationGroup | AnimationData_playAnimationGroupForIndex |
| /Morrowind.Original.exe | 0x00470320 | GUESS_AccumulateRootMotionDelta | AnimationData_updateMovementDelta |
| /Morrowind.Original.exe | 0x0046ba30 | GUESS_ProcessAnimationRootMotion | AnimationData_setLayerKeyframes |
| /Morrowind.Original.exe | 0x004936a0 | GUESS_FindFileInArchives | BSALoader_findFile |
| /Morrowind.Original.exe | 0x004a0450 | GUESS_Armor_dtor | Armor_dtor |
| /Morrowind.Original.exe | 0x004a0fd0 | GUESS_ComputeArmorPieceRatingAlt | Armor_calculateArmorRatingForNPC |
| /Morrowind.Original.exe | 0x004a0f30 | GUESS_ClassifyArmorWeightClass | Armor_getWeightClass |
| /Morrowind.Original.exe | 0x004a1f70 | GUESS_Book_dtor | Book_dtor |
| /Morrowind.Original.exe | 0x004db660 | GUESS_Cell_dtor | Cell_dtor |
| /Morrowind.Original.exe | 0x004db9e0 | GUESS_SetCellGridX | Cell_setGridX |
| /Morrowind.Original.exe | 0x004dba00 | GUESS_SetCellGridY | Cell_setGridY |
| /Morrowind.Original.exe | 0x004dc030 | GUESS_AddReferenceToCell | Cell_insertReference |
| /Morrowind.Original.exe | 0x004e2680 | GUESS_GetCellDynamicsNode | Cell_getOrCreateActivatorsNode |
| /Morrowind.Original.exe | 0x004a2d60 | GUESS_Clothing_dtor | Clothing_dtor |
| /Morrowind.Original.exe | 0x004a3ca0 | GUESS_Container_dtor | Container_dtor |
| /Morrowind.Original.exe | 0x0049c280 | GUESS_Creature_dtor | Creature_dtor |
| /Morrowind.Original.exe | 0x004ee200 | GUESS_LoadNifIntoMeshCache | MeshData_loadKeyframes |
| /Morrowind.Original.exe | 0x004ba8d0 | GUESS_FindTopicByName | NonDynamicData_findDialogue |
| /Morrowind.Original.exe | 0x0048bd40 | GUESS_PlaySoundOnReference | DataHandler_addSound |
| /Morrowind.Original.exe | 0x0048c0d0 | GUESS_RemoveSoundsForReference | DataHandler_removeSound |
| /Morrowind.Original.exe | 0x004b2f80 | GUESS_AddJournalEntryForTopic | Dialogue_journalAdd |
| /Morrowind.Original.exe | 0x004b1e40 | GUESS_RunInfoResultScript | DialogueInfo_runScript |
| /Morrowind.Original.exe | 0x004aaea0 | GUESS_Enchanting_dtor | Enchantment_dtor |
| /Morrowind.Original.exe | 0x00417880 | GUESS_SetupInventoryCamera | Game_initialize |
| /Morrowind.Original.exe | 0x004b6e80 | GUESS_GameSetting_dtor | GameSetting_dtor |
| /Morrowind.Original.exe | 0x00497bc0 | GUESS_InventoryAddSingleItem | Inventory_AddItemByReference |
| /Morrowind.Original.exe | 0x004d1c90 | GUESS_Light_dtor | Light_dtor |
| /Morrowind.Original.exe | 0x004a8c90 | GUESS_MagicEffect_ctor | MagicEffect_ctor |
| /Morrowind.Original.exe | 0x004a8e70 | GUESS_MagicEffect_dtor | MagicEffect_dtor |
| /Morrowind.Original.exe | 0x00455880 | GUESS_RemoveActiveEffectById | MagicInstanceController_removeSpellsByEffect |
| /Morrowind.Original.exe | 0x004553b0 | GUESS_GetActiveSpellByHandle | MagicInstanceController_getInstanceFromSerial |
| /Morrowind.Original.exe | 0x00455610 | GUESS_ClearPackagesTargetingActor | MagicInstanceController_interruptCasting |
| /Morrowind.Original.exe | 0x005175c0 | GUESS_ApplySpellOnProjectileImpact | MagicSourceInstance_projectileHit |
| /Morrowind.Original.exe | 0x004a6400 | GUESS_MiscItem_dtor | MiscItem_dtor |
| /Morrowind.Original.exe | 0x00570a60 | GUESS_IsActorDetectedByAnyObserver | ProcessManager_detectPresence |
| /Morrowind.Original.exe | 0x00570960 | GUESS_ActorNoticesOtherActor | ProcessManager_detectByActor |
| /Morrowind.Original.exe | 0x005702b0 | GUESS_CollectActorsInRadius | ProcessManager_findActorsInProximity |
| /Morrowind.Original.exe | 0x005636a0 | GUESS_ReattachActorAi | MobManager_addMob |
| /Morrowind.Original.exe | 0x0052b220 | GUESS_StartActorSpellCast | MobileActor_setCurrentMagicFromSourceCombo |
| /Morrowind.Original.exe | 0x00529af0 | GUESS_ResurrectActor | MobileActor_resurrect |
| /Morrowind.Original.exe | 0x005264c0 | GUESS_GetFacingAngleToTarget | MobileActor_getViewToPointWithFacing |
| /Morrowind.Original.exe | 0x00526f30 | GUESS_GetSneakBootWeight | MobileActor_getBootsWeight |
| /Morrowind.Original.exe | 0x00527a60 | GUESS_ApplyJumpFatigueCost | MobileActor_applyJumpFatigueCost |
| /Morrowind.Original.exe | 0x005567d0 | GUESS_IsActorInDialogueOrScripted | MobileActor_isAttackingOrCasting |
| /Morrowind.Original.exe | 0x0052aa50 | GUESS_ApplyMercantileToPrice | MobileActor_determineModifiedPrice |
| /Morrowind.Original.exe | 0x0052d0e0 | GUESS_IsSpellInForceOnActor | MobileActor_isAffectedBySpell |
| /Morrowind.Original.exe | 0x0054db80 | GUESS_DoesPlayerHaveDisease | MobileActor_isDiseased |
| /Morrowind.Original.exe | 0x0052b3d0 | GUESS_GetActorSpellListForCaster | MobileActor_getSpellList |
| /Morrowind.Original.exe | 0x0052b3c0 | GUESS_GetActorSpellList | MobileActor_getCombatSpellList |
| /Morrowind.Original.exe | 0x0052f790 | GUESS_SetActorSpellTarget | MobileActor_forceSpellCast |
| /Morrowind.Original.exe | 0x0052c460 | GUESS_ActorDropItem | MobileActor_dropItem |
| /Morrowind.Original.exe | 0x00529d10 | GUESS_ComputeLuckModifiedChance | MobileActor_persuade |
| /Morrowind.Original.exe | 0x00557840 | GUESS_ResolveKnockdownAndKillAftermath | MobileActor_hitStunTestAndReportCrime |
| /Morrowind.Original.exe | 0x00529540 | GUESS_IsActorInWater | MobileObject_getBasePositionIsUnderwater |
| /Morrowind.Original.exe | 0x00562490 | GUESS_SetLightAttenuation | MobileObject_setLightEffectFalloff |
| /Morrowind.Original.exe | 0x0056a5d0 | GUESS_PlayerSkillUse | MobilePlayer_exerciseSkill |
| /Morrowind.Original.exe | 0x0056a520 | GUESS_GetSkillTypeBonus | MobilePlayer_getSkillProgressRequirement |
| /Morrowind.Original.exe | 0x0056bbe0 | GUESS_OnPlayerSkillRaised | MobilePlayer_progressSkillLevelIfRequirementsMet |
| /Morrowind.Original.exe | 0x005688b0 | GUESS_GetPlayerBountyValue | MobilePlayer_getBounty |
| /Morrowind.Original.exe | 0x0056a470 | GUESS_TeachTopicToPlayer | MobilePlayer_addTopic |
| /Morrowind.Original.exe | 0x00573820 | GUESS_MobileProjectile_OnContact1 | MobileProjectile_onObjectCollision |
| /Morrowind.Original.exe | 0x005737f0 | GUESS_MobileProjectile_OnContact2 | MobileProjectile_onTerrainCollision |
| /Morrowind.Original.exe | 0x00573790 | GUESS_MobileProjectile_OnContact3 | MobileProjectile_onWaterCollision |
| /Morrowind.Original.exe | 0x004e4510 | GUESS_CreateReferenceForBase | Reference_ctor |
| /Morrowind.Original.exe | 0x004e45c0 | GUESS_Reference_ctor | Reference_dtor |
| /Morrowind.Original.exe | 0x004e5650 | GUESS_GetReferenceLastActivator | Reference_getActionReference |
| /Morrowind.Original.exe | 0x004e7020 | GUESS_GetReferenceScriptVariableBlock | Reference_getScriptVariables |
| /Morrowind.Original.exe | 0x004e7050 | GUESS_CreateReferenceScriptInstance | Reference_ensureScriptDataIsInstanced |
| /Morrowind.Original.exe | 0x004eba00 | GUESS_DetachReference3D | Reference_detachDynamicLightFromAffectedNodes |
| /Morrowind.Original.exe | 0x004e8b50 | GUESS_RefreshActorEquipmentVisuals | Reference_updateBipedParts |
| /Morrowind.Original.exe | 0x00505770 | GUESS_DispatchScriptFunctionOpcode | Script_executeScriptOpCode |
| /Morrowind.Original.exe | 0x0050e7b0 | GUESS_FindActorFlagOrKeyword | Script_getLocalVarIndexAndType |
| /Morrowind.Original.exe | 0x004ffb90 | GUESS_ReadLocalShortVariable | Script_getShortValue |
| /Morrowind.Original.exe | 0x004ffc00 | GUESS_ReadLocalLongVariable | Script_getLongValue |
| /Morrowind.Original.exe | 0x004ffc70 | GUESS_ReadLocalFloatVariable | Script_getFloatValue |
| /Morrowind.Original.exe | 0x005028a0 | GUESS_ExecuteScriptStatements | Script_execute |
| /Morrowind.Original.exe | 0x00510500 | GUESS_Sound_dtor | Sound_dtor |
| /Morrowind.Original.exe | 0x00510a40 | GUESS_PlaySoundRecordGlobal | Sound_play |
| /Morrowind.Original.exe | 0x004aa0e0 | GUESS_Spell_dtor | Spell_dtor |
| /Morrowind.Original.exe | 0x004ac880 | GUESS_SpellListAdd | SpellList_addByObject |
| /Morrowind.Original.exe | 0x004a7350 | GUESS_Static_dtor | Static_dtor |
| /Morrowind.Original.exe | 0x00401060 | GUESS_StatAddToBaseAndCurrent | SkillStatistic_modSkillCapped |
| /Morrowind.Original.exe | 0x00581f30 | GUESS_MenuSendEvent | ui_setProperty |
| /Morrowind.Original.exe | 0x00595370 | GUESS_GetDialogueWindow | ui_findMenu |
| /Morrowind.Original.exe | 0x005be6c0 | GUESS_RefreshTopicPane | UI_updateTopicsList |
| /Morrowind.Original.exe | 0x005f90c0 | GUESS_ShowGameMessage | showMessageBox |
| /Morrowind.Original.exe | 0x0050fbb0 | GUESS_UpdateHudHealthBar | UpdateHealthFillBar |
| /Morrowind.Original.exe | 0x0050fbd0 | GUESS_UpdateHudMagickaBar | UpdateMagickaFillBar |
| /Morrowind.Original.exe | 0x005cd2a0 | GUESS_DrawPaperDoll | updateInventoryCharacterImage |
| /Morrowind.Original.exe | 0x005c00d0 | GUESS_AddDialogueMenuButton | UI_createResponseText |
| /Morrowind.Original.exe | 0x00590d90 | GUESS_BuildItemTooltip | UI_displayObjectTooltip |
| /Morrowind.Original.exe | 0x0045cef0 | GUESS_CleanUpOnCellLeave | cellChange |
| /Morrowind.Original.exe | 0x004f1fa0 | GUESS_Weapon_dtor | Weapon_dtor |
| /Morrowind.Original.exe | 0x0043ec20 | GUESS_BlendWeatherSkyColors | WeatherController_updateClouds |
| /Morrowind.Original.exe | 0x0043ede0 | GUESS_UpdateSkyLightDirections | WeatherController_updateCloudVertexCols |
| /Morrowind.Original.exe | 0x0040be50 | GUESS_AppendMessageToHistory | Font_substituteTextMacros |
| /Morrowind.Original.exe | 0x0040ff20 | GUESS_GetPlayerFromWorld | WorldController_getMobilePlayer |
| /Morrowind.Original.exe | 0x00411050 | GUESS_GetItemInventorySoundName | WorldController_playItemUpDownSound |
| /Morrowind.Original.exe | 0x00411000 | GUESS_GetDaysBeforeMonth | WorldController_getSimulationTimestamp |
| /Morrowind.Original.exe | 0x0040fa80 | GUESS_AppendGlobalScript | WorldController_addGlobalScript |
| /Morrowind.Original.exe | 0x0040fb00 | GUESS_RemoveGlobalScript | WorldController_removeGlobalScript |
| /Morrowind.Original.exe | 0x00410b00 | GUESS_FindAnimationNodeInList | WorldController_applyEnchantEffect |
| /Morrowind.Original.exe | 0x005ce130 | GUESS_RefreshInventoryMenu | ui_inventory_equipInventoryTileToPlayer |

## Real names kept where MWSE differs (59: to review)

Not renamed. Many are synonyms; a few look genuinely different and are worth a read (GetStatMaxValue vs Statistic_getBase,
ComputeFightScoreAgainstTarget vs MobileActor_getActionWeightFight, UpdateExteriorGridForPlayerPosition vs
DataHandler_updateCellThreadLoader, StatAddModifier / StatAddDelta vs Statistic_modBaseWithCaps / modCurrentWithCaps).

| program | address | Ghidra | MWSE |
|---|---|---|---|
| /TES Construction Set.exe | 0x00511a20 | GetLandHeightAtPosition | Land_worldPosToTileInfo |
| /TES Construction Set.exe | 0x00403b66 | FindInteriorCellByName | thunk_RecordHandler_getCellByID |
| /TES Construction Set.exe | 0x005008e0 | FindInteriorCellByName | RecordHandler_getCellByID |
| /TES Construction Set.exe | 0x00501500 | InitializeReferencesAfterLoad | RecordHandler_LoadFiles |
| /TES Construction Set.exe | 0x004044c6 | ClampDialogNumericControl | thunk_GetClampedDialogItemInteger |
| /TES Construction Set.exe | 0x0046b180 | ClampDialogNumericControl | GetClampedDialogItemInteger |
| /Morrowind.Original.exe | 0x00556f40 | ApplyHitFrameDamage | MACT_combatWeaponStrike |
| /Morrowind.Original.exe | 0x00519110 | ApplyEffectStatDelta | AttributeSpellEffect |
| /Morrowind.Original.exe | 0x00528000 | ClearWeaponDrawnState | MobileActor_unreadyWeapon |
| /Morrowind.Original.exe | 0x00555290 | ComputeHitChance | CombatHitRoll |
| /Morrowind.Original.exe | 0x00453630 | UpdateFrameTimer | WorldController_updateDeltaTime |
| /Morrowind.Original.exe | 0x00554c30 | FindActorHitByCombatSweep | CombatTouchMagicHitDetection |
| /Morrowind.Original.exe | 0x0053add0 | DistanceBetweenActorsMinusHalfHeights | getDistanceToActorBounds |
| /Morrowind.Original.exe | 0x005415f0 | AttackStateTick | ActorAnimationController_swingAnimationStateMachine |
| /Morrowind.Original.exe | 0x0053f2d0 | SelectMovementGroup | ActorAnimationController_selectActorAnim |
| /Morrowind.Original.exe | 0x005411c0 | BeginAttackSwing | ActorAnimController_startAttackAnimation |
| /Morrowind.Original.exe | 0x00537120 | ConstructCombatController | CombatSessionVanilla_ctor |
| /Morrowind.Original.exe | 0x005379e0 | PickBestShield | CombatSession_changeEquipment |
| /Morrowind.Original.exe | 0x0048bbd0 | IsSoundPlayingOnReference | DataHandler_getSoundPlaying |
| /Morrowind.Original.exe | 0x00486620 | UpdateExteriorGridForPlayerPosition | DataHandler_updateCellThreadLoader |
| /Morrowind.Original.exe | 0x004b29e0 | PickDialogueResponse | Dialogue_getFilteredInfo |
| /Morrowind.Original.exe | 0x004b0190 | TestInfoConditions | DialogueInfo_filter |
| /Morrowind.Original.exe | 0x00406f40 | GetControlActionState | InputController_keybindTest |
| /Morrowind.Original.exe | 0x0049a080 | ComputeInventoryBurden | Inventory_calculateContainedWeight |
| /Morrowind.Original.exe | 0x004d0bd0 | PickLeveledListEntry | LeveledItem_resolve |
| /Morrowind.Original.exe | 0x00466950 | SummonEffectCommon | TriggerSpellSummonEvent |
| /Morrowind.Original.exe | 0x00518460 | UpdateSpellEffectOnTarget | MagicSourceInstance_SpellEffectEvent |
| /Morrowind.Original.exe | 0x00454a60 | CreateActiveSpell | MagicInstanceController_activateSpell |
| /Morrowind.Original.exe | 0x004556c0 | RemoveActiveSpellsOfType | MagicInstanceController_clearSpellEffect |
| /Morrowind.Original.exe | 0x00516d90 | ApplySpellEffectsToTarget | MagicSourceInstance_spellHit |
| /Morrowind.Original.exe | 0x00514380 | UpdateActiveSpell | MagicSourceInstance_process |
| /Morrowind.Original.exe | 0x00570600 | RollSneakDetection | ProcessManager_detectSneak |
| /Morrowind.Original.exe | 0x005704b0 | CollectNpcsWithinAlarmRadius | ProcessManager_checkAlarmRadius |
| /Morrowind.Original.exe | 0x005568f0 | ProcessWeaponHitResult | MobileActor_applyPhysicalHit |
| /Morrowind.Original.exe | 0x00530470 | AddEnemy | MobileActor_startCombat |
| /Morrowind.Original.exe | 0x00527580 | CanActorAct | MobileActor_isNotKnockedDownOrOut |
| /Morrowind.Original.exe | 0x00527bc0 | RecomputeActorCapacity | MobileActor_calcDerivedStats |
| /Morrowind.Original.exe | 0x00528f80 | SayActorVoiceLine | MobileActor_playVoiceover |
| /Morrowind.Original.exe | 0x00529260 | PickGreetingResponse | MobileActor_startDialogue |
| /Morrowind.Original.exe | 0x00530a20 | ComputeFightScoreAgainstTarget | MobileActor_getActionWeightFight |
| /Morrowind.Original.exe | 0x0052c770 | EquipNpcLight | MobileActor_wearItem |
| /Morrowind.Original.exe | 0x0052cb70 | EquipWeaponSlot | MobileActor_setReadiedWeapon |
| /Morrowind.Original.exe | 0x00528050 | CanActorDrawWeapon | isWeaponAnimNotCreatureAttack |
| /Morrowind.Original.exe | 0x005373b0 | ChooseMeleeAttackType | getWeightedRandomAttackDirection |
| /Morrowind.Original.exe | 0x004da330 | ComputeNpcDisposition | NPCorNPCInstance_calculateDisposition |
| /Morrowind.Original.exe | 0x004d9a20 | AutoEquipNpcItems | NPCInstance_reevaluateEquipment |
| /Morrowind.Original.exe | 0x004e4a10 | ClearReferenceExtraData | Reference_removeAllAttachments |
| /Morrowind.Original.exe | 0x0050edd0 | MoveReferenceToCellAndPlace | game_relocateReference |
| /Morrowind.Original.exe | 0x0050e5a0 | RunResultScript | Script_DoCommand |
| /Morrowind.Original.exe | 0x00401030 | GetStatMaxValue | Statistic_getBase |
| /Morrowind.Original.exe | 0x004012b0 | StatGetCurrentOverMax | Statistic_getNormalized |
| /Morrowind.Original.exe | 0x00401100 | StatAddModifier | Statistic_modBaseWithCaps |
| /Morrowind.Original.exe | 0x00401150 | StatAddDelta | Statistic_modCurrentWithCaps |
| /Morrowind.Original.exe | 0x0043ef80 | ComputeAmbientColor | WeatherController_updateAmbient |
| /Morrowind.Original.exe | 0x0043e000 | ComputeSkyColor | WeatherController_updateColours |
| /Morrowind.Original.exe | 0x0043f5f0 | ComputeSunColor | WeatherController_updateSunCols |
| /Morrowind.Original.exe | 0x0040f610 | RunGlobalScriptsAndAdvanceWorld | WorldController_mainLoopBeforeInput |
| /Morrowind.Original.exe | 0x0040fbe0 | RunGlobalScriptList | WorldController_processGlobalScripts |
| /Morrowind.Original.exe | 0x004100d0 | UpdateSkyAndWeatherPerFrame | WorldController_updateEnvironmentLightingWeather |

## MWSE addresses with no Ghidra function (33)

Mostly vtable slots or inlined entries; candidates for a create pass.

| program | address | MWSE |
|---|---|---|
| /TES Construction Set.exe | 0x005be250 | ClusterAccumulator_RegisterObject |
| /TES Construction Set.exe | 0x004049bc | Object_SetScale |
| /Morrowind.Original.exe | 0x005c3d90 | AttemptCreateEnchantedItem |
| /Morrowind.Original.exe | 0x0060e260 | OnClickRepairOrRecharge |
| /Morrowind.Original.exe | 0x004f1380 | Object_LoadMesh |
| /Morrowind.Original.exe | 0x006cf200 | ClusterAccumulator_RegisterObject |
| /Morrowind.Original.exe | 0x004abd90 | Alchemy_loadObjectSpecific |
| /Morrowind.Original.exe | 0x004a1270 | Armor_getSlotName |
| /Morrowind.Original.exe | 0x004a38e0 | Clothing_getSlotName |
| /Morrowind.Original.exe | 0x004f54f0 | Game_readSettings |
| /Morrowind.Original.exe | 0x005233b0 | MobileActor_onObjectCollision |
| /Morrowind.Original.exe | 0x00523310 | MobileActor_onTerrainCollision |
| /Morrowind.Original.exe | 0x00523590 | MobileActor_onActivatorCollision |
| /Morrowind.Original.exe | 0x0055aaf0 | MobileCreature_calcWalkSpeed |
| /Morrowind.Original.exe | 0x005615a0 | MobileObject_onActorCollision |
| /Morrowind.Original.exe | 0x005615c0 | MobileObject_onObjectCollision |
| /Morrowind.Original.exe | 0x005615e0 | MobileObject_onTerrainCollision |
| /Morrowind.Original.exe | 0x00561600 | MobileObject_onActivatorCollision |
| /Morrowind.Original.exe | 0x0056a120 | MobilePlayer_onDeath |
| /Morrowind.Original.exe | 0x005679e0 | MobilePlayer_updateScenegraph |
| /Morrowind.Original.exe | 0x004da5e0 | NPCBase_isGuard |
| /Morrowind.Original.exe | 0x005438f0 | PlayerAnimationController_syncRotation |
| /Morrowind.Original.exe | 0x004e81a0 | Reference_getSceneGraphNode |
| /Morrowind.Original.exe | 0x004ff700 | Script_loadRecordSpecific |
| /Morrowind.Original.exe | 0x0040d3b0 | Statistic_getCurrent |
| /Morrowind.Original.exe | 0x005ac7f0 | CloseBookMenu |
| /Morrowind.Original.exe | 0x00613a60 | CloseScrollMenu |
| /Morrowind.Original.exe | 0x005e8040 | UI_MenuMagicSelect_onCancel |
| /Morrowind.Original.exe | 0x0059b9f0 | UI_closeAlchemyMenu |
| /Morrowind.Original.exe | 0x00615520 | UI_closeRepairServiceMenu |
| /Morrowind.Original.exe | 0x00610420 | UI_closeRestMenu |
| /Morrowind.Original.exe | 0x00621c60 | UI_closeSpellmakingMenu |
| /Morrowind.Original.exe | 0x0061b870 | UI_closeMenuSetValues |
