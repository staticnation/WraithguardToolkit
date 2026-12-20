//! Tools that put the program's other answers together, for a quick look at a setup (Static,
//! 2026-12-18: "QoL tools"). Each one is read-only and built from the engine's and the Editor's
//! own answers, so it says what those say.

use schemars::JsonSchema;
use serde::Serialize;

use crate::engine::{self, Cache, Config, Paged, page};

// ------------------------------------------------------------------ setup_health

/// One thing to look at, as `setup_health` ranks it.
#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Issue {
    /// `error` (the game will not load right), `warning` (likely wrong) or `info` (worth knowing).
    pub severity: String,
    /// `masters`, `sort`, `rules`, `lint`, `records`, `files`, `backups` or `editor`.
    pub area: String,
    /// How many findings it stands for.
    pub count: usize,
    /// What it is, in a line.
    pub what: String,
    /// A few of the findings, as the tool that found them words them (at most 5).
    pub examples: Vec<String>,
    /// The tool that shows the rest or fixes it.
    pub next: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Health {
    pub errors: usize,
    pub warnings: usize,
    pub infos: usize,
    /// The checks run, each with what it read.
    pub checked: Vec<String>,
    /// Checks that could not run here, and why.
    pub skipped: Vec<String>,
    /// Errors first, then warnings, then the rest; the most findings first within each.
    pub issues: Paged<Issue>,
}

const EXAMPLES: usize = 5;

fn issue(severity: &str, area: &str, count: usize, what: String, examples: Vec<String>, next: &str) -> Issue {
    Issue { severity: severity.into(), area: area.into(), count, what, examples: examples.into_iter().take(EXAMPLES).collect(), next: next.into() }
}

/// One ranked list across the checks the program has: masters, the sort and its warning rules,
/// the lint, record conflicts, loose-file conflicts (`files`), backups and the Editor's queue.
/// Each check that cannot run (no rule files, a scan that fails) is named under `skipped`.
pub fn setup_health(config: &Config, cache: &Cache, files: bool, offset: Option<usize>, limit: Option<usize>) -> Result<Health, String> {
    engine::load(config)?;
    let (mut issues, mut checked, mut skipped) = (Vec::new(), Vec::new(), Vec::new());

    // Masters: missing and out-of-order ones stop the game; sizes and flags are notes.
    match engine::check_masters(config, Some("missing"), None, Some(EXAMPLES)) {
        Ok(m) => {
            checked.push(format!("masters: {} plugin(s) read", m.checked));
            let n = |k: &str| m.counts.get(k).copied().unwrap_or(0);
            let ex = |k: &str| engine::check_masters(config, Some(k), None, Some(EXAMPLES)).map(|r| r.page.items).unwrap_or_default();
            if n("missing") > 0 {
                issues.push(issue("error", "masters", n("missing"), format!("{} plugin(s) need a master the load order lacks", n("missing")), m.page.items.clone(), "check_masters"));
            }
            if n("order") > 0 {
                issues.push(issue("error", "masters", n("order"), format!("{} master(s) load after a plugin that needs them", n("order")), ex("order"), "check_masters (kind order), sort_plan"));
            }
            if n("size") > 0 {
                issues.push(issue("warning", "masters", n("size"), format!("{} plugin(s) were made against another size of a master", n("size")), ex("size"), "check_masters (kind size), sync_master_sizes"));
            }
            if n("flags") > 0 {
                issues.push(issue("info", "masters", n("flags"), format!("{} plugin(s) with a master flag note", n("flags")), ex("flags"), "check_masters (kind flags)"));
            }
        }
        Err(e) => skipped.push(format!("masters: {e}")),
    }

    // The sort and the warning rules that fire on the order the sort would give.
    match engine::sort_plan(config, None, Some(EXAMPLES)) {
        Ok(s) => {
            checked.push(format!("sort: {} plugin(s), {} mode", s.plugins, s.mode));
            if !s.already_sorted {
                let ex = s.moves.items.iter().map(|m| format!("{}: {} -> {}", m.plugin, m.from, m.to)).collect();
                issues.push(issue("warning", "sort", s.moves.total, format!("the rules would move {} plugin(s)", s.moves.total), ex, "sort_plan, apply_sort"));
            }
            if s.added.total > 0 {
                issues.push(issue("info", "sort", s.added.total, format!("the plan adds {} plugin(s) to the order", s.added.total), s.added.items.clone(), "sort_plan"));
            }
            if s.warnings.total > 0 {
                issues.push(issue("warning", "rules", s.warnings.total, format!("{} warning rule(s) fire on the sorted order", s.warnings.total), s.warnings.items.clone(), "sort_plan"));
            }
            if s.refused_rules.total > 0 {
                issues.push(issue("info", "rules", s.refused_rules.total, format!("{} rule(s) refused: they would close a cycle", s.refused_rules.total), s.refused_rules.items.clone(), "sort_plan"));
            }
        }
        Err(e) => skipped.push(format!("sort: {e}")),
    }

    // The lint (TES3lint's checks over the order).
    match engine::lint_order(config, None, Some(EXAMPLES)) {
        Ok(l) => {
            checked.push(format!("lint: {} plugin(s) scanned", l.scanned));
            if l.findings.total > 0 {
                issues.push(issue("warning", "lint", l.findings.total, format!("{} lint finding(s)", l.findings.total), l.findings.items.clone(), "lint_order"));
            }
            if l.unreadable > 0 {
                issues.push(issue("error", "lint", l.unreadable, format!("{} plugin(s) the lint could not read", l.unreadable), Vec::new(), "lint_order"));
            }
        }
        Err(e) => skipped.push(format!("lint: {e}")),
    }

    // Record conflicts: worth knowing, a patch settles them.
    match engine::conflict_summary(config, cache, None, None, None, Some(EXAMPLES)) {
        Ok(c) => {
            checked.push(format!("records: {} plugin(s), {} record(s)", c.scanned, c.records));
            if !c.unreadable.is_empty() {
                issues.push(issue("error", "records", c.unreadable.len(), format!("{} plugin(s) do not read", c.unreadable.len()), c.unreadable.clone(), "conflict_summary"));
            }
            if c.conflicting_records > 0 {
                let ex = c.busiest_plugins.iter().map(|p| format!("{}: in {}, wins {}", p.plugin, p.involved, p.wins)).collect();
                issues.push(issue("info", "records", c.conflicting_records, format!("{} record(s) are changed by two or more plugins (the busiest plugins below)", c.conflicting_records), ex, "conflict_summary, plugin_conflicts, build_patch"));
            }
        }
        Err(e) => skipped.push(format!("records: {e}")),
    }

    // Loose files two folders provide with different bytes.
    if files {
        match engine::file_conflicts(config, cache, true, None, None, None, false, None, Some(EXAMPLES)) {
            Ok(f) => {
                checked.push(format!("files: {} folder(s), {} file(s)", f.folders, f.files));
                if f.differing > 0 {
                    let ex = f.conflicts_page.items.iter().map(|r| format!("{}: {} wins", r.path, r.winner)).collect();
                    issues.push(issue("info", "files", f.differing, format!("{} loose file(s) differ between data folders", f.differing), ex, "file_conflicts, texture_compare"));
                }
            }
            Err(e) => skipped.push(format!("files: {e}")),
        }
    } else {
        skipped.push("files: left out (files: false)".into());
    }

    // Backups whose original is gone, and how many there are.
    match engine::list_backups(config, None, Some(EXAMPLES)) {
        Ok(b) => {
            let total: usize = b.kinds.values().sum();
            checked.push(format!("backups: {total} found in {} folder(s)", b.roots));
            if b.originals_missing > 0 {
                issues.push(issue("info", "backups", b.originals_missing, format!("{} backup(s) whose original is gone", b.originals_missing), Vec::new(), "list_backups, restore_backup"));
            }
            if total > 0 {
                let ex = b.kinds.iter().map(|(k, n)| format!("{k}: {n}")).collect();
                issues.push(issue("info", "backups", total, format!("{total} backup(s) kept beside the setup"), ex, "list_backups, delete_backups"));
            }
        }
        Err(e) => skipped.push(format!("backups: {e}")),
    }

    // The Editor's queue: changes not yet written into a patch.
    match crate::editor::pending_edits(config, None, Some(EXAMPLES)) {
        Ok(q) => {
            checked.push(format!("editor: {} record(s) queued", q.records));
            let n = q.records + q.references;
            if n > 0 {
                let ex = q.page.items.iter().map(|p| format!("{} {}", p.tag, p.id)).collect();
                issues.push(issue("info", "editor", n, format!("{} queued change(s) not written yet ({} record(s), {} placed object(s))", n, q.records, q.references), ex, "pending_edits, verify_edits, build_patch"));
            }
        }
        Err(e) => skipped.push(format!("editor: {e}")),
    }

    let rank = |s: &str| match s {
        "error" => 0,
        "warning" => 1,
        _ => 2,
    };
    issues.sort_by(|a, b| rank(&a.severity).cmp(&rank(&b.severity)).then(b.count.cmp(&a.count)));
    let count = |s: &str| issues.iter().filter(|i| i.severity == s).count();
    Ok(Health { errors: count("error"), warnings: count("warning"), infos: count("info"), checked, skipped, issues: page(&issues, offset, limit) })
}

// ------------------------------------------------------------------ compile_script

/// One thing the compiler or Script Edit's checks said.
#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct ScriptMessage {
    /// The line it is on (from 1; 0 when it is about the whole script).
    pub line: u64,
    /// `error`, `warning` or `info`, as the program says.
    pub level: String,
    pub message: String,
    /// `compiler` (the program's MWScript compiler) or `check` (Script Edit's notes: the game's
    /// own script bugs, unknown ids, locals other scripts read).
    pub from: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct CompiledScript {
    /// The script's id, or the dialogue response's.
    pub id: String,
    /// `script` or `result` (a dialogue response's result script).
    pub kind: String,
    /// Which text was checked: `typed` (the text given), `queued` (the Editor's queued change) or
    /// `plugin` (as the load order has it).
    pub text_from: String,
    /// A script: whether it compiles, and its bytecode's size.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compiles: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bytes: Option<u64>,
    pub errors: usize,
    pub warnings: usize,
    /// By line.
    pub messages: Vec<ScriptMessage>,
    /// A result: whether the speaker carries a script whose locals the result may read.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub speaker_script: Option<bool>,
}

/// The most text `compile_script` takes (the Construction Set's own limit is 32 KB).
pub const MAX_SCRIPT_TEXT: usize = 64 * 1024;

fn messages(v: &serde_json::Value, from: &str) -> Vec<ScriptMessage> {
    v.as_array()
        .into_iter()
        .flatten()
        .map(|m| ScriptMessage {
            line: m["line"].as_u64().unwrap_or(0),
            level: m["level"].as_str().unwrap_or("").to_string(),
            message: m["message"].as_str().unwrap_or("").to_string(),
            from: from.into(),
        })
        .collect()
}

/// A script (`script`) or a dialogue response's result script (`response`) compiled with the
/// program's MWScript compiler and checked as Script Edit checks it, without queuing anything:
/// the `text` given, else the Editor's queued text, else the load order's. Errors with lines.
pub fn compile_script(config: &Config, script: Option<&str>, response: Option<&str>, text: Option<&str>) -> Result<CompiledScript, String> {
    use serde_json::json;
    if let Some(t) = text {
        if t.len() > MAX_SCRIPT_TEXT {
            return Err(format!("text: {} bytes; at most {MAX_SCRIPT_TEXT}", t.len()));
        }
        if t.contains('\0') {
            return Err("text: holds a NUL".into());
        }
    }
    let (kind, id, mut msgs, compiles, bytes, speaker, queued) = match (script.map(str::trim).filter(|s| !s.is_empty()), response.map(str::trim).filter(|s| !s.is_empty())) {
        (Some(id), None) => {
            let mut body = json!({"tag": "SCPT", "id": id});
            if let Some(t) = text {
                body["text"] = json!(t);
            }
            let v = crate::editor::call(config, "editScript", &body).map_err(|e| {
                if e.contains("No plugin") || e.contains("not a record") || e.contains("no record") {
                    format!("{e} (a new script: make it with new_record, tag SCPT, then check it here)")
                } else {
                    e
                }
            })?;
            let mut m = messages(&v["compile"]["messages"], "compiler");
            m.extend(messages(&v["findings"], "check"));
            let id = v["id"].as_str().unwrap_or(id).to_string();
            ("script", id, m, v["compile"]["ok"].as_bool(), v["compile"]["bytes"].as_u64(), None, v["queued"].as_bool().unwrap_or(false))
        }
        (None, Some(id)) => {
            let mut body = json!({"tag": "INFO", "id": id});
            if let Some(t) = text {
                body["text"] = json!(t);
            }
            let v = crate::editor::call(config, "editResult", &body)?;
            ("result", id.to_string(), messages(&v["messages"], "compiler"), None, None, v["speaker_script"].as_bool(), false)
        }
        _ => return Err("name a script (its id) or a dialogue response (response: its id), not both".into()),
    };
    msgs.sort_by_key(|m| m.line);
    let count = |l: &str| msgs.iter().filter(|m| m.level.eq_ignore_ascii_case(l)).count();
    Ok(CompiledScript {
        id,
        kind: kind.into(),
        text_from: if text.is_some() { "typed" } else if queued { "queued" } else { "plugin" }.into(),
        compiles,
        bytes,
        errors: count("error"),
        warnings: count("warning"),
        messages: msgs,
        speaker_script: speaker,
    })
}

// ------------------------------------------------------------------ search_dialogue

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct DialogueHit {
    pub topic: String,
    /// `Topic`, `Voice`, `Greeting`, `Persuasion` or `Journal`.
    pub topic_type: String,
    /// The response's id (dialogue_response takes it with the topic; compile_script checks its result).
    pub response: String,
    /// Its text (cut at 400 characters).
    pub text: String,
    /// Who may say it, as the Editor shows it: speaker, race, class, faction, cell, the player's
    /// faction, and how many other conditions.
    pub speaker: String,
    /// Its conditions, each as a clause (`quest X >= 10`; filled in for the page).
    pub conditions: Vec<String>,
    /// The disposition it needs, a journal entry's index.
    pub disposition: serde_json::Value,
    /// The plugin whose version is used.
    pub winner: String,
    pub deleted: bool,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct DialogueFound {
    /// Topics looked through, of how many.
    pub topics_searched: usize,
    pub topics: usize,
    /// True when the search stopped at 5000 matches.
    pub capped: bool,
    pub hits: Paged<DialogueHit>,
}

const DIALOGUE_CAP: usize = 5000;
const TEXT_CUT: usize = 400;

fn cut(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { format!("{}...", s.chars().take(n).collect::<String>()) }
}

/// Whether `hay` holds `needle` (lower case already), as a whole word when `whole`.
fn holds(hay: &str, needle: &str, whole: bool) -> bool {
    let low = hay.to_lowercase();
    if !whole {
        return low.contains(needle);
    }
    let word = |c: Option<char>| c.is_some_and(|c| c.is_alphanumeric() || c == '_');
    low.match_indices(needle).any(|(i, m)| !word(low[..i].chars().next_back()) && !word(low[i + m.len()..].chars().next()))
}

/// A response's conditions (its `filters`), each as an English clause, as the dialogue map
/// writes them (`editcore::dialogue_graph::describe_filter`).
fn conditions(config: &Config, topic: &str, response: &str) -> Vec<String> {
    let Ok(v) = crate::editor::call(config, "editRecord", &serde_json::json!({"tag": "INFO", "id": response, "topic": topic})) else { return Vec::new() };
    let Some(fields) = v["fields"].as_array() else { return Vec::new() };
    let Some(filters) = fields.iter().find(|f| f["path"] == "filters").map(|f| f.get("queued").unwrap_or(&f["value"]).clone()) else { return Vec::new() };
    filters.as_array().into_iter().flatten().filter_map(editcore::dialogue_graph::describe_filter).collect()
}

/// Topics' responses searched by text, as the Editor's dialogue shows them: each match with its
/// topic, who may say it and its conditions. `topic` keeps topics whose id holds it, `kind` one
/// type of topic.
pub fn search_dialogue(config: &Config, text: &str, topic: Option<&str>, kind: Option<&str>, whole: bool, offset: Option<usize>, limit: Option<usize>) -> Result<DialogueFound, String> {
    let needle = text.trim().to_lowercase();
    if needle.chars().count() < 2 {
        return Err("text: at least two characters".into());
    }
    let kind = match kind.map(str::trim).filter(|k| !k.is_empty()) {
        None => None,
        Some(k) => Some(["Topic", "Voice", "Greeting", "Persuasion", "Journal"].into_iter().find(|t| t.eq_ignore_ascii_case(k)).ok_or_else(|| format!("kind {k:?}: Topic, Voice, Greeting, Persuasion or Journal"))?),
    };
    let topic = topic.map(|t| t.trim().to_lowercase()).filter(|t| !t.is_empty());
    let all = crate::editor::call(config, "editTopics", &serde_json::json!({}))?;
    let all: Vec<&serde_json::Value> = all.as_array().into_iter().flatten().collect();
    let wanted: Vec<(String, String)> = all
        .iter()
        .map(|t| (t["id"].as_str().unwrap_or("").to_string(), t["type"].as_str().unwrap_or("").to_string()))
        .filter(|(id, ty)| !id.is_empty() && kind.is_none_or(|k| ty.eq_ignore_ascii_case(k)) && topic.as_ref().is_none_or(|t| id.to_lowercase().contains(t)))
        .collect();
    let (mut hits, mut capped) = (Vec::new(), false);
    for (tid, ty) in &wanted {
        let Ok(v) = crate::editor::call(config, "editTopic", &serde_json::json!({"topic": tid})) else { continue };
        for r in v["responses"].as_array().into_iter().flatten() {
            let said = r["text"].as_str().unwrap_or("");
            if !holds(said, &needle, whole) {
                continue;
            }
            if hits.len() == DIALOGUE_CAP {
                capped = true;
                break;
            }
            hits.push(DialogueHit {
                topic: v["id"].as_str().unwrap_or(tid).to_string(),
                topic_type: ty.clone(),
                response: r["id"].as_str().unwrap_or("").to_string(),
                text: cut(said, TEXT_CUT),
                speaker: r["speaker"].as_str().unwrap_or("").to_string(),
                conditions: Vec::new(),
                disposition: r["disposition"].clone(),
                winner: r["winner"].as_str().unwrap_or("").to_string(),
                deleted: r["deleted"].as_bool().unwrap_or(false),
            });
        }
        if capped {
            break;
        }
    }
    let mut shown = page(&hits, offset, limit);
    for h in &mut shown.items {
        h.conditions = conditions(config, &h.topic, &h.response);
    }
    Ok(DialogueFound { topics_searched: wanted.len(), topics: all.len(), capped, hits: shown })
}

// ------------------------------------------------------------------ unused_records

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Unused {
    pub tag: String,
    pub id: String,
    /// The plugins that define it, in load order (the last one's version is used).
    pub plugins: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct UnusedRecords {
    /// The record types looked at.
    pub types: Vec<String>,
    /// How many of them nothing uses, by type.
    pub by_type: std::collections::BTreeMap<String, usize>,
    /// Where the use index is kept, and how many plugins it had to read first.
    pub index: String,
    pub indexed_now: usize,
    /// What the index cannot see.
    pub notes: Vec<String>,
    pub records: Paged<Unused>,
}

/// The record types `unused_records` looks at unless told: what a cell, an inventory, a list or a
/// script places or names.
const UNUSED_TYPES: [&str; 23] = [
    "ACTI", "ALCH", "APPA", "ARMO", "BOOK", "CLOT", "CONT", "CREA", "DOOR", "ENCH", "INGR", "LEVC", "LEVI", "LIGH", "LOCK", "MISC", "NPC_", "PROB", "REPA", "SCPT", "SPEL", "STAT", "WEAP",
];

/// Ids the game uses by name, whatever a plugin says.
fn engine_uses(id: &str) -> bool {
    let low = id.to_lowercase();
    low == "player" || low.starts_with("gold_")
}

/// The records nothing in the load order uses, from the Use Report's index (`editcore::uses`):
/// no other record names the id in a field, a cell places it, and no script or dialogue result
/// names it. The index is the one the program's Editor keeps beside the journal (built here for
/// the plugins it lacks); without a journal, one beside the scan cache. `plugin` keeps records one
/// plugin defines.
pub fn unused_records(config: &Config, tags: Option<&[String]>, plugin: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<UnusedRecords, String> {
    let l = engine::load(config)?;
    // The plugins' text read in the setup's code page, as the Editor reads it.
    crate::editor::links(config)?;
    let tags: Vec<String> = match tags {
        Some(t) if !t.is_empty() => t.iter().map(|t| t.trim().to_uppercase()).collect(),
        _ => UNUSED_TYPES.iter().map(|t| (*t).to_string()).collect(),
    };
    let mut names = Vec::new();
    for t in &tags {
        names.push(editcore::key::type_of(t).ok_or_else(|| format!("{t:?} is not a record type (four letters: NPC_, STAT, MISC ...)"))?);
    }
    let order: Vec<(String, std::path::PathBuf)> = l.cfg.plugins().into_iter().filter_map(|n| l.index.find(&n).map(|p| (n, p.to_path_buf()))).collect();
    if order.is_empty() {
        return Err("the load order has no plugin this server can read".into());
    }
    let only = plugin.map(str::trim).filter(|p| !p.is_empty());
    if let Some(p) = only
        && !order.iter().any(|(n, _)| n.eq_ignore_ascii_case(p))
    {
        return Err(format!("{p} is not in the load order (name a plugin as list_load_order lists it)"));
    }
    let path = match (config.journal.as_deref().and_then(std::path::Path::parent), config.cache.as_deref().and_then(std::path::Path::parent)) {
        (Some(dir), _) => dir.join(crate::editor::USE_INDEX_FILE),
        (None, Some(dir)) => dir.join(crate::editor::USE_INDEX_FILE),
        (None, None) => {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            config.setup.hash(&mut h);
            std::env::temp_dir().join(format!("wraithguard-mcp-use-index-{:016x}.sqlite3", h.finish()))
        }
    };
    let page_name = editcore::plugin::code_page();
    // The parser name Links gives its use index, so the program's and this one are the same file.
    let parser = if page_name.name() == "windows-1252" { "editor-use-index".to_string() } else { format!("editor-use-index-{}", page_name.name()) };
    let cache = editcore::cache::Cache::new(path.clone(), &parser, editcore::cache::MAX_BYTES);
    let paths: Vec<std::path::PathBuf> = order.iter().map(|(_, p)| p.clone()).collect();
    let missing = cache.missing_uses(&paths).len();
    let threads = std::thread::available_parallelism().map(|n| n.get().min(8)).unwrap_or(4);
    editcore::uses::index_missing(&cache, &paths, threads);
    let rows = cache.unused(&paths, &names).ok_or_else(|| format!("the use index at {} could not be read or built", path.display()))?;
    let mut grouped: Vec<Unused> = Vec::new();
    let mut at: std::collections::HashMap<(String, String), usize> = std::collections::HashMap::new();
    for (i, rtype, key) in rows {
        let tag = editcore::key::tag_of(&rtype).unwrap_or("").to_string();
        if engine_uses(&key) {
            continue;
        }
        let k = (tag.clone(), key.to_lowercase());
        match at.get(&k) {
            Some(&j) => grouped[j].plugins.push(order[i].0.clone()),
            None => {
                at.insert(k, grouped.len());
                grouped.push(Unused { tag, id: key, plugins: vec![order[i].0.clone()] });
            }
        }
    }
    if let Some(p) = only {
        grouped.retain(|u| u.plugins.iter().any(|n| n.eq_ignore_ascii_case(p)));
    }
    let mut by_type = std::collections::BTreeMap::new();
    for u in &grouped {
        *by_type.entry(u.tag.clone()).or_insert(0) += 1;
    }
    Ok(UnusedRecords {
        types: tags,
        by_type,
        index: path.display().to_string(),
        indexed_now: missing,
        notes: vec![
            "an id with a space or a dash, named only by a script, is not seen as used".into(),
            "what the game, MWSE or OpenMW Lua use by name (beyond the player and gold) is not known here".into(),
            "a record the patch makes (the Editor's queue) is not in the index".into(),
        ],
        records: page(&grouped, offset, limit),
    })
}

// ------------------------------------------------------------------ take_snapshot, compare_snapshots

/// A load order as it stood: its plugins, groundcover and data folders in order, and each
/// plugin's size and modified time.
#[derive(Clone, Debug, Default, Serialize, serde::Deserialize)]
pub struct Snapshot {
    pub name: String,
    /// When it was taken (local time, `YYYYMMDD-HHMMSS`).
    pub taken: String,
    pub content: Vec<String>,
    pub groundcover: Vec<String>,
    pub data: Vec<String>,
    /// Lower-case plugin name -> (size, modified time in ns).
    pub files: std::collections::BTreeMap<String, (u64, i128)>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct SnapshotTaken {
    pub name: String,
    pub taken: String,
    pub plugins: usize,
    pub data_folders: usize,
    /// Where snapshots are kept: a file beside the journal or the scan cache, or this server's
    /// memory (lost when it stops).
    pub kept_in: String,
    /// Every snapshot kept for this setup, oldest first.
    pub snapshots: Vec<String>,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Change {
    /// `content`, `groundcover`, `data` or `file`.
    pub section: String,
    /// `added`, `removed`, `moved` or `changed` (a plugin's file written since).
    pub kind: String,
    pub name: String,
    /// Its place before and after (from 1).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<usize>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub detail: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Compared {
    pub before: String,
    pub after: String,
    /// How many changes of each kind, by section (`content added`, `data moved` ...).
    pub counts: std::collections::BTreeMap<String, usize>,
    pub notes: Vec<String>,
    /// Plugins first, then groundcover, data folders and files written; each in the after order.
    pub changes: Paged<Change>,
}

/// The most snapshots kept for one setup (the oldest goes first).
const SNAPSHOTS_KEPT: usize = 50;
const SNAPSHOT_FILE: &str = "wraithguard_mcp_snapshots.json";

/// Snapshots kept in this server's memory, by setup: always, and the only place when no folder
/// can keep them.
static SNAPSHOTS: std::sync::Mutex<std::collections::BTreeMap<String, Vec<Snapshot>>> = std::sync::Mutex::new(std::collections::BTreeMap::new());

fn snapshot_file(config: &Config) -> Option<std::path::PathBuf> {
    if config.read_only {
        return None;
    }
    let dir = config.journal.as_deref().and_then(std::path::Path::parent).or_else(|| config.cache.as_deref().and_then(std::path::Path::parent))?;
    Some(dir.join(SNAPSHOT_FILE))
}

fn snapshots_of(config: &Config) -> Vec<Snapshot> {
    if let Some(f) = snapshot_file(config)
        && let Ok(text) = std::fs::read_to_string(&f)
        && let Ok(all) = serde_json::from_str::<std::collections::BTreeMap<String, Vec<Snapshot>>>(&text)
    {
        return all.get(&config.setup).cloned().unwrap_or_default();
    }
    SNAPSHOTS.lock().map(|m| m.get(&config.setup).cloned().unwrap_or_default()).unwrap_or_default()
}

fn good_name(name: &str) -> Result<String, String> {
    let n = name.trim();
    if n.is_empty() || n.chars().count() > 64 || n.eq_ignore_ascii_case("now") || n.contains(':') || !n.chars().all(|c| c.is_alphanumeric() || " _-.".contains(c)) {
        return Err(format!("{name:?}: a snapshot's name is 1 to 64 letters, digits, spaces, _ - or ., and not `now`"));
    }
    Ok(n.to_string())
}

/// The load order as it is now.
fn snapshot_now(config: &Config, name: &str) -> Result<Snapshot, String> {
    let l = engine::load(config)?;
    let mut files = std::collections::BTreeMap::new();
    for n in l.cfg.content.iter().chain(&l.cfg.groundcover) {
        if let Some(p) = l.index.find(n)
            && let Ok(m) = std::fs::metadata(p)
        {
            let ns = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos() as i128);
            files.insert(n.to_lowercase(), (m.len(), ns));
        }
    }
    Ok(Snapshot {
        name: name.into(),
        taken: crate::write::stamp(),
        content: l.cfg.content.clone(),
        groundcover: l.cfg.groundcover.clone(),
        data: l.cfg.data.iter().map(|d| d.to_string_lossy().into_owned()).collect(),
        files,
    })
}

/// The load order as it is now, kept under `name` (a snapshot of that name is replaced) for
/// `compare_snapshots`: before an apply_sort, a merge or a change by hand, to see after what moved.
pub fn take_snapshot(config: &Config, name: &str) -> Result<SnapshotTaken, String> {
    let name = good_name(name)?;
    let snap = snapshot_now(config, &name)?;
    let mut list = snapshots_of(config);
    list.retain(|s| !s.name.eq_ignore_ascii_case(&name));
    list.push(snap.clone());
    while list.len() > SNAPSHOTS_KEPT {
        list.remove(0);
    }
    SNAPSHOTS.lock().map_err(|_| "the snapshots are poisoned")?.insert(config.setup.clone(), list.clone());
    let mut kept_in = "this server's memory (no journal or scan cache folder, or --read-only)".to_string();
    if let Some(f) = snapshot_file(config) {
        let mut all: std::collections::BTreeMap<String, Vec<Snapshot>> = std::fs::read_to_string(&f).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        all.insert(config.setup.clone(), list.clone());
        let tmp = f.with_extension("json.tmp");
        match std::fs::write(&tmp, serde_json::to_vec(&all).unwrap_or_default()).and_then(|()| std::fs::rename(&tmp, &f)) {
            Ok(()) => kept_in = f.display().to_string(),
            Err(e) => kept_in = format!("this server's memory ({} could not be written: {e})", f.display()),
        }
    }
    Ok(SnapshotTaken {
        name,
        taken: snap.taken,
        plugins: snap.content.len(),
        data_folders: snap.data.len(),
        kept_in,
        snapshots: list.iter().map(|s| format!("{} ({})", s.name, s.taken)).collect(),
    })
}

/// The positions (in `after`) of the items both lists share that keep their order, the longest
/// run; the rest moved.
fn kept_in_order(before: &[String], after: &[String]) -> std::collections::HashSet<String> {
    let at: std::collections::HashMap<String, usize> = before.iter().enumerate().map(|(i, n)| (n.to_lowercase(), i)).collect();
    let common: Vec<(String, usize)> = after.iter().filter_map(|n| at.get(&n.to_lowercase()).map(|&i| (n.to_lowercase(), i))).collect();
    // Longest increasing subsequence of the before-places, in after order.
    let (mut tails, mut prev): (Vec<usize>, Vec<Option<usize>>) = (Vec::new(), vec![None; common.len()]);
    for (k, (_, v)) in common.iter().enumerate() {
        let pos = tails.partition_point(|&t| common[t].1 < *v);
        if pos > 0 {
            prev[k] = Some(tails[pos - 1]);
        }
        if pos == tails.len() { tails.push(k) } else { tails[pos] = k }
    }
    let mut keep = std::collections::HashSet::new();
    let mut k = tails.last().copied();
    while let Some(i) = k {
        keep.insert(common[i].0.clone());
        k = prev[i];
    }
    keep
}

fn diff_list(section: &str, before: &[String], after: &[String], out: &mut Vec<Change>) {
    let pos = |list: &[String], n: &str| list.iter().position(|x| x.eq_ignore_ascii_case(n)).map(|i| i + 1);
    let keep = kept_in_order(before, after);
    for (i, n) in after.iter().enumerate() {
        match pos(before, n) {
            None => out.push(Change { section: section.into(), kind: "added".into(), name: n.clone(), from: None, to: Some(i + 1), detail: String::new() }),
            Some(f) if !keep.contains(&n.to_lowercase()) => out.push(Change { section: section.into(), kind: "moved".into(), name: n.clone(), from: Some(f), to: Some(i + 1), detail: String::new() }),
            _ => {}
        }
    }
    for (i, n) in before.iter().enumerate() {
        if pos(after, n).is_none() {
            out.push(Change { section: section.into(), kind: "removed".into(), name: n.clone(), from: Some(i + 1), to: None, detail: String::new() });
        }
    }
}

/// A cfg backup's lines and its original's now, read alike.
fn cfg_backup(config: &Config, backup: &str) -> Result<(Snapshot, Snapshot, String), String> {
    let (found, _) = engine::backups_found(config)?;
    let b = found.iter().find(|b| b.path.to_string_lossy() == backup).ok_or_else(|| format!("{backup}: not a backup list_backups lists (pass its path as listed)"))?;
    if !b.original.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase().ends_with(".cfg")) {
        return Err(format!("{backup}: a backup of {}, not of an openmw.cfg", b.original.display()));
    }
    let tokens = ordercore::cfg::Tokens::host();
    let dir = b.original.parent().unwrap_or(std::path::Path::new("."));
    let read = |p: &std::path::Path, name: &str| -> Result<Snapshot, String> {
        let text = std::fs::read_to_string(p).map_err(|e| format!("{}: {e}", p.display()))?;
        let c = ordercore::cfg::read_text(&text, dir, &tokens);
        Ok(Snapshot { name: name.into(), content: c.content, groundcover: c.groundcover, data: c.data.iter().map(|d| d.to_string_lossy().into_owned()).collect(), ..Snapshot::default() })
    };
    let note = format!("{} as backed up against {} now: that file's own lines (a cfg the setup chains to is not in either)", b.path.display(), b.original.display());
    Ok((read(&b.path, backup)?, read(&b.original, "now")?, note))
}

/// What changed between two load orders: `before` and `after` are snapshot names (take_snapshot)
/// or `now`; `before` may also be `backup:<path>` for an openmw.cfg backup list_backups lists
/// (compared with that file now). Plugins and groundcover added, removed and moved (the fewest
/// moves that explain the new order), data folders likewise, and plugins whose file was written
/// since (size or time).
pub fn compare_snapshots(config: &Config, before: &str, after: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<Compared, String> {
    let after = after.map(str::trim).filter(|a| !a.is_empty()).unwrap_or("now");
    let saved = snapshots_of(config);
    let pick = |name: &str| -> Result<Snapshot, String> {
        if name.eq_ignore_ascii_case("now") {
            return snapshot_now(config, "now");
        }
        saved.iter().rev().find(|s| s.name.eq_ignore_ascii_case(name)).cloned().ok_or_else(|| {
            let names: Vec<&str> = saved.iter().map(|s| s.name.as_str()).collect();
            format!("no snapshot {name:?} for this setup (take_snapshot makes one; kept: {})", if names.is_empty() { "none".to_string() } else { names.join(", ") })
        })
    };
    let mut notes = Vec::new();
    let (b, a) = match before.trim().strip_prefix("backup:") {
        Some(path) => {
            if !after.eq_ignore_ascii_case("now") {
                return Err("a backup is compared with its file now: leave after out".into());
            }
            let (b, a, note) = cfg_backup(config, path.trim())?;
            notes.push(note);
            (b, a)
        }
        None => (pick(before.trim())?, pick(after)?),
    };
    let mut changes = Vec::new();
    diff_list("content", &b.content, &a.content, &mut changes);
    diff_list("groundcover", &b.groundcover, &a.groundcover, &mut changes);
    diff_list("data", &b.data, &a.data, &mut changes);
    if !b.files.is_empty() && !a.files.is_empty() {
        for n in a.content.iter().chain(&a.groundcover) {
            let k = n.to_lowercase();
            if let (Some(x), Some(y)) = (b.files.get(&k), a.files.get(&k))
                && x != y
            {
                let detail = if x.0 == y.0 { format!("written again, same size ({} bytes)", y.0) } else { format!("{} -> {} bytes", x.0, y.0) };
                changes.push(Change { section: "file".into(), kind: "changed".into(), name: n.clone(), from: None, to: None, detail });
            }
        }
    } else {
        notes.push("files written since are not compared: a backup keeps no sizes or times".into());
    }
    let mut counts = std::collections::BTreeMap::new();
    for c in &changes {
        *counts.entry(format!("{} {}", c.section, c.kind)).or_insert(0) += 1;
    }
    let label = |s: &Snapshot| if s.taken.is_empty() { s.name.clone() } else { format!("{} ({})", s.name, s.taken) };
    Ok(Compared { before: label(&b), after: label(&a), counts, notes, changes: page(&changes, offset, limit) })
}

/// A script's control flow as the Editor's Flowchart draws it (`editcore::mwscript::flowchart`).
#[derive(Debug, Serialize, JsonSchema)]
pub struct ScriptFlowchart {
    pub id: String,
    /// The chart as Mermaid flowchart text (render it, or read it: one node a statement or a branch).
    pub chart: String,
    /// Whether the text charted is a change queued in the Editor, not the load order's.
    pub queued: bool,
}

/// `script`'s flowchart: `text` when given, else the Editor's queued text, else the load order's.
pub fn script_flowchart(config: &Config, script: &str, text: Option<&str>) -> Result<ScriptFlowchart, String> {
    let id = script.trim();
    if id.is_empty() {
        return Err("name the script by its id".into());
    }
    // Text given: charted as it is (a chart needs no record), so a script not yet made charts too.
    if let Some(t) = text {
        if t.len() > MAX_SCRIPT_TEXT || t.contains('\0') {
            return Err(format!("text: at most {MAX_SCRIPT_TEXT} bytes, with no NUL"));
        }
        return Ok(ScriptFlowchart { id: id.to_string(), chart: editcore::mwscript::flowchart::flowchart(t), queued: false });
    }
    let v = crate::editor::call(config, "editScript", &serde_json::json!({"tag": "SCPT", "id": id}))?;
    let source = v["text"].as_str().ok_or("the script has no text")?;
    Ok(ScriptFlowchart {
        id: v["id"].as_str().unwrap_or(id).to_string(),
        chart: editcore::mwscript::flowchart::flowchart(source),
        queued: v["queued"].as_bool().unwrap_or(false),
    })
}
