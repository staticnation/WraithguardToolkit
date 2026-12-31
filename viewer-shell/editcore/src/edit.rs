//! The Editor's records: what the record dialog shows, and the changes made to them -
//! `wraithguard/patch/editor.py`'s `EditorSession.view`, `set_field` (with `coerce`),
//! `set_many`, `batch`, `revert`, `insert`, `duplicate`, `pending`, `save_journal`,
//! `undo` and `redo`, rule for rule and message for message (port step 4.1, slice 4).
//! Cases: `tests/fixtures/edit_cases.json`, run here and by `tests/test_edit_cases.py`.
//!
//! Placed objects, path grids and new cells and land are the rest of slice 4.

use std::path::PathBuf;

use serde_json::{json, Map, Value};

use crate::fields::{enum_options, field_kind, flag_options, flags_name, int_bounds};
use crate::key::{tag_of, type_of};
use crate::pyval::{self, Kind};
use crate::queue::{Choice, History, NewRecord, PatchQueue, Selection};
use crate::session::{Found, Session, PATCH};

/// Fields that name a record, not change it.
pub const IDENTITY: [&str; 4] = ["type", "id", "grid", "data.grid"];

/// Fields the editor shows but does not change: a cell's references are one list per
/// cell, and writing it would re-assert every reference that version lists. A changed
/// reference is written alone instead.
pub const READ_ONLY: [&str; 1] = ["references"];

/// Fields that hold script source: a script's text, a response's result.
pub const SCRIPT_TEXT: [(&str, &str); 2] = [("Script", "text"), ("DialogueInfo", "script_text")];

/// Types "Make a copy as" and "New" refuse (a script is the exception: both take care of
/// the `begin` line that names it).
pub const UNCOPYABLE: [&str; 12] = [
    "Header", "Cell", "Landscape", "PathGrid", "Dialogue", "DialogueInfo", "Skill", "MagicEffect", "GameSetting",
    "LandscapeTexture", "Script", "StartScript",
];

/// The longest id the game reads (32 bytes with the terminator).
pub const MAX_ID: usize = 31;

/// The most conditions a dialogue response holds.
pub const MAX_FILTERS: usize = 6;

/// A change the Editor refuses, with the reason to show.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EditError(pub String);

impl std::fmt::Display for EditError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for EditError {}

pub(crate) fn err<T>(m: impl Into<String>) -> Result<T, EditError> {
    Err(EditError(m.into()))
}

fn uncopyable(record_type: &str) -> bool {
    record_type != "Script" && UNCOPYABLE.contains(&record_type)
}

/// Script source with CRLF line ends, as the Construction Set writes it (a bare LF has
/// broken scripts in the game: a line ending in a comment took the next one with it).
pub fn crlf(text: &str) -> String {
    text.replace("\r\n", "\n").replace('\r', "\n").replace('\n', "\r\n")
}

/// A record's fields as dotted paths, lists kept whole, in the record's order (the rule
/// the conflict viewer and the queue name fields by). An empty group has no fields.
pub fn flatten(record: &Value) -> Vec<(String, Value)> {
    fn walk(v: &Map<String, Value>, parent: &str, out: &mut Vec<(String, Value)>) {
        for (k, x) in v {
            // A lenient read's marks (`plugin::LOSSY`, `plugin::UNKNOWN`) are not fields.
            if parent.is_empty() && (k == crate::plugin::LOSSY || k == crate::plugin::UNKNOWN) {
                continue;
            }
            let path = if parent.is_empty() { k.clone() } else { format!("{parent}.{k}") };
            match x {
                Value::Object(m) => walk(m, &path, out),
                other => out.push((path, other.clone())),
            }
        }
    }
    let mut out = Vec::new();
    if let Value::Object(m) = record {
        walk(m, "", &mut out);
    }
    out
}

/// A dotted path's value, or `None` when the path is not there (a null is a value).
pub fn value_at<'a>(record: &'a Value, path: &str) -> Option<&'a Value> {
    let mut cur = record;
    for part in path.split('.') {
        cur = cur.as_object()?.get(part)?;
    }
    Some(cur)
}

/// Writes a dotted path, making the groups on the way. Refused when the path runs
/// through something that is not a group.
pub fn set_at(record: &mut Value, path: &str, value: Value) -> Result<(), EditError> {
    let parts: Vec<&str> = path.split('.').collect();
    let mut cur = record;
    for part in &parts[..parts.len() - 1] {
        let map = cur.as_object_mut().ok_or_else(|| EditError(format!("cannot set {path}: {part} is not a group of fields in this record.")))?;
        let next = map.entry(part.to_string()).or_insert(Value::Null);
        if next.is_null() {
            *next = Value::Object(Map::new());
        }
        if !next.is_object() {
            return err(format!("cannot set {path}: {part} is not a group of fields in this record."));
        }
        cur = next;
    }
    cur.as_object_mut()
        .ok_or_else(|| EditError(format!("cannot set {path}: it is not a group of fields in this record.")))?
        .insert(parts[parts.len() - 1].to_string(), value);
    Ok(())
}

/// The existing entry a new one is checked against: one with the same fields, for a list
/// whose entries differ in kind (AI packages), else the first.
fn template_for<'a>(current: &'a [Value], entry: &Value) -> &'a Value {
    same_shape_entry(current, entry).unwrap_or(&current[0])
}

fn same_shape_entry<'a>(current: &'a [Value], entry: &Value) -> Option<&'a Value> {
    let Value::Object(e) = entry else { return None };
    current.iter().find(|have| matches!(have, Value::Object(h) if h.len() == e.len() && h.keys().all(|k| e.contains_key(k))))
}

fn same_shape(current: &[Value], entry: &Value) -> bool {
    same_shape_entry(current, entry).is_some()
}

/// A row of an AI package list, of a kind the list has none of yet (the record's other packages are all another kind): its
/// template is a blank package of the entry's own `type`, as the record holds one, so the Editor's AI section can add a Travel
/// to an actor that only wanders. `None` for anything that is not a package row, or a list that is not packages.
fn blank_package(current: &[Value], entry: &Value) -> Option<Value> {
    const KINDS: [&str; 5] = ["Wander", "Travel", "Escort", "Follow", "Activate"];
    let kind_of = |v: &Value| v.get("type").and_then(Value::as_str).filter(|k| KINDS.contains(k)).map(str::to_string);
    kind_of(current.first()?)?;
    let kind = kind_of(entry)?;
    let at = || json!([0.0, 0.0, 0.0]);
    Some(match kind.as_str() {
        "Wander" => json!({"type": kind, "distance": 0, "duration": 0, "game_hour": 0, "idle2": 0, "idle3": 0, "idle4": 0, "idle5": 0,
            "idle6": 0, "idle7": 0, "idle8": 0, "idle9": 0, "reset": 0}),
        "Travel" => json!({"type": kind, "location": at(), "reset": 0}),
        "Activate" => json!({"type": kind, "target": "", "reset": 0}),
        _ => json!({"type": kind, "location": at(), "duration": 0, "target": "", "reset": 0, "cell": ""}),
    })
}

/// One entry of a list, checked by the shape of its template.
fn coerce_entry(template: &Value, entry: &Value) -> Result<Value, EditError> {
    if let Value::Array(t) = template {
        let Some(e) = entry.as_array().filter(|e| e.len() == t.len()) else {
            return err(format!("an entry here is {} values, not {}", t.len(), pyval::repr(entry)));
        };
        return Ok(Value::Array(t.iter().zip(e).map(|(a, b)| coerce(a, b, None)).collect::<Result<_, _>>()?));
    }
    coerce(template, entry, None)
}

/// A value the viewer sent, as the type the field holds: read by the field's current
/// value (its type is the field's), an int checked against the kind's range. A list is
/// checked entry by entry against the shape of its entries, a group against its fields.
pub fn coerce(current: &Value, raw: &Value, kind: Option<&str>) -> Result<Value, EditError> {
    let text = || pyval::str_of(raw);
    match pyval::kind(current) {
        Kind::Bool => {
            if let Value::Bool(b) = raw {
                return Ok(Value::Bool(*b));
            }
            match text().trim().to_lowercase().as_str() {
                "true" | "1" | "yes" => Ok(Value::Bool(true)),
                "false" | "0" | "no" => Ok(Value::Bool(false)),
                _ => err(format!("{} is not true or false", pyval::repr(raw))),
            }
        }
        Kind::Int => {
            let Some(n) = pyval::float_of(&text()).filter(|n| n.is_finite() && n.fract() == 0.0) else {
                return err(format!("{} is not a whole number", pyval::repr(raw)));
            };
            let value = n as i128;
            if let Some((lo, hi)) = kind.and_then(int_bounds)
                && !(lo..=hi).contains(&value)
            {
                return err(format!("{value} is outside {lo}..{hi}"));
            }
            Ok(pyval::int_value(value))
        }
        Kind::Float => match pyval::float_of(&text()) {
            Some(x) => Ok(pyval::float_value(x)),
            None => err(format!("{} is not a number", pyval::repr(raw))),
        },
        Kind::List => {
            let Value::Array(r) = raw else {
                return err(format!("this field holds a list, not {}", pyval::repr(raw)));
            };
            let cur = current.as_array().expect("a list");
            if cur.is_empty() {
                return Ok(raw.clone()); // nothing to say what an entry is
            }
            Ok(Value::Array(
                r.iter()
                    .map(|e| match blank_package(cur, e).filter(|_| !same_shape(cur, e)) {
                        Some(blank) => coerce_entry(&blank, e),
                        None => coerce_entry(template_for(cur, e), e),
                    })
                    .collect::<Result<_, _>>()?,
            ))
        }
        Kind::Dict => {
            let Value::Object(r) = raw else {
                return err(format!("this field holds a group, not {}", pyval::repr(raw)));
            };
            let cur = current.as_object().expect("a group");
            let mut unknown: Vec<&String> = r.keys().filter(|k| !cur.contains_key(*k)).collect();
            if !unknown.is_empty() {
                unknown.sort();
                return err(format!("{} is not part of this entry", unknown.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")));
            }
            let mut out = Map::new();
            for (k, c) in cur {
                out.insert(k.clone(), coerce(c, r.get(k).unwrap_or(c), None)?);
            }
            Ok(Value::Object(out))
        }
        Kind::Str => Ok(match raw {
            Value::String(_) => raw.clone(),
            other => Value::String(pyval::str_of(other)),
        }),
        Kind::None => Ok(raw.clone()),
    }
}

/// The Editor's session: the load order read, the patch queue, its undo history and its
/// journal.
pub struct Editor {
    /// Shared: the links read a type's plugins through it before they lock the Editor.
    pub session: std::sync::Arc<Session>,
    pub queue: PatchQueue,
    pub history: History,
    /// Where the queue is saved after every change (`None`: nowhere).
    pub journal: Option<PathBuf>,
    pub(crate) batching: bool,
    /// The dialogue's views, read once for the patch as it is (`crate::dialogue_graph`).
    pub(crate) dial_index: std::sync::Mutex<Option<(String, std::sync::Arc<crate::dialogue_graph::DialogueIndex>)>>,
    /// The records Play's conversations asked for (`play_find`), as of the session's and the queue's state beside them.
    #[allow(clippy::type_complexity)]
    pub(crate) play_found: std::sync::Mutex<((u64, u64), std::collections::HashMap<(&'static str, String), Option<std::sync::Arc<Found>>>)>,
    /// Play's ids for dropping a condition that names a missing one (`dialogue_graph::KnownIds`), by the session's
    /// generation and the queue's revision.
    pub(crate) play_known: std::sync::Mutex<Option<((u64, u64), std::sync::Arc<crate::dialogue_graph::KnownIds>)>>,
    /// The script compiler, read once for the patch's own records as they are.
    pub(crate) compiler: std::sync::Mutex<Option<(String, std::sync::Arc<crate::mwscript::ScriptCompiler>)>>,
    /// The patch last written (`crate::build`), where the Build patch panel suggests.
    pub last_patch: Option<PathBuf>,
    /// The Construction Set's `rand` state (`Editor::rand`): seeded from the time once a
    /// session, as the CS calls `srand(time)` once (0x4029b9; `cs-ghidra/archive/r69_open_rows.md` §9).
    rand_state: std::sync::Mutex<u32>,
}

impl Editor {
    pub fn new(session: impl Into<std::sync::Arc<Session>>, queue: PatchQueue, journal: Option<PathBuf>) -> Editor {
        let session = session.into();
        let history = History::new(&queue);
        let seed = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as u32).unwrap_or_default();
        Editor { session, queue, history, journal, batching: false, dial_index: std::sync::Mutex::default(), play_found: std::sync::Mutex::default(), play_known: std::sync::Mutex::default(), compiler: std::sync::Mutex::default(), last_patch: None, rand_state: std::sync::Mutex::new(seed) }
    }

    /// Seeds the Construction Set's `rand` (`srand`), as a test does to get one draw.
    pub fn srand(&self, seed: u32) {
        *self.rand_state.lock().unwrap_or_else(|p| p.into_inner()) = seed;
    }

    /// The Construction Set's `rand`: the MSVC C library's, `state * 214013 + 2531011`, bits
    /// 16 to 30 of the new state (0 to 32767).
    fn rand(&self) -> u32 {
        let mut state = self.rand_state.lock().unwrap_or_else(|p| p.into_inner());
        *state = state.wrapping_mul(214013).wrapping_add(2531011);
        (*state >> 16) & 0x7fff
    }

    /// A record, from every plugin that defines it, or the patch's own.
    pub fn find(&self, tag: &str, rid: &str, plugins: Option<&[String]>) -> Option<Found> {
        self.session.find_in(tag, rid, plugins, Some(&self.queue))
    }

    /// A record as it stands, read alone ([`Session::find_last`]): for what only reads it.
    pub fn find_last(&self, tag: &str, rid: &str) -> Option<Found> {
        self.session.find_last(tag, rid, Some(&self.queue))
    }

    /// What the record dialog shows: `{tag, type, id, winner, plugins, whole, new,
    /// fields}`, each field `{path, value, editable, kind, options}` with `count` for a
    /// list and `queued` and `source` (a plugin, or "typed") when the patch changes it; and
    /// `lossy` when a version was read past a subrecord its type does not know.
    pub fn view(&self, found: &Found) -> Value {
        let choices = self.queue.fields().get(&(found.record_type.clone(), found.key.clone()));
        let by_plugin: Vec<(&str, Vec<(String, Value)>)> = found.versions.iter().map(|(p, r)| (p.as_str(), flatten(r))).collect();
        let mut fields = Vec::new();
        for (path, value) in flatten(found.record()) {
            let kind = field_kind(&found.record_type, &path);
            let mut options: Vec<String> = enum_options(&path).to_vec();
            if let Some(name) = kind.and_then(flags_name) {
                options = flag_options(name).to_vec();
            }
            let editable = !IDENTITY.contains(&path.as_str()) && !READ_ONLY.contains(&path.as_str()) && !path.starts_with("references");
            let mut item = json!({
                "path": path,
                "value": value,
                "editable": editable,
                "kind": kind.map(str::to_string).unwrap_or_else(|| pyval::type_name(&value).to_string()),
                "options": options,
            });
            if let Value::Array(a) = &value {
                item["count"] = json!(a.len());
            }
            match choices.and_then(|cs| cs.iter().find(|c| c.path() == path)) {
                Some(Choice::Value { value, .. }) => {
                    item["queued"] = value.clone();
                    item["source"] = json!("typed");
                }
                Some(Choice::Plugin { plugin, .. }) => {
                    let v = by_plugin.iter().find(|(p, _)| p == plugin).and_then(|(_, f)| f.iter().find(|(k, _)| *k == path)).map(|(_, v)| v.clone());
                    item["queued"] = v.unwrap_or(Value::Null);
                    item["source"] = json!(plugin);
                }
                None => {}
            }
            fields.push(item);
        }
        let whole = self.queue.selections().iter().find(|s| s.record_type == found.record_type && s.key == found.key).map(|s| s.plugin.clone());
        let lossy: Vec<Value> =
            found.versions.iter().filter_map(|(p, r)| crate::plugin::lossy(r).map(|why| json!([p, why]))).collect();
        // The versions that keep subrecords their type does not know: `[plugin, tags]`.
        let kept: Vec<Value> = found
            .versions
            .iter()
            .filter_map(|(p, r)| {
                let tags: Vec<&str> = r.get(crate::plugin::UNKNOWN)?.as_array()?.iter().filter_map(|k| k["tag"].as_str()).collect();
                Some(json!([p, tags.join(", ")]))
            })
            .collect();
        let mut view = json!({
            "tag": found.tag,
            "type": found.record_type,
            "id": found.key,
            "winner": found.winner(),
            "plugins": found.versions.iter().map(|(p, _)| p.clone()).collect::<Vec<_>>(),
            "whole": whole,
            "new": found.new,
            "fields": fields,
        });
        // The versions read past a subrecord their type does not know (lenient reading), as
        // `[plugin, why]`, only when there are any. A patch carrying one is refused (`records_bytes`).
        if !lossy.is_empty() {
            view["lossy"] = Value::Array(lossy);
        }
        if !kept.is_empty() {
            view["kept"] = Value::Array(kept);
        }
        view
    }

    /// Queues a typed value for one field (and saves the journal). A value equal to what
    /// the load order has drops the change instead.
    pub fn set_field(&mut self, found: &Found, path: &str, raw: &Value) -> Result<(), EditError> {
        if IDENTITY.contains(&path) || READ_ONLY.contains(&path) || path.starts_with("references") {
            return err(format!("{path} cannot be changed here"));
        }
        let mut raw = raw.clone();
        if SCRIPT_TEXT.contains(&(found.record_type.as_str(), path))
            && let Value::String(s) = &raw
        {
            raw = Value::String(crlf(s));
        }
        let Some(current) = value_at(found.record(), path) else {
            return err(format!("{} has no field {path}", found.key));
        };
        let value = coerce(current, &raw, field_kind(&found.record_type, path))?;
        // A response holds six conditions (the Construction Set saves six slots and no more).
        if found.record_type == "DialogueInfo" && path == "filters" && value.as_array().is_some_and(|f| f.len() > MAX_FILTERS) {
            return err(format!("a response has {MAX_FILTERS} conditions at most"));
        }
        if found.new {
            // The patch's own record: the change is the record.
            let Some(made) = self.queue.new_record(&found.record_type, &found.key).cloned() else {
                return err(format!("{} is no longer in the patch", found.key));
            };
            let mut record = made.record.clone();
            set_at(&mut record, path, value)?;
            self.queue.add_new_record(NewRecord { record, ..made });
            self.save_journal();
            return Ok(());
        }
        if pyval::eq(&value, current) {
            self.queue.remove_field(&found.record_type, &found.key, path);
        } else {
            self.queue.add_field(&found.record_type, &found.key, Choice::Value { path: path.to_string(), value });
            self.queue.set_base(&found.record_type, &found.key, found.winner());
        }
        self.save_journal();
        Ok(())
    }

    /// Changes made inside are one change: one journal save, one undo step. All or
    /// nothing: when a step fails, the outermost batch puts the queue back as it was.
    pub fn batch<T>(&mut self, f: impl FnOnce(&mut Editor) -> Result<T, EditError>) -> Result<T, EditError> {
        let outer = self.batching;
        let before = (!outer).then(|| self.queue.snapshot());
        self.batching = true;
        let out = f(self);
        self.batching = outer;
        match &out {
            Err(_) => {
                if let Some(b) = before {
                    self.queue.restore_snapshot(&b);
                }
            }
            Ok(_) if !outer => self.save_journal(),
            Ok(_) => {}
        }
        out
    }

    /// One field set to one value on many records: one change, one undo step.
    /// `{changed, failed: [{id, error}]}` - a record that refuses is left as it was.
    pub fn set_many(&mut self, founds: &[Found], path: &str, raw: &Value) -> Value {
        let (mut changed, mut failed) = (0, Vec::new());
        let _ = self.batch(|ed| {
            for f in founds {
                match ed.set_field(f, path, raw) {
                    Ok(()) => changed += 1,
                    Err(e) => failed.push(json!({"id": f.key, "error": e.0})),
                }
            }
            Ok(())
        });
        json!({"changed": changed, "failed": failed})
    }

    /// One number changed by an amount on many records (Static 2026-11-24: bulk edits "+10",
    /// "x1.25", "-20%"): each record's own value - what the patch would write now, the queued one
    /// over the plugin's - added to (`op` "add") or multiplied by (`op` "mul") `by`, all in one
    /// undo step. A whole number stays whole (rounded half away from zero). A record without the
    /// field, or with something other than a number there, is left as it was and named.
    pub fn change_many(&mut self, founds: &[Found], path: &str, op: &str, by: f64) -> Value {
        let mut failed = Vec::new();
        let mut plan: Vec<(&Found, Value)> = Vec::new();
        for f in founds {
            let view = self.view(f);
            let cur = view["fields"].as_array().and_then(|a| a.iter().find(|x| x["path"] == path)).map(|x| {
                if x.get("queued").is_some_and(|q| !q.is_null()) { x["queued"].clone() } else { x["value"].clone() }
            });
            let Some(cur) = cur else {
                failed.push(json!({"id": f.key, "error": format!("{} has no field {path}", f.key)}));
                continue;
            };
            let Some(n) = cur.as_f64() else {
                failed.push(json!({"id": f.key, "error": format!("{path} is not a number on {}", f.key)}));
                continue;
            };
            let r = match op {
                "add" => n + by,
                "mul" => n * by,
                _ => {
                    failed.push(json!({"id": f.key, "error": format!("no such change: {op}")}));
                    continue;
                }
            };
            let whole = cur.is_i64() || cur.is_u64();
            plan.push((f, if whole { json!(r.round() as i64) } else { json!(r) }));
        }
        let mut changed = 0;
        let _ = self.batch(|ed| {
            for (f, v) in &plan {
                match ed.set_field(f, path, v) {
                    Ok(()) => changed += 1,
                    Err(e) => failed.push(json!({"id": f.key, "error": e.0})),
                }
            }
            Ok(())
        });
        json!({"changed": changed, "failed": failed})
    }

    /// Drops the queued change to one field, or to the whole record.
    pub fn revert(&mut self, found: &Found, path: Option<&str>) -> Result<(), EditError> {
        if found.new {
            if path.is_some() {
                return err("a record the patch makes has nothing to go back to: set the value, or remove the record");
            }
            self.queue.remove_new_record(&found.record_type, &found.key);
        } else {
            match path {
                None => self.queue.remove_record(&found.record_type, &found.key),
                Some(p) => self.queue.remove_field(&found.record_type, &found.key, p),
            }
        }
        self.save_journal();
        Ok(())
    }

    /// An id for a record the patch makes, checked: not empty, not too long, and not one
    /// the load order (or the patch) has - for an object, as any object type.
    fn new_id(&self, tag: &str, record_type: &str, new_id: &str) -> Result<String, EditError> {
        let rid = new_id.trim();
        if rid.is_empty() {
            return err("the record needs an id");
        }
        if rid.len() > MAX_ID {
            return err(format!("an id is at most {MAX_ID} bytes"));
        }
        if self.find(tag, rid, None).is_some() {
            return err(format!("{rid} is already a {record_type} id in this load order"));
        }
        let t: [u8; 4] = tag.as_bytes().try_into().unwrap_or([0; 4]);
        if ordercore::records::is_object_type(&t) {
            // Objects share one id space: the Construction Set refuses two types with one
            // id, and Morrowind.exe will not load them.
            for other in ordercore::records::OBJECT_TYPES.iter().filter(|o| ***o != t) {
                let other = std::str::from_utf8(*other).expect("a tag");
                if let Some(clash) = self.find(other, rid, None) {
                    return err(format!(
                        "{rid} is already a {} id in this load order: two object types with one id break the game",
                        clash.record_type
                    ));
                }
            }
        }
        Ok(rid.to_string())
    }

    /// Makes a blank record of a type under a new id, in the patch (and journals it):
    /// every field at the type's default, a script a bare `begin`/`end`, an NPC or a creature
    /// with what the Construction Set's dialog gives one (`new_npc_defaults`, `cs_new_wander`).
    pub fn insert(&mut self, tag: &str, new_id: &str) -> Result<Found, EditError> {
        let mut t = tag.to_uppercase();
        while t.len() < 4 {
            t.push('_');
        }
        let (Some(record_type), Some(mut record)) = (type_of(&t), type_of(&t).and_then(crate::blank::blank)) else {
            return err(format!("no record type has the tag {t}"));
        };
        if uncopyable(record_type) {
            return err(format!("a {record_type} record cannot be made this way"));
        }
        let rid = self.new_id(&t, record_type, new_id)?;
        record["id"] = json!(rid);
        if record_type == "StartScript" {
            record["script"] = json!(rid);
        }
        if record_type == "Script" {
            record["text"] = json!(format!("begin {rid}\n\nend\n"));
        }
        if record_type == "Npc" {
            self.new_npc_defaults(&mut record);
        }
        if record_type == "Creature" {
            record["ai_packages"] = json!([cs_new_wander()]);
        }
        self.queue.add_new_record(NewRecord { record_type: record_type.to_string(), key: rid.clone(), record: record.clone(), source: String::new(), topic: String::new() });
        self.save_journal();
        Ok(Found { tag: t, record_type: record_type.to_string(), key: rid, versions: vec![(PATCH.into(), record)], new: true })
    }

    /// What the Construction Set's NPC dialog gives a new NPC (`cs-ghidra/archive/r68_cs_editor.md`,
    /// the dialog's init): not persistent, Auto Calculate on (so `data` has no `stats` and the
    /// NPDT is the 12-byte one), level 1, disposition 50, reputation, rank and gold 0, no
    /// faction, Hello, Fight and Flee 30, Alarm 0, and one Wander package (`cs_new_wander`).
    /// Race and class are the first of their lists; head and hair are a random one each of the
    /// race's skin parts for the sex (`random_head_part`).
    fn new_npc_defaults(&self, record: &mut Value) {
        record["npc_flags"] = json!("AUTO_CALCULATE");
        record["data"]["level"] = json!(1);
        record["data"]["disposition"] = json!(50);
        for (field, value) in [("hello", 30), ("fight", 30), ("flee", 30), ("alarm", 0)] {
            record["ai_data"][field] = json!(value);
        }
        record["ai_packages"] = json!([cs_new_wander()]);
        // TODO(guess): "first in their lists" is taken as first by id, case-insensitive, as a
        // sorted combo shows them; read how the NPC dialog fills its race and class combos and
        // which index it selects (TODO.md, "New NPCs").
        record["race"] = json!(self.first_id("RACE"));
        record["class"] = json!(self.first_id("CLAS"));
        let race = pyval::str_of(&record["race"]);
        let female = pyval::str_of(&record["npc_flags"]).to_uppercase().contains("FEMALE");
        record["head"] = json!(self.random_head_part(&race, female, "Head"));
        record["hair"] = json!(self.random_head_part(&race, female, "Hair"));
    }

    /// The NPC dialog's head or hair for a new NPC (0x530e43-0x530e88 head, 0x530eab-0x530ef0
    /// hair; `cs-ghidra/archive/r74_todo_guesses.md` §9 item 2, over r68's "playable"): a random
    /// body part, of type Skin, of that part (`Head` or `Hair`), the race and the sex, that is
    /// not a vampire's; no Playable test. Empty when no part fits (or there is no race).
    fn random_head_part(&self, race: &str, female: bool, part: &str) -> String {
        if race.is_empty() {
            return String::new();
        }
        let mut keys = self.session.plugin_ids("BODY");
        keys.extend(self.queue.new_records().filter(|n| n.record_type == "Bodypart").map(|n| n.key.to_lowercase()));
        let mut keys: Vec<String> = keys.into_iter().collect();
        // TODO(guess): the parts are taken in id order and drawn as `rand() % count`; read in
        // what order the dialog lists the race's parts and how it turns `rand` into one
        // (TODO.md, "New NPCs").
        keys.sort();
        let fits: Vec<String> = keys
            .iter()
            .filter_map(|k| self.find_last("BODY", k))
            .filter(|f| {
                let r = f.record();
                let data = &r["data"];
                pyval::str_of(&data["bodypart_type"]) == "Skin"
                    && pyval::str_of(&data["part"]) == part
                    && pyval::str_of(&r["race"]).trim().eq_ignore_ascii_case(race.trim())
                    && pyval::str_of(&data["flags"]).to_uppercase().contains("FEMALE") == female
                    && !data.get("vampire").is_some_and(crate::session::truthy)
            })
            .map(|f| f.record().get("id").map(pyval::str_of).unwrap_or_else(|| f.key.clone()))
            .collect();
        if fits.is_empty() {
            return String::new();
        }
        fits[self.rand() as usize % fits.len()].clone()
    }

    /// The first id of a tag over the load order and the patch, by id with case ignored
    /// (as the record has it spelled); empty when there is none.
    fn first_id(&self, tag: &str) -> String {
        let mut keys = self.session.plugin_ids(tag);
        let record_type = type_of(tag).unwrap_or_default();
        keys.extend(self.queue.new_records().filter(|n| n.record_type == record_type).map(|n| n.key.to_lowercase()));
        let mut keys: Vec<String> = keys.into_iter().collect();
        keys.sort();
        keys.iter()
            .find_map(|k| self.find(tag, k, None))
            .map(|f| f.record().get("id").map(pyval::str_of).unwrap_or_else(|| f.key.clone()))
            .unwrap_or_default()
    }

    /// Makes a copy of a record under a new id, in the patch (and saves the journal): the
    /// Construction Set's way of making a record. What the copy names stays the
    /// original's, so the plugin it came from becomes a master.
    pub fn duplicate(&mut self, found: &Found, new_id: &str) -> Result<Found, EditError> {
        if uncopyable(&found.record_type) {
            return err(format!("a {} record cannot be copied under a new id", found.record_type));
        }
        let rid = self.new_id(&found.tag, &found.record_type, new_id)?;
        let mut record = found.record().clone();
        record["id"] = json!(rid);
        if found.record_type == "StartScript" {
            record["script"] = json!(rid);
        }
        if found.record_type == "Script" {
            // The text names the script: its `begin` line takes the new id.
            let text = record.get("text").map(pyval::str_of).filter(|s| s != "None").unwrap_or_default();
            let re = regex::Regex::new(r#"(?im)^(\s*begin\s+)("[^"]*"|\S+)"#).expect("a pattern");
            let renamed = re.replacen(&text, 1, |c: &regex::Captures| format!("{}{rid}", &c[1])).into_owned();
            record["text"] = json!(renamed);
        }
        let flags = record.get("flags").map(pyval::str_of).filter(|s| !s.is_empty() && s != "None").unwrap_or_default();
        if flags.contains("DELETED") {
            let kept: Vec<&str> = flags.split(" | ").filter(|f| f.trim() != "DELETED").collect();
            record["flags"] = json!(kept.join(" | "));
        }
        let source = if found.new { String::new() } else { found.winner().to_string() };
        self.queue.add_new_record(NewRecord { record_type: found.record_type.clone(), key: rid.clone(), record: record.clone(), source, topic: String::new() });
        self.save_journal();
        Ok(Found { tag: found.tag.clone(), record_type: found.record_type.clone(), key: rid, versions: vec![(PATCH.into(), record)], new: true })
    }

    /// Brings back a record a plugin of the load order deletes (the patch written earlier,
    /// say, which holds the Construction Set's stub of it: `NAME` and `DELE`, no body): the
    /// whole record is taken from the last plugin before the deletion that has it, which is
    /// where its body is. `find` does not answer for a deleted record, so this is how one is
    /// reached after a reload. An error when the record is not deleted.
    pub fn undelete(&mut self, tag: &str, rid: &str) -> Result<Found, EditError> {
        if self.find(tag, rid, None).is_some() {
            return err(format!("{rid} is not deleted"));
        }
        let Some(found) = self.session.find_deleted(tag, rid) else {
            return err(format!("{rid} is not deleted by a plugin, or no plugin before the deletion has it"));
        };
        self.queue.add_whole(Selection { plugin: found.winner().to_string(), record_type: found.record_type.clone(), key: found.key.clone() });
        self.save_journal();
        Ok(found)
    }

    /// Whether the patch queues changes to the record `tag`/`rid` that no plugin of the load
    /// order has (`missing` in [`Editor::pending`]).
    pub fn queued_without_record(&self, tag: &str, rid: &str) -> bool {
        self.orphan_key(tag, rid).is_some()
    }

    /// The queue's own `(type, key)` for changes to `tag`/`rid` when no plugin has that
    /// record now.
    fn orphan_key(&self, tag: &str, rid: &str) -> Option<(String, String)> {
        let t = type_of(tag)?;
        let k = rid.trim().to_lowercase();
        let queued = self
            .queue
            .fields()
            .iter()
            .map(|((rt, key), _)| (rt.clone(), key.clone()))
            .chain(self.queue.selections().iter().map(|s| (s.record_type.clone(), s.key.clone())))
            .find(|(rt, key)| rt == t && key.to_lowercase() == k)?;
        self.find(tag, rid, None).is_none().then_some(queued)
    }

    /// Takes out of the patch what it queues for a record no plugin has now (it cannot be
    /// written, and cannot be opened to revert it the usual way). `false`: nothing like that.
    pub fn drop_orphan(&mut self, tag: &str, rid: &str) -> bool {
        let Some((t, k)) = self.orphan_key(tag, rid) else { return false };
        self.queue.remove_record(&t, &k);
        self.save_journal();
        true
    }

    /// Everything the patch would carry: one `{tag, type, id, whole, changes}` per record;
    /// a changed placed object is `Reference` with `ref`, a new one `NewReference` with
    /// `new`, a record the patch makes has `made`.
    pub fn pending(&self) -> Vec<Value> {
        let tag = |t: &str| tag_of(t).unwrap_or("").to_string();
        let mut out: Vec<Value> = self
            .queue
            .selections()
            .iter()
            .map(|s| json!({"tag": tag(&s.record_type), "type": s.record_type, "id": s.key, "whole": s.plugin, "changes": []}))
            .collect();
        for ((t, k), choices) in self.queue.fields().iter() {
            let changes: Vec<Value> = choices
                .iter()
                .map(|c| match c {
                    Choice::Value { path, value } => json!({"path": path, "value": value}),
                    Choice::Plugin { path, plugin } => json!({"path": path, "plugin": plugin}),
                })
                .collect();
            let mut row = json!({"tag": tag(t), "type": t, "id": k, "whole": null, "changes": changes});
            // Changes to a record no plugin has now (its plugin left the load order, or was
            // written again without it): the patch cannot write them.
            // From what has been read only: this list is asked for again and again, and must
            // not read every plugin (a CELL change would read all 600 of them each time).
            if self.session.has_read(&tag(t), k) == Some(false) {
                row["missing"] = json!(true);
            }
            out.push(row);
        }
        for e in self.queue.ref_edits() {
            out.push(json!({
                "tag": "", "type": "Reference", "id": format!("{}:{} in {}", e.origin, e.refr_index, e.cell),
                "ref": {"cell": e.cell, "origin": e.origin, "refr": e.refr_index, "plugins": e.plugins},
                "whole": null,
                "changes": e.changes.iter().map(|(k, v)| json!({"path": k, "value": v})).collect::<Vec<_>>(),
            }));
        }
        for m in self.queue.new_records() {
            let get = |f: &str| m.record.get(f).cloned().unwrap_or(json!(""));
            out.push(json!({
                "tag": tag(&m.record_type), "type": m.record_type, "id": m.key, "whole": null,
                "made": {"source": m.source, "name": get("name"), "mesh": get("mesh")},
                "changes": [],
            }));
        }
        for n in self.queue.new_refs() {
            let id = n.fields.get(&"id".to_string()).cloned().unwrap_or(json!(""));
            out.push(json!({
                "tag": "", "type": "NewReference", "id": format!("{} (new) in {}", pyval::str_of(&id), n.cell),
                "new": {"cell": n.cell, "uid": n.uid, "id": id, "tag": n.tag, "plugins": n.plugins},
                "whole": null,
                "changes": n.fields.iter().map(|(k, v)| json!({"path": k, "value": v})).collect::<Vec<_>>(),
            }));
        }
        out
    }

    /// After every change: the pool before it as an undo step, and the journal saved
    /// (inside a batch, once, when it ends).
    pub fn save_journal(&mut self) {
        if self.batching {
            return;
        }
        self.history.record(&self.queue);
        self.write_journal();
    }

    fn write_journal(&self) {
        if let Some(j) = &self.journal
            && let Err(e) = self.queue.save(j)
        {
            eprintln!("patch journal: cannot write {}: {e}", j.display());
        }
    }

    /// How many steps there are to undo and to redo: `{undo, redo}`.
    pub fn can_undo(&self) -> Value {
        let (u, r) = self.history.counts();
        json!({"undo": u, "redo": r})
    }

    /// Puts the pool back as it was before the last change: `{done, what, undo, redo}`,
    /// `what` the records and references it touched.
    pub fn undo(&mut self) -> Value {
        self.step(false)
    }

    /// Makes again what [`Editor::undo`] took back.
    pub fn redo(&mut self) -> Value {
        self.step(true)
    }

    fn step(&mut self, redo: bool) -> Value {
        let (u, r) = self.history.counts();
        if (if redo { r } else { u }) == 0 {
            return json!({"done": false, "what": [], "undo": u, "redo": r});
        }
        let before = self.pending();
        self.history.step(&mut self.queue, redo);
        self.write_journal();
        let after = self.pending();
        let (u, r) = self.history.counts();
        // In the Python's order (`{"done", "what", **can_undo()}`).
        json!({"done": true, "what": pending_diff(&before, &after), "undo": u, "redo": r})
    }
}

/// The Wander package the Construction Set gives a new NPC or creature (one constructor for
/// both, `cs-ghidra/archive/r68_cs_editor.md`): distance 512, duration 5, time of day 0, idles
/// 60, 20 and 10, the rest 0. The CS leaves the reset byte unset; it is 0 here (TODO.md).
fn cs_new_wander() -> Value {
    json!({"type": "Wander", "distance": 512, "duration": 5, "game_hour": 0, "idle2": 60, "idle3": 20, "idle4": 10,
        "idle5": 0, "idle6": 0, "idle7": 0, "idle8": 0, "idle9": 0, "reset": 0})
}

/// What differs between two pending lists, in words: the names of the records and
/// references whose entry changed, came or went, sorted.
pub fn pending_diff(before: &[Value], after: &[Value]) -> Vec<String> {
    fn name(p: &Value) -> String {
        let s = |v: &Value| pyval::str_of(v);
        if let Some(r) = p.get("ref").filter(|r| !r.is_null()) {
            let g = |k: &str| r.get(k).map(s).unwrap_or_default();
            return format!("{} ({}:{})", p.get("id").map(s).unwrap_or_default(), g("origin"), g("refr"));
        }
        if let Some(n) = p.get("new").filter(|n| !n.is_null()) {
            let id = n.get("id").or_else(|| p.get("id")).map(s).unwrap_or_default();
            return format!("new {id}");
        }
        let tag = p.get("tag").map(s).filter(|t| !t.is_empty()).or_else(|| p.get("type").map(s)).unwrap_or_default();
        format!("{tag} {}", p.get("id").map(s).unwrap_or_default())
    }
    let keyed = |items: &[Value]| -> std::collections::BTreeMap<String, Value> { items.iter().map(|p| (name(p), p.clone())).collect() };
    let (a, b) = (keyed(before), keyed(after));
    let mut names: Vec<String> = a.keys().chain(b.keys()).filter(|k| a.get(*k) != b.get(*k)).cloned().collect();
    names.sort();
    names.dedup();
    names
}
