# r52: dialogue at run time (Play P2): filters, the window, topics, results, voice and lip sync

Read-only Ghidra pass, `/MW/Morrowind.Original.exe` (Astra names). Facts in my own words. H = read directly, M = one
link inferred, L = guess or unread. Builds on `r14.md` (chain order, greeting loop, Info Refusal, links, journal),
`q3_q6_dialogue_load.md` (function codes), `r9.md` 2 (the Hello gate), `r48_harmful.md` 3 (the head's morph fields);
those are not repeated.

## 1. The filter (`DialogueInfo::filter` 0x4b0190; picker `Dialogue::getFilteredInfo` 0x4b29e0)

The picker returns the first response, in stored order, that passes. Order of the tests inside one response (H; only
the first pass can be observed, so the order matters only for reading the code):
deleted; speaker id; cell (the player's cell name starts with the response's cell name, any case); PC faction and rank,
or, with no PC faction and a rank byte that is not -1, the speaker's own rank; the six conditions; **a creature speaker
stops here**; disposition; race; class; speaker faction; speaker rank; sex.

- **A creature only gets responses that name it** (H): after the conditions, a CREA speaker passes only when the
  response's speaker id is that creature. Generic lines never reach creatures. The Preview's `speaker_ok`
  (`editcore/src/dialogue_graph.rs`) has no such rule.
- **Disposition** (H): NPC speakers only, and only when the caller asks (greeting, topic click, choice, voice; not the
  topic list). It compares the computed disposition of section 2, not the record's byte.
- Speaker faction has a "none" form (-1): the speaker must have no faction (H).
- Conditions are skipped (they pass) when there is no reference to test against (H).

### 1.1 Non-function conditions (H)

| Type | Value compared | Fails outright when |
|---|---|---|
| Global | the global (float, or the value cut to long / short) | |
| Local | the speaker's script local | the speaker has no script, or no such local |
| Journal | the quest's current index | |
| Item | the count in the player's inventory (absolute value) | |
| Dead | the kill count of that actor id | |
| Not ID / Faction / Class / Race | | the speaker is that id / faction / class / race |
| Not Cell | | the player's cell name starts with it |
| Not Local | the comparison is inverted | (no script, or no such local: **passes**) |

### 1.2 Function conditions, what each reads (H unless noted)

"Speaker" is the NPC, "PC" the player. Current values include fortify and drain.

- 0 / 1 Reaction Low / High: the lowest / highest reaction of the speaker's faction toward a faction the PC has joined
  and is not expelled from; 0 with no speaker faction or no such faction.
- 2 Rank Requirement, of the speaker's faction, for the PC's next rank (rank 0 when not joined): 0 neither, 1 skills and
  attributes only, 2 reputation only, 3 both. 0 also at rank 10, when expelled, or when that rank has no name.
  Skills and attributes use base values: both favored attributes at their minimums; one favored skill at or above the
  first skill value; and either three favored skills at or above the second value or every listed one (M on the reading
  of the count test).
- 3 Reputation (speaker), 5 PC Reputation, 6 PC Level, 61 Level (speaker).
- 4 / 7 Health Percent (speaker / PC): current over base, times 100. 64 PC Health, 8 PC Magicka, 9 PC Fatigue: current.
- 10, 51 to 57: the PC's attributes, current; 11 to 37: the PC's skills, current.
- 38 PC Sex. 39 PC Expelled: from the speaker's faction. 40 / 41: the PC has an active disease / blight.
- 42 PC Clothing Modifier: the summed value of worn armor and clothing (M: the call is read through a mislabeled slot).
- 43 PC Crime Level: the bounty. 44 / 45 Same Sex / Race. 46 Same Faction: the PC has joined the speaker's faction.
- 47 Faction Rank Difference: PC rank in the speaker's faction (-1 when not joined) minus the speaker's rank.
- 48 Detected: the speaker's detection check on the PC (`r50_stealth.md` 1). 49 Alarmed: the speaker's AI state is 9.
- 50 Choice: the response belongs to the topic whose choices are on screen, and the clicked number compares; with no
  choice clicked the response fails.
- 58 Corprus, 60 Vampire: the PC has that effect. 59 Weather: the current weather index; **fails indoors**.
- 62 Attacked: the speaker's "attacked" flag. 63 Talked To PC: the flag a greeting sets on the speaker (r9 2).
- 65 Creature Target: 1 when the speaker's target is a creature, 2 when it is a werewolf, else 0. 66 Friend Hit: the
  friendly-fire hit count. 67 to 70: Fight, Hello, Alarm, Flee. 71 Should Attack: the fight weight toward the PC is at
  least 100. 72 Werewolf. 73 PC Werewolf Kills.

## 2. Disposition (`NPC::getDisposition` 0x4da330; H)

computed = record (or the reference's own) byte
+ `fDispRaceMod` when the PC is the NPC's race
+ `fDispPersonalityMult` x (PC Personality - `fDispPersonalityBase`)
+ `fDispFactionMod` x reaction x (`fDispFactionRankMult` x rank + `fDispFactionRankBase`), only when the NPC has a faction
- `fDispCrimeMod` x bounty
+ `fDispDiseaseMod` when the PC has a disease
+ `fDispWeaponDrawn` when the PC has a weapon out
then cut to a whole number and clamped to 0..100.

- Faction reaction and rank: if the PC is in the NPC's faction and not expelled, that faction's reaction to itself and
  the PC's rank in it; otherwise the lowest reaction toward a joined faction and the PC's rank there. Ranks count from 0.
- The same value drives the filter, the window's bar and the services (the NPC's virtual slot 0x10c,
  `MACH::getNPCDisposition` 0x54dc80).
- **A conversation's temporary change is dropped at Goodbye** (H): the window stores the raw byte on opening; Goodbye
  writes it back and then adds only the permanent delta (persuasion, `r52_services.md`). `ModDisposition` run on the
  speaker while the window is open updates the stored byte too, so it is kept.
- `ModDisposition` (`modDisposition` 0x4d5d20) changes the byte, holding the computed value within 0..100.

## 3. The window (`ui_showDialogMenu` 0x5be3d0, `game_clickDialogueTopic` 0x5c0960)

- **Opening** (H): `MACT::greeting` 0x529260 (callers: activate, the arrest, the AI's turn-then-greet state used by
  ForceGreeting) refuses a dead, dying, knocked down, knocked out or werewolf speaker or one with fatigue below 0; it
  picks `Greeting 0` to `9`, opens the menu (menu mode: time stops), shows the text, **then runs the result script**.
- **Topic click** (H): ignored while unanswered choices are on screen. Pick (disposition tested), else Info Refusal;
  if the text is not empty: the topic name as a header, the text, then the result script, then the topic list is rebuilt.
- **Result scripts run at once**, after their text is on screen, compiled from source each time, with the speaker as the
  reference and the speaker's script locals (`DialogueInfo::runScript` 0x4b1e40; H). The speaker is also stored on the
  response (the journal's "who said it").
- **The left pane** (`ui_MenuDialog_updateDialogueTopics` 0x5be6c0; H): Persuasion (not for creatures), then the
  services the speaker offers, a divider, then the topics. Services come from the AI data's service flags: Barter any
  item bit (mask 0x27ff), Spells 0x800, Training 0x4000, Spellmaking 0x8000, Enchanting 0x10000, Repair 0x20000; Travel
  when the record has destinations; Companion Share when the speaker's script has a short `companion` above 0.
- Topics are those in the player's list (player +0x674) for which the speaker has a passing response (disposition not
  tested). The list is kept sorted by name, case ignored, with accented letters placed beside their base letter
  (`dialogueAddTopic` 0x56a470, comparator 0x4ae5c0). No color for new or already heard topics is set by this code (M).
- **Topics are learned** (H) from links in displayed text, `AddTopic`, and a save.
- **Choice** (H; 0x5bff00): each quoted text and the number after it become a clickable line under the response, in the
  answer colors. A click removes all the choices, keeps the number as the current choice, picks again **in the same
  topic**, shows and runs it, and clears the number. No passing response: nothing is shown.
- **Goodbye** (H): the command is a Choice of the single line `sGoodbye` with number 1, and sets a flag: clicking it
  closes the window (no new response is picked). A `Choice` with exactly that text and ", 1" does the same. The
  window's own Goodbye button does nothing while other choices are unanswered.
- **Journal** (`JournalController::addToJournal` 0x432350, `JournalHTML::update` 0x415150; H): a response's flag 0x100
  marks its quest finished, 0x200 restarts it. A new entry is written with its day and month (`sDay`, the month GMSTs),
  text macros expanded for the actor, and, with the window open, a `sJournalEntry` notice line under the response.
  Index rules are r14 4.

## 4. Voice lines (`MACT::sayDialogueVoice` 0x528f80; H)

Voice topics are Hello, Idle, Intruder, Thief, Hit, Attack, Flee (0 to 6). A line is refused when the speaker's head is
under water, when knocked down or out or fatigue is below 0, or while a sound is already playing on that speaker. The
response is picked with the normal filter (disposition tested); volume = voice x master; subtitles follow the game's
setting; a response with a result script runs it.

| Voice | When |
|---|---|
| Hello | the Hello gate (r9 2) puts the NPC in AI state 12; after the line it turns to the player and greets for `iGreetDuration` seconds, dropping out beyond `fGreetDistanceReset`. It may fire again only after the player is more than 2 x `iGreetDistanceMultiplier` x Hello away |
| Idle | NPCs (not the player) with Hello above 0, not in a special idle: each frame `rand % 10000 < fVoiceIdleOdds x frame seconds`, and within 3000 units with line of sight |
| Attack | an NPC entering combat; each attack of an NPC on a non-creature with `iVoiceAttackOdds` percent; a cast |
| Hit | a damaging blow or fatigue damage with `iVoiceHitOdds` percent; always on death by health damage |
| Flee | once, the first time it flees |
| Thief | from the crime witness code |
| Intruder | L: its caller was not found |

## 5. Lip sync (H)

- When an MP3 voice file is loaded it is decoded whole (`AudioController::LoadSoundFile` 0x401db0) and one level is kept
  per MP3 frame (1152 samples, 0x900 bytes of 16-bit mono): the sample of largest magnitude in the frame.
- Each sound update, for a voice sound on an actor with a head (`GetSoundBufferLipSyncLevel` 0x402ec0): level =
  |that value| / 32768 for frame = play position / 0x900. Not playing: 0. A WAV (no table): a constant 0.5.
- `setLipsyncLevel` clamps to 0..1; when the sound ends the level is set to -1. `animateLipsync` 0x470780 then shows the
  head at time (talk stop - talk start) x level while the level is above 0, otherwise the blink cycle (r48_harmful 3).
- M: the values are read as mono; a stereo voice file would index at half speed.

## 6. For the Preview, and unread

- Differences to act on: creatures and generic lines (1); the disposition terms (2); temporary against permanent
  disposition (2); choices and Goodbye (3); voice odds and timers (4); lip sync from per-frame peaks (5).
- Unread: the Intruder voice's caller; the journal-updated message with no window open; the player's topic list at a new
  game; whether another pass recolors topics (only the pane builder was read).

## 7. The guard's arrest dialogue

How the guard gets there is `r48_guards.md` (confront weight, arrest walk, the bounty-suspended byte).

### 7.1 Opening and choices
- **No special menu** (H): on reaching the player (within 128, in sight, facing) the guard runs the global scripts and
  calls the ordinary `greeting` (section 3: `Greeting 0` to `9`, first pass), then sets the bounty-suspended byte.
- The options are dialogue data, not code (H for the mechanism, M for the vanilla wording and ids: the load order read
  here has mods over some guard lines): guard-class greetings with crime conditions run `Choice` with pay, jail and
  resist lines, and the answers' result scripts do the work. Play therefore needs no built-in arrest menu: the window,
  `Choice`, and the commands `PayFine`, `PayFineThief`, `GoToJail`, `Goodbye`.
- **Fine globals** (`crimeCalcFineGlobals` 0x52d7a0, run by every greeting, `PayFine` and jail; H): `PCHasCrimeGold` = 1
  when the PC's gold is at least the bounty; `CrimeGoldDiscount` = `fCrimeGoldDiscountMult` x bounty and
  `CrimeGoldTurnIn` = `fCrimeGoldTurnInMult` x bounty (above 0 and under 1 becomes 1); `PCHasGoldDiscount` and
  `PCHasTurnIn` say whether the gold covers them.

### 7.2 Outcomes
| Choice | What the script does | What the engine does |
|---|---|---|
| Pay | removes the gold itself, `SetPCCrimeLevel 0`, `PayFine` | `PayFine` (`crimePayFine` 0x56ae70): confiscates stolen goods, ends the arrest and the fights with the player's side. It takes **no gold and does not clear the bounty** (H) |
| Pay (Thieves Guild style) | `SetPCCrimeLevel 0`, `PayFineThief` | `crimePayFineThief` 0x56b3a0: ends the arrest and fights; **keeps** the stolen goods |
| Jail | `GoToJail` | below |
| Resist | nothing is needed | the byte is set and the bounty stays, so on the next frame out of the menu the guard attacks (r48_guards 2.1) |

- **Confiscation** (H): every inventory item that carries a stolen-owner list is unequipped and moved to the reference
  `stolen_goods` in the nearest prison's cell, which is then locked at level 50.
- The nearest prison is the `PrisonMarker` closest to the player (from the last exterior cell when indoors); its door
  destination is the cell the player is sent to.
- Both pay commands also remove the matching stolen marks behind a barter confrontation (M).

### 7.3 Jail (`goToJail` 0x56b5d0, `crimePrisonTime` 0x56a620; H unless noted)
- Days = bounty / `iDaysinPrisonMod` (whole part), at least 1. The bounty is set to 0 and the arrest ends at once; the
  sentence itself runs from the player's simulation once the menus are closed.
- Then: move to the prison marker's destination; other active actors get health, magicka (not if Stunted) and fatigue
  back; a loading bar under `sInPrisonTitle`; days x 24 passes of the hourly clock and of the player's sleeping recovery
  (`r52_rest.md`); then confiscation as above.
- **One skill per day**, picked uniformly from the 27: Security or Sneak gains 1 point, any other loses 1. A gain in a
  major or minor skill counts toward the level and its attribute bonus as a skill increase does; a loss does not undo
  progress (M: read from the branch, the counters are unnamed).
- A message lists the days (`sNotifyMessage42` for one, `43` for more) and each changed skill (`sNotifyMessage39` up,
  `44` down).
- For the Preview: `73_wg_scripts.js` treats `PayFine` as clearing the bounty; in the game the script's
  `SetPCCrimeLevel 0` does that (the difference shows only in a mod that calls `PayFine` alone).
