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
    /// `merge_lands`, `merge_objects`, `build_patch`, `mesh_optimize` or `mesh_check`.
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
        std::thread::Builder::new()
            .name(format!("{kind}-{id}"))
            .spawn(move || {
                let _writer = writer;
                let end = match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| body(&task))) {
                    Ok(Ok(end)) => end,
                    Ok(Err(e)) => End::Failed(e),
                    Err(_) => End::Failed("the merge stopped on an internal error".into()),
                };
                let mut s = task.state.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
                s.seconds = Some(task.started.elapsed().as_secs_f32());
                s.end = Some(end);
            })
            .map_err(|e| format!("the merge could not be started: {e}"))?;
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

/// Merge Lands (`landcore::service::build_merged_lands`, the Land page's and the CLI's): the
/// load order's land merged into `Merged Lands.esp` in the data folder holding most of it.
/// `model` `load_order` (default) or `masters`: what a plugin's change is measured against.
pub fn merge_lands(config: &Config, tasks: &Tasks, model: Option<&str>, token: Option<&str>) -> Result<TaskStarted, String> {
    use landcore::pipeline::DiffModel;
    use landcore::service::{DEFAULT_NAME, MergeOptions, build_merged_lands};
    write::may_write(config)?;
    let model_name = match model.map(|m| m.trim().to_lowercase()).as_deref() {
        None | Some("" | "load_order") => "load_order",
        Some("masters") => "masters",
        Some(other) => return Err(format!("model {other:?}: `load_order` or `masters`")),
    };
    let Inputs { dirs, order, home, touched } = inputs(config)?;
    let output = home.join(DEFAULT_NAME);
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let sealed = token_for("merge_lands", model_name, &touched, &output, token)?;
    let writer = write::writer(config)?;
    let opts = MergeOptions {
        output: Some(output.clone()),
        dry_run,
        model: if model_name == "masters" { DiffModel::Masters } else { DiffModel::LoadOrder },
        ..MergeOptions::default()
    };
    let shown = output.to_string_lossy().into_owned();
    let id = tasks.spawn("merge_lands", dry_run, writer, move |task| {
        let mut opts = opts;
        opts.cancel = Some(task.cancel.clone());
        let mut tell = |line: &str| say(task, line);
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

/// Merge objects (`editcore::mergeobjects::run`, the Tools page's and the CLI's, TES3Merge's
/// way): the records two plugins change merged into `Merged Objects.esp` (`lists_only`: the
/// leveled lists, into `multipatch.esp`), in the data folder holding most of the load order.
/// `types`: the record types (four-letter tags) instead of the default ones.
pub fn merge_objects(config: &Config, tasks: &Tasks, lists_only: bool, types: &[String], token: Option<&str>) -> Result<TaskStarted, String> {
    use editcore::mergeobjects::{Options, lists_only as lists, run};
    write::may_write(config)?;
    let mut opts = Options::default();
    let types: Vec<String> = types.iter().map(|t| t.trim().to_uppercase()).filter(|t| !t.is_empty()).collect();
    if let Some(bad) = types.iter().find(|t| t.len() != 4) {
        return Err(format!("record type {bad:?}: a four-letter tag (NPC_, LEVI, CREA)"));
    }
    if !types.is_empty() {
        opts.types = types;
    }
    if lists_only {
        opts = lists(opts);
    }
    let Inputs { home, touched, .. } = inputs(config)?;
    let output = home.join(&opts.file_name);
    let options = format!("{} {}", opts.lists_only, opts.types.join(","));
    let dry_run = token.is_none_or(|t| t.trim().is_empty());
    let sealed = token_for("merge_objects", &options, &touched, &output, token)?;
    let writer = write::writer(config)?;
    let setup = config.setup.clone();
    let id = tasks.spawn("merge_objects", dry_run, writer, move |task| {
        say(task, &format!("merging into {}", home.display()));
        let r = run(&setup, Some(&home), opts, "", dry_run)?;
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

// ------------------------------------------------------------------ build_patch (Phase 5)

#[derive(Debug, Serialize, JsonSchema)]
pub struct PatchPlan {
    /// True: nothing was written; pass `confirm_token` to write.
    pub dry_run: bool,
    /// Where the patch goes: the patch last written there, or `Wraithguard Patch.esp` in the
    /// highest-priority data folder, as the program's Build patch suggests it.
    pub target: String,
    /// Whether that file is there already (then `mode` `append` or `replace`).
    pub exists: bool,
    /// Whether the load order already loads a plugin of that name.
    pub in_order: bool,
    /// `new`, `append` (the queue added to the patch that is there) or `replace`.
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
    /// With the token: the task writing it (poll `task_status`).
    pub task: Option<u64>,
}

/// The Editor's queue written as a patch plugin (the Editor's Build patch), in two calls: the dry
/// run says where it goes and what it holds and returns a token; with the token a task writes it
/// (the queue is spent once written, as in the program). The token covers the mode, the queue and
/// the size and time of the cfgs, the plugins and the target.
pub fn build_patch(config: &Config, tasks: &Tasks, mode: Option<&str>, fill_masters: bool, token: Option<&str>) -> Result<PatchPlan, String> {
    use serde_json::json;
    write::may_write(config)?;
    let mode = match mode.map(|m| m.trim().to_lowercase()).as_deref() {
        None | Some("") => None,
        Some(m @ ("new" | "append" | "replace")) => Some(m.to_string()),
        Some(other) => return Err(format!("mode {other:?}: `new`, `append` or `replace`")),
    };
    let info = crate::editor::call(config, "editBuildInfo", &json!({}))?;
    let target = info["suggested"].as_str().filter(|s| !s.is_empty()).ok_or("the setup has no data folder to write a patch into")?.to_string();
    let check = crate::editor::call(config, "editBuildCheck", &json!({"path": target}))?;
    let exists = check["exists"].as_bool().unwrap_or(false);
    let in_order = check["inOrder"].as_bool().unwrap_or(false);
    let mode = mode.unwrap_or_else(|| if exists { "append" } else { "new" }.to_string());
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
    if !in_order {
        let name = std::path::Path::new(&target).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        notes.push(format!("Load it last: add content={name} at the end of the cfg's content= lines (apply_sort keeps it there)."));
    }
    let writable = !pending.is_empty() && !(mode == "new" && exists);
    let Inputs { touched, .. } = inputs(config)?;
    let target_path = PathBuf::from(&target);
    let options = format!("{mode} {fill_masters} {raw}");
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
    };
    if dry_run {
        return Ok(plan);
    }
    if !writable {
        return Err(plan.notes.join(" "));
    }
    let writer = write::writer(config)?;
    let links = crate::editor::links(config)?;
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
                    return Ok(End::Done { summary, written: r["output"].as_str().map(str::to_string), confirm_token: None });
                }
                Some("failed") => return Err(format!("the patch was not written: {}", r_text(&st["error"]))),
                _ => {}
            }
        }
    })?;
    plan.task = Some(id);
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
