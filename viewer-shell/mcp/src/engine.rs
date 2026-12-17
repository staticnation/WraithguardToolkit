//! The work of each tool, over the core crates and nothing else: no MCP types in here, so the
//! functions test (and later serve over HTTP) the same. Everything is read-only.
//!
//! A tool never takes a path: the setup (`--setup`), the rule files (`--rules`) and the
//! exclusion patterns (`--exclude`) are fixed when the server starts. That is the whole of
//! Phase 1's path story: nothing a model sends can name a file.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;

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

fn capped(items: Vec<String>) -> Capped {
    let total = items.len();
    Capped { total, truncated: total > SHORT_CAP, items: items.into_iter().take(SHORT_CAP).collect() }
}

// ------------------------------------------------------------------ the setup

/// The setup read: its plugins, and where they are.
struct Loaded {
    kind: &'static str,
    cfg: ordercore::cfg::OpenmwCfg,
    index: PluginIndex,
}

fn load(config: &Config) -> Result<Loaded, String> {
    if config.setup.trim().is_empty() {
        return Err("the server was started without --setup".into());
    }
    let kind = ordercore::install::spec(&config.setup).kind.name();
    let cfg = ordercore::install::read(&config.setup)?;
    let dirs: Vec<String> = cfg.data.iter().map(|d| d.to_string_lossy().into_owned()).collect();
    let index = PluginIndex::build(&dirs);
    Ok(Loaded { kind, cfg, index })
}

fn need_rules(config: &Config) -> Result<(), String> {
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
    /// `momw` mode: warnings from the predicate rules, MOMW's list and the master check.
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
    Ok(SortPlan {
        mode: "plain".into(),
        plugins: got.order.len(),
        already_sorted: got.moved.is_empty(),
        moves: page(&moves, offset, limit),
        added: capped(Vec::new()),
        refused_rules: capped(got.conflicts.iter().map(|(a, b)| format!("{a} before {b}")).collect()),
        notes: capped(got.notes.clone()),
        warnings: capped(Vec::new()),
        read_only: true,
    })
}

/// The CLI's default sort (`plan::compute_plan`), computed and not exported.
fn sort_plan_momw(config: &Config, offset: Option<usize>, limit: Option<usize>) -> Result<SortPlan, String> {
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
        rules: config.rules.clone(),
        ..PlanArgs::default()
    };
    let got = match plan::compute_plan(&args) {
        Ok(g) => g,
        Err(PlanError::Refused { message, .. }) => return Err(message),
        Err(PlanError::Unsupported) => {
            return Err("this setup holds something the sort does not read: a file that is not UTF-8, or one that could not be opened".into());
        }
    };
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

/// What a scan answers, kept while the files are as they were.
pub struct Scanned {
    stamp: Vec<(String, u64, u64)>,
    list: Vec<Conflict>,
    stats: records::Stats,
}

/// The last conflict scan, so paging through it does not read every plugin again.
#[derive(Default)]
pub struct Cache(Mutex<Option<Arc<Scanned>>>);

fn mtime_len(p: &std::path::Path) -> (u64, u64) {
    std::fs::metadata(p)
        .map(|m| (m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos() as u64), m.len()))
        .unwrap_or((0, 0))
}

pub fn conflict_summary(
    config: &Config,
    cache: &Cache,
    plugin: Option<&str>,
    record_type: Option<&str>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<ConflictSummary, String> {
    let l = load(config)?;
    let (order, _excluded) = records::filter_plugins(&l.cfg.content, &config.exclude);
    let find = records::in_index(&l.index);
    // The files as they are now: each plugin's size and modified time, and the cfgs'.
    let mut stamp: Vec<(String, u64, u64)> = Vec::new();
    for f in &l.cfg.files {
        let (m, n) = mtime_len(f);
        stamp.push((f.to_string_lossy().into_owned(), m, n));
    }
    for name in &order {
        let (m, n) = find(name).map_or((0, 0), |p| mtime_len(&p));
        stamp.push((name.clone(), m, n));
    }
    let held = cache.0.lock().map_err(|_| "the scan cache is poisoned")?.clone();
    let (scan, from_cache) = match held {
        Some(s) if s.stamp == stamp => (s, true),
        _ => {
            let scan = records::scan_touch(&order, &find, &records::plugin_keys);
            let (list, stats) = records::conflicts(&scan, &order);
            let s = Arc::new(Scanned { stamp, list, stats });
            *cache.0.lock().map_err(|_| "the scan cache is poisoned")? = Some(s.clone());
            (s, false)
        }
    };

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
    let want_type = record_type.map(str::to_lowercase);
    let rows: Vec<ConflictRow> = scan
        .list
        .iter()
        .filter(|c| want_plugin.as_ref().is_none_or(|w| c.plugins.iter().any(|p| p.to_lowercase() == *w)))
        .filter(|c| want_type.as_ref().is_none_or(|t| c.rtype.to_lowercase() == *t))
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
