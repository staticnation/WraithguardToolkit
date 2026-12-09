// The Load order page's commands: the sort and the export, the plain sort, Update rules, Sources, the rule maker and what is dropped on it.
// Part of the command layer (`../commands.rs`, which registers every command and says why
// each is `#[tauri::command(async)]`); split out by page, 2026-11-09.

use super::*;

/* ---- the Load order page (Wraithguard; port step 4.2, slice 2k) ---------------------

   Sort and Export, as Wraithguard's main window did them, answered by `ordercore::plan`: the
   page sends what the run reads (`loadorder_compute`), gets the plan's orders and the report
   as items it lists and filters, lets the person reorder and opt out, and exports
   (`loadorder_export`), which also writes the plan file the Tk tools still waiting for 4.3 /
   4.4 read their order from. The last plan is kept here between the two. */

pub(super) static LOADORDER: Mutex<Option<viewcore::ordercore::plan::Computed>> = Mutex::new(None);

/// The report's items into `report` `ssus` (kind, text, whether it is a warning, what about)
/// and `report_names` `us` (its row, a plugin or folder it names).
pub(super) fn lo_items(tb: &mut Tables, report: &viewcore::ordercore::plan::Report) {
    use viewcore::ordercore::plan::ItemKind;
    tb.table("report", "ssus", report.items.len());
    for i in &report.items {
        let kind = match i.kind {
            ItemKind::Section => "section",
            ItemKind::Subsection => "subsection",
            ItemKind::Line => "line",
            ItemKind::Log => "log",
            ItemKind::Scans => "scans",
            ItemKind::Preview => "preview",
        };
        tb.s(kind).s(&i.text).u(i.warning.is_some() as u64).s(i.warning.unwrap_or(""));
    }
    tb.table("report_names", "us", report.items.iter().map(|i| i.names.len()).sum());
    for (row, i) in report.items.iter().enumerate() {
        for n in &i.names {
            tb.u(row as u64).s(n);
        }
    }
}

/// Wraithguard: a whole sort (`ordercore::plan::compute_plan`). `args`: JSON with the fields of
/// `PlanArgs` in camelCase. Answers `{refused, report: [{kind, text, warning, names}], plan}` as
/// bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; a plan is a dozen lists of
/// every plugin and folder): `head` `usuu` (refused 0/1, why, sorted 0/1, a data result 0/1),
/// the report (`lo_items`), `lists` `ss` (which list - finalOrder, baseOrder, subset,
/// dataOrder, curated, newGroundcover, orphanData, masterProblems, scanDirs - and an entry, in
/// order), `data_result` `suus` (line, new 0/1, a third value 0/1, it) and `origins` `ss`.
/// Read by `loReadPlan` (59_wg_loadorder.js). The plan is kept for `loadorder_export`.
#[tauri::command(async)]
pub(super) fn loadorder_compute(args: String) -> Result<tauri::ipc::Response, String> {
    use viewcore::ordercore::plan::{compute_plan, PlanArgs, PlanError};
    let a: serde_json::Value = serde_json::from_str(&args).map_err(|e| format!("the sort's arguments did not read: {e}"))?;
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).filter(|v| !v.is_empty()).map(str::to_string);
    let b = |k: &str| a.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
    let list = |k: &str| -> Vec<String> {
        a.get(k).and_then(|v| v.as_array()).map(|v| v.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default()
    };
    let args = PlanArgs {
        cfg: s("cfg").ok_or("no openmw.cfg given")?,
        customizations: s("customizations"),
        subset: list("subset"),
        subset_file: s("subsetFile"),
        subset_lines: a.get("subsetLines").filter(|v| v.is_array()).map(|_| list("subsetLines")),
        scan_dir: s("scanDir"),
        subset_from_cfg: b("subsetFromCfg"),
        allow_empty_sort: b("allowEmptySort"),
        sort_data_paths: b("sortDataPaths"),
        emit_toml: b("emitToml"),
        groundcover: list("groundcover"),
        plugin_order_yml: s("pluginOrderYml"),
        list_name: s("listName"),
        rules: list("rules"),
        no_predicate_warnings: b("noPredicateWarnings"),
        data_paths_cache: s("dataPathsCache"),
        verbose: b("verbose"),
    };
    match compute_plan(&args) {
        Err(PlanError::Unsupported) => {
            Err("this setup holds something the load order reader does not read (a file that is not UTF-8, or one that could not be opened)".into())
        }
        Err(PlanError::Refused { message, report }) => {
            let mut tb = Tables::new();
            tb.table("head", "usuu", 1);
            tb.u(1).s(&message).u(0).u(0);
            lo_items(&mut tb, &report);
            Ok(tauri::ipc::Response::new(tb.done()))
        }
        Ok(got) => {
            let p = &got.plan;
            let mut tb = Tables::new();
            tb.table("head", "usuu", 1);
            tb.u(0).s("").u(got.sorted as u64).u(p.data_result.is_some() as u64);
            lo_items(&mut tb, &got.report);
            // `finalOrder` only when the run sorted (the page falls back to `baseOrder`).
            let empty: Vec<String> = Vec::new();
            let lists: [(&str, &Vec<String>); 9] = [
                ("finalOrder", if got.sorted { &p.final_order } else { &empty }),
                ("baseOrder", &p.base_order_names),
                ("subset", &p.subset),
                ("dataOrder", &p.data_order),
                ("curated", &p.curated_set),
                ("newGroundcover", &p.new_groundcover),
                ("orphanData", &p.orphan_data_paths),
                ("masterProblems", &got.master_problem_plugins),
                ("scanDirs", &got.scan_dirs),
            ];
            tb.table("lists", "ss", lists.iter().map(|(_, v)| v.len()).sum());
            for (name, v) in &lists {
                for x in v.iter() {
                    tb.s(name).s(x);
                }
            }
            let dr: &[viewcore::ordercore::export::DataLine] = p.data_result.as_deref().unwrap_or(&[]);
            tb.table("data_result", "suus", dr.len());
            for (l, n, v) in dr {
                tb.s(l).u(*n as u64).u(v.is_some() as u64).s(v.as_deref().unwrap_or(""));
            }
            tb.table("origins", "ss", got.subset_origins.len());
            for (k, v) in &got.subset_origins {
                tb.s(k).s(v);
            }
            let out = tb.done();
            *LOADORDER.lock().unwrap_or_else(|p| p.into_inner()) = Some(got);
            Ok(tauri::ipc::Response::new(out))
        }
    }
}

/// Wraithguard: "Why is this plugin here?" (Static 2026-11-24). `name` the plugin, `order` the
/// page's order as it stands, `rules` the rule files, `cfg` the setup (for finding the plugin's
/// file when the last run was the plain sort). Answers `{name, at, rules: [{file, line, kind,
/// names, before, after, broken}], masters: [{name, at}] | null (file not found), mine, curated,
/// origin, anchor: {how, other} | null, refused: [text]}` (`ordercore::why`).
#[tauri::command(async)]
pub(super) fn loadorder_why(name: String, order: Vec<String>, rules: Vec<String>, cfg: String) -> Result<String, String> {
    use viewcore::ordercore::why;
    let low = name.to_lowercase();
    let at = order.iter().position(|n| n.to_lowercase() == low);
    let hits = why::rule_hits(&name, &order, &why::read_rule_files(&rules));
    let rules_json: Vec<serde_json::Value> = hits
        .iter()
        .map(|h| serde_json::json!({"file": h.file, "line": h.line, "kind": h.kind, "names": h.names, "before": h.before, "after": h.after, "broken": h.broken}))
        .collect();
    let slot = LOADORDER.lock().unwrap_or_else(|p| p.into_inner());
    let got = slot.as_ref();
    // The plugin's file: through the last MOMW run's folders, else the setup's own.
    let mut path = got.and_then(|g| viewcore::ordercore::inputs::PluginIndex::build(&g.scan_dirs).find(&name).map(std::path::Path::to_path_buf));
    if path.is_none() && !cfg.is_empty() {
        if let Ok(c) = cf_setup(&cfg) {
            path = plain_index(&c).find(&name).map(std::path::Path::to_path_buf);
        }
    }
    let masters: Option<Vec<serde_json::Value>> =
        path.map(|p| why::masters_at(&p, &order).into_iter().map(|m| serde_json::json!({"name": m.name, "at": m.at})).collect());
    let (mine, curated, origin, anchor, refused) = match got {
        Some(g) => {
            let mine = g.plan.subset.iter().any(|s| s.to_lowercase() == low);
            let curated = g.plan.curated_set.iter().any(|s| s.to_lowercase() == low);
            let anchor = g.plan.custom_anchors.get(&low).map(|(how, other)| serde_json::json!({"how": how, "other": other}));
            let refused: Vec<String> = g
                .report
                .items
                .iter()
                .filter(|i| i.warning == Some("rule_conflict") && i.names.iter().any(|n| n.to_lowercase() == low))
                .map(|i| i.text.trim().to_string())
                .collect();
            (mine, curated, g.subset_origins.get(&low).cloned(), anchor, refused)
        }
        None => (false, false, None, None, Vec::new()),
    };
    Ok(serde_json::json!({"name": name, "at": at, "rules": rules_json, "masters": masters, "mine": mine, "curated": curated,
        "origin": origin, "anchor": anchor, "refused": refused, "sorted": got.is_some()}).to_string())
}

/// Wraithguard: export the last sort (`ordercore::plan::export`). `args`: JSON with `cfg`,
/// `writeCfg`, `emitToml`, `dryRun`, `noBackup`, `sortDataPaths`, `listName`, `stamp`,
/// `finalOrder` / `dataOrder` (the panels' enabled entries; null: the plan's),
/// `disabledPlugins`, `disabledData`, `addedPlugins` (dropped in after the sort), and `planFile` (where the Tk tools read the order from;
/// empty: not written). Answers `{report, wroteCfg, wroteToml, toml}` as bytes (`WGTB`):
/// `export` `uuus` (wrote the cfg 0/1, wrote the toml 0/1, a toml 0/1, its text) and the
/// report (`lo_items`). Read by `loReadExport` (59_wg_loadorder.js).
#[tauri::command(async)]
pub(super) fn loadorder_export(args: String) -> Result<tauri::ipc::Response, String> {
    use viewcore::ordercore::plan::{export, Counts, ExportArgs};
    let a: serde_json::Value = serde_json::from_str(&args).map_err(|e| format!("the export's arguments did not read: {e}"))?;
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).filter(|v| !v.is_empty()).map(str::to_string);
    let b = |k: &str| a.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
    let list = |k: &str| -> Option<Vec<String>> {
        a.get(k).and_then(|v| v.as_array()).map(|v| v.iter().filter_map(|x| x.as_str().map(str::to_string)).collect())
    };
    // Security F5: asked before anything is written, so the page's second try after the
    // person allows a path does not write the openmw.cfg twice. The openmw.cfg itself is
    // rewritten in place when it is one (named so, and there); any other file the page
    // names as it is one the person has to have chosen.
    if let Some(p) = s("planFile") {
        granted::check(&p)?;
    }
    if b("writeCfg") {
        let cfg = s("cfg").unwrap_or_default();
        let p = std::path::Path::new(&cfg);
        let is_cfg = p.is_file() && p.file_name().is_some_and(|n| n.eq_ignore_ascii_case("openmw.cfg"));
        if !is_cfg {
            granted::check(&cfg)?;
        }
    }
    let slot = LOADORDER.lock().unwrap_or_else(|p| p.into_inner());
    let got = slot.as_ref().ok_or("sort first: there is no plan to export")?;
    let ex = ExportArgs {
        write_cfg: b("writeCfg"),
        cfg: s("cfg").ok_or("no openmw.cfg given")?,
        emit_toml: s("emitToml"),
        dry_run: b("dryRun"),
        no_backup: b("noBackup"),
        sort_data_paths: b("sortDataPaths"),
        list_name: s("listName"),
        stamp: s("stamp").unwrap_or_else(|| "backup".into()),
        toml_line_ending: None,
    };
    let counts = Counts { rule_warnings: got.predicate_warnings.len(), yml_warnings: got.yml_warnings.len() };
    /* `addedPlugins`: plugins the page added after the sort (dropped in), counted as the
       person's, so the TOML gets their inserts and the next sort keeps them (Static 2026-11-23:
       "drag in a mod, export, get the save message, then hit sort and the mod ... is now gone"). */
    let added = list("addedPlugins").unwrap_or_default();
    let plan = if added.is_empty() { got.plan.clone() } else { got.plan.with_added(&added) };
    let final_order = list("finalOrder");
    let data_order = list("dataOrder");
    let done = export(
        &ex,
        &plan,
        counts,
        final_order.as_deref(),
        data_order.as_deref(),
        &list("disabledPlugins").unwrap_or_default(),
        &list("disabledData").unwrap_or_default(),
    )
    .map_err(|e| match e {
        viewcore::ordercore::export::ExportError::Unsupported => "the export holds something the writer does not write".to_string(),
        viewcore::ordercore::export::ExportError::Io(e) => format!("the export could not write: {e}"),
    })?;
    if let Some(path) = s("planFile") {
        let order = final_order.clone().unwrap_or_else(|| got.plan.final_order.clone());
        let data = data_order.clone().unwrap_or_else(|| {
            got.plan.data_result.as_ref().map(|r| r.iter().map(|(l, _, _)| l.clone()).collect()).unwrap_or_else(|| got.plan.data_order.clone())
        });
        let file = serde_json::json!({
            "version": 1,
            "cfg": ex.cfg,
            "finalOrder": order,
            "dataLines": data,
            "subset": plan.subset,
            "scanDirs": got.scan_dirs,
            "customDataDirs": got.custom_data_dirs,
            "newDataLines": got.plan.data_result.iter().flatten().filter(|(_, n, _)| *n).map(|(l, _, _)| l.clone()).collect::<Vec<_>>(),
            "masterProblems": got.master_problem_plugins,
            "orphanData": got.plan.orphan_data_paths,
            "newGroundcover": got.plan.new_groundcover,
        });
        write_path_whole(&path, file.to_string().as_bytes())?;
    }
    let mut tb = Tables::new();
    tb.table("export", "uuus", 1);
    tb.u(done.written.wrote_cfg as u64)
        .u(done.written.wrote_toml as u64)
        .u(done.written.toml_text.is_some() as u64)
        .s(done.written.toml_text.as_deref().unwrap_or(""));
    lo_items(&mut tb, &done.report);
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the openmw.cfg the page's lists would write, written beside the real one as
/// `openmw.preview.cfg` so the map can load what is on the page before anything is exported.
/// `args`: JSON with `cfg` (the openmw.cfg the sort read), `finalOrder` / `dataOrder` (the
/// panels' enabled entries; null: the plan's). Answers `{"path": ...}`. The real openmw.cfg and
/// the customizations TOML are not touched: only Export writes those.
///
/// Beside the real cfg, not in a temp folder: a cfg's relative paths and the settings.cfg the
/// viewer reads next to it resolve from where the cfg is.
#[tauri::command(async)]
pub(super) fn loadorder_preview_cfg(args: String) -> Result<String, String> {
    use viewcore::ordercore::export::{cfg_bytes, render_cfg_lines};
    let a: serde_json::Value = serde_json::from_str(&args).map_err(|e| format!("the preview's arguments did not read: {e}"))?;
    let cfg = a.get("cfg").and_then(|v| v.as_str()).filter(|v| !v.is_empty()).ok_or("no openmw.cfg given")?;
    let list = |k: &str| -> Option<Vec<String>> {
        a.get(k).and_then(|v| v.as_array()).map(|v| v.iter().filter_map(|x| x.as_str().map(str::to_string)).collect())
    };
    let real = std::path::Path::new(cfg);
    // The same rule as Export's: the openmw.cfg itself is a file the person named in Setup; any
    // other path is one they have to have chosen.
    let is_cfg = real.is_file() && real.file_name().is_some_and(|n| n.eq_ignore_ascii_case("openmw.cfg"));
    if !is_cfg {
        granted::check(cfg)?;
    }
    let dir = real.parent().ok_or("the openmw.cfg has no folder")?;
    let slot = LOADORDER.lock().unwrap_or_else(|p| p.into_inner());
    let got = slot.as_ref().ok_or("sort first: there is no plan to preview")?;
    let final_order = list("finalOrder");
    let data_order = list("dataOrder");
    let lines = render_cfg_lines(&got.plan, final_order.as_deref(), data_order.as_deref())
        .map_err(|_| "the preview holds something the writer does not write".to_string())?;
    let out = dir.join("openmw.preview.cfg");
    write_file_whole(&out, &cfg_bytes(&lines))?;
    Ok(serde_json::json!({ "path": out.to_string_lossy() }).to_string())
}

/* ---- the Load order page: Update rules, Sources and the rule maker ------------------

   The downloads (`ordercore::updates`, as Wraithguard's Update rules and Sources do them) over
   `ureq`: HTTPS in plain Rust, the size capped as the Python's `_get` caps it; and the rule
   maker (`ordercore::authoring`) on its plain JSON form. */

/// The network for `ordercore::updates`: one GET, at most `max_bytes` of the body.
pub(super) struct Net;

impl viewcore::ordercore::updates::Transport for Net {
    fn get(&self, url: &str, timeout_secs: u64, max_bytes: usize) -> Result<Vec<u8>, String> {
        use std::io::Read;
        // https only, and a redirect is held to it too (security audit 2026-11-20, F4): a rules
        // source (`MLOX_RULES_URL_TEMPLATE`, `MOMW_API_HOST`) that is plain http, or an https one that
        // redirects to http, is refused rather than read over a network anyone on the path can change.
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_global(Some(std::time::Duration::from_secs(timeout_secs)))
            .https_only(true)
            .max_redirects(5)
            .build()
            .into();
        let mut resp = agent.get(url).call().map_err(|e| format!("{e} (downloads are https only)"))?;
        let mut out = Vec::new();
        resp.body_mut()
            .as_reader()
            .take(max_bytes as u64)
            .read_to_end(&mut out)
            .map_err(|e| e.to_string())?;
        Ok(out)
    }
}

/// How long a download may take, as the Python's default.
pub(super) const LO_TIMEOUT: u64 = 30;

pub(super) fn lo_env_var(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

pub(super) fn lo_update_err(e: viewcore::ordercore::updates::UpdateError) -> String {
    match e {
        viewcore::ordercore::updates::UpdateError::Unsupported => "the download holds something the updater does not read".into(),
        viewcore::ordercore::updates::UpdateError::Io(e) => format!("could not write the download: {e}"),
    }
}

/// Runs `f` with the update flows' outside world: the `.bak` stamp and the three variables.
pub(super) fn lo_with_env<T>(stamp: &str, f: impl FnOnce(&viewcore::ordercore::updates::Env<'_>) -> T) -> T {
    let (po, rt, host) = (lo_env_var("MLOX_PLUGIN_ORDER_URL"), lo_env_var("MLOX_RULES_URL_TEMPLATE"), lo_env_var("MOMW_API_HOST"));
    let env = viewcore::ordercore::updates::Env {
        stamp,
        plugin_order_url: po.as_deref(),
        rules_url_template: rt.as_deref(),
        momw_api_host: host.as_deref(),
    };
    f(&env)
}

/// Wraithguard: Update rules - each managed rule file downloaded and replaced (a `.bak` of the
/// old). `rules`: the rule files and folders; `stamp`: the person's clock. The report's lines.
#[tauri::command(async)]
pub(super) fn loadorder_update_rules(rules: Vec<String>, stamp: String) -> Result<String, String> {
    let paths: Vec<PathBuf> = rules.iter().map(PathBuf::from).collect();
    let template = lo_env_var("MLOX_RULES_URL_TEMPLATE");
    let lines = lo_with_env(&stamp, |env| viewcore::ordercore::updates::update_rule_files(&paths, template.as_deref(), LO_TIMEOUT, env, &Net))
        .map_err(lo_update_err)?;
    Ok(serde_json::Value::from(lines).to_string())
}

/// Wraithguard: Sources - MOMW's plugin-order.yml downloaded to `path` (checked as MOMW's before
/// it replaces the file). The report's lines.
#[tauri::command(async)]
pub(super) fn loadorder_update_yml(path: String, stamp: String) -> Result<String, String> {
    granted::check(&path)?;
    let count = |data: &[u8]| viewcore::ordercore::momw::parse_bytes(data).map(|e| e.len()).map_err(|e| e.0);
    let lines = lo_with_env(&stamp, |env| {
        viewcore::ordercore::updates::update_plugin_order_yml(std::path::Path::new(&path), None, LO_TIMEOUT, env, &Net, &count)
    })
    .map_err(lo_update_err)?;
    Ok(serde_json::Value::from(lines).to_string())
}

/// Wraithguard: Sources - a curated list's data paths, from MOMW's cfg generator, cached at
/// `path`. The report's lines.
#[tauri::command(async)]
pub(super) fn loadorder_fetch_data_paths(path: String, list_name: String, stamp: String) -> Result<String, String> {
    granted::check(&path)?;
    let host = lo_env_var("MOMW_API_HOST");
    let lines = lo_with_env(&stamp, |env| {
        viewcore::ordercore::updates::fetch_list_data_paths(std::path::Path::new(&path), &list_name, host.as_deref(), LO_TIMEOUT, env, &Net)
    })
    .map_err(lo_update_err)?;
    Ok(serde_json::Value::from(lines).to_string())
}

/// Wraithguard: the rule maker. `rule`: the plain JSON form (`kind`, `plugins`, `expressions`,
/// `message`, `ref`, ...). `op`: `check` - `{text, problems: [[severity, message, remedy]]}`;
/// `append` - written to the rule file `path`, `{written}`, or the problems as the error.
#[tauri::command(async)]
pub(super) fn loadorder_author(op: String, rule: String, path: Option<String>) -> Result<String, String> {
    use viewcore::ordercore::authoring;
    let v: serde_json::Value = serde_json::from_str(&rule).map_err(|e| format!("the rule did not read: {e}"))?;
    let mut rule = authoring::rule_from_json(&v).ok_or("the rule is not in the rule maker's form")?;
    // The page's warning rules come as rule text, one expression a line (`[DESC]`, `[SIZE]`,
    // `[VER]`, `[ANY]`/`[ALL]`/`[NOT]` groups or a plain name), read here as the sort reads them.
    if let Some(lines) = v.get("lines").and_then(|l| l.as_array()) {
        rule.expressions = lines
            .iter()
            .filter_map(|l| l.as_str())
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .map(authoring::expr_from_text)
            .collect::<Result<_, _>>()?;
    }
    let declined = |_| "the rule holds something the rule maker does not write".to_string();
    match op.as_str() {
        "check" => {
            let problems = authoring::validate(&rule).map_err(declined)?;
            let text = authoring::render_rule(&rule).unwrap_or_default();
            let problems: Vec<serde_json::Value> =
                problems.into_iter().map(|p| serde_json::json!([p.severity.as_str(), p.message, p.remedy])).collect();
            Ok(serde_json::json!({"text": text, "problems": problems}).to_string())
        }
        "append" => {
            let path = path.filter(|p| !p.is_empty()).ok_or("no rule file to write to")?;
            let written = authoring::append_authored_rule(
                std::path::Path::new(&path),
                &rule,
                viewcore::ordercore::export::LineEnding::platform(),
            )
            .map_err(|e| match e {
                authoring::AppendError::Refused(m) => m,
                authoring::AppendError::Unsupported => "the rule file holds something the rule maker does not write".into(),
                authoring::AppendError::Io(e) => format!("could not write the rule file: {e}"),
            })?;
            Ok(serde_json::json!({"written": written}).to_string())
        }
        other => Err(format!("no such rule maker step: {other}")),
    }
}

/* ---- the plain sort: an MO2 or Morrowind.ini install (TODO.md, Next, 3) ------------------

   The mlox rules over the whole load order, no MOMW list: `ordercore::plain`. The page sends
   the setup's name and its rule files; it gets the order back to look over, then writes it. */

fn plain_index(c: &viewcore::ordercore::cfg::OpenmwCfg) -> viewcore::ordercore::inputs::PluginIndex {
    let dirs: Vec<String> = c.data.iter().map(|d| d.to_string_lossy().into_owned()).collect();
    viewcore::ordercore::inputs::PluginIndex::build(&dirs)
}

/// Wraithguard: the plain mlox sort of a load order, no MOMW list (`cfg`: the setup's name -
/// an MO2 or Morrowind.ini install, or an `openmw.cfg` when the page's "Plain mlox" is ticked;
/// `rules`: the rule files, lowest priority first). An `openmw.cfg`'s data folders come too,
/// in the order they are (`sortData`: in the order their plugins load). Answers `{kind, was,
/// order, moved: [{name, from, to}], conflicts: [[before, after]], notes, data, dataMoved}`.
#[tauri::command(async)]
pub(super) fn loadorder_plain_sort(cfg: String, rules: Vec<String>, sort_data: bool) -> Result<String, String> {
    let (kind, _, _) = setup_spec(&cfg);
    let c = cf_setup(&cfg)?;
    let index = plain_index(&c);
    let find = |n: &str| index.find(n).map(std::path::Path::to_path_buf);
    let got = viewcore::ordercore::plain::sort(&c.content, &rules, &find)?;
    let moved: Vec<serde_json::Value> = got.moved.iter().map(|(n, f, t)| serde_json::json!({"name": n, "from": f, "to": t})).collect();
    let (data, data_moved) = if kind != "openmw" {
        (Vec::new(), Vec::new())
    } else if sort_data {
        viewcore::ordercore::plain::data_order(&c.data, &got.order, &find)
    } else {
        (c.data.clone(), Vec::new())
    };
    let data: Vec<String> = data.iter().map(|d| d.to_string_lossy().into_owned()).collect();
    let data_moved: Vec<serde_json::Value> = data_moved.iter().map(|(n, f, t)| serde_json::json!({"name": n, "from": f, "to": t})).collect();
    Ok(serde_json::json!({"kind": kind, "was": got.was, "order": got.order, "moved": moved, "conflicts": got.conflicts, "notes": got.notes,
        "data": data, "dataMoved": data_moved}).to_string())
}

/// Wraithguard: writes `order` (every plugin of the load order, `off` the ones switched off)
/// into the install (`cfg`: the setup's name): an `openmw.cfg`'s `content=` lines (`off` as
/// `#content=`), its `data=` lines in the order of `data` when given (`dataOff` as `#data=`),
/// and the customizations TOML when `tomlTo` is named (from `tomlFrom`, `listName`; MOMW's
/// configurator then builds the same order); a Morrowind.ini's `[Game Files]` (`off` left
/// out), an MO2 profile's `loadorder.txt` and `plugins.txt` (`off` switched off), a
/// Morrowind.ini install's plugin dates. Each file copied first (`stamp` names the copies);
/// `dryRun`: nothing written; `writeCfg` false: the cfg not written (the TOML may be).
/// Answers `{lines}`, what was (or would be) done.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub(super) fn loadorder_plain_write(
    cfg: String,
    order: Vec<String>,
    off: Vec<String>,
    data: Option<Vec<String>>,
    data_off: Option<Vec<String>>,
    toml_from: Option<String>,
    toml_to: Option<String>,
    list_name: Option<String>,
    write_cfg: Option<bool>,
    dry_run: bool,
    stamp: String,
) -> Result<String, String> {
    use std::path::{Path, PathBuf};
    // Security F5: the openmw.toml the page names is a file the person chose.
    if let Some(to) = toml_to.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
        granted::check(to)?;
    }
    let (kind, _, _) = setup_spec(&cfg);
    let c = cf_setup(&cfg)?;
    // Only the plugins the install loads, each once: the order is the page's, after the person's moves.
    let have: std::collections::HashSet<String> = c.content.iter().map(|n| n.to_lowercase()).collect();
    let mut seen = std::collections::HashSet::new();
    let order: Vec<String> = order.into_iter().filter(|n| have.contains(&n.to_lowercase()) && seen.insert(n.to_lowercase())).collect();
    if order.len() != have.len() {
        return Err(format!("the order names {} of the install's {} plugins: sort again", order.len(), have.len()));
    }
    let stamp = if stamp.trim().is_empty() { "backup".to_string() } else { stamp };
    let index = plain_index(&c);
    let find = |n: &str| index.find(n).map(Path::to_path_buf);
    let lines = if kind == "openmw" {
        let file = viewcore::ordercore::plain::cfg_holding_content(&c.files)?;
        let data: Option<Vec<PathBuf>> = data.map(|d| d.into_iter().map(PathBuf::from).collect());
        let data_off: Vec<PathBuf> = data_off.unwrap_or_default().into_iter().map(PathBuf::from).collect();
        // The cfg is written only when asked (the page's Write openmw.cfg); the TOML when named.
        let cfg_dry = dry_run || !write_cfg.unwrap_or(true);
        let mut lines = viewcore::ordercore::plain::write_cfg(&file, &order, &off, data.as_deref().map(|d| (d, data_off.as_slice())), cfg_dry, &stamp)?;
        let to = toml_to.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
        if let Some(to) = to {
            let from = toml_from.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
            let list = list_name.as_deref().map(str::trim).filter(|l| !l.is_empty());
            lines.extend(viewcore::ordercore::plain::write_toml(from.as_deref().map(Path::new), Path::new(&to), &c.content, &order, &off, list, dry_run, &stamp)?);
        }
        lines
    } else {
        let ini = c.files.first().cloned().ok_or("the install has no Morrowind.ini")?;
        // An MO2 profile's own folder, where its loadorder.txt is: not the folder of the ini, which
        // is the game's when the profile does not keep its own INI files.
        let profile = if kind == "mo2" {
            Some(viewcore::ordercore::install::profile_dir_of(&cfg).ok_or("the MO2 profile's folder could not be found")?)
        } else {
            None
        };
        // MO2 with OpenMW Player lists a dummy .esp for each .omwaddon/.omwscripts: MO2's own files
        // (the ini, loadorder.txt) get those names; the openmw.cfg below keeps OpenMW's.
        let (listed_order, listed_off) = if kind == "mo2" {
            let listed = viewcore::ordercore::install::game_files(&ini);
            (viewcore::ordercore::install::as_listed(&listed, &order), viewcore::ordercore::install::as_listed(&listed, &off))
        } else {
            (order.clone(), off.clone())
        };
        let mut lines = viewcore::ordercore::plain::write(&ini, &listed_order, &listed_off, profile.as_deref(), &find, dry_run, &stamp)?;
        // An MO2 install that feeds OpenMW: the cfg it exports to as well, so OpenMW has it now.
        if let Some(omw) = viewcore::ordercore::install::feeds_openmw(&cfg) {
            lines.extend(viewcore::ordercore::plain::write_exported_cfg(&omw, &order, &off, dry_run, &stamp)?);
        }
        lines
    };
    Ok(serde_json::json!({"lines": lines}).to_string())
}

/// Wraithguard: what engine a setup runs on (`cfg`: its name): `{kind, openmw, cfg}` -
/// `openmw` true for an openmw.cfg, and for an MO2 install that feeds one (MO2's Export to
/// OpenMW; `cfg` the one it exports to). The pages show what is OpenMW's by it.
#[tauri::command(async)]
pub(super) fn setup_runs(cfg: String) -> Result<String, String> {
    let (kind, _, _) = setup_spec(&cfg);
    let feeds = viewcore::ordercore::install::feeds_openmw(&cfg);
    let openmw = kind == "openmw" || feeds.is_some();
    Ok(serde_json::json!({"kind": kind, "openmw": openmw, "cfg": feeds.map(|p| p.to_string_lossy().into_owned())}).to_string())
}

/// Wraithguard: puts back the plugin dates the last Export set on a Morrowind.ini install
/// (`cfg`: the setup's name), from the `Morrowind.ini.dates-<stamp>.json` it kept. `dryRun`:
/// nothing set. Answers `{lines}`.
#[tauri::command(async)]
pub(super) fn loadorder_plain_restore_dates(cfg: String, dry_run: bool) -> Result<String, String> {
    let (kind, _, _) = setup_spec(&cfg);
    if kind != "vanilla" {
        return Err("only the game's own install (a Morrowind.ini) has its plugin dates set".into());
    }
    let c = cf_setup(&cfg)?;
    let ini = c.files.first().cloned().ok_or("the install has no Morrowind.ini")?;
    let lines = viewcore::ordercore::plain::restore_dates(&ini, dry_run)?;
    Ok(serde_json::json!({"lines": lines}).to_string())
}

/// Wraithguard: what files and folders dropped on the Load order page are (the page asks
/// after the shell hands it the dropped paths). `existing`: the page's `data=` lines (for
/// "already there"); `quoted`: whether the cfg quotes its `data=` paths (new lines match
/// it). Answers `{items: [{path, isDir, self: {folder, line, dup}, groups: [{folder, line,
/// dup, plugins}]}]}`: `self` is the dropped folder (a dropped file: the folder it is in)
/// as a `data=` line; `groups` are the folders holding plugins - the folder itself when it
/// has any, else its subfolders (two levels down) that do - each with its plugin names,
/// masters first. A dropped plugin file is one group of one.
#[tauri::command(async)]
pub(super) fn loadorder_drop_probe(paths: Vec<String>, existing: Vec<String>, quoted: bool) -> Result<String, String> {
    use std::path::{Path, PathBuf};
    use viewcore::ordercore::export::{extract_data_path_value, format_data_line, normalize_data_path};
    const PLUGINS: [&str; 5] = ["esm", "esp", "omwgame", "omwaddon", "omwscripts"];
    let have: std::collections::HashSet<String> =
        existing.iter().filter_map(|l| extract_data_path_value(l).ok().flatten()).map(|v| normalize_data_path(&v)).collect();
    let ext = |n: &str| n.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default();
    let is_plugin = |n: &str| PLUGINS.contains(&ext(n).as_str());
    let rank = |n: &str| match ext(n).as_str() {
        "esm" | "omwgame" => 0,
        "esp" | "omwaddon" => 1,
        _ => 2,
    };
    let sorted = |mut v: Vec<String>| {
        v.sort_by_key(|n| (rank(n), n.to_lowercase()));
        v
    };
    let subdirs = |dir: &Path| -> Vec<PathBuf> {
        let mut v: Vec<PathBuf> =
            std::fs::read_dir(dir).into_iter().flatten().flatten().filter(|e| e.path().is_dir()).map(|e| e.path()).collect();
        v.sort_by_key(|p| p.to_string_lossy().to_lowercase());
        v.truncate(300);
        v
    };
    let plugins_in = |dir: &Path| -> Vec<String> {
        sorted(
            std::fs::read_dir(dir)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| e.path().is_file())
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .filter(|n| is_plugin(n))
                .collect(),
        )
    };
    let entry = |dir: &Path| {
        let d = dir.to_string_lossy().into_owned();
        serde_json::json!({"folder": d, "line": format_data_line(&d, quoted), "dup": have.contains(&normalize_data_path(&d))})
    };
    let group = |dir: &Path, plugins: Vec<String>| {
        let mut e = entry(dir);
        e["plugins"] = serde_json::json!(plugins);
        e
    };
    let mut items = Vec::new();
    for p in paths.iter().take(500) {
        let path = Path::new(p);
        if path.is_dir() {
            let mut groups = Vec::new();
            let top = plugins_in(path);
            if !top.is_empty() {
                groups.push(group(path, top));
            } else {
                'find: for s in subdirs(path) {
                    let ps = plugins_in(&s);
                    if !ps.is_empty() {
                        groups.push(group(&s, ps));
                    } else {
                        for s2 in subdirs(&s).into_iter().take(60) {
                            let ps2 = plugins_in(&s2);
                            if !ps2.is_empty() {
                                groups.push(group(&s2, ps2));
                            }
                        }
                    }
                    if groups.len() >= 500 {
                        break 'find;
                    }
                }
            }
            items.push(serde_json::json!({"path": p, "isDir": true, "self": entry(path), "groups": groups}));
        } else if path.is_file() {
            let Some(parent) = path.parent() else { continue };
            let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            let groups = if is_plugin(&name) { vec![group(parent, vec![name])] } else { Vec::new() };
            items.push(serde_json::json!({"path": p, "isDir": false, "self": entry(parent), "groups": groups}));
        }
    }
    serde_json::to_string(&serde_json::json!({ "items": items })).map_err(|e| e.to_string())
}
