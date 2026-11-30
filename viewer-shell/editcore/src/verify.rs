//! The Editor's verifier: checks over what the patch carries, as the patch leaves it
//! (`wraithguard/patch/verify.py`, port step 4.1, slice 5e). Cases:
//! `tests/fixtures/verify_cases.json`, run here and by `tests/test_verify_cases.py`.
//!
//! OpenMW-CS's verifier is the reference for what is worth checking; the checks are the
//! toolkit's own, over its records. Each record the patch carries is taken as the patch
//! would write it and checked: ids named that nothing defines, leveled lists, scripts
//! that do not compile, responses that lost their place, journals, path grids (and an
//! exterior's points under the land), the per-type checks, an item's enchantment against
//! what it can carry, and the globals every game needs. Each finding is `{level, check,
//! tag, id, path, message}`, `level` `error` (the game trips on it) or `warning`.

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

/// Globals every game needs (OpenMW-CS's mandatory ids).
pub const REQUIRED_GLOBALS: [&str; 5] = ["Day", "DaysPassed", "GameHour", "Month", "PCRace"];

/// What a dialogue filter's `id` names, by its type.
fn filter_tags(kind: &str) -> Option<Vec<&'static str>> {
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
        .map(|(path, name, tags)| finding("error", "Missing ID", tag, key, &path, format!("{path} names {name}, which no plugin defines ({})", tags.join("/"))))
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
            out.push(finding("error", "Leveled list", tag, key, &format!("{field}.{i}"), "an entry with no id".into()));
        }
    }
    out
}

fn num(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}

/// A path grid's points on top of each other, points no link reaches, links to points
/// it does not have.
pub fn path_grid(tag: &str, key: &str, points: &[Value], edges: &[Value]) -> Vec<Value> {
    let mut out = Vec::new();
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
            out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is on point {j} ({}, {}, {})", g(at[0]), g(at[1]), g(at[2]))));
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
                out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is unlinked")));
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
            finding(
                "error",
                "Dialogue",
                "INFO",
                r["id"].as_str().unwrap_or(""),
                "prev_id",
                format!("its place in {tid} names a response the topic does not have: the game reads it last"),
            )
        })
        .collect()
}

/// A journal's stages: one quest name, one entry per index, every one with text.
pub fn journal(topic: &Value) -> Vec<Value> {
    let tid = str_of(&topic["id"]);
    let entries: Vec<&Value> = topic["responses"].as_array().into_iter().flatten().collect();
    let mut out = Vec::new();
    let names = entries.iter().filter(|r| r["quest"] == "Name").count();
    if names > 1 {
        out.push(finding("error", "Journal", "DIAL", &tid, "quest", "more than one quest name".into()));
    }
    let stages: Vec<&&Value> = entries.iter().filter(|r| r["quest"] != "Name").collect();
    if names > 0 && stages.is_empty() {
        out.push(finding("warning", "Journal", "DIAL", &tid, "", "a quest name with no stages".into()));
    }
    let mut seen: HashMap<i64, String> = HashMap::new();
    for r in stages {
        let index = if truthy(&r["disposition"]) { r["disposition"].as_f64().map_or(0, |d| d.trunc() as i64) } else { 0 };
        let rid = r["id"].as_str().unwrap_or("").to_string();
        if let Some(first) = seen.get(&index) {
            out.push(finding("error", "Journal", "DIAL", &tid, &rid, format!("index {index} twice ({first}, {rid})")));
        }
        seen.entry(index).or_insert(rid.clone());
        if text(r.get("text")).trim().is_empty() {
            out.push(finding("warning", "Journal", "DIAL", &tid, &rid, format!("stage {index} has no text")));
        }
    }
    out
}

/// Whether a flags field (names joined with `|`) has a flag.
fn has_flag(record: &Value, path: &str, name: &str) -> bool {
    let v = value_at(record, path).map(|v| text(Some(v))).unwrap_or_default();
    v.to_uppercase().replace(' ', "").split('|').any(|f| f == name.to_uppercase())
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
    // The game plays a `.wav` nothing supplies as its `.mp3` (the voice files ship so).
    if prefix == "sound/" && let Some(stem) = full.strip_suffix(".wav") {
        out.push(format!("{stem}.mp3"));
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
    // A constant effect enchantment: the Construction Set sets each effect's range to Self and removes the
    // effects that cannot be constant (its post-load fix, "invalid forced Self range").
    if record_type == "Enchanting" && text(data.get("enchant_type")) == "ConstantEffect" {
        for (k, e) in record.get("effects").and_then(Value::as_array).into_iter().flatten().enumerate() {
            let effect = text(e.get("magic_effect"));
            if NOT_CONSTANT.contains(&effect.as_str()) {
                add("warning", &format!("effects.{k}"), format!("{effect} cannot be a constant effect: the Construction Set removes it on load"));
            } else if !matches!(text(e.get("range")).as_str(), "" | "OnSelf") {
                add("warning", &format!("effects.{k}.range"), format!("{effect} on a constant effect is not on Self: the Construction Set sets it to Self on load"));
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
                add("error", &format!("effects.{k}"), format!("the maximum magnitude {hi} is below the minimum {lo}: the Construction Set refuses it"));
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
                add("error", "data.attribute2", "the same attribute is listed twice".into());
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
                add("error", "data", format!("{t} is listed twice among the skills"));
            }
            if has_flag(record, "data.flags", "PLAYABLE") && txt("description").is_empty() {
                add("warning", "description", "a playable class has no description".into());
            }
        }
        "Faction" => {
            let attrs = data.get("favored_attributes").filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_default();
            if attrs.len() == 2 && pyval::eq(&attrs[0], &attrs[1]) {
                add("error", "data.favored_attributes", "the same attribute is listed twice".into());
            }
            let skills = data.get("favored_skills").filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_default();
            for t in twice(&skills) {
                add("error", "data.favored_skills", format!("{t} is listed twice"));
            }
        }
        "Race" => {
            if txt("description").is_empty() {
                add("warning", "description", "the description is missing".into());
            }
            let list = |k: &str| data.get(k).filter(|v| truthy(v)).and_then(Value::as_array).cloned().unwrap_or_else(|| vec![json!(1), json!(1)]);
            for (sex, i) in [("male", 0), ("female", 1)] {
                let (height, weight) = (list("height"), list("weight"));
                if i < height.len() && num(&height[i]) <= 0.0 {
                    add("error", "data.height", format!("the {sex} height is not above 0"));
                }
                if i < weight.len() && num(&weight[i]) < 0.0 {
                    add("error", "data.weight", format!("the {sex} weight is below 0"));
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
                add("error", "weather_chances", format!("the weather chances add up to {total}, not 100"));
            }
        }
        "Birthsign" => {
            if txt("description").is_empty() {
                add("warning", "description", "the description is missing".into());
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
        }
        _ => {}
    }
    if ["Spell", "Enchanting", "Alchemy"].contains(&record_type) && !record.get("effects").is_some_and(truthy) {
        add("error", "effects", "no magic effects".into());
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
            format!("its enchantment costs {cost}; the item carries {capacity} ({} points x fEnchantmentMult {})", g(points), g(mult)),
        )];
    }
    Vec::new()
}

/// An exterior path grid's points more than `margin` below the land (`heights`: 65 rows
/// of 65, row 0 the south edge; read bilinearly).
pub fn under_ground(tag: &str, key: &str, points: &[Value], heights: &[Vec<f64>], margin: f64) -> Vec<Value> {
    let step = 8192.0 / 64.0;
    let mut out = Vec::new();
    for (i, p) in points.iter().enumerate() {
        let c: Vec<f64> = p.as_array().into_iter().flatten().take(3).map(num).collect();
        let (x, y, z) = (c[0], c[1], c[2]);
        let cx = (x / step).clamp(0.0, 64.0);
        let cy = (y / step).clamp(0.0, 64.0);
        let (c0, r0) = ((cx as usize).min(63), (cy as usize).min(63));
        let (fx, fy) = (cx - c0 as f64, cy - r0 as f64);
        let h = heights[r0][c0] * (1.0 - fx) * (1.0 - fy) + heights[r0][c0 + 1] * fx * (1.0 - fy) + heights[r0 + 1][c0] * (1.0 - fx) * fy + heights[r0 + 1][c0 + 1] * fx * fy;
        if z < h - margin {
            out.push(finding("warning", "Path grid", tag, key, &format!("points.{i}"), format!("point {i} is {:.0} units under the ground", h - z)));
        }
    }
    out
}

/// The globals every game needs, missing from the load order and the patch.
pub fn required_ids(exists: &dyn Fn(&[&str], &str) -> bool) -> Vec<Value> {
    REQUIRED_GLOBALS
        .iter()
        .filter(|n| !exists(&["GLOB"], n))
        .map(|n| finding("error", "Required ID", "GLOB", n, "", format!("the global {n} every game needs is missing")))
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
        self.session.warm_ids(&object_tags().into_iter().filter(|t| *t != tag).collect::<Vec<_>>());
        for t in object_tags() {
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
        // Skin parts by (race, sex, vampire, part), for the Construction Set's one default each.
        let mut skins: HashMap<(String, bool, bool, String), String> = HashMap::new();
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
            findings.extend(record_checks(tag, key, rtype, &record, file_exists, sound_problem));
            if tag == "BODY"
                && let Some(slot) = skin_slot(key, &record)
            {
                if let Some(first) = skins.get(&slot) {
                    findings.push(finding("warning", rtype, tag, key, "data.part", format!("{first} is already the {} default {} part for {}: the Construction Set keeps one (\"already has a default body part\"), this later one", if slot.1 { "female" } else { "male" }, slot.3, slot.0)));
                } else {
                    skins.insert(slot, key.to_string());
                }
            }
            if object_tags().contains(&tag) {
                for (other, place) in self.other_types(tag, key) {
                    let name = crate::key::type_of(&other).unwrap_or(&other);
                    findings.push(finding(
                        "warning",
                        rtype,
                        tag,
                        key,
                        "id",
                        format!("{key} is also a {name} ({place}): the Construction Set's Matching IDs - Morrowind.exe will not load the two; OpenMW keeps both and places only one"),
                    ));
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
                    findings.extend(under_ground("PGRD", key, &points, &heights, 16.0));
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
        assert!(record_checks("INFO", "1", "DialogueInfo", &info, Some(&have), Some(&problem)).is_empty());
        let missing = json!({"sound_path": "Vo\\d\\m\\none.wav", "data": {"dialogue_type": "Voice"}});
        let found = messages(&record_checks("INFO", "2", "DialogueInfo", &missing, Some(&have), Some(&problem)));
        assert_eq!(found, vec!["error Vo\\d\\m\\none.wav is in no data folder or archive".to_string()]);
        let quiet = json!({"sound_path": "Fx\\quiet.wav"});
        let found = messages(&record_checks("SOUN", "q", "Sound", &quiet, Some(&have), Some(&problem)));
        assert_eq!(found, vec!["warning Fx\\quiet.wav is silent".to_string()]);
    }

    #[test]
    fn a_voice_response_with_no_file_is_warned_of_and_a_topic_response_is_not() {
        let voice = json!({"sound_path": "", "data": {"dialogue_type": "Voice"}});
        let found = messages(&record_checks("INFO", "1", "DialogueInfo", &voice, None, None));
        assert_eq!(found, vec!["warning a voice response with no file".to_string()]);
        let topic = json!({"data": {"dialogue_type": "Topic"}});
        assert!(record_checks("INFO", "2", "DialogueInfo", &topic, None, None).is_empty());
    }

    /// What the Construction Set repairs or refuses on load: an item count of 0, a script on
    /// ammunition, a response over 512 characters.
    #[test]
    fn what_the_construction_set_repairs_on_load() {
        let npc = json!({"name": "N", "inventory": [[0, "gold_001"], [-3, "iron dagger"], [2, "bread"]]});
        let found = messages(&record_checks("NPC_", "n", "Npc", &npc, None, None));
        assert_eq!(found.iter().filter(|m| m.contains("count of 0")).count(), 1, "{found:?}");
        assert!(found.iter().any(|m| m.contains("gold_001 has a count of 0")));
        let arrow = json!({"name": "A", "script": "boom", "data": {"weapon_type": "Arrow"}});
        assert!(messages(&record_checks("WEAP", "a", "Weapon", &arrow, None, None)).iter().any(|m| m.contains("script on ammunition")));
        let sword = json!({"name": "S", "script": "boom", "data": {"weapon_type": "LongBladeOneHand"}});
        assert!(!messages(&record_checks("WEAP", "s", "Weapon", &sword, None, None)).iter().any(|m| m.contains("ammunition")));
        let long = json!({"text": "x".repeat(513), "data": {"dialogue_type": "Topic"}});
        assert_eq!(messages(&record_checks("INFO", "1", "DialogueInfo", &long, None, None)), vec!["warning the response is 513 characters: the game reads all of it, but the Construction Set warns past 512 on load and cuts it to 512 if the response is edited there".to_string()]);
        let named = json!({"id": "a_very_long_id_for_an_npc", "name": "N"});
        assert!(messages(&record_checks("NPC_", "n2", "Npc", &named, None, None)).iter().any(|m| m.contains("holds 23")));
        let short = json!({"id": "fargoth", "name": "A very long name that is fine"});
        assert!(!messages(&record_checks("NPC_", "n3", "Npc", &short, None, None)).iter().any(|m| m.contains("23")));
        let thrown = json!({"name": "T", "script": "boom", "data": {"weapon_type": "MarksmanThrown"}});
        assert!(messages(&record_checks("WEAP", "t", "Weapon", &thrown, None, None)).iter().any(|m| m.contains("script on ammunition")));
        let fx = |m: &str, r: &str| json!({"magic_effect": m, "range": r, "min_magnitude": 1, "max_magnitude": 1});
        let ench = json!({"data": {"enchant_type": "ConstantEffect"}, "effects": [fx("FortifyHealth", "OnSelf"), fx("SoulTrap", "OnSelf"), fx("Shield", "OnTouch")]});
        let found = messages(&record_checks("ENCH", "e", "Enchanting", &ench, None, None));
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
        let body = |race: &str, part: &str, flags: &str| json!({"race": race, "flags": "", "data": {"part": part, "bodypart_type": "Skin", "vampire": false, "flags": flags}});
        assert_eq!(skin_slot("b_n_dark elf_m_neck", &body("Dark Elf", "Neck", "")), Some(("dark elf".into(), false, false, "Neck".into())));
        assert_eq!(skin_slot("b_n_dark elf_f_neck", &body("Dark Elf", "Neck", "FEMALE")).map(|s| s.1), Some(true));
        assert!(skin_slot("b_n_dark elf_m_head_01", &body("Dark Elf", "Head", "")).is_none());
        assert!(skin_slot("b_n_dark elf_m_hand.1st", &body("Dark Elf", "Hand", "")).is_none());
        let book = json!({"name": "B", "text": "y".repeat(29001)});
        assert!(messages(&record_checks("BOOK", "b", "Book", &book, None, None)).iter().any(|m| m.contains("over 29000")));
        let spell = json!({"name": "S", "effects": [{"min_magnitude": 10, "max_magnitude": 5}, {"min_magnitude": 1, "max_magnitude": 1}]});
        let found = messages(&record_checks("SPEL", "s", "Spell", &spell, None, None));
        assert_eq!(found.iter().filter(|m| m.contains("below the minimum")).count(), 1, "{found:?}");
        let ok = json!({"text": "x".repeat(512), "data": {"dialogue_type": "Topic"}});
        assert!(record_checks("INFO", "2", "DialogueInfo", &ok, None, None).is_empty());
    }
}
