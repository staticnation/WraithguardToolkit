//! Plugins to and from tes3conv-schema JSON, on `tes3::esp` - moved here from
//! `native/src/esp.rs` (the Python module keeps its functions and calls these), so the
//! viewer's Editor and the Python one read a plugin the one way.
//!
//! tes3conv is greatness7's converter built on this same crate, so serialising its
//! records with serde (zstd'd base64 for the packed arrays, as tes3conv does) gives
//! tes3conv's JSON without the subprocess. One difference on purpose: record types
//! the crate does not model (OpenMW's LUAL and the like) are skipped rather than
//! failing the whole file, as the toolkit's native session always has.

use std::fs::File;
use std::io::{self, BufWriter, Write};
use std::path::Path;

use tes3::esp::Plugin;

use crate::guarded;

/// The record tags `tes3::esp` reads (its `TES3Object` variants).
pub const TAGS: [&[u8; 4]; 43] = [
    b"TES3", b"GMST", b"GLOB", b"CLAS", b"FACT", b"RACE", b"SOUN", b"SNDG", b"SKIL", b"MGEF", b"SCPT",
    b"REGN", b"BSGN", b"SSCR", b"LTEX", b"SPEL", b"STAT", b"DOOR", b"MISC", b"WEAP", b"CONT", b"CREA",
    b"BODY", b"LIGH", b"ENCH", b"NPC_", b"ARMO", b"CLOT", b"REPA", b"ACTI", b"APPA", b"LOCK", b"PROB",
    b"INGR", b"BOOK", b"ALCH", b"LEVI", b"LEVC", b"CELL", b"LAND", b"PGRD", b"DIAL", b"INFO",
];

pub fn known(tag: [u8; 4]) -> bool {
    TAGS.iter().any(|t| **t == tag)
}

/* The code page the plugins' text is in: the install's (OpenMW's `encoding=`, the game's own
   edition), Windows-1252 until the Editor opens on one that says otherwise. One for the
   process, as the Editor is: set when it opens (`set_code_page`). Read as 1252, a Russian
   plugin's names were other letters, and a name typed in Cyrillic could not be written
   (Static, 2026-11-10; Greatness7/tes3#6). Any page reads every byte and writes it back as
   it was: only the text shown and typed changes. */
static CODE_PAGE: std::sync::RwLock<&'static bytes_io::Encoding> = std::sync::RwLock::new(bytes_io::encoding_rs::WINDOWS_1252);

/// The code page named `label` - OpenMW's names (`win1250`, `win1251`, `win1252`) and the
/// usual others (`windows-1251`, `cp1251`, `1251`) - or `None` for one it does not know.
pub fn code_page_named(label: &str) -> Option<&'static bytes_io::Encoding> {
    use bytes_io::encoding_rs::{WINDOWS_1250, WINDOWS_1251, WINDOWS_1252};
    let l = label.trim().to_ascii_lowercase();
    let digits = l.trim_start_matches("windows-").trim_start_matches("win").trim_start_matches("cp");
    match digits {
        "1250" => Some(WINDOWS_1250),
        "1251" => Some(WINDOWS_1251),
        "1252" => Some(WINDOWS_1252),
        _ => None,
    }
}

/// The plugins' text read and written in `label`'s code page from now on (an unknown or empty
/// one: Windows-1252). Answers the page set.
pub fn set_code_page(label: &str) -> &'static bytes_io::Encoding {
    let page = code_page_named(label).unwrap_or(bytes_io::encoding_rs::WINDOWS_1252);
    *CODE_PAGE.write().unwrap_or_else(|p| p.into_inner()) = page;
    page
}

/// The code page the plugins' text is read and written in.
pub fn code_page() -> &'static bytes_io::Encoding {
    *CODE_PAGE.read().unwrap_or_else(|p| p.into_inner())
}

/* Lenient reading (Settings, "Read past unknown subrecords"; `--lenient-plugins`; Static,
   2026-11-18). A subrecord a record type does not know (an NPC_ with a FILL, as Gardenfell's
   test fixtures have; none has been seen in a real plugin) fails the record, and with it the
   plugin, by default. With the switch on, a record that fails so is read again with the crate's `Reader::lenient`, which steps over
   what it does not know. A record that reads strictly is read exactly as before.

   What was stepped over is kept ([`UNKNOWN`]): the record's subrecords whose tags the crate
   does not write back for it, each with the subrecord it followed, and the writers put them
   back where they were (`records_bytes`, [`with_unknown`]). They are kept only when that is
   proven on the record itself: the crate's bytes for what it read, with them put back, are
   the record's own bytes. When it is not (the crate writes the rest differently), the record
   is marked [`LOSSY`] instead, with the strict read's error, and a writer refuses it, since
   writing it would drop what was stepped over. */
static LENIENT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Lenient reading on or off (see [`LENIENT`]); answers the switch as set.
pub fn set_lenient(on: bool) -> bool {
    LENIENT.store(on, std::sync::atomic::Ordering::Relaxed);
    on
}

/// Whether lenient reading is on.
pub fn lenient() -> bool {
    LENIENT.load(std::sync::atomic::Ordering::Relaxed)
}

/// The key a record's value carries when it was read past a subrecord its type does not know:
/// the strict read's error. Never part of the record; a writer refuses a value that has it.
pub const LOSSY: &str = "__lossy";

/// The reason a record's value was read leniently and cannot be written, when it was.
pub fn lossy(v: &serde_json::Value) -> Option<&str> {
    v.get(LOSSY).and_then(|x| x.as_str())
}

/// The key of the subrecords a record type does not know, kept with a record read leniently:
/// `[{tag, after, nth, data}]`, each put back after the `nth` (from 0) subrecord tagged `after`
/// that the crate writes (`after` empty: first), its data as base64.
pub const UNKNOWN: &str = "__unknown";

/// The marks a lenient read puts on a value ([`LOSSY`], [`UNKNOWN`]) copied from `from` to
/// `to`: for a value rebuilt from the crate's types (a script's Lua data renumbered).
pub fn carry_marks(from: &serde_json::Value, to: &mut serde_json::Value) {
    for k in [LOSSY, UNKNOWN] {
        if let Some(v) = from.get(k) {
            to[k] = v.clone();
        }
    }
}

/// A record's subrecords, `(tag, data)`, from its bytes (the 16-byte header first).
fn subrecords(record: &[u8]) -> Option<Vec<([u8; 4], &[u8])>> {
    let mut out = Vec::new();
    let mut p = 16usize;
    while p < record.len() {
        let tag: [u8; 4] = record.get(p..p + 4)?.try_into().ok()?;
        let n = u32::from_le_bytes(record.get(p + 4..p + 8)?.try_into().ok()?) as usize;
        out.push((tag, record.get(p + 8..p + 8 + n)?));
        p += 8 + n;
    }
    Some(out)
}

/// The header flags the Construction Set writes: deleted (0x20), persistent (0x400) and
/// blocked (0x2000). It drops every other bit of a record's flags when it saves.
pub const CS_FLAGS: u32 = 0x0020 | 0x0400 | 0x2000;

/// One record's bytes as the Construction Set lays them out, where the layout is the
/// Construction Set's to choose and the reader (tag-driven) does not mind:
/// - the flags masked to [`CS_FLAGS`] (the TES3 header's own are kept), and none at all
///   on a cell (its deletion is its `DELE`);
/// - a region with no display name given its id as one (`FNAM`), as the Construction Set's
///   loader does before it writes the region back (`cs-ghidra/archive/r41_cs.md` 3);
/// - a cell's own `DELE` right after its `NAME` (the crate writes it after `AMBI`);
/// - a dialogue response's `QSTN`/`QSTF`/`QSTR` after its conditions and `BNAM` (the crate
///   writes them before), ahead of its `DELE`;
/// - a deleted record as the Construction Set writes one (`cs_stub`): a stub, not the body.
///
/// The subrecords themselves are not touched (a stub leaves out the ones it does not keep),
/// and a record this cannot split comes back as it was.
pub fn cs_layout(mut record: Vec<u8>) -> Vec<u8> {
    if record.len() < 16 {
        return record;
    }
    let tag: [u8; 4] = record[0..4].try_into().unwrap();
    let mut deleted = false;
    if tag != *b"TES3" {
        let flags = u32::from_le_bytes(record[12..16].try_into().unwrap()) & CS_FLAGS;
        deleted = flags & 0x20 != 0;
        // A cell is written with no header flags at all (`cs-ghidra/archive/r41_cs.md` 1: the
        // writer for a cell loaded from a file, which is every cell a patch overrides): a
        // deleted one says so with its `DELE` after `NAME` alone. A cell new to the patch
        // goes through the other writer (the 0x2420 mask), but a deleted new cell is not
        // written at all (`Plan::only_own`) and no cell carries persistent or blocked, so 0
        // is right for both.
        let flags = if tag == *b"CELL" { 0 } else { flags };
        record[12..16].copy_from_slice(&flags.to_le_bytes());
    }
    // Cell, response, dialogue, start script, landscape and path grid keep the crate's body
    // (laid out below, or as it is): see `cs_stub`.
    if deleted && known(tag) && !matches!(&tag, b"CELL" | b"INFO" | b"DIAL" | b"SSCR" | b"LAND" | b"PGRD") {
        return cs_stub(record);
    }
    if tag == *b"REGN" {
        return region_name(record);
    }
    if tag != *b"CELL" && tag != *b"INFO" {
        return record;
    }
    let Some(subs) = subrecords(&record) else { return record };
    let order: Vec<usize> = if tag == *b"CELL" {
        // The cell's own DELE is the one before its first reference run (a reference's
        // DELE stands in for its DATA, after its FRMR).
        let own_end = subs.iter().position(|(t, _)| matches!(t, b"MVRF" | b"FRMR" | b"NAM0")).unwrap_or(subs.len());
        let (Some(name), Some(dele)) = (subs.iter().position(|(t, _)| t == b"NAME"), subs[..own_end].iter().position(|(t, _)| t == b"DELE")) else {
            return record;
        };
        if dele <= name + 1 {
            return record;
        }
        let mut o: Vec<usize> = (0..subs.len()).filter(|&i| i != dele).collect();
        o.insert(o.iter().position(|&i| i == name).unwrap() + 1, dele);
        o
    } else {
        let is_state = |t: &[u8; 4]| matches!(t, b"QSTN" | b"QSTF" | b"QSTR");
        let mut o: Vec<usize> = (0..subs.len()).filter(|&i| !is_state(&subs[i].0)).collect();
        let at = o.iter().position(|&i| &subs[i].0 == b"DELE").unwrap_or(o.len());
        let states: Vec<usize> = (0..subs.len()).filter(|&i| is_state(&subs[i].0)).collect();
        if states.is_empty() {
            return record;
        }
        for (k, i) in states.into_iter().enumerate() {
            o.insert(at + k, i);
        }
        o
    };
    if order.iter().enumerate().all(|(k, &i)| k == i) {
        return record;
    }
    let mut out = record[..16].to_vec();
    for i in order {
        out.extend_from_slice(&subs[i].0);
        out.extend_from_slice(&(subs[i].1.len() as u32).to_le_bytes());
        out.extend_from_slice(subs[i].1);
    }
    out
}

/// A region's bytes with an `FNAM` after its `NAME` when it has none: the Construction
/// Set's loader falls back to the id for an empty display name (`cs-ghidra/archive/r41_cs.md` 3),
/// so a region it re-saves always has one. The rest stays as the crate writes it, which is
/// the Construction Set's order (`cs-ghidra/archive/r42_cs.md` 4: `NAME`, `FNAM`, `WEAT` of 10 bytes, `BNAM`
/// when set, `CNAM`, then one `SNAM` of 33 bytes per sound). A deleted region does not come
/// here: it is the stub (`NAME`, `DELE`), the save `SavePluginFile` reaches for a form
/// loaded from a file (`cs-ghidra/archive/r41_cs.md` 1); the `DELE`-first branch of the region's own writer
/// only runs for a live form, which is never deleted.
fn region_name(record: Vec<u8>) -> Vec<u8> {
    let Some(subs) = subrecords(&record) else { return record };
    if subs.iter().any(|(t, _)| t == b"FNAM") {
        return record;
    }
    let Some(name) = subs.iter().position(|(t, _)| t == b"NAME") else { return record };
    let mut out = record[..16].to_vec();
    for (i, (t, d)) in subs.iter().enumerate() {
        out.extend_from_slice(t);
        out.extend_from_slice(&(d.len() as u32).to_le_bytes());
        out.extend_from_slice(d);
        if i == name {
            out.extend_from_slice(b"FNAM");
            out.extend_from_slice(&(d.len() as u32).to_le_bytes());
            out.extend_from_slice(d);
        }
    }
    let size = (out.len() - 16) as u32;
    out[4..8].copy_from_slice(&size.to_le_bytes());
    out
}

/// A deleted record's bytes as the Construction Set writes it (its save routine for a form
/// that came from a loaded file and is marked deleted; `cs-ghidra/archive/r3.md` 1 and `cs-ghidra/archive/q1_save.md`
/// (c)). A deleted record that no loaded file has is not written at all; that is the
/// build's to decide, not this function's (see `Plan::only_own`). By type:
/// - `SKIL` and `MGEF`: `INDX` and `DELE`;
/// - `DIAL`: `NAME`, `DATA`, `DELE`, as the crate writes it. The Construction Set's stub
///   writes 4 bytes of `DATA` (the topic type and 3 bytes of padding from its in-memory
///   object); the game's own files have 1, the game reads either, and 1 is what is kept;
/// - `INFO` and `SSCR`: the whole body, then `DELE` (the crate's order; `INFO` is laid out
///   by [`cs_layout`] above);
/// - `SCPT`: whole, with `DELE` right after `SCHD`;
/// - `LTEX`: whole, with `DELE` first;
/// - `CELL`: as [`cs_layout`] lays it out (`NAME`, `DELE`, then the whole cell);
/// - `LAND` and `PGRD`: the Construction Set has no deleted form for them, so they stay as
///   the crate writes them: the whole body, `DELE` last;
/// - every other type: `NAME` and `DELE` only. Except `GMST`: the crate has no `DELE` for a
///   game setting (it cannot read one back), so a deleted one keeps its body and the header
///   flag says deleted, as before.
///
/// [`cs_layout`] calls this for the types that have a stub or a moved `DELE` (not the six
/// kept as they are above). Every stub reads back through the crate as a deleted record of that id (tag-driven, the
/// rest of the fields at their defaults). A record this cannot split comes back as it was.
fn cs_stub(record: Vec<u8>) -> Vec<u8> {
    let tag: [u8; 4] = record[0..4].try_into().unwrap();
    let Some(subs) = subrecords(&record) else { return record };
    let first = |t: &[u8; 4]| subs.iter().position(|(s, _)| s == t);
    let Some(dele) = subs.iter().rposition(|(s, _)| s == b"DELE") else { return record };
    let order: Vec<usize> = match &tag {
        b"SCPT" => {
            let Some(schd) = first(b"SCHD") else { return record };
            let mut o: Vec<usize> = (0..subs.len()).filter(|&i| i != dele).collect();
            o.insert(o.iter().position(|&i| i == schd).unwrap() + 1, dele);
            o
        }
        b"LTEX" => std::iter::once(dele).chain((0..subs.len()).filter(|&i| i != dele)).collect(),
        b"SKIL" | b"MGEF" => {
            let Some(indx) = first(b"INDX") else { return record };
            vec![indx, dele]
        }
        _ => {
            let Some(name) = first(b"NAME") else { return record };
            vec![name, dele]
        }
    };
    let mut out = record[..16].to_vec();
    for i in order {
        out.extend_from_slice(&subs[i].0);
        out.extend_from_slice(&(subs[i].1.len() as u32).to_le_bytes());
        out.extend_from_slice(subs[i].1);
    }
    let size = (out.len() - 16) as u32;
    out[4..8].copy_from_slice(&size.to_le_bytes());
    out
}

/// One kept subrecord: its tag, the subrecord it follows (`after`, `nth`), its data.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Kept {
    tag: [u8; 4],
    after: Option<([u8; 4], usize)>,
    data: Vec<u8>,
}

/// The crate's bytes for a record.
fn saved(o: &tes3::esp::TES3Object) -> io::Result<Vec<u8>> {
    let mut w = writer();
    guarded(|| w.save(o))?;
    Ok(w.cursor.into_inner())
}

/// `record` (the crate's bytes for one record) with `kept` put back, each after the
/// subrecord it followed (or, that one gone, at the end); its size fixed.
fn put_back(record: &[u8], kept: &[Kept]) -> Option<Vec<u8>> {
    let subs = subrecords(record)?;
    let mut body: Vec<u8> = Vec::new();
    let mut seen: std::collections::HashMap<[u8; 4], usize> = std::collections::HashMap::new();
    let mut placed = vec![false; kept.len()];
    let emit = |body: &mut Vec<u8>, tag: &[u8; 4], data: &[u8]| {
        body.extend_from_slice(tag);
        body.extend_from_slice(&(data.len() as u32).to_le_bytes());
        body.extend_from_slice(data);
    };
    for (i, k) in kept.iter().enumerate() {
        if k.after.is_none() {
            emit(&mut body, &k.tag, &k.data);
            placed[i] = true;
        }
    }
    for (tag, data) in &subs {
        emit(&mut body, tag, data);
        let nth = seen.entry(*tag).or_default();
        for (i, k) in kept.iter().enumerate() {
            if !placed[i] && k.after == Some((*tag, *nth)) {
                emit(&mut body, &k.tag, &k.data);
                placed[i] = true;
            }
        }
        *nth += 1;
    }
    for (i, k) in kept.iter().enumerate() {
        if !placed[i] {
            emit(&mut body, &k.tag, &k.data);
        }
    }
    let mut out = record.get(..16)?.to_vec();
    out[4..8].copy_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    Some(out)
}

/// What a lenient read of `span` stepped over, proven: the subrecords whose tags the crate
/// does not write for `o`, which put back into the crate's bytes give `span` exactly.
fn unknown_of(span: &[u8], o: &tes3::esp::TES3Object) -> Option<Vec<Kept>> {
    let ours = saved(o).ok()?;
    let theirs = subrecords(span)?;
    let known: std::collections::HashSet<[u8; 4]> = subrecords(&ours)?.iter().map(|(t, _)| *t).collect();
    let mut kept = Vec::new();
    let mut last: Option<([u8; 4], usize)> = None;
    let mut seen: std::collections::HashMap<[u8; 4], usize> = std::collections::HashMap::new();
    for (tag, data) in theirs {
        if known.contains(&tag) {
            let nth = seen.entry(tag).or_default();
            last = Some((tag, *nth));
            *nth += 1;
        } else {
            kept.push(Kept { tag, after: last, data: data.to_vec() });
        }
    }
    (!kept.is_empty() && put_back(&ours, &kept).as_deref() == Some(span)).then_some(kept)
}

fn kept_json(kept: &[Kept]) -> serde_json::Value {
    use base64::Engine as _;
    let tag = |t: &[u8; 4]| t.iter().map(|&b| b as char).collect::<String>();
    serde_json::Value::Array(
        kept.iter()
            .map(|k| {
                serde_json::json!({
                    "tag": tag(&k.tag),
                    "after": k.after.map(|(t, _)| tag(&t)).unwrap_or_default(),
                    "nth": k.after.map(|(_, n)| n).unwrap_or(0),
                    "data": base64::engine::general_purpose::STANDARD.encode(&k.data),
                })
            })
            .collect(),
    )
}

fn kept_of(v: &serde_json::Value) -> io::Result<Vec<Kept>> {
    use base64::Engine as _;
    let bad = |m: &str| io::Error::new(io::ErrorKind::InvalidData, format!("{UNKNOWN}: {m}"));
    let tag = |s: &str| -> io::Result<[u8; 4]> {
        let b: Vec<u8> = s.chars().map(|c| c as u32 as u8).collect();
        b.try_into().map_err(|_| bad("a tag is not four bytes"))
    };
    let Some(list) = v.as_array() else { return Err(bad("not a list")) };
    list.iter()
        .map(|k| {
            let after = k["after"].as_str().unwrap_or("");
            Ok(Kept {
                tag: tag(k["tag"].as_str().unwrap_or(""))?,
                after: if after.is_empty() { None } else { Some((tag(after)?, k["nth"].as_u64().unwrap_or(0) as usize)) },
                data: base64::engine::general_purpose::STANDARD.decode(k["data"].as_str().unwrap_or("")).map_err(|_| bad("its data is not base64"))?,
            })
        })
        .collect()
}

/// A record's value with what a lenient read kept ([`UNKNOWN`]) as its bytes: the crate's
/// bytes for the rest, with the kept subrecords put back where they were.
pub fn with_unknown(o: &tes3::esp::TES3Object, unknown: &serde_json::Value) -> io::Result<Vec<u8>> {
    let kept = kept_of(unknown)?;
    put_back(&saved(o)?, &kept).ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "the record's subrecords do not read"))
}

/// How a record was read: strictly, or leniently with what was stepped over kept, or
/// leniently with it lost (the strict read's error).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Read {
    Strict,
    Kept(serde_json::Value),
    Lost(String),
}

/// One record by itself: strictly, and when that fails and lenient reading is on, again
/// leniently (see [`LENIENT`]).
pub fn load_record(span: &[u8]) -> io::Result<(tes3::esp::TES3Object, Read)> {
    match guarded(|| reader(span).load()) {
        Ok(o) => Ok((o, Read::Strict)),
        Err(e) if lenient() => {
            let mut r = reader(span);
            r.lenient = true;
            let o = guarded(|| r.load()).map_err(|_| io::Error::new(e.kind(), e.to_string()))?;
            let how = match unknown_of(span, &o) {
                Some(kept) => Read::Kept(kept_json(&kept)),
                None => Read::Lost(e.to_string()),
            };
            Ok((o, how))
        }
        Err(e) => Err(e),
    }
}

/// A record as a value, with what a lenient read kept, or marked when it lost something.
fn marked_value(o: &tes3::esp::TES3Object, how: Read) -> io::Result<serde_json::Value> {
    let mut v = serde_json::to_value(o).map_err(io::Error::other)?;
    match how {
        Read::Strict => {}
        Read::Kept(k) => v[UNKNOWN] = k,
        Read::Lost(why) => v[LOSSY] = serde_json::Value::from(why),
    }
    Ok(v)
}

/// A reader of `bytes` in the code page (strict: see [`load_record`] for lenient reading).
pub fn reader(bytes: &[u8]) -> bytes_io::Reader<'_> {
    let mut r = bytes_io::Reader::new(bytes);
    r.encoding = code_page();
    r
}

/// A writer in the code page.
pub fn writer() -> bytes_io::Writer {
    let mut w = bytes_io::Writer::new(Vec::new());
    w.encoding = code_page();
    w
}

/// Reads a plugin, keeping the records the crate models.
pub fn read(bytes: &[u8]) -> io::Result<Plugin> {
    let mut plugin = Plugin::new();
    plugin.objects = load_filtered(bytes, known)?;
    Ok(plugin)
}

/// A plugin's records whose tags `filter` takes, as the crate's loader reads them; with
/// lenient reading on, each record by [`load_record`] instead (the marks are not kept: a
/// caller that writes records reads them as values, `records_json` or `values`).
pub fn load_filtered(bytes: &[u8], filter: impl Fn([u8; 4]) -> bool + Sync) -> io::Result<Vec<tes3::esp::TES3Object>> {
    if !lenient() {
        let mut plugin = Plugin::new();
        guarded(|| plugin.load_bytes_filtered_with_encoding(bytes, &filter, code_page()))?;
        return Ok(plugin.objects);
    }
    // The crate's loader's walk: record headers until one does not read or runs past the end.
    let mut spans = Vec::new();
    let mut pos = 0usize;
    while bytes.len() - pos >= 16 {
        let tag: [u8; 4] = bytes[pos..pos + 4].try_into().unwrap_or_default();
        let size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().unwrap_or_default()) as usize;
        let Some(end) = pos.checked_add(16 + size).filter(|&e| e <= bytes.len()) else { break };
        if filter(tag) {
            spans.push(pos..end);
        }
        pos = end;
    }
    spans.into_iter().map(|r| load_record(&bytes[r]).map(|(o, _)| o)).collect()
}

/// Writes a plugin's records as a JSON array to `out`; returns how many.
pub fn to_json_file(src: &Path, out: &Path) -> io::Result<usize> {
    let plugin = read(&std::fs::read(src)?)?;
    let tmp = out.with_extension("json.tmp");
    {
        let mut w = BufWriter::new(File::create(&tmp)?);
        serde_json::to_writer(&mut w, &plugin.objects).map_err(io::Error::other)?;
        w.flush()?;
    }
    std::fs::rename(&tmp, out)?;
    Ok(plugin.objects.len())
}

/// A record the crate does not model, as the JSON bridge carries it: its tag, its
/// flags word and its body (the subrecords after the flags), base64'd - written back
/// byte for byte.
pub const RAW: &str = "__Raw";

/// Whether serialized JSON holds a `null` outside strings (a non-finite float).
fn contains_null(json: &[u8]) -> bool {
    let (mut in_str, mut esc) = (false, false);
    for (i, &c) in json.iter().enumerate() {
        if in_str {
            if esc {
                esc = false;
            } else if c == b'\\' {
                esc = true;
            } else if c == b'"' {
                in_str = false;
            }
        } else if c == b'"' {
            in_str = true;
        } else if c == b'n' && json[i..].starts_with(b"null") {
            return true;
        }
    }
    false
}

/// A plugin's records as a JSON array, in file order: each modelled record in the
/// tes3conv schema, each other one as `{"type": "__Raw", "tag", "flags", "body"}`.
/// With `keep`, only the records whose tags are in it (unknown or not).
pub fn records_json(bytes: &[u8], keep: Option<&[[u8; 4]]>) -> io::Result<String> {
    use base64::Engine as _;
    let bad = |m: String| io::Error::new(io::ErrorKind::InvalidData, m);
    let mut out = Vec::with_capacity(bytes.len() * 2);
    out.push(b'[');
    let mut first = true;
    let mut pos = 0usize;
    while pos < bytes.len() {
        if bytes.len() - pos < 16 {
            return Err(bad(format!("a record header at {pos} runs past the end of the file")));
        }
        let tag: [u8; 4] = bytes[pos..pos + 4].try_into().unwrap();
        let size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().unwrap()) as usize;
        let end = pos.checked_add(16 + size).filter(|&e| e <= bytes.len()).ok_or_else(|| {
            bad(format!("the {} record at {pos} runs past the end of the file", String::from_utf8_lossy(&tag)))
        })?;
        if keep.is_none_or(|k| k.contains(&tag)) {
            if !first {
                out.push(b',');
            }
            first = false;
            if known(tag) {
                let (obj, how) = load_record(&bytes[pos..end]).map_err(|e| {
                    bad(format!("the {} record at {pos}: {e}", String::from_utf8_lossy(&tag)))
                })?;
                let text = serde_json::to_vec(&obj).map_err(io::Error::other)?;
                if how != Read::Strict {
                    serde_json::to_writer(&mut out, &marked_value(&obj, how)?).map_err(io::Error::other)?;
                } else if contains_null(&text) {
                    // A NaN or infinite float, which JSON has no number for (serde_json
                    // writes null, and cannot read it back - tes3conv shares this). The
                    // record's own bytes ride along, so an unchanged record is written
                    // back exactly as it was read.
                    let mut v: serde_json::Value = serde_json::from_slice(&text).map_err(io::Error::other)?;
                    v["__raw"] = serde_json::Value::from(base64::engine::general_purpose::STANDARD.encode(&bytes[pos + 16..end]));
                    v["__raw_flags"] = serde_json::Value::from(u32::from_le_bytes(bytes[pos + 12..pos + 16].try_into().unwrap()));
                    serde_json::to_writer(&mut out, &v).map_err(io::Error::other)?;
                } else {
                    out.extend_from_slice(&text);
                }
            } else {
                let flags = u32::from_le_bytes(bytes[pos + 12..pos + 16].try_into().unwrap());
                let raw = serde_json::json!({
                    "type": RAW,
                    "tag": tag.iter().map(|&b| b as char).collect::<String>(),
                    "flags": flags,
                    "body": base64::engine::general_purpose::STANDARD.encode(&bytes[pos + 16..end]),
                });
                serde_json::to_writer(&mut out, &raw).map_err(io::Error::other)?;
            }
        }
        pos = end;
    }
    out.push(b']');
    String::from_utf8(out).map_err(io::Error::other)
}

/// A JSON array of records (as `records_json` gives them) back to plugin bytes, in
/// order, each written as it stands - no record count is recomputed.
pub fn records_bytes(json: &str) -> io::Result<Vec<u8>> {
    use base64::Engine as _;
    let bad = |m: String| io::Error::new(io::ErrorKind::InvalidData, m);
    let items: Vec<serde_json::Value> = serde_json::from_str(json).map_err(|e| bad(e.to_string()))?;
    let mut w = writer();
    for (i, v) in items.into_iter().enumerate() {
        if v.get("type").and_then(|t| t.as_str()) == Some(RAW) {
            let tag = v["tag"].as_str().unwrap_or("");
            let tag: Vec<u8> = tag.chars().map(|c| c as u32 as u8).collect();
            if tag.len() != 4 {
                return Err(bad(format!("record {i}: a raw record's tag must be four bytes")));
            }
            let body = base64::engine::general_purpose::STANDARD
                .decode(v["body"].as_str().unwrap_or(""))
                .map_err(|e| bad(format!("record {i}: {e}")))?;
            let flags = v["flags"].as_u64().unwrap_or(0) as u32;
            let c = &mut w.cursor;
            use std::io::Write as _;
            c.write_all(&tag)?;
            c.write_all(&(body.len() as u32).to_le_bytes())?;
            c.write_all(&0u32.to_le_bytes())?;
            c.write_all(&flags.to_le_bytes())?;
            c.write_all(&body)?;
        } else {
            let kind = v.get("type").and_then(|t| t.as_str()).unwrap_or("?").to_string();
            if let Some(why) = lossy(&v) {
                let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("");
                return Err(bad(format!(
                    "record {i} ({kind} {id}) was read past a subrecord its type does not know ({why}); \
                     writing it would drop that subrecord, so it is not written. Leave the record out, or fix the plugin"
                )));
            }
            let unknown = v.get(UNKNOWN).cloned();
            let obj: tes3::esp::TES3Object =
                serde_json::from_value(v).map_err(|e| bad(format!("record {i} ({kind}): {e}")))?;
            match unknown {
                // What a lenient read kept, put back where it was.
                Some(u) => {
                    let b = with_unknown(&obj, &u).map_err(|e| bad(format!("record {i} ({kind}): {e}")))?;
                    use std::io::Write as _;
                    w.cursor.write_all(&cs_layout(b))?;
                }
                None => {
                    let mut one = writer();
                    guarded(|| one.save(&obj))?;
                    w.cursor.write_all(&cs_layout(one.cursor.into_inner()))?;
                }
            }
        }
    }
    Ok(w.cursor.into_inner())
}

/// A plugin's records the crate models, in file order, each loaded on its own; `keep`
/// limits it to those tags. Record types the crate does not model are skipped, as
/// `read` skips them; a malformed record fails the whole file, as it does there.
///
/// `light` empties the bulky parts no record key or cell list needs - a cell's
/// references, a landscape's vertex data, a path grid's points and connections, a
/// script's text and bytecode - so a whole plugin can be keyed without holding them.
pub fn objects(bytes: &[u8], keep: Option<&[[u8; 4]]>, light: bool) -> io::Result<Vec<tes3::esp::TES3Object>> {
    Ok(items(bytes, keep, light, false)?
        .into_iter()
        .filter_map(|i| match i {
            Item::Obj(o) => Some(o),
            Item::Raw { .. } => None,
        })
        .collect())
}

/// One record as `items` gives it: modelled, or (with `raw`) any other tag as it is.
pub enum Item {
    Obj(tes3::esp::TES3Object),
    Raw { tag: [u8; 4], flags: u32, body: Vec<u8> },
}

/// `objects`, and with `raw` every record the crate does not model as its tag, flags
/// and body, in its place in the file.
pub fn items(bytes: &[u8], keep: Option<&[[u8; 4]]>, light: bool, raw: bool) -> io::Result<Vec<Item>> {
    Ok(items_pos(bytes, keep, light, raw)?.into_iter().map(|(_, _, i, _)| i).collect())
}

/// [`objects`] as values, each record read leniently marked ([`LOSSY`]): for a caller that
/// writes what it read (Merge objects).
pub fn values(bytes: &[u8], keep: Option<&[[u8; 4]]>, light: bool) -> io::Result<Vec<serde_json::Value>> {
    items_pos(bytes, keep, light, false)?
        .into_iter()
        .filter_map(|(_, _, i, how)| match i {
            Item::Obj(o) => Some(marked_value(&o, how)),
            Item::Raw { .. } => None,
        })
        .collect()
}

/// [`items`], each with its record's place in the file (`(start, end)`, header included) and,
/// for a record read leniently, the strict read's error.
fn items_pos(bytes: &[u8], keep: Option<&[[u8; 4]]>, light: bool, raw: bool) -> io::Result<Vec<(usize, usize, Item, Read)>> {
    use tes3::esp::TES3Object as O;
    let bad = |m: String| io::Error::new(io::ErrorKind::InvalidData, m);
    let mut out = Vec::new();
    let mut pos = 0usize;
    while pos < bytes.len() {
        if bytes.len() - pos < 16 {
            return Err(bad(format!("a record header at {pos} runs past the end of the file")));
        }
        let tag: [u8; 4] = bytes[pos..pos + 4].try_into().unwrap();
        let size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().unwrap()) as usize;
        let end = pos.checked_add(16 + size).filter(|&e| e <= bytes.len()).ok_or_else(|| {
            bad(format!("the {} record at {pos} runs past the end of the file", String::from_utf8_lossy(&tag)))
        })?;
        if !known(tag) && raw && keep.is_none_or(|k| k.contains(&tag)) {
            let flags = u32::from_le_bytes(bytes[pos + 12..pos + 16].try_into().unwrap());
            out.push((pos, end, Item::Raw { tag, flags, body: bytes[pos + 16..end].to_vec() }, Read::Strict));
        } else if known(tag) && keep.is_none_or(|k| k.contains(&tag)) {
            let (mut obj, how) = load_record(&bytes[pos..end])
                .map_err(|e| bad(format!("the {} record at {pos}: {e}", String::from_utf8_lossy(&tag))))?;
            if light {
                match &mut obj {
                    O::Cell(c) => c.references.clear(),
                    O::Landscape(l) => {
                        let (flags, grid) = (l.flags, l.grid);
                        *l = Default::default();
                        (l.flags, l.grid) = (flags, grid);
                    }
                    O::PathGrid(g) => {
                        g.points.clear();
                        g.connections.clear();
                    }
                    O::Script(s) => {
                        s.text.clear();
                        s.bytecode.clear();
                    }
                    _ => {}
                }
            }
            out.push((pos, end, Item::Obj(obj), how));
        }
        pos = end;
    }
    Ok(out)
}

/// The bytes the crate's serde support would zstd-compress and base64 into a string:
/// what `Save` writes for the field (a `Box`'s array as it is; a `Vec` as a `u32`
/// count, then its elements).
pub fn blob<T: bytes_io::Save>(v: &T) -> Vec<u8> {
    let mut w = writer();
    let _ = w.save(v);
    w.cursor.into_inner()
}

/// A record's packed number arrays, taken out before the record goes to Python - the
/// only fields the crate's serde support packs (the five landscape grids, a script's
/// variables and bytecode, a path grid's connections). Each is replaced by an empty or
/// zeroed value, so nothing is compressed only to be decompressed again.
/// `(path, bytes)`: the dict key, and the key inside it for a landscape grid.
pub fn take_blobs(o: &mut tes3::esp::TES3Object) -> Vec<(&'static str, Option<&'static str>, Vec<u8>)> {
    use tes3::esp::TES3Object as O;
    let mut out = Vec::new();
    match o {
        O::Landscape(l) => {
            out.push(("vertex_normals", Some("data"), blob(&l.vertex_normals.data)));
            out.push(("vertex_heights", Some("data"), blob(&l.vertex_heights.data)));
            out.push(("world_map_data", Some("data"), blob(&l.world_map_data.data)));
            out.push(("vertex_colors", Some("data"), blob(&l.vertex_colors.data)));
            out.push(("texture_indices", Some("data"), blob(&l.texture_indices.data)));
            l.vertex_normals = Default::default();
            l.vertex_heights = tes3::esp::VertexHeights { offset: l.vertex_heights.offset, ..Default::default() };
            l.world_map_data = Default::default();
            l.vertex_colors = Default::default();
            l.texture_indices = Default::default();
        }
        O::Script(sc) => {
            out.push(("variables", None, blob(&sc.variables)));
            out.push(("bytecode", None, blob(&sc.bytecode)));
            sc.variables.clear();
            sc.bytecode.clear();
        }
        O::PathGrid(g) => {
            out.push(("connections", None, blob(&g.connections)));
            g.connections.clear();
        }
        _ => {}
    }
    out
}

/// One record's conflict key, as `wraithguard_toolkit._tes3conv_record_key` reads it
/// from the record's tes3conv-schema form: `(type, id)`, with id-less records keyed by
/// their grid (`"(x, y)"`) and cell-scoped ones (path grids) by their cell - the name
/// alone for an interior, name and grid for a named exterior. `None` for the header
/// and anything with no usable id. The logic is the Python's, line for line, on the
/// same fields.
pub fn conflict_key(v: &serde_json::Value, interior: &std::collections::HashSet<String>) -> Option<(String, String)> {
    use serde_json::Value;
    let rtype = v.get("type")?.as_str()?;
    if rtype.is_empty() || rtype.eq_ignore_ascii_case("header") || rtype.eq_ignore_ascii_case("tes3") {
        return None;
    }
    let text = |x: Option<&Value>| -> Option<String> {
        match x? {
            Value::String(s) if !s.is_empty() => Some(s.clone()),
            Value::String(_) | Value::Null | Value::Bool(false) => None,
            Value::Number(n) if n.as_f64() == Some(0.0) => None,
            Value::Number(n) => Some(n.to_string()),
            _ => None,
        }
    };
    let data = v.get("data").filter(|d| d.is_object());
    if let Some(rid) = text(v.get("id")).or_else(|| text(v.get("name"))) {
        return Some((rtype.to_string(), rid));
    }
    let grid = v.get("grid").filter(|g| !g.is_null()).or_else(|| data.and_then(|d| d.get("grid")));
    let (gx, gy) = match grid.and_then(|g| g.as_array()) {
        Some(a) if a.len() >= 2 => (a[0].as_i64(), a[1].as_i64()),
        _ => (None, None),
    };
    let cell = text(v.get("cell"))
        .or_else(|| text(v.get("cell_name")))
        .or_else(|| data.and_then(|d| text(d.get("cell")).or_else(|| text(d.get("cell_name")))));
    let rid = if let Some(cell) = cell {
        if interior.contains(&cell.to_ascii_lowercase()) {
            cell
        } else {
            let f = |x: Option<i64>| x.map(|n| n.to_string()).unwrap_or_else(|| "None".into());
            format!("{cell} ({}, {})", f(gx), f(gy))
        }
    } else if let (Some(x), Some(y)) = (gx, gy) {
        format!("({x}, {y})")
    } else {
        return None;
    };
    Some((rtype.to_string(), rid))
}

/// Whether a record's flags say deleted (`_rec_deleted`: "DELETED" in the flag text).
pub fn record_deleted(v: &serde_json::Value) -> bool {
    match v.get("flags") {
        Some(serde_json::Value::String(s)) => s.to_lowercase().contains("delet"),
        Some(serde_json::Value::Number(n)) => n.as_u64().is_some_and(|f| f & 0x20 != 0),
        Some(serde_json::Value::Array(a)) => a.iter().any(|f| f.to_string().to_lowercase().contains("delet")),
        _ => v.get("deleted").and_then(|d| d.as_bool()).unwrap_or(false),
    }
}

/// A cell of `keys_and_cells`: an interior by name, or an exterior by grid.
pub enum CellRef {
    Int(String),
    Ext(i64, i64),
}

/// A plugin's conflict keys and the cells it touches - what
/// `wraithguard_toolkit._keys_and_cells` computes from its records, computed here
/// without building those records in Python: `(type, id, deleted)` per record, first
/// wins, and each CELL as an interior name or an exterior grid.
pub fn keys_and_cells(bytes: &[u8]) -> io::Result<(Vec<(String, String, bool)>, Vec<CellRef>)> {
    let values: Vec<serde_json::Value> = objects(bytes, None, true)?
        .iter()
        .map(|o| serde_json::to_value(o).map_err(io::Error::other))
        .collect::<io::Result<_>>()?;
    let (keys, cells, _) = analyse(&values, None);
    Ok((keys, cells))
}

/// A record's place in its file: `(type, id, offset, length)` - the whole record, header
/// included, so `bytes[offset..offset + length]` reads it back by itself ([`record_value`]).
pub type Span = (String, String, u64, u32);

/// [`keys_and_cells`], and where each key's record (the first of its key, as the keys count
/// it) lies in the file, from the one read: what lets a record be fetched by seeking to it
/// instead of reading the plugin through again.
pub fn keys_cells_spans(bytes: &[u8]) -> io::Result<(Vec<(String, String, bool)>, Vec<CellRef>, Vec<Span>)> {
    let mut values: Vec<serde_json::Value> = Vec::new();
    let mut places: Vec<(usize, usize)> = Vec::new();
    for (pos, end, item, how) in items_pos(bytes, None, true, false)? {
        if let Item::Obj(o) = item {
            values.push(marked_value(&o, how)?);
            places.push((pos, end));
        }
    }
    Ok(analyse(&values, Some(&places)))
}

/// One record by itself - its bytes as [`keys_cells_spans`] places them - in its
/// tes3conv-schema form, whole (no references or vertices cleared).
pub fn record_value(span: &[u8]) -> io::Result<serde_json::Value> {
    let (obj, how) = load_record(span).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, format!("the record: {e}")))?;
    marked_value(&obj, how)
}

/// The keys, cells and (given the records' places in the file) spans of records already in
/// their JSON form.
fn analyse(
    values: &[serde_json::Value],
    places: Option<&[(usize, usize)]>,
) -> (Vec<(String, String, bool)>, Vec<CellRef>, Vec<Span>) {
    let is_cell = |v: &serde_json::Value| v.get("type").and_then(|t| t.as_str()).is_some_and(|t| t.eq_ignore_ascii_case("cell"));
    let mut interior = std::collections::HashSet::new();
    for v in values.iter().filter(|v| is_cell(v)) {
        let flags = v.get("data").and_then(|d| d.get("flags"));
        let inside = match flags {
            Some(serde_json::Value::Number(n)) => n.as_u64().is_some_and(|f| f & 1 != 0),
            Some(serde_json::Value::Null) | None => false,
            Some(f) => f.to_string().to_uppercase().contains("INTERIOR"),
        };
        if inside {
            let name = v.get("id").and_then(|x| x.as_str()).filter(|s| !s.is_empty())
                .or_else(|| v.get("name").and_then(|x| x.as_str()).filter(|s| !s.is_empty()));
            if let Some(n) = name {
                interior.insert(n.to_ascii_lowercase());
            }
        }
    }
    let mut keys = Vec::new();
    let mut cells = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut spans = Vec::new();
    for (vi, v) in values.iter().enumerate() {
        let Some((rtype, rid)) = conflict_key(v, &interior) else { continue };
        if !seen.insert((rtype.clone(), rid.clone())) {
            continue;
        }
        let deleted = record_deleted(v);
        if rtype.eq_ignore_ascii_case("cell") {
            let name = v.get("id").and_then(|x| x.as_str()).filter(|s| !s.is_empty())
                .or_else(|| v.get("name").and_then(|x| x.as_str()).filter(|s| !s.is_empty()))
                .map(str::to_string)
                .unwrap_or_else(|| rid.clone());
            if interior.contains(&name.to_ascii_lowercase()) {
                cells.push(CellRef::Int(name));
            } else {
                let grid = v.get("data").and_then(|d| d.get("grid")).filter(|g| !g.is_null()).or_else(|| v.get("grid"));
                match grid.and_then(|g| g.as_array()).filter(|a| a.len() >= 2) {
                    Some(a) => {
                        if let (Some(x), Some(y)) = (a[0].as_i64(), a[1].as_i64()) {
                            cells.push(CellRef::Ext(x, y));
                        }
                    }
                    None => {
                        // A key of the form "(x, y)".
                        let t = rid.trim();
                        if let Some(inner) = t.strip_prefix('(').and_then(|t| t.strip_suffix(')')) {
                            let mut it = inner.split(", ");
                            if let (Some(x), Some(y), None) = (it.next(), it.next(), it.next())
                                && let (Ok(x), Ok(y)) = (x.parse(), y.parse())
                            {
                                cells.push(CellRef::Ext(x, y));
                            }
                        }
                    }
                }
            }
        }
        if let Some(&(pos, end)) = places.and_then(|p| p.get(vi)) {
            spans.push((rtype.clone(), rid.clone(), pos as u64, (end - pos) as u32));
        }
        keys.push((rtype, rid, deleted));
    }
    (keys, cells, spans)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LAMP: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/tests/fixture/Data Files/Lamp.esm");

    #[test]
    fn converts_a_plugin_to_tes3conv_json() {
        let out = std::env::temp_dir().join(format!("wgesp{}.json", std::process::id()));
        let n = to_json_file(Path::new(LAMP), &out).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&std::fs::read(&out).unwrap()).unwrap();
        std::fs::remove_file(&out).ok();
        let recs = v.as_array().unwrap();
        assert_eq!(recs.len(), n);
        assert_eq!(recs[0]["type"], "Header");
        assert!(recs.iter().any(|r| r["type"] == "Cell"));
    }

    #[test]
    fn records_round_trip_through_json_byte_for_byte() {
        let mut bytes = std::fs::read(LAMP).unwrap();
        // An OpenMW-only record in the middle: carried raw, and written back as it was.
        bytes.extend_from_slice(b"LUAL");
        bytes.extend_from_slice(&4u32.to_le_bytes());
        bytes.extend_from_slice(&0u32.to_le_bytes());
        bytes.extend_from_slice(&0x20u32.to_le_bytes());
        bytes.extend_from_slice(b"junk");
        let json = records_json(&bytes, None).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        let last = v.as_array().unwrap().last().unwrap();
        assert_eq!(last["type"], RAW);
        assert_eq!(last["tag"], "LUAL");
        assert_eq!(last["flags"], 0x20);
        // Written back: the raw record exactly as it was, and a second round changes nothing
        // (the fixture itself is not in the crate's canonical layout, so the first write
        // may normalise it).
        let out = records_bytes(&json).unwrap();
        assert!(out.ends_with(&bytes[bytes.len() - 20..]), "the raw LUAL record came back changed");
        assert!(records_bytes(&records_json(&out, None).unwrap()).unwrap() == out, "not stable");
        // Filtered: only the tags asked for.
        let cells = records_json(&bytes, Some(&[*b"CELL"])).unwrap();
        let cv: serde_json::Value = serde_json::from_str(&cells).unwrap();
        assert!(cv.as_array().unwrap().iter().all(|r| r["type"] == "Cell"));
        // A record running past the end is an error, not a short read.
        assert!(records_json(&bytes[..bytes.len() - 1], None).is_err());
    }

    #[test]
    fn unknown_record_types_are_skipped_not_fatal() {
        let mut bytes = std::fs::read(LAMP).unwrap();
        // An OpenMW-only record appended: tag, size, header flags, then its body.
        bytes.extend_from_slice(b"LUAL");
        bytes.extend_from_slice(&4u32.to_le_bytes());
        bytes.extend_from_slice(&[0u8; 8]);
        bytes.extend_from_slice(b"junk");
        let with = read(&bytes).unwrap().objects.len();
        let without = read(&std::fs::read(LAMP).unwrap()).unwrap().objects.len();
        assert_eq!(with, without);
    }

    /// The tags of a record's subrecords, from its bytes.
    fn tags_of(record: &[u8]) -> Vec<String> {
        subrecords(record).unwrap().iter().map(|(t, _)| String::from_utf8_lossy(t).to_string()).collect()
    }

    fn written(v: serde_json::Value) -> Vec<u8> {
        records_bytes(&serde_json::Value::Array(vec![v]).to_string()).unwrap()
    }

    fn blank(o: tes3::esp::TES3Object) -> serde_json::Value {
        serde_json::to_value(o).unwrap()
    }

    #[test]
    fn a_deleted_cell_writes_its_dele_right_after_its_name() {
        use tes3::esp::TES3Object;
        let mut cell = blank(TES3Object::Cell(Default::default()));
        cell["flags"] = "DELETED".into();
        cell["name"] = "Seyda Neen, Census".into();
        cell["data"]["flags"] = "IS_INTERIOR".into();
        cell["atmosphere_data"] = serde_json::json!({"ambient_color": [1, 2, 3, 0], "sunlight_color": [1, 2, 3, 0], "fog_color": [1, 2, 3, 0], "fog_density": 1.0});
        let bytes = written(cell);
        let tags = tags_of(&bytes);
        assert_eq!(&tags[..4], ["NAME", "DELE", "DATA", "AMBI"], "{tags:?}");
        assert_eq!(tags.iter().filter(|t| *t == "DELE").count(), 1);
        // It reads back deleted, and writing it again changes nothing.
        let again = records_bytes(&records_json(&bytes, None).unwrap()).unwrap();
        assert_eq!(again, bytes);
        assert!(records_json(&bytes, None).unwrap().contains("DELETED"));
    }

    #[test]
    fn a_response_writes_its_quest_flag_after_its_result_script() {
        use tes3::esp::TES3Object;
        let mut info = blank(TES3Object::DialogueInfo(Default::default()));
        info["id"] = "123".into();
        info["text"] = "Hello.".into();
        info["quest_state"] = "Finished".into();
        info["script_text"] = "Journal A 10".into();
        let tags = tags_of(&written(info.clone()));
        let at = |t: &str| tags.iter().position(|x| x == t).unwrap_or_else(|| panic!("{t} in {tags:?}"));
        assert!(at("NAME") < at("BNAM") && at("BNAM") < at("QSTF"), "{tags:?}");
        assert_eq!(tags.last().unwrap(), "QSTF");
        // A deleted one: the quest flag still ahead of the DELE, which stays last.
        info["flags"] = "DELETED".into();
        let tags = tags_of(&written(info));
        assert_eq!(&tags[tags.len() - 2..], ["QSTF", "DELE"], "{tags:?}");
    }

    /// A deleted record of each type, written, as `(tags, read back)`.
    fn deleted_of(record_type: &str) -> (Vec<String>, serde_json::Value) {
        let mut v = crate::blank::blank(record_type).unwrap();
        v["flags"] = "DELETED".into();
        if v.get("id").is_some() {
            v["id"] = "some_id".into();
        }
        let bytes = written(v);
        assert_eq!(u32::from_le_bytes(bytes[4..8].try_into().unwrap()) as usize, bytes.len() - 16, "{record_type}: the size is the body's");
        let back: Vec<serde_json::Value> = serde_json::from_str(&records_json(&bytes, None).unwrap()).unwrap();
        assert_eq!(back.len(), 1, "{record_type}");
        (tags_of(&bytes), back.into_iter().next().unwrap())
    }

    #[test]
    fn a_deleted_record_is_written_as_the_construction_set_writes_its_stub() {
        // NAME and DELE only, for every type that has no stub of its own below.
        for t in [
            "GlobalVariable", "Class", "Faction", "Race", "Sound", "SoundGen", "Region", "Birthsign", "Spell", "Static", "Door", "MiscItem",
            "Weapon", "Container", "Creature", "Bodypart", "Light", "Enchanting", "Npc", "Armor", "Clothing", "RepairItem", "Activator", "Apparatus",
            "Lockpick", "Probe", "Ingredient", "Book", "Alchemy", "LeveledItem", "LeveledCreature",
        ] {
            let (tags, back) = deleted_of(t);
            assert_eq!(tags, ["NAME", "DELE"], "{t}");
            // It reads back as a deleted record of that id.
            assert!(record_deleted(&back), "{t}: {back}");
            assert_eq!(back["id"], "some_id", "{t}");
            assert_eq!(back["type"], t);
        }
        // GMST: the crate has no DELE for it (it fails on one), so a deleted game setting keeps
        // its body, the deletion in the header flag alone, as the crate writes it.
        let (tags, back) = deleted_of("GameSetting");
        assert_eq!(tags, ["NAME", "FLTV"]);
        assert!(record_deleted(&back));
        // SKIL and MGEF: INDX and DELE.
        for t in ["Skill", "MagicEffect"] {
            let (tags, back) = deleted_of(t);
            assert_eq!(tags, ["INDX", "DELE"], "{t}");
            assert!(record_deleted(&back), "{t}");
        }
        // DIAL: NAME, DATA (1 byte: the game's own files have 1, the CS writes 4), DELE.
        let mut dial = crate::blank::blank("Dialogue").unwrap();
        dial["id"] = "bread".into();
        dial["dialogue_type"] = "Greeting".into();
        dial["flags"] = "DELETED".into();
        let bytes = written(dial);
        assert_eq!(tags_of(&bytes), ["NAME", "DATA", "DELE"]);
        let data = subrecords(&bytes).unwrap().into_iter().find(|(t, _)| t == b"DATA").unwrap().1.len();
        assert_eq!(data, 1);
        let back: Vec<serde_json::Value> = serde_json::from_str(&records_json(&bytes, None).unwrap()).unwrap();
        assert!(record_deleted(&back[0]) && back[0]["dialogue_type"] == "Greeting");
        // INFO and SSCR: the whole body, then DELE.
        let (tags, _) = deleted_of("DialogueInfo");
        assert_eq!(tags.last().unwrap(), "DELE");
        assert!(tags.len() > 2, "{tags:?}");
        let (tags, back) = deleted_of("StartScript");
        assert_eq!(tags, ["DATA", "DELE"], "its NAME is empty here");
        assert!(record_deleted(&back));
        // SCPT: whole, DELE right after SCHD. LTEX: whole, DELE first.
        let mut script = crate::blank::blank("Script").unwrap();
        script["id"] = "myscript".into();
        script["text"] = "begin myscript\nend\n".into();
        script["flags"] = "DELETED".into();
        let bytes = written(script);
        let tags = tags_of(&bytes);
        assert_eq!(&tags[..2], ["SCHD", "DELE"], "{tags:?}");
        assert!(tags.contains(&"SCTX".to_string()), "the text stays: {tags:?}");
        let back: Vec<serde_json::Value> = serde_json::from_str(&records_json(&bytes, None).unwrap()).unwrap();
        assert!(record_deleted(&back[0]) && back[0]["text"].as_str().unwrap().contains("myscript"));
        let mut ltex = crate::blank::blank("LandscapeTexture").unwrap();
        ltex["id"] = "tx".into();
        ltex["file_name"] = "tx_a.dds".into();
        ltex["flags"] = "DELETED".into();
        let bytes = written(ltex);
        assert_eq!(tags_of(&bytes), ["DELE", "NAME", "INTV", "DATA"]);
        let back: Vec<serde_json::Value> = serde_json::from_str(&records_json(&bytes, None).unwrap()).unwrap();
        assert!(record_deleted(&back[0]) && back[0]["file_name"] == "tx_a.dds");
        // LAND and PGRD: the CS has no deleted form; the crate's whole body, DELE last, as before.
        for t in ["Landscape", "PathGrid"] {
            let (tags, back) = deleted_of(t);
            assert_eq!(tags.last().unwrap(), "DELE", "{t}: {tags:?}");
            assert!(tags.len() > 2, "{t}: {tags:?}");
            assert!(record_deleted(&back), "{t}");
        }
        // A record that is not deleted is written whole.
        let mut door = crate::blank::blank("Door").unwrap();
        door["id"] = "d".into();
        door["mesh"] = "d.nif".into();
        assert_eq!(tags_of(&written(door)), ["NAME", "MODL"]);
    }

    #[test]
    fn a_cell_is_written_with_no_header_flags() {
        // cs-ghidra/archive/r41_cs.md 1: a cell loaded from a file gets header flags 0; a deleted one
        // says so with DELE after NAME alone, and still reads back deleted.
        let flags_at = |b: &[u8]| u32::from_le_bytes(b[12..16].try_into().unwrap());
        let mut cell = blank(tes3::esp::TES3Object::Cell(Default::default()));
        cell["name"] = "Bar".into();
        cell["flags"] = "MODIFIED | PERSISTENT | BLOCKED".into();
        assert_eq!(flags_at(&written(cell.clone())), 0);
        cell["flags"] = "DELETED".into();
        let bytes = written(cell);
        assert_eq!(flags_at(&bytes), 0);
        assert_eq!(&tags_of(&bytes)[..2], ["NAME", "DELE"]);
        assert!(records_json(&bytes, None).unwrap().contains("DELETED"));
    }

    #[test]
    fn a_region_with_no_display_name_gets_its_id_as_one() {
        // cs-ghidra/archive/r41_cs.md 3: the CS's loader falls back to the id; cs-ghidra/archive/r42_cs.md 4: its order.
        let mut region = blank(tes3::esp::TES3Object::Region(Default::default()));
        region["id"] = "Ash Region".into();
        region["sounds"] = serde_json::json!([["ash wind", 40]]);
        let bytes = written(region.clone());
        assert_eq!(tags_of(&bytes), ["NAME", "FNAM", "WEAT", "CNAM", "SNAM"]);
        let v: serde_json::Value = serde_json::from_str(&records_json(&bytes, None).unwrap()).unwrap();
        assert_eq!(v[0]["name"], "Ash Region");
        // The sound is 33 bytes: a 32-byte id, then its chance.
        let snam = subrecords(&bytes).unwrap().into_iter().find(|(t, _)| t == b"SNAM").unwrap().1.len();
        assert_eq!(snam, 33);
        // A display name of its own is kept as it is.
        region["name"] = "The Ashlands".into();
        let v: serde_json::Value = serde_json::from_str(&records_json(&written(region.clone()), None).unwrap()).unwrap();
        assert_eq!(v[0]["name"], "The Ashlands");
        // Deleted: the stub, NAME and DELE.
        region["flags"] = "DELETED".into();
        assert_eq!(tags_of(&written(region)), ["NAME", "DELE"]);
    }

    #[test]
    fn a_record_is_written_with_only_the_flags_the_construction_set_writes() {
        use tes3::esp::TES3Object;
        let flags_at = |b: &[u8]| u32::from_le_bytes(b[12..16].try_into().unwrap());
        let mut stat = blank(TES3Object::Static(Default::default()));
        stat["id"] = "rock".into();
        stat["flags"] = "MODIFIED | PERSISTENT | IGNORED | BLOCKED".into();
        assert_eq!(flags_at(&written(stat.clone())), 0x400 | 0x2000);
        stat["flags"] = "MODIFIED | DELETED".into();
        assert_eq!(flags_at(&written(stat)), 0x20);
        // The TES3 header's own are kept.
        let mut header = blank(TES3Object::Header(Default::default()));
        header["flags"] = "MODIFIED".into();
        assert_eq!(flags_at(&written(header)), 0x2);
    }
}
