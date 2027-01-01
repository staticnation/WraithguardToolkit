//! The load order's dialogue as something to look at: a topic's flow, the map around it,
//! the flags the dialogue writes and tests, and a rehearsal of the game's dialogue window
//! (`wraithguard/patch/dialogue_graph.py`, with the conditions in words of
//! `wraithguard/tes3fields/dialogue.py` - the toolkit's adaptations of MWDE's - and
//! `workflow.who_can_say`). Port step 4.1, slice 5c. Cases:
//! `tests/fixtures/dialogue_cases.json`, run here and by `tests/test_dialogue_cases.py`.
//!
//! - **Flow** ([`DialogueIndex::flow`]): one topic's responses in engine order, each with
//!   its conditions in words, its text cut into words and topic links, and what its result
//!   script does (the `Choice` options, topics added, quest stages, variables set).
//! - **Map** ([`DialogueIndex::neighbourhood`]): topics as a graph around one topic.
//! - **Flags** ([`DialogueIndex::flags`]): every global, local, journal index and item the
//!   dialogue writes or tests, and who does.
//! - **Rehearsal** ([`DialogueIndex::play`]): an NPC's greeting, the topics they answer,
//!   the response the engine would pick for each.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, OnceLock};

use indexmap::{IndexMap, IndexSet};
use regex::Regex;
use serde_json::{json, Value};

use crate::dialogue::{orphans, responses_by_topic, topic_order, Response};
use crate::edit::{err, set_at, EditError, Editor};
use crate::pyval::{float_repr, str_of};
use crate::queue::Choice;
use crate::session::{truthy, Found, PATCH};

/// The topic kinds the game lists, hyperlinks and asks.
pub const TOPIC: &str = "Topic";
pub const GREETING: &str = "Greeting";

/// How many nodes a map answers at most.
pub const MAP_CAP: usize = 80;

macro_rules! re {
    ($name:ident, $pat:expr) => {
        fn $name() -> &'static Regex {
            static R: OnceLock<Regex> = OnceLock::new();
            R.get_or_init(|| Regex::new($pat).expect("a valid pattern"))
        }
    };
}

re!(choice_arg, r#""([^"]*)"\s*,?\s*(-?\d+)"#);
re!(line_re, r"[^\r\n]+");
re!(set_re, r#"(?i)^\s*set\s+(?:"?([\w.\- ]+?)"?\s*->\s*)?"?([\w.\-]+)"?\s+to\b"#);
re!(call_re, r#"(?i)^\s*(?:"?([\w.\- ]+?)"?\s*->\s*)?([a-z_]\w*)\b\s*,?\s*(.*)$"#);
re!(first_arg, r#"^\s*(?:"([^"]*)"|([^\s,]+))\s*,?\s*(.*)$"#);
re!(macro_re, r"%[A-Za-z]+");
re!(lead_num, r"^\s*(-?\d+)");
re!(camel, r"[A-Z][a-z0-9]*");

/// Python's `str(v or "")`.
fn text(v: Option<&Value>) -> String {
    match v {
        Some(v) if truthy(v) => str_of(v),
        _ => String::new(),
    }
}

/// Python's `str(v or "").strip().lower()`.
fn low(v: Option<&Value>) -> String {
    text(v).trim().to_lowercase()
}

// -- the conditions in words (tes3fields/dialogue.py) -----------------------------------

const COMPARISONS: [(&str, &str); 6] = [("Equal", "="), ("NotEqual", "!="), ("Greater", ">"), ("GreaterEqual", ">="), ("Less", "<"), ("LessEqual", "<=")];

const FUNCTION_NAMES: [(&str, &str); 7] = [
    ("PcCorprus", "PC Corprus"),
    ("FactionRankDifference", "PC Rank Minus NPC Rank"),
    ("SameSex", "Same Gender As PC"),
    ("SameRace", "Same Race As PC"),
    ("SameFaction", "Same Faction As PC"),
    ("TalkedToPc", "Talked To PC"),
    ("CreatureTarget", "Is Targeting A Creature"),
];

/// A function's name in words: `PcAxe` -> `PC Axe`.
fn prettify_function(name: &str) -> String {
    if let Some((_, n)) = FUNCTION_NAMES.iter().find(|(k, _)| *k == name) {
        return n.to_string();
    }
    let words: Vec<&str> = camel().find_iter(name).map(|m| m.as_str()).collect();
    if words.is_empty() {
        return name.to_string();
    }
    words.iter().map(|w| if *w == "Pc" { "PC" } else { w }).collect::<Vec<_>>().join(" ")
}

/// A filter's number: the `data` of its tagged value (or a bare number).
fn filter_value(flt: &Value) -> Value {
    let v = flt.get("value");
    let data = match v {
        Some(Value::Object(m)) => m.get("data").cloned().unwrap_or(json!(0)),
        Some(n @ Value::Number(_)) => n.clone(),
        _ => json!(0),
    };
    if data.is_number() { data } else { json!(0) }
}

/// A number as the conditions write it: a whole float without its `.0`.
fn number(v: &Value) -> String {
    match v.as_i64() {
        Some(i) => i.to_string(),
        None => {
            let x = v.as_f64().unwrap_or(0.0);
            if x.fract() == 0.0 && x.abs() < 1e18 { (x as i64).to_string() } else { float_repr(x) }
        }
    }
}

/// One condition of a response as an English clause; `None` for an unused one.
pub fn describe_filter(flt: &Value) -> Option<String> {
    let ftype = match flt.get("filter_type") {
        None | Some(Value::Null) => return None,
        Some(v) => str_of(v),
    };
    if ftype == "None" {
        return None;
    }
    let comparison = flt.get("comparison").map(str_of).unwrap_or_else(|| "None".into());
    let comp = COMPARISONS.iter().find(|(k, _)| *k == comparison).map_or("?", |(_, s)| s);
    let value = filter_value(flt);
    let x = value.as_f64().unwrap_or(0.0);
    let num = number(&value);
    let variable = text(flt.get("id"));
    match ftype.as_str() {
        "Function" => {
            let func = text(flt.get("function"));
            let name = prettify_function(&func);
            if func == "PcSex" {
                return Some(format!("{name} {comp} {num} ({})", if x != 0.0 { "female" } else { "male" }));
            }
            return Some(format!("{name} {comp} {num}"));
        }
        "Global" => return Some(format!("global {variable} {comp} {num}")),
        "Local" => return Some(format!("local {variable} {comp} {num}")),
        "Journal" => return Some(format!("quest {variable} {comp} {num}")),
        "Item" => return Some(format!("player inventory {variable} {comp} {num}")),
        "Dead" => {
            if (matches!(comp, "=" | "<=") && x == 0.0) || (comp == "<" && x == 1.0) {
                return Some(format!("NPC {variable} is not dead"));
            }
            return Some(format!("NPC death count for {variable} {comp} {num}"));
        }
        _ => {}
    }
    let template = match ftype.as_str() {
        "NotId" => Some("NPC is {neg}{variable}"),
        "NotFaction" => Some("NPC is {neg}a member of faction {variable}"),
        "NotClass" => Some("NPC is {neg}a member of class {variable}"),
        "NotRace" => Some("NPC is {neg}a member of race {variable}"),
        "NotCell" => Some("NPC is {neg}located in cell {variable}"),
        _ => None,
    };
    // The game's filter (0x4b0190, cases 0x4b0840 to 0x4b0976) fails the five Not conditions on a match and passes them
    // otherwise, whatever the operator and number (cs-ghidra/archive/r112_dialogue_leftovers.md 1): they always read "NPC is not".
    if let Some(t) = template {
        return Some(t.replace("{neg}", "not ").replace("{variable}", &variable));
    }
    if ftype == "NotLocal" {
        return Some(format!("not local {variable} {comp} {num}"));
    }
    Some(format!("{ftype} {variable} {comp} {num}").replace("  ", " ").trim().to_string())
}

/// A whole number of a JSON value (not a float, as Python's `isinstance(v, int)`).
fn int_of(v: Option<&Value>) -> Option<i64> {
    v.filter(|v| v.is_i64() || v.is_u64()).and_then(Value::as_i64)
}

/// A response's conditions as "If ..." lines: its data block's, then its filters'.
pub fn condition_lines(rec: &Value) -> Vec<String> {
    let mut out = Vec::new();
    let data = rec.get("data").filter(|d| d.is_object()).cloned().unwrap_or(json!({}));
    let kind = data.get("dialogue_type").and_then(Value::as_str);
    let faction = rec.get("player_faction").filter(|v| truthy(v)).map(str_of);
    let prank = data.get("player_rank");
    if let Some(f) = &faction {
        // The game has no "not a member" rule: rank 0 is any member, -1 too.
        if let Some(r) = int_of(prank).filter(|r| *r > 0) {
            out.push(format!("player rank in faction {f} is at least {r}"));
        } else {
            out.push(format!("player is a member of faction {f}"));
        }
    }
    let disposition = int_of(data.get("disposition"));
    if kind == Some("Journal") && let Some(d) = disposition {
        let state = text(rec.get("quest_state"));
        let suffix = if state.is_empty() { String::new() } else { format!(" ({state})") };
        out.push(format!("quest index is {d}{suffix}"));
    } else if let Some(d) = disposition.filter(|d| *d > 0) {
        out.push(format!("disposition is at least {d}"));
    }
    match data.get("speaker_sex").and_then(Value::as_str) {
        Some("Male") => out.push("NPC gender is male".into()),
        Some("Female") => out.push("NPC gender is female".into()),
        _ => {}
    }
    // The game compares whenever the byte is not -1 (rank 0: the NPC must be in a faction).
    if let Some(r) = int_of(data.get("speaker_rank")).filter(|r| *r != -1) {
        if r > 0 {
            out.push(format!("NPC rank is at least {r}"));
        } else if !rec.get("speaker_faction").is_some_and(truthy) {
            out.push("NPC is in a faction".into());
        }
    }
    for flt in rec.get("filters").and_then(Value::as_array).into_iter().flatten() {
        if flt.is_object()
            && let Some(clause) = describe_filter(flt).filter(|c| !c.is_empty())
        {
            out.push(clause);
        }
    }
    out
}

// -- result scripts ----------------------------------------------------------------------

/// What a result script does, as far as reading it tells.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Effects {
    /// `(label, number)` per `Choice` option.
    pub choices: Vec<(String, i64)>,
    pub addtopics: Vec<String>,
    /// `(quest, index)` per `Journal`/`SetJournalIndex`.
    pub journal: Vec<(String, i64)>,
    /// `(variable, target)` per `set X to` (target: the reference before `->`).
    pub sets: Vec<(String, String)>,
    /// `(item, "add"/"remove")`.
    pub items: Vec<(String, String)>,
    pub goodbye: bool,
    /// Every other call, once each.
    pub other: Vec<String>,
}

/// A script line without its `;` comment (a `;` inside quotes is text).
fn strip_comment(line: &str) -> &str {
    let mut quoted = false;
    for (i, ch) in line.char_indices() {
        if ch == '"' {
            quoted = !quoted;
        } else if ch == ';' && !quoted {
            return &line[..i];
        }
    }
    line
}

/// A call's first argument (quoted or bare) and what follows it.
fn arg(rest: &str) -> (String, String) {
    match first_arg().captures(rest) {
        None => (String::new(), String::new()),
        Some(m) => {
            let a = m.get(1).or(m.get(2)).map_or("", |x| x.as_str()).to_string();
            (a, m.get(3).map_or("", |x| x.as_str()).to_string())
        }
    }
}

const NOT_CALLS: [&str; 10] = ["if", "elseif", "else", "endif", "while", "endwhile", "short", "long", "float", "return"];

/// Reads a result script for what it does (a line scan, not a compiler).
pub fn script_effects(source: &str) -> Effects {
    let mut out = Effects::default();
    for raw in line_re().find_iter(source) {
        let line = strip_comment(raw.as_str()).trim();
        if line.is_empty() {
            continue;
        }
        if let Some(m) = set_re().captures(line) {
            out.sets.push((m[2].to_string(), m.get(1).map_or("", |x| x.as_str()).trim().to_string()));
            continue;
        }
        let Some(m) = call_re().captures(line) else { continue };
        let target = m.get(1).map_or("", |x| x.as_str()).trim().to_string();
        let name = m[2].to_lowercase();
        let rest = m.get(3).map_or("", |x| x.as_str());
        if NOT_CALLS.contains(&name.as_str()) {
            continue;
        }
        match name.as_str() {
            "choice" => {
                for c in choice_arg().captures_iter(rest) {
                    if let Ok(n) = c[2].parse() {
                        out.choices.push((c[1].to_string(), n));
                    }
                }
            }
            "addtopic" => {
                let (topic, _) = arg(rest);
                if !topic.is_empty() {
                    out.addtopics.push(topic);
                }
            }
            "journal" | "setjournalindex" => {
                let (quest, more) = arg(rest);
                if let Some(n) = lead_num().captures(&more).and_then(|c| c[1].parse().ok())
                    && !quest.is_empty()
                {
                    out.journal.push((quest, n));
                }
            }
            "additem" | "removeitem" => {
                let (item, _) = arg(rest);
                if !item.is_empty() {
                    out.items.push((item, if name == "additem" { "add" } else { "remove" }.into()));
                }
            }
            "goodbye" => out.goodbye = true,
            _ => {
                let call = if target.is_empty() { m[2].to_string() } else { format!("{target}->{}", &m[2]) };
                if !out.other.contains(&call) {
                    out.other.push(call);
                }
            }
        }
    }
    out
}

/// The `Choice` conditions of a response: `(comparison, number)`, the number clicked on the
/// left (`DialogueInfo::filter` 0x4b0190 case 50 compares as any function condition does).
fn choice_conditions(rec: &Value) -> impl Iterator<Item = (String, i64)> + '_ {
    rec.get("filters").and_then(Value::as_array).into_iter().flatten().filter_map(|flt| {
        if flt.get("filter_type").and_then(Value::as_str) != Some("Function") || flt.get("function").and_then(Value::as_str) != Some("Choice") {
            return None;
        }
        let comp = flt.get("comparison").map(str_of).unwrap_or_default();
        let data = match flt.get("value") {
            Some(Value::Object(m)) => m.get("data"),
            other => other,
        };
        Some((comp, data.and_then(Value::as_f64)?.trunc() as i64))
    })
}

/// The first `Choice` condition of a response, if any: `(number, comparison)`.
pub fn choice_gate(rec: &Value) -> Option<(i64, String)> {
    choice_conditions(rec).next().map(|(comp, n)| (n, comp))
}

/// Whether a response's `Choice` conditions hold for the number clicked (`None`: it has
/// none). With nothing clicked (0) each of them fails, whatever its comparison.
fn choice_passes(rec: &Value, choice: i64) -> Option<bool> {
    let mut any = None;
    for (comp, n) in choice_conditions(rec) {
        let ok = choice != 0 && compare(choice as f64, &comp, n as f64);
        any = Some(any.unwrap_or(true) && ok);
    }
    any
}

/// The named things a response's conditions test: `(kind, name, clause)`.
pub fn reads_of(rec: &Value) -> Vec<(String, String, String)> {
    let mut out = Vec::new();
    for flt in rec.get("filters").and_then(Value::as_array).into_iter().flatten() {
        if !flt.is_object() {
            continue;
        }
        let kind = match flt.get("filter_type").map(str_of).as_deref() {
            Some("Global") => "global",
            Some("Local" | "NotLocal") => "local",
            Some("Journal") => "journal",
            Some("Item") => "item",
            Some("Dead") => "dead",
            _ => continue,
        };
        let name = text(flt.get("id"));
        if !name.is_empty() {
            out.push((kind.to_string(), name, describe_filter(flt).unwrap_or_default()));
        }
    }
    out
}

/// Who says it: `Actor: x & Race: y`, or `anyone`.
pub fn speaker_line(rec: &Value) -> String {
    let parts: Vec<String> = [("speaker_id", "Actor"), ("speaker_race", "Race"), ("speaker_class", "Class"), ("speaker_faction", "Faction"), ("speaker_cell", "Cell")]
        .iter()
        .filter(|(k, _)| rec.get(*k).is_some_and(truthy))
        .map(|(k, label)| if *k == "speaker_faction" && low(rec.get(*k)) == "ffff" { "Faction: none".to_string() } else { format!("{label}: {}", str_of(&rec[*k])) })
        .collect();
    if parts.is_empty() { "anyone".into() } else { parts.join(" & ") }
}

/// An NPC (or creature) record as a rehearsal reads the speaker.
pub fn npc_of(record: &Value) -> Value {
    let flags = text(record.get("npc_flags")).to_uppercase();
    let name = if record.get("name").is_some_and(truthy) { text(record.get("name")) } else { text(record.get("id")) };
    json!({
        "id": text(record.get("id")),
        "name": name,
        "race": text(record.get("race")),
        "class": text(record.get("class")),
        "faction": text(record.get("faction")),
        "sex": if flags.contains("FEMALE") { "Female" } else { "Male" },
    })
}

/// What the In game rehearsal knows of the game beyond the speaker: set in the Dialogue
/// window (and the Scripts panel's game state), else assumed. `new_game`: a quest, item or
/// death not given is at 0, as when a game starts; without it those are only assumed.
#[derive(Clone, Debug, Default)]
pub struct PlayState {
    pub cell: String,
    pub disposition: i64,
    pub strict: bool,
    /// "Male" or "Female".
    pub pc_sex: Option<String>,
    pub pc_race: Option<String>,
    pub pc_faction: Option<String>,
    pub pc_rank: Option<i64>,
    pub pc_level: Option<f64>,
    /// The speaker's rank in their faction, in place of their record's.
    pub npc_rank: Option<i64>,
    pub globals: HashMap<String, f64>,
    pub journal: HashMap<String, f64>,
    pub items: HashMap<String, f64>,
    pub new_game: bool,
    /// Every faction the player is in, with the rank (lower id): from a save with several,
    /// in place of `pc_faction` and `pc_rank`.
    pub factions: HashMap<String, i64>,
    /// The factions the player is expelled from (lower id), and the player's reputation in
    /// each (Play: `expelled`, `factionReputation`; r52 1.2, 2).
    pub expelled: HashSet<String>,
    pub faction_rep: HashMap<String, f64>,
    /// The speaker's MWScript locals as the scene has them (lower name), over the values
    /// their script starts with.
    pub locals: HashMap<String, f64>,
    /// The game state was given (the In game tab's): the speaker's script is read for
    /// Local and NotLocal. Without it they are only assumed, as before.
    pub given: bool,
    /// Play mode: the game itself is asking, so every condition has an answer (what is not
    /// given is 0, as a new game has it) and the game's own rules for creatures and choices
    /// hold (`cs-ghidra/archive/r52_dialogue.md` 1). `None` for the Editor's rehearsal.
    pub game: Option<Box<crate::dialogue_game::GameFacts>>,
    /// Play's voice line (`MACT::sayDialogueVoice`, r52 4): the topic is a Voice one (Hello, Idle,
    /// Hit, ...), picked with the disposition tested; no topic list and no Info Refusal.
    pub voice: bool,
    /// Play: the ids the load order and the patch define, so that a condition naming one that is missing is dropped,
    /// as the game drops it as the response loads (`KnownIds`). `None`: every condition stands.
    pub known: Option<Arc<KnownIds>>,
}

/// The record ids (lower case) of the tags a response's conditions name, over the load order and the patch. The game
/// looks each name up as the response loads (0x4af490, addFilter 0x4aed30; cs-ghidra/archive/r112_dialogue_leftovers.md
/// 5): a speaker, race, class, faction or PC faction that is not found is logged and the response kept without that
/// condition, and a condition naming a missing global, journal, object, faction, class or race has its slot cleared,
/// which passes. TODO(r112 guess): the cell ones and a Local or Not Local no script declares are not dropped here yet.
#[derive(Debug, Default)]
pub struct KnownIds {
    pub by_tag: HashMap<String, HashSet<String>>,
}

impl KnownIds {
    /// The tags a condition looks its names up in.
    pub const TAGS: [&'static str; 20] = [
        "NPC_", "CREA", "RACE", "CLAS", "FACT", "GLOB", "DIAL", "ALCH", "APPA", "ARMO", "BOOK", "CLOT", "INGR", "LIGH", "LOCK", "MISC", "PROB", "REPA", "WEAP", "LEVI",
    ];
    /// Whether `name` is defined under one of `tags`; an empty name is no lookup.
    pub fn has(&self, tags: &[&str], name: &str) -> bool {
        let n = name.trim().to_lowercase();
        n.is_empty() || tags.iter().any(|t| self.by_tag.get(*t).is_some_and(|s| s.contains(&n)))
    }
}

/// The tags each speaker field of a response names (`SPEAKER_FIELDS`' order).
const SPEAKER_TAGS: [&[&str]; 4] = [&["NPC_", "CREA"], &["RACE"], &["CLAS"], &["FACT"]];

/// Whether Play drops a response's `want` for speaker field `i` (`SPEAKER_FIELDS`) because nothing defines it.
fn speaker_dropped(st: &PlayState, i: usize, want: &str) -> bool {
    st.known.as_deref().is_some_and(|k| !(i == 3 && want == "ffff") && !k.has(SPEAKER_TAGS[i], want))
}

impl PlayState {
    /// The rehearsal as it was before the game state (`cell`, disposition, strict only).
    pub fn basic(cell: &str, disposition: i64, strict: bool) -> PlayState {
        PlayState { cell: cell.to_string(), disposition, strict, ..Default::default() }
    }

    /// From the window's request (`state`: {pcSex, pcRace, pcFaction, pcRank, pcLevel,
    /// npcRank, globals, journal, items, newGame, factions, expelled, factionReputation}).
    pub fn from_request(cell: &str, disposition: i64, strict: bool, st: Option<&Value>) -> PlayState {
        let mut p = PlayState::basic(cell, disposition, strict);
        let Some(st) = st.filter(|v| v.is_object()) else { return p };
        let word = |k: &str| st.get(k).and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty() && *s != "Any").map(String::from);
        let int = |k: &str| st.get(k).and_then(Value::as_f64).map(|x| x.trunc() as i64);
        p.pc_sex = word("pcSex");
        p.pc_race = word("pcRace");
        p.pc_faction = word("pcFaction");
        p.pc_rank = int("pcRank");
        p.pc_level = st.get("pcLevel").and_then(Value::as_f64);
        p.npc_rank = int("npcRank");
        let map = |k: &str| -> HashMap<String, f64> {
            st.get(k).and_then(Value::as_object).map(|m| m.iter().filter_map(|(k, v)| v.as_f64().map(|x| (k.to_lowercase(), x))).collect()).unwrap_or_default()
        };
        p.globals = map("globals");
        p.journal = map("journal");
        p.items = map("items");
        p.locals = map("locals");
        p.factions = map("factions").into_iter().map(|(k, v)| (k, v.trunc() as i64)).collect();
        p.expelled = st.get("expelled").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).map(|f| f.trim().to_lowercase()).filter(|f| !f.is_empty()).collect();
        p.faction_rep = map("factionReputation");
        p.new_game = st.get("newGame").is_some_and(truthy);
        p.given = true;
        p.game = st.get("game").filter(|g| g.is_object()).map(|g| Box::new(crate::dialogue_game::GameFacts::from_request(g)));
        p
    }

    /// The player's rank in `faction` (lower), when it is known they are in it; `Some(None)`
    /// when they are in it at a rank not given; `None` when they are not in it (or nothing
    /// is known: see `knows_factions`).
    fn rank_in(&self, faction: &str) -> Option<Option<i64>> {
        if !self.factions.is_empty() {
            return self.factions.get(faction).map(|r| Some(*r).filter(|r| *r >= 0));
        }
        self.pc_faction.as_ref().filter(|f| f.to_lowercase() == faction).map(|_| self.pc_rank)
    }

    /// Whether the player's factions are known (set, or read from a save).
    fn knows_factions(&self) -> bool {
        !self.factions.is_empty() || self.pc_faction.is_some()
    }

    /// The factions the player has joined and is not expelled from (lower id, rank from 0): the ones
    /// whose reactions the disposition and Reaction Low and High read (r52 1.2, 2).
    pub fn standing(&self) -> Vec<(String, i64)> {
        let joined: Vec<(String, i64)> = if self.factions.is_empty() {
            self.pc_faction.iter().filter(|f| f.as_str() != "-").map(|f| (f.to_lowercase(), self.pc_rank.unwrap_or(0))).collect()
        } else {
            self.factions.iter().map(|(f, r)| (f.clone(), *r)).collect()
        };
        joined.into_iter().filter(|(f, _)| !self.expelled.contains(f)).collect()
    }
}

/// The local variables an MWScript declares (`short`, `long`, `float`), lower case.
pub fn declared_locals(source: &str) -> Vec<String> {
    let mut out = Vec::new();
    for line in source.lines() {
        let code = line.split(';').next().unwrap_or("").trim();
        let mut words = code.split(|c: char| c.is_whitespace() || c == ',').filter(|w| !w.is_empty());
        let Some(kind) = words.next() else { continue };
        if !matches!(kind.to_ascii_lowercase().as_str(), "short" | "long" | "float") {
            continue;
        }
        if let Some(name) = words.next() {
            out.push(name.trim_matches('"').to_lowercase());
        }
    }
    out
}

/// A condition's comparison, on numbers.
fn compare(a: f64, comp: &str, b: f64) -> bool {
    // Nothing to compare (Play: the weather indoors): the condition fails.
    if a.is_nan() {
        return false;
    }
    match comp {
        "Equal" => a == b,
        "NotEqual" => a != b,
        "Greater" => a > b,
        "GreaterEqual" => a >= b,
        "Less" => a < b,
        "LessEqual" => a <= b,
        _ => true,
    }
}

// -- the index ---------------------------------------------------------------------------

/// One response, as every view reads it.
pub struct Line {
    /// The topic, as spelled.
    pub topic: String,
    pub key: String,
    /// The winning record, the pool's typed changes applied.
    pub rec: Value,
    pub plugins: Vec<String>,
    /// Its predecessor is not in the topic (the engine puts it last).
    pub orphan: bool,
    effects: OnceLock<Effects>,
    quick: OnceLock<Quick>,
}

/// What rules most responses out for a speaker, read once: whether it is deleted, and the speaker's id, race, class and
/// faction it asks for (lower case, empty: any). A topic list asks every response of a load order (Static, 2026-12-23: a
/// greeting took seconds with 1253 data folders).
struct Quick {
    deleted: bool,
    asks: [String; 4],
}

/// The fields of `Quick::asks` in a response, and the speaker's own.
const SPEAKER_FIELDS: [(&str, &str); 4] = [("speaker_id", "id"), ("speaker_race", "race"), ("speaker_class", "class"), ("speaker_faction", "faction")];

/// Whether the speaker's `have` (lower case) answers a response's `want` for one of `SPEAKER_FIELDS` (lower case, empty:
/// anyone). A faction of "FFFF" means no faction: only a speaker without one passes (0x4af490, 0x4b0190;
/// cs-ghidra/archive/r112_dialogue_leftovers.md 4).
fn speaker_is(field: &str, want: &str, have: &str) -> bool {
    want.is_empty() || if field == "speaker_faction" && want == "ffff" { have.is_empty() } else { want == have }
}

impl Line {
    fn quick(&self) -> &Quick {
        self.quick.get_or_init(|| Quick {
            deleted: text(self.rec.get("flags")).to_uppercase().contains("DELETED"),
            asks: SPEAKER_FIELDS.map(|(k, _)| low(self.rec.get(k))),
        })
    }
    pub fn text(&self) -> String {
        text(self.rec.get("text"))
    }
    pub fn script(&self) -> String {
        text(self.rec.get("script_text"))
    }
    /// What its result script does (read once).
    pub fn effects(&self) -> &Effects {
        self.effects.get_or_init(|| script_effects(&self.script()))
    }
}

/// How a response's disposition is tested against the NPC's.
#[derive(Clone, Copy, PartialEq)]
enum Disposition {
    /// Not tested (the topic list).
    Ignored,
    /// Skipped when the response needs more than the NPC has (a click, a greeting).
    Normal,
    /// Service Refusal: skipped when the response's is at or below the NPC's; a response's 0 is not tested.
    Reversed,
}

/// The topics the game can mark in a text, in the game's list order (`DialogueIndex::matches`).
#[derive(Default)]
struct LinkTable {
    /// Spelled, and lower-cased in ASCII (what `strnicmp` compares).
    names: Vec<(String, Vec<u8>)>,
    /// First byte -> the names (by place in `names`) starting with it.
    by_first: HashMap<u8, Vec<usize>>,
    /// Lower case -> spelled.
    by_name: HashMap<String, String>,
}

/// One mark in a text: the span with its `@` and `#` (`outer`), the word (`word`), and the topic it is.
struct Hit {
    outer: (usize, usize),
    word: (usize, usize),
    name: Option<String>,
}

/// `(kind, target, via)` links out of a topic.
type Out = Vec<(String, String, String)>;

/// Every topic and response of a load order, read once, for the views.
pub struct DialogueIndex {
    kinds: IndexMap<String, String>,
    spelled: IndexMap<String, String>,
    /// Topic (lower) -> its responses in engine order.
    pub lines: IndexMap<String, Vec<Line>>,
    phrases: OnceLock<LinkTable>,
    /// The topics of kind Topic, by name: as spelled, and in lower case.
    topics: OnceLock<Vec<(String, String)>>,
    out_cache: Mutex<HashMap<String, Arc<Out>>>,
    incoming: OnceLock<HashMap<String, Vec<(String, String, String)>>>,
    flag_index: OnceLock<IndexMap<(String, String), Value>>,
}

impl DialogueIndex {
    /// Reads every topic: its responses in engine order, with what the patch makes
    /// (`(record type, topic, key, record)`) and its typed changes to responses
    /// (response id -> `{path: value}`) laid over.
    pub fn new(plugins: &[(String, Arc<Vec<Value>>)], made: &[(String, String, String, Value)], edits: &IndexMap<String, IndexMap<String, Value>>) -> DialogueIndex {
        let mut defs: IndexMap<String, Vec<Response>> = IndexMap::new();
        let mut latest: IndexMap<(String, String), Value> = IndexMap::new();
        let mut kinds: IndexMap<String, String> = IndexMap::new();
        let mut spelled: IndexMap<String, String> = IndexMap::new();
        for (name, records) in plugins {
            for (tid, found) in responses_by_topic(records, name) {
                let low = tid.to_lowercase();
                defs.entry(low.clone()).or_default().extend(found);
                spelled.entry(low).or_insert(tid);
            }
            let mut current = String::new();
            for rec in records.iter() {
                match rec.get("type").and_then(Value::as_str) {
                    Some("Dialogue") => {
                        let tid = text(rec.get("id"));
                        current = tid.to_lowercase();
                        spelled.entry(current.clone()).or_insert(tid);
                        let k = text(rec.get("dialogue_type"));
                        let k = if k.is_empty() { kinds.get(&current).cloned().unwrap_or_default() } else { k };
                        kinds.insert(current.clone(), k);
                    }
                    Some("DialogueInfo") if !current.is_empty() => {
                        latest.insert((current.clone(), text(rec.get("id"))), rec.clone());
                    }
                    _ => {}
                }
            }
        }
        for (record_type, topic, key, rec) in made {
            let low = if record_type == "DialogueInfo" { topic.to_lowercase() } else { key.to_lowercase() };
            if record_type == "Dialogue" {
                spelled.entry(low.clone()).or_insert(key.clone());
                let k = text(rec.get("dialogue_type"));
                let k = if k.is_empty() { kinds.get(&low).cloned().unwrap_or_default() } else { k };
                kinds.insert(low, k);
            } else if record_type == "DialogueInfo" {
                spelled.entry(low.clone()).or_insert(topic.clone());
                defs.entry(low.clone()).or_default().push(Response { key: key.clone(), prev: text(rec.get("prev_id")), plugin: PATCH.into(), deleted: false });
                latest.insert((low, key.clone()), rec.clone());
            }
        }
        let edits: IndexMap<String, &IndexMap<String, Value>> = edits.iter().map(|(k, v)| (k.to_lowercase(), v)).collect();
        // A response the pool moves (its prev_id queued) is the patch's version, read last,
        // as the dialogue window reads it (`Editor::topic`).
        let mut placed_in: HashMap<String, Vec<(String, String)>> = HashMap::new();
        for (low, key) in latest.keys() {
            placed_in.entry(key.to_lowercase()).or_default().push((low.clone(), key.clone()));
        }
        for (moved, changes) in &edits {
            if let Some(prev) = changes.get("prev_id") {
                for (low, key) in placed_in.get(moved).map(Vec::as_slice).unwrap_or(&[]) {
                    defs.entry(low.clone()).or_default().push(Response { key: key.clone(), prev: text(Some(prev)), plugin: PATCH.into(), deleted: false });
                }
            }
        }
        let mut lines: IndexMap<String, Vec<Line>> = IndexMap::new();
        for (low, found) in &defs {
            let order = topic_order(found);
            let lost = orphans(&order);
            // A deleted response is only an anchor in the chain: it is not a line.
            let out = order
                .into_iter()
                .filter(|placed| !placed.deleted)
                .map(|placed| {
                    let mut rec = latest.get(&(low.clone(), placed.key.clone())).cloned().unwrap_or(json!({}));
                    for (path, value) in edits.get(&placed.key.to_lowercase()).map(|e| e.iter()).into_iter().flatten() {
                        let _ = set_at(&mut rec, path, value.clone());
                    }
                    Line {
                        topic: spelled.get(low).cloned().unwrap_or_else(|| low.clone()),
                        orphan: lost.contains(&placed.key),
                        key: placed.key,
                        rec,
                        plugins: placed.plugins,
                        effects: OnceLock::new(),
                        quick: OnceLock::new(),
                    }
                })
                .collect();
            lines.insert(low.clone(), out);
        }
        for low in spelled.keys() {
            lines.entry(low.clone()).or_default();
        }
        DialogueIndex { kinds, spelled, lines, phrases: OnceLock::new(), topics: OnceLock::new(), out_cache: Mutex::default(), incoming: OnceLock::new(), flag_index: OnceLock::new() }
    }

    /// A topic's kind (`Topic`, `Greeting`, `Journal`, ...).
    pub fn kind(&self, topic: &str) -> String {
        self.kinds.get(&topic.to_lowercase()).cloned().unwrap_or_default()
    }

    fn spelled_of(&self, low: &str) -> String {
        self.spelled.get(low).cloned().unwrap_or_else(|| low.to_string())
    }

    /// Every topic of a kind, as spelled, by name.
    pub fn topic_names(&self, kind: &str) -> Vec<String> {
        let mut v: Vec<String> = self.kinds.iter().filter(|(_, k)| *k == kind).map(|(low, _)| self.spelled_of(low)).collect();
        v.sort_by_key(|s| s.to_lowercase());
        v
    }

    /// The topic names the game marks in a response's text, in the game's order.
    fn phrases(&self) -> &LinkTable {
        self.phrases.get_or_init(|| {
            let mut t = LinkTable::default();
            // `kinds` is in load order, a topic where the first plugin defining it put it: the game's list.
            for (low, kind) in &self.kinds {
                let name = self.spelled_of(low);
                if kind.eq_ignore_ascii_case("Voice") || name.is_empty() {
                    continue;
                }
                let at = t.names.len();
                let bytes = name.to_ascii_lowercase().into_bytes();
                t.by_first.entry(bytes[0]).or_default().push(at);
                t.by_name.insert(low.clone(), name.clone());
                t.names.push((name, bytes));
            }
            t
        })
    }

    /// Where a text names topics, as the game marks them (`FUN_004b1fc0`, `cs-ghidra/archive/r14.md` section 3):
    /// every topic of the game's list (all kinds but Voice), in list order, marks each place it
    /// finds. A place is a case-insensitive prefix match that starts on a letter (or a high byte)
    /// after the start of the text, a space, a newline, a double quote, an apostrophe or a curly
    /// quote; nothing is checked after it ("Balmora" marks the start of "Balmoran"); it is skipped
    /// inside a mark already made. The FIRST topic of the list to claim a place wins, not the
    /// longest. `@word#` marks the text already has (Morrowind.esm's do) are honored and block
    /// the places inside them.
    ///
    /// Not modeled here: the display-time rule (a mark is a live link only if the speaker has a
    /// passing response for the topic, and the player knows it). `segments` takes `allowed` for
    /// that; the Map and Flags edges (`links_of`) do not.
    fn matches(&self, text: &str) -> Vec<Hit> {
        let table = self.phrases();
        if text.is_empty() || (table.names.is_empty() && !text.contains('@')) {
            return Vec::new();
        }
        let lower = text.to_ascii_lowercase();
        let lb = lower.as_bytes();
        let mut hits: Vec<Hit> = Vec::new();
        // Regions marked (or blocked by an '@' never closed).
        let mut taken: Vec<(usize, usize)> = Vec::new();
        let mut i = 0;
        while let Some(off) = text[i..].find('@') {
            let at = i + off;
            let Some(len) = text[at + 1..].find('#') else {
                taken.push((at, text.len()));
                break;
            };
            let close = at + 1 + len;
            let key = lower[at + 1..close].replace("\r\n", " ").replace(['\n', '\r'], " ");
            hits.push(Hit { outer: (at, close + 1), word: (at + 1, close), name: table.by_name.get(&key).cloned() });
            taken.push((at, close + 1));
            i = close + 1;
        }
        // Every place a topic could start, with the topics that could.
        let mut cands: Vec<(usize, usize, usize)> = Vec::new();
        let mut before: Option<char> = None;
        for (p, c) in text.char_indices() {
            let boundary = before.is_none_or(|b| matches!(b, ' ' | '\n' | '"' | '\'' | '\u{2019}' | '\u{b4}'));
            before = Some(c);
            if !boundary || !(c.is_ascii_alphabetic() || (!c.is_ascii() && c > '\u{80}' && !matches!(c, '\u{2019}' | '\u{b4}' | '\u{20ac}'))) {
                continue;
            }
            for &n in table.by_first.get(&lb[p]).map(Vec::as_slice).unwrap_or(&[]) {
                let name = &table.names[n].1;
                if lb[p..].starts_with(name) {
                    cands.push((n, p, name.len()));
                }
            }
        }
        // The list's order: an earlier topic's mark makes a later one skip the place.
        cands.sort_unstable();
        for (n, p, len) in cands {
            if taken.iter().any(|&(a, b)| (p < b && p + len > a) || p == b) {
                continue;
            }
            taken.push((p, p + len));
            hits.push(Hit { outer: (p, p + len), word: (p, p + len), name: Some(table.names[n].0.clone()) });
        }
        hits.sort_by_key(|h| h.outer.0);
        hits
    }

    /// Plain text with its `%Macro` names marked.
    fn macros(text: &str) -> Vec<Value> {
        let mut out = Vec::new();
        let mut pos = 0;
        for m in macro_re().find_iter(text) {
            if m.start() > pos {
                out.push(json!({"t": &text[pos..m.start()]}));
            }
            out.push(json!({"t": m.as_str(), "macro": &m.as_str()[1..]}));
            pos = m.end();
        }
        if pos < text.len() {
            out.push(json!({"t": &text[pos..]}));
        }
        out
    }

    /// A line's text cut into plain words, topic links and macros, as the game shows it;
    /// only the `allowed` topics (lower) are links when given.
    pub fn segments(&self, text: &str, allowed: Option<&HashSet<String>>) -> Vec<Value> {
        let mut out = Vec::new();
        let mut pos = 0;
        for hit in self.matches(text) {
            let link = hit.name.as_ref().filter(|n| allowed.is_none_or(|a| a.contains(&n.to_lowercase())));
            if link.is_none() && hit.outer == hit.word {
                continue;
            }
            if hit.outer.0 > pos {
                out.extend(DialogueIndex::macros(&text[pos..hit.outer.0]));
            }
            match link {
                Some(name) => out.push(json!({"t": &text[hit.word.0..hit.word.1], "topic": name})),
                // A mark the text has that is no live link: drawn as plain text, markers stripped.
                None => out.extend(DialogueIndex::macros(&text[hit.word.0..hit.word.1])),
            }
            pos = hit.outer.1;
        }
        if pos < text.len() {
            out.extend(DialogueIndex::macros(&text[pos..]));
        }
        out
    }

    /// The topics a response's text hyperlinks, once each. The game marks no words in a voice
    /// line or a journal quest name.
    pub fn links_of(&self, line: &Line) -> Vec<String> {
        if self.kind(&line.topic).eq_ignore_ascii_case("Voice") || text(line.rec.get("quest_state")) == "Name" {
            return Vec::new();
        }
        let set: IndexSet<String> = self.matches(&line.text()).into_iter().filter_map(|h| h.name).collect();
        set.into_iter().collect()
    }

    fn line_view(&self, line: &Line, index: usize) -> Value {
        let eff = line.effects();
        let rec = &line.rec;
        let text = line.text();
        let disposition = rec.get("data").filter(|d| d.is_object()).map(|d| d.get("disposition").cloned().unwrap_or(Value::Null)).unwrap_or(Value::Null);
        let mut view = json!({
            "id": line.key,
            "n": index + 1,
            "speaker": speaker_line(rec),
            "conditions": condition_lines(rec),
            "gate": choice_gate(rec).map(|(n, _)| n),
            "text": text,
            "segments": self.segments(&text, None),
            "script": line.script(),
            "choices": eff.choices.iter().map(|(l, n)| json!({"label": l, "n": n})).collect::<Vec<_>>(),
            "addtopics": eff.addtopics,
            "journal": eff.journal.iter().map(|(q, i)| json!({"quest": q, "index": i})).collect::<Vec<_>>(),
            "sets": eff.sets.iter().map(|(n, t)| json!({"name": n, "target": t})).collect::<Vec<_>>(),
            "items": eff.items.iter().map(|(i, v)| json!({"item": i, "verb": v})).collect::<Vec<_>>(),
            "goodbye": eff.goodbye,
            "other": eff.other,
            "links": self.links_of(line),
            "plugins": line.plugins,
            "orphan": line.orphan,
            "quest": crate::dialogue_graph::text(rec.get("quest_state")),
            "disposition": disposition,
        });
        // The Choice condition's comparison, when it is not equality (`Choice > 1`).
        if let Some((_, c)) = choice_gate(rec).filter(|(_, c)| c != "Equal") {
            view["gateOp"] = json!(COMPARISONS.iter().find(|(k, _)| *k == c).map(|(_, s)| *s));
        }
        view
    }

    /// One topic as a flow: `{id, type, responses, outof, into}` - its responses in engine
    /// order (each `Choice` option and the responses gated on its number make the tree
    /// inside the topic), and the topics it leads to and that lead to it.
    pub fn flow(&self, topic: &str) -> Result<Value, EditError> {
        let low = topic.trim().to_lowercase();
        let Some(lines) = self.lines.get(&low) else {
            return err(format!("no plugin of this load order has the topic {topic}"));
        };
        let rows: Vec<Value> = lines.iter().enumerate().map(|(i, l)| self.line_view(l, i)).collect();
        let (outs, ins) = self.edges_of(&low);
        Ok(json!({"id": self.spelled.get(&low).cloned().unwrap_or_else(|| topic.to_string()), "type": self.kind(&low), "responses": rows, "outof": outs, "into": ins}))
    }

    /// Where a topic leads: `(kind, target, via)` - `addtopic`/`link` to a topic (lower),
    /// `quest` to a journal, `sets` to a variable; `via` the response.
    fn out(&self, low: &str) -> Out {
        let mut seen: HashSet<(String, String)> = HashSet::new();
        let mut out = Vec::new();
        let mut add = |kind: &str, target: String, via: &str| {
            if seen.insert((kind.to_string(), target.clone())) {
                out.push((kind.to_string(), target, via.to_string()));
            }
        };
        for line in self.lines.get(low).map(Vec::as_slice).unwrap_or(&[]) {
            let eff = line.effects();
            for t in &eff.addtopics {
                add("addtopic", t.to_lowercase(), &line.key);
            }
            for t in self.links_of(line) {
                if t.to_lowercase() != low {
                    add("link", t.to_lowercase(), &line.key);
                }
            }
            for (q, _) in &eff.journal {
                add("quest", q.to_lowercase(), &line.key);
            }
            for (name, target) in &eff.sets {
                if target.is_empty() {
                    add("sets", name.to_lowercase(), &line.key);
                }
            }
        }
        out
    }

    fn out_cached(&self, low: &str) -> Arc<Out> {
        if let Some(hit) = self.out_cache.lock().unwrap_or_else(|p| p.into_inner()).get(low) {
            return hit.clone();
        }
        let got = Arc::new(self.out(low));
        self.out_cache.lock().unwrap_or_else(|p| p.into_inner()).insert(low.to_string(), got.clone());
        got
    }

    /// Every `addtopic`/`link` into each topic: topic (lower) -> `(from, kind, via)`.
    fn incoming(&self) -> &HashMap<String, Vec<(String, String, String)>> {
        self.incoming.get_or_init(|| {
            let mut inc: HashMap<String, Vec<(String, String, String)>> = HashMap::new();
            for other in self.lines.keys() {
                for (k, t, v) in self.out_cached(other).iter() {
                    if (k == "addtopic" || k == "link") && t != other {
                        inc.entry(t.clone()).or_default().push((other.clone(), k.clone(), v.clone()));
                    }
                }
            }
            inc
        })
    }

    fn edges_of(&self, low: &str) -> (Vec<Value>, Vec<Value>) {
        let outs = self
            .out(low)
            .into_iter()
            .filter(|(k, _, _)| k == "addtopic" || k == "link")
            .map(|(k, t, v)| json!({"kind": k, "to": self.spelled_of(&t), "via": v}))
            .collect();
        let ins = self
            .incoming()
            .get(low)
            .map(|v| v.iter().map(|(other, k, via)| json!({"kind": k, "from": self.spelled_of(other), "via": via})).collect())
            .unwrap_or_default();
        (outs, ins)
    }

    /// A topic and the topics, quests and variables a step or two from it: `{centre,
    /// nodes: [{id, kind, label, depth, responses}], edges: [{from, to, kind}], capped}`.
    pub fn neighbourhood(&self, topic: &str, depth: i64) -> Result<Value, EditError> {
        let centre = topic.trim().to_lowercase();
        if !self.lines.contains_key(&centre) {
            return err(format!("no plugin of this load order has the topic {topic}"));
        }
        let depth = if depth >= 2 { 2 } else { 1 };
        let mut map = Map { nodes: IndexMap::new(), edges: Vec::new(), seen: HashSet::new(), capped: false };
        let topic_kind = |low: &str| {
            let k = self.kind(low);
            if k.is_empty() { TOPIC.to_string() } else { k }
        };
        let responses = |nid: &str| nid.strip_prefix("t:").map_or(0, |low| self.lines.get(low).map_or(0, Vec::len));
        map.node(&format!("t:{centre}"), &topic_kind(&centre), &self.spelled_of(&centre), 0, responses(&format!("t:{centre}")));
        let mut frontier = vec![centre.clone()];
        for d in 1..=depth {
            let mut next = Vec::new();
            for low in &frontier {
                let me = format!("t:{low}");
                for (kind, target, _) in self.out_cached(low).iter() {
                    match kind.as_str() {
                        "addtopic" | "link" => {
                            let nid = format!("t:{target}");
                            if map.node(&nid, &topic_kind(target), &self.spelled_of(target), d, responses(&nid)) {
                                map.edge(&me, &nid, kind);
                                next.push(target.clone());
                            }
                        }
                        "quest" => {
                            let nid = format!("q:{target}");
                            if map.node(&nid, "quest", &self.spelled_of(target), d, 0) {
                                map.edge(&me, &nid, "quest");
                            }
                        }
                        "sets" => {
                            let nid = format!("v:{target}");
                            if map.node(&nid, "var", target, d, 0) {
                                map.edge(&me, &nid, "sets");
                            }
                        }
                        _ => {}
                    }
                }
                for (other, kind, _) in self.incoming().get(low).map(Vec::as_slice).unwrap_or(&[]) {
                    let nid = format!("t:{other}");
                    if map.node(&nid, &topic_kind(other), &self.spelled_of(other), d, responses(&nid)) {
                        map.edge(&nid, &me, kind);
                        next.push(other.clone());
                    }
                }
            }
            frontier = next;
        }
        // Variables set here and tested elsewhere: the flag links between trees.
        let flags = self.flag_index();
        let vars: Vec<String> = map.nodes.keys().filter(|n| n.starts_with("v:")).cloned().collect();
        for nid in vars {
            for ((_, name), entry) in flags {
                if *name != nid[2..] {
                    continue;
                }
                for r in entry["readers"].as_array().into_iter().flatten() {
                    let tid = format!("t:{}", r["topic"].as_str().unwrap_or("").to_lowercase());
                    if map.nodes.contains_key(&tid) {
                        map.edge(&nid, &tid, "reads");
                    }
                }
            }
        }
        Ok(json!({"centre": format!("t:{centre}"), "nodes": map.nodes.into_values().collect::<Vec<_>>(), "edges": map.edges, "capped": map.capped}))
    }

    /// `(kind, name lower) -> {name, writers, readers}` over every response (once).
    fn flag_index(&self) -> &IndexMap<(String, String), Value> {
        self.flag_index.get_or_init(|| {
            let mut flags: IndexMap<(String, String), Value> = IndexMap::new();
            let mut put = |kind: &str, name: &str, side: &str, line: &Line, how: String| {
                let e = flags.entry((kind.to_string(), name.to_lowercase())).or_insert_with(|| json!({"name": name, "writers": [], "readers": []}));
                let short: String = line.text().chars().take(140).collect();
                e[side].as_array_mut().unwrap().push(json!({"topic": line.topic, "id": line.key, "text": short, "how": how}));
            };
            for lines in self.lines.values() {
                for line in lines {
                    let eff = line.effects();
                    for (name, target) in &eff.sets {
                        let how = format!("set {}{name}", if target.is_empty() { String::new() } else { format!("{target}->") });
                        put(if target.is_empty() { "variable" } else { "local" }, name, "writers", line, how);
                    }
                    for (quest, index) in &eff.journal {
                        put("journal", quest, "writers", line, format!("journal {quest} {index}"));
                    }
                    for (item, verb) in &eff.items {
                        put("item", item, "writers", line, format!("{verb} {item}"));
                    }
                    for (kind, name, clause) in reads_of(&line.rec) {
                        let kind = if kind == "global" || kind == "local" { "variable".to_string() } else { kind };
                        put(&kind, &name, "readers", line, clause);
                    }
                }
            }
            flags
        })
    }

    /// The blackboard: `{flags: [{kind, name, writers, readers}]}` (counts), or one flag's
    /// `{kind, name, writers, readers}` (the lists) when `name` is given (`kind` choosing
    /// among flags of that name).
    pub fn flags(&self, name: &str, kind: &str) -> Result<Value, EditError> {
        let index = self.flag_index();
        if name.is_empty() {
            let mut rows: Vec<(String, String, Value)> = index
                .iter()
                .map(|((k, _), v)| {
                    let n = v["name"].as_str().unwrap_or("").to_string();
                    let row = json!({"kind": k, "name": n, "writers": v["writers"].as_array().map_or(0, Vec::len), "readers": v["readers"].as_array().map_or(0, Vec::len)});
                    (k.clone(), n.to_lowercase(), row)
                })
                .collect();
            rows.sort_by(|a, b| (&a.0, &a.1).cmp(&(&b.0, &b.1)));
            return Ok(json!({"flags": rows.into_iter().map(|r| r.2).collect::<Vec<_>>()}));
        }
        let want = name.trim().to_lowercase();
        let Some(((k, _), v)) = index.iter().find(|((k, n), _)| *n == want && (kind.is_empty() || k == kind)) else {
            return err(format!("nothing in the dialogue writes or tests {name}"));
        };
        Ok(json!({"kind": k, "name": v["name"], "writers": v["writers"], "readers": v["readers"]}))
    }

    /// Whether a response could be said by this NPC, and what could not be checked here.
    fn speaker_ok(rec: &Value, npc: &Value, st: &PlayState, choice: i64, disposition_test: Disposition) -> (bool, Vec<String>) {
        let (cell, disposition) = (st.cell.as_str(), st.disposition);
        let game = st.game.as_deref();
        // In the game a creature says only what names it (r52 1).
        if game.is_some() && npc.get("creature").is_some_and(truthy) && !rec.get("speaker_id").is_some_and(truthy) {
            return (false, Vec::new());
        }
        for (i, (k, mine)) in SPEAKER_FIELDS.into_iter().enumerate() {
            let want = low(rec.get(k));
            if !speaker_is(k, &want, &low(npc.get(mine))) && !speaker_dropped(st, i, &want) {
                return (false, Vec::new());
            }
        }
        let mut unchecked = Vec::new();
        if rec.get("speaker_cell").is_some_and(truthy) {
            if !cell.is_empty() {
                if !cell.trim().to_lowercase().starts_with(&low(rec.get("speaker_cell"))) {
                    return (false, Vec::new());
                }
            } else if game.is_some() {
                return (false, Vec::new());
            } else {
                unchecked.push(format!("NPC is in cell {}", str_of(&rec["speaker_cell"])));
            }
        }
        let data = rec.get("data").filter(|d| d.is_object());
        let sex = data.and_then(|d| d.get("speaker_sex")).and_then(Value::as_str);
        if let Some(s) = sex.filter(|s| *s == "Male" || *s == "Female")
            && npc.get("sex").is_some_and(truthy)
            && Some(s) != npc.get("sex").and_then(Value::as_str)
        {
            return (false, Vec::new());
        }
        let needs = int_of(data.and_then(|d| d.get("disposition")));
        match disposition_test {
            Disposition::Ignored => {}
            Disposition::Normal if needs.is_some_and(|d| d > disposition) => return (false, Vec::new()),
            // Service Refusal's reversed test: skipped when the response's disposition is at or below the NPC's; one
            // with disposition 0, as 4387 of the masters' 4410 are, is not tested at all (0x4b1624;
            // cs-ghidra/archive/r112_dialogue_leftovers.md 3).
            Disposition::Reversed if needs.is_some_and(|d| d != 0 && d <= disposition) => return (false, Vec::new()),
            _ => {}
        }
        // The speaker's rank: compared whenever the byte is not -1, theirs from the record or as
        // the window sets it; an NPC with no faction has none, and fails.
        if let Some(need) = int_of(data.and_then(|d| d.get("speaker_rank"))).filter(|r| *r != -1) {
            let rank = st.npc_rank.or_else(|| npc.get("rank").and_then(Value::as_i64).filter(|_| !low(npc.get("faction")).is_empty()));
            if rank.is_none_or(|r| r < need) {
                return (false, Vec::new());
            }
        }
        // A PC faction nothing defines is dropped in Play (r112 §5).
        if rec.get("player_faction").is_some_and(truthy) && !st.known.as_deref().is_some_and(|k| !k.has(&["FACT"], &low(rec.get("player_faction")))) {
            let f = low(rec.get("player_faction"));
            let prank = data.and_then(|d| d.get("player_rank")).and_then(Value::as_f64);
            if st.knows_factions() {
                let have = st.rank_in(&f);
                let member = have.is_some();
                let rank = have.flatten();
                // The game: a member, at a rank at or above the byte (-1: any rank). No "not a member" rule.
                let ok = member && prank.is_none_or(|r| r < 0.0 || rank.is_none_or(|have| have as f64 >= r));
                if !ok {
                    return (false, Vec::new());
                }
                if member && prank.is_some_and(|r| r > 0.0) && rank.is_none() {
                    unchecked.push(format!("player rank in faction {}", str_of(&rec["player_faction"])));
                }
            } else if game.is_some() {
                return (false, Vec::new());
            } else {
                unchecked.push(format!("player faction {}", str_of(&rec["player_faction"])));
            }
        } else if let Some(need) = data.and_then(|d| d.get("player_rank")).and_then(Value::as_f64).map(|r| r.trunc() as i64).filter(|r| *r != -1) {
            // No PC faction and a rank byte not -1: the player's rank in the speaker's faction, at or
            // above the byte; not a member counts as -1 (`cs-ghidra/archive/r73_reading_list.md`).
            // TODO(r73 guess): a speaker with no faction is not tested here (passes), as before r73.
            let f = low(npc.get("faction"));
            if !f.is_empty() {
                if st.knows_factions() || game.is_some() {
                    match st.rank_in(&f) {
                        Some(Some(rank)) if rank < need => return (false, Vec::new()),
                        None if need > -1 => return (false, Vec::new()),
                        Some(None) if need > 0 => unchecked.push(format!("player rank in the speaker's faction {}", str_of(&npc["faction"]))),
                        _ => {}
                    }
                } else {
                    unchecked.push(format!("player rank in the speaker's faction {} is at least {need}", str_of(&npc["faction"])));
                }
            }
        }
        if choice_passes(rec, choice) == Some(false) {
            return (false, Vec::new());
        }
        for flt in rec.get("filters").and_then(Value::as_array).into_iter().flatten() {
            if !flt.is_object() {
                continue;
            }
            let ftype = flt.get("filter_type").map(str_of);
            let Some(clause) = describe_filter(flt).filter(|c| !c.is_empty()) else { continue };
            if matches!(ftype.as_deref(), None | Some("None")) {
                continue;
            }
            if ftype.as_deref() == Some("Function") && flt.get("function").and_then(Value::as_str) == Some("Choice") {
                continue;
            }
            // A condition naming something nothing defines has its slot cleared, which passes (r112 §5).
            if let (Some(k), Some(tags)) = (st.known.as_deref(), ftype.as_deref().and_then(crate::verify::filter_tags))
                && !k.has(&tags, &low(flt.get("id")))
            {
                continue;
            }
            let comp = flt.get("comparison").map(str_of).unwrap_or_default();
            let want = filter_value(flt).as_f64().unwrap_or(0.0);
            // What the game state answers: a number to compare, or nothing known.
            let known: Option<f64> = match ftype.as_deref() {
                Some("Function") => {
                    let pc_sex = st.pc_sex.as_deref().map(|s| s.eq_ignore_ascii_case("female"));
                    let npc_sex = npc.get("sex").and_then(Value::as_str).map(|s| s.eq_ignore_ascii_case("female"));
                    let npc_f = low(npc.get("faction"));
                    match flt.get("function").and_then(Value::as_str).unwrap_or("") {
                        "PcSex" => pc_sex.map(|f| if f { 1.0 } else { 0.0 }),
                        "PcLevel" => st.pc_level,
                        "SameSex" => pc_sex.zip(npc_sex).map(|(a, b)| if a == b { 1.0 } else { 0.0 }),
                        "SameRace" => st.pc_race.as_ref().map(|r| if r.to_lowercase() == low(npc.get("race")) { 1.0 } else { 0.0 }),
                        "SameFaction" => st.knows_factions().then(|| if !npc_f.is_empty() && st.rank_in(&npc_f).is_some() { 1.0 } else { 0.0 }),
                        "FactionRankDifference" => {
                            let nr = st.npc_rank.or_else(|| npc.get("rank").and_then(Value::as_i64));
                            match (st.rank_in(&npc_f).flatten(), nr) {
                                (Some(pr), Some(nr)) if !npc_f.is_empty() => Some((pr - nr) as f64),
                                _ => None,
                            }
                        }
                        _ => None,
                    }
                }
                Some("Global") => st.globals.get(&low(flt.get("id"))).copied(),
                Some("Journal") => st.journal.get(&low(flt.get("id"))).copied().or(st.new_game.then_some(0.0)),
                Some("Item") => st.items.get(&low(flt.get("id"))).copied().or(st.new_game.then_some(0.0)),
                Some("Dead") => st.new_game.then_some(0.0),
                // The speaker's own MWScript local: known when their script is (`locals`, by
                // the rehearsal); one their script does not have fails, as in the game.
                Some("Local") => match npc.get("locals").and_then(Value::as_object) {
                    Some(l) => match l.get(&low(flt.get("id"))).and_then(Value::as_f64) {
                        Some(v) => Some(v),
                        None => return (false, Vec::new()),
                    },
                    None => None,
                },
                // Not Local (0x4b04c8; cs-ghidra/archive/r112_dialogue_leftovers.md 2): no such local in the speaker's
                // script passes; with one, the comparison is made and must be false (`Not Local x = 0` passes when x
                // is not 0).
                Some("NotLocal") => match npc.get("locals").and_then(Value::as_object) {
                    Some(l) => {
                        if let Some(v) = l.get(&low(flt.get("id"))).and_then(Value::as_f64)
                            && compare(v, &comp, want)
                        {
                            return (false, Vec::new());
                        }
                        continue;
                    }
                    None => None,
                },
                // Not Cell fails when the player's cell name starts with it and passes otherwise, the operator and
                // number not looked at (0x4b0190; cs-ghidra/archive/r112_dialogue_leftovers.md 1). With no cell given, the
                // game's state counts it as not in the cell; the plain rehearsal leaves it unchecked.
                Some("NotCell") => {
                    if !cell.is_empty() {
                        if cell.trim().to_lowercase().starts_with(&low(flt.get("id"))) {
                            return (false, Vec::new());
                        }
                        continue;
                    }
                    if game.is_some() {
                        continue;
                    }
                    None
                }
                _ => None,
            };
            let known = match game {
                Some(g) => g.answer(flt, known, npc, st.npc_rank),
                None => known,
            };
            if let Some(v) = known {
                if !compare(v, &comp, want) {
                    return (false, Vec::new());
                }
                continue;
            }
            let ident = low(flt.get("id"));
            let ours = match ftype.as_deref() {
                Some("NotId") => Some(low(npc.get("id"))),
                Some("NotFaction") => Some(low(npc.get("faction"))),
                Some("NotClass") => Some(low(npc.get("class"))),
                Some("NotRace") => Some(low(npc.get("race"))),
                _ => None,
            };
            // Not ID, Not Faction, Not Class, Not Race: a match fails, anything else passes, whatever the operator and
            // number (0x4b0190; cs-ghidra/archive/r112_dialogue_leftovers.md 1).
            if let Some(mine) = ours {
                if mine == ident {
                    return (false, Vec::new());
                }
                continue;
            }
            unchecked.push(clause);
        }
        (true, unchecked)
    }

    /// The response the engine would give for a topic (lower): the first whose conditions
    /// hold - `(line, place, what could not be checked)`.
    ///
    /// `disposition`: whether the NPC's disposition is tested. The game's topic list does not test it;
    /// a click and a greeting do. The Service Refusal topic tests it reversed.
    pub fn pick(&self, topic: &str, npc: &Value, st: &PlayState, choice: i64, disposition: bool) -> Option<(&Line, usize, Vec<String>)> {
        let test = match (disposition, topic) {
            (false, _) => Disposition::Ignored,
            (true, "service refusal") => Disposition::Reversed,
            (true, _) => Disposition::Normal,
        };
        let lines = self.lines.get(topic)?;
        let mine = SPEAKER_FIELDS.map(|(_, k)| low(npc.get(k)));
        let mut order: Vec<(usize, &Line)> = lines.iter().enumerate().collect();
        if choice != 0 && st.game.is_none() {
            // A choice just made: the responses answering it first.
            let (mut a, b): (Vec<_>, Vec<_>) = order.into_iter().partition(|(_, l)| choice_passes(&l.rec, choice) == Some(true));
            a.extend(b);
            order = a;
        }
        for (i, line) in order {
            // `speaker_ok`'s first tests, on what was read of the response once.
            let quick = line.quick();
            if quick.deleted || SPEAKER_FIELDS.iter().zip(quick.asks.iter().zip(&mine)).enumerate().any(|(i, ((k, _), (want, have)))| !speaker_is(k, want, have) && !speaker_dropped(st, i, want)) {
                continue;
            }
            let (ok, unchecked) = DialogueIndex::speaker_ok(&line.rec, npc, st, choice, test);
            if ok && !(st.strict && !unchecked.is_empty()) {
                return Some((line, i, unchecked));
            }
        }
        None
    }

    /// The game's dialogue window, rehearsed for an NPC (`npc_of`): `{topics, line}` - the
    /// topics they answer, and the line said for `topic` (empty: the greeting), or null.
    pub fn play(&self, npc: &Value, topic: &str, choice: i64, st: &PlayState) -> Value {
        let mut answers = Vec::new();
        let mut allowed = HashSet::new();
        if st.voice {
            // A voice line: the first passing response of that Voice topic, its sound and its result.
            let line = self.pick(&topic.trim().to_lowercase(), npc, st, 0, true).map(|(line, pos, _)| {
                json!({"topic": line.topic, "id": line.key, "n": pos + 1, "text": line.text(), "script": line.script(), "sound": text(line.rec.get("sound_path"))})
            });
            return json!({"topics": [], "line": line});
        }
        for (name, low) in self.topics.get_or_init(|| self.topic_names(TOPIC).into_iter().map(|n| (n.clone(), n.to_lowercase())).collect()) {
            // The game's topic list ignores the NPC's disposition (a click tests it).
            if self.pick(low, npc, st, 0, false).is_some() {
                answers.push(name.clone());
                allowed.insert(low.clone());
            }
        }
        let asked = topic.trim().to_lowercase();
        let got = if !asked.is_empty() {
            // No response passes: the game says its "Info Refusal" (a persuasion topic), if it has one.
            // (An Info Refusal with no text shows nothing.)
            // A choice no response answers shows nothing in the game (r52 3).
            self.pick(&asked, npc, st, choice, true).or_else(|| {
                if choice != 0 && st.game.is_some() {
                    return None;
                }
                self.pick("info refusal", npc, st, 0, true).filter(|(line, _, _)| !line.text().trim().is_empty())
            })
        } else {
            // Only "Greeting 0" to "Greeting 9", the first with a passing response, even one with no text.
            (0..=9).find_map(|n| {
                let name = format!("greeting {n}");
                self.kind(&name).eq_ignore_ascii_case(GREETING).then(|| self.pick(&name, npc, st, 0, true)).flatten()
            })
        };
        let line = got.map(|(line, pos, unchecked)| {
            let eff = line.effects();
            let mut said = json!({
                "topic": line.topic,
                "id": line.key,
                "n": pos + 1,
                "segments": self.segments(&line.text(), Some(&allowed)),
                "choices": eff.choices.iter().map(|(l, n)| json!({"label": l, "n": n})).collect::<Vec<_>>(),
                "goodbye": eff.goodbye,
                "conditions": condition_lines(&line.rec),
                "unchecked": unchecked,
                "addtopics": eff.addtopics,
                "journal": eff.journal.iter().map(|(q, i)| json!({"quest": q, "index": i})).collect::<Vec<_>>(),
            });
            if st.game.is_some() {
                // Play runs the result script itself, and shows the voice and the text.
                said["script"] = json!(line.script());
                said["text"] = json!(line.text());
                said["sound"] = json!(text(line.rec.get("sound_path")));
            }
            said
        });
        json!({"topics": answers, "line": line})
    }
}

/// A map being drawn.
struct Map {
    nodes: IndexMap<String, Value>,
    edges: Vec<Value>,
    seen: HashSet<(String, String, String)>,
    capped: bool,
}

impl Map {
    /// Adds a node unless the map is full; whether it is there.
    fn node(&mut self, nid: &str, kind: &str, label: &str, depth: i64, responses: usize) -> bool {
        if self.nodes.contains_key(nid) {
            return true;
        }
        if self.nodes.len() >= MAP_CAP {
            self.capped = true;
            return false;
        }
        self.nodes.insert(nid.to_string(), json!({"id": nid, "kind": kind, "label": label, "depth": depth, "responses": responses}));
        true
    }

    /// Adds an edge once, between nodes on the map.
    fn edge(&mut self, a: &str, b: &str, kind: &str) {
        if self.nodes.contains_key(a) && self.nodes.contains_key(b) && self.seen.insert((a.to_string(), b.to_string(), kind.to_string())) {
            self.edges.push(json!({"from": a, "to": b, "kind": kind}));
        }
    }
}

impl Editor {
    /// The whole load order's dialogue with the patch's topics, responses and typed
    /// changes to responses laid over (built again when those change).
    pub fn dialogue_index(&self) -> Arc<DialogueIndex> {
        let made: Vec<(String, String, String, Value)> = self
            .queue
            .new_records()
            .filter(|m| m.record_type == "Dialogue" || m.record_type == "DialogueInfo")
            .map(|m| (m.record_type.clone(), m.topic.clone(), m.key.clone(), m.record.clone()))
            .collect();
        let mut edits: IndexMap<String, IndexMap<String, Value>> = IndexMap::new();
        for ((rtype, key), choices) in self.queue.fields().iter() {
            if rtype == "DialogueInfo" {
                for c in choices {
                    if let Choice::Value { path, value } = c {
                        edits.entry(key.clone()).or_default().insert(path.clone(), value.clone());
                    }
                }
            }
        }
        let sig = json!([made.iter().map(|(t, tp, k, r)| json!([t, tp, k, r])).collect::<Vec<_>>(), edits.iter().map(|(k, v)| json!([k, v.iter().map(|(p, x)| json!([p, x])).collect::<Vec<_>>()])).collect::<Vec<_>>()]).to_string();
        let mut cached = self.dial_index.lock().unwrap_or_else(|p| p.into_inner());
        if let Some((have, index)) = cached.as_ref()
            && *have == sig
        {
            return index.clone();
        }
        let plugins: Vec<(String, Arc<Vec<Value>>)> = self.session.order().iter().map(|n| (n.clone(), self.session.dialogue(n))).collect();
        let index = Arc::new(DialogueIndex::new(&plugins, &made, &edits));
        *cached = Some((sig, index.clone()));
        index
    }

    /// `find_last`, kept while the load order's files and the patch stay as they are. A conversation asks about the same
    /// speaker, faction, script and settings at each step, and each question to the key index checks every plugin again:
    /// some 70 of them a click, seconds on a big load order.
    /// The ids Play's conditions are looked up in (`KnownIds`), read once for each state of the load order and the patch.
    fn play_known(&self) -> Arc<KnownIds> {
        let at = (self.session.generation(), self.queue.revision);
        if let Some((when, k)) = self.play_known.lock().unwrap_or_else(|p| p.into_inner()).as_ref()
            && *when == at
        {
            return k.clone();
        }
        let mut by_tag = HashMap::new();
        for t in KnownIds::TAGS {
            let mut have = self.plugin_ids(t);
            have.extend(self.queue.new_records().filter(|m| crate::key::tag_of(&m.record_type) == Some(t)).map(|m| m.key.to_lowercase()));
            by_tag.insert(t.to_string(), have);
        }
        let k = Arc::new(KnownIds { by_tag });
        *self.play_known.lock().unwrap_or_else(|p| p.into_inner()) = Some((at, k.clone()));
        k
    }

    fn play_find(&self, tag: &'static str, id: &str) -> Option<Arc<Found>> {
        let at = (self.session.generation(), self.queue.revision);
        let key = (tag, id.trim().to_lowercase());
        {
            let mut kept = self.play_found.lock().unwrap_or_else(|p| p.into_inner());
            if kept.0 != at {
                *kept = (at, HashMap::new());
            }
            if let Some(hit) = kept.1.get(&key) {
                return hit.clone();
            }
        }
        let got = self.find_last(tag, id).map(Arc::new);
        self.play_found.lock().unwrap_or_else(|p| p.into_inner()).1.insert(key, got.clone());
        got
    }

    /// `editDialoguePlay`: the rehearsal for the NPC (or creature) `speaker`, with
    /// `speaker` (the NPC as read) in the answer.
    pub fn dialogue_play(&self, speaker: &str, topic: &str, choice: i64, st: &PlayState) -> Result<Value, EditError> {
        let who = speaker.trim();
        if who.is_empty() {
            return err("Choose who to talk to (an NPC's id)");
        }
        let started = std::time::Instant::now();
        let Some(found) = self.play_find("NPC_", who).or_else(|| self.play_find("CREA", who)) else {
            return err(format!("{speaker} is not an NPC or creature of this load order"));
        };
        let npc = npc_of(found.record());
        let mut st = st.clone();
        // Play: a condition naming something nothing defines is dropped, as the game drops it (r112 §5).
        if st.game.is_some() {
            st.known = Some(self.play_known());
        }
        // Play: the disposition the game would compute, and the fine's globals (r52 2, 7.1).
        let mut facts = None;
        let mut standing = Vec::new();
        if let Some(g) = st.game.as_deref() {
            let gmst = |id: &str| self.play_find("GMST", id).and_then(|f| crate::dialogue_game::gmst_value(f.record()));
            let num = |id: &str, d: f64| gmst(id).and_then(|v| v.as_f64()).unwrap_or(d);
            let faction = text(found.record().get("faction"));
            let fact = (!faction.is_empty()).then(|| self.play_find("FACT", &faction)).flatten();
            let base = g.base_disposition.unwrap_or_else(|| found.record().get("data").and_then(|d| d.get("disposition")).and_then(Value::as_i64).unwrap_or(50));
            let disposition = crate::dialogue_game::disposition(base, &npc, fact.as_ref().map(|f| f.record()), &st, num);
            let globals = crate::dialogue_game::fine_globals(g.bounty, g.gold, num);
            // The conditions on the player's standing in the speaker's faction: reactions, expelled, the next rank.
            standing = crate::dialogue_game::faction_values(&faction, fact.as_ref().map(|f| f.record()), &st, g);
            let mut said = serde_json::Map::new();
            for id in crate::dialogue_game::PLAY_GMSTS {
                if let Some(v) = gmst(id) {
                    said.insert((*id).to_string(), v);
                }
            }
            facts = Some((disposition, globals, said));
        }
        if let Some(g) = st.game.as_deref_mut() {
            for (name, v) in standing {
                g.values.insert(name.to_string(), v);
            }
            // The speaker's Reputation condition reads its record's reputation (dialogue_and_journal.md 4.4; r112 §7).
            if let Some(rep) = found.record().get("data").and_then(|d| d.get("reputation")).and_then(Value::as_f64) {
                g.values.entry("reputation".to_string()).or_insert(rep);
            }
        }
        if let Some((disposition, globals, _)) = &facts {
            st.disposition = *disposition;
            for (name, v) in globals {
                st.globals.insert(name.to_string(), *v);
            }
        }
        let st = &st;
        // Their rank in their faction (the record's), for the conditions that ask.
        let mut checked = npc.clone();
        if st.game.is_some() {
            checked["creature"] = json!(found.record().get("type").and_then(Value::as_str) == Some("Creature"));
        }
        checked["rank"] = json!(found.record().get("data").and_then(|d| d.get("rank")).and_then(Value::as_i64).unwrap_or(0));
        // Their script's locals (0 as it starts), with the scene's values over them.
        let script = text(found.record().get("script"));
        let mut locals = serde_json::Map::new();
        if st.given
            && !script.trim().is_empty()
            && let Some(sc) = self.play_find("SCPT", script.trim())
        {
            for name in declared_locals(&text(sc.record().get("text"))) {
                let v = st.locals.get(&name).copied().unwrap_or(0.0);
                locals.insert(name, json!(v));
            }
        }
        if st.given {
            checked["locals"] = Value::Object(locals);
        }
        let found_ms = started.elapsed().as_millis() as u64;
        let index = self.dialogue_index();
        let index_ms = started.elapsed().as_millis() as u64 - found_ms;
        let mut out = index.play(&checked, topic, choice, st);
        // Play runs the line's result itself: what the game runs of one with a mistake, compiled here as the game compiles
        // it when the line is said, with the speaker's locals (r112 §6; `95_wg_play_talk.js` `runResult`).
        let result = out["line"].get("script").and_then(Value::as_str).filter(|s| !s.trim().is_empty()).map(str::to_string);
        if let Some(result) = result
            && let Some(fate) = self.script_compiler().check_result_fate(&result, who).1
        {
            out["line"]["fate"] = fate.to_json();
        }
        let ms = started.elapsed().as_millis() as u64;
        // Where a slow answer's time went, for the Log.
        if st.game.is_some() && ms >= 500 {
            out["took"] = json!({"ms": ms, "records": found_ms, "dialogue": index_ms, "pick": ms - found_ms - index_ms});
        }
        out["speaker"] = npc;
        if st.game.is_some() {
            out["services"] = json!(crate::dialogue_game::services(found.record()));
            out["speaker"]["creature"] = checked["creature"].clone();
            out["speaker"]["rank"] = checked["rank"].clone();
        }
        if let Some((disposition, globals, said)) = facts {
            out["disposition"] = json!(disposition);
            out["globals"] = Value::Object(globals.into_iter().map(|(n, v)| (n.to_string(), json!(v))).collect());
            out["gmst"] = Value::Object(said);
        }
        Ok(out)
    }

    /// `editWhoCanSay`: the NPCs a response's speaker conditions (as the patch leaves the
    /// response) let say it - `{npcs: [{id, name}], count, capped, unchecked}`. Checked:
    /// the speaker's id, race, class, faction (and rank), sex, and the conditions naming
    /// ids; the rest depends on the game being played and is listed as not checked.
    pub fn who_can_say(&self, info_id: &str, limit: usize) -> Result<Value, EditError> {
        let Some(found) = self.find("INFO", info_id, None) else {
            return err("That response is not in this load order");
        };
        let info = self.as_written(&found);
        let want = |k: &str| low(info.get(k));
        let data = info.get("data").filter(|d| d.is_object()).cloned().unwrap_or(json!({}));
        let rank = data.get("speaker_rank").map_or(Some(-1.0), Value::as_f64).map_or(-1, |r| r.trunc() as i64);
        let sex = if data.get("speaker_sex").is_some_and(truthy) { text(data.get("speaker_sex")) } else { "Any".into() };
        let mut nots: HashMap<&str, HashSet<String>> = ["NotId", "NotFaction", "NotClass", "NotRace"].iter().map(|k| (*k, HashSet::new())).collect();
        let mut unchecked = Vec::new();
        if !text(info.get("speaker_cell")).trim().is_empty() {
            unchecked.push(format!("the cell ({})", str_of(&info["speaker_cell"])));
        }
        for f in info.get("filters").and_then(Value::as_array).into_iter().flatten() {
            let kind = text(f.get("filter_type"));
            if let Some(set) = nots.get_mut(kind.as_str()) {
                set.insert(text(f.get("id")).to_lowercase());
            } else if !kind.is_empty() && kind != "None" {
                let label = if f.get("id").is_some_and(truthy) { text(f.get("id")) } else { text(f.get("function")) };
                unchecked.push(format!("{kind} {label}").trim().to_string());
            }
        }
        let mut winners: std::collections::BTreeMap<String, Value> = std::collections::BTreeMap::new();
        for plugin in self.session.order() {
            for (k, r) in self.session.records(plugin, "NPC_").iter() {
                if r.get("type").and_then(Value::as_str) == Some("Npc") {
                    winners.insert(k.clone(), r.clone());
                }
            }
        }
        let mut npcs = Vec::new();
        let mut count = 0;
        for (key, npc) in &winners {
            if !want("speaker_id").is_empty() && *key != want("speaker_id") {
                continue;
            }
            let field = |k: &str| text(npc.get(k)).to_lowercase();
            if !want("speaker_race").is_empty() && field("race") != want("speaker_race") {
                continue;
            }
            if !want("speaker_class").is_empty() && field("class") != want("speaker_class") {
                continue;
            }
            if !speaker_is("speaker_faction", &want("speaker_faction"), &field("faction")) {
                continue;
            }
            // A rank other than -1 is compared whatever the faction named; an NPC with no faction fails.
            if rank != -1 {
                let npc_rank = npc.get("data").and_then(|d| d.get("rank")).and_then(Value::as_f64).map_or(0, |r| r.trunc() as i64);
                if field("faction").is_empty() || npc_rank < rank {
                    continue;
                }
            }
            let flags: HashSet<String> = match npc.get("npc_flags") {
                Some(Value::Array(a)) => a.iter().map(|v| str_of(v).trim().to_uppercase()).collect(),
                v => text(v).split('|').map(|p| p.trim().to_uppercase()).filter(|p| !p.is_empty()).collect(),
            };
            let female = flags.contains("FEMALE");
            if (sex == "Male" && female) || (sex == "Female" && !female) {
                continue;
            }
            if nots["NotId"].contains(key) || nots["NotFaction"].contains(&field("faction")) {
                continue;
            }
            if nots["NotClass"].contains(&field("class")) || nots["NotRace"].contains(&field("race")) {
                continue;
            }
            count += 1;
            if npcs.len() < limit {
                let id = if npc.get("id").is_some_and(truthy) { text(npc.get("id")) } else { key.clone() };
                npcs.push(json!({"id": id, "name": text(npc.get("name"))}));
            }
        }
        Ok(json!({"npcs": npcs, "count": count, "capped": count > limit, "unchecked": unchecked}))
    }
}

#[cfg(test)]
mod tests {
    /// A `Choice` condition compares the number clicked with its own by its comparison, and
    /// fails with nothing clicked.
    #[test]
    fn a_choice_condition_uses_its_comparison() {
        use super::{choice_gate, choice_passes};
        let rec = |comp: &str, v: i64| serde_json::json!({"filters": [{"filter_type": "Function", "function": "Choice", "comparison": comp, "value": {"type": "Integer", "data": v}}]});
        assert_eq!(choice_passes(&rec("Equal", 2), 2), Some(true));
        assert_eq!(choice_passes(&rec("Equal", 2), 3), Some(false));
        assert_eq!(choice_passes(&rec("Greater", 1), 2), Some(true));
        assert_eq!(choice_passes(&rec("Greater", 1), 1), Some(false));
        assert_eq!(choice_passes(&rec("GreaterEqual", 2), 2), Some(true));
        assert_eq!(choice_passes(&rec("Less", 3), 2), Some(true));
        assert_eq!(choice_passes(&rec("LessEqual", 1), 2), Some(false));
        assert_eq!(choice_passes(&rec("NotEqual", 1), 2), Some(true));
        assert_eq!(choice_passes(&rec("Less", 3), 0), Some(false), "nothing clicked");
        assert_eq!(choice_passes(&serde_json::json!({"filters": []}), 0), None);
        assert_eq!(choice_gate(&rec("Greater", 1)), Some((1, "Greater".into())));
    }

    /// The five Not conditions read "NPC is not ..." whatever their operator and number, as the game
    /// tests them (cs-ghidra/archive/r112_dialogue_leftovers.md 1).
    #[test]
    fn the_not_conditions_always_read_as_not() {
        let flt = |ftype: &str, id: &str, comp: &str, v: f64| serde_json::json!({"filter_type": ftype, "id": id, "comparison": comp, "value": {"type": "Integer", "data": v}});
        for (comp, v) in [("Equal", 1.0), ("Equal", 0.0), ("NotEqual", 0.0), ("Less", 3.0)] {
            assert_eq!(super::describe_filter(&flt("NotFaction", "Hlaalu", comp, v)).as_deref(), Some("NPC is not a member of faction Hlaalu"));
            assert_eq!(super::describe_filter(&flt("NotCell", "Balmora", comp, v)).as_deref(), Some("NPC is not located in cell Balmora"));
            assert_eq!(super::describe_filter(&flt("NotId", "fargoth", comp, v)).as_deref(), Some("NPC is not fargoth"));
        }
    }

    /// The In game rehearsal's game state: NotCell checked against the cell given; the
    /// player's sex, level, faction and rank; the speaker's rank; globals, quests and items,
    /// and with a new game what is not set at 0.
    #[test]
    fn the_rehearsal_checks_the_game_state_it_is_given() {
        use super::{DialogueIndex, PlayState};
        let npc = serde_json::json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 2});
        let flt = |ftype: &str, func: &str, id: &str, comp: &str, v: f64| serde_json::json!({"filter_type": ftype, "function": func, "id": id, "comparison": comp, "value": {"type": "Integer", "data": v}});
        let rec = |filters: Vec<serde_json::Value>| serde_json::json!({"data": {}, "filters": filters});
        let ok = |r: &serde_json::Value, st: &PlayState| DialogueIndex::speaker_ok(r, &npc, st, 0, Disposition::Normal);
        let mut st = PlayState::basic("Seyda Neen, Census and Excise Office", 0, false);
        // Not in Seyda Neen: false in Seyda Neen, and no longer only assumed.
        let not_sn = rec(vec![flt("NotCell", "", "Seyda Neen", "Equal", 0.0)]);
        assert!(!ok(&not_sn, &st).0);
        assert!(ok(&not_sn, &PlayState::basic("Balmora", 0, false)) == (true, vec![]));
        assert!(!ok(&not_sn, &PlayState::basic("", 0, false)).1.is_empty(), "no cell: assumed");
        // The operator and number are not looked at (r112 1): `= 1`, as most are written, fails in the cell too.
        let not_sn1 = rec(vec![flt("NotCell", "", "Seyda Neen", "Equal", 1.0)]);
        assert!(!ok(&not_sn1, &st).0);
        assert_eq!(ok(&not_sn1, &PlayState::basic("Balmora", 0, false)), (true, vec![]));
        for (ftype, id) in [("NotId", "fargoth"), ("NotRace", "Wood Elf"), ("NotClass", "Commoner")] {
            for (comp, v) in [("Equal", 1.0), ("Equal", 0.0), ("NotEqual", 1.0), ("Greater", 5.0)] {
                assert!(!ok(&rec(vec![flt(ftype, "", id, comp, v)]), &st).0, "{ftype} {comp} {v}: the speaker matches, so it fails");
                assert_eq!(ok(&rec(vec![flt(ftype, "", "someone_else", comp, v)]), &st), (true, vec![]), "{ftype} {comp} {v}: no match passes");
            }
        }
        // The player: female, level 5.
        let female = rec(vec![flt("Function", "PcSex", "", "Equal", 1.0)]);
        assert!(!ok(&female, &st).1.is_empty(), "not set: assumed");
        st.pc_sex = Some("Male".into());
        assert!(!ok(&female, &st).0);
        st.pc_sex = Some("Female".into());
        assert_eq!(ok(&female, &st), (true, vec![]));
        st.pc_level = Some(5.0);
        assert!(!ok(&rec(vec![flt("Function", "PcLevel", "", "GreaterEqual", 10.0)]), &st).0);
        // The speaker's rank from their record, or as set.
        let ranked = serde_json::json!({"data": {"speaker_rank": 3}, "filters": []});
        assert!(!ok(&ranked, &st).0);
        st.npc_rank = Some(4);
        assert!(ok(&ranked, &st).0);
        // The player's faction and rank.
        let guild = serde_json::json!({"data": {"player_rank": 2}, "player_faction": "Mages Guild", "filters": []});
        assert!(ok(&guild, &st).0 && !ok(&guild, &st).1.is_empty(), "not set: assumed");
        st.pc_faction = Some("Fighters Guild".into());
        assert!(!ok(&guild, &st).0);
        st.pc_faction = Some("Mages Guild".into());
        st.pc_rank = Some(1);
        assert!(!ok(&guild, &st).0);
        st.pc_rank = Some(2);
        assert_eq!(ok(&guild, &st), (true, vec![]));
        // Globals, quests, items: as set; a new game's start for what is not.
        let quest = rec(vec![flt("Journal", "", "A1_1_FindSpymaster", "GreaterEqual", 10.0)]);
        assert!(ok(&quest, &st).0 && !ok(&quest, &st).1.is_empty(), "not set, not a new game: assumed");
        st.new_game = true;
        assert!(!ok(&quest, &st).0, "a new game: at 0");
        st.journal.insert("a1_1_findspymaster".into(), 14.0);
        assert_eq!(ok(&quest, &st), (true, vec![]));
        st.globals.insert("pcrace".into(), 4.0);
        assert!(!ok(&rec(vec![flt("Global", "", "PCRace", "Equal", 3.0)]), &st).0);
        assert!(!ok(&rec(vec![flt("Item", "", "Gold_001", "GreaterEqual", 100.0)]), &st).0);
        // Several factions (a save's): the rank is the one in the faction asked about.
        st.factions.insert("fighters guild".into(), 0);
        st.factions.insert("mages guild".into(), 3);
        assert_eq!(ok(&guild, &st), (true, vec![]));
        st.factions.insert("mages guild".into(), 1);
        assert!(!ok(&guild, &st).0);
        let fighters = serde_json::json!({"data": {"player_rank": 0}, "player_faction": "Fighters Guild", "filters": []});
        assert!(ok(&fighters, &st).0, "rank 0 of a faction: any member (the game has no not-a-member rule)");
        let outsiders = serde_json::json!({"data": {"player_rank": -1}, "player_faction": "Thieves Guild", "filters": []});
        assert!(!ok(&outsiders, &st).0, "a faction the player is not in");
        // The speaker's locals: their script's, with the scene's values.
        let local = rec(vec![flt("Local", "", "noLore", "Equal", 1.0)]);
        let not_local = rec(vec![flt("NotLocal", "", "noLore", "Equal", 0.0)]);
        assert!(ok(&local, &st).0 && !ok(&local, &st).1.is_empty(), "the script not known: assumed");
        let ok2 = |r: &serde_json::Value, n: &serde_json::Value| DialogueIndex::speaker_ok(r, n, &st, 0, Disposition::Normal);
        let scripted = serde_json::json!({"id": "fargoth", "rank": 2, "locals": {"nolore": 1.0}});
        let plain = serde_json::json!({"id": "fargoth", "rank": 2, "locals": {}});
        assert_eq!(ok2(&local, &scripted), (true, vec![]));
        // Not Local is the comparison reversed (r112 2): `noLore = 0` passes with noLore at 1, fails at 0.
        assert_eq!(ok2(&not_local, &scripted), (true, vec![]), "NotLocal: the script has it, and it is not 0");
        let zero = serde_json::json!({"id": "fargoth", "rank": 2, "locals": {"nolore": 0.0}});
        assert!(!ok2(&not_local, &zero).0, "NotLocal: the script has it at 0");
        assert!(!ok2(&rec(vec![flt("NotLocal", "", "noLore", "Greater", 0.0)]), &scripted).0, "NotLocal > 0 with 1: the comparison holds, so it fails");
        assert!(!ok2(&local, &plain).0, "Local: no such variable fails");
        assert_eq!(ok2(&not_local, &plain), (true, vec![]));
        assert_eq!(declared_locals("begin x\nshort noLore ; the flag\nFloat timer\n; long hidden\nlong a, b\nend"), ["nolore", "timer", "a"]);
    }

    use super::*;

    /// An index over one plugin of `(topic, kind)` and `(topic, response, text, data)` records.
    fn index_of(topics: &[(&str, &str)], infos: &[(&str, &str, &str, Value)]) -> DialogueIndex {
        let mut records = Vec::new();
        for (t, kind) in topics {
            records.push(json!({"type": "Dialogue", "id": t, "dialogue_type": kind}));
            let mut prev = String::new();
            for (topic, id, body, data) in infos.iter().filter(|i| i.0.eq_ignore_ascii_case(t)) {
                let _ = topic;
                let mut d = json!({"disposition": 0, "speaker_rank": -1, "speaker_sex": "Any", "player_rank": -1});
                for (k, v) in data.as_object().into_iter().flatten() {
                    d[k] = v.clone();
                }
                records.push(json!({"type": "DialogueInfo", "id": id, "prev_id": prev, "flags": "", "text": body, "data": d, "filters": []}));
                prev = id.to_string();
            }
        }
        DialogueIndex::new(&[("A.esp".to_string(), Arc::new(records))], &[], &IndexMap::new())
    }

    /// The quick look at who may say a response changes no pick: against the plain walk, each response asked in full, for
    /// several speakers, every topic, with and without the disposition, and with a choice.
    #[test]
    fn the_quick_pick_is_the_plain_one() {
        let who = [("", "", "", ""), ("fargoth", "", "", ""), ("", "Wood Elf", "", ""), ("", "", "Commoner", ""), ("", "", "", "Temple"), ("Arrille", "High Elf", "", ""), ("", "Wood Elf", "Commoner", "")];
        let mut records = Vec::new();
        for t in 0..60 {
            records.push(json!({"type": "Dialogue", "id": format!("topic {t}"), "dialogue_type": "Topic"}));
            let mut prev = String::new();
            for n in 0..25 {
                let k = t * 7 + n * 13;
                let (id, race, class, faction) = who[k % who.len()];
                let filters = match k % 5 {
                    0 => json!([{"filter_type": "Function", "function": "Choice", "comparison": "Equal", "value": {"type": "Integer", "data": 1 + k % 3}}]),
                    1 => json!([{"filter_type": "NotRace", "id": "Wood Elf", "comparison": "Equal", "value": {"type": "Integer", "data": 0}}]),
                    2 => json!([{"filter_type": "Item", "id": "key", "comparison": "Greater", "value": {"type": "Integer", "data": 0}}]),
                    _ => json!([]),
                };
                let key = format!("{t}-{n}");
                records.push(json!({"type": "DialogueInfo", "id": key, "prev_id": prev, "flags": if k % 11 == 0 { "DELETED" } else { "" }, "text": "x", "filters": filters,
                    "speaker_id": id, "speaker_race": race, "speaker_class": class, "speaker_faction": faction,
                    "data": {"disposition": k % 90, "speaker_rank": -1, "speaker_sex": "Any", "player_rank": -1}}));
                prev = key;
            }
        }
        let idx = DialogueIndex::new(&[("A.esp".to_string(), Arc::new(records))], &[], &IndexMap::new());
        let plain = |topic: &str, npc: &Value, st: &PlayState, choice: i64, disposition: bool| {
            let test = if disposition { Disposition::Normal } else { Disposition::Ignored };
            idx.lines[topic].iter().filter(|l| !text(l.rec.get("flags")).to_uppercase().contains("DELETED")).find(|l| DialogueIndex::speaker_ok(&l.rec, npc, st, choice, test).0).map(|l| l.key.clone())
        };
        let mut picked = HashSet::new();
        for game in [json!({"pcRace": "Breton", "game": {}, "newGame": true}), json!({"pcRace": "Breton", "game": {}, "newGame": true, "items": {"key": 1}})] {
            let st = PlayState::from_request("Balmora", 40, false, Some(&game));
            for npc in [
                json!({"id": "FARGOTH", "race": "wood elf", "class": "Commoner", "faction": "", "sex": "Male", "locals": {}}),
                json!({"id": "arrille", "race": "High Elf", "class": "Trader", "faction": "", "sex": "Male", "locals": {}}),
                json!({"id": "priest", "race": "Dark Elf", "class": "Priest", "faction": "temple", "rank": 2, "sex": "Female", "locals": {}}),
                json!({"id": "fargoth", "creature": true, "locals": {}}),
            ] {
                for t in 0..60 {
                    let topic = format!("topic {t}");
                    for (choice, disposition) in [(0, false), (0, true), (2, true)] {
                        let got = idx.pick(&topic, &npc, &st, choice, disposition).map(|(l, _, _)| l.key.clone());
                        assert_eq!(got, plain(&topic, &npc, &st, choice, disposition), "{topic} {choice} {npc}");
                        picked.extend(got);
                    }
                }
            }
        }
        assert!(picked.len() > 60, "the speakers differ: {}", picked.len());
    }

    fn linked(idx: &DialogueIndex, text: &str) -> Vec<(String, String)> {
        idx.segments(text, None).iter().filter_map(|s| s.get("topic").map(|t| (s["t"].as_str().unwrap().to_string(), t.as_str().unwrap().to_string()))).collect()
    }

    /// The game's marking rule (r14 section 3): the first topic of the list wins, not the longest; a
    /// prefix with nothing checked after it; only after the start, a space, a newline or a quote.
    #[test]
    fn hyperlinks_are_marked_as_the_game_marks_them() {
        let idx = index_of(&[("Ald", "Topic"), ("Ald'ruhn", "Topic"), ("Balmora", "Topic"), ("little secret", "Topic"), ("Secret", "Topic"), ("Greeting 0", "Greeting"), ("Bark", "Voice"), ("Jobs", "Journal")], &[]);
        let one = |t: &str| linked(&idx, t);
        // The first of the list wins, not the longest: "Ald" takes the start of "Ald'ruhn".
        assert_eq!(one("I was in Ald'ruhn."), [("Ald".to_string(), "Ald".to_string())]);
        // A prefix, with no end-of-word check; case-insensitive.
        assert_eq!(one("From BALMORAN?"), [("BALMORA".to_string(), "Balmora".to_string())]);
        // The place must follow the start, a space, a newline, a quote or an apostrophe: not "(" or "-".
        assert!(one("(Balmora) and -Balmora and xBalmora").is_empty());
        assert_eq!(one("Balmora"), [("Balmora".to_string(), "Balmora".to_string())]);
        assert_eq!(one("say \"Balmora\"\nBalmora 'Ald").len(), 3);
        // A topic of the list earlier claims the place; "secret" alone inside "little secret" is not marked twice.
        assert_eq!(one("a little secret"), [("little secret".to_string(), "little secret".to_string())]);
        // Greeting and Journal names are marked; a Voice topic is not.
        assert_eq!(one("Jobs and Greeting 0 and Bark"), [("Jobs".to_string(), "Jobs".to_string()), ("Greeting 0".to_string(), "Greeting 0".to_string())]);
        // Marks the text has are honored (their markers stripped), and block the places inside them.
        let segs = idx.segments("Go to @Balmora# or @nowhere# now, @Ald", None);
        let plain: String = segs.iter().map(|s| s["t"].as_str().unwrap()).collect();
        assert_eq!(plain, "Go to Balmora or nowhere now, @Ald");
        assert_eq!(linked(&idx, "Go to @balmora#, @Secret#"), [("balmora".to_string(), "Balmora".to_string()), ("Secret".to_string(), "Secret".to_string())]);
        // An '@' never closed blocks what follows it.
        assert!(one("@ open Balmora").is_empty());
        // `allowed` (the display rule) still decides which marks are live.
        let only: HashSet<String> = ["ald".to_string()].into_iter().collect();
        assert_eq!(idx.segments("Balmora Ald", Some(&only)).iter().filter(|s| s.get("topic").is_some()).count(), 1);
    }

    #[test]
    fn links_out_of_a_line_follow_the_marking_rule() {
        let data = json!({});
        let idx = index_of(&[("Ald", "Topic"), ("Balmora", "Topic"), ("Bark", "Voice"), ("Zzq", "Journal")], &[("Ald", "a1", "Visit Balmoran, near (Ald).", data.clone()), ("Bark", "b1", "Balmora!", data.clone()), ("Zzq", "q1", "Balmora quest", json!({"disposition": 10}))]);
        assert_eq!(idx.links_of(&idx.lines["ald"][0]), ["Balmora"]);
        assert!(idx.links_of(&idx.lines["bark"][0]).is_empty(), "no word is marked in a voice line");
        assert_eq!(idx.links_of(&idx.lines["zzq"][0]), ["Balmora"]);
    }

    /// The topic list ignores disposition; a click and a greeting test it; with no passing response a
    /// click says "Info Refusal"; Service Refusal tests it reversed; only "Greeting 0" to "Greeting 9".
    #[test]
    fn the_rehearsal_follows_the_games_picker() {
        let npc = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 2});
        let d = |n: i64| json!({"disposition": n});
        let idx = index_of(
            &[("rumors", "Topic"), ("Info Refusal", "Persuasion"), ("Service Refusal", "Persuasion"), ("Greeting 1", "Greeting"), ("Greeting 2", "Greeting"), ("Greeting 10", "Greeting")],
            &[
                ("rumors", "r1", "Rumors.", d(60)),
                ("Info Refusal", "ir", "I will not say.", d(0)),
                ("Service Refusal", "sr_low", "Sorry.", d(20)),
                ("Service Refusal", "sr_high", "Not for you.", d(50)),
                ("Greeting 1", "g1", "", d(0)),
                ("Greeting 2", "g2", "Second.", d(0)),
                ("Greeting 10", "g10", "Tenth.", d(0)),
            ],
        );
        let st = PlayState::basic("", 30, false);
        // The list shows rumors at disposition 30 although its response needs 60; clicking it is refused.
        let out = idx.play(&npc, "", 0, &st);
        assert_eq!(out["topics"], json!(["rumors"]));
        let out = idx.play(&npc, "rumors", 0, &st);
        assert_eq!(out["line"]["topic"], "Info Refusal");
        assert_eq!(out["line"]["id"], "ir");
        assert_eq!(idx.play(&npc, "rumors", 0, &PlayState::basic("", 60, false))["line"]["id"], "r1");
        // Service Refusal: skipped when the response's disposition is at or below the NPC's.
        assert_eq!(idx.play(&npc, "service refusal", 0, &st)["line"]["id"], "sr_high");
        assert_eq!(idx.play(&npc, "service refusal", 0, &PlayState::basic("", 10, false))["line"]["id"], "sr_low");
        // The first greeting that passes, even with no text; "Greeting 10" is never said.
        let out = idx.play(&npc, "", 0, &st);
        assert_eq!(out["line"]["id"], "g1");
        assert_eq!(out["line"]["segments"], json!([]));
    }

    /// Play drops a condition that names something nothing defines, as the game does when the response loads
    /// (cs-ghidra/archive/r112_dialogue_leftovers.md 5); with no lookup every condition stands, as before.
    #[test]
    fn play_drops_a_condition_naming_what_is_missing() {
        use super::{KnownIds, PlayState};
        let npc = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 0});
        let mut k = KnownIds::default();
        for (t, ids) in [("RACE", vec!["wood elf", "dark elf"]), ("CLAS", vec!["commoner"]), ("GLOB", vec!["pcrace"]), ("FACT", vec!["mages guild"])] {
            k.by_tag.insert(t.to_string(), ids.into_iter().map(String::from).collect());
        }
        let mut st = PlayState::basic("", 50, false);
        let flt = |ftype: &str, id: &str| json!({"filter_type": ftype, "function": "", "id": id, "comparison": "Equal", "value": {"type": "Integer", "data": 1}});
        let gone_class = json!({"speaker_class": "Thief_Missing", "filters": []});
        let other_race = json!({"speaker_race": "Dark Elf", "filters": []});
        let gone_glob = json!({"filters": [flt("Global", "nothing_defines_me")]});
        let gone_pcf = json!({"player_faction": "Guild Nobody Made", "data": {"player_rank": 0}, "filters": []});
        let ok = |r: &Value, st: &PlayState| DialogueIndex::speaker_ok(r, &npc, st, 0, Disposition::Ignored).0;
        assert!(!ok(&gone_class, &st) && !ok(&other_race, &st), "no lookup: both stand");
        st.known = Some(std::sync::Arc::new(k));
        assert!(ok(&gone_class, &st), "a class nothing defines: dropped, open to all");
        assert!(!ok(&other_race, &st), "a race the load order has still stands");
        assert!(ok(&gone_glob, &st), "a global nothing defines: the slot cleared, passes");
        st.pc_faction = Some("-".into());
        assert!(ok(&gone_pcf, &st), "a PC faction nothing defines: dropped");
        let ffff = json!({"speaker_faction": "FFFF", "filters": []});
        let member = json!({"id": "ajira", "race": "Wood Elf", "class": "Commoner", "faction": "Mages Guild", "sex": "Female", "rank": 1});
        assert!(!DialogueIndex::speaker_ok(&ffff, &member, &st, 0, Disposition::Ignored).0, "FFFF is no lookup: still no faction only");
    }

    /// "FFFF" as the speaker's faction means no faction (0x4af490, 0x4b0190; cs-ghidra/archive/r112_dialogue_leftovers.md 4):
    /// only a speaker without one says it, in the quick look and in the full test alike.
    #[test]
    fn a_speaker_faction_of_ffff_is_none() {
        let records = vec![
            json!({"type": "Dialogue", "id": "rumors", "dialogue_type": "Topic"}),
            json!({"type": "DialogueInfo", "id": "loner", "prev_id": "", "flags": "", "text": "No guild for me.", "speaker_faction": "FFFF",
                   "data": {"disposition": 0, "speaker_rank": -1, "speaker_sex": "Any", "player_rank": -1}, "filters": []}),
        ];
        let idx = DialogueIndex::new(&[("A.esp".to_string(), Arc::new(records))], &[], &IndexMap::new());
        let st = PlayState::basic("", 50, false);
        let loner = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 0});
        let member = json!({"id": "ajira", "race": "Khajiit", "class": "Alchemist", "faction": "Mages Guild", "sex": "Female", "rank": 1});
        assert_eq!(idx.play(&loner, "rumors", 0, &st)["line"]["id"], "loner");
        assert_ne!(idx.play(&member, "rumors", 0, &st)["line"]["id"], "loner");
        let rec = json!({"speaker_faction": "FFFF"});
        assert!(DialogueIndex::speaker_ok(&rec, &loner, &st, 0, Disposition::Ignored).0);
        assert!(!DialogueIndex::speaker_ok(&rec, &member, &st, 0, Disposition::Ignored).0);
        assert_eq!(super::speaker_line(&rec), "Faction: none");
    }

    /// Service Refusal's reversed test is made only for a response whose disposition is not 0
    /// (0x4b1624; cs-ghidra/archive/r112_dialogue_leftovers.md 3): one at 0 is said at any disposition.
    #[test]
    fn a_service_refusal_at_disposition_0_is_not_tested() {
        let npc = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 2});
        let idx = index_of(&[("Service Refusal", "Persuasion")], &[("Service Refusal", "sr0", "Not today.", json!({"disposition": 0}))]);
        for disp in [0, 30, 100] {
            assert_eq!(idx.play(&npc, "service refusal", 0, &PlayState::basic("", disp, false))["line"]["id"], "sr0", "disposition {disp}");
        }
    }

    #[test]
    fn a_voice_line_is_one_pick_with_no_refusal() {
        let npc = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 0});
        let d = |n: i64| json!({"disposition": n});
        let idx = index_of(&[("Hello", "Voice"), ("Info Refusal", "Persuasion"), ("rumors", "Topic")], &[("Hello", "h1", "Hello there.", d(70)), ("Hello", "h2", "Hm.", d(0)), ("Info Refusal", "ir", "No.", d(0)), ("rumors", "r1", "Rumors.", d(0))]);
        let mut st = PlayState::basic("", 30, false);
        st.voice = true;
        let out = idx.play(&npc, "Hello", 0, &st);
        assert_eq!(out["topics"], json!([]));
        assert_eq!(out["line"]["id"], "h2", "the disposition is tested: {out}");
        st.disposition = 80;
        assert_eq!(idx.play(&npc, "hello", 0, &st)["line"]["id"], "h1");
        assert!(idx.play(&npc, "Flee", 0, &st)["line"].is_null(), "no Info Refusal for a voice");
    }

    #[test]
    fn ranks_are_compared_as_the_game_does() {
        let npc = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "Census", "sex": "Male", "rank": 0});
        let loner = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 0});
        let ok = |r: &Value, n: &Value, st: &PlayState| DialogueIndex::speaker_ok(r, n, st, 0, Disposition::Normal).0;
        let st = PlayState::basic("", 0, false);
        // Speaker rank: -1 asks nothing; any other byte (0 too) is compared, and no faction fails.
        let rec = |b: i64| json!({"data": {"speaker_rank": b}, "filters": []});
        assert!(ok(&rec(-1), &loner, &st));
        assert!(ok(&rec(0), &npc, &st));
        assert!(!ok(&rec(0), &loner, &st));
        assert!(!ok(&rec(1), &npc, &st));
        // The player's faction: a member at the byte's rank or above; -1 and 0 both take any member; no rule against members.
        let mut st = PlayState::basic("", 0, false);
        st.factions.insert("mages guild".into(), 0);
        let guild = |b: i64| json!({"data": {"player_rank": b}, "player_faction": "Mages Guild", "filters": []});
        assert!(ok(&guild(-1), &npc, &st) && ok(&guild(0), &npc, &st));
        assert!(!ok(&guild(1), &npc, &st));
        st.factions.insert("mages guild".into(), 2);
        assert!(ok(&guild(1), &npc, &st) && ok(&guild(2), &npc, &st) && !ok(&guild(3), &npc, &st));
        st.factions.remove("mages guild");
        st.factions.insert("fighters guild".into(), 5);
        assert!(!ok(&guild(-1), &npc, &st) && !ok(&guild(0), &npc, &st), "not a member");
    }

    #[test]
    fn a_pc_rank_with_no_pc_faction_tests_the_speakers_faction() {
        // r73: no PC faction and a rank byte not -1: the player's rank in the speaker's faction.
        let npc = json!({"id": "ajira", "race": "Khajiit", "class": "Alchemist", "faction": "Mages Guild", "sex": "Female", "rank": 1});
        let loner = json!({"id": "fargoth", "race": "Wood Elf", "class": "Commoner", "faction": "", "sex": "Male", "rank": 0});
        let ok = |r: &Value, n: &Value, st: &PlayState| DialogueIndex::speaker_ok(r, n, st, 0, Disposition::Normal);
        let ranked = json!({"data": {"player_rank": 2}, "filters": []});
        let mut st = PlayState::basic("", 0, false);
        st.factions.insert("mages guild".into(), 2);
        assert_eq!(ok(&ranked, &npc, &st), (true, vec![]), "rank 2 in the speaker's faction");
        st.factions.insert("mages guild".into(), 3);
        assert!(ok(&ranked, &npc, &st).0, "rank 3");
        st.factions.insert("mages guild".into(), 1);
        assert!(!ok(&ranked, &npc, &st).0, "rank 1");
        st.factions.clear();
        st.factions.insert("fighters guild".into(), 9);
        assert!(!ok(&ranked, &npc, &st).0, "not a member of the speaker's faction (-1)");
        assert!(!ok(&json!({"data": {"player_rank": 0}, "filters": []}), &npc, &st).0, "rank byte 0: a non-member's -1 fails");
        assert!(ok(&json!({"data": {"player_rank": -1}, "filters": []}), &npc, &st).0, "-1 asks nothing");
        // Play with nothing joined: not a member.
        let mut play = PlayState::basic("", 0, false);
        play.game = Some(Box::default());
        assert!(!ok(&ranked, &npc, &play).0);
        // The rehearsal with no factions given: assumed, and said.
        let (pass, unchecked) = ok(&ranked, &npc, &PlayState::basic("", 0, false));
        assert!(pass && !unchecked.is_empty());
        // A speaker with no faction: not tested, as before (TODO r73).
        assert!(ok(&ranked, &loner, &st).0);
        // With a PC faction, that faction is still the one tested.
        let guild = json!({"data": {"player_rank": 2}, "player_faction": "Fighters Guild", "filters": []});
        assert!(ok(&guild, &npc, &st).0, "rank 9 in the Fighters Guild, not a Mages Guild member");
        st.factions.insert("mages guild".into(), 5);
        st.factions.insert("fighters guild".into(), 1);
        assert!(!ok(&guild, &npc, &st).0, "rank 1 in the Fighters Guild");
    }

    #[test]
    fn scripts_read_for_what_they_do() {
        let e = script_effects("Choice \"Yes\" 1 \"No\" 2 ; ask\nAddTopic \"little secret\"\nJournal MS_Quest 10\nset foo to 1\nset guard->bar to 2\nplayer->AddItem gold_001 5\nGoodbye\nif ( x == 1 )\nModPCFacRep 5 \"Hlaalu\"\nendif");
        assert_eq!(e.choices, vec![("Yes".into(), 1), ("No".into(), 2)]);
        assert_eq!(e.addtopics, ["little secret"]);
        assert_eq!(e.journal, vec![("MS_Quest".into(), 10)]);
        assert_eq!(e.sets, vec![("foo".into(), "".into()), ("bar".into(), "guard".into())]);
        assert_eq!(e.items, vec![("gold_001".into(), "add".into())]);
        assert!(e.goodbye);
        assert_eq!(e.other, ["ModPCFacRep"]);
        assert_eq!(prettify_function("PcSex"), "PC Sex");
    }
}
