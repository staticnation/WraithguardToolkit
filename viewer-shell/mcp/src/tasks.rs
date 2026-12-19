//! Merge Lands and Merge objects as tasks (Phase 3): a merge reads the whole load order and can
//! run for minutes, longer than a client waits for one call. `merge_lands` and `merge_objects`
//! start one on a thread of its own and answer with its number at once; `task_status` pages
//! through what it has said so far and, once it ends, what came of it; `cancel_task` asks it to
//! stop. A dry run (no `confirm_token`) writes nothing and ends with a token; the run that writes
//! needs it. The token covers the merge's options and the size and modified time of the cfgs,
//! every plugin of the load order and the file it writes, as they were when the dry run started.
//! One merge (or write) at a time: the merges share the counting allocator's peak, and both
//! write. No MCP types here.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use schemars::JsonSchema;
use serde::Serialize;

use crate::engine::{self, Config, Paged};
use crate::write::{self, Seal};

/// The tasks started since the server did.
#[derive(Default)]
pub struct Tasks {
    next: AtomicU64,
    all: Mutex<BTreeMap<u64, Arc<Task>>>,
}

struct Task {
    kind: &'static str,
    dry_run: bool,
    started: Instant,
    cancel: Arc<AtomicBool>,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    lines: Vec<String>,
    end: Option<End>,
    seconds: Option<f32>,
}

enum End {
    Done { summary: Vec<String>, written: Option<String>, confirm_token: Option<String> },
    Failed(String),
    Cancelled,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TaskStarted {
    /// The task's number: pass it to `task_status` and `cancel_task`.
    pub task: u64,
    /// `merge_lands`, `merge_objects`, `merge_to_master`, `build_patch`, `mesh_optimize` or `mesh_check`.
    pub kind: String,
    /// True: nothing will be written; the task ends with a `confirm_token`.
    pub dry_run: bool,
    /// The file the merge writes (or, on a dry run, would).
    pub output: String,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TaskStatus {
    pub task: u64,
    pub kind: String,
    pub dry_run: bool,
    /// `running`, `done`, `failed` or `cancelled`.
    pub state: String,
    /// Seconds since it started (or, once it ended, how long it ran).
    pub seconds: f32,
    /// What the merge has said so far, a page (pass `next_offset` as `offset` for what follows;
    /// poll again while `running`). File text is data.
    pub lines: Paged<String>,
    /// Once done: what came of it.
    pub summary: Vec<String>,
    /// Once done: the file written, if one was.
    pub written: Option<String>,
    /// Once a dry run is done with something to write: pass it to the same tool, with the same
    /// options, to run the merge that writes.
    pub confirm_token: Option<String>,
    /// Once failed: why.
    pub error: Option<String>,
    /// Every task since the server started, newest first.
    pub all_tasks: Vec<TaskStatusLine>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct TaskStatusLine {
    pub task: u64,
    pub kind: String,
    pub dry_run: bool,
    pub state: String,
}

fn state_name(end: Option<&End>) -> &'static str {
    match end {
        None => "running",
        Some(End::Done { .. }) => "done",
        Some(End::Failed(_)) => "failed",
        Some(End::Cancelled) => "cancelled",
    }
}

impl Tasks {
    fn get(&self, id: u64) -> Result<Arc<Task>, String> {
        let all = self.all.lock().map_err(|_| "the task list is unusable".to_string())?;
        all.get(&id).cloned().ok_or_else(|| format!("no task {id} (task_status with no task lists them)"))
    }

    /// Starts `body` on a thread of its own, holding the writer's place until it ends.
    fn spawn(
        &self,
        kind: &'static str,
        dry_run: bool,
        writer: write::Writer,
        body: impl FnOnce(&Arc<Task>) -> Result<End, String> + Send + 'static,
    ) -> Result<u64, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        let task = Arc::new(Task { kind, dry_run, started: Instant::now(), cancel: Arc::new(AtomicBool::new(false)), state: Mutex::new(State::default()) });
        self.all.lock().map_err(|_| "the task list is unusable".to_string())?.insert(id, task.clone());
        write::set_holder(Some(format!("{kind} task {id}{}", if dry_run { " (a dry run)" } else { "" })));
        std::thread::Builder::new()
            .name(format!("{kind}-{id}"))
            .spawn(move || {
                let end = match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| body(&task))) {
                    Ok(Ok(end)) => end,
                    Ok(Err(e)) => End::Failed(e),
                    Err(_) => End::Failed("the merge stopped on an internal error".into()),
                };
                // The writer's place is let go before the task says it is done: a client that sees
                // `done` may write at once, and must not be told the place is still taken (the file
                // lock is slower to release on Windows).
                drop(writer);
                write::set_holder(None);
                let mut s = task.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
                s.seconds = Some(task.started.elapsed().as_secs_f32());
                s.end = Some(end);
            })
            .map_err(|e| {
                write::set_holder(None);
                format!("the merge could not be started: {e}")
            })?;
        Ok(id)
    }

    /// A task's state (`id`; none: the newest) and a page of what it said.
    pub fn status(&self, id: Option<u64>, offset: Option<usize>, limit: Option<usize>) -> Result<TaskStatus, String> {
        let all_tasks: Vec<TaskStatusLine> = {
            let all = self.all.lock().map_err(|_| "the task list is unusable".to_string())?;
            all.iter()
                .rev()
                .map(|(id, t)| {
                    let s = t.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
                    TaskStatusLine { task: *id, kind: t.kind.into(), dry_run: t.dry_run, state: state_name(s.end.as_ref()).into() }
                })
                .collect()
        };
        let id = match id.or_else(|| all_tasks.first().map(|t| t.task)) {
            Some(id) => id,
            None => return Err("no task has been started (merge_lands and merge_objects start one)".into()),
        };
        let t = self.get(id)?;
        let s = t.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let (mut summary, mut written, mut confirm_token, mut error) = (Vec::new(), None, None, None);
        match &s.end {
            Some(End::Done { summary: s, written: w, confirm_token: c }) => {
                summary.clone_from(s);
                written.clone_from(w);
                confirm_token.clone_from(c);
            }
            Some(End::Failed(e)) => error = Some(e.clone()),
            _ => {}
        }
        Ok(TaskStatus {
            task: id,
            kind: t.kind.into(),
            dry_run: t.dry_run,
            state: state_name(s.end.as_ref()).into(),
            seconds: s.seconds.unwrap_or_else(|| t.started.elapsed().as_secs_f32()),
            lines: engine::page(&s.lines, offset, limit),
            summary,
            written,
            confirm_token,
            error,
            all_tasks,
        })
    }

    /// Waits up to `limit` for task `id` to end; true once it has.
    fn wait(&self, id: u64, limit: std::time::Duration) -> bool {
        let Ok(t) = self.get(id) else { return true };
        let until = Instant::now() + limit;
        loop {
            if t.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner).end.is_some() {
                return true;
            }
            if Instant::now() >= until {
                return false;
            }
            std::thread::sleep(std::time::Duration::from_millis(50));
        }
    }

    /// Asks a running task to stop. Merge Lands stops between its steps and writes nothing;
    /// Merge objects runs to its end (its merge has no place to stop).
    pub fn cancel(&self, id: u64) -> Result<String, String> {
        let t = self.get(id)?;
        let s = t.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        if s.end.is_some() {
            return Ok(format!("task {id} has already ended ({})", state_name(s.end.as_ref())));
        }
        t.cancel.store(true, Ordering::Relaxed);
        Ok(if t.kind == "merge_lands" {
            format!("task {id} will stop at its next step and write nothing")
        } else if t.kind.starts_with("mesh_") {
            format!("task {id} will stop at its next mesh: the meshes written by then stay (a measuring pass runs to its end, then writes nothing)")
        } else if t.kind == "merge_to_master" {
            format!("task {id} (Merge to master) cannot stop part way: it runs to its end. A dry run writes nothing; a run that writes will write")
        } else {
            format!("task {id} (Merge objects) cannot stop part way: it runs to its end. A dry run writes nothing; a run that writes will write")
        })
    }
}

fn say(task: &Task, line: &str) {
    task.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner).lines.push(line.to_string());
}

/// The setup's data folders that are there, its load order, and the folder the merges write
/// into when none is named (the data folder holding most of the load order, as the program
/// and the CLI pick it).
struct Inputs {
    dirs: Vec<PathBuf>,
    order: Vec<String>,
    home: PathBuf,
    /// The files whose size and time the token covers: the cfgs and the plugins.
    touched: Vec<PathBuf>,
}

fn inputs(config: &Config) -> Result<Inputs, String> {
    let l = engine::load(config)?;
    let dirs: Vec<PathBuf> = l.cfg.data.iter().filter(|d| d.is_dir()).cloned().collect();
    let order = l.cfg.plugins();
    let home = landcore::service::home_folder(&dirs, &order)
        .ok_or("no data folder holds any plugin of the load order, so there is no folder to write the merge into")?;
    let mut touched: Vec<PathBuf> = l.cfg.files.clone();
    touched.extend(order.iter().filter_map(|n| l.index.find(n).map(std::path::Path::to_path_buf)));
    Ok(Inputs { dirs, order, home, touched })
}

/// The token of a merge: its kind and options, and the files it reads and the one it writes.
fn seal(kind: &str, options: &str, touched: &[PathBuf], output: &std::path::Path) -> String {
    let mut s = Seal::new(kind, options);
    for p in touched {
        s.file(p);
    }
    s.file(output);
    s.token()
}

/// Checks a merge's token before it writes, or makes the dry run's.
fn token_for(kind: &str, options: &str, touched: &[PathBuf], output: &std::path::Path, token: Option<&str>) -> Result<String, String> {
    let now = seal(kind, options, touched, output);
    match token.map(str::trim).filter(|t| !t.is_empty()) {
        None => Ok(now),
        Some(t) if t == now => Ok(now),
        Some(_) => Err(write::STALE.into()),
    }
}

/// Merge Lands' options, as the Land page and the CLI have them.
#[derive(Default)]
pub struct MergeLands<'a> {
    /// `load_order` (default) or `masters`: what a plugin's change is measured against.
    pub model: Option<&'a str>,
    /// Plugins left out, by file name, instead of the fork's defaults.
    pub ignore: Option<&'a [String]>,
    /// Cells left out for every plugin, `X,Y` (or `X,Y;X,Y`).
    pub cell_ignore: &'a [String],
    /// Cells left out for one plugin, `PLUGIN=X,Y;X,Y`, instead of the defaults.
    pub cell_ignore_by_plugin: Option<&'a [String]>,
    /// Also repair the seams the terrain already has, up to this gap in world units.
    pub repair_seams: Option<i32>,
    /// Cells whose borders `repair_seams` never touches.
    pub seam_except: &'a [String],
    /// Write the world maps as the merge has them (the fork's way).
    pub keep_world_map: bool,
    /// Stop, writing nothing, at a height step that cannot be stored or repaired.
    pub strict_steps: bool,
    /// Take what OpenMWMergedLands leaves out from its `merged_lands.toml` (found beside the cfg or
    /// in OpenMW's config folder). Its output folder is not taken: the merge writes where it always does.
    pub fork_config: bool,
}

/// Cells from text (`X,Y;X,Y`) for the option named `what`.
fn cells_of(text: &str, what: &str) -> Result<std::collections::BTreeSet<(i64, i64)>, String> {
    landcore::pipeline::parse_cell_list(text).map_err(|w| format!("{what}: {w}"))
}

/// A plugin name from the model: a file name, never a path (a folder is the fork config's to name).
fn plugin_name(name: &str, what: &str) -> Result<String, String> {
    let n = name.trim();
    if n.is_empty() || n.contains(['/', '\\']) {
        return Err(format!("{what}: {name:?} is not a plugin's file name"));
    }
    Ok(n.to_string())
}

/// Merge Lands (`landcore::service::build_merged_lands`, the Land page's and the CLI's): the
/// load order's land merged into `Merged Lands.esp` in the data folder holding most of it, with
/// the page's model, plugins and cells left out, seam repair, world maps, step clamping and
/// OpenMWMergedLands' settings.
pub fn merge_lands(config: &Config, tasks: &Tasks, m: &MergeLands, token: Option<&str>) -> Result<TaskStarted, String> {
    use landcore::pipeline::{DiffModel, ExistingSeams};
    use landcore::service::{DEFAULT_NAME, MergeOptions, build_merged_lands};
    write::may_write(config)?;
    let model_name = match m.model.map(|x| x.trim().to_lowercase()).as_deref() {
        None | Some("" | "load_order") => "load_order",
        Some("masters") => "masters",
        Some(other) => return Err(format!("model {other:?}: `load_order` or `masters`")),
    };
    // Everything the model gave is read before anything starts.
    let ignore: Option<Vec<String>> = match m.ignore {
        None => None,
        Some(list) => Some(list.iter().map(|n| plugin_name(n, "ignore")).collect::<Result<_, _>>()?),
    };
    let mut everywhere = std::collections::BTreeSet::new();
    for e in m.cell_ignore {
        everywhere.extend(cells_of(e, "cell_ignore")?);
    }
    let by_plugin = match m.cell_ignore_by_plugin {
        None => None,
        Some(list) => {
            let mut out: std::collections::BTreeMap<String, std::collections::BTreeSet<(i64, i64)>> = Default::default();
            for e in list {
                let (name, cells) = e.split_once('=').ok_or_else(|| format!("cell_ignore_by_plugin: {e:?} is not PLUGIN=X,Y;X,Y"))?;
                let name = plugin_name(name, "cell_ignore_by_plugin")?.to_ascii_lowercase();
                out.entry(name).or_default().extend(cells_of(cells, &format!("cell_ignore_by_plugin {e:?}"))?);
            }
            Some(out)
        }
    };
    let mut except = std::collections::BTreeSet::new();
    for e in m.seam_except {
        except.extend(cells_of(e, "seam_except")?);
    }
    if m.repair_seams.is_some_and(|g| g < 1) {
        return Err("repair_seams: a gap in world units, 1 or more (the page's default is 24)".into());
    }
    if m.repair_seams.is_none() && !except.is_empty() {
        return Err("seam_except: only with repair_seams".into());
    }
    let fork = if m.fork_config {
        use landcore::forkconfig;
        let looked = engine::fork_folders(config);
        let file = forkconfig::find(&looked).ok_or_else(|| {
            format!("fork_config: no {} in {}", forkconfig::FILE_NAME, looked.iter().map(|d| d.display().to_string()).collect::<Vec<_>>().join(", "))
        })?;
        Some(forkconfig::read(&file)?)
    } else {
        None
    };

    let Inputs { dirs, order, home, touched } = inputs(config)?;
    let output = home.join(DEFAULT_NAME);
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let mut opts = MergeOptions {
        output: Some(output.clone()),
        dry_run: false,
        model: if model_name == "masters" { DiffModel::Masters } else { DiffModel::LoadOrder },
        allow_clamping: !m.strict_steps,
        keep_world_map: m.keep_world_map,
        ..MergeOptions::default()
    };
    // As the CLI layers them: the fork's file, then what was given here over it.
    if let Some(f) = &fork {
        opts.ignore = f.ignore.clone();
        opts.ignored_cells = f.ignored_cells.clone();
    }
    if let Some(ignore) = ignore {
        opts.ignore = ignore;
    }
    if !everywhere.is_empty() || fork.is_none() {
        opts.ignored_cells.everywhere = everywhere;
    }
    if let Some(by_plugin) = by_plugin {
        opts.ignored_cells.by_plugin = by_plugin;
    }
    if let Some(gap) = m.repair_seams {
        opts.existing_seams = Some(ExistingSeams { max_gap: gap, except });
    }
    // The token covers every option as resolved (the fork's file included), not the dry run flag.
    let sealed = token_for("merge_lands", &format!("{opts:?}"), &touched, &output, token)?;
    opts.dry_run = dry_run;
    let writer = write::writer(config)?;
    let shown = output.to_string_lossy().into_owned();
    let fork_note = fork.as_ref().map(|f| {
        let mut n = format!("OpenMWMergedLands' settings: {}", f.path.display());
        if f.output_dir.is_some() {
            n.push_str(" (its output folder is not used: the merge writes into the data folder holding most of the load order)");
        }
        n
    });
    let id = tasks.spawn("merge_lands", dry_run, writer, move |task| {
        let mut opts = opts;
        opts.cancel = Some(task.cancel.clone());
        let mut tell = |line: &str| say(task, line);
        if let Some(n) = &fork_note {
            tell(n);
        }
        tell(&format!("{} plugin(s) in the load order, {} data folder(s); writing into {}", order.len(), dirs.len(), home.display()));
        match build_merged_lands(&dirs, &order, &opts, &mut tell) {
            Ok(r) => {
                let mut summary = r.notes.clone();
                summary.push(format!(
                    "{} cell(s), {} texture(s); {} contested, {} seam and {} slope vertices repaired, {} clamped",
                    r.cells_written, r.textures_written, r.contested, r.seam_vertices, r.slope_vertices, r.clamped
                ));
                if r.output.is_some() && !order.iter().any(|n| n.eq_ignore_ascii_case(DEFAULT_NAME)) {
                    summary.push(format!("Load it last: add content={DEFAULT_NAME} at the end of the cfg's content= lines."));
                }
                let wrote = !dry_run && r.output.is_some();
                Ok(End::Done {
                    summary,
                    written: if wrote { r.output.map(|p| p.to_string_lossy().into_owned()) } else { None },
                    confirm_token: (dry_run && r.cells_written > 0).then_some(sealed),
                })
            }
            Err(_) if task.cancel.load(Ordering::Relaxed) => Ok(End::Cancelled),
            Err((error, _)) => Err(format!("Merge Lands stopped: {error}")),
        }
    })?;
    Ok(TaskStarted { task: id, kind: "merge_lands".into(), dry_run, output: shown })
}

/// Merge objects' options, as the Tools page has them.
#[derive(Default)]
pub struct MergeObjects<'a> {
    /// Only the leveled lists, into `multipatch.esp`.
    pub lists_only: bool,
    /// Record types (four-letter tags) instead of the default ones.
    pub types: &'a [String],
    /// Inventories merged inclusively.
    pub inclusive: bool,
    /// The fixes (`fogbug`, `summons`, `cellnames`, or `all`); none given: all three, as the page
    /// starts.
    pub patches: Option<&'a [String]>,
    /// Plugins left out, by name.
    pub ignore: &'a [String],
    /// `regex = true|false` lines over ids in lower case, the last match deciding.
    pub filters: &'a [String],
    /// The merged plugin's file name instead of the default.
    pub out: Option<&'a str>,
}

const MERGED_BY_US: &[u8] = b"Merged objects made by Wraithguard Toolkit";

/// Whether a plugin on disk is one Merge objects wrote (its header's description says so).
fn merged_by_us(path: &std::path::Path) -> bool {
    use std::io::Read;
    let mut head = vec![0u8; 400];
    let n = std::fs::File::open(path).and_then(|mut f| f.read(&mut head)).unwrap_or(0);
    head[..n].windows(MERGED_BY_US.len()).any(|w| w == MERGED_BY_US)
}

/// Merge objects (`editcore::mergeobjects::run`, the Tools page's and the CLI's, TES3Merge's
/// way): the records two plugins change merged into `Merged Objects.esp` (`lists_only`: the
/// leveled lists, into `multipatch.esp`), in the data folder holding most of the load order, with
/// the page's fixes, inventories, plugins left out, id filters and file name.
pub fn merge_objects(config: &Config, tasks: &Tasks, m: &MergeObjects, token: Option<&str>) -> Result<TaskStarted, String> {
    use editcore::mergeobjects::{Options, lists_only as lists, run};
    write::may_write(config)?;
    let mut opts = Options::default();
    let types: Vec<String> = m.types.iter().map(|t| t.trim().to_uppercase()).filter(|t| !t.is_empty()).collect();
    if let Some(bad) = types.iter().find(|t| t.len() != 4) {
        return Err(format!("record type {bad:?}: a four-letter tag (NPC_, LEVI, CREA)"));
    }
    if !types.is_empty() {
        opts.types = types;
    }
    if m.lists_only {
        opts = lists(opts);
    }
    opts.inclusive = m.inclusive;
    if let Some(patches) = m.patches {
        let mut on = [false; 3];
        for p in patches.iter().map(|p| p.trim().to_lowercase()).filter(|p| !p.is_empty()) {
            match p.as_str() {
                "fogbug" => on[0] = true,
                "summons" => on[1] = true,
                "cellnames" => on[2] = true,
                "all" => on = [true; 3],
                other => return Err(format!("fix {other:?}: `fogbug`, `summons`, `cellnames` or `all`")),
            }
        }
        (opts.fogbug, opts.summons, opts.cellnames) = (on[0], on[1], on[2]);
    }
    if m.ignore.len() > 1024 {
        return Err(format!("{} plugins left out: at most 1024", m.ignore.len()));
    }
    opts.ignore = m.ignore.iter().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    if let Some(bad) = opts.ignore.iter().find(|n| n.contains(['/', '\\'])) {
        return Err(format!("{bad:?}: leave a plugin out by its file name, not a path"));
    }
    if m.filters.len() > 200 {
        return Err(format!("{} filters: at most 200", m.filters.len()));
    }
    let mut filters = String::new();
    for f in m.filters.iter().map(|f| f.trim()).filter(|f| !f.is_empty()) {
        let good = f.len() <= 500
            && !f.contains(['\n', '\r'])
            && f.rsplit_once('=').is_some_and(|(re, allow)| !re.trim().is_empty() && matches!(allow.trim().to_lowercase().as_str(), "true" | "false"));
        if !good {
            return Err(format!("filter {f:?}: one line, `regex = true` (merge the ids it matches) or `regex = false` (leave them out)"));
        }
        filters.push_str(f);
        filters.push('\n');
    }
    let l = engine::load(config)?;
    if let Some(name) = m.out.map(str::trim).filter(|n| !n.is_empty()) {
        let low = name.to_ascii_lowercase();
        if name.contains(['/', '\\', ':']) || name.contains("..") || ![".esp", ".esm", ".omwaddon"].iter().any(|e| low.ends_with(e) && low.len() > e.len()) {
            return Err(format!("{name:?}: `out` is a file name ending .esp, .esm or .omwaddon, not a path"));
        }
        opts.file_name = name.to_string();
    }
    let Inputs { home, touched, .. } = inputs(config)?;
    let output = home.join(&opts.file_name);
    // The merge leaves its own output out, so a name that is another plugin would be overwritten
    // by a merge that did not read it: only a plugin Merge objects wrote (or its own default
    // names) is written over.
    let defaults = ["merged objects.esp", "multipatch.esp"];
    if !defaults.contains(&opts.file_name.to_lowercase().as_str()) {
        let there = l.index.find(&opts.file_name).map(std::path::Path::to_path_buf).into_iter().chain(output.is_file().then(|| output.clone()));
        for p in there {
            if !merged_by_us(&p) {
                return Err(format!("{} is a plugin Merge objects did not write: name the merged plugin something else", p.display()));
            }
        }
    }
    let options = serde_json::json!({
        "lists_only": opts.lists_only, "types": opts.types, "inclusive": opts.inclusive,
        "fixes": [opts.fogbug, opts.summons, opts.cellnames], "ignore": opts.ignore.iter().map(|s| s.to_lowercase()).collect::<Vec<_>>(),
        "filters": filters, "out": opts.file_name.to_lowercase(),
    })
    .to_string();
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let sealed = token_for("merge_objects", &options, &touched, &output, token)?;
    let writer = write::writer(config)?;
    let setup = config.setup.clone();
    let id = tasks.spawn("merge_objects", dry_run, writer, move |task| {
        say(task, &format!("merging into {}", home.display()));
        let r = run(&setup, Some(&home), opts, &filters, dry_run)?;
        for l in &r.lines {
            say(task, l);
        }
        let merged = r.outcome.records.len();
        Ok(End::Done {
            summary: vec![r.status.clone()],
            written: r.written.map(|p| p.to_string_lossy().into_owned()),
            confirm_token: (dry_run && merged > 0).then_some(sealed),
        })
    })?;
    Ok(TaskStarted { task: id, kind: "merge_objects".into(), dry_run, output: output.to_string_lossy().into_owned() })
}

/// The record count a plugin's header gives (TES3's HEDR), if it reads as one.
fn header_records(bytes: &[u8]) -> Option<u32> {
    // TES3 (16 bytes), HEDR's name and size (8), then version, type, author (32) and
    // description (256) before the count.
    let at = 16 + 8 + 4 + 4 + 32 + 256;
    (bytes.get(..4)? == b"TES3" && bytes.get(16..20)? == b"HEDR").then_some(())?;
    Some(u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?))
}

/// What `merge_to_master` merges, and how.
pub struct MergeToMaster<'a> {
    /// A plugin folded into `master` (with `master`).
    pub plugin: Option<&'a str>,
    pub master: Option<&'a str>,
    /// Or these plugins, in this order, folded into one master.
    pub plugins: &'a [String],
    /// The merged master's file name (no path).
    pub out: Option<&'a str>,
    pub remove_deleted: bool,
    pub apply_moved: bool,
    pub keep_duplicates: bool,
}

/// Merge to master (`toolscore::mergemaster`, the Tools page's, greatness7's merge_to_master): a
/// plugin folded into its master, or a list of plugins (in the order given) into one master. The
/// merged master is written beside the master (or the list's first plugin) under the file name
/// `out`, never over a file being merged; a file of that name there is backed up first
/// (`name.bak-<stamp>`). The files merged are never written, and the merged master is not added
/// to the load order.
pub fn merge_to_master(config: &Config, tasks: &Tasks, m: &MergeToMaster, token: Option<&str>) -> Result<TaskStarted, String> {
    use toolscore::mergemaster::{MergeOptions, merge_into_master, merge_order};
    write::may_write(config)?;
    let l = engine::load(config)?;
    let pick = |n: &str| write::plugin_file(&l, n);
    let has = |s: Option<&str>| s.map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
    let named: Vec<String> = m.plugins.iter().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    let (plugin, master) = (has(m.plugin), has(m.master));
    let sources: Vec<(String, PathBuf)> = match (&plugin, &master, named.is_empty()) {
        (Some(p), Some(mm), true) => vec![pick(p)?, pick(mm)?],
        (None, None, false) => {
            if named.len() < 2 {
                return Err("`plugins`: at least two, masters first, in load order".into());
            }
            if named.len() > 1024 {
                return Err(format!("{} plugins: at most 1024 in one merge", named.len()));
            }
            named.iter().map(|n| pick(n)).collect::<Result<_, _>>()?
        }
        _ => return Err("name a `plugin` and its `master`, or a list of `plugins` (not both)".into()),
    };
    let one = plugin.is_some();
    for (i, (n, p)) in sources.iter().enumerate() {
        if sources[..i].iter().any(|(_, q)| q == p) {
            return Err(format!("{n} is named twice"));
        }
    }
    // The merged master goes beside the master (or the list's first plugin), as the program's
    // file picker starts there.
    let (base_name, base_path) = if one { sources[1].clone() } else { sources[0].clone() };
    let stem = std::path::Path::new(&base_name).file_stem().map_or_else(|| base_name.clone(), |s| s.to_string_lossy().into_owned());
    let out_name = has(m.out).unwrap_or_else(|| format!("{stem} (merged).esm"));
    if out_name.contains(['/', '\\']) || out_name.contains("..") || out_name.starts_with('.') {
        return Err(format!("{out_name:?}: `out` is a file name, not a path (the merged master goes beside {base_name})"));
    }
    let ext = std::path::Path::new(&out_name).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !matches!(ext.as_str(), "esm" | "esp") {
        return Err(format!("{out_name:?}: the merged master's name ends in .esm (or .esp)"));
    }
    let folder = base_path.parent().ok_or("the master has no folder")?.to_path_buf();
    let output = folder.join(&out_name);
    if let Some((n, _)) = sources.iter().find(|(n, p)| n.eq_ignore_ascii_case(&out_name) || *p == output) {
        return Err(format!("{n} is one of the files being merged: name the merged master something else"));
    }
    let opts = MergeOptions { remove_deleted: m.remove_deleted, apply_moved_references: m.apply_moved, preserve_duplicate_references: m.keep_duplicates };
    let options = serde_json::json!({
        "sources": sources.iter().map(|(n, _)| n.to_lowercase()).collect::<Vec<_>>(), "one": one, "out": out_name.to_lowercase(),
        "remove_deleted": m.remove_deleted, "apply_moved": m.apply_moved, "keep_duplicates": m.keep_duplicates,
    })
    .to_string();
    let mut touched: Vec<PathBuf> = l.cfg.files.clone();
    touched.extend(sources.iter().map(|(_, p)| p.clone()));
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let sealed = token_for("merge_to_master", &options, &touched, &output, token)?;
    let writer = write::writer(config)?;
    let mut notes = Vec::new();
    if !one {
        let pos = |n: &str| l.cfg.content.iter().position(|c| c.eq_ignore_ascii_case(n));
        let at: Vec<Option<usize>> = sources.iter().map(|(n, _)| pos(n)).collect();
        if at.iter().all(Option::is_some) && at.windows(2).any(|w| w[0] > w[1]) {
            notes.push("The plugins are merged in the order given, which is not the load order's.".to_string());
        }
    }
    if let Some(other) = l.index.find(&out_name).filter(|p| *p != output.as_path()) {
        notes.push(format!("Another {out_name} is at {}: which one loads depends on the data folders' order.", other.display()));
    }
    let shown = output.to_string_lossy().into_owned();
    let id = tasks.spawn("merge_to_master", dry_run, writer, move |task| {
        let what = if one { format!("{} into {}", sources[0].0, sources[1].0) } else { format!("{} plugin(s), {} first", sources.len(), sources[0].0) };
        say(task, &format!("merging {what}, into {}", output.display()));
        let bytes = if one { merge_into_master(&sources[0].1, &sources[1].1, opts)? } else { merge_order(&sources.iter().map(|(_, p)| p.clone()).collect::<Vec<_>>(), opts)? };
        let records = header_records(&bytes).map_or_else(String::new, |n| format!(", {n} record(s)"));
        let mut summary = vec![format!("{out_name}: {} bytes{records}", bytes.len())];
        summary.extend(notes);
        let there = output.is_file();
        if dry_run {
            summary.push(if there { format!("{} is there: it would be backed up first and replaced", output.display()) } else { format!("{} would be made", output.display()) });
        } else {
            if there {
                let bak = write::backup(&output, &write::stamp())?;
                say(task, &format!("{}: as it was: {}", output.display(), bak.display()));
            }
            let tmp = folder.join(format!("{out_name}.tmp"));
            std::fs::write(&tmp, &bytes).and_then(|()| std::fs::rename(&tmp, &output)).map_err(|e| format!("{} could not be written: {e}", output.display()))?;
        }
        summary.push(format!(
            "The files merged are unchanged. Load {out_name} in place of what it holds, not beside it: it is not added to the load order."
        ));
        Ok(End::Done {
            summary,
            written: (!dry_run).then(|| output.to_string_lossy().into_owned()),
            confirm_token: dry_run.then_some(sealed),
        })
    })?;
    Ok(TaskStarted { task: id, kind: "merge_to_master".into(), dry_run, output: shown })
}

// ------------------------------------------------------------------ build_patch (Phase 5)

#[derive(Debug, Serialize, JsonSchema)]
pub struct PatchPlan {
    /// True: nothing was written; pass `confirm_token` to write.
    pub dry_run: bool,
    /// Where the patch goes: the plugin being edited (`edit_plugin`, mode `inplace`), else
    /// `Wraithguard Patch.esp` in the data folder `folder` names, else the patch last written, or
    /// `Wraithguard Patch.esp` in the highest-priority data folder, as the program's Build patch
    /// suggests it.
    pub target: String,
    /// Whether that file is there already (then `mode` `append` or `replace`).
    pub exists: bool,
    /// Whether the load order already loads a plugin of that name.
    pub in_order: bool,
    /// `new`, `append` (the queue added to the patch that is there), `replace` or `inplace` (the
    /// queue written into the plugin being edited).
    pub mode: String,
    /// The patch's records, of them carried whole, and placed objects.
    pub records: usize,
    pub whole: usize,
    pub references: usize,
    /// The queue the patch writes, a page of it (`pending_edits` pages the rest).
    pub page: Paged<crate::editor::Pending>,
    /// What to know before writing (or why there is no token).
    pub notes: Vec<String>,
    /// The token that writes this patch from this queue; absent when nothing can be written.
    pub confirm_token: Option<String>,
    /// With the token: the task writing it. The call waits for it up to 20 seconds
    /// (`BUILD_WAIT`); `state` then says whether it is `done` or still `running` (poll
    /// `task_status` with this number until it is done: the file is not there before).
    pub task: Option<u64>,
    /// With the token: `done` (the patch is written: `written`, `summary`) or `running`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub state: Option<String>,
    /// Once done: the patch file written.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub written: Option<String>,
    /// Once done: what the build said of it (records, masters, the backup kept).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub summary: Vec<String>,
}

/// How long the confirmed `build_patch` call waits for its build before answering with the task
/// to poll (Static, 2026-12-18): a small patch is written within it, so the answer says it is
/// there; a big one is still `running`.
const BUILD_WAIT: std::time::Duration = std::time::Duration::from_secs(20);

/// The Editor's queue written as a patch plugin (the Editor's Build patch), in two calls: the dry
/// run says where it goes and what it holds and returns a token; with the token a task writes it
/// (the queue is spent once written, as in the program). The token covers the mode, the queue and
/// the size and time of the cfgs, the plugins and the target.
pub fn build_patch(config: &Config, tasks: &Tasks, mode: Option<&str>, folder: Option<&str>, fill_masters: bool, token: Option<&str>) -> Result<PatchPlan, String> {
    use serde_json::json;
    write::may_write(config)?;
    let mode = match mode.map(|m| m.trim().to_lowercase()).as_deref() {
        None | Some("") => None,
        Some(m @ ("new" | "append" | "replace" | "inplace")) => Some(m.to_string()),
        Some(other) => return Err(format!("mode {other:?}: `new`, `append`, `replace` or `inplace`")),
    };
    // The plugin being edited (edit_plugin): the queue is written into it in place, as the
    // program's Build patch offers first for one of the load order's own plugins.
    let editing = crate::editor::editing(config)?;
    // `folder`: one of the setup's data folders (as list_load_order lists them), the patch's
    // default name in it, as the program's Build patch offers each folder beside its suggestion;
    // never a path of the model's own.
    let folder = match folder.map(str::trim).filter(|f| !f.is_empty()) {
        None => None,
        Some(f) => {
            let l = engine::load(config)?;
            let picked = write::listed_data(&[f.to_string()], &l.cfg.data, "folder")?.remove(0);
            if !picked.is_dir() {
                return Err(format!("folder: {} is not there", picked.display()));
            }
            Some(picked)
        }
    };
    let in_place = match (&mode, &editing) {
        (Some(m), _) if m != "inplace" => false,
        (Some(_), _) if folder.is_some() => return Err("mode inplace writes into the plugin being edited, not into a folder: leave folder out".into()),
        (Some(_), None) => return Err("mode inplace writes into the plugin being edited: choose it with edit_plugin first".into()),
        (_, Some(_)) => folder.is_none(),
        (None, None) => false,
    };
    let info = crate::editor::call(config, "editBuildInfo", &json!({}))?;
    let target = if let Some((_, path)) = editing.as_ref().filter(|_| in_place) {
        path.clone()
    } else {
        match &folder {
            Some(f) => f.join(info["defaultName"].as_str().filter(|n| !n.is_empty()).unwrap_or("Wraithguard Patch.esp")).to_string_lossy().into_owned(),
            None => info["suggested"].as_str().filter(|s| !s.is_empty()).ok_or("the setup has no data folder to write a patch into")?.to_string(),
        }
    };
    let check = crate::editor::call(config, "editBuildCheck", &json!({"path": target}))?;
    let exists = check["exists"].as_bool().unwrap_or(false);
    let in_order = check["inOrder"].as_bool().unwrap_or(false);
    let mode = if in_place { "inplace".to_string() } else { mode.unwrap_or_else(|| if exists { "append" } else { "new" }.to_string()) };
    let (pending, raw) = crate::editor::pending(config)?;
    let s = &info["summary"];
    let n = |k: &str| s[k].as_u64().unwrap_or(0) as usize;
    let mut notes = Vec::new();
    if pending.is_empty() {
        notes.push("The queue is empty: queue_edit some changes first.".to_string());
    }
    if mode == "new" && exists {
        notes.push(format!("{target} is there already: pass mode `append` (add to it) or `replace`."));
    }
    if in_place {
        let name = std::path::Path::new(&target).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        notes.push(format!(
            "{name} is written in place, as the Construction Set saves its active file: a record the queue changes takes its own record's place, a new one is added, every other record stays byte for byte, and its date is kept. It is kept as it was beside it the first time ({name}.preedit.bak; list_backups and restore_backup put it back). fill_masters does not apply."
        ));
    } else if !in_order {
        let name = std::path::Path::new(&target).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        notes.push(format!("Load it last: add content={name} at the end of the cfg's content= lines (apply_sort keeps it there)."));
    }
    let writable = !pending.is_empty() && !(mode == "new" && exists);
    let Inputs { touched, .. } = inputs(config)?;
    let target_path = PathBuf::from(&target);
    let options = format!("{mode} {fill_masters} {target} {raw}");
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let sealed = token_for("build_patch", &options, &touched, &target_path, token)?;
    let mut plan = PatchPlan {
        dry_run,
        target: target.clone(),
        exists,
        in_order,
        mode: mode.clone(),
        records: n("records"),
        whole: n("whole"),
        references: n("refs") + n("new_refs"),
        page: engine::page(&pending, None, Some(20)),
        notes,
        confirm_token: (dry_run && writable).then(|| sealed.clone()),
        task: None,
        state: None,
        written: None,
        summary: Vec::new(),
    };
    if dry_run {
        return Ok(plan);
    }
    if !writable {
        return Err(plan.notes.join(" "));
    }
    let writer = write::writer(config)?;
    let links = crate::editor::links(config)?;
    // In place, the plugin keeps its date (a Morrowind.ini setup's dates are its load order), a
    // microsecond later so the caches see the change, as the server's master tools keep theirs.
    let kept_date = in_place.then(|| std::fs::metadata(&target).and_then(|m| m.modified()).ok()).flatten();
    let id = tasks.spawn("build_patch", false, writer, move |task| {
        let started = links.call("editBuild", &json!({"path": target, "mode": mode, "fillMasters": fill_masters}).to_string())?;
        let job = serde_json::from_str::<serde_json::Value>(&started).ok().and_then(|v| v["job"].as_i64()).ok_or("the Editor started no build")?;
        let mut seen = 0usize;
        loop {
            std::thread::sleep(std::time::Duration::from_millis(100));
            let st: serde_json::Value = serde_json::from_str(&links.call("editBuildStatus", &json!({"job": job, "from": seen}).to_string())?).map_err(|e| e.to_string())?;
            for l in st["lines"].as_array().into_iter().flatten() {
                say(task, l.as_str().unwrap_or_default());
                seen += 1;
            }
            match st["state"].as_str() {
                Some("done") => {
                    let r = &st["result"];
                    let mut summary: Vec<String> = r["note"].as_str().map(str::to_string).into_iter().collect();
                    summary.push(format!("{} record(s), {} carried whole, masters: {}", r["records"], r["carried"], r["masters"]));
                    if let Some(b) = r["backup"].as_str() {
                        summary.push(format!("the file as it was is kept as {b}"));
                    }
                    if let (Some(t), Some(out)) = (kept_date, r["output"].as_str()) {
                        let t = t + std::time::Duration::from_micros(1);
                        if std::fs::File::options().write(true).open(out).and_then(|f| f.set_modified(t)).is_err() {
                            summary.push(format!("{out}: its date could not be kept (it is now's)"));
                        }
                    }
                    return Ok(End::Done { summary, written: r["output"].as_str().map(str::to_string), confirm_token: None });
                }
                Some("failed") => return Err(format!("the patch was not written: {}", r_text(&st["error"]))),
                _ => {}
            }
        }
    })?;
    plan.task = Some(id);
    tasks.wait(id, BUILD_WAIT);
    let st = tasks.status(Some(id), None, Some(0))?;
    if let Some(e) = st.error {
        return Err(e);
    }
    plan.state = Some(st.state);
    plan.written = st.written;
    plan.summary = st.summary;
    Ok(plan)
}

fn r_text(v: &serde_json::Value) -> String {
    v.as_str().map_or_else(|| v.to_string(), str::to_string)
}

// ------------------------------------------------------------------ meshes (Phase 5)

/// The manifests the program's Mesh optimizer and Check meshes write beside their copies.
const OPTIMIZE_MANIFEST: &str = "wraithguard-mesh-optimiser.json";

/// A path as compared here: as it is on disk when it is there, and in lower case on Windows.
fn same_folder(a: &std::path::Path, b: &std::path::Path) -> bool {
    let n = |p: &std::path::Path| {
        let p = std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        let t = p.to_string_lossy().trim_end_matches(['/', '\\']).to_string();
        if cfg!(windows) { t.to_lowercase() } else { t }
    };
    n(a) == n(b)
}

/// The output folder (named at start), checked: a data folder of the setup is refused unless it
/// holds only what these tools write (`meshes` and their records), so no mod's own mesh is
/// written over. The folder the copies go to is left out of the inputs, as in the program.
fn mesh_out(l: &engine::Loaded, out: &std::path::Path) -> Result<(), String> {
    if !l.cfg.data.iter().any(|d| same_folder(d, out)) {
        return Ok(());
    }
    let ours = |n: &str| n.eq_ignore_ascii_case("meshes") || n == OPTIMIZE_MANIFEST || n == conflictcore::nif_repair::MANIFEST;
    let other = std::fs::read_dir(out).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).find(|n| !ours(n));
    match other {
        None => Ok(()),
        Some(n) => Err(format!(
            "{} is one of the setup's data folders and holds more than the meshes these tools write ({n}), so it may be a mod's: start the server with a new, empty folder",
            out.display()
        )),
    }
}

/// The meshes the optimizer and Check meshes look at: the winning copy of each, loose or in one
/// of the load order's archives, less the output folder's (`mo_candidates` in the program).
fn mesh_candidates(l: &engine::Loaded, opts: &conflictcore::nif_batch::Options, out: Option<&std::path::Path>, paths: &[String]) -> (Vec<conflictcore::nif_batch::Candidate>, Vec<String>) {
    use conflictcore::nif_batch as nb;
    let data: Vec<PathBuf> = l.cfg.data.iter().filter(|d| out.is_none_or(|o| !same_folder(d, o))).cloned().collect();
    let (all, warnings) = nb::collect_all(&data, &l.cfg.archives);
    let mut cands = nb::filter(all, opts);
    if !paths.is_empty() {
        let want: std::collections::HashSet<String> = paths.iter().map(|p| p.trim().replace('\\', "/").to_lowercase()).collect();
        cands.retain(|c| want.contains(&c.rel.to_lowercase()));
    }
    (cands, warnings)
}

/// What a mesh run's token covers: every mesh file and archive it reads (their paths, sizes
/// and times), and its options.
fn mesh_touched(cands: &[conflictcore::nif_batch::Candidate]) -> Vec<PathBuf> {
    let mut t: Vec<PathBuf> = cands.iter().map(|c| c.path.clone()).collect();
    t.sort();
    t.dedup();
    t
}

/// `work` with what it has done said every two seconds (`nif_batch`'s counters), and a cancel
/// passed on to the writers (`nif_batch::STOP`).
fn with_progress<T>(task: &Task, verb: &str, work: impl FnOnce() -> T) -> T {
    use conflictcore::nif_batch::{DONE, STOP, TOTAL};
    let finished = AtomicBool::new(false);
    std::thread::scope(|sc| {
        sc.spawn(|| {
            let mut said = usize::MAX;
            let mut ticks = 0u32;
            while !finished.load(Ordering::Relaxed) {
                std::thread::sleep(std::time::Duration::from_millis(100));
                if task.cancel.load(Ordering::Relaxed) {
                    STOP.store(true, Ordering::Relaxed);
                }
                ticks += 1;
                let done = DONE.load(Ordering::Relaxed);
                if ticks.is_multiple_of(20) && done != said {
                    say(task, &format!("{verb} {done} of {}", TOTAL.load(Ordering::Relaxed)));
                    said = done;
                }
            }
        });
        let r = work();
        finished.store(true, Ordering::Relaxed);
        r
    })
}

fn pct(x: f64) -> String {
    format!("{:.1} %", x * 100.0)
}

/// The Mesh optimizer (Tools: `meshopt_analyse`, `meshopt_write`): the load order's meshes put in
/// the order a graphics card draws fastest, only where the gain reaches `min_gain_percent` and
/// the mesh has `min_triangles`. As a task, in two calls: the dry run measures every mesh (kept
/// in the shared scan cache, so the next run measures only what changed) and lists those that
/// qualify; with its token the copies are written, each checked to be the same mesh, at their
/// own paths under `--optimize-out`, with the program's record of the run beside them. No mod is
/// touched. `paths`: only these meshes (as the dry run lists them).
#[allow(clippy::too_many_arguments)]
pub fn mesh_optimize(
    config: &Config,
    cache: Arc<engine::Cache>,
    tasks: &Tasks,
    min_gain_percent: Option<f64>,
    min_triangles: Option<u64>,
    folder: Option<&str>,
    paths: &[String],
    token: Option<&str>,
) -> Result<TaskStarted, String> {
    use conflictcore::nif_batch as nb;
    write::may_write(config)?;
    let l = engine::load(config)?;
    let out = config.optimize_out.clone();
    if let Some(o) = &out {
        mesh_out(&l, o)?;
    }
    let o = nb::Options::from_json(&serde_json::json!({"minGain": min_gain_percent, "minTriangles": min_triangles, "folder": folder.unwrap_or("")}));
    let (cands, warnings) = mesh_candidates(&l, &o, out.as_deref(), paths);
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    if !dry_run && out.is_none() {
        return Err("the server was started without --optimize-out FOLDER, so it has nowhere to write the copies: it only measures".into());
    }
    let mut sorted: Vec<String> = paths.iter().map(|p| p.trim().to_lowercase()).collect();
    sorted.sort();
    let options = format!("{} {} {} {}", o.min_gain, o.min_triangles, o.folder, sorted.join("|"));
    let output = out.as_ref().map(|d| d.join(OPTIMIZE_MANIFEST)).unwrap_or_default();
    let sealed = token_for("mesh_optimize", &options, &mesh_touched(&cands), &output, token)?;
    let writer = write::writer(config)?;
    let shown = out.as_ref().map_or_else(|| "(no --optimize-out: measuring only)".to_string(), |d| d.to_string_lossy().into_owned());
    let id = tasks.spawn("mesh_optimize", dry_run, writer, move |task| {
        for w in &warnings {
            say(task, w);
        }
        say(task, &format!("measuring {} mesh(es)", cands.len()));
        let an = with_progress(task, "measured", || nb::analyse_all(cache.shared(), &cands));
        let mut order: Vec<usize> = (0..cands.len()).filter(|&i| nb::qualifies(&an[i], &o)).collect();
        order.sort_by(|&x, &y| an[y].gain.partial_cmp(&an[x].gain).unwrap_or(std::cmp::Ordering::Equal));
        let unreadable = an.iter().filter(|a| !a.unreadable.is_empty()).count();
        let improvable = an.iter().filter(|a| a.improvable > 0).count();
        let (tris, bytes) = order.iter().fold((0u64, 0u64), |(t, b), &i| (t + an[i].triangles, b + an[i].bytes));
        let head = format!(
            "{} mesh(es): {improvable} could draw faster, {} qualify (gain {} or more, {} triangle(s) or more; {tris} triangles, {bytes} bytes), {unreadable} unreadable",
            cands.len(),
            order.len(),
            pct(o.min_gain),
            o.min_triangles
        );
        if dry_run {
            for &i in &order {
                let (c, a) = (&cands[i], &an[i]);
                let repaired = if a.repaired.is_empty() { String::new() } else { format!("; repaired first: {}", a.repaired.join(", ")) };
                say(task, &format!("{}: gain {}, {} triangle(s), {} of {} shape(s), from {}{repaired}", c.rel, pct(a.gain), a.triangles, a.improvable, a.shapes, c.shown_from()));
            }
            if task.cancel.load(Ordering::Relaxed) {
                return Ok(End::Cancelled);
            }
            let mut summary = vec![head];
            if out.is_none() {
                summary.push("Start the server with --optimize-out FOLDER to write the copies.".into());
            }
            let writes = !order.is_empty() && out.is_some();
            return Ok(End::Done { summary, written: None, confirm_token: writes.then_some(sealed) });
        }
        let out = out.ok_or("no --optimize-out")?;
        let picked: Vec<&nb::Candidate> = order.iter().map(|&i| &cands[i]).collect();
        std::fs::create_dir_all(&out).map_err(|e| format!("{} could not be made: {e}", out.display()))?;
        say(task, &format!("writing {} mesh(es) into {}", picked.len(), out.display()));
        let done = with_progress(task, "written", || nb::write_all(&picked, &out));
        let manifest = nb::manifest(&done, &o);
        std::fs::write(out.join(OPTIMIZE_MANIFEST), serde_json::to_string_pretty(&manifest).unwrap_or_default())
            .map_err(|e| format!("the record could not be written: {e}"))?;
        Ok(End::Done { summary: mesh_written(task, &done, "optimized"), written: Some(out.to_string_lossy().into_owned()), confirm_token: None })
    })?;
    Ok(TaskStarted { task: id, kind: "mesh_optimize".into(), dry_run, output: shown })
}

/// What a mesh write came to: its summary, and each failure said.
fn mesh_written(task: &Task, done: &[conflictcore::nif_batch::Written], what: &str) -> Vec<String> {
    let ok: Vec<_> = done.iter().filter(|w| w.error.is_empty()).collect();
    let failed: Vec<_> = done.iter().filter(|w| !w.error.is_empty()).collect();
    for w in &failed {
        say(task, &format!("{}: not written: {}", w.rel, w.error));
    }
    let (before, after) = ok.iter().fold((0u64, 0u64), |(b, a), w| (b + w.before, a + w.after));
    let mut summary = vec![format!("{} {what} mesh(es) written ({before} bytes before, {after} after), {} failed", ok.len(), failed.len())];
    if task.cancel.load(Ordering::Relaxed) {
        summary.push("stopped when asked: the meshes written before it stopped are there".into());
    }
    summary.push("No mod was changed. Add the folder last among the data folders to use the copies, or delete it to undo.".into());
    summary
}

/// Check meshes (Tools: `meshcheck_scan`, `meshcheck_write`): the load order's meshes checked for
/// the faults exporters write, as a task, in two calls. The dry run lists every mesh that is not
/// sound, worst first, with its faults; with its token the mendable ones (and, with `guesses`,
/// those mended by a guess) are repaired at their own paths under `--repair-out`, with the
/// program's record beside them. No mod is touched.
#[allow(clippy::too_many_arguments)]
pub fn mesh_check(
    config: &Config,
    cache: Arc<engine::Cache>,
    tasks: &Tasks,
    folder: Option<&str>,
    guesses: bool,
    paths: &[String],
    token: Option<&str>,
) -> Result<TaskStarted, String> {
    use conflictcore::nif_batch as nb;
    use conflictcore::nif_repair as nr;
    write::may_write(config)?;
    let l = engine::load(config)?;
    let out = config.repair_out.clone();
    if let Some(o) = &out {
        mesh_out(&l, o)?;
    }
    let o = nb::Options { folder: folder.unwrap_or("").trim().to_lowercase(), ..Default::default() };
    let (cands, warnings) = mesh_candidates(&l, &o, out.as_deref(), paths);
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    if !dry_run && out.is_none() {
        return Err("the server was started without --repair-out FOLDER, so it has nowhere to write the repaired copies: it only checks".into());
    }
    let mut sorted: Vec<String> = paths.iter().map(|p| p.trim().to_lowercase()).collect();
    sorted.sort();
    let options = format!("{} {guesses} {}", o.folder, sorted.join("|"));
    let output = out.as_ref().map(|d| d.join(nr::MANIFEST)).unwrap_or_default();
    let sealed = token_for("mesh_check", &options, &mesh_touched(&cands), &output, token)?;
    let writer = write::writer(config)?;
    let shown = out.as_ref().map_or_else(|| "(no --repair-out: checking only)".to_string(), |d| d.to_string_lossy().into_owned());
    let id = tasks.spawn("mesh_check", dry_run, writer, move |task| {
        for w in &warnings {
            say(task, w);
        }
        say(task, &format!("checking {} mesh(es)", cands.len()));
        let found = with_progress(task, "checked", || nr::check_all(cache.shared(), &cands));
        let mut counts = [0usize; 4];
        for f in &found {
            counts[f.status.code() as usize] += 1;
        }
        let head = format!(
            "{} mesh(es): {} sound, {} mendable, {} mendable by a guess, {} unreadable",
            cands.len(),
            counts[0],
            counts[1],
            counts[2],
            counts[3]
        );
        if dry_run {
            let mut order: Vec<usize> = (0..cands.len()).filter(|&i| found[i].status != nr::Status::Sound).collect();
            order.sort_by(|&x, &y| found[y].status.cmp(&found[x].status).then_with(|| cands[x].rel.to_lowercase().cmp(&cands[y].rel.to_lowercase())));
            for &i in &order {
                let (c, f) = (&cands[i], &found[i]);
                let faults: Vec<String> = f
                    .faults
                    .iter()
                    .map(|x| format!("{} in {} #{}{}{}", x.label, x.name, x.block, if x.certain { "" } else { " (a guess)" }, if x.note.is_empty() { String::new() } else { format!(": {}", x.note) }))
                    .collect();
                let why = if f.why.is_empty() { faults.join("; ") } else { f.why.clone() };
                say(task, &format!("{} ({}), from {}: {why}", c.rel, f.status.label(), c.shown_from()));
            }
            if task.cancel.load(Ordering::Relaxed) {
                return Ok(End::Cancelled);
            }
            let mut summary = vec![head];
            let writable = found.iter().filter(|f| nr::writes(f, guesses)).count();
            if counts[2] > 0 && !guesses {
                summary.push(format!("{} mendable only by a guess (a node that does not read, emptied): pass guesses to write those too", counts[2]));
            }
            if out.is_none() {
                summary.push("Start the server with --repair-out FOLDER to write the repaired copies.".into());
            }
            return Ok(End::Done { summary, written: None, confirm_token: (writable > 0 && out.is_some()).then_some(sealed) });
        }
        let out = out.ok_or("no --repair-out")?;
        let picked: Vec<(&nb::Candidate, &nr::Found)> = cands.iter().zip(&found).filter(|(_, f)| nr::writes(f, guesses)).collect();
        std::fs::create_dir_all(&out).map_err(|e| format!("{} could not be made: {e}", out.display()))?;
        say(task, &format!("writing {} mesh(es) into {}", picked.len(), out.display()));
        let only: Vec<&nb::Candidate> = picked.iter().map(|(c, _)| *c).collect();
        let done = with_progress(task, "written", || nr::write_all(&only, &out, guesses));
        nr::write_manifest(&out, &done, &picked, guesses)?;
        Ok(End::Done { summary: mesh_written(task, &done, "repaired"), written: Some(out.to_string_lossy().into_owned()), confirm_token: None })
    })?;
    Ok(TaskStarted { task: id, kind: "mesh_check".into(), dry_run, output: shown })
}
