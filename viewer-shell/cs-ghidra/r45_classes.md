# r45: classes, vtables and virtual methods of /Morrowind.Original.exe

Read-only (only get_functions, get_xrefs_to, get_assembly_context, read_memory, search_strings, list_data_items_by_xrefs through the browser route of METHOD.md, own tab). Nothing in Ghidra was changed. Names file: `r45_classes_names.tsv` (325 rows: 244 high, 76 medium, 5 low; one pre-existing name corrected, see section 6).

## 0. How the classes were found (method, and a correction to r44)
- RTTI is almost absent: only 6 `.?AV` type descriptors exist (Attribute, Skill, exception, logic_error, out_of_range, type_info), so MSVC RTTI is no help. Classes were recovered from three other anchors.
- **NetImmerse**: `0x6c4460` (previously GUESS_RegisterInGlobalHashSet, proposed RegisterNifLoader) is `Register(name string, create function)`; it inserts into the hash set at `DAT_007dde5c` (37 buckets, node = name ptr, create fn, next), the table that `ReadNifBlockByClassName` (0x6c3dd0) searches. It has 12983 callers: each is a 20-byte static initialiser of the form push create-fn, push name, call 0x6c4460 (the header-defined static of every translation unit, so each pair is registered about 200 times; the first copies sit at 0x401330-0x4122ca, 0x41677a, 0x43981a, 0x51b0aa, 0x5ab23a, 0x656e5a). Collapsing the 12983 sites gives **87 distinct (class name, create function) pairs**; that is the registered set (r44 listed about 110 names from the string pool; the difference is pure RTTI-name strings with no create function: for example NiBone, BSMirroredNode, NiBSAnimationManager is registered but NiBone and BSMirroredNode are not).
- Every create function has the same shape: allocate the object (operator new size), run the ctor chain, store the final vtable at [obj], allocate a small per-object stream helper (8-0x54 bytes, own tiny vtable), put it in the stream's block table, then call the object's **Load virtual at vtable +0xc** with the stream. **Correction to r44 3a**: the read virtual is +0xc, not +0x10; +0x10 is the link-id resolve pass (it calls RemapNifLinkIds and a set-child virtual), +0x14 registers streamables (recurses into children), +0x18 writes (uses the writer object at stream+0x5c).
- **TES3 records**: vtable pointers are the only reliable anchor. 431 data labels in 0x746400-0x7b0000 were each traced to the function that stores them (constructors store the tag at [obj+4], for example "ACTI" = 0x49544341) and the record factory (one caller per constructor) gives the object size from its operator new.
- Slot counts below are the distance to the next vtable start and can be off by a few where several vtables abut (approximate, marked ~).

## 1. NetImmerse class table (87 registered classes)
Columns: class, create function, object size, final vtable, approximate slot count, base class (from the constructor chain: the first constructor the create function calls).
| class | create fn | size | vtable | slots~ | base |
|---|---|---|---|---|---|
| AvoidNode | 0x006a3390 | 0xb0 | 0x74f370 | 42 | NiNode |
| NiAlphaAccumulator | 0x006cf790 | 0x4c | 0x7468d0 | 14 | NiClusterAccumulator |
| NiAlphaController | 0x007131a0 | 0x3c | 0x74aa8c | 18 | NiTimeController |
| NiAlphaProperty | 0x006cfcf0 | 0x1c | 0x7465a8 | 13 | NiProperty |
| NiAmbientLight | 0x006d05d0 | 0xd0 | 0x74fb90 | 40 | NiLight |
| NiAutoNormalParticles | 0x006d36d0 | 0xb0 | 0x74fde8 | 42 | NiParticles |
| NiAutoNormalParticlesData | 0x006d30b0 | 0x44 | 0x74fd90 | 22 | NiParticlesData |
| NiBSAnimationManager | 0x006ee480 | 0xc8 | 0x750bd8 | 43 | NiNode |
| NiBSAnimationNode | 0x006f1b90 | 0xb4 | 0x750d68 | 42 | NiNode |
| NiBSPArrayController | 0x007249f0 | 0xdc | 0x751ad0 | 21 | NiParticleSystemController |
| NiBSPNode | 0x006d6770 | 0xd0 | 0x74ff30 | 44 | NiNode |
| NiBSParticleNode | 0x006fabd0 | 0xb4 | 0x751130 | 42 | NiBSAnimationNode |
| NiBillboardNode | 0x006d4180 | 0xb8 | 0x746b00 | 42 | NiNode |
| NiBltSource | 0x006d5a40 | 0x20 | 0x74fef4 | 14 | NiObject |
| NiCamera | 0x006ce0b0 | 0x1e0 | 0x74faa8 | 39 | NiAVObject |
| NiClusterAccumulator | 0x006cf360 | 0x48 | 0x74fb4c | 17 | NiAccumulator |
| NiCollisionSwitch | 0x006d6ee0 | 0xb0 | 0x74f418 | 42 | NiNode |
| NiColorData | 0x00714a50 | 0x14 | 0x7514f0 | 12 | NiObject |
| NiDirectionalLight | 0x006d7510 | 0xdc | 0x74ffe0 | 40 | NiLight |
| NiDitherProperty | 0x006d7ad0 | 0x18 | 0x746a24 | 13 | NiProperty |
| NiExtraData | 0x006c5a20 | 0x14 | 0x74f954 | 13 | NiObject |
| NiFlipController | 0x00715da0 | 0x60 | 0x751520 | 20 | NiTimeController |
| NiFloatData | 0x00712a30 | 0x14 | 0x74aad4 | 29 | NiObject |
| NiFltAnimationNode | 0x006d9160 | 0xdc | 0x750130 | 44 | NiSwitchNode |
| NiFogProperty | 0x006d9ac0 | 0x20 | 0x7466f4 | 13 | NiProperty |
| NiGeomMorpherController | 0x00717540 | 0x44 | 0x7515a0 | 21 | NiTimeController(mid 725cc0) |
| NiGravity | 0x00717f50 | 0x34 | 0x7515f4 | 15 | NiParticleModifier |
| NiKeyframeController | 0x0070e530 | 0x44 | 0x7513e0 | 19 | NiTimeController |
| NiKeyframeData | 0x0070d550 | 0x2c | 0x7513ac | 12 | NiObject |
| NiKeyframeManager | 0x007117a0 | 0x78 | 0x751460 | 35 | NiTimeController |
| NiLODNode | 0x00741730 | 0xf8 | 0x7502c0 | ? | NiSwitchNode |
| NiLightColorController | 0x00719180 | 0x3c | 0x7516a8 | 19 | NiTimeController |
| NiLines | 0x006da930 | 0xac | 0x750220 | 40 | NiGeometry |
| NiLinesData | 0x006da260 | 0x38 | 0x7501e0 | 15 | NiGeometryData |
| NiLookAtController | 0x00743b00 | 0x38 | 0x751700 | ? | NiTimeController |
| NiMaterialColorController | 0x0071a910 | 0x3c | 0x751750 | 19 | NiTimeController |
| NiMaterialProperty | 0x006db270 | 0x58 | 0x75036c | 15 | NiProperty |
| NiMorphData | 0x007168f0 | 0x18 | 0x751570 | 12 | NiObject |
| NiNode | 0x006ca450 | 0xb0 | 0x74f9c8 | 43 | NiAVObject |
| NiPalette | 0x006d4900 | 0x41c | 0x74fe98 | 11 | NiObject |
| NiParticleBomb | 0x0071b320 | 0x40 | 0x75179c | 16 | NiParticleModifier |
| NiParticleColorModifier | 0x0071bc30 | 0x14 | 0x7517dc | 16 | NiParticleModifier |
| NiParticleGrowFade | 0x0071c4b0 | 0x18 | 0x75181c | 16 | NiParticleModifier |
| NiParticleRotation | 0x0071cde0 | 0x24 | 0x75185c | 15 | NiParticleModifier |
| NiParticleSystemController | 0x0070b170 | 0xc4 | 0x751348 | 20 | NiTimeController |
| NiParticles | 0x006d2b40 | 0xb0 | 0x74fce8 | 42 | NiTriBasedGeom |
| NiParticlesData | 0x006d2090 | 0x44 | 0x74fc90 | 22 | NiTriBasedGeomData |
| NiPathController | 0x007451c0 | 0x60 | 0x7518a0 | ? | NiTimeController |
| NiPixelData | 0x006d52f0 | 0x48 | 0x74fec4 | 12 | NiObject |
| NiPlanarCollider | 0x0071dd50 | 0x64 | 0x7518f0 | 17 | NiParticleCollider |
| NiPointLight | 0x006dba50 | 0xdc | 0x749d40 | 38 | NiLight |
| NiPosData | 0x00718710 | 0x14 | 0x751674 | 12 | NiObject |
| NiRenderedTexture | 0x006dc200 | 0x34 | 0x7503a8 | 26 | NiTexture(vt 007503dc) |
| NiRendererSpecificProperty | 0x006dc920 | 0x1c | 0x750410 | 14 | NiProperty |
| NiRollController | 0x0071e5b0 | 0x3c | 0x751938 | 20 | NiTimeController |
| NiRotatingParticles | 0x006dd500 | 0xb0 | 0x7504a0 | 42 | NiParticles |
| NiRotatingParticlesData | 0x006dce50 | 0x48 | 0x750448 | 22 | NiParticlesData |
| NiScreenPolygon | 0x006cb670 | 0x1c | 0x74fa74 | 12 | NiObject |
| NiSequenceStreamHelper | 0x0071eac0 | 0x14 | 0x747774 | 13 | NiObjectNET |
| NiShadeProperty | 0x006ddbb0 | 0x18 | 0x750548 | 14 | NiProperty |
| NiSkinData | 0x006d0ae0 | 0x48 | 0x74fc30 | 12 | NiObject |
| NiSkinInstance | 0x006d17e0 | 0x18 | 0x74fc60 | 12 | NiObject |
| NiSkinPartition | 0x006c7bd0 | 0x10 | 0x74f988 | 16 | NiObject |
| NiSortAdjustNode | 0x006de260 | 0xb8 | 0x750580 | 43 | NiNode |
| NiSourceTexture | 0x006debb0 | 0x3c | 0x75062c | 16 | NiTexture(vt 007503dc) |
| NiSpecularProperty | 0x006df780 | 0x18 | 0x75066c | 14 | NiProperty |
| NiSphericalCollider | 0x0071f2a0 | 0x3c | 0x751988 | 17 | NiParticleCollider |
| NiSpotLight | 0x006dfd00 | 0xf0 | 0x7506a8 | 40 | NiLight |
| NiStencilProperty | 0x006e0540 | 0x38 | 0x746a5c | 13 | NiProperty |
| NiStringExtraData | 0x006e1010 | 0x18 | 0x750748 | 12 | NiExtraData |
| NiSwitchNode | 0x006d89a0 | 0xd8 | 0x750080 | 43 | NiNode |
| NiTextKeyExtraData | 0x0070ed20 | 0x1c | 0x75142c | 12 | NiExtraData |
| NiTextureEffect | 0x006e3b40 | 0x148 | 0x7507c0 | 38 | NiDynamicEffect |
| NiTexturingProperty | 0x006e2030 | 0x38 | 0x750778 | 18 | NiProperty |
| NiTriShape | 0x006e54e0 | 0xac | 0x7508b0 | 44 | NiTriBasedGeom |
| NiTriShapeData | 0x006e47a0 | 0x48 | 0x750860 | 20 | NiTriBasedGeomData |
| NiTriShapeDynamicData | 0x006e5a40 | 0x4c | 0x750960 | 20 | NiTriShapeData |
| NiTriStrips | 0x007427a0 | 0xac | 0x750a00 | ? | NiTriBasedGeom |
| NiTriStripsData | 0x00741fa0 | 0x44 | 0x7509b0 | ? | NiTriBasedGeomData |
| NiUVController | 0x007223c0 | 0x5c | 0x751a00 | 19 | NiTimeController |
| NiUVData | 0x007213c0 | 0x38 | 0x7519cc | 12 | NiObject |
| NiVertWeightsExtraData | 0x006e69f0 | 0x1c | 0x750aac | 14 | NiExtraData |
| NiVertexColorProperty | 0x006e6400 | 0x20 | 0x7464f8 | 13 | NiProperty |
| NiVisController | 0x00723280 | 0x3c | 0x751a80 | 19 | NiTimeController |
| NiVisData | 0x00722a70 | 0x10 | 0x751a4c | 12 | NiObject |
| NiWireframeProperty | 0x006e70c0 | 0x18 | 0x7466c0 | 13 | NiProperty |
| NiZBufferProperty | 0x006e76c0 | 0x1c | 0x74652c | 13 | NiProperty |
| RootCollisionNode | 0x006a2d30 | 0xb0 | 0x74a6cc | 53 | NiNode |

### 1.1 Base chain (constructors, vtables)
NiObject ctor 0x6e98a0 (vtable 0x750ae4, 11 slots, refcount at +4) -> NiObjectNET ctor 0x6e9ed0 (vtable 0x750b10, 11 slots: the name/extra-data/controller layer; properties, textures and NiSequenceStreamHelper construct directly on this level, with the NiProperty vtable 0x74656c shared by the property classes) -> NiAVObject ctor 0x6eaaa0 (vtable 0x750b40, 37 slots) -> NiNode 0x6c81e0 (vtable 0x74f9c8, 43 slots; the 0xb0-byte NiNode create function builds on 0x6eaaa0 directly, every other node class builds on 0x6c81e0) and NiGeometry 0x6f3d60 (vtable 0x750eb8, 39 slots) -> 0x6efef0 (vtable 0x750cc0, 41 slots, shared by NiTriShape, NiTriStrips and NiParticles) and NiDynamicEffect 0x6f34e0 (vtable 0x750e20) -> NiLight 0x6f9940 (0x751098) and NiTextureEffect 0x6e3620. NiCamera has its own ctor 0x6cc200 on NiAVObject.
Data: NiGeometryData 0x6ef2c0 (0x750c84) -> 0x6ff0e0 (0x751268, shared by TriShape/TriStrips/Particles data) -> NiParticlesData 0x6d1f90; NiTriShapeDynamicData derives from NiTriShapeData 0x6e4710.
Controllers: NiTimeController 0x6fc540 (vtable 0x751200, 25 slots) -> Keyframe 0x70e010, Flip, LightColor, MaterialColor, UV, Vis, Path, Alpha, Roll, LookAt, KeyframeManager, ParticleSystemController 0x709290 (-> NiBSPArrayController 0x723ab0) and an intermediate level 0x725cc0 (vtable 0x751b28) used by NiGeomMorpherController. Particle modifiers share the base vtable 0x751630 (Gravity, Bomb, ColorModifier, GrowFade, Rotation); colliders share 0x751b78 (Planar, Spherical). Accumulators: 0x6f9150 (vtable 0x74697c) -> NiClusterAccumulator 0x6cef00 (0x74fb4c) -> NiAlphaAccumulator (0x7468d0). Extra data: 0x6c5790 (0x74f954) -> String, TextKey, VertWeights.
Nodes by ctor: NiSwitchNode 0x6d7f10 (-> NiLODNode, NiFltAnimationNode), NiBSAnimationNode 0x6f1ac0 (-> NiBSParticleNode).

### 1.2 NetImmerse virtual layout (confirmed on NiNode, NiAVObject, NiObject)
| slot | offset | role | evidence |
|---|---|---|---|
| 0 | +0x00 | scalar-deleting destructor | called with flag 1 when the refcount hits zero (NiObjectDecRef) |
| 1 | +0x04 | type query (returns the class descriptor); has no Ghidra function in NiObject/NiNode | low |
| 3 | +0x0c | Load(stream) | NiNode 0x6ca670 reads child count + link ids; NiObject default 0x6e9ba0 picks a version-dependent link-id read; called by every create function |
| 4 | +0x10 | Link(stream): resolve link ids to objects | NiNode 0x6ca7f0 calls RemapNifLinkIds |
| 5 | +0x14 | RegisterStreamables(stream) -> bool | NiNode 0x6ca8e0 recurses with +0x14 |
| 6 | +0x18 | Save(stream) | NiNode 0x6ca950 writes through stream+0x5c |
| 10 | +0x28 | post-link, default empty | shared stub 0x6e9a00 in every class |
NiAVObject slots 3-6 are 0x6ebd40, 0x6ebea0, 0x6ebee0, 0x6ebf50 (NiNode's versions call them first). NiAVObject vtable also holds the 0x40cde0 empty default repeated for the virtual hooks 14-19, 24-25 and the set-child/get-child pair used by NiNode (+0xa0 set child).

## 2. Game record class table (vtables 0x747644-0x74b6fc)
Every plugin record object (and the data structs below) has the record tag at +4 (little-endian four letters), a flags dword at +8 (bit 1 = modified, bit 6 = 0x40), and a vtable. Two families:
- **Full object classes** (item/actor-base/cell/reference): 82 or 83 slots (stride 0x148 or 0x14c in the vtable area; Container, Creature, Npc, Spell, Light and Weapon are larger, 85-100). Chain: Record ctor 0x4ee8d0 (vtable 0x74a2d8, 9 slots) -> 0x4eee80 (0x74a2fc) -> 0x4f0070 (0x74a580, the shared object base ctor called first by every item constructor). Object base fields: +0x10 and +0x24 ref-counted NetImmerse objects (scene node and icon/node), +0x14 owner list, +0x1c/+0x20 prev/next links, +0x2c id string.
- **Data records** with only 9-12 slots (Race, Class, Skill, MagicEffect?, Faction, Global, Info, Topic ...): the root vtable layout (9 slots) plus a few extras.
Common slots (all verified against the Save of Activator and the fixed addresses shared by all 39 vtables):
| slot | offset | role | confidence |
|---|---|---|---|
| 0 | +0x00 | scalar-deleting dtor (per class; the body 0x49fa50-style function is the vtable-store partner of the ctor) | high |
| 1 | +0x04 | Load: read the record body (CELL 0x4dcbb0, NPC_ 0x4d6350, RACE 0x4a7920 are the named confirmations) | high |
| 2 | +0x08 | Save: write subrecords (Activator writes NAME, MODL, FNAM, SCRI in this slot) | high |
| 3 | +0x0c | shared default 0x4ee930 (no function) | - |
| 4 | +0x10 | shared default 0x4eeab0 (CELL and SCPT override) | - |
| 5 | +0x14 | SetModified(bool): bit 1 of +8 (0x4eecf0) | high |
| 6 | +0x18 | set/clear bit 6 (0x40) of +8 (0x4eedc0) | low |
| 7 | +0x1c | empty default 0x408b30 | - |
| 8 | +0x20 | GetId: string at +0x2c or "" (0x4ef8c0); also called on the script pointer at +0x3c by Save | high |
| 9 | +0x24 | CopyFrom(other record): tag check then field copy (APPA 0x4a01e0, BODY 0x4a1710 confirmed); full classes only | medium |
| 10 | +0x28 | SetId (0x4ef880) | high |
| 14 | +0x38 | GetName (FNAM) used by Save | medium |
| 18 | +0x48 | GetModelPath (MODL) used by Save | medium |
Slot +0xa0 is the "value" getter for items (r39: Clothing 0x4adfb0, Armor and Weapon likewise); slot +0x150 (84) is the add-item virtual of container-like bases (Container, Creature, Npc all point it at 0x4957f0, which calls the inventory add 0x497cd0).
Sizes are the operator new arguments in each class's record factory (M: the factory's per-case allocation sits just before the ctor call).

| class | tag | vtable | slots~ | size | ctor | dtor body |
|---|---|---|---|---|---|---|
| Activator | ACTI | 0x747fc4 | 83 | 0x40 | 0x49f990 | 0x49fa50 |
| Apparatus | APPA | 0x748110 | 82 | 0xb8 | 0x49fe70 | 0x49ff30 |
| Armor | ARMO | 0x748258 | 83 | 0xc4 | 0x4a0360 | 0x4a0450 |
| BodyPart | BODY | 0x7483a4 | 82 | 0x40 | 0x4a1340 | 0x4a1410 |
| Book | BOOK | 0x7484ec | 82 | 0x70 | 0x4a1e90 | 0x4a1f70 |
| Clothing | CLOT | 0x748634 | 82 | 0xb8 | 0x4a2c70 | 0x4a2d60 |
| Container | CONT | 0x74877c | 96 | 0x7c | 0x4a3be0 | 0x4a3ca0 |
| (container-inventory interface, CONT) | CONT | 0x7488fc (8 slots) and 0x74891c (88 slots) | | 0x70 | 0x4a41b0 | 0x4a4450 |
| Door | DOOR | 0x748a7c | 83 | 0x80 | 0x4a5300 | 0x4a53a0 |
| Ingredient | INGR | 0x748bc8 | 82 | 0xe0 | 0x4a57f0 | 0x4a5900 |
| Lockpick | LOCK | 0x748d10 | 82 | 0xb8 | 0x4a5de0 | 0x4a5ea0 |
| MiscItem | MISC | 0x748e58 | 82 | 0x60 | 0x4a6320 | 0x4a6400 |
| Probe | PROB | 0x748fa0 | 82 | 0xb8 | 0x4a68f0 | 0x4a69b0 |
| RepairItem | REPA | 0x7490e8 | 82 | 0xb8 | 0x4a6de0 | 0x4a6ea0 |
| Static | STAT | 0x749230 | 82 | 0x34 | 0x4a72d0 | 0x4a7350 |
| Race | RACE | 0x749378 | 9 | 0x1d8 | 0x4a7530 | 0x4a7680 |
| Class | CLAS | 0x74939c | 9 | 0x94 | 0x4a7ee0 | 0x4a7f90 |
| Skill | SKIL | 0x7493c0 | 9 | - | 0x4a8680 | 0x4a87a0 |
| MagicEffect (GUESS; no tag) | - | 0x7493e4 | 9 | - | 0x4a8c90 | 0x4a8e70 |
| Spell | SPEL | 0x749408 | 80 | 0xf8 | 0x4a9fd0 | 0x4aa0e0 |
| Enchanting | ENCH | 0x749548 | 79 | 0xf8 | 0x4aada0 | 0x4aaea0 |
| Alchemy | ALCH | 0x749684 | 82 | 0x120 | 0x4aba40 | 0x4abb70 |
| Faction | FACT | 0x7497cc | 9 | 0x2a0 | 0x4acc20 | 0x4accf0 |
| GlobalVariable | GLOB | 0x7497f0 | 10 | 0x38 | 0x4ad980 | 0x4ad9f0 |
| DialogueInfo | INFO | 0x749818 | 9 | - | 0x4ae7a0 | 0x4ae8a0 |
| DialogueTopic | DIAL | 0x74983c | 11 | 0x30 | 0x4b2230 | 0x4b2aa0 |
| GameSetting | GMST | 0x749868 | 19 | 0x18 | 0x4b6d80 | 0x4b6e80 |
| LandTexture | LTEX | 0x7498b4 | 9 | - | 0x4c9490 | 0x4c9590 |
| Land | LAND | 0x7498d8 | 32 | - | 0x4c9ff0 | 0x4ca1a0 |
| LeveledCreature | LEVC | 0x749958 | 84 | 0x44 | 0x4cf1a0 | 0x4cf250 |
| LeveledItem | LEVI | 0x749aa8 | 83 | 0x40 | 0x4d0500 | 0x4d05b0 |
| Light | LIGH | 0x749bf4 | 125? | 0x74 | 0x4d1ba0 | 0x4d1c90 |
| Npc | NPC_ | 0x749de8 | 96 | 0xf0 | 0x4d5980 | 0x4d5b20 |
| (Npc instance interface) | NPC_ | 0x749f68 | 100 | - | 0x4d82b0 | 0x4d8300 |
| Creature | CREA | 0x747a74 | 96 | 0xe8 | 0x49c0c0 | 0x49c280 |
| (Creature instance interface) | CREA | 0x747bf4 | large | - | 0x49d410 | 0x49d4f0 |
| Cell | CELL | 0x74a0f8 | 9 | 0x94 | 0x4db500 | 0x4db660 |
| Reference | REFR | 0x74a140 | 82 | - | 0x4e45c0 (GUESS) | |
| Weapon | WEAP | 0x74a7a4 | 85 | 0x78 | 0x4f1ee0 | 0x4f1fa0 |
| Pathgrid | PGRD | 0x74a8f8 | 10 | 0x3c | 0x4f3b50 | 0x4f3c10 |
| Script | SCPT | 0x74a990 | 12 | 0x70 | 0x4fd830 | 0x4fd8e0 |
| Sound | SOUN | 0x74a9c0 | 11 | 0x58 | 0x510490 | 0x510500 |
| SoundGen | SNDG | 0x74a9ec | 10 | 0x3c | 0x511450 | 0x5114a0 |
| Birthsign | BSGN | 0x747644 | 10 | 0x58 | 0x4745c0 | 0x474680 |
| Region | REGN | 0x7477bc | 10 | 0x78 | 0x480c40 | 0x480d10 |
| StartScript | SSCR | 0x747810 | 10 | 0x34 | 0x482870 | 0x482900 |
| AnimationGroup | ANIG | 0x747880 | 12 | - | 0x4927f0 | 0x492880 |
| Weather records (11 types) | - | 0x746bd4-0x746ca0 | 4-6 each | - | ConstructXxxWeatherRecord (names exist) | |
| CellManager | - | 0x747838 / 0x74784c | | 0x24 | 0x483620 | |
| InventoryEntry/ItemStack (GUESS) | - | 0x747a60 | | 0x18 | 0x4974a0 | |
| ActiveSpell (tag SPLL) | SPLL | 0x74aa14 | 9 | | 0x5122c0 | 0x512190 |

Container, Creature and NPC each carry two vtable families: the record class (above) and an instance/inventory interface (second entries); r39's note that AddItem reaches the "instance vtables 0x7488fc / 0x747bf4 / 0x749f68" fits these.

### Mobile objects (actors, projectiles)
| class | tag | vtable | size | ctor |
|---|---|---|---|---|
| MobileActor (GUESS) | MACT | 0x74ab4c / 0x74ac54 / 0x74ac64 (66/4/61 slots~) | 0x44 sub-object | 0x51f600 (and ConstructActorBase 0x51f970) |
| MobileNpc | MACH | 0x74ae6c (78) | 0x56c | 0x54c930; builder ConstructNpcActor 0x54ca50 |
| MobileCreature | MACR | 0x74afa4 (71) | 0x3d8 | 0x55a2e0 |
| (MMBL, role unknown) | MMBL | 0x74b0c0 (45) | | 0x55e3e0 |
| MobilePlayer | MACP | 0x74b174 (80) | | 0x5662f0; builder 0x565b80 |
| MobileProjectile | MPRJ | 0x74b2b4 (43) | 0xac | 0x572340 |
| MobileSpellProjectile | MPSP | 0x74b360 (15) | 0xb4 | 0x575710 |
Known slots from r39: projectile +0x14 BeginMove, +0x80..+0x8c contact handlers, +0x98 Launch, +0x9c Init/AddToManager, +0xa0 FillSaveRecord; actor +0xe4 on the NPC class = ComputeArmorRatingAllSlots 0x54d3b0.

## 3. Findings worth acting on
1. **Three existing names are Save functions, not loaders**: 0x4f2490 (GUESS_LoadWeaponRecord), 0x4a60b0 (GUESS_LoadLockpickRecordA) and 0x4a6b70 (GUESS_LoadProbeRecordB) sit in vtable slot 2 (+0x08) of the Weapon (0x74a7a4), Lockpick (0x748d10) and Probe (0x748fa0) classes and write subrecords (6-7 WriteChunk calls, no reads). This also settles which of 0x4a60b0/0x4a6b70 is the lockpick (0x4a60b0, class LOCK) and which the probe (0x4a6b70, class PROB), left open in r42. The loaders of those classes (slot 1, +0x04) have no Ghidra function yet (0x4f2190 Weapon, 0x4a5f60 Lockpick, 0x4a6a20 Probe, and most item classes); creating functions there is the way to organise the load code.
2. `RegisterNifLoader` 0x6c4460 is a registry insert with 12983 call sites; the "global hash set" label was misleading. The 87 pairs are the complete list of block types the NIF reader can instantiate.
3. NIF read order is +0xc (Load) then +0x10 (Link), not +0x10 and +0x28 as in r44 3a; +0x28 is an empty post-link default.
4. All item classes share one Save/Load/Copy layout with slots 0-2 and 9 per class; the shared slots live at 0x4ee930-0x4f1c50, so naming the ~39 per-class slots 0, 1, 2, 9 covers the record I/O of the whole game (the TSV carries the 38 slot 0, 2 and 9 functions that already exist in Ghidra; slot 1 loaders mostly need function creation).

## 4. Not done
- Actor-side classes (actor magic list, AI planner, animation controller, inventory manager) have only constructor-level anchors here (ActiveSpell, ActorBase/Mobile family); their method tables were not read.
- The full per-slot semantics of the 82-slot record vtable beyond slots 0-10, 14, 18, 40 (0xa0), 84 (0x150) is not done.
- Slot counts are approximate where vtables abut; sizes are from the factory.
