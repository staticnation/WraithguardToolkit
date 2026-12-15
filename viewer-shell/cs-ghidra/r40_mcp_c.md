# r40_mcp_c: byte-level pass on the inferred (I) rows of r40_mcp_b (2026-12-14)

Read-only. Bytes read with read_memory from /Morrowind.Original.exe and /Morrowind.exe and compared by hand. read_memory prints every byte twice and costs roughly 5 tokens per byte, so only 22 of the 88 rows could be read within the work budget; the other 66 are listed below as unread, still carrying their earlier family guess.

## Read rows (basis B)

| function | changed range(s) | fix | unpatched behavior | patched behavior | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5a73d0 | whole body (62 B) rewritten | 277 Better haggling | steps global haggle value (0x7d287c) by +/-1 per click | step is 100 when a modifier flag (bit 4 of a UI flags word) is set, else 1; then calls the follow-up update routine | no (barter UI) | high | B |
| 0x5def50 | ~70 B in the repeat-timing block | 170 Barter haggle fix | rate limiter converts a float time to int and compares; stalls above 50 fps | timeGetTime-based limiter: acts only when >=50 ms since the stored last-time (field +0x70), then stamps it | no | medium-high | B |
| 0x5f90c0 | duration block (~64 B) | 105 Prevent empty messages | message display: time = text length x per-char constant (or GMST 0x43b) with two separate paths, no empty-text test | unified length x constant path; if text length is 0 the FPU is cleaned and the message is skipped | no (UI message) | medium-high | B |
| 0x64f7c0 | push constants + copy loop | 54 Hi-def cutscene support | movie buffer 640x480 (height 480, pitch 2560), copy loop 256 rows | height 1024, pitch 8192 (2048x1024 x4), loop 1024 rows, row stride 0x2000 | no | high | B |
| 0x64f5b0 | surface sizes + buffer size | 54 Hi-def cutscene support | creates 8 sub-surfaces; first one 512x256-class; frame buffer 0x12c000 bytes (640x480x4) | first surface 2048x1024-class (0x800/0x400); frame buffer 0x800000 bytes | no | high | B |
| 0x64fc10 | 2 pushes + 1 branch | 54 Hi-def cutscene support | size args 0x200/0x100; conditional skip after a failed call | size args 0x800/0x400; the conditional is a forced jump (size rejection removed) | no | medium | B |
| 0x592db0 | new code in a former data hole (84 B) | 273 Ownership tooltip | (table bytes, not code) | helper for item tooltip builder 0x590d90: compares owner id, returns -1/1/0 and writes the strings Permitted or Owned | no (tooltip, unless Preview shows owner) | high | B |
| 0x56bbe0 | 2 sites | 38 Loud sounds fix (low)  | skill-raise handler: plays sound 'skillraise' with no owner ref; byte loads written xor+mov | same, but the sound call receives the player reference; loads rewritten as movzx to make room | no | low | B |
| 0x565090 | branch deltas + tail | 134 NPC minor behaviour (low) | AI package list advance; always writes package index to actor+0x104; calls current package callback only if a flag test passes | drops one flag compare (cl vs bl) before the callback; null-checks the actor before the final +0x104 write | maybe (AI package state) | low | B |
| 0x5d1ad0 | tail | 23/85/122 inventory family | inventory menu update returns after pop | extra call to 0x5d0c30 (inventory refresh helper, inside Ghidra FUN_005d0870 body) before return | no | low-medium | B |
| 0x5cbae0 | 2 blocks | 122 Ammunition fix (low) | count label: for stacks >=10000 formats text inline, no refresh at exit | count label formatting moved to a new helper call; at exit calls a menu refresh (arg 1) unless a flag arg is set | no | low | B |
| 0x55a510 | block after attribute copy loop | 124 Creature magicka/fatigue (low) | after copying the 8 attributes, derives a stat from a vtable value x GMST 0x438 | that block replaced: if the 2nd attribute is non-zero sets stat +0x2e4 = value(+0x2c4) / attribute; skips the GMST product | yes (actor stat init) | low | B |
| 0x5616a0 | 2 bytes (8b 0d -> eb 1b) | unplaced | player-only path: after one call also sets +0x660 value and calls a helper | that second part is skipped by an unconditional short jump | no | low | B |
| 0x5a2f00 | entry stub + relocated body | unplaced (dialogue/UI sizing) | one function | entry is call 0x5a2f10 then jmp 0x5a3000; real body now at 0x5a2f10 (frame 0x18 vs 8), also called from 0x5be3d0 | no | low | B |
| 0x59e0b1 | new helper in padding (15 B) | unplaced | nop padding | helper: loads global 0x7c67dc, calls 0x40ff20, returns field +0x14 of the result; called from 0x59c030 | no | medium | B |
| 0x61be04 | new helper in padding (12 B) | unplaced | nop padding | helper: calls 0x580bb0 with its stack arg, returns the byte read from the result; called from 0x61a9c0 | no | medium | B |
| 0x567990 | none in 18 B extent | - | same | bytes identical within the Ghidra extent; the earlier '36 differ' lies outside it | no | medium | B |
| 0x600180 | none in 80 B extent | - | same | identical within extent | no | medium | B |
| 0x615520 | none in 153 B extent | - | same | identical within extent | no | medium | B |
| 0x627350 | none in 52 B extent | - | same | identical within extent | no | medium | B |
| 0x5a7750 | none in 42 B extent | - | same | identical within extent | no | medium | B |
| 0x54d330 | none in 65 B extent | - | same | identical within extent (108 changed bytes are not inside this function) | no | medium | B |

## Unread rows (still inferred, basis I)

| function | earlier family guess | note |
|---|---|---|
| 0x6b6f70 | 187 (low) | 4 bytes differ; not read |
| 0x530df0 | unplaced | 2 bytes differ; not read; not read |
| 0x54ccc0 | 74 or 124 (unplaced) | 1 byte differs; not read |
| 0x550df0 | unplaced | 2 bytes differ; not read; not read |
| 0x5568f0 | unplaced (22/111/135/150 candidates) | 1 byte differs; not read |
| 0x557840 | unplaced | 2 bytes differ; not read |
| 0x56a620 | unplaced (hourly update, r39_down) | 21 bytes differ; not read; not read |
| 0x56ae70 | unplaced | 21 bytes differ; not read; not read |
| 0x57f610 | unplaced | 5 bytes differ; not read |
| 0x590560 | unplaced (tooltips 70/106/135/176/259/273) | not read; not read |
| 0x596c50 | unplaced (UI) | 25 bytes differ; not read |
| 0x599040 | unplaced (UI) | 26 bytes differ; not read |
| 0x599a30 | unplaced (UI) | 18 bytes differ; not read |
| 0x59a240 | unplaced (UI; 290 bytes) | not read; not read |
| 0x59ac20 | unplaced (UI) | 3 bytes differ; not read |
| 0x59ba70 | unplaced (UI) | 3 bytes differ; not read |
| 0x59c030 | unplaced (UI; 257 bytes) | not read; not read |
| 0x5a6a60 | unplaced (UI) | 9 bytes differ; not read |
| 0x5a74c0 | unplaced (UI) | 2 bytes differ; not read |
| 0x5a8b10 | unplaced (UI) | 4 bytes differ; not read |
| 0x5a9330 | unplaced (UI) | 3 bytes differ; not read |
| 0x5ac2a0 | unplaced (UI) | 2 bytes differ; not read |
| 0x5ac520 | unplaced (UI) | 2 bytes differ; not read |
| 0x5b4220 | unplaced (barter/inventory UI) | 58 bytes differ; not read |
| 0x5b4790 | unplaced (barter/inventory UI) | 12 bytes differ; not read |
| 0x5b5d00 | unplaced (barter UI) | 32 bytes differ; not read |
| 0x5b67e0 | unplaced (barter UI) | 8 bytes differ; not read |
| 0x5be3d0 | unplaced (dialogue UI) | 53 bytes differ; not read |
| 0x5c19b0 | 16/17/41/42/56/148/156 (spellmaker) | 113 bytes differ; not read; not read |
| 0x5c2990 | 16/17/41/42/56/148/156 | 1 byte differs; not read |
| 0x5c3840 | 16/17/41/42/56/148/156 | not read; not read |
| 0x5c5490 | 43/57/14/151 family | 1 byte differs; not read |
| 0x5c6050 | 16/17/41/42/56/148/156/151 family | 27 bytes differ; not read; not read |
| 0x5c6280 | 16/17/41/42/56/148/156/151 family | 5 bytes differ; not read; not read |
| 0x5c6390 | 16/17/41/42/56/148/156/151 family | 1 bytes differ; not read; not read |
| 0x5c69d0 | 16/17/41/42/56/148/156/151 family | 1 bytes differ; not read; not read |
| 0x5c6ca0 | 16/17/41/42/56/148/156/151 family | 4 bytes differ; not read; not read |
| 0x5d0fc0 | 23/85/122 family (inventory/contents) | 27 bytes differ; not read; not read |
| 0x5d1b40 | 23/85/122 family (inventory/contents) | 75 bytes differ; not read; not read |
| 0x5d3390 | 23/85/122 family (inventory/contents) | 6 bytes differ; not read; not read |
| 0x5db2b0 | unplaced (UI / widget / service menus) | 41 bytes differ; not read; not read |
| 0x5deef0 | unplaced (UI / widget / service menus) | 3 bytes differ; not read; not read |
| 0x5e0aa0 | unplaced (UI / widget / service menus) | 3 bytes differ; not read; not read |
| 0x5e1db0 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x5e3070 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x5e7120 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x5e8de0 | unplaced (UI / widget / service menus) | 20 bytes differ; not read; not read |
| 0x5eefe0 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x5ffaa0 | unplaced (UI / widget / service menus) | 1 bytes differ; not read; not read |
| 0x6085c0 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x60bcb0 | unplaced (UI / widget / service menus) | 5 bytes differ; not read; not read |
| 0x60d330 | unplaced (UI / widget / service menus) | 4 bytes differ; not read; not read |
| 0x60e260 | unplaced (UI / widget / service menus) | 29 bytes differ; not read; not read |
| 0x60ecd0 | unplaced (UI / widget / service menus) | 1 bytes differ; not read; not read |
| 0x6138a0 | unplaced (UI / widget / service menus) | 16 bytes differ; not read; not read |
| 0x614f20 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x616120 | unplaced (UI / widget / service menus) | 1 bytes differ; not read; not read |
| 0x616360 | unplaced (UI / widget / service menus) | 65 bytes differ; not read; not read |
| 0x61a9c0 | unplaced (UI / widget / service menus) | 57 bytes differ; not read; not read |
| 0x61b9d0 | unplaced (UI / widget / service menus) | 218 bytes differ; not read; not read |
| 0x621450 | unplaced (UI / widget / service menus) | 1 bytes differ; not read; not read |
| 0x624dc0 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x6262d0 | unplaced (UI / widget / service menus) | 4 bytes differ; not read; not read |
| 0x628de0 | unplaced (UI / widget / service menus) | 2 bytes differ; not read; not read |
| 0x62ba10 | unplaced (UI / widget / service menus) | 5 bytes differ; not read; not read |
| 0x63e640 | unplaced (UI / widget / service menus) | 4 bytes differ; not read; not read |

## Cave stubs with no callers
Not resolved. None of the 22 functions read contains a jump into 0x736200-0x736fff or 0x7457b0-0x745ff8, so no stub could be linked from this set. What the reads did show: the patch also plants new code in padding or data holes inside the original ranges (0x59e0b1, 0x61be04, 0x592db0) and relocates a body (0x5a2f00 to 0x5a2f10); those have callers in the same ranges.

## Notes
- 0x5d1ad0 patched call lands at 0x5d0c30, which Ghidra places inside FUN_005d0870 (no function entry there).
- Fix 54 touches the video buffers: 0x64f5b0, 0x64f7c0, 0x64fc10.
