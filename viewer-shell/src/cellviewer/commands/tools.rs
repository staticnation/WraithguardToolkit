// The Tools page's commands: lint, backups, masters, the save check, the journal and tes3cmd.
// Part of the command layer (`../commands.rs`, which registers every command and says why
// each is `#[tauri::command(async)]`); split out by page, 2026-11-09.

use super::*;

/* ---- the Tools page (Wraithguard; port step 4.4) ----------------------------------------

   Wraithguard's tools that work on the whole load order, answered by `toolscore`, over the
   load order the launch's openmw.cfg names: the lint (`tools_lint`), the backups
   (`tools_backups`, `_restore`, `_delete`), Remove / Rename Master (`tools_masters`,
   `tools_remove_master`, `tools_rename_master`), Save Check (`tools_save_check`), the Journal view
   (`tools_journal`), tes3cmd (`tools_tes3cmd`, `_find`, `tools_locate`). */

/// Wraithguard: the load-order lint (`lint_plugins`): `subset` the user's own plugins (their
/// header and script checks, and the `[your mod]` tag). Answers `{warnings, stats: {scanned,
/// unreadable, warnings, interiorCells, pathgrids}}`.
#[tauri::command(async)]
pub(super) fn tools_lint(cfg: String, subset: Vec<String>) -> Result<tauri::ipc::Response, String> {
    let _gate = scan_gate();
    let setup = cf_setup(&cfg)?;
    let order = setup.plugins();
    let at: std::collections::HashMap<String, PathBuf> = setup.locate(&order).into_iter().filter_map(|(n, p)| Some((n, p?))).collect();
    let find = move |name: &str| at.get(name).cloned();
    let origins: std::collections::BTreeMap<String, String> = subset.iter().map(|s| (s.to_lowercase(), "your mod".to_string())).collect();
    let threads = scan_budget();
    let (mut warnings, st) = toolscore::lint::lint_order(&order, &find, &subset, &origins, threads);
    // A plugin's .omwscripts twin is OpenMW's: on an MO2 or Morrowind.ini install the game's
    // engine runs no Lua, so a twin left out is nothing to say.
    if !viewcore::ordercore::install::runs_openmw(&cfg) {
        warnings.retain(|w| !w.starts_with("[TWIN]"));
    }
    /* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; a line
       per finding across the load order): `stats` `uuuuu` (scanned, unreadable, warnings,
       interior cells, path grids) and `warnings` `s`. Read by 61_wg_tools.js. */
    let mut tb = Tables::new();
    tb.table("stats", "uuuuu", 1);
    tb.u(st.scanned as u64).u(st.unreadable as u64).u(st.warnings as u64).u(st.interior_cells as u64).u(st.pathgrids as u64);
    tb.table("warnings", "s", warnings.len());
    for w in &warnings {
        tb.s(w);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the backups the tools leave (`scan_backups`, `toolscore::backups`) in the
/// cfg's data folders, the cfg's own folder and `dirs` (the rule files' and plugin-order.yml's
/// folders), four folders deep. Answers `[{path, original, kind, originalExists}]`.
#[tauri::command(async)]
pub(super) fn tools_backups(cfg: String, dirs: Vec<String>) -> Result<String, String> {
    let setup = cf_setup(&cfg)?;
    let mut roots: Vec<PathBuf> = setup.data.clone();
    roots.extend(dirs.into_iter().filter(|d| !d.is_empty()).map(PathBuf::from));
    if let Some(parent) = std::path::Path::new(&cfg).parent() {
        roots.push(parent.to_path_buf());
    }
    let found = toolscore::backups::scan(&roots, 4);
    Ok(serde_json::Value::from(
        found
            .iter()
            .map(|b| serde_json::json!({"path": b.path, "original": b.original, "kind": b.kind, "originalExists": b.original.exists()}))
            .collect::<Vec<_>>(),
    )
    .to_string())
}

/// Wraithguard: backups copied over their originals (`[[backup, original]]`). Answers `{restored,
/// failed: [[path, why]]}`.
#[tauri::command(async)]
pub(super) fn tools_backups_restore(pairs: Vec<(String, String)>) -> Result<String, String> {
    let pairs: Vec<(PathBuf, PathBuf)> = pairs.into_iter().map(|(a, b)| (PathBuf::from(a), PathBuf::from(b))).collect();
    let (ok, failed) = toolscore::backups::restore(&pairs);
    Ok(serde_json::json!({"restored": ok, "failed": failed.iter().map(|(p, e)| serde_json::json!([p, e])).collect::<Vec<_>>()}).to_string())
}

/// Wraithguard: backups deleted. Answers how many were.
#[tauri::command(async)]
pub(super) fn tools_backups_delete(paths: Vec<String>) -> Result<usize, String> {
    // Security F5: only files whose names say they are backups (`backups::classify`, the
    // list's own test) - the page names the paths, and this deletes them.
    let named = |p: &PathBuf| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| toolscore::backups::classify(n).is_some());
    let paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    if let Some(p) = paths.iter().find(|p| !named(p)) {
        return Err(format!("{} is not a backup: nothing was deleted", p.display()));
    }
    Ok(toolscore::backups::delete(&paths))
}

/// Wraithguard: a plugin's masters, `[[name, size]]` (Remove / Rename Master's list).
#[tauri::command(async)]
pub(super) fn tools_masters(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("{path}: {e}"))?;
    let list = toolscore::masters::masters(&bytes).map_err(|e| format!("{path}: {e}"))?;
    Ok(serde_json::json!(list).to_string())
}

/// Wraithguard: a master removed from a plugin, its references renumbered
/// (`remove_master_from_bytes`), the original kept once as `.premaster.bak`; `dryRun` reports
/// without writing. Answers `{master, removed, dropped, droppedByCell, remapped, remaining,
/// backup}`.
#[tauri::command(async)]
pub(super) fn tools_remove_master(path: String, master: String, dry_run: bool) -> Result<String, String> {
    granted::plugin_in_place(&path)?;
    let (r, backup) = toolscore::masters::remove_master_file(std::path::Path::new(&path), &master, dry_run).map_err(|e| format!("{path}: {e}"))?;
    Ok(serde_json::json!({"master": r.master, "removed": r.removed, "dropped": r.references_dropped, "droppedByCell": r.dropped_by_cell,
                          "remapped": r.references_remapped, "remaining": r.remaining_masters, "backup": backup})
    .to_string())
}

/// Wraithguard: Merge to master (`toolscore::mergemaster`, greatness7's merge_to_master).
/// `mode` `"plugin"`: `plugin` folded into `master`; `"order"`: `plugins` (in load order)
/// into one master. The result goes to `out` (a file there kept once as `.premerge.bak`); the
/// sources are never written. Answers `{out, bytes, backup}`.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub(super) fn tools_merge_master(mode: String, plugin: String, master: String, plugins: Vec<String>, out: String, remove_deleted: bool, apply_moved: bool, keep_duplicates: bool) -> Result<String, String> {
    use toolscore::mergemaster::{merge_into_master, merge_order, write_merged, MergeOptions};
    let _gate = scan_gate();
    let o = MergeOptions { remove_deleted, apply_moved_references: apply_moved, preserve_duplicate_references: keep_duplicates };
    granted::check(&out)?;
    let out_path = std::path::Path::new(&out);
    for src in plugins.iter().chain([&plugin, &master]) {
        if !src.is_empty() && std::path::Path::new(src) == out_path {
            return Err(format!("{out} is one of the files being merged: write the merge somewhere else"));
        }
    }
    let bytes = if mode == "order" {
        merge_order(&plugins.iter().map(PathBuf::from).collect::<Vec<_>>(), o)?
    } else {
        merge_into_master(std::path::Path::new(&plugin), std::path::Path::new(&master), o)?
    };
    let backup = write_merged(out_path, &bytes).map_err(|e| format!("{out}: {e}"))?;
    Ok(serde_json::json!({"out": out, "bytes": bytes.len(), "backup": backup}).to_string())
}

/// Wraithguard: a plugin's master `old` pointed at the file `newPath` (its name and size), every
/// reference kept (`rename_master_in_bytes`), the original kept once as `.premaster.bak`.
/// Answers `{renamed, remaining, backup}`.
#[tauri::command(async)]
pub(super) fn tools_rename_master(path: String, old: String, new_path: String) -> Result<String, String> {
    granted::plugin_in_place(&path)?;
    let (r, backup) = toolscore::masters::rename_master_file(std::path::Path::new(&path), &old, std::path::Path::new(&new_path)).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({"renamed": r.renamed, "remaining": r.remaining_masters, "backup": backup}).to_string())
}

/// Wraithguard: Play's "Export as Morrowind save" (`toolscore::save_ess_write`, PLAY_PLAN.md P5):
/// the page's snapshot of a Play save (`95_wg_play_save.js` `essSnapshot`, JSON) written as an `.ess`
/// at `path`, a file the person chose in the save dialog. The masters' sizes, where the page sent
/// none, are the files' own in the setup `cfg` names (a master not found keeps 0). Answers
/// `{path, bytes}`.
#[tauri::command(async)]
pub(super) fn play_write_ess(path: String, cfg: String, snapshot: String) -> Result<String, String> {
    let mut snap: serde_json::Value = serde_json::from_str(&snapshot).map_err(|e| format!("the save to export: {e}"))?;
    let setup = if cfg.is_empty() { None } else { cf_setup(&cfg).ok() };
    if let (Some(setup), Some(masters)) = (setup, snap.get_mut("masters").and_then(|m| m.as_array_mut())) {
        let names: Vec<String> = masters.iter().filter_map(|m| m.get(0).and_then(|n| n.as_str()).map(String::from)).collect();
        let found: std::collections::HashMap<String, u64> = setup
            .locate(&names)
            .into_iter()
            .filter_map(|(n, p)| Some((n.to_ascii_lowercase(), std::fs::metadata(p?).ok()?.len())))
            .collect();
        for m in masters.iter_mut() {
            let known = m.get(1).and_then(|s| s.as_u64()).unwrap_or(0);
            let size = m.get(0).and_then(|n| n.as_str()).and_then(|n| found.get(&n.to_ascii_lowercase())).copied();
            if let (0, Some(size), Some(row)) = (known, size, m.as_array_mut()) {
                row.truncate(1);
                row.push(serde_json::json!(size));
            }
        }
    }
    let bytes = toolscore::save_ess_write::write(&snap)?;
    write_path_whole(&path, &bytes)?;
    Ok(serde_json::json!({"path": path, "bytes": bytes.len()}).to_string())
}

/// Wraithguard: Save Check (`toolscore::save`): each save's content files against the load
/// order the cfg names, and `openmw-save-stats`' report - one save, or two compared (older
/// first). `details`: the largest mods detailed; `mods`: those mods instead; `all`: the tables
/// of the whole save too; `dump`: the saved data of the scripts whose path holds these. Answers
/// `{saves: [{name, files, missing, error}], report}`.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub(super) fn tools_save_check(cfg: String, saves: Vec<String>, details: usize, mods: Vec<String>, all: bool, dump: Vec<String>) -> Result<String, String> {
    use toolscore::save;
    if saves.is_empty() || saves.len() > 2 {
        return Err("one save, or two to compare".into());
    }
    let setup = cf_setup(&cfg)?;
    // Every content= line, not only the plugins: a save lists the .omwscripts it ran with
    // too, and OpenMW loads builtin.omwscripts from its own resources without a line.
    // (Static, 2026-10-27: measured against plugins() a save "missed" 89 .omwscripts the
    // cfg loads.)
    let mut order = setup.content.clone();
    order.push("builtin.omwscripts".into());
    let dirs = save::DataDirs::from_cfg(std::path::Path::new(&cfg)).ok();
    let mut checks = Vec::new();
    let mut stats = Vec::new();
    // Morrowind saves (.ess), read by toolscore::save_ess: their report is its own.
    let mut ess = Vec::new();
    for path in &saves {
        let name = std::path::Path::new(path).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| path.clone());
        let data = std::fs::read(path).map_err(|e| format!("can't read save: {e}"))?;
        let engine = if toolscore::save_ess::read(&data).is_some() { "Morrowind" } else { "OpenMW" };
        match save::content_files(&data) {
            Ok(files) => {
                let missing = save::missing_from(&files, &order);
                checks.push(serde_json::json!({"name": name, "engine": engine, "files": files, "missing": missing, "error": null}));
            }
            Err(e) => checks.push(serde_json::json!({"name": name, "engine": engine, "files": [], "missing": [], "error": e})),
        }
        match toolscore::save_ess::read(&data) {
            Some(parsed) => ess.push((name, data.len(), parsed)),
            None => stats.push(save::analyse(&name, data, dirs.as_ref(), 4)),
        }
    }
    if !ess.is_empty() && !stats.is_empty() {
        return Err("a Morrowind save and an OpenMW save cannot be compared".into());
    }
    let report = if ess.len() == 2 {
        toolscore::save_ess::report_diff(&ess[0].0, &ess[0].2, &ess[1].0, &ess[1].2)
    } else if let Some((name, size, parsed)) = ess.first() {
        // Its script headers against the load order's (r107 1): a global script saved dead, or changed in its plugin since.
        let found: Vec<(String, std::path::PathBuf)> = setup.locate(&setup.plugins()).into_iter().filter_map(|(n, p)| p.map(|p| (n, p))).collect();
        let (scripts, unread) = toolscore::save_ess::plugin_scripts(&found);
        toolscore::save_ess::report(name, *size, parsed) + &toolscore::save_ess::script_report(&toolscore::save_ess::scripts(parsed), &scripts, &unread)
    } else if stats.len() == 2 {
        save::report_diff(&stats[0], &stats[1], 30, &mods)
    } else {
        let opt = save::ReportOptions { details, patterns: mods, full: all, dump, ..Default::default() };
        save::report(&stats[0], &opt)
    };
    Ok(serde_json::json!({"saves": checks, "report": report}).to_string())
}

/// Wraithguard: the Journal view (`editcore::journal`): every quest of the load order the cfg
/// names, its stages by index, and the calls that set each (where, under what conditions, what
/// else they do). Only the topics, responses and scripts are read, the plugins side by side.
#[tauri::command(async)]
pub(super) fn tools_journal(cfg: String) -> Result<String, String> {
    let _gate = scan_gate();
    let setup = cf_setup(&cfg)?;
    let order = setup.plugins();
    let found: Vec<(String, PathBuf)> = setup.locate(&order).into_iter().filter_map(|(n, p)| Some((n, p?))).collect();
    let keep: [[u8; 4]; 3] = [*b"DIAL", *b"INFO", *b"SCPT"];
    let read = |path: &PathBuf| -> Vec<serde_json::Value> {
        let Ok(bytes) = std::fs::read(path) else { return Vec::new() };
        editcore::plugin::objects(&bytes, Some(&keep), false)
            .map(|objs| objs.iter().filter_map(|o| serde_json::to_value(o).ok()).collect())
            .unwrap_or_default()
    };
    let threads = scan_budget();
    let chunk = found.len().div_ceil(threads).max(1);
    let mut sources: std::collections::HashMap<String, Vec<serde_json::Value>> = std::collections::HashMap::new();
    std::thread::scope(|sc| {
        let handles: Vec<_> = found.chunks(chunk).map(|part| sc.spawn(move || part.iter().map(|(n, p)| (n.clone(), read(p))).collect::<Vec<_>>())).collect();
        for h in handles {
            if let Ok(part) = h.join() {
                sources.extend(part);
            }
        }
    });
    Ok(editcore::journal::view(&sources, &order).to_string())
}

/// Wraithguard: tes3cmd's file (`find_tes3cmd`): `explicit` when it is one, else `$MLOX_TES3CMD`,
/// `PATH`, the cfg's folder. Answers its path, or `""`.
#[tauri::command(async)]
pub(super) fn tools_tes3cmd_find(cfg: String, explicit: String) -> String {
    let dirs: Vec<PathBuf> = std::path::Path::new(&cfg).parent().map(|p| vec![p.to_path_buf()]).unwrap_or_default();
    serde_json::Value::String(toolscore::tes3cmd::find(Some(&explicit), &dirs).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default()).to_string()
}

/// Wraithguard: plugins of the load order the cfg names, located (`[[name, path]]`; the path
/// `null` when no data folder has it) - the tes3cmd list's "Add your mods".
#[tauri::command(async)]
pub(super) fn tools_locate(cfg: String, names: Vec<String>) -> Result<String, String> {
    let setup = cf_setup(&cfg)?;
    Ok(serde_json::json!(setup.locate(&names)).to_string())
}

/// Wraithguard: tes3cmd over `files` (`toolscore::tes3cmd`): `cmd` `clean`, `header`, `custom`
/// (`extra` the whole command) or `sync` (master sizes, done here). `clean` and `custom` run on
/// a copy staged with the plugin's masters and copy back what changed, a backup kept. Answers
/// `{lines, status}`.
///
/// Wraithguard: as bytes (WGTB, Static 2026-11-18: the results the page lists, filters and undoes
/// in place of tes3cmd's text alone): `head` `ss` (the status, the run's id), `lines` `s` (the
/// log), `files` `su` (each plugin the run changed, how many records) and `changes` `usssus`
/// (its file's row, `removed`/`added`/`changed`, type, id, which of that key, the subrecords
/// that differ). `tools_tes3cmd_undo` puts records back. Read by `61_wg_tools.js` (`t3Read`).
///
/// Wraithguard: the tes3cmd built in (`Engine::Builtin`, tes3cmd-rs) unless `external` is set
/// and a tes3cmd is found (`exe`, else beside the setup), or the command runs Perl code
/// (`needs_perl`: `modify --run` and the like), which goes to an external one when there is
/// one (Static 2026-11-17: built in by default, the external an opt-in fallback).
#[tauri::command(async)]
pub(super) fn tools_tes3cmd(
    cfg: String,
    exe: String,
    cmd: String,
    extra: Vec<String>,
    files: Vec<String>,
    external: Option<bool>,
) -> Result<tauri::ipc::Response, String> {
    let setup = cf_setup(&cfg)?;
    let files: Vec<PathBuf> = files.into_iter().map(PathBuf::from).collect();
    let mut dirs = setup.data.clone();
    dirs.extend(files.iter().filter_map(|f| f.parent().map(std::path::Path::to_path_buf)));
    let index = viewcore::ordercore::inputs::PluginIndex::build(&dirs.iter().map(|d| d.to_string_lossy().into_owned()).collect::<Vec<_>>());
    let find = |n: &str| index.find(n).map(std::path::Path::to_path_buf);
    if cmd == "sync" {
        let mut lines = vec!["=".repeat(70), " MASTER-SIZE RESYNC (in-app, VFS-aware)".to_string(), "=".repeat(70)];
        let (mut ok, mut fixed, mut fail) = (0, 0, 0);
        for f in &files {
            let name = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            match toolscore::tes3cmd::sync_master_sizes(f, &find, true) {
                Err(e) => {
                    fail += 1;
                    lines.push(format!("  {name}: ERROR: {e}"));
                }
                Ok((updated, unresolved)) => {
                    ok += 1;
                    if updated.is_empty() {
                        lines.push(format!("  {name}: already in sync"));
                    } else {
                        fixed += 1;
                        lines.extend(updated.iter().map(|(m, a, b)| format!("  {name}: '{m}' {a} -> {b}")));
                    }
                    lines.extend(unresolved.iter().map(|m| format!("  {name}: WARNING: master '{m}' not found in any data folder -- its size field left untouched")));
                }
            }
        }
        let status = format!("Resync: {fixed} plugin(s) updated, {} already in sync, {fail} error(s).", ok - fixed);
        // Only the headers' master sizes change (kept as `.masterfix.bak`): no records to list.
        let mut tb = Tables::new();
        tb.table("head", "ss", 1);
        tb.s(&status).s("");
        tb.table("lines", "s", lines.len());
        for l in &lines {
            tb.s(l);
        }
        t3_tables(&mut tb, &[]);
        return Ok(tauri::ipc::Response::new(tb.done()));
    }
    if cmd == "custom" && extra.is_empty() {
        return Err("Type a tes3cmd command first, e.g. 'dump --type CELL' or 'clean'.".into());
    }
    let perl = cmd == "custom" && toolscore::tes3cmd::needs_perl(&extra);
    let engine = if external.unwrap_or(false) || perl {
        // The external one: the path given (a wrong one is said, not looked past), else one
        // on PATH or beside the setup.
        if !exe.is_empty() && !std::path::Path::new(&exe).is_file() {
            return Err(format!("'{exe}' does not exist."));
        }
        // Only a tes3cmd is run from a path the page names (security audit 2026-11-20, F5).
        if !exe.is_empty() && !toolscore::tes3cmd::looks_like_tes3cmd(&exe) {
            return Err(format!("'{exe}' is not a tes3cmd: its file name should start with tes3cmd."));
        }
        // And only one the person picked, or allowed when asked (security F5, 2026-11-23):
        // the page names it, from a text box or the settings file.
        if !exe.is_empty() {
            granted::check_run(&exe)?;
        }
        // Not the folder holding openmw.cfg (F8): a file put there by anyone who can write to it
        // would run. One on PATH, `$MLOX_TES3CMD`, or the path given, as the user set them.
        let dirs: Vec<PathBuf> = Vec::new();
        match toolscore::tes3cmd::find(Some(&exe), &dirs) {
            Some(p) => toolscore::tes3cmd::Engine::External(toolscore::tes3cmd::invocation(&p)?),
            // Perl code with no external tes3cmd: the built-in one says it needs Perl.
            None if perl => toolscore::tes3cmd::Engine::Builtin,
            None => {
                return Err("No external tes3cmd found. Browse to tes3cmd (the MOMW Tools Pack's tes3cmd.exe, or the Perl script), or untick it to use the built-in one.".into());
            }
        }
    } else {
        toolscore::tes3cmd::Engine::Builtin
    };
    let staging = viewcore::ordercore::privdir::private_dir("wraithguard_tes3cmd_staging");
    let r = toolscore::tes3cmd::run(&engine, &cmd, &extra, &files, &find, &staging, &setup.plugins());
    let held: Vec<HeldFile> = r
        .files
        .iter()
        .map(|f| HeldFile { path: f.path.clone(), before: f.before.clone(), expect: std::fs::read(&f.path).map(|b| digest(&b)).unwrap_or(0), changes: f.changes.clone() })
        .collect();
    let mut tb = Tables::new();
    tb.table("head", "ss", 1);
    tb.s(&r.status).s(&r.id);
    tb.table("lines", "s", r.lines.len());
    for l in &r.lines {
        tb.s(l);
    }
    t3_tables(&mut tb, &held);
    let mut runs = T3_RUNS.lock().unwrap_or_else(|p| p.into_inner());
    runs.retain(|(id, _)| std::path::Path::new(&staging).join("results").join(id).is_dir());
    runs.push((r.id, held));
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// A plugin a tes3cmd run changed, held for undo: its file, its copy from before the run, a
/// digest of the file as the run (or the last undo) left it, and what differs from before.
struct HeldFile {
    path: PathBuf,
    before: PathBuf,
    expect: u64,
    changes: Vec<toolscore::recdiff::Change>,
}

/// The tes3cmd runs of this session whose plugins can be undone, by id (their "before" copies
/// are in the staging folder's `results`, the newest `KEEP_RUNS` kept).
static T3_RUNS: Mutex<Vec<(String, Vec<HeldFile>)>> = Mutex::new(Vec::new());

fn digest(b: &[u8]) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    b.hash(&mut h);
    h.finish()
}

/// `files` `su` and `changes` `usssus` of `held` (see `tools_tes3cmd`).
fn t3_tables(tb: &mut Tables, held: &[HeldFile]) {
    tb.table("files", "su", held.len());
    for f in held {
        tb.s(&f.path.to_string_lossy()).u(f.changes.len() as u64);
    }
    tb.table("changes", "usssus", held.iter().map(|f| f.changes.len()).sum());
    for (i, f) in held.iter().enumerate() {
        for c in &f.changes {
            tb.u(i as u64).s(c.kind).s(&c.key.tag).s(&c.key.id).u(u64::from(c.key.nth)).s(&c.detail);
        }
    }
}

/// Wraithguard: puts records a tes3cmd run changed back (`toolscore::recdiff::undo`): of run
/// `run`'s plugin `file` (its row in `files`), the changes at `rows` (their places in that
/// file's list, as the last answer gave it) - a removed record restored where it was, a changed
/// one as it was, an added one taken out, the header's count made right. Refused when the plugin
/// changed since (another tool, or the game's editor): its file is not the run's any more.
/// Answers the run's `files` and `changes` again (WGTB, as `tools_tes3cmd`), with `head` `s`
/// saying what was done.
#[tauri::command(async)]
pub(super) fn tools_tes3cmd_undo(run: String, file: usize, rows: Vec<usize>) -> Result<tauri::ipc::Response, String> {
    let mut runs = T3_RUNS.lock().unwrap_or_else(|p| p.into_inner());
    let held = runs.iter_mut().find(|(id, _)| *id == run).map(|(_, h)| h).ok_or("That run is no longer kept: undo is for the last ten runs of this session.")?;
    let f = held.get_mut(file).ok_or("no such plugin in that run")?;
    let name = f.path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let current = std::fs::read(&f.path).map_err(|e| format!("{name}: {e}"))?;
    if digest(&current) != f.expect {
        return Err(format!("{name} has changed since this run (another tool wrote it): undo would lose that, so it is left as it is."));
    }
    let before = std::fs::read(&f.before).map_err(|e| format!("{name}'s copy from before the run: {e}"))?;
    let keys: Vec<toolscore::recdiff::Key> = rows.iter().filter_map(|&i| f.changes.get(i)).map(|c| c.key.clone()).collect();
    if keys.is_empty() {
        return Err("Choose the changes to undo first.".into());
    }
    let new = toolscore::recdiff::undo(&before, &current, &keys);
    let tmp = f.path.with_extension("wgundo.tmp");
    std::fs::write(&tmp, &new).and_then(|()| std::fs::rename(&tmp, &f.path)).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("{name}: {e}")
    })?;
    f.expect = digest(&new);
    f.changes = toolscore::recdiff::diff(&before, &new);
    let said = format!(
        "{name}: {} put back{}.",
        keys.len(),
        if f.changes.iter().all(|c| c.key.tag == "TES3") { " - the plugin is as it was before the run" } else { "" }
    );
    let mut tb = Tables::new();
    tb.table("head", "s", 1);
    tb.s(&said);
    t3_tables(&mut tb, held);
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// A merged plugin's file name as the person gave it: a bare name (no folder in it) ending
/// .esp, .esm or .omwaddon, any case.
fn merge_file_name(n: &str) -> Result<String, String> {
    if n.contains(['/', '\\', ':']) || n == "." || n == ".." {
        return Err(format!("{n}: a file name, without a folder (choose the folder in Write into)"));
    }
    let low = n.to_ascii_lowercase();
    if ![".esp", ".esm", ".omwaddon"].iter().any(|e| low.ends_with(e) && low.len() > e.len()) {
        return Err(format!("{n}: a plugin's name ends .esp, .esm or .omwaddon"));
    }
    Ok(n.to_string())
}

/// Wraithguard: Merged Objects (`editcore::mergeobjects`, a port of NullCascade's TES3Merge,
/// Static 2026-11-18): the setup's load order merged record by record into `Merged Objects.esp`
/// (`lists_only`: only the leveled lists, as TES3Merge's `multipatch`, into `multipatch.esp`),
/// written into `folder` (empty: the data folder holding most of the load order, as Merge Lands
/// picks) unless `dry_run`. `types` the record tags merged (empty: TES3Merge's default list),
/// `patches` any of `fogbug`, `summons`, `cellnames`, `ignore` plugins left out by name, `filters`
/// lines of `regex = true|false` over ids in lower case (TES3Merge.ini's `[ObjectFilters]`).
/// `name`: the plugin's file name (Static, 2026-11-19: "let me select where to save these
/// files"), a bare name ending .esp, .esm or .omwaddon; empty, the tool's own.
///
/// Answers bytes (WGTB, as `tools_tes3cmd`): `head` `ssu` (the status, the file written, how
/// many records), `lines` `s` (the log) and `types` `su` (records merged per type). Read by
/// `61_wg_tools.js` (`moRun`).
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)] // a command's arguments are the page's keys, one each
pub(super) fn tools_merge_objects(
    cfg: String,
    folder: String,
    types: Vec<String>,
    inclusive: bool,
    patches: Vec<String>,
    ignore: Vec<String>,
    filters: String,
    lists_only: bool,
    dry_run: bool,
    name: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    use editcore::mergeobjects::{lists_only as lists, run, Options, DEFAULT_TYPES};
    let mut opts = Options::default();
    if !types.is_empty() {
        opts.types = types.iter().map(|t| t.trim().to_uppercase()).filter(|t| DEFAULT_TYPES.contains(&t.as_str()) || t == "FACT").collect();
    }
    if lists_only {
        opts = lists(opts);
    }
    if let Some(n) = name.as_deref().map(str::trim).filter(|n| !n.is_empty()) {
        opts.file_name = merge_file_name(n)?;
    }
    opts.inclusive = inclusive;
    let has = |p: &str| patches.iter().any(|x| x.eq_ignore_ascii_case(p) || x.eq_ignore_ascii_case("all"));
    (opts.fogbug, opts.summons, opts.cellnames) = (has("fogbug"), has("summons"), has("cellnames"));
    opts.ignore = ignore.iter().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    let folder = folder.trim();
    let r = run(&cfg, (!folder.is_empty()).then(|| std::path::Path::new(folder)), opts, &filters, dry_run)?;
    let (status, lines, n) = (r.status, r.lines, r.outcome.records.len());
    let written = r.written.map(|p| p.display().to_string()).unwrap_or_default();
    let mut tb = Tables::new();
    tb.table("head", "ssu", 1);
    tb.s(&status).s(&written).u(n as u64);
    tb.table("lines", "s", lines.len());
    for l in &lines {
        tb.s(l);
    }
    tb.table("types", "su", r.outcome.by_type.len());
    for (t, n) in &r.outcome.by_type {
        tb.s(t).u(*n as u64);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/* ---- Claude: the MCP server the program hosts (TODO.md, "Reachable from the GUI") ----------

   `wraithguard-mcp` started from the program, on a loopback port behind a fresh bearer token, on
   the setup the Setup page keeps (the settings file's fields, with the install the page has open
   in place of the saved one when it names one): the same scan cache and Editor journal the
   program keeps, so what Claude reads and queues is what the pages show. It starts read-only; the
   person's switch allows the tools that write, each of which is a dry run first and then a token.
   One server at a time, stopped by `mcp_stop` or when the program ends. `wraithguard_mcp::host`
   decides what a field means and runs the server; this only keeps the one that is running. */

static MCP: Mutex<Option<wraithguard_mcp::host::Running>> = Mutex::new(None);

/// How the running server was started, for "New token", which starts it again the same way:
/// the install the page had open, whether writes are allowed, the port asked for.
static MCP_LAST: Mutex<Option<(String, bool, u16)>> = Mutex::new(None);

/* The page's end of the bridge (PLAN, merge-back step 3): `run` sets it once with a function that
   emits each request to the window as the `wg-mcp-gui` event; the page (94_wg_mcp.js) carries it
   out with the pages' own navigation and answers through `mcp_gui_answer`. Every server started
   here gets it, so `gui_state` and `gui_navigate` reach this window. None where nothing set it (the
   headless caller), and the two tools refuse there. */
static MCP_GUI: std::sync::OnceLock<std::sync::Arc<wraithguard_mcp::gui::Bridge>> = std::sync::OnceLock::new();

/// Sets the bridge to the window, once (`commands::mcp_gui`).
pub(super) fn mcp_gui_set(bridge: std::sync::Arc<wraithguard_mcp::gui::Bridge>) {
    let _ = MCP_GUI.set(bridge);
}

/// The page's answer to the hosted server's request `id`: `text` is its JSON when `ok`, else the
/// reason it refused. False when nothing waits for that id (answered, timed out, or never asked).
#[tauri::command(async)]
pub(super) fn mcp_gui_answer(id: u64, ok: bool, text: String) -> Result<bool, String> {
    Ok(MCP_GUI.get().is_some_and(|b| b.answer(id, ok, &text)))
}

/// Whether the running server's token is the kept one (saved in the program's folder).
static MCP_KEPT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The program's own folder, where the kept token goes (`ordercore::appdir`, as the settings are).
fn mcp_token_dir() -> Result<std::path::PathBuf, String> {
    viewcore::ordercore::appdir::program_dir()
}

/// What the card shows: whether it runs, and if so the address, the token, whether it may write,
/// the setup it serves and the two lines Claude Code and a `.mcp.json` take.
fn mcp_report(running: Option<&wraithguard_mcp::host::Running>) -> String {
    match running {
        Some(r) if r.running() => {
            let (add, json) = wraithguard_mcp::host::client_lines(&r.url, &r.token);
            serde_json::json!({"running": true, "url": r.url, "token": r.token, "readOnly": r.read_only, "setup": r.setup, "claudeCode": add, "mcpJson": json, "tokenKept": MCP_KEPT.load(std::sync::atomic::Ordering::Relaxed)}).to_string()
        }
        _ => serde_json::json!({"running": false}).to_string(),
    }
}

/// Whether the hosted server runs, and how to reach it. A server that has ended on its own is
/// forgotten here.
#[tauri::command(async)]
pub(super) fn mcp_status() -> Result<String, String> {
    let mut slot = MCP.lock().map_err(|_| "the server's state is unavailable".to_string())?;
    if slot.as_ref().is_some_and(|r| !r.running()) {
        *slot = None;
    }
    Ok(mcp_report(slot.as_ref()))
}

/// Starts the server on the Setup page's setup. `cfg`: the install the page has open (empty: the
/// saved one); `port` 0 picks a free one; `allow_write` lets the tools that write run (each a dry
/// run and a token first). `keep_token` (the card's "Keep the same token between starts", off by
/// default): the token is made once and saved in the program's folder, readable by the person
/// alone where the system allows, and every start has it; off, each start has a fresh one and
/// nothing is saved.
#[tauri::command(async)]
pub(super) fn mcp_start(cfg: String, allow_write: bool, port: u16, keep_token: Option<bool>) -> Result<String, String> {
    let keep = keep_token.unwrap_or(false);
    let mut slot = MCP.lock().map_err(|_| "the server's state is unavailable".to_string())?;
    if slot.as_ref().is_some_and(|r| r.running()) {
        return Err("the server is already running: stop it first".into());
    }
    *slot = None;
    let mut fields = toolscore::settings::all_fields(&toolscore::settings::read(&settings_path("")?));
    if !cfg.trim().is_empty() {
        fields.insert("cfg".into(), serde_json::Value::String(cfg.trim().to_string()));
    }
    let config = wraithguard_mcp::host::config_from_fields(&fields, wraithguard_mcp::default_cache(), wraithguard_mcp::default_journal())?;
    let token = wraithguard_mcp::host::token_choice(&mcp_token_dir()?, keep)?;
    let running = wraithguard_mcp::host::start_blocking_with_token(config, port, allow_write, MCP_GUI.get().cloned(), token)?;
    MCP_KEPT.store(keep, std::sync::atomic::Ordering::Relaxed);
    *MCP_LAST.lock().map_err(|_| "the server's state is unavailable".to_string())? = Some((cfg, allow_write, port));
    // Started from a terminal (`--serve-mcp`, which sets this): the address and token there too,
    // where whoever started it reads them (the card shows them in the window).
    if std::env::var_os("WRAITHGUARD_MCP_ANNOUNCE").is_some() {
        eprintln!("wraithguard-toolkit: serving {} to MCP clients at {} ({})", running.setup, running.url, if running.read_only { "read-only" } else { "writes allowed" });
        eprintln!("wraithguard-toolkit: bearer token for this run: {}", running.token);
    }
    let out = mcp_report(Some(&running));
    *slot = Some(running);
    Ok(out)
}

/// "New token": replaces the kept token with a new one, and when the server runs (and keeps its
/// token) starts it again with that one, as it was started, since the old one stops working.
#[tauri::command(async)]
pub(super) fn mcp_new_token() -> Result<String, String> {
    wraithguard_mcp::host::renew_token(&mcp_token_dir()?)?;
    let again = {
        let mut slot = MCP.lock().map_err(|_| "the server's state is unavailable".to_string())?;
        let running = slot.as_ref().is_some_and(|r| r.running());
        if running && MCP_KEPT.load(std::sync::atomic::Ordering::Relaxed) {
            // The same port, so the address a client has stays right (only the token changes).
            let port = slot.as_ref().and_then(|r| r.url.rsplit(':').next()).and_then(|t| t.split('/').next()).and_then(|p| p.parse::<u16>().ok());
            if let Some(r) = slot.take() {
                r.stop();
            }
            MCP_LAST.lock().map_err(|_| "the server's state is unavailable".to_string())?.clone().map(|(c, w, p)| (c, w, port.unwrap_or(p)))
        } else {
            None
        }
    };
    match again {
        Some((cfg, allow_write, port)) => mcp_start(cfg, allow_write, port, Some(true)),
        None => mcp_status(),
    }
}

/// Stops the server; its listener is closed when this returns and its token stops working.
#[tauri::command(async)]
pub(super) fn mcp_stop() -> Result<String, String> {
    let mut slot = MCP.lock().map_err(|_| "the server's state is unavailable".to_string())?;
    if let Some(r) = slot.take() {
        r.stop();
    }
    Ok(mcp_report(None))
}

#[cfg(test)]
mod merge_name_tests {
    #[test]
    fn a_merged_plugin_s_name_is_a_bare_plugin_name() {
        assert_eq!(super::merge_file_name("My Merge.omwaddon"), Ok("My Merge.omwaddon".into()));
        assert_eq!(super::merge_file_name("multipatch.ESP"), Ok("multipatch.ESP".into()));
        assert!(super::merge_file_name("C:\\x\\a.esp").is_err());
        assert!(super::merge_file_name("a/b.esp").is_err());
        assert!(super::merge_file_name("merged.txt").is_err());
        assert!(super::merge_file_name(".esp").is_err());
    }
}
