//! The Editor (Phase 5): records found and read, edits queued and taken back, and the queue as
//! it stands, through the program's own Editor (`editcore::links`, the links its Editor page
//! asks) on the setup's load order. No MCP types in here.
//!
//! The queue lives in the Editor's journal, `wraithguard_patch_journal.json`, which the program
//! keeps beside itself and this server opens too (`--journal`; `--no-journal` keeps it in
//! memory): an edit queued here shows in the program's Editor, and one queued there is read here.
//! Queuing changes no plugin; `build_patch` (`tasks.rs`) writes the queue as a patch, after its
//! dry run and the user's yes.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use editcore::links::Links;
use schemars::JsonSchema;
use serde::Serialize;
use serde_json::{Value, json};

use crate::engine::{self, Config, Loaded, Paged, page};
use crate::preview;

/// The journal's name, as the program keeps it beside itself (`editor_setup`).
pub(crate) const JOURNAL_FILE: &str = "wraithguard_patch_journal.json";

/// The Use Report's index and the Editor's record cache, beside the journal (`editor_open`).
pub(crate) const USE_INDEX_FILE: &str = "wraithguard_use_index.sqlite3";
const RECORD_CACHE_FILE: &str = "wraithguard_record_cache.sqlite3";

/// The most values of one field's `options` an answer lists.
const OPTIONS_CAP: usize = 64;
/// The most changes of one record an answer lists.
const CHANGES_CAP: usize = 100;

struct Open {
    setup: String,
    journal: Option<PathBuf>,
    loaded: Arc<Loaded>,
    /// The plugin being edited (the queue's `active`; empty: none), read last.
    active: String,
    links: Arc<Links>,
}

/// The plugin the queue is for (`editActive`; empty: a new patch), as `links` asks it.
fn active_of(links: &Links) -> String {
    links.call("editActive", "{}").ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["active"].as_str().map(str::to_string)).unwrap_or_default()
}

/// The load order with `active` read last (the program's `withActiveLast`, the Construction Set's
/// active file): a record is then edited as that plugin has it, whatever loads after it in the
/// game. Unchanged when `active` is empty or not one of them.
fn with_active_last(mut plugins: Vec<(String, PathBuf)>, active: &str) -> Vec<(String, PathBuf)> {
    if let Some(at) = plugins.iter().position(|(n, _)| !active.is_empty() && n.eq_ignore_ascii_case(active)) {
        let mine = plugins.remove(at);
        plugins.push(mine);
    }
    plugins
}

static EDITOR: Mutex<Option<Open>> = Mutex::new(None);

/// The Editor on the setup's load order as it is now (the snapshot `engine::load` shares), opened
/// again when the load order changes. Its folders are the setup's data folders, the highest
/// priority first: where the program's Build patch suggests the patch goes.
pub(crate) fn links(config: &Config) -> Result<Arc<Links>, String> {
    let loaded = engine::load(config)?;
    let mut slot = EDITOR.lock().map_err(|_| "the Editor is poisoned")?;
    // The plugin being edited, as the journal has it now (the program may have chosen another).
    let mut active = String::new();
    if let Some(o) = slot.as_ref().filter(|o| o.setup == config.setup && o.journal == config.journal) {
        active = active_of(&o.links);
        if Arc::ptr_eq(&o.loaded, &loaded) && active.eq_ignore_ascii_case(&o.active) {
            return Ok(o.links.clone());
        }
    } else if let Some(j) = config.journal.as_deref() {
        let mut q = editcore::queue::PatchQueue::new();
        q.restore(j);
        active = q.active;
    }
    // The plugins' text in the install's code page (`encoding=`; none: Windows-1252).
    editcore::plugin::set_code_page(loaded.cfg.encoding.as_deref().unwrap_or(""));
    let plugins: Vec<(String, PathBuf)> = loaded.cfg.plugins().into_iter().filter_map(|n| loaded.index.find(&n).map(|p| (n, p.to_path_buf()))).collect();
    let plugins = with_active_last(plugins, &active);
    let folders: Vec<String> = loaded.cfg.data.iter().rev().filter(|d| d.is_dir()).map(|d| d.to_string_lossy().into_owned()).collect();
    let mut links = Links::open(plugins, config.journal.clone()).with_setup(folders, None, None);
    // As the program opens its Editor: the Use Report's index and the records read kept beside
    // the journal, so the program and the server share them too.
    if let Some(dir) = config.journal.as_deref().and_then(std::path::Path::parent) {
        links = links.with_use_index(dir.join(USE_INDEX_FILE)).with_record_cache(dir.join(RECORD_CACHE_FILE));
    }
    // The journal keeps the plugin only while the queue holds something (an empty queue removes
    // the file), and without one the queue is this server's memory: the choice is kept here, as
    // the program's page keeps its own, and given to the Editor opened again. A queue the journal
    // holds for another plugin wins (`editActive` only says it differs).
    if !active.is_empty() && active_of(&links).is_empty() {
        let _ = links.call("editActive", &json!({"name": active}).to_string());
        active = active_of(&links);
    }
    let links = Arc::new(links);
    *slot = Some(Open { setup: config.setup.clone(), journal: config.journal.clone(), loaded, active, links: links.clone() });
    Ok(links)
}

/// One link's answer, as JSON (a bare word comes back as a string).
pub(crate) fn call(config: &Config, name: &str, body: &Value) -> Result<Value, String> {
    let text = links(config)?.call(name, &body.to_string())?;
    Ok(serde_json::from_str(&text).unwrap_or(Value::String(text)))
}

/// One record `editSetMany` refused, as `id: why` (it answers `{id, error}`).
fn failure(v: &Value) -> String {
    match (v["id"].as_str(), v["error"].as_str()) {
        (Some(id), Some(e)) => format!("{id}: {e}"),
        _ => text(v),
    }
}

fn text(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

/// A four-letter tag as the Editor takes it (`NPC_`), or the refusal.
fn tag(t: &str) -> Result<String, String> {
    let t = t.trim().to_uppercase();
    if t.len() == 4 && t.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        Ok(t)
    } else {
        Err(format!("record type {t:?}: a four-letter tag (NPC_, MISC, LEVI)"))
    }
}

/// The record's tag: the one given, or the one type whose record has that id (the Editor's search
/// across every type, whole words, on the `id` field); several types: which, asked back.
fn tag_of(config: &Config, id: &str, given: Option<&str>) -> Result<String, String> {
    if let Some(t) = given.map(str::trim).filter(|t| !t.is_empty()) {
        return tag(t);
    }
    let id = id.trim();
    let v = call(config, "editSearchAll", &json!({"text": id, "whole": true}))?;
    let mut tags: Vec<String> = v["hits"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|h| h["path"] == "id" && text(&h["id"]).eq_ignore_ascii_case(id))
        .map(|h| text(&h["tag"]))
        .collect();
    tags.sort();
    tags.dedup();
    match tags.as_slice() {
        [one] => Ok(one.clone()),
        [] => Err(format!("{id} is not a record any plugin of this load order defines")),
        many => Err(format!("{id} is a record of more than one type ({}): name its tag", many.join(", "))),
    }
}

// ------------------------------------------------------------------ find_records

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Hit {
    /// The record's type, four letters.
    pub tag: String,
    pub id: String,
    /// What matched: the field and its value.
    pub matched: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Found {
    /// Whether the Editor stopped listing at its own limit.
    pub capped: bool,
    pub page: Paged<Hit>,
}

/// Records whose id or fields hold `query`: of one type (`tag`, the Object Window's search) or of
/// every type (the Editor's search across the load order; `whole`: whole words only).
pub fn find_records(config: &Config, query: &str, record_tag: Option<&str>, whole: bool, offset: Option<usize>, limit: Option<usize>) -> Result<Found, String> {
    if query.trim().is_empty() {
        return Err("query is empty".into());
    }
    let (hits, capped) = match record_tag.map(str::trim).filter(|t| !t.is_empty()) {
        Some(t) => {
            let t = tag(t)?;
            let v = call(config, "editSearch", &json!({"tag": t, "query": query}))?;
            let hits = v["hits"].as_object().into_iter().flatten().map(|(id, m)| Hit { tag: t.clone(), id: id.clone(), matched: text(m) }).collect();
            (hits, v["capped"].as_bool().unwrap_or(false))
        }
        None => {
            let v = call(config, "editSearchAll", &json!({"text": query, "whole": whole}))?;
            let hits = v["hits"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|h| Hit { tag: text(&h["tag"]), id: text(&h["id"]), matched: format!("{}: {}", text(&h["path"]), text(&h["value"])) })
                .collect();
            (hits, v["capped"].as_bool().unwrap_or(false))
        }
    };
    let hits: Vec<Hit> = hits;
    Ok(Found { capped, page: page(&hits, offset, limit) })
}

// ------------------------------------------------------------------ record_view

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Field {
    /// The field's path, as queue_edit takes it (`name`, `data.level`, `ai_data.services`).
    pub path: String,
    /// Its value in the winning plugin.
    pub value: Value,
    /// The value the queue gives it, when the queue changes it (a typed value, or a plugin's).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub queued: Option<Value>,
    /// Where the queued value comes from: `typed`, or the plugin it is taken from.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    pub editable: bool,
    /// Its kind: `str`, `int:MIN:MAX`, `float`, `flags:NAME`, `enum:NAME`, `list` ...
    pub kind: String,
    /// The values a flags or choice field takes (cut at 64).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<String>,
    /// A list's length.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<u64>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct RecordView {
    pub tag: String,
    pub record_type: String,
    pub id: String,
    /// The plugin whose version wins.
    pub winner: String,
    /// Every plugin that has the record, in load order.
    pub plugins: Vec<String>,
    /// Whether the queue makes it (new or a copy) rather than changing a plugin's.
    pub new: bool,
    /// Whether a plugin of the load order deletes it.
    pub deleted: bool,
    pub fields: Paged<Field>,
}

/// One record as the Editor shows it: each field, its value (with any queued change) and kind.
pub fn record_view(config: &Config, id: &str, record_tag: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<RecordView, String> {
    let t = tag_of(config, id, record_tag)?;
    let v = call(config, "editRecord", &json!({"tag": t, "id": id.trim()}))?;
    let fields: Vec<Field> = v["fields"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|f| Field {
            path: text(&f["path"]),
            value: f["value"].clone(),
            queued: f.get("queued").cloned(),
            source: f.get("source").and_then(Value::as_str).map(str::to_string),
            editable: f["editable"].as_bool().unwrap_or(false),
            kind: text(&f["kind"]),
            options: f["options"].as_array().into_iter().flatten().take(OPTIONS_CAP).map(text).collect(),
            count: f["count"].as_u64(),
        })
        .collect();
    Ok(RecordView {
        tag: text(&v["tag"]),
        record_type: text(&v["type"]),
        id: text(&v["id"]),
        winner: text(&v["winner"]),
        plugins: v["plugins"].as_array().into_iter().flatten().map(text).collect(),
        new: v["new"].as_bool().unwrap_or(false),
        deleted: v["deleted"].as_bool().unwrap_or(false),
        fields: page(&fields, offset, limit),
    })
}

// ------------------------------------------------------------------ the queue

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Change {
    pub path: String,
    pub value: Value,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct NewObjectKey {
    pub cell: String,
    pub uid: String,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Pending {
    pub tag: String,
    pub record_type: String,
    pub id: String,
    /// Whether the patch carries the whole record (one it makes, or one changed whole).
    pub whole: bool,
    /// A record the patch makes: `blank`, or the plugin its copy came from.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub made: Option<String>,
    /// A new object the queue places: its cell and uid, which edit_new_object takes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub new_object: Option<NewObjectKey>,
    /// How many fields it changes.
    pub change_count: usize,
    /// The changes (cut at 100).
    pub changes: Vec<Change>,
}

/// The queue's records, in the Editor's order.
pub(crate) fn pending(config: &Config) -> Result<(Vec<Pending>, Value), String> {
    let v = call(config, "editPending", &json!({}))?;
    let list = v
        .as_array()
        .into_iter()
        .flatten()
        .map(|r| {
            let changes: Vec<Change> = r["changes"].as_array().into_iter().flatten().map(|c| Change { path: text(&c["path"]), value: c["value"].clone() }).collect();
            Pending {
                tag: text(&r["tag"]),
                record_type: text(&r["type"]),
                id: text(&r["id"]),
                whole: (!r["whole"].is_null() && r["whole"] != json!(false)) || r["made"].is_object(),
                made: r["made"].is_object().then(|| match text(&r["made"]["source"]) {
                    s if s.is_empty() => "blank".to_string(),
                    s => format!("copy from {s}"),
                }),
                new_object: r["new"].is_object().then(|| NewObjectKey { cell: text(&r["new"]["cell"]), uid: text(&r["new"]["uid"]) }),
                change_count: changes.len(),
                changes: changes.into_iter().take(CHANGES_CAP).collect(),
            }
        })
        .collect();
    Ok((list, v))
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Queue {
    /// Records the queue changes (the patch's records), and of them how many it carries whole.
    pub records: usize,
    pub whole: usize,
    /// Placed objects it changes or adds.
    pub references: usize,
    /// Where it is kept: the journal the program's Editor shares, or this server's memory.
    pub kept_in: String,
    /// Steps the Editor can take back (undo_edit) and make again (undo_edit with redo).
    pub undo_steps: usize,
    pub redo_steps: usize,
    pub page: Paged<Pending>,
}

fn kept_in(config: &Config) -> String {
    config.journal.as_ref().map_or_else(|| "this server's memory (--no-journal)".into(), |j| j.to_string_lossy().into_owned())
}

/// The queue as it stands: what a patch built now would hold.
pub fn pending_edits(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<Queue, String> {
    let (list, _) = pending(config)?;
    let info = call(config, "editBuildInfo", &json!({}))?;
    let s = &info["summary"];
    let n = |k: &str| s[k].as_u64().unwrap_or(0) as usize;
    let (undo_steps, redo_steps) = steps(&call(config, "editRevision", &json!({}))?);
    Ok(Queue { records: n("records"), whole: n("whole"), references: n("refs") + n("new_refs"), kept_in: kept_in(config), undo_steps, redo_steps, page: page(&list, offset, limit) })
}

fn steps(v: &Value) -> (usize, usize) {
    let n = |k: &str| v[k].as_u64().unwrap_or(0) as usize;
    (n("undo"), n("redo"))
}

// ------------------------------------------------------------------ undo_edit

/// The most names of changed records a step's answer lists.
const WHAT_CAP: usize = 100;

#[derive(Debug, Serialize, JsonSchema)]
pub struct Stepped {
    /// False when there was no step to take (nothing to undo, or to redo).
    pub done: bool,
    /// The records and placed objects whose queued change the step took back or made again.
    pub what: Vec<String>,
    /// How many more `what` had, past the ones listed.
    pub what_more: usize,
    /// Steps left to undo, and to redo.
    pub undo_steps: usize,
    pub redo_steps: usize,
    /// Records in the whole queue now.
    pub queued_records: usize,
    pub kept_in: String,
}

/// The Editor's last queue change taken back (`redo`: the last one taken back made again), as its
/// Undo and Redo do. A step is any change to the queue: queue_edit's, revert_edit's, the
/// program's (read from the shared journal). No plugin is written.
pub fn undo_edit(config: &Config, redo: bool) -> Result<Stepped, String> {
    crate::write::may_write(config)?;
    let v = call(config, if redo { "editRedo" } else { "editUndo" }, &json!({}))?;
    let all: Vec<String> = v["what"].as_array().into_iter().flatten().map(text).collect();
    let (undo_steps, redo_steps) = steps(&v);
    let (list, _) = pending(config)?;
    Ok(Stepped {
        done: v["done"].as_bool().unwrap_or(false),
        what_more: all.len().saturating_sub(WHAT_CAP),
        what: all.into_iter().take(WHAT_CAP).collect(),
        undo_steps,
        redo_steps,
        queued_records: list.len(),
        kept_in: kept_in(config),
    })
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Queued {
    /// Records changed by this call.
    pub changed: usize,
    /// Ids no plugin of the load order defines (as that type).
    pub missing: Vec<String>,
    /// Records the Editor would not change, and why.
    pub failed: Vec<String>,
    /// A script's compile result, when its text was set.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compile: Option<Value>,
    /// The queued changes of the records this call named, as they stand now.
    pub now: Vec<Pending>,
    /// Records in the whole queue.
    pub queued_records: usize,
    pub kept_in: String,
}

fn queued(config: &Config, changed: usize, missing: Vec<String>, failed: Vec<String>, compile: Option<Value>, ids: &[String]) -> Result<Queued, String> {
    let (list, _) = pending(config)?;
    let now = list.iter().filter(|p| ids.iter().any(|i| i.eq_ignore_ascii_case(&p.id))).cloned().collect();
    Ok(Queued { changed, missing, failed, compile, now, queued_records: list.len(), kept_in: kept_in(config) })
}

/// One record's queued changes as the journal has them (`Null`: none), to tell whether a call
/// changed anything.
fn queued_of(config: &Config, record_tag: &str, id: &str) -> Result<Value, String> {
    let (_, raw) = pending(config)?;
    Ok(raw
        .as_array()
        .into_iter()
        .flatten()
        .find(|p| p["tag"].as_str() == Some(record_tag) && p["id"].as_str().is_some_and(|i| i.eq_ignore_ascii_case(id)))
        .cloned()
        .unwrap_or(Value::Null))
}

/// How queue_edit changes the field: one value set on every record, or each record's own number
/// changed by an amount.
pub enum Edit {
    Set(Value),
    Add(f64),
    Mul(f64),
}

/// One field of one record (or of several of one type) changed in the queue: nothing is written
/// to a plugin. Refused when the server is read-only (the journal is a file the program shares).
pub fn queue_edit(config: &Config, ids: &[String], record_tag: Option<&str>, path: &str, edit: Edit) -> Result<Queued, String> {
    crate::write::may_write(config)?;
    let ids: Vec<String> = ids.iter().map(|i| i.trim().to_string()).filter(|i| !i.is_empty()).collect();
    if ids.is_empty() {
        return Err("name at least one record id".into());
    }
    if path.trim().is_empty() {
        return Err("name the field (its path, as record_view lists it)".into());
    }
    let t = record_tag.map(str::trim).filter(|t| !t.is_empty()).map(tag).transpose()?;
    match (&edit, ids.as_slice(), &t) {
        (Edit::Set(value), [id], _) => {
            let t = tag_of(config, id, t.as_deref())?;
            let before = queued_of(config, &t, id)?;
            let v = call(config, "editSet", &json!({"tag": t, "id": id, "path": path, "value": value}))?;
            // The value the record already has changes nothing: say so, not "changed 1".
            let changed = usize::from(queued_of(config, &t, id)? != before);
            queued(config, changed, Vec::new(), Vec::new(), v.get("compile").cloned(), &ids)
        }
        (_, _, None) => Err("several records, or a change by an amount: name their type (tag)".into()),
        (_, _, Some(t)) => {
            let mut body = json!({"tag": t, "ids": ids, "path": path});
            match edit {
                Edit::Set(value) => body["value"] = value,
                Edit::Add(by) => (body["op"], body["by"]) = (json!("add"), json!(by)),
                Edit::Mul(by) => (body["op"], body["by"]) = (json!("mul"), json!(by)),
            }
            let v = call(config, "editSetMany", &body)?;
            let missing: Vec<String> = v["missing"].as_array().into_iter().flatten().map(text).collect();
            let failed: Vec<String> = v["failed"].as_array().into_iter().flatten().map(failure).collect();
            let changed = v["changed"].as_u64().unwrap_or(0) as usize;
            // Every record refused (a field none of them has, say): the call failed, and says why,
            // rather than answering "changed 0".
            if changed == 0 && !failed.is_empty() && failed.len() + missing.len() >= ids.len() {
                let mut why = failed;
                why.extend(missing.iter().map(|m| format!("{m}: no record of this type has this id")));
                return Err(format!("nothing was queued: {}", why.join("; ")));
            }
            queued(config, changed, missing, failed, None, &ids)
        }
    }
}

/// One record's queued changes taken back: one field's (`path`), or all of them.
pub fn revert_edit(config: &Config, id: &str, record_tag: Option<&str>, path: Option<&str>) -> Result<Queued, String> {
    crate::write::may_write(config)?;
    let t = tag_of(config, id, record_tag)?;
    let mut body = json!({"tag": t, "id": id.trim()});
    if let Some(p) = path.map(str::trim).filter(|p| !p.is_empty()) {
        body["path"] = json!(p);
    }
    let before = queued_of(config, &t, id.trim())?;
    call(config, "editRevert", &body)?;
    let changed = usize::from(queued_of(config, &t, id.trim())? != before);
    queued(config, changed, Vec::new(), Vec::new(), None, &[id.trim().to_string()])
}

// ------------------------------------------------------------------ new and deleted records

/// The Construction Set's default objects: the Editor does not delete one, the game needs it.
const DEFAULT_OBJECTS: &[&str] = &[
    "doormarker", "travelmarker", "northmarker", "prisonmarker", "templemarker", "divinemarker", "gold_001", "gold_005", "gold_010",
    "gold_025", "gold_100", "misc_soulgem_petty", "misc_soulgem_lesser", "misc_soulgem_common", "misc_soulgem_greater",
    "misc_soulgem_grand", "misc_soulgem_azura", "vfx_defaultcast", "vfx_defaultbolt", "vfx_defaulthit", "vfx_defaultarea", "lootbag",
];

/// A record the patch makes (the Object Window's New, or the record page's Copy): blank, of
/// `record_tag`, or a copy of `copy_of` under the new id. Into the queue only.
pub fn new_record(config: &Config, id: &str, record_tag: Option<&str>, copy_of: Option<&str>) -> Result<Queued, String> {
    crate::write::may_write(config)?;
    let new_id = id.trim();
    let made = match copy_of.map(str::trim).filter(|c| !c.is_empty()) {
        None => {
            let t = record_tag.map(str::trim).filter(|t| !t.is_empty()).ok_or("a blank record needs its tag (or name copy_of)")?;
            call(config, "editInsert", &json!({"tag": tag(t)?, "newId": new_id}))?
        }
        Some(from) => {
            let t = tag_of(config, from, record_tag)?;
            call(config, "editDuplicate", &json!({"tag": t, "id": from, "newId": new_id}))?
        }
    };
    queued(config, 1, Vec::new(), Vec::new(), None, &[text(&made["id"])])
}

/// The record page's Delete record: the record's DELETED flag set in the patch, as the
/// Construction Set deletes one; with `undelete` the flag taken off again, or a record a plugin
/// deletes brought back whole from the plugin before the deletion (the record page's Undelete).
pub fn delete_record(config: &Config, id: &str, record_tag: Option<&str>, undelete: bool) -> Result<Queued, String> {
    crate::write::may_write(config)?;
    let rid = id.trim();
    if !undelete && DEFAULT_OBJECTS.contains(&rid.to_lowercase().as_str()) {
        return Err(format!("{rid} is one of the Construction Set's default objects: the Editor does not delete one, and the game needs it"));
    }
    if !undelete && rid.eq_ignore_ascii_case("player") {
        return Err("deleting the player can crash the game: the program asks first, so do it there".into());
    }
    let t = tag_of(config, rid, record_tag)?;
    let v = call(config, "editRecord", &json!({"tag": t, "id": rid}))?;
    if v["new"] == true {
        return Err(format!("{rid} is a record the patch makes: revert_edit takes it out of the patch"));
    }
    // The flags as the patch has them: the queued value over the winner's.
    let flags = v["fields"].as_array().into_iter().flatten().find(|f| f["path"] == "flags").map(|f| text(f.get("queued").unwrap_or(&f["value"])));
    let parts: Vec<String> = flags.as_deref().unwrap_or("").split('|').map(|f| f.trim().to_string()).filter(|f| !f.is_empty() && f != "None").collect();
    let marked = parts.iter().any(|f| f == "DELETED");
    if undelete {
        if v["deleted"] == true {
            call(config, "editUndelete", &json!({"tag": t, "id": rid}))?;
        } else if marked {
            let kept: Vec<&str> = parts.iter().map(String::as_str).filter(|f| *f != "DELETED").collect();
            call(config, "editSet", &json!({"tag": t, "id": rid, "path": "flags", "value": kept.join(" | ")}))?;
        } else {
            return Err(format!("{rid} is not deleted"));
        }
    } else {
        if v["deleted"] == true {
            return Err(format!("{rid} is deleted already, by {}", text(&v["winner"])));
        }
        if marked {
            return Err(format!("{rid} is marked deleted already"));
        }
        if flags.is_none() {
            return Err(format!("a {} record has no flags: the Editor does not delete one", text(&v["type"])));
        }
        let mut now = parts.clone();
        now.push("DELETED".into());
        call(config, "editSet", &json!({"tag": t, "id": rid, "path": "flags", "value": now.join(" | ")}))?;
    }
    queued(config, 1, Vec::new(), Vec::new(), None, &[rid.to_string()])
}

// ------------------------------------------------------------------ placed objects

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct RefRow {
    /// The plugin that placed it and its number there: with the cell, how reference_view and
    /// queue_reference_edit name it.
    pub origin: String,
    pub refr: i64,
    /// What it places.
    pub id: String,
    /// The plugin whose version stands.
    pub plugin: String,
    /// Where it stands (x, y, z, game units).
    pub position: Vec<f64>,
    /// Every plugin with a version of it, in load order.
    pub versions: Vec<String>,
    /// The standing version deletes it (the game keeps it, hidden).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub deleted: bool,
    /// The exterior cell it was moved to (`[x, y]`), when it is no longer here.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub moved_to: Option<Value>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct CellRefs {
    /// The cell, as the plugins name it.
    pub cell: String,
    /// The plugins with a record for it, in load order.
    pub plugins: Vec<String>,
    /// Placed objects that stand, and those deleted.
    pub standing: usize,
    pub deleted: usize,
    /// Those matching `id` (all, without it).
    pub matching: usize,
    pub page: Paged<RefRow>,
}

/// One cell's placed objects over the load order, as the Editor resolves each one (the last
/// version stands; after a deletion only another deletion takes over): the Cell View's
/// reference list, by origin and number.
pub fn cell_references(config: &Config, cell: &str, id: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<CellRefs, String> {
    let links = links(config)?;
    let session = links.editor.lock().map_err(|_| "the Editor is poisoned")?.session.clone();
    let cells = session.cell_versions(cell.trim(), None);
    let Some((_, last)) = cells.last() else {
        return Err(format!("no plugin of this load order has the cell {}", cell.trim()));
    };
    let name = editcore::key::record_key(last);
    let mut keys: Vec<(String, i64)> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (plugin, rec) in &cells {
        let masters = session.masters_of(plugin);
        for r in rec["references"].as_array().into_iter().flatten() {
            let (Some(refr), mast) = (r["refr_index"].as_i64(), r["mast_index"].as_i64().unwrap_or(-1)) else { continue };
            if let Some(o) = ordercore::refs::origin(plugin, &masters, mast)
                && seen.insert((o.to_lowercase(), refr))
            {
                keys.push((o.to_string(), refr));
            }
        }
    }
    let mut rows: Vec<RefRow> = keys
        .iter()
        .filter_map(|(origin, refr)| {
            let (plugin, r) = session.winning_reference(&cells, origin, *refr)?;
            let versions = cells
                .iter()
                .filter(|(p, rec)| {
                    let masters = session.masters_of(p);
                    rec["references"].as_array().into_iter().flatten().any(|x| {
                        x["refr_index"].as_i64() == Some(*refr)
                            && ordercore::refs::origin(p, &masters, x["mast_index"].as_i64().unwrap_or(-1)).is_some_and(|o| o.eq_ignore_ascii_case(origin))
                    })
                })
                .map(|(p, _)| p.clone())
                .collect();
            Some(RefRow {
                origin: origin.clone(),
                refr: *refr,
                id: text(&r["id"]),
                plugin,
                position: r["translation"].as_array().into_iter().flatten().filter_map(Value::as_f64).collect(),
                versions,
                deleted: r["deleted"].as_bool().unwrap_or(false),
                moved_to: r.get("moved_cell").filter(|m| !m.is_null()).cloned(),
            })
        })
        .collect();
    rows.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()).then(a.origin.to_lowercase().cmp(&b.origin.to_lowercase())).then(a.refr.cmp(&b.refr)));
    let deleted = rows.iter().filter(|r| r.deleted).count();
    let standing = rows.len() - deleted;
    if let Some(want) = id.map(str::trim).filter(|w| !w.is_empty()) {
        let want = want.to_lowercase();
        rows.retain(|r| r.id.to_lowercase().contains(&want));
    }
    Ok(CellRefs { cell: name, plugins: cells.iter().map(|(p, _)| p.clone()).collect(), standing, deleted, matching: rows.len(), page: page(&rows, offset, limit) })
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct RefView {
    pub cell: String,
    pub origin: String,
    pub refr: i64,
    pub id: String,
    /// The plugin whose version stands, and every plugin with one.
    pub winner: String,
    pub plugins: Vec<String>,
    /// Each changeable field: its path, the standing value, the queued one and its kind.
    pub fields: Vec<Field>,
    /// Said when the standing version deletes it: a change in the patch then shows nothing.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<String>,
}

fn ref_view(v: &Value) -> RefView {
    RefView {
        cell: text(&v["cell"]),
        origin: text(&v["origin"]),
        refr: v["refr"].as_i64().unwrap_or(-1),
        id: text(&v["id"]),
        winner: text(&v["winner"]),
        plugins: v["plugins"].as_array().into_iter().flatten().map(text).collect(),
        fields: v["fields"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|f| Field {
                path: text(&f["path"]),
                value: f["value"].clone(),
                queued: f.get("queued").cloned(),
                source: None,
                editable: f["editable"].as_bool().unwrap_or(true),
                kind: text(&f["kind"]),
                options: Vec::new(),
                count: None,
            })
            .collect(),
        warning: v["warning"].as_str().map(str::to_string),
    }
}

fn ref_body(cell: &str, origin: &str, refr: i64) -> Value {
    json!({"cell": cell.trim(), "origin": origin.trim(), "refr": refr})
}

/// One placed object as the Editor's reference dialog shows it (`editRef`).
pub fn reference_view(config: &Config, cell: &str, origin: &str, refr: i64) -> Result<RefView, String> {
    Ok(ref_view(&call(config, "editRef", &ref_body(cell, origin, refr))?))
}

/// A placed object's field as the Editor names it, or the refusal that lists them: checked before
/// a change is queued or taken back, so a wrong name is never a change that silently did nothing.
/// `position` is taken for `translation`, the name `cell_references` gives the object's place.
fn ref_field(f: &str) -> Result<&'static str, String> {
    let want = if f.eq_ignore_ascii_case("position") { "translation" } else { f };
    editcore::places::REF_FIELDS.iter().copied().find(|n| n.eq_ignore_ascii_case(want)).ok_or_else(|| {
        format!("{f} is not a field of a placed object the patch changes: {} (position is taken for translation)", editcore::places::REF_FIELDS.join(", "))
    })
}

/// A change to one field of a placed object queued (`editRefSet`; a value equal to the standing
/// one drops the change), or with no value the queued change taken back (`editRefRevert`; no
/// field: all of them). Into the queue only.
pub fn queue_reference_edit(config: &Config, cell: &str, origin: &str, refr: i64, field: Option<&str>, value: Option<Value>) -> Result<RefView, String> {
    crate::write::may_write(config)?;
    let mut body = ref_body(cell, origin, refr);
    let field = field.map(str::trim).filter(|f| !f.is_empty()).map(ref_field).transpose()?;
    match value {
        Some(v) => {
            let f = field.ok_or("a value needs its field")?;
            body["path"] = json!(f);
            body["value"] = v;
            Ok(ref_view(&call(config, "editRefSet", &body)?))
        }
        None => {
            if let Some(f) = field {
                body["path"] = json!(f);
            }
            let v = call(config, "editRefRevert", &body)?;
            if v["dropped"] == true {
                return Ok(RefView {
                    cell: cell.trim().to_string(),
                    origin: origin.trim().to_string(),
                    refr,
                    id: String::new(),
                    winner: String::new(),
                    plugins: Vec::new(),
                    fields: Vec::new(),
                    warning: Some("no plugin has this placed object now: its queued changes were taken out".into()),
                });
            }
            Ok(ref_view(&v))
        }
    }
}

// ------------------------------------------------------------------ many placed objects (G-17)

/// One change in `queue_reference_edits`: a placed object (`origin` and `refr`) or one the patch
/// adds (`uid`, from place_object), in `cell`, and the field's new value.
#[derive(Debug, Clone, serde::Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct RefChange {
    /// The cell, as cell_references takes it.
    pub cell: String,
    /// The plugin that placed the object, and its number there (a placed object).
    pub origin: Option<String>,
    pub refr: Option<i64>,
    /// A new object's name in the queue, as place_object answered it (instead of origin and refr).
    pub uid: Option<String>,
    /// The field, as reference_view lists them (`position` is taken for `translation`).
    pub field: String,
    /// The new value (a vec3 is `[x, y, z]`).
    pub value: Value,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct NewCell {
    pub uid: String,
    pub cell: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct RefsChanged {
    /// How many changes were queued, as one step that undo_edit takes back whole.
    pub changed: usize,
    /// Each new object changed and the cell it is in now (one moved over a cell's edge belongs to
    /// the next cell).
    pub new_objects: Vec<NewCell>,
}

/// The most changes one call takes (the Editor sends a box of 600 objects as one step).
pub const MAX_REF_CHANGES: usize = 5000;

/// Changes to many placed objects queued as one step (`editRefsSet`), as the Editor sends a group
/// moved, turned or scaled together: all or none, and one undo step. Each field is checked against
/// the Editor's own list first. Into the queue only.
pub fn queue_reference_edits(config: &Config, changes: &[RefChange]) -> Result<RefsChanged, String> {
    crate::write::may_write(config)?;
    if changes.is_empty() {
        return Err("changes: name at least one".into());
    }
    if changes.len() > MAX_REF_CHANGES {
        return Err(format!("{} changes: at most {MAX_REF_CHANGES} in one step", changes.len()));
    }
    let mut list = Vec::with_capacity(changes.len());
    for (i, c) in changes.iter().enumerate() {
        let at = |why: String| format!("change {}: {why}", i + 1);
        let field = ref_field(c.field.trim()).map_err(at)?;
        let mut item = match (c.uid.as_deref().map(str::trim).filter(|u| !u.is_empty()), c.origin.as_deref().map(str::trim).filter(|o| !o.is_empty()), c.refr) {
            (Some(uid), None, None) => json!({"cell": c.cell.trim(), "uid": uid}),
            (None, Some(origin), Some(refr)) => ref_body(&c.cell, origin, refr),
            _ => return Err(at("name a placed object by origin and refr, or a new one by uid".into())),
        };
        item["path"] = json!(field);
        item["value"] = c.value.clone();
        list.push(item);
    }
    let v = call(config, "editRefsSet", &json!({"changes": list}))?;
    Ok(RefsChanged {
        changed: v["changed"].as_u64().unwrap_or(0) as usize,
        new_objects: v["cells"].as_array().into_iter().flatten().map(|p| NewCell { uid: text(&p[0]), cell: text(&p[1]) }).collect(),
    })
}

// ------------------------------------------------------------------ new placed objects

#[derive(Debug, Serialize, JsonSchema)]
pub struct NewObject {
    /// The cell it is placed in (an exterior one: the square its position stands in).
    pub cell: String,
    /// Its name in the queue until the patch is written: pass it with the cell to
    /// edit_new_object.
    pub uid: String,
    /// The record it places, and its type.
    pub id: String,
    pub tag: String,
    /// The plugins that have the cell, which the patch takes as masters for it.
    pub plugins: Vec<String>,
    /// Each field as the patch will write it.
    pub fields: Vec<Field>,
    /// True when it was taken out of the queue.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub removed: bool,
}

fn new_object(v: &Value) -> NewObject {
    NewObject {
        cell: text(&v["cell"]),
        uid: text(&v["uid"]),
        id: text(&v["id"]),
        tag: text(&v["tag"]),
        plugins: v["plugins"].as_array().into_iter().flatten().map(text).collect(),
        fields: v["fields"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|f| Field {
                path: text(&f["path"]),
                value: f["value"].clone(),
                queued: None,
                source: None,
                editable: f["editable"].as_bool().unwrap_or(true),
                kind: text(&f["kind"]),
                options: Vec::new(),
                count: None,
            })
            .collect(),
        removed: false,
    }
}

/// A new object placed in a cell, as the Editor's Cell View places one (the Construction Set's
/// drag from the Object Window, `editPlaceMany`, one undo step): a reference to `id` at
/// `translation`, turned by `rotation` (radians; none: unturned) and scaled by `scale`. In an
/// exterior it goes in the square its position stands in. Persistent or not by its type, as the
/// Editor sets it. Into the queue only: build_patch writes it.
pub fn place_object(config: &Config, cell: &str, id: &str, record_tag: Option<&str>, translation: Value, rotation: Option<Value>, scale: Option<f64>) -> Result<NewObject, String> {
    crate::write::may_write(config)?;
    let (cell, id) = (cell.trim(), id.trim());
    if cell.is_empty() || id.is_empty() {
        return Err("name the cell and the record to place".into());
    }
    if let Some(sc) = scale
        && !(sc.is_finite() && sc > 0.0)
    {
        return Err(format!("scale {sc}: a number above 0 (1 is the record's own size)"));
    }
    let t = tag_of(config, id, record_tag)?;
    let mut item = json!({"tag": t, "id": id, "translation": translation, "scale": scale.unwrap_or(1.0)});
    if let Some(r) = rotation {
        item["rotation"] = r;
    }
    let v = call(config, "editPlaceMany", &json!({"cell": cell, "items": [item]}))?;
    let placed = &v["placed"][0];
    let (cell, uid) = (text(&placed["cell"]), text(&placed["uid"]));
    if uid.is_empty() {
        return Err("the Editor placed nothing".into());
    }
    Ok(new_object(&call(config, "editNew", &json!({"cell": cell, "uid": uid}))?))
}

/// A new object the queue places, as the reference dialog shows it (`editNew`); with `field` and
/// `value` one of its fields changed (`editNewSet`: moved across an exterior square's edge it goes
/// to that square's cell); with `remove` taken out of the queue (`editNewRemove`).
pub fn edit_new_object(config: &Config, cell: &str, uid: &str, field: Option<&str>, value: Option<Value>, remove: bool) -> Result<NewObject, String> {
    let body = json!({"cell": cell.trim(), "uid": uid.trim()});
    let field = field.map(str::trim).filter(|f| !f.is_empty()).map(ref_field).transpose()?;
    if remove {
        crate::write::may_write(config)?;
        if field.is_some() || value.is_some() {
            return Err("remove takes the object out whole: leave field and value out".into());
        }
        let was = new_object(&call(config, "editNew", &body)?);
        call(config, "editNewRemove", &body)?;
        return Ok(NewObject { removed: true, ..was });
    }
    match (field, value) {
        (None, None) => Ok(new_object(&call(config, "editNew", &body)?)),
        (Some(f), Some(v)) => {
            crate::write::may_write(config)?;
            let mut b = body;
            b["path"] = json!(f);
            b["value"] = v;
            Ok(new_object(&call(config, "editNewSet", &b)?))
        }
        (Some(_), None) => Err("a field needs its value (remove takes the object out)".into()),
        (None, Some(_)) => Err("a value needs its field".into()),
    }
}

// ------------------------------------------------------------------ Edit a plugin

#[derive(Debug, Serialize, JsonSchema)]
pub struct Editing {
    /// The plugin being edited (read last; `build_patch` with mode `inplace` writes into it), or
    /// empty: the queue makes a new patch.
    pub active: String,
    /// Its file, when there is one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    /// The records the queue holds.
    pub queued_records: usize,
    pub notes: Vec<String>,
}

/// The plugin being edited and its file (`None`: the queue makes a new patch).
pub(crate) fn editing(config: &Config) -> Result<Option<(String, String)>, String> {
    let active = active_of(&*links(config)?);
    if active.is_empty() {
        return Ok(None);
    }
    let loaded = engine::load(config)?;
    let path = loaded.index.find(&active).ok_or_else(|| format!("{active}, the plugin being edited, is not in the data folders now: choose another with edit_plugin"))?;
    Ok(Some((active, path.to_string_lossy().into_owned())))
}

/// The plugin the Editor edits (the Editor's Edit a plugin, the Construction Set's active file):
/// `plugin` names one of the load order's, by file name (`""`: none, a new patch); without it the
/// choice is only read. The Editor reads it last from then on, so a record is edited as that plugin
/// has it, and `build_patch` writes the queue into it in place. A queue made editing another
/// plugin goes with the new choice only with `force` (each change was made from the record as the
/// other plugin had it), as the program asks first. Nothing is written but the journal's choice.
pub fn edit_plugin(config: &Config, plugin: Option<&str>, force: bool) -> Result<Editing, String> {
    let loaded = engine::load(config)?;
    let mut notes = Vec::new();
    if let Some(want) = plugin.map(str::trim) {
        crate::write::may_write(config)?;
        let name = if want.is_empty() {
            String::new()
        } else {
            if want.contains(['/', '\\']) {
                return Err(format!("{want:?}: name the plugin by its file name, as list_load_order lists it"));
            }
            let plugins = loaded.cfg.plugins();
            plugins.iter().find(|n| n.eq_ignore_ascii_case(want)).cloned().ok_or_else(|| format!("{want} is not a plugin of this load order (list_load_order lists them)"))?
        };
        let v = call(config, "editActive", &json!({"name": name}))?;
        if v["differs"] == true {
            if !force {
                let was = text(&v["active"]);
                return Err(format!(
                    "the queue holds {} change(s) made editing {}: each was made from the record as that had it. Pass force to take them to {} anyway, or build_patch them first",
                    v["records"],
                    if was.is_empty() { "a new patch".to_string() } else { was },
                    if name.is_empty() { "a new patch" } else { &name }
                ));
            }
            if config.journal.is_none() {
                return Err("without a journal (--no-journal) the queue is this server's memory, and the Editor opened again on the new order would lose it: build_patch it first".into());
            }
            call(config, "editActive", &json!({"name": name, "force": true}))?;
            notes.push("The queue's changes go with it: each was made from the record as the plugin chosen before had it.".into());
        }
    }
    // The Editor opened again with the choice read last.
    let links = links(config)?;
    let active = active_of(&links);
    let path = (!active.is_empty()).then(|| loaded.index.find(&active).map(|p| p.to_string_lossy().into_owned())).flatten();
    if !active.is_empty() {
        notes.push(format!("{active} is read last by the Editor: record_view, cell_references and the edits see it as it has each record, whatever loads after it in the game. build_patch writes the queue into it (mode inplace, the default now), keeping it as it was beside it once ({active}.preedit.bak)."));
    }
    let (list, _) = pending(config)?;
    Ok(Editing { active, path, queued_records: list.len(), notes })
}

// ------------------------------------------------------------------ the conflict patch

/// One journal write at a time from this server (the program's Conflicts page writes it the same way).
static JOURNAL_WRITE: Mutex<()> = Mutex::new(());

/// The queue changed as the program's Conflicts page changes it (`conflicts_patch`,
/// `conflicts_plugin_bulk_apply`): the journal read, `change` made, written back, and the Editor
/// told, which takes it as one step (undo_edit takes it back). Answers the records queued after.
fn in_journal(config: &Config, change: impl FnOnce(&mut editcore::queue::PatchQueue)) -> Result<usize, String> {
    crate::write::may_write(config)?;
    let journal = config.journal.as_deref().ok_or("a choice from the conflicts is kept in the Editor's journal: start the server without --no-journal")?;
    // The Editor's own changes are in the file before it is read.
    call(config, "editRevision", &json!({}))?;
    let _one = JOURNAL_WRITE.lock().unwrap_or_else(|p| p.into_inner());
    let mut q = editcore::queue::PatchQueue::new();
    q.restore(journal);
    change(&mut q);
    q.save(journal).map_err(|e| format!("the journal could not be written: {e}"))?;
    let (list, _) = pending(config)?;
    Ok(list.len())
}

/// A plugin's version of a conflicting record taken into the queue whole (no `field`), or one of
/// its fields (the Conflicts page's Use this record / Use this field): the patch then carries it.
/// Nothing is written to a plugin.
pub fn take_version(config: &Config, cache: &engine::Cache, record_type: &str, id: &str, plugin: &str, field: Option<&str>) -> Result<Queued, String> {
    crate::write::may_write(config)?;
    let c = engine::conflict_of(config, cache, record_type, id)?;
    let plugin = c.plugins.iter().find(|p| p.eq_ignore_ascii_case(plugin.trim())).cloned().ok_or_else(|| {
        format!("{plugin:?} does not have {} {}: its plugins are {}", c.rtype, c.id, c.plugins.join(", "))
    })?;
    let field = field.map(str::trim).filter(|f| !f.is_empty()).map(str::to_string);
    if let Some(f) = &field
        && editcore::edit::IDENTITY.contains(&f.as_str())
    {
        return Err(format!("{f} names the record: it is not taken apart from it"));
    }
    let before = queued_of(config, tag_of_type(&c.rtype).as_str(), &c.id)?;
    let queued_records = in_journal(config, |q| match &field {
        None => q.add_whole(editcore::queue::Selection { plugin: plugin.clone(), record_type: c.rtype.clone(), key: c.id.clone() }),
        Some(f) => q.add_field(&c.rtype, &c.id, editcore::queue::Choice::Plugin { path: f.clone(), plugin: plugin.clone() }),
    })?;
    let after = queued_of(config, tag_of_type(&c.rtype).as_str(), &c.id)?;
    let (list, _) = pending(config)?;
    let now = list.iter().filter(|p| p.id.eq_ignore_ascii_case(&c.id) && p.record_type == c.rtype).cloned().collect();
    Ok(Queued { changed: usize::from(after != before), missing: Vec::new(), failed: Vec::new(), compile: None, now, queued_records, kept_in: kept_in(config) })
}

fn tag_of_type(record_type: &str) -> String {
    editcore::key::tag_of(record_type).unwrap_or(record_type).to_string()
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct FieldTake {
    /// The field (its path).
    pub field: String,
    /// The records whose winning version taking it from the plugin would change.
    pub records: usize,
    /// The plugin's value, from the first of them (JSON text, cut when long).
    pub value: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct PluginTakes {
    pub plugin: String,
    /// Conflicting records the plugin has.
    pub records: usize,
    /// Without `fields`: what taking each field would change, most records first.
    pub candidates: Paged<FieldTake>,
    /// With `fields`: the field takes queued (a record and a field each).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub queued: Option<usize>,
    /// Records in the whole queue now (with `fields`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub queued_records: Option<usize>,
}

/// The plugin view's Merge fields from a plugin: every conflicting record the plugin has, read;
/// without `fields` the fields it would bring over (each with how many records it changes); with
/// `fields` those taken from it into the queue wherever the winner differs. No plugin is written.
pub fn take_plugin_fields(
    config: &Config,
    cache: &engine::Cache,
    plugin: &str,
    fields: &[String],
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<PluginTakes, String> {
    let fields: Vec<String> = fields.iter().map(|f| f.trim().to_string()).filter(|f| !f.is_empty()).collect();
    if !fields.is_empty() {
        crate::write::may_write(config)?;
    }
    let (name, records) = engine::bulk_records(config, cache, plugin)?;
    let mut rows: Vec<FieldTake> = conflictcore::summary::bulk_candidates(&records, &name)
        .into_iter()
        .map(|(path, n, v)| FieldTake { field: path, records: n, value: v.as_ref().map(engine::value_text).unwrap_or_default() })
        .collect();
    rows.sort_by(|a, b| b.records.cmp(&a.records).then_with(|| a.field.cmp(&b.field)));
    let (mut queued, mut queued_records) = (None, None);
    if !fields.is_empty() {
        let unknown: Vec<&String> = fields.iter().filter(|f| !rows.iter().any(|r| &r.field == *f)).collect();
        if !unknown.is_empty() {
            return Err(format!(
                "taking {} from {name} changes nothing (or it names the record): pick from the candidates this tool lists without fields",
                unknown.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")
            ));
        }
        let takes = conflictcore::summary::bulk_takes(&records, &name, &fields);
        queued = Some(takes.len());
        queued_records = Some(in_journal(config, |q| {
            for t in &takes {
                q.add_field(&t.rtype, &t.key, editcore::queue::Choice::Plugin { path: t.path.clone(), plugin: name.clone() });
            }
        })?);
    }
    Ok(PluginTakes { plugin: name, records: records.len(), candidates: page(&rows, offset, limit), queued, queued_records })
}

// ------------------------------------------------------------------ record_uses

/// The most field paths one use lists.
const PATHS_CAP: usize = 20;

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct UseRow {
    /// The plugin whose version of the using record it is.
    pub plugin: String,
    /// The using record: its tag and id (a cell's name or grid).
    pub tag: String,
    pub id: String,
    /// Where in it the id is (dotted field paths; `references` for a cell's placed objects).
    pub fields: Vec<String>,
    /// How many times (a cell: how many placed objects).
    pub count: usize,
    /// Whether this version is the one the load order uses.
    pub wins: bool,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Uses {
    pub tag: String,
    pub id: String,
    /// Uses in the versions the load order uses.
    pub live: usize,
    /// Placed objects of it in cells.
    pub cells: usize,
    /// Other types the same id is defined as (`TAG in plugin`): the game may not tell them apart.
    pub also_defined_as: Vec<String>,
    /// Said when the use index is still being built (the report then scanned the files).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub index: Option<String>,
    pub page: Paged<UseRow>,
}

/// The Editor's Use Report: every record of the load order that names `id` (in a field, a
/// script's text, a dialogue response, or as a placed object), each plugin's version apart.
pub fn record_uses(config: &Config, id: &str, record_tag: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<Uses, String> {
    let t = tag_of(config, id, record_tag)?;
    let v = call(config, "editUses", &json!({"tag": t, "id": id.trim()}))?;
    let rows: Vec<UseRow> = v["uses"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|u| {
            let paths: Vec<String> = u["paths"].as_array().into_iter().flatten().map(text).collect();
            UseRow {
                plugin: text(&u["plugin"]),
                tag: text(&u["tag"]),
                id: text(&u["key"]),
                fields: paths.into_iter().take(PATHS_CAP).collect(),
                count: u["count"].as_u64().unwrap_or(0) as usize,
                wins: u["wins"].as_bool().unwrap_or(false),
            }
        })
        .collect();
    let index = v.get("index").filter(|i| i.is_object()).map(|i| {
        format!("the use index has {} of {} plugins and is being built: this report scanned the files", i["indexed"], i["total"])
    });
    Ok(Uses {
        tag: text(&v["tag"]),
        id: text(&v["id"]),
        live: v["live"].as_u64().unwrap_or(0) as usize,
        cells: v["cells"].as_u64().unwrap_or(0) as usize,
        also_defined_as: v["twins"].as_array().into_iter().flatten().map(|w| format!("{} in {}", text(&w["tag"]), text(&w["plugin"]))).collect(),
        index,
        page: page(&rows, offset, limit),
    })
}

// ------------------------------------------------------------------ verify_edits

#[derive(Clone, Debug, Default, Serialize, serde::Deserialize, JsonSchema)]
#[serde(default)]
pub struct Finding {
    /// `error`, `warning` or `info`.
    pub level: String,
    /// Which check (a record type's checks, `Missing ID`, ...).
    pub check: String,
    pub tag: String,
    pub id: String,
    /// The field it is about, when one.
    pub field: String,
    pub message: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Verified {
    /// Records of the queue checked.
    pub checked: usize,
    pub errors: usize,
    pub warnings: usize,
    /// What could not be looked in or checked.
    pub notes: Vec<String>,
    /// The sound decoding and archive-date notes (`program::ProgramChecks`): from the program's
    /// own Verify on the server it hosts, made here the same way otherwise; absent when they
    /// could not be made (`notes` says why).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub program: Option<crate::program::ProgramChecks>,
    /// Errors first, then warnings, then the rest.
    pub page: Paged<Finding>,
}

/// Every file the setup's data folders and its archives hold, as Verify asks for them: the path
/// under the data folder, lowercased, with `/`.
fn data_files(data: &[PathBuf], archives: &[String]) -> (std::collections::HashSet<String>, Vec<String>) {
    let mut have = std::collections::HashSet::new();
    let mut notes = Vec::new();
    for dir in data {
        for rel in conflictcore::vfs::walk(dir, &Default::default(), true).unwrap_or_default() {
            have.insert(rel.replace('\\', "/"));
        }
    }
    for name in archives {
        let Some((path, _)) = conflictcore::nif_batch::find_archive(data, name) else {
            notes.push(format!("{name}: not found in the data folders, so its files were not looked in"));
            continue;
        };
        match gardenfell_bsa::bsa::Bsa::open(&path) {
            Ok(b) => have.extend(b.names().iter().map(|n| n.replace('\\', "/").to_lowercase())),
            Err(e) => notes.push(format!("{name}: {e}")),
        }
    }
    (have, notes)
}

/// One of `editVerify`'s findings as `verify_edits` lists it.
pub(crate) fn finding(f: &Value) -> Finding {
    Finding { level: text(&f["level"]), check: text(&f["check"]), tag: text(&f["tag"]), id: text(&f["id"]), field: text(&f["path"]), message: text(&f["message"]) }
}

/// The Editor's Verify over the queue: each changed record as the patch would write it, through
/// the Construction Set's and OpenMW-CS's checks, the ids it names looked up in the load order and
/// the files it names in the data folders and archives.
///
/// `own`: where this server keeps its opened install, when it has no program window to ask for
/// the sound and archive-date checks and makes them itself (`preview::verify`).
pub fn verify_edits(config: &Config, offset: Option<usize>, limit: Option<usize>, own: Option<&Mutex<Option<Arc<preview::Install>>>>) -> Result<Verified, String> {
    let l = engine::load(config)?;
    let links = links(config)?;
    let (have, mut notes) = data_files(&l.cfg.data, &l.cfg.archives);
    let exists = |p: &str| have.contains(p);
    let ctx = editcore::links::Ctx { file_exists: Some(&exists), sound_problem: None };
    let answer = links.call_with("editVerify", "{}", &ctx)?;
    let v: Value = serde_json::from_str(&answer).map_err(|e| format!("Verify answered what it should not ({e})"))?;
    let mut rows: Vec<Finding> = v["findings"]
        .as_array()
        .into_iter()
        .flatten()
        .map(finding)
        .collect();
    let rank = |l: &str| match l {
        "error" => 0,
        "warning" => 1,
        _ => 2,
    };
    rows.sort_by_key(|f| rank(&f.level));
    let mut program = None;
    if let Some(slot) = own {
        match preview::install(slot, config).and_then(|i| preview::verify(&i, &links)) {
            Ok(w) => program = Some(crate::program::program_checks(w)),
            Err(e) => notes.push(format!("the sound and archive-date checks were not made: {e}")),
        }
    }
    Ok(Verified {
        checked: v["checked"].as_u64().unwrap_or(0) as usize,
        errors: rows.iter().filter(|f| f.level == "error").count(),
        warnings: rows.iter().filter(|f| f.level == "warning").count(),
        notes,
        program,
        page: page(&rows, offset, limit),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Verify's files: every data folder's, lowercased with `/`, the later folder's copy no
    /// different from the earlier's; an archive the folders lack is said, not guessed at.
    #[test]
    fn the_data_files_are_every_folders_lowercased() {
        let fx = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixture");
        let data = vec![fx.join("Data Files"), fx.join("mods/20 Tweaks"), fx.join("mods/30 Tweaks 2")];
        let (have, notes) = data_files(&data, &["Missing.bsa".to_string()]);
        for f in ["meshes/wg/cup.nif", "textures/wg/cup.dds", "wg_base.esm", "wg_tweaks2.esp"] {
            assert!(have.contains(f), "{f}: {have:?}");
        }
        assert!(!have.contains("meshes/wg/nowhere.nif"));
        assert_eq!(notes.len(), 1, "{notes:?}");
    }
}
