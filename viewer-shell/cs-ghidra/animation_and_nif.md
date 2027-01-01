# Animation and NIF models

This file covers how the game (and, where noted, the CS) reads NIF models: the accepted versions, the stream reader and
its block classes, mesh loading and the X-file / `.KF` keyframe extraction, the draw order rules that come from the file
(NoSorter, NiSortAdjustNode), and the actor animation system: base animation files, skeletons and the three body slots,
groups and text keys, playback per group kind, group choice, playback rate, head tracking and the ranged aim, SkipAnim,
blink and lip sync, the first-person body and the inventory's character picture.
Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

Note on programs: r6, r9, r10, r19, r24-r29 were read in /Morrowind.exe (the Code Patch build); from r37 on, rounds read
/Morrowind.Original.exe (same addresses outside patched code). Where a Code Patch routine was read by mistake this is
marked as a correction.

## 1. NIF files: versions and the stream reader

### 1.1 Accepted versions

- The header line is "NetImmerse File Format, Version x.x.x.x" (string table 0x7c463c; header string 0x7c46ac, short
  header 0x7c46ec). The header check is `CheckNifHeader` 0x6c3790. [settled; r6 §1, r44_anim §3a]
- The version is packed one byte per component (4.0.0.2 = 0x04000002). The accepted range is an inclusive min/max pair
  set at startup (initializers 0x6c29c5 -> min DAT_007ddd48, 0x6c2a35 -> max DAT_007ddc18) from the strings 0x7c46d4
  "3.3.0.4" (min) and 0x7c46dc "4.0.0.2" (max). So 3.3.0.4 <= version <= 4.0.0.2 loads: 4.0.0.0, 4.0.0.1 and every
  3.3.0.x from 3.3.0.4 up, not only 4.0.0.2. [settled; r44_anim §3a, r6 §1, r19 §5]
- Two more packed thresholds exist: 0x7c46e4 "3.3.0.7" (link-id style) and 0x7c4704 "3.3.0.10" (header format). The
  packer helper 0x6c4cd0 is only called with these strings. [settled; r6 §1, r19 §5, r24 §4]
- A scan of all 977k instructions found no immediate compare against 0x04000000, 0x04000001, 0x04000002, 0x03030007 or
  0x0303000a; no block reader switches on 4.0.0.0 / 4.0.0.1 / 4.0.0.2. Every file from 3.3.0.10 up takes the same header,
  link and footer path, and 4.0.0.0 reads its blocks exactly as 4.0.0.2. [settled; r19 §5, r24 §4, r44_anim §3a]
  - A compare against a version value loaded from the stream would not show in that scan; the per-class loaders were not
    each read. [open (M-H); r19 §5, r24 §4]
- Users of the 3.3.0.7 threshold: the footer reader `ReadNifRootLinks` 0x6c3be0, the link-id remap 0x6c3640, and the
  per-block link reader choice `GUESS_ChooseNifBlockLinkReader` 0x6e9ba0 (0x6c3320 vs 0x6c3180). Users of 3.3.0.10:
  0x6c3dd0, 0x6c3790, `GUESS_LoadNifStreamBlocks` 0x6c4000. The max 4.0.0.2 is only the upper accept bound (0x6c3790,
  0x6c4590). [settled; r19 §5, r24 §4]
- Below 3.3.0.7 (3.3.0.4-3.3.0.6) per-block link ids are raw 4-byte values mapped through a hash table (0x6e9ba0 reads 4
  bytes and registers the value through 0x6c3320, then the common 0x6c3180); footer root links are resolved the same way
  (0x6c3be0 calls 0x6c52f0). From 3.3.0.7 on, links are plain indices into the block array. [settled; r24 §4]
- Below 3.3.0.10 there is no footer (0x6c4000 skips `ReadNifRootLinks`) and the version is parsed from the header text's
  last token; at or above it the version is a 4-byte integer after the text line, and the block count is read from the
  header only on that newer path. [settled; r24 §4, r6 §1]
- App (as of r24): gardenfell-nif `stream.rs` reads 4.0.0.0-4.0.0.2 as one layout (agrees); `nif.rs` refuses 3.x, so
  3.3.0.4-3.3.0.9 files the game loads are refused; the `nif.rs` comment "reads nothing but 4.0.0.2" is wrong.
  [settled; r19 §5, r24 §4]

### 1.2 Errors

- On failure the reader sets an error code at 0x7ddd50 and a message at 0x7ddd58: 1 "cannot load file" (0x6c41d0),
  2 "is not a NIF file", 3 "NIF version is too old." (0x74f8a4), 4 "Unknown NIF version." (0x74f8bc), 5 "cannot find
  create function" (unknown block class; logs "NiStream: Unable to find loader for ..."). [settled; r6 §1, r44_anim §3a]
- The load returns false; callers (e.g. 0x4083d0) log through 0x476e20 ("Failed to load ...") and carry on: no crash,
  the mesh is skipped, not partly loaded. The plain and the animated objects' loaders both answer false then (0x4f1380, 0x4f0400). [settled; r117 §5]

### 1.3 Blocks

- Every block starts with its class name as a counted string. Two reserved names: "Top Level Object" (marks a root; a
  link id follows) and "End Of File" (ends the block list). [settled; r44_anim §3a]
- The class name is looked up in a global hash table (DAT_007dde5c) of name -> create function; a miss fails the stream
  with error 5. After all objects are created, each object's load virtual runs in file order, then the link-fixup pass.
  [settled; r44_anim §3a] (The slot numbers of those virtuals are in section 2.3.)

### 1.4 Roots

- The footer reader 0x6c3be0 (called from 0x6c4000 after all blocks) reads a 4-byte count, resizes the stream's root
  array (stream+0x60) to it and stores every link id: all roots are kept, none dropped, no failure for a count above 1.
  [settled; r6 §2]
- Consumers read only element 0 (0x4083d0 takes the first entry; the main mesh-load callers of 0x6c41d0 use the first
  root). So dbs_meatstick.nif loads but only its first "Emitter" root is attached; the second is released with the
  stream. [open (M-H: one consumer decompiled fully); r6 §2]
- The mesh loader `GUESS_LoadMeshFile` 0x47d0c0 checks the root count: base_anim.1st / base_anim_female.1st must have
  exactly 2 roots (the second is the camera: "The 1st person animation ... needs to be exported with a camera"), any
  other file exactly 1 ("Only one root object allowed on file"). Whether a 2-root ordinary file is then rejected or used
  by its first root was not stated. [settled; r44_anim §3b, r62_first_person §3] (outcome: [open (M); r44_anim §3b, r6 §2])

### 1.5 The CS

- The CS has the same strings: header 0x6caa74, short header 0x6caab4, "3.3.0.4", "4.0.0.2", "3.3.0.7" at 0x6caa9c,
  "3.3.0.10" after; "NIF version is too old." 0x679788, "Unknown NIF version." 0x6797a0, used in 0x5ae080. [settled; r6 §1]
- That its logic matches the game's was not decompiled in full. [open (M); r6 §1]

Sources: [r6](archive/r6.md), [r19](archive/r19.md), [r24](archive/r24.md), [r44_anim](archive/r44_anim.md), [r62_first_person](archive/r62_first_person.md)

## 2. NetImmerse classes

### 2.1 Registered block classes

- The game registers 87 block classes, each with a create function. The table below gives class, create function,
  object size, final vtable, approximate vtable slot count and base class (the first constructor the create function
  calls). [settled; r45_classes §1]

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
| NiGeomMorpherController | 0x00717540 | 0x44 | 0x7515a0 | 21 | NiTimeController (via 0x725cc0) |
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
| NiRenderedTexture | 0x006dc200 | 0x34 | 0x7503a8 | 26 | NiTexture (vt 0x7503dc) |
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
| NiSourceTexture | 0x006debb0 | 0x3c | 0x75062c | 16 | NiTexture (vt 0x7503dc) |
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

- An earlier list of the engine's class-name strings (registration list 0x774280-0x776c24, 0x785f98, 0x789998,
  0x789f48, 0x7b0eb0) did not say which names had create functions; it also names BSMirroredNode and NiBone, which are
  not in the registered table, and lacks RootCollisionNode, which is. The table above is the registered set.
  [settled; r45_classes §1, r44_anim §3a]

### 2.2 Base chain (constructors and vtables)

- NiObject ctor 0x6e98a0 (vtable 0x750ae4, 11 slots, refcount at +4) -> NiObjectNET ctor 0x6e9ed0 (vtable 0x750b10, 11
  slots: name / extra data / controllers; properties, textures and NiSequenceStreamHelper build directly on this level,
  the property classes sharing the NiProperty vtable 0x74656c) -> NiAVObject ctor 0x6eaaa0 (vtable 0x750b40, 37 slots).
  [settled; r45_classes §1.1]
- NiNode 0x6c81e0 (vtable 0x74f9c8, 43 slots; the NiNode create function builds on 0x6eaaa0 directly, every other node
  class builds on 0x6c81e0). NiGeometry 0x6f3d60 (vtable 0x750eb8, 39 slots) -> 0x6efef0 (vtable 0x750cc0, 41 slots,
  shared by NiTriShape, NiTriStrips and NiParticles). NiDynamicEffect 0x6f34e0 (vtable 0x750e20) -> NiLight 0x6f9940
  (0x751098) and NiTextureEffect 0x6e3620. NiCamera has its own ctor 0x6cc200 on NiAVObject. [settled; r45_classes §1.1]
- Data: NiGeometryData 0x6ef2c0 (0x750c84) -> 0x6ff0e0 (0x751268, shared by TriShape / TriStrips / Particles data) ->
  NiParticlesData 0x6d1f90; NiTriShapeDynamicData derives from NiTriShapeData 0x6e4710. [settled; r45_classes §1.1]
- Controllers: NiTimeController 0x6fc540 (vtable 0x751200, 25 slots) -> Keyframe 0x70e010, Flip, LightColor,
  MaterialColor, UV, Vis, Path, Alpha, Roll, LookAt, KeyframeManager, ParticleSystemController 0x709290 (->
  NiBSPArrayController 0x723ab0), and an intermediate level 0x725cc0 (vtable 0x751b28) used by NiGeomMorpherController.
  Particle modifiers share base vtable 0x751630 (Gravity, Bomb, ColorModifier, GrowFade, Rotation); colliders share
  0x751b78 (Planar, Spherical). [settled; r45_classes §1.1]
- Accumulators: 0x6f9150 (vtable 0x74697c) -> NiClusterAccumulator 0x6cef00 (0x74fb4c) -> NiAlphaAccumulator
  (0x7468d0). Extra data: 0x6c5790 (0x74f954) -> String, TextKey, VertWeights. Nodes: NiSwitchNode 0x6d7f10 (->
  NiLODNode, NiFltAnimationNode), NiBSAnimationNode 0x6f1ac0 (-> NiBSParticleNode). [settled; r45_classes §1.1]

### 2.3 Virtual layout (confirmed on NiNode, NiAVObject, NiObject)

| slot | offset | role | evidence |
|---|---|---|---|
| 0 | +0x00 | scalar-deleting destructor | called with flag 1 when the refcount hits zero (NiObjectDecRef) |
| 1 | +0x04 | type query (returns the class descriptor); no Ghidra function in NiObject / NiNode | low |
| 3 | +0x0c | Load(stream) | NiNode 0x6ca670 reads child count + link ids; NiObject default 0x6e9ba0 picks a version-dependent link-id read; called by every create function |
| 4 | +0x10 | Link(stream): resolve link ids to objects | NiNode 0x6ca7f0 calls RemapNifLinkIds |
| 5 | +0x14 | RegisterStreamables(stream) -> bool | NiNode 0x6ca8e0 recurses with +0x14 |
| 6 | +0x18 | Save(stream) | NiNode 0x6ca950 writes through stream+0x5c |
| 10 | +0x28 | post-link, default empty | shared stub 0x6e9a00 in every class |

- [settled; r45_classes §1.2] Slot 1's role is low confidence [open (L); r45_classes §1.2].
- r44 called the per-object load virtual "+0x10" and the link fixup "+0x28"; by this table +0x0c is Load, +0x10 Link
  and +0x28 an empty post-link stub. [corrected; r45_classes §1.2 over r44_anim §3a]
- NiAVObject slots 3-6 are 0x6ebd40, 0x6ebea0, 0x6ebee0, 0x6ebf50 (NiNode's versions call them first). The NiAVObject
  vtable also holds the empty default 0x40cde0 for hooks 14-19 and 24-25, and the set-child / get-child pair used by
  NiNode (+0xa0 set child). [settled; r45_classes §1.2]

Sources: [r45_classes](archive/r45_classes.md), [r44_anim](archive/r44_anim.md)

## 3. Loading a model in the game

### 3.1 The mesh path and the load

- `GUESS_LoadMeshFile` 0x47d0c0: the path is "Meshes\<name>" (an absolute "X:" path is used as given), extension
  replaced by .nif, loaded through the stream (0x6c41d0) with the texture-path prefix "Textures". [settled; r44_anim §3b]
- The loader wrapper 0x4d2440 / 0x4f0400 makes a new empty NiNode (0x6c81e0) only when the file's root is not a NiNode
  (a bare shape root); a NiNode root is used as is. [settled; r26 §1]
- No code in the general mesh loader strips NiStencilProperty or rewrites property flags for ordinary meshes (in the
  functions read, 0x4f0400 and 0x4f1850 too). [settled; r123 §5]
- `LoadNifMeshRoot` 0x4083d0 is the cursor loader ("Failed to load cursor"), not the general path: it forces an
  alpha-less property set on the root (0x405960(prop,0,0) and (prop,1,9)), sets flag bits (&0xf3ff | 0x1000) and a byte
  0xfa (250) on a created property. [settled; r44_anim §3b]
- Bounding-box nodes: 0x472b70 walks the nodes named in the list at 0x789498 (starting "Bounding Box") of a freshly
  loaded animation root and calls a virtual (+0x98) on each, most likely hiding or removing them from rendering.
  [open (M-L); r44_anim §3b]
- On loading a skeleton, `sg_removeNonBipOrBBoxObjectsRecursive` 0x472c00 removes every named shape except "Tri
  Bounding Box", hides "Tri Shadow", and keeps any shape without a name. [settled; r63_paper_doll §6]

### 3.2 X files and the `.KF` keyframe files

- The X files ship in the three BSAs, each `.kf` with its X `.nif`. The X `.nif` keeps every controller but the keyframe ones. 0x47d0c0
  does not test for an existing X file, and a wrong number of roots only logs an error: it goes on with the first root. [settled; r85_data_rows §4]
- No shipped skeleton of people, beasts or the werewolf has SwimAttack1; only the horkers and `swimmer` do. [settled; r85_data_rows §5]
- Morrowind does have keyframe files: the exe holds the extensions as plain "KF" (0x789d84) and "NIF" (0x789d88), with
  no dot, which is why no ".kf" string exists. r10 and r19 said the exe knows only .nif names and "Morrowind has no .kf
  files"; r25 found the extraction strings and r26 the path rule. [corrected; r26 §7, r25 §R25-11 over r19 §3, r10 §1]
- Path builder `BuildMeshVariantPath` 0x47d870 (model path, extension, buffer, "with Data Files"): puts an X in front of
  the file name ("Meshes\" + directory + "X" + name; format "%s\X%s" 0x789e94 for a bare name), cuts the extension
  unless it is ".1st", then appends "." and the new extension. So the files are Meshes\<dir>\X<name>.KF and
  Meshes\<dir>\X<name>.NIF, case-insensitive; .1st is kept (base_anim.1st -> Xbase_anim.1st.KF). A model whose name
  already starts with X gets "XX...". [settled; r26 §7, r44_anim §3b]
- Load: 0x4edbf0 builds the .KF path (no Data Files) and loads it through the keyframe manager 0x70f8d0 (failure logs
  0x7a8a78 "Could not create KeyframeManager Sequence for ..."), then runs `ParseAnimationTextKeys` 0x4c30f0. Cached by
  model name in 0x4ee200 (which, through 0x4ee0a0, resolves the cache by the X path first). Used by `LoadBaseAnimFiles`
  0x4c27c0, the per-object loader 0x4d2590 (only when `DoesGameFileExist(model)`), and 0x4f0400 (the object's model: if
  a virtual "animated" flag, vtable +0x148, is set it loads Meshes\...\X<name>.NIF in place of the plain mesh).
  [settled; r26 §7, r44_anim §3b]
- `DoesGameFileExist` 0x47d640: with Morrowind.ini [General] SkipKFExtraction (0x789d58) nonzero a model "has" an
  animation when its X<name>.KF exists; with 0 it tests the plain mesh file. [settled; r26 §7]
- Extraction (0x47d0c0 -> 0x47ce20): at startup, when SkipKFExtraction is 0 and any mesh is newer than the registry
  value "Last Keyframe Extract Time" (0x47cc90, a scan of Data Files\Meshes), and whenever a loaded tree holds keyframe
  animation (0x46c570 finds a controller class under the root), the game writes X<name>.NIF and X<name>.KF to disk next
  to the mesh, creating the directory, and registers them with the archive manager (0x493580). Unnamed controllers are
  named "kfco%u"; "Bip01 Footsteps" is skipped. "ModelList still has %d KF files" is 0x7a8ac0. [settled; r26 §7, r44_anim §3b, r25 §R25-11]
- The .KF holds a NiSequenceStreamHelper with the text keys and the per-bone keyframe controllers. What the X .NIF
  holds is read two ways: the mesh with its keyframe controllers and text keys removed (r26), or "the model with its
  keyframe controllers" (r44). [open (M); r26 §7, r44_anim §3b]
- Whether vanilla ships the X files in Morrowind.bsa: r26 says it does (a mod mesh without them gets them generated into
  the loose Meshes folder on first run); r44 says they are made by the game at first load and not shipped. That 0x47d0c0
  does not itself test for an existing X file is M. [open (M); r26 §7, r44_anim §3b]
- App (as of r26): `world.rs` `kf_beside` / `x_twin` agree for vanilla and for replacers that ship X files; `x_twin`
  needs the X .nif where the game (SkipKF 1) needs only the X .kf; the ".1st" rule is not modelled; a mod mesh with
  embedded controllers and no X pair is shown from its own controllers (probably the same result). [settled; r26 §7]

### 3.3 A placed model and its root transform

- A placed model is the cached root cloned (0x4d22d0 calls the node clone 0x48eb00 and names it "CLONE %s" 0x792b04);
  the clone is stored as the reference's own scene node (0x4eb690). So the file's root node is the reference node.
  [settled; r26 §1]
- The root's own transform is thrown away: the reference's position, rotation and scale (x the object's) overwrite it
  (0x4e81a0, 0x4e8450). r26 had inferred this without the setter. [settled; r58_open §29, r26 §1]
- A bare-shape root (no node of its own) keeps its own transform under the wrapper node. [open (L, unchecked); r26 §1]
- App (as of r58): `nif.rs` `node_trafo` skips the root's own transform: right. [settled; r58_open §29]

Sources: [r10](archive/r10.md), [r19](archive/r19.md), [r25](archive/r25.md), [r26](archive/r26.md), [r44_anim](archive/r44_anim.md), [r58_open](archive/r58_open.md), [r63_paper_doll](archive/r63_paper_doll.md)

## 4. Draw order from the file: the accumulator, NoSorter and NiSortAdjustNode

### 4.1 A frame

- Render of a frame, 0x6cc7b0 (the camera click; called by every view): (1) the accumulator at renderer+0x144 slot +8
  is started (vtable +0x2c, 0x6cf090) with the camera; (2) one traversal from the root (0x6eb480: cull test, then the
  node's DisplayInternal at vtable +0x78), NiNode children in array order = tree order; (3) accumulator finish (vtable
  +0x30, 0x6cf0e0) sorts the queued items far to near and draws each through 0x6f51d0, which sets the renderer's
  accumulator slot to none and calls the shape's DisplayInternal, so it renders at once. [settled; r28 §2]
- The geometry's own DisplayInternal doing "register, else render" is inferred from both ends (NiTriShape display
  0x6e4f90 draws when the accumulator says no). [open (M-H); r28 §2, r27 §1]
- Rule: with no accumulator, or when the accumulator refuses a shape, it is drawn immediately at its traversal point;
  accepted shapes are queued for the far-to-near pass. So opaque shapes are drawn at once in tree order (no texture or
  state sort), blended non-NoSorter shapes wait for the sorted pass. [settled; r28 §2, r37 §4]
- Depth is less-or-equal, so of two surfaces at one depth the later drawn wins (with the property's test bit off,
  always). r37 had left the depth test unread. [settled; r58_open §29 over r37 §4]

### 4.2 NoSorter (NiAlphaProperty bit 13)

- NiAlphaProperty flags (dump 0x6cff30): bit 0 blend, bits 1-4 source, 5-8 destination, 9 test, 10-12 test mode, 13
  NoSorter (label "NoSorter" 0x7c48a8). [settled; r26 §3]
- The accumulator the game creates (0x429870 makes the default; NiAlphaAccumulator, creator 0x6cf790, vtable
  0x7468d0) has its register method at 0x429b90 (slot 13, vtable +0x34). It queues a shape only if its alpha property
  has blend bit 0 set and not (the "observe NoSortHint" byte at accumulator+0x48 and bit 13). Both constructors
  (0x6cf710, 0x6cf790) set that byte; the main window sets the accumulator to heed the hint (0x429a8e). So a NoSorter
  blended shape is drawn immediately, in tree order, blend on, depth as its own properties say. The alpha test bit (9)
  plays no part; depth writes come from NiZBufferProperty. r26 had not found the reading code. [settled; r27 §1, r28 §2, r58_open §20, r26 §3]
- The sky's sun alpha property and the screen fader set bit 13. [settled; r27 §1]
- App (as of r28): `06_gl.js` draws NoSorter shapes after all solid shapes, in texture-group order (a deliberate choice,
  labelled as the page's own); the game draws them in tree order among the opaque shapes, so the result differs only
  where a NoSorter shape precedes opaque shapes behind it in the file (why vanilla meshes put a pool bottom before the
  water). r58 calls the `06_gl.js` rule right. [settled; r28 §2, r37 §4, r58_open §20]

### 4.3 NiSortAdjustNode

- Create 0x6de260 (object 0xb8 bytes: NiNode + mode at +0xb0, sub-sorter at +0xb4), clone 0x6de180, vtable 0x750580,
  Display 0x6de030. [settled; r26 §3]
- Display only swaps the renderer's accumulator slot for the duration of its children, then puts the old one back. It
  never touches depth write, depth test or blend state. [settled; r28 §2, r37 §4]
  - Mode 0 INHERIT: children display with the current accumulator.
  - Mode 1 OFF: slot := none (0x471b00 with null), then the plain NiNode children display (0x6c9190). Every shape below
    is rendered at once in tree order during the main traversal, mixed with the opaque shapes, blend on where its alpha
    property says, and before the frame's sorted pass (so every sorted shape later tests against their depth).
  - Mode 2 SUBSORT: slot := the node's own accumulator (+0xb4; its start 0x2c is called with the camera; if it refuses,
    the slot is cleared and children draw as in OFF); children register into it (refused ones draw at once); then its
    finish (0x30) sorts and draws its queue, all at the node's place in the traversal, before the main sorted pass.
  [settled; r28 §2, r37 §4]
- The sub-accumulator is most likely the same alpha accumulator class. [open (M); r28 §2]
- App (as of r28/r37): mode 1 shapes are routed through the NoSorter path (solid phase, blend on), kept in tree order only
  within a texture group; mode 2 groups are sorted among themselves and drawn before the main sorted pass. Drawing them
  in tree order across groups (`sortOrd`) is the exact change still left. [settled; r28 §"Status", r37 §4]

Sources: [r26](archive/r26.md), [r27](archive/r27.md), [r28](archive/r28.md), [r37](archive/r37.md), [r58_open](archive/r58_open.md)

## 5. Animation files and skeletons

### 5.1 The base animation files

- Strings: base_anim.nif 0x7a62ac, base_anim.1st.nif 0x7a62bc, base_anim_female.nif 0x7a62d0, base_anim_female.1st.nif
  0x7a62e8, base_animKnA.nif 0x7a6e70 (beast races). "xbase_anim_female" is not in the exe (the X name is built by the
  path builder, section 3.2). The loader adds the Meshes\ prefix. [settled; r10 §1, r26 §7]
- 0x4c2720(sex, firstPerson) returns the name: sex 0 -> base_anim(.1st).nif, sex 1 -> base_anim_female(.1st).nif.
  [settled; r10 §1]
- `LoadBaseAnimFiles` 0x4c27c0 loads (sex 0,1) x (3rd, 1st) through the mesh cache and each file's X twin; each is loaded
  only if it exists (0x47d640), so a missing female file leaves its slot empty with no error. Groups are indexed by
  group number from each ANIG record (anim+0x9dbc + (slot*0x96 + group)*4). [settled; r10 §1, r44_anim §3b]
- Required and forbidden groups are checked (table 0x7a6008: 1 = must exist, "Missing required anim group %s"; -1 =
  "Please remove anim group %s in ...") only for the male third-person base. The beast set (base_animKnA.nif,
  base_animKnA.1st.nif, argonian_swimKnA.nif) gets the same checks. [settled; r10 §1, r44_anim §3b]
- Which file an actor uses (`PickNpcAnimationFileName` 0x4d5df0): Player1stPerson -> Wolf_Skin.1st.nif when the player
  is a werewolf, else base_anim.1st.nif or base_anim_female.1st.nif by the female bit; otherwise the actor record's own
  animation string when set (creatures, and NPCs that have one); else a beast race (race flags bit 1) ->
  base_animKnA.nif; else by sex base_anim.nif / base_anim_female.nif (0x4c2720); last fallback man_size_test.nif.
  [settled; r44_anim §3b, r10 §1]
- Layering (`ApplyNpcBaseAnimation` / `loadReloadMergeBaseAnims` 0x4e6220, NPC_ branch, tag 0x5f43504e): the male base
  is always applied first (0x4c2790(...,0,first), mode 2); then a beast's KnA groups over it whatever the sex, else, for
  a woman (NPC flags byte +0x34 bit 0) whose female file exists (0x4c2760(world,1,first) != 0), the female file over it
  (mode 1). The female file is an overlay, not a replacement: groups it lacks come from the male file. The skeleton stays
  the one by sex. r10 had the overlay at medium. [settled; r62_first_person §3, r44_anim §3b, r10 §1]
- App (as of r44): the Preview should pick base_animKnA for Argonian / Khajiit NPCs when their animation is shown
  (`npc.rs` to check). [settled; r44_anim §"Differences"]

### 5.2 Creatures

- A creature's own NIF (or its X twin) supplies the groups it defines. [settled; r19 §3, r44_anim §3b]
- A Biped creature keeps its own model and bones; groups its own file lacks come from the male third-person base (0x4e6220).
  Any other creature has its own file's groups only. App: right (`models.rs` `anim_sources`). [corrected; r113 §7 over r44_anim §3b]

### 5.3 The skeleton split into three body sections

- `SplitSkeletonBodyParts` 0x46bb50 builds three sequences per source skeleton from three bone-name lists (pointer table
  0x788b20 -> 0x788a24 / 0x788a68 / 0x788acc, each ending with the empty string): [settled; r28 §"What a slot is"]
  - Slot 0 Lower: Bip01, Bip01 Pelvis, Bip01 Spine, R and L Thigh / Calf / Foot / Toe0, MRT, Bip01 Tail, Tail1, Tail2, Tail3.
  - Slot 1 Upper: Bip01 Spine1, Spine2, Neck, Head, R Clavicle, R UpperArm, R Forearm, R Hand, all R fingers (0..4, with
    01/02-style joints), Weapon Bone.
  - Slot 2 Special: Bip01 L Clavicle, L UpperArm, L Forearm, L Hand, all L fingers: the left arm and nothing else.
- "Shield Bone", FootWater* and any bone in no list are driven by no slot. [settled; r28 §"What a slot is"]
- Matching: the unpatched game takes an exact name match (case ignored, every match; r113 §7); the Code Patch (fix 132 "Improved animation
  support") makes it a substring match, every match. [settled; r40_mcp_a (fix 132)]
- A skeleton where any of the three lists matches no bone drops all three sequences (all or nothing). The unpatched game
  does the same, with a message, and the file then animates nothing. The split is done only for Biped creatures and people whose model has the
  expected root bone; any other plays the whole file as one lower part (0x46ba30). [settled; r113 §7, r28 §"What a slot is"]
- Mapping to OpenMW's four bands: Lower = LowerBody; Upper = Torso + RightArm (+ Weapon Bone); Special = LeftArm. The
  only difference is that OpenMW lets Torso and RightArm take different groups. r27 had said LeftArm has no game
  counterpart. [corrected; r28 §"Wraithguard" over r27 §7]
- App (as of r28): `viewcore/src/anim.rs` header and `BONE_GROUPS` doc now say this; "Shield Bone" in its LeftArm is the
  app's own. [settled; r28 §"Status"]

### 5.4 Named nodes and skinning

- Head tracking and weapon attach use named nodes ("Bip01 Head", "Weapon Bone", "Shield Bone"); "Bip01 Footsteps"
  (0x789d6c) is the footstep / sound position node. [settled; r44_anim §3b]
- `bindRootAndBones` 0x46b950 stores the root at anim+0 and looks up Bip01 Spine1 (+0x14), Spine2 (+0x18) and Head (+0x20).
  [settled; r92_scripts_items_keys §4]
- NPCs wear their body parts on the Bip01 skeleton of base_anim; the skeleton per race / sex comes from BODY records,
  not the animation file. Not re-read. [open (M); r44_anim §3b]
- NiSkinData 0x6d0c90 and NiSkinInstance 0x6d19a0 / 0x6d1a20: bones are linked by number in the file, never by name; the partition
  link is read from version 4.0.0.1 on. 0x410b00 is the enchantment shine. [settled; r123 §5]

Sources: [r10](archive/r10.md), [r19](archive/r19.md), [r26](archive/r26.md), [r27](archive/r27.md), [r28](archive/r28.md), [r44_anim](archive/r44_anim.md), [r46_classes](archive/r46_classes.md), [r62_first_person](archive/r62_first_person.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 6. Animation groups and text keys

### 6.1 The 150 groups

- Group names: table 0x78a970 (150 entries, descending string addresses; two names sit elsewhere: 67 "Jump" at 0x7758bc,
  144 "Shield" at 0x78975c). Kinds: `AnimationGroupKindTable` 0x78b0a8, one dword per group (0 once, 1 loop, 2..7 others).
  Key names: table 0x78abc8 (8 columns per action). Allowed keys per group come from 0x78b300 / 0x78b0a8. [settled; r28 §"intro", r29 §"intro", r6 §3, r52_anim §1]
- Layout (verified from the name table): 0 Idle, 1..8 Idle2..Idle9, 9 Idlehh, 10 Idle1h, 11 Idle2c, 12 Idle2w,
  13 IdleSwim, 14 IdleSpell, 15 IdleCrossbow, 16 IdleSneak, 17 IdleStorm, 18 (0x12) Torch, 0x13-0x1a Hit1-5 and
  SwimHit1-3, 0x1b-0x21 and 0x24-0x28 the death groups (Death1-5, DeathKnockDown/Out, SwimDeath*), 34 (0x22) KnockDown,
  35 (0x23) KnockOut, 0x29 SwimKnockOut, 0x2a SwimKnockDown, 0x2b-0x2e SwimWalk (forward, back, left, right), 0x2f-0x32
  SwimRun, 0x33 / 0x34 SwimTurnLeft / Right. [settled; r44_anim §1b, r28 §"Which groups", r39_backlog §S10]
- Stance blocks of 15 groups each: WalkForward, WalkBack, WalkLeft, WalkRight, TurnLeft, TurnRight, RunForward, RunBack,
  RunLeft, RunRight, SneakForward, SneakBack, SneakLeft, SneakRight, Jump. The plain block starts at 0x35 (53), then hh
  (+15), 1h (+30), 2c (+45), 2w (+60); so Jump = 0x43 (67), Jump2w = 127. Then 128 (0x80) SpellCast, 129 / 130
  SpellTurnLeft / Right, 0x83 (131) Attack1 (Attack1-3 and SwimAttack1-3 are the creature attacks), 0x89 (137)
  HandToHand, 0x8a Crossbow, 0x8b BowAndArrow, 0x8c ThrowWeapon, 0x8d WeaponOneHand, 0x8e WeaponTwoHand, 0x8f
  WeaponTwoWide, 0x90 (144) Shield, 0x91 (145) PickProbe, 0x92-0x95 InventoryHandToHand / OneHand / TwoHand / TwoWide.
  [settled; r44_anim §1b, r29 §"intro", r39_backlog §S10]
- Weapon type to group (table 0x7a8c44): short blade, long blade, blunt and axe one-handed -> WeaponOneHand; long blade,
  blunt (close) and axe two-handed -> WeaponTwoHand; blunt (wide) and spear -> WeaponTwoWide; bow, crossbow, thrown ->
  BowAndArrow, Crossbow, ThrowWeapon; nothing drawn -> HandToHand. A lockpick or probe -> PickProbe. Attack types: slash
  1, chop 2, thrust 3, shot 4, a creature's 5-7. [settled; r38 §2, r62_first_person §5]

### 6.2 The text-key parser

- Animation files are NIFs with NiKeyframeControllers and a NiTextKeyExtraData; `ParseAnimationTextKeys` 0x4c30f0 reads
  lines "<GroupName>: <KeyName>" (case-insensitive prefix compare, group names from 0x78a970, key names by kind) into one
  group record ("ANIG", 0x2c bytes, ctor 0x4927f0) per group. [settled; r6 §3, r19 §4, r44_anim §1d]
- Frame = round(time x 15) (float 15.0); the getter 0x492ce0(group, index) returns the key time in seconds (index 0
  Start, 1 Stop, 2 Loop Start, 3 Loop Stop). A later line of the same key name overwrites the earlier (setter 0x492c70).
  Keys with a time below 0 are skipped. [settled; r6 §3, r19 §4, r44_anim §1a, r44_anim §1d]
- Defaults for a looping (kind 1) group with no loop keys: Loop Start := Start, Loop Stop := Stop, set as
  the Start and Stop keys are read unless already set (0x4c30f0); a later loop key overwrites it. [settled; r113 §7, r19 §4]
- Checks only warn and parsing goes on: "Bad note string" (unknown name), "Stop frame is before Start frame" (0x7a6f4c),
  "Loop Stop frame is before Loop Start frame" (0x7a6f7c), "Animation group note problem" (0x7a6f1c). Up to 5 "shared"
  groups are tracked while parsing so a Stop / Loop Stop line also closes a group that shares keys ("Too many shared
  anim groups. Up to 5"). [settled; r6 §3, r19 §4, r44_anim §1d]
- The parser stores frames only: it derives no velocity. [settled; r6 §3]

### 6.3 Key names and release points by kind

| kind | groups | keys (index) | the slot is released at |
|---|---|---|---|
| 0 once | Hit1-5, SwimHit1-3, Death1-5, DeathKnockDown/Out, KnockDown, SwimDeath*, SwimDeathKnockDown/Out, SwimKnockDown | Start (0), Stop (1) | Stop |
| 1 loop | Idle..IdleStorm, Torch, KnockOut, SwimKnockOut, every Walk / Run / Sneak / Swim / Turn / Jump group, SpellTurnLeft/Right, Inventory* | Start, Stop, Loop Start, Loop Stop | Stop (after the loops) |
| 2 | Attack1-3, SwimAttack1-3 (creature attacks) | Start, Hit, Stop | Stop |
| 3 | Crossbow 138, BowAndArrow 139, ThrowWeapon 140 | Equip Start / Attach / Stop (0-2), Unequip Start / Detach / Stop (3-5), Shoot Start, Shoot Attach, Shoot Min Attack, Shoot Max Attack, Shoot Min Hit, Shoot Release, Shoot Follow Start / Attach / Stop (6-14) | 2, 5, 14 |
| 4 | Shield 144 | Block Start, Block Hit, Block Stop | index 3 |
| 5 | PickProbe 145 | equip / unequip keys (0-5), Start (6), Stop (7) | 2, 5, 7 |
| 6 | SpellCast 128 | Equip Start / Attach / Stop, Unequip Start / Detach / Stop, then Self Start / Release / Stop, Touch Start / Release / Stop, Target Start / Release / Stop (6-14) | 2, 5, 8, 11, 14 |
| 7 | HandToHand 137, WeaponOneHand 141, WeaponTwoHand 142, WeaponTwoWide 143 | Equip / Unequip 0-5, then for each of Slash (6-16), Chop (17-27), Thrust (28-38): Start, Min Attack, Max Attack, Min Hit, Hit, Small Follow Start / Stop, Medium Follow Start / Stop, Large Follow Start / Stop | 2, 5, 12, 14, 16, 23, 25, 27, 34, 36, 38 |

- Kinds 0, 1, 3, 6 and 7 [settled; r44_anim §1d]; kinds 2, 4 and 5 [settled; r92_scripts_items_keys §4]. Kinds 0-43 were read from the table start, the
  tail checked against r29. [settled; r44_anim §1d]
- HandToHand has Equip Start / Stop and Unequip Start / Stop only (no Attach / Detach). [settled; r39_wear §3.2]
- Release-type keys (Hit, Min / Max Attack, Release...) do not end the slot; the animation object only advances its key
  index and the combat code reads the times (`GetActorAnimKeyTime` 0x470a70). [settled; r44_anim §1d, r29 §3]
- An attack's keys in play: Start, Min Attack, Max Attack (the wind-up, held at Max Attack until released), Min Hit,
  Hit (the damage; Release for a bow), then a Small, Medium or Large Follow by the swing's strength (under 0.33, under
  0.66, else) to its Stop. [settled; r38 §2]
- Equip / Unequip are driven by the draw / sheathe state; "Equip Attach" and "Unequip Detach" are the moments the item
  is attached / detached (0x4e9170 / 0x4e9390). There is no sheathed mesh. [settled; r38 §2, r39_wear §3.2, r44_anim §1d]

### 6.4 Sound keys

- A line starting "Sound:" or "SoundGen:" belongs to the previous group and goes into that group's sound-key list
  (name, volume, pitch, separated by a comma or a space). `Sound: <soundId>[, volume[, pitch]]` plays the SOUN record
  with that id (case-insensitive; a missing id is skipped). [settled; r24 §3c, r44_anim §1d]
- `SoundGen: <name>`, name one of eight in SNDG-type order: Left, Right, SwimLeft, SwimRight, Moan, Roar, Scream, Land
  (table 0x7b064c; strings 0x792734, 0x79273c, 0x7b0698, 0x7b068c, 0x7b0684, 0x7b067c, 0x7b0674, 0x7b066c). [settled; r24 §3c]
- The key's sound is chosen as the file loads (0x4c37cf-0x4c3838): from the first creature record using that model,
  else the default sound generator of that type (the one with no creature, 0x4c7e60). [settled; r58_open §27]
- Firing (`PlayAnimationSoundEvent` 0x46f4e0): per slot, events fire in order once the slot clock passes the key time;
  slots 1 and 2 do not fire when they run the same group as slot 0 (no double steps). [settled; r24 §3c]
- An NPC or the player gets its boots' sound for Left and Right (the water ones with the feet below the surface, none
  flying). Moan, Roar, Scream and Land are silent for them; SwimLeft and SwimRight play the default generator's sound. A
  creature plays its own SNDG of the type. r24 had read SwimLeft / SwimRight as doing nothing for NPCs.
  [corrected; r58_open §27 over r24 §3c]
- Volume: a step uses the footstep volume byte x master / 250 (the player's also x the INI's PC Footstep Volume), x 0.95
  when sneaking (0x74761c); other events use the effects volume byte; the key's second token multiplies.
  [settled; r24 §3c, r58_open §27]
- App (as of r58): `91_wg_animsound.js` drops the swim keys for NPCs and `71_wg_walk.js` `step` is silent in water:
  wrong; both need the creature-less generators of types 2 and 3. [settled; r58_open §27]

Sources: [r6](archive/r6.md), [r19](archive/r19.md), [r24](archive/r24.md), [r28](archive/r28.md), [r29](archive/r29.md), [r38](archive/r38.md), [r39_backlog](archive/r39_backlog.md), [r39_wear](archive/r39_wear.md), [r44_anim](archive/r44_anim.md), [r52_anim](archive/r52_anim.md), [r58_open](archive/r58_open.md), [r62_first_person](archive/r62_first_person.md)

## 7. The actor animation controller

### 7.1 Two objects and their fields

- `ActorAnimationData` (0x7e4 bytes; ctor `AnimationData_ctor` 0x46b7a0 zeroes 0x1f9 dwords, then sets the slot group
  bytes to 0xff, the key indices to -1, group tables at +0x308 / +0x314, and the rates +0x4d8 / +0x4dc to 1.0).
  `releaseResources` 0x46b830 frees 150 per-group pointers at +0x584 and the sequence controller at +0x2c0. Sync after a
  group change: 0x470d40 (by group kind). [settled; r46_classes §2.3, r47_mwse_ida §1]
- Fields of the animation data: root +0; accumulated root motion +8..+0x10; ranged aim angle +0x1c; group byte per slot
  +0x38+slot (slot 0's previous at +0x37); key index (dword) +0x3c+4*slot; loop counter +0x48+4*slot; hold mask +0x54;
  clock +0x58+4*slot; frame time +0x64; head geometry and blink / talk fields +0x2e8..+0x304 (section 11); per-group
  source-model bytes +0x314[group] (-1 = group absent); int16[150] reference speeds +0x3aa; movement rate +0x4d8; weapon
  rate +0x4dc; per-slot sound-key cursors +0x4e0+4*slot and event counts +0x4ec; per-group sound-key lists +0x584+4*group;
  pending group (slot 0 only) +0x7dc, its loop count +0x7e0. [settled; r44_anim §1a, r19 §3, r24 §3b, r47_mwse_ida §1, r52_anim §5]
- The animation-state object (`ActorAnimController`, returned by 0x5264b0, actor+0x244 area): +0x38 actor, +0x3c
  animation data, +0x98 movement group, +0x99 idle group, +0x9a `animGroupIdle2`, +0x34 speed scale (`speedMultiplier`),
  +0x14 block timer, +0xa4 the three stored slot requests (section 7.5). r44 called +0x9a an "idle is a wander idle"
  flag. [corrected; r47_mwse_ida §8 over r44_anim §1b] (fields: [settled; r44_anim §1b, r46_classes §2.3, r39_backlog §S10])

### 7.2 Three slots and their clocks

- Three slots, not four: 0 Lower, 1 Upper, 2 Special (the left arm), with the bone sets of section 5.3. Each slot has its
  own current group, clock and key index, and each (source model, slot) pair owns a controller-sequence object switched on
  (0x711360) and off (0x711390). Each of the 150 groups is bound to one source model. [settled; r19 §3, r24 §3b, r27 §7, r28 §"What a slot is"]
- The bone sets are disjoint; each slot's sequence drives only its own bones; no priority and no blend between slots.
  [settled; r28 §"What a slot is"]
- Per frame `UpdateActorAnimation` 0x46c860 (dt in param_2; param_3 = -1 normally, else "set the clock directly"): each
  slot with a group advances its clock by dt x rate (section 9), then the group's kind decides what happens at the
  keys. The clock unit is seconds. [settled; r44_anim §1a]
- The scene is updated at slot 0's clock; slots 1 and 2 get a time offset (their clock minus slot 0's) stored in their
  sequence at +0x54. [settled; r28 §"What a slot is", r44_anim §1a]
- Hold mask anim+0x54: bit 0 / 1 / 2 (lower 1, upper 2, left arm 4) = "do not advance this slot's clock or sound it on
  its own". It is set when a pending group starts and slots 1 / 2 hold the same group, and by SkipAnim. Slots 1 and 2
  that hold slot 0's group copy slot 0's key index and clock when slot 0 passes a key; when two slots start the same
  group their clocks and event indices are copied from the earlier slot (`GUESS_StartAnimationGroup` 0x470df0).
  [settled; r44_anim §1a, r52_anim §6, r28 §"What a slot is"]
- After starting a new group in a slot with an immediate play type (not 0, not 8), the controller holds that slot for
  the frame (0x540f1e), so a new group is not advanced on the frame it starts. [settled; r52_anim §6]

### 7.3 Sequences, unkeyed bones and no blending

- A sequence is a list of node names plus one controller per name. Activation (0x711360 -> 0x70feb0 -> 0x7100b0): each
  name is looked up in the actor's tree; if one is missing a MessageBox "Object "%s" not found in NiAnimation." (0x7c5b54,
  title "NiAnimation Error") shows and the sequence is not activated (those already attached are detached again,
  0x710230). Found nodes get the controller as target and start. [settled; r24 §3a]
- For the root node the controller is unlinked from the root's update list and parked in the manager (+0x2c), so the
  root's own translation is not applied to the actor; root motion is read from it separately. [open (M); r24 §3a]
- Deactivation (0x711390 -> 0x70ff80 -> 0x710230): each node with a controller has ours unlinked and its target cleared;
  the root's accumulated transform is stored. [settled; r24 §3a, r19 §3]
- A node the active sequence does not key is not driven: it keeps the transform last written. There is no base-pose
  restore, no loop of a base key, no hold-first, and no per-bone blend across two sources for one slot; source choice is
  per group, not per bone. When a slot's group is 0xff its sequence is disabled and its bones keep their last pose.
  [settled; r19 §3, r24 §3a, r29 §5]
- No blending between groups: a new group starts at its Start frame at once (0x470df0 sets the clock to the group's key;
  no cross-fade, weight or blend time). The engine blends two sequences only in states 2 and 4 (0x711470); starting one
  writes state 1 (0x711360) and nothing writes 2 or 4. 0x710230 only detaches the old sequence's controllers as a body
  part changes source. [settled; r58_open §26, r44_anim §1c, r24 §3d]
- App (as of r19/r58): `anim.rs` `fills_over` / `layout_filled` fill an unkeyed bone from the next source below (OpenMW's
  behaviour, now labelled); `78_wg_animblend.js` crossfades (OpenMW's, Max Yari); neither exists in the game.
  [settled; r19 §4, r19 §"Wraithguard status", r58_open §26]

### 7.4 Playback per kind, PlayGroup modes and the pending group

- Request modes (`GUESS_RequestAnimationGroup` 0x470ae0, args group, slot, mode, loops; no slot filter): 0 = queue as
  the pending group (slot 0 only), 1 = start now, 2 = start now and keep the clock / continue; 3 and 4 start from the
  "Equip Start" / "Unequip Start" key (used by the draw and sheathe states); 8 = keep playing / skip. [settled; r28 §"Which groups", r29 §1, r39_wear §3.2-3.3, r39_down §1b]
- Kind 0 (once): when the clock passes Start the key index becomes 1; at Stop the group ends. If a pending group exists
  on slot 0 the clock is parked at Stop, root motion flushed (0x470320) and the pending group started; otherwise slot 0
  becomes 0xff with clock 0, which hands back to the idle. [settled; r44_anim §1d, r19 §4]
- Kind 1 (loop): keys 0 -> 2 (Loop Start) -> 3 (Loop Stop). At Loop Stop, if the loop counter (+0x48) is not 0 the clock
  wraps (clock = clock - LoopStop + LoopStart, repeated while still past), key index = 2, the sound cursor is reset and
  re-advanced past keys earlier than the clock, and the counter is decremented unless it is -1 (infinite). When it hits 0
  the group runs on to Stop and ends. The pending group starts when the clock passes Stop or, for a looping group with a
  pending request, Loop Stop. So a loop count n means n additional passes. [settled; r44_anim §1d, r19 §4]
- Kinds 3-7: each key reached advances the index; the slot becomes 0xff at the release indices of section 6.3.
  [settled; r44_anim §1d]
- Script PlayGroup / LoopGroup (opcode 0x1014; cases 0x507166 / 0x5071bf): the unpatched game makes one request, on slot
  0 (Lower). The Code Patch replaces it with its own `patchPlayGroup` 0x745b78 that requests the group on slots 0, 1, 2.
  r28, r29 and r44 read the patched routine and said all three slots. [corrected; r37 §1, r40_mcp_a (fix 132), r47_mwse_ida §8 over r29 §1, r44_anim §1d]
- The script's flag is the request mode itself, unpatched too: 0 queued, 1 now, 2 now with playback mode 2. Kind 1 is groups 0-18, 35,
  41, 43-127, 129, 130 and 146-149 (table 0x78b0a8); kind 0 (19-34, 36-40, 42) takes modes 0 and 1 only, with loop count -1. A kind 1
  group asked again before its Loop Stop is not restarted; only the waiting request is dropped. [settled; r70_open_rows §2, r44_anim §1d]
- One group waits for the whole actor. Past its Loop Stop a kind 1 group is a new request; kind 0 with flag 1 and kinds 2 to 4 with any
  flag start again at every call. [settled; r91_dialogue_rank_and_playgroup §3]
- Flag 1 starts a kind 1 group at Start, flag 2 at Loop Start. Kinds 2 to 7 have no loop count: 2 to 4 start at once whatever the flag, 5 takes
  flag 1 only, 6 and 7 ignore flags 0 to 2. [settled; r74_todo_guesses §2]
- App (as of r74): `73_wg_scripts.js` `playgroup` / `loopgroup`, `groupKind` (the kinds), `sameBeforeLoopStop`, `loopCut`: PlayGroup loops a
  looping group, LoopGroup keeps its count with flag 2, flag 2 on a once-only group acts as flag 0; flag 2 starts a kind 1 group at
  its Loop Start (`anim_groups`' sixth, the sound keys before it skipped), the same group before its Loop Stop restarts nothing and
  drops what waits, kinds 2-4 at once, 5 on flag 1 alone, 6 and 7 not at all. Guesses: TODO.md "PlayGroup and LoopGroup".

### 7.5 Stored requests and the per-frame reconcile

- The animation-state object holds three stored requests at +0xa4 + 0x10 x slot (group byte; mode dword at +0xa8;
  clock float at +0xac; loop count at +0xb0 + 0x10 x slot - 0x10; slot 2 = +0xc4 / +0xc8). [settled; r29 §1, r39_backlog §S10, r44_anim §1b]
- Each frame `movementAnimAndUpdate` / `ApplyActorAnimationSlotRequests` 0x540a90 (slot loop 0x540ed0-0x540f37): for
  each slot whose current group differs from its stored group, the stored group is re-requested on that slot unless the
  stored group is 0xff or the mode is 8. A second loop writes the optional clock (when >= 0, and for kind 0 / 1 only
  inside Start..Stop) into the slot's clock and marks the slot (0x46c850). So a slot whose once-group ended (byte 0xff)
  is refilled from its stored request next frame; there is no special "revert Special" logic. [settled; r29 §1, r29 §5]
- None of this runs for an actor a script holds: PlayGroup / LoopGroup of any group but `Idle` set mobile flag bit 28 (0x50f840), and `ActorAnimController::update` 0x53e070 then does nothing (no idle or
  walk, no stored requests, no movement step). `animIdleUpdate` 0x4e6e20 advances the script's group. The bit goes when a script asks for `Idle` or a LoopGroup's count runs out at a Loop Stop (0x46e4cb),
  not when a once-only group ends; it is saved (ACDT 0x4000). [settled; r86_r74_leftovers §1]
  Its walk stops in the next frame (every active actor's instant velocity is set to zero at each frame's end, 0x56f9e0); a jump or fall goes on. Killed while held it stays dying: no death group, kill count,
  OnDeath or OnMurder until the script lets go. [settled; r104_held_actors_dead_saves_placed_items §1]
- A stored request's loop count is -1 unless set: 0 for a wander idle, a random 1 to 4 for the stance idles (0x5404f0). [settled; r77_open_rows §4]
- Other writers of a slot's group byte: 0x471a40 (sets +0x38+slot and enables that slot's sequence), called by 0x4e6220
  and the inventory picture (0x5cd560 / 0x5cda80). The dead-actor placement 0x4c6690 and `ResolveMovedReferences`
  0x4dc610 put the stored death group on slots 1, 2, 0 (mode 1); 0x540a90 does the same for death groups 27-33 and 36-40.
  [settled; r28 §"Which groups", r29 §1]

### 7.6 Root motion

- When an animation file is set up, horizontal root motion is moved off the skeleton: 0x46bd50 (via 0x46ba30) finds the
  controller for node "Bip01" (0x788f58), else "Root Bone" (0x789158), case-insensitively, copies its position keys
  (linear, TCB or Bezier) into a new "MRT" track on a new node (0x788eb8), and zeroes the X and Y of the original keys
  (Z kept). [settled; r6 §3]
- After sampling, 0x470320 adds (movement root position now - last position) to anim+8..+0x10; the physics step consumes
  that accumulated delta. Root motion is read from slot 0 only (follows the +0x38 group). A NaN guard logs
  "Animation::UpdateDelta QNAN" and "Animation::Update ... movementroot qnan". [settled; r44_anim §1a, r28 §"What a slot is"]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r6](archive/r6.md), [r19](archive/r19.md), [r24](archive/r24.md), [r27](archive/r27.md), [r28](archive/r28.md), [r29](archive/r29.md), [r37](archive/r37.md), [r39_backlog](archive/r39_backlog.md), [r39_wear](archive/r39_wear.md), [r39_down](archive/r39_down.md), [r40_mcp_a](archive/r40_mcp_a.md), [r44_anim](archive/r44_anim.md), [r46_classes](archive/r46_classes.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_anim](archive/r52_anim.md), [r58_open](archive/r58_open.md),
[r70_open_rows](archive/r70_open_rows.md)

## 8. Which group plays where

### 8.1 Movement group (`SelectMovementGroup` 0x53f2d0 -> state +0x98)

- Reads the actor's movement word (actor+8, ushort): bit 0 forward, 1 back, 2 left, 3 right, 4 turn left, 5 turn right,
  9 run, 10 sneak, 14 airborne / jump [settled; r44_anim §1b]; bit 8 walk, 13 flying (walk groups), 11 swimming / in water,
  12 a jump (picks Jump) [settled; r123 §4].
- Order (first match wins; each stance variant falls back to the plain group when the model lacks it, `ActorHasAnimGroup`
  0x470a50): (1) dead (actor+0xdd == 0x12): the stored death group (0x1b-0x21, 0x24-0x28), else PickDeathAnimation;
  (2) jump flag (bit 14) then bit 12: Jump (0x43 + stance), fallback 0x43; (3) swimming (virtual +0xac and bit 11):
  SwimWalk 0x2b-0x2e / SwimRun 0x2f-0x32; (4) sneak: 0x3f-0x42 + stance; (5) run: 0x3b-0x3e + stance, fallback the walk
  groups 0x35 / 0x36 + stance then plain; (6) walk flags (bit 8, 11 or 13): 0x35-0x38 + stance; (7) turns: SwimTurn
  0x33 / 0x34; in spell stance SpellTurnLeft / Right 0x81 / 0x82; else TurnLeft / Right 0x39 / 0x3a + stance (not when
  sneaking). No match -> 0xff and the idle is used. [settled; r44_anim §1b]
- The stance offset comes from the drawn weapon's group (HandToHand 0x89 -> hh; Crossbow / Bow / Throw / OneHand
  0x8a-0x8d -> 1h; TwoHand -> 2c; TwoWide -> 2w); moves and the stance idle take the suffix (hh, 1h, 2c, 2w), the plain
  group otherwise. [settled; r38 §2] (0x527ac0: 15, 30, 45, 60 on the plain group, 0 with nothing drawn; lockpick and
  probe count as one-handed. [settled; r123 §4])

### 8.2 Idle group (`GUESS_ChooseIdleGroup` / `selectActorAnimIdle` 0x53ded0 -> state +0x99)

- Param = idle index 0..8, param_2 = 1 for a wander idle. In order: a drawn Crossbow-class weapon (WEAP type 10) ->
  IdleCrossbow (15); sneaking and the model has IdleSneak -> 16; in water (virtual +0xac and bit 11) with IdleSwim -> 13;
  spell ready (actor+0x10 bit 14) -> IdleSpell 14; else index -1 -> Idle (0); a wander idle -> group = index (Idle2..Idle9
  = 1..8); otherwise index + stance offset (HandToHand 9 Idlehh; Crossbow / Bow / Throw / OneHand / PickProbe 10 Idle1h;
  TwoHand 11 Idle2c; TwoWide 12 Idle2w; no weapon 0). A missing group falls back to the plain index, then Idle (0).
  [settled; r44_anim §1b, r28 §"Which groups"]
- IdleStorm (17) is put on Upper by 0x53fba0, outdoors or in a behave-like-exterior cell, when the wind is over
  fStromWindSpeed and the actor faces against it (dot under -0.5), nothing is drawn or readied, Upper holds the plain
  stance idle, and the actor is neither submerged nor a werewolf. [corrected; r69_open_rows §8 over r44_anim §1b (nothing)] The dot
  means facing into the wind. [settled; r87_storm_breath_witnesses §4] Only the wind's speed is tested, not the kind of weather; it loops until replaced;
  the game turns nobody (0x5404f6-0x540762, 0x5407c0). [settled; r74_todo_guesses §5]
- App (as of r74): `77_wg_ai.js` `chooseIdle`, `stormNow`, `facesStorm` play it in wind over fStromWindSpeed (the blend's
  Wind Speed, a guess), outdoors or in a room that behaves so, on any actor with the group already facing against the wind
  (dot under -0.5); nobody is turned. The wind value is the right one, but the game puts IdleStorm on the upper body only: the legs keep
  their idle or walk, so it plays while walking into the wind too. [settled; r87_storm_breath_witnesses §4]

### 8.3 What each slot plays

- The group chooser is `actionDataStateMachine` 0x53fba0 (0x53fba0-0x5409e9, 3658 bytes; the project once called it
  `GUESS_RollIdleVoiceLine`). [settled; r39_backlog §S10, r47_mwse_ida §8, r39_wear]
- Lower plays the move or the stance idle; Upper copies Lower when idle. Drawing (state 8, start mode 3 "Equip Start")
  and sheathing (state 9, mode 4 "Unequip Start") put the weapon group on Upper only, so an NPC draws or sheathes while
  its legs walk. [settled; r39_wear §3.2-3.3, r38 §2]
- An attack, a cast, a draw and a sheathe write Upper. Lower then copies it when Lower holds the stance idle: not moving
  and not sneaking (exceptions: in water, and with the ready-spell idle, which only SpellCast replaces). So a standing
  swing plays on the whole body, and in a moving one the legs walk. [corrected; r69_open_rows §8 over r38 §2 (Upper only)
  and r39_backlog §S10 (all three)]
- In water: a model without SwimAttack1 keeps IdleSwim on its legs; one with it lets them copy only the groups between Attack3 and
  HandToHand (the swim groups). [settled; r72_guesses_and_rows §7]
- It is worked out every frame. Starting to move in mid-swing gives the legs the move at once; stopping gives them the swing's group from
  that attack's Start key, and they fall in step when the swing's time is forced on every slot (held at the top 0x541518, the
  release 0x541862, the start of the follow-through). [settled; r72_guesses_and_rows §7]
- App (as of r72): `92_wg_combat.js` `legsCopy` holds these rules for `anim` and the player's body (`95_wg_play_body.js`): sneaking, water,
  IdleSpell. Legs that stop in mid-swing trail from Start and fall in step (`anim`, for actors; not the player's body).
- Special: if it holds no group of its own it copies Upper's when Upper is busy, else Lower's (default fill
  0x540762-0x5407ba). It plays a group alone in two cases: [settled; r39_backlog §S10, r52_misc §8, r38 §2]
  - Shield (0x90 = 144, mode 1) at 0x53fc60-0x53fc72, when the actor's defence byte +0xde == 2 and the controller timer
    (+0x14, reduced by frame time) falls below 0; actor +0xe3 := 0x90. So Shield is the block animation, on the left arm
    only, timed to land on the hit.
  - Torch (0x12 = 18) at 0x540802-0x54082e, when a light is equipped (actor+0x394), spell stance is off (actor+0x10 bit
    14 clear) and either no weapon is drawn (bit 13 clear) or a weapon is readied (+0x388 non-null). Drawn bare fists:
    no Torch.
  r28 and r29 had found no such writer (slot 2's stored request +0xc4) and said movement, idle and death take all three
  slots and nothing plays on Special alone. [corrected; r39_backlog §S10, r52_misc §8 over r28 §"Which groups", r29 §1-3]
- The block timing: `TryBlockAttack` 0x5557f0 (called for the target, actor+0xf0, by 0x556810 at the start of an attack)
  on success sets attacker+0xfc = 1 and the defender's +0xde = 1. At the attacker's swing release (0x5415f0 case 3) the
  game reads the defender's Shield group keys 1 and 0 (block hit vs start) and writes the defender's controller
  (actor+0x244) +0x14 = (attacker's stop time - current clock) - (Shield key 1 - key 0), and sets +0xde = 2. So the
  block ends in step with the swing. [settled; r29 §3, r39_backlog §S10]
- Hit, knock and death groups are written to all three slots (0x53ffbb-0x540100: e.g. 0x13.., 0x22, 0x23, 0x29, 0x2a);
  knocked out (state 0xf) requests 0x23 (0x29 swimming) on all three with mode 1 each tick; knocked down (state 0xe)
  plays KnockDown (0x22; 0x2a swimming) and waits on the lower slot. Knockdown and knockout are whole-body.
  [settled; r39_backlog §S10, r39_down §1b, r28 §"Which groups"]
- SpellCast plays on Upper and is copied as an attack is. [settled; r69_open_rows §8]
- r44 said the whole-body group is written to all three slots with no per-slot choice. [corrected; r38 §2, r39_backlog §S10, r39_wear §3.2 over r44_anim §1b]
- App (as of r37/r39): the Preview plays a script's group on the lower body (mask 1); its per-bone-group mask is OpenMW's
  extension (BLEND_MASK). [settled; r37 §1, r29 §6]

### 8.4 Carried torch and shield

- The actor's equipped shield is actor+0x390 and its equipped light actor+0x394. 0x52d5b0 decides each time which is
  shown: no weapon drawn (bit 13) and no spell ready (bit 14): the light (0x496f40), else the shield (0x496e60 with slot
  8); a drawn ThrowWeapon or WeaponOneHand group (0x8c, 0x8d): the shield first, then the light; spell stance, bow,
  crossbow or two-handed weapon: +0x390 cleared and nothing shown (0x4e9390). 0x4e9170 attaches the item on the
  attachment-node list entry type 8 (the "Shield Bone" socket). r29 had the item finders' names at medium.
  [settled; r29 §2, r52_misc §8, r38 §2]
- The game keeps both items and shows one by this rule, by day too; OpenMW's one left-hand slot that swaps to a torch at
  night or indoors in the dark is not the game's. [open (M) for OpenMW's side; r52_misc §8, r29 §6]
- App (as of r52): `viewcore/src/npc.rs` uses OpenMW's night-torch rule and shows the shield regardless of the weapon;
  `anim.rs` should put Torch on Special. [settled; r29 §6, r39_backlog §S10, r52_misc §8]
- App (5.0.11): Play's world body takes the shield and light off while a weapon that leaves the off hand busy is held, the
  drawn stance's rule, with a lockpick or probe read as that same type byte, the 25th character of its name
  (`95_wg_play_body.js` `path`, `95_wg_play_menus.js` `offHandDrop`). [settled; r117 §3]

### 8.5 Spellcasting

- `startCastAnimation` 0x541a90 sets the controller's attack group to 0x80 (SpellCast), falling back to 0x83 (Attack1)
  when the model lacks it (0x470a50), and fills the timing fields. Casting is gated by the spell-ready flag (actor+0x10 bit
  14, 0x568910), which also hides a held shield or torch; the weapon is not drawn while casting, so "spell with a weapon"
  is a stance change, not a slot split. [settled; r29 §4]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r28](archive/r28.md), [r29](archive/r29.md), [r37](archive/r37.md), [r38](archive/r38.md), [r39_backlog](archive/r39_backlog.md), [r39_down](archive/r39_down.md), [r39_wear](archive/r39_wear.md), [r44_anim](archive/r44_anim.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_misc](archive/r52_misc.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. Playback rate

### 9.1 Which rate a group uses

- `ActorAnimationData::update` (0x46cac0): groups 0x2b-0x7f (every locomotion group: swim, walk, turn, run, sneak, jump)
  advance at the movement rate (anim+0x4d8), 0x8a-0x8f (Crossbow, Bow, Throw, WeaponOneHand, TwoHand, TwoWide) at the
  weapon rate (anim+0x4dc), everything else (idles, hits, deaths, spell, shield, hand to hand) at 1. [settled; r52_anim §3, r44_anim §1e, r19 §4]
- The draw and sheathe clips of weapon groups therefore run at the weapon rate (r39_wear had left the equip clip's rate
  open). [settled; r52_anim §3]

### 9.2 The movement rate (`movementAnimAndUpdate` 0x540a90)

- rate = actor speed / reference speed x the controller's speed scale (+0x34), clamped 0 to 10. With no forward or back
  flag (strafing) the speed is first x 0.75. A werewolf running without a weapon drawn: speed x fWereWolfRunMult (GMST
  0x4d5, 1.5; animation rate only). [settled; r52_anim §2, r44_anim §1e, r9 §1]
- Turn groups (0x33, 0x34, 0x39, 0x3a, 0x48, 0x49, 0x57, 0x58, 0x66, 0x67, 0x75, 0x76) play at 1, the player's at the
  scale (actor+0x228 is `actorType`: 0 creature, 1 NPC, 2 player). Jumping / airborne (bit 12), the death and knock
  groups, or no group: 1. [settled; r52_anim §2, r44_anim §1e, r47_mwse_ida §8]
- Speed and reference: a creature (actorType 0) with no weapon drawn uses its movement speed virtual (+0xb4) or the swim
  speed (`ComputeSwimSpeed`) against the per-direction entries of the reference table; with a weapon drawn or for NPCs and
  the player, `ComputeActorMoveSpeed` against the group's own entry anim+0x3aa + 2 x group (fallback to the base
  controller's table for NPCs). The per-direction shorts r44 named (+0x414..+0x41a walk/run, +0x400..+0x406 swim) are
  entries of the same table (0x3aa + 2 x 0x35 = 0x414; 0x3aa + 2 x 0x2b = 0x400). [settled; r44_anim §1e, r47_mwse_ida §1, r47_mwse_ida §8]
- Follower catch-up: a follower faster than its leader uses the leader's rate within 200 units, rising linearly (x 0.0025
  per unit) to its own rate at 600, its own beyond. [settled; r52_anim §2, r44_anim §1e]
- The player also writes the same rate into the first-person controller. [settled; r44_anim §1e]
- A global option flag at world+0x2e4 -> +0x24 bit 0x10000 forces rate 1.0 (probably a debug / "no speed scaling"
  flag); nothing was found that sets it. [open (L); r44_anim §1e, r83_open_rows §7]
- A dead or paralysed actor gets movement and weapon rates of 0. [settled; r52_anim §3]

### 9.3 The reference speed (`calcRootMovement` 0x46fd80; the CS's twin 0x4794b0)

- Only for kind-1 (looping) groups. speed = horizontal length of (movement root at Loop Stop - at Loop Start) / (Loop
  Stop - Loop Start), Z zeroed first, truncated to an integer and stored in the int16 table at anim+0x3aa (action indices
  2 and 3 of the key-name table, read with `getTimingForGroupAndAction` 0x470a70). 0 when the two times are equal or the
  group has no sequence. [settled; r52_anim §1, r47_mwse_ida §1]
- There is no run-group branch in the unpatched game: the 84-case switch only picks the movement groups and logs an
  error when the speed came out 0 and the node is not the player's first-person one. The run merge MWSE describes is the
  Code Patch's fix 101. [corrected; r52_anim §1 over r47_mwse_ida §1]
- So the game measures the walk animation's root travel, but only to scale playback to the actor's speed; the actor's
  movement speed itself comes from stats and GMSTs (fMinWalkSpeed / fMaxWalkSpeed and creature variants,
  fSneakSpeedMultiplier; r9 §1). r6 found no use of animation translation at all. [corrected; r52_anim §1, r47_mwse_ida §1 over r6 §3]
- The debug text "Move %.2f Attack %.2f Delta %.2f Velocity %.2f" (0x7b016c, in the debug-key handler 0x5028a0) exists.
  [settled; r6 §3]

### 9.4 The AI speed scale (controller +0x34) and arrival

- The scale is 1.0 from the constructor (0x53dadd) and is written by `slowMovementNearTarget` 0x53ec70 and the same code
  inlined in `onWalkToTarget` 0x53ed30 (unless the caller says not to slow, as `AIPackageWander::Movement` 0x5333b0 does).
  Only while the Running flag is clear: a scale under 1 is reset to 1; then for a distance d with 64 < d < 512,
  scale = (d / 64 + 2) x 0.1, held within 0.7 to 1.0 (x 0.5 before the hold if the old scale was above 2). So 0.7 up to
  320 units out, rising to 1.0 at 512; d <= 64 or >= 512 leaves it as it was. [settled; r52_anim §2]
- `onWalkToTarget` counts the actor as arrived when |dx| + |dy| <= max(64, speed x frame time x rate) (creatures:
  distance less half the bound height, only where the walk may slow). [settled; r52_anim §2] The rate is the animation's
  own (`movementSpeed`, the walk clip's playback rate), not the speed scale. Every AI walk asks it at each point of its
  way: Travel 0x534740, Escort 0x534b40, Follow 0x535b30, Wander 0x5333b0, a path 0x5464e0, after a fight 0x52f010, a
  pursuit 0x576b30. [settled; Play 2026-12-28]

### 9.5 The weapon rate (anim +0x4dc)

- Written by `startAttackAnimation` 0x541346 and at the swing's release from `MACT::getWeaponSpeed` 0x556580: the readied
  weapon record's Speed, 1.0 with none. `startCastAnimation` sets it to 1.0. A rate of 0 is refilled from the weapon.
  r44 / r47 had not found the writer. [settled; r52_anim §3]
- App (as of r130): `leadOf` gives no rate for the player as leader, and no caller passes `werewolfRun`. [settled; r130 §2, §3]
- App: `77_wg_ai.js` `gameRate` and `playRate` have the 0.75 strafe factor, the clamp at 10, the follower ramp
  (`followRate`), the 0.7-1.0 near-target scale and the weapon rate (`weaponRate`). [settled; r44_anim §"Differences", r52_anim §"What to change"; App line checked 2026-12-28]

Sources: [r6](archive/r6.md), [r9](archive/r9.md), [r19](archive/r19.md), [r44_anim](archive/r44_anim.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_anim](archive/r52_anim.md)

## 10. Procedural animation: head tracking, ranged aim, SkipAnim

### 10.1 Head tracking (`headTracking` / `UpdateHeadTracking` 0x46f910)

- 56 of the 89 shipped creature models have a node named exactly `Bip01 Head`; wolves, bears, netches, cliff racers, kwama workers and others do not. [settled; r85_data_rows §6]
- Caller 0x56f4d0 (from 0x563870) loops over the actors near the processed actor (the process's own nearby-actor list)
  and runs 0x46f910 both ways (A looks at B, B at A); a follower / linked case (+0x10 bit 16 with +0xec) tracks the linked
  ref. [settled; r9 §3, r44_anim §"Head tracking"]
- Who tracks: any ref with a head controller (`GUESS_GetReferenceHeadController` 0x4e4ce0 != 0); no NPC-only type test.
  [settled; r9 §3] The head is the model's node `Bip01 Head`, looked for in any actor (0x46b9ac), so a creature without
  one should not turn it. [open (M) for creatures; r83_open_rows §6]
- Excluded: self == target; either ref disabled (ref+8 bit 11); actor state 0x12 / 0x13 (dead / down); an actor that
  cannot act (`CanActorAct` 0x527580); paralysed (+0x348 >= 1); and a target whose Invisibility (+0x34c) is not 0 or whose
  Chameleon (+0x31c) is 75 or more (checked both ways). r44 had the two fields' meaning at low; MACT+0x34c / +0x31c are
  `effectAttributes[Invisibility]` / `[Chameleon]`, +0x348 Paralyze. [settled; r9 §3, r44_anim §"Head tracking", r47_mwse_ida §4]
- Range: fMaxHeadTrackDistance (GMST 0x3db, 400; cached 0x7c8784) x (target's scale / own scale), 3D distance between ref
  positions (+0x38 / +0x3c / +0x40). Outdoors and in interiors that behave like exteriors this is the limit; other
  interiors also x fInteriorHeadTrackMult (GMST 0x3dc, 0.5; cached 0x7c8788). The test uses the world's current cell
  (0x7c67e0 +0xac, the player's cell) and its behave-like-exterior bit (0x4e2320, cell flag +0x18 bit 7). r8 and r9 had the
  exterior case at low. [settled; r58_open §23, r44_anim §"Head tracking", r9 §3]
- The target must also be nearer than the controller's current best distance (+0x34), which is then overwritten, so the
  nearest valid target wins each pass. [settled; r9 §3, r44_anim §"Head tracking"]
- Direction: the target must be in front (horizontal dot with the heading <= 0 in the game's sign convention). Horizontal
  sine = horizontal cross with the heading; vertical sine = (own eye height - target eye height) / distance, eye height =
  ref z + bounding-box z extent x ref scale x base scale (x race height for NPCs, race+0xc8 by sex via 0x4a7ea0; creatures
  use the box height). Nothing is set when the target is behind, or when both the horizontal sine is over 0.7 and the
  vertical over 0.9. [settled; r9 §3, r44_anim §"Head tracking", r52_followups §7]
- Output: +0x24 (`headLookTargetAngleX`) = minus the horizontal sine held within +-0.6; +0x28 (`headLookTargetAngleZ`) =
  minus the vertical sine within +-0.8. [settled; r52_followups §7, r47_mwse_ida §4, r9 §3]
- The head takes both values as radians: the head's local rotation, then a turn about X by +0x24, then about Z by +0x28.
  [settled; r70_open_rows §10, r52_followups §7]
- Easing (in `proceduralAnimation` 0x46e970): current (+0x2c / +0x30) += (target - current) x 0.2 x ticks for each angle,
  snapping when the difference is under 0.01. `ticks` (world +0x18) = 15 / frames per second, smoothed 0.75 old + 0.25
  new every 3 frames (`initFrameTimers` 0x4535d0 sets 15; `updateDeltaTime`). That is about 3.0 per second toward the
  target (time constant about 1/3 s), independent of the frame rate. No easing in menu mode (world +0xd6). The targets are
  cleared to 0 after each step, so a head with nothing to look at eases back. r47 had placed the easing at the four
  constants 0.75 / 0.25 / 0.5 / 0.5. [corrected; r52_anim §5 over r47_mwse_ida §4]
- App (as of r44/r52): the Preview matches the gate, clamps, range and nearest rule; its 0.2 s ease should become 3 per
  second toward the target. [settled; r44_anim §"Differences", r52_anim §"What to change", r58_open §23]

### 10.2 The ranged aim over the spine

- The four constants in `proceduralAnimation` 0x46e970 split the ranged aim pitch over the spine while a crossbow, bow
  or thrown group plays on the upper body: Spine1 gets angle x 0.75 about Z and x -0.25 about Y, Spine2 x 0.5 about Z
  and x -0.5 about Y. The angle is weighted: rising from Shoot Start to Shoot Min Attack, held at 1 until Shoot Release,
  then falling to 0 at Shoot Follow Start. Code Patch fix 30 makes all four 0.347. [settled; r52_anim §5]
- The value (anim +0x1c) is the sine of the aim's pitch, set only by 0x46fd70. The player's body: in the input handler, in a frame
  where the mouse moved up or down (0x569472-0x569498; the first-person arms get 0). Anyone else: once, as the shot leaves
  (0x572fd0-0x572fed in the launch 0x572970), so the draw uses the previous shot's. No reset was found. [settled;
  r72_guesses_and_rows §9]
- App (as of r72): `92_wg_combat.js` `torsoFrame`, `tilt`, `aimWeight` through `06_gl.js` `setBoneTilt`; the player's third-person body follows
  the look. The turns' sense and order are M (an upward aim leans a side-on body back along the shot). Fix 30 has no switch.

### 10.3 SkipAnim

- The script SkipAnim (0x507252) sets the hold mask to 0xffff (all held) on the reference. `proceduralAnimation` runs its
  aim and head code only when the mask is 0xffff and then clears it, and `update` ends by setting 0xffff for any reference
  with a mobile. So SkipAnim holds for one frame: a script has to call it every frame. [settled; r52_anim §6]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r8](archive/r8.md), [r9](archive/r9.md), [r44_anim](archive/r44_anim.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_anim](archive/r52_anim.md), [r52_followups](archive/r52_followups.md), [r58_open](archive/r58_open.md),
[r70_open_rows](archive/r70_open_rows.md)

## 11. Eye blink and lip sync

- 0x470780 is MWSE's `animateLipsync`, run at the end of every `UpdateActorAnimation`. Fields of the animation data:
  +0x2e8 the head geometry (nothing runs when it is null), +0x2ec the lip-sync level (a float; `setLipsyncLevel`
  0x4706a0 clamps it to 0..1 and leaves -1 alone; getter 0x50f560), +0x2f0 the countdown to the next blink (0 while a
  blink runs), +0x2f4 the head morph's clock, +0x2f8 / +0x2fc the talk morph's start and end (+0x2f8 is also where the
  clock goes back to), +0x300 / +0x304 the blink morph's start and end, +0x64 the frame time. [settled; r48_harmful §3, r47_mwse_ida §3, r44_anim §1g]
- Each frame: with the countdown above 0 the frame time comes off it; at 0 or under it becomes 0.1 s when the level is
  above 0 (try again), else 0 with the clock set to +0x300 (the blink starts). A running blink (countdown 0) adds the frame
  time to the clock. At level 0 or under with the countdown 0: a clock below +0x300 goes to +0x300; a clock past +0x304
  ends the blink: clock to +0x2f8, countdown = rand % 300 x 0.01 + 2.0 s (2.0 to 4.99 s; constants 0x746608 = 0.01,
  0x747638 = 2.0). At level above 0 the clock is (+0x2fc - +0x2f8) x level, so the talk morph follows the level and no
  blink runs. The head geometry is then updated at the clock. [settled; r48_harmful §3, r44_anim §1g]
- The four times come from the head mesh's text keys "Talk: Start" / "Talk: Stop" and "Blink: Start" / "Blink: Stop"
  (with the colon, found anywhere in the key), stored by `setHead` 0x4704b0. [corrected; r92_scripts_items_keys §4 over r47_mwse_ida §3 (no colon)]
- r44's first reading (a controller at +0x2e8, an expression mode at +0x2ec, +0x2f8 a blink time) and r46's "blink amount
  +0x2ec applied by 0x470700" were wrong: +0x2ec is the lip-sync level. [corrected; r48_harmful §3, r47_mwse_ida §3 over r44_anim §1g, r46_classes §2.3]
- App (as of r48): `WgBlink` (18_cellpreview.js) matches the pause and the cycle; it has no talk morph and takes the
  controller's own start and stop for the blink times; nothing sets the lip-sync level. [settled; r48_harmful §3, r44_anim §"Differences"]
- At death (0x523c22 calls 0x470700; the death group is over) the head's clock is set once: r = rand % 100; odd: Talk Stop - r / 100 x
  Talk Start, even: Blink Stop - r / 100 x Blink Start. The retail heads (Talk 0 to 1.333, Blink 1.4 to 2.0) so end with the talk morph
  at its end, or anywhere from 0.63 to 2.0. No blink follows, the actor being out of the mobile manager (M). App (as of r130): corpses
  blink. [settled; r130 §1]
- App (Play 2026-12-26, stack 76): `WgBlink` takes the head mesh's four text keys (the engine sends them), sets the clock
  to (Talk Stop - Talk Start) x the voice's level while it is above 0 and holds a due blink 0.1 s at a time; the level
  is `WgTalk.lipLevel` (the voice's peak per MP3 frame). [settled for what the App does; whether Talk Start is added: open]

Sources: [r44_anim](archive/r44_anim.md), [r46_classes](archive/r46_classes.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r48_harmful](archive/r48_harmful.md)

## 12. The first-person body

- It is lit as any reference is, by the cell's lights that reach it, asked again once the player is over 64 units from the last time (0x5616a0). [settled; r85_data_rows §3]
- Dressed with the weapon drawn, its three sections are set to the weapon group at Equip Stop (action 2 of 0x78abc8). [settled; r85_data_rows §2]
- The first-person body is a reference of its own (`Player1stPerson`) with its own scene node, placed by
  `updateFirstPersonTransform` 0x5684e0 (called from `updateScenegraph` at 0x567a09): the player's x and y, and z plus
  the global player camera height, race height x 124. [settled; r62_first_person §1]
- The eye is not that origin: in first person the world and arm cameras stand at the world position of the camera node
  inside the first-person skeleton (`updateCameraTransforms` 0x542e60), so the body's clip moves the view. Sneaking takes
  `i1stPersonSneakDelta` x race height off the body and the camera together. [settled; r62_first_person §1]
- Its rotation is set whole each frame, with no race weight or height: the first-person body is not scaled. Rotation =
  the camera's rotation matrix x a turn about X of (1 - k) x pitch, the angle from the arc cosine of the camera's forward
  vector, made negative when the forward's z is negative. [settled for the form; r62_first_person §1] The turn takes
  pitch away (0x6e7d20: a positive angle turns forward down). [settled; r81_open_rows §5]
- k (how much of the pitch the arms follow): 0.75 normally; 1.0 in an attack animation; after an attack, while its timer
  t runs down, 0.75 + 0.25 x (1 - (2 - t) x 0.5), so from 1.0 to 0.75 over 2 seconds. The timer
  (`postAttackHandRecoilTimer`, player +0x5e4) is set to 2 when an attack or a cast starts and stands still while a swing, a cast, a pick or their
  follow-through plays (0x5567d0). [settled; r62_first_person §1, r79_open_rows §2]
- Drawing (`renderMainScene` 0x41c400): the world camera is cleared with flags 7 and drawn; the water is drawn; the next
  camera in the world controller, the arm camera, is cleared with flags 6 and drawn. [settled; r62_first_person §2] The
  "arm" identity comes from a local's name (`armCameraPtr1`; the import's field names are shifted by one here) and flags 6
  are read as keeping the color and clearing depth and stencil, so nothing in the world covers the arms. [open (M); r62_first_person §2]
- The arm camera keeps what every camera is made with (0x4046b0): 75 degrees across, near 1, far 7168. [settled; r62_first_person §2]
- The arm camera's lights were not read (lead: `attachLightEffectToThirdPersonSceneNode` 0x56bb30). [open (unread); r62_first_person §"Not read"]
- Files: base_anim.1st.nif, base_anim_female.1st.nif, Wolf_Skin.1st.nif for a werewolf, each with its X twin; two roots,
  the second the camera. Animations: the man's .1st first; a beast's base_animKnA.1st.nif groups over it whatever the sex;
  else a woman's over it. The skeleton stays the one by sex. [settled; r62_first_person §3, r44_anim §3b]
- Body parts (`setBodyPartForItem` 0x473cb0, `updateBodyParts` 0x4d9e10, `resetBaseLayer` 0x473080): dressed by the same
  code as any NPC (race base parts, head, hair, then what is worn), with a flag set when the reference's ID is
  `Player1stPerson` filtering each part by its slot: [settled; r62_first_person §4]

| Slot | In first person |
|---|---|
| Chest, right hand, left hand | Another BODY record: the part's own ID with the first-person suffix `.1st` |
| Wrists, forearms, upper arms, shield | The normal part |
| Everything else (head, hair, neck, groin, skirt, legs, feet, knees, ankles, pauldrons, tail) | Not shown |

- When the `.1st` record is missing: the race's own chest is left out silently; clothing on the chest is left out silently
  unless it is a robe, which logs an error; everything else (hands, armor) logs an error. In every case nothing is put on
  in that slot. The suffix strings are at 0x78996c and 0x789974. A pauldron is its own slot, so armor pauldrons do not
  show. The weapon is attached apart from this (`attachWeapon`). [settled; r62_first_person §4]
- Weapon group (`updateBipedParts` 0x4e8b50): weapon type to group through one table; hand to hand with nothing in hand,
  PickProbe for a lockpick or probe. With the weapon drawn all three body sections are set to that group at the time of
  its action 2 [settled; r62_first_person §5], "Equip Stop" [settled; r85_data_rows §2], and only while a game is saved, loaded or started. [settled; r87_storm_breath_witnesses §6]

Sources: [r44_anim](archive/r44_anim.md), [r62_first_person](archive/r62_first_person.md)

## 13. The inventory's character picture (paper doll)

- `ui_characterImage_setupPose` 0x5cd560 / `..._restorePose` 0x5cda80: the player's own third-person scene node is taken
  out of the world for the moment, put into a scene of its own ("Inv_Light" 0x777310), drawn, and put back with its
  place, animation and opacity, so it wears exactly what the body wears. Turned half round, sized by the race's weight
  across and height up for the sex, drawn at full opacity. The three saved slot groups and clocks are restored with
  0x471a40 on closing. [settled; r63_paper_doll §2, r29 §2]
- The readied weapon is put in the hand whether or not it is drawn. [settled; r63_paper_doll §2] The shield or light goes
  by the weapon: one-handed, thrown and nothing leave the off hand; the others clear a readied shield. A free one gets the shield (else the light)
  back when magic is readied or the weapon is drawn. [settled; r77_open_rows §3] Lockpicks and probes: the type is read from the 25th character of the name, so up to 24 characters they
  leave the off hand as a short blade does; a longer name clears the shield [settled; r117 §3]
  App (5.0.11): a busy off hand clears the shield or light (`95_wg_play_menus.js` `dollPath`), and a tool by its name's length as above.
- The pose is one moment, the group's Start, on all three body sections (set with 0x471a40): [settled; r63_paper_doll §3]

| Readied | Group |
|---|---|
| Nothing | InventoryHandToHand (0x92) |
| One-handed, bow, crossbow, thrown, lockpick, probe | InventoryWeaponOneHand (0x93) |
| Two-handed, close (`2c`) | InventoryWeaponTwoHand (0x94) |
| Two-handed, wide (`2w`) | InventoryWeaponTwoWide (0x95) |

  r29 had 0x93 for "nothing" too. [corrected; r63_paper_doll §3 over r29 §2]
- With a light in the slot (actor+0x394) the left arm stands at the Torch group's Loop Start (key 2) instead: the Special
  slot gets a clock offset of (Torch key 2 time) - (the inventory group's first time), passed as `UpdateActorAnimation`'s
  5th argument, which sets the Special sequence's offset at +0x54. Since all of a model's groups lie on one timeline,
  sampling the left-arm bones there shows the Torch pose. [settled; r63_paper_doll §3, r29 §2]
- Camera: H = the height of the player's bounding box, h = the race's height for the sex. The box is the skeleton file's
  "Bounding Box" node: the box volume's center and extents, the node's own translation not added
  (`game_setBBoxFromBoxBV` 0x4ef1d0; without the node, the shapes' extent, `createBoundingBox` 0x4eefc0); so a skeleton
  with a resized box moves this camera. Level, straight in front, at height H x h x 0.5; distance H x (3.4 + 2 x (h - 1)),
  or H x h x 3.2 with `UniformScaling` in Morrowind.ini [Inventory]. [settled; r63_paper_doll §4]
- View (`initialize` 0x417880), as tangents: left and right 0.085, up 0.18, down 0.17; so about 1.19 H high and about
  half as wide as high. The render target is 512 x 512, stretched to the window's element. [settled; r63_paper_doll §4]
  (The element's shape is M. [open (M); r63_paper_doll §4])
- Light (`ui_characterImage_getLighting` 0x4308e0): one directional light, "Inv Light", from Morrowind.ini [Inventory]:
  `DirectionalDiffuseR/G/B`, `DirectionalAmbientR/G/B` (each held to -1..1), `DirectionalRotationX/Y` in degrees. Without
  a line: diffuse 1.0, ambient 0.5, X 1.0, Y 0.0. The stock INI has diffuse 1, ambient 0, X 110, Y 90, UniformScaling 0.
  The light shines along RotX(X) x RotY(Y) x (1, 0, 0) with the engine's matrices (0x6e7d20, 0x6e7d60); the stock values
  give (0, 0.94, -0.34): from the camera's side, 20 degrees above. [settled; r63_paper_doll §5]
- The skeleton's own shapes: nothing in the picture's code shows them; at load only unnamed shapes and "Tri Bounding Box"
  survive (section 3.1). In a skeleton mod read, the background shapes are unnamed and hang under a node ("Bip01 Spine8")
  with its own visibility controller: hidden from 0, visible from 355.43 to 359.43 s. A skeleton's controllers run on
  the animation file's clock, which the picture sets to its group's Start, so such shapes show when the Inventory groups
  lie in that stretch and not in the world. [settled for the file; r63_paper_doll §6] The stock file's Inventory times
  were not read. [open (M); r63_paper_doll §6]
- Bones added for beast armor only have to exist by name. [settled; r63_paper_doll §6]
- App (as of r63): the Play page's figure is small because `figureFrame` fits the skinned parts' rest pose; it should be
  framed by the camera above. Which head the player has before the race menu (the prison ship's start uses the player
  record's own head) was not read. [open (unread); r63_paper_doll §8]

Sources: [r29](archive/r29.md), [r63_paper_doll](archive/r63_paper_doll.md)
