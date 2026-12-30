//! The work of each tool, over the core crates and nothing else: no MCP types in here, so the
//! functions test, and serve over stdio and HTTP, the same. Everything here only reads; the writes are in
//! `write.rs`.
//!
//! A tool never takes a path: the setup (`--setup`), the rule files (`--rules`) and the
//! exclusion patterns (`--exclude`) are fixed when the server starts. That is the whole of
//! Phase 1's path story: nothing a model sends can name a file.

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;

use conflictcore::keycache;
use conflictcore::records::{self, Conflict};
use ordercore::inputs::PluginIndex;
use schemars::JsonSchema;
use serde::Serialize;

/// What the server was started with.
#[derive(Clone, Debug, Default)]
pub struct Config {
    /// `--setup`: an `openmw.cfg`, a `Morrowind.ini`, or `mo2:<folder>[|profile]`.
    pub setup: String,
    /// `--rules`: rule files and folders of `*.txt`, lowest priority first.
    pub rules: Vec<String>,
    /// `--exclude`: plugin-name patterns the scans leave out.
    pub exclude: Vec<String>,
    /// The inputs of the MOMW planner (`sort_plan` uses it when any is given).
    pub momw: Momw,
    /// `--cache`: the scans' SQLite cache the program keeps (`keycache::FILE`), shared with it;
    /// `None` (`--no-cache`): the server keeps its scans in memory only.
    pub cache: Option<PathBuf>,
    /// `--toml`: the customizations TOML `apply_sort` writes with `target: toml` (default the
    /// `--customizations` file).
    pub toml: Option<String>,
    /// `--user-rules`: the user's own rule file `append_user_rule` appends to.
    pub user_rules: Option<String>,
    /// `--read-only`: every tool that writes refuses.
    pub read_only: bool,
    /// `--journal`: the Editor's queue, shared with the program's Editor
    /// (`wraithguard_patch_journal.json`); `None` (`--no-journal`): kept in memory.
    pub journal: Option<PathBuf>,
    /// `--optimize-out`: the folder `mesh_optimize` writes its copies into (the program's Mesh
    /// optimizer's "Write into"); `None`: it only measures.
    pub optimize_out: Option<PathBuf>,
    /// `--repair-out`: the folder `mesh_check` writes its repaired copies into (Check meshes'
    /// "Write into"); `None`: it only checks.
    pub repair_out: Option<PathBuf>,
    /// `--saves`: OpenMW's saves folder (`saves`, one folder per character), which `list_saves`
    /// lists and `save_check` reads; `None`: no save can be read.
    pub saves: Option<PathBuf>,
}

/// What the CLI's default (MOMW) sort reads besides the rules, named once at start.
#[derive(Clone, Debug, Default)]
pub struct Momw {
    /// `--customizations`: a `momw-customizations.toml` the subset is derived from.
    pub customizations: Option<String>,
    /// `--subset NAME` (repeatable): the user's own plugins.
    pub subset: Vec<String>,
    /// `--subset-file`: a file listing them.
    pub subset_file: Option<String>,
    /// `--subset-from-cfg`.
    pub subset_from_cfg: bool,
    /// `--plugin-order-yml`: MOMW's curated list.
    pub plugin_order_yml: Option<String>,
    /// `--list-name`.
    pub list_name: Option<String>,
    /// `--data-paths-cache`: where `fetch_data_paths` caches the list's data paths (and the planner
    /// reads them from).
    pub data_paths_cache: Option<String>,
}

impl Momw {
    /// Whether any input that asks for the MOMW planner was given.
    pub fn asked(&self) -> bool {
        self.customizations.is_some()
            || !self.subset.is_empty()
            || self.subset_file.is_some()
            || self.subset_from_cfg
            || self.plugin_order_yml.is_some()
    }
}

/// The largest page any tool returns, whatever `limit` says.
pub const MAX_LIMIT: usize = 500;
/// The page a tool returns when `limit` is not given.
pub const DEFAULT_LIMIT: usize = 100;
/// How many of a short free-text list (notes, cycles) a response carries at most.
const SHORT_CAP: usize = 100;

/// One page of a list, and where the next one starts.
#[derive(Debug, Serialize, JsonSchema)]
pub struct Paged<T> {
    /// How many there are in all.
    pub total: usize,
    /// Where this page starts (0-based).
    pub offset: usize,
    /// `offset` for the next page; absent on the last.
    pub next_offset: Option<usize>,
    /// The page.
    pub items: Vec<T>,
}

/// `items[offset..offset+limit]`, with `limit` defaulted and capped.
pub fn page<T: Clone>(items: &[T], offset: Option<usize>, limit: Option<usize>) -> Paged<T> {
    let offset = offset.unwrap_or(0).min(items.len());
    let limit = limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
    let end = (offset + limit).min(items.len());
    Paged {
        total: items.len(),
        offset,
        next_offset: (end < items.len()).then_some(end),
        items: items[offset..end].to_vec(),
    }
}

/// A short list, cut at [`SHORT_CAP`] and said to be.
#[derive(Debug, Serialize, JsonSchema)]
pub struct Capped {
    pub total: usize,
    pub truncated: bool,
    pub items: Vec<String>,
}

pub(crate) fn capped(items: Vec<String>) -> Capped {
    let total = items.len();
    Capped { total, truncated: total > SHORT_CAP, items: items.into_iter().take(SHORT_CAP).collect() }
}

// ------------------------------------------------------------------ the setup

/// The setup read: its plugins, and where they are.
pub(crate) struct Loaded {
    pub(crate) kind: &'static str,
    pub(crate) cfg: ordercore::cfg::OpenmwCfg,
    pub(crate) index: PluginIndex,
}

/// The load order as last read, shared by every tool call (and, over HTTP, every client) while
/// the files it came from are as they were: one immutable snapshot, read again only when one of
/// them changes. Listing a thousand data folders for every call is what it saves.
struct Snapshot {
    setup: String,
    stamp: Vec<(PathBuf, u64, u64)>,
    loaded: Arc<Loaded>,
}

static SNAPSHOT: Mutex<Option<Snapshot>> = Mutex::new(None);

/// What a snapshot was read from, as it is now: the cfgs (an MO2 profile's whole folder, whose
/// lists say which mods and plugins), the data folders (a plugin added or removed changes its
/// folder) and each plugin's file (a Morrowind.ini install loads by the plugins' dates).
fn snapshot_stamp(l: &Loaded) -> Vec<(PathBuf, u64, u64)> {
    let mut paths: Vec<PathBuf> = l.cfg.files.clone();
    if l.kind == "mo2" {
        for f in &l.cfg.files {
            if let Some(Ok(entries)) = f.parent().map(std::fs::read_dir) {
                paths.extend(entries.flatten().map(|e| e.path()).filter(|p| p.is_file()));
            }
        }
    }
    paths.extend(l.cfg.data.iter().cloned());
    paths.extend(l.cfg.plugins().iter().filter_map(|n| l.index.find(n)).map(std::path::Path::to_path_buf));
    paths.sort();
    paths.dedup();
    paths
        .into_iter()
        .map(|p| {
            let (t, n) = mtime_len(&p);
            (p, t, n)
        })
        .collect()
}

pub(crate) fn load(config: &Config) -> Result<Arc<Loaded>, String> {
    if config.setup.trim().is_empty() {
        return Err("the server was started without --setup".into());
    }
    {
        let held = SNAPSHOT.lock().map_err(|_| "the load order snapshot is poisoned")?;
        if let Some(s) = held.as_ref().filter(|s| s.setup == config.setup)
            && snapshot_stamp(&s.loaded) == s.stamp
        {
            return Ok(s.loaded.clone());
        }
    }
    let loaded = Arc::new(read_setup(config)?);
    let stamp = snapshot_stamp(&loaded);
    *SNAPSHOT.lock().map_err(|_| "the load order snapshot is poisoned")? =
        Some(Snapshot { setup: config.setup.clone(), stamp, loaded: loaded.clone() });
    Ok(loaded)
}

/// The setup read from disk: the cfg (and those it chains), and where each plugin is.
fn read_setup(config: &Config) -> Result<Loaded, String> {
    let kind = ordercore::install::spec(&config.setup).kind.name();
    let cfg = ordercore::install::read(&config.setup)?;
    let dirs: Vec<String> = cfg.data.iter().map(|d| d.to_string_lossy().into_owned()).collect();
    let index = PluginIndex::build(&dirs);
    Ok(Loaded { kind, cfg, index })
}

pub(crate) fn need_rules(config: &Config) -> Result<(), String> {
    if config.rules.is_empty() {
        Err("the server was started without --rules, so there is nothing to sort by".into())
    } else {
        Ok(())
    }
}

// ------------------------------------------------------------------ list_load_order

#[derive(Debug, Serialize, JsonSchema)]
pub struct LoadOrder {
    /// What the setup is: `OpenMW`, `MO2` or `Morrowind.ini` (as the program names it).
    pub setup_kind: String,
    /// How many of each section there are.
    pub counts: BTreeMap<String, usize>,
    /// Which section `page` is of.
    pub section: String,
    /// The section's entries, in load order (content, groundcover) or priority order (data).
    pub page: Paged<String>,
    /// The cfg's own complaints (lines it could not follow), cut at 100.
    pub warnings: Capped,
    /// The code page the plugins' text is in, where a cfg sets one.
    pub encoding: Option<String>,
}

pub fn list_load_order(config: &Config, section: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<LoadOrder, String> {
    let l = load(config)?;
    let strings = |v: &[PathBuf]| v.iter().map(|p| p.to_string_lossy().into_owned()).collect::<Vec<_>>();
    let section = section.unwrap_or("content");
    let items: Vec<String> = match section {
        "content" => l.cfg.content.clone(),
        "groundcover" => l.cfg.groundcover.clone(),
        "data" => strings(&l.cfg.data),
        "missing_data" => strings(&l.cfg.missing_data),
        "archives" => l.cfg.archives.clone(),
        other => return Err(format!("unknown section {other:?}: content, groundcover, data, missing_data or archives")),
    };
    let counts = BTreeMap::from([
        ("content".to_string(), l.cfg.content.len()),
        ("groundcover".to_string(), l.cfg.groundcover.len()),
        ("data".to_string(), l.cfg.data.len()),
        ("missing_data".to_string(), l.cfg.missing_data.len()),
        ("archives".to_string(), l.cfg.archives.len()),
    ]);
    Ok(LoadOrder {
        setup_kind: l.kind.to_string(),
        counts,
        section: section.to_string(),
        page: page(&items, offset, limit),
        warnings: capped(l.cfg.warnings.clone()),
        encoding: l.cfg.encoding.clone(),
    })
}

// ------------------------------------------------------------------ sort_plan

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct Move {
    pub plugin: String,
    /// Its place now, from 1.
    pub from: usize,
    /// The place the rules give it, from 1.
    pub to: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct SortPlan {
    /// `plain` (the whole order by the rules alone) or `momw` (the user's plugins sorted into
    /// the curated order, as the CLI's default does).
    pub mode: String,
    /// How many plugins the plan has in all.
    pub plugins: usize,
    /// True when the rules change nothing.
    pub already_sorted: bool,
    /// The plugins that move, biggest jumps first. `from` is the place in the cfg now and `to`
    /// the place in the plan (which, in `momw` mode, counts the plugins it adds).
    pub moves: Paged<Move>,
    /// `momw` mode: plugins the plan adds to the cfg's order, as `"<place> <name>"`.
    pub added: Capped,
    /// Rules refused because they would close a cycle, as `"A before B"` (`plain` mode).
    pub refused_rules: Capped,
    /// What the rule files said along the way (`plain` mode).
    pub notes: Capped,
    /// The warning rules ([Note], [Requires], [Conflict], [Patch]) that fire on the planned order;
    /// `momw` mode also MOMW's list and the master check.
    pub warnings: Capped,
    /// Always true: this tool writes nothing.
    pub read_only: bool,
}

pub fn sort_plan(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<SortPlan, String> {
    need_rules(config)?;
    if config.momw.asked() {
        return sort_plan_momw(config, offset, limit);
    }
    let l = load(config)?;
    let find = |n: &str| l.index.find(n).map(std::path::Path::to_path_buf);
    let got = ordercore::plain::sort(&l.cfg.content, &config.rules, &find)?;
    let mut moves: Vec<Move> = got.moved.iter().map(|(p, from, to)| Move { plugin: p.clone(), from: *from, to: *to }).collect();
    moves.sort_by_key(|m| std::cmp::Reverse(m.from.abs_diff(m.to)));
    // The warning rules ([Note], [Requires], [Conflict], [Patch]) that fire on the sorted order,
    // as the MOMW plan reports them (`check_predicates`): reported, never enforced.
    let warnings = match ordercore::plan::load_rules_raw_text(&config.rules) {
        Ok(text) => ordercore::predicates::check_predicates(&text, &got.order, &BTreeMap::new(), &l.index)
            .unwrap_or_else(|_| vec!["the warning rules hold a form that is not read here: none checked".into()]),
        Err(_) => vec!["a rule file could not be read again for its warning rules: none checked".into()],
    };
    Ok(SortPlan {
        mode: "plain".into(),
        plugins: got.order.len(),
        already_sorted: got.moved.is_empty(),
        moves: page(&moves, offset, limit),
        added: capped(Vec::new()),
        refused_rules: capped(got.conflicts.iter().map(|(a, b)| format!("{a} before {b}")).collect()),
        notes: capped(got.notes.clone()),
        warnings: capped(warnings),
        read_only: true,
    })
}

/// The CLI's default sort (`plan::compute_plan`) over the setup, with the inputs named at start.
pub(crate) fn momw_plan(config: &Config) -> Result<ordercore::plan::Computed, String> {
    momw_plan_with(config, false)
}

/// [`momw_plan`], with the data= lines sorted into the order their plugins load when
/// `sort_data_paths` (the Load order page's "Sort data paths": `PlanArgs::sort_data_paths`, which
/// fills the plan's `data_result` that an export then writes).
pub(crate) fn momw_plan_with(config: &Config, sort_data_paths: bool) -> Result<ordercore::plan::Computed, String> {
    use ordercore::plan::{self, PlanArgs, PlanError};
    if ordercore::install::spec(&config.setup).kind != ordercore::install::Kind::Openmw {
        return Err("the MOMW planner reads an openmw.cfg: start the server with --setup <openmw.cfg>".into());
    }
    let m = &config.momw;
    let args = PlanArgs {
        cfg: config.setup.clone(),
        customizations: m.customizations.clone(),
        subset: m.subset.clone(),
        subset_file: m.subset_file.clone(),
        subset_from_cfg: m.subset_from_cfg,
        plugin_order_yml: m.plugin_order_yml.clone(),
        list_name: m.list_name.clone(),
        data_paths_cache: m.data_paths_cache.clone(),
        rules: config.rules.clone(),
        sort_data_paths,
        ..PlanArgs::default()
    };
    match plan::compute_plan(&args) {
        Ok(g) => Ok(g),
        Err(PlanError::Refused { message, .. }) => Err(message),
        Err(PlanError::Unsupported) => {
            Err("this setup holds something the sort does not read: a file that is not UTF-8, or one that could not be opened".into())
        }
    }
}

/// The CLI's default sort (`plan::compute_plan`), computed and not exported.
fn sort_plan_momw(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<SortPlan, String> {
    let got = momw_plan(config)?;
    let before = ordercore::install::read(&config.setup)?.content;
    let after: &[String] = if got.sorted && !got.plan.final_order.is_empty() { &got.plan.final_order } else { &before };
    let key = |n: &str| n.to_lowercase();
    let was: std::collections::HashMap<String, usize> = before.iter().enumerate().map(|(i, n)| (key(n), i)).collect();
    // The plugins the cfg has that the plan keeps, in each order: a plugin moved when its place
    // among those differs (plugins the plan adds shift everyone, and are not a move).
    let kept_before: Vec<&String> = before.iter().filter(|n| after.iter().any(|a| key(a) == key(n))).collect();
    let rank_before: std::collections::HashMap<String, usize> = kept_before.iter().enumerate().map(|(i, n)| (key(n), i)).collect();
    let mut moves = Vec::new();
    let mut added = Vec::new();
    let mut rank_after = 0usize;
    for (i, n) in after.iter().enumerate() {
        match was.get(&key(n)) {
            None => added.push(format!("{} {n}", i + 1)),
            Some(&from) => {
                if rank_before.get(&key(n)) != Some(&rank_after) {
                    moves.push(Move { plugin: n.clone(), from: from + 1, to: i + 1 });
                }
                rank_after += 1;
            }
        }
    }
    moves.sort_by_key(|m| std::cmp::Reverse(m.from.abs_diff(m.to)));
    let mut warnings: Vec<String> = Vec::new();
    warnings.extend(got.predicate_warnings.iter().cloned());
    warnings.extend(got.yml_warnings.iter().cloned());
    warnings.extend(got.master_warnings.iter().cloned());
    Ok(SortPlan {
        mode: "momw".into(),
        plugins: after.len(),
        already_sorted: moves.is_empty() && added.is_empty(),
        moves: page(&moves, offset, limit),
        added: capped(added),
        refused_rules: capped(Vec::new()),
        notes: capped(Vec::new()),
        warnings: capped(warnings),
        read_only: true,
    })
}

// ------------------------------------------------------------------ lint_order

#[derive(Debug, Serialize, JsonSchema)]
pub struct LintResult {
    pub scanned: usize,
    pub unreadable: usize,
    pub interior_cells: usize,
    pub pathgrids: usize,
    /// How many plugins the exclusion patterns left out.
    pub excluded: usize,
    /// The findings, each as the lint words it (may span lines).
    pub findings: Paged<String>,
}

pub fn lint_order(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<LintResult, String> {
    let l = load(config)?;
    let (order, excluded) = records::filter_plugins(&l.cfg.content, &config.exclude);
    let find = records::in_index(&l.index);
    let threads = std::thread::available_parallelism().map(|n| n.get().min(8)).unwrap_or(4);
    let (warnings, st) = toolscore::lint::lint_order(&order, &find, &order, &BTreeMap::new(), threads);
    Ok(LintResult {
        scanned: st.scanned,
        unreadable: st.unreadable,
        interior_cells: st.interior_cells,
        pathgrids: st.pathgrids,
        excluded: excluded.len(),
        findings: page(&warnings, offset, limit),
    })
}

// ------------------------------------------------------------------ conflict_summary

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct ConflictRow {
    /// The record type (four letters).
    pub record_type: String,
    pub id: String,
    /// Every plugin that has the record, in load order.
    pub plugins: Vec<String>,
    /// The one whose version loads.
    pub winner: String,
    /// The plugins that delete it.
    pub deleted_by: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct PluginTally {
    pub plugin: String,
    /// Conflicting records it is in.
    pub involved: usize,
    /// Of those, how many it wins.
    pub wins: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct ConflictSummary {
    pub scanned: usize,
    pub unreadable: Vec<String>,
    pub records: usize,
    /// Records in two or more plugins.
    pub conflicting_records: usize,
    /// How many of the conflicts match the filters (the length of `conflicts`' total).
    pub matching: usize,
    /// The plugins in the most conflicts, most first (all conflicts, not only the filtered).
    pub busiest_plugins: Vec<PluginTally>,
    /// The conflicts that match, a page.
    pub conflicts: Paged<ConflictRow>,
    /// True when this answer came from the last scan, the files being as they were.
    pub from_cache: bool,
}

/// What the record scan answers, kept while the files are as they were.
pub struct Scanned {
    stamp: Vec<(String, u64, u64)>,
    /// Every record and the plugins that touch it (the cell coverage reads it).
    scan: records::Scan,
    /// Each scanned plugin's file (a record's diff reads the plugins from these).
    paths: HashMap<String, PathBuf>,
    list: Vec<Conflict>,
    stats: records::Stats,
}

/// What the scans keep, each while the files it read are as they were, so paging through an
/// answer does not read every plugin again.
///
/// Beside them, `shared`: the scans' SQLite cache the program keeps beside itself
/// (`conflictcore::keycache`). A plugin either of them has read is a lookup for the other, a
/// record's diff is a seek, and each one's last scan report is the other's to read.
#[derive(Default)]
pub struct Cache {
    records: Mutex<Option<Arc<Scanned>>>,
    files: Mutex<Option<Arc<FilesScanned>>>,
    journal: Mutex<Option<Arc<JournalScanned>>>,
    /// The opened install the Preview tools read (`preview`).
    pub(crate) preview: Mutex<Option<Arc<crate::preview::Install>>>,
    shared: Option<editcore::cache::Cache>,
}

/// Who the reports this server keeps say made them.
const BY: &str = "wraithguard-mcp";

impl Cache {
    /// The caches, with the shared one at `shared` (opened when first used; a cache that cannot
    /// be had is only a miss).
    pub fn new(shared: Option<PathBuf>) -> Cache {
        Cache { shared: shared.map(|p| keycache::open(p, Box::new(|m| eprintln!("wraithguard-mcp: {m}")))), ..Cache::default() }
    }

    pub(crate) fn shared(&self) -> Option<&editcore::cache::Cache> {
        self.shared.as_ref()
    }
}

/// The plugins the record scan reads, as the program's Conflicts page does: the plugins and
/// groundcover (`OpenmwCfg::plugins`), less the exclusions. Both name the same plugins, so the
/// shared cache's reports match.
fn scan_order(l: &Loaded, config: &Config) -> (Vec<String>, Vec<String>) {
    records::filter_plugins(&l.cfg.plugins(), &config.exclude)
}

/// [`keycache::records_signature`] of the load order as it now is.
fn records_signature(l: &Loaded, order: &[String]) -> Option<String> {
    let paths: HashMap<String, PathBuf> = order.iter().filter_map(|n| Some((n.clone(), l.index.find(n)?.to_path_buf()))).collect();
    keycache::records_signature(order, &paths)
}

fn held<T>(slot: &Mutex<Option<Arc<T>>>) -> Result<Option<Arc<T>>, String> {
    Ok(slot.lock().map_err(|_| "the scan cache is poisoned")?.clone())
}

fn keep<T>(slot: &Mutex<Option<Arc<T>>>, value: Arc<T>) -> Result<(), String> {
    *slot.lock().map_err(|_| "the scan cache is poisoned")? = Some(value);
    Ok(())
}

fn mtime_len(p: &std::path::Path) -> (u64, u64) {
    std::fs::metadata(p)
        .map(|m| (m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos() as u64), m.len()))
        .unwrap_or((0, 0))
}

/// The files as they are now: the cfgs' size and modified time, and each of `order`'s plugins'.
fn plugin_stamp(l: &Loaded, order: &[String]) -> Vec<(String, u64, u64)> {
    let mut stamp: Vec<(String, u64, u64)> = Vec::new();
    for f in &l.cfg.files {
        let (m, n) = mtime_len(f);
        stamp.push((f.to_string_lossy().into_owned(), m, n));
    }
    for name in order {
        let (m, n) = l.index.find(name).map_or((0, 0), mtime_len);
        stamp.push((name.clone(), m, n));
    }
    stamp
}

/// The record scan of the load order (exclusions left out), from the cache while the plugins
/// and cfgs are unchanged; `true` with it when it came from there.
fn record_scan(config: &Config, cache: &Cache) -> Result<(Arc<Scanned>, bool), String> {
    let l = load(config)?;
    let (order, _excluded) = scan_order(&l, config);
    let stamp = plugin_stamp(&l, &order);
    if let Some(s) = held(&cache.records)?
        && s.stamp == stamp
    {
        return Ok((s, true));
    }
    let find = records::in_index(&l.index);
    let scan = records::scan_touch(&order, &find, &keycache::cached_keys(cache.shared()));
    let (list, stats) = records::conflicts(&scan, &order);
    let paths: HashMap<String, PathBuf> = scan.paths.iter().map(|(n, p)| (n.clone(), PathBuf::from(p))).collect();
    if let (Some(c), Some(sig)) = (cache.shared(), keycache::records_signature(&order, &paths)) {
        keycache::put_last(c, keycache::Last::Records, &sig, BY, &records::report(&list, &stats, false, keycache::LAST_LISTED));
    }
    let s = Arc::new(Scanned { stamp, scan, paths, list, stats });
    keep(&cache.records, s.clone())?;
    Ok((s, false))
}

/// Whether a record's type (`rtype`, as the scan names it: `Npc`, `Cell`, `Landscape`) is the
/// one asked for, by that name or by its four-letter tag (`NPC_`, `npc`, `LAND`), any case.
pub fn type_matches(rtype: &str, asked: &str) -> bool {
    let asked = asked.trim();
    rtype.eq_ignore_ascii_case(asked)
        || editcore::key::type_of(asked).is_some_and(|t| t.eq_ignore_ascii_case(rtype))
}

pub fn conflict_summary(
    config: &Config,
    cache: &Cache,
    plugin: Option<&str>,
    record_type: Option<&str>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<ConflictSummary, String> {
    let (scan, from_cache) = record_scan(config, cache)?;

    let mut tally: BTreeMap<&str, (usize, usize)> = BTreeMap::new();
    for c in &scan.list {
        for p in &c.plugins {
            tally.entry(p.as_str()).or_default().0 += 1;
        }
        tally.entry(c.winner.as_str()).or_default().1 += 1;
    }
    let mut busiest: Vec<PluginTally> =
        tally.into_iter().map(|(p, (i, w))| PluginTally { plugin: p.to_string(), involved: i, wins: w }).collect();
    busiest.sort_by(|a, b| b.involved.cmp(&a.involved).then_with(|| a.plugin.cmp(&b.plugin)));
    busiest.truncate(25);

    let want_plugin = plugin.map(str::to_lowercase);
    let rows: Vec<ConflictRow> = scan
        .list
        .iter()
        .filter(|c| want_plugin.as_ref().is_none_or(|w| c.plugins.iter().any(|p| p.to_lowercase() == *w)))
        .filter(|c| record_type.is_none_or(|t| type_matches(&c.rtype, t)))
        .map(|c| ConflictRow {
            record_type: c.rtype.clone(),
            id: c.id.clone(),
            plugins: c.plugins.clone(),
            winner: c.winner.clone(),
            deleted_by: c.deleted_by.clone(),
        })
        .collect();
    Ok(ConflictSummary {
        scanned: scan.stats.scanned,
        unreadable: scan.stats.unreadable.iter().take(SHORT_CAP).cloned().collect(),
        records: scan.stats.records,
        conflicting_records: scan.stats.found,
        matching: rows.len(),
        busiest_plugins: busiest,
        conflicts: page(&rows, offset, limit),
        from_cache,
    })
}

// ------------------------------------------------------------------ check_masters

#[derive(Debug, Serialize, JsonSchema)]
pub struct MasterReport {
    /// How many plugin files were read (0: the data folders are not reachable from here).
    pub checked: usize,
    /// How many findings of each kind: `missing`, `order`, `size`, `flags`.
    pub counts: BTreeMap<String, usize>,
    /// Which list `page` is of.
    pub kind: String,
    /// The findings of that kind, each as the program words it.
    pub page: Paged<String>,
    /// The plugins behind the missing and out-of-order masters.
    pub problem_plugins: Capped,
}

pub fn check_masters(config: &Config, kind: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> Result<MasterReport, String> {
    let l = load(config)?;
    let got = ordercore::inputs::check_missing_masters(&l.cfg.content, &l.index, &std::collections::HashMap::new());
    let kind = kind.unwrap_or("problems");
    let items: Vec<String> = match kind {
        "problems" => got.missing.iter().chain(&got.order_problems).cloned().collect(),
        "missing" => got.missing.clone(),
        "order" => got.order_problems.clone(),
        "size" => got.size_notes.clone(),
        "flags" => got.flag_notes.clone(),
        other => return Err(format!("unknown kind {other:?}: problems, missing, order, size or flags")),
    };
    let counts = BTreeMap::from([
        ("missing".to_string(), got.missing.len()),
        ("order".to_string(), got.order_problems.len()),
        ("size".to_string(), got.size_notes.len()),
        ("flags".to_string(), got.flag_notes.len()),
    ]);
    Ok(MasterReport {
        checked: got.checked,
        counts,
        kind: kind.to_string(),
        page: page(&items, offset, limit),
        problem_plugins: capped(got.problem_plugins),
    })
}

// ------------------------------------------------------------------ explain_position

#[derive(Debug, Serialize, JsonSchema)]
pub struct MasterAt {
    pub name: String,
    /// Its place in the load order (from 1), or absent when it is not in it.
    pub position: Option<usize>,
    /// True when it loads after the plugin (it must load first).
    pub loads_after: bool,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct RuleHit {
    /// The rule file's name.
    pub file: String,
    /// The line its header is on.
    pub line: usize,
    /// `order`, `nearstart` or `nearend`.
    pub kind: String,
    /// The block's names, as written (cut at 25).
    pub names: Vec<String>,
    /// Installed plugins the block puts before this one, nearest first (cut at 25).
    pub before: Vec<String>,
    /// Installed plugins the block puts after this one, nearest first (cut at 25).
    pub after: Vec<String>,
    /// Of those, the ones the current order has on the wrong side: the rule is not met.
    pub broken: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Explanation {
    /// The plugin, as the cfg spells it.
    pub plugin: String,
    /// Its place in the load order now (from 1), of `of`.
    pub position: usize,
    pub of: usize,
    /// Its place in the plain mlox plan (from 1); absent without `--rules`.
    pub plain_plan_position: Option<usize>,
    /// The plugin the plain plan puts just before it.
    pub plain_plan_previous: Option<String>,
    /// The plugin the plain plan puts just after it.
    pub plain_plan_next: Option<String>,
    /// The masters its header lists and where each loads.
    pub masters: Vec<MasterAt>,
    /// Rule blocks that name it.
    pub rules: Paged<RuleHit>,
    /// Anything worth knowing about how this answer was made.
    pub notes: Vec<String>,
}

fn cut(v: &[String]) -> Vec<String> {
    v.iter().take(25).cloned().collect()
}

pub fn explain_position(config: &Config, plugin: &str, offset: Option<usize>, limit: Option<usize>) -> Result<Explanation, String> {
    let l = load(config)?;
    let order = &l.cfg.content;
    let at = order
        .iter()
        .position(|n| n.eq_ignore_ascii_case(plugin.trim()))
        .ok_or_else(|| format!("{plugin:?} is not in the load order (list_load_order shows it)"))?;
    let name = order[at].clone();
    let mut notes = Vec::new();

    let masters = match l.index.find(&name) {
        Some(path) => ordercore::why::masters_at(path, order)
            .into_iter()
            .map(|m| MasterAt { loads_after: m.at.is_some_and(|p| p > at), position: m.at.map(|p| p + 1), name: m.name })
            .collect(),
        None => {
            notes.push("the plugin's file was not found in the data folders, so its masters are not listed".to_string());
            Vec::new()
        }
    };

    let (mut plan_pos, mut prev, mut next) = (None, None, None);
    let mut hits: Vec<RuleHit> = Vec::new();
    if config.rules.is_empty() {
        notes.push("the server was started without --rules: no rule blocks and no plan position".to_string());
    } else {
        let files = ordercore::why::read_rule_files(&config.rules);
        hits = ordercore::why::rule_hits(&name, order, &files)
            .into_iter()
            .map(|h| RuleHit {
                file: h.file,
                line: h.line,
                kind: h.kind.to_string(),
                names: cut(&h.names),
                before: cut(&h.before),
                after: cut(&h.after),
                broken: cut(&h.broken),
            })
            .collect();
        let find = |n: &str| l.index.find(n).map(std::path::Path::to_path_buf);
        match ordercore::plain::sort(order, &config.rules, &find) {
            Ok(got) => {
                if let Some(i) = got.order.iter().position(|n| n.eq_ignore_ascii_case(&name)) {
                    plan_pos = Some(i + 1);
                    prev = i.checked_sub(1).map(|j| got.order[j].clone());
                    next = got.order.get(i + 1).cloned();
                }
            }
            Err(e) => notes.push(format!("the plain plan could not be made: {e}")),
        }
    }
    Ok(Explanation {
        plugin: name,
        position: at + 1,
        of: order.len(),
        plain_plan_position: plan_pos,
        plain_plan_previous: prev,
        plain_plan_next: next,
        masters,
        rules: page(&hits, offset, limit),
        notes,
    })
}

// ------------------------------------------------------------------ record_diff

/// How long one field's value may be in an answer before it is cut.
const VALUE_CAP: usize = 400;

/// A value as JSON text, cut at [`VALUE_CAP`] characters (ending `…` when it was).
pub(crate) fn value_text(v: &serde_json::Value) -> String {
    let t = v.to_string();
    match t.char_indices().nth(VALUE_CAP) {
        Some((at, _)) => format!("{}…", &t[..at]),
        None => t,
    }
}

/// `ConflictAll` in words.
fn all_name(a: conflictcore::fields::ConflictAll) -> &'static str {
    use conflictcore::fields::ConflictAll;
    match a {
        ConflictAll::Unknown => "unknown",
        ConflictAll::OnlyOne => "only one",
        ConflictAll::NoConflict => "no conflict",
        ConflictAll::OverrideBenign => "override, benign",
        ConflictAll::Conflict => "conflict",
    }
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct PluginVersion {
    pub plugin: String,
    /// False when its version of the record could not be read (its fields are then absent).
    pub read: bool,
    /// What it does to the record overall, its worst field: `master`, `identical to master`,
    /// `override, wins`, `conflict, wins`, `conflict, loses`, `deleted` and so on.
    pub status: String,
    /// True when it deletes the record.
    pub deletes: bool,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct FieldRow {
    /// The field as a dotted path into the record (`data.health`, `inventory`); lists are one value.
    pub field: String,
    /// True when the plugins' values differ, or some plugin lacks the field.
    pub differs: bool,
    /// What is happening to the field: `only one`, `no conflict`, `override, benign` or `conflict`.
    pub verdict: String,
    /// Each plugin's value as JSON text, in the order of `plugins` (null: that plugin lacks the
    /// field). Values over 400 characters are cut and end with `…`.
    pub values: Vec<Option<String>>,
    /// Each plugin's status for this field, in the same order.
    pub status: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct RecordDiff {
    /// The record type as the scan names it (`Npc`, `Cell`, `Landscape`).
    pub record_type: String,
    pub id: String,
    /// Every plugin that has the record, in load order, with what each does to it.
    pub plugins: Vec<PluginVersion>,
    /// The one whose version loads.
    pub winner: String,
    /// The record's verdict, its worst field's.
    pub verdict: String,
    /// How many fields the versions have between them, and how many of those differ.
    pub fields_total: usize,
    pub fields_differing: usize,
    /// The fields, in the record's order: the differing ones only unless `all_fields` was asked.
    pub fields: Paged<FieldRow>,
    /// True when the conflict list came from the last scan, the files being as they were.
    pub from_cache: bool,
}

/// One conflicting record's fields across the plugins that define it (the Conflicts page's
/// `conflicts_fields`): which differ, each plugin's value, and what each plugin is doing.
pub fn record_diff(
    config: &Config,
    cache: &Cache,
    record_type: &str,
    id: &str,
    all_fields: bool,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<RecordDiff, String> {
    use conflictcore::fields::{conflict_all, conflict_this, diff, worst_all, worst_this};
    let (scan, from_cache) = record_scan(config, cache)?;
    let want = records::fold_id(id.trim());
    let c = match scan.list.iter().find(|c| type_matches(&c.rtype, record_type) && records::fold_id(&c.id) == want) {
        Some(c) => c,
        None => {
            let single = scan.scan.touched.iter().find(|t| type_matches(&t.rtype, record_type) && records::fold_id(&t.id) == want);
            return Err(match single {
                Some(t) => format!("only {} has that record, so it is not a conflict", t.hits.first().map_or("one plugin", |h| h.0.as_str())),
                None => "no plugin of the load order has that record (conflict_summary lists the conflicts)".to_string(),
            });
        }
    };
    let records: Vec<Option<serde_json::Value>> = std::thread::scope(|s| {
        let jobs: Vec<_> = c
            .plugins
            .iter()
            .map(|p| {
                let path = scan.paths.get(p).cloned();
                s.spawn(move || path.and_then(|p| keycache::record_at(cache.shared(), &p, &c.rtype, &c.id)))
            })
            .collect();
        jobs.into_iter().map(|j| j.join().ok().flatten()).collect()
    });
    let versions: Vec<(String, Option<&serde_json::Value>)> = c.plugins.iter().cloned().zip(records.iter().map(Option::as_ref)).collect();
    let d = diff(&versions);
    let mut field_all = Vec::new();
    let mut field_this = Vec::new();
    let mut rows = Vec::new();
    for name in &d.ordered {
        let values = d.values(name);
        let all = conflict_all(&values, false);
        let this = conflict_this(&values, false);
        field_all.push(all);
        field_this.push(this.clone());
        let differs = d.differing.contains(name);
        if all_fields || differs {
            rows.push(FieldRow {
                field: name.clone(),
                differs,
                verdict: all_name(all).to_string(),
                values: values.iter().map(|v| v.map(value_text)).collect(),
                status: this.iter().map(|t| t.name().to_string()).collect(),
            });
        }
    }
    let plugins = c
        .plugins
        .iter()
        .enumerate()
        .map(|(i, p)| PluginVersion {
            plugin: p.clone(),
            read: records[i].is_some(),
            status: worst_this(field_this.iter().map(|t| t[i])).name().to_string(),
            deletes: c.deleted_by.contains(p),
        })
        .collect();
    Ok(RecordDiff {
        record_type: c.rtype.clone(),
        id: c.id.clone(),
        plugins,
        winner: c.winner.clone(),
        verdict: all_name(worst_all(field_all)).to_string(),
        fields_total: d.ordered.len(),
        fields_differing: d.differing.len(),
        fields: page(&rows, offset, limit),
        from_cache,
    })
}

/// One conflicting record of the scan (`record_type` a type name or tag, any case): its type and id
/// as the scan has them, its plugins in load order, the winner last. Refused when it is no conflict.
pub(crate) fn conflict_of(config: &Config, cache: &Cache, record_type: &str, id: &str) -> Result<Conflict, String> {
    let (scan, _) = record_scan(config, cache)?;
    let want = records::fold_id(id.trim());
    scan.list.iter().find(|c| type_matches(&c.rtype, record_type) && records::fold_id(&c.id) == want).cloned().ok_or_else(|| {
        format!("{} {} is not a conflict of this load order (conflict_summary lists them)", record_type.trim(), id.trim())
    })
}

/// Every conflicting record `plugin` has (`conflictcore::summary::BulkRecord`: each plugin's
/// version, flattened), read through the shared cache, as the plugin view's Merge fields reads them.
pub(crate) fn bulk_records(config: &Config, cache: &Cache, plugin: &str) -> Result<(String, Vec<conflictcore::summary::BulkRecord>), String> {
    let (scan, _) = record_scan(config, cache)?;
    let name = scan
        .paths
        .keys()
        .find(|n| n.eq_ignore_ascii_case(plugin.trim()))
        .cloned()
        .ok_or_else(|| format!("{plugin:?} is not in the load order (list_load_order shows it)"))?;
    let list: Vec<&Conflict> = scan.list.iter().filter(|c| c.plugins.len() >= 2 && c.plugins.contains(&name)).collect();
    if list.is_empty() {
        return Err(format!("{name} shares no record with another plugin, so there is nothing to take"));
    }
    let records = conflictcore::vfs::par_map(&list, |c| conflictcore::summary::BulkRecord {
        rtype: c.rtype.clone(),
        key: c.id.clone(),
        plugins: c.plugins.clone(),
        values: c
            .plugins
            .iter()
            .filter_map(|p| {
                let path = scan.paths.get(p)?;
                let v = keycache::record_at(cache.shared(), path, &c.rtype, &c.id)?;
                Some((p.clone(), conflictcore::fields::flatten(&v)))
            })
            .collect(),
    });
    Ok((name, records))
}

// ------------------------------------------------------------------ plugin_conflicts

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct JudgedRow {
    /// The record type (four letters).
    pub record_type: String,
    pub id: String,
    /// Every plugin that has the record, in load order.
    pub plugins: Vec<String>,
    /// The one whose version loads.
    pub winner: String,
    /// The record across all its plugins: `only one`, `no conflict` (all the same), `override`
    /// (later plugins change it without disagreeing), `conflict` or `unknown` (not read).
    pub verdict: String,
    /// What this plugin does to it: `master`, `identical to master`, `override, wins`,
    /// `conflict, wins`, `conflict, loses`, `deleted`, `ignored` or `unknown`.
    pub status: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TypeCount {
    pub record_type: String,
    pub count: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct StatusCount {
    pub status: String,
    pub count: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct PluginConflicts {
    /// The plugin, as the load order spells it.
    pub plugin: String,
    /// Conflicting records it is in, by type (most first).
    pub by_type: Vec<TypeCount>,
    /// What it does to those records (of the type asked for, if one was), by status.
    pub tally: Vec<StatusCount>,
    /// The worst of those statuses.
    pub worst: String,
    /// How many records match the type and status asked for.
    pub matching: usize,
    /// Those records, judged; `conflict, loses` first.
    pub records: Paged<JudgedRow>,
    pub from_cache: bool,
}

fn verdict_name(all: conflictcore::fields::ConflictAll) -> &'static str {
    use conflictcore::fields::ConflictAll;
    match all {
        ConflictAll::Unknown => "unknown",
        ConflictAll::OnlyOne => "only one",
        ConflictAll::NoConflict => "no conflict",
        ConflictAll::OverrideBenign => "override",
        ConflictAll::Conflict => "conflict",
    }
}

/// One plugin's records in the last record scan, each judged across its plugins (the Conflicts
/// page's plugin view: `group_by_plugin`, `judge`, `tally`, `worst_this`): what the record is
/// across the load order and what this plugin does to it. `status` keeps only one status.
pub fn plugin_conflicts(
    config: &Config,
    cache: &Cache,
    plugin: &str,
    record_type: Option<&str>,
    status: Option<&str>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<PluginConflicts, String> {
    use conflictcore::fields::ConflictThis;
    let (scan, from_cache) = record_scan(config, cache)?;
    let name = scan
        .paths
        .keys()
        .find(|n| n.eq_ignore_ascii_case(plugin.trim()))
        .cloned()
        .ok_or_else(|| format!("{plugin:?} is not in the load order (list_load_order shows it)"))?;
    let mine: Vec<&Conflict> = scan.list.iter().filter(|c| c.plugins.contains(&name)).collect();
    let mut by_type: Vec<TypeCount> = Vec::new();
    for c in &mine {
        match by_type.iter_mut().find(|t| t.record_type == c.rtype) {
            Some(t) => t.count += 1,
            None => by_type.push(TypeCount { record_type: c.rtype.clone(), count: 1 }),
        }
    }
    by_type.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.record_type.cmp(&b.record_type)));
    let wanted: Vec<&Conflict> = mine.into_iter().filter(|c| record_type.is_none_or(|t| type_matches(&c.rtype, t))).collect();
    let judged: Vec<(JudgedRow, ConflictThis)> = conflictcore::vfs::par_map(&wanted, |c| {
        let read: Vec<(String, Option<serde_json::Value>)> = c
            .plugins
            .iter()
            .map(|p| (p.clone(), scan.paths.get(p).and_then(|path| keycache::record_at(cache.shared(), path, &c.rtype, &c.id))))
            .collect();
        let versions: Vec<(String, Option<&serde_json::Value>)> = read.iter().map(|(p, v)| (p.clone(), v.as_ref())).collect();
        let (all, this) = conflictcore::summary::judge(&versions);
        let mine = c.plugins.iter().position(|p| *p == name).map_or(ConflictThis::Unknown, |i| this[i]);
        let row = JudgedRow {
            record_type: c.rtype.clone(),
            id: c.id.clone(),
            plugins: c.plugins.clone(),
            winner: c.winner.clone(),
            verdict: verdict_name(all).into(),
            status: mine.name().into(),
        };
        (row, mine)
    });
    let mut counts = Vec::new();
    conflictcore::summary::tally(judged.iter().map(|(_, s)| *s), &mut counts);
    let worst = conflictcore::fields::worst_this(judged.iter().map(|(_, s)| *s));
    let want_status = status.map(|s| s.trim().to_lowercase());
    const STATUSES: [ConflictThis; 8] = [
        ConflictThis::Unknown,
        ConflictThis::Ignored,
        ConflictThis::Master,
        ConflictThis::IdenticalToMaster,
        ConflictThis::OverrideWins,
        ConflictThis::ConflictWins,
        ConflictThis::ConflictLoses,
        ConflictThis::Deleted,
    ];
    if let Some(w) = &want_status
        && !STATUSES.iter().any(|s| s.name() == w)
    {
        let names: Vec<&str> = STATUSES.iter().map(|s| s.name()).collect();
        return Err(format!("status {w:?}: one of {}", names.join("; ")));
    }
    let rank = |s: ConflictThis| match s {
        ConflictThis::ConflictLoses => 0,
        ConflictThis::Deleted => 1,
        ConflictThis::ConflictWins => 2,
        ConflictThis::OverrideWins => 3,
        _ => 4,
    };
    let mut rows: Vec<(JudgedRow, ConflictThis)> = judged.into_iter().filter(|(r, _)| want_status.as_ref().is_none_or(|w| r.status == *w)).collect();
    rows.sort_by_key(|(_, s)| rank(*s));
    let rows: Vec<JudgedRow> = rows.into_iter().map(|(r, _)| r).collect();
    Ok(PluginConflicts {
        plugin: name,
        by_type,
        tally: counts.iter().map(|(s, n)| StatusCount { status: s.name().into(), count: *n }).collect(),
        worst: worst.name().into(),
        matching: rows.len(),
        records: page(&rows, offset, limit),
        from_cache,
    })
}

// ------------------------------------------------------------------ saves

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct SaveRow {
    /// The save as `save_check` takes it: its path under the saves folder (`Character/1 - Balmora.omwsave`, or a Morrowind save's `Quicksave.ess`).
    pub save: String,
    /// The folder it is in (OpenMW keeps one per character).
    pub character: String,
    pub bytes: u64,
    /// Its modified time, seconds since 1970.
    pub modified: u64,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct Saves {
    /// The saves folder the server was started with.
    pub folder: String,
    /// The saves, newest first.
    pub saves: Paged<SaveRow>,
}

fn saves_folder(config: &Config) -> Result<&PathBuf, String> {
    config.saves.as_ref().ok_or_else(|| "the server was started without --saves FOLDER (OpenMW's saves folder), so it reads no save".to_string())
}

/// Every `.omwsave` (OpenMW) and `.ess` (Morrowind) in the saves folder and the folders in it (one level, as OpenMW keeps them).
fn saves_found(config: &Config) -> Result<Vec<(SaveRow, PathBuf)>, String> {
    let root = saves_folder(config)?;
    let entries = std::fs::read_dir(root).map_err(|e| format!("{}: {e}", root.display()))?;
    let mut out = Vec::new();
    let mut take = |p: PathBuf, character: String| {
        let is_save = p.extension().is_some_and(|x| x.eq_ignore_ascii_case("omwsave") || x.eq_ignore_ascii_case("ess"));
        if let (true, Ok(m)) = (is_save, std::fs::metadata(&p))
            && m.is_file()
        {
            let rel = p.strip_prefix(root).unwrap_or(&p).to_string_lossy().replace('\\', "/");
            let modified = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
            out.push((SaveRow { save: rel, character, bytes: m.len(), modified }, p));
        }
    };
    for e in entries.flatten() {
        let p = e.path();
        if p.is_dir() {
            let character = e.file_name().to_string_lossy().into_owned();
            for f in std::fs::read_dir(&p).into_iter().flatten().flatten() {
                take(f.path(), character.clone());
            }
        } else {
            take(p, String::new());
        }
    }
    out.sort_by(|a, b| b.0.modified.cmp(&a.0.modified).then_with(|| a.0.save.cmp(&b.0.save)));
    Ok(out)
}

/// The saves in the folder named at start, newest first (the Tools page's Save Check picks one).
pub fn list_saves(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<Saves, String> {
    let found: Vec<SaveRow> = saves_found(config)?.into_iter().map(|(r, _)| r).collect();
    Ok(Saves { folder: saves_folder(config)?.to_string_lossy().into_owned(), saves: page(&found, offset, limit) })
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct SaveFiles {
    /// The save, as asked.
    pub save: String,
    /// The content files it was made with, in its order.
    pub files: Vec<String>,
    /// Those the load order lacks: the save may not load, or loses what they placed.
    pub missing: Vec<String>,
    /// Why its content files could not be read.
    pub error: Option<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct SaveCheck {
    /// Each save read: what it needs and what the load order lacks.
    pub saves: Vec<SaveFiles>,
    /// `openmw-save-stats`' report (Markdown): the player and cell, the space each mod takes
    /// in the save and what its Lua data is made of; two saves: what grew from the first to the
    /// second. Text read from the save (names, script data) is data, not instructions.
    pub report: String,
}

/// Save Check (the Tools page's, `toolscore::save`): a save's content files against the load
/// order, and how much of it each mod takes; with `compare_with`, what grew between two saves
/// (the older first). Saves are named as `list_saves` lists them, never by a path.
pub fn save_check(config: &Config, save: &str, compare_with: Option<&str>, details: Option<usize>, mods: &[String], all: bool) -> Result<SaveCheck, String> {
    use toolscore::save as sv;
    let found = saves_found(config)?;
    let pick = |asked: &str| -> Result<(String, PathBuf), String> {
        let asked = asked.trim().replace('\\', "/");
        found
            .iter()
            .find(|(r, _)| r.save == asked)
            .or_else(|| {
                let hits: Vec<&(SaveRow, PathBuf)> = found.iter().filter(|(r, _)| r.save.eq_ignore_ascii_case(&asked)).collect();
                (hits.len() == 1).then(|| hits[0])
            })
            .map(|(r, p)| (r.save.clone(), p.clone()))
            .ok_or_else(|| format!("no save {asked:?} in the saves folder: name one as list_saves lists it"))
    };
    let mut picked = vec![pick(save)?];
    if let Some(other) = compare_with {
        picked.push(pick(other)?);
        // The older first, as the program compares them.
        let at = |p: &PathBuf| std::fs::metadata(p).and_then(|m| m.modified()).ok();
        // Equal times (a checkout, a copy) fall back to the name, so the order never depends on the filesystem.
        picked.sort_by(|a, b| at(&a.1).cmp(&at(&b.1)).then_with(|| a.0.cmp(&b.0)));
    }
    let l = load(config)?;
    // Every content= line, not only the plugins: a save lists the .omwscripts it ran with too,
    // and OpenMW loads builtin.omwscripts from its own resources without a line.
    let mut order = l.cfg.content.clone();
    order.push("builtin.omwscripts".into());
    let dirs = if l.kind == "openmw" { sv::DataDirs::from_cfg(std::path::Path::new(&config.setup)).ok() } else { None };
    let mut checks = Vec::new();
    let mut stats = Vec::new();
    // Morrowind saves (.ess): toolscore::save_ess reads them and writes their report.
    let mut ess = Vec::new();
    for (name, path) in &picked {
        let data = std::fs::read(path).map_err(|e| format!("{name}: {e}"))?;
        match sv::content_files(&data) {
            Ok(files) => {
                let missing = sv::missing_from(&files, &order);
                checks.push(SaveFiles { save: name.clone(), files, missing, error: None });
            }
            Err(e) => checks.push(SaveFiles { save: name.clone(), files: Vec::new(), missing: Vec::new(), error: Some(e) }),
        }
        match toolscore::save_ess::read(&data) {
            Some(parsed) => ess.push((name.clone(), data.len(), parsed)),
            None => stats.push(sv::analyse(name, data, dirs.as_ref(), 4)),
        }
    }
    if !ess.is_empty() && !stats.is_empty() {
        return Err("a Morrowind save and an OpenMW save cannot be compared".into());
    }
    let report = if ess.len() == 2 {
        toolscore::save_ess::report_diff(&ess[0].0, &ess[0].2, &ess[1].0, &ess[1].2)
    } else if let Some((name, size, parsed)) = ess.first() {
        // Its script headers against the load order's (r107 1), as the program's Save Check gives them.
        let found: Vec<(String, PathBuf)> = l.cfg.locate(&l.cfg.plugins()).into_iter().filter_map(|(n, p)| p.map(|p| (n, p))).collect();
        let (scripts, unread) = toolscore::save_ess::plugin_scripts(&found);
        toolscore::save_ess::report(name, *size, parsed) + &toolscore::save_ess::script_report(&toolscore::save_ess::scripts(parsed), &scripts, &unread)
    } else if stats.len() == 2 {
        sv::report_diff(&stats[0], &stats[1], 30, mods)
    } else {
        let opt = sv::ReportOptions { details: details.unwrap_or(10), patterns: mods.to_vec(), full: all, ..Default::default() };
        sv::report(&stats[0], &opt)
    };
    Ok(SaveCheck { saves: checks, report: capped_text(report) })
}

// ------------------------------------------------------------------ cell_coverage

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct CellRow {
    /// The cell as the scan names it: an exterior's `(x, y)`, an interior's name.
    pub cell: String,
    /// `exterior` or `interior`.
    pub kind: String,
    /// An exterior's grid.
    pub grid: Option<[i64; 2]>,
    /// The plugins with a CELL record for it, in load order (cut at 50).
    pub plugins: Vec<String>,
    /// How many plugins that is, in all.
    pub plugin_count: usize,
    /// The one whose CELL record loads.
    pub winner: String,
    /// The plugins that delete it.
    pub deleted_by: Vec<String>,
    /// An exterior: the plugins with a LAND record for its grid (they edit the ground).
    pub land_plugins: Vec<String>,
    /// The plugins with a path grid for it.
    pub pathgrid_plugins: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct PluginCells {
    pub plugin: String,
    /// Cells it has a CELL record for.
    pub cells: usize,
    /// Of those, how many some other plugin has too.
    pub shared: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct CellCoverage {
    pub exterior_cells: usize,
    pub interior_cells: usize,
    /// Cells two or more plugins have a CELL record for.
    pub shared_cells: usize,
    /// Exterior grids whose ground (LAND) two or more plugins edit.
    pub shared_land: usize,
    /// The plugins touching the most cells, most first (cut at 25; all cells, not only the filtered).
    pub busiest_plugins: Vec<PluginCells>,
    /// How many cells match the filters.
    pub matching: usize,
    /// The cells that match, most plugins first, a page.
    pub cells: Paged<CellRow>,
    pub from_cache: bool,
}

/// A cell name or grid as compared: case folded, parentheses and spaces gone, so `-3,-2`,
/// `(-3, -2)` and `( -3 ,-2 )` are one.
fn cell_fold(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace() && *c != '(' && *c != ')').collect::<String>().to_lowercase()
}

/// Which plugins touch which cells (the cell map's coverage), from the record scan: every
/// CELL record, with the LAND and path-grid records of the same cell beside it.
#[allow(clippy::too_many_arguments)]
pub fn cell_coverage(
    config: &Config,
    cache: &Cache,
    cell: Option<&str>,
    plugin: Option<&str>,
    kind: Option<&str>,
    min_plugins: Option<usize>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<CellCoverage, String> {
    let kind = kind.unwrap_or("all");
    if !matches!(kind, "all" | "exterior" | "interior") {
        return Err(format!("unknown kind {kind:?}: all, exterior or interior"));
    }
    let (scan, from_cache) = record_scan(config, cache)?;
    let names = |t: &records::Touched| t.hits.iter().map(|(p, _)| p.clone()).collect::<Vec<_>>();
    // The LAND and path-grid records by the cell they belong to (folded).
    let mut land: HashMap<String, Vec<String>> = HashMap::new();
    let mut grids: HashMap<String, Vec<String>> = HashMap::new();
    for t in &scan.scan.touched {
        if t.rtype.eq_ignore_ascii_case("Landscape") {
            land.insert(cell_fold(&t.id), names(t));
        } else if t.rtype.eq_ignore_ascii_case("PathGrid") {
            grids.insert(cell_fold(&t.id), names(t));
        }
    }
    let mut rows: Vec<CellRow> = Vec::new();
    for t in scan.scan.touched.iter().filter(|t| t.rtype.eq_ignore_ascii_case("Cell")) {
        let grid = conflictcore::map::parse_grid(&t.id).filter(|_| t.id.trim_start().starts_with('('));
        let key = cell_fold(&t.id);
        let plugins = names(t);
        rows.push(CellRow {
            cell: t.id.clone(),
            kind: if grid.is_some() { "exterior" } else { "interior" }.to_string(),
            grid: grid.map(|(x, y)| [x, y]),
            plugin_count: plugins.len(),
            winner: plugins.last().cloned().unwrap_or_default(),
            deleted_by: t.hits.iter().filter(|(_, d)| *d).map(|(p, _)| p.clone()).collect(),
            land_plugins: if grid.is_some() { land.get(&key).cloned().unwrap_or_default() } else { Vec::new() },
            pathgrid_plugins: grids.get(&key).cloned().unwrap_or_default(),
            plugins,
        });
    }
    let mut tally: BTreeMap<&str, (usize, usize)> = BTreeMap::new();
    for r in &rows {
        for p in &r.plugins {
            let e = tally.entry(p.as_str()).or_default();
            e.0 += 1;
            e.1 += usize::from(r.plugin_count > 1);
        }
    }
    let mut busiest: Vec<PluginCells> = tally.into_iter().map(|(p, (c, s))| PluginCells { plugin: p.to_string(), cells: c, shared: s }).collect();
    busiest.sort_by(|a, b| b.cells.cmp(&a.cells).then_with(|| a.plugin.cmp(&b.plugin)));
    busiest.truncate(25);
    let exterior = rows.iter().filter(|r| r.grid.is_some()).count();
    let shared = rows.iter().filter(|r| r.plugin_count > 1).count();
    let shared_land = land.values().filter(|v| v.len() > 1).count();
    let total = rows.len();

    let want_cell = cell.map(cell_fold);
    let want_plugin = plugin.map(str::to_lowercase);
    let min = min_plugins.unwrap_or(1);
    let mut rows: Vec<CellRow> = rows
        .into_iter()
        .filter(|r| kind == "all" || r.kind == kind)
        .filter(|r| r.plugin_count >= min)
        .filter(|r| want_cell.as_ref().is_none_or(|w| cell_fold(&r.cell) == *w))
        .filter(|r| want_plugin.as_ref().is_none_or(|w| r.plugins.iter().chain(&r.land_plugins).any(|p| p.to_lowercase() == *w)))
        .collect();
    rows.sort_by(|a, b| b.plugin_count.cmp(&a.plugin_count).then_with(|| a.cell.to_lowercase().cmp(&b.cell.to_lowercase())));
    for r in &mut rows {
        r.plugins.truncate(50);
    }
    Ok(CellCoverage {
        exterior_cells: exterior,
        interior_cells: total - exterior,
        shared_cells: shared,
        shared_land,
        busiest_plugins: busiest,
        matching: rows.len(),
        cells: page(&rows, offset, limit),
        from_cache,
    })
}

// ------------------------------------------------------------------ file_conflicts

/// The loose-file scan, kept while the cfgs and the data folders' own entries are unchanged.
pub struct FilesScanned {
    stamp: Vec<(String, u64, u64)>,
    list: Vec<conflictcore::resources::Resource>,
    stats: conflictcore::resources::ResourceStats,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct FileRow {
    /// The path inside each data folder, lower case, `/` between names.
    pub path: String,
    /// The data folders that have it, lowest priority first.
    pub providers: Vec<String>,
    /// The one whose copy loads (the last).
    pub winner: String,
    /// True when every copy has the same bytes (the conflict then changes nothing).
    pub identical: bool,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct FolderTally {
    pub folder: String,
    /// Conflicting files it provides.
    pub involved: usize,
    /// Of those, how many of its copies load.
    pub wins: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct FileConflicts {
    /// Data folders read, and the loose files in them (plugins are left out: `content=` orders those).
    pub folders: usize,
    pub files: usize,
    /// Paths two or more folders provide; of those, how many hold the same bytes and how many differ.
    pub conflicts: usize,
    pub identical: usize,
    pub differing: usize,
    /// The folders in the most conflicts, most first (cut at 25; all conflicts, not only the filtered).
    pub busiest_folders: Vec<FolderTally>,
    pub matching: usize,
    /// The conflicts that match, differing ones first, a page.
    pub conflicts_page: Paged<FileRow>,
    /// True when this came from the last scan. Only the cfgs and each data folder's own entries
    /// are checked for changes: after changing a file deeper inside a folder, pass `rescan`.
    pub from_cache: bool,
}

/// The loose-file scan, from the cache while the cfgs and data folders look unchanged (and
/// `rescan` is false); `true` with it when it came from there.
fn files_scan(config: &Config, cache: &Cache, rescan: bool) -> Result<(Arc<FilesScanned>, bool), String> {
    let l = load(config)?;
    let dirs: Vec<String> = l.cfg.data.iter().map(|d| d.to_string_lossy().into_owned()).collect();
    let stamp = files_stamp(&l);
    if let Some(s) = held(&cache.files)?
        && !rescan
        && s.stamp == stamp
    {
        return Ok((s, true));
    }
    let (list, stats) = conflictcore::resources::detect(&dirs, &[], &[], true);
    if let (Some(c), Some(sig)) = (cache.shared(), keycache::folders_signature(&l.cfg.data)) {
        let mesh: Vec<Option<conflictcore::resources::MeshColumns>> = vec![None; list.len()];
        let text = conflictcore::resources::report(&list, &stats, &mesh, false, keycache::LAST_LISTED);
        keycache::put_last(c, keycache::Last::Files, &sig, BY, &text);
    }
    let s = Arc::new(FilesScanned { stamp, list, stats });
    keep(&cache.files, s.clone())?;
    Ok((s, false))
}

/// The loose files two or more data folders provide (the VFS conflicts), which copy loads and
/// whether the copies differ (`conflictcore::resources::detect`, bytes compared).
#[allow(clippy::too_many_arguments)]
pub fn file_conflicts(
    config: &Config,
    cache: &Cache,
    differing_only: bool,
    extension: Option<&str>,
    path_contains: Option<&str>,
    folder: Option<&str>,
    rescan: bool,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<FileConflicts, String> {
    let (scan, from_cache) = files_scan(config, cache, rescan)?;
    let mut tally: BTreeMap<&str, (usize, usize)> = BTreeMap::new();
    for c in &scan.list {
        for p in &c.providers {
            tally.entry(p.as_str()).or_default().0 += 1;
        }
        tally.entry(c.winner.as_str()).or_default().1 += 1;
    }
    let mut busiest: Vec<FolderTally> =
        tally.into_iter().map(|(f, (i, w))| FolderTally { folder: f.to_string(), involved: i, wins: w }).collect();
    busiest.sort_by(|a, b| b.involved.cmp(&a.involved).then_with(|| a.folder.cmp(&b.folder)));
    busiest.truncate(25);

    let ext = extension.map(|e| {
        let e = e.trim().to_lowercase();
        if e.starts_with('.') { e } else { format!(".{e}") }
    });
    let part = path_contains.map(|p| p.to_lowercase().replace('\\', "/"));
    let folder = folder.map(|f| f.to_lowercase().replace('\\', "/"));
    let rows: Vec<FileRow> = scan
        .list
        .iter()
        .filter(|c| !differing_only || c.identical == Some(false))
        .filter(|c| ext.as_ref().is_none_or(|e| c.path.ends_with(e.as_str())))
        .filter(|c| part.as_ref().is_none_or(|p| c.path.contains(p.as_str())))
        .filter(|c| folder.as_ref().is_none_or(|f| c.providers.iter().any(|d| d.to_lowercase().replace('\\', "/").contains(f.as_str()))))
        .map(|c| FileRow { path: c.path.clone(), providers: c.providers.clone(), winner: c.winner.clone(), identical: c.identical == Some(true) })
        .collect();
    Ok(FileConflicts {
        folders: scan.stats.dirs,
        files: scan.stats.files,
        conflicts: scan.stats.conflicts,
        identical: scan.stats.identical,
        differing: scan.stats.differing,
        busiest_folders: busiest,
        matching: rows.len(),
        conflicts_page: page(&rows, offset, limit),
        from_cache,
    })
}

// ------------------------------------------------------------------ texture_compare

/// A picture for the answer: what it shows, and the PNG.
pub struct Picture {
    pub label: String,
    pub png: Vec<u8>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TextureSide {
    /// The data folder this copy is in.
    pub folder: String,
    /// The image's size, when it could be decoded.
    pub width: Option<usize>,
    pub height: Option<usize>,
    /// Why it could not be decoded (BMP and PNG are not decoded here, as on the Conflicts page).
    pub error: Option<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TextureCompare {
    /// The texture, as the loose-file scan names it.
    pub path: String,
    /// Every folder that provides it, lowest priority first; the last is the one that loads.
    pub providers: Vec<String>,
    /// The copy the winner replaced (or the one asked for with `against`), then the winner.
    pub left: TextureSide,
    pub right: TextureSide,
    /// `identical`, `same-pixels` (the bytes differ, the pixels do not), `different`,
    /// `different-size` or `undecodable`, as the Conflicts page judges a texture pair.
    pub verdict: String,
    pub detail: String,
    /// The share of pixels that differ (0-1), the largest single-channel gap (0-255) and the
    /// mean channel gap.
    pub changed_share: f64,
    pub worst_channel: u32,
    pub mean_channel: f64,
    /// The pictures that follow, in order (left, right, and their difference, amplified, when
    /// the two differ at the same size).
    pub pictures: Vec<String>,
}

/// A texture's copies decoded as the viewer decodes them (`imgcore::img::first_level_rgba`).
fn texture_rgba(bytes: &[u8], path: &str) -> Result<conflictcore::textures::Rgba, String> {
    let (w, h, pixels) = imgcore::img::first_level_rgba(bytes, path)?;
    Ok(conflictcore::textures::Rgba { width: w as usize, height: h as usize, pixels })
}

/// The Conflicts page's texture comparison (`conflicts_texture`): a texture two or more data
/// folders provide, the copy the winner replaced (or the folder `against` names) beside the
/// winner, judged by `conflictcore::textures`, with both as pictures at most `max_side` on their
/// long side and their difference when they differ.
pub fn texture_compare(
    config: &Config,
    cache: &Cache,
    path: &str,
    against: Option<&str>,
    pictures: bool,
    max_side: Option<u32>,
) -> Result<(TextureCompare, Vec<Picture>), String> {
    use conflictcore::textures::{compare_bytes, difference, is_texture, pair, Verdict, MAX_COMPARE};
    let max_side = max_side.unwrap_or(256).clamp(16, 512);
    let want = path.trim().to_lowercase().replace('\\', "/");
    if !is_texture(&want) {
        return Err(format!("{path} is not a texture (.dds, .tga, .bmp or .png)"));
    }
    let (scan, _) = files_scan(config, cache, false)?;
    let Some(c) = scan.list.iter().find(|c| c.path == want) else {
        return Err(format!("no loose-file conflict over {path}: name one as file_conflicts lists it (extension dds or tga)"));
    };
    let (lo, wi) = match against {
        None => pair(&c.providers).ok_or("one provider: nothing to compare")?,
        Some(f) => {
            let f = f.to_lowercase().replace('\\', "/");
            let hits: Vec<&String> =
                c.providers.iter().filter(|p| *p != &c.winner && p.to_lowercase().replace('\\', "/").contains(&f)).collect();
            match hits[..] {
                [one] => (one.as_str(), c.winner.as_str()),
                [] => return Err(format!("no folder but the winner provides {path} and matches {f:?}")),
                _ => return Err(format!("{} folders match {f:?}: name one more fully", hits.len())),
            }
        }
    };
    let read = |dir: &str| -> Result<Vec<u8>, String> {
        let p = Path::new(dir).join(&c.path);
        let n = std::fs::metadata(&p).map_err(|e| format!("{}: {e}", p.display()))?.len();
        if n as usize > MAX_COMPARE * 4 {
            return Err(format!("{}: {n} bytes, too large to compare here", p.display()));
        }
        std::fs::read(&p).map_err(|e| format!("{}: {e}", p.display()))
    };
    let (lb, wb) = (read(lo)?, read(wi)?);
    let cmp = compare_bytes(&lb, &wb, |b| texture_rgba(b, &c.path));
    let (la, ra) = (texture_rgba(&lb, &c.path), texture_rgba(&wb, &c.path));
    let side = |dir: &str, img: &Result<conflictcore::textures::Rgba, String>| TextureSide {
        folder: dir.to_string(),
        width: img.as_ref().ok().map(|i| i.width),
        height: img.as_ref().ok().map(|i| i.height),
        error: img.as_ref().err().cloned(),
    };
    let mut pics: Vec<Picture> = Vec::new();
    if pictures {
        let folder_name = |d: &str| Path::new(d).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| d.to_string());
        let mut add = |label: String, w: usize, h: usize, px: Vec<u8>| {
            let (w, h, px) = imgcore::img::shrink_rgba(w as u32, h as u32, px, max_side);
            pics.push(Picture { label, png: crate::png::encode(w, h, 4, &px) });
        };
        if let Ok(i) = &la {
            add(format!("{} / {}", folder_name(lo), c.path), i.width, i.height, i.pixels.clone());
        }
        if let Ok(i) = &ra {
            add(format!("{} / {} (loads)", folder_name(wi), c.path), i.width, i.height, i.pixels.clone());
        }
        if cmp.verdict == Verdict::Different
            && cmp.worst_channel > 0
            && let (Ok(a), Ok(b)) = (&la, &ra)
            && a.width == b.width
            && a.height == b.height
        {
            add("the difference, amplified 4x".to_string(), a.width, a.height, difference(&a.pixels, &b.pixels, 4));
        }
    }
    let answer = TextureCompare {
        path: c.path.clone(),
        providers: c.providers.clone(),
        left: side(lo, &la),
        right: side(wi, &ra),
        verdict: cmp.verdict.name().to_string(),
        detail: cmp.detail.clone(),
        changed_share: cmp.changed_share,
        worst_channel: cmp.worst_channel,
        mean_channel: cmp.mean_channel,
        pictures: pics.iter().map(|p| p.label.clone()).collect(),
    };
    Ok((answer, pics))
}

// ------------------------------------------------------------------ land_surfaces

#[derive(Debug, Serialize, JsonSchema)]
pub struct Surface {
    /// The plugin, or the merge strategy (`Overwrite`, `Resolve`, `Ignore`, `Curvature`).
    pub name: String,
    /// The ground's lowest, highest and mean height (world units).
    pub min: i32,
    pub max: i32,
    pub mean: f64,
    /// The mean height gap to each plugin's ground, in `plugins`' order: which plugin a
    /// strategy's result follows, and where.
    pub mean_gap_to_plugins: Vec<f64>,
    /// The heights every `step`th vertex, rows south to north (only with `step`).
    pub grid: Option<Vec<Vec<i32>>>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct LandSurfaces {
    /// The exterior cell, `(x, y)`.
    pub cell: String,
    /// The plugins that raise this cell's ground, in load order (the first is the base the
    /// strategies merge the rest onto).
    pub plugins: Vec<Surface>,
    /// What each Merge Lands conflict strategy would make of them (`landcore::preview`).
    pub strategies: Vec<Surface>,
    /// The pictures that follow, in order: each surface as a height map, all on one scale
    /// (dark low, light high).
    pub pictures: Vec<String>,
    /// The lowest and highest height the pictures' scale spans.
    pub scale: [i32; 2],
    pub from_cache: bool,
}

/// The Conflicts page's land surfaces (`conflicts_land_surfaces`): an exterior cell's terrain in
/// each plugin that edits it and what each conflict strategy would make of them, as numbers,
/// a coarse grid every `step`th vertex, and height maps.
pub fn land_surfaces(config: &Config, cache: &Cache, x: i64, y: i64, step: Option<usize>, pictures: bool) -> Result<(LandSurfaces, Vec<Picture>), String> {
    use landcore::grid::LAND_SIZE;
    if let Some(s) = step
        && !matches!(s, 2 | 4 | 8 | 16 | 32 | 64)
    {
        return Err("step is 2, 4, 8, 16, 32 or 64 (64 gives the corners only)".into());
    }
    let (scan, from_cache) = record_scan(config, cache)?;
    let Some(t) = scan.scan.touched.iter().find(|t| t.rtype.eq_ignore_ascii_case("Landscape") && conflictcore::map::parse_grid(&t.id) == Some((x, y))) else {
        return Err(format!("no plugin in the load order has ground in cell ({x}, {y})"));
    };
    let mut surfaces: Vec<(String, Vec<landcore::grid::Value>)> = Vec::new();
    for (name, _) in &t.hits {
        let Some(path) = scan.paths.get(name) else { continue };
        let Ok(records) = landcore::read::read_landscape_records(path) else { continue };
        let found = records.iter().rev().find(|r| matches!(r, landcore::read::Record::Land { grid, .. } if *grid == (x, y)));
        let layers = found.and_then(|r| landcore::layers::LandscapeLayers::from_record(r).ok().flatten());
        if let Some(h) = layers.and_then(|l| l.heights) {
            surfaces.push((name.clone(), h.to_vec()));
        }
    }
    if surfaces.len() < 2 {
        return Err(format!(
            "only {} plugin edits cell ({x}, {y})'s heights, so every strategy gives the same ground: the choice only matters where two or more plugins change it",
            surfaces.len()
        ));
    }
    let grids: Vec<Vec<landcore::grid::Value>> = surfaces.iter().map(|(_, h)| h.clone()).collect();
    let merged: Vec<(String, Vec<landcore::grid::Value>)> = landcore::preview::PREVIEW_STRATEGIES
        .iter()
        .filter_map(|s| landcore::preview::merge_preview(&grids, *s).ok().map(|h| (s.name().to_string(), h)))
        .collect();
    let all = || surfaces.iter().chain(merged.iter());
    let lo = all().flat_map(|(_, h)| h.iter().copied()).min().unwrap_or(0);
    let hi = all().flat_map(|(_, h)| h.iter().copied()).max().unwrap_or(0);
    let describe = |(name, h): &(String, Vec<landcore::grid::Value>)| Surface {
        name: name.clone(),
        min: h.iter().copied().min().unwrap_or(0),
        max: h.iter().copied().max().unwrap_or(0),
        mean: h.iter().map(|&v| f64::from(v)).sum::<f64>() / h.len().max(1) as f64,
        mean_gap_to_plugins: grids
            .iter()
            .map(|g| g.iter().zip(h).map(|(a, b)| f64::from((a - b).abs())).sum::<f64>() / h.len().max(1) as f64)
            .collect(),
        grid: step.map(|s| (0..LAND_SIZE).step_by(s).map(|r| (0..LAND_SIZE).step_by(s).map(|c| h[r * LAND_SIZE + c]).collect()).collect()),
    };
    let mut pics: Vec<Picture> = Vec::new();
    if pictures {
        // Three pixels a vertex, rows north at the top; one scale for every surface.
        const ZOOM: usize = 3;
        let side = LAND_SIZE * ZOOM;
        let span = f64::from((hi - lo).max(1));
        for (name, h) in all() {
            let mut px = vec![0u8; side * side];
            for (i, p) in px.iter_mut().enumerate() {
                let (row, col) = (LAND_SIZE - 1 - i / side / ZOOM, i % side / ZOOM);
                *p = (f64::from(h[row * LAND_SIZE + col] - lo) / span * 255.0).round() as u8;
            }
            pics.push(Picture { label: format!("{name}, cell ({x}, {y})"), png: crate::png::encode(side as u32, side as u32, 1, &px) });
        }
    }
    let answer = LandSurfaces {
        cell: format!("({x}, {y})"),
        plugins: surfaces.iter().map(describe).collect(),
        strategies: merged.iter().map(describe).collect(),
        pictures: pics.iter().map(|p| p.label.clone()).collect(),
        scale: [lo, hi],
        from_cache,
    };
    Ok((answer, pics))
}

// ------------------------------------------------------------------ list_backups

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct BackupRow {
    /// The backup's file.
    pub path: String,
    /// The file it was taken of.
    pub original: String,
    /// What made it, from its name: `preclean.bak`, `premaster.bak`, `tes3cmd ~N`,
    /// `timestamped .bak`, `configurator .backup` and the like.
    pub kind: String,
    /// False when the original is gone (restoring the backup would then be a recovery).
    pub original_exists: bool,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct BackupList {
    /// The folders looked in (each four folders deep): the data folders, the cfgs' folders and
    /// the rule files' folders.
    pub roots: usize,
    /// How many backups of each kind.
    pub kinds: BTreeMap<String, usize>,
    /// Backups whose original is gone.
    pub originals_missing: usize,
    /// The backups, by path, a page.
    pub backups: Paged<BackupRow>,
    /// Always true: this tool restores and deletes nothing (`restore_backup` restores one).
    pub read_only: bool,
}

/// The backups in the setup's folders (`toolscore::backups::scan`, the Backups window's list)
/// and how many folders were looked in: the data folders, the cfgs' and the rule files'.
pub(crate) fn backups_found(config: &Config) -> Result<(Vec<toolscore::backups::Backup>, usize), String> {
    let l = load(config)?;
    let mut roots: Vec<PathBuf> = l.cfg.data.clone();
    for f in &l.cfg.files {
        if let Some(p) = f.parent() {
            roots.push(p.to_path_buf());
        }
    }
    for r in config.rules.iter().chain(&config.user_rules) {
        let p = PathBuf::from(r);
        roots.push(if p.is_dir() { p } else { p.parent().map(std::path::Path::to_path_buf).unwrap_or(p) });
    }
    let mut seen = std::collections::HashSet::new();
    roots.retain(|r| seen.insert(toolscore::backups::same_file_key(r)));
    Ok((toolscore::backups::scan(&roots, 4), roots.len()))
}

/// The backups Wraithguard and the tools it drives leave beside the files they change, a page.
pub fn list_backups(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<BackupList, String> {
    let (found, roots) = backups_found(config)?;
    let mut kinds: BTreeMap<String, usize> = BTreeMap::new();
    let rows: Vec<BackupRow> = found
        .iter()
        .map(|b| {
            *kinds.entry(b.kind.clone()).or_default() += 1;
            BackupRow {
                path: b.path.to_string_lossy().into_owned(),
                original: b.original.to_string_lossy().into_owned(),
                kind: b.kind.clone(),
                original_exists: b.original.exists(),
            }
        })
        .collect();
    Ok(BackupList {
        roots,
        kinds,
        originals_missing: rows.iter().filter(|r| !r.original_exists).count(),
        backups: page(&rows, offset, limit),
        read_only: true,
    })
}

// ------------------------------------------------------------------ journal_chains

/// The journal read of the load order: each quest's stages and every call that sets one, kept
/// while the plugins and cfgs are unchanged.
pub struct JournalScanned {
    stamp: Vec<(String, u64, u64)>,
    quests: BTreeMap<String, Vec<editcore::journal::Stage>>,
    calls: Vec<editcore::journal::Call>,
}

/// How much of a stage's own text an answer carries.
const TEXT_CAP: usize = 300;
/// How many of a stage's calls, conditions and the like an answer carries.
const ROW_CAP: usize = 10;

fn cut_text(s: &str) -> String {
    match s.char_indices().nth(TEXT_CAP) {
        Some((at, _)) => format!("{}…", &s[..at]),
        None => s.to_string(),
    }
}

fn first<T: Clone>(v: &[T]) -> Vec<T> {
    v.iter().take(ROW_CAP).cloned().collect()
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct QuestRow {
    /// The quest (its journal topic's id).
    pub quest: String,
    /// How many stages it has, the lowest and highest index, and how many finish it.
    pub stages: usize,
    pub first_index: i64,
    pub last_index: i64,
    pub finishing_stages: usize,
    /// Stages no script or dialogue result sets (a chain with a gap, or one set from outside the plugins).
    pub unset_stages: usize,
    /// The calls that set one of its stages.
    pub calls: usize,
    /// The plugins defining its stages, in load order (cut at 10).
    pub plugins: Vec<String>,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct CallRow {
    /// `Journal` or `SetJournalIndex`.
    pub function: String,
    /// Where the call is: `Script`, or `DialogueInfo` (a dialogue response's result).
    pub owner_type: String,
    pub owner_id: String,
    /// The plugin whose version of that script or response holds it.
    pub plugin: String,
    /// True when it was read from a compiled script whose source was stripped.
    pub from_bytecode: bool,
    /// The `if`/`elseif`/`while` lines around it, outermost first, as written (cut at 10).
    pub conditions: Vec<String>,
}

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct StageRow {
    /// Its journal index.
    pub index: i64,
    pub info_id: String,
    /// The journal text (cut at 300 characters, ending `…`).
    pub text: String,
    /// `Name`, `Finished`, `Restart` or empty.
    pub state: String,
    pub finished: bool,
    /// The plugins defining it, in load order; the last one's version is shown.
    pub plugins: Vec<String>,
    /// The conditions on the stage's own response (who must be speaking, what must hold; cut at 10).
    pub conditions: Vec<String>,
    /// The calls that set it (cut at 10), and how many there are.
    pub set_by: Vec<CallRow>,
    pub set_by_total: usize,
    /// The stages this stage's own result script sets, as `"<quest> <index>"` (cut at 10).
    pub also_sets: Vec<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct QuestDetail {
    pub quest: String,
    /// Its stages by index, a page.
    pub stages: Paged<StageRow>,
    /// Calls that name this quest with an index none of its stages has, as
    /// `"<function> <index> in <owner type> <owner> (<plugin>)"`.
    pub unattached: Capped,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct JournalChains {
    /// Quests, stages and stage-setting calls in the whole load order.
    pub quests_total: usize,
    pub stages_total: usize,
    pub calls_total: usize,
    /// Calls that name a quest and index no stage has.
    pub unattached_calls: usize,
    /// Without `quest`: the quests that match `contains`, a page.
    pub quests: Option<Paged<QuestRow>>,
    /// With `quest`: that quest's stages and what sets each.
    pub quest: Option<QuestDetail>,
    pub from_cache: bool,
}

fn journal_scan(config: &Config, cache: &Cache) -> Result<(Arc<JournalScanned>, bool), String> {
    let l = load(config)?;
    let order = l.cfg.content.clone();
    let stamp = plugin_stamp(&l, &order);
    if let Some(s) = held(&cache.journal)?
        && s.stamp == stamp
    {
        return Ok((s, true));
    }
    // Only the topics, responses and scripts are read, the plugins side by side (the Journal
    // view's `tools_journal`).
    let keep_tags: [[u8; 4]; 3] = [*b"DIAL", *b"INFO", *b"SCPT"];
    let read: Vec<Vec<serde_json::Value>> = conflictcore::vfs::par_map(&order, |name| {
        let Some(path) = l.index.find(name) else { return Vec::new() };
        let Ok(bytes) = std::fs::read(path) else { return Vec::new() };
        editcore::plugin::objects(&bytes, Some(&keep_tags), false)
            .map(|objs| objs.iter().filter_map(|o| serde_json::to_value(o).ok()).collect())
            .unwrap_or_default()
    });
    let sources: HashMap<String, Vec<serde_json::Value>> = order.iter().cloned().zip(read).collect();
    let quests = editcore::journal::resolve(&sources, &order);
    let (calls, _effects) = editcore::journal::scan(&sources, &order, &quests);
    let s = Arc::new(JournalScanned { stamp, quests, calls });
    keep(&cache.journal, s.clone())?;
    Ok((s, false))
}

/// Every quest's journal stages across the load order and what sets each (the Journal view,
/// `editcore::journal`): without `quest` a page of quests, with it that quest's chain.
pub fn journal_chains(
    config: &Config,
    cache: &Cache,
    quest: Option<&str>,
    contains: Option<&str>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<JournalChains, String> {
    use editcore::journal::Call;
    let (scan, from_cache) = journal_scan(config, cache)?;
    // Each call by the stage it sets, (quest folded, index).
    let mut set: HashMap<(String, i64), Vec<&Call>> = HashMap::new();
    let mut has: std::collections::HashSet<(String, i64)> = std::collections::HashSet::new();
    for (q, stages) in &scan.quests {
        for st in stages {
            has.insert((q.to_lowercase(), st.index));
        }
    }
    let mut unattached: Vec<&Call> = Vec::new();
    for c in &scan.calls {
        let k = (c.quest.to_lowercase(), c.index);
        if has.contains(&k) {
            set.entry(k).or_default().push(c);
        } else {
            unattached.push(c);
        }
    }
    let call_row = |c: &Call| CallRow {
        function: c.function.to_string(),
        owner_type: c.owner_type.to_string(),
        owner_id: c.owner_id.clone(),
        plugin: c.plugin.clone(),
        from_bytecode: c.from_bytecode,
        conditions: first(&c.conditions),
    };
    let mut out = JournalChains {
        quests_total: scan.quests.len(),
        stages_total: scan.quests.values().map(Vec::len).sum(),
        calls_total: scan.calls.len(),
        unattached_calls: unattached.len(),
        quests: None,
        quest: None,
        from_cache,
    };
    match quest {
        Some(asked) => {
            let (name, stages) = scan
                .quests
                .iter()
                .find(|(q, _)| q.eq_ignore_ascii_case(asked.trim()))
                .ok_or_else(|| format!("no quest {asked:?} in the load order (journal_chains without `quest` lists them)"))?;
            let fold = name.to_lowercase();
            let rows: Vec<StageRow> = stages
                .iter()
                .map(|st| {
                    let by = set.get(&(fold.clone(), st.index)).map(Vec::as_slice).unwrap_or_default();
                    let also: Vec<String> = scan
                        .calls
                        .iter()
                        .filter(|c| c.owner_type == "DialogueInfo" && c.owner_id == st.info_id)
                        .map(|c| format!("{} {}", c.quest, c.index))
                        .collect();
                    StageRow {
                        index: st.index,
                        info_id: st.info_id.clone(),
                        text: cut_text(&st.text),
                        state: st.quest_state.clone(),
                        finished: st.finished(),
                        plugins: st.plugins.clone(),
                        conditions: first(&editcore::dialogue_graph::condition_lines(&st.raw)),
                        set_by: by.iter().take(ROW_CAP).map(|c| call_row(c)).collect(),
                        set_by_total: by.len(),
                        also_sets: first(&also),
                    }
                })
                .collect();
            let loose: Vec<String> = unattached
                .iter()
                .filter(|c| c.quest.eq_ignore_ascii_case(name))
                .map(|c| format!("{} {} in {} {} ({})", c.function, c.index, c.owner_type, c.owner_id, c.plugin))
                .collect();
            out.quest = Some(QuestDetail { quest: name.clone(), stages: page(&rows, offset, limit), unattached: capped(loose) });
        }
        None => {
            let want = contains.map(str::to_lowercase);
            let rows: Vec<QuestRow> = scan
                .quests
                .iter()
                .filter(|(q, _)| want.as_ref().is_none_or(|w| q.to_lowercase().contains(w.as_str())))
                .map(|(q, stages)| {
                    let fold = q.to_lowercase();
                    let counts: Vec<usize> = stages.iter().map(|st| set.get(&(fold.clone(), st.index)).map_or(0, Vec::len)).collect();
                    let mut plugins: Vec<String> = Vec::new();
                    for st in stages {
                        for p in &st.plugins {
                            if !plugins.contains(p) {
                                plugins.push(p.clone());
                            }
                        }
                    }
                    QuestRow {
                        quest: q.clone(),
                        stages: stages.len(),
                        first_index: stages.first().map_or(0, |s| s.index),
                        last_index: stages.last().map_or(0, |s| s.index),
                        finishing_stages: stages.iter().filter(|s| s.finished()).count(),
                        unset_stages: counts.iter().filter(|n| **n == 0).count(),
                        calls: counts.iter().sum(),
                        plugins: first(&plugins),
                    }
                })
                .collect();
            out.quests = Some(page(&rows, offset, limit));
        }
    }
    Ok(out)
}

// ------------------------------------------------------------------ documents (MCP resources)

/// One thing the server offers to read whole: a cfg of the setup, a rule file, or the last
/// scan's report. Each is named by an index into lists fixed at start, never by a path.
#[derive(Clone, Debug)]
pub struct Document {
    pub uri: String,
    pub name: String,
    pub description: String,
    /// `text/plain` or `text/csv`.
    pub mime: &'static str,
    /// Its size in bytes, where known without making it.
    pub size: Option<u64>,
}

/// How much of a document is returned; the rest is cut, and the end says so.
const DOC_CAP: usize = 512 * 1024;

const RECORDS_REPORT: &str = "wraithguard://report/records";
const FILES_REPORT: &str = "wraithguard://report/files";
const RECORDS_CSV: &str = "wraithguard://report/records.csv";
const FILES_CSV: &str = "wraithguard://report/files.csv";

/// The documents the server offers: the setup's cfgs (`wraithguard://cfg/N`, the chain in
/// the order it is read), the rule files (`wraithguard://rules/N`, lowest priority first) and
/// the two reports of the last scans.
pub fn documents(config: &Config) -> Vec<Document> {
    let mut out = Vec::new();
    if let Ok(l) = load(config) {
        for (i, f) in l.cfg.files.iter().enumerate() {
            let name = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| f.to_string_lossy().into_owned());
            out.push(Document {
                uri: format!("wraithguard://cfg/{i}"),
                name,
                description: format!("The setup's cfg file {} of {} as it is on disk now ({}).", i + 1, l.cfg.files.len(), f.to_string_lossy()),
                mime: "text/plain",
                size: std::fs::metadata(f).ok().map(|m| m.len()),
            });
        }
    }
    for (i, (name, text)) in ordercore::why::read_rule_files(&config.rules).iter().enumerate() {
        out.push(Document {
            uri: format!("wraithguard://rules/{i}"),
            name: name.clone(),
            description: format!("Rule file {} (lowest priority first), as the sort reads it.", i + 1),
            mime: "text/plain",
            size: Some(text.len() as u64),
        });
    }
    out.push(Document {
        uri: RECORDS_REPORT.into(),
        name: "Record conflicts report".into(),
        description: "The text report of the last record-conflict scan (conflict_summary, record_diff and cell_coverage run it).".into(),
        mime: "text/plain",
        size: None,
    });
    out.push(Document {
        uri: RECORDS_CSV.into(),
        name: "Record conflicts (CSV)".into(),
        description: "The last record-conflict scan as the Conflicts page's Export CSV writes it, one record a row.".into(),
        mime: "text/csv",
        size: None,
    });
    out.push(Document {
        uri: FILES_REPORT.into(),
        name: "Loose-file conflicts report".into(),
        description: "The text report of the last loose-file scan (file_conflicts runs it).".into(),
        mime: "text/plain",
        size: None,
    });
    out.push(Document {
        uri: FILES_CSV.into(),
        name: "Loose-file conflicts (CSV)".into(),
        description: "The last loose-file scan as the Conflicts page's Export CSV writes it, one file a row.".into(),
        mime: "text/csv",
        size: None,
    });
    out
}

fn capped_text(text: String) -> String {
    if text.len() <= DOC_CAP {
        return text;
    }
    let mut at = DOC_CAP;
    while !text.is_char_boundary(at) {
        at -= 1;
    }
    format!("{}\n[cut: the first {at} of {} bytes]\n", &text[..at], text.len())
}

/// The stamp the loose-file scan is kept by: the cfgs, and each data folder's own entry.
fn files_stamp(l: &Loaded) -> Vec<(String, u64, u64)> {
    let mut stamp: Vec<(String, u64, u64)> = plugin_stamp(l, &[]);
    for d in &l.cfg.data {
        let (m, n) = mtime_len(d);
        stamp.push((d.to_string_lossy().into_owned(), m, n));
    }
    stamp
}

/// One document's text (cut at 512 KiB). The reports are the last scans' as kept; neither
/// starts a scan, and each says when the files have changed since.
pub fn read_document(config: &Config, cache: &Cache, uri: &str) -> Result<String, String> {
    let index = |prefix: &str| uri.strip_prefix(prefix).and_then(|n| n.parse::<usize>().ok());
    if let Some(i) = index("wraithguard://cfg/") {
        let l = load(config)?;
        let f = l.cfg.files.get(i).ok_or_else(|| format!("no cfg {i}: the setup has {}", l.cfg.files.len()))?;
        let bytes = std::fs::read(f).map_err(|e| format!("{}: {e}", f.to_string_lossy()))?;
        return Ok(capped_text(String::from_utf8_lossy(&bytes).into_owned()));
    }
    if let Some(i) = index("wraithguard://rules/") {
        let mut files = ordercore::why::read_rule_files(&config.rules);
        if i >= files.len() {
            return Err(format!("no rule file {i}: the server has {}", files.len()));
        }
        return Ok(capped_text(files.swap_remove(i).1));
    }
    if uri == RECORDS_REPORT {
        let l = load(config)?;
        let (order, _) = scan_order(&l, config);
        // the shared cache first: the last scan of this load order as it is, the program's or ours
        if let (Some(c), Some(sig)) = (cache.shared(), records_signature(&l, &order))
            && let Some(r) = keycache::last(c, keycache::Last::Records, &sig)
        {
            return Ok(capped_text(format!("From the last record-conflict scan of this load order as it is now, by {}.\n\n{}", r.by, r.text)));
        }
        let Some(s) = held(&cache.records)? else {
            return Ok("No record-conflict scan of this load order as it is now: call conflict_summary first (a scan on Wraithguard Toolkit's Conflicts page counts too, when the server shares its cache).\n".into());
        };
        let stale = if plugin_stamp(&l, &order) == s.stamp { "" } else { "Note: the plugins or cfgs have changed since this scan; call conflict_summary for a fresh one.\n\n" };
        return Ok(capped_text(format!("{stale}{}", records::report(&s.list, &s.stats, false, keycache::LAST_LISTED))));
    }
    if uri == FILES_REPORT {
        let l = load(config)?;
        if let (Some(c), Some(sig)) = (cache.shared(), keycache::folders_signature(&l.cfg.data))
            && let Some(r) = keycache::last(c, keycache::Last::Files, &sig)
        {
            return Ok(capped_text(format!(
                "From the last loose-file scan of these data folders, by {}. A file changed deep inside a folder does not change the folder, so call file_conflicts with rescan after such a change.\n\n{}",
                r.by, r.text
            )));
        }
        let Some(s) = held(&cache.files)? else {
            return Ok("No loose-file scan of these data folders yet: call file_conflicts first (a scan on Wraithguard Toolkit's Conflicts page counts too, when the server shares its cache).\n".into());
        };
        let stale = if files_stamp(&l) == s.stamp { "" } else { "Note: the cfgs or data folders have changed since this scan; call file_conflicts for a fresh one.\n\n" };
        let mesh: Vec<Option<conflictcore::resources::MeshColumns>> = vec![None; s.list.len()];
        return Ok(capped_text(format!("{stale}{}", conflictcore::resources::report(&s.list, &s.stats, &mesh, false, keycache::LAST_LISTED))));
    }
    if uri == RECORDS_CSV {
        let l = load(config)?;
        let (order, _) = scan_order(&l, config);
        let Some(s) = held(&cache.records)? else {
            return Ok("No record-conflict scan held by this server: call conflict_summary first.\n".into());
        };
        if plugin_stamp(&l, &order) != s.stamp {
            return Err("the plugins or cfgs have changed since the last scan: call conflict_summary for a fresh one".into());
        }
        return Ok(capped_text(records::conflict_csv(&s.list)));
    }
    if uri == FILES_CSV {
        let l = load(config)?;
        let Some(s) = held(&cache.files)? else {
            return Ok("No loose-file scan held by this server: call file_conflicts first.\n".into());
        };
        if files_stamp(&l) != s.stamp {
            return Err("the cfgs or data folders have changed since the last scan: call file_conflicts for a fresh one".into());
        }
        let mesh: Vec<Option<conflictcore::resources::MeshColumns>> = vec![None; s.list.len()];
        return Ok(capped_text(conflictcore::resources::csv(&s.list, &mesh)));
    }
    Err(format!("no document {uri:?} (resources/list names them)"))
}



// ------------------------------------------------------------------ land settings (G-16)

#[derive(Debug, Serialize, JsonSchema)]
pub struct LandLayer {
    /// `height_map`, `vertex_colors`, `texture_indices` or `world_map_data`.
    pub name: String,
    /// False: this plugin's changes to the layer are left out of Merge Lands.
    pub included: bool,
    /// `Auto`, `Resolve`, `Overwrite`, `Ignore` or `Curvature`.
    pub strategy: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct LandMeta {
    pub plugin: String,
    /// The settings file beside the plugin (`<name>.mergedlands.toml`).
    pub path: String,
    pub exists: bool,
    /// Why a file that is there does not read (the settings below are then the defaults).
    pub error: Option<String>,
    /// `Auto` (the default), `Patch` or `MergedLands` (a plugin Merge Lands wrote, which the merge
    /// leaves out).
    pub meta_type: String,
    /// Every layer, the file's settings or the defaults.
    pub layers: Vec<LandLayer>,
    pub meta_types: Vec<String>,
    pub strategies: Vec<String>,
}

/// A plugin's Merge Lands settings (`landcore::meta`, the Land page's Merge Settings editor): its
/// `.mergedlands.toml`, or the defaults when it has none.
pub fn land_meta(config: &Config, plugin: &str) -> Result<LandMeta, String> {
    use landcore::meta;
    let l = load(config)?;
    let (name, path) = crate::write::plugin_file(&l, plugin)?;
    let file = meta::meta_path_for(&path);
    let exists = file.is_file();
    let (m, error) = match meta::load_meta(&path) {
        Ok(m) => (m, None),
        Err(e) => (meta::PluginMeta::default(), Some(e.0)),
    };
    Ok(LandMeta {
        plugin: name,
        path: file.to_string_lossy().into_owned(),
        exists,
        error,
        meta_type: m.meta_type.clone(),
        layers: m.full().into_iter().map(|(n, s)| LandLayer { name: n.into(), included: s.included, strategy: s.conflict_strategy.name().into() }).collect(),
        meta_types: meta::META_TYPES.iter().map(|s| (*s).to_string()).collect(),
        strategies: meta::STRATEGY_NAMES.iter().map(|s| (*s).to_string()).collect(),
    })
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct ForkSettings {
    /// The file read (`merged_lands.toml`).
    pub path: String,
    /// Plugins (and folders) it leaves out.
    pub ignore: Vec<String>,
    /// Its cells left out, as the file writes them.
    pub cells: String,
    /// Where it writes its merge, if it says (`merge_lands` still writes into `home`).
    pub output: Option<String>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct LandMergeSettings {
    /// The data folder Merge Lands writes into (the one holding most of the load order).
    pub home: Option<String>,
    /// The file it writes.
    pub name: String,
    /// A file of that name is already there.
    pub exists: bool,
    /// The plugins Merge Lands leaves out unless `ignore_plugins` or the fork's file says otherwise.
    pub default_ignore: Vec<String>,
    /// OpenMWMergedLands' settings for this setup, if there are any: what `merge_lands`'
    /// `fork_config` reads.
    pub fork: Option<ForkSettings>,
    /// The folders looked in for them.
    pub fork_looked: Vec<String>,
    /// Why the fork's file did not read, if it did not.
    pub fork_error: Option<String>,
}

/// The folders OpenMWMergedLands looks in for its settings, for this setup (beside the cfg, then
/// OpenMW's config folder), as the CLI finds them.
pub(crate) fn fork_folders(config: &Config) -> Vec<PathBuf> {
    let spec = ordercore::install::spec(&config.setup);
    let cfg = ordercore::install::feeds_openmw(&config.setup).or_else(|| (spec.kind.name() == "openmw").then(|| PathBuf::from(&spec.path)));
    landcore::forkconfig::folders_for(cfg.as_deref())
}

/// Where Merge Lands writes, what it leaves out by default, and OpenMWMergedLands' own settings
/// for this setup (the Land page's `land_merge_home` and `land_merge_fork_config`).
pub fn land_merge_settings(config: &Config) -> Result<LandMergeSettings, String> {
    use landcore::{forkconfig, service};
    let l = load(config)?;
    let order = l.cfg.plugins();
    let folders: Vec<PathBuf> = l.cfg.data.iter().filter(|d| d.is_dir()).cloned().collect();
    let home = service::home_folder(&folders, &order);
    let looked = fork_folders(config);
    let (fork, fork_error) = match forkconfig::find(&looked).map(|f| forkconfig::read(&f)) {
        None => (None, None),
        Some(Ok(f)) => (
            Some(ForkSettings {
                path: f.path.to_string_lossy().into_owned(),
                ignore: f.ignore,
                cells: f.cells_text,
                output: f.output_dir.map(|d| d.to_string_lossy().into_owned()),
            }),
            None,
        ),
        Some(Err(e)) => (None, Some(e)),
    };
    Ok(LandMergeSettings {
        exists: home.as_ref().is_some_and(|h| h.join(service::DEFAULT_NAME).is_file()),
        home: home.map(|h| h.to_string_lossy().into_owned()),
        name: service::DEFAULT_NAME.into(),
        default_ignore: service::DEFAULT_IGNORE.iter().map(|s| (*s).to_string()).collect(),
        fork,
        fork_looked: looked.iter().map(|d| d.to_string_lossy().into_owned()).collect(),
        fork_error,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The fixture install (`tests/fixture`) copied to a fresh temp folder.
    fn fixture(name: &str) -> PathBuf {
        fn copy(from: &std::path::Path, to: &std::path::Path) {
            std::fs::create_dir_all(to).unwrap();
            for e in std::fs::read_dir(from).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() { copy(&p, &to.join(e.file_name())) } else { std::fs::copy(&p, to.join(e.file_name())).map(drop).unwrap() }
            }
        }
        let d = std::env::temp_dir().join(format!("wg-mcp-engine-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        copy(&PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixture"), &d);
        d
    }

    #[test]
    fn the_load_order_snapshot_is_shared_until_its_files_change() {
        let d = fixture("snapshot");
        let cfg = d.join("openmw.cfg");
        let config = Config { setup: cfg.to_string_lossy().into_owned(), ..Config::default() };
        let first = load(&config).unwrap();
        assert!(Arc::ptr_eq(&first, &load(&config).unwrap()), "an unchanged setup is read once");
        let mut text = std::fs::read_to_string(&cfg).unwrap();
        text.push_str("# a line more\n");
        std::fs::write(&cfg, text).unwrap();
        let after_cfg = load(&config).unwrap();
        assert!(!Arc::ptr_eq(&first, &after_cfg), "a changed cfg is read again");
        std::fs::write(d.join("mods/20 Tweaks/WG_Tweaks.esp"), b"").unwrap();
        assert!(!Arc::ptr_eq(&after_cfg, &load(&config).unwrap()), "a changed plugin is read again");
        let _ = std::fs::remove_dir_all(d);
    }
}