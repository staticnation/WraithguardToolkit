# r52: the unread magic effects, the jump and Slow Fall (2026-12-21)

Read in `/MW/Morrowind.Original.exe` (Ghidra, read only). Ids and the handler table are in r45_magic.md.
Confidence: H read in the code, M one step inferred.

"Once" effects go through `spellEffectEvent` 0x518460: one rolled magnitude, scaled by (1 - resisted %), added or
subtracted by `game_attributeSpellEffect` 0x519110 at the start and undone at expiry. Whole-number fields take the
result truncated toward zero.

## Light and Night Eye
Already settled by r46_todo.md 6. **H** The one open point there: the field it writes (3 / magnitude, 0.1 at 0) is
the point light's **linear attenuation** (`setLightEffectFalloff` 0x562490).

## Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)
- **H** The Humanoid ones end at once on a creature; the Creature ones end at once on anything else.
- **H** Calm: Fight **minus** magnitude. While the effect runs, an actor in combat is made to stop it (every frame).
- **H** Frenzy: Fight **plus** magnitude. Demoralize: Flee **plus** magnitude. Rally: Flee **minus** magnitude.
- **H** All resisted by Resist Magicka; all undone at expiry. None starts or stops anything else itself.

## Turn Undead (0x4631c0)
- **H** Ends at once on anything but a creature, and on a creature whose record type is not Undead (type 2). Else
  Flee plus magnitude, Resist Magicka, undone at expiry.

## Soultrap (0x463270, `fillSoulGemForActor` 0x49ac30)
- **H** On the first frame: with no caster, nothing; a caster with no soul gem ends it silently; a target that is not
  a creature, or has no soul value, ends it (the player caster reads sMagicInvalidTarget). Never resisted.
- **H** While it runs: once the creature is dead or dying, the caster's gems are searched and the effect ends
  (filled or not).
- **H** Which gem: only the six built-in soul gem records; an empty instance; capacity = trunc(fSoulGemMult) x the
  gem's value must be at least the creature's soul; of those, the **smallest** capacity. On success: the soul is
  written on that one gem, the hit effect and Conjuration hit sound play, sSoultrapSuccess is shown.

## Corprus (0x464490)
- **H** Resisted by Resist Corprus. It keeps an hour count on the spell instance: game hours pass into it (1 per frame
  in the sleep/wait menu). At 24 it resets and **worsens**: every other effect of the same spell that applies once
  (flag 0x1000: Drain, Fortify and the like) is applied again with its rolled magnitude, adding up; the player reads
  sMagicCorprusWorsens. No other roll or cap.
- **H** When Corprus is removed (Cure Corprus), those same effects are reversed by their accumulated total.

## Vampirism (0x464280)
- **H** Resisted by Resist Common Disease. A living target only: the actor's vampire flag is set (`setVampire` is one
  byte), and the head body part is swapped to the race and sex's `B_V_..._head_01`; removal clears the flag and puts
  the old head number back. The player's portrait is redrawn. No stats are changed by this effect (the vampire
  attribute and skill bonuses are other effects of the disease's spells).

## Sun Damage (0x464bb0, `calcSunDamageScalar` 0x440630)
- **H** Health lost per second = magnitude x scale, not resisted. Scale is 0 in an interior that does not behave like
  an exterior (and with the sky off).
- **H** scale = max(glare x day, fMagicSunBlockedMult x day), held to 0..1. `day` is 1 between sunrise end and sunset,
  ramps 0 to 1 over sunrise and 1 to 0 over sunset, 0 at night. `glare` is the weather's Glare View, blended to the
  next weather by transition / its Clouds Maximum Percent (the next weather's value past that).

## Remove Curse (0x461d40, `clearSpellByCastType` 0x4556c0)
- **H** Each active spell on the target whose type is Curse is removed, and taken off its spell list, when
  rand() % 100 <= magnitude (so magnitude + 1 in 100). Not resisted. It rolls on every frame the effect runs.

## The jump's cost and skill use (`jumpActor` 0x541ca0)
- **H** Fatigue lost = fFatigueJumpBase + fFatigueJumpMult x (encumbrance / capacity) (`fatigueUseJump` 0x527a60).
- **H** Acrobatics is exercised with its first use value (jump) once the player is airborne from a jump
  (`resolveCollisions` 0x5259ad), and with its second (fall) on a landing that fell farther than
  fFallDamageDistanceMin (`jumpingFalling` 0x5295d0). No Athletics use for a jump.

## Slow Fall (0x45f840, `updateConstantVelocity` 0x55e7a0)
- **H** Every frame of a fall (vertical speed below 0): speed = (speed + gravity x dt) x k, k = 1 - magnitude / 200,
  and the physics step then adds no gravity of its own that frame. While the actor is in the air (falling flag) the
  horizontal speed is also x k. The fall height is reset every frame, so **no fall damage at any magnitude**.
- **H** So it is a top fall speed, not weaker gravity: it settles at gravity x dt x k / (1 - k), which depends on the
  frame time (at 60 fps: magnitude 10 about 199 units/s, 100 about 10).
- **H** (arithmetic; **M** for how it looks) At 200 the scaled speed is 0 and the actor creeps down at one frame's
  gravity. **Above 200** k is negative: a falling speed turns into an upward one, which plain gravity then brakes, and
  it flips again on the way down: the actor bobs.

## What to change in the app, ranked
1. Slow Fall: scale the whole fall speed by 1 - magnitude/200 each frame instead of scaling gravity, and no fall
   damage while it runs.
2. Jump: take the fatigue cost and count the Acrobatics uses.
3. Calm, Frenzy, Demoralize, Rally, Turn Undead: the Fight and Flee arithmetic above, with the kind tests.
4. Sun Damage for a vampire in the Preview's daylight.
5. Remove Curse's chance is right as magnitude (now magnitude + 1 in 100).
