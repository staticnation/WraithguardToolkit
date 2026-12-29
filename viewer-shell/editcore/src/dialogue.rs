//! Dialogue in the Editor: the order the engine reads a topic in
//! (`wraithguard/patch/dialogue.py`), and the dialogue window - every topic, one topic's
//! responses, a response moved or added, a topic copied (`EditorSession.topics`, `topic`,
//! `move_response`, `new_response`, `copy_topic`). Port step 4.1, slice 5c. Cases:
//! `tests/fixtures/dialogue_cases.json`, run here and by `tests/test_dialogue_cases.py`.
//!
//! **The rule** (Morrowind.exe's INFO loader, read in Ghidra: `cs-ghidra/archive/r14.md` section 1).
//! Responses are read plugin by plugin in load order. Each names, in `prev_id`, the response
//! it follows; only that PNAM places a response (NNAM is stored and never read). Seen for the
//! first time, it goes straight after that one (an empty `prev_id` is the top; one naming a
//! response not yet seen is the END). Seen before (a later plugin), a changed `prev_id` moves
//! it: after the response it names, or to the TOP when it names none or one the topic does
//! not have; naming itself leaves it where it is. A deletion does not remove it: the response
//! stays in the chain as a position anchor (so responses naming it keep their place), and a
//! later plugin defining it again changes its fields but leaves it deleted.
//! The rule was yampt's (`scanner/dial_info_align.cpp`, MIT, Rafał Wierzchoś), corrected
//! against the game.

use indexmap::IndexMap;
use serde_json::{json, Value};

use crate::blank::blank;
use crate::edit::{err, EditError, Editor};
use crate::pyval::str_of;
use crate::queue::{Choice, NewRecord};
use crate::session::{Found, PATCH};

/// One definition of a response, by one plugin.
#[derive(Clone, Debug, PartialEq)]
pub struct Response {
    /// Its id, unique within its topic.
    pub key: String,
    /// What it says it follows (empty: the top).
    pub prev: String,
    /// The file the definition came from.
    pub plugin: String,
    /// The definition deletes it.
    pub deleted: bool,
}

/// A response in its resolved place.
#[derive(Clone, Debug, PartialEq)]
pub struct Placed {
    pub key: String,
    /// The `prev_id` of the definition that last moved it.
    pub prev: String,
    /// Every file defining it, in the order read; the last is the one the game uses.
    pub plugins: Vec<String>,
    /// A deletion marked it: it stays in the chain as an anchor, but is never said or listed.
    pub deleted: bool,
    /// A later plugin's change gave it a predecessor the topic does not have, and the game put it at the top.
    pub top: bool,
}

/// Where a response claiming to follow `prev` goes. A response read for the first time with an
/// unknown `prev` goes to the end; one a later plugin moves (`moved`) to the top.
fn slot_for(prev: &str, order: &[Placed], moved: bool) -> usize {
    if prev.is_empty() {
        return 0;
    }
    match order.iter().position(|p| p.key == prev) {
        Some(at) => at + 1,
        None if moved => 0,
        None => order.len(),
    }
}

/// A topic's responses (every definition, in load order) in the order the engine reads
/// them, each naming every plugin that defined it. Deleted ones are included, flagged
/// `deleted` (they anchor the responses that follow them); skip those to list what is said.
pub fn topic_order(responses: &[Response]) -> Vec<Placed> {
    resolve(responses)
}

/// [`topic_order`]: the chain the game builds from the definitions in load order.
pub fn resolve(responses: &[Response]) -> Vec<Placed> {
    let mut order: Vec<Placed> = Vec::new();
    for r in responses {
        let existing = order.iter().position(|p| p.key == r.key);
        if let Some(at) = existing {
            if !r.plugin.is_empty() {
                order[at].plugins.push(r.plugin.clone());
            }
            if r.deleted {
                // Marked, in place: a deletion record is not read for a new place.
                order[at].deleted = true;
                continue;
            }
            // A redefinition leaves a deleted response deleted.
            if order[at].prev == r.prev {
                continue;
            }
            if r.prev == r.key {
                order[at].prev = r.prev.clone();
                continue;
            }
            let mut moved = order.remove(at);
            moved.prev = r.prev.clone();
            moved.top = !r.prev.is_empty() && !order.iter().any(|p| p.key == r.prev);
            let slot = slot_for(&r.prev, &order, true);
            order.insert(slot, moved);
            continue;
        }
        let placed = Placed { key: r.key.clone(), prev: r.prev.clone(), plugins: if r.plugin.is_empty() { Vec::new() } else { vec![r.plugin.clone()] }, deleted: r.deleted, top: false };
        let slot = slot_for(&r.prev, &order, false);
        order.insert(slot, placed);
    }
    order
}

/// The live responses whose declared predecessor is nowhere in the topic (a deleted one still
/// counts as there): the ones the engine puts at the end when it first reads them, or at the top
/// when a later plugin moves them.
pub fn orphans(order: &[Placed]) -> Vec<String> {
    order.iter().filter(|p| !p.deleted && !p.prev.is_empty() && !order.iter().any(|q| q.key == p.prev)).map(|p| p.key.clone()).collect()
}

/// Python's `str(v or "")`.
fn text(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(v) if !crate::session::truthy(v) => String::new(),
        Some(v) => str_of(v),
    }
}

/// One plugin's responses under the topics they answer (a response belongs to the last
/// topic read before it; one before any topic is dropped), in file order.
pub fn responses_by_topic(records: &[Value], plugin: &str) -> IndexMap<String, Vec<Response>> {
    let mut found: IndexMap<String, Vec<Response>> = IndexMap::new();
    let mut topic = String::new();
    for rec in records {
        match rec.get("type").and_then(Value::as_str) {
            Some("Dialogue") => topic = text(rec.get("id")),
            Some("DialogueInfo") if !topic.is_empty() => found.entry(topic.clone()).or_default().push(Response {
                key: text(rec.get("id")),
                prev: text(rec.get("prev_id")),
                plugin: plugin.to_string(),
                deleted: text(rec.get("flags")).to_uppercase().contains("DELETED"),
            }),
            _ => {}
        }
    }
    found
}

/// A new response's id: 19 digits, as the Python Editor makes them.
fn new_info_id() -> String {
    use std::hash::{BuildHasher, Hasher};
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write_u64(NEXT.fetch_add(1, Ordering::Relaxed));
    h.write_u128(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
    (h.finish() % 9_000_000_000_000_000_000 + 1_000_000_000_000_000_000).to_string()
}

impl Editor {
    /// Every topic of the load order and the patch: `[{id, type, plugins}]`, by kind and
    /// then id.
    pub fn topics(&self) -> Vec<Value> {
        let mut out: IndexMap<String, (String, String, Vec<String>)> = IndexMap::new();
        for plugin in self.session.order().to_vec() {
            for rec in self.session.dialogue(&plugin).iter() {
                if rec.get("type").and_then(Value::as_str) != Some("Dialogue") {
                    continue;
                }
                let tid = text(rec.get("id"));
                let e = out.entry(tid.to_lowercase()).or_insert_with(|| (tid.clone(), String::new(), Vec::new()));
                let kind = text(rec.get("dialogue_type"));
                if !kind.is_empty() {
                    e.1 = kind;
                }
                e.2.push(plugin.clone());
            }
        }
        for made in self.queue.new_records().filter(|m| m.record_type == "Dialogue") {
            let e = out.entry(made.key.to_lowercase()).or_insert_with(|| (made.key.clone(), String::new(), Vec::new()));
            let kind = text(made.record.get("dialogue_type"));
            if !kind.is_empty() {
                e.1 = kind;
            }
            e.2.push(PATCH.to_string());
        }
        let mut v: Vec<(String, String, Vec<String>)> = out.into_values().collect();
        v.sort_by(|a, b| (&a.1, a.0.to_lowercase()).cmp(&(&b.1, b.0.to_lowercase())));
        v.into_iter().map(|(id, kind, plugins)| json!({"id": id, "type": kind, "plugins": plugins})).collect()
    }

    /// Each response of a topic as the load order has it last: id -> (plugin, record).
    fn latest_responses(&self, want: &str) -> IndexMap<String, (String, Value)> {
        self.latest_versions(want, false)
    }

    /// [`Editor::latest_responses`], or with `live` the last version that does not delete the response (what
    /// a deleted one said).
    fn latest_versions(&self, want: &str, live: bool) -> IndexMap<String, (String, Value)> {
        let mut latest = IndexMap::new();
        for plugin in self.session.order().to_vec() {
            let mut current = String::new();
            for rec in self.session.dialogue_for(&plugin, want).iter() {
                match rec.get("type").and_then(Value::as_str) {
                    Some("Dialogue") => current = text(rec.get("id")).to_lowercase(),
                    Some("DialogueInfo") if current == want => {
                        if live && text(rec.get("flags")).to_uppercase().contains("DELETED") {
                            continue;
                        }
                        latest.insert(text(rec.get("id")), (plugin.clone(), rec.clone()));
                    }
                    _ => {}
                }
            }
        }
        latest
    }

    /// A topic's responses in the order the engine reads them: `{id, type, responses:
    /// [{id, text, speaker, disposition, plugins, winner, orphan, quest}]}` - `speaker`
    /// the response's conditions in a few words, `orphan` one whose predecessor is not in
    /// the topic (the game puts it last when it first reads it, first when a later plugin moves it), `quest` a journal entry's state.
    pub fn topic(&self, topic_id: &str) -> Result<Value, EditError> {
        let want = topic_id.trim().to_lowercase();
        let mut defs: Vec<Response> = Vec::new();
        let (mut spelled, mut kind) = (String::new(), String::new());
        for plugin in self.session.order().to_vec() {
            // This topic's records of the plugin, not all its dialogue (what Verify and the
            // topic view need of it).
            let records = self.session.dialogue_for(&plugin, &want);
            for (tid, found) in responses_by_topic(&records[..], &plugin) {
                if tid.to_lowercase() == want {
                    if spelled.is_empty() {
                        spelled = tid;
                    }
                    defs.extend(found);
                }
            }
            for rec in records.iter() {
                let k = text(rec.get("dialogue_type"));
                if rec.get("type").and_then(Value::as_str) == Some("Dialogue") && text(rec.get("id")).to_lowercase() == want && !k.is_empty() {
                    kind = k;
                }
            }
        }
        let mut latest = self.latest_responses(&want);
        for made in self.queue.new_records() {
            if made.record_type == "Dialogue" && made.key.to_lowercase() == want {
                if spelled.is_empty() {
                    spelled = made.key.clone();
                }
                let k = text(made.record.get("dialogue_type"));
                if !k.is_empty() {
                    kind = k;
                }
            }
            if made.record_type == "DialogueInfo" && made.topic.to_lowercase() == want {
                let deleted = text(made.record.get("flags")).to_uppercase().contains("DELETED");
                defs.push(Response { key: made.key.clone(), prev: text(made.record.get("prev_id")), plugin: PATCH.into(), deleted });
                latest.insert(made.key.clone(), (PATCH.into(), made.record.clone()));
            }
        }
        if spelled.is_empty() && kind.is_empty() {
            return err(format!("no plugin of this load order has the topic {topic_id}"));
        }
        // A response the pool moves (its prev_id queued): the patch's version, read last.
        for ((rtype, key), choices) in self.queue.fields().iter() {
            if rtype != "DialogueInfo" || !latest.contains_key(key) {
                continue;
            }
            for c in choices {
                // The patch deletes it: the flags it queues name DELETED.
                if let Choice::Value { path, value } = c
                    && path == "flags"
                    && text(Some(value)).to_uppercase().contains("DELETED")
                {
                    defs.push(Response { key: key.clone(), prev: String::new(), plugin: PATCH.into(), deleted: true });
                }
                if let Choice::Value { path, value } = c
                    && path == "prev_id"
                {
                    defs.push(Response { key: key.clone(), prev: text(Some(value)), plugin: PATCH.into(), deleted: false });
                    if let Some((_, rec)) = latest.get_mut(key)
                        && let Some(m) = rec.as_object_mut()
                    {
                        m.insert("prev_id".into(), value.clone());
                    }
                }
            }
        }
        let mut order = resolve(&defs);
        // A response the patch makes that names no predecessor the topic has, but the one it precedes (its
        // `next_id`): it goes before that one, not last.
        for made in self.queue.new_records().filter(|m| m.record_type == "DialogueInfo" && m.topic.to_lowercase() == want) {
            let Some(at) = order.iter().position(|p| p.key == made.key) else { continue };
            let next = text(made.record.get("next_id"));
            if order[at].prev.is_empty() || order.iter().any(|q| q.key == order[at].prev) {
                continue;
            }
            if order.iter().any(|q| q.key == next) && !next.is_empty() {
                let mut moved = order.remove(at);
                let to = order.iter().position(|q| q.key == next).unwrap_or(0);
                moved.prev = if to > 0 { order[to - 1].key.clone() } else { String::new() };
                order.insert(to, moved);
            }
        }
        let lost = orphans(&order);
        // The deleted ones stay in the chain where they stand (the game keeps them as anchors), struck by the page.
        let live_text = self.latest_versions(&want, true);
        let shown: Vec<(Placed, bool)> = order.iter().map(|p| (p.clone(), p.deleted)).collect();
        let rows: Vec<Value> = shown
            .iter()
            .map(|(placed, deleted)| {
                let (winner, rec) = if *deleted {
                    let (_, rec) = live_text.get(&placed.key).or_else(|| latest.get(&placed.key)).cloned().unwrap_or((String::new(), json!({})));
                    (placed.plugins.last().cloned().unwrap_or_default(), rec)
                } else {
                    latest.get(&placed.key).cloned().unwrap_or((String::new(), json!({})))
                };
                let mut bits: Vec<String> = [
                    ("speaker_id", "who:"),
                    ("speaker_race", "race:"),
                    ("speaker_class", "class:"),
                    ("speaker_faction", "faction:"),
                    ("speaker_cell", "cell:"),
                    ("player_faction", "player faction:"),
                ]
                .iter()
                .filter(|(k, _)| rec.get(*k).is_some_and(crate::session::truthy))
                .map(|(k, label)| format!("{label} {}", str_of(&rec[*k])))
                .collect();
                if let Some(f) = rec.get("filters").filter(|f| crate::session::truthy(f)) {
                    bits.push(format!("{} condition(s)", f.as_array().map_or(0, Vec::len)));
                }
                let disposition = rec.get("data").filter(|d| d.is_object()).and_then(|d| d.get("disposition")).cloned().unwrap_or(Value::Null);
                let mut row = json!({
                    "id": placed.key,
                    "text": text(rec.get("text")),
                    "speaker": bits.join(", "),
                    "disposition": disposition,
                    "plugins": placed.plugins,
                    "winner": winner,
                    "orphan": lost.contains(&placed.key),
                    "quest": text(rec.get("quest_state")),
                    "deleted": deleted,
                    "new": !deleted && placed.plugins.iter().all(|p| p == PATCH) && self.queue.new_record("DialogueInfo", &placed.key).is_some(),
                });
                // Where the game put an orphan: the top when a later plugin moved it there (else the end).
                if placed.top && lost.contains(&placed.key) {
                    row["orphanTop"] = json!(true);
                }
                row
            })
            .collect();
        Ok(json!({"id": if spelled.is_empty() { topic_id.to_string() } else { spelled }, "type": kind, "responses": rows}))
    }

    fn response_ids(view: &Value) -> Vec<String> {
        view["responses"].as_array().into_iter().flatten().filter(|r| r["deleted"] != true).map(|r| r["id"].as_str().unwrap_or("").to_string()).collect()
    }

    /// Moves a response to after another (or to the top, `after` empty) - drag to
    /// reorder: its `prev_id` (and `next_id`, naming the one that will follow it, as the
    /// Construction Set writes it), queued in the pool. The topic after the move.
    pub fn move_response(&mut self, topic_id: &str, info_id: &str, after: &str) -> Result<Value, EditError> {
        let view = self.topic(topic_id)?;
        let ids = Editor::response_ids(&view);
        let name = view["id"].as_str().unwrap_or("").to_string();
        if !ids.iter().any(|i| i == info_id) {
            return err(format!("{info_id} is not a response of {name}"));
        }
        if !after.is_empty() && !ids.iter().any(|i| i == after) {
            return err(format!("{after} is not a response of {name}"));
        }
        if after == info_id {
            return err("a response cannot follow itself");
        }
        let rest: Vec<String> = ids.iter().filter(|i| *i != info_id).cloned().collect();
        let at = if after.is_empty() { 0 } else { rest.iter().position(|i| i == after).unwrap() + 1 };
        let following = rest.get(at).cloned().unwrap_or_default();
        let mut placed = rest.clone();
        placed.insert(at, info_id.to_string());
        if placed == ids {
            return Ok(view); // already there
        }
        if self.queue.new_record("DialogueInfo", info_id).is_none() && self.find("INFO", info_id, None).is_none() {
            return err(format!("{info_id} is not a response of this load order"));
        }
        // The chain mended on both sides, as the Construction Set writes a move: the two it
        // stood between are joined, and the two it now stands between point at it. Its own
        // links alone left a response moved to the same place earlier still claiming it
        // (two with one `prev_id`, placed by the order the build wrote them in).
        let was = ids.iter().position(|i| i == info_id).unwrap();
        let before = if was == 0 { String::new() } else { ids[was - 1].clone() };
        let behind = ids.get(was + 1).cloned().unwrap_or_default();
        self.link_response(info_id, &[("prev_id", after), ("next_id", following.as_str())]);
        if !before.is_empty() {
            self.link_response(&before, &[("next_id", behind.as_str())]);
        }
        if !behind.is_empty() {
            self.link_response(&behind, &[("prev_id", before.as_str())]);
        }
        if !after.is_empty() {
            self.link_response(after, &[("next_id", info_id)]);
        }
        if !following.is_empty() {
            self.link_response(&following, &[("prev_id", info_id)]);
        }
        self.save_journal();
        self.topic(topic_id)
    }

    /// Sets a response's links (`prev_id`, `next_id`) in the pool: on the patch's own record
    /// when the patch makes it, else as typed fields over the load order's version. A link
    /// that is already so is left alone (no record is taken into the patch for nothing).
    fn link_response(&mut self, info_id: &str, links: &[(&str, &str)]) {
        if let Some(made) = self.queue.new_record("DialogueInfo", info_id).cloned() {
            let mut record = made.record.clone();
            if let Some(m) = record.as_object_mut() {
                for (path, value) in links {
                    m.insert((*path).into(), json!(value));
                }
            }
            self.queue.add_new_record(NewRecord { record, ..made });
            return;
        }
        let Some(found) = self.find("INFO", info_id, None) else { return };
        let now = self.as_written(&found);
        let mut changed = false;
        for (path, value) in links {
            if now.get(*path).and_then(Value::as_str).unwrap_or("") != *value {
                self.queue.add_field(&found.record_type, &found.key, Choice::Value { path: (*path).into(), value: json!(value) });
                changed = true;
            }
        }
        if changed {
            self.queue.set_base(&found.record_type, &found.key, found.winner());
        }
    }

    /// Adds a response to a topic after another (or at the top), in the patch: placed by
    /// its `prev_id` (the patch loads last), its `next_id` naming the one that followed.
    /// The response, as `find` finds it.
    pub fn new_response(&mut self, topic_id: &str, after: &str) -> Result<Found, EditError> {
        let view = self.topic(topic_id)?;
        let ids = Editor::response_ids(&view);
        let name = view["id"].as_str().unwrap_or("").to_string();
        if !after.is_empty() && !ids.iter().any(|i| i == after) {
            return err(format!("{after} is not a response of {name}"));
        }
        let want = topic_id.trim().to_lowercase();
        let source = self
            .topics()
            .into_iter()
            .find(|t| t["id"].as_str().unwrap_or("").to_lowercase() == want)
            .and_then(|t| t["plugins"].as_array().and_then(|p| p.last()).and_then(Value::as_str).map(str::to_string))
            .unwrap_or_default();
        let following = if after.is_empty() {
            ids.first().cloned().unwrap_or_default()
        } else {
            let at = ids.iter().position(|i| i == after).unwrap() + 1;
            ids.get(at).cloned().unwrap_or_default()
        };
        let mut rid = new_info_id();
        while ids.contains(&rid) {
            rid = new_info_id();
        }
        let mut record = blank("DialogueInfo").expect("the crate has a blank response");
        record["id"] = json!(rid);
        // "No rank asked" is -1: the blank's 0 would make the game ask for an NPC in a faction, and,
        // with no PC faction, for the player in the speaker's faction (`cs-ghidra/archive/r73_reading_list.md`).
        // TODO(r73 guess): the CS's own new response has -1 in both bytes.
        if let Some(data) = record.get_mut("data").and_then(Value::as_object_mut) {
            data.insert("speaker_rank".into(), json!(-1));
            data.insert("player_rank".into(), json!(-1));
        }
        record["prev_id"] = json!(after);
        record["next_id"] = json!(following);
        let kind = view["type"].as_str().unwrap_or("");
        if !kind.is_empty()
            && let Some(data) = record.get_mut("data").and_then(Value::as_object_mut)
        {
            data.insert("dialogue_type".into(), json!(kind));
        }
        self.queue.add_new_record(NewRecord { record_type: "DialogueInfo".into(), key: rid.clone(), record: record.clone(), source, topic: name });
        self.save_journal();
        Ok(Found { tag: "INFO".into(), record_type: "DialogueInfo".into(), key: rid, versions: vec![(PATCH.into(), record)], new: true })
    }

    /// Copies a topic under a new name with its responses, in the patch: the topic's
    /// record the patch's own (its kind kept), each response the version the load order
    /// uses, under a new id, linked to the copies before and after it. The new topic.
    pub fn copy_topic(&mut self, topic_id: &str, new_id: &str) -> Result<Value, EditError> {
        let view = self.topic(topic_id)?;
        let name = new_id.trim().to_string();
        if name.is_empty() {
            return err("the topic needs a name");
        }
        if self.topics().iter().any(|t| t["id"].as_str().unwrap_or("").to_lowercase() == name.to_lowercase()) {
            return err(format!("{name} is already a topic in this load order"));
        }
        let from = view["id"].as_str().unwrap_or("").to_lowercase();
        let mut latest = self.latest_responses(&from);
        for made in self.queue.new_records() {
            if made.record_type == "DialogueInfo" && made.topic.to_lowercase() == from {
                latest.insert(made.key.clone(), (made.source.clone(), made.record.clone()));
            }
        }
        let mut topic = blank("Dialogue").expect("the crate has a blank topic");
        topic["id"] = json!(name);
        let kind = view["type"].as_str().unwrap_or("");
        if !kind.is_empty() {
            topic["dialogue_type"] = json!(kind);
        }
        self.queue.add_new_record(NewRecord { record_type: "Dialogue".into(), key: name.clone(), record: topic, source: String::new(), topic: String::new() });
        let rows = Editor::response_ids(&view);
        let ids: Vec<String> = rows.iter().map(|_| new_info_id()).collect();
        for (i, row) in rows.iter().enumerate() {
            let (source, found) = latest.get(row).cloned().unwrap_or((String::new(), json!({})));
            let mut rec = if found.is_object() { found } else { json!({}) };
            let m = rec.as_object_mut().unwrap();
            m.insert("type".into(), json!("DialogueInfo"));
            m.insert("id".into(), json!(ids[i]));
            m.insert("prev_id".into(), json!(if i > 0 { ids[i - 1].as_str() } else { "" }));
            m.insert("next_id".into(), json!(ids.get(i + 1).map_or("", String::as_str)));
            let flags = text(m.get("flags"));
            let kept: Vec<&str> = flags.split(" | ").filter(|f| !f.trim().is_empty() && f.trim() != "DELETED").collect();
            m.insert("flags".into(), json!(kept.join(" | ")));
            self.queue.add_new_record(NewRecord { record_type: "DialogueInfo".into(), key: ids[i].clone(), record: rec, source, topic: name.clone() });
        }
        self.save_journal();
        self.topic(&name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(key: &str, prev: &str, plugin: &str) -> Response {
        Response { key: key.into(), prev: prev.into(), plugin: plugin.into(), deleted: false }
    }

    #[test]
    fn the_engine_order() {
        let keys = |o: &[Placed]| o.iter().map(|p| p.key.clone()).collect::<Vec<_>>();
        let o = topic_order(&[r("a", "", "M"), r("b", "a", "M"), r("c", "b", "M"), r("x", "a", "P"), r("y", "zz", "P")]);
        assert_eq!(keys(&o), ["a", "x", "b", "c", "y"]);
        assert_eq!(orphans(&o), ["y"]);
        let o = topic_order(&[r("a", "", "M"), r("b", "a", "M"), r("a", "b", "P")]);
        assert_eq!(keys(&o), ["b", "a"]);
        assert_eq!(o[1].plugins, ["M", "P"]);
        let mut del = r("a", "", "P");
        del.deleted = true;
        // A deletion keeps the response in the chain (flagged), as an anchor.
        let o = topic_order(&[r("a", "", "M"), r("b", "a", "M"), del]);
        assert_eq!(keys(&o), ["a", "b"]);
        assert_eq!(o.iter().filter(|p| !p.deleted).count(), 1);
        let id = new_info_id();
        assert_eq!(id.len(), 19);
    }

    #[test]
    fn a_deleted_response_stays_in_the_chain_as_an_anchor() {
        let keys = |o: &[Placed]| o.iter().map(|p| p.key.clone()).collect::<Vec<_>>();
        let mut del = r("b", "", "P");
        del.deleted = true;
        // c follows the deleted b: it keeps its place and is no orphan.
        let o = resolve(&[r("a", "", "M"), r("b", "a", "M"), r("c", "b", "M"), del.clone()]);
        assert_eq!(keys(&o), ["a", "b", "c"]);
        assert!(o[1].deleted && !o[0].deleted && !o[2].deleted);
        assert_eq!(o[1].plugins, ["M", "P"]);
        assert!(orphans(&o).is_empty());
        // A later plugin defining it again (no DELE) leaves it deleted, in place.
        let o = resolve(&[r("a", "", "M"), r("b", "a", "M"), r("c", "b", "M"), del.clone(), r("b", "a", "Q")]);
        assert_eq!(keys(&o), ["a", "b", "c"]);
        assert!(o[1].deleted);
        assert_eq!(o[1].plugins, ["M", "P", "Q"]);
        // A deletion of a response nothing defined is still a node: it anchors what names it.
        let o = resolve(&[del, r("c", "b", "Q")]);
        assert_eq!(keys(&o), ["b", "c"]);
        assert!(o[0].deleted);
    }

    #[test]
    fn a_later_plugin_that_unplaces_a_response_sends_it_to_the_top() {
        let keys = |o: &[Placed]| o.iter().map(|p| p.key.clone()).collect::<Vec<_>>();
        let base = [r("a", "", "M"), r("b", "a", "M"), r("c", "b", "M")];
        let with = |extra: Response| keys(&resolve(&[base.to_vec(), vec![extra]].concat()));
        // Unknown prev, first read: the end. Moved by a later plugin: the top.
        assert_eq!(keys(&resolve(&[base.to_vec(), vec![r("x", "zz", "P")]].concat())), ["a", "b", "c", "x"]);
        assert_eq!(with(r("c", "zz", "P")), ["c", "a", "b"]);
        // Empty prev: the top; a known prev: right after it.
        assert_eq!(with(r("c", "", "P")), ["c", "a", "b"]);
        assert_eq!(with(r("a", "b", "P")), ["b", "a", "c"]);
        // Naming itself: it stays.
        assert_eq!(with(r("b", "b", "P")), ["a", "b", "c"]);
    }
}
