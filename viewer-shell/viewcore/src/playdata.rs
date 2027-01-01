//! Wraithguard: the records Play's menus and character creation read (items, spells, enchantments,
//! magic effects, races, classes, birthsigns, factions, skills, heads and hair, the player's record,
//! the leveled lists, the regions' sleep lists and the cells that forbid sleeping), read from the load order's plugins as one JSON answer (`ui/src/95_wg_play_menus.js`). The later
//! plugin wins; a deleting one takes the record away. Keys are lower-cased ids. A book's text is not in that answer: it
//! is read by id when the book is opened (`book_text`).

use serde_json::{json, Map, Value};
use std::path::PathBuf;

use crate::esp::{cstring, f32le, i32le, u32le, Tag};
use crate::rawrec::{Records, Subs};

const ITEMS: [&[u8; 4]; 12] = [b"WEAP", b"ARMO", b"CLOT", b"MISC", b"BOOK", b"ALCH", b"INGR", b"APPA", b"LOCK", b"PROB", b"REPA", b"LIGH"];
const OTHERS: [&[u8; 4]; 9] = [b"SPEL", b"ENCH", b"MGEF", b"RACE", b"CLAS", b"BSGN", b"FACT", b"SKIL", b"BODY"];
/// Records of which only the name is read, for the tooltip of what the player looks at (of the NPCs the player's record also gives
/// its items).
const NAMED: [&[u8; 4]; 4] = [b"NPC_", b"CREA", b"CONT", b"ACTI"];

/// A record's id and its name ("" for none).
fn named(body: &[u8]) -> Option<(String, String)> {
    let (mut id, mut name) = (String::new(), String::new());
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" if id.is_empty() => id = cstring(s.data),
            b"FNAM" => {
                name = cstring(s.data);
                break;
            }
            _ => {}
        }
    }
    (!id.is_empty()).then_some((id, name))
}

fn wanted(tag: Tag) -> bool {
    ITEMS.iter().chain(OTHERS.iter()).any(|t| **t == tag) || NAMED.contains(&&tag) || matches!(&tag, b"LEVC" | b"LEVI" | b"REGN" | b"CELL")
}

/// A creature's id and its soul value (NPDT: type, level, the eight attributes, health, magicka and fatigue as i32, then
/// the soul at +52); `None` without both.
fn soul(body: &[u8]) -> Option<(String, i32)> {
    let (mut id, mut soul) = (String::new(), None);
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" if id.is_empty() => id = cstring(s.data),
            b"NPDT" if s.data.len() >= 56 => soul = Some(i32at(s.data, 52)),
            _ => {}
        }
    }
    (!id.is_empty()).then_some(id).zip(soul)
}

/// A CELL record's key (an interior's lower-cased name, else "x,y") and its flags where it forbids
/// sleeping; `None` for any other cell, so that a later plugin can take the flag away. Only the
/// header is read, up to the first reference.
fn cell(body: &[u8]) -> Option<(String, Option<Value>)> {
    let mut name = String::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => name = cstring(s.data),
            b"DATA" if s.data.len() >= 12 => {
                let flags = u32at(s.data, 0);
                let key = if flags & 1 != 0 { name.to_ascii_lowercase() } else { format!("{},{}", i32at(s.data, 4), i32at(s.data, 8)) };
                return Some((key, (flags & 4 != 0).then(|| json!({ "flags": flags }))));
            }
            b"FRMR" | b"MVRF" => break,
            _ => {}
        }
    }
    None
}

/// A leveled list: flags, the chance of nothing and its entries as `[id, level]`; `tag_of` is the
/// entries' id subrecord (CNAM for creatures, INAM for items).
fn leveled(body: &[u8], tag_of: &[u8; 4]) -> Option<(String, Value)> {
    let (mut id, mut flags, mut none) = (String::new(), 0u32, 0u8);
    let mut list: Vec<Value> = Vec::new();
    let mut entry: Option<String> = None;
    for s in Subs::new(body) {
        let d = s.data;
        match &s.tag {
            b"NAME" => id = cstring(d),
            b"DATA" => flags = u32at(d, 0),
            b"NNAM" => none = d.first().copied().unwrap_or(0),
            b"INTV" => {
                if let Some(e) = entry.take() {
                    list.push(json!([e, u16at(d, 0)]));
                }
            }
            t if t == tag_of => entry = Some(cstring(d).to_ascii_lowercase()),
            _ => {}
        }
    }
    (!id.is_empty()).then(|| {
        let v = json!({ "id": id.clone(), "flags": flags, "chanceNone": none, "list": list });
        (id, v)
    })
}

/// A region's sleep list (BNAM), where it names one.
fn region(body: &[u8]) -> Option<(String, Value)> {
    let (mut id, mut sleep) = (String::new(), String::new());
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"BNAM" => sleep = cstring(s.data).to_ascii_lowercase(),
            _ => {}
        }
    }
    (!id.is_empty()).then(|| (id, json!({ "sleep": sleep })))
}

fn u16at(d: &[u8], at: usize) -> u16 {
    d.get(at..at + 2).map_or(0, |b| u16::from_le_bytes([b[0], b[1]]))
}
fn i16at(d: &[u8], at: usize) -> i16 {
    u16at(d, at) as i16
}
fn i32at(d: &[u8], at: usize) -> i32 {
    if d.len() >= at + 4 { i32le(d, at) } else { 0 }
}
fn u32at(d: &[u8], at: usize) -> u32 {
    if d.len() >= at + 4 { u32le(d, at) } else { 0 }
}
/// A float, 0 where the block is short or the value is not finite.
fn f32at(d: &[u8], at: usize) -> f64 {
    if d.len() < at + 4 {
        return 0.0;
    }
    let v = f32le(d, at);
    if v.is_finite() { f64::from(v) } else { 0.0 }
}

/// One effect of a spell, enchantment or potion (ENAM): effect, skill, attribute, range, area,
/// duration, lowest and highest magnitude.
fn effect(d: &[u8]) -> Option<Value> {
    (d.len() >= 24).then(|| json!([i16at(d, 0), d[2] as i8, d[3] as i8, i32at(d, 4), i32at(d, 8), i32at(d, 12), i32at(d, 16), i32at(d, 20)]))
}

/// A record's id as it is written, and what Play reads from it.
fn parse(tag: Tag, body: &[u8]) -> Option<(String, Value)> {
    let mut o = Map::new();
    let mut id = String::new();
    let mut fx: Vec<Value> = Vec::new();
    let mut spells: Vec<Value> = Vec::new();
    let mut items: Vec<Value> = Vec::new();
    let mut ranks: Vec<Value> = Vec::new();
    for s in Subs::new(body) {
        let d = s.data;
        let text = || Value::String(cstring(d));
        match (&tag, &s.tag) {
            (b"MGEF" | b"SKIL", b"INDX") => id = i32at(d, 0).to_string(),
            (_, b"NAME") => id = cstring(d),
            (b"BODY", b"FNAM") => {
                o.insert("race".into(), text());
            }
            (_, b"FNAM") => {
                o.insert("n".into(), text());
            }
            (_, b"MODL") => {
                o.insert("model".into(), text());
            }
            (b"ALCH", b"TEXT") | (_, b"ITEX") => {
                o.insert("icon".into(), text());
            }
            (b"BSGN", b"TNAM") => {
                o.insert("tex".into(), text());
            }
            (b"RACE" | b"CLAS" | b"BSGN" | b"SKIL", b"DESC") => {
                o.insert("desc".into(), text());
            }
            (b"WEAP" | b"ARMO" | b"CLOT" | b"BOOK", b"ENAM") => {
                o.insert("ench".into(), Value::String(cstring(d).to_ascii_lowercase()));
            }
            (b"SPEL" | b"ENCH" | b"ALCH", b"ENAM") => fx.extend(effect(d)),
            (b"RACE" | b"BSGN", b"NPCS") => spells.push(Value::String(cstring(d).to_ascii_lowercase())),
            (b"NPC_", b"NPCO") if d.len() >= 36 => items.push(json!([cstring(&d[4..36]).to_ascii_lowercase(), i32at(d, 0)])),
            (b"FACT", b"RNAM") => ranks.push(text()),
            (b"WEAP", b"WPDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                o.insert("st".into(), json!(i16at(d, 8)));
                o.insert("health".into(), json!(u16at(d, 10)));
                o.insert("speed".into(), json!(f32at(d, 12)));
                o.insert("reach".into(), json!(f32at(d, 16)));
                o.insert("charge".into(), json!(u16at(d, 20)));
                let dmg: Vec<u8> = (22..28).map(|i| d.get(i).copied().unwrap_or(0)).collect();
                o.insert("dmg".into(), json!(dmg));
            }
            (b"ARMO", b"AODT") => {
                o.insert("st".into(), json!(i32at(d, 0)));
                o.insert("w".into(), json!(f32at(d, 4)));
                o.insert("v".into(), json!(i32at(d, 8)));
                o.insert("health".into(), json!(i32at(d, 12)));
                o.insert("charge".into(), json!(i32at(d, 16)));
                o.insert("ar".into(), json!(i32at(d, 20)));
            }
            (b"CLOT", b"CTDT") => {
                o.insert("st".into(), json!(i32at(d, 0)));
                o.insert("w".into(), json!(f32at(d, 4)));
                o.insert("v".into(), json!(u16at(d, 8)));
                o.insert("charge".into(), json!(u16at(d, 10)));
            }
            (b"MISC", b"MCDT") | (b"ALCH", b"ALDT") | (b"INGR", b"IRDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                if &tag == b"MISC" && d.len() >= 12 && u32at(d, 8) & 1 != 0 {
                    o.insert("key".into(), json!(true));
                }
                if &tag == b"INGR" {
                    let four = |at: usize| (0..4).map(|i| i32at(d, at + 4 * i)).collect::<Vec<_>>();
                    o.insert("ingr".into(), json!([four(8), four(24), four(40)]));
                }
            }
            (b"BOOK", b"BKDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                o.insert("scroll".into(), json!(i32at(d, 8) != 0));
                // The skill it teaches the first time it is read, -1 for none.
                o.insert("skill".into(), json!(i32at(d, 12)));
                o.insert("charge".into(), json!(i32at(d, 16)));
            }
            (b"APPA", b"AADT") => {
                o.insert("st".into(), json!(i32at(d, 0)));
                o.insert("quality".into(), json!(f32at(d, 4)));
                o.insert("w".into(), json!(f32at(d, 8)));
                o.insert("v".into(), json!(i32at(d, 12)));
            }
            (b"LOCK", b"LKDT") | (b"PROB", b"PBDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                o.insert("quality".into(), json!(f32at(d, 8)));
                o.insert("health".into(), json!(i32at(d, 12)));
            }
            (b"REPA", b"RIDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                o.insert("health".into(), json!(i32at(d, 8)));
                o.insert("quality".into(), json!(f32at(d, 12)));
            }
            (b"LIGH", b"LHDT") => {
                o.insert("w".into(), json!(f32at(d, 0)));
                o.insert("v".into(), json!(i32at(d, 4)));
                // Its light time (LHDT +8): the most a copy's time left (INTV, XHLT) can be (r104 3).
                o.insert("time".into(), json!(i32at(d, 8)));
                o.insert("carry".into(), json!(u32at(d, 20) & 0x2 != 0));
            }
            (b"SPEL", b"SPDT") => {
                o.insert("type".into(), json!(i32at(d, 0)));
                o.insert("cost".into(), json!(i32at(d, 4)));
                o.insert("flags".into(), json!(i32at(d, 8)));
            }
            (b"ENCH", b"ENDT") => {
                o.insert("type".into(), json!(i32at(d, 0)));
                o.insert("cost".into(), json!(i32at(d, 4)));
                o.insert("charge".into(), json!(i32at(d, 8)));
            }
            (b"MGEF", b"MEDT") => {
                o.insert("school".into(), json!(i32at(d, 0)));
                o.insert("cost".into(), json!(f32at(d, 4)));
                // The record's own flags are only 0x200, 0x400 and 0x800; the rest the game holds by the effect's id (0x747d88).
                let own = i32at(d, 8) & 0xe00;
                o.insert("flags".into(), json!(own | id.parse().map_or(0, |i| ordercore::effects::flags(i) as i32)));
                o.insert("rgb".into(), json!([i32at(d, 12), i32at(d, 16), i32at(d, 20)]));
                o.insert("size".into(), json!(f32at(d, 24)));
            }
            (b"RACE", b"RADT") if d.len() >= 140 => {
                let skills: Vec<[i32; 2]> = (0..7).map(|i| [i32at(d, 8 * i), i32at(d, 8 * i + 4)]).filter(|p| p[0] >= 0).collect();
                let attr: Vec<[i32; 2]> = (0..8).map(|i| [i32at(d, 56 + 8 * i), i32at(d, 60 + 8 * i)]).collect();
                o.insert("skills".into(), json!(skills));
                o.insert("attr".into(), json!(attr));
                o.insert("h".into(), json!([f32at(d, 120), f32at(d, 124)]));
                o.insert("wt".into(), json!([f32at(d, 128), f32at(d, 132)]));
                o.insert("playable".into(), json!(i32at(d, 136) & 1 != 0));
                o.insert("beast".into(), json!(i32at(d, 136) & 2 != 0));
            }
            (b"CLAS", b"CLDT") if d.len() >= 60 => {
                o.insert("fav".into(), json!([i32at(d, 0), i32at(d, 4)]));
                o.insert("spec".into(), json!(i32at(d, 8)));
                // Five pairs, the minor skill first and the major second.
                o.insert("minor".into(), json!((0..5).map(|i| i32at(d, 12 + 8 * i)).collect::<Vec<_>>()));
                o.insert("major".into(), json!((0..5).map(|i| i32at(d, 16 + 8 * i)).collect::<Vec<_>>()));
                o.insert("playable".into(), json!(i32at(d, 52) != 0));
            }
            (b"SKIL", b"SKDT") => {
                o.insert("attr".into(), json!(i32at(d, 0)));
                o.insert("spec".into(), json!(i32at(d, 4)));
                o.insert("use".into(), json!((0..4).map(|i| f32at(d, 8 + 4 * i)).collect::<Vec<_>>()));
            }
            (b"BODY", b"BYDT") if d.len() >= 4 => {
                o.insert("part".into(), json!(d[0]));
                o.insert("vampire".into(), json!(d[1] != 0));
                o.insert("female".into(), json!(d[2] & 1 != 0));
                o.insert("playable".into(), json!(d[2] & 2 == 0));
                o.insert("type".into(), json!(d[3]));
            }
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    // Of the NPC records only the player's is read; of the body parts only skin heads and hair.
    if &tag == b"NPC_" {
        if !id.eq_ignore_ascii_case("player") {
            return None;
        }
        o.clear();
        o.insert("items".into(), Value::Array(items));
    }
    if &tag == b"BODY" && !(o.get("type") == Some(&json!(0)) && o.get("part").and_then(Value::as_u64).is_some_and(|p| p < 2)) {
        // Kept as an empty value, so that a later plugin can still take an earlier head away.
        return Some((id, Value::Null));
    }
    if !fx.is_empty() {
        o.insert("fx".into(), Value::Array(fx));
    }
    if !spells.is_empty() {
        o.insert("spells".into(), Value::Array(spells));
    }
    if !ranks.is_empty() {
        o.insert("ranks".into(), Value::Array(ranks));
    }
    o.insert("id".into(), Value::String(id.clone()));
    Some((id, Value::Object(o)))
}

/// One plugin's records, in file order: (table, lower-cased id, value or `None` for a deletion).
fn scan(buf: &[u8]) -> Vec<(&'static str, String, Option<Value>)> {
    let mut out = Vec::new();
    let mut it = Records::new(buf);
    while let Some(r) = it.next_filtered(&wanted) {
        if NAMED.contains(&&r.tag) {
            if let Some((id, name)) = named(r.body) {
                let gone = Subs::new(r.body).any(|s| &s.tag == b"DELE");
                out.push(("names", id.to_ascii_lowercase(), (!gone).then_some(Value::String(name))));
            }
            // A creature's soul (NPDT +52), for Soultrap's gem and the enchanting windows (`ui/src/95_wg_play_craft.js`).
            if &r.tag == b"CREA" {
                let gone = Subs::new(r.body).any(|s| &s.tag == b"DELE");
                match soul(r.body) {
                    Some((id, soul)) => out.push(("souls", id.to_ascii_lowercase(), (!gone && soul > 0).then_some(json!(soul)))),
                    // A deleting plugin's record has no NPDT: its soul goes too.
                    None if gone => {
                        if let Some((id, _)) = named(r.body) {
                            out.push(("souls", id.to_ascii_lowercase(), None));
                        }
                    }
                    None => {}
                }
            }
            if &r.tag != b"NPC_" {
                continue;
            }
        }
        let table = match &r.tag {
            b"SPEL" => "spells",
            b"ENCH" => "ench",
            b"MGEF" => "effects",
            b"RACE" => "races",
            b"CLAS" => "classes",
            b"BSGN" => "signs",
            b"FACT" => "factions",
            b"SKIL" => "skills",
            b"BODY" => "heads",
            b"NPC_" => "player",
            b"LEVC" => "levc",
            b"LEVI" => "levi",
            b"REGN" => "regions",
            b"CELL" => {
                // A cell deleted by a later plugin is not told from a changed one: no game data does it.
                if let Some((key, v)) = cell(r.body) {
                    out.push(("cells", key, v));
                }
                continue;
            }
            _ => "items",
        };
        let deleted = Subs::new(r.body).any(|s| &s.tag == b"DELE");
        let got = match &r.tag {
            b"LEVC" => leveled(r.body, b"CNAM"),
            b"LEVI" => leveled(r.body, b"INAM"),
            b"REGN" => region(r.body),
            _ => parse(r.tag, r.body),
        };
        let Some((id, mut v)) = got else { continue };
        if table == "items" {
            if let Some(o) = v.as_object_mut() {
                o.insert("t".into(), Value::String(String::from_utf8_lossy(&r.tag).into_owned()));
            }
        }
        let keep = !deleted && !v.is_null();
        out.push((table, id.to_ascii_lowercase(), keep.then_some(v)));
    }
    out
}

/// The tables, the plugins merged in load order: `{items, spells, ench, effects, races, classes,
/// signs, factions, skills, heads, player, levc, levi, regions, cells, names}`, each an object by id (a cell
/// by its key, and only where sleeping is forbidden; `names` the names of the NPCs, creatures, containers and activators;
/// `souls` each creature's soul value, where it has one). Each head and hair carries `order`, its body part's place in
/// the load order: the number its id got when a plugin first had it, kept when a later plugin replaces the part, so that
/// chargen offers the parts in the game's own order (cs-ghidra/archive/r70_open_rows.md: Morrowind.exe 0x4c0cee and 0x4f1a40 put a
/// new part at the end of the list, 0x4c0d34 keeps a replaced part in its place).
pub fn tables(plugins: impl IntoIterator<Item = Vec<u8>>) -> Value {
    let mut all: Map<String, Value> = ["items", "spells", "ench", "effects", "races", "classes", "signs", "factions", "skills", "heads", "player", "levc", "levi", "regions", "cells", "names", "souls"]
        .iter()
        .map(|k| ((*k).to_string(), Value::Object(Map::new())))
        .collect();
    // Every body part's id is numbered when it is first read, whatever its type, as the game's list holds every part.
    // TODO(r70, M): whether a part a plugin deletes keeps its number if a still later plugin brings it back.
    let mut part_order: std::collections::HashMap<String, u64> = std::collections::HashMap::new();
    for p in plugins {
        for (table, id, mut v) in scan(&p) {
            if table == "heads" {
                let next = part_order.len() as u64;
                let n = *part_order.entry(id.clone()).or_insert(next);
                if let Some(o) = v.as_mut().and_then(Value::as_object_mut) {
                    o.insert("order".into(), json!(n));
                }
            }
            let Some(t) = all.get_mut(table).and_then(Value::as_object_mut) else { continue };
            match v {
                Some(v) => {
                    t.insert(id, v);
                }
                None => {
                    t.remove(&id);
                }
            }
        }
    }
    Value::Object(all)
}

/// `tables` of the plugins at `paths`, read one at a time (a load order's plugins are not held at once).
pub fn read(paths: &[PathBuf]) -> Value {
    tables(paths.iter().map(|p| std::fs::read(p).unwrap_or_default()))
}

/// A book's or a scroll's text (TEXT) as the game's simple HTML, the later plugin winning and a deleting one taking it
/// away; `None` where no plugin has the book. `id` is matched with case ignored.
pub fn book_text(plugins: impl IntoIterator<Item = Vec<u8>>, id: &str) -> Option<String> {
    let mut out = None;
    for p in plugins {
        let mut it = Records::new(&p);
        while let Some(r) = it.next_filtered(&|t| &t == b"BOOK") {
            let (mut name, mut text, mut deleted) = (String::new(), String::new(), r.flags & 0x20 != 0);
            for s in Subs::new(r.body) {
                match &s.tag {
                    b"NAME" => name = cstring(s.data),
                    b"TEXT" => text = cstring(s.data),
                    b"DELE" => deleted = true,
                    _ => {}
                }
            }
            if name.eq_ignore_ascii_case(id) {
                out = (!deleted).then_some(text);
            }
        }
    }
    out
}

/// `book_text` of the plugins at `paths`, read one at a time.
pub fn read_book_text(paths: &[PathBuf], id: &str) -> Option<String> {
    book_text(paths.iter().map(|p| std::fs::read(p).unwrap_or_default()), id)
}

/// One definition of a journal entry (an INFO under a journal topic), as one plugin has it: what the game's chain order
/// needs (`key`, `prev`, `deleted`, read in load order) and what the journal shows.
#[derive(Clone, Debug, PartialEq)]
pub struct JournalInfo {
    /// The plugin's place in the load order.
    pub plugin: usize,
    pub key: String,
    /// PNAM: the entry it follows (empty: the top).
    pub prev: String,
    pub deleted: bool,
    /// The journal index (INFO DATA's disposition field).
    pub index: i32,
    pub text: String,
    /// QSTN: its text is the quest's name.
    pub name: bool,
    /// QSTF: the quest is finished; QSTR: it starts again.
    pub finished: bool,
    pub restart: bool,
}

/// Every definition of the entries of the journal topic `quest` (case ignored), in load order then file order. A topic
/// that is no journal (DIAL DATA type 4) gives none. The order the game reads them in is the chain's
/// (`editcore::dialogue::topic_order`, cs-ghidra/archive/r14.md 1, 4).
pub fn journal_infos(plugins: impl IntoIterator<Item = Vec<u8>>, quest: &str) -> Vec<JournalInfo> {
    let mut out = Vec::new();
    for (plugin, p) in plugins.into_iter().enumerate() {
        let mut it = Records::new(&p);
        let mut here = false;
        while let Some(r) = it.next_filtered(&|t| &t == b"DIAL" || &t == b"INFO") {
            if &r.tag == b"DIAL" {
                let (mut name, mut kind) = (String::new(), 0u8);
                for s in Subs::new(r.body) {
                    match &s.tag {
                        b"NAME" => name = cstring(s.data),
                        b"DATA" => kind = s.data.first().copied().unwrap_or(0),
                        _ => {}
                    }
                }
                here = kind == 4 && name.eq_ignore_ascii_case(quest);
                continue;
            }
            if !here {
                continue;
            }
            let mut e = JournalInfo { plugin, key: String::new(), prev: String::new(), deleted: r.flags & 0x20 != 0, index: 0, text: String::new(), name: false, finished: false, restart: false };
            for s in Subs::new(r.body) {
                match &s.tag {
                    b"INAM" => e.key = cstring(s.data),
                    b"PNAM" => e.prev = cstring(s.data),
                    b"DATA" => e.index = i32at(s.data, 4),
                    b"NAME" => e.text = cstring(s.data),
                    b"QSTN" => e.name = true,
                    b"QSTF" => e.finished = true,
                    b"QSTR" => e.restart = true,
                    b"DELE" => e.deleted = true,
                    _ => {}
                }
            }
            if !e.key.is_empty() {
                out.push(e);
            }
        }
    }
    out
}

/// `journal_infos` of the plugins at `paths`, read one at a time.
pub fn read_journal_infos(paths: &[PathBuf], quest: &str) -> Vec<JournalInfo> {
    journal_infos(paths.iter().map(|p| std::fs::read(p).unwrap_or_default()), quest)
}

#[cfg(test)]
mod tests {
    fn rec(tag: &[u8; 4], subs: &[(&[u8; 4], Vec<u8>)]) -> Vec<u8> {
        let mut body = Vec::new();
        for (t, d) in subs {
            body.extend_from_slice(*t);
            body.extend_from_slice(&(d.len() as u32).to_le_bytes());
            body.extend_from_slice(d);
        }
        let mut out = tag.to_vec();
        out.extend_from_slice(&(body.len() as u32).to_le_bytes());
        out.extend_from_slice(&[0; 8]);
        out.extend(body);
        out
    }
    fn words(v: &[i32]) -> Vec<u8> {
        v.iter().flat_map(|x| x.to_le_bytes()).collect()
    }

    #[test]
    fn body_parts_are_numbered_in_load_order() {
        // cs-ghidra/archive/r70_open_rows.md: Morrowind.exe 0x4c0cee, 0x4f1a40 (a new part goes at the end), 0x4c0d34 (a replaced
        // part keeps its place).
        let body = |name: &str, part: u8, kind: u8| {
            rec(b"BODY", &[(b"NAME", format!("{name}\0").into_bytes()), (b"FNAM", b"Elf\0".to_vec()), (b"BYDT", vec![part, 0, 0, kind])])
        };
        let first = [body("Head_B", 0, 0), body("arm_1", 3, 1), body("Head_A", 0, 0), body("hair_1", 1, 0)].concat();
        let second = [body("hair_new", 1, 0), body("head_b", 0, 0)].concat();
        let t = super::tables([first, second]);
        let h = &t["heads"];
        let order = |id: &str| h[id]["order"].as_u64();
        assert_eq!((order("head_b"), order("head_a"), order("hair_1"), order("hair_new")), (Some(0), Some(2), Some(3), Some(4)));
        // The replacing plugin's record is the one kept, at the first one's place; the armor part is not sent but counted.
        assert_eq!(h["head_b"]["id"], "head_b");
        assert!(h.get("arm_1").is_none());
    }

    #[test]
    fn menus_records_merge_in_load_order() {
        let mut aodt = words(&[1]);
        aodt.extend_from_slice(&30f32.to_le_bytes());
        aodt.extend(words(&[120, 400, 50, 18]));
        let mut cldt = words(&[0, 5, 2]);
        cldt.extend(words(&[10, 20, 11, 21, 12, 22, 13, 23, 14, 24]));
        cldt.extend(words(&[1, 0]));
        let first = [
            rec(b"ARMO", &[(b"NAME", b"Iron_Cuirass\0".to_vec()), (b"FNAM", b"Cuirass\0".to_vec()), (b"AODT", aodt)]),
            rec(b"CLAS", &[(b"NAME", b"Mine\0".to_vec()), (b"CLDT", cldt)]),
            rec(b"MISC", &[(b"NAME", b"gone\0".to_vec())]),
            rec(b"NPC_", &[(b"NAME", b"player\0".to_vec()), (b"NPCO", [words(&[2]), b"common_shirt_01\0".iter().copied().chain([0; 16]).collect()].concat())]),
            rec(b"NPC_", &[(b"NAME", b"Other\0".to_vec()), (b"FNAM", b"Someone Else\0".to_vec())]),
            rec(b"CONT", &[(b"NAME", b"barrel_01\0".to_vec()), (b"FNAM", b"Barrel\0".to_vec())]),
            rec(b"ACTI", &[(b"NAME", b"rock\0".to_vec())]),
            rec(b"MGEF", &[(b"INDX", words(&[17])), (b"MEDT", words(&[2, 0, 0x201, 0, 0, 0]))]),
        ]
        .concat();
        let second = rec(b"MISC", &[(b"NAME", b"Gone\0".to_vec()), (b"DELE", words(&[0]))]);
        let t = super::tables([first, second]);
        let a = &t["items"]["iron_cuirass"];
        assert_eq!((a["t"].as_str(), a["st"].as_i64(), a["w"].as_f64(), a["ar"].as_i64()), (Some("ARMO"), Some(1), Some(30.0), Some(18)));
        assert_eq!(a["id"], "Iron_Cuirass");
        assert!(t["items"].get("gone").is_none());
        // Drain Attribute: the record's spellmaking bit with the game's own fixed flags; other bits of the record are left.
        assert_eq!(t["effects"]["17"]["flags"], 0x11d2 | 0x200);
        let c = &t["classes"]["mine"];
        assert_eq!(c["minor"], serde_json::json!([10, 11, 12, 13, 14]));
        assert_eq!(c["major"], serde_json::json!([20, 21, 22, 23, 24]));
        assert_eq!((c["spec"].as_i64(), c["playable"].as_bool()), (Some(2), Some(true)));
        assert_eq!(t["player"]["player"]["items"], serde_json::json!([["common_shirt_01", 2]]));
        assert_eq!(t["player"].as_object().map(serde_json::Map::len), Some(1));
        assert_eq!(t["names"], serde_json::json!({ "player": "", "other": "Someone Else", "barrel_01": "Barrel", "rock": "" }));
    }

    #[test]
    fn creatures_send_their_souls() {
        let npdt = |soul: i32| words(&[0, 5, 50, 50, 50, 50, 50, 50, 50, 50, 30, 20, 40, soul, 40]);
        let first = [rec(b"CREA", &[(b"NAME", b"Rat\0".to_vec()), (b"FNAM", b"Rat\0".to_vec()), (b"NPDT", npdt(10))]),
            rec(b"CREA", &[(b"NAME", b"Ghost\0".to_vec()), (b"NPDT", npdt(0))])]
        .concat();
        let second = rec(b"CREA", &[(b"NAME", b"golden_saint\0".to_vec()), (b"NPDT", npdt(400))]);
        let t = super::tables([first, second]);
        assert_eq!(t["souls"], serde_json::json!({ "rat": 10, "golden_saint": 400 }));
        assert_eq!(t["names"]["rat"], "Rat");
    }

    #[test]
    fn books_send_their_flags_and_their_text_by_id() {
        let mut bkdt = 2f32.to_le_bytes().to_vec();
        bkdt.extend(words(&[40, 0, 9, 0]));
        let first = [
            rec(b"BOOK", &[(b"NAME", b"Bk_Lore\0".to_vec()), (b"BKDT", bkdt), (b"TEXT", b"<P>Old words\0".to_vec())]),
            rec(b"BOOK", &[(b"NAME", b"bk_gone\0".to_vec()), (b"TEXT", b"x\0".to_vec())]),
        ]
        .concat();
        let second = [
            rec(b"BOOK", &[(b"NAME", b"bk_lore\0".to_vec()), (b"TEXT", b"<BR>New words\0".to_vec())]),
            rec(b"BOOK", &[(b"NAME", b"BK_GONE\0".to_vec()), (b"DELE", words(&[0]))]),
        ]
        .concat();
        let t = super::tables([first.clone(), second.clone()]);
        let b = &t["items"]["bk_lore"];
        assert!(b.get("skill").is_none(), "the later record has no BKDT: {b}");
        let t = super::tables([first.clone()]);
        let b = &t["items"]["bk_lore"];
        assert_eq!((b["skill"].as_i64(), b["scroll"].as_bool(), b["v"].as_i64()), (Some(9), Some(false), Some(40)));
        assert!(b.get("text").is_none(), "no text with the tables");
        assert_eq!(super::book_text([first.clone(), second.clone()], "BK_LORE").as_deref(), Some("<BR>New words"));
        assert_eq!(super::book_text([first.clone(), second.clone()], "bk_gone"), None);
        assert_eq!(super::book_text([first], "bk_gone").as_deref(), Some("x"));
    }

    #[test]
    fn journal_entries_come_with_their_chain_fields_in_load_order() {
        let dial = |name: &str, kind: u8| rec(b"DIAL", &[(b"NAME", format!("{name}\0").into_bytes()), (b"DATA", vec![kind])]);
        let info = |key: &str, prev: &str, index: i32, text: &str, extra: &[&[u8; 4]]| {
            let mut subs: Vec<(&[u8; 4], Vec<u8>)> = vec![(b"INAM", format!("{key}\0").into_bytes()), (b"PNAM", format!("{prev}\0").into_bytes()), (b"DATA", words(&[0, index, 0]))];
            subs.push((b"NAME", text.as_bytes().to_vec()));
            for t in extra {
                subs.push((*t, vec![1]));
            }
            rec(b"INFO", &subs)
        };
        let first = [
            dial("A_Quest", 4),
            info("1", "", 0, "The Quest", &[b"QSTN"]),
            info("2", "1", 10, "Begun.", &[]),
            info("3", "2", 100, "Done.", &[b"QSTF"]),
            dial("Other", 4),
            info("9", "", 10, "Not this one.", &[]),
            dial("a_quest", 0),
            info("8", "", 10, "A topic of the same name is no journal.", &[]),
        ]
        .concat();
        let second = [dial("a_quest", 4), info("4", "2", 10, "Begun again.", &[]), rec(b"INFO", &[(b"INAM", b"3\0".to_vec()), (b"DELE", words(&[0]))])].concat();
        let got = super::journal_infos([first, second], "A_QUEST");
        let keys: Vec<(usize, &str, &str, i32, bool)> = got.iter().map(|e| (e.plugin, e.key.as_str(), e.prev.as_str(), e.index, e.deleted)).collect();
        assert_eq!(keys, vec![(0, "1", "", 0, false), (0, "2", "1", 10, false), (0, "3", "2", 100, false), (1, "4", "2", 10, false), (1, "3", "", 0, true)]);
        assert!(got[0].name && !got[1].name && got[2].finished && !got[2].restart);
        assert_eq!(got[1].text, "Begun.");
    }

    #[test]
    fn rest_reads_cells_regions_and_leveled_lists() {
        let cell = |name: &str, flags: i32, x: i32, y: i32| rec(b"CELL", &[(b"NAME", format!("{name}\0").into_bytes()), (b"DATA", words(&[flags, x, y]))]);
        let first = [
            cell("Vault", 1 | 4, 0, 0),
            cell("Town", 4, -2, 3),
            cell("Cellar", 1 | 4, 0, 0),
            rec(b"REGN", &[(b"NAME", b"Coast\0".to_vec()), (b"BNAM", b"Sleep_Coast\0".to_vec())]),
            rec(
                b"LEVC",
                &[(b"NAME", b"sleep_coast\0".to_vec()), (b"DATA", words(&[1])), (b"NNAM", vec![25]), (b"CNAM", b"Rat\0".to_vec()), (b"INTV", vec![3, 0])],
            ),
        ]
        .concat();
        let second = cell("cellar", 1, 0, 0);
        let t = super::tables([first, second]);
        assert_eq!(t["cells"]["vault"]["flags"], 5);
        assert!(t["cells"].get("-2,3").is_some() && t["cells"].get("cellar").is_none());
        assert_eq!(t["regions"]["coast"]["sleep"], "sleep_coast");
        let l = &t["levc"]["sleep_coast"];
        assert_eq!((l["flags"].as_u64(), l["chanceNone"].as_u64(), l["list"].clone()), (Some(1), Some(25), serde_json::json!([["rat", 3]])));
    }
}
