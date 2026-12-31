//! The Editor's verifier: checks over what the patch carries, as the patch leaves it
//! (`wraithguard/patch/verify.py`, port step 4.1, slice 5e). Cases:
//! `tests/fixtures/verify_cases.json`, run here (`tests/cases.rs`).
//!
//! OpenMW-CS's verifier is the reference for what is worth checking; the checks are the
//! toolkit's own, over its records. Each record the patch carries is taken as the patch
//! would write it and checked: ids named that nothing defines, leveled lists, scripts
//! that do not compile, responses that lost their place, journals, path grids (and an
//! exterior's points under the land), the per-type checks, an item's enchantment against
//! what it can carry, and the globals the game creates when no plugin does. Each finding is `{level, check,
//! tag, id, path, message}`, `level` `error` (the game trips on it), `warning` or `info` (a note: neither program objects).

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use serde_json::{json, Value};

use crate::edit::{value_at, EditError, Editor};
use crate::key::{record_key, tag_of};
use crate::pyval::{self, g, str_of};
use crate::session::{truthy, Found};

/// Records an inventory or a leveled item list may name.
pub const ITEM_TAGS: [&str; 13] = ["ALCH", "APPA", "ARMO", "BOOK", "CLOT", "INGR", "LIGH", "LOCK", "MISC", "PROB", "REPA", "WEAP", "LEVI"];
/// Records a leveled creature list may name.
pub const ACTOR_TAGS: [&str; 3] = ["CREA", "NPC_", "LEVC"];

/// The effects a constant effect enchantment cannot hold (the Construction Set removes them on load).
const NOT_CONSTANT: [&str; 21] = [
    "Lock", "Open", "Charm", "CalmHumanoid", "CalmCreature", "FrenzyHumanoid", "FrenzyCreature", "DemoralizeHumanoid",
    "DemoralizeCreature", "RallyHumanoid", "RallyCreature", "SoulTrap", "AbsorbAttribute", "AbsorbHealth", "AbsorbMagicka",
    "AbsorbFatigue", "AbsorbSkill", "TurnUndead", "CommandCreature", "CommandHumanoid", "ExtraSpell",
];

/// What the Construction Set's table holds for a magic effect (read from it, 2026-11-30, `cs-ghidra/archive/r2_load_prefs.md`
/// and `cs-ghidra/archive/r3.md` 2): bit 0x8 "no magnitude", 0x4 "no duration", 0x40, 0x80 and 0x100 "can be cast on self, by touch,
/// at a target", 0x2000 "magnitudes capped at 100" (a spell's). The same bits are in a plugin's MGEF flags
/// (`NO_MAGNITUDE`, `NO_DURATION`, `CAN_CAST_SELF`, `CAN_CAST_TOUCH`, `CAN_CAST_TARGET`, `UNKNOWN_CHAMELEON`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EffectBits {
    pub no_magnitude: bool,
    pub no_duration: bool,
    pub cast_self: bool,
    pub cast_touch: bool,
    pub cast_target: bool,
    pub capped: bool,
}

/// What a magic effect's bits are, by its name, from the load order's MGEF records (`None`: none has it).
pub type EffectLookup<'a> = &'a dyn Fn(&str) -> Option<EffectBits>;

/// The effects the Construction Set's table gives no magnitude (ids 0, 2, 39, 45, 46, 58, 60-63, 69-73, 102-116,
/// 120-134, 136-142), for when the load order has no MGEF record to read the flag from.
const NO_MAGNITUDE: [&str; 52] = [
    "WaterBreathing", "WaterWalking", "Invisibility", "Paralyze", "Silence", "SoulTrap", "Mark", "Recall", "DivineIntervention",
    "AlmsiviIntervention", "CureCommonDisease", "CureBlightDisease", "CureCorprus", "CurePoison", "CureParalyzation", "SummonScamp",
    "SummonClannfear", "SummonDaedroth", "SummonDremora", "SummonGhost", "SummonSkeleton", "SummonLeastBonewalker",
    "SummonGreaterBonewalker", "SummonBonelord", "SummonTwilight", "SummonHunger", "SummonGoldenSaint", "SummonFlameAtronach",
    "SummonFrostAtronach", "SummonStormAtronach", "BoundDagger", "BoundLongsword", "BoundMace", "BoundBattleAxe", "BoundSpear",
    "BoundLongbow", "ExtraSpell", "BoundCuirass", "BoundHelm", "BoundBoots", "BoundShield", "BoundGloves", "Corprus", "Vampirism",
    "SummonCenturionSphere", "StuntedMagicka", "SummonFabricant", "SummonWolf", "SummonBear", "SummonBoneWolf", "Summon04", "Summon05",
];

/// The effects the table gives no duration (ids 12, 13, 57, 60-63, 69-73, 133), likewise.
const NO_DURATION: [&str; 13] = [
    "Lock", "Open", "Dispel", "Mark", "Recall", "DivineIntervention", "AlmsiviIntervention", "CureCommonDisease", "CureBlightDisease",
    "CureCorprus", "CurePoison", "CureParalyzation", "Vampirism",
];

/// An effect's number (0-142) by the name a record has it by (`sEffect` + the name, as the game's settings), or
/// `None` for a name the game does not have.
fn effect_id(name: &str) -> Option<i32> {
    let name = name.replace(' ', "");
    let is = |id: &&[u8]| id.strip_prefix(b"sEffect").is_some_and(|n| n.eq_ignore_ascii_case(name.as_bytes()));
    crate::mwscript::data::EFFECT_IDS.iter().position(is).and_then(|i| i32::try_from(i).ok())
}

/// An effect's bits. The Construction Set takes them from its own table in memory (0x673a60), not from the file's
/// MGEF record, whose flags are only spellmaking, enchanting and the dark light (`cs-ghidra/records_and_files.md`
/// 10.1, `ordercore::effects`): so the table by the effect's number answers (0x8 no magnitude, 0x4 no duration,
/// 0x40, 0x80 and 0x100 cast on Self, Touch and Target, 0x2000 capped at 100). Only a name the game has no number for
/// goes to the load order's MGEF record (`lookup`), else the lists above and `NOT_CONSTANT`, castable by touch and at
/// a target, and capped only as Chameleon.
fn effect_bits(name: &str, lookup: Option<EffectLookup>) -> EffectBits {
    if let Some(f) = effect_id(name).map(ordercore::effects::flags).filter(|f| *f != 0) {
        return EffectBits {
            no_magnitude: f & 0x8 != 0,
            no_duration: f & 0x4 != 0,
            cast_self: f & 0x40 != 0,
            cast_touch: f & 0x80 != 0,
            cast_target: f & 0x100 != 0,
            capped: f & 0x2000 != 0,
        };
    }
    lookup.and_then(|f| f(name)).unwrap_or(EffectBits {
        no_magnitude: NO_MAGNITUDE.contains(&name),
        no_duration: NO_DURATION.contains(&name),
        cast_self: !NOT_CONSTANT.contains(&name),
        cast_touch: true,
        cast_target: true,
        capped: name == "Chameleon",
    })
}

/// A spell effect's range in words, for a message (`OnSelf`, `OnTouch`, `OnTarget`; empty is Self).
fn range_name(range: &str) -> &'static str {
    match range {
        "OnTouch" => "Touch",
        "OnTarget" => "Target",
        _ => "Self",
    }
}

/// The same as a phrase for what an effect can be cast: `on Self`, `by Touch`, `at a Target`.
fn range_phrase(range: &str) -> &'static str {
    match range {
        "OnTouch" => "by Touch",
        "OnTarget" => "at a Target",
        _ => "on Self",
    }
}

/// `a Spell` or `an Ability`: a spell type with its article, lower case.
fn a_an(spell_type: &str) -> String {
    let t = spell_type.to_lowercase();
    if t.starts_with(['a', 'e', 'i', 'o', 'u']) { format!("an {t}") } else { format!("a {t}") }
}

/// Whether an item of `tag` may carry an enchantment cast `cast` (the Construction Set's rule; it clears
/// the item's enchantment otherwise): armor and clothing only when used or constant; a book only once,
/// and only a scroll; a weapon never once, and an arrow, a bolt or a thrown weapon only on strike.
pub fn cast_fits(tag: &str, item: &Value, cast: &str) -> Result<(), &'static str> {
    let data = item.get("data");
    let kind = |k: &str| data.and_then(|d| d.get(k)).map(str_of).unwrap_or_default();
    match tag {
        "ARMO" | "CLOT" if !matches!(cast, "CastWhenUsed" | "ConstantEffect") => Err("armor and clothing take an enchantment cast when used or a constant effect"),
        "BOOK" if cast != "CastOnce" => Err("a book takes only a cast-once enchantment"),
        "BOOK" if kind("book_type") != "Scroll" => Err("only a scroll takes an enchantment"),
        "WEAP" if cast == "CastOnce" => Err("a weapon does not take a cast-once enchantment"),
        "WEAP" if matches!(kind("weapon_type").as_str(), "MarksmanThrown" | "Arrow" | "Bolt") && cast != "CastOnStrike" => {
            Err("an arrow, a bolt or a thrown weapon takes only a cast-on-strike enchantment")
        }
        _ => Ok(()),
    }
}

/// A Skin body part's slot for the Construction Set's one default per race, sex, vampire and part (Head
/// and Hair, a deleted part and first-person ".1st" parts are not counted).
pub fn skin_slot(key: &str, record: &Value) -> Option<(String, bool, bool, String)> {
    let data = record.get("data")?;
    let part = text(data.get("part"));
    if text(data.get("bodypart_type")) != "Skin" || matches!(part.as_str(), "Head" | "Hair") || key.to_lowercase().contains(".1st") {
        return None;
    }
    if text(record.get("flags")).contains("DELETED") {
        return None;
    }
    let race = text(record.get("race")).trim().to_lowercase();
    if race.is_empty() {
        return None;
    }
    let female = text(data.get("flags")).to_lowercase().contains("female");
    Some((race, female, data.get("vampire").is_some_and(truthy), part))
}

/// Records that can be placed in a cell.
pub fn object_tags() -> Vec<&'static str> {
    let mut v: Vec<&str> = ITEM_TAGS.to_vec();
    v.extend(["ACTI", "CONT", "DOOR", "STAT", "BODY", "CREA", "NPC_", "LEVC"]);
    v
}

/// The types that share the Construction Set's and the game's one id table (CS 0x503e70, game 0x4bd670;
/// cs-ghidra/archive/r112_dialogue_leftovers.md 8): every object, and enchantments and spells. Only for the Matching IDs
/// warning; what can be placed is `object_tags`.
pub fn matching_tags() -> Vec<&'static str> {
    let mut v = object_tags();
    v.extend(["ENCH", "SPEL"]);
    v
}

/// Globals Morrowind.exe creates at startup when no plugin defines them, with the value it gives each
/// (`FUN_0040e920`, `cs-ghidra/archive/r18.md` 2): name, type, default. The Construction Set checks none of them.
/// `PCRace` is not one (nothing creates or requires it). The game makes four more (Year 427, TimeScale 30.0,
/// CharGenState 0, MonthsToRespawn 1) that Verify has never named.
pub const REQUIRED_GLOBALS: [(&str, &str, &str); 4] = [("Day", "short", "17"), ("DaysPassed", "short", "1"), ("GameHour", "float", "12.0"), ("Month", "short", "7")];

/// What a dialogue filter's `id` names, by its type.
pub(crate) fn filter_tags(kind: &str) -> Option<Vec<&'static str>> {
    Some(match kind {
        "Global" => vec!["GLOB"],
        "Journal" => vec!["DIAL"],
        "Item" => ITEM_TAGS.to_vec(),
        "Dead" | "NotId" => vec!["NPC_", "CREA"],
        "NotFaction" => vec!["FACT"],
        "NotClass" => vec!["CLAS"],
        "NotRace" => vec!["RACE"],
        _ => return None,
    })
}

/// Per record type: `(where, tags)` - `where` a dotted path (`*` every entry of a list,
/// a number one place in an entry), `tags` what it may name.
fn reference_fields(record_type: &str) -> Vec<(&'static str, Vec<&'static str>)> {
    let actors_objects = || {
        let mut v = ACTOR_TAGS.to_vec();
        v.extend(object_tags());
        v
    };
    let items = || ITEM_TAGS.to_vec();
    let biped = || vec![("biped_objects.*.male_bodypart", vec!["BODY"]), ("biped_objects.*.female_bodypart", vec!["BODY"])];
    match record_type {
        "Npc" => vec![
            ("ai_packages.*.target", actors_objects()),
            ("race", vec!["RACE"]),
            ("class", vec!["CLAS"]),
            ("faction", vec!["FACT"]),
            ("head", vec!["BODY"]),
            ("hair", vec!["BODY"]),
            ("spells.*", vec!["SPEL"]),
            ("inventory.*.1", items()),
        ],
        "Creature" => vec![("ai_packages.*.target", actors_objects()), ("spells.*", vec!["SPEL"]), ("inventory.*.1", items())],
        "Container" => vec![("inventory.*.1", items())],
        "LeveledItem" => vec![("items.*.0", items())],
        "LeveledCreature" => vec![("creatures.*.0", ACTOR_TAGS.to_vec())],
        "Door" => vec![("open_sound", vec!["SOUN"]), ("close_sound", vec!["SOUN"])],
        "Light" => vec![("sound", vec!["SOUN"])],
        "Race" | "Birthsign" => vec![("spells.*", vec!["SPEL"])],
        "Region" => vec![("sleep_creature", vec!["LEVC"]), ("sounds.*.0", vec!["SOUN"])],
        "Faction" => vec![("reactions.*.faction", vec!["FACT"])],
        "MagicEffect" => vec![
            ("cast_sound", vec!["SOUN"]),
            ("bolt_sound", vec!["SOUN"]),
            ("hit_sound", vec!["SOUN"]),
            ("area_sound", vec!["SOUN"]),
            ("cast_visual", vec!["STAT"]),
            ("bolt_visual", vec!["STAT"]),
            ("hit_visual", vec!["STAT"]),
            ("area_visual", vec!["STAT"]),
        ],
        "Bodypart" => vec![("race", vec!["RACE"])],
        "Armor" | "Clothing" => biped(),
        "SoundGen" => vec![("sound", vec!["SOUN"]), ("creature", vec!["CREA"])],
        "DialogueInfo" => vec![
            ("speaker_id", vec!["NPC_", "CREA"]),
            ("speaker_race", vec!["RACE"]),
            ("speaker_class", vec!["CLAS"]),
            ("speaker_faction", vec!["FACT"]),
            ("player_faction", vec!["FACT"]),
        ],
        "Cell" => vec![("region", vec!["REGN"])],
        _ => Vec::new(),
    }
}

/// Every `(path, value)` a reference pattern reaches in a value.
fn reach<'a>(value: &'a Value, parts: &[&str], path: &str, out: &mut Vec<(String, &'a Value)>) {
    let Some((head, rest)) = parts.split_first() else {
        out.push((path.to_string(), value));
        return;
    };
    if *head == "*" {
        if let Value::Array(a) = value {
            for (i, item) in a.iter().enumerate() {
                reach(item, rest, &if path.is_empty() { i.to_string() } else { format!("{path}.{i}") }, out);
            }
        }
    } else if !head.is_empty() && head.chars().all(|c| c.is_ascii_digit()) {
        let n: usize = head.parse().unwrap_or(usize::MAX);
        if let Value::Array(a) = value
            && n < a.len()
        {
            reach(&a[n], rest, &format!("{path}.{head}"), out);
        }
    } else if let Some(v) = value.as_object().and_then(|m| m.get(*head)) {
        reach(v, rest, &if path.is_empty() { head.to_string() } else { format!("{path}.{head}") }, out);
    }
}

/// The ids a record names: `(path, id, tags it may be)`, empty ones left out.
pub fn references(record_type: &str, record: &Value) -> Vec<(String, String, Vec<&'static str>)> {
    let mut out = Vec::new();
    let mut fields = vec![("script", vec!["SCPT"]), ("enchanting", vec!["ENCH"])];
    fields.extend(reference_fields(record_type));
    for (place, tags) in fields {
        let mut hits = Vec::new();
        reach(record, &place.split('.').collect::<Vec<_>>(), "", &mut hits);
        for (path, v) in hits {
            if let Some(s) = v.as_str().filter(|s| !s.trim().is_empty()) {
                out.push((path, s.trim().to_string(), tags.clone()));
            }
        }
    }
    if record_type == "DialogueInfo" {
        for (i, f) in record.get("filters").and_then(Value::as_array).into_iter().flatten().enumerate() {
            let kind = f.get("filter_type").map(str_of).unwrap_or_else(|| "None".into());
            let name = text(f.get("id"));
            let name = name.trim();
            if let Some(tags) = filter_tags(&kind)
                && !name.is_empty()
            {
                out.push((format!("filters.{i}.id"), name.to_string(), tags));
            }
        }
    }
    for place in ["travel_destinations.*.cell", "ai_packages.*.cell"] {
        let mut hits = Vec::new();
        reach(record, &place.split('.').collect::<Vec<_>>(), "", &mut hits);
        for (path, v) in hits {
            if let Some(s) = v.as_str().filter(|s| !s.trim().is_empty()) {
                out.push((path, s.trim().to_string(), vec!["CELL"]));
            }
        }
    }
    out
}

/// Python's `str(v or "")`.
fn text(v: Option<&Value>) -> String {
    match v {
        Some(v) if truthy(v) => str_of(v),
        _ => String::new(),
    }
}

/// One finding.
/// A border of a cell's land the patch opens: the neighbour, this cell's vertices that stand
/// apart from it (`row * 65 + column`, with the neighbour's height there), and the widest gap.
struct BorderGap {
    other: String,
    at: Vec<(usize, f64)>,
    worst: f64,
}

fn finding(level: &str, check: &str, tag: &str, key: &str, path: &str, message: String) -> Value {
    json!({"level": level, "check": check, "tag": tag, "id": key, "path": path, "message": message})
}

/// A record's fields naming records nothing defines.
pub fn missing_ids(tag: &str, key: &str, record_type: &str, record: &Value, exists: &dyn Fn(&[&str], &str) -> bool) -> Vec<Value> {
    references(record_type, record)
        .into_iter()
        .filter(|(_, name, tags)| !exists(tags, name))
        .map(|(path, name, tags)| {
            // A response's condition on a missing name is dropped by the game as the response loads (0x4af490, 0x4aed30;
            // cs-ghidra/archive/r112_dialogue_leftovers.md 5): the response is then open to anyone the rest fits.
            let what = if record_type == "DialogueInfo" && (path.starts_with("speaker_") || path == "player_faction" || path.starts_with("filters.")) {
                "; the game drops this condition as the response loads, so anyone the rest of it fits can say it"
            } else {
                ""
            };
            finding("error", "Missing ID", tag, key, &path, format!("{path} names {name}, which no plugin defines ({}){what}", tags.join("/")))
        })
        .collect()
}

/// A leveled list's entries with no id, or no entries at all.
pub fn leveled(tag: &str, key: &str, record_type: &str, record: &Value) -> Vec<Value> {
    let field = match record_type {
        "LeveledItem" => "items",
        "LeveledCreature" => "creatures",
        _ => return Vec::new(),
    };
    let entries = record.get(field).filter(|e| truthy(e)).and_then(Value::as_array).cloned().unwrap_or_default();
    let mut out = Vec::new();
    if entries.is_empty() {
        out.push(finding("warning", "Leveled list", tag, key, field, "the list is empty".into()));
    }
    for (i, entry) in entries.iter().enumerate() {
        let name = entry.as_array().and_then(|e| e.first()).and_then(Value::as_str);
        if name.is_none_or(|n| n.trim().is_empty()) {
            out.push(finding(
                "warning",
                "Leveled list",
                tag,
                key,
                &format!("{field}.{i}"),
                "an entry with no id: the Construction Set and the game both log \"Unable to locate\" for it and drop the entry, then load the list".into(),
            ));
        }
    }
    out
}

/// A loaded reference whose scale is outside what both programs keep: Morrowind.exe and the
/// Construction Set clamp a scale to 0.5-2.0 when they set it (XSCL on load too), without a
/// word (`cs-ghidra/archive/r13.md` section 5), so the reference is not drawn at the scale the plugin
/// holds. `scale` is the value held; `None` for no warning.
pub fn scale_outside(cell: &str, at: &str, scale: Option<f64>) -> Option<Value> {
    let v = scale.filter(|v| v.is_finite())?;
    if (0.5..=2.0).contains(&v) {
        return None;
    }
    Some(finding(
        "warning",
        "Reference",
        "CELL",
        cell,
        at,
        format!("has a scale of {v}, outside 0.5 to 2.0: the game and the Construction Set clamp it to {} on load", v.clamp(0.5, 2.0)),
    ))
}

/// A plugin's reference that carries `ZNAM`: a save's disabled flag, not something the Construction Set sets
/// (`cs-ghidra/archive/r41_cs.md` 2, corrected; confirmed by `cs-ghidra/archive/r68_cs_editor.md`: 0x547bb0's three
/// callers are none of them in a dialog, only the loader's ZNAM case 0x5369f0 sets it; the tes3 library reads it from
/// plugins only so the cell is not refused).
/// Morrowind.exe starts the reference disabled; OpenMW's reader does not know the subrecord and stops reading the
/// cell's references there. The patch writes it back as it is, so it is said here. `None` when it has none.
pub fn save_flag(cell: &str, at: &str, reference: &Value) -> Option<Value> {
    if !reference.get("disabled").is_some_and(truthy) {
        return None;
    }
    Some(finding(
        "warning",
        "Reference",
        "CELL",
        cell,
        at,
        "has ZNAM, a save's disabled flag the Construction Set cannot set: Morrowind.exe starts it disabled, and OpenMW stops reading this cell's references here".into(),
    ))
}

/// A LAND record that does not hold heights, where an earlier plugin's does: the game reads
/// a square's heights, normals and colors from the last record alone and only where that
/// record's own flags say it has them, so the square gets none (flat at -2048) though the
/// load order had them (`cs-ghidra/archive/r13.md` section 2). The Construction Set overlays per
/// layer and keeps the earlier heights, so the two programs differ here.
pub fn land_loses_heights(key: &str, record: &Value, earlier_has_heights: bool) -> Option<Value> {
    if !earlier_has_heights || has_flag(record, "landscape_flags", "USES_VERTEX_HEIGHTS_AND_NORMALS") {
        return None;
    }
    Some(finding(
        "warning",
        "Landscape",
        "LAND",
        key,
        "landscape_flags",
        "has no height data, where an earlier plugin's record has: Morrowind.exe reads a cell's heights from the last record alone, so the cell has none in the game (the Construction Set keeps the earlier heights)".to_string(),
    ))
}

/// Whether a LAND record's VNML (`vertex_normals`) holds nothing: absent, or every byte zero.
/// A block that cannot be decoded counts as holding something (no warning on a guess).
fn normals_blank(record: &Value) -> bool {
    let Some(data) = record.get("vertex_normals").and_then(|v| v.get("data")).filter(|d| !d.is_null()) else { return true };
    match data {
        Value::Array(rows) => rows.iter().flat_map(|r| match r {
            Value::Array(xs) => xs.iter().map(num).collect::<Vec<f64>>(),
            v => vec![num(v)],
        }).all(|v| v == 0.0),
        v => crate::mwscript::listing::decode_field(v).map(|raw| raw.iter().all(|b| *b == 0)).unwrap_or(false),
    }
}

/// A LAND record with heights and no normals (VNML): the game logs "Land for cell (x, y) in
/// file '...' does not contain Normal data." and lights the ground with straight-up normals,
/// whatever the slope; nothing derives them (`cs-ghidra/archive/r23.md` section 6). The preview shades
/// such a cell the same way.
pub fn land_without_normals(key: &str, record: &Value) -> Option<Value> {
    if !has_flag(record, "landscape_flags", "USES_VERTEX_HEIGHTS_AND_NORMALS") || !normals_blank(record) {
        return None;
    }
    Some(finding(
        "warning",
        "Landscape",
        "LAND",
        key,
        "vertex_normals",
        format!("has heights but no normals (VNML): Morrowind.exe logs \"Land for cell {key} in file '<this plugin>' does not contain Normal data.\" and lights the ground with straight-up normals, whatever the slope"),
    ))
}

/// A LAND record with a vertex above 32767 units: the Construction Set builds such land, but the unpatched game's land
/// building squeezes heights into 16 bits, so it comes out wrong in the game (the Morrowind Code Patch's fix 189;
/// cs-ghidra/archive/r32.md). The highest vertex is named.
pub fn land_too_high(key: &str, record: &Value) -> Option<Value> {
    let heights = land_heights(record)?;
    let top = heights.iter().flatten().copied().fold(f64::MIN, f64::max);
    (top > 32767.0).then(|| {
        finding(
            "warning",
            "Landscape",
            "LAND",
            key,
            "vertex_heights",
            format!("has land {top} units high: above 32767 the game draws it wrong (its land building keeps 16 bits) unless the player has the Morrowind Code Patch; the Construction Set shows it fine"),
        )
    })
}

/// An exterior cell whose flags are 0x100 or more: the game logs "File '%s' contains corrupt
/// data for cell" and reads the cell as an interior (`cs-ghidra/archive/r23.md` section 5). The flags
/// as the JSON gives them: names, a hex token for bits with no name, or a number.
pub fn cell_flags_corrupt(key: &str, record: &Value) -> Option<Value> {
    let flags = value_at(record, "data.flags")?;
    let mut bits: u64 = 0;
    match flags {
        Value::Number(n) => bits = n.as_u64().unwrap_or(0),
        Value::String(t) => {
            for token in t.split('|').map(|s| s.trim().to_uppercase()) {
                bits |= match token.as_str() {
                    "IS_INTERIOR" => 0x1,
                    "HAS_WATER" => 0x2,
                    "RESTING_IS_ILLEGAL" => 0x4,
                    "BEHAVES_LIKE_EXTERIOR" => 0x80,
                    other => other.strip_prefix("0X").and_then(|h| u64::from_str_radix(h, 16).ok()).or_else(|| other.parse().ok()).unwrap_or(0),
                };
            }
        }
        _ => return None,
    }
    if bits < 0x100 || bits & 1 == 1 {
        return None;
    }
    Some(finding(
        "warning",
        "Cell",
        "CELL",
        key,
        "data.flags",
        format!("has cell flags of 0x{bits:X}, 0x100 or more: Morrowind.exe logs \"File '<this plugin>' contains corrupt data for cell\" and reads the cell as an interior, not as the exterior square it is"),
    ))
}

fn num(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}

/// What the Construction Set's file format cannot hold: a point's link count is one byte (the CS keeps the low
/// 8 bits, so past 255 its PGRC list no longer matches the counts: a corrupt file) and the point count is 16
/// bits. `severity` is "error" for a patch's own grid (the CS would write it) and "warning" for a loaded one.
/// Links are one way each, `[from, to]`, as the record's PGRC lists them.
pub fn path_grid_limits(tag: &str, key: &str, points: &[Value], edges: &[Value], severity: &str) -> Vec<Value> {
    let mut out = Vec::new();
    if points.len() > 65535 {
        out.push(finding(severity, "Path grid", tag, key, "points", format!("{} points: the Construction Set stores the point count in 16 bits (65535)", points.len())));
    }
    let mut count: HashMap<i64, usize> = HashMap::new();
    for e in edges {
        if let Some(a) = e.get(0).and_then(Value::as_i64) {
            *count.entry(a).or_default() += 1;
        }
    }
    let mut over: Vec<(i64, usize)> = count.into_iter().filter(|(_, n)| *n > 255).collect();
    over.sort();
    for (i, n) in over {
        out.push(finding(severity, "Path grid", tag, key, &format!("points.{i}"), format!("point {i} has {n} links: the Construction Set stores a point's link count in one byte (255), so it would write a corrupt file")));
    }
    out
}

/// A path grid's points on top of each other (exactly equal positions: the Construction Set compares the
/// three coordinates with no tolerance), points no link reaches, links to points it does not have. The
/// Construction Set's Fix invalid points removes the first two kinds.
pub fn path_grid(tag: &str, key: &str, points: &[Value], edges: &[Value]) -> Vec<Value> {
    let mut out = path_grid_limits(tag, key, points, edges, "error");
    // The Construction Set's own notes on a grid ("PathGrid now EMPTY!!", "PathGrid contains %i points!!").
    if points.is_empty() {
        out.push(finding("warning", "Path grid", tag, key, "points", "the path grid is empty".into()));
    } else if points.len() > 2000 {
        out.push(finding("warning", "Path grid", tag, key, "points", format!("{} points: the Construction Set warns past 2000", points.len())));
    }
    let mut seen: Vec<([u64; 3], usize)> = Vec::new();
    for (i, p) in points.iter().enumerate() {
        let c: Vec<f64> = p.as_array().into_iter().flatten().take(3).map(num).collect();
        let at = [c.first().copied().unwrap_or(0.0), c.get(1).copied().unwrap_or(0.0), c.get(2).copied().unwrap_or(0.0)];
        let bits = at.map(|x| (if x == 0.0 { 0.0 } else { x }).to_bits());
        if let Some((_, j)) = seen.iter().find(|(b, _)| *b == bits) {
            out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is at exactly the same position as point {j} ({}, {}, {}): the Construction Set's Fix invalid points removes the duplicate (only positions exactly equal in x, y and z count)", g(at[0]), g(at[1]), g(at[2]))));
        } else {
            seen.push((bits, i));
        }
    }
    let mut linked: HashSet<i64> = HashSet::new();
    for e in edges {
        let a = e.get(0).and_then(Value::as_i64).unwrap_or(-1);
        let b = e.get(1).and_then(Value::as_i64).unwrap_or(-1);
        let n = points.len() as i64;
        if !((0..n).contains(&a) && (0..n).contains(&b)) {
            out.push(finding("error", "Path grid", tag, key, "edges", format!("a link {a}-{b} to a missing point")));
            continue;
        }
        linked.insert(a);
        linked.insert(b);
    }
    if points.len() > 1 {
        for i in 0..points.len() {
            if !linked.contains(&(i as i64)) {
                out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is unlinked: the Construction Set's Fix invalid points removes it")));
            }
        }
    }
    out
}

/// Responses the patch touches that have lost their place in their topic (`topic` as
/// `Editor::topic` gives it).
pub fn dialogue_chain(topic: &Value, touched: &HashSet<String>) -> Vec<Value> {
    let tid = str_of(&topic["id"]);
    topic["responses"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|r| touched.contains(&r["id"].as_str().unwrap_or("").to_lowercase()) && truthy(&r["orphan"]))
        .map(|r| {
            // Only `prev_id` (PNAM) places a response. Read for the first time, an unknown one goes last;
            // changed to an unknown one by a later plugin, the game moves it to the top.
            let goes = if truthy(&r["orphanTop"]) { "the game moves it to the top of the topic" } else { "the game reads it last" };
            finding("error", "Dialogue", "INFO", r["id"].as_str().unwrap_or(""), "prev_id", format!("its place in {tid} names a response the topic does not have: {goes}"))
        })
        .collect()
}

/// A journal's stages: one quest name, one entry per index, every one with text. The game
/// loads duplicates without complaint and uses the first in the topic's order (which `topic`
/// gives, the chain of the loader), so those are warnings naming the one that wins.
pub fn journal(topic: &Value) -> Vec<Value> {
    let tid = str_of(&topic["id"]);
    let entries: Vec<&Value> = topic["responses"].as_array().into_iter().flatten().collect();
    let mut out = Vec::new();
    let named: Vec<&&Value> = entries.iter().filter(|r| r["quest"] == "Name").collect();
    if let [first, _, ..] = named.as_slice() {
        let win = first["id"].as_str().unwrap_or("");
        out.push(finding("warning", "Journal", "DIAL", &tid, "quest", format!("more than one quest name: the game uses the first in the topic's order ({win}) and ignores the others")));
    }
    let stages: Vec<&&Value> = entries.iter().filter(|r| r["quest"] != "Name").collect();
    if !named.is_empty() && stages.is_empty() {
        out.push(finding("warning", "Journal", "DIAL", &tid, "", "a quest name with no stages".into()));
    }
    let mut seen: HashMap<i64, String> = HashMap::new();
    for r in stages {
        let index = if truthy(&r["disposition"]) { r["disposition"].as_f64().map_or(0, |d| d.trunc() as i64) } else { 0 };
        let rid = r["id"].as_str().unwrap_or("").to_string();
        if let Some(first) = seen.get(&index) {
            out.push(finding("warning", "Journal", "DIAL", &tid, &rid, format!("index {index} twice ({first}, {rid}): the game uses {first}, the other is never shown")));
        }
        seen.entry(index).or_insert(rid.clone());
        if text(r.get("text")).trim().is_empty() {
            out.push(finding("warning", "Journal", "DIAL", &tid, &rid, format!("stage {index} has no text")));
        }
    }
    out
}

/// Whether a flags field (names joined with `|`) has a flag.
pub(crate) fn has_flag(record: &Value, path: &str, name: &str) -> bool {
    let v = value_at(record, path).map(|v| text(Some(v))).unwrap_or_default();
    v.to_uppercase().replace(' ', "").split('|').any(|f| f == name.to_uppercase())
}

/// Whether a path under `sound/` has a `vo` folder (a path segment before the file name, any casing), the
/// ones the game plays as `.mp3`.
fn is_voice_path(path: &str) -> bool {
    let norm = path.replace('\\', "/").to_lowercase();
    let mut parts: Vec<&str> = norm.split('/').collect();
    parts.pop();
    parts.contains(&"vo")
}

/// The VFS paths an asset field may be (a texture's `.dds` too).
fn asset_paths(prefix: &str, path: &str) -> Vec<String> {
    let rel = path.trim().replace('\\', "/").to_lowercase();
    let full = if rel.starts_with(prefix) { rel } else { format!("{prefix}{rel}") };
    let mut out = vec![full.clone()];
    if (prefix == "textures/" || prefix == "icons/") && !full.ends_with(".dds") {
        let stem = full.rsplit_once('.').map_or(full.as_str(), |(s, _)| s);
        out.push(format!("{stem}.dds"));
    }
    // Morrowind.exe rewrites a `.wav` under a `vo` folder (any casing) to `.mp3` and tries that first,
    // then the `.wav` (`cs-ghidra/archive/r19.md` 2); any other sound path is opened as named. It reads loose
    // files only; the check here also counts what an archive supplies.
    if prefix == "sound/" && is_voice_path(&full) && let Some(stem) = full.strip_suffix(".wav") {
        out.insert(0, format!("{stem}.mp3"));
    }
    out
}

/// What is wrong with a sound file the load order has (`path` as a record names it, under
/// `Sound/`): `(level, message)` - it does not decode, it is silent, it is clipped - or
/// `None` when nothing is, or the file is not there.
pub type SoundProblem<'a> = &'a dyn Fn(&str) -> Option<(&'static str, String)>;

/// Python's `==` of two optional values (absent is `None`).
fn same(a: Option<&Value>, b: Option<&Value>) -> bool {
    match (a, b) {
        (None | Some(Value::Null), None | Some(Value::Null)) => true,
        (Some(x), Some(y)) => pyval::eq(x, y),
        _ => false,
    }
}

/// The values listed more than once, as text, sorted.
fn twice(values: &[Value]) -> Vec<String> {
    let set: BTreeSet<String> = values.iter().filter(|x| values.iter().filter(|y| pyval::eq(x, y)).count() > 1).map(str_of).collect();
    set.into_iter().collect()
}

/// OpenMW-CS's per-type checks, on one record as the patch leaves it; files looked for
/// when `file_exists` can tell.
pub fn record_checks(
    tag: &str,
    key: &str,
    record_type: &str,
    record: &Value,
    file_exists: Option<&dyn Fn(&str) -> bool>,
    sound_problem: Option<SoundProblem>,
    effects: Option<EffectLookup>,
) -> Vec<Value> {
    let mut out = Vec::new();
    let check = record_type;
    let txt = |path: &str| value_at(record, path).map(|v| text(Some(v))).unwrap_or_default().trim().to_string();
    let mut add = |level: &str, path: &str, message: String| out.push(finding(level, check, tag, key, path, message));
    let data = record.get("data").filter(|d| d.is_object()).cloned().unwrap_or(json!({}));
    let asset = |add: &mut dyn FnMut(&str, &str, String), path: &str, prefix: &str, needed: bool| {
        let name = txt(path);
        if name.is_empty() {
            if needed {
                add("error", path, "no file is given".into());
            }
            return;
        }
        if let Some(exists) = file_exists
            && !asset_paths(prefix, &name).iter().any(|p| exists(p))
        {
            add("error", path, format!("{name} is in no data folder or archive"));
        }
    };
    let sound_file = |add: &mut dyn FnMut(&str, &str, String), name: &str| {
        if let Some(problem) = sound_problem
            && !name.is_empty()
            && let Some((level, message)) = problem(name)
        {
            add(level, "sound_path", format!("{name} {message}"));
        }
    };
    if ["Class", "Faction", "Race", "Region", "Birthsign", "Spell"].contains(&record_type) && txt("name").is_empty() {
        add("warning", "name", "the name is missing".into());
    }
    // What the Construction Set repairs or refuses when it loads a plugin (read from it,
    // 2026-11-30): a plugin with these loads in the game, but not unchanged in the CS.
    if matches!(record_type, "Npc" | "Creature" | "Container") {
        for (k, entry) in record.get("inventory").and_then(Value::as_array).into_iter().flatten().enumerate() {
            if entry.get(0).and_then(Value::as_i64) == Some(0) {
                let id = entry.get(1).map(|v| text(Some(v))).unwrap_or_default();
                add("warning", &format!("inventory.{k}.0"), format!("{id} has a count of 0: the Construction Set refuses it on load (\"Count of 0 not allowed on items\")"));
            }
        }
    }
    if record_type == "Weapon" && matches!(text(data.get("weapon_type")).as_str(), "MarksmanThrown" | "Arrow" | "Bolt") && !txt("script").is_empty() {
        add("warning", "script", "a script on ammunition (an arrow, a bolt or a thrown weapon): the Construction Set does not allow one (\"Script is not allowed on Ammo\")".into());
    }
    // The Construction Set's NPC and creature dialogs hold an id of 23 characters, and it warns on load
    // past that ("The name for NPC '%s' exceeds 23 characters", which names the id).
    if matches!(record_type, "Npc" | "Creature") {
        let n = txt("id").chars().count();
        if n > 23 {
            add("warning", "id", format!("the id is {n} characters: the Construction Set holds 23 for an NPC or a creature, and warns past it"));
        }
    }
    // The Construction Set's NPC dialog keeps disposition to 0..100 and its AI Data dialog keeps Fight, Flee and Alarm
    // to 0..100 (`cs-ghidra/archive/r21.md` 3); a plugin can hold up to 127 (a signed byte). What the game does with a larger
    // number was not read, so this says only what the dialogs do.
    if matches!(record_type, "Npc" | "Creature") {
        let over = |v: Option<&Value>| v.filter(|v| v.is_number()).map(num).filter(|n| *n > 100.0);
        if record_type == "Npc"
            && let Some(d) = over(data.get("disposition"))
        {
            add("warning", "data.disposition", format!("the disposition is {d}: the Construction Set's NPC dialog keeps it between 0 and 100"));
        }
        for k in ["fight", "flee", "alarm"] {
            if let Some(n) = over(value_at(record, &format!("ai_data.{k}"))) {
                add("warning", &format!("ai_data.{k}"), format!("AI {k} is {n}: the Construction Set's AI Data dialog keeps it between 0 and 100"));
            }
        }
    }
    // What the Construction Set does to an enchantment's or a potion's effects when it loads the plugin: a constant
    // effect enchantment gets each effect's range set to Self, and an effect that cannot be cast on Self is removed
    // ("Enchanting '%s' effect %i has invalid forced Self range."); then, for every enchantment and potion, an effect
    // with no magnitude gets 1 and 1, and one with no duration gets a duration of 1 (silently). A spell's effects get
    // the same, and more (`cs-ghidra/archive/r3.md` 2): an ability, a blight, a disease or a curse has every range set to Self
    // and its area to 0; any other spell has a range the effect does not allow replaced; an effect with the 0x2000 flag
    // has its magnitudes capped at 100. An ingredient is not touched.
    if matches!(record_type, "Enchanting" | "Alchemy" | "Spell") {
        let constant = record_type == "Enchanting" && text(data.get("enchant_type")) == "ConstantEffect";
        let spell_type = if record_type == "Spell" { text(data.get("spell_type")) } else { String::new() };
        let always_self = matches!(spell_type.as_str(), "Ability" | "Blight" | "Disease" | "Curse");
        for (k, e) in record.get("effects").and_then(Value::as_array).into_iter().flatten().enumerate() {
            let effect = text(e.get("magic_effect"));
            if effect.is_empty() {
                continue;
            }
            let bits = effect_bits(&effect, effects);
            if constant {
                if !bits.cast_self {
                    add("warning", &format!("effects.{k}"), format!("{effect} cannot be a constant effect: the Construction Set removes it on load (\"Enchanting '{key}' effect {k} has invalid forced Self range.\")"));
                    continue;
                }
                if !matches!(text(e.get("range")).as_str(), "" | "OnSelf") {
                    add("warning", &format!("effects.{k}.range"), format!("{effect} on a constant effect is not on Self: the Construction Set sets it to Self on load"));
                }
            }
            if bits.no_magnitude {
                let (lo, hi) = (e.get("min_magnitude").and_then(Value::as_i64), e.get("max_magnitude").and_then(Value::as_i64));
                if lo.is_some_and(|v| v != 1) || hi.is_some_and(|v| v != 1) {
                    let at = |v: Option<i64>| v.map_or("?".to_string(), |v| v.to_string());
                    add("warning", &format!("effects.{k}"), format!("{effect} has no magnitude, but this one has {} to {}: the Construction Set sets it to 1 when it loads the plugin", at(lo), at(hi)));
                }
            }
            if bits.no_duration
                && let Some(d) = e.get("duration").and_then(Value::as_i64)
                && d != 1
            {
                add("warning", &format!("effects.{k}"), format!("{effect} has no duration, but this one has {d}: the Construction Set sets it to 1 when it loads the plugin"));
            }
            if record_type == "Spell" {
                let range = text(e.get("range"));
                let area = e.get("area").and_then(Value::as_i64).unwrap_or(0);
                if always_self {
                    if !matches!(range.as_str(), "" | "OnSelf") || area != 0 {
                        add(
                            "warning",
                            &format!("effects.{k}.range"),
                            format!("{effect} is on {} with an area of {area} in {} spell: the Construction Set sets it to Self and the area to 0 when it loads the plugin", range_name(&range), a_an(&spell_type)),
                        );
                    }
                } else {
                    let allowed = match range.as_str() {
                        "OnTouch" => bits.cast_touch,
                        "OnTarget" => bits.cast_target,
                        _ => bits.cast_self,
                    };
                    if !allowed {
                        add(
                            "warning",
                            &format!("effects.{k}.range"),
                            format!("{effect} cannot be cast {}: the Construction Set changes the range when it loads the plugin", range_phrase(&range)),
                        );
                    }
                }
                if bits.capped {
                    let (lo, hi) = (e.get("min_magnitude").and_then(Value::as_i64), e.get("max_magnitude").and_then(Value::as_i64));
                    if lo.is_some_and(|v| v > 100) || hi.is_some_and(|v| v > 100) {
                        let at = |v: Option<i64>| v.map_or("?".to_string(), |v| v.to_string());
                        add("warning", &format!("effects.{k}"), format!("{effect} has a magnitude of {} to {}: the Construction Set caps it at 100 when it loads the plugin", at(lo), at(hi)));
                    }
                }
            }
        }
    }
    if record_type == "Book" {
        let n = txt("text").chars().count();
        if n > 29000 {
            add("warning", "text", format!("the book's text is {n} characters: the Construction Set warns over 29000"));
        }
    }
    if matches!(record_type, "Spell" | "Enchanting" | "Alchemy") {
        for (k, e) in record.get("effects").and_then(Value::as_array).into_iter().flatten().enumerate() {
            let (lo, hi) = (e.get("min_magnitude").and_then(Value::as_i64), e.get("max_magnitude").and_then(Value::as_i64));
            if let (Some(lo), Some(hi)) = (lo, hi)
                && hi < lo
            {
                add("warning", &format!("effects.{k}"), format!("the maximum magnitude {hi} is below the minimum {lo}: the Construction Set and the game load it (the Construction Set's dialog only keeps the two boxes in step while typing, and the game's spell-making menu is what refuses it)"));
            }
        }
    }
    if record_type == "DialogueInfo" {
        let n = txt("text").chars().count();
        if n > 512 {
            add("warning", "text", format!("the response is {n} characters: the game reads all of it, but the Construction Set warns past 512 on load and cuts it to 512 if the response is edited there"));
        }
    }
    match record_type {
        "Class" => {
            if same(data.get("attribute1"), data.get("attribute2")) {
                add("warning", "data.attribute2", format!("the same attribute is listed twice: the Construction Set warns \"Class {key} contains invalid data. Make sure all attributes and skills are unique.\" and the game logs the same; both load the class"));
            }
            let mut skills: Vec<Value> = Vec::new();
            for k in ["major", "minor"] {
                for i in 1..=5 {
                    if let Some(v) = data.get(format!("{k}{i}")) {
                        skills.push(v.clone());
                    }
                }
            }
            for t in twice(&skills) {
                add("warning", "data", format!("{t} is listed twice among the skills: the Construction Set warns \"Class {key} contains invalid data. Make sure all attributes and skills are unique.\" and the game logs the same; both load the class"));
            }
            if has_flag(record, "data.flags", "PLAYABLE") && txt("description").is_empty() {
                add("info", "description", "a playable class has no description: neither the Construction Set nor the game requires one".into());
            }
        }
        "Faction" => {
            let attrs = data.get("favored_attributes").filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_default();
            // Info, not an error: neither the Construction Set nor the game checks a faction's attributes or
            // skills for repeats (only the class has that warning), so it loads; the repeat just wastes a slot.
            if attrs.len() == 2 && pyval::eq(&attrs[0], &attrs[1]) {
                add("info", "data.favored_attributes", "the same attribute is listed twice: neither the Construction Set nor the game checks it".into());
            }
            let skills = data.get("favored_skills").filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_default();
            for t in twice(&skills) {
                add("info", "data.favored_skills", format!("{t} is listed twice: neither the Construction Set nor the game checks it"));
            }
        }
        "Race" => {
            if txt("description").is_empty() {
                add("info", "description", "the description is missing: neither the Construction Set nor the game requires one".into());
            }
            let list = |k: &str| data.get(k).filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_else(|| vec![json!(1), json!(1)]);
            for (sex, i) in [("male", 0), ("female", 1)] {
                let (height, weight) = (list("height"), list("weight"));
                if i < height.len() && num(&height[i]) <= 0.0 {
                    add("warning", "data.height", format!("the {sex} height is not above 0: neither the Construction Set nor the game refuses it, but the game scales the race's NPCs by it, so they would have no size"));
                }
                if i < weight.len() && num(&weight[i]) < 0.0 {
                    add("warning", "data.weight", format!("the {sex} weight is below 0: neither the Construction Set nor the game refuses it"));
                }
            }
        }
        "Region" => {
            let chances = record.get("weather_chances").filter(|v| truthy(v)).cloned().unwrap_or(json!({}));
            let total: i64 = match &chances {
                Value::Object(m) => m.values().map(|v| num(v).trunc() as i64).sum(),
                _ => 100,
            };
            if total != 100 {
                // Both programs load the region as read and only log it. Under 100, a roll past the total
                // leaves the weather unchanged in the game; over 100, the last slots can never be picked.
                add("warning", "weather_chances", format!("the weather chances add up to {total}, not 100: the Construction Set and the game only log it and load the region; {}", if total < 100 { "when the game's roll lands past the total it leaves the weather unchanged" } else { "the slots after the first 100 can never be picked" }));
            }
        }
        "Birthsign" => {
            if txt("description").is_empty() {
                add("info", "description", "the description is missing: neither the Construction Set nor the game requires one".into());
            }
            asset(&mut add, "texture", "textures/", true);
        }
        "Bodypart" => {
            asset(&mut add, "mesh", "meshes/", true);
            if ["", "Skin"].contains(&txt("data.bodypart_type").as_str()) && txt("race").is_empty() {
                add("warning", "race", "a skin part with no race".into());
            }
        }
        "Sound" => {
            asset(&mut add, "sound_path", "sound/", true);
            sound_file(&mut add, &txt("sound_path"));
        }
        "DialogueInfo" => {
            let name = txt("sound_path");
            if name.is_empty() {
                if crate::build::topic_kind(Some(record)) == "Voice" {
                    add("warning", "sound_path", "a voice response with no file".into());
                }
            } else {
                asset(&mut add, "sound_path", "sound/", false);
                sound_file(&mut add, &name);
            }
        }
        "SoundGen" => {
            if txt("sound").is_empty() {
                add("error", "sound", "no sound is given".into());
            }
        }
        "MagicEffect" => {
            if txt("description").is_empty() {
                add("warning", "description", "the description is missing".into());
            }
            asset(&mut add, "icon", "icons/", true);
            asset(&mut add, "texture", "textures/", false);
        }
        "Skill" => {
            if txt("description").is_empty() {
                add("warning", "description", "the description is missing".into());
            }
        }
        "GameSetting" => {
            let want = match key.chars().next().map(|c| c.to_ascii_lowercase()) {
                Some('f') => Some("Float"),
                Some('i') => Some("Integer"),
                Some('s') => Some("String"),
                _ => None,
            };
            let have = record.get("value").filter(|v| v.is_object()).map(|v| v.get("type").map(str_of).unwrap_or_else(|| "None".into())).unwrap_or_default();
            if let Some(w) = want
                && !have.is_empty()
                && have != w
            {
                add("error", "value", format!("{key} is a {have} setting; its name says {w}"));
            }
            // A name the game does not know: nothing in the game reads it (a script, Lua or another tool may), so most
            // likely a misspelling; a known name one or two letters away is offered.
            if !key.trim().is_empty() && !crate::gmst::is_known(key) {
                let near = crate::gmst::nearest(key).map(|n| format!(" Did you mean {n}?")).unwrap_or_default();
                add("info", "id", format!("{key} is not a setting the game knows: the game never reads it (only a script, Lua or another tool could).{near}"));
            }
        }
        _ => {}
    }
    if ["Spell", "Enchanting", "Alchemy"].contains(&record_type) && !record.get("effects").is_some_and(truthy) {
        // The Construction Set's spell, enchanting and alchemy dialogs accept a record with no effects (no message
        // box; `cs-ghidra/archive/r21.md` 2). The game's menus refuse to make one, but a loaded record is silent.
        add(
            "warning",
            "effects",
            "no magic effects: the Construction Set accepts it and the game loads it, but the game's menus would not let a player make one, and it does nothing when used".into(),
        );
    }
    if record_type == "Enchanting" {
        let int = |k: &str| data.get(k).filter(|v| truthy(v)).map_or(0, |v| num(v).trunc() as i64);
        let (cost, charge) = (int("cost"), int("max_charge"));
        if data.get("enchant_type").map(str_of).as_deref() != Some("ConstantEffect") && cost > charge {
            add("warning", "data.cost", format!("each use costs {cost}, more than its charge of {charge}"));
        }
    }
    out
}

/// A weapon whose raw type word (`WPDT` offset 8) is above 13. The `tes3` crate reads such a type as 0, so the
/// record cannot show it: this takes the file's own. 14 to 127 the game and the Construction Set reset to
/// ShortBladeOneHand with a message; a byte of 128 or more passes their signed check as a negative number and
/// indexes tables unchecked (`cs-ghidra/archive/r5.md` 2, `cs-ghidra/archive/r2_load_prefs.md` 2).
pub fn weapon_type(key: &str, raw: u16) -> Option<Value> {
    let why = match raw {
        0..=13 => return None,
        14..=127 => "the game and the Construction Set force it to ShortBladeOneHand",
        _ => "the game reads it as a negative type and indexes its tables out of range: likely a crash when it hits",
    };
    Some(finding("warning", "Weapon", "WEAP", key, "data.weapon_type", format!("weapon type {raw}: {why}")))
}

/// An item whose enchantment costs more than the item can carry (its enchantment points
/// times `fEnchantmentMult`).
pub fn enchant_capacity(tag: &str, key: &str, record: &Value, cost: Option<i64>, mult: Option<f64>) -> Vec<Value> {
    let points = record.get("data").and_then(|d| d.get("enchantment")).filter(|p| p.is_number()).and_then(Value::as_f64);
    let (Some(cost), Some(mult), Some(points)) = (cost, mult, points) else { return Vec::new() };
    let capacity = (points * mult).trunc() as i64;
    if cost > capacity {
        return vec![finding(
            "warning",
            "Enchantment",
            tag,
            key,
            "enchanting",
            format!(
                "its enchantment costs {cost}; the item carries {capacity} ({} points x fEnchantmentMult {}): the player's enchanting menu will not enchant past that, but the Construction Set and the game load and use an item enchanted beyond it",
                g(points),
                g(mult)
            ),
        )];
    }
    Vec::new()
}

/// The land under a point, the Construction Set's way: `heights` (65 rows of 65, row 0 the south edge) read
/// bilinearly at the point's place in its cell (8192 units square).
pub fn land_height_at(heights: &[Vec<f64>], x: f64, y: f64) -> f64 {
    let step = 8192.0 / 64.0;
    let cx = (x / step).clamp(0.0, 64.0);
    let cy = (y / step).clamp(0.0, 64.0);
    let (c0, r0) = ((cx as usize).min(63), (cy as usize).min(63));
    let (fx, fy) = (cx - c0 as f64, cy - r0 as f64);
    heights[r0][c0] * (1.0 - fx) * (1.0 - fy) + heights[r0][c0 + 1] * fx * (1.0 - fy) + heights[r0 + 1][c0] * (1.0 - fx) * fy + heights[r0 + 1][c0 + 1] * fx * fy
}

/// What the Construction Set's "Fix invalid points" (FUN_00552cb0) finds of an exterior point against the land
/// under it. The one place the rule is written: Verify's report and "Fix all path grids" both ask it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum LandFate {
    /// On or above the land at or above sea level, or above the land at any height: left alone.
    Fine,
    /// On or above the land (`land <= z`) and below sea level (`z < 0`): removed.
    Sea { land: f64 },
    /// Under the land (`z < land`): removed when the land is at or below sea level (`land <= 0`), else raised to
    /// the land + 5.
    Buried { land: f64, depth: f64 },
}

impl LandFate {
    /// The fate of a point at height `z` under land at `land`.
    pub fn of(z: f64, land: f64) -> LandFate {
        if land <= z {
            if z < 0.0 { LandFate::Sea { land } } else { LandFate::Fine }
        } else {
            LandFate::Buried { land, depth: land - z }
        }
    }

    /// Whether the point is removed.
    pub fn removes(self) -> bool {
        match self {
            LandFate::Fine => false,
            LandFate::Sea { .. } => true,
            LandFate::Buried { land, .. } => land <= 0.0,
        }
    }

    /// The height the point is raised to, when it is raised.
    pub fn raised_to(self) -> Option<f64> {
        match self {
            LandFate::Buried { land, .. } if land > 0.0 => Some(land + 5.0),
            _ => None,
        }
    }
}

/// Whether an interior point at `z` is under the cell's water (`level`, strictly): removed.
pub fn is_under_water(z: f64, level: f64) -> bool {
    z < level
}

/// An exterior path grid's points the Construction Set's Tools > "Fix invalid points" (FUN_00552cb0) changes
/// because of the land (`heights`: 65 rows of 65, row 0 the south edge; read bilinearly). With `land` the height
/// under the point: a point at or above the land (`land <= z`) is removed when it is below sea level (`z < 0`); a
/// point under the land (`z < land`) is removed when the land is at or below sea level (`land <= 0`), else raised to
/// the land + 5. A point above the land and at or above sea level is left alone, however high.
pub fn fix_invalid_points(tag: &str, key: &str, points: &[Value], heights: &[Vec<f64>]) -> Vec<Value> {
    let mut out = Vec::new();
    for (i, p) in points.iter().enumerate() {
        let c: Vec<f64> = p.as_array().into_iter().flatten().take(3).map(num).collect();
        let (x, y, z) = (c.first().copied().unwrap_or(0.0), c.get(1).copied().unwrap_or(0.0), c.get(2).copied().unwrap_or(0.0));
        let message = match LandFate::of(z, land_height_at(heights, x, y)) {
            LandFate::Fine => None,
            LandFate::Sea { land } => Some(format!("point {i} is in the sea (z {}, below sea level, over land at {}): the Construction Set's Fix invalid points removes it", g(z), g(land))),
            LandFate::Buried { land, depth } if land <= 0.0 => Some(format!("point {i} is {depth:.0} units under the land, which is at or below sea level: the Construction Set's Fix invalid points removes it")),
            LandFate::Buried { land, depth } => Some(format!("point {i} is {depth:.0} units under the land: the Construction Set's Fix invalid points raises it to the land + 5 ({})", g(land + 5.0))),
        };
        if let Some(message) = message {
            out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), message));
        }
    }
    out
}

/// An interior path grid's points under the cell's water (`level`: its water height, for a cell
/// with water): the Construction Set's "Fix invalid points" removes them.
pub fn under_water(tag: &str, key: &str, points: &[Value], level: f64) -> Vec<Value> {
    points
        .iter()
        .enumerate()
        .filter(|(_, p)| p.as_array().and_then(|c| c.get(2)).map(num).is_some_and(|z| is_under_water(z, level)))
        .map(|(i, _)| finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is under the cell's water ({}): the Construction Set's Fix invalid points removes it", g(level))))
        .collect()
}

/// What a path grid sits on, for [`fix_path_grid`].
#[derive(Clone, Copy)]
pub enum Surface<'a> {
    /// An exterior's land heights (`None`: the cell has none, and the points are left, as the Construction Set does
    /// when it cannot get a land height).
    Land(Option<&'a [Vec<f64>]>),
    /// An interior's water height (`None`: it has no water).
    Water(Option<f64>),
}

/// A path grid after the Construction Set's "Fix invalid points".
#[derive(Clone, Debug, PartialEq)]
pub struct FixedGrid {
    pub points: Vec<[i64; 3]>,
    /// Links `[from, to]`, one way each, by index into `points`.
    pub edges: Vec<[usize; 2]>,
    /// Points removed (invalid, duplicate or unconnected).
    pub removed: usize,
    /// Points raised to the land + 5 and kept (one then removed as a duplicate or unconnected counts as removed).
    pub raised: usize,
    /// "empty" or "over 2000": the grid is only warned about and left as it is.
    pub warning: Option<&'static str>,
}

impl FixedGrid {
    /// Points the fix changed: removed and raised, as the Construction Set counts them.
    pub fn count(&self) -> usize {
        self.removed + self.raised
    }
}

/// The Construction Set's "Fix invalid points" (FUN_00552cb0) on one path grid, the one function Verify's report
/// and "Fix all path grids" share (they differ only in what they do with the answer). In order: the point against
/// its surface ([`LandFate`], [`is_under_water`]); exact duplicates of an earlier point (the first stays, the raised
/// height counts); then the points no link leaves toward a point that stays (one pass, after the others). An
/// empty grid, or one over 2000 points, only gets a warning. Heights are whole numbers, as the plugin holds them.
pub fn fix_path_grid(points: &[[i64; 3]], edges: &[[usize; 2]], surface: Surface) -> FixedGrid {
    let mut grid = FixedGrid { points: points.to_vec(), edges: edges.to_vec(), removed: 0, raised: 0, warning: None };
    if points.is_empty() || points.len() > 2000 {
        grid.warning = Some(if points.is_empty() { "empty" } else { "over 2000" });
        return grid;
    }
    let mut gone = vec![false; points.len()];
    let mut pts = points.to_vec();
    for (i, p) in pts.iter_mut().enumerate() {
        match surface {
            Surface::Land(Some(heights)) => {
                let fate = LandFate::of(p[2] as f64, land_height_at(heights, p[0] as f64, p[1] as f64));
                if fate.removes() {
                    gone[i] = true;
                } else if let Some(z) = fate.raised_to() {
                    p[2] = z.round_ties_even() as i64;
                }
            }
            Surface::Land(None) => {}
            Surface::Water(Some(level)) => gone[i] = is_under_water(p[2] as f64, level),
            Surface::Water(None) => {}
        }
    }
    let mut seen = std::collections::HashSet::new();
    for (i, p) in pts.iter().enumerate() {
        if !gone[i] && !seen.insert(*p) {
            gone[i] = true;
        }
    }
    let mut linked = vec![false; points.len()];
    for e in edges {
        if e[0] < gone.len() && e[1] < gone.len() && !gone[e[0]] && !gone[e[1]] {
            linked[e[0]] = true;
        }
    }
    for (i, l) in linked.iter().enumerate() {
        if !gone[i] && !l {
            gone[i] = true;
        }
    }
    let mut at = vec![usize::MAX; points.len()];
    let mut n = 0;
    for (i, g) in gone.iter().enumerate() {
        if !g {
            at[i] = n;
            n += 1;
        }
    }
    grid.removed = gone.iter().filter(|g| **g).count();
    grid.raised = pts.iter().zip(points).enumerate().filter(|(i, (a, b))| !gone[*i] && a != b).count();
    grid.edges = edges.iter().filter(|e| e[0] < at.len() && e[1] < at.len() && at[e[0]] != usize::MAX && at[e[1]] != usize::MAX).map(|e| [at[e[0]], at[e[1]]]).collect();
    grid.points = pts.into_iter().enumerate().filter(|(i, _)| !gone[*i]).map(|(_, p)| p).collect();
    grid
}

/// A live reference to an NPC base, as the load order's world holds it.
#[derive(Clone, Debug)]
pub struct PlacedNpc {
    /// The NPC's id as the reference spells it.
    pub id: String,
    /// Its cell: an interior's name, an exterior's `(x, y)`.
    pub cell: String,
    /// The reference: `origin#index`, or the patch's name for a new one.
    pub at: String,
}

/// NPCs placed more than once. Each NPC base keeps one live instance, so a second reference to the same
/// base, in the same cell or another, is not created by the Construction Set or the game ("This npc "%s" has
/// already been used. Only the first reference will be used."). `placed`: every live (not deleted) reference to
/// an NPC in the load order's world, in load order and cell order; one warning per NPC. Which reference is the
/// first is told only when all of them are in one cell; across cells it is the cell that loads first, and
/// nothing here knows that.
pub fn npc_twice(placed: &[PlacedNpc]) -> Vec<Value> {
    let mut by_npc: indexmap::IndexMap<String, Vec<&PlacedNpc>> = indexmap::IndexMap::new();
    for p in placed {
        by_npc.entry(p.id.to_lowercase()).or_default().push(p);
    }
    let mut out = Vec::new();
    for refs in by_npc.values().filter(|r| r.len() > 1) {
        let mut cells: Vec<(&str, usize)> = Vec::new();
        for r in refs {
            match cells.iter_mut().find(|(c, _)| *c == r.cell) {
                Some((_, n)) => *n += 1,
                None => cells.push((&r.cell, 1)),
            }
        }
        let shown: Vec<String> = cells.iter().take(6).map(|(c, n)| if *n > 1 { format!("{c} x{n}") } else { c.to_string() }).collect();
        let more = if cells.len() > 6 { format!(" and {} more", cells.len() - 6) } else { String::new() };
        let which = if cells.len() == 1 {
            format!("the first one in load order, {}, is the one used", refs[0].at)
        } else {
            "only one of them is used (the first to load; which cell loads first is not known here)".to_string()
        };
        let id = &refs[0].id;
        out.push(finding(
            "warning",
            "Reference",
            "NPC_",
            id,
            "references",
            format!(
                "the NPC {id} is placed {} times (in {}{more}): the Construction Set and the game keep one live instance per NPC (\"This npc \"{id}\" has already been used. Only the first reference will be used.\"); {which}",
                refs.len(),
                shown.join(", ")
            ),
        ));
    }
    out
}

/// The globals the game creates itself, missing from the load order and the patch: a note, since the game
/// makes each with its default at startup and the Construction Set does not look for them.
pub fn required_ids(exists: &dyn Fn(&[&str], &str) -> bool) -> Vec<Value> {
    REQUIRED_GLOBALS
        .iter()
        .filter(|(n, _, _)| !exists(&["GLOB"], n))
        .map(|(n, ty, default)| {
            finding("info", "Required ID", "GLOB", n, "", format!("no plugin defines the global {n}: Morrowind.exe creates it at startup ({ty}, {default}); the Construction Set does not look for it"))
        })
        .collect()
}

/// A landscape's 65 x 65 heights from its `vertex_heights` (`None` when there are none,
/// or they cannot be read).
/// `(x, y)` from a land key such as "(-6, -2)".
fn exterior_grid_of(key: &str) -> Option<(i64, i64)> {
    let (x, y) = key.trim().trim_start_matches('(').trim_end_matches(')').split_once(',')?;
    Some((x.trim().parse().ok()?, y.trim().parse().ok()?))
}

pub fn land_heights(record: &Value) -> Option<Vec<Vec<f64>>> {
    let vh = record.get("vertex_heights").filter(|v| truthy(v))?;
    let data = vh.get("data").filter(|d| !d.is_null())?;
    let raw: Vec<u8> = match data {
        Value::Array(rows) => rows.iter().flat_map(|r| match r {
            Value::Array(xs) => xs.iter().map(|v| num(v) as i64 as i8 as u8).collect::<Vec<u8>>(),
            v => vec![num(v) as i64 as i8 as u8],
        }).collect(),
        v => crate::mwscript::listing::decode_field(v).ok()?,
    };
    if raw.len() < 65 * 65 {
        return None;
    }
    let offset = vh.get("offset").filter(|o| truthy(o)).map_or(0.0, num);
    let mut rows = Vec::with_capacity(65);
    let mut row_height = offset;
    for y in 0..65 {
        let base = y * 65;
        row_height += raw[base] as i8 as f64;
        let mut height = row_height;
        let mut row = vec![height * 8.0];
        for x in 1..65 {
            height += raw[base + x] as i8 as f64;
            row.push(height * 8.0);
        }
        rows.push(row);
    }
    Some(rows)
}

impl Editor {
    /// Every id (lower case) a tag has over the load order's plugins.
    ///
    /// From the key index on disk, or the files' framing: no record is parsed for it
    /// (`Session::plugin_ids`). Reading every cell and land of a big load order only to list
    /// their ids filled the machine's memory (Messages, 2026-11-06).
    pub fn plugin_ids(&self, tag: &str) -> HashSet<String> {
        self.session.plugin_ids(tag)
    }

    /// The other object types an object id is also defined as - the Construction Set's
    /// "Matching IDs": `(tag, where)`, `where` the last plugin defining it as that type, or
    /// `(the patch)` for a record the patch makes. Morrowind.exe will not load such an order;
    /// OpenMW keeps both and places only one of them.
    pub fn other_types(&self, tag: &str, key: &str) -> Vec<(String, String)> {
        let want = key.to_lowercase();
        let mut out = Vec::new();
        // Which plugins have the id as each object type: the key index, or the files' framing,
        // on threads (`Links::warm_for` has done it before the Editor's lock).
        self.session.warm_ids(&matching_tags().into_iter().filter(|t| *t != tag).collect::<Vec<_>>());
        for t in matching_tags() {
            if t == tag {
                continue;
            }
            let made = self.queue.new_records().any(|m| tag_of(&m.record_type) == Some(t) && m.key.to_lowercase() == want);
            let last = self.session.id_holders(t, &want).pop();
            if made {
                out.push((t.to_string(), "(the patch)".to_string()));
            } else if let Some(p) = last {
                out.push((t.to_string(), p));
            }
        }
        out
    }

    /// The bits of each magic effect (by name) the load order's MGEF records give, the last plugin's winning.
    fn effect_bits_of_order(&self) -> HashMap<String, EffectBits> {
        let flag = |rec: &Value, name: &str| match rec.get("data").and_then(|d| d.get("flags")) {
            Some(Value::String(f)) => f.to_uppercase().replace(' ', "").split('|').any(|x| x == name),
            _ => false,
        };
        let mut out = HashMap::new();
        for plugin in self.session.order() {
            for rec in self.session.magic_effects(plugin) {
                let name = text(rec.get("effect_id"));
                if name.is_empty() || crate::key::deletes(&rec) {
                    continue;
                }
                out.insert(
                    name,
                    EffectBits {
                        no_magnitude: flag(&rec, "NO_MAGNITUDE"),
                        no_duration: flag(&rec, "NO_DURATION"),
                        cast_self: flag(&rec, "CAN_CAST_SELF"),
                        cast_touch: flag(&rec, "CAN_CAST_TOUCH"),
                        cast_target: flag(&rec, "CAN_CAST_TARGET"),
                        capped: flag(&rec, "UNKNOWN_CHAMELEON"),
                    },
                );
            }
        }
        out
    }

    /// The NPC ids (lower case) the patch's own references place or touch: its new references to an NPC, its
    /// reference edits that make a reference an NPC or that are made to one. None when the patch has no reference
    /// at all, and then nothing else is read.
    fn npcs_the_patch_places(&self) -> HashSet<String> {
        let mut named: HashSet<String> = HashSet::new();
        for new in self.queue.new_refs() {
            named.insert(text(new.fields.get(&"id".to_string())).trim().to_lowercase());
        }
        for edit in self.queue.ref_edits() {
            let now = text(edit.changes.get(&"id".to_string())).trim().to_lowercase();
            if now.is_empty() {
                if let Some(found) = self.session.find_ref(&edit.cell, &edit.origin, edit.refr_index, None) {
                    named.insert(text(found.reference.get("id")).trim().to_lowercase());
                }
            } else {
                named.insert(now);
            }
        }
        named.remove("");
        if named.is_empty() {
            return named;
        }
        let mut npcs = self.plugin_ids("NPC_");
        npcs.extend(self.queue.new_records().filter(|m| tag_of(&m.record_type) == Some("NPC_")).map(|m| m.key.to_lowercase()));
        named.retain(|n| npcs.contains(n));
        named
    }

    /// Every live reference, in the load order's world as the patch leaves it, to the NPCs the patch places or
    /// touches ([`Self::npcs_the_patch_places`]), in load order and cell order; none (and no cell read) when the
    /// patch places no NPC. The cells that place each id come from the use index when the session has one that is
    /// complete, else from a scan of the plugin files that parses only the plugins holding the id
    /// ([`Session::uses_of`]); only those cells are read. Each reference is its origin and index, its versions in
    /// those cells are weighed as `winner` does (a deletion sticks), and one moved to another exterior cell
    /// (`moved_cell`) is in that cell. A reference is kept only while it names one of those NPCs in some version.
    /// The patch's edits (an id, a deletion, a move) and its new references are laid over.
    pub fn npc_placements(&self) -> Vec<PlacedNpc> {
        use ordercore::refs::{origin, winner, Version};
        let npcs = self.npcs_the_patch_places();
        if npcs.is_empty() {
            return Vec::new();
        }
        // The cells (plugin index, lower-case cell key) that place any of the ids.
        let mut cells: BTreeMap<usize, HashSet<String>> = BTreeMap::new();
        for id in &npcs {
            for u in self.session.uses_of("Npc", id).0.into_iter().filter(|u| u.record_type == "Cell") {
                cells.entry(u.plugin).or_default().insert(u.key.to_lowercase());
            }
        }
        // (origin lower case, index) -> (origin as spelled, versions: (version, id, cell)), in order of first sight.
        type Slot = (String, Vec<(Version, String, String, Option<(i64, i64)>)>, Option<(i64, i64)>);
        let mut slots: indexmap::IndexMap<(String, i64), Slot> = indexmap::IndexMap::new();
        for (&n, wanted) in &cells {
            let Some(plugin) = self.session.order().get(n) else { continue };
            let masters = self.session.masters_of(plugin);
            for (key, cell) in self.session.records(plugin, "CELL").iter() {
                if !wanted.contains(key) || crate::key::type_name(cell) != "Cell" {
                    continue;
                }
                let cell_key = record_key(cell);
                for r in cell.get("references").and_then(Value::as_array).into_iter().flatten() {
                    let (Some(index), Some(id)) = (r.get("refr_index").and_then(Value::as_i64), r.get("id").and_then(Value::as_str)) else { continue };
                    let Some(from) = origin(plugin, &masters, r.get("mast_index").and_then(Value::as_i64).unwrap_or(-1)) else { continue };
                    let slot = (from.to_lowercase(), index);
                    if !npcs.contains(&id.trim().to_lowercase()) && !slots.contains_key(&slot) {
                        continue;
                    }
                    let moved = crate::build::move_of(r).1;
                    let spelled = self.session.spelled(from).to_string();
                    let home = crate::build::home_grid(cell);
                    slots.entry(slot).or_insert_with(|| (spelled, Vec::new(), home)).1.push((Version { plugin: n, deleted: r.get("deleted").is_some_and(truthy) }, id.trim().to_string(), cell_key.clone(), moved));
                }
            }
        }
        let edits: HashMap<(String, i64), &crate::queue::RefEdit> = self.queue.ref_edits().map(|e| ((e.origin.to_lowercase(), e.refr_index), e)).collect();
        let mut out = Vec::new();
        for (slot, (from, versions, home)) in &slots {
            let plain: Vec<Version> = versions.iter().map(|(v, _, _, _)| v.clone()).collect();
            let Some(w) = winner(&plain) else { continue };
            if w.deleted {
                continue;
            }
            // A plain record after a move edits the reference where the move put it
            // (`ordercore::refs::standing`).
            let moves: Vec<(bool, Option<(i64, i64)>)> = versions.iter().map(|(v, _, _, m)| (v.deleted, *m)).collect();
            let (at, moved) = ordercore::refs::standing(*home, &moves).map_or((w.at, None), |s| (s.at, s.cell));
            let (_, id, cell, own_move) = &versions[at];
            let (mut id, mut cell) = (id.clone(), cell.clone());
            if let Some((x, y)) = moved.or(*own_move) {
                cell = format!("({x}, {y})");
            }
            if let Some(edit) = edits.get(slot) {
                if edit.changes.get(&"deleted".to_string()).is_some_and(truthy) {
                    continue;
                }
                let changed = edit.changes.get(&"id".to_string()).map(|v| text(Some(v))).unwrap_or_default();
                if !changed.trim().is_empty() {
                    id = changed.trim().to_string();
                }
                if let Some([x, y]) = edit.changes.get(&"moved_cell".to_string()).and_then(Value::as_array).map(Vec::as_slice) {
                    cell = format!("({}, {})", str_of(x), str_of(y));
                }
            }
            if npcs.contains(&id.to_lowercase()) {
                out.push(PlacedNpc { id, cell, at: format!("{from}#{}", slot.1) });
            }
        }
        // An edit that makes a reference of another object one of these NPCs: its cell was not read.
        for edit in self.queue.ref_edits() {
            let (from, index) = (edit.origin.to_lowercase(), edit.refr_index);
            let now = text(edit.changes.get(&"id".to_string()));
            if slots.contains_key(&(from, index)) || !npcs.contains(&now.trim().to_lowercase()) || edit.changes.get(&"deleted".to_string()).is_some_and(truthy) {
                continue;
            }
            out.push(PlacedNpc { id: now.trim().to_string(), cell: edit.cell.clone(), at: format!("{}#{index}", edit.origin) });
        }
        for new in self.queue.new_refs() {
            let id = new.fields.get(&"id".to_string()).map(|v| text(Some(v))).unwrap_or_default();
            if npcs.contains(&id.trim().to_lowercase()) && !new.fields.get(&"deleted".to_string()).is_some_and(truthy) {
                out.push(PlacedNpc { id: id.trim().to_string(), cell: new.cell.clone(), at: format!("(the patch) {}", new.uid) });
            }
        }
        out
    }

    /// A numeric game setting as the load order leaves it (the last plugin's).
    fn gmst(&self, name: &str) -> Option<f64> {
        let mut value = None;
        for plugin in self.session.order() {
            if let Some(rec) = self.session.records(plugin, "GMST").get(&name.to_lowercase())
                && let Some(d) = rec.get("value").and_then(|v| v.get("data")).filter(|d| d.is_number())
            {
                value = d.as_f64();
            }
        }
        value
    }

    /// A reference's trap and trapped soul, as the Construction Set checks them on load: a trap is a spell
    /// with effects, all on Touch, none an Absorb ("is invalid trap"); a soul is a creature with a soul
    /// ("Invalid trapped soul cleared").
    fn trap_and_soul(&self, cell: &str, at: &str, field: impl Fn(&str) -> String) -> Vec<Value> {
        let mut out = Vec::new();
        let trap = field("trap");
        if !trap.trim().is_empty()
            && let Some(found) = self.find("SPEL", trap.trim(), None)
        {
            let spell = self.as_written(&found);
            let effects: Vec<&Value> = spell.get("effects").and_then(Value::as_array).into_iter().flatten().collect();
            let why = if effects.is_empty() {
                Some("has no effects")
            } else if effects.iter().any(|e| text(e.get("range")) != "OnTouch") {
                Some("has an effect that is not on Touch")
            } else if effects.iter().any(|e| text(e.get("magic_effect")).starts_with("Absorb")) {
                Some("has an Absorb effect")
            } else {
                None
            };
            if let Some(why) = why {
                out.push(finding("warning", "Reference", "CELL", cell, at, format!("its trap {} {why}: the Construction Set calls it an invalid trap", trap.trim())));
            }
        }
        let soul = field("soul");
        if !soul.trim().is_empty() {
            match self.find("CREA", soul.trim(), None) {
                Some(found) if self.as_written(&found).get("data").and_then(|d| d.get("soul")).and_then(Value::as_f64).unwrap_or(0.0) > 0.0 => {}
                Some(_) => out.push(finding("warning", "Reference", "CELL", cell, at, format!("its trapped soul {} is a creature with no soul: the Construction Set clears it on load", soul.trim()))),
                None => out.push(finding("warning", "Reference", "CELL", cell, at, format!("its trapped soul {} is not a creature: the Construction Set clears it on load", soul.trim()))),
            }
        }
        out
    }

    /// How the enchantment an item names is cast, as the patch leaves it.
    fn enchant_cast(&self, record: &Value) -> Option<String> {
        let found = self.find("ENCH", text(record.get("enchanting")).trim(), None)?;
        self.as_written(&found).get("data").and_then(|d| d.get("enchant_type")).map(str_of)
    }

    /// The cost of the enchantment an item names, as the patch leaves it.
    fn enchant_cost(&self, record: &Value) -> Option<i64> {
        let found = self.find("ENCH", text(record.get("enchanting")).trim(), None)?;
        self.as_written(&found).get("data").and_then(|d| d.get("cost")).filter(|c| c.is_number()).and_then(Value::as_f64).map(|c| c.trunc() as i64)
    }

    /// An exterior cell's land heights, the last plugin's (none: flat, not checked).
    fn land(&self, grid: &Value) -> Option<Vec<Vec<f64>>> {
        let g = grid.as_array().filter(|g| g.len() == 2)?;
        let want = (num(&g[0]) as i64, num(&g[1]) as i64);
        // The last plugin with the square, and that one square parsed (not every land of the load
        // order, nor of that plugin).
        let last = self.session.id_holders("LAND", &format!("({}, {})", want.0, want.1)).pop();
        let found = last.and_then(|plugin| self.session.land_record(&plugin, want));
        land_heights(&found?)
    }

    /// Whether a plugin of the load order holds heights for a square: a `LAND` record whose
    /// flags have the height bit.
    fn earlier_land_has_heights(&self, key: &str) -> bool {
        let Some(grid) = exterior_grid_of(key) else { return false };
        // The record under check lacks the bit itself, so it never counts for itself.
        self.session.id_holders("LAND", key).iter().any(|p| self.session.land_record(p, grid).is_some_and(|r| has_flag(&r, "landscape_flags", "USES_VERTEX_HEIGHTS_AND_NORMALS")))
    }

    /// The borders a cell's land shares with its four neighbours that the patch opens: vertices
    /// the two cells hold apart as the patch leaves them, where the load order had them as one
    /// (a seam the load order already has is not the patch's). Static, 2026-11-16: the Land view
    /// wrote cells whose clamped steps tore their borders, and nothing said so. A border between
    /// two cells of the patch is told once, by the one to the south or west.
    fn land_borders(&self, key: &str, record: &Value) -> Vec<Value> {
        self.border_gaps(key, record, false)
            .into_iter()
            .map(|g| {
                finding(
                    "warning",
                    "Landscape",
                    "LAND",
                    key,
                    "vertex_heights",
                    format!(
                        "the border with {} is {} vertex/vertices apart, by up to {} units, where the load order had it whole: mend it (this cell takes its neighbour's border), shape the two cells again, or take the land out of the patch",
                        g.other,
                        g.at.len(),
                        g.worst
                    ),
                )
            })
            .collect()
    }

    /// The borders of a cell's land the patch opens (see [`Self::land_borders`]): for each
    /// neighbour, the vertices of this cell (`row * 65 + column`) that stand apart from it, with
    /// the neighbour's height there. `all`: every neighbour, a border between two cells of the
    /// patch from both sides (for mending); otherwise told once, by the cell to the south or west.
    fn border_gaps(&self, key: &str, record: &Value, all: bool) -> Vec<BorderGap> {
        let Some(grid) = exterior_grid_of(key) else { return Vec::new() };
        let Some(mine) = land_heights(record) else { return Vec::new() };
        let before = self.land(&json!([grid.0, grid.1]));
        let in_patch = |k: &str| {
            self.queue.fields().get(&("Landscape".to_string(), k.to_string())).is_some() || self.queue.new_records().any(|m| m.record_type == "Landscape" && m.key == k)
        };
        // Side by side: this cell's vertex and the neighbour's at step `t` along the border, and
        // where this cell's is (`row * 65 + column`).
        type Side = (i64, i64, fn(&[Vec<f64>], usize) -> f64, fn(&[Vec<f64>], usize) -> f64, fn(usize) -> usize);
        let sides: [Side; 4] = [
            (1, 0, |h, t| h[t][64], |h, t| h[t][0], |t| t * 65 + 64),
            (-1, 0, |h, t| h[t][0], |h, t| h[t][64], |t| t * 65),
            (0, 1, |h, t| h[64][t], |h, t| h[0][t], |t| 64 * 65 + t),
            (0, -1, |h, t| h[0][t], |h, t| h[64][t], |t| t),
        ];
        let mut out = Vec::new();
        for (dx, dy, here, there, index) in sides {
            let other = (grid.0 + dx, grid.1 + dy);
            let other_key = format!("({}, {})", other.0, other.1);
            if !all && (dx < 0 || dy < 0) && in_patch(&other_key) {
                continue;
            }
            let Some(found) = self.find("LAND", &other_key, None) else { continue };
            let Some(theirs) = land_heights(&self.as_written(&found)) else { continue };
            let theirs_before = self.land(&json!([other.0, other.1]));
            let (mut at, mut worst) = (Vec::new(), 0.0f64);
            for t in 0..65 {
                let gap = (here(&mine, t) - there(&theirs, t)).abs();
                let was = match (&before, &theirs_before) {
                    (Some(a), Some(b)) => (here(a, t) - there(b, t)).abs(),
                    _ => 0.0,
                };
                if gap > 0.0 && was == 0.0 {
                    at.push((index(t), there(&theirs, t)));
                    worst = worst.max(gap);
                }
            }
            if !at.is_empty() {
                out.push(BorderGap { other: other_key, at, worst });
            }
        }
        out
    }

    /// Mends the borders of a cell's land that the patch opened (Verify's "the border with ...
    /// is N vertex/vertices apart"): each vertex that stands apart takes its neighbour's height,
    /// as the patch leaves the neighbour, and the land is written as the Land view writes it
    /// (`set_land`). `{cell, mended, clamped, left}`: the vertices moved, the steps the format
    /// had to clamp, and the vertices still apart afterwards (a clamp can leave some: shape the
    /// cell's edge by hand then).
    pub fn mend_land_borders(&mut self, cell: &str) -> Result<Value, EditError> {
        let Some(grid) = crate::places::exterior_grid(&crate::places::cell_key(cell)) else {
            return Err(EditError("land belongs to an exterior square: give (x, y)".into()));
        };
        let key = format!("({}, {})", grid.0, grid.1);
        let Some(found) = self.find("LAND", &key, None) else {
            return Err(EditError(format!("{key} has no land")));
        };
        let record = self.as_written(&found);
        let Some(rows) = land_heights(&record) else {
            return Err(EditError(format!("{key}'s land has no heights to mend")));
        };
        let mut heights: Vec<f64> = rows.into_iter().flatten().collect();
        let gaps = self.border_gaps(&key, &record, true);
        let mut mended = 0;
        for g in &gaps {
            for &(i, h) in &g.at {
                if heights[i] != h {
                    heights[i] = h;
                    mended += 1;
                }
            }
        }
        if mended == 0 {
            return Ok(json!({"cell": key, "mended": 0, "clamped": 0, "left": 0}));
        }
        let set = self.set_land(&key, &heights)?;
        let found = self.find("LAND", &key, None).ok_or_else(|| EditError(format!("{key} has no land")))?;
        let left: usize = self.border_gaps(&key, &self.as_written(&found), true).iter().map(|g| g.at.len()).sum();
        Ok(json!({"cell": key, "mended": mended, "clamped": set["clamped"], "left": left}))
    }

    /// Whether the patch has anything Verify reads dialogue for: a response or a topic edited or
    /// made (more than it needs, if anything: a warm-up it need not have done is cheap).
    pub fn verify_needs_dialogue(&self) -> bool {
        self.queue.fields().keys().any(|(t, _)| t == "DialogueInfo" || t == "Dialogue")
            || self.queue.new_records().any(|m| m.record_type == "DialogueInfo" || m.record_type == "Dialogue")
    }

    /// Each response's topic: lower-case id -> topic (the last plugin's word winning; the
    /// patch's own responses their own).
    fn info_topics(&self, wanted: &[String]) -> HashMap<String, String> {
        // Only the responses the patch changes are asked about: their topics come from where each
        // plugin's records lie (the file's framing), without reading a response.
        let mut owner = match self.session.info_owners(&wanted.iter().cloned().collect()) {
            Some(owner) => owner,
            None => {
                let mut owner = HashMap::new();
                for plugin in self.session.order() {
                    let mut topic = String::new();
                    for rec in self.session.dialogue(plugin).iter() {
                        match rec.get("type").and_then(Value::as_str) {
                            Some("Dialogue") => topic = record_key(rec),
                            Some("DialogueInfo") if !topic.is_empty() => {
                                owner.insert(record_key(rec).to_lowercase(), topic.clone());
                            }
                            _ => {}
                        }
                    }
                }
                owner
            }
        };
        for made in self.queue.new_records() {
            if made.record_type == "DialogueInfo" && !made.topic.is_empty() {
                owner.insert(made.key.to_lowercase(), made.topic.clone());
            }
        }
        owner
    }

    /// A script's compile errors and Script Edit's errors, as findings.
    /// The raw type word of a weapon the patch carries, from the file of the plugin whose version the game
    /// uses (`files` holds each plugin's weapons, read once); `None` for a weapon only the patch makes.
    fn raw_weapon_type(&self, found: &Found, files: &mut HashMap<String, Option<HashMap<String, u16>>>) -> Option<u16> {
        if found.new || !found.key.is_ascii() {
            return None;
        }
        let plugin = found.winner();
        let types = files.entry(plugin.to_lowercase()).or_insert_with(|| self.session.weapon_types(plugin));
        types.as_ref()?.get(&found.key.to_lowercase()).copied()
    }

    fn script_findings(&self, found: &Found, record: &Value) -> Vec<Value> {
        match self.script_view(found, Some(&text(record.get("text")))) {
            Err(e) => vec![finding("warning", "Script", &found.tag, &found.key, "text", format!("not checked: {}", e.0))],
            Ok(view) => {
                let errors = view["compile"]["messages"].as_array().into_iter().flatten().chain(view["findings"].as_array().into_iter().flatten()).filter(|m| m["level"] == "error");
                errors.map(|m| finding("error", "Script", &found.tag, &found.key, &format!("text:{}", m["line"]), str_of(&m["message"]))).collect()
            }
        }
    }

    /// Every check over what the patch carries: `{findings, checked}` - `checked` how many
    /// records. `file_exists` looks for the files records name (`None`: not looked for).
    pub fn verify(&self, file_exists: Option<&dyn Fn(&str) -> bool>) -> Value {
        self.verify_with(file_exists, None)
    }

    /// `verify`, with `sound_problem` also opening the sound files records name.
    pub fn verify_with(&self, file_exists: Option<&dyn Fn(&str) -> bool>, sound_problem: Option<SoundProblem>) -> Value {
        let known: std::cell::RefCell<HashMap<String, HashSet<String>>> = Default::default();
        let exists = |tags: &[&str], name: &str| {
            let want = name.to_lowercase();
            tags.iter().any(|t| {
                let mut k = known.borrow_mut();
                let ids = k.entry(t.to_string()).or_insert_with(|| {
                    let mut have = self.plugin_ids(t);
                    have.extend(self.queue.new_records().filter(|m| tag_of(&m.record_type) == Some(*t)).map(|m| m.key.to_lowercase()));
                    have
                });
                ids.contains(&want)
            })
        };
        let mut findings = required_ids(&exists);
        let mut checked = 0;
        // The magic effects' bits, read from the load order's MGEF records the first time a record needs them.
        let bits: std::cell::OnceCell<HashMap<String, EffectBits>> = std::cell::OnceCell::new();
        let effect_lookup = |name: &str| bits.get_or_init(|| self.effect_bits_of_order()).get(name).copied();
        // Skin parts by (race, sex, vampire, part), for the Construction Set's one default each.
        let mut skins: HashMap<(String, bool, bool, String), String> = HashMap::new();
        let mut weapon_files: HashMap<String, Option<HashMap<String, u16>>> = HashMap::new();
        let mut infos: Vec<String> = Vec::new();
        let mut journals: BTreeSet<String> = BTreeSet::new();
        for entry in self.pending() {
            if !entry.get("tag").is_some_and(truthy) || entry.get("ref").is_some_and(truthy) || entry.get("new").is_some_and(truthy) {
                continue;
            }
            let Some(found) = self.find(entry["tag"].as_str().unwrap_or(""), entry["id"].as_str().unwrap_or(""), None) else { continue };
            checked += 1;
            let record = self.as_written(&found);
            let (tag, key, rtype) = (found.tag.as_str(), found.key.as_str(), found.record_type.as_str());
            findings.extend(missing_ids(tag, key, rtype, &record, &exists));
            findings.extend(leveled(tag, key, rtype, &record));
            findings.extend(record_checks(tag, key, rtype, &record, file_exists, sound_problem, Some(&effect_lookup)));
            if tag == "WEAP"
                && let Some(raw) = self.raw_weapon_type(&found, &mut weapon_files)
            {
                findings.extend(weapon_type(key, raw));
            }
            if tag == "BODY"
                && let Some(slot) = skin_slot(key, &record)
            {
                if let Some(first) = skins.get(&slot) {
                    findings.push(finding("warning", rtype, tag, key, "data.part", format!("{first} is already the {} default {} part for {}: the Construction Set keeps one (\"already has a default body part\"), this later one", if slot.1 { "female" } else { "male" }, slot.3, slot.0)));
                } else {
                    skins.insert(slot, key.to_string());
                }
            }
            if matching_tags().contains(&tag) {
                for (other, place) in self.other_types(tag, key) {
                    let name = crate::key::type_of(&other).unwrap_or(&other);
                    // A spell or enchantment shares the objects' one id table (r112 §8): a spell loaded onto another
                    // kind's id is copied into that object, in the game too.
                    let msg = if [tag, other.as_str()].iter().any(|t| *t == "ENCH" || *t == "SPEL") {
                        format!("{key} is also a {name} ({place}): the Construction Set and the game keep enchantments and spells in the objects' one id table, so the two clash (a spell loaded onto another kind's id is copied into it)")
                    } else {
                        format!("{key} is also a {name} ({place}): the Construction Set's Matching IDs - Morrowind.exe will not load the two; OpenMW keeps both and places only one")
                    };
                    findings.push(finding("warning", rtype, tag, key, "id", msg));
                }
            }
            if !text(record.get("enchanting")).trim().is_empty() {
                findings.extend(enchant_capacity(tag, key, &record, self.enchant_cost(&record), self.gmst("fEnchantmentMult")));
                if let Some(cast) = self.enchant_cast(&record)
                    && let Err(why) = cast_fits(tag, &record, &cast)
                {
                    findings.push(finding("error", "Enchantment", tag, key, "enchanting", format!("{why}; {} is cast {cast}: the Construction Set clears it on load", text(record.get("enchanting")).trim())));
                }
            }
            let changes_text = entry.get("whole").is_some_and(truthy)
                || entry.get("made").is_some_and(truthy)
                || entry["changes"].as_array().into_iter().flatten().any(|c| c["path"] == "text");
            if rtype == "Script" && changes_text {
                findings.extend(self.script_findings(&found, &record));
            }
            if rtype == "DialogueInfo" {
                infos.push(key.to_lowercase());
            }
            if rtype == "Dialogue" && record.get("dialogue_type").map(str_of).as_deref() == Some("Journal") {
                journals.insert(key.to_string());
            }
            if rtype == "Landscape" {
                findings.extend(self.land_borders(key, &record));
                findings.extend(land_without_normals(key, &record));
                findings.extend(land_too_high(key, &record));
                if !has_flag(&record, "landscape_flags", "USES_VERTEX_HEIGHTS_AND_NORMALS") {
                    findings.extend(land_loses_heights(key, &record, self.earlier_land_has_heights(key)));
                }
            }
            if rtype == "Cell" {
                findings.extend(cell_flags_corrupt(key, &record));
            }
            if rtype == "PathGrid" {
                let grid = record.get("data").and_then(|d| d.get("grid")).filter(|g| truthy(g)).cloned().unwrap_or(json!([0, 0]));
                let at = grid.as_array().map(|g| g.iter().map(num).collect::<Vec<_>>()).unwrap_or_default();
                let cell = if at == [0.0, 0.0] {
                    format!("int:{}", if record.get("cell").is_some_and(truthy) { text(record.get("cell")) } else { key.to_string() })
                } else {
                    format!("({}, {})", str_of(&grid[0]), str_of(&grid[1]))
                };
                let view = self.pathgrid_view(&cell);
                let points = view["points"].as_array().cloned().unwrap_or_default();
                let edges = view["edges"].as_array().cloned().unwrap_or_default();
                findings.extend(path_grid("PGRD", key, &points, &edges));
                if !cell.starts_with("int:")
                    && let Some(heights) = view.get("grid").and_then(|g| self.land(g))
                {
                    findings.extend(fix_invalid_points("PGRD", key, &points, &heights));
                }
                if let Some(name) = cell.strip_prefix("int:")
                    && let Some(found) = self.find("CELL", name, None)
                {
                    let cell_rec = found.record();
                    if has_flag(cell_rec, "data.flags", "HAS_WATER") {
                        findings.extend(under_water("PGRD", key, &points, num(&cell_rec["water_height"])));
                    }
                }
            }
        }
        // References the patch places, or gives another object, naming one nothing defines.
        let objects = object_tags();
        for new in self.queue.new_refs() {
            let name = new.fields.get(&"id".to_string()).map(|v| text(Some(v))).unwrap_or_default();
            if !name.is_empty() && !exists(&objects, &name) {
                findings.push(finding("error", "Reference", "CELL", &new.cell, &new.uid, format!("places {name}, which no plugin defines")));
            }
            findings.extend(self.trap_and_soul(&new.cell, &new.uid, |f| new.fields.get(&f.to_string()).map(|v| text(Some(v))).unwrap_or_default()));
        }
        for edit in self.queue.ref_edits() {
            let name = edit.changes.get(&"id".to_string()).map(|v| text(Some(v))).unwrap_or_default();
            if !name.is_empty() && !exists(&objects, &name) {
                findings.push(finding("error", "Reference", "CELL", &edit.cell, &format!("{}#{}", edit.origin, edit.refr_index), format!("becomes {name}, which no plugin defines")));
            }
            findings.extend(self.trap_and_soul(&edit.cell, &format!("{}#{}", edit.origin, edit.refr_index), |f| edit.changes.get(&f.to_string()).map(|v| text(Some(v))).unwrap_or_default()));
            // A scale the patch leaves as it is, outside what the game keeps.
            if !edit.changes.get(&"scale".to_string()).is_some_and(|v| !v.is_null())
                && let Some(found) = self.session.find_ref(&edit.cell, &edit.origin, edit.refr_index, None)
                && let Some(w) = scale_outside(&edit.cell, &format!("{}#{}", edit.origin, edit.refr_index), found.reference.get("scale").and_then(Value::as_f64))
            {
                findings.push(w);
            }
            // A save's disabled flag the patch writes back with the reference.
            if let Some(found) = self.session.find_ref(&edit.cell, &edit.origin, edit.refr_index, None)
                && let Some(w) = save_flag(&edit.cell, &format!("{}#{}", edit.origin, edit.refr_index), &found.reference)
            {
                findings.push(w);
            }
            // A deletion sticks (`ordercore::refs`): the patch's record edits a hidden object.
            if !edit.changes.get(&"deleted".to_string()).is_some_and(truthy)
                && let Some(found) = self.session.find_ref(&edit.cell, &edit.origin, edit.refr_index, None)
                && found.reference.get("deleted").is_some_and(truthy)
            {
                findings.push(finding(
                    "warning",
                    "Reference",
                    "CELL",
                    &edit.cell,
                    &format!("{}#{}", edit.origin, edit.refr_index),
                    format!("is deleted by {}; the patch's change has no effect (a deletion stands)", found.winner),
                ));
            }
        }
        findings.extend(npc_twice(&self.npc_placements()));
        let mut topics: BTreeMap<String, HashSet<String>> = BTreeMap::new();
        if !infos.is_empty() {
            let owner = self.info_topics(&infos);
            for info in infos {
                if let Some(t) = owner.get(&info) {
                    topics.entry(t.clone()).or_default().insert(info);
                }
            }
        }
        let all: BTreeSet<String> = topics.keys().cloned().chain(journals).collect();
        for topic in all {
            if let Ok(read) = self.topic(&topic) {
                let touched = topics.get(&topic).cloned().unwrap_or_default();
                findings.extend(dialogue_chain(&read, &touched));
                if read["type"] == "Journal" {
                    findings.extend(journal(&read));
                }
            }
        }
        json!({"findings": findings, "checked": checked})
    }
}

#[cfg(test)]
mod sound_tests {
    use super::*;

    fn messages(found: &[Value]) -> Vec<String> {
        found.iter().map(|f| format!("{} {}", str_of(&f["level"]), str_of(&f["message"]))).collect()
    }

    #[test]
    fn a_voice_file_is_found_as_its_mp3_and_checked_once_opened() {
        let have = |p: &str| p == "sound/vo/d/m/hlo_dm001.mp3" || p == "sound/fx/quiet.wav";
        let problem = |p: &str| if p.contains("quiet") { Some(("warning", "is silent".to_string())) } else { None };
        let info = json!({"sound_path": "Vo\\d\\m\\Hlo_DM001.wav", "data": {"dialogue_type": "Voice"}});
        assert!(record_checks("INFO", "1", "DialogueInfo", &info, Some(&have), Some(&problem), None).is_empty());
        let missing = json!({"sound_path": "Vo\\d\\m\\none.wav", "data": {"dialogue_type": "Voice"}});
        let found = messages(&record_checks("INFO", "2", "DialogueInfo", &missing, Some(&have), Some(&problem), None));
        assert_eq!(found, vec!["error Vo\\d\\m\\none.wav is in no data folder or archive".to_string()]);
        let quiet = json!({"sound_path": "Fx\\quiet.wav"});
        let found = messages(&record_checks("SOUN", "q", "Sound", &quiet, Some(&have), Some(&problem), None));
        assert_eq!(found, vec!["warning Fx\\quiet.wav is silent".to_string()]);
    }

    #[test]
    fn a_voice_response_with_no_file_is_warned_of_and_a_topic_response_is_not() {
        let voice = json!({"sound_path": "", "data": {"dialogue_type": "Voice"}});
        let found = messages(&record_checks("INFO", "1", "DialogueInfo", &voice, None, None, None));
        assert_eq!(found, vec!["warning a voice response with no file".to_string()]);
        let topic = json!({"data": {"dialogue_type": "Topic"}});
        assert!(record_checks("INFO", "2", "DialogueInfo", &topic, None, None, None).is_empty());
    }

    /// What the Construction Set repairs or refuses on load: an item count of 0, a script on
    /// ammunition, a response over 512 characters.
    #[test]
    fn what_the_construction_set_repairs_on_load() {
        let npc = json!({"name": "N", "inventory": [[0, "gold_001"], [-3, "iron dagger"], [2, "bread"]]});
        let found = messages(&record_checks("NPC_", "n", "Npc", &npc, None, None, None));
        assert_eq!(found.iter().filter(|m| m.contains("count of 0")).count(), 1, "{found:?}");
        assert!(found.iter().any(|m| m.contains("gold_001 has a count of 0")));
        let arrow = json!({"name": "A", "script": "boom", "data": {"weapon_type": "Arrow"}});
        assert!(messages(&record_checks("WEAP", "a", "Weapon", &arrow, None, None, None)).iter().any(|m| m.contains("script on ammunition")));
        let sword = json!({"name": "S", "script": "boom", "data": {"weapon_type": "LongBladeOneHand"}});
        assert!(!messages(&record_checks("WEAP", "s", "Weapon", &sword, None, None, None)).iter().any(|m| m.contains("ammunition")));
        let long = json!({"text": "x".repeat(513), "data": {"dialogue_type": "Topic"}});
        assert_eq!(messages(&record_checks("INFO", "1", "DialogueInfo", &long, None, None, None)), vec!["warning the response is 513 characters: the game reads all of it, but the Construction Set warns past 512 on load and cuts it to 512 if the response is edited there".to_string()]);
        let named = json!({"id": "a_very_long_id_for_an_npc", "name": "N"});
        assert!(messages(&record_checks("NPC_", "n2", "Npc", &named, None, None, None)).iter().any(|m| m.contains("holds 23")));
        let short = json!({"id": "fargoth", "name": "A very long name that is fine"});
        assert!(!messages(&record_checks("NPC_", "n3", "Npc", &short, None, None, None)).iter().any(|m| m.contains("23")));
        let thrown = json!({"name": "T", "script": "boom", "data": {"weapon_type": "MarksmanThrown"}});
        assert!(messages(&record_checks("WEAP", "t", "Weapon", &thrown, None, None, None)).iter().any(|m| m.contains("script on ammunition")));
        let fx = |m: &str, r: &str| json!({"magic_effect": m, "range": r, "min_magnitude": 1, "max_magnitude": 1});
        let ench = json!({"data": {"enchant_type": "ConstantEffect"}, "effects": [fx("FortifyHealth", "OnSelf"), fx("SoulTrap", "OnSelf"), fx("Shield", "OnTouch")]});
        let found = messages(&record_checks("ENCH", "e", "Enchanting", &ench, None, None, None));
        assert!(found.iter().any(|m| m.contains("SoulTrap cannot be a constant effect")) && found.iter().any(|m| m.contains("Shield on a constant effect is not on Self")), "{found:?}");
        assert_eq!(cast_fits("ARMO", &json!({}), "CastOnce"), Err("armor and clothing take an enchantment cast when used or a constant effect"));
        assert!(cast_fits("CLOT", &json!({}), "ConstantEffect").is_ok());
        assert!(cast_fits("BOOK", &json!({"data": {"book_type": "Scroll"}}), "CastOnce").is_ok());
        assert!(cast_fits("BOOK", &json!({"data": {"book_type": "Book"}}), "CastOnce").is_err());
        assert!(cast_fits("WEAP", &json!({"data": {"weapon_type": "LongBladeOneHand"}}), "CastWhenUsed").is_ok());
        assert!(cast_fits("WEAP", &json!({"data": {"weapon_type": "Arrow"}}), "CastWhenUsed").is_err());
        assert!(cast_fits("WEAP", &json!({"data": {"weapon_type": "Arrow"}}), "CastOnStrike").is_ok());
        assert!(cast_fits("WEAP", &json!({}), "CastOnce").is_err());
        assert!(path_grid("PGRD", "c", &[], &[]).iter().any(|f| str_of(&f["message"]) == "the path grid is empty"));
        // A point with more than 255 links: an error in a patch's grid, a warning in a loaded one.
        let pts: Vec<Value> = (0..300).map(|i| json!([i * 10, 0, 0])).collect();
        let fan = |n: usize| -> Vec<Value> { (1..=n).map(|b| json!([0, b])).collect() };
        let sev = |v: Vec<Value>| v.iter().filter(|f| str_of(&f["message"]).contains("links:")).map(|f| str_of(&f["level"])).collect::<Vec<_>>();
        assert_eq!(sev(path_grid("PGRD", "c", &pts, &fan(256))), vec!["error".to_string()]);
        assert!(sev(path_grid("PGRD", "c", &pts, &fan(255))).is_empty());
        assert_eq!(sev(path_grid_limits("PGRD", "c", &pts, &fan(256), "warning")), vec!["warning".to_string()]);
        let many: Vec<Value> = vec![json!([0, 0, 0]); 65536];
        assert!(path_grid_limits("PGRD", "c", &many, &[], "error").iter().any(|f| str_of(&f["message"]).contains("16 bits")));
        assert!(path_grid_limits("PGRD", "c", &many[..65535], &[], "error").is_empty());
        // "Fix invalid points": an interior's points under its water are removed.
        let msg = |v: Vec<Value>| v.iter().map(|f| str_of(&f["message"])).collect::<Vec<_>>();
        let flat = vec![vec![100.0; 65]; 65];
        assert_eq!(
            msg(fix_invalid_points("PGRD", "c", &[json!([100, 100, 80]), json!([100, 100, 100])], &flat)),
            vec!["point 0 is 20 units under the land: the Construction Set's Fix invalid points raises it to the land + 5 (105)".to_string()]
        );
        let wet = msg(under_water("PGRD", "c", &[json!([0, 0, -10]), json!([0, 0, 10])], 0.0));
        assert_eq!(wet.len(), 1, "{wet:?}");
        assert!(wet[0].starts_with("point 0 is under the cell's water (0)"));
        let body = |race: &str, part: &str, flags: &str| json!({"race": race, "flags": "", "data": {"part": part, "bodypart_type": "Skin", "vampire": false, "flags": flags}});
        assert_eq!(skin_slot("b_n_dark elf_m_neck", &body("Dark Elf", "Neck", "")), Some(("dark elf".into(), false, false, "Neck".into())));
        assert_eq!(skin_slot("b_n_dark elf_f_neck", &body("Dark Elf", "Neck", "FEMALE")).map(|s| s.1), Some(true));
        assert!(skin_slot("b_n_dark elf_m_head_01", &body("Dark Elf", "Head", "")).is_none());
        assert!(skin_slot("b_n_dark elf_m_hand.1st", &body("Dark Elf", "Hand", "")).is_none());
        let book = json!({"name": "B", "text": "y".repeat(29001)});
        assert!(messages(&record_checks("BOOK", "b", "Book", &book, None, None, None)).iter().any(|m| m.contains("over 29000")));
        let spell = json!({"name": "S", "effects": [{"min_magnitude": 10, "max_magnitude": 5}, {"min_magnitude": 1, "max_magnitude": 1}]});
        let found = messages(&record_checks("SPEL", "s", "Spell", &spell, None, None, None));
        assert_eq!(found.iter().filter(|m| m.contains("below the minimum")).count(), 1, "{found:?}");
        let ok = json!({"text": "x".repeat(512), "data": {"dialogue_type": "Topic"}});
        assert!(record_checks("INFO", "2", "DialogueInfo", &ok, None, None, None).is_empty());
    }
}

#[cfg(test)]
mod dialogue_tests {
    use super::*;

    /// The game loads a journal's duplicates and uses the first in the topic's order: warnings, naming it.
    #[test]
    fn journal_duplicates_are_warnings_naming_the_one_the_game_uses() {
        let row = |id: &str, quest: &str, d: i64| json!({"id": id, "quest": quest, "disposition": d, "text": "Said."});
        let topic = json!({"id": "Q1", "responses": [row("n1", "Name", 0), row("s10", "", 10), row("n2", "Name", 0), row("s10b", "", 10), row("s20", "", 20)]});
        let found = journal(&topic);
        assert_eq!(found.len(), 2);
        assert!(found.iter().all(|f| f["level"] == "warning"));
        let said: Vec<String> = found.iter().map(|f| str_of(&f["message"])).collect();
        assert!(said[0].contains("more than one quest name") && said[0].contains("(n1)"), "{said:?}");
        assert!(said[1].contains("index 10 twice (s10, s10b)") && said[1].contains("the game uses s10"), "{said:?}");
        // Nothing wrong: nothing said.
        assert!(journal(&json!({"id": "Q2", "responses": [row("n", "Name", 0), row("s", "", 10)]})).is_empty());
    }

    /// Only PNAM places a response: first read, an unknown one goes last; a later plugin's change, to the top.
    #[test]
    fn a_lost_place_is_worded_as_the_game_treats_it() {
        let touched: HashSet<String> = ["x".to_string(), "y".to_string()].into_iter().collect();
        let topic = json!({"id": "t", "responses": [
            {"id": "x", "orphan": true},
            {"id": "y", "orphan": true, "orphanTop": true},
            {"id": "z", "orphan": false},
        ]});
        let found = dialogue_chain(&topic, &touched);
        assert_eq!(found.len(), 2);
        assert!(str_of(&found[0]["message"]).ends_with("the game reads it last"));
        assert!(str_of(&found[1]["message"]).ends_with("the game moves it to the top of the topic"));
    }
}

#[cfg(test)]
mod world_tests {
    use super::*;
    use crate::queue::PatchQueue;
    use crate::session::Session;

    fn messages(found: &[Value]) -> Vec<String> {
        found.iter().map(|f| str_of(&f["message"])).collect()
    }

    /// A load order over records in memory, and how many times the cells were read (by tag or whole).
    fn plugin_session(plugins: Vec<(&str, Vec<&str>, Vec<Value>)>) -> (Session, std::sync::Arc<std::sync::atomic::AtomicUsize>) {
        use std::sync::atomic::{AtomicUsize, Ordering};
        // (name, masters, records)
        let by: HashMap<String, (Vec<String>, Vec<Value>)> =
            plugins.iter().map(|(n, m, r)| (n.to_string(), (m.iter().map(|x| x.to_string()).collect(), r.clone()))).collect();
        let all = by.clone();
        let paths = plugins.iter().map(|(n, _, _)| (n.to_string(), std::path::PathBuf::from(n))).collect();
        let cell_reads = std::sync::Arc::new(AtomicUsize::new(0));
        let (by_reads, all_reads) = (cell_reads.clone(), cell_reads.clone());
        let header = |masters: &[String]| json!({"type": "Header", "masters": masters.iter().map(|m| json!([m, 0])).collect::<Vec<_>>()});
        let session = Session::with_reader(
            paths,
            Box::new(move |path, tag| {
                let (masters, records) = &by[&path.file_name().unwrap().to_string_lossy().to_string()];
                if tag == "TES3" {
                    return Ok(vec![json!({"type": "Header", "masters": masters.iter().map(|m| json!([m, 0])).collect::<Vec<_>>()})]);
                }
                if tag == "CELL" {
                    by_reads.fetch_add(1, Ordering::SeqCst);
                }
                let want = crate::key::type_of(tag);
                Ok(records.iter().filter(|r| Some(r["type"].as_str().unwrap_or("")) == want).cloned().collect())
            }),
        )
        .with_read_all(Box::new(move |path| {
            let (masters, records) = &all[&path.file_name().unwrap().to_string_lossy().to_string()];
            // The Use Report reads every record; the cells it hands over are not the cells Verify reads.
            let mut out = vec![header(masters)];
            out.extend(records.iter().cloned());
            let _ = &all_reads;
            Ok(out)
        }));
        (session, cell_reads)
    }

    fn new_ref(cell: &str, uid: &str, id: &str) -> crate::queue::NewRef {
        crate::queue::NewRef {
            cell: cell.into(),
            uid: uid.into(),
            fields: crate::queue::Fields::from_object(&json!({"id": id})),
            base_plugin: String::new(),
            plugins: Vec::new(),
            tag: String::new(),
        }
    }

    fn cell(name: &str, refs: Vec<Value>) -> Value {
        json!({"type": "Cell", "name": name, "data": {"flags": "IS_INTERIOR", "grid": [0, 0]}, "references": refs})
    }

    fn placed(mast: i64, index: i64, id: &str, deleted: bool) -> Value {
        json!({"mast_index": mast, "refr_index": index, "id": id, "deleted": deleted})
    }

    fn npc(id: &str) -> Value {
        json!({"type": "Npc", "id": id, "name": id})
    }

    fn world() -> Vec<(&'static str, Vec<&'static str>, Vec<Value>)> {
        let base = vec![
            npc("fargoth"),
            npc("ravirr"),
            npc("solo"),
            npc("ghosted"),
            json!({"type": "Creature", "id": "rat", "name": "Rat"}),
            cell("Seyda Neen", vec![placed(0, 1, "fargoth", false), placed(0, 2, "rat", false), placed(0, 3, "fargoth", false), placed(0, 9, "rat", false)]),
            cell("Balmora", vec![placed(0, 4, "ravirr", false), placed(0, 6, "ghosted", false), placed(0, 7, "ghosted", false), placed(0, 8, "solo", false)]),
            cell("Vivec", vec![placed(0, 5, "ravirr", false)]),
        ];
        // The mod gives reference 1 another version (not a third NPC), and deletes the second ghosted.
        let modded = vec![cell("Seyda Neen", vec![placed(1, 1, "fargoth", false)]), cell("Balmora", vec![placed(1, 7, "ghosted", true)])];
        vec![("Base.esm", vec![], base), ("Mod.esp", vec!["Base.esm"], modded)]
    }

    #[test]
    fn the_patch_placing_an_npc_a_master_places_already_is_warned_of() {
        let (session, _) = plugin_session(world());
        let mut queue = PatchQueue::new();
        queue.add_new_ref(new_ref("Vivec", "n1", "ravirr"));
        queue.add_new_ref(new_ref("Elsewhere", "n2", "ghosted"));
        queue.add_new_ref(new_ref("Elsewhere", "n3", "fargoth"));
        let ed = Editor::new(session, queue, None);
        let found = npc_twice(&ed.npc_placements());
        let said = messages(&found);
        assert_eq!(found.len(), 3, "{said:?}");
        // fargoth: references 1 and 3 (reference 1 has a second version, not a third reference) and the patch's.
        let fargoth = said.iter().find(|m| m.starts_with("the NPC fargoth")).unwrap();
        assert!(fargoth.starts_with("the NPC fargoth is placed 3 times (in Seyda Neen x2, Elsewhere)"), "{said:?}");
        assert!(fargoth.contains("This npc \"fargoth\" has already been used. Only the first reference will be used."), "{said:?}");
        assert!(fargoth.contains("only one of them is used"), "{said:?}");
        let ravirr = said.iter().find(|m| m.starts_with("the NPC ravirr")).unwrap();
        assert!(ravirr.starts_with("the NPC ravirr is placed 3 times (in Balmora, Vivec x2)"), "{said:?}");
        // ghosted: reference 7 is deleted by the mod, so it is reference 6 and the patch's.
        assert!(said.iter().any(|m| m.starts_with("the NPC ghosted is placed 2 times (in Balmora, Elsewhere)")), "{said:?}");
        assert!(found.iter().all(|f| f["tag"] == "NPC_" && f["level"] == "warning"));
        assert_eq!(ed.verify(None)["findings"].as_array().unwrap().iter().filter(|f| f["tag"] == "NPC_").count(), 3);
    }

    /// One `WEAP` record's bytes: its id and a 32-byte `WPDT` with the type word at offset 8.
    fn weap_bytes(id: &str, kind: u16) -> Vec<u8> {
        let mut name = id.as_bytes().to_vec();
        name.push(0);
        let mut wpdt = vec![0u8; 32];
        wpdt[8..10].copy_from_slice(&kind.to_le_bytes());
        let mut body = Vec::new();
        for (tag, data) in [(b"NAME", name), (b"WPDT", wpdt)] {
            body.extend_from_slice(tag);
            body.extend_from_slice(&(data.len() as u32).to_le_bytes());
            body.extend_from_slice(&data);
        }
        let mut out = b"WEAP".to_vec();
        out.extend_from_slice(&(body.len() as u32).to_le_bytes());
        out.extend_from_slice(&[0u8; 8]);
        out.extend_from_slice(&body);
        out
    }

    #[test]
    fn a_weapon_type_the_game_cannot_handle_is_read_from_the_file_and_warned_of() {
        let dir = std::env::temp_dir().join(format!("wg_weapon_types_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("Weapons.esp");
        let kinds = [("w_ok", 5u16), ("w_forced", 20), ("w_crash", 200), ("w_wide", 300)];
        std::fs::write(&path, kinds.iter().flat_map(|(id, k)| weap_bytes(id, *k)).collect::<Vec<u8>>()).unwrap();
        // The typed record reads every one of them as a type the crate knows (0 for what it cannot name).
        let records: Vec<Value> = kinds.iter().map(|(id, _)| json!({"type": "Weapon", "id": id, "name": id, "data": {"weapon_type": "ShortBladeOneHand"}})).collect();
        let session = Session::with_reader(
            vec![("Weapons.esp".to_string(), path.clone())],
            Box::new(move |_, tag| {
                if tag == "TES3" {
                    return Ok(vec![json!({"type": "Header", "masters": []})]);
                }
                Ok(if tag == "WEAP" { records.clone() } else { Vec::new() })
            }),
        );
        let mut queue = PatchQueue::new();
        for (id, _) in kinds {
            queue.add_whole(crate::queue::Selection { plugin: "Weapons.esp".into(), record_type: "Weapon".into(), key: id.into() });
        }
        let ed = Editor::new(session, queue, None);
        let report = ed.verify(None);
        let found: Vec<&Value> = report["findings"].as_array().unwrap().iter().filter(|f| str_of(&f["message"]).starts_with("weapon type")).collect();
        let said = |id: &str| found.iter().find(|f| f["id"] == id).map(|f| str_of(&f["message"]));
        assert_eq!(said("w_ok"), None, "{found:?}");
        assert_eq!(said("w_forced").as_deref(), Some("weapon type 20: the game and the Construction Set force it to ShortBladeOneHand"));
        let crash = "the game reads it as a negative type and indexes its tables out of range: likely a crash when it hits";
        assert_eq!(said("w_crash"), Some(format!("weapon type 200: {crash}")));
        assert_eq!(said("w_wide"), Some(format!("weapon type 300: {crash}")));
        assert!(found.iter().all(|f| f["level"] == "warning" && f["tag"] == "WEAP"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_raw_weapon_type_is_the_word_at_offset_8_of_wpdt() {
        let mut file = weap_bytes("a", 13);
        file.extend(weap_bytes("B", 14));
        file.extend(weap_bytes("a", 127));
        let types = crate::session::weapon_types_of(&file);
        assert_eq!((types["a"], types["b"]), (127, 14), "the last of an id counts, ids in lower case");
        assert!(weapon_type("x", 13).is_none() && weapon_type("x", 0).is_none());
        assert!(str_of(&weapon_type("x", 14).unwrap()["message"]).ends_with("force it to ShortBladeOneHand"));
        assert!(str_of(&weapon_type("x", 127).unwrap()["message"]).ends_with("force it to ShortBladeOneHand"));
        assert!(str_of(&weapon_type("x", 128).unwrap()["message"]).contains("likely a crash"));
    }

    #[test]
    fn the_winner_is_named_when_every_reference_is_in_one_cell() {
        let (session, _) = plugin_session(world());
        let mut queue = PatchQueue::new();
        queue.add_new_ref(new_ref("Seyda Neen", "n1", "fargoth"));
        let ed = Editor::new(session, queue, None);
        let said = messages(&npc_twice(&ed.npc_placements()));
        assert_eq!(said.len(), 1, "{said:?}");
        assert!(said[0].starts_with("the NPC fargoth is placed 3 times (in Seyda Neen x3)"), "{said:?}");
        assert!(said[0].ends_with("the first one in load order, Base.esm#1, is the one used"), "{said:?}");
    }

    #[test]
    fn an_npc_doubled_in_the_masters_but_not_touched_by_the_patch_is_not_warned_of() {
        let (session, _) = plugin_session(world());
        let mut queue = PatchQueue::new();
        // The patch places an NPC nothing else places (and a creature, which is not looked at).
        queue.add_new_ref(new_ref("Elsewhere", "n1", "solo"));
        queue.add_new_ref(new_ref("Elsewhere", "n2", "rat"));
        let ed = Editor::new(session, queue, None);
        let said = messages(&npc_twice(&ed.npc_placements()));
        // solo is in Balmora already, so it is the one warning; fargoth, ravirr and ghosted are not touched.
        assert_eq!(said.len(), 1, "{said:?}");
        assert!(said[0].starts_with("the NPC solo is placed 2 times"), "{said:?}");
        let findings = ed.verify(None);
        assert_eq!(findings["findings"].as_array().unwrap().iter().filter(|f| f["tag"] == "NPC_").count(), 1);
    }

    #[test]
    fn a_patch_with_no_npc_reference_reads_no_cell() {
        let (session, reads) = plugin_session(world());
        let ed = Editor::new(session, PatchQueue::new(), None);
        assert!(ed.npc_placements().is_empty());
        assert!(ed.verify(None)["findings"].as_array().unwrap().iter().all(|f| f["tag"] != "NPC_"));
        // A reference to a creature is no NPC either.
        let (session, reads2) = plugin_session(world());
        let mut queue = PatchQueue::new();
        queue.add_new_ref(new_ref("Vivec", "n1", "rat"));
        let ed = Editor::new(session, queue, None);
        assert!(ed.npc_placements().is_empty());
        assert_eq!(reads.load(std::sync::atomic::Ordering::SeqCst) + reads2.load(std::sync::atomic::Ordering::SeqCst), 0, "a cell was read");
    }

    /// The same, from files on disk and a use index: the cells that place the NPC are found in the index.
    #[test]
    fn the_use_index_finds_the_cells_that_place_the_npc() {
        let dir = std::env::temp_dir().join(format!("wg-npc-index-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut head = crate::blank::blank("Header").unwrap();
        head["masters"] = json!([]);
        let mut cells = Vec::new();
        for (name, refs) in [("Balmora", vec![placed(0, 4, "ravirr", false)]), ("Vivec", vec![placed(0, 5, "ravirr", false)]), ("Ald-ruhn", vec![placed(0, 6, "other", false)])] {
            let mut c = crate::blank::blank("Cell").unwrap();
            c["name"] = json!(name);
            c["data"]["flags"] = json!("IS_INTERIOR");
            c["references"] = Value::Array(refs.into_iter().map(|mut r| {
                r.as_object_mut().unwrap().remove("deleted");
                r["translation"] = json!([0.0, 0.0, 0.0]);
                r["rotation"] = json!([0.0, 0.0, 0.0]);
                r["temporary"] = json!(true);
                r
            }).collect());
            cells.push(c);
        }
        let mut records = vec![head, crate::blank::blank("Npc").unwrap(), crate::blank::blank("Npc").unwrap()];
        records[1]["id"] = json!("ravirr");
        records[2]["id"] = json!("other");
        records.extend(cells);
        let path = dir.join("Base.esm");
        std::fs::write(&path, crate::plugin::records_bytes(&Value::Array(records).to_string()).unwrap()).unwrap();
        let cache = std::sync::Arc::new(crate::cache::Cache::new(dir.join("uses.db"), "test", crate::cache::MAX_BYTES));
        crate::uses::index_plugin(&cache, &path).unwrap();
        let session = Session::new(vec![("Base.esm".into(), path)]);
        session.set_use_index(cache);
        let (uses, source) = session.uses_of("Npc", "ravirr");
        assert_eq!(source, "use index");
        assert_eq!(uses.iter().filter(|u| u.record_type == "Cell").count(), 2);
        let mut queue = PatchQueue::new();
        queue.add_new_ref(new_ref("Elsewhere", "n1", "ravirr"));
        let ed = Editor::new(session, queue, None);
        let said = messages(&npc_twice(&ed.npc_placements()));
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(said.len(), 1, "{said:?}");
        assert!(said[0].starts_with("the NPC ravirr is placed 3 times (in Balmora, Vivec, Elsewhere)"), "{said:?}");
    }

    /// Script Edit warns of an id nothing places, from the use index, counting the patch's own references.
    #[test]
    fn script_edit_warns_of_a_reference_nothing_places() {
        let dir = std::env::temp_dir().join(format!("wg-script-placed-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut head = crate::blank::blank("Header").unwrap();
        head["masters"] = json!([]);
        let mut c = crate::blank::blank("Cell").unwrap();
        c["name"] = json!("Balmora");
        c["data"]["flags"] = json!("IS_INTERIOR");
        let mut r = placed(0, 4, "placed_npc", false);
        r.as_object_mut().unwrap().remove("deleted");
        r["translation"] = json!([0.0, 0.0, 0.0]);
        r["rotation"] = json!([0.0, 0.0, 0.0]);
        r["temporary"] = json!(true);
        c["references"] = json!([r]);
        let mut records = vec![head];
        for id in ["placed_npc", "lonely_npc", "patch_npc"] {
            let mut n = crate::blank::blank("Npc").unwrap();
            n["id"] = json!(id);
            records.push(n);
        }
        let mut script = crate::blank::blank("Script").unwrap();
        script["id"] = json!("my_script");
        records.push(script);
        records.push(c);
        let path = dir.join("Base.esm");
        std::fs::write(&path, crate::plugin::records_bytes(&Value::Array(records).to_string()).unwrap()).unwrap();
        let cache = std::sync::Arc::new(crate::cache::Cache::new(dir.join("uses.db"), "test", crate::cache::MAX_BYTES));
        crate::uses::index_plugin(&cache, &path).unwrap();
        let session = Session::new(vec![("Base.esm".into(), path)]);
        session.set_use_index(cache);
        let mut queue = PatchQueue::new();
        queue.add_new_ref(new_ref("Balmora", "n1", "patch_npc"));
        let ed = Editor::new(session, queue, None);
        let found = ed.find("SCPT", "my_script", None).unwrap();
        let said = |text: &str| -> Vec<String> {
            let view = ed.script_view(&found, Some(&format!("begin my_script\n{text}\nend"))).unwrap();
            view["findings"].as_array().unwrap().iter().map(|f| f["message"].as_str().unwrap().to_string()).filter(|m| m.contains("placed in the world")).collect()
        };
        let refuses = |id: &str| format!("the Construction Set refuses this: {id} has no reference placed in the world (in the game the whole script stops working when a reference it names is not there)");
        assert!(said("StartCombat placed_npc").is_empty(), "a reference in a cell");
        assert!(said("StartCombat patch_npc").is_empty(), "a reference the patch places");
        assert_eq!(said("StartCombat lonely_npc"), vec![refuses("lonely_npc")]);
        assert!(said("StartCombat Player").is_empty());
        assert!(said("Player->Disable\nplaced_npc->Disable").is_empty());
        assert_eq!(said("lonely_npc->Disable\nlonely_npc->Enable"), vec![refuses("lonely_npc"), refuses("lonely_npc")]);
        assert!(said("StartCombat no_such_record").is_empty(), "an id with no record is the compiler's to refuse");
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn fx(id: &str, range: &str, lo: i64, hi: i64, duration: i64) -> Value {
        json!({"magic_effect": id, "range": range, "min_magnitude": lo, "max_magnitude": hi, "duration": duration})
    }

    #[test]
    fn an_effect_with_no_magnitude_or_no_duration_is_reset_by_the_construction_set() {
        // From the Construction Set's own table (no MGEF records to read).
        let potion = json!({"name": "P", "effects": [fx("Recall", "OnSelf", 5, 9, 30), fx("FortifyHealth", "OnSelf", 5, 9, 30), fx("Lock", "OnTouch", 40, 40, 7)]});
        let found = messages(&record_checks("ALCH", "p", "Alchemy", &potion, None, None, None));
        assert_eq!(found.len(), 3, "{found:?}");
        assert_eq!(found[0], "Recall has no magnitude, but this one has 5 to 9: the Construction Set sets it to 1 when it loads the plugin");
        assert_eq!(found[1], "Recall has no duration, but this one has 30: the Construction Set sets it to 1 when it loads the plugin");
        assert!(found[2].starts_with("Lock has no duration, but this one has 7"), "{found:?}");
        // An effect that already holds 1 is left alone, as is one with a magnitude and a duration.
        let fine = json!({"name": "P", "effects": [fx("Recall", "OnSelf", 1, 1, 1), fx("FortifyHealth", "OnSelf", 5, 9, 30)]});
        assert!(record_checks("ALCH", "p", "Alchemy", &fine, None, None, None).is_empty());
        // Enchantments too, of any cast.
        let ench = json!({"data": {"enchant_type": "CastOnce"}, "effects": [fx("Paralyze", "OnTouch", 3, 3, 4)]});
        let found = messages(&record_checks("ENCH", "e", "Enchanting", &ench, None, None, None));
        assert_eq!(found, vec!["Paralyze has no magnitude, but this one has 3 to 3: the Construction Set sets it to 1 when it loads the plugin".to_string()]);
        // A spell's effects too (`a_spells_effects_are_changed_as_the_construction_set_loads_them`).
        let spell = json!({"name": "S", "effects": [fx("Paralyze", "OnTouch", 3, 3, 4)]});
        let found = messages(&record_checks("SPEL", "s", "Spell", &spell, None, None, None));
        assert_eq!(found, vec!["Paralyze has no magnitude, but this one has 3 to 3: the Construction Set sets it to 1 when it loads the plugin".to_string()]);
        // An ingredient has no effect fields to force: nothing.
        let ingredient = json!({"name": "I", "effects": [fx("Paralyze", "OnTouch", 3, 3, 4)]});
        assert!(record_checks("INGR", "i", "Ingredient", &ingredient, None, None, None).is_empty());
    }

    fn spell_of(spell_type: &str, effects: Vec<Value>) -> Value {
        json!({"name": "S", "data": {"spell_type": spell_type}, "effects": effects})
    }

    #[test]
    fn a_spells_effects_are_changed_as_the_construction_set_loads_them() {
        let spell_checks = |spell: &Value, lookup: Option<EffectLookup>| messages(&record_checks("SPEL", "s", "Spell", spell, None, None, lookup));
        // No magnitude and no duration, as for a potion.
        let found = spell_checks(&spell_of("Spell", vec![fx("Recall", "OnSelf", 5, 9, 30)]), None);
        assert_eq!(found.len(), 2, "{found:?}");
        assert!(found[0].starts_with("Recall has no magnitude") && found[1].starts_with("Recall has no duration"), "{found:?}");
        // An ability, a blight, a disease or a curse: range Self, area 0.
        for t in ["Ability", "Blight", "Disease", "Curse"] {
            let mut e = fx("FortifyHealth", "OnTouch", 5, 5, 1);
            e["area"] = json!(10);
            let found = spell_checks(&spell_of(t, vec![e]), None);
            assert_eq!(found.len(), 1, "{t}: {found:?}");
            assert!(found[0].contains("sets it to Self and the area to 0"), "{found:?}");
            let on_self = spell_checks(&spell_of(t, vec![fx("FortifyHealth", "OnSelf", 5, 5, 1)]), None);
            assert!(on_self.is_empty(), "{t}: {on_self:?}");
        }
        // A spell or a power may be on Touch with an area: not changed.
        for t in ["Spell", "Power"] {
            let mut e = fx("FireDamage", "OnTouch", 5, 5, 1);
            e["area"] = json!(10);
            assert!(spell_checks(&spell_of(t, vec![e]), None).is_empty(), "{t}");
        }
    }

    #[test]
    fn a_spells_range_must_be_one_the_effect_allows_and_a_capped_effect_stops_at_100() {
        let mgef = |id: &str, flags: &str| json!({"type": "MagicEffect", "effect_id": id, "data": {"flags": flags}});
        // The records' flags say otherwise for Chameleon and Sanctuary: the Construction Set's table answers
        // (cs-ghidra/records_and_files.md 10.1), where Mark is Self only and Detect Animal too.
        let base = vec![
            mgef("FireDamage", "CAN_CAST_SELF | CAN_CAST_TOUCH | CAN_CAST_TARGET"),
            mgef("Chameleon", "CAN_CAST_SELF | UNKNOWN_CHAMELEON"),
            mgef("Charm", "CAN_CAST_TOUCH | CAN_CAST_TARGET"),
            mgef("Sanctuary", "CAN_CAST_SELF | CAN_CAST_TOUCH"),
            mgef("Mark", "CAN_CAST_SELF | CAN_CAST_TOUCH | CAN_CAST_TARGET"),
        ];
        let ed = Editor::new(plugin_session(vec![("Base.esm", vec![], base)]).0, PatchQueue::new(), None);
        let bits = ed.effect_bits_of_order();
        let lookup = |n: &str| bits.get(n).copied();
        let found = |spell: &Value| messages(&record_checks("SPEL", "s", "Spell", spell, None, None, Some(&lookup)));
        // Allowed ranges: nothing. Charm on Self, Chameleon on Touch, Sanctuary at a Target: each changed.
        assert!(found(&spell_of("Spell", vec![fx("FireDamage", "OnSelf", 5, 5, 1), fx("FireDamage", "OnTouch", 5, 5, 1), fx("FireDamage", "OnTarget", 5, 5, 1), fx("Charm", "OnTouch", 5, 5, 1), fx("Charm", "OnTarget", 5, 5, 1)])).is_empty());
        assert!(found(&spell_of("Spell", vec![fx("Chameleon", "OnTouch", 5, 5, 1), fx("Sanctuary", "OnTarget", 5, 5, 1)])).is_empty());
        let said = found(&spell_of("Spell", vec![fx("Charm", "OnSelf", 5, 5, 1), fx("Mark", "OnTouch", 1, 1, 1), fx("DetectAnimal", "OnTarget", 5, 5, 1)]));
        assert_eq!(
            said,
            vec![
                "Charm cannot be cast on Self: the Construction Set changes the range when it loads the plugin".to_string(),
                "Mark cannot be cast by Touch: the Construction Set changes the range when it loads the plugin".to_string(),
                "DetectAnimal cannot be cast at a Target: the Construction Set changes the range when it loads the plugin".to_string(),
            ]
        );
        // The same on a power; an ability's range is Self whatever the effect allows (so one warning, not two).
        assert_eq!(found(&spell_of("Power", vec![fx("Charm", "OnSelf", 5, 5, 1)])).len(), 1);
        assert_eq!(found(&spell_of("Ability", vec![fx("Charm", "OnTouch", 5, 5, 1)])).len(), 1);
        assert!(found(&spell_of("Ability", vec![fx("Charm", "OnSelf", 5, 5, 1)])).is_empty());
        // The 0x2000 effect: a magnitude over 100 is capped; 100 and under are left; an effect without the flag is not capped.
        let said = found(&spell_of("Spell", vec![fx("Chameleon", "OnSelf", 50, 150, 10)]));
        assert_eq!(said, vec!["Chameleon has a magnitude of 50 to 150: the Construction Set caps it at 100 when it loads the plugin".to_string()]);
        assert!(found(&spell_of("Spell", vec![fx("Chameleon", "OnSelf", 1, 100, 10), fx("FireDamage", "OnSelf", 1, 500, 10)])).is_empty());
        // A potion's effect is not capped here.
        let potion = json!({"name": "P", "effects": [fx("Chameleon", "OnSelf", 1, 500, 10)]});
        assert!(messages(&record_checks("ALCH", "p", "Alchemy", &potion, None, None, Some(&lookup))).is_empty());
        // Without the load order's records, Chameleon is the capped one.
        let said = messages(&record_checks("SPEL", "s", "Spell", &spell_of("Spell", vec![fx("Chameleon", "OnSelf", 1, 200, 10), fx("FireDamage", "OnTarget", 1, 200, 10)]), None, None, None));
        assert_eq!(said.len(), 1, "{said:?}");
    }

    #[test]
    fn the_effect_flags_come_from_the_construction_sets_table_not_the_mgef_records() {
        let mgef = |id: &str, flags: &str| json!({"type": "MagicEffect", "effect_id": id, "data": {"flags": flags}});
        let base = vec![
            mgef("Jump", "NO_MAGNITUDE | NO_DURATION | CAN_CAST_SELF"),
            mgef("Charm", "CAN_CAST_SELF"),
            mgef("Recall", "NO_MAGNITUDE | CAN_CAST_SELF"),
            mgef("FortifyHealth", "CAN_CAST_TOUCH"),
        ];
        let ed = Editor::new(plugin_session(vec![("Base.esm", vec![], base)]).0, PatchQueue::new(), None);
        let bits = ed.effect_bits_of_order();
        let lookup = |n: &str| bits.get(n).copied();
        // The Construction Set forces by its own table in memory (0x673a60), not the file's MGEF flags
        // (cs-ghidra/records_and_files.md 10.1): Jump keeps its magnitude and duration though the record says neither,
        // and Recall's duration is forced though the record leaves it.
        let potion = json!({"name": "P", "effects": [fx("Jump", "OnSelf", 2, 2, 20), fx("Recall", "OnSelf", 1, 1, 5)]});
        let found = messages(&record_checks("ALCH", "p", "Alchemy", &potion, None, None, Some(&lookup)));
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].starts_with("Recall has no duration"), "{found:?}");
        // Constant: Charm cannot be one whatever its record says; FortifyHealth and Shield can, whatever FortifyHealth's says.
        let ench = json!({"data": {"enchant_type": "ConstantEffect"}, "effects": [fx("Charm", "OnSelf", 1, 1, 1), fx("FortifyHealth", "OnSelf", 1, 1, 1), fx("Shield", "OnSelf", 1, 1, 1)]});
        let with = messages(&record_checks("ENCH", "e", "Enchanting", &ench, None, None, Some(&lookup)));
        assert_eq!(with.len(), 1, "{with:?}");
        assert!(with[0].starts_with("Charm cannot be a constant effect"), "{with:?}");
        // The same without the records.
        assert_eq!(messages(&record_checks("ENCH", "e", "Enchanting", &ench, None, None, None)), with);
    }

    #[test]
    fn the_effect_lists_match_the_table() {
        assert_eq!(NO_MAGNITUDE.len(), 52);
        assert_eq!(NO_DURATION.len(), 13);
        assert!(NO_DURATION.iter().all(|n| NO_MAGNITUDE.contains(n) || ["Lock", "Open", "Dispel"].contains(n)));
        assert_eq!(NOT_CONSTANT.len(), 143 - 122);
    }

    #[test]
    fn path_points_follow_fix_invalid_points() {
        let msg = |v: Vec<Value>| v.iter().map(|f| str_of(&f["message"])).collect::<Vec<_>>();
        let land = |h: f64| vec![vec![h; 65]; 65];
        // Land at 100: under it, raised to the land + 5; at the land or above, left alone, however high.
        let on_hill = msg(fix_invalid_points("PGRD", "c", &[json!([100, 100, -50]), json!([100, 100, 100]), json!([100, 100, 9000])], &land(100.0)));
        assert_eq!(on_hill, vec!["point 0 is 150 units under the land: the Construction Set's Fix invalid points raises it to the land + 5 (105)".to_string()]);
        // Land at -50 (under the sea): a point above the land is in the sea when it is below 0, and left alone from 0 up;
        // a point under the land is removed.
        let sea = msg(fix_invalid_points("PGRD", "c", &[json!([100, 100, -10]), json!([100, 100, 0]), json!([100, 100, 10]), json!([100, 100, -80])], &land(-50.0)));
        assert_eq!(sea.len(), 2, "{sea:?}");
        assert!(sea[0].starts_with("point 0 is in the sea") && sea[0].ends_with("Fix invalid points removes it"), "{sea:?}");
        assert!(sea[1].starts_with("point 3 is 30 units under the land, which is at or below sea level") && sea[1].ends_with("removes it"), "{sea:?}");
        // Land at 0 and a point under it: removed (the land is not above sea level).
        assert!(msg(fix_invalid_points("PGRD", "c", &[json!([0, 0, -5])], &land(0.0)))[0].ends_with("removes it"));
        // A point 10 units under the land is a warning now (it was inside the old 16 margin).
        assert_eq!(fix_invalid_points("PGRD", "c", &[json!([0, 0, 90])], &land(100.0)).len(), 1);
    }

    /// The one rule behind Verify's report and "Fix all path grids": each rule of the Construction Set's
    /// "Fix invalid points" on `fix_path_grid`, and its verdict on every point the same as the report's.
    #[test]
    fn fix_path_grid_applies_each_rule_and_agrees_with_the_report() {
        let flat = |h: f64| vec![vec![h; 65]; 65];
        let ring = |n: usize| -> Vec<[usize; 2]> { (0..n).flat_map(|i| [[i, (i + 1) % n], [(i + 1) % n, i]]).collect() };
        // Sea (land <= z < 0): removed. Under land at or below sea level: removed. Under land above it: land + 5.
        // Above the land and at or above sea level: left, however high.
        let sea = flat(-50.0);
        let pts = [[10, 10, -10], [10, 10, 0], [10, 10, 9000], [10, 10, -80], [10, 10, -50]];
        let got = fix_path_grid(&pts, &ring(5), Surface::Land(Some(&sea)));
        assert_eq!(got.points, vec![[10, 10, 0], [10, 10, 9000]], "{got:?}");
        assert_eq!((got.removed, got.raised), (3, 0));
        let hill = flat(100.0);
        let got = fix_path_grid(&[[10, 10, 50], [10, 10, 100], [10, 10, 200]], &ring(3), Surface::Land(Some(&hill)));
        assert_eq!((got.points.clone(), got.raised, got.removed), (vec![[10, 10, 105], [10, 10, 100], [10, 10, 200]], 1, 0));
        // Land at exactly 0 and a point under it: removed.
        assert_eq!(fix_path_grid(&[[1, 1, -5], [2, 2, 5]], &ring(2), Surface::Land(Some(&flat(0.0)))).removed, 1 + 1);
        // No land height: the points stay (the Construction Set warns and leaves them).
        assert_eq!(fix_path_grid(&[[1, 1, -500], [2, 2, 5]], &ring(2), Surface::Land(None)).count(), 0);
        // Interior with water: strictly below goes; at the water stays; no water: nothing.
        let got = fix_path_grid(&[[0, 0, -21], [1, 1, -20], [2, 2, 5]], &ring(3), Surface::Water(Some(-20.0)));
        assert_eq!(got.points, vec![[1, 1, -20], [2, 2, 5]]);
        assert_eq!(fix_path_grid(&[[0, 0, -999], [1, 1, 5]], &ring(2), Surface::Water(None)).count(), 0);
        // Duplicates: the first stays; the raised height counts (two points meeting at the land + 5).
        let got = fix_path_grid(&[[5, 5, 7], [5, 5, 7], [9, 9, 9], [5, 5, 20]], &ring(4), Surface::Water(None));
        assert_eq!(got.points, vec![[5, 5, 7], [9, 9, 9], [5, 5, 20]]);
        let got = fix_path_grid(&[[5, 5, 105], [5, 5, 50], [9, 9, 150]], &ring(3), Surface::Land(Some(&hill)));
        assert_eq!((got.points.len(), got.removed, got.raised), (2, 1, 0), "the raised point met the first and is the duplicate: {got:?}");
        // Unconnected: a point no link leaves toward a point that stays goes, after the others (one pass), and the
        // links are renumbered.
        let got = fix_path_grid(&[[0, 0, 1], [1, 1, 1], [2, 2, 1], [3, 3, 1]], &[[0, 1], [1, 0]], Surface::Water(None));
        assert_eq!((got.points, got.edges), (vec![[0, 0, 1], [1, 1, 1]], vec![[0, 1], [1, 0]]));
        let got = fix_path_grid(&[[0, 0, -9], [1, 1, 1], [2, 2, 1]], &[[0, 1], [1, 0], [1, 2], [2, 1]], Surface::Water(Some(0.0)));
        assert_eq!((got.points, got.edges), (vec![[1, 1, 1], [2, 2, 1]], vec![[0, 1], [1, 0]]));
        // Empty and over 2000: a warning, nothing changed.
        let big: Vec<[i64; 3]> = (0..2001).map(|i| [i, 0, -9]).collect();
        let (empty, huge) = (fix_path_grid(&[], &[], Surface::Water(Some(0.0))), fix_path_grid(&big, &[], Surface::Water(Some(0.0))));
        assert_eq!((empty.warning, empty.count(), huge.warning, huge.count(), huge.points.len()), (Some("empty"), 0, Some("over 2000"), 0, 2001));
        // The report and the fix tell the same points: the ones the report names are the ones the verdict does not leave.
        for h in [100.0, -50.0, 0.0] {
            let heights = flat(h);
            let pts = [[3, 3, -80], [3, 3, -10], [3, 3, 0], [3, 3, 50], [3, 3, 150], [3, 3, 9000]];
            let said: Vec<usize> = fix_invalid_points("PGRD", "c", &pts.iter().map(|p| json!(p)).collect::<Vec<_>>(), &heights).iter().map(|f| f["path"].as_str().unwrap().trim_start_matches("points.").parse().unwrap()).collect();
            let verdict: Vec<usize> = (0..pts.len()).filter(|&i| LandFate::of(pts[i][2] as f64, land_height_at(&heights, 3.0, 3.0)) != LandFate::Fine).collect();
            assert_eq!(said, verdict, "land at {h}");
        }
    }

    #[test]
    fn duplicate_and_unlinked_path_points_say_the_fix_removes_them() {
        let pts = vec![json!([1, 2, 3]), json!([1, 2, 3]), json!([1, 2, 4])];
        let said = messages(&path_grid("PGRD", "c", &pts, &[json!([0, 2])]));
        assert!(said.contains(&"point 1 is at exactly the same position as point 0 (1, 2, 3): the Construction Set's Fix invalid points removes the duplicate (only positions exactly equal in x, y and z count)".to_string()), "{said:?}");
        assert!(said.contains(&"point 1 is unlinked: the Construction Set's Fix invalid points removes it".to_string()), "{said:?}");
        // Near, not equal: no duplicate.
        let near = messages(&path_grid("PGRD", "c", &[json!([1, 2, 3]), json!([1, 2, 4])], &[json!([0, 1])]));
        assert!(near.is_empty(), "{near:?}");
    }
}

#[cfg(test)]
mod land_scale_tests {
    use super::*;

    #[test]
    fn a_land_without_normals_is_warned_of_in_the_games_words() {
        let heights = "USES_VERTEX_HEIGHTS_AND_NORMALS";
        let blank = json!({"type": "Landscape", "grid": [1, 2], "landscape_flags": heights});
        let w = land_without_normals("(1, 2)", &blank).unwrap();
        assert!(w["message"].as_str().unwrap().contains("Land for cell (1, 2) in file"));
        assert!(w["message"].as_str().unwrap().contains("does not contain Normal data."));
        let zeros = json!({"landscape_flags": heights, "vertex_normals": {"data": vec![vec![0, 0, 0]; 4]}});
        assert!(land_without_normals("(1, 2)", &zeros).is_some());
        let up = json!({"landscape_flags": heights, "vertex_normals": {"data": [[0, 0, 127]]}});
        assert!(land_without_normals("(1, 2)", &up).is_none());
        let no_heights = json!({"landscape_flags": "USES_TEXTURES"});
        assert!(land_without_normals("(1, 2)", &no_heights).is_none());
    }

    #[test]
    fn land_above_32767_is_warned_of() {
        // Offset (x8 units) plus one step up on the first column of the top row.
        let land = |offset: i64, step: i64| {
            let mut rows = vec![vec![0i64; 65]; 65];
            rows[64][0] = step;
            json!({"type": "Landscape", "vertex_heights": {"offset": offset, "data": rows}})
        };
        let w = land_too_high("(1, 2)", &land(4095, 1)).unwrap();
        assert!(w["message"].as_str().unwrap().contains("32768 units high"), "{w}");
        assert!(land_too_high("(1, 2)", &land(4095, 0)).is_none(), "32760: fine");
        assert!(land_too_high("(1, 2)", &land(-5000, 0)).is_none(), "deep: not this check");
        assert!(land_too_high("(1, 2)", &json!({"type": "Landscape"})).is_none());
    }

    #[test]
    fn an_exterior_cell_with_flags_over_ff_is_warned_of() {
        let cell = |f: Value| json!({"type": "Cell", "data": {"flags": f, "grid": [1, 1]}});
        assert!(cell_flags_corrupt("(1, 1)", &cell(json!("HAS_WATER | BEHAVES_LIKE_EXTERIOR"))).is_none());
        assert!(cell_flags_corrupt("(1, 1)", &cell(json!(""))).is_none());
        let w = cell_flags_corrupt("(1, 1)", &cell(json!("HAS_WATER | 0x100"))).unwrap();
        assert!(w["message"].as_str().unwrap().contains("contains corrupt data for cell"));
        assert!(cell_flags_corrupt("(1, 1)", &cell(json!(0x180))).is_some());
        // an interior is one already (the game logs the line, but reads what the plugin says)
        assert!(cell_flags_corrupt("Arena", &cell(json!("IS_INTERIOR | 0x100"))).is_none());
    }

    #[test]
    fn a_scale_outside_the_range_is_warned_of() {
        assert!(scale_outside("(1, 1)", "A.esm#5", Some(1.0)).is_none());
        assert!(scale_outside("(1, 1)", "A.esm#5", Some(0.5)).is_none());
        assert!(scale_outside("(1, 1)", "A.esm#5", Some(2.0)).is_none());
        assert!(scale_outside("(1, 1)", "A.esm#5", None).is_none());
        let high = scale_outside("(1, 1)", "A.esm#5", Some(3.5)).unwrap();
        assert_eq!(high["level"], "warning");
        assert!(str_of(&high["message"]).contains("clamp it to 2 on load"), "{high}");
        let low = scale_outside("(1, 1)", "A.esm#5", Some(0.25)).unwrap();
        assert!(str_of(&low["message"]).contains("clamp it to 0.5 on load"), "{low}");
    }

    #[test]
    fn a_save_flag_on_a_reference_is_warned_of() {
        assert!(save_flag("Hall", "A.esp#2", &json!({"id": "ghost"})).is_none());
        assert!(save_flag("Hall", "A.esp#2", &json!({"id": "ghost", "disabled": false})).is_none());
        let w = save_flag("Hall", "A.esp#2", &json!({"id": "ghost", "disabled": true})).unwrap();
        assert_eq!((w["level"].as_str(), w["id"].as_str(), w["path"].as_str()), (Some("warning"), Some("Hall"), Some("A.esp#2")), "{w}");
        assert!(str_of(&w["message"]).contains("a save's disabled flag") && str_of(&w["message"]).contains("OpenMW"), "{w}");
    }

    #[test]
    fn a_later_land_without_heights_is_noted() {
        let none = json!({"type": "Landscape", "grid": [1, 1], "landscape_flags": "USES_TEXTURES"});
        let with = json!({"type": "Landscape", "grid": [1, 1], "landscape_flags": "USES_VERTEX_HEIGHTS_AND_NORMALS | USES_TEXTURES"});
        let f = land_loses_heights("(1, 1)", &none, true).unwrap();
        assert_eq!(f["level"], "warning");
        assert!(str_of(&f["message"]).contains("no height data"), "{f}");
        assert!(land_loses_heights("(1, 1)", &none, false).is_none(), "nothing earlier to lose");
        assert!(land_loses_heights("(1, 1)", &with, true).is_none());
    }
}

/// `cs-ghidra/archive/r17.md`, `cs-ghidra/archive/r18.md`, `cs-ghidra/archive/r19.md`: Verify says what the Construction Set and the game do.
#[cfg(test)]
mod cs_alignment_tests {
    use super::*;

    fn levels(found: &[Value], path: &str) -> Vec<String> {
        found.iter().filter(|f| str_of(&f["path"]).starts_with(path)).map(|f| str_of(&f["level"])).collect()
    }

    #[test]
    fn a_class_with_a_repeated_attribute_or_skill_is_a_warning_citing_the_log() {
        let class = json!({"name": "C", "data": {"attribute1": "Strength", "attribute2": "Strength", "major1": "Axe", "major2": "Axe", "minor1": "Block"}});
        let found = record_checks("CLAS", "thief", "Class", &class, None, None, None);
        assert_eq!(levels(&found, "data"), vec!["warning", "warning"], "{found:?}");
        assert!(found.iter().all(|f| str_of(&f["message"]).contains("Class thief contains invalid data. Make sure all attributes and skills are unique.")), "{found:?}");
    }

    #[test]
    fn a_faction_repeat_is_a_note_and_region_chances_off_100_a_warning() {
        let f = json!({"name": "F", "data": {"favored_attributes": ["Strength", "Strength"], "favored_skills": ["Axe", "Axe", "Block"]}});
        let found = record_checks("FACT", "f", "Faction", &f, None, None, None);
        assert_eq!(levels(&found, "data"), vec!["info", "info"], "{found:?}");
        let region = |w: Value| record_checks("REGN", "r", "Region", &json!({"name": "R", "weather_chances": w}), None, None, None);
        let low = region(json!({"clear": 50, "cloudy": 30}));
        assert_eq!(levels(&low, "weather_chances"), vec!["warning"], "{low:?}");
        assert!(str_of(&low[0]["message"]).contains("unchanged"), "{low:?}");
        let high = region(json!({"clear": 80, "cloudy": 40}));
        assert_eq!(levels(&high, "weather_chances"), vec!["warning"]);
        assert!(levels(&region(json!({"clear": 60, "cloudy": 40})), "weather_chances").is_empty());
    }

    #[test]
    fn descriptions_nobody_requires_are_notes() {
        let class = json!({"name": "C", "data": {"flags": "PLAYABLE"}});
        assert_eq!(levels(&record_checks("CLAS", "c", "Class", &class, None, None, None), "description"), vec!["info"]);
        assert_eq!(levels(&record_checks("RACE", "r", "Race", &json!({"name": "R"}), None, None, None), "description"), vec!["info"]);
        assert_eq!(levels(&record_checks("BSGN", "b", "Birthsign", &json!({"name": "B", "texture": ""}), None, None, None), "description"), vec!["info"]);
    }

    #[test]
    fn a_race_height_or_weight_out_of_range_is_a_warning() {
        let race = json!({"name": "R", "description": "d", "data": {"height": [0.0, 1.0], "weight": [1.0, -2.0]}});
        let found = record_checks("RACE", "r", "Race", &race, None, None, None);
        assert_eq!(levels(&found, "data.height"), vec!["warning"], "{found:?}");
        assert_eq!(levels(&found, "data.weight"), vec!["warning"], "{found:?}");
        assert!(found.iter().all(|f| f["level"] != "error"));
    }

    #[test]
    fn a_leveled_entry_with_no_id_is_a_warning_the_programs_drop() {
        let list = json!({"items": [["", 1], ["gold_001", 2]]});
        let found = leveled("LEVI", "l", "LeveledItem", &list);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0]["level"], "warning");
        assert!(str_of(&found[0]["message"]).contains("drop"));
    }

    #[test]
    fn a_magnitude_range_upside_down_is_a_warning_that_does_not_say_the_cs_refuses_it() {
        let spell = json!({"name": "S", "effects": [{"min_magnitude": 9, "max_magnitude": 3}]});
        let found = record_checks("SPEL", "s", "Spell", &spell, None, None, None);
        assert_eq!(levels(&found, "effects.0"), vec!["warning"], "{found:?}");
        assert!(!found.iter().any(|f| str_of(&f["message"]).contains("Set refuses it")), "{found:?}");
    }

    #[test]
    fn no_effects_is_a_warning_on_all_three_magic_records() {
        for (tag, ty) in [("SPEL", "Spell"), ("ENCH", "Enchanting"), ("ALCH", "Alchemy")] {
            let found = record_checks(tag, "x", ty, &json!({"name": "X"}), None, None, None);
            assert_eq!(levels(&found, "effects"), vec!["warning"], "{ty}: {found:?}");
            let m = found.iter().map(|f| str_of(&f["message"])).collect::<Vec<_>>().join(" ");
            assert!(m.contains("menus would not let a player make one"), "{m}");
        }
    }

    #[test]
    fn an_actor_over_the_dialogs_limits_is_a_warning() {
        let npc = json!({"id": "n", "ai_data": {"fight": 101, "flee": 100, "alarm": 127}, "data": {"disposition": 120}});
        let found = record_checks("NPC_", "n", "Npc", &npc, None, None, None);
        for p in ["ai_data.fight", "ai_data.alarm", "data.disposition"] {
            assert_eq!(levels(&found, p), vec!["warning"], "{p}: {found:?}");
        }
        assert!(levels(&found, "ai_data.flee").is_empty(), "{found:?}");
        let ok = json!({"id": "n", "ai_data": {"fight": 100}, "data": {"disposition": 100}});
        assert!(record_checks("NPC_", "n", "Npc", &ok, None, None, None).iter().all(|f| f["level"] != "warning"));
        let crea = json!({"id": "c", "ai_data": {"fight": 110}, "data": {"disposition": 110}});
        let found = record_checks("CREA", "c", "Creature", &crea, None, None, None);
        assert_eq!(levels(&found, "ai_data.fight"), vec!["warning"]);
        assert!(levels(&found, "data.disposition").is_empty());
    }

    #[test]
    fn a_spell_with_no_effects_is_a_warning() {
        let found = record_checks("SPEL", "s", "Spell", &json!({"name": "S"}), None, None, None);
        assert_eq!(levels(&found, "effects"), vec!["warning"], "{found:?}");
    }

    #[test]
    fn over_capacity_is_the_players_menu_rule() {
        let item = json!({"data": {"enchantment": 10}});
        let found = enchant_capacity("WEAP", "w", &item, Some(500), Some(10.0));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0]["level"], "warning");
        assert!(str_of(&found[0]["message"]).contains("enchanting menu"), "{found:?}");
        assert!(str_of(&found[0]["message"]).contains("load and use"));
    }

    #[test]
    fn missing_globals_are_notes_with_the_games_defaults_and_pcrace_is_not_one() {
        let none = |_: &[&str], _: &str| false;
        let found = required_ids(&none);
        assert_eq!(found.len(), 4);
        assert!(found.iter().all(|f| f["level"] == "info"));
        assert!(!found.iter().any(|f| f["id"] == "PCRace"));
        let hour = found.iter().find(|f| f["id"] == "GameHour").unwrap();
        assert!(str_of(&hour["message"]).contains("float, 12.0"), "{hour}");
        let all = |_: &[&str], _: &str| true;
        assert!(required_ids(&all).is_empty());
    }

    #[test]
    fn the_mp3_twin_is_for_voice_folders_only_and_comes_first() {
        assert_eq!(asset_paths("sound/", "Vo\\d\\m\\Hlo.wav"), vec!["sound/vo/d/m/hlo.mp3", "sound/vo/d/m/hlo.wav"]);
        assert_eq!(asset_paths("sound/", "VO/x.WAV")[0], "sound/vo/x.mp3");
        assert_eq!(asset_paths("sound/", "Fx\\quiet.wav"), vec!["sound/fx/quiet.wav"]);
        // `vo` must be a folder, not a part of a name.
        assert_eq!(asset_paths("sound/", "fx\\vo.wav"), vec!["sound/fx/vo.wav"]);
        assert_eq!(asset_paths("sound/", "fx\\ivo\\a.wav"), vec!["sound/fx/ivo/a.wav"]);
        // A named `.mp3` is opened as it is.
        assert_eq!(asset_paths("sound/", "vo\\a.mp3"), vec!["sound/vo/a.mp3"]);
        // A non-voice sound with only an mp3 twin is not found.
        let have = |p: &str| p == "sound/fx/quiet.mp3";
        let rec = json!({"sound_path": "Fx\\quiet.wav"});
        let found = record_checks("SOUN", "q", "Sound", &rec, Some(&have), None, None);
        assert_eq!(found.len(), 1, "{found:?}");
    }

    #[test]
    fn a_game_setting_the_game_does_not_know_is_noted() {
        let gmst = |id: &str, kind: &str, v: Value| json!({"type": "GameSetting", "id": id, "value": {"type": kind, "data": v}});
        let notes = |r: &Value, id: &str| record_checks("GMST", id, "GameSetting", r, None, None, None).into_iter().filter(|f| f["level"] == "info").map(|f| f["message"].as_str().unwrap().to_string()).collect::<Vec<_>>();
        assert!(notes(&gmst("fMinWalkSpeed", "Float", json!(100.0)), "fMinWalkSpeed").is_empty());
        assert!(notes(&gmst("fminwalkspeed", "Float", json!(100.0)), "fminwalkspeed").is_empty(), "any case");
        assert!(notes(&gmst("fWereWolfIntellegence", "Float", json!(1.0)), "fWereWolfIntellegence").is_empty(), "the game's own misspelling");
        let n = notes(&gmst("fMinWalkSpeeed", "Float", json!(100.0)), "fMinWalkSpeeed");
        assert!(n.len() == 1 && n[0].contains("Did you mean fMinWalkSpeed?"), "{n:?}");
        let n = notes(&gmst("sMyModGreeting", "String", json!("hi")), "sMyModGreeting");
        assert!(n.len() == 1 && !n[0].contains("Did you mean"), "{n:?}");
        // The list is MWSE's, as viewcore has it.
        let mwse: Value = serde_json::from_str(include_str!("../../viewcore/src/lua_api/mwse.json")).unwrap();
        let theirs = mwse["enums"]["gmst"].as_object().unwrap();
        assert_eq!(theirs.len(), crate::gmst::known().len(), "the same names (the bribe ones MWSE spells with and without spaces both kept)");
        assert!(theirs.keys().all(|k| crate::gmst::is_known(k)), "every MWSE name is known");
    }
}
