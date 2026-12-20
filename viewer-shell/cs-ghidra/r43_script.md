# r43: the script interpreter, opcode by opcode (Morrowind.Original.exe 0x505770)

Read-only in Ghidra, `/Morrowind.Original.exe` (the unpatched game); the dispatcher 0x505770 (`DispatchScriptFunctionOpcode`, 32,472 bytes, 8,800 instructions), the jump table 0x50d648 (445 x 4 bytes) and the function table 0x7a9540 (names and aliases from `r1_signatures.tsv`, identical to the CS table). Compared with the Wraithguard Preview `ui/src/73_wg_scripts.js` (`fn` and `call`). Facts in my own words, no code pasted. (m) = medium: read, but a callee or a field meaning was not decoded.

Reading guide: how the dispatcher is called. One function, `ret 0xc`: arguments (opcode, a small second slot that carries the axis character for GetPos/SetPos/Move/Rotate, a third slot that carries the first record/ref/int operand). The executing ref (global 0x7cebec) and its base object (0x7cebf4) are loaded at entry; ESI = the ref's actor attachment, EDI = its 3D node. The result is a float left at [esp+0xc]; the verbose branch (`[0x7cebdc]`) only prints it. An error path elsewhere calls `GUESS_DisableScriptAfterError` (0x4fd9c0): message, script size +0x3c set to 0 (the script is dead for the session; r12 row 17).

## 1. Opcode table (jump table 0x50d648, 445 entries, opcodes 0x1000-0x11BC)

The dispatcher 0x505770 (`DispatchScriptFunctionOpcode`) subtracts 0x1000 from the opcode and jumps through the table when the index is 0..0x1BC. Index above 0x1BC: logs "Script %s / Trying to RunFunction index greater than function count / The script will not run anymore." (string 0x7b0340) and kills the script; a negative index: the string at 0x7b03a8 (the "less than 0" twin) and the same kill. Entry 0x1013 (CellUpdate) has no code: it points at 0x50d5a8, the default path, which logs "Script %s / Need to add RunFunction code for \"%s\" / The script will not run anymore." (string 0x7b02ec, with the name from the function table) and sets the script size field +0x3c to 0, so the script is dead for the session (r12 row 17). 280 distinct case addresses serve 445 opcodes: the attribute, skill, effect-slot families share one body per verb (Get / Set / Mod) and read the opcode itself to pick the slot ((opcode - base) / 3, a multiply by 0x55555556).

Shared bodies: attributes 0x1023-0x103A (3 bodies: Get 0x5075a4, Set 0x507d06, Mod 0x5081c4); skills 0x103B-0x108B (Get 0x507614, Set 0x507d85, Mod 0x508218); effect slots 0x10A2-0x10C8 (13 groups: Get 0x507c76, Set 0x508111, Mod 0x50879e); effect slots 0x1167-0x1187 (11 groups: Get 0x507cd3, Set 0x508149, Mod 0x5087d8). Everything else has its own case. The `Preview` column: fn = a case in `fn()` (expression value), call = a case in `call()` (statement), "listed, no case" = in the page's EXPR/STMT tables so it parses, but runs as "not run in the preview"; no = unknown to the page.

| Opcode | Name | Alias | Case | Shared by | Preview |
|---|---|---|---|---|---|
| 0x1000 | MessageBox |  | 0x50584e |  | call |
| 0x1001 | GetDistance |  | 0x505da4 |  | fn |
| 0x1002 | PlaySound |  | 0x505f00 |  | call |
| 0x1003 | StreamMusic |  | 0x50621a |  | call |
| 0x1004 | Position |  | 0x5062b8 |  | call |
| 0x1005 | PositionCell |  | 0x5063b3 |  | call |
| 0x1006 | Move |  | 0x506526 |  | call |
| 0x1007 | Rotate |  | 0x5068e6 |  | call |
| 0x1008 | MoveWorld |  | 0x5067da |  | call |
| 0x1009 | RotateWorld |  | 0x506ac4 |  | call |
| 0x100A | GetPos |  | 0x506c3e |  | fn |
| 0x100B | SetPos |  | 0x506cbe |  | call |
| 0x100C | GetAngle |  | 0x506dd2 |  | fn |
| 0x100D | SetAngle |  | 0x506e55 |  | call |
| 0x100E | GetStartingPos |  | 0x506d60 |  | fn |
| 0x100F | GetStartingAngle |  | 0x506ee5 |  | fn |
| 0x1010 | SetAtStart |  | 0x506f3b |  | listed, no case |
| 0x1011 | GetCurrentTime |  | 0x5070cd |  | fn |
| 0x1012 | GetSecondsPassed |  | 0x507103 |  | fn |
| 0x1013 | CellUpdate |  | 0x50d5a8 |  | no |
| 0x1014 | PlayGroup |  | 0x507166 |  | call |
| 0x1015 | LoopGroup |  | 0x5071bf |  | call |
| 0x1016 | SkipAnim |  | 0x507237 |  | call |
| 0x1017 | Activate |  | 0x507268 |  | call |
| 0x1018 | OnActivate |  | 0x5072af |  | fn |
| 0x1019 | StartCombat |  | 0x5072ee |  | call |
| 0x101A | StopCombat |  | 0x5073c6 |  | call |
| 0x101B | StartScript |  | 0x5073e9 |  | call |
| 0x101C | StopScript |  | 0x507401 |  | call |
| 0x101D | ScriptRunning |  | 0x507418 |  | fn |
| 0x101E | GetButtonPressed |  | 0x505d78 |  | fn |
| 0x101F | CellChanged |  | 0x50748c |  | fn |
| 0x1020 | MenuMode |  | 0x5074de |  | fn |
| 0x1021 | Random |  | 0x507531 |  | fn |
| 0x1022 | AddTopic |  | 0x507550 |  | call |
| 0x1023 | GetStrength |  | 0x5075a4 | 8 opcodes | listed, no case |
| 0x1024 | SetStrength |  | 0x507d06 | 8 opcodes | no |
| 0x1025 | ModStrength |  | 0x5081c4 | 8 opcodes | no |
| 0x1026 | GetIntelligence |  | 0x5075a4 | 8 opcodes | no |
| 0x1027 | SetIntelligence |  | 0x507d06 | 8 opcodes | no |
| 0x1028 | ModIntelligence |  | 0x5081c4 | 8 opcodes | no |
| 0x1029 | GetWillpower |  | 0x5075a4 | 8 opcodes | no |
| 0x102A | SetWillpower |  | 0x507d06 | 8 opcodes | no |
| 0x102B | ModWillpower |  | 0x5081c4 | 8 opcodes | no |
| 0x102C | GetAgility |  | 0x5075a4 | 8 opcodes | no |
| 0x102D | SetAgility |  | 0x507d06 | 8 opcodes | no |
| 0x102E | ModAgility |  | 0x5081c4 | 8 opcodes | no |
| 0x102F | GetSpeed |  | 0x5075a4 | 8 opcodes | listed, no case |
| 0x1030 | SetSpeed |  | 0x507d06 | 8 opcodes | no |
| 0x1031 | ModSpeed |  | 0x5081c4 | 8 opcodes | no |
| 0x1032 | GetEndurance |  | 0x5075a4 | 8 opcodes | no |
| 0x1033 | SetEndurance |  | 0x507d06 | 8 opcodes | no |
| 0x1034 | ModEndurance |  | 0x5081c4 | 8 opcodes | no |
| 0x1035 | GetPersonality |  | 0x5075a4 | 8 opcodes | no |
| 0x1036 | SetPersonality |  | 0x507d06 | 8 opcodes | no |
| 0x1037 | ModPersonality |  | 0x5081c4 | 8 opcodes | no |
| 0x1038 | GetLuck |  | 0x5075a4 | 8 opcodes | no |
| 0x1039 | SetLuck |  | 0x507d06 | 8 opcodes | no |
| 0x103A | ModLuck |  | 0x5081c4 | 8 opcodes | no |
| 0x103B | GetBlock |  | 0x507614 | 27 opcodes | no |
| 0x103C | SetBlock |  | 0x507d85 | 27 opcodes | no |
| 0x103D | ModBlock |  | 0x508218 | 27 opcodes | no |
| 0x103E | GetArmorer |  | 0x507614 | 27 opcodes | no |
| 0x103F | SetArmorer |  | 0x507d85 | 27 opcodes | no |
| 0x1040 | ModArmorer |  | 0x508218 | 27 opcodes | no |
| 0x1041 | GetMediumArmor |  | 0x507614 | 27 opcodes | no |
| 0x1042 | SetMediumArmor |  | 0x507d85 | 27 opcodes | no |
| 0x1043 | ModMediumArmor |  | 0x508218 | 27 opcodes | no |
| 0x1044 | GetHeavyArmor |  | 0x507614 | 27 opcodes | no |
| 0x1045 | SetHeavyArmor |  | 0x507d85 | 27 opcodes | no |
| 0x1046 | ModHeavyArmor |  | 0x508218 | 27 opcodes | no |
| 0x1047 | GetBluntWeapon |  | 0x507614 | 27 opcodes | no |
| 0x1048 | SetBluntWeapon |  | 0x507d85 | 27 opcodes | no |
| 0x1049 | ModBluntWeapon |  | 0x508218 | 27 opcodes | no |
| 0x104A | GetLongBlade |  | 0x507614 | 27 opcodes | no |
| 0x104B | SetLongBlade |  | 0x507d85 | 27 opcodes | no |
| 0x104C | ModLongBlade |  | 0x508218 | 27 opcodes | no |
| 0x104D | GetAxe |  | 0x507614 | 27 opcodes | no |
| 0x104E | SetAxe |  | 0x507d85 | 27 opcodes | no |
| 0x104F | ModAxe |  | 0x508218 | 27 opcodes | no |
| 0x1050 | GetSpear |  | 0x507614 | 27 opcodes | no |
| 0x1051 | SetSpear |  | 0x507d85 | 27 opcodes | no |
| 0x1052 | ModSpear |  | 0x508218 | 27 opcodes | no |
| 0x1053 | GetAthletics |  | 0x507614 | 27 opcodes | no |
| 0x1054 | SetAthletics |  | 0x507d85 | 27 opcodes | no |
| 0x1055 | ModAthletics |  | 0x508218 | 27 opcodes | no |
| 0x1056 | GetEnchant |  | 0x507614 | 27 opcodes | no |
| 0x1057 | SetEnchant |  | 0x507d85 | 27 opcodes | no |
| 0x1058 | ModEnchant |  | 0x508218 | 27 opcodes | no |
| 0x1059 | GetDestruction |  | 0x507614 | 27 opcodes | no |
| 0x105A | SetDestruction |  | 0x507d85 | 27 opcodes | no |
| 0x105B | ModDestruction |  | 0x508218 | 27 opcodes | no |
| 0x105C | GetAlteration |  | 0x507614 | 27 opcodes | no |
| 0x105D | SetAlteration |  | 0x507d85 | 27 opcodes | no |
| 0x105E | ModAlteration |  | 0x508218 | 27 opcodes | no |
| 0x105F | GetIllusion |  | 0x507614 | 27 opcodes | no |
| 0x1060 | SetIllusion |  | 0x507d85 | 27 opcodes | no |
| 0x1061 | ModIllusion |  | 0x508218 | 27 opcodes | no |
| 0x1062 | GetConjuration |  | 0x507614 | 27 opcodes | no |
| 0x1063 | SetConjuration |  | 0x507d85 | 27 opcodes | no |
| 0x1064 | ModConjuration |  | 0x508218 | 27 opcodes | no |
| 0x1065 | GetMysticism |  | 0x507614 | 27 opcodes | no |
| 0x1066 | SetMysticism |  | 0x507d85 | 27 opcodes | no |
| 0x1067 | ModMysticism |  | 0x508218 | 27 opcodes | no |
| 0x1068 | GetRestoration |  | 0x507614 | 27 opcodes | no |
| 0x1069 | SetRestoration |  | 0x507d85 | 27 opcodes | no |
| 0x106A | ModRestoration |  | 0x508218 | 27 opcodes | no |
| 0x106B | GetAlchemy |  | 0x507614 | 27 opcodes | no |
| 0x106C | SetAlchemy |  | 0x507d85 | 27 opcodes | no |
| 0x106D | ModAlchemy |  | 0x508218 | 27 opcodes | no |
| 0x106E | GetUnarmored |  | 0x507614 | 27 opcodes | no |
| 0x106F | SetUnarmored |  | 0x507d85 | 27 opcodes | no |
| 0x1070 | ModUnarmored |  | 0x508218 | 27 opcodes | no |
| 0x1071 | GetSecurity |  | 0x507614 | 27 opcodes | no |
| 0x1072 | SetSecurity |  | 0x507d85 | 27 opcodes | no |
| 0x1073 | ModSecurity |  | 0x508218 | 27 opcodes | no |
| 0x1074 | GetSneak |  | 0x507614 | 27 opcodes | no |
| 0x1075 | SetSneak |  | 0x507d85 | 27 opcodes | no |
| 0x1076 | ModSneak |  | 0x508218 | 27 opcodes | no |
| 0x1077 | GetAcrobatics |  | 0x507614 | 27 opcodes | no |
| 0x1078 | SetAcrobatics |  | 0x507d85 | 27 opcodes | no |
| 0x1079 | ModAcrobatics |  | 0x508218 | 27 opcodes | no |
| 0x107A | GetLightArmor |  | 0x507614 | 27 opcodes | no |
| 0x107B | SetLightArmor |  | 0x507d85 | 27 opcodes | no |
| 0x107C | ModLightArmor |  | 0x508218 | 27 opcodes | no |
| 0x107D | GetShortBlade |  | 0x507614 | 27 opcodes | no |
| 0x107E | SetShortBlade |  | 0x507d85 | 27 opcodes | no |
| 0x107F | ModShortBlade |  | 0x508218 | 27 opcodes | no |
| 0x1080 | GetMarksman |  | 0x507614 | 27 opcodes | no |
| 0x1081 | SetMarksman |  | 0x507d85 | 27 opcodes | no |
| 0x1082 | ModMarksman |  | 0x508218 | 27 opcodes | no |
| 0x1083 | GetMercantile |  | 0x507614 | 27 opcodes | no |
| 0x1084 | SetMercantile |  | 0x507d85 | 27 opcodes | no |
| 0x1085 | ModMercantile |  | 0x508218 | 27 opcodes | no |
| 0x1086 | GetSpeechcraft |  | 0x507614 | 27 opcodes | no |
| 0x1087 | SetSpeechcraft |  | 0x507d85 | 27 opcodes | no |
| 0x1088 | ModSpeechcraft |  | 0x508218 | 27 opcodes | no |
| 0x1089 | GetHandToHand |  | 0x507614 | 27 opcodes | no |
| 0x108A | SetHandToHand |  | 0x507d85 | 27 opcodes | no |
| 0x108B | ModHandToHand |  | 0x508218 | 27 opcodes | no |
| 0x108C | GetHealth |  | 0x507640 |  | fn |
| 0x108D | SetHealth |  | 0x507dc1 |  | call |
| 0x108E | ModHealth |  | 0x508258 |  | call |
| 0x108F | GetMagicka |  | 0x5076e5 |  | fn |
| 0x1090 | SetMagicka |  | 0x507fb0 |  | call |
| 0x1091 | ModMagicka |  | 0x508338 |  | call |
| 0x1092 | GetFatigue |  | 0x50771f |  | fn |
| 0x1093 | SetFatigue |  | 0x508012 |  | call |
| 0x1094 | ModFatigue |  | 0x50835e |  | call |
| 0x1095 | GetReputation |  | 0x507759 |  | no |
| 0x1096 | SetReputation |  | 0x508051 |  | no |
| 0x1097 | ModReputation |  | 0x50856b |  | no |
| 0x1098 | GetDisposition |  | 0x5077af |  | no |
| 0x1099 | SetDisposition |  | 0x5080ad |  | no |
| 0x109A | ModDisposition |  | 0x5085d2 |  | no |
| 0x109B | GetPCCrimeLevel |  | 0x50781c |  | no |
| 0x109C | SetPCCrimeLevel |  | 0x5080ee |  | listed, no case |
| 0x109D | ModPCCrimeLevel |  | 0x508688 |  | listed, no case |
| 0x109E | SameFaction |  | 0x5086ab |  | no |
| 0x109F | PCExpelled |  | 0x50871a |  | no |
| 0x10A0 | GetWindSpeed |  | 0x50c3d5 |  | no |
| 0x10A1 | GetCurrentWeather |  | 0x50c408 |  | fn |
| 0x10A2 | GetAttackBonus |  | 0x507c76 | 13 opcodes | no |
| 0x10A3 | SetAttackBonus |  | 0x508111 | 13 opcodes | no |
| 0x10A4 | ModAttackBonus |  | 0x50879e | 13 opcodes | no |
| 0x10A5 | GetDefendBonus |  | 0x507c76 | 13 opcodes | no |
| 0x10A6 | SetDefendBonus |  | 0x508111 | 13 opcodes | no |
| 0x10A7 | ModDefendBonus |  | 0x50879e | 13 opcodes | no |
| 0x10A8 | GetResistMagicka |  | 0x507c76 | 13 opcodes | listed, no case |
| 0x10A9 | SetResistMagicka |  | 0x508111 | 13 opcodes | no |
| 0x10AA | ModResistMagicka |  | 0x50879e | 13 opcodes | no |
| 0x10AB | GetResistFire |  | 0x507c76 | 13 opcodes | no |
| 0x10AC | SetResistFire |  | 0x508111 | 13 opcodes | no |
| 0x10AD | ModResistFire |  | 0x50879e | 13 opcodes | no |
| 0x10AE | GetResistFrost |  | 0x507c76 | 13 opcodes | no |
| 0x10AF | SetResistFrost |  | 0x508111 | 13 opcodes | no |
| 0x10B0 | ModResistFrost |  | 0x50879e | 13 opcodes | no |
| 0x10B1 | GetResistShock |  | 0x507c76 | 13 opcodes | no |
| 0x10B2 | SetResistShock |  | 0x508111 | 13 opcodes | no |
| 0x10B3 | ModResistShock |  | 0x50879e | 13 opcodes | no |
| 0x10B4 | GetResistDisease |  | 0x507c76 | 13 opcodes | no |
| 0x10B5 | SetResistDisease |  | 0x508111 | 13 opcodes | no |
| 0x10B6 | ModResistDisease |  | 0x50879e | 13 opcodes | no |
| 0x10B7 | GetResistBlight |  | 0x507c76 | 13 opcodes | no |
| 0x10B8 | SetResistBlight |  | 0x508111 | 13 opcodes | no |
| 0x10B9 | ModResistBlight |  | 0x50879e | 13 opcodes | no |
| 0x10BA | GetResistCorprus |  | 0x507c76 | 13 opcodes | no |
| 0x10BB | SetResistCorprus |  | 0x508111 | 13 opcodes | no |
| 0x10BC | ModResistCorprus |  | 0x50879e | 13 opcodes | no |
| 0x10BD | GetResistPoison |  | 0x507c76 | 13 opcodes | no |
| 0x10BE | SetResistPoison |  | 0x508111 | 13 opcodes | no |
| 0x10BF | ModResistPoison |  | 0x50879e | 13 opcodes | no |
| 0x10C0 | GetResistParalysis |  | 0x507c76 | 13 opcodes | no |
| 0x10C1 | SetResistParalysis |  | 0x508111 | 13 opcodes | no |
| 0x10C2 | ModResistParalysis |  | 0x50879e | 13 opcodes | no |
| 0x10C3 | GetChameleon |  | 0x507c76 | 13 opcodes | no |
| 0x10C4 | SetChameleon |  | 0x508111 | 13 opcodes | no |
| 0x10C5 | ModChameleon |  | 0x50879e | 13 opcodes | no |
| 0x10C6 | GetResistNormalWeapons |  | 0x507c76 | 13 opcodes | no |
| 0x10C7 | SetResistNormalWeapons |  | 0x508111 | 13 opcodes | no |
| 0x10C8 | ModResistNormalWeapons |  | 0x50879e | 13 opcodes | no |
| 0x10C9 | Choice |  | 0x508814 |  | call |
| 0x10CA | Goodbye |  | 0x508826 |  | no |
| 0x10CB | ClearInfoActor |  | 0x508852 |  | no |
| 0x10CC | Journal |  | 0x50886c |  | call |
| 0x10CD | GetJournalIndex |  | 0x5088f3 |  | fn |
| 0x10CE | RaiseRank |  | 0x508932 |  | no |
| 0x10CF | LowerRank |  | 0x508992 |  | no |
| 0x10D0 | PCRaiseRank |  | 0x5089f3 |  | no |
| 0x10D1 | PCLowerRank |  | 0x508a4e |  | no |
| 0x10D2 | PCExpell |  | 0x508aa4 |  | no |
| 0x10D3 | PCClearExpelled |  | 0x508afc |  | no |
| 0x10D4 | AddItem |  | 0x508b54 |  | call |
| 0x10D5 | RemoveItem |  | 0x508d06 |  | call |
| 0x10D6 | CenterOnCell | COC | 0x5064e5 |  | listed, no case |
| 0x10D7 | GetPCFacRep |  | 0x508edc |  | listed, no case |
| 0x10D8 | SetPCFacRep |  | 0x508f47 |  | no |
| 0x10D9 | ModPCFacRep |  | 0x508f99 |  | listed, no case |
| 0x10DA | Enable |  | 0x508feb |  | call |
| 0x10DB | Disable |  | 0x5090db |  | call |
| 0x10DC | GetDisabled |  | 0x5091a9 |  | fn |
| 0x10DD | EnablePlayerControls |  | 0x509204 |  | listed, no case |
| 0x10DE | DisablePlayerControls |  | 0x509208 |  | listed, no case |
| 0x10DF | GetPlayerControlsDisabled |  | 0x509221 |  | listed, no case |
| 0x10E0 | GetPCSleep |  | 0x5094e3 |  | listed, no case |
| 0x10E1 | WakeUpPC |  | 0x50953c |  | listed, no case |
| 0x10E2 | EnablePlayerViewSwitch |  | 0x50c98d |  | no |
| 0x10E3 | DisablePlayerViewSwitch |  | 0x50c991 |  | no |
| 0x10E4 | GetPlayerViewSwitch |  | 0x50c9aa |  | no |
| 0x10E5 | ShowRestMenu |  | 0x509583 |  | no |
| 0x10E6 | PlaceAtPC |  | 0x50994e |  | call |
| 0x10E7 | Resurrect |  | 0x509ed7 |  | call |
| 0x10E8 | ForceGreeting |  | 0x509f09 |  | call |
| 0x10E9 | GoToJail |  | 0x509f70 |  | listed, no case |
| 0x10EA | HasSoulGem |  | 0x509fb3 |  | no |
| 0x10EB | AddSoulGem |  | 0x50a239 |  | no |
| 0x10EC | RemoveSoulGem |  | 0x50a035 |  | no |
| 0x10ED | DropSoulGem |  | 0x50a0b9 |  | no |
| 0x10EE | EnableTeleporting |  | 0x50a2c8 |  | no |
| 0x10EF | DisableTeleporting |  | 0x50a2da |  | no |
| 0x10F0 | OnDeath |  | 0x50a2ec |  | fn |
| 0x10F1 | OnKnockout |  | 0x50a316 |  | listed, no case |
| 0x10F2 | OnMurder |  | 0x50a340 |  | fn |
| 0x10F3 | AIActivate |  | 0x50a36a |  | call |
| 0x10F4 | AIEscort |  | 0x50a3d8 |  | call |
| 0x10F5 | AIEscortCell |  | 0x50a4fc |  | no |
| 0x10F6 | AIFollow |  | 0x50a62b |  | call |
| 0x10F7 | AIFollowCell |  | 0x50a750 |  | no |
| 0x10F8 | AITravel |  | 0x50a8aa |  | call |
| 0x10F9 | AIWander |  | 0x50a93d |  | call |
| 0x10FA | GetCurrentAIPackage |  | 0x50a9f6 |  | fn |
| 0x10FB | GetAIPackageDone |  | 0x50aa84 |  | fn |
| 0x10FC | GetLineOfSight | GetLOS | 0x50ab1d |  | fn |
| 0x10FD | GetItemCount |  | 0x50abbe |  | fn |
| 0x10FE | GetDeadCount |  | 0x50ac74 |  | fn |
| 0x10FF | GetFight |  | 0x50ace6 |  | listed, no case |
| 0x1100 | SetFight |  | 0x50ad5c |  | listed, no case |
| 0x1101 | ModFight |  | 0x50adcf |  | no |
| 0x1102 | GetFlee |  | 0x50ae65 |  | listed, no case |
| 0x1103 | SetFlee |  | 0x50aedb |  | listed, no case |
| 0x1104 | ModFlee |  | 0x50af25 |  | no |
| 0x1105 | GetAlarm |  | 0x50af95 |  | listed, no case |
| 0x1106 | SetAlarm |  | 0x50b00f |  | listed, no case |
| 0x1107 | ModAlarm |  | 0x50b059 |  | no |
| 0x1108 | GetHello |  | 0x50b0c9 |  | listed, no case |
| 0x1109 | SetHello |  | 0x50b143 |  | listed, no case |
| 0x110A | ModHello |  | 0x50b1c7 |  | no |
| 0x110B | GetInterior |  | 0x50b271 |  | fn |
| 0x110C | GetPCRank |  | 0x50b299 |  | no |
| 0x110D | Drop |  | 0x50b353 |  | call |
| 0x110E | Equip |  | 0x50b378 |  | call |
| 0x110F | RepairedOnMe |  | 0x50b3b0 |  | no |
| 0x1110 | SetFactionReaction |  | 0x50b433 |  | no |
| 0x1111 | ModFactionReaction |  | 0x50b469 |  | no |
| 0x1112 | GetPCCell |  | 0x50b4de |  | fn |
| 0x1113 | GetStandingPC |  | 0x50b5cc |  | listed, no case |
| 0x1114 | GetStandingActor |  | 0x50b5ff |  | listed, no case |
| 0x1115 | HitOnMe |  | 0x50b7c9 |  | listed, no case |
| 0x1116 | HitAttemptOnMe |  | 0x50b82d |  | no |
| 0x1117 | EnableStatsMenu |  | 0x50b8b0 |  | no |
| 0x1118 | EnableInventoryMenu |  | 0x50b8c7 |  | no |
| 0x1119 | EnableMapMenu |  | 0x50b8df |  | no |
| 0x111A | EnableMagicMenu |  | 0x50b8f7 |  | no |
| 0x111B | Say |  | 0x50b94a |  | call |
| 0x111C | SayDone |  | 0x50b9a1 |  | fn |
| 0x111D | AddSpell |  | 0x50ba10 |  | call |
| 0x111E | RemoveSpell |  | 0x50bc73 |  | call |
| 0x111F | GetSpell |  | 0x50be04 |  | fn |
| 0x1120 | RemoveSpellEffects |  | 0x50be6e |  | no |
| 0x1121 | GetSpellEffects |  | 0x50bf72 |  | fn |
| 0x1122 | RemoveEffects |  | 0x50c154 |  | no |
| 0x1123 | Cast |  | 0x50c219 |  | call |
| 0x1124 | ChangeWeather |  | 0x50c354 |  | call |
| 0x1125 | ModRegion |  | 0x50c393 |  | no |
| 0x1126 | EnableNameMenu |  | 0x50b90e |  | no |
| 0x1127 | EnableRaceMenu |  | 0x50b918 |  | no |
| 0x1128 | EnableClassMenu |  | 0x50b922 |  | no |
| 0x1129 | EnableBirthMenu |  | 0x50b92c |  | no |
| 0x112A | CenterOnExterior | COE | 0x5064f9 |  | no |
| 0x112B | PlaySoundVP |  | 0x50605c |  | call |
| 0x112C | PlaySound3D |  | 0x505f23 |  | call |
| 0x112D | PlaySound3DVP |  | 0x5060af |  | call |
| 0x112E | PlayLoopSound3D |  | 0x505f8a |  | call |
| 0x112F | PlayLoopSound3DVP |  | 0x50612d |  | call |
| 0x1130 | FadeOut |  | 0x50c443 |  | call |
| 0x1131 | FadeIn |  | 0x50c486 |  | call |
| 0x1132 | ModCurrentHealth |  | 0x508383 |  | call |
| 0x1133 | ModCurrentMagicka |  | 0x508465 |  | call |
| 0x1134 | ModCurrentFatigue |  | 0x5084cd |  | call |
| 0x1135 | HurtStandingActor |  | 0x50b6aa |  | no |
| 0x1136 | Lock |  | 0x50c54f |  | listed, no case |
| 0x1137 | Unlock |  | 0x50c61a |  | listed, no case |
| 0x1138 | GetEffect |  | 0x50c092 |  | listed, no case |
| 0x1139 | GetRace |  | 0x50c638 |  | listed, no case |
| 0x113A | XBox |  | 0x50c698 |  | no |
| 0x113B | PCJoinFaction |  | 0x50b30b |  | no |
| 0x113C | PCForce3rdPerson |  | 0x50c6c8 |  | no |
| 0x113D | PCForce1stPerson |  | 0x50c6f9 |  | no |
| 0x113E | PCGet3rdPerson |  | 0x50c72a |  | no |
| 0x113F | EnablePlayerJumping |  | 0x509265 |  | no |
| 0x1140 | DisablePlayerJumping |  | 0x509269 |  | no |
| 0x1141 | GetPlayerJumpingDisabled |  | 0x509282 |  | no |
| 0x1142 | EnablePlayerLooking |  | 0x5092db |  | no |
| 0x1143 | DisablePlayerLooking |  | 0x5092f4 |  | no |
| 0x1144 | GetPlayerLookingDisabled |  | 0x509366 |  | no |
| 0x1145 | FadeTo |  | 0x50c4c8 |  | call |
| 0x1146 | GetMasserPhase |  | 0x50c786 |  | no |
| 0x1147 | GetSecundaPhase |  | 0x50c7d8 |  | no |
| 0x1148 | GetAttacked |  | 0x50c82a |  | fn |
| 0x1149 | GetCommonDisease |  | 0x50c87c |  | listed, no case |
| 0x114A | GetBlightDisease |  | 0x50c905 |  | listed, no case |
| 0x114B | EnableVanityMode |  | 0x5093aa |  | no |
| 0x114C | DisableVanityMode |  | 0x5093ae |  | no |
| 0x114D | GetVanityModeDisabled |  | 0x5093c7 |  | no |
| 0x114E | GetDetected |  | 0x50ca03 |  | fn |
| 0x114F | PayFine |  | 0x50ca7d |  | listed, no case |
| 0x1150 | GetTarget |  | 0x50caab |  | fn |
| 0x1151 | StopSound |  | 0x505f6b |  | call |
| 0x1152 | ShowMap |  | 0x50cb10 |  | listed, no case |
| 0x1153 | GetFactionReaction |  | 0x50b49e |  | no |
| 0x1154 | GetHealthGetRatio |  | 0x507695 |  | no |
| 0x1155 | PlayBink |  | 0x50cb2c |  | listed, no case |
| 0x1156 | SetLevel |  | 0x50ccfe |  | no |
| 0x1157 | GetLevel |  | 0x50ccc3 |  | listed, no case |
| 0x1158 | EnableLevelupMenu |  | 0x50b936 |  | no |
| 0x1159 | EnablePlayerFighting |  | 0x509420 |  | no |
| 0x115A | DisablePlayerFighting |  | 0x509424 |  | no |
| 0x115B | GetPlayerFightingDisabled |  | 0x50943d |  | no |
| 0x115C | EnablePlayerMagic |  | 0x509482 |  | no |
| 0x115D | DisablePlayerMagic |  | 0x509486 |  | no |
| 0x115E | GetPlayerMagicDisabled |  | 0x50949f |  | no |
| 0x115F | DontSaveObject |  | 0x50cdaf |  | no |
| 0x1160 | EnableStatReviewMenu |  | 0x50b940 |  | no |
| 0x1161 | GetLocked |  | 0x50cdbb |  | listed, no case |
| 0x1162 | Face |  | 0x50622c |  | no |
| 0x1163 | ForceSneak |  | 0x50cdfb |  | no |
| 0x1164 | ClearForceSneak |  | 0x50ce11 |  | no |
| 0x1165 | GetForceSneak |  | 0x50ce27 |  | listed, no case |
| 0x1166 | Fall |  | 0x507148 |  | no |
| 0x1167 | GetWaterBreathing |  | 0x507cd3 | 11 opcodes | no |
| 0x1168 | SetWaterBreathing |  | 0x508149 | 11 opcodes | no |
| 0x1169 | ModWaterBreathing |  | 0x5087d8 | 11 opcodes | no |
| 0x116A | GetWaterWalking |  | 0x507cd3 | 11 opcodes | no |
| 0x116B | SetWaterWalking |  | 0x508149 | 11 opcodes | no |
| 0x116C | ModWaterWalking |  | 0x5087d8 | 11 opcodes | no |
| 0x116D | GetSwimSpeed |  | 0x507cd3 | 11 opcodes | no |
| 0x116E | SetSwimSpeed |  | 0x508149 | 11 opcodes | no |
| 0x116F | ModSwimSpeed |  | 0x5087d8 | 11 opcodes | no |
| 0x1170 | GetSuperJump |  | 0x507cd3 | 11 opcodes | no |
| 0x1171 | SetSuperJump |  | 0x508149 | 11 opcodes | no |
| 0x1172 | ModSuperJump |  | 0x5087d8 | 11 opcodes | no |
| 0x1173 | GetFlying |  | 0x507cd3 | 11 opcodes | no |
| 0x1174 | SetFlying |  | 0x508149 | 11 opcodes | no |
| 0x1175 | ModFlying |  | 0x5087d8 | 11 opcodes | no |
| 0x1176 | GetArmorBonus |  | 0x507cd3 | 11 opcodes | no |
| 0x1177 | SetArmorBonus |  | 0x508149 | 11 opcodes | no |
| 0x1178 | ModArmorBonus |  | 0x5087d8 | 11 opcodes | no |
| 0x1179 | GetCastPenalty |  | 0x507cd3 | 11 opcodes | no |
| 0x117A | SetCastPenalty |  | 0x508149 | 11 opcodes | no |
| 0x117B | ModCastPenalty |  | 0x5087d8 | 11 opcodes | no |
| 0x117C | GetSilence |  | 0x507cd3 | 11 opcodes | no |
| 0x117D | SetSilence |  | 0x508149 | 11 opcodes | no |
| 0x117E | ModSilence |  | 0x5087d8 | 11 opcodes | no |
| 0x117F | GetBlindness |  | 0x507cd3 | 11 opcodes | no |
| 0x1180 | SetBlindness |  | 0x508149 | 11 opcodes | no |
| 0x1181 | ModBlindness |  | 0x5087d8 | 11 opcodes | no |
| 0x1182 | GetParalysis |  | 0x507cd3 | 11 opcodes | no |
| 0x1183 | SetParalysis |  | 0x508149 | 11 opcodes | no |
| 0x1184 | ModParalysis |  | 0x5087d8 | 11 opcodes | no |
| 0x1185 | GetInvisible |  | 0x507cd3 | 11 opcodes | no |
| 0x1186 | SetInvisible |  | 0x508149 | 11 opcodes | no |
| 0x1187 | ModInvisible |  | 0x5087d8 | 11 opcodes | no |
| 0x1188 | GetSoundPlaying |  | 0x505e82 |  | fn |
| 0x1189 | PayFineThief |  | 0x50ca94 |  | no |
| 0x118A | GetPCSneaking |  | 0x507870 |  | listed, no case |
| 0x118B | GetPCRunning |  | 0x50789c |  | listed, no case |
| 0x118C | GetPCJumping |  | 0x5078c8 |  | listed, no case |
| 0x118D | GetScale |  | 0x5078f4 |  | fn |
| 0x118E | SetScale |  | 0x507929 |  | call |
| 0x118F | ModScale |  | 0x50794a |  | call |
| 0x1190 | GetWaterLevel |  | 0x507979 |  | fn |
| 0x1191 | SetWaterLevel |  | 0x5079b0 |  | no |
| 0x1192 | ModWaterLevel |  | 0x507a00 |  | no |
| 0x1193 | EnableLevitation |  | 0x507a44 |  | no |
| 0x1194 | DisableLevitation |  | 0x507a76 |  | no |
| 0x1195 | PlaceItem |  | 0x509ab0 |  | no |
| 0x1196 | PlaceItemCell |  | 0x509c0c |  | no |
| 0x1197 | GetWeaponType |  | 0x507b4f |  | no |
| 0x1198 | GetArmorType |  | 0x507ba5 |  | no |
| 0x1199 | HasItemEquipped |  | 0x507c24 |  | no |
| 0x119A | ForceRun |  | 0x50ce79 |  | no |
| 0x119B | ClearForceRun |  | 0x50ce8f |  | no |
| 0x119C | GetForceRun |  | 0x50cea5 |  | listed, no case |
| 0x119D | ForceJump |  | 0x50cee3 |  | no |
| 0x119E | ClearForceJump |  | 0x50cef9 |  | no |
| 0x119F | GetForceJump |  | 0x50cf0f |  | no |
| 0x11A0 | ForceMoveJump |  | 0x50cf4c |  | no |
| 0x11A1 | ClearForceMoveJump |  | 0x50cf62 |  | no |
| 0x11A2 | GetForceMoveJump |  | 0x50cf78 |  | no |
| 0x11A3 | GetCollidingPC |  | 0x50cfca |  | listed, no case |
| 0x11A4 | GetCollidingActor |  | 0x50d02b |  | listed, no case |
| 0x11A5 | HurtCollidingActor |  | 0x50d0c9 |  | no |
| 0x11A6 | AddToLevCreature |  | 0x509ddf |  | no |
| 0x11A7 | RemoveFromLevCreature |  | 0x509e1d |  | no |
| 0x11A8 | AddToLevItem |  | 0x509e5b |  | no |
| 0x11A9 | RemoveFromLevItem |  | 0x509e99 |  | no |
| 0x11AA | SetJournalIndex |  | 0x5088dc |  | call |
| 0x11AB | SetDelete |  | 0x50c521 |  | call |
| 0x11AC | GetSquareRoot |  | 0x506bf3 |  | fn |
| 0x11AD | ExplodeSpell |  | 0x50c17d |  | call |
| 0x11AE | GetWeaponDrawn |  | 0x50d1d8 |  | listed, no case |
| 0x11AF | GetSpellReadied |  | 0x50d1ee |  | listed, no case |
| 0x11B0 | GetPCVisionBonus |  | 0x50756d |  | no |
| 0x11B1 | SetPCVisionBonus |  | 0x508183 |  | no |
| 0x11B2 | ModPCVisionBonus |  | 0x50818c |  | no |
| 0x11B3 | BecomeWerewolf |  | 0x50d212 |  | no |
| 0x11B4 | UndoWerewolf |  | 0x50d376 |  | no |
| 0x11B5 | IsWerewolf |  | 0x50d3c9 |  | no |
| 0x11B6 | GetWerewolfKills |  | 0x50d41b |  | listed, no case |
| 0x11B7 | TurnMoonRed |  | 0x50d473 |  | no |
| 0x11B8 | TurnMoonWhite |  | 0x50d48d |  | no |
| 0x11B9 | SetWerewolfAcrobatics |  | 0x50d4a7 |  | no |
| 0x11BA | PlaceAtMe |  | 0x5097ea |  | call |
| 0x11BB | GetPCInJail |  | 0x50d4f5 |  | listed, no case |
| 0x11BC | GetPCTraveling |  | 0x50d54f |  | listed, no case |
## 2. Functions the Preview implements: the game's behavior, and the differences

Conventions. "Ref" is the executing reference (the script's own object); a start/global script has none. "Actor" means the ref's base is NPC_ or CREA and it has a live actor attachment (prelude 0x505770-0x50582e: ESI = actor attachment of the ref for either type; EBX = the same for NPC only). "Node" is the ref's 3D object (ref+0x10); EDI in the dispatcher. Operands arrive in dispatcher globals: the first record/id operand at 0x7ce6f8, the first float at 0x7cebac, the first int at 0x7cebb4, the second int at 0x7cebb8, up to ten numeric arguments plus kind bytes for MessageBox. `ref->` rebinds the executing ref before the call (r12 row 21). A case that simply does nothing when its precondition fails is written "nothing". Items marked (m) are medium confidence (read, not every callee decoded); the rest are read directly in the case body.

### 2.1 Time, flow, scripts, events

- **GetSecondsPassed** 0x507103. Float at world+0x2c (dt, capped at 0.2 s by the frame timer; r22). No ref needed. Preview: same (cap 0.2). Matches.
- **GetCurrentTime** 0x5070cd. Float hour from the world time object (+0x34), same field as GameHour. Preview: reads the page's hour. Matches.
- **MenuMode** 0x5074de. Byte at world+0xd6 as 0/1. Preview: 1 for a MessageBox with buttons or the Dialogue window's In game tab only. Game: any menu. Minor.
- **CellChanged** 0x50748c. The data handler's cell-changed byte (0x50e4d0) as 0/1, same for every script that frame. Preview: per-run scene compare, true on a script's first run. Minor.
- **OnActivate** 0x5072af. Needs a ref (else 0). Returns event bit 2 of the ref's type-9 attachment, then clears bits 1 and 2. Preview: read and clear of `_activate`. Matches.
- **Activate** 0x507268. Needs a ref. Sets event bits 1 and 2 on it, then runs the object's real activation routine (0x4e9610, a 6.8 KB function) with the activator taken from the same attachment (0x4e5650; the player unless something else was recorded), then clears bit 2. So `Activate` opens the door, takes the item, opens the container or starts the dialogue, and the same script's `OnActivate` reads 0 afterwards (bit 2 cleared; bit 1 may linger). Preview: only sets `_activate = true`, which makes `OnActivate` fire on the next call: an Activate/OnActivate pair loops forever and nothing real happens. DIFFERENCE (medium-high impact for door/lever scripts; real activation is out of reach of the Preview, but the flag should not be set for the same ref: clear it the way the game does, and log "Activate: the game runs the object's activation here").
- **StartScript** 0x5073e9. Appends the script record to the world's global list (end) unless the record is already in it; marks the entry via vfunc +0x14(1). No type check, no restart, no message. Same frame pass reaches it (r12 row 19). Preview: same. Matches.
- **StopScript** 0x507401. Unlinks the entry (list cursor repaired if it was current); not in list: nothing. Locals persist in the record. Preview: same (`_kept`). Matches.
- **ScriptRunning** 0x507418. 1.0 if the script record is in the global list, else 0. A missing operand falls back to the "M" remote-script operand slot (0x7ce6fd/0x7ce6ff); empty: 0. Preview: `globalRun.has`. Matches.
- **AddTopic** 0x507550. Adds the topic (operand 0x7ce6f8) to the player's known-topic list (0x56a470: duplicates are ignored; a new topic is inserted before the first known topic that contains it, else appended). No message. Preview: set insert; order not modeled. Matches in effect.
- **Random** 0x507531. GameRand(0) (CRT rand) signed-mod n (IDIV): n = 0 faults, negative n gives 0..|n|-1, n > 32768 never reaches the top. Preview: same (r22). Matches.
- **GetButtonPressed** 0x505d78. Returns the single global cell DAT_007b88c0 (-1 if none); when it is not -1 the cell is reset to -1 by the read (0x5f2170). Whichever script reads first gets the press. Preview: per-script `_button`. Minor.
- **GetSquareRoot** 0x506bf3. Float argument; >= 0: sqrt (0x50dff0); negative: -1.0. (The expression evaluator rejects non-locals and negatives before this point; r22.) Preview: throws for non-local or negative (r22). Matches.
- **GetJournalIndex** 0x5088f3. Reads the topic record's stored journal index (0x50e030) as an int. Preview: map lookup, default 0. Matches.
- **Journal** 0x50886c. Operands topic (0x7ce6f8) and index (0x7cebb4). Calls 0x4b2f80 (add the journal entry whose INFO has exactly that index; the topic's index is raised to the value when higher) with the executing actor, or the player when the script has no actor. If it returns true and the Dialogue window (menu id 0x7d3442) is not open, shows game message setting 0x1e0 ("journal updated"). Preview: raises only, no entry, no message. Minor (r12 row 32 knew this).
- **SetJournalIndex** 0x5088dc. Writes the index straight into the topic (0x50f8b0): up or down, no entry, no message. Preview: same. Matches.
- **Choice** 0x508814. Passes the rest of the line to the choice-label parser (0x5bfee0) with no check that the script is a dialogue result; sets the dialogue choice list. Preview: logs only. Matches in effect (r10).
- **MessageBox** 0x50584e. Reads up to ten numeric arguments (each variable kind, global or local, converted to a double) and formats the text with the C sprintf into the shared buffer 0x7c6568, so every `%` conversion sees a double: `%g`, `%f`, `%.0f` work and `%d` prints garbage. Up to nine button strings follow (count at 0x7cebc8). No buttons: shows a plain message (0x5f90c0). Buttons: opens the message box with the labels (0x5f1aa0); scripts do not wait; the press lands in the GetButtonPressed cell. Also records the text in a history call (0x40be50). Preview: formats `%d` as a number (wrongly friendly), no count limit. DIFFERENCE (low): warn on `%d`.

### 2.2 Object state and position

- **GetDisabled** 0x5091a9. With a ref: ref flag 0x800 (0x50e3b0). Without a ref (start script): bit 0 of byte +0xc of the script instance (the same bit Enable/Disable write for such scripts). Preview: `disabled` set by scene key. Matches (the no-ref case is not modeled).
- **Enable** 0x508feb. Clears bit 0 of the script instance byte. With a ref: marks the ref modified (vfunc +0x14) unless DontSaveObject ran earlier in this run (byte 0x7cebdd); clears ref flag 0x800. Then acts only if the node exists: node vfunc +0x54 (hidden?) true: unhide (+0x50(0)); by base type: NPC_/CREA: re-attach the actor to the AI manager (0x5636a0) and refresh it; LIGH: re-register the light in the cell (0x485e40, 0x485b00) then refresh (0x488950); any other: refresh only. No node (cell not loaded / ref not realized): only the flags change. Preview: set removal plus dirty scene. Matches visually.
- **Disable** 0x5090db. Sets bit 0 of the instance byte. With a ref: marks modified unless DontSaveObject; if an actor: actor vfunc +0x70(0); sets flag 0x800; detaches the ref's 3D (0x4eba00); for base types whose vfunc +0x50 reports something (lights/sounds sources) removes the sounds the ref plays (0x48c0d0), so loop sounds on a disabled ref stop; then hides the node (vfunc +0x50(1)) if not already hidden and, for actors, removes it from the AI manager (0x5637f0). Preview: set add, loops stop by `loopsFrame`. Matches.
- **SetDelete** 0x50c521. Ref required. Argument nonzero: set ref flag 0x20 (deleted); zero: CLEAR it. Always marks the ref modified. It does not detach the 3D or disable the ref; deleted refs stop running their script (0x4e7170 returns at once on flag 0x20) and are freed by RunObjectScripts when nothing references them (r22 row 26). Preview: nonzero argument disables and deletes at once; zero argument does nothing. DIFFERENCE (low): `SetDelete 0` should undelete; the immediate hiding is the Preview's choice.
- **GetPos** 0x506c3e. Needs the node (else 0). Reads the node's translation (node+0x30..0x38). Preview: posOf (moved or placed position). Matches (the node is where scripts left it).
- **SetPos** 0x506cbe. Needs the node. Sets one axis of the node translation, copies the vector into the ref's stored position (ref+0x38), updates the node's world transform (0x6eb000) unless the ref has an animation controller; no collision, no cell change, works for any ref including actors. The player is not special-cased here. Preview: skips the player. Minor.
- **GetAngle** 0x506dd2. Reads the ref's rotation vector (type-10 attachment, else the ref's stored one; 0x4e58f0) for X/Y/Z, times 57.29578 (degrees). Needs no node. r34: unpatched game reads the ref's own rotation even for actors. Preview: same (r34). Matches.
- **SetAngle** 0x506e55. Writes one axis (degrees to radians) into the ref's rotation vector (0x4e5970), then rebuilds the node's rotation matrix from the ref (0x4e8450, 0x50e020) and shares the tail of Move (0x50677b: the object registers with the mob manager when it is a plain world object). Preview: sets rot and remembers it for actors (r34). Matches.
- **GetStartingPos / GetStartingAngle** 0x506d60 / 0x506ee5. Need a ref. Read the reference's stored placement block (ref+0x28: position at +0x10..+0x18, rotation at +0x4..+0xc), the same block that Position and SetPos write; angle times 57.29578. So after a script moves the ref with Position/SetPos these return the NEW place, not the original. Preview: the base placement (`t.base.pos`), unchanged by scripts. DIFFERENCE (low-medium): after Position/SetPos the game's "starting" values follow the script (I did not decode Move/MoveWorld's effect on that block; they write the node and register with the mob manager). (m)
- **GetScale / SetScale / ModScale** 0x5078f4 / 0x507929 / 0x50794a. Ref required. Through ref vfunc +0x120 (get) and +0x124 (set, with a second argument 0). Set and Mod then end in the shared "mark modified" tails (0x507218, 0x50c5fb). Preview: map of scale; Mod adds. Matches. (No clamp read here; the setter itself was not decoded.) (m)
- **Position** 0x5062b8. Needs a ref. Player: teleports within the cell (0x45cef0 with the new position and the current rotation). Otherwise: finds the ref's cell; if it is an exterior cell and the new X/Y fall outside it (8192-unit grid: coordinate >> 13) the exterior cell for the new grid square is looked up (0x4baa10); calls the placement routine 0x50edd0 with that cell, the vector and the angle. That routine writes position and Z rotation (degrees to radians, wrapped to 0..2 pi) into the ref's stored block, rebuilds the node, moves the ref between cells (0x4dc030) when the cell differs, re-attaches an actor to the AI (0x5636a0) and resets its AI state; levelled-creature refs (LEVC) follow. X and Y rotation are left alone. Preview: sets pos and rot [0, 0, z] (resets X/Y rotation), no cell change, skips the player. DIFFERENCES (medium): (1) the Preview zeroes X/Y rotation; (2) the player is ignored; (3) a Position across an exterior cell border does not change cells (cosmetic in the Preview).
- **PositionCell** 0x5063b3. As Position plus the cell name. Player: teleports to that cell (0x45c970). Otherwise the target cell is the ref's current cell if its name equals the argument (case-insensitive), else the interior cell by that name (0x4ba9b0); no such interior and the ref's cell does not match: nothing at all. Exterior destination: the grid square of the new coordinates picks the cell. Preview: same as Position; the cell name is only logged, so an unknown cell name still moves the object. DIFFERENCE (medium): game ignores the call when the cell name is neither the ref's cell nor an existing interior.
- **Move** 0x506526. Needs the node. Displacement along the ref's own axis (the node's local X/Y/Z basis) of speed x dt (dt = world+0x2c). An actor: the vector is added to the actor's instant-velocity accumulators (0x55ea90: the actor's movement system applies it, with collision, next update); the call returns. A non-actor: moves the node, copies the position, and when it is a door/container/activator/static (0x4f7210 style test, non-persistent) registers it with the mob manager so the move is kept (0x563a20). Preview: moves directly for everyone. Minor (no collision for actors in the Preview).
- **MoveWorld** 0x5067da. Needs the node. World axes: X and Y move by speed x dt; Z moves by speed + dt (the unpatched bug, r34). Then the same tail as Move for non-actors; actors have no velocity path here (position set). Preview: same (r34). Matches.
- **Rotate** 0x5068e6. Needs the node. Adds speed x dt (degrees to radians) to one axis of the ref's own rotation vector (type-10 attachment), wraps it into 0..2 pi by repeated subtraction, rebuilds the node matrix, updates the scene graph unless the ref has an animation controller; plain world objects register with the mob manager. Preview: adds and does not wrap. Minor.
- **RotateWorld** 0x506ac4. Builds a new matrix by turning the node's CURRENT matrix about the world axis by speed x dt and writes it to the node; the ref's stored rotation vector is not updated. Preview treats it like Rotate. Minor (order of rotations differs for compound turns; GetAngle after RotateWorld still shows the old stored angle in the game).
- **SkipAnim** 0x507237. Needs a ref with an animation controller; calls 0x46c850(controller, 0xffff) which skips the running animation groups ahead. Preview: no-op. Minor.
- **PlayGroup / LoopGroup** 0x507166 / 0x5071bf. Need a ref with an animation controller (else nothing). For an actor first calls 0x50f840(actor, flag) with the module byte 0x7a91c0 (0 in the unpatched game) and then makes ONE request on slot 0x7a91c0 (the lower body; r37 section 1). LoopGroup passes the loop count; PlayGroup passes -1. LoopGroup marks the ref modified (unless DontSaveObject); PlayGroup ends in the shared tail 0x50c5fb. I did not decode what the optional flag argument does inside 0x470ae0 (the case does not read the flag operand at all as an integer; the group operand slot 0x7cebe0 is passed through). Preview: flag 0/1/2 queue/at-once/loop handling from the docs. DIFFERENCE (open, medium): the flag semantics are not visible in the case.
- **GetWaterLevel** 0x507979. The current (player's) cell's water height (0x4e28b0; r37: an interior's stored water height, 0 for exterior). Preview: renderer water z. Minor.
- **GetPCCell** 0x50b4de. Operand is a cell record. Compares the player's CURRENT cell name with the operand's name by strnicmp over the length of the operand's name (prefix match); returns 1.0 on a match. Preview: true when ANY loaded cell's name starts with the argument. DIFFERENCE (medium): only the player's cell counts in the game (the Preview's streaming loads neighbors).
- **GetInterior** 0x50b271. The current cell's interior flag (cell+0x18 bit 0). Preview: centre kind. Matches.
- **GetCurrentWeather** 0x50c408. The weather controller's current weather index (0x4424e0). Preview: select index. Matches if the select order is the game's (0..9).
- **ChangeWeather** 0x50c354. Operands region record and int; an int outside 0..9 does nothing; otherwise sets that REGION's weather (0x4812f0) and marks the region modified (unless DontSaveObject). It changes the player's weather only when the player is in that region. Preview: changes the page weather dropdown regardless of region; also implements `ForceWeather`, which is not in the game's table. DIFFERENCE (low-medium): compare the region with the scene's region; drop ForceWeather or label it.
- **FadeIn / FadeOut / FadeTo** 0x50c486 / 0x50c443 / 0x50c4c8. Seconds are the float operand; FadeTo takes int percent then float seconds and fades to percent x 0.01 (constant 0x746608). They call the world's screen fader (0x4092b0 / 0x4092d0 / 0x409290) and write a debug line. No wait. Preview: same arguments. Matches.

### 2.3 Sound and music

Shared facts: the sound record is operand 0x7ce6f8 (a null operand: nothing). The sound manager is the object at 0x7c67e0; the settings block (world+0x34) holds two volume bytes (+0x290, +0x298) whose product is divided by 250 to give the master volume the VP forms hand on.

- **StreamMusic** 0x50621a. Passes the file operand to 0x45c930 (streams a music file). Preview: plays through its music volume. Matches.
- **PlaySound** 0x505f00. Plays the record at volume 1.0 pitch 1.0 (flag 1) through 0x510a40: a 2D sound, no ref needed. Preview: same.
- **PlaySoundVP** 0x50605c. Same call but with the PITCH operand (second float, 0x7cea4c) and the settings-derived volume; the VOLUME operand (first float) is never read (the Code Patch's fix 103; r37). Preview: ignores both (full volume, normal pitch). DIFFERENCE (low): the pitch operand should apply (playbackRate) and the volume stays ignored.
- **PlaySound3D / PlaySound3DVP** 0x505f23 / 0x5060af. The sound plays AT a ref: the executing ref when its node exists, else (a dialogue-result context, flag 0x7cec18) the speaker ref 0x7cebf0; nothing when neither exists. 3DVP forwards the pitch operand and the settings volume, ignoring the volume operand. Preview: plays 2D when the script has no ref. DIFFERENCE (low-medium): global scripts' PlaySound3D should do nothing; 3DVP pitch unused.
- **PlayLoopSound3D / PlayLoopSound3DVP** 0x505f8a / 0x50612d. Same ref choice. Starts the loop ONLY if the player is closer than 2048 units to that ref (distance from player+0x38 to the ref); the VP form scales the settings volume by the VOLUME operand (this one is honored) and passes the pitch. The check runs on every call, so a script that calls it each frame starts the loop when the player walks into range. Preview: starts at any distance (the panner attenuates). DIFFERENCE (low): add the 2048-unit start condition; honor VP pitch.
- **StopSound** 0x505f6b. Operand sound: null does nothing; else 0x48c0d0(sound, ref) removes the sound (and per r37 every voice/one-shot on the ref) from the three playing lists. The ref may be null (then removes by sound only). Preview: loop plus one-shots by key. Matches (r37).
- **GetSoundPlaying** 0x505e82. Needs the ref with a node (or the dialogue speaker); operand sound else 0 (also when the ref has none); 1.0 when the playing lists hold that sound on that ref (0x48bbd0). Preview: `soundOn`. Matches; the Preview treats a ref without node as present.
- **Say** 0x50b94a. Operand 0x7ce6f8 is the voice file (a string), operand 2 the subtitle text. The subtitle shows only when the settings flag world+0x344 (a game option) is on (0x5f90c0). The voice is queued as a temporary sound on the executing ref (AddTmpSound 0x48c2b0, volume 1.0). Preview: always logs the text; voice at the speaker. Minor: honor the subtitles option.
- **SayDone** 0x50b9a1. Needs a ref (else 0). The ref's animation controller must exist: if it does not, the script is KILLED with the message `SayDone needs to have animation on "<id>"` (string 0x7b045c, via 0x4fd9c0). With a controller: 1.0 exactly when the actor's voice-position float (actor+0x2ec) is -1.0 (r37), else 0. Preview: playing map. DIFFERENCE (low): the game kills the script when the ref has no animation (statics, lights...).

### 2.4 Items, spells, actor statistics

- **GetItemCount** 0x50abbe. Needs a ref whose base is NPC_, CREA or CONT, and the ref must not have flag 0x2000 (0x50e3a0: a flag I could not name); finds the stack by item id in the base's inventory (0x49a6c0, case-insensitive on ids, or by record pointer when the container holds records) and returns the absolute value of the stack count (a negative stack is a "fixed" stack; r22). Not found: 0. Preview: Map lookup; the sign rule is not needed. Matches.
- **AddItem** 0x508b54. Needs a ref whose base is NPC_, CREA or CONT (else nothing). Calls the base's add vfunc +0x150 with the item and the signed int count (r22: count 0 adds 1 and logs "Count of 0 not allowed on items"; a negative count adds |n| and flips the stack sign). No levelled-list resolution (the Code Patch's fix 174). For the PLAYER: refreshes the inventory UI and, only when the Dialogue window is open, shows the notification (game settings 0x239 "X added" / 0x23a "N X added"). For an NPC and an ARMO or CLOT item: re-runs the NPC's equipment choice (base vfunc +0x110, 0x4e8b50). Preview: |n| rule, no messages, no auto-equip. Matches the count rules (r22); the auto-equip is not modeled (the NPC would put on a worn item it was given).
- **RemoveItem** 0x508d06. Needs a ref. Finds the stack (0x496dd0) then calls remove-one (0x4965d0) `count` times; count <= 0 does nothing; removing more than carried just stops. NPC/CREA: equipment refresh (0x4e8b50, animation update). Player: UI refresh and, with the Dialogue window open, a message (settings 0x23b / 0x23c). Preview: Map decrement clamped at 0. Matches.
- **Drop** 0x50b353. Actor only (ESI). Calls 0x52c460(actor, item, 0, count, 1): the actor drops that many of the item into the world (the item must be carried; the actor's equipment is updated). Containers do nothing. Preview: reduces the Map like RemoveItem and places ONE ref even for n > 1, and works for containers. DIFFERENCE (low): place n refs (or one stack), actor only.
- **Equip** 0x50b378. Actor only. Looks up the item in the actor's inventory (0x521610 then the inventory 0x50f620/0x4997a0) and equips it through 0x52c770 (the same helper the AI uses; the Preview's note "EquipNpcLight" is the existing name). Preview: logs only. DIFFERENCE (low, visual only for actors with meshes).
- **AddSpell / RemoveSpell** 0x50ba10 / 0x50bc73. Actor only; the operand must be a SPEL record. AddSpell: nothing when the actor's list already has it, or when the actor's race (or, for the player, birthsign) spell list already contains it; else adds it (0x4ac880). Spell type 1..4 (ability, blight, disease, curse): applies the effects at once (CreateActiveSpell 0x454a60; the player's Dialogue window gets a UI refresh); type 5 (power) and type 0 only the UI. RemoveSpell: removes it from the list, cancels any active effect whose source is that spell, refreshes the UI. Preview: Set add/delete plus `abilityChange`. Matches broadly; the race/birthsign dedupe is not modeled.
- **GetSpell** 0x50be04. Actor only; operand must be a SPEL else 0; 1.0 when the actor's own spell list (0x52b3d0: for NPCs via base +0x6c then +0xdc; races and creatures differ) contains the record. Preview: Set lookup. Matches.
- **GetSpellEffects** 0x50bf72. r37: only a spell record, only effects in force from a spell (0x50fc20 source id, type 1); the Preview also counts a spell the actor merely knows. DIFFERENCE (low, already open in r37).
- **Cast** 0x50c219. Needs a ref. Operand 1 SPEL, operand 2 an NPC_/CREA record id (else nothing). The target is the player ref when the id is the player's, else the loaded ref of that id (or the first placed ref found by id, 0x431170/0x4b90f0). If the executing ref is an actor: it must be active and enabled (0x50f5f0), then 0x52b220(actor, spell, 1) starts the cast and 0x52f790 sets the target actor. If it is not an actor (a trap, a door): an active spell is created directly (0x454a60) with strength 100.0 and the target ref. Preview: uses the bolt model (cast on named target). Matches broadly; non-actor casters and the "active and enabled" test are not modeled.
- **ExplodeSpell** 0x50c17d. Needs a ref and a SPEL operand. Actor: starts the cast and targets itself; non-actor: active spell on the ref at strength 100.0. Preview: lands on the caster. Matches.
- **GetHealth** 0x507640. Actor: current value of the health stat (vtable slot 0 of the stat at actor+0x2b4). No actor but a ref: the base object's vfunc +0xa8 (an item's condition/health). Preview: hp or 0. DIFFERENCE (low): items return their health.
- **GetMagicka / GetFatigue** 0x5076e5 / 0x50771f. Actor only; current stat value. Preview: mp/fp. Matches.
- **SetHealth** 0x507dc1. If the ref's base is an item with health it sets the base's health (vfunc +0xa4) and marks it modified (skipped in verbose-error mode). Actor: sets BASE and CURRENT to the value (0x401290 writes both); if the new current is <= 0 and the actor is not already dead the game kills it (death animation 0x53f120, combat ends, voice line). Player: the HUD bar updates. **SetMagicka/SetFatigue** same without the death part. Preview: sets hp and max; hurt() kills at 0. Matches.
- **ModHealth / ModMagicka / ModFatigue** 0x508258 / 0x508338 / 0x50835e. Actor only: add the float to the base (clamped at 0, no upper clamp) through 0x401060 (the current moves with it (m)); health <= 0 kills as SetHealth. Preview: max += v and hp += v. Matches (m).
- **ModCurrentHealth / ModCurrentMagicka / ModCurrentFatigue** 0x508383 / 0x508465 / 0x5084cd. Actor only: StatAddDelta on the CURRENT value (clamped to 0..base); health <= 0 kills; fatigue goes through the knockout machinery (OnKnockout). Preview: hp = min(max, hp + v), no lower clamp (hurt() handles the kill). Minor.
- **Resurrect** 0x509ed7. Needs an actor and a ref that is not disabled; calls 0x529af0(actor, 0) then 0x55ffc0 (re-enter the world's AI). Preview: sets alive with full health and the pose upright. Matches in effect.
- **GetDeadCount** 0x50ac74. Reads the world's kill tracker (world+0x60, 0x55d900) by actor id: the count of that id killed so far, updated at every actor death (FinishActorDeath calls 0x55d820), saved with the game; arg missing falls back to the operand slot. Preview: counts currently dead loaded actors with that id. DIFFERENCE (low-medium): the game's count survives cell changes and includes kills out of view.
- **OnDeath / OnMurder** 0x50a2ec / 0x50a340. Read-and-clear event bits 0x10 / 0x40 of the ref's event attachment. FinishActorDeath (0x523aa0) sets 0x10 on every death and 0x40 only when the actor's "killer kind" byte (actor+0x224) was 3. Preview: both fire on any death. DIFFERENCE (medium): OnMurder should require a murder kill (set when the killer kind is 3; the PC killing a non-hostile is the case I would expect, not decoded here).
- **GetAttacked** 0x50c82a. Actor flag bit 17 (0x50f660). StartCombat also sets it on its target (see below). Preview: `A.attacked`. Check StartCombat.
- **GetTarget** 0x50caab. Actor only; operand ref must be an actor; 1.0 when the actor's current combat target (actor+0x20 via 0x50f630) is that ref's actor. Preview: same. Matches.

### 2.5 Placement, AI, combat, dialogue

- **PlaceAtMe** 0x5097ea. Needs a ref and a count > 0 (signed int; 0 or less: nothing; no upper cap). For each copy: builds a new reference for the base id (0x4e4510), positions it relative to the executing ref by distance and direction 0..3 (0x45d960), registers it in the PLAYER's current cell (0x4dc030 on 0x48e350's cell, not the ref's cell), gives it a script instance (0x4e7050) so its script runs, and for an NPC or creature re-attaches the AI and enables it. Preview: the placed refs go to `cellOf(at)` and the page caps count at 20. DIFFERENCES (low): the game's cell is the player's current cell; no cap; the new ref's script starts.
- **PlaceAtPC** 0x50994e. Same with the player as the anchor (len 354 bytes; not re-read line by line beyond the count test, r12 row 34). Preview: same code path. Matches (m).
- **ForceGreeting** 0x509f09. Actor only. If 0x50f6a0(player) is true the greeting is picked only when 0x50e7b0(...) succeeds, else directly; PickGreetingResponse(actor) runs with the dialogue context saved and restored around it (0x7cebb0, ref field +0x3c). Effect: the actor starts the greeting dialogue with the player. Preview: flash and open the Dialogue window when the Editor has it. Matches in effect.
- **GetDistance** 0x505da4. Needs a ref. The target is the operand ref (or the 'M'-slot ref); a null target gives FLT_MAX. The cell of each end is the player's cell for the player, else the ref's own cell (0x4eb670). The distance (3D, from the stored positions at +0x38..+0x40) is computed when the target exists and (either cell unknown, or both exterior, or the same interior); different interiors or interior vs exterior give FLT_MAX (3.4028235e38). Preview: same (r12 row 23). Matches.
- **GetLineOfSight** 0x50ab1d. Both ends must be ACTORS (the executing ref's actor attachment, and the operand ref's); a non-actor on either side gives 0. HasLineOfSight (0x53b200) is run between the two actors' eye positions (each actor's float at +0x2c is passed as the eye height). Preview: `los(t, target)` for any object. DIFFERENCE (low): static targets give 0 in the game.
- **GetDetected** 0x50ca03. The subject is the operand ref's actor (or, with no operand, the executing actor); non-actors give 0. Returns 1 when ANY other actor in the loaded AI list that is awake, not an ally of the subject, in the same cell group, with line of sight, wins the sneak detection roll against it (0x570a60 / RollSneakDetection); the roll is random per call. Preview: the operand sees the executing ref when LOS and within 2000 units (deterministic, and the direction reversed: the game tests whether the named actor is detected by others). DIFFERENCE (medium): semantics reversed and non-deterministic in the game. (m on the exact exclusion tests.)
- **GetStandingPC / GetStandingActor**: not in the Preview (see 3).
- **StartCombat** 0x5072ee. Operand 7ce6f8 must be a placed reference (record type 'REFR') whose base is NPC_ or CREA, the executing ref's actor must exist and the target's actor attachment must exist. If the actor is already in combat and the target is already in its enemy list: nothing. Else: sets the actor's group alert state to 1 (0x556e50); if the TARGET's alert state is -1 or 0, sets the target's alert to 0 and sets its ATTACKED flag (0x50f670), so `GetAttacked` becomes 1 on the target; then AddEnemy(actor, target). Preview: enemyAdd only. DIFFERENCE (low): set `target.attacked` when it was calm.
- **StopCombat** 0x5073c6. Actor only; only when the actor's in-combat flag (bit 16) is set; ends combat for every actor in the actor's ally group that is in combat, and for the allies of the actor's current target (0x5564f0; r39_settle). Preview: same. Matches.
- **GetCurrentAIPackage** 0x50a9f6. -1 when there is no package. Loaded actor: the type field (+0x10) of the actor's active package wrapper (wrapper list at actor+0xc8, 0x564df0). Not loaded (no actor attachment): the first word of the base object's package (vfunc +0x178) = the package class code: Travel 1, Wander 2, Escort 3, Follow 4, Activate 5 (the constructors in the AI* cases). The loaded-actor numbering was not decoded; the Preview uses wander 0, travel 1, escort 2, follow 3, activate 4. DIFFERENCE (open): check the loaded-actor numbering against the wrapper constructor (not found in this pass); the page's `AI` table is the thing to verify.
- **GetAIPackageDone** 0x50aa84. Loaded actor: the active package wrapper's "done" byte (+0x30, 0x564e10), 0 when there is no wrapper entry; not loaded: 1 when the base has no package. Preview: done flag of its own AI. Matches broadly.
- **AIWander / AITravel / AIEscort / AIFollow / AIActivate** 0x50a93d / 0x50a8aa / 0x50a3d8 / 0x50a62b / 0x50a36a. Build a package object (Travel 1: position and a repeat byte; Wander 2: range, duration, time-of-day, up to the idle chance bytes; Escort 3 / Follow 4: duration, destination, target id; Activate 5: target ref and a flag byte) and hand it to the base object's SetAIPackage (vfunc +0x17c with the executing ref) when the ref's base is NPC_ or CREA. 0x49f090: it REPLACES the one package slot of the base object (base+0x88; the old one is freed) and, if the actor is loaded, points its controller at it. Nothing is added to the record's package list. Preview: `ai()` per actor. Matches in effect. AIEscortCell / AIFollowCell are not in the Preview.
- **Resurrect, GetDisabled**: above.

### 2.6 Things in the Preview's tables that are not in the game's opcode table

`forceweather` (not a game function; the table has ChangeWeather only), `getlos` (only the alias is known to the Preview: GetLineOfSight, the full name, is missing from its EXPR/WORDS tables), `cow` (not in the 445-entry table nor in the CS console words of r22; the table has COC/CenterOnCell and COE/CenterOnExterior), `ispcwerewolf` (the game's name is IsWerewolf), `onpcadd` / `onpcdrop` / `onpchitme` / `onpcsoulgemuse` / `onrepair` / `onpcequip` are not opcodes 0x1000-0x11BC (they are script-event variables, outside this catalogue). Names listed in STMT/EXPR but with no `call` / `fn` case (so they log "not run in the preview"): getlocked, getstandingpc, getstandingactor, getpcrunning, getpcsneaking, getpcinjail, getplayercontrolsdisabled, geteffect, getrace, onknockout, getlevel, getcommondisease, getblightdisease, getwerewolfkills, getpcfacrep, getfight, getflee, gethello, getalarm, getweapondrawn, getspellreadied, getforcesneak, getforcerun, getresistmagicka, getcollidingpc, getcollidingactor, getpcsleep, getpctraveling, getstrength, getspeed, getpcjumping, hitonme; statements lock, unlock, setatstart, setfight, setflee, sethello, setalarm, enableplayercontrols, disableplayercontrols, togglesky, showmap, centeroncell, coc, wakeuppc, playbink, modpcfacrep, setpccrimelevel, modpccrimelevel, payfine, gotojail (these are the cheapest to add: see section 3).

## 3. Functions the Preview does not implement (one line each, game behavior)

Ordered by opcode. `*` marks one that the page's tables already parse (it runs as "not run in the preview"). The cheapest to add are the flag/state getters on the player and the Lock/Unlock pair; see section 5.

- 0x1010 **SetAtStart***: Puts the ref back at its starting data: rebuilds the node from the stored position and rotation vectors and refreshes the scene graph (0x4e59f0/0x4e59a0 copies).
- 0x1013 **CellUpdate**: No interpreter code: the case address leads to the default path (message "Need to add RunFunction code for ..."); using it kills the script (r12 row 17). Not in the Preview's tables.
- 0x1023 **GetStrength***: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1024 **SetStrength**: Actor: base and current attribute set to the value (0x401290); Strength also recomputes capacity (0x527bc0); the player's stats UI refreshes.
- 0x1025 **ModStrength**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x1026 **GetIntelligence**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1027 **SetIntelligence**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x1028 **ModIntelligence**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x1029 **GetWillpower**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x102A **SetWillpower**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x102B **ModWillpower**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x102C **GetAgility**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x102D **SetAgility**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x102E **ModAgility**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x102F **GetSpeed***: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1030 **SetSpeed**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x1031 **ModSpeed**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x1032 **GetEndurance**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1033 **SetEndurance**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x1034 **ModEndurance**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x1035 **GetPersonality**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1036 **SetPersonality**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x1037 **ModPersonality**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x1038 **GetLuck**: Actor: the CURRENT attribute value (vtable slot 0 of the stat, modifiers included).
- 0x1039 **SetLuck**: Actor: base and current attribute set to the value (0x401290); the player's stats UI refreshes.
- 0x103A **ModLuck**: Actor: adds to the attribute (base and current), floor 0 (0x401060).
- 0x103B **GetBlock**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x103C **SetBlock**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x103D **ModBlock**: Actor: adds to the skill (0x401060).
- 0x103E **GetArmorer**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x103F **SetArmorer**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1040 **ModArmorer**: Actor: adds to the skill (0x401060).
- 0x1041 **GetMediumArmor**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1042 **SetMediumArmor**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1043 **ModMediumArmor**: Actor: adds to the skill (0x401060).
- 0x1044 **GetHeavyArmor**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1045 **SetHeavyArmor**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1046 **ModHeavyArmor**: Actor: adds to the skill (0x401060).
- 0x1047 **GetBluntWeapon**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1048 **SetBluntWeapon**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1049 **ModBluntWeapon**: Actor: adds to the skill (0x401060).
- 0x104A **GetLongBlade**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x104B **SetLongBlade**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x104C **ModLongBlade**: Actor: adds to the skill (0x401060).
- 0x104D **GetAxe**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x104E **SetAxe**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x104F **ModAxe**: Actor: adds to the skill (0x401060).
- 0x1050 **GetSpear**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1051 **SetSpear**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1052 **ModSpear**: Actor: adds to the skill (0x401060).
- 0x1053 **GetAthletics**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1054 **SetAthletics**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1055 **ModAthletics**: Actor: adds to the skill (0x401060).
- 0x1056 **GetEnchant**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1057 **SetEnchant**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1058 **ModEnchant**: Actor: adds to the skill (0x401060).
- 0x1059 **GetDestruction**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x105A **SetDestruction**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x105B **ModDestruction**: Actor: adds to the skill (0x401060).
- 0x105C **GetAlteration**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x105D **SetAlteration**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x105E **ModAlteration**: Actor: adds to the skill (0x401060).
- 0x105F **GetIllusion**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1060 **SetIllusion**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1061 **ModIllusion**: Actor: adds to the skill (0x401060).
- 0x1062 **GetConjuration**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1063 **SetConjuration**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1064 **ModConjuration**: Actor: adds to the skill (0x401060).
- 0x1065 **GetMysticism**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1066 **SetMysticism**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1067 **ModMysticism**: Actor: adds to the skill (0x401060).
- 0x1068 **GetRestoration**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1069 **SetRestoration**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x106A **ModRestoration**: Actor: adds to the skill (0x401060).
- 0x106B **GetAlchemy**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x106C **SetAlchemy**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x106D **ModAlchemy**: Actor: adds to the skill (0x401060).
- 0x106E **GetUnarmored**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x106F **SetUnarmored**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1070 **ModUnarmored**: Actor: adds to the skill (0x401060).
- 0x1071 **GetSecurity**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1072 **SetSecurity**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1073 **ModSecurity**: Actor: adds to the skill (0x401060).
- 0x1074 **GetSneak**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1075 **SetSneak**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1076 **ModSneak**: Actor: adds to the skill (0x401060).
- 0x1077 **GetAcrobatics**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1078 **SetAcrobatics**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1079 **ModAcrobatics**: Actor: adds to the skill (0x401060).
- 0x107A **GetLightArmor**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x107B **SetLightArmor**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x107C **ModLightArmor**: Actor: adds to the skill (0x401060).
- 0x107D **GetShortBlade**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x107E **SetShortBlade**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x107F **ModShortBlade**: Actor: adds to the skill (0x401060).
- 0x1080 **GetMarksman**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1081 **SetMarksman**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1082 **ModMarksman**: Actor: adds to the skill (0x401060).
- 0x1083 **GetMercantile**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1084 **SetMercantile**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1085 **ModMercantile**: Actor: adds to the skill (0x401060).
- 0x1086 **GetSpeechcraft**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x1087 **SetSpeechcraft**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x1088 **ModSpeechcraft**: Actor: adds to the skill (0x401060).
- 0x1089 **GetHandToHand**: Actor: the skill value through the actor's vfunc +0xd0 (current value; NPC skill record).
- 0x108A **SetHandToHand**: Actor: sets the skill base and current (0x401290 on the skill stat).
- 0x108B **ModHandToHand**: Actor: adds to the skill (0x401060).
- 0x1095 **GetReputation**: NPC only: the NPC's reputation (base vfunc +0x84).
- 0x1096 **SetReputation**: NPC only: sets reputation (base vfunc +0x14 marks modified).
- 0x1097 **ModReputation**: NPC only: adds to reputation and updates the player's UI when it is the player (0x6266d0).
- 0x1098 **GetDisposition**: NPC only: the NPC's disposition toward the player (0x4da330 applies faction/relation modifiers, base vfunc +0x10c).
- 0x1099 **SetDisposition**: NPC only: sets the NPC's stored disposition.
- 0x109A **ModDisposition**: NPC only: adds to disposition (clamped), and with the dialogue window open refreshes the disposition bar (0x5bfea0, 0x5c0780).
- 0x109B **GetPCCrimeLevel**: Returns the player's current bounty (0x5688b0).
- 0x109C **SetPCCrimeLevel***: Sets the bounty (0x5688d0).
- 0x109D **ModPCCrimeLevel***: Adds to the bounty (0x5688f0).
- 0x109E **SameFaction**: NPC: 1 when the executing NPC and the operand NPC share the faction (0x50fb30).
- 0x109F **PCExpelled**: NPC: 1 when the player is expelled from the NPC's faction (0x50fb40).
- 0x10A0 **GetWindSpeed**: Current wind speed from the weather controller (0x4420e0).
- 0x10A2 **GetAttackBonus**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10A3 **SetAttackBonus**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10A4 **ModAttackBonus**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10A5 **GetDefendBonus**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10A6 **SetDefendBonus**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10A7 **ModDefendBonus**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10A8 **GetResistMagicka***: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10A9 **SetResistMagicka**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10AA **ModResistMagicka**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10AB **GetResistFire**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10AC **SetResistFire**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10AD **ModResistFire**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10AE **GetResistFrost**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10AF **SetResistFrost**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10B0 **ModResistFrost**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10B1 **GetResistShock**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10B2 **SetResistShock**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10B3 **ModResistShock**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10B4 **GetResistDisease**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10B5 **SetResistDisease**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10B6 **ModResistDisease**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10B7 **GetResistBlight**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10B8 **SetResistBlight**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10B9 **ModResistBlight**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10BA **GetResistCorprus**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10BB **SetResistCorprus**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10BC **ModResistCorprus**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10BD **GetResistPoison**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10BE **SetResistPoison**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10BF **ModResistPoison**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10C0 **GetResistParalysis**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10C1 **SetResistParalysis**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10C2 **ModResistParalysis**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10C3 **GetChameleon**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10C4 **SetChameleon**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10C5 **ModChameleon**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10C6 **GetResistNormalWeapons**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x10C7 **SetResistNormalWeapons**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x10C8 **ModResistNormalWeapons**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x10CA **Goodbye**: Closes the dialogue: parses an empty choice list (0x5bfee0) and sets the dialogue to end; dialogue-result scripts only in practice.
- 0x10CB **ClearInfoActor**: Clears the actor stored on the current info line so it cannot be used again (0x4b2170). Dialogue results.(m)
- 0x10CE **RaiseRank**: NPC base: raise the NPC's rank in its faction by 1 (cap = last rank) via 0x50f940; marks modified. (r37: the unpatched game marks the ref, not the actor data, so the change may not be saved.)
- 0x10CF **LowerRank**: As RaiseRank, down to rank 0.
- 0x10D0 **PCRaiseRank**: Raise the player's rank in the given faction (or the NPC's faction when none given) by 1 (0x4ad360).
- 0x10D1 **PCLowerRank**: Lower the player's rank by 1 (0x4ad400).
- 0x10D2 **PCExpell**: Expel the player from the faction (the NPC's when no operand) (0x4ad2e0).
- 0x10D3 **PCClearExpelled**: Clear the player's expelled mark for the faction.
- 0x10D6 **CenterOnCell***: Debug/teleport: moves the player to the named interior cell (0x45d2d0).
- 0x10D7 **GetPCFacRep***: The player's reputation in a faction (0x50fb50).
- 0x10D8 **SetPCFacRep**: Sets it (0x50fb60).
- 0x10D9 **ModPCFacRep***: Adds to it (0x50fb70).
- 0x10DD **EnablePlayerControls***: Clears the player-controls-disabled flag (shared tail of DisablePlayerControls).
- 0x10DE **DisablePlayerControls***: Sets the flag (player+ field 0x50fa50): movement and view input are ignored until re-enabled.
- 0x10DF **GetPlayerControlsDisabled***: Reads that flag.
- 0x10E0 **GetPCSleep***: Player: 1 while the player is sleeping or waiting (0x50fa00).
- 0x10E1 **WakeUpPC***: Ends the player's sleep/rest (0x50fa10) and runs the wake-up routine (0x56bbb0).
- 0x10E2 **EnablePlayerViewSwitch**: Clears the view-switch-disabled flag (the 1st/3rd person toggle).
- 0x10E3 **DisablePlayerViewSwitch**: Sets it (0x50fab0).
- 0x10E4 **GetPlayerViewSwitch**: Reads it.
- 0x10E5 **ShowRestMenu**: Opens the rest/wait menu; if the actor is an NPC with a bed (owned beds) and the setting forbids it prints the 'not allowed' message instead (0x56f810, 0x5f90c0); game settings checked first.(m)
- 0x10E9 **GoToJail***: Sends the player to jail: serves the bounty (0x5688b0 reads it), shows the jail message (0x40f930) and runs the jail routine (0x56b5d0).
- 0x10EA **HasSoulGem**: NPC/player inventory: 1 when the actor carries a soul gem (any, or with the given soul id: 0x49a9b0).
- 0x10EB **AddSoulGem**: Adds a soul gem with the given soul to the actor's inventory (0x49aae0) and refreshes the UI for the player.
- 0x10EC **RemoveSoulGem**: Removes a soul gem (0x49ab60) and refreshes.
- 0x10ED **DropSoulGem**: Drops a soul gem into the world (0x49aa80 removes, then places).
- 0x10EE **EnableTeleporting**: Clears the world's teleporting-disabled byte (world+0xe0).
- 0x10EF **DisableTeleporting**: Sets that byte (blocks Recall, Mark and Divine/Almsivi Intervention).(m)
- 0x10F1 **OnKnockout***: Read-and-clear of event bit 0x20 (set when fatigue reaches zero; the knockout machinery in ModActorFatigue 0x527680).
- 0x10F5 **AIEscortCell**: Like AIEscort but the destination is given in a named cell (stored on the package).
- 0x10F7 **AIFollowCell**: Like AIFollow with a destination cell.
- 0x10FF **GetFight***: Actor AI stat Fight (vfunc +0xd8 -> 0x50f770).
- 0x1100 **SetFight***: Sets it (0x50f7e0).
- 0x1101 **ModFight**: Adds to it.
- 0x1102 **GetFlee***: Actor AI stat Flee.
- 0x1103 **SetFlee***: Sets it.
- 0x1104 **ModFlee**: Adds to it.
- 0x1105 **GetAlarm***: Actor AI stat Alarm.
- 0x1106 **SetAlarm***: Sets it.
- 0x1107 **ModAlarm**: Adds to it.
- 0x1108 **GetHello***: Actor AI stat Hello.
- 0x1109 **SetHello***: Sets it and marks the base modified (0x50f800).
- 0x110A **ModHello**: Adds to it.
- 0x110C **GetPCRank**: The player's rank in the given faction (or the NPC's faction), -1 when not a member (0x4ad880).
- 0x110F **RepairedOnMe**: Event: 1 once when a repair tool was used on the ref this frame, then the event record is cleared (0x4fd6f0, 0x4fd7f0).
- 0x1110 **SetFactionReaction**: Sets faction A's reaction to faction B (0x4ad720) and marks modified.
- 0x1111 **ModFactionReaction**: Adds to the reaction (0x4ad7c0).
- 0x1113 **GetStandingPC***: Ref: 1 when the player is standing on this ref (0x50f6c0 compared with the ref).
- 0x1114 **GetStandingActor***: Ref: 1 when the operand actor is standing on it; looks the actor up in the AI list (0x50f920/0x47e710).
- 0x1115 **HitOnMe***: Event: 1 (once) when the named actor hit the ref since the last read; the hit record is cleared (0x4fd7f0).
- 0x1116 **HitAttemptOnMe**: As HitOnMe but for an attempted hit too (0x4fd6f0).
- 0x1117 **EnableStatsMenu**: Re-enables the Stats menu (0x5969b0), opening it on first use in chargen.
- 0x1118 **EnableInventoryMenu**: Enables the Inventory menu (0x5968d0).
- 0x1119 **EnableMapMenu**: Enables the Map menu (0x596b70).
- 0x111A **EnableMagicMenu**: Enables the Magic menu (0x596a90).
- 0x1120 **RemoveSpellEffects**: Removes the active effects of a spell from the actor (SPEL operand; 0x50f490 loop over the active spell list, source test as in GetSpellEffects).
- 0x1122 **RemoveEffects**: Removes every active effect with the given effect id from the actor (0x455880).
- 0x1125 **ModRegion**: Sets the region's sound chances (up to 10 byte values) and marks the region modified.
- 0x1126 **EnableNameMenu**: Opens the name entry chargen dialog.
- 0x1127 **EnableRaceMenu**: Opens the race selection dialog.
- 0x1128 **EnableClassMenu**: Opens the class selection dialog.
- 0x1129 **EnableBirthMenu**: Opens the birthsign selection dialog.
- 0x112A **CenterOnExterior**: Debug/teleport: moves the player to the exterior cell at grid (x,y) (0x4baa10 then 0x45d2d0).
- 0x1135 **HurtStandingActor**: Applies the damage to the actor standing on the ref (a trap plate): if the player or an actor is on it, 0x557cf0 deals the damage.
- 0x1136 **Lock***: Ref: sets the lock level (int) on the ref's lock attachment (creating it), sets the locked bit, clears the open/trap event bits (0x100/0x200/0x400/0x800), rebuilds the node, marks modified unless DontSaveObject.
- 0x1137 **Unlock***: Ref with a lock attachment: clears the locked bit (the lock level stays); ends in the shared tail that marks the ref modified.
- 0x1138 **GetEffect***: Actor: 1 when any active spell effect with the given effect id is in force (loop of 0x50f480 over active spells).
- 0x1139 **GetRace***: NPC: 1 when the NPC's race (base vfunc +0x60) equals the operand race.
- 0x113A **XBox**: Always 0 on the PC build (the case only prints in verbose mode).
- 0x113B **PCJoinFaction**: Make the player a member of the faction (or the NPC's) with rank 0 (0x50fb20), UI refresh.
- 0x113C **PCForce3rdPerson**: Sets the camera mode: forces third person (0x50fc50/0x50fc60).
- 0x113D **PCForce1stPerson**: Forces first person.
- 0x113E **PCGet3rdPerson**: 1 when the camera is in third person (vfunc +0xac).
- 0x113F **EnablePlayerJumping**: Clears the jumping-disabled flag.
- 0x1140 **DisablePlayerJumping**: Sets it (0x50fa70).
- 0x1141 **GetPlayerJumpingDisabled**: Reads it.
- 0x1142 **EnablePlayerLooking**: Clears the looking-disabled flag.
- 0x1143 **DisablePlayerLooking**: Sets it and also zeroes the player's pitch/yaw velocities (0x5264b0, camera vfuncs).
- 0x1144 **GetPlayerLookingDisabled**: Reads it.
- 0x1146 **GetMasserPhase**: Phase 0..7 of Masser (0x442500).
- 0x1147 **GetSecundaPhase**: Phase of Secunda.
- 0x1149 **GetCommonDisease***: Actor: 1 when any COMMON disease spell is in the actor's spell list (spell type 3 with the common flag).
- 0x114A **GetBlightDisease***: 1 when a blight disease (type 2) is present.
- 0x114B **EnableVanityMode**: Clears the vanity-mode-disabled flag (the free camera that starts on inactivity).
- 0x114C **DisableVanityMode**: Sets it (0x50fad0).
- 0x114D **GetVanityModeDisabled**: Reads it.
- 0x114F **PayFine***: Pays the player's bounty (0x56ae70).
- 0x1152 **ShowMap***: Marks the named cell as visited on the map (0x4c8480).
- 0x1153 **GetFactionReaction**: Reads the reaction between two factions (0x4ad6c0).
- 0x1154 **GetHealthGetRatio**: Actor: current health divided by base health (0x4012b0), 0..1 float.
- 0x1155 **PlayBink***: Plays a Bink video file (quoted name) with optional flag; takes over the screen; ends on key/mouse unless the flag blocks it.
- 0x1156 **SetLevel**: NPC: sets the level (marks the base modified; for the player updates the level UI 0x626540).
- 0x1157 **GetLevel***: Actor: the level (base vfunc +0x74).
- 0x1158 **EnableLevelupMenu**: Opens the level-up dialog.
- 0x1159 **EnablePlayerFighting**: Clears the fighting-disabled flag.
- 0x115A **DisablePlayerFighting**: Sets it (0x50faf0).
- 0x115B **GetPlayerFightingDisabled**: Reads it.
- 0x115C **EnablePlayerMagic**: Clears the magic-disabled flag.
- 0x115D **DisablePlayerMagic**: Sets it (0x50fb10).
- 0x115E **GetPlayerMagicDisabled**: Reads it.
- 0x115F **DontSaveObject**: Sets the run's 'no save' byte (0x7cebdd): later Enable/Disable/SetDelete/Lock calls in this run skip the 'modified' mark.
- 0x1160 **EnableStatReviewMenu**: Opens the stats review dialog.
- 0x1161 **GetLocked***: Ref with a lock attachment: 1 when the locked bit is set.
- 0x1162 **Face**: Actor with ref: sets the actor's AI action to 'face this point' (turn toward x,y,z) and clears any move velocity; ignored when the ref is a disabled one.
- 0x1163 **ForceSneak**: Actor: sets the forced-sneak flag.
- 0x1164 **ClearForceSneak**: Clears it.
- 0x1165 **GetForceSneak***: Reads it.
- 0x1166 **Fall**: Actor with a ref: calls the actor's vfunc +0x50 with 1 (puts the actor into its fall/knock-down handling; the target of that call was not decoded).(m)
- 0x1167 **GetWaterBreathing**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1168 **SetWaterBreathing**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1169 **ModWaterBreathing**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x116A **GetWaterWalking**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x116B **SetWaterWalking**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x116C **ModWaterWalking**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x116D **GetSwimSpeed**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x116E **SetSwimSpeed**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x116F **ModSwimSpeed**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1170 **GetSuperJump**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1171 **SetSuperJump**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1172 **ModSuperJump**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1173 **GetFlying**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1174 **SetFlying**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1175 **ModFlying**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1176 **GetArmorBonus**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1177 **SetArmorBonus**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1178 **ModArmorBonus**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1179 **GetCastPenalty**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x117A **SetCastPenalty**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x117B **ModCastPenalty**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x117C **GetSilence**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x117D **SetSilence**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x117E **ModSilence**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x117F **GetBlindness**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1180 **SetBlindness**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1181 **ModBlindness**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1182 **GetParalysis**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1183 **SetParalysis**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1184 **ModParalysis**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1185 **GetInvisible**: Actor: the integer sum the actor's active effects (and script Set/Mod) hold for this effect slot (GetActorResist 0x50f7b0).
- 0x1186 **SetInvisible**: Actor: sets the script-controlled slot of this effect (0x50f7c0), rounded to int.
- 0x1187 **ModInvisible**: Actor: adds to that slot (0x521b20), rounded to int.
- 0x1189 **PayFineThief**: Pays the fine for theft only (0x56b3a0).
- 0x118A **GetPCSneaking***: Player's sneak state flag (0x50f5a0).
- 0x118B **GetPCRunning***: Player's run state flag (0x50f5b0).
- 0x118C **GetPCJumping***: Player's jump state flag (0x50f5c0).
- 0x1191 **SetWaterLevel**: Sets the current cell's water height (0x4e2890) and refreshes water (0x48a540, 0x50f0a0).
- 0x1192 **ModWaterLevel**: Adds to the current cell's water height, same refresh.
- 0x1193 **EnableLevitation**: Player-wide: clears the world's levitation-disabled byte (world+0xe1) so Levitate works again.
- 0x1194 **DisableLevitation**: Player-wide: removes the player's active Levitate effect (effect id 10), zeroes the player's Flying slot (0x11), clears the player's levitating state and sets the levitation-disabled byte (world+0xe1) so Levitate fails.
- 0x1195 **PlaceItem**: Creates a ref of the item id at the given x,y,z,angle in the player's current cell and registers it (shares the PlaceAtMe construction); exterior grids recomputed.
- 0x1196 **PlaceItemCell**: The same into a named cell (interior) at x,y,z,angle.
- 0x1197 **GetWeaponType**: Actor: the type byte (+8 of the weapon data) of the equipped weapon, -1.0 when none (r34 patch note).
- 0x1198 **GetArmorType**: Actor: operand is a slot index (0 up to a limit constant); returns the weight class (0x4a0f30) of the armor equipped in that slot, -1.0 when none or the index is out of range.
- 0x1199 **HasItemEquipped**: Actor: 1 when the named item is in the inventory AND equipped (0x496dd0).
- 0x119A **ForceRun**: Sets the forced-run flag.
- 0x119B **ClearForceRun**: Clears.
- 0x119C **GetForceRun***: Reads.
- 0x119D **ForceJump**: Sets the forced-jump flag.
- 0x119E **ClearForceJump**: Clears.
- 0x119F **GetForceJump**: Reads.
- 0x11A0 **ForceMoveJump**: Sets the forced move-jump flag.
- 0x11A1 **ClearForceMoveJump**: Clears.
- 0x11A2 **GetForceMoveJump**: Reads.
- 0x11A3 **GetCollidingPC***: Ref: 1 when the player is colliding with it (0x50f6d0).
- 0x11A4 **GetCollidingActor***: Ref: 1 when the named actor is colliding with it.
- 0x11A5 **HurtCollidingActor**: Damage to the colliding actor.
- 0x11A6 **AddToLevCreature**: Adds (creature id, level) to the levelled creature list and marks it modified (0x4cfcc0).
- 0x11A7 **RemoveFromLevCreature**: Removes (creature, level) entries (0x4cfc40).
- 0x11A8 **AddToLevItem**: Adds (item id, level) to the levelled item list (0x4d0ee0).
- 0x11A9 **RemoveFromLevItem**: Removes it (0x4d0e60).
- 0x11AE **GetWeaponDrawn***: Actor: 1 when the weapon is drawn (0x50f830).
- 0x11AF **GetSpellReadied***: Actor: 1 when a spell is readied (0x50f820).
- 0x11B0 **GetPCVisionBonus**: Returns the player's night-eye/vision bonus value (0x56b8a0).
- 0x11B1 **SetPCVisionBonus**: Sets it (writes through 0x56b830, the Mod form's setter).(m)
- 0x11B2 **ModPCVisionBonus**: Adds to the player's vision bonus.
- 0x11B3 **BecomeWerewolf**: Player or NPC: starts the werewolf transformation (0x50f6a0 checks, 0x4c9560 swaps the body, resets stats).
- 0x11B4 **UndoWerewolf**: Reverts.
- 0x11B5 **IsWerewolf**: 1 when the actor is in werewolf form.
- 0x11B6 **GetWerewolfKills***: The player's werewolf kill count.
- 0x11B7 **TurnMoonRed**: Sets Masser's colour to red for the cell (0x445760).
- 0x11B8 **TurnMoonWhite**: Back to white (0x445770).
- 0x11B9 **SetWerewolfAcrobatics**: Sets the Acrobatics skill used in werewolf form.
- 0x11BB **GetPCInJail***: 1 while the player is in jail (0x50fa20).
- 0x11BC **GetPCTraveling***: 1 while the player is traveling (0x50fa30).

## 4. Helper names

The proposals are in `r43_script_names.tsv` (110 rows, all `/Morrowind.Original.exe`; the same addresses carry the same code in `/Morrowind.exe` outside the functions listed in mcp_changed_functions.txt). Groups: reference and node accessors (0x4e5460, 0x4e5650, 0x4e58f0, 0x4e5970, 0x4195e0, 0x4eb670, 0x45e5c0, 0x50f580, 0x50e000, 0x50e020); placement (0x50edd0 `MoveReferenceToCellAndPlace`, 0x563a20 `MobManagerAddProp`, 0x55ea90 `GUESS_AddActorInstantVelocity`, 0x4baa10, 0x4db9d0/f0); actor stats and flags (0x50f720-0x50f760, 0x50f770-0x50f7a0 and setters, 0x401290/0x401060/0x4012b0 family, 0x50f6c0/0x50f6d0); inventory and spells (0x49a6c0, 0x496dd0, 0x4965d0, 0x52c460, 0x4ac880, 0x4acb50); sound and messages (0x48bd40, 0x48bbd0, 0x510a40, 0x5f1aa0, 0x5f2160/70); script lists (0x40fb90). One existing name to retire: `GetSecondsPassedValue` at 0x50f590 is a generic "float at +0x2c" getter (GetLineOfSight and others call it on actors), so the name misleads; proposed `GetFloatAt2C`. Several `GUESS_`/`FUN_` names in the dispatcher's neighbourhood (0x4fd9c0 `GUESS_DisableScriptAfterError`, 0x4b2f80, 0x5bfee0) were confirmed as used and not renamed.

## 5. Differences ranked, and what to add

Ranking: effect on what a modder sees in the Preview, weighed by how often scripts use the thing. Each line gives the function, the page place and the fix.

1. **Activate** (73_wg_scripts.js: `call` case `activate`). The game runs the object's real activation and leaves `OnActivate` at 0; the Preview sets `_activate` so the next `OnActivate` fires. A script that uses `Activate` for itself loops. Fix: do not set `_activate` for the executing ref's own `Activate`; set it only for another ref's activation; log "the game activates the object here".
2. **Unimplemented functions, by value for the Preview** (all in section 3): (a) cheap, high use: GetStandingPC / GetStandingActor / GetCollidingPC (need positions only), GetLocked / Lock / Unlock (a Map of lock levels), GetPCRunning / GetPCSneaking / GetPCJumping / GetPCSleep (the Preview has a camera, not input: return 0 or the fly state), DisablePlayerControls family and the Get* forms (store a flag; the Preview's camera can honor Controls/Looking), GetDisposition / SetDisposition / ModDisposition (a Map), GetFight/Flee/Hello/Alarm and Set/Mod (Preview actors have fight values already), GetLevel / SetLevel (NPC record), GetRace (NPC record), GetPCRank / GetPCFacRep (record + Map), GetWeaponDrawn / GetSpellReadied (Preview combat state), EnableTeleporting family, OnKnockout (fatigue <= 0), Set/Get/Mod of attributes, skills and effect slots (a Map per actor: one table covers 177 opcodes: the shared cases pick the slot with (opcode - base) / 3), GetHealthGetRatio, GetEffect / RemoveEffects (fx map exists), Face (turn toward a point), GetStandingActor. (b) medium: HitOnMe / HitAttemptOnMe (the Preview's `hurt`), PlaceItem / PlaceItemCell (like PlaceAtMe), Equip (visual), Fall, SetAtStart, CenterOnCell/COC (scene load), ShowMap, PayFine, GoToJail (UI only), PlayBink (a video player). (c) skip: chargen menus, Enable*Menu, werewolf, XBox, moon colors, Levitation, levelled list edits (Editor-time data, not play).
3. **PlaceAtMe / PlaceItem**: placed refs go in the PLAYER's current cell in the game and their script starts; the page caps at 20 and uses the anchor's cell (`call` case `placeatme`). Fix: drop the cap or label it, start the placed ref's script.
4. **OnMurder** (`fn` case `ondeath`/`onmurder` share one body): the game sets it only when the killer-kind byte is 3. Fix: set OnMurder only for kills by the player's actions the Preview already knows as crimes (or leave it false and log).
5. **GetPCCell** (`fn` case `getpccell`): compare against the centre cell, not any loaded cell (the Preview streams neighbors, so `GetPCCell "Balmora"` is true next door). *Done (`73_wg_scripts.js` checks the centre cell).*
6. **Position / PositionCell**: keep X/Y rotation, apply to the player (teleport the camera), ignore the call when the cell name is neither the ref's cell nor an interior that exists. Fix in `call` cases `position`/`positioncell`. *Partly done: X/Y rotation is kept and the player is logged; the cell check is open (`TODO.md`, "Scripts against the game").*
7. **GetDeadCount**: the game's count is a saved kill tally, not the currently loaded corpses. Fix: keep a per-session tally incremented on death, keyed by id.
8. **GetDetected**: wrong direction and deterministic in the Preview; the game tests whether the named actor is detected by any non-allied observer, with a sneak roll each call. Either implement a rough roll or log "approximation".
9. **GetStartingPos / GetStartingAngle**: follow script moves in the game (the stored block is what Position/SetPos write). Preview returns the record's original. *Done (it reads `_startAt`).*
10. **MessageBox**: `%d` is garbage in the game (all arguments are doubles); up to ten numeric arguments, up to nine buttons. Preview: friendly, unbounded. Add a warning for `%d`.
11. **ChangeWeather** (+ `forceweather`): region-specific, index 0-9. Preview changes the global dropdown for any region and invents ForceWeather.
12. **SayDone**: the game kills the script when the ref has no animation controller (statics, lights). Add a dead-script entry for refs whose base is not an NPC/creature/animated object.
13. **PlaySound3D / PlaySound3DVP / PlayLoopSound3D / VP forms**: global scripts do nothing (Preview plays 2D); loops start only within 2048 units of the player; VP forms use the pitch operand and ignore the volume operand (the loop VP form honors volume). Preview ignores pitch.
14. **Drop**: actor only, drops n items (the Preview drops one ref and works on containers).
15. **GetLineOfSight**: both ends must be actors (the Preview allows any object).
16. **GetCurrentAIPackage numbering**: loaded actor type codes not decoded; the page's table (wander 0, travel 1, escort 2, follow 3, activate 4) should be checked; the package constructors in the AI* cases use Travel 1, Wander 2, Escort 3, Follow 4, Activate 5. Also AI* replaces the single package slot (the Preview keeps one `ai` per actor: consistent).
17. **StartCombat**: sets the target's `attacked` flag when the target's group alert was -1 or 0; Preview does not.
18. **SetDelete 0** should undelete (*done*); **GetButtonPressed** is one global; **MenuMode** only two menus; **GetHealth** on non-actors returns item health; **Rotate** lacks the 0..2 pi wrap; **RotateWorld** does not update the stored rotation vector; **Say** subtitles gated by an option; **AddItem** auto-equips armor and clothing on NPCs and shows messages only in the Dialogue window.

### Name coverage in the page's tables vs the game

- `GetLineOfSight` (the full name) is not in EXPR/WORDS; only `getlos`.
- `forceweather`, `cow`, `ispcwerewolf`, `togglesky` are not in the 445-entry function table. `togglesky` is a CS console word (r22); `ForceWeather` and `COW` I could not find in either table.
- `GetPCInJail` (page: `getpcinjail`) is in the table; the page lists but does not run it.

### Notes on method and confidence

Everything above was read from the disassembly of the dispatcher (8,800 instructions, saved as text; not copied here) plus the callees quoted. Where the callee was one instruction (a field getter) it is named with high confidence; where only the call site was read the description says (m). I did not run the game. The jump table was read with `read_memory` (1,780 bytes) and cross-checked: the three family totals land on opcode 0x10C9, 0x1167 and 0x11BC exactly. The per-case lengths in section 1 come from the sorted case addresses; the last case before the default path (0x50d5a8) is CellUpdate's.
